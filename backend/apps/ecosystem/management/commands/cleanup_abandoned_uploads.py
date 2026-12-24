"""Management command to safely clean up abandoned unattached public form uploads."""
from django.core.management.base import BaseCommand
from apps.ecosystem.services import cleanup_abandoned_uploads


class Command(BaseCommand):
    help = "Delete unattached public-form WorkspaceFile uploads older than --hours and reclaim workspace quota."

    def add_arguments(self, parser):
        parser.add_argument("--hours", type=int, default=24, help="Minimum age in hours (default: 24)")

    def handle(self, *args, **options):
        res = cleanup_abandoned_uploads(max_age_hours=options["hours"])
        self.stdout.write(
            self.style.SUCCESS(
                f"Cleaned up {res['deleted_files']} abandoned upload(s), reclaimed {res['reclaimed_bytes']} bytes."
            )
        )
