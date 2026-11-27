# ShopAssist AI — E-Commerce Customer Support, Refund & Escalation Platform

A full-stack e-commerce customer support and refund resolution platform built with **FastAPI**, **React + TypeScript**, **SQLAlchemy / Alembic** (PostgreSQL & SQLite), and an **AI Customer Support Agent** with server-enforced business rules and guardrails.

---

## Key Features

- **Customer Experience**
  - Register, sign in, and log out with JWT authentication (`bcrypt` password hashing).
  - View order details, delivery status, return window eligibility, and step-by-step refund progress.
  - Create support tickets with category, priority, subject, description, and optional order selection.
  - Multi-turn chat interface with the AI Support Agent displaying timestamps, tool-usage indicators, and guardrail badges.
- **AI Support Agent & Guardrails**
  - Tool-calling workflow integrating `get_order_details`, `search_return_policy`, `process_refund`, and `escalate_to_human`.
  - Asks for missing Order IDs before running order/refund tools.
  - Enforces order ownership, delivery status, category return windows, idempotency keys, and the **₹5,000 auto-refund cap** strictly in backend services.
  - Automatically escalates refunds above ₹5,000 for human approval.
  - Defends against prompt-injection attempts and logs audit events for sensitive actions.
- **Internal Support & Escalation Dashboard**
  - Searchable, filterable ticket queue by status, priority, subject, and order ID.
  - Inspect full customer conversation and linked order context.
  - Add private internal staff notes, update ticket status/priority, and approve, reject, or request more info on escalated cases.

---

## Architecture & Design Choices

- **Backend (`backend/`)**: **Python + FastAPI** with Pydantic v2 validation, structured JSON logging (secret-redacted), centralized exception handling, audit logging (`/api/users/audit-logs`), and OpenAPI/Swagger documentation at `/docs`.
- **Database (`backend/app/db/`)**: **PostgreSQL** via Docker Compose (`psycopg`) and **SQLite** fallback for zero-config local evaluation (justified by identical SQLAlchemy 2.0 ORM models and Alembic migrations across both engines, allowing instant local testing without requiring a local Postgres server).
- **AI Agent & RAG (`backend/app/services/ai_agent.py`, `policy_rag.py`)**:
  - **Framework Choice**: Built a lightweight, explicit tool-calling orchestrator (`AgentToolbox`) rather than a heavy framework (e.g., LangChain/CrewAI) so tool permissions, multi-turn Order ID extraction, prompt-injection detection, and deterministic fallbacks stay transparent, testable, and free of hidden prompt chains.
  - **Policy Retrieval (RAG)**: Local markdown document (`backend/data/return_policy.md`) indexed via section-level keyword scoring (`search_return_policy`), keeping policy rules human-inspectable and version-controlled.
  - **Agent Execution**: Defaults to `LLM_MODE=local` (a deterministic tool-calling engine requiring zero paid API keys), with optional `LLM_MODE=openai` support for OpenAI-compatible function calling (tested with Gemini). In both modes, final refund eligibility and execution live exclusively in `refund_service.py`.
- **Frontend (`frontend/`)**: **React 18 + TypeScript + Vite**, responsive across desktop and mobile viewports with loading, empty, validation, and error states.

See detailed diagrams in:
- [docs/architecture.md](docs/architecture.md)
- [docs/database-schema.md](docs/database-schema.md)
- [docs/openapi.json](docs/openapi.json) & [docs/postman_collection.json](docs/postman_collection.json)

---

## Prerequisites

- **Option A (Docker — PostgreSQL + Backend + Frontend)**: Docker & Docker Compose
- **Option B (Local Development)**: Python 3.11+ and Node.js 20+ / npm 10+

---

## Environment Variables

Copy `.env.example` to `.env` before customizing:

```bash
cp .env.example .env
```

| Variable | Default | Description |
|---|---|---|
| `SECRET_KEY` | dev placeholder | JWT signing key (use a long random secret in production) |
| `DATABASE_URL` | `sqlite:///./support_platform.db` | SQLite locally or `postgresql+psycopg://...` for PostgreSQL |
| `CORS_ORIGINS` | `http://localhost:5173,http://localhost:3000` | Allowed frontend origins |
| `LLM_MODE` | `local` | `local` (built-in deterministic tool-calling agent) or `openai` |
| `LLM_API_KEY` | empty | Optional API key when `LLM_MODE=openai` |
| `AUTO_REFUND_LIMIT_INR` | `5000` | Refunds strictly above this amount are escalated to human staff |
| `VITE_API_BASE_URL` | `http://localhost:8000/api` | Backend API URL for the React app |

---

## Quick Start (Local Without Docker)

### 1. Backend Setup, Migrations & Seed Data

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt

# Run Alembic database migrations
alembic upgrade head

# Seed demo users, orders, tickets, refunds, and escalations
python -m app.db.seed

# Start FastAPI server
uvicorn app.main:app --reload --port 8000
```

- API Swagger Docs: `http://localhost:8000/docs`
- Health Check: `http://localhost:8000/api/health`

### 2. Frontend Setup

```powershell
cd frontend
npm install
npm run dev
```

- Web UI: `http://localhost:5173`

---

## Quick Start (Docker Compose with PostgreSQL)

```bash
docker compose up --build
```

- Frontend: `http://localhost:3000`
- Backend API & Swagger: `http://localhost:8000/docs`
- PostgreSQL: `localhost:5432`

---

## Demo Credentials & Seed Scenarios

| Role | Email | Password |
|---|---|---|
| Customer | `alice@example.com` | `Customer123!` |
| Customer | `bob@example.com` | `Customer123!` |
| Support Agent | `agent@shopassist.com` | `Agent123!` |
| Admin | `admin@shopassist.com` | `Admin123!` |

Seeded orders for **Alice (`alice@example.com`)**:
- `ORD-1001` — Wireless Headphones (`electronics`, ₹2,499, delivered 2 days ago) → **Eligible auto-refund**
- `ORD-1002` — 4K Smart Monitor (`electronics`, ₹14,999, delivered 2 days ago) → **Exceeds ₹5,000 → Escalates to human**
- `ORD-1003` — Bluetooth Mechanical Keyboard (`electronics`, ₹3,200, delivered 20 days ago) → **Return window expired**
- `ORD-1004` — Organic Cotton Jacket (`apparel`, ₹1,850, delivered 5 days ago) → **Eligible auto-refund**
- `ORD-1005` — Ceramic Espresso Maker (`home_kitchen`, ₹4,200, `shipped`) → **Not delivered yet**
- `ORD-2001` — Owned by Bob → **Tests customer isolation / safe error**

---

## Running Automated Tests

```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest -v
```

The test suite (`backend/tests/test_assignment_scenarios.py`) verifies:
1. Customer authentication & cross-customer/role access control
2. Ticket creation & multi-turn conversation persistence
3. Missing order ID clarification (no premature tool calls)
4. Eligible refund verification & single refund creation
5. Expired return window rejection
6. Refunds > ₹5,000 escalating for human review & staff approval flow
7. Duplicate refund & idempotency-key protection
8. Prompt-injection resistance across policy, ownership, and ₹5,000 limits
9. Graceful handling of database/tool failures without false success claims (both AI chat and REST API `500` error)
10. External LLM (`LLM_MODE=openai`) cannot bypass backend >₹5,000 escalation guardrails
11. Standalone high-value refunds (`POST /api/refunds`) automatically create a linked Ticket and Escalation for staff review
