import { apiClient } from "./client";

const withQuery = (path, query = {}) => {
  const clean = Object.fromEntries(
    Object.entries(query).filter(([, v]) => v !== undefined && v !== null && v !== "")
  );
  const params = new URLSearchParams(clean).toString();
  return `${path}${params ? `?${params}` : ""}`;
};

export const followupsApi = {
  getAll: (query = {}) => apiClient.get(withQuery("/followups", query)),
  getForLead: (leadId) => apiClient.get(`/followups/lead/${leadId}`),
  create: (data) => apiClient.post("/followups", data),
  update: (id, data) => apiClient.patch(`/followups/${id}`, data),
  remove: (id) => apiClient.delete(`/followups/${id}`),
  // payload: { outcome, notes } - a plain string is still accepted as notes.
  complete: (id, payload = {}) =>
    apiClient.patch(`/followups/${id}/complete`, typeof payload === "string" ? { notes: payload } : payload),
  cancel: (id, reason) => apiClient.patch(`/followups/${id}/cancel`, reason ? { reason } : {}),
};
