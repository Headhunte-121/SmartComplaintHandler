/**
 * SmartComplaintHandler - Technician Scope Helpers
 * Role: Single source of truth for which tickets a field technician works on, mirroring the backend
 *       rule (ensure_ticket_scope): a technician with a squad sees that squad's tickets, otherwise
 *       every ticket of their own department.
 */

export function getTechnicianTeamId(user) {
  const raw = user?.team_id ?? user?.teamId;
  return raw ? Number(raw) : null;
}

/** Query parameters for GET /tickets/ that return exactly the tickets this technician may act on. */
export function getTechnicianTicketQuery(user, limit = 100) {
  const teamId = getTechnicianTeamId(user);
  if (teamId) return { team_id: teamId, limit };
  if (user?.department_id) return { department_id: user.department_id, limit };
  return { limit };
}

/** Human label for the technician's default work view. */
export function getTechnicianScopeLabel(user, squads = []) {
  const teamId = getTechnicianTeamId(user);
  if (teamId) {
    const match = squads.find((s) => Number(s.team_id) === teamId);
    return match?.team_name || user?.team_name || 'My Squad';
  }
  if (user?.department_name) return `${user.department_name} · All Squads`;
  return 'All Squads';
}

const PRIORITY_RANK = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3 };

/** Most urgent first: earliest SLA deadline (already-breached tickets come first), then priority. */
export function sortByUrgency(tickets = []) {
  const deadline = (t) => {
    const ms = t?.sla_deadline ? Date.parse(t.sla_deadline) : NaN;
    return Number.isNaN(ms) ? Infinity : ms;
  };
  return [...tickets].sort((a, b) => {
    const d = deadline(a) - deadline(b);
    if (d !== 0 && Number.isFinite(d)) return d;
    return (PRIORITY_RANK[a.priority] ?? 9) - (PRIORITY_RANK[b.priority] ?? 9);
  });
}
