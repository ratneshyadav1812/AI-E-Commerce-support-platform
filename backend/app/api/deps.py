from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
import jwt
from sqlalchemy.orm import Session

from app.core.exceptions import forbidden, unauthorized
from app.core.security import decode_access_token
from app.db.models import User
from app.db.session import get_db

bearer_scheme = HTTPBearer(auto_error=False)


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    if credentials is None or not credentials.credentials:
        raise unauthorized("Missing or invalid authorization token.")
    try:
        payload = decode_access_token(credentials.credentials)
        user_id = int(payload["sub"])
    except (jwt.PyJWTError, KeyError, ValueError):
        raise unauthorized("Invalid or expired authentication token.")

    user = db.query(User).filter(User.id == user_id).first()
    if user is None:
        raise unauthorized("User account no longer exists.")
    return user


def require_staff(current_user: User = Depends(get_current_user)) -> User:
    if current_user.role not in ("support_agent", "admin"):
        raise forbidden("Support staff privileges required.")
    return current_user


def require_admin(current_user: User = Depends(get_current_user)) -> User:
    if current_user.role != "admin":
        raise forbidden("Administrator privileges required.")
    return current_user
