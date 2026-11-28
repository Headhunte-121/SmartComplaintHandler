"""Combines the endpoint routers under /api/v1."""
from fastapi import APIRouter
from app.api.v1.endpoints import complaints, priority, assignment, superadmin, campus
from app.api.v1.endpoints.sla import router as sla_router
from app.api.v1.endpoints.auth import router as auth_router

api_router = APIRouter()

# Authentication & Admin Management
api_router.include_router(auth_router, prefix="/auth", tags=["Authentication & Administration"])

# Directorate SuperAdmin Telemetry & Supervisory Tools
api_router.include_router(superadmin.router, prefix="/superadmin", tags=["SuperAdmin Directorate"])

# Campus Digital Twin & Facility Directory
api_router.include_router(campus.router, prefix="/campus", tags=["Campus Infrastructure"])

# Complaint Intake & Tracking
api_router.include_router(complaints.router, prefix="/tickets", tags=["tickets"])

# Incident Triage & Priority Engine (mounted under /tickets and root /api/v1 for test compatibility)
api_router.include_router(priority.router, prefix="/tickets", tags=["priority"])
api_router.include_router(priority.router, tags=["priority"])

# Workload & Squad Dispatch
api_router.include_router(assignment.router, tags=["assignment"])

# SLA & Lifecycle Management
api_router.include_router(sla_router, tags=["SLA & Lifecycle"])

__all__ = ["api_router"]
