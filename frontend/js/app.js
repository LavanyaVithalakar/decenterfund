/**
 * app.js — Application bootstrap
 * Initializes auth, web3, and routes to the home page
 */

(async function init() {
  // 1. Init auth state from localStorage
  auth.init();

  // 2. Load contract info and check MetaMask
  await web3Manager.init();

  // 3. If already logged in, refresh user from backend
  if (auth.isLoggedIn()) {
    await auth.loadUser();

    // Auto-reconnect wallet if MetaMask was previously authorized
    if (window.ethereum) {
      const accounts = await window.ethereum.request({ method: "eth_accounts" }).catch(() => []);
      if (accounts.length) {
        await web3Manager.connectWallet();
      }
    }
  }

  // 4. Handle browser back/forward
  window.addEventListener("popstate", () => {
    const hash = window.location.hash.slice(1) || "home";
    const [name, param] = hash.split("/");
    router.go(name, param);
  });

  // 5. Route to home
  router.go("home");
})();
