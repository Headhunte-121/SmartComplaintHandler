/** Priority override requests. */
import apiClient from './client';

/**
 * Submits an administrative priority override for a specific incident ticket.
 *
 * @param {number|string} ticketId - Primary key database ID of the ticket
 * @param {string} newPriority - Target priority tier (CRITICAL, HIGH, MEDIUM, LOW)
 * @param {string} overrideReason - Mandatory supervisory explanation (min 5 chars)
 * @returns {Promise<Object>} - Updated ticket entity
 */
export async function overrideTicketPriority(ticketId, newPriority, overrideReason) {
  const cleanReason = (overrideReason || '').trim();
  const cleanPriority = (newPriority || '').trim().toUpperCase();

  if (cleanReason.length < 5) {
    throw new Error('Override justification must be at least 5 characters long.');
  }

  const payload = {
    new_priority: cleanPriority,
    override_reason: cleanReason,
  };

  const response = await apiClient.patch(`/tickets/${ticketId}/priority`, payload);
  return response.data;
}
