# Database Schema & Entity-Relationship Diagram

The database uses **PostgreSQL** in production/Docker (`postgresql+psycopg`) and supports **SQLite** for zero-config local execution via SQLAlchemy 2.0 + Alembic migrations (`backend/alembic/versions/0001_initial_schema.py`).

## ER Diagram

```mermaid
erDiagram
    USERS ||--o{ ORDERS : places
    USERS ||--o{ TICKETS : raises
    USERS ||--o{ REFUNDS : requests
    USERS ||--o{ INTERNAL_NOTES : authors
    USERS ||--o{ AUDIT_LOGS : triggers
    ORDERS ||--o{ TICKETS : referenced_by
    ORDERS ||--o{ REFUNDS : receives
    TICKETS ||--o{ MESSAGES : contains
    TICKETS ||--o{ REFUNDS : linked_to
    TICKETS ||--o{ ESCALATIONS : escalated_to
    TICKETS ||--o{ INTERNAL_NOTES : annotated_with

    USERS {
        int id PK
        string name
        string email UK
        string password_hash
        string role
        datetime created_at
    }

    ORDERS {
        string id PK
        int customer_id FK
        string status
        datetime delivery_date
        numeric total_amount
        string item_name
        string item_category
        text items_json
        datetime created_at
    }

    TICKETS {
        int id PK
        int customer_id FK
        string order_id FK
        string subject
        text description
        string category
        string status
        string priority
        datetime created_at
        datetime updated_at
    }

    MESSAGES {
        int id PK
        int ticket_id FK
        string sender_type
        int sender_id FK
        text content
        text metadata_json
        datetime created_at
    }

    REFUNDS {
        int id PK
        string order_id FK
        int ticket_id FK
        numeric amount
        text reason
        string status
        string idempotency_key UK
        int requested_by FK
        int reviewed_by FK
        text decision_note
        datetime created_at
        datetime updated_at
    }

    ESCALATIONS {
        int id PK
        int ticket_id FK
        text summary
        string priority
        int assigned_to FK
        string decision
        text internal_note
        datetime created_at
        datetime updated_at
        datetime resolved_at
    }

    INTERNAL_NOTES {
        int id PK
        int ticket_id FK
        int author_id FK
        text note
        datetime created_at
    }

    AUDIT_LOGS {
        int id PK
        int actor_id FK
        string actor_role
        string action
        string entity_type
        string entity_id
        text details_json
        datetime created_at
    }
```

## Indexes & Constraints
- `users.email`: unique index for fast login lookup.
- `orders.customer_id`, `orders.status`, `orders.item_category`: indexed for ownership and filtering queries.
- `tickets.customer_id`, `tickets.order_id`, composite `(status, priority)`: indexed for customer and staff queue filtering.
- `messages(ticket_id, created_at)`: composite index for chronological conversation retrieval.
- `refunds.idempotency_key`: unique index enforcing server-side duplicate refund protection.
- Foreign keys use `ON DELETE CASCADE` for child records and `ON DELETE SET NULL` for optional references (`order_id`, `reviewed_by`, `assigned_to`).
