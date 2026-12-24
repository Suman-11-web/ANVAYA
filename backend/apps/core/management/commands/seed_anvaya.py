"""Management command to seed initial ANVAYA plans, AI providers, feature flags, templates, and blueprints."""
from django.core.management.base import BaseCommand
from apps.ai_engine.models import AIProviderConfig
from apps.billing.models import Plan
from apps.core.models import FeatureFlag
from apps.ecosystem.models import Blueprint, MarketplaceItem


class Command(BaseCommand):
    help = "Seed initial Anvaya plans, AI provider registry, feature flags, marketplace templates, and blueprints."

    def handle(self, *args, **options):
        plans = [
            {
                "code": "free",
                "name": "Anvaya Free",
                "tagline": "₹0 forever — Build intelligent forms & start collecting structured data",
                "price_inr_monthly": 0,
                "is_custom_pricing": False,
                "sort_order": 1,
                "monthly_response_limit": 1000,
                "storage_limit_mb": 100,
                "ai_credits_monthly": 50,
                "workflow_runs_monthly": 100,
                "max_team_members": 1,
                "api_requests_monthly": 1000,
                "features": {
                    "field_types_60_plus": True,
                    "conditional_logic": True,
                    "calculations": True,
                    "byok_ai": True,
                    "spreadsheet_view": True,
                    "qr_and_embeds": True,
                    "simulation_lab": False,
                    "version_control": False,
                    "workflow_automation": False,
                    "relational_databases": False,
                    "internal_apps": False,
                    "agency_whitelabel": False,
                },
            },
            {
                "code": "pro",
                "name": "Anvaya Pro",
                "tagline": "₹299/month — AI forms, voice, workflows, Simulation Lab & version control",
                "price_inr_monthly": 299,
                "is_custom_pricing": False,
                "sort_order": 2,
                "monthly_response_limit": 10000,
                "storage_limit_mb": 1024,
                "ai_credits_monthly": 500,
                "workflow_runs_monthly": 2500,
                "max_team_members": 5,
                "api_requests_monthly": 25000,
                "features": {
                    "field_types_60_plus": True,
                    "conditional_logic": True,
                    "calculations": True,
                    "byok_ai": True,
                    "spreadsheet_view": True,
                    "qr_and_embeds": True,
                    "simulation_lab": True,
                    "version_control": True,
                    "workflow_automation": True,
                    "voice_forms": True,
                    "offline_pwa": True,
                    "experiments_ab": True,
                    "pdf_certificates": True,
                    "signed_webhooks": True,
                    "relational_databases": False,
                    "internal_apps": False,
                    "agency_whitelabel": False,
                },
            },
            {
                "code": "business",
                "name": "Anvaya Business",
                "tagline": "₹999/month — Relational Data Studio, Internal Apps, AI Agents & Agency Suite",
                "price_inr_monthly": 999,
                "is_custom_pricing": False,
                "sort_order": 3,
                "monthly_response_limit": 50000,
                "storage_limit_mb": 10240,
                "ai_credits_monthly": 2500,
                "workflow_runs_monthly": 25000,
                "max_team_members": 25,
                "api_requests_monthly": 250000,
                "features": {
                    "field_types_60_plus": True,
                    "conditional_logic": True,
                    "calculations": True,
                    "byok_ai": True,
                    "spreadsheet_view": True,
                    "qr_and_embeds": True,
                    "simulation_lab": True,
                    "version_control": True,
                    "workflow_automation": True,
                    "voice_forms": True,
                    "offline_pwa": True,
                    "experiments_ab": True,
                    "pdf_certificates": True,
                    "signed_webhooks": True,
                    "relational_databases": True,
                    "internal_apps": True,
                    "ai_agents": True,
                    "digital_twin": True,
                    "blueprints": True,
                    "custom_domains": True,
                    "agency_whitelabel": True,
                },
            },
            {
                "code": "enterprise",
                "name": "Anvaya Enterprise",
                "tagline": "Custom pricing — Dedicated AWS infrastructure, SSO & enterprise governance",
                "price_inr_monthly": 0,
                "is_custom_pricing": True,
                "sort_order": 4,
                "monthly_response_limit": 1000000,
                "storage_limit_mb": 102400,
                "ai_credits_monthly": 50000,
                "workflow_runs_monthly": 500000,
                "max_team_members": 500,
                "api_requests_monthly": 5000000,
                "features": {
                    "all_business_features": True,
                    "dedicated_infrastructure": True,
                    "sso_saml": True,
                    "custom_retention": True,
                    "private_ai": True,
                },
            },
        ]
        for p in plans:
            Plan.objects.update_or_create(code=p["code"], defaults=p)

        providers = [
            ("gemini", "Google Gemini", ["gemini-2.5-flash", "gemini-2.5-pro"]),
            ("openai", "OpenAI", ["gpt-4o-mini", "gpt-4o"]),
            ("anthropic", "Anthropic Claude", ["claude-3-5-sonnet-latest"]),
            ("groq", "Groq", ["llama-3.3-70b-versatile"]),
            ("openrouter", "OpenRouter", ["openai/gpt-4o-mini"]),
            ("mistral", "Mistral", ["mistral-small-latest"]),
            ("deepseek", "DeepSeek", ["deepseek-chat"]),
            ("openai_compatible", "OpenAI-Compatible Custom", []),
        ]
        for code, name, models in providers:
            AIProviderConfig.objects.get_or_create(
                provider=code,
                defaults={"display_name": name, "models_available": models, "default_model": models[0] if models else "", "is_enabled": False, "allow_byok": True},
            )

        flags = [
            ("studio_builder", "Anvaya Studio Visual Builder", True, False, ""),
            ("simulation_lab", "Anvaya Simulation Lab & Digital Twin", True, False, ""),
            ("offline_pwa", "Anvaya Offline PWA Sync", True, False, ""),
            ("voice_forms", "Anvaya Voice Forms (Web Speech API)", True, False, ""),
            ("websocket_collab", "Real-Time WebSocket Collaboration", False, True, "Requires Redis + Django Channels ASGI deployment."),
            ("celery_workers", "Persistent Async Background Workers", False, True, "Requires Redis + Celery worker nodes."),
            ("sandboxed_extensions", "Third-Party Extension Sandbox", False, True, "Requires isolated container/WASM sandbox runtime."),
        ]
        for key, name, enabled, req_infra, note in flags:
            FeatureFlag.objects.get_or_create(
                key=key,
                defaults={"name": name, "is_enabled": enabled, "requires_upgraded_infra": req_infra, "infra_requirement_note": note},
            )

        templates = [
            {
                "slug": "b2b-gst-order-enquiry",
                "title": "B2B Order & GST Enquiry",
                "item_type": "form_template",
                "category": "business",
                "description": "Smart order form with automatic total cost calculation and conditional GSTIN fields for registered businesses.",
                "payload": {
                    "experience_mode": "classic",
                    "fields": [
                        {"key": "company_name", "type": "short_text", "label": "Company / Contact Name", "required": True},
                        {"key": "email", "type": "email", "label": "Work Email", "required": True},
                        {"key": "business_type", "type": "single_choice", "label": "Business Type", "required": True, "options": ["Individual", "Registered Business"]},
                        {"key": "gst_number", "type": "short_text", "label": "GSTIN Number", "required": False},
                        {"key": "quantity", "type": "quantity", "label": "Order Quantity", "required": True, "min": 1},
                        {"key": "unit_price", "type": "currency", "label": "Unit Price (INR)", "required": True, "min": 1},
                        {"key": "total_cost", "type": "calculated", "label": "Total Order Cost (INR)", "formula": "quantity * unit_price"},
                    ],
                    "logic_rules": [
                        {
                            "name": "Require GSTIN for Registered Businesses",
                            "when": {"operator": "AND", "conditions": [{"field": "business_type", "op": "eq", "value": "Registered Business"}]},
                            "then": [{"action": "show", "target": "gst_number"}, {"action": "require", "target": "gst_number"}],
                        }
                    ],
                },
            },
            {
                "slug": "nps-customer-pulse",
                "title": "Customer NPS & Experience Pulse",
                "item_type": "form_template",
                "category": "feedback",
                "description": "Conversational NPS survey with star ratings and open-ended improvement capture.",
                "payload": {
                    "experience_mode": "conversational",
                    "fields": [
                        {"key": "customer_name", "type": "short_text", "label": "Your Name", "required": True},
                        {"key": "nps_score", "type": "nps", "label": "How likely are you to recommend us? (0–10)", "required": True, "min": 0, "max": 10},
                        {"key": "rating", "type": "star_rating", "label": "Product Quality Rating", "required": True},
                        {"key": "feedback", "type": "long_text", "label": "What is one thing we could improve?", "required": False},
                    ],
                    "logic_rules": [],
                },
            },
            {
                "slug": "event-registration-pro",
                "title": "Global Summit Registration",
                "item_type": "form_template",
                "category": "events",
                "description": "Multi-step attendee registration with track selection, dietary notes, and consent.",
                "payload": {
                    "experience_mode": "multi_step",
                    "fields": [
                        {"key": "attendee_name", "type": "short_text", "label": "Full Name", "required": True},
                        {"key": "email", "type": "email", "label": "Email Address", "required": True},
                        {"key": "phone", "type": "phone", "label": "Phone Number", "required": True},
                        {"key": "track", "type": "dropdown", "label": "Conference Track", "required": True, "options": ["AI & Automation", "Product Design", "Cloud Architecture", "Founders"]},
                        {"key": "consent", "type": "consent_checkbox", "label": "I agree to the event code of conduct.", "required": True},
                    ],
                    "logic_rules": [],
                },
            },
        ]
        for t in templates:
            MarketplaceItem.objects.update_or_create(slug=t["slug"], defaults=t)

        blueprints = [
            {
                "slug": "employee-onboarding-suite",
                "name": "Employee Onboarding Blueprint",
                "category": "hr",
                "description": "End-to-end onboarding form + relational Employee Directory table ready for approval workflows.",
                "bundle": {
                    "forms": [
                        {
                            "title": "New Hire Onboarding Intake",
                            "description": "Collect new employee profile, department, start date, and equipment preferences.",
                            "experience_mode": "multi_step",
                            "fields": [
                                {"key": "full_name", "type": "short_text", "label": "Full Name", "required": True},
                                {"key": "email", "type": "email", "label": "Personal Email", "required": True},
                                {"key": "department", "type": "dropdown", "label": "Department", "required": True, "options": ["Engineering", "Design", "Operations", "Sales"]},
                                {"key": "start_date", "type": "date", "label": "Start Date", "required": True},
                                {"key": "laptop", "type": "single_choice", "label": "Preferred Laptop", "required": True, "options": ["MacBook Air M4", "ThinkPad Linux", "Dell XPS"]},
                            ],
                        }
                    ],
                    "tables": [
                        {
                            "name": "Employee Directory",
                            "columns": [
                                {"key": "full_name", "label": "Full Name", "type": "text"},
                                {"key": "email", "label": "Email", "type": "email"},
                                {"key": "department", "label": "Department", "type": "select"},
                                {"key": "start_date", "label": "Start Date", "type": "date"},
                                {"key": "status", "label": "Onboarding Status", "type": "select"},
                            ],
                        }
                    ],
                },
            },
            {
                "slug": "sales-crm-lead-engine",
                "name": "B2B Lead & Quotation Engine",
                "category": "sales",
                "description": "Lead qualification & quote calculator form connected to a Deals CRM table.",
                "bundle": {
                    "forms": [
                        {
                            "title": "Sales Quotation Request",
                            "description": "Automated quote calculator with live total estimate.",
                            "experience_mode": "calculator",
                            "fields": [
                                {"key": "lead_name", "type": "short_text", "label": "Contact Name", "required": True},
                                {"key": "email", "type": "email", "label": "Business Email", "required": True},
                                {"key": "seats", "type": "quantity", "label": "Team Seats", "required": True, "min": 1},
                                {"key": "rate", "type": "currency", "label": "Rate per Seat (INR)", "required": True, "min": 100},
                                {"key": "estimated_total", "type": "calculated", "label": "Estimated Monthly Total (INR)", "formula": "seats * rate"},
                            ],
                        }
                    ],
                    "tables": [
                        {
                            "name": "Sales Deals Pipeline",
                            "columns": [
                                {"key": "lead_name", "label": "Lead", "type": "text"},
                                {"key": "email", "label": "Email", "type": "email"},
                                {"key": "estimated_total", "label": "Deal Value (INR)", "type": "number"},
                                {"key": "stage", "label": "Pipeline Stage", "type": "select"},
                            ],
                        }
                    ],
                },
            },
        ]
        for bp in blueprints:
            Blueprint.objects.update_or_create(slug=bp["slug"], defaults=bp)

        self.stdout.write(self.style.SUCCESS("ANVAYA seed data initialized successfully."))
