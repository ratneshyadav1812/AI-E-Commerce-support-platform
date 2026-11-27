from contextlib import asynccontextmanager
from fastapi import FastAPI, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api import (
    routes_auth,
    routes_escalations,
    routes_orders,
    routes_refunds,
    routes_tickets,
    routes_users,
)
from app.core.config import get_settings
from app.core.exceptions import AppError
from app.core.logging import log_event
from app.db.seed import init_and_seed

settings = get_settings()


@asynccontextmanager
async def lifespan(_: FastAPI):
    init_and_seed()
    log_event("app.startup", env=settings.APP_ENV, llm_mode=settings.LLM_MODE)
    yield


app = FastAPI(
    title=settings.APP_NAME,
    version="1.0.0",
    description=(
        "Full-stack AI-assisted E-Commerce Customer Support, Refund & Escalation Platform "
        "with server-enforced business rules and role-based access control."
    ),
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(AppError)
async def app_error_handler(_: Request, exc: AppError):
    return JSONResponse(
        status_code=exc.status_code,
        content={"error": {"code": exc.code, "message": exc.message, "details": exc.details}},
    )


@app.exception_handler(RequestValidationError)
async def validation_error_handler(_: Request, exc: RequestValidationError):
    return JSONResponse(
        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
        content={
            "error": {
                "code": "VALIDATION_ERROR",
                "message": "Invalid request payload.",
                "details": exc.errors(),
            }
        },
    )


@app.exception_handler(Exception)
async def unhandled_error_handler(_: Request, exc: Exception):
    log_event("app.unhandled_exception", error=str(exc))
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={
            "error": {
                "code": "INTERNAL_SERVER_ERROR",
                "message": "An unexpected server error occurred.",
                "details": None,
            }
        },
    )


@app.get("/api/health", tags=["Health"])
def health_check():
    return {"status": "ok", "service": settings.APP_NAME, "llm_mode": settings.LLM_MODE}


app.include_router(routes_auth.router, prefix="/api")
app.include_router(routes_users.router, prefix="/api")
app.include_router(routes_orders.router, prefix="/api")
app.include_router(routes_tickets.router, prefix="/api")
app.include_router(routes_refunds.router, prefix="/api")
app.include_router(routes_escalations.router, prefix="/api")
