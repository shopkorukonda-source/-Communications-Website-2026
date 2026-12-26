// Injected as a tiny isolated-world bridge by each adapter's content script.
window.addEventListener("slv-sync-candidate", event => {
  // This file is intentionally unused in v0.1; adapters dispatch from the isolated content-script world.
});