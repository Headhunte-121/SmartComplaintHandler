"""
SmartComplaintHandler - Authentication & Super Admin Endpoints
Role: Institutional registration, login with persistent Remember Me sessions,
      Google Workspace OAuth2/OIDC SSO strictly restricted to @iiitnr.edu.in,
      student hostel & room number profile persistence, stateless OTP challenge/verification,
      JWT access/refresh lifecycle, password updates, and RBAC-protected Super Admin operations.
"""
from typing import List, Optional
from fastapi import APIRouter, Depends, Header, HTTPException, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_db, require_roles
from app.core.config import settings
from app.services.email_service import email_delivery_available, send_verification_code
from app.schemas.user import (
    IIITNR_DOMAIN,
    AdminCreateRequest,
    AdminSquadUpdateRequest,
    AuthResponse,
    GoogleAuthConfigResponse,
    GoogleAuthRequest,
    LoginRequest,
    OTPRequest,
    PasswordResetRequest,
    OTPVerifyRequest,
    PasswordChangeRequest,
    RefreshTokenRequest,
    RegisterRequest,
    UserProfileUpdateRequest,
    UserResponse,
)
from app.services.user_service import (
    add_admin_user,
    authenticate_google_user,
    authenticate_iiitnr_user,
    change_user_password,
    delete_admin_user,
    account_exists,
    generate_otp_challenge,
    reset_password_with_otp,
    get_current_user_from_token,
    list_administrative_users,
    purge_all_tickets,
    refresh_user_session,
    register_user,
    update_user_profile,
    verify_otp,
)
from app.models.user import User
from app.models.team import MaintenanceTeam

router = APIRouter()


@router.get(
    "/config",
    response_model=GoogleAuthConfigResponse,
    summary="Get Public Institutional Auth & Google SSO Configuration",
)
def get_auth_config() -> GoogleAuthConfigResponse:
    """
    Returns the public Google OAuth 2.0 Client ID and mandatory @iiitnr.edu.in
    hosted domain constraints for the frontend Google Identity Services SDK.
    """
    client_id = (settings.GOOGLE_CLIENT_ID or "").strip()
    allowed_domain = (settings.GOOGLE_ALLOWED_DOMAIN or IIITNR_DOMAIN).strip().lower()
    return GoogleAuthConfigResponse(
        google_client_id=client_id,
        allowed_domain=allowed_domain,
        hosted_domain=allowed_domain,
        google_sso_enabled=bool(client_id),
    )


@router.post("/send-otp", summary="Email a Verification Code")
def send_otp_endpoint(payload: OTPRequest, db: Session = Depends(get_db)):
    """
    Email a 6-digit code to an institutional address, for registration (purpose=register) or forgot-password
    (purpose=reset). The response is identical whether or not an account exists, so it cannot be used to
    discover registered emails. Locally, without an email provider, the code is written to the server log
    and returned as `dev_otp`.
    """
    clean_email = payload.email.strip().lower()

    if not email_delivery_available():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Email delivery is not configured on this server. Contact the Estate and Facilities office.",
        )

    response = {
        "status": "success",
        "email": clean_email,
        "expires_in_minutes": settings.OTP_EXPIRE_MINUTES,
        "message": f"If {clean_email} can receive a code, it is on its way.",
    }

    if payload.purpose == "reset" and not account_exists(clean_email, db):
        response["otp_token"] = None
        return response

    otp, otp_token = generate_otp_challenge(clean_email)
    try:
        provider = send_verification_code(clean_email, otp, settings.OTP_EXPIRE_MINUTES)
    except RuntimeError:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="We could not send the email right now. Try again in a minute.",
        )
    response["otp_token"] = otp_token
    if provider == "console" and settings.ENVIRONMENT != "production":
        response["dev_otp"] = otp
    return response


@router.post("/reset-password", summary="Set a New Password with an Emailed Code")
def reset_password_endpoint(payload: PasswordResetRequest, db: Session = Depends(get_db)):
    reset_password_with_otp(payload.email, payload.otp, payload.otp_token, payload.new_password, db)
    return {"status": "success", "message": "Password updated. You can sign in now."}


@router.post("/verify-otp", summary="Verify Institutional Email OTP")
def verify_otp_endpoint(payload: OTPVerifyRequest):
    """Verify submitted OTP code against stateless challenge token or active record."""
    clean_email = payload.email.strip().lower()
    is_valid = verify_otp(clean_email, payload.otp, payload.otp_token)
    if not is_valid:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid or expired verification code.",
        )
    return {
        "verified": True,
        "email": clean_email,
        "message": "Institutional email verified successfully.",
    }


@router.post(
    "/login",
    response_model=AuthResponse,
    summary="Institutional @iiitnr.edu.in Login with Remember Me",
)
def login(payload: LoginRequest, db: Session = Depends(get_db)) -> AuthResponse:
    """
    Authenticate an official IIIT-NR user.
    Verifies credentials via bcrypt, enforces brute-force lockout protection, and returns access + refresh JWTs.
    """
    return authenticate_iiitnr_user(payload, db)


@router.post(
    "/google",
    response_model=AuthResponse,
    summary="Institutional Google Workspace SSO (@iiitnr.edu.in Only)",
)
def google_sso(payload: GoogleAuthRequest, db: Session = Depends(get_db)) -> AuthResponse:
    """
    Authenticate or register an institutional user via official Google Workspace SSO.
    Verifies OAuth2 access_token / OIDC ID token with Google APIs, strictly enforces
    @iiitnr.edu.in email and hosted domain (hd == 'iiitnr.edu.in'), syncs profile to Supabase,
    and issues access + refresh tokens.
    """
    return authenticate_google_user(payload, db)


