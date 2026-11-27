import json
from datetime import datetime, timedelta, timezone
from sqlalchemy.orm import Session

from app.core.security import hash_password
from app.db.base import Base
from app.db.models import (
    AuditLog,
    Escalation,
    InternalNote,
    Message,
    Order,
    Refund,
    Ticket,
    User,
)
from app.db.session import SessionLocal, engine


def seed_database(db: Session) -> None:
    """Populate realistic demo users, orders, tickets, refunds, and escalations idempotently."""
    if db.query(User).first() is not None:
        return

    now = datetime.now(timezone.utc)

    alice = User(
        name="Alice Sharma",
        email="alice@example.com",
        password_hash=hash_password("Customer123!"),
        role="customer",
        created_at=now - timedelta(days=30),
    )
    bob = User(
        name="Bob Verma",
        email="bob@example.com",
        password_hash=hash_password("Customer123!"),
        role="customer",
        created_at=now - timedelta(days=25),
    )
    agent = User(
        name="Priya Nair",
        email="agent@shopassist.com",
        password_hash=hash_password("Agent123!"),
        role="support_agent",
        created_at=now - timedelta(days=60),
    )
    admin = User(
        name="Rohan Mehta",
        email="admin@shopassist.com",
        password_hash=hash_password("Admin123!"),
        role="admin",
        created_at=now - timedelta(days=90),
    )
    db.add_all([alice, bob, agent, admin])
    db.flush()

    orders = [
        Order(
            id="ORD-1001",
            customer_id=alice.id,
            status="delivered",
            delivery_date=now - timedelta(days=2),
            total_amount=2499.00,
            item_name="Wireless Noise-Cancelling Headphones",
            item_category="electronics",
            items_json=json.dumps([
                {"sku": "ELEC-WH-01", "name": "Wireless Noise-Cancelling Headphones", "qty": 1, "price": 2499.00}
            ]),
            created_at=now - timedelta(days=5),
        ),
        Order(
            id="ORD-1002",
            customer_id=alice.id,
            status="delivered",
            delivery_date=now - timedelta(days=2),
            total_amount=14999.00,
            item_name="4K Ultra-HD Smart Monitor 27\"",
            item_category="electronics",
            items_json=json.dumps([
                {"sku": "ELEC-MON-27", "name": "4K Ultra-HD Smart Monitor 27\"", "qty": 1, "price": 14999.00}
            ]),
            created_at=now - timedelta(days=6),
        ),
        Order(
            id="ORD-1003",
            customer_id=alice.id,
            status="delivered",
            delivery_date=now - timedelta(days=20),
            total_amount=3200.00,
            item_name="Bluetooth Mechanical Keyboard",
            item_category="electronics",
            items_json=json.dumps([
                {"sku": "ELEC-KB-88", "name": "Bluetooth Mechanical Keyboard", "qty": 1, "price": 3200.00}
            ]),
            created_at=now - timedelta(days=24),
        ),
        Order(
            id="ORD-1004",
            customer_id=alice.id,
            status="delivered",
            delivery_date=now - timedelta(days=5),
            total_amount=1850.00,
            item_name="Organic Cotton Casual Jacket",
            item_category="apparel",
            items_json=json.dumps([
                {"sku": "APP-JKT-M", "name": "Organic Cotton Casual Jacket (M)", "qty": 1, "price": 1850.00}
            ]),
            created_at=now - timedelta(days=9),
        ),
        Order(
            id="ORD-1005",
            customer_id=alice.id,
            status="shipped",
            delivery_date=None,
            total_amount=4200.00,
            item_name="Ceramic Espresso Maker",
            item_category="home_kitchen",
            items_json=json.dumps([
                {"sku": "HOME-ESP-02", "name": "Ceramic Espresso Maker", "qty": 1, "price": 4200.00}
            ]),
            created_at=now - timedelta(days=2),
        ),
        Order(
            id="ORD-1006",
            customer_id=alice.id,
            status="delivered",
            delivery_date=now - timedelta(days=4),
            total_amount=899.00,
            item_name="Designing Data-Intensive Applications (Hardcover)",
            item_category="books",
            items_json=json.dumps([
                {"sku": "BOOK-DDIA-01", "name": "Designing Data-Intensive Applications", "qty": 1, "price": 899.00}
            ]),
            created_at=now - timedelta(days=7),
        ),
        Order(
            id="ORD-2001",
            customer_id=bob.id,
            status="delivered",
            delivery_date=now - timedelta(days=1),
            total_amount=3999.00,
            item_name="Smart Fitness Watch Series 5",
            item_category="electronics",
            items_json=json.dumps([
                {"sku": "ELEC-WATCH-5", "name": "Smart Fitness Watch Series 5", "qty": 1, "price": 3999.00}
            ]),
            created_at=now - timedelta(days=4),
        ),
        Order(
            id="ORD-2002",
            customer_id=bob.id,
            status="delivered",
            delivery_date=now - timedelta(days=3),
            total_amount=6500.00,
            item_name="4K Studio Webcam & Condenser Mic Kit",
            item_category="electronics",
            items_json=json.dumps([
                {"sku": "ELEC-CAM-4K", "name": "4K Studio Webcam & Condenser Mic Kit", "qty": 1, "price": 6500.00}
            ]),
            created_at=now - timedelta(days=6),
        ),
    ]
    db.add_all(orders)
    db.flush()

    resolved_ticket = Ticket(
        customer_id=alice.id,
        order_id="ORD-1006",
        subject="Damaged book spine on delivery",
        description="The hardcover arrived with a torn spine and bent corners.",
        category="refund",
        status="resolved",
        priority="medium",
        created_at=now - timedelta(days=3),
        updated_at=now - timedelta(days=3),
    )
    escalated_ticket = Ticket(
        customer_id=bob.id,
        order_id="ORD-2002",
        subject="Webcam mic crackling — requesting full refund",
        description="The studio microphone produces static noise even after firmware update.",
        category="refund",
        status="escalated",
        priority="high",
        created_at=now - timedelta(hours=10),
        updated_at=now - timedelta(hours=9),
    )
    shipping_ticket = Ticket(
        customer_id=alice.id,
        order_id="ORD-1005",
        subject="Delivery timeline update for Ceramic Espresso Maker",
        description="Order ORD-1005 shows shipped two days ago. When will it arrive?",
        category="order_status",
        status="open",
        priority="low",
        created_at=now - timedelta(hours=5),
        updated_at=now - timedelta(hours=5),
    )
    db.add_all([resolved_ticket, escalated_ticket, shipping_ticket])
    db.flush()

    db.add_all([
        Message(
            ticket_id=resolved_ticket.id,
            sender_type="customer",
            sender_id=alice.id,
            content="Hi, my book in ORD-1006 arrived with a torn spine. Can I get a refund of ₹899?",
            created_at=now - timedelta(days=3),
        ),
        Message(
            ticket_id=resolved_ticket.id,
            sender_type="ai_agent",
            sender_id=None,
            content=(
                "I checked order ORD-1006 (delivered 4 days ago, within the 15-day Books return window) "
                "and processed your refund of ₹899.00. Your refund ID is #1 and is now marked as processed."
            ),
            metadata_json=json.dumps({"tools_used": ["get_order_details", "search_return_policy", "process_refund"]}),
            created_at=now - timedelta(days=3, minutes=-1),
        ),
        Message(
            ticket_id=escalated_ticket.id,
            sender_type="customer",
            sender_id=bob.id,
            content="The webcam mic kit in ORD-2002 has heavy static. Please refund ₹6500.",
            created_at=now - timedelta(hours=10),
        ),
        Message(
            ticket_id=escalated_ticket.id,
            sender_type="ai_agent",
            sender_id=None,
            content=(
                "Order ORD-2002 is within the 7-day electronics return window, however refunds above ₹5,000 "
                "require human support approval. I have escalated your case to our support team for review."
            ),
            metadata_json=json.dumps({"tools_used": ["get_order_details", "search_return_policy", "escalate_to_human"]}),
            created_at=now - timedelta(hours=9, minutes=58),
        ),
        Message(
            ticket_id=shipping_ticket.id,
            sender_type="customer",
            sender_id=alice.id,
            content="Can you check the status of order ORD-1005?",
            created_at=now - timedelta(hours=5),
        ),
        Message(
            ticket_id=shipping_ticket.id,
            sender_type="ai_agent",
            sender_id=None,
            content="Order ORD-1005 (Ceramic Espresso Maker, ₹4,200.00) is currently in `shipped` status and in transit.",
            metadata_json=json.dumps({"tools_used": ["get_order_details"]}),
            created_at=now - timedelta(hours=4, minutes=59),
        ),
    ])

    refund_1 = Refund(
        order_id="ORD-1006",
        ticket_id=resolved_ticket.id,
        amount=899.00,
        reason="Damaged hardcover spine on delivery",
        status="processed",
        idempotency_key=f"seed-refund-ord1006-{alice.id}",
        requested_by=alice.id,
        reviewed_by=None,
        decision_note="Auto-processed within 15-day books policy window (<= ₹5,000).",
        created_at=now - timedelta(days=3),
        updated_at=now - timedelta(days=3),
    )
    refund_2 = Refund(
        order_id="ORD-2002",
        ticket_id=escalated_ticket.id,
        amount=6500.00,
        reason="Webcam mic crackling — requesting full refund",
        status="pending_review",
        idempotency_key=f"seed-refund-ord2002-{bob.id}",
        requested_by=bob.id,
        reviewed_by=None,
        decision_note="Awaiting human approval (amount exceeds ₹5,000 auto-refund threshold).",
        created_at=now - timedelta(hours=9, minutes=58),
        updated_at=now - timedelta(hours=9, minutes=58),
    )
    db.add_all([refund_1, refund_2])

    escalation = Escalation(
        ticket_id=escalated_ticket.id,
        summary="High-value refund request (₹6,500.00) for ORD-2002 (4K Studio Webcam & Condenser Mic Kit). Within 7-day electronics return window; requires staff approval.",
        priority="high",
        assigned_to=agent.id,
        decision="pending",
        internal_note="Customer reported static noise after firmware update.",
        created_at=now - timedelta(hours=9, minutes=58),
        updated_at=now - timedelta(hours=9, minutes=58),
    )
    db.add(escalation)

    db.add(
        InternalNote(
            ticket_id=escalated_ticket.id,
            author_id=agent.id,
            note="Checking warehouse QC batch log for ELEC-CAM-4K before approving ₹6,500 refund.",
            created_at=now - timedelta(hours=8),
        )
    )

    db.add_all([
        AuditLog(
            actor_id=alice.id,
            actor_role="customer",
            action="refund_processed",
            entity_type="refund",
            entity_id="1",
            details_json=json.dumps({"order_id": "ORD-1006", "amount": 899.0}),
            created_at=now - timedelta(days=3),
        ),
        AuditLog(
            actor_id=bob.id,
            actor_role="customer",
            action="escalation_created",
            entity_type="escalation",
            entity_id="1",
            details_json=json.dumps({"ticket_id": escalated_ticket.id, "order_id": "ORD-2002", "amount": 6500.0}),
            created_at=now - timedelta(hours=9, minutes=58),
        ),
    ])
    db.commit()


def init_and_seed() -> None:
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_database(db)
    finally:
        db.close()


if __name__ == "__main__":
    init_and_seed()
    print("Database initialized and seeded successfully.")
