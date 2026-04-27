/**
 * pages/dashboard.js — User dashboard
 */
pages.dashboard = async function () {
  if (!auth.isLoggedIn()) { router.go("login"); return; }

  const app = document.getElementById("app");
  app.innerHTML = renderLoading();

  try {
    const [{ campaigns }, { donations }] = await Promise.all([
      api.myCampaigns(),
      api.myDonations()
    ]);

    const totalRaised   = campaigns.reduce((s, c) => s + (c.raised_amount || 0), 0);
    const totalDonated  = donations.reduce((s, d) => s + d.amount_eth, 0);

    app.innerHTML = `
      <div class="page">
        <div class="section-header">
          <div>
            <h2>Dashboard</h2>
            <p style="color:var(--text-muted);font-size:0.875rem;margin-top:4px">Welcome back, ${auth.user.name}</p>
          </div>
          <button class="btn btn-primary" onclick="router.go('create')">＋ New Campaign</button>
        </div>

        <div class="dashboard-grid">
          <div class="stat-card">
            <div class="icon">🏕</div>
            <div class="value">${campaigns.length}</div>
            <div class="label">Campaigns Created</div>
          </div>
          <div class="stat-card">
            <div class="icon">💰</div>
            <div class="value">${totalRaised.toFixed(4)} Ξ</div>
            <div class="label">Total Raised</div>
          </div>
          <div class="stat-card">
            <div class="icon">🤝</div>
            <div class="value">${donations.length}</div>
            <div class="label">Donations Made</div>
          </div>
          <div class="stat-card">
            <div class="icon">❤️</div>
            <div class="value">${totalDonated.toFixed(4)} Ξ</div>
            <div class="label">Total Donated</div>
          </div>
        </div>

        <!-- My Campaigns -->
        <div class="section-header">
          <h3>My Campaigns</h3>
        </div>
        ${campaigns.length ? `
          <div class="table-wrap">
            <table>
              <thead><tr><th>Title</th><th>Goal</th><th>Raised</th><th>Donors</th><th>Status</th><th>On-chain</th><th></th></tr></thead>
              <tbody>
                ${campaigns.map(c => `
                  <tr>
                    <td><strong>${c.title}</strong></td>
                    <td>${c.goal_amount} ETH</td>
                    <td>${(c.raised_amount||0).toFixed(4)} ETH</td>
                    <td>${c.donor_count}</td>
                    <td><span class="badge badge-${c.status}">${c.status}</span></td>
                    <td>${c.contract_registered ? "✓" : "—"}</td>
                    <td><button class="btn btn-outline" onclick="router.go('campaign','${c.id}')">View</button></td>
                  </tr>`).join("")}
              </tbody>
            </table>
          </div>` : renderEmpty("📭", "You haven't created any campaigns yet.")}

        <!-- Wallet -->
        <div class="section-header" style="margin-top:40px">
          <h3>Wallet</h3>
        </div>
        <div style="background:var(--surface);border:1px solid var(--border);border-radius:12px;padding:24px">
          ${auth.user.wallet_address
            ? `<p style="font-family:monospace;color:var(--success)">${auth.user.wallet_address}</p>`
            : `<p style="color:var(--text-muted)">No wallet linked.</p>`}
          <button class="btn btn-outline" style="margin-top:12px" onclick="web3Manager.connectWallet()">
            🦊 ${auth.user.wallet_address ? "Reconnect" : "Connect"} MetaMask
          </button>
        </div>

        <!-- Donation history -->
        <div class="section-header" style="margin-top:40px">
          <h3>My Donation History</h3>
        </div>
        ${donations.length ? `
          <div class="table-wrap">
            <table>
              <thead><tr><th>Campaign</th><th>Amount (ETH)</th><th>Date</th><th>Tx Hash</th></tr></thead>
              <tbody>
                ${donations.map(d => `
                  <tr>
                    <td><a onclick="router.go('campaign','${d.campaign_id}')" style="color:var(--accent);cursor:pointer">${d.campaign_id}</a></td>
                    <td><strong>${d.amount_eth}</strong></td>
                    <td style="color:var(--text-muted)">${new Date(d.created_at).toLocaleDateString()}</td>
                    <td class="tx-hash"><a href="${web3Manager.getEtherscanUrl(d.tx_hash)}" target="_blank" rel="noopener">${d.tx_hash.slice(0,12)}…</a></td>
                  </tr>`).join("")}
              </tbody>
            </table>
          </div>` : renderEmpty("💳", "You haven't donated to any campaigns yet.")}
      </div>`;
  } catch (e) {
    app.innerHTML = `<div class="page"><p>Error loading dashboard: ${e.message}</p></div>`;
  }
};

