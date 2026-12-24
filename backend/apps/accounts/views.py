"""Auth, strict 2FA, sessions, settings, organizations, workspaces, RBAC, ownership transfer, comments, and notifications."""
import base64
import hashlib
import io
import os
import re
import secrets
from datetime import timedelta

import pyotp
import qrcode
from django.contrib.auth import authenticate
from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from django.utils.text import slugify
from rest_framework import permissions, status, viewsets
from rest_framework.decorators import action, api_view, permission_classes
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response
from rest_framework_simplejwt.tokens import RefreshToken

from apps.accounts.models import (
    CustomRole,
    EmailChangeRequest,
    LoginHistory,
    Notification,
    OAuthAccount,
    Organization,
    OwnershipTransferRequest,
    RecoveryCode,
    ResourcePermission,
    Team,
    TwoFactorChallenge,
    User,
    UserSession,
    Workspace,
    WorkspaceComment,
    WorkspaceInvitation,
    WorkspaceMembership,
)
from apps.accounts.permissions import get_active_workspace, get_user_workspace_ids, has_workspace_role
from apps.accounts.serializers import (
    CustomRoleSerializer,
    EmailChangeRequestSerializer,
    LoginHistorySerializer,
    NotificationSerializer,
    OAuthAccountSerializer,
    OrganizationSerializer,
    OwnershipTransferSerializer,
    RegisterSerializer,
    ResourcePermissionSerializer,
    TeamSerializer,
    UserSerializer,
    UserSessionSerializer,
    WorkspaceCommentSerializer,
    WorkspaceInvitationSerializer,
    WorkspaceMembershipSerializer,
    WorkspaceSerializer,
)
from apps.billing.entitlements import assert_team_member_quota, check_feature_entitlement
from apps.core.crypto import decrypt_secret, encrypt_secret
from apps.core.models import AuditLog, log_audit


def _client_ip(request):
    xff = request.META.get("HTTP_X_FORWARDED_FOR")
    return xff.split(",")[0].strip() if xff else request.META.get("REMOTE_ADDR")


def _device_label(ua: str) -> str:
    low = (ua or "").lower()
    if "iphone" in low or "android" in low or "mobile" in low:
        return "Mobile Browser"
    if "macintosh" in low or "mac os" in low:
        return "macOS Browser"
    if "windows" in low:
        return "Windows Browser"
    if "linux" in low:
        return "Linux Browser"
    return "Web Browser"


def _issue_tracked_session_tokens(user: User, request) -> dict:
    """Create a tracked UserSession and embed its session_key (sid) in JWT claims."""
    sid = secrets.token_urlsafe(24)
    refresh = RefreshToken.for_user(user)
    refresh["sid"] = sid
    access = refresh.access_token
    access["sid"] = sid

    ua = request.META.get("HTTP_USER_AGENT", "")[:255] if request else ""
    UserSession.objects.create(
        user=user,
        session_key=sid,
        refresh_jti=str(refresh.get("jti", "")),
        ip_address=_client_ip(request) if request else None,
        user_agent=ua,
        device_label=_device_label(ua),
    )
    return {
        "access": str(access),
        "refresh": str(refresh),
        "session_key": sid,
    }


def _generate_recovery_codes(user: User, count: int = 8) -> list[str]:
    """Replace user's recovery codes with fresh SHA-256 hashed single-use codes, returning plaintext once."""
    RecoveryCode.objects.filter(user=user).delete()
    raw_codes = []
    objs = []
    for _ in range(count):
        code = f"{secrets.token_hex(2).upper()}-{secrets.token_hex(2).upper()}"
        raw_codes.append(code)
        objs.append(
            RecoveryCode(
                user=user,
                code_hash=hashlib.sha256(code.encode("utf-8")).hexdigest(),
            )
        )
    RecoveryCode.objects.bulk_create(objs)
    return raw_codes


def _consume_recovery_code(user: User, raw_code: str) -> bool:
    norm = str(raw_code or "").strip().upper()
    if not norm:
        return False
    h = hashlib.sha256(norm.encode("utf-8")).hexdigest()
    rc = RecoveryCode.objects.filter(user=user, code_hash=h, used_at__isnull=True).first()
    if not rc:
        return False
    rc.used_at = timezone.now()
    rc.save(update_fields=["used_at"])
    return True


def _verify_totp_or_recovery(user: User, totp_code: str = "", recovery_code: str = "") -> tuple[bool, str]:
    if totp_code:
        secret = decrypt_secret(user.totp_secret_encrypted)
        if secret and pyotp.TOTP(secret).verify(str(totp_code).strip(), valid_window=1):
            return True, "totp"
    if recovery_code:
        if _consume_recovery_code(user, recovery_code):
            return True, "recovery_code"
    return False, ""


def _validate_password_strength(pw: str) -> str | None:
    if len(pw) < 8:
        return "Password must be at least 8 characters long."
    if not re.search(r"[A-Za-z]", pw) or not re.search(r"[0-9]", pw):
        return "Password must contain at least one letter and one number."
    return None


def _smtp_configured() -> bool:
    return bool(os.environ.get("EMAIL_HOST") and os.environ.get("EMAIL_HOST_USER"))


# ---------------------------------------------------------------------------
# Authentication, Strict 2FA & Sessions
# ---------------------------------------------------------------------------
@api_view(["POST"])
@permission_classes([permissions.AllowAny])
def register_view(request):
    serializer = RegisterSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    user = serializer.save()
    log_audit("auth.register", "user", user.id, actor=user, request=request)
    workspaces = Workspace.objects.filter(memberships__user=user)
    return Response(
        {
            "user": UserSerializer(user).data,
            "tokens": _issue_tracked_session_tokens(user, request),
            "workspaces": WorkspaceSerializer(workspaces, many=True, context={"request": request}).data,
        },
        status=status.HTTP_201_CREATED,
    )


