import { isUndergradHostelStudent } from '../api/auth';

export const ROLE_HOME = {
  SUPER_ADMIN: '/superadmin',
  ADMIN: '/operations',
  TECHNICIAN: '/technician',
  STUDENT: '/student',
};

/** Where a user should land right after signing in or registering. */
export function routeAfterAuth(user) {
  if (!user) return '/login';
  if (isUndergradHostelStudent(user.email) && (!user.hostel_name || !user.room_number)) {
    return '/residence-info';
  }
  return ROLE_HOME[user.role] || '/student';
}

export const ALLOWED_DOMAIN = 'iiitnr.edu.in';

export function isInstituteEmail(value) {
  const clean = (value || '').trim().toLowerCase();
  return clean.endsWith(`@${ALLOWED_DOMAIN}`) && clean.length > ALLOWED_DOMAIN.length + 1;
}
