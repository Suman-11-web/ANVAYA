"""Serializers for accounts, auth, 2FA, sessions, workspaces, organizations, teams, RBAC, agency, and collaboration."""
import secrets
from django.db import transaction
from django.utils.text import slugify
from rest_framework import serializers
from apps.accounts.models import (
    CustomRole,
    EmailChangeRequest,
    LoginHistory,
    Notification,
    OAuthAccount,
    Organization,
    OwnershipTransferRequest,
    ResourcePermission,
    Team,
    User,
    UserSession,
    Workspace,
    WorkspaceComment,
    WorkspaceInvitation,
    WorkspaceMembership,
)


class UserSerializer(serializers.ModelSerializer):
    has_usable_password = serializers.SerializerMethodField()
    recovery_codes_remaining = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            "id",
            "email",
            "full_name",
            "avatar_url",
            "locale",
            "timezone_name",
            "date_format",
            "theme_preference",
            "accessibility_prefs",
            "notification_prefs",
            "is_email_verified",
            "totp_enabled",
            "has_usable_password",
            "recovery_codes_remaining",
            "is_superuser",
            "is_staff",
            "created_at",
        ]
        read_only_fields = [
            "id",
            "email",
            "is_email_verified",
            "totp_enabled",
            "is_superuser",
            "is_staff",
            "created_at",
        ]

    def get_has_usable_password(self, obj):
        return obj.has_usable_password()

    def get_recovery_codes_remaining(self, obj):
        return obj.recovery_codes.filter(used_at__isnull=True).count()


class RegisterSerializer(serializers.Serializer):
    email = serializers.EmailField()
    password = serializers.CharField(min_length=8, write_only=True)
    full_name = serializers.CharField(max_length=160, required=False, allow_blank=True, default="")
    organization_name = serializers.CharField(max_length=160, required=False, allow_blank=True, default="")

    def validate_email(self, value):
        if User.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError("An account with this email already exists.")
        return value.lower()

    @transaction.atomic
    def create(self, validated_data):
        user = User.objects.create_user(
            email=validated_data["email"],
            password=validated_data["password"],
            full_name=validated_data.get("full_name", ""),
            email_verification_token=secrets.token_urlsafe(32),
        )
        base_name = validated_data.get("organization_name") or validated_data.get("full_name") or user.email.split("@")[0]
        base_slug = slugify(base_name)[:40] or "workspace"
        unique_suffix = secrets.token_hex(3)

        org = Organization.objects.create(
            name=f"{base_name} Organization",
            slug=f"{base_slug}-{unique_suffix}",
            owner=user,
        )
        ws = Workspace.objects.create(
            organization=org,
            name=f"{base_name}'s Workspace",
            slug=f"{base_slug}-ws-{unique_suffix}",
            workspace_type="personal",
            owner=user,
        )
        WorkspaceMembership.objects.create(workspace=ws, user=user, role="owner")

        from apps.billing.models import Plan, Subscription

        free_plan = Plan.objects.filter(code="free").first()
        if free_plan:
            Subscription.objects.create(workspace=ws, plan=free_plan, status="active")

        return user


class OrganizationSerializer(serializers.ModelSerializer):
    workspace_count = serializers.IntegerField(source="workspaces.count", read_only=True)
    slug = serializers.SlugField(required=False, allow_blank=True)

    class Meta:
        model = Organization
        fields = [
            "id",
            "name",
            "slug",
            "description",
            "logo_url",
            "owner",
            "is_agency",
            "is_archived",
            "archived_at",
            "branding",
            "settings",
            "workspace_count",
            "created_at",
        ]
        read_only_fields = ["id", "owner", "archived_at", "created_at"]


class WorkspaceSerializer(serializers.ModelSerializer):
    organization_name = serializers.CharField(source="organization.name", read_only=True)
    member_count = serializers.IntegerField(source="memberships.count", read_only=True)
    user_role = serializers.SerializerMethodField()
    slug = serializers.SlugField(required=False, allow_blank=True)
    organization = serializers.PrimaryKeyRelatedField(queryset=Organization.objects.all(), required=False)

    class Meta:
        model = Workspace
        fields = [
            "id",
            "organization",
            "organization_name",
            "name",
            "slug",
            "workspace_type",
            "owner",
            "client_name",
            "client_contact_email",
            "client_status",
            "client_notes",
            "is_archived",
            "archived_at",
            "branding",
            "custom_limits",
            "storage_used_bytes",
            "member_count",
            "user_role",
            "created_at",
        ]
        read_only_fields = ["id", "owner", "storage_used_bytes", "archived_at", "created_at"]

    def get_user_role(self, obj):
        req = self.context.get("request")
        if not req or not req.user.is_authenticated:
            return None
        m = obj.memberships.filter(user=req.user).first()
        return m.role if m else ("superadmin" if req.user.is_superuser else None)


