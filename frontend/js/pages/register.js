/**
 * pages/register.js
 */
pages.register = function () {
  const app = document.getElementById("app");
  app.innerHTML = `
    <div class="auth-page">
      <div class="auth-card">
        <h2>Create Account</h2>
        <p class="subtitle">Join the decentralized fundraising platform</p>

        <div id="reg-error" class="alert alert-warning" style="display:none"></div>

        <div class="form-group">
          <label>Full Name</label>
          <input type="text" id="r-name" placeholder="Your name" autocomplete="name">
        </div>
        <div class="form-group">
          <label>Email</label>
          <input type="email" id="r-email" placeholder="you@example.com" autocomplete="email">
        </div>
        <div class="form-group">
          <label>Password</label>
          <input type="password" id="r-password" placeholder="Minimum 8 characters" autocomplete="new-password">
        </div>
        <div class="form-group">
          <label>Interests <span style="color:var(--text-dim)">(optional — helps recommendations)</span></label>
          <select id="r-interests" multiple style="height:100px">
            <option value="education">Education</option>
            <option value="health">Health</option>
            <option value="tech">Technology</option>
            <option value="environment">Environment</option>
            <option value="arts">Arts & Culture</option>
            <option value="community">Community</option>
            <option value="sports">Sports</option>
            <option value="animals">Animals</option>
          </select>
          <div class="form-error" style="color:var(--text-muted)">Hold Ctrl/Cmd to select multiple</div>
        </div>

        <button class="btn btn-primary" style="width:100%" id="reg-submit" onclick="register_submit()">
          Create Account
        </button>

        <div class="auth-switch">
          Already have an account? <a onclick="router.go('login')">Sign in</a>
        </div>
      </div>
    </div>`;
};

async function register_submit() {
  const name     = document.getElementById("r-name").value.trim();
  const email    = document.getElementById("r-email").value.trim();
  const password = document.getElementById("r-password").value;
  const interestEl = document.getElementById("r-interests");
  const interests = Array.from(interestEl.selectedOptions).map(o => o.value);
  const errEl    = document.getElementById("reg-error");
  const btn      = document.getElementById("reg-submit");

  if (!name || !email || !password) {
    errEl.textContent = "Name, email, and password are required.";
    errEl.style.display = "";
    return;
  }
  if (password.length < 8) {
    errEl.textContent = "Password must be at least 8 characters.";
    errEl.style.display = "";
    return;
  }

  btn.disabled = true;
  btn.textContent = "Creating account…";
  errEl.style.display = "none";

  try {
    const { token, user } = await api.register({ name, email, password, interests });
    auth.setSession(token, user);

    // Update interests if selected
    if (interests.length) {
      await api.updateInterests(interests).catch(() => {});
    }

    toast(`Account created! Welcome, ${user.name}`, "success");
    router.go("home");
  } catch (e) {
    errEl.textContent = e.message;
    errEl.style.display = "";
    btn.disabled = false;
    btn.textContent = "Create Account";
  }
}
