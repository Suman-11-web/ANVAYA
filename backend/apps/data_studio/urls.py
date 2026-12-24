from django.urls import include, path
from rest_framework.routers import DefaultRouter
from apps.data_studio.views import DataRecordViewSet, DataTableViewSet, FormTableMappingViewSet

router = DefaultRouter()
router.register("tables", DataTableViewSet, basename="data-table")
router.register("records", DataRecordViewSet, basename="data-record")
router.register("mappings", FormTableMappingViewSet, basename="form-table-mapping")

urlpatterns = [
    path("", include(router.urls)),
]
