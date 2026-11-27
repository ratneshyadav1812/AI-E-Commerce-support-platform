import json
from typing import Any, Optional
from sqlalchemy.orm import Session

from app.core.logging import log_event, sanitize_log_data
from app.db.models import AuditLog


def record_audit_event(
    db: Session,
    *,
    actor_id: Optional[int],
    actor_role: str,
    action: str,
    entity_type: str,
    entity_id: str,
    details: Optional[dict[str, Any]] = None,
) -> AuditLog:
    safe_details = sanitize_log_data(details or {})
    entry = AuditLog(
        actor_id=actor_id,
        actor_role=actor_role,
        action=action,
        entity_type=entity_type,
        entity_id=str(entity_id),
        details_json=json.dumps(safe_details, default=str),
    )
    db.add(entry)
    log_event(
        f"audit.{action}",
        actor_id=actor_id,
        actor_role=actor_role,
        entity_type=entity_type,
        entity_id=str(entity_id),
        details=safe_details,
    )
    return entry
