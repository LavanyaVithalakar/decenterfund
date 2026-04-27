/**
 * router.js — Simple hash-based SPA router
 * toast() — Global notification helper
 */

// ── Router ────────────────────────────────────────────────

const router = {
  routes: {
    home:     () => pages.home(),
    login:    () => pages.login(),
    register: () => pages.register(),
    create:   () => pages.createCampaign(),
    dashboard:() => pages.dashboard(),
    admin:    () => pages.admin(),
    campaign: (id) => pages.campaignDetail(id),
  },

  go(name, param) {
    const route = this.routes[name];
    if (!route) return;
    window.scrollTo(0, 0);
    route(param);
  }
};

// ── Toast notifications ───────────────────────────────────

function toast(message, type = "info") {
  const icons = { success: "✓", error: "✕", info: "ℹ" };
  const el = document.createElement("div");
  el.className = `toast ${type}`;
  el.innerHTML = `<span>${icons[type] || "ℹ"}</span><span>${message}</span>`;
  document.getElementById("toast-container").appendChild(el);
  setTimeout(() => el.remove(), 4000);
}

// ── Shared render helpers ─────────────────────────────────

function renderProgressBar(raised, goal) {
  const pct = goal > 0 ? Math.min((raised / goal) * 100, 100).toFixed(1) : 0;
  return `
    <div class="progress-wrap">
      <div class="progress-bar-bg">
        <div class="progress-bar-fill" style="width:${pct}%"></div>
      </div>
      <div class="progress-labels">
        <span><strong>${parseFloat(raised).toFixed(4)} ETH</strong> raised</span>
        <span>${pct}% of ${goal} ETH</span>
      </div>
    </div>`;
}

function renderStars(rating) {
  const full = Math.round(rating);
  return "★".repeat(full) + "☆".repeat(5 - full);
}

function renderCampaignCard(c) {
  const img = c.image_url
    ? `<img src="${c.image_url}" alt="${c.title}" loading="lazy">`
    : `<div class="no-image">${categoryEmoji(c.category)}</div>`;

  return `
    <div class="card campaign-card" onclick="router.go('campaign','${c.id}')">
      ${img}
      <div class="card-body">
        <span class="tag">${c.category || "General"}</span>
        <h3>${c.title}</h3>
        <p>${c.description}</p>
        ${renderProgressBar(c.raised_amount, c.goal_amount)}
        <div style="display:flex;justify-content:space-between;font-size:0.78rem;color:var(--text-muted);margin-top:10px">
          <span>👥 ${c.donor_count} donors</span>
          <span class="stars">${renderStars(c.average_rating)} (${c.review_count})</span>
        </div>
      </div>
    </div>`;
}

function categoryEmoji(cat) {
  const map = {
    education: "📚", health: "🏥", tech: "💻",
    environment: "🌱", arts: "🎨", community: "🤝",
    sports: "⚽", animals: "🐾"
  };
  return map[(cat || "").toLowerCase()] || "🌐";
}

function renderLoading() {
  return `<div class="loading"><div class="spinner"></div><p>Loading…</p></div>`;
}

function renderEmpty(icon, msg) {
  return `<div class="empty-state"><div class="icon">${icon}</div><p>${msg}</p></div>`;
}
