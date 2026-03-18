const METRIC_SELECTORS = {
  'twitter.com': [
    '[data-testid="like"] span',
    '[data-testid="retweet"] span',
    '[data-testid="reply"] span',
    'a[href$="/followers"] span',
    'a[href$="/following"] span',
    'a[href$="/verified_followers"] span'
  ],
  'x.com': [
    '[data-testid="like"] span',
    '[data-testid="retweet"] span',
    '[data-testid="reply"] span',
    'a[href$="/followers"] span',
    'a[href$="/following"] span',
    'a[href$="/verified_followers"] span'
  ],
  'youtube.com': [
    '#info #count',
    '.view-count',
    'ytd-video-view-count-renderer',
    '#top-level-buttons-computed ytd-toggle-button-renderer:first-child #text',
    '#owner-sub-count',
    'yt-formatted-string#subscriber-count',
    '#count.ytd-comments-header-renderer'
  ]
};

const STYLE_ID = 'smdetox-injected-styles';
const GRAYSCALE_CLASS = 'smdetox-grayscale';
const METRIC_HIDE_CLASS = 'smdetox-hide-metrics';

const hostname = window.location.hostname.replace(/^www\./, '');

function ensureStyleTag() {
  let styleEl = document.getElementById(STYLE_ID);
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = STYLE_ID;
    styleEl.textContent = buildStyleContent();
    document.head.appendChild(styleEl);
  }
  return styleEl;
}

function buildStyleContent() {
  let css = 'html.' + GRAYSCALE_CLASS + ' { filter: grayscale(100%) !important; }\n';

  const selectors = METRIC_SELECTORS[hostname];
  if (selectors) {
    const selectorList = selectors.map(s => 'html.' + METRIC_HIDE_CLASS + ' ' + s).join(',\n');
    css += selectorList + ' { visibility: hidden !important; }\n';
  }

  return css;
}

function applyGrayscale(enable) {
  ensureStyleTag();
  if (enable) {
    document.documentElement.classList.add(GRAYSCALE_CLASS);
  } else {
    document.documentElement.classList.remove(GRAYSCALE_CLASS);
  }
}

function applyMetricHiding(hide) {
  ensureStyleTag();
  if (hide) {
    document.documentElement.classList.add(METRIC_HIDE_CLASS);
  } else {
    document.documentElement.classList.remove(METRIC_HIDE_CLASS);
  }
}

async function loadAndApplySettings() {
  const data = await chrome.storage.local.get({ sites: {} });
  const siteData = data.sites[hostname];
  if (siteData) {
    applyGrayscale(siteData.grayscale);
    applyMetricHiding(siteData.hideMetrics);
  }
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === 'setGrayscale') {
    applyGrayscale(message.enable);
    sendResponse({ ok: true });
    return false;
  } else if (message.action === 'toggleMetrics') {
    applyMetricHiding(message.hide);
    sendResponse({ ok: true });
    return false;
  }
});

loadAndApplySettings();