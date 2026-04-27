/**
 * pages/campaign-detail.js
 */
pages.campaignDetail = async function (campaignId) {
  const app = document.getElementById("app");
  app.innerHTML = renderLoading();

  try {
    const [{ campaign }, { donations }, { reviews }] = await Promise.all([
      api.getCampaign(campaignId),
      api.getCampaignDonations(campaignId),
      api.getCampaignReviews(campaignId)
    ]);

    const isOwner = auth.user && str(campaign.creator_id) === str(auth.user.id);
    const hasReviewed = reviews.some(r => auth.user && r.reviewer_id === auth.user.id);
    const deadline = campaign.deadline ? new Date(campaign.deadline) : null;
    const daysLeft = deadline ? Math.max(0, Math.ceil((deadline - Date.now()) / 86400000)) : null;

    app.innerHTML = `
      <div class="page">
        ${campaign.image_url
          ? `<img class="campaign-detail-hero" src="${campaign.image_url}" alt="${campaign.title}">`
          : `<div class="campaign-detail-hero" style="display:flex;align-items:center;justify-content:center;font-size:5rem;background:var(--surface2)">${categoryEmoji(campaign.category)}</div>`
        }

        <div class="detail-grid">
          <!-- Left: info -->
          <div>
            <div style="display:flex;gap:10px;align-items:center;margin-bottom:12px;flex-wrap:wrap">
              <span class="tag">${campaign.category}</span>
              <span class="badge badge-${campaign.status}">${campaign.status}</span>
              ${campaign.contract_registered ? '<span class="badge" style="background:rgba(16,185,129,.15);color:var(--success)">⛓ On-chain</span>' : ''}
            </div>

            <h1 style="font-size:1.8rem;line-height:1.2;margin-bottom:12px">${campaign.title}</h1>

            <div style="color:var(--text-muted);font-size:0.85rem;margin-bottom:20px">
              By <strong style="color:var(--text)">${campaign.creator_name}</strong>
              ${daysLeft !== null ? ` &nbsp;·&nbsp; <strong style="color:${daysLeft < 5 ? 'var(--danger)' : 'var(--text)'}">${daysLeft} days left</strong>` : ""}
              &nbsp;·&nbsp; ${campaign.donor_count} donors
            </div>

            <div style="background:var(--surface);border:1px solid var(--border);border-radius:12px;padding:20px;margin-bottom:24px">
              ${renderProgressBar(campaign.raised_amount, campaign.goal_amount)}
            </div>

            <p style="line-height:1.8;color:var(--text-muted);white-space:pre-wrap">${campaign.description}</p>

            ${campaign.tags.length ? `<div style="margin-top:16px">${campaign.tags.map(t=>`<span class="tag">${t}</span>`).join("")}</div>` : ""}

            <!-- Transaction history -->
            <div class="reviews-section">
              <h3 style="margin-bottom:16px">Transaction History (${donations.length})</h3>
              ${donations.length ? `
                <div class="table-wrap">
                  <table>
                    <thead><tr><th>Donor</th><th>Amount (ETH)</th><th>Date</th><th>Tx</th></tr></thead>
                    <tbody>
                      ${donations.map(d => `
                        <tr>
                          <td class="tx-hash">${d.donor_wallet.slice(0,8)}…${d.donor_wallet.slice(-4)}</td>
                          <td><strong>${parseFloat(d.amount_eth).toFixed(6)}</strong></td>
                          <td style="color:var(--text-muted)">${new Date(d.created_at).toLocaleDateString()}</td>
                          <td class="tx-hash"><a href="${web3Manager.getEtherscanUrl(d.tx_hash)}" target="_blank" rel="noopener">${d.tx_hash.slice(0,10)}…</a></td>
                        </tr>`).join("")}
                    </tbody>
                  </table>
                </div>` : renderEmpty("📭", "No donations yet — be the first!")}
            </div>

            <!-- Reviews -->
            <div class="reviews-section">
              <h3 style="margin-bottom:16px">Reviews (${reviews.length}) — ${renderStars(campaign.average_rating)} ${campaign.average_rating.toFixed(1)}</h3>

              ${auth.isLoggedIn() && !hasReviewed ? `
                <div class="card" style="padding:20px;margin-bottom:20px">
                  <h4 style="margin-bottom:12px">Write a Review</h4>
                  <div class="rating-input" id="star-input">
                    ${[1,2,3,4,5].map(n=>`<button class="star-btn" data-val="${n}" onclick="setRating(${n})">☆</button>`).join("")}
                  </div>
                  <input type="hidden" id="r-rating" value="0">
                  <textarea id="r-comment" placeholder="Share your experience or thoughts on this campaign…" rows="3"></textarea>
                  <button class="btn btn-primary" style="margin-top:10px" onclick="submitReview('${campaign.id}')">Submit Review</button>
                </div>` : ""}

              ${reviews.length
                ? reviews.map(r => `
                  <div class="review-card">
                    <div class="review-header">
                      <strong>${r.reviewer_name}</strong>
                      <span class="stars">${renderStars(r.rating)}</span>
                    </div>
                    <p style="font-size:0.875rem;color:var(--text-muted)">${r.comment}</p>
                    <div style="font-size:0.75rem;color:var(--text-dim);margin-top:8px">${new Date(r.created_at).toLocaleDateString()}</div>
                  </div>`).join("")
                : renderEmpty("💬", "No reviews yet.")}
            </div>
          </div>

          <!-- Right: donate box -->
          <div class="donate-box">
            <h3>Support this Campaign</h3>

            ${!auth.isLoggedIn() ? `
              <p style="font-size:0.85rem;color:var(--text-muted);margin-bottom:16px">Please <a onclick="router.go('login')" style="color:var(--accent);cursor:pointer">login</a> to donate.</p>` : ""}

            ${!web3Manager.account ? `
              <button class="btn btn-outline" style="width:100%;margin-bottom:12px" onclick="web3Manager.connectWallet()">
                🦊 Connect MetaMask
              </button>` : `
              <div style="font-size:0.78rem;color:var(--success);margin-bottom:12px">
                ✓ Wallet: ${web3Manager.account.slice(0,8)}…${web3Manager.account.slice(-4)}
              </div>`}

            <div style="font-size:0.8rem;color:var(--text-muted);margin-bottom:8px">Quick amounts (ETH)</div>
            <div class="amount-presets">
              ${[0.01, 0.05, 0.1, 0.5, 1.0, 5.0].map(a =>
                `<button class="preset-btn" onclick="setDonateAmount(${a})">${a}</button>`
              ).join("")}
            </div>

            <div class="form-group">
              <label>Custom Amount (ETH)</label>
              <input type="number" id="donate-amount" placeholder="0.00" step="0.001" min="0.001">
            </div>

            <div id="donate-error" class="alert alert-warning" style="display:none"></div>
            <div id="donate-info"  class="alert alert-info"   style="display:none"></div>

            <button class="btn btn-success" style="width:100%;padding:14px;font-size:1rem"
              id="donate-btn"
              onclick="submitDonation('${campaign.id}', '${campaign.contract_registered}')"
              ${!auth.isLoggedIn() ? "disabled" : ""}>
              Donate with ETH
            </button>

            ${isOwner ? `
              <hr style="border-color:var(--border);margin:20px 0">
              <button class="btn btn-outline" style="width:100%" onclick="withdraw('${campaign.id}')">
                Withdraw Funds
              </button>` : ""}

            <p style="font-size:0.72rem;color:var(--text-dim);margin-top:12px;text-align:center">
              2% platform fee applies. Funds go directly to the smart contract.
            </p>
          </div>
        </div>
      </div>`;
  } catch (e) {
    app.innerHTML = `<div class="page"><div class="empty-state"><p>Failed to load campaign: ${e.message}</p></div></div>`;
  }
};