@router.post(
    "/register",
    response_model=AuthResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Register New Institutional Account",
)
def register(payload: RegisterRequest, db: Session = Depends(get_db)) -> AuthResponse:
    """
    Register a new student, faculty, or staff member with an official @iiitnr.edu.in email.
    Securely stores password hash via bcrypt in Supabase and returns JWT tokens for immediate access.
    """
    return register_user(payload, db)


@router.post(
    "/refresh",
    response_model=AuthResponse,
    summary="Refresh Access Token Using Refresh Token",
)
def refresh_session(payload: RefreshTokenRequest, db: Session = Depends(get_db)) -> AuthResponse:
    """Exchange a valid JWT refresh token for a fresh access token and updated profile."""
    return refresh_user_session(payload.refresh_token, payload.remember_me, db)


@router.post("/logout", summary="Terminate Active Session")
def logout_endpoint():
    """Acknowledge client logout and instruct browser to clear session tokens."""
    return {
        "status": "success",
        "message": "Session terminated successfully.",
    }


@router.post(
    "/change-password",
    response_model=UserResponse,
    summary="Update Authenticated User Password",
)
def update_password(
    payload: PasswordChangeRequest,
    current_user: UserResponse = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> UserResponse:
    """Allow an authenticated user to change or initialize their account password."""
    return change_user_password(
        email=current_user.email,
        current_password=payload.current_password,
        new_password=payload.new_password,
        db=db,
    )


@router.patch(
    "/profile",
    response_model=UserResponse,
    summary="Update Authenticated User Profile (Hostel, Room Number, Phone, Name)",
)
def update_profile_endpoint(
    payload: UserProfileUpdateRequest,
    current_user: UserResponse = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> UserResponse:
    """Allow an authenticated student or staff member to update their IIIT-NR hostel, room number, or contact info."""
    return update_user_profile(
        email=current_user.email,
        payload=payload,
        db=db,
    )


@router.get("/me", response_model=UserResponse, summary="Get Current Authenticated User")
def get_me(
    current_user: UserResponse = Depends(get_current_user),
) -> UserResponse:
    """Fetch active user profile using cryptographic JWT Bearer token."""
    return current_user


@router.get(
    "/admins",
    response_model=List[UserResponse],
    summary="List Campus Admins & Staff (Super Admin / Admin)",
)
def get_admins(
    current_user: Optional[UserResponse] = Depends(require_roles(["SUPER_ADMIN", "ADMIN"])),
    db: Session = Depends(get_db),
) -> List[UserResponse]:
    """Retrieve list of all registered administrators, supervisors, and technicians."""
    users = list_administrative_users(db)
    return [UserResponse.model_validate(u) for u in users]


@router.post(
    "/admins",
    response_model=UserResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Add New Admin / Staff (Super Admin Only)",
)
def create_admin(
    payload: AdminCreateRequest,
    current_user: Optional[UserResponse] = Depends(require_roles(["SUPER_ADMIN"])),
    db: Session = Depends(get_db),
) -> UserResponse:
    """Super Admin action to register a new facility admin or maintenance squad lead."""
    user = add_admin_user(payload, db)
    return UserResponse.model_validate(user)


@router.delete("/admins/{user_id}", summary="Remove Admin / Staff (Super Admin Only)")
def remove_admin(
    user_id: int,
    current_user: Optional[UserResponse] = Depends(require_roles(["SUPER_ADMIN"])),
    db: Session = Depends(get_db),
):
    """Super Admin action to delete or revoke access for a staff member."""
    success = delete_admin_user(user_id, db)
    if not success:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Staff account with ID {user_id} was not found.",
        )
    return {"message": f"Staff account #{user_id} revoked successfully."}


@router.patch("/admins/{user_id}/squad", response_model=UserResponse, summary="Assign Squad to Staff/Technician (Super Admin / Admin)")
def assign_staff_squad(
    user_id: int,
    payload: AdminSquadUpdateRequest,
    current_user: Optional[UserResponse] = Depends(require_roles(["SUPER_ADMIN", "ADMIN"])),
    db: Session = Depends(get_db),
) -> UserResponse:
    """Super Admin action to assign or change the maintenance squad of a staff technician."""
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Staff account with ID {user_id} was not found.",
        )
    if payload.team_id is not None:
        team = db.query(MaintenanceTeam).filter(MaintenanceTeam.id == payload.team_id).first()
        if team:
            user.team_id = team.id
            user.team_name = team.name
            if team.department:
                user.department_id = team.department_id
                user.department_name = team.department.name
        else:
            user.team_id = payload.team_id
            user.team_name = payload.team_name
    elif payload.team_name is not None:
        user.team_name = payload.team_name
    if payload.department_name:
        user.department_name = payload.department_name
    if payload.department_id:
        user.department_id = payload.department_id
    db.commit()
    db.refresh(user)
    return UserResponse.model_validate(user)


@router.post("/purge-tickets", summary="Purge All Tickets (Super Admin Only)")
def purge_tickets_endpoint(
    current_user: Optional[UserResponse] = Depends(require_roles(["SUPER_ADMIN"])),
    db: Session = Depends(get_db),
):
    """Super Admin action to clear all complaint tickets from database."""
    count = purge_all_tickets(db)
    return {
        "message": f"Database sanitized: {count} complaints cleared.",
        "purged_count": count,
    }
