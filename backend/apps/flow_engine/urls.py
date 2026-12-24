from django.urls import include, path
from rest_framework.routers import DefaultRouter
from apps.flow_engine.views import ApprovalTaskViewSet, WorkflowExecutionViewSet, WorkflowViewSet

router = DefaultRouter()
router.register("workflows", WorkflowViewSet, basename="workflow")
router.register("executions", WorkflowExecutionViewSet, basename="workflow-execution")
router.register("approvals", ApprovalTaskViewSet, basename="approval-task")

urlpatterns = [
    path("", include(router.urls)),
]
