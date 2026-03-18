(() => {
  const STYLE_ID = 'smdetox-injected-styles';
  const GRAYSCALE_CLASS = 'smdetox-grayscale';

  if (!document.getElementById(STYLE_ID)) {
    const styleEl = document.createElement('style');
    styleEl.id = STYLE_ID;
    styleEl.textContent = 'html.' + GRAYSCALE_CLASS + ' { filter: grayscale(100%) !important; }';
    document.head.appendChild(styleEl);
  }

  const hostname = window.location.hostname.replace(/^www\./, '');

  chrome.storage.local.get({ sites: {} }, (data) => {
    const siteData = data.sites[hostname];
    if (siteData && siteData.grayscale) {
      document.documentElement.classList.add(GRAYSCALE_CLASS);
    } else {
      document.documentElement.classList.remove(GRAYSCALE_CLASS);
    }
  });

  if (!window._smdetoxListenerAdded) {
    window._smdetoxListenerAdded = true;
    chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
      if (message.action === 'setGrayscale') {
        if (message.enable) {
          document.documentElement.classList.add(GRAYSCALE_CLASS);
        } else {
          document.documentElement.classList.remove(GRAYSCALE_CLASS);
        }
        sendResponse({ ok: true });
      }
    });
  }
})();