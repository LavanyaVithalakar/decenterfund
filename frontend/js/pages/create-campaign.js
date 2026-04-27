/**
 * pages/create-campaign.js
 */
pages.createCampaign = async function () {
  if (!auth.isLoggedIn()) { router.go("login"); return; }

  const { categories } = await api.getCategories().catch(() => ({ categories: [] }));
  const catOptions = ["education","health","tech","environment","arts","community","sports","animals"]
    .concat(categories.filter(c => !["education","health","tech","environment","arts","community","sports","animals"].includes(c)))
    .map(c => `<option value="${c}">${c.charAt(0).toUpperCase()+c.slice(1)}</option>`)
    .join("");

  const app = document.getElementById("app");
  app.innerHTML = `
    <div class="page-narrow" style="max-width:700px">
      <div style="margin-bottom:32px">
        <h2 style="font-size:1.8rem">Start a Campaign</h2>
        <p style="color:var(--text-muted);margin-top:6px">Your campaign will be registered on the Ethereum blockchain for transparent fund tracking.</p>
      </div>

      <div id="create-error" class="alert alert-warning" style="display:none"></div>
      <div id="create-info"  class="alert alert-info"    style="display:none"></div>

      <div class="form-group">
        <label>Campaign Title *</label>
        <input type="text" id="c-title" placeholder="Give your campaign a clear, compelling title" maxlength="120">
      </div>
      <div class="form-group">
        <label>Category *</label>
        <select id="c-category"><option value="">Select a category</option>${catOptions}</select>
      </div>
      <div class="form-group">
        <label>Description *</label>
        <textarea id="c-description" rows="5" placeholder="Explain what you're raising funds for, how the funds will be used, and why it matters…"></textarea>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px">
        <div class="form-group">
          <label>Goal Amount (ETH) *</label>
          <input type="number" id="c-goal" placeholder="e.g. 1.5" step="0.001" min="0.001">
        </div>
        <div class="form-group">
          <label>Deadline</label>
          <input type="date" id="c-deadline">
        </div>
      </div>
      <div class="form-group">
        <label>Tags <span style="color:var(--text-dim)">(comma-separated)</span></label>
        <input type="text" id="c-tags" placeholder="e.g. india, students, open-source">
      </div>
      <div class="form-group">
        <label>Campaign Image URL <span style="color:var(--text-dim)">(optional)</span></label>
        <input type="url" id="c-image" placeholder="https://…">
      </div>

      ${!auth.user?.wallet_address ? `
        <div class="alert alert-warning">
          ⚠ No wallet linked. <a onclick="web3Manager.connectWallet()" style="color:var(--accent);cursor:pointer">Connect MetaMask</a> before creating — required for fund withdrawal.
        </div>` : ""}

      <button class="btn btn-primary" style="width:100%;padding:14px;font-size:1rem" id="create-btn" onclick="create_submit()">
        🚀 Launch Campaign
      </button>
    </div>`;

  // Set default deadline to 30 days from now
  const d = new Date(); d.setDate(d.getDate() + 30);
  document.getElementById("c-deadline").value = d.toISOString().split("T")[0];
};

async function create_submit() {
  const title       = document.getElementById("c-title").value.trim();
  const category    = document.getElementById("c-category").value;
  const description = document.getElementById("c-description").value.trim();
  const goalStr     = document.getElementById("c-goal").value;
  const deadline    = document.getElementById("c-deadline").value;
  const tagsRaw     = document.getElementById("c-tags").value;
  const imageUrl    = document.getElementById("c-image").value.trim();
  const errEl       = document.getElementById("create-error");
  const infoEl      = document.getElementById("create-info");
  const btn         = document.getElementById("create-btn");

  errEl.style.display = "none";
  infoEl.style.display = "none";

  if (!title || !category || !description || !goalStr) {
    errEl.textContent = "Title, category, description, and goal amount are required.";
    errEl.style.display = "";
    return;
  }

  const goal = parseFloat(goalStr);
  if (isNaN(goal) || goal <= 0) {
    errEl.textContent = "Goal amount must be a positive number.";
    errEl.style.display = "";
    return;
  }

  const tags = tagsRaw.split(",").map(t => t.trim()).filter(Boolean);

  btn.disabled = true;
  btn.textContent = "Creating campaign…";

  try {
    // 1. Create in MongoDB
    const { campaign } = await api.createCampaign({
      title, category, description,
      goal_amount: goal,
      tags,
      image_url: imageUrl || null,
      deadline: deadline || null,
      creator_wallet: web3Manager.account || auth.user?.wallet_address
    });

    // 2. Register on blockchain (if wallet is connected and contract loaded)
    if (web3Manager.account && web3Manager.contract) {
      infoEl.textContent = "Registering campaign on blockchain…";
      infoEl.style.display = "";

      const creatorWallet = web3Manager.account || auth.user.wallet_address;
      try {
        await web3Manager.registerCampaign(campaign.id, creatorWallet);
        await api.markRegistered(campaign.id);
        toast("Campaign registered on blockchain!", "success");
      } catch (e) {
        toast(`Blockchain registration failed: ${e.message}. Campaign saved to DB.`, "error");
      }
    } else {
      toast("Campaign created (connect wallet to register on blockchain)", "info");
    }

    infoEl.style.display = "none";
    toast("Campaign launched successfully!", "success");
    router.go("campaign", campaign.id);

  } catch (e) {
    errEl.textContent = e.message;
    errEl.style.display = "";
    btn.disabled = false;
    btn.textContent = "🚀 Launch Campaign";
  }
}
