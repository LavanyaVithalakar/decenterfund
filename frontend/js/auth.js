/**
 * auth.js — Frontend authentication state management
 * Reads/writes only from localStorage (jwt token + user object)
 */

const auth = {
  user: null,

  init() {
    const stored = storage.get("df_user");
    if (stored) {
      try { this.user = JSON.parse(stored); } catch { this.clearSession(); }
    }
    this._updateNav();
  },

  async loadUser() {
    if (!storage.get("df_token")) return;
    try {
      const { user } = await api.getMe();
      this.user = user;
      storage.set("df_user", JSON.stringify(user));
      this._updateNav();
    } catch {
      this.clearSession();
    }
  },

  setSession(token, user) {
    storage.set("df_token", token);
    storage.set("df_user", JSON.stringify(user));
    this.user = user;
    this._updateNav();
  },

  clearSession() {
    storage.remove("df_token");
    storage.remove("df_user");
    this.user = null;
    this._updateNav();
  },

  logout() {
    this.clearSession();
    toast("Logged out", "info");
    router.go("home");
  },

  isLoggedIn() {
    return !!storage.get("df_token") && !!this.user;
  },

  isAdmin() {
    return this.user?.role === "admin";
  },

  _updateNav() {
    const loggedIn = this.isLoggedIn();
    document.getElementById("auth-btn").style.display    = loggedIn ? "none" : "";
    document.getElementById("logout-btn").style.display  = loggedIn ? "" : "none";
    document.getElementById("nav-create").style.display  = loggedIn ? "" : "none";
    document.getElementById("nav-dashboard").style.display = loggedIn ? "" : "none";
    document.getElementById("nav-admin").style.display   = (loggedIn && this.isAdmin()) ? "" : "none";
  }
};
