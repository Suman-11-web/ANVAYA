from django.urls import include, path
from rest_framework.routers import DefaultRouter
from apps.forms_studio.views import (
    FormViewSet,
    SavedComponentViewSet,
    field_types_view,
    insights_report_view,
    overview_layout_view,
    public_form_detail_view,
    public_form_submit_view,
    public_form_upload_view,
    public_offline_sync_view,
    workspace_insights_overview_view,
)

router = DefaultRouter()
router.register("components", SavedComponentViewSet, basename="saved-component")
router.register("", FormViewSet, basename="form")

urlpatterns = [
    path("field-types/", field_types_view, name="field-types"),
    path("insights/overview/", workspace_insights_overview_view, name="insights-overview"),
    path("insights/layout/", overview_layout_view, name="overview-layout"),
    path("insights/report/", insights_report_view, name="insights-report"),
    path("public/<slug:slug>/", public_form_detail_view, name="public-form-detail"),
    path("public/<slug:slug>/upload/", public_form_upload_view, name="public-form-upload"),
    path("public/<slug:slug>/submit/", public_form_submit_view, name="public-form-submit"),
    path("public/<slug:slug>/offline-sync/", public_offline_sync_view, name="public-offline-sync"),
    path("", include(router.urls)),
]
