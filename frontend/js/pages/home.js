/**
 * pages/home.js — Campaign listing + recommendations
 */

const pages = {};

pages.home = async function () {
  const app = document.getElementById("app");
  app.innerHTML = `
    <div>
      <div class="hero">
        <h1>Fund the Future,<br>Trustlessly</h1>
        <p>Create and donate to campaigns powered by Ethereum smart contracts — transparent, decentralized, unstoppable.</p>
        <div class="hero-actions">
          <button class="btn btn-primary" onclick="router.go('${auth.isLoggedIn() ? 'create' : 'register'}')">
            ${auth.isLoggedIn() ? '＋ Start a Campaign' : 'Get Started'}
          </button>
          <button class="btn btn-outline" onclick="document.getElementById('campaigns-section').scrollIntoView({behavior:'smooth'})">
            Browse Campaigns
          </button>
        </div>
      </div>

      <div class="stats-bar" id="stats-bar">
        <div class="stat-item"><div class="stat-val" id="s-campaigns">—</div><div class="stat-label">Active Campaigns</div></div>
        <div class="stat-item"><div class="stat-val" id="s-raised">—</div><div class="stat-label">ETH Raised</div></div>
        <div class="stat-item"><div class="stat-val" id="s-donors">—</div><div class="stat-label">Total Donations</div></div>
      </div>

      <div class="page" id="campaigns-section">
        <!-- Recommendations (logged in only) -->
        <div id="rec-section"></div>

        <!-- Filters -->
        <div class="section-header">
          <h2>All Campaigns</h2>
        </div>
        <div class="filters">
          <input class="search-input" type="text" placeholder="Search campaigns…" id="search-input" oninput="home_search(this.value)">
          <button class="filter-chip active" onclick="home_filter('',this)">All</button>
          <div id="cat-filters"></div>
        </div>

        <div id="campaigns-list">${renderLoading()}</div>
        <div id="pagination"></div>
      </div>
    </div>`;

  await _loadStats();
  await _loadCategories();
  await _loadCampaigns();
  if (auth.isLoggedIn()) await _loadRecommendations();
};

let _currentCat = "";
let _currentSearch = "";
let _currentPage = 1;
let _searchTimer = null;

async function _loadStats() {
  try {
    const data = await api.getCampaigns({ per_page: 1, status: "active" });
    document.getElementById("s-campaigns").textContent = data.total;

    const allData = await api.getCampaigns({ per_page: 200, status: "active" });
    let totalRaised = 0, totalDonors = 0;
    allData.campaigns.forEach(c => {
      totalRaised += c.raised_amount || 0;
      totalDonors += c.donor_count || 0;
    });
    document.getElementById("s-raised").textContent = totalRaised.toFixed(3) + " Ξ";
    document.getElementById("s-donors").textContent = totalDonors;
  } catch (e) {
    console.warn("Stats load failed:", e.message);
  }
}

async function _loadCategories() {
  try {
    const { categories } = await api.getCategories();
    const container = document.getElementById("cat-filters");
    if (!container) return;
    container.innerHTML = categories.map(cat =>
      `<button class="filter-chip" onclick="home_filter('${cat}',this)">${cat}</button>`
    ).join("");
  } catch (e) {}
}

async function _loadCampaigns(page = 1) {
  const container = document.getElementById("campaigns-list");
  if (!container) return;
  container.innerHTML = renderLoading();

  try {
    const params = { page, per_page: 12, status: "active" };
    if (_currentCat)    params.category = _currentCat;
    if (_currentSearch) params.search   = _currentSearch;

    const data = await api.getCampaigns(params);
    _currentPage = page;

    if (!data.campaigns.length) {
      container.innerHTML = renderEmpty("🔍", "No campaigns found. Try a different filter.");
      document.getElementById("pagination").innerHTML = "";
      return;
    }

    container.innerHTML = `<div class="campaigns-grid">${data.campaigns.map(renderCampaignCard).join("")}</div>`;
    _renderPagination(data.page, data.pages);
  } catch (e) {
    container.innerHTML = `<div class="empty-state"><p>Failed to load campaigns: ${e.message}</p></div>`;
  }
}

async function _loadRecommendations() {
  const sec = document.getElementById("rec-section");
  if (!sec) return;
  try {
    const { recommendations } = await api.getRecommendations();
    if (!recommendations.length) return;
    sec.innerHTML = `
      <div class="section-header" style="margin-top:0">
        <h2>✨ Recommended for You</h2>
      </div>
      <div class="campaigns-grid">${recommendations.map(renderCampaignCard).join("")}</div>
      <hr style="border-color:var(--border);margin:40px 0">`;
  } catch (e) {
    sec.innerHTML = ""; // Silently fail — recommendations are non-critical
  }
}

function _renderPagination(current, total) {
  const pg = document.getElementById("pagination");
  if (!pg || total <= 1) { if (pg) pg.innerHTML = ""; return; }

  let html = `<div class="pagination">`;
  for (let i = 1; i <= total; i++) {
    html += `<button class="page-btn ${i === current ? 'active' : ''}" onclick="_loadCampaigns(${i})">${i}</button>`;
  }
  html += `</div>`;
  pg.innerHTML = html;
}

function home_filter(cat, btn) {
  _currentCat = cat;
  document.querySelectorAll(".filter-chip").forEach(b => b.classList.remove("active"));
  btn.classList.add("active");
  _loadCampaigns(1);
}

function home_search(val) {
  clearTimeout(_searchTimer);
  _searchTimer = setTimeout(() => {
    _currentSearch = val;
    _loadCampaigns(1);
  }, 400);
}