@api_view(["POST"])
@permission_classes([permissions.AllowAny])
def login_view(request):
    email = str(request.data.get("email", "")).strip().lower()
    password = request.data.get("password", "")
    totp_code = str(request.data.get("totp_code", "")).strip()
    recovery_code = str(request.data.get("recovery_code", "")).strip()

    user = authenticate(request, username=email, password=password)
    if not user:
        existing = User.objects.filter(email=email).first()
        if existing:
            LoginHistory.objects.create(
                user=existing,
                ip_address=_client_ip(request),
                user_agent=request.META.get("HTTP_USER_AGENT", "")[:255],
                device_label=_device_label(request.META.get("HTTP_USER_AGENT", "")),
                success=False,
            )
        return Response({"detail": "Invalid email or password."}, status=status.HTTP_401_UNAUTHORIZED)

    if user.is_suspended or not user.is_active:
        return Response({"detail": "This account is currently suspended or inactive."}, status=status.HTTP_403_FORBIDDEN)

    if user.totp_enabled:
        if not totp_code and not recovery_code:
            # Issue short-lived single-use challenge token (NO JWT issued until 2FA passes!)
            challenge = TwoFactorChallenge.objects.create(
                user=user,
                token=secrets.token_urlsafe(32),
                ip_address=_client_ip(request),
                expires_at=timezone.now() + timedelta(minutes=5),
            )
            return Response(
                {
                    "detail": "Two-factor authentication verification required.",
                    "requires_2fa": True,
                    "challenge_token": challenge.token,
                    "expires_in_seconds": 300,
                },
                status=status.HTTP_200_OK,
            )
        ok, method = _verify_totp_or_recovery(user, totp_code=totp_code, recovery_code=recovery_code)
        if not ok:
            return Response({"detail": "Invalid two-factor authentication or recovery code."}, status=status.HTTP_401_UNAUTHORIZED)

    LoginHistory.objects.create(
        user=user,
        ip_address=_client_ip(request),
        user_agent=request.META.get("HTTP_USER_AGENT", "")[:255],
        device_label=_device_label(request.META.get("HTTP_USER_AGENT", "")),
        success=True,
    )
    log_audit("auth.login", "user", user.id, actor=user, request=request)
    workspaces = Workspace.objects.filter(memberships__user=user)
    return Response(
        {
            "user": UserSerializer(user).data,
            "tokens": _issue_tracked_session_tokens(user, request),
            "workspaces": WorkspaceSerializer(workspaces, many=True, context={"request": request}).data,
        }
    )


@api_view(["POST"])
@permission_classes([permissions.AllowAny])
def verify_2fa_login_view(request):
    """Complete strict 2FA login using short-lived challenge_token + TOTP or single-use recovery code."""
    challenge_token = str(request.data.get("challenge_token", "")).strip()
    unified_code = str(request.data.get("code", "")).strip()
    totp_code = str(request.data.get("totp_code", "")).strip() or unified_code
    recovery_code = str(request.data.get("recovery_code", "")).strip() or unified_code

    if not challenge_token:
        return Response({"detail": "challenge_token is required."}, status=status.HTTP_400_BAD_REQUEST)

    challenge = TwoFactorChallenge.objects.select_related("user").filter(token=challenge_token).first()
    if not challenge or challenge.is_used:
        return Response({"detail": "Invalid or already used 2FA challenge."}, status=status.HTTP_401_UNAUTHORIZED)
    if challenge.expires_at <= timezone.now():
        return Response({"detail": "2FA challenge has expired. Please sign in again."}, status=status.HTTP_401_UNAUTHORIZED)
    if challenge.attempts >= challenge.max_attempts:
        return Response({"detail": "Too many failed 2FA attempts. Please sign in again."}, status=status.HTTP_429_TOO_MANY_REQUESTS)

    user = challenge.user
    if user.is_suspended or not user.is_active:
        return Response({"detail": "Account is inactive or suspended."}, status=status.HTTP_403_FORBIDDEN)

    ok, method = _verify_totp_or_recovery(user, totp_code=totp_code, recovery_code=recovery_code)
    if not ok:
        challenge.attempts += 1
        challenge.save(update_fields=["attempts"])
        remaining = max(0, challenge.max_attempts - challenge.attempts)
        log_audit("auth.2fa_login_failed", "user", user.id, actor=user, status="failed", request=request)
        return Response(
            {"detail": f"Invalid 2FA code. {remaining} attempt(s) remaining."},
            status=status.HTTP_401_UNAUTHORIZED,
        )

    challenge.is_used = True
    challenge.save(update_fields=["is_used"])
    LoginHistory.objects.create(
        user=user,
        ip_address=_client_ip(request),
        user_agent=request.META.get("HTTP_USER_AGENT", "")[:255],
        device_label=_device_label(request.META.get("HTTP_USER_AGENT", "")),
        success=True,
    )
    log_audit("auth.login_2fa_verified", "user", user.id, actor=user, metadata={"method": method}, request=request)
    workspaces = Workspace.objects.filter(memberships__user=user)
    return Response(
        {
            "user": UserSerializer(user).data,
            "tokens": _issue_tracked_session_tokens(user, request),
            "workspaces": WorkspaceSerializer(workspaces, many=True, context={"request": request}).data,
            "verified_via": method,
        }
    )


@api_view(["POST"])
def logout_view(request):
    refresh_token = request.data.get("refresh")
    if refresh_token:
        try:
            RefreshToken(refresh_token).blacklist()
        except Exception:
            pass
    sid = getattr(request, "current_session_key", None)
    if sid:
        UserSession.objects.filter(user=request.user, session_key=sid).update(
            is_revoked=True, revoked_at=timezone.now()
        )
    log_audit("auth.logout", "user", request.user.id, actor=request.user, request=request)
    return Response({"detail": "Logged out successfully."})


