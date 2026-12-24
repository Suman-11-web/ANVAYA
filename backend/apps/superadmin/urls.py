from django.urls import path
from apps.superadmin.views import (
    create_database_backup_view,
    database_studio_status_view,
    manage_ai_providers_view,
    manage_plans_view,
    manage_system_controls_view,
    manage_users_view,
    plan_postgresql_migration_view,
    platform_overview_view,
)

urlpatterns = [
    path("overview/", platform_overview_view, name="superadmin-overview"),
    path("users/", manage_users_view, name="superadmin-users"),
    path("plans/", manage_plans_view, name="superadmin-plans"),
    path("ai-providers/", manage_ai_providers_view, name="superadmin-ai-providers"),
    path("database/", database_studio_status_view, name="superadmin-database"),
    path("database/backup/", create_database_backup_view, name="superadmin-database-backup"),
    path("database/plan-pg-migration/", plan_postgresql_migration_view, name="superadmin-pg-migration"),
    path("controls/", manage_system_controls_view, name="superadmin-controls"),
]
