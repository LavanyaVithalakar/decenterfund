/**
 * api.js — Centralized fetch wrapper for all backend API calls
 * Reads JWT from localStorage; never stores dummy tokens
 */

const API_BASE = "/api";

const api = {
  // ── Helpers ──────────────────────────────────────────────

  _headers() {
    const h = { "Content-Type": "application/json" };
    const token = storage.get("df_token");
    if (token) h["Authorization"] = `Bearer ${token}`;
    return h;
  },

  async _fetch(method, path, body = null) {
    const opts = { method, headers: this._headers() };
    if (body) opts.body = JSON.stringify(body);
    const res = await fetch(API_BASE + path, opts);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    return data;
  },

  get:    (path)       => api._fetch("GET",    path),
  post:   (path, body) => api._fetch("POST",   path, body),
  put:    (path, body) => api._fetch("PUT",    path, body),
  delete: (path)       => api._fetch("DELETE", path),

  // ── Auth ─────────────────────────────────────────────────

  register: (data) => api.post("/auth/register", data),
  login:    (data) => api.post("/auth/login", data),
  getMe:    ()     => api.get("/auth/me"),
  updateWallet:    (wallet) => api.put("/auth/update-wallet", { wallet_address: wallet }),
  updateInterests: (interests) => api.put("/auth/update-interests", { interests }),

  // ── Campaigns ────────────────────────────────────────────

  getCampaigns:  (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return api.get(`/campaigns?${qs}`);
  },
  getCampaign:       (id)   => api.get(`/campaigns/${id}`),
  createCampaign:    (data) => api.post("/campaigns", data),
  updateCampaign:    (id, data) => api.put(`/campaigns/${id}`, data),
  myCampaigns:       ()     => api.get("/campaigns/my/campaigns"),
  getCategories:     ()     => api.get("/campaigns/meta/categories"),
  markRegistered:    (id)   => api.post(`/campaigns/${id}/mark-registered`, {}),

  // ── Donations ────────────────────────────────────────────

  recordDonation:      (data) => api.post("/donations", data),
  getCampaignDonations:(id)   => api.get(`/donations/campaign/${id}`),
  myDonations:         ()     => api.get("/donations/user/me"),

  // ── Reviews ──────────────────────────────────────────────

  submitReview:        (data) => api.post("/reviews", data),
  getCampaignReviews:  (id)   => api.get(`/reviews/campaign/${id}`),
  deleteReview:        (id)   => api.delete(`/reviews/${id}`),

  // ── Recommendations ──────────────────────────────────────

  getRecommendations:  ()     => api.get("/recommendations"),

  // ── Admin ────────────────────────────────────────────────

  adminStats:          ()     => api.get("/admin/stats"),
  adminUsers:          (p=1)  => api.get(`/admin/users?page=${p}`),
  adminUpdateUser:     (id, data) => api.put(`/admin/users/${id}`, data),
  adminCampaigns:      (p=1)  => api.get(`/admin/campaigns?page=${p}`),
  adminUpdateCampaign: (id, data) => api.put(`/admin/campaigns/${id}`, data),
};
