"""Views for Anvaya Flow: Workflows, Executions, Debugger, Dry-Run, Replay, and Approval Tasks."""
from django.utils import timezone
from rest_framework import serializers, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.accounts.permissions import get_active_workspace
from apps.flow_engine.models import ApprovalTask, NodeExecutionLog, Workflow, WorkflowExecution
from apps.flow_engine.runner import detect_workflow_cycles, execute_workflow


class NodeExecutionLogSerializer(serializers.ModelSerializer):
    class Meta:
        model = NodeExecutionLog
        fields = ["id", "node_id", "node_type", "node_label", "status", "input_data", "output_data", "error", "duration_ms", "executed_at"]


class WorkflowExecutionSerializer(serializers.ModelSerializer):
    node_logs = NodeExecutionLogSerializer(many=True, read_only=True)
    workflow_name = serializers.CharField(source="workflow.name", read_only=True)

    class Meta:
        model = WorkflowExecution
        fields = [
            "id",
            "workflow",
            "workflow_name",
            "status",
            "is_dry_run",
            "trigger_payload",
            "context_data",
            "error_message",
            "duration_ms",
            "started_at",
            "finished_at",
            "node_logs",
        ]


class WorkflowSerializer(serializers.ModelSerializer):
    execution_count = serializers.IntegerField(source="executions.count", read_only=True)

    class Meta:
        model = Workflow
        fields = [
            "id",
            "workspace",
            "name",
            "description",
            "status",
            "trigger_type",
            "trigger_config",
            "nodes",
            "edges",
            "version",
            "execution_count",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "workspace", "created_at", "updated_at"]


class ApprovalTaskSerializer(serializers.ModelSerializer):
    workflow_name = serializers.CharField(source="execution.workflow.name", read_only=True)

    class Meta:
        model = ApprovalTask
        fields = ["id", "execution", "workflow_name", "node_id", "title", "payload_preview", "status", "decision_note", "created_at", "decided_at"]


class WorkflowViewSet(viewsets.ModelViewSet):
    serializer_class = WorkflowSerializer

    def get_queryset(self):
        ws = get_active_workspace(self.request)
        return Workflow.objects.filter(workspace=ws) if ws else Workflow.objects.none()

    def perform_create(self, serializer):
        ws = get_active_workspace(self.request)
        nodes = serializer.validated_data.get("nodes") or []
        edges = serializer.validated_data.get("edges") or []
        if detect_workflow_cycles(nodes, edges):
            raise serializers.ValidationError({"edges": "Workflow graph contains a cycle."})
        serializer.save(workspace=ws, created_by=self.request.user)

    def perform_update(self, serializer):
        wf = self.get_object()
        nodes = serializer.validated_data.get("nodes", wf.nodes)
        edges = serializer.validated_data.get("edges", wf.edges)
        new_status = serializer.validated_data.get("status", wf.status)
        if detect_workflow_cycles(nodes, edges):
            raise serializers.ValidationError({"edges": "Workflow graph contains a cycle."})
        if new_status == "active" and not nodes:
            raise serializers.ValidationError({"nodes": "Cannot activate an empty workflow. Add at least one trigger and action node."})
        serializer.save(version=wf.version + 1)

    @action(detail=True, methods=["post"])
    def validate(self, request, pk=None):
        wf = self.get_object()
        nodes = request.data.get("nodes", wf.nodes) or []
        edges = request.data.get("edges", wf.edges) or []
        errors = []
        warnings = []
        if not nodes:
            errors.append("Workflow has no nodes.")
        if detect_workflow_cycles(nodes, edges):
            errors.append("Workflow graph contains a cycle.")
        node_ids = {n.get("id") for n in nodes if isinstance(n, dict)}
        triggers = [n for n in nodes if (n.get("type") or n.get("data", {}).get("nodeType")) == "trigger"]
        if not triggers:
            warnings.append("No explicit trigger node found; execution will start from zero-in-degree nodes.")
        connected = set()
        for e in edges:
            if e.get("source") in node_ids and e.get("target") in node_ids:
                connected.add(e.get("source"))
                connected.add(e.get("target"))
        if len(nodes) > 1:
            for n in nodes:
                if n.get("id") not in connected:
                    warnings.append(f"Node '{n.get('data', {}).get('label', n.get('id'))}' is disconnected.")
        for n in nodes:
            ntype = n.get("type") or n.get("data", {}).get("nodeType")
            ndata = n.get("data", {})
            if ntype == "webhook" and not ndata.get("url"):
                errors.append(f"Webhook node '{ndata.get('label', n.get('id'))}' is missing a target URL.")
            if ntype == "send_email" and not ndata.get("to"):
                warnings.append(f"Email node '{ndata.get('label', n.get('id'))}' has no recipient configured.")
        return Response({"valid": len(errors) == 0, "errors": errors, "warnings": warnings})

    @action(detail=True, methods=["post"])
    def duplicate(self, request, pk=None):
        orig = self.get_object()
        copy_wf = Workflow.objects.create(
            workspace=orig.workspace,
            created_by=request.user,
            name=f"{orig.name} (Copy)",
            description=orig.description,
            status="draft",
            trigger_type=orig.trigger_type,
            trigger_config=orig.trigger_config,
            nodes=orig.nodes,
            edges=orig.edges,
        )
        return Response(WorkflowSerializer(copy_wf).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["post"])
    def execute(self, request, pk=None):
        wf = self.get_object()
        is_dry_run = bool(request.data.get("is_dry_run", False))
        payload = request.data.get("payload", {})
        ex = execute_workflow(wf, payload, is_dry_run=is_dry_run, triggered_by=request.user)
        return Response(WorkflowExecutionSerializer(ex).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["get"])
    def executions(self, request, pk=None):
        wf = self.get_object()
        qs = wf.executions.prefetch_related("node_logs")[:50]
        return Response(WorkflowExecutionSerializer(qs, many=True).data)


class WorkflowExecutionViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = WorkflowExecutionSerializer

    def get_queryset(self):
        ws = get_active_workspace(self.request)
        return WorkflowExecution.objects.filter(workflow__workspace=ws).prefetch_related("node_logs") if ws else WorkflowExecution.objects.none()

    @action(detail=True, methods=["post"])
    def replay(self, request, pk=None):
        orig = self.get_object()
        is_dry_run = bool(request.data.get("is_dry_run", True))
        ex = execute_workflow(orig.workflow, orig.trigger_payload, is_dry_run=is_dry_run, triggered_by=request.user)
        return Response(WorkflowExecutionSerializer(ex).data, status=status.HTTP_201_CREATED)


class ApprovalTaskViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = ApprovalTaskSerializer

    def get_queryset(self):
        ws = get_active_workspace(self.request)
        return ApprovalTask.objects.filter(workspace=ws) if ws else ApprovalTask.objects.none()

    @action(detail=True, methods=["post"])
    def decide(self, request, pk=None):
        task = self.get_object()
        decision = str(request.data.get("decision", "")).lower()
        if decision not in ("approved", "rejected"):
            return Response({"detail": "Decision must be 'approved' or 'rejected'."}, status=status.HTTP_400_BAD_REQUEST)
        task.status = decision
        task.decided_by = request.user
        task.decision_note = request.data.get("note", "")
        task.decided_at = timezone.now()
        task.save()

        ex = task.execution
        ex.status = "completed" if decision == "approved" else "cancelled"
        ex.finished_at = timezone.now()
        ex.save()
        return Response(ApprovalTaskSerializer(task).data)
