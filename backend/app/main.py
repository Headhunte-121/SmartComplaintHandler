"""
SmartComplaintHandler - FastAPI Application Entry Point
Blueprint Reference: V1/M1/backend/09_fastapi_app.md
Role: Mounts hardened CORS middleware, security headers, sanitized global exception handler
      (preventing SQL/credential leaks in production), schema initialization, and master API router.
"""
from contextlib import asynccontextmanager
import logging
import os
import re
import sys
from fastapi import FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text
from app.core.config import settings
from app.core.database import engine, SessionLocal
from app.db.base import Base  # noqa: F401
from app.api.v1.router import api_router
from app.models.department import Department
from app.models.campus import CampusBuilding
from app.db.seed import ensure_schema, seed_database, seed_campus_infrastructure

logger = logging.getLogger(__name__)

# Default CORS regex pattern: Allows localhost, project-specific Vercel preview/production deployments,
# and official IIIT-NR institutional domains without granting open wildcard access to arbitrary external domains.
DEFAULT_SAFE_ORIGIN_REGEX = (
    r"^https?://(localhost|127\.0\.0\.1)(:\d+)?$|"
    r"^https://([a-zA-Z0-9-]+\.)?iiitnr\.edu\.in$|"
    r"^https://([a-zA-Z0-9-]+\.)?iiitnr\.ac\.in$|"
    r"^https://(smart-complaint-[a-zA-Z0-9_-]+|.*iiitnr.*)\.vercel\.app$"
)


def _get_allowed_origin_regex() -> re.Pattern:
    raw_pattern = getattr(settings, "CORS_ALLOWED_REGEX", None) or DEFAULT_SAFE_ORIGIN_REGEX
    return re.compile(raw_pattern)


def _is_allowed_origin(origin: str) -> bool:
    if not origin:
        return False
    normalized = origin.strip().rstrip("/")
    configured = settings.parsed_cors_origins
    if "*" in configured or normalized in configured:
        return True
    return bool(_get_allowed_origin_regex().match(normalized))


def _initialize_database() -> None:
    """
    Idempotently verifies schema tables and baseline institutional data.
    Automatically self-heals empty SQLite or Supabase PostgreSQL databases.
    """
    try:
        ensure_schema()
        db = SessionLocal()
        try:
            # Check baseline departments
            dept_count = db.query(Department).count()
            if dept_count == 0:
                logger.info("Database unseeded: populating institutional departments, teams, and staff...")
                seed_database(db)
            else:
                # Ensure campus digital twin infrastructure is seeded
                bldg_count = db.query(CampusBuilding).count()
                if bldg_count == 0:
                    logger.info("Campus infrastructure unseeded: populating GIS digital twin buildings and roads...")
                    seed_campus_infrastructure(db)
        finally:
            db.close()
    except Exception as e:
        logger.warning(f"Database initialization notice: {e}")





@asynccontextmanager
async def lifespan(app: FastAPI):
    try:
        _initialize_database()
    except Exception as exc:
        logger.error(f"Lifespan database startup exception caught: {exc}", exc_info=True)
    yield


# Disable public Swagger/OpenAPI docs in production unless DEBUG is explicitly enabled
docs_enabled = getattr(settings, "DEBUG", False) or getattr(settings, "ENVIRONMENT", "development") != "production"

app = FastAPI(
    title=settings.PROJECT_NAME,
    version="1.0.0",
    description="Automated Closed-Loop Smart Complaint Routing & Workflow Automation Platform (IIIT Naya Raipur)",
    lifespan=lifespan,
    docs_url="/docs" if docs_enabled else None,
    redoc_url="/redoc" if docs_enabled else None,
    openapi_url="/openapi.json" if docs_enabled else None,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.parsed_cors_origins if "*" not in settings.parsed_cors_origins else [],
    allow_origin_regex=getattr(settings, "CORS_ALLOWED_REGEX", None) or DEFAULT_SAFE_ORIGIN_REGEX,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["*"],
    expose_headers=["*"],
)
app.add_middleware(GZipMiddleware, minimum_size=1000)


@app.middleware("http")
async def security_headers_middleware(request: Request, call_next):
    """Attach standard production HTTP security headers to all API responses."""
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["X-XSS-Protection"] = "1; mode=block"
    response.headers["Permissions-Policy"] = "geolocation=(), camera=(), microphone=()"
    if request.url.path not in ("/docs", "/redoc", "/docs/oauth2-redirect", "/openapi.json"):
        # Swagger/ReDoc load scripts from a CDN, so the strict API CSP is not applied to the docs pages
        response.headers["Content-Security-Policy"] = "default-src 'self'; frame-ancestors 'none'; object-src 'none';"
    if getattr(settings, "ENVIRONMENT", "development") == "production":
        response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
    return response


@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    """
    Catch unhandled exceptions, log full details internally, and return a sanitized JSON 500
    response so raw SQL statements, table names, or Supabase credentials are never leaked to clients.
    """
    logger.error(f"Unhandled exception on {request.url.path}: {exc}", exc_info=True)
    origin = request.headers.get("origin", "")
    headers = {
        "X-Content-Type-Options": "nosniff",
    }
    if _is_allowed_origin(origin):
        headers["Access-Control-Allow-Origin"] = origin
        headers["Access-Control-Allow-Credentials"] = "true"

    is_debug = getattr(settings, "DEBUG", False) and getattr(settings, "ENVIRONMENT", "development") != "production"
    safe_detail = (
        f"Internal server error: {str(exc)}"
        if is_debug
        else "An unexpected internal server error occurred. Please try again later."
    )

    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={"detail": safe_detail},
        headers=headers,
    )


app.include_router(api_router, prefix=settings.API_V1_STR)


@app.get("/", tags=["Root"])
def root():
    return {
        "message": "Welcome to Smart Complaint Handler API",
        "health_check": "/health",
        "version": "1.0.0",
    }


@app.get("/health", tags=["Health"])
def health_check(check_db: bool = False):
    """Verify system health. Database ping is deferred unless explicitly requested with ?check_db=true."""
    db_status = "connected"
    http_status = status.HTTP_200_OK
    if check_db:
        db = SessionLocal()
        try:
            db.execute(text("SELECT 1"))
        except Exception as e:
            logger.warning(f"Database health check ping failed: {e}")
            db_status = "disconnected"
            http_status = status.HTTP_503_SERVICE_UNAVAILABLE
        finally:
            db.close()

    return JSONResponse(
        status_code=http_status,
        content={
            "status": "healthy" if db_status == "connected" else "degraded",
            "project": settings.PROJECT_NAME,
            "database": db_status,
        },
    )
