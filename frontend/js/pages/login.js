/**
 * pages/login.js
 */
pages.login = function () {
  const app = document.getElementById("app");
  app.innerHTML = `
    <div class="auth-page">
      <div class="auth-card">
        <h2>Welcome Back</h2>
        <p class="subtitle">Sign in to manage and donate to campaigns</p>

        <div id="login-error" class="alert alert-warning" style="display:none"></div>

        <div class="form-group">
          <label>Email</label>
          <input type="email" id="l-email" placeholder="you@example.com" autocomplete="email">
        </div>
        <div class="form-group">
          <label>Password</label>
          <input type="password" id="l-password" placeholder="••••••••" autocomplete="current-password">
        </div>

        <button class="btn btn-primary" style="width:100%" id="login-submit" onclick="login_submit()">
          Sign In
        </button>

        <div class="auth-switch">
          No account? <a onclick="router.go('register')">Register here</a>
        </div>
      </div>
    </div>`;

  document.getElementById("l-password").addEventListener("keydown", e => {
    if (e.key === "Enter") login_submit();
  });
};

async function login_submit() {
  const email    = document.getElementById("l-email").value.trim();
  const password = document.getElementById("l-password").value;
  const errEl    = document.getElementById("login-error");
  const btn      = document.getElementById("login-submit");

  if (!email || !password) {
    errEl.textContent = "Email and password are required.";
    errEl.style.display = "";
    return;
  }

  btn.disabled = true;
  btn.textContent = "Signing in…";
  errEl.style.display = "none";

  try {
    const { token, user } = await api.login({ email, password });
    auth.setSession(token, user);

    // Auto-connect wallet if MetaMask is available and already authorized
    if (window.ethereum) {
      const accounts = await window.ethereum.request({ method: "eth_accounts" });
      if (accounts.length) await web3Manager.connectWallet();
    }

    toast(`Welcome back, ${user.name}!`, "success");
    router.go("home");
  } catch (e) {
    errEl.textContent = e.message;
    errEl.style.display = "";
    btn.disabled = false;
    btn.textContent = "Sign In";
  }
}
