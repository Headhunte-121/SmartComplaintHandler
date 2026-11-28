"""Database models."""
from app.models.department import Department
from app.models.team import Team, MaintenanceTeam
from app.models.ticket import Ticket
from app.models.user import User
from app.models.campus import CampusBuilding, CampusRoad

__all__ = [
    "Department",
    "Team",
    "MaintenanceTeam",
    "Ticket",
    "User",
    "CampusBuilding",
    "CampusRoad",
]
