"""Session-tracked JWT Authentication enforcing immediate session revocation."""
from django.utils import timezone
from rest_framework import exceptions
from rest_framework_simplejwt.authentication import JWTAuthentication


class SessionTrackedJWTAuthentication(JWTAuthentication):
    """
    Extends SimpleJWT authentication to verify that the token's embedded session_key
    (sid) has not been revoked in UserSession and that the user is active/unsuspended.
    """

    def authenticate(self, request):
        result = super().authenticate(request)
        if result is None:
            return None
        user, validated_token = result

        if not user.is_active or getattr(user, "is_suspended", False):
            raise exceptions.AuthenticationFailed("Account is inactive or suspended.")

        session_key = validated_token.get("sid")
        if session_key:
            from apps.accounts.models import UserSession

            sess = UserSession.objects.filter(session_key=session_key, user=user).first()
            if sess and sess.is_revoked:
                raise exceptions.AuthenticationFailed("This session has been revoked. Please sign in again.")
            if sess:
                request.current_session_key = session_key
                # Throttled last_seen update
                if not sess.last_seen_at or (timezone.now() - sess.last_seen_at).total_seconds() > 60:
                    UserSession.objects.filter(pk=sess.pk).update(last_seen_at=timezone.now())

        return (user, validated_token)
