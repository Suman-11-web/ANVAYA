from django.urls import include, path
from rest_framework.routers import DefaultRouter
from rest_framework_simplejwt.views import TokenRefreshView
from apps.accounts.agency_views import (
    agency_client_detail_view,
    agency_client_portal_view,
    agency_clients_view,
    agency_dashboard_view,
)
from apps.accounts.views import (
    CustomRoleViewSet,
    NotificationViewSet,
    OrganizationViewSet,
    ResourcePermissionViewSet,
    TeamViewSet,
    WorkspaceCommentViewSet,
    WorkspaceViewSet,
    accept_invitation_view,
    accept_ownership_transfer_view,
    account_deactivate_view,
    account_delete_view,
    account_export_view,
    change_password_view,
    disable_2fa_view,
    email_change_confirm_view,
    email_change_request_view,
    login_history_view,
    login_view,
    logout_view,
    me_view,
    oauth_accounts_view,
    oauth_unlink_view,
    password_reset_confirm_view,
    password_reset_request_view,
    regenerate_recovery_codes_view,
    register_view,
    security_activity_view,
    session_revoke_view,
    sessions_list_view,
    sessions_revoke_all_view,
    setup_2fa_view,
    verify_2fa_login_view,
    verify_2fa_view,
)

router = DefaultRouter()
router.register("organizations", OrganizationViewSet, basename="organization")
router.register("workspaces", WorkspaceViewSet, basename="workspace")
router.register("teams", TeamViewSet, basename="team")
router.register("custom-roles", CustomRoleViewSet, basename="custom-role")
router.register("resource-permissions", ResourcePermissionViewSet, basename="resource-permission")
router.register("comments", WorkspaceCommentViewSet, basename="workspace-comment")
router.register("notifications", NotificationViewSet, basename="notification")

urlpatterns = [
    path("register/", register_view, name="auth-register"),
    path("login/", login_view, name="auth-login"),
    path("2fa/login-verify/", verify_2fa_login_view, name="2fa-login-verify"),
    path("logout/", logout_view, name="auth-logout"),
    path("token/refresh/", TokenRefreshView.as_view(), name="token-refresh"),
    path("me/", me_view, name="auth-me"),
    path("password/change/", change_password_view, name="password-change"),
    path("email/change-request/", email_change_request_view, name="email-change-request"),
    path("email/change-confirm/", email_change_confirm_view, name="email-change-confirm"),
    path("password-reset/", password_reset_request_view, name="password-reset"),
    path("password-reset/confirm/", password_reset_confirm_view, name="password-reset-confirm"),
    path("2fa/setup/", setup_2fa_view, name="2fa-setup"),
    path("2fa/verify/", verify_2fa_view, name="2fa-verify"),
    path("2fa/recovery-codes/regenerate/", regenerate_recovery_codes_view, name="2fa-recovery-regenerate"),
    path("2fa/disable/", disable_2fa_view, name="2fa-disable"),
    path("sessions/", sessions_list_view, name="sessions-list"),
    path("sessions/<uuid:session_id>/revoke/", session_revoke_view, name="session-revoke"),
    path("sessions/revoke-all/", sessions_revoke_all_view, name="sessions-revoke-all"),
    path("login-history/", login_history_view, name="login-history"),
    path("security-activity/", security_activity_view, name="security-activity"),
    path("oauth/accounts/", oauth_accounts_view, name="oauth-accounts"),
    path("oauth/unlink/", oauth_unlink_view, name="oauth-unlink"),
    path("export/", account_export_view, name="account-export"),
    path("account/deactivate/", account_deactivate_view, name="account-deactivate"),
    path("account/delete/", account_delete_view, name="account-delete"),
    path("invitations/<str:token>/accept/", accept_invitation_view, name="accept-invitation"),
    path("ownership-transfers/<str:token>/accept/", accept_ownership_transfer_view, name="accept-ownership-transfer"),
    # Agency Console
    path("agency/dashboard/", agency_dashboard_view, name="agency-dashboard"),
    path("agency/clients/", agency_clients_view, name="agency-clients"),
    path("agency/clients/<uuid:client_id>/", agency_client_detail_view, name="agency-client-detail"),
    path("agency/clients/<uuid:client_id>/portal/", agency_client_portal_view, name="agency-client-portal"),
    path("", include(router.urls)),
]
