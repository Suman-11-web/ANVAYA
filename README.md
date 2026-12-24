# ANVAYA (अन्वय) — Beyond Forms. Beyond Data.

**Anvaya** is a unified Intelligent Forms, Relational Data Studio, and Workflow Automation SaaS platform designed to run cleanly on **PythonAnywhere Free (Django + DRF + SQLite3 WAL)** and **Vercel Free (React + TypeScript + Vite + PWA)** while remaining 100% portable to **AWS EC2, RDS PostgreSQL, Redis, Celery, WebSockets, and S3**.

---

## 1. Architecture & 20 Unified Modules

| Module | Backend App | Frontend Surface |
|---|---|---|
| **Anvaya Studio** (72+ field types, dnd-kit, safe AST formulas, visual AND/OR/NOT logic) | `apps/forms_studio` | `/app/forms`, `/app/forms/:formId`, `/f/:slug` |
| **Anvaya Intelligence** (Provider-independent AI, Fernet BYOK, Form Generator, Grounded Analyst) | `apps/ai_engine` | `/app/ai` |
| **Anvaya Data Studio** (Relational tables, Grid/Kanban/Gallery, Form-to-Table sync, CSV/XLSX/JSON, Lineage) | `apps/data_studio` | `/app/data` |
| **Anvaya Flow** (React Flow DAG editor, cycle detection, dry-run debugger, SSRF-safe webhooks, human approvals) | `apps/flow_engine` | `/app/flows` |
| **Anvaya Insights** (Recharts BI analytics & funnels) | `apps/forms_studio` | `/app/insights` |
| **Anvaya Network** (Cross-module dependency graph) | `apps/ecosystem` | `/app/network` |
| **Anvaya Simulation Lab & Digital Twin** (Isolated synthetic testing, branch coverage, health score) | `apps/forms_studio` | `/app/simulation` |
| **Anvaya Versions** (Git-inspired snapshots, field diffs, rollback) | `apps/forms_studio` | `/app/versions` |
| **Anvaya Experiments** (A/B conversion testing) | `apps/forms_studio` | `/app/experiments` |
| **Anvaya Applications** (No-code internal portals) | `apps/ecosystem` | `/app/apps` |
| **Anvaya Blueprints** (1-click Form + Table + Flow stacks) | `apps/ecosystem` | `/app/blueprints` |
| **Anvaya Agents** (Scoped AI assistants with human approval queue) | `apps/ai_engine` | `/app/agents` |
| **Anvaya Documents & File Manager** (ReportLab PDF generator + MIME-validated storage) | `apps/ecosystem` | `/app/documents`, `/app/files` |
| **Anvaya Voice** (Web Speech API dictation + text fallback + field extraction) | `apps/ai_engine` | `/app/voice` |
| **Anvaya Marketplace** (Templates & extensions) | `apps/ecosystem` | `/app/marketplace` |
| **Anvaya Developers** (OpenAPI 3 `/api/docs/`, SHA-256 scoped API tokens, HMAC webhooks) | `apps/ecosystem` | `/app/developers` |
| **Anvaya Workspace & Agency** (Orgs, Teams, RBAC, Client workspaces, Custom domains) | `apps/accounts`, `apps/ecosystem` | `/app/team`, `/app/agency`, `/app/domains` |
| **Anvaya Privacy** (Retention, IP anonymization, consent governance) | `apps/ecosystem` | `/app/privacy` |
| **Billing & SampattuPay** (DB-driven `₹0 / ₹299 / ₹999 / Custom`, HMAC server-side webhook verification) | `apps/billing` | `/app/billing`, `/pricing` |
| **Anvaya Console** (Super Admin control plane + reauth-protected SQLite backups & PostgreSQL Migration Studio) | `apps/superadmin` | `/superadmin` |

---

## 2. Local Development (macOS / Linux)

### Backend (Django 5 + DRF + SQLite3 WAL)

```bash
cd /Users/suman/anvaya/backend
source .venv/bin/activate
python manage.py migrate
python manage.py seed_anvaya
python manage.py runserver 8000
```