class CustomRoleSerializer(serializers.ModelSerializer):
    class Meta:
        model = CustomRole
        fields = ["id", "organization", "name", "description", "permissions", "created_at"]
        read_only_fields = ["id", "created_at"]


class WorkspaceMembershipSerializer(serializers.ModelSerializer):
    user_email = serializers.EmailField(source="user.email", read_only=True)
    user_name = serializers.CharField(source="user.full_name", read_only=True)
    custom_role_name = serializers.CharField(source="custom_role.name", read_only=True, default="")

    class Meta:
        model = WorkspaceMembership
        fields = ["id", "workspace", "user", "user_email", "user_name", "role", "custom_role", "custom_role_name", "joined_at"]
        read_only_fields = ["id", "joined_at"]


class WorkspaceInvitationSerializer(serializers.ModelSerializer):
    workspace_name = serializers.CharField(source="workspace.name", read_only=True)
    invited_by_email = serializers.EmailField(source="invited_by.email", read_only=True)
    invite_url = serializers.SerializerMethodField()

    class Meta:
        model = WorkspaceInvitation
        fields = [
            "id",
            "workspace",
            "workspace_name",
            "email",
            "role",
            "status",
            "email_delivery_status",
            "invited_by_email",
            "invite_url",
            "expires_at",
            "created_at",
        ]
        read_only_fields = ["id", "status", "email_delivery_status", "expires_at", "created_at"]

    def get_invite_url(self, obj):
        return f"/invite/{obj.token}"


class ResourcePermissionSerializer(serializers.ModelSerializer):
    user_email = serializers.EmailField(source="user.email", read_only=True)
    user_name = serializers.CharField(source="user.full_name", read_only=True)

    class Meta:
        model = ResourcePermission
        fields = [
            "id",
            "workspace",
            "user",
            "user_email",
            "user_name",
            "resource_type",
            "resource_id",
            "permission_level",
            "created_at",
        ]
        read_only_fields = ["id", "workspace", "created_at"]


class OwnershipTransferSerializer(serializers.ModelSerializer):
    workspace_name = serializers.CharField(source="workspace.name", read_only=True)
    from_email = serializers.EmailField(source="from_user.email", read_only=True)
    to_email = serializers.EmailField(source="to_user.email", read_only=True)

    class Meta:
        model = OwnershipTransferRequest
        fields = [
            "id",
            "workspace",
            "workspace_name",
            "from_user",
            "from_email",
            "to_user",
            "to_email",
            "token",
            "status",
            "expires_at",
            "created_at",
        ]
        read_only_fields = ["id", "token", "status", "expires_at", "created_at"]


class WorkspaceCommentSerializer(serializers.ModelSerializer):
    author_email = serializers.EmailField(source="author.email", read_only=True)
    author_name = serializers.CharField(source="author.full_name", read_only=True)

    class Meta:
        model = WorkspaceComment
        fields = [
            "id",
            "workspace",
            "resource_type",
            "resource_id",
            "author",
            "author_email",
            "author_name",
            "body",
            "mentions",
            "status",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "workspace", "author", "mentions", "created_at", "updated_at"]


class TeamSerializer(serializers.ModelSerializer):
    member_count = serializers.IntegerField(source="members.count", read_only=True)

    class Meta:
        model = Team
        fields = ["id", "organization", "name", "description", "member_count", "created_at"]
        read_only_fields = ["id", "created_at"]


class LoginHistorySerializer(serializers.ModelSerializer):
    class Meta:
        model = LoginHistory
        fields = ["id", "ip_address", "user_agent", "device_label", "success", "created_at"]


class UserSessionSerializer(serializers.ModelSerializer):
    is_current = serializers.SerializerMethodField()

    class Meta:
        model = UserSession
        fields = [
            "id",
            "device_label",
            "ip_address",
            "user_agent",
            "is_revoked",
            "is_current",
            "last_seen_at",
            "created_at",
        ]

    def get_is_current(self, obj):
        req = self.context.get("request")
        if not req:
            return False
        return getattr(req, "current_session_key", None) == obj.session_key


class EmailChangeRequestSerializer(serializers.ModelSerializer):
    class Meta:
        model = EmailChangeRequest
        fields = ["id", "new_email", "status", "expires_at", "created_at"]


class OAuthAccountSerializer(serializers.ModelSerializer):
    class Meta:
        model = OAuthAccount
        fields = ["id", "provider", "email", "linked_at"]


class NotificationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Notification
        fields = ["id", "workspace", "title", "body", "category", "link", "is_read", "created_at"]
        read_only_fields = ["id", "created_at"]
