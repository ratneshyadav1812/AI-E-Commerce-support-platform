# System Architecture — ShopAssist AI Support Platform

## Overview
ShopAssist follows a layered architecture where the **FastAPI backend** acts as the sole authority for authentication, role-based access control, order ownership, refund eligibility, idempotency, and escalation rules. The AI Support Agent orchestrates tool calls (`get_order_details`, `search_return_policy`, `process_refund`, `escalate_to_human`), while all business-rule enforcement happens deterministically inside backend services.

## Architecture Diagram

```mermaid
flowchart TB
    subgraph Client["Frontend (React + TypeScript + Vite)"]
        UI_Auth["Login / Register / Logout"]
        UI_Cust["Customer Dashboard & Order/Refund Tracker"]
        UI_Chat["Ticket Chat UI (AI + Staff Messages)"]
        UI_Staff["Internal Support Dashboard & Escalation Review"]
    end

    subgraph API["Backend API (FastAPI + Pydantic + JWT RBAC)"]
        R_Auth["/api/auth/* & /api/users/*"]
        R_Orders["/api/orders/*"]
        R_Tickets["/api/tickets/* & /messages & /notes"]
        R_Refunds["/api/refunds/*"]
        R_Esc["/api/escalations/*"]
    end

    subgraph Services["Backend Services & Guardrails"]
        S_Agent["AI Customer Support Agent\n(Prompt-Injection Guard + Multi-Turn Context)"]
        S_RAG["Policy RAG Retriever\n(backend/data/return_policy.md)"]
        S_Order["Order Service\n(Ownership & Window Check)"]
        S_Refund["Refund Service\n(Idempotency + ₹5,000 Limit + Simulated Payout)"]
        S_Esc["Escalation Service\n(Human Review & Decisions)"]
        S_Audit["Audit & Structured Logging"]
    end

    subgraph Data["Persistence Layer (PostgreSQL / SQLite + Alembic)"]
        DB[("Users, Orders, Tickets, Messages,\nRefunds, Escalations, InternalNotes, AuditLogs")]
    end

    Client -->|HTTPS REST + Bearer JWT| API
    R_Auth --> S_Audit
    R_Orders --> S_Order
    R_Tickets --> S_Agent
    R_Refunds --> S_Refund
    R_Esc --> S_Esc

    S_Agent -->|Tool 1: get_order_details| S_Order
    S_Agent -->|Tool 2: search_return_policy| S_RAG
    S_Agent -->|Tool 3: process_refund| S_Refund
    S_Agent -->|Tool 4: escalate_to_human| S_Esc

    S_Refund -->|"> ₹5,000"| S_Esc
    S_Refund --> S_Audit
    S_Esc --> S_Audit
    Services --> DB
```

## AI Agent & Human-Review Flow

1. Customer submits a ticket or chat message (`POST /api/tickets` or `POST /api/tickets/{id}/messages`).
2. `ai_agent.py` scans for prompt-injection attempts and inspects multi-turn ticket history for an Order ID.
3. If no Order ID is present for an order/refund request, the agent asks the customer for clarification without invoking order/refund tools.
4. Once an Order ID is available, `get_order_details(order_id)` verifies ownership on the server and returns a safe error if missing or owned by another user.
5. `search_return_policy(category)` retrieves the category return window and the ₹5,000 escalation threshold from `backend/data/return_policy.md`.
6. `process_refund(order_id, amount, reason)` delegates to `RefundService`:
   - Checks idempotency key & active refunds to prevent duplicate submissions.
   - Verifies `delivered` status and return window expiration.
   - If `amount <= ₹5,000`, creates one `processed` refund record and marks the ticket `resolved`.
   - If `amount > ₹5,000`, creates a `pending_review` refund, calls `escalate_to_human`, and marks the ticket `escalated`.
7. Support staff review pending cases in the **Escalation Queue** and can **Approve**, **Reject**, or **Request More Information**.