function str(v) { return v ? String(v) : ""; }

function setDonateAmount(val) {
  document.getElementById("donate-amount").value = val;
  document.querySelectorAll(".preset-btn").forEach(b => b.classList.remove("selected"));
  event.target.classList.add("selected");
}

function setRating(n) {
  document.getElementById("r-rating").value = n;
  document.querySelectorAll(".star-btn").forEach(b => {
    b.textContent = parseInt(b.dataset.val) <= n ? "★" : "☆";
    b.classList.toggle("active", parseInt(b.dataset.val) <= n);
  });
}

async function submitDonation(campaignId, contractRegistered) {
  const amount = parseFloat(document.getElementById("donate-amount").value);
  const errEl  = document.getElementById("donate-error");
  const infoEl = document.getElementById("donate-info");
  const btn    = document.getElementById("donate-btn");

  errEl.style.display = "none";
  infoEl.style.display = "none";

  if (!amount || amount <= 0) {
    errEl.textContent = "Enter a valid ETH amount.";
    errEl.style.display = "";
    return;
  }
  if (!web3Manager.account) {
    errEl.textContent = "Connect your MetaMask wallet first.";
    errEl.style.display = "";
    return;
  }
  if (contractRegistered !== "true") {
    errEl.textContent = "This campaign is not yet registered on the blockchain.";
    errEl.style.display = "";
    return;
  }

  btn.disabled = true;
  btn.textContent = "Waiting for MetaMask…";
  infoEl.textContent = "Confirm the transaction in MetaMask…";
  infoEl.style.display = "";

  try {
    // 1. Execute on-chain donation
    const { transactionHash, blockNumber } = await web3Manager.donate(campaignId, amount);

    infoEl.textContent = "Transaction confirmed! Recording in database…";

    // 2. Record donation in MongoDB
    await api.recordDonation({
      campaign_id: campaignId,
      donor_wallet: web3Manager.account,
      amount_eth: amount,
      tx_hash: transactionHash,
      block_number: blockNumber
    });

    infoEl.style.display = "none";
    toast(`Donated ${amount} ETH successfully!`, "success");

    // Reload the page with fresh data
    pages.campaignDetail(campaignId);

  } catch (e) {
    errEl.textContent = e.message;
    errEl.style.display = "";
    infoEl.style.display = "none";
    btn.disabled = false;
    btn.textContent = "Donate with ETH";
  }
}

async function submitReview(campaignId) {
  const rating  = parseInt(document.getElementById("r-rating").value);
  const comment = document.getElementById("r-comment").value.trim();

  if (!rating) { toast("Please select a star rating.", "error"); return; }
  if (!comment) { toast("Please write a comment.", "error"); return; }

  try {
    await api.submitReview({ campaign_id: campaignId, rating, comment });
    toast("Review submitted!", "success");
    pages.campaignDetail(campaignId);
  } catch (e) {
    toast(e.message, "error");
  }
}

async function withdraw(campaignId) {
  if (!web3Manager.account) { toast("Connect wallet first.", "error"); return; }
  if (!confirm("Withdraw all available funds from this campaign?")) return;

  try {
    const txHash = await web3Manager.withdrawFunds(campaignId);
    toast(`Withdrawal successful! Tx: ${txHash.slice(0, 12)}…`, "success");
  } catch (e) {
    toast(`Withdrawal failed: ${e.message}`, "error");
  }
}
