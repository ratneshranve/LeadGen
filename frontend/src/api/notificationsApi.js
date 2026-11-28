import { apiClient } from "./client";

export const notificationsApi = {
  getAll: () => apiClient.get("/notifications"),
  markRead: (id) => apiClient.patch(`/notifications/${id}/read`),
  markAllRead: () => apiClient.patch("/notifications/read-all"),
};

// Fired after the user reads notifications so the header badge can refresh at once.
export const NOTIFICATIONS_CHANGED_EVENT = "leadgen:notifications-changed";
