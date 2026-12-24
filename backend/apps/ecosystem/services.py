"""Ecosystem file storage quota and abandoned-upload cleanup services."""
from datetime import timedelta
from django.db import transaction
from django.db.models import F
from django.utils import timezone

from apps.accounts.models import Workspace
from apps.billing.entitlements import get_workspace_entitlements
from apps.ecosystem.models import WorkspaceFile


class StorageQuotaExceededError(Exception):
    def __init__(self, limit_mb: int):
        self.limit_mb = limit_mb
        super().__init__(f"Workspace storage quota ({limit_mb} MB) exceeded.")


def create_private_workspace_file(
    *,
    workspace: Workspace,
    upload,
    mime_type: str,
    uploaded_by=None,
    form=None,
    field_key: str = "",
    upload_session_token: str = "",
) -> WorkspaceFile:
    """Atomically verify workspace storage quota with row-level lock and store private file."""
    with transaction.atomic():
        locked_ws = Workspace.objects.select_for_update().get(pk=workspace.pk)
        ent = get_workspace_entitlements(locked_ws)
        quota_bytes = int(ent["storage_limit_mb"]) * 1024 * 1024
        if locked_ws.storage_used_bytes + upload.size > quota_bytes:
            raise StorageQuotaExceededError(int(ent["storage_limit_mb"]))

        # Compute SHA-256 checksum for file integrity verification
        import hashlib
        hasher = hashlib.sha256()
        for chunk in upload.chunks():
            hasher.update(chunk)
        if hasattr(upload, "seek"):
            upload.seek(0)

        wf = WorkspaceFile.objects.create(
            workspace=locked_ws,
            uploaded_by=uploaded_by,
            form=form,
            field_key=field_key,
            upload_session_token=upload_session_token,
            original_name=(upload.name or "upload")[:255],
            file=upload,
            mime_type=mime_type,
            size_bytes=upload.size,
            sha256_checksum=hasher.hexdigest(),
            is_private=True,
        )
        Workspace.objects.filter(pk=locked_ws.pk).update(
            storage_used_bytes=F("storage_used_bytes") + upload.size
        )
        return wf


def cleanup_abandoned_uploads(max_age_hours: int = 24, workspace: Workspace | None = None) -> dict:
    """
    Safely remove unattached public-form uploads older than max_age_hours
    and reclaim workspace storage quota atomically.
    """
    cutoff = timezone.now() - timedelta(hours=max_age_hours)
    qs = WorkspaceFile.objects.filter(
        form__isnull=False,
        response__isnull=True,
        created_at__lt=cutoff,
    )
    if workspace is not None:
        qs = qs.filter(workspace=workspace)

    deleted_count = 0
    reclaimed_bytes = 0
    ws_reclaim: dict = {}

    for wf in qs.iterator():
        size = int(wf.size_bytes or 0)
        ws_id = wf.workspace_id
        try:
            if wf.file:
                wf.file.delete(save=False)
        except Exception:
            pass
        wf.delete()
        deleted_count += 1
        reclaimed_bytes += size
        ws_reclaim[ws_id] = ws_reclaim.get(ws_id, 0) + size

    for ws_id, reclaimed in ws_reclaim.items():
        with transaction.atomic():
            ws = Workspace.objects.select_for_update().filter(pk=ws_id).first()
            if ws:
                ws.storage_used_bytes = max(0, int(ws.storage_used_bytes) - reclaimed)
                ws.save(update_fields=["storage_used_bytes"])

    return {
        "deleted_files": deleted_count,
        "reclaimed_bytes": reclaimed_bytes,
        "cutoff_hours": max_age_hours,
    }