/**
 * pages/admin.js — Admin panel
 */
pages.admin = async function () {
  if (!auth.isAdmin()) { toast("Admin access required", "error"); router.go("home"); return; }

  const app = document.getElementById("app");
  app.innerHTML = renderLoading();

  try {
    const [stats, { campaigns }, { users }] = await Promise.all([
      api.adminStats(),
      api.adminCampaigns(),
      api.adminUsers()
    ]);

    app.innerHTML = `
      <div class="page">
        <div class="section-header">
          <h2>Admin Panel</h2>
        </div>

        <!-- Stats -->
        <div class="dashboard-grid">
          <div class="stat-card"><div class="icon">👥</div><div class="value">${stats.total_users}</div><div class="label">Total Users</div></div>
          <div class="stat-card"><div class="icon">🆕</div><div class="value">${stats.new_users_7d}</div><div class="label">New Users (7d)</div></div>
          <div class="stat-card"><div class="icon">🏕</div><div class="value">${stats.total_campaigns}</div><div class="label">Total Campaigns</div></div>
          <div class="stat-card"><div class="icon">✅</div><div class="value">${stats.active_campaigns}</div><div class="label">Active</div></div>
          <div class="stat-card"><div class="icon">💸</div><div class="value">${stats.total_donations}</div><div class="label">Donations</div></div>
          <div class="stat-card"><div class="icon">Ξ</div><div class="value">${stats.total_eth_raised}</div><div class="label">ETH Raised</div></div>
        </div>

        <!-- Campaigns -->
        <div class="section-header" style="margin-top:40px"><h3>All Campaigns</h3></div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Title</th><th>Category</th><th>Raised</th><th>Donors</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>
              ${campaigns.map(c => `
                <tr>
                  <td><strong>${c.title}</strong></td>
                  <td>${c.category}</td>
                  <td>${(c.raised_amount||0).toFixed(4)} ETH</td>
                  <td>${c.donor_count}</td>
                  <td><span class="badge badge-${c.status}">${c.status}</span></td>
                  <td>
                    <select onchange="admin_setCampaignStatus('${c.id}', this.value)" style="width:auto;padding:4px 8px;font-size:0.8rem">
                      ${["active","paused","completed","removed"].map(s =>
                        `<option value="${s}" ${s === c.status ? "selected" : ""}>${s}</option>`
                      ).join("")}
                    </select>
                  </td>
                </tr>`).join("")}
            </tbody>
          </table>
        </div>

        <!-- Users -->
        <div class="section-header" style="margin-top:40px"><h3>All Users</h3></div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>
              ${users.map(u => `
                <tr>
                  <td><strong>${u.name}</strong></td>
                  <td style="color:var(--text-muted)">${u.email}</td>
                  <td>${u.role}</td>
                  <td><span class="badge ${u.is_active ? 'badge-active' : 'badge-removed'}">${u.is_active ? "Active" : "Suspended"}</span></td>
                  <td>
                    <button class="btn btn-outline" onclick="admin_toggleUser('${u.id}', ${u.is_active})">
                      ${u.is_active ? "Suspend" : "Activate"}
                    </button>
                  </td>
                </tr>`).join("")}
            </tbody>
          </table>
        </div>
      </div>`;
  } catch (e) {
    app.innerHTML = `<div class="page"><p>Error: ${e.message}</p></div>`;
  }
};

async function admin_setCampaignStatus(id, status) {
  try {
    await api.adminUpdateCampaign(id, { status });
    toast(`Campaign status set to "${status}"`, "success");
  } catch (e) {
    toast(e.message, "error");
  }
}

async function admin_toggleUser(id, currentlyActive) {
  try {
    await api.adminUpdateUser(id, { is_active: !currentlyActive });
    toast(`User ${currentlyActive ? "suspended" : "activated"}`, "success");
    pages.admin();
  } catch (e) {
    toast(e.message, "error");
  }
}
