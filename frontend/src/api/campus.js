/** Campus building requests. */
import apiClient from './client';

/**
 * Fetch list of campus buildings from backend server.
 */
export async function fetchCampusBuildings() {
  const response = await apiClient.get('/campus/buildings');
  return response.data;
}