@api_view(["GET", "PATCH"])
def me_view(request):
    if request.method == "PATCH":
        serializer = UserSerializer(request.user, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        log_audit("account.profile_updated", "user", request.user.id, actor=request.user, request=request)
        return Response(serializer.data)
    workspaces = Workspace.objects.filter(memberships__user=request.user)
    return Response(
        {
            "user": UserSerializer(request.user).data,
            "workspaces": WorkspaceSerializer(workspaces, many=True, context={"request": request}).data,
        }
    )


@api_view(["POST"])
def change_password_view(request):
    current_password = str(request.data.get("current_password", ""))
    new_password = str(request.data.get("new_password", ""))
    if not request.user.check_password(current_password):
        return Response({"detail": "Current password is incorrect."}, status=status.HTTP_400_BAD_REQUEST)
    err = _validate_password_strength(new_password)
    if err:
        return Response({"detail": err}, status=status.HTTP_400_BAD_REQUEST)
    request.user.set_password(new_password)
    request.user.save()
    # Revoke all other sessions on password change
    current_sid = getattr(request, "current_session_key", None)
    qs = UserSession.objects.filter(user=request.user, is_revoked=False)
    if current_sid:
        qs = qs.exclude(session_key=current_sid)
    revoked_count = qs.update(is_revoked=True, revoked_at=timezone.now())
    log_audit(
        "auth.password_changed",
        "user",
        request.user.id,
        actor=request.user,
        metadata={"revoked_other_sessions": revoked_count},
        request=request,
    )
    return Response({"detail": f"Password updated. {revoked_count} other session(s) revoked."})


@api_view(["POST"])
def email_change_request_view(request):
    new_email = str(request.data.get("new_email", "")).strip().lower()
    password = str(request.data.get("password") or request.data.get("current_password") or "")
    if not request.user.check_password(password):
        return Response({"detail": "Password confirmation failed."}, status=status.HTTP_403_FORBIDDEN)
    if not new_email or "@" not in new_email:
        return Response({"detail": "A valid email address is required."}, status=status.HTTP_400_BAD_REQUEST)
    if User.objects.filter(email__iexact=new_email).exists():
        return Response({"detail": "That email address is already in use."}, status=status.HTTP_400_BAD_REQUEST)

    EmailChangeRequest.objects.filter(user=request.user, status="pending").update(status="cancelled")
    req_obj = EmailChangeRequest.objects.create(
        user=request.user,
        new_email=new_email,
        token=secrets.token_urlsafe(32),
        expires_at=timezone.now() + timedelta(hours=2),
    )
    smtp_ok = _smtp_configured()
    log_audit("account.email_change_requested", "user", request.user.id, actor=request.user, metadata={"new_email": new_email}, request=request)
    return Response(
        {
            "request": EmailChangeRequestSerializer(req_obj).data,
            "verification_token": req_obj.token if not smtp_ok else None,
            "email_delivery_status": "sent" if smtp_ok else "smtp_not_configured",
            "note": (
                "Verification email sent."
                if smtp_ok
                else "SMTP is not configured in this environment. Use the verification token directly to confirm."
            ),
        },
        status=status.HTTP_201_CREATED,
    )


@api_view(["POST"])
def email_change_confirm_view(request):
    token = str(request.data.get("token", "")).strip()
    req_obj = EmailChangeRequest.objects.filter(
        user=request.user, token=token, status="pending"
    ).first()
    if not req_obj:
        return Response({"detail": "Invalid or already used email verification token."}, status=status.HTTP_400_BAD_REQUEST)
    if req_obj.expires_at <= timezone.now():
        req_obj.status = "expired"
        req_obj.save(update_fields=["status"])
        return Response({"detail": "Verification token has expired."}, status=status.HTTP_400_BAD_REQUEST)
    if User.objects.filter(email__iexact=req_obj.new_email).exclude(pk=request.user.pk).exists():
        return Response({"detail": "That email address is already taken."}, status=status.HTTP_409_CONFLICT)

    old_email = request.user.email
    request.user.email = req_obj.new_email
    request.user.is_email_verified = True
    request.user.save(update_fields=["email", "is_email_verified"])
    req_obj.status = "verified"
    req_obj.save(update_fields=["status"])
    log_audit("account.email_changed", "user", request.user.id, actor=request.user, metadata={"from": old_email, "to": req_obj.new_email}, request=request)
    return Response({"detail": "Email updated successfully.", "user": UserSerializer(request.user).data})


@api_view(["POST"])
@permission_classes([permissions.AllowAny])
def password_reset_request_view(request):
    email = str(request.data.get("email", "")).strip().lower()
    user = User.objects.filter(email=email).first()
    if user:
        user.password_reset_token = secrets.token_urlsafe(32)
        user.password_reset_expires = timezone.now() + timedelta(hours=1)
        user.save(update_fields=["password_reset_token", "password_reset_expires"])
        log_audit("auth.password_reset_requested", "user", user.id, actor=user, request=request)
    return Response({"detail": "If an account exists for that email, recovery instructions have been issued."})


@api_view(["POST"])
@permission_classes([permissions.AllowAny])
def password_reset_confirm_view(request):
    token = request.data.get("token", "")
    new_password = request.data.get("new_password", "")
    err = _validate_password_strength(new_password)
    if err:
        return Response({"detail": err}, status=status.HTTP_400_BAD_REQUEST)
    user = User.objects.filter(password_reset_token=token, password_reset_expires__gt=timezone.now()).first()
    if not user:
        return Response({"detail": "Invalid or expired recovery token."}, status=status.HTTP_400_BAD_REQUEST)
    user.set_password(new_password)
    user.password_reset_token = ""
    user.password_reset_expires = None
    user.save()
    UserSession.objects.filter(user=user, is_revoked=False).update(is_revoked=True, revoked_at=timezone.now())
    log_audit("auth.password_reset_completed", "user", user.id, actor=user, request=request)
    return Response({"detail": "Password updated successfully. All active sessions have been revoked."})


@api_view(["POST"])
def setup_2fa_view(request):
    secret = pyotp.random_base32()
    request.user.totp_secret_encrypted = encrypt_secret(secret)
    request.user.save(update_fields=["totp_secret_encrypted"])
    uri = pyotp.TOTP(secret).provisioning_uri(name=request.user.email, issuer_name="Anvaya")
    qr = qrcode.make(uri)
    buf = io.BytesIO()
    qr.save(buf, format="PNG")
    qr_data_uri = "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode("ascii")
    return Response(
        {
            "provisioning_uri": uri,
            "manual_secret": secret,
            "qr_data_uri": qr_data_uri,
        }
    )


@api_view(["POST"])
def verify_2fa_view(request):
    code = str(request.data.get("code", "")).strip()
    secret = decrypt_secret(request.user.totp_secret_encrypted)
    if not secret or not pyotp.TOTP(secret).verify(code, valid_window=1):
        return Response({"detail": "Invalid verification code."}, status=status.HTTP_400_BAD_REQUEST)
    request.user.totp_enabled = True
    request.user.save(update_fields=["totp_enabled"])
    recovery_codes = _generate_recovery_codes(request.user, count=8)
    log_audit("auth.2fa_enabled", "user", request.user.id, actor=request.user, request=request)
    return Response(
        {
            "detail": "Two-factor authentication enabled. Save your single-use recovery codes now.",
            "recovery_codes": recovery_codes,
        }
    )


@api_view(["POST"])
def regenerate_recovery_codes_view(request):
    password = str(request.data.get("password") or request.data.get("current_password") or "")
    if not request.user.totp_enabled:
        return Response({"detail": "Two-factor authentication is not enabled."}, status=status.HTTP_400_BAD_REQUEST)
    if not request.user.check_password(password):
        return Response({"detail": "Password confirmation is required to regenerate recovery codes."}, status=status.HTTP_403_FORBIDDEN)
    codes = _generate_recovery_codes(request.user, count=8)
    log_audit("auth.2fa_recovery_codes_regenerated", "user", request.user.id, actor=request.user, request=request)
    return Response(
        {
            "detail": "Recovery codes regenerated. Previous codes are invalidated.",
            "recovery_codes": codes,
        }
    )


@api_view(["POST"])
def disable_2fa_view(request):
    password = str(request.data.get("password") or request.data.get("current_password") or "")
    unified_code = str(request.data.get("code", "")).strip()
    totp_code = str(request.data.get("totp_code", "")).strip() or unified_code
    recovery_code = str(request.data.get("recovery_code", "")).strip() or unified_code

    if not request.user.check_password(password):
        return Response({"detail": "Current password is required to disable 2FA."}, status=status.HTTP_403_FORBIDDEN)
    if request.user.totp_enabled:
        ok, _ = _verify_totp_or_recovery(request.user, totp_code=totp_code, recovery_code=recovery_code)
        if not ok:
            return Response(
                {"detail": "Valid TOTP code or recovery code is required to disable 2FA."},
                status=status.HTTP_400_BAD_REQUEST,
            )

    request.user.totp_enabled = False
    request.user.totp_secret_encrypted = ""
    request.user.save(update_fields=["totp_enabled", "totp_secret_encrypted"])
    RecoveryCode.objects.filter(user=request.user).delete()
    log_audit("auth.2fa_disabled", "user", request.user.id, actor=request.user, request=request)
    return Response({"detail": "Two-factor authentication disabled."})


@api_view(["GET"])
def sessions_list_view(request):
    qs = UserSession.objects.filter(user=request.user)[:30]
    return Response(UserSessionSerializer(qs, many=True, context={"request": request}).data)


@api_view(["POST"])
def session_revoke_view(request, session_id):
    sess = UserSession.objects.filter(user=request.user, id=session_id).first()
    if not sess:
        return Response({"detail": "Session not found."}, status=status.HTTP_404_NOT_FOUND)
    sess.is_revoked = True
    sess.revoked_at = timezone.now()
    sess.save(update_fields=["is_revoked", "revoked_at"])
    log_audit("auth.session_revoked", "session", sess.id, actor=request.user, request=request)
    return Response({"detail": "Session revoked immediately."})


@api_view(["POST"])
def sessions_revoke_all_view(request):
    current_sid = getattr(request, "current_session_key", None)
    qs = UserSession.objects.filter(user=request.user, is_revoked=False)
    if current_sid and not request.data.get("include_current"):
        qs = qs.exclude(session_key=current_sid)
    count = qs.update(is_revoked=True, revoked_at=timezone.now())
    log_audit("auth.sessions_revoked_all", "user", request.user.id, actor=request.user, metadata={"count": count}, request=request)
    return Response({"detail": f"Revoked {count} session(s).", "revoked_count": count})


@api_view(["GET"])
def login_history_view(request):
    qs = LoginHistory.objects.filter(user=request.user)[:30]
    return Response(LoginHistorySerializer(qs, many=True).data)


@api_view(["GET"])
def security_activity_view(request):
    logs = list(
        AuditLog.objects.filter(actor=request.user)
        .values("id", "action", "resource_type", "status", "ip_address", "metadata", "created_at")[:50]
    )
    history = LoginHistorySerializer(LoginHistory.objects.filter(user=request.user)[:20], many=True).data
    return Response({"audit_events": logs, "login_history": history})


@api_view(["GET"])
def oauth_accounts_view(request):
    linked = OAuthAccountSerializer(OAuthAccount.objects.filter(user=request.user), many=True).data
    return Response(
        {
            "linked_accounts": linked,
            "providers": {
                "google": {
                    "configured": bool(os.environ.get("GOOGLE_OAUTH_CLIENT_ID") and os.environ.get("GOOGLE_OAUTH_CLIENT_SECRET")),
                    "note": "Configure GOOGLE_OAUTH_CLIENT_ID and GOOGLE_OAUTH_CLIENT_SECRET to enable Google sign-in.",
                },
                "github": {
                    "configured": bool(os.environ.get("GITHUB_OAUTH_CLIENT_ID") and os.environ.get("GITHUB_OAUTH_CLIENT_SECRET")),
                    "note": "Configure GITHUB_OAUTH_CLIENT_ID and GITHUB_OAUTH_CLIENT_SECRET to enable GitHub sign-in.",
                },
            },
        }
    )


@api_view(["POST"])
def oauth_unlink_view(request):
    provider = str(request.data.get("provider", "")).strip().lower()
    acct = OAuthAccount.objects.filter(user=request.user, provider=provider).first()
    if not acct:
        return Response({"detail": f"No linked {provider} account found."}, status=status.HTTP_404_NOT_FOUND)
    other_oauth = OAuthAccount.objects.filter(user=request.user).exclude(pk=acct.pk).count()
    if not request.user.has_usable_password() and other_oauth == 0:
        return Response(
            {"detail": "Cannot unlink your only sign-in method. Set a password first."},
            status=status.HTTP_400_BAD_REQUEST,
        )
    acct.delete()
    log_audit("auth.oauth_unlinked", "user", request.user.id, actor=request.user, metadata={"provider": provider}, request=request)
    return Response({"detail": f"Unlinked {provider} account."})


@api_view(["GET"])
def account_export_view(request):
    user = request.user
    workspaces = list(
        Workspace.objects.filter(memberships__user=user).values("id", "name", "slug", "workspace_type", "created_at")
    )
    history = list(LoginHistory.objects.filter(user=user).values("ip_address", "device_label", "success", "created_at")[:50])
    sessions = list(UserSession.objects.filter(user=user).values("device_label", "ip_address", "is_revoked", "created_at")[:30])
    log_audit("privacy.account_export", "user", user.id, actor=user, request=request)
    return Response(
        {
            "exported_at": timezone.now().isoformat(),
            "user": UserSerializer(user).data,
            "workspaces": workspaces,
            "login_history": history,
            "sessions": sessions,
        }
    )


@api_view(["POST"])
def account_deactivate_view(request):
    password = str(request.data.get("password", ""))
    if not request.user.check_password(password):
        return Response({"detail": "Password confirmation failed."}, status=status.HTTP_403_FORBIDDEN)
    request.user.is_active = False
    request.user.deactivated_at = timezone.now()
    request.user.save(update_fields=["is_active", "deactivated_at"])
    UserSession.objects.filter(user=request.user, is_revoked=False).update(is_revoked=True, revoked_at=timezone.now())
    log_audit("account.deactivated", "user", request.user.id, actor=request.user, request=request)
    return Response({"detail": "Account deactivated and all sessions revoked."})


@api_view(["POST"])
def account_delete_view(request):
    password = str(request.data.get("password") or request.data.get("current_password") or "")
    confirm_text = str(request.data.get("confirm", "")).strip()
    if not request.user.check_password(password):
        return Response({"detail": "Password confirmation failed."}, status=status.HTTP_403_FORBIDDEN)
    if confirm_text != "DELETE":
        return Response({"detail": "Type DELETE to confirm permanent account deletion."}, status=status.HTTP_400_BAD_REQUEST)

    # Check if user is sole owner of any multi-member workspace
    owned_ws = Workspace.objects.filter(owner=request.user)
    blocking = []
    for ws in owned_ws:
        other_members = ws.memberships.exclude(user=request.user).count()
        if other_members > 0:
            blocking.append({"id": str(ws.id), "name": ws.name, "other_members": other_members})
    if blocking:
        return Response(
            {
                "detail": "Transfer ownership of shared workspaces before deleting your account.",
                "blocking_workspaces": blocking,
            },
            status=status.HTTP_409_CONFLICT,
        )

    user = request.user
    log_audit("account.deleted", "user", user.id, actor=user, request=request)
    UserSession.objects.filter(user=user).update(is_revoked=True, revoked_at=timezone.now())
    # Anonymize & deactivate safely (preserves audit integrity without breaking PROTECT foreign keys)
    user.email = f"deleted-{str(user.id)[:8]}@deleted.anvaya.local"
    user.full_name = "Deleted User"
    user.is_active = False
    user.totp_enabled = False
    user.totp_secret_encrypted = ""
    user.set_unusable_password()
    user.deactivated_at = timezone.now()
    user.save()
    return Response({"detail": "Account deleted and personal identifiers scrubbed."})


# ---------------------------------------------------------------------------
# Organizations, Workspaces, RBAC, Invitations, Ownership Transfer & Comments
# ---------------------------------------------------------------------------
class OrganizationViewSet(viewsets.ModelViewSet):
    serializer_class = OrganizationSerializer

    def get_queryset(self):
        if self.request.user.is_superuser:
            return Organization.objects.all()
        return Organization.objects.filter(
            Q(owner=self.request.user) | Q(workspaces__memberships__user=self.request.user)
        ).distinct()

    def perform_create(self, serializer):
        slug = serializer.validated_data.get("slug") or f"{slugify(serializer.validated_data['name'])}-{secrets.token_hex(3)}"
        org = serializer.save(owner=self.request.user, slug=slug)
        ws = Workspace.objects.create(
            organization=org,
            name=f"{org.name} Default",
            slug=f"{slug}-ws",
            workspace_type="team",
            owner=self.request.user,
        )
        WorkspaceMembership.objects.create(workspace=ws, user=self.request.user, role="owner")
        from apps.billing.models import Plan, Subscription

        free_plan = Plan.objects.filter(code="free").first()
        if free_plan:
            Subscription.objects.get_or_create(workspace=ws, defaults={"plan": free_plan, "status": "active"})
        log_audit("organization.created", "organization", org.id, actor=self.request.user, request=self.request)

    def perform_update(self, serializer):
        org = self.get_object()
        if org.owner_id != self.request.user.id and not self.request.user.is_superuser:
            raise PermissionDenied("Only the organization owner can update organization profile.")
        serializer.save()
        log_audit("organization.updated", "organization", org.id, actor=self.request.user, request=self.request)

    @action(detail=True, methods=["post"])
    def archive(self, request, pk=None):
        org = self.get_object()
        if org.owner_id != request.user.id and not request.user.is_superuser:
            raise PermissionDenied("Only the organization owner can archive the organization.")
        org.is_archived = not org.is_archived
        org.archived_at = timezone.now() if org.is_archived else None
        org.save(update_fields=["is_archived", "archived_at"])
        log_audit("organization.archive_toggled", "organization", org.id, actor=request.user, metadata={"is_archived": org.is_archived}, request=request)
        return Response(OrganizationSerializer(org).data)

    def destroy(self, request, *args, **kwargs):
        org = self.get_object()
        if org.owner_id != request.user.id and not request.user.is_superuser:
            raise PermissionDenied("Only the organization owner can delete this organization.")
        if not org.is_archived:
            return Response(
                {"detail": "Archive the organization before permanently deleting it."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return super().destroy(request, *args, **kwargs)


class WorkspaceViewSet(viewsets.ModelViewSet):
    serializer_class = WorkspaceSerializer

    def get_queryset(self):
        ws_ids = get_user_workspace_ids(self.request.user)
        return Workspace.objects.filter(id__in=ws_ids).select_related("organization")

    def perform_create(self, serializer):
        name = serializer.validated_data["name"]
        slug = serializer.validated_data.get("slug") or f"{slugify(name)}-{secrets.token_hex(3)}"
        org = serializer.validated_data.get("organization")
        if not org:
            org = Organization.objects.filter(owner=self.request.user).first()
            if not org:
                org = Organization.objects.create(
                    name=f"{name} Organization",
                    slug=f"{slugify(name)[:35]}-org-{secrets.token_hex(2)}",
                    owner=self.request.user,
                )
        ws = serializer.save(owner=self.request.user, organization=org, slug=slug)
        WorkspaceMembership.objects.create(workspace=ws, user=self.request.user, role="owner")
        from apps.billing.models import Plan, Subscription

        free_plan = Plan.objects.filter(code="free").first()
        if free_plan:
            Subscription.objects.get_or_create(workspace=ws, defaults={"plan": free_plan, "status": "active"})
        log_audit("workspace.created", "workspace", ws.id, actor=self.request.user, workspace_id=ws.id, request=self.request)

    @action(detail=True, methods=["get"])
    def members(self, request, pk=None):
        ws = self.get_object()
        qs = WorkspaceMembership.objects.filter(workspace=ws).select_related("user", "custom_role")
        return Response(WorkspaceMembershipSerializer(qs, many=True).data)

    @action(detail=True, methods=["patch", "delete"], url_path=r"members/(?P<member_id>[^/.]+)")
    def manage_member(self, request, pk=None, member_id=None):
        ws = self.get_object()
        if not has_workspace_role(request.user, ws.id, "admin"):
            return Response({"detail": "Admin or Owner role required."}, status=status.HTTP_403_FORBIDDEN)
        member = WorkspaceMembership.objects.filter(workspace=ws, id=member_id).select_related("user").first()
        if not member:
            return Response({"detail": "Member not found."}, status=status.HTTP_404_NOT_FOUND)

        if request.method == "DELETE":
            if member.role == "owner":
                owner_count = WorkspaceMembership.objects.filter(workspace=ws, role="owner").count()
                if owner_count <= 1:
                    return Response({"detail": "Cannot remove the sole workspace owner. Transfer ownership first."}, status=status.HTTP_400_BAD_REQUEST)
            email = member.user.email
            member.delete()
            log_audit("workspace.member_removed", "workspace_member", member_id, actor=request.user, workspace_id=ws.id, metadata={"email": email}, request=request)
            return Response(status=status.HTTP_204_NO_CONTENT)

        new_role = request.data.get("role", member.role)
        custom_role_id = request.data.get("custom_role")
        if member.role == "owner" and new_role != "owner":
            owner_count = WorkspaceMembership.objects.filter(workspace=ws, role="owner").count()
            if owner_count <= 1:
                return Response({"detail": "Cannot demote the sole workspace owner. Use ownership transfer instead."}, status=status.HTTP_400_BAD_REQUEST)
        if new_role == "owner" and not has_workspace_role(request.user, ws.id, "owner"):
            return Response({"detail": "Only an Owner can assign the Owner role."}, status=status.HTTP_403_FORBIDDEN)
        member.role = new_role
        if custom_role_id:
            member.custom_role_id = custom_role_id
        elif new_role != "custom":
            member.custom_role = None
        member.save()
        log_audit("workspace.member_role_updated", "workspace_member", member.id, actor=request.user, workspace_id=ws.id, metadata={"role": new_role}, request=request)
        return Response(WorkspaceMembershipSerializer(member).data)

    @action(detail=True, methods=["post"])
    def invite(self, request, pk=None):
        ws = self.get_object()
        if not has_workspace_role(request.user, ws.id, "admin"):
            return Response({"detail": "Admin or Owner role required to invite members."}, status=status.HTTP_403_FORBIDDEN)
        email = str(request.data.get("email", "")).strip().lower()
        role = request.data.get("role", "editor")
        if not email:
            return Response({"detail": "Email is required."}, status=status.HTTP_400_BAD_REQUEST)
        if WorkspaceMembership.objects.filter(workspace=ws, user__email__iexact=email).exists():
            return Response({"detail": "This user is already a member of the workspace."}, status=status.HTTP_400_BAD_REQUEST)

        # Enforce transactional team seat limit
        assert_team_member_quota(ws)

        smtp_ok = _smtp_configured()
        inv = WorkspaceInvitation.objects.create(
            workspace=ws,
            email=email,
            role=role,
            invited_by=request.user,
            email_delivery_status="sent" if smtp_ok else "manual_link_only",
        )
        existing = User.objects.filter(email=email).first()
        if existing:
            Notification.objects.create(
                user=existing,
                workspace=ws,
                title=f"Invitation to join {ws.name}",
                body=f"{request.user.email} invited you as {role}.",
                category="invitation",
                link=f"/invite/{inv.token}",
            )
        log_audit("workspace.invite", "workspace_invitation", inv.id, actor=request.user, workspace_id=ws.id, metadata={"email": email, "role": role}, request=request)
        data = WorkspaceInvitationSerializer(inv).data
        data["note"] = (
            "Invitation email sent."
            if smtp_ok
            else "SMTP is not configured. Share the copyable invite link directly with your teammate."
        )
        return Response(data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["get"])
    def invitations(self, request, pk=None):
        ws = self.get_object()
        qs = WorkspaceInvitation.objects.filter(workspace=ws).order_by("-created_at")
        return Response(WorkspaceInvitationSerializer(qs, many=True).data)

    @action(detail=True, methods=["post"], url_path=r"invitations/(?P<inv_id>[^/.]+)/revoke")
    def revoke_invitation(self, request, pk=None, inv_id=None):
        ws = self.get_object()
        if not has_workspace_role(request.user, ws.id, "admin"):
            return Response({"detail": "Admin or Owner role required."}, status=status.HTTP_403_FORBIDDEN)
        inv = WorkspaceInvitation.objects.filter(workspace=ws, id=inv_id).first()
        if not inv:
            return Response({"detail": "Invitation not found."}, status=status.HTTP_404_NOT_FOUND)
        inv.status = "revoked"
        inv.save(update_fields=["status"])
        log_audit("workspace.invite_revoked", "workspace_invitation", inv.id, actor=request.user, workspace_id=ws.id, request=request)
        return Response(WorkspaceInvitationSerializer(inv).data)

    @action(detail=True, methods=["post"], url_path="transfer-ownership")
    def transfer_ownership(self, request, pk=None):
        ws = self.get_object()
        if ws.owner_id != request.user.id and not request.user.is_superuser:
            return Response({"detail": "Only the current workspace owner can initiate ownership transfer."}, status=status.HTTP_403_FORBIDDEN)
        password = str(request.data.get("password") or request.data.get("current_password") or "")
        if not request.user.check_password(password):
            return Response({"detail": "Password re-authentication failed."}, status=status.HTTP_403_FORBIDDEN)
        target_email = str(request.data.get("to_email", "")).strip().lower()
        target_member = WorkspaceMembership.objects.select_related("user").filter(
            workspace=ws, user__email__iexact=target_email
        ).first()
        if not target_member:
            return Response({"detail": "Recipient must already be a member of this workspace."}, status=status.HTTP_400_BAD_REQUEST)
        if target_member.user_id == request.user.id:
            return Response({"detail": "You are already the workspace owner."}, status=status.HTTP_400_BAD_REQUEST)

        OwnershipTransferRequest.objects.filter(workspace=ws, status="pending").update(status="cancelled")
        tr = OwnershipTransferRequest.objects.create(
            workspace=ws,
            from_user=request.user,
            to_user=target_member.user,
        )
        Notification.objects.create(
            user=target_member.user,
            workspace=ws,
            title=f"Ownership Transfer Request for {ws.name}",
            body=f"{request.user.email} requested to transfer ownership of {ws.name} to you.",
            category="governance",
            link="/app/team",
        )
        log_audit("workspace.ownership_transfer_initiated", "workspace", ws.id, actor=request.user, workspace_id=ws.id, metadata={"to": target_email}, request=request)
        return Response(OwnershipTransferSerializer(tr).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["get"], url_path="ownership-transfers")
    def list_ownership_transfers(self, request, pk=None):
        ws = self.get_object()
        qs = OwnershipTransferRequest.objects.filter(workspace=ws).order_by("-created_at")[:20]
        return Response(OwnershipTransferSerializer(qs, many=True).data)

    @action(detail=True, methods=["get"], url_path="audit-logs")
    def audit_logs(self, request, pk=None):
        ws = self.get_object()
        qs = AuditLog.objects.filter(workspace_id=ws.id).select_related("actor")
        q = (request.query_params.get("q") or "").strip()
        action_filter = (request.query_params.get("action") or "").strip()
        if action_filter:
            qs = qs.filter(action__icontains=action_filter)
        if q:
            qs = qs.filter(Q(action__icontains=q) | Q(resource_type__icontains=q) | Q(actor__email__icontains=q))
        rows = [
            {
                "id": str(log.id),
                "action": log.action,
                "resource_type": log.resource_type,
                "resource_id": log.resource_id,
                "actor_email": log.actor.email if log.actor else "System",
                "status": log.status,
                "ip_address": log.ip_address,
                "metadata": log.metadata,
                "created_at": log.created_at.isoformat(),
            }
            for log in qs[:100]
        ]
        return Response(rows)


@api_view(["GET", "POST"])
def accept_invitation_view(request, token: str):
    inv = WorkspaceInvitation.objects.select_related("workspace").filter(token=token).first()
    if not inv:
        return Response({"detail": "Invitation not found."}, status=status.HTTP_404_NOT_FOUND)
    if inv.status != "pending":
        return Response({"detail": f"Invitation is already {inv.status}."}, status=status.HTTP_400_BAD_REQUEST)
    if inv.expires_at <= timezone.now():
        inv.status = "expired"
        inv.save(update_fields=["status"])
        return Response({"detail": "Invitation has expired."}, status=status.HTTP_410_GONE)

    if request.method == "GET":
        return Response(WorkspaceInvitationSerializer(inv).data)

    if request.user.email.lower() != inv.email.lower():
        return Response(
            {"detail": f"This invitation was issued for {inv.email}. Sign in with that email to accept."},
            status=status.HTTP_403_FORBIDDEN,
        )

    with transaction.atomic():
        WorkspaceMembership.objects.get_or_create(
            workspace=inv.workspace,
            user=request.user,
            defaults={"role": inv.role},
        )
        inv.status = "accepted"
        inv.save(update_fields=["status"])
    log_audit("workspace.invite_accepted", "workspace_invitation", inv.id, actor=request.user, workspace_id=inv.workspace_id, request=request)
    return Response(
        {
            "detail": f"Joined workspace '{inv.workspace.name}' as {inv.role}.",
            "workspace": WorkspaceSerializer(inv.workspace, context={"request": request}).data,
        }
    )


@api_view(["POST"])
def accept_ownership_transfer_view(request, token: str):
    tr = OwnershipTransferRequest.objects.select_related("workspace", "from_user", "to_user").filter(
        token=token, status="pending"
    ).first()
    if not tr:
        return Response({"detail": "Ownership transfer request not found or no longer pending."}, status=status.HTTP_404_NOT_FOUND)
    if tr.expires_at <= timezone.now():
        tr.status = "expired"
        tr.save(update_fields=["status"])
        return Response({"detail": "Ownership transfer request has expired."}, status=status.HTTP_410_GONE)
    if tr.to_user_id != request.user.id:
        return Response({"detail": "Only the designated recipient can accept ownership transfer."}, status=status.HTTP_403_FORBIDDEN)

    with transaction.atomic():
        ws = tr.workspace
        ws.owner = tr.to_user
        ws.save(update_fields=["owner"])
        WorkspaceMembership.objects.update_or_create(
            workspace=ws, user=tr.to_user, defaults={"role": "owner"}
        )
        WorkspaceMembership.objects.filter(workspace=ws, user=tr.from_user).update(role="admin")
        tr.status = "accepted"
        tr.save(update_fields=["status"])
    log_audit("workspace.ownership_transferred", "workspace", ws.id, actor=request.user, workspace_id=ws.id, metadata={"from": tr.from_user.email, "to": tr.to_user.email}, request=request)
    return Response({"detail": f"You are now the owner of '{ws.name}'.", "transfer": OwnershipTransferSerializer(tr).data})


class CustomRoleViewSet(viewsets.ModelViewSet):
    serializer_class = CustomRoleSerializer

    def get_queryset(self):
        ws = get_active_workspace(self.request)
        return CustomRole.objects.filter(organization=ws.organization) if ws else CustomRole.objects.none()

    def perform_create(self, serializer):
        ws = get_active_workspace(self.request)
        if not ws or not has_workspace_role(self.request.user, ws.id, "admin"):
            raise PermissionDenied("Admin or Owner role required to create custom roles.")
        if not check_feature_entitlement(ws, "custom_roles"):
            raise PermissionDenied("Custom roles require the Business or Enterprise plan.")
        serializer.save(organization=ws.organization)


class ResourcePermissionViewSet(viewsets.ModelViewSet):
    serializer_class = ResourcePermissionSerializer

    def get_queryset(self):
        ws = get_active_workspace(self.request)
        return ResourcePermission.objects.filter(workspace=ws).select_related("user") if ws else ResourcePermission.objects.none()

    def perform_create(self, serializer):
        ws = get_active_workspace(self.request)
        if not ws or not has_workspace_role(self.request.user, ws.id, "admin"):
            raise PermissionDenied("Admin or Owner role required to grant resource permissions.")
        obj = serializer.save(workspace=ws, granted_by=self.request.user)
        log_audit("rbac.resource_permission_granted", obj.resource_type, obj.resource_id, actor=self.request.user, workspace_id=ws.id, request=self.request)


class WorkspaceCommentViewSet(viewsets.ModelViewSet):
    serializer_class = WorkspaceCommentSerializer

    def get_queryset(self):
        ws = get_active_workspace(self.request)
        if not ws:
            return WorkspaceComment.objects.none()
        qs = WorkspaceComment.objects.filter(workspace=ws).select_related("author")
        rtype = self.request.query_params.get("resource_type")
        rid = self.request.query_params.get("resource_id")
        if rtype:
            qs = qs.filter(resource_type=rtype)
        if rid:
            qs = qs.filter(resource_id=rid)
        return qs

    def perform_create(self, serializer):
        ws = get_active_workspace(self.request)
        if not ws:
            raise PermissionDenied("Active workspace required.")
        body = serializer.validated_data.get("body", "")
        # Extract @email mentions and notify workspace members
        mentioned_emails = set(re.findall(r"@([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})", body))
        valid_mentions = []
        if mentioned_emails:
            members = WorkspaceMembership.objects.select_related("user").filter(
                workspace=ws, user__email__in=mentioned_emails
            )
            for m in members:
                valid_mentions.append(m.user.email)
                if m.user_id != self.request.user.id:
                    Notification.objects.create(
                        user=m.user,
                        workspace=ws,
                        title=f"Mentioned by {self.request.user.full_name or self.request.user.email}",
                        body=body[:240],
                        category="mention",
                        link="/app/team",
                    )
        obj = serializer.save(workspace=ws, author=self.request.user, mentions=valid_mentions)
        log_audit("collaboration.comment_created", obj.resource_type, obj.resource_id or str(obj.id), actor=self.request.user, workspace_id=ws.id, request=self.request)

    @action(detail=True, methods=["post"])
    def resolve(self, request, pk=None):
        c = self.get_object()
        c.status = "open" if c.status == "resolved" else "resolved"
        c.save(update_fields=["status"])
        return Response(WorkspaceCommentSerializer(c).data)


class TeamViewSet(viewsets.ModelViewSet):
    serializer_class = TeamSerializer

    def get_queryset(self):
        if self.request.user.is_superuser:
            return Team.objects.all()
        return Team.objects.filter(organization__workspaces__memberships__user=self.request.user).distinct()


class NotificationViewSet(viewsets.ModelViewSet):
    serializer_class = NotificationSerializer

    def get_queryset(self):
        return Notification.objects.filter(user=self.request.user)

    @action(detail=False, methods=["post"])
    def mark_all_read(self, request):
        Notification.objects.filter(user=request.user, is_read=False).update(is_read=True)
        return Response({"detail": "All notifications marked as read."})
