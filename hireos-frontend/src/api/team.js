// src/api/team.js
import api from "./client.js";

export const teamApi = {
  list: () => api.get("/team"),
  invite: (data) => api.post("/team/invite", data),
  resendInvite: (id) => api.post(`/team/${id}/resend-invite`),
  updateRole: (id, role) => api.patch(`/team/${id}/role`, { role }),
  remove: (id) => api.delete(`/team/${id}`),
};