- Health check: `GET /api/v1/health/`
- Hosting capabilities: `GET /api/v1/capabilities/`
- OpenAPI Swagger UI: `GET /api/docs/`
- Automated test suite (7 end-to-end suites):
  ```bash
  python manage.py test apps.core.tests -v 2
  ```

### Frontend (React 19 + TypeScript + Vite + Tailwind CSS v4)

```bash
cd /Users/suman/anvaya/frontend
npm install
npm run dev
```

Production build check:
```bash
npm run build
```

---

## 3. Initial Free-Tier Deployment

### Backend on PythonAnywhere Free
1. Clone or upload `backend/` to PythonAnywhere and create a Python 3.12 virtualenv (`pip install -r requirements.txt`).
2. Configure environment variables in your WSGI setup:
   - `ANVAYA_HOSTING_ENV=pythonanywhere_free`
   - `DJANGO_DEBUG=False`
   - `DJANGO_SECRET_KEY=<strong-random-key>`
   - `ANVAYA_ENCRYPTION_KEY=<fernet-key>`
   - `DJANGO_ALLOWED_HOSTS=<your-pythonanywhere-domain>`
   - `CORS_ALLOWED_ORIGINS=https://<your-vercel-domain>`
   - `SAMPATTUPAY_MODE=sandbox`
3. Point the PythonAnywhere WSGI configuration to `backend/wsgi_pythonanywhere.py`.
4. Run `python manage.py migrate && python manage.py seed_anvaya && python manage.py collectstatic --noinput`.

### Frontend on Vercel Free (Hobby Plan)
1. Import `frontend/` into Vercel with Framework Preset **Vite** (`npm run build`, output `dist`).
2. Set environment variable `VITE_API_BASE_URL=https://<your-pythonanywhere-domain>`.
3. `frontend/vercel.json` is preconfigured with SPA rewrites and security headers.

### Honest Hosting Capability Boundaries
The `/api/v1/capabilities/` endpoint dynamically detects and surfaces what the current environment supports:
- **PythonAnywhere Free**: SQLite3 WAL database, local file storage, bounded synchronous/manual workflow execution, and bounded polling. Long-running workflow delays cleanly pause with `requires_upgraded_infra` rather than silently failing or pretending a background worker is running.
- **Upgraded AWS / VPS Infrastructure**: Set `DB_ENGINE=postgresql`, `REDIS_URL`, `CELERY_BROKER_URL`, and `AWS_STORAGE_BUCKET_NAME` to unlock PostgreSQL, Celery workers, WebSockets, and S3 without rewriting application code.

---

## 4. Controlled SQLite-to-PostgreSQL Migration Studio

When ready to scale to AWS RDS / PostgreSQL:
1. Open `/superadmin` → **Database & Migration Studio**.
2. Enable **Maintenance Mode** to block non-admin writes.
3. Reauthenticate with your Super Admin password to generate a **SHA-256 verified SQLite backup**.
4. Generate the controlled PostgreSQL cutover checklist (`POST /api/v1/superadmin/database/plan-pg-migration/`), verify row counts on the target PostgreSQL instance, switch `DB_ENGINE=postgresql`, and disable Maintenance Mode.

---

## 5. Security Guarantees

- **Zero unsafe `eval()`**: All formulas and conditional rules run through a strict Python AST allowlist (`apps/core/expressions.py`) and safe client-side evaluator.
- **Multi-tenant RBAC isolation**: Every workspace-scoped API verifies membership via `X-Workspace-ID`; cross-tenant access returns `404`.
- **Encrypted BYOK**: User AI keys are encrypted at rest with Fernet and only masked previews are returned to the browser.
- **SSRF & Upload Guards**: Outbound webhooks reject loopback/private/link-local targets; file uploads enforce MIME and size limits.
- **Billing Integrity**: Paid subscriptions activate exclusively after server-side HMAC-SHA256 webhook verification from SampattuPay, never from frontend redirect parameters.
