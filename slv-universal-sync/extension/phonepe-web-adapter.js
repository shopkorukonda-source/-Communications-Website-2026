(() => {
  "use strict";
  let timer;
  const run = () => window.SLVTransactionCapture?.capture("phonepe_business_web");
  const schedule = () => {
    clearTimeout(timer);
    timer = setTimeout(run, 900);
  };
  const observer = new MutationObserver(schedule);
  if (document.body) observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  window.addEventListener("load", schedule, { once: true });
  schedule();
})();