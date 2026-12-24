from django.urls import include, path
from rest_framework.routers import DefaultRouter
from apps.ecosystem.developer_views import (
    WebhookEndpointViewSet,
    WorkspaceAPIKeyViewSet,
    developer_analytics_view,
    developer_playground_view,
    developer_sdk_examples_view,
)
from apps.ecosystem.domains_views import (
    CustomDomainViewSet,
    resolve_custom_domain_view,
)
from apps.ecosystem.privacy_views import (
    ConsentPolicyViewSet,
    ConsentRecordViewSet,
    DataSubjectRequestViewSet,
    export_subject_data_view,
    privacy_audit_logs_view,
    privacy_center_view,
    privacy_processors_view,
    retention_execute_view,
    retention_logs_view,
    retention_preview_view,
)
from apps.ecosystem.views import (
    BlueprintViewSet,
    DocumentTemplateViewSet,
    InternalApplicationViewSet,
    MarketplaceViewSet,
    WorkspaceFileViewSet,
    anvaya_network_view,
    network_impact_simulate_view,
    network_lineage_view,
    revoke_certificate_view,
    shared_file_download_view,
    verify_certificate_view,
)

router = DefaultRouter()
router.register("applications", InternalApplicationViewSet, basename="application")
router.register("blueprints", BlueprintViewSet, basename="blueprint")
router.register("documents", DocumentTemplateViewSet, basename="document-template")
router.register("files", WorkspaceFileViewSet, basename="workspace-file")
router.register("marketplace", MarketplaceViewSet, basename="marketplace")
router.register("api-keys", WorkspaceAPIKeyViewSet, basename="api-key")
router.register("webhooks", WebhookEndpointViewSet, basename="webhook")
router.register("domains", CustomDomainViewSet, basename="custom-domain")
router.register("privacy/policies", ConsentPolicyViewSet, basename="consent-policy")
router.register("privacy/consents", ConsentRecordViewSet, basename="consent-record")
router.register("privacy/dsr", DataSubjectRequestViewSet, basename="dsr")

urlpatterns = [
    path("network/", anvaya_network_view, name="anvaya-network"),
    path("network/impact-simulate/", network_impact_simulate_view, name="network-impact-simulate"),
    path("network/lineage/", network_lineage_view, name="network-lineage"),
    path("documents/verify/<str:cert_code>/", verify_certificate_view, name="verify-certificate"),
    path("documents/certificates/<str:cert_code>/revoke/", revoke_certificate_view, name="revoke-certificate"),
    path("files/shared/<str:share_token>/", shared_file_download_view, name="shared-file-download"),
    # Developer Console
    path("developer/analytics/", developer_analytics_view, name="developer-analytics"),
    path("developer/playground/", developer_playground_view, name="developer-playground"),
    path("developer/sdk-examples/", developer_sdk_examples_view, name="developer-sdk-examples"),
    # Custom Domains
    path("domains/resolve/", resolve_custom_domain_view, name="resolve-custom-domain"),
    # Privacy Center
    path("privacy/", privacy_center_view, name="privacy-center"),
    path("privacy/export-subject/", export_subject_data_view, name="privacy-export-subject"),
    path("privacy/retention/preview/", retention_preview_view, name="privacy-retention-preview"),
    path("privacy/retention/execute/", retention_execute_view, name="privacy-retention-execute"),
    path("privacy/retention/logs/", retention_logs_view, name="privacy-retention-logs"),
    path("privacy/processors/", privacy_processors_view, name="privacy-processors"),
    path("privacy/audit-logs/", privacy_audit_logs_view, name="privacy-audit-logs"),
    path("", include(router.urls)),
]
