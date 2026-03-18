document.addEventListener('DOMContentLoaded', async () => {
  const SUPPORTED_METRIC_SITES = {
    'twitter.com': '(likes, retweets, followers)',
    'x.com': '(likes, retweets, followers)',
    'youtube.com': '(likes, views, subscribers)'
  };

  const THREE_DAYS_MS = 3 * 24 * 60 * 60 * 1000;
  const RATING_USE_THRESHOLD = 5;

  const grayscaleToggle = document.getElementById('grayscale-toggle');
  const currentSiteNameEl = document.getElementById('current-site-name');
  const metricsSection = document.getElementById('metrics-section');
  const metricsToggle = document.getElementById('metrics-toggle');
  const metricsSublabel = document.getElementById('metrics-sublabel');
  const onboardingSection = document.getElementById('onboarding-section');
  const onboardingDismiss = document.getElementById('onboarding-dismiss');
  const sitesSection = document.getElementById('sites-section');
  const sitesExpandBtn = document.getElementById('sites-expand-btn');
  const expandChevron = document.getElementById('expand-chevron');
  const sitesListContainer = document.getElementById('sites-list-container');
  const sitesList = document.getElementById('sites-list');
  const addCurrentSiteBtn = document.getElementById('add-current-site');
  const addSiteLabel = document.getElementById('add-site-label');
  const welcomeBanner = document.getElementById('welcome-banner');
  const ratingPrompt = document.getElementById('rating-prompt');
  const ratingLink = document.getElementById('rating-link');
  const ratingDismiss = document.getElementById('rating-dismiss');

  let currentHostname = null;
  let sitesExpanded = false;

  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  const currentTab = tabs[0];
  if (currentTab && currentTab.url) {
    try {
      const url = new URL(currentTab.url);
      currentHostname = url.hostname.replace(/^www\./, '');
    } catch (e) {
      currentHostname = null;
    }
  }

  if (!currentHostname || currentTab.url.startsWith('chrome://') || currentTab.url.startsWith('chrome-extension://')) {
    currentSiteNameEl.textContent = 'Not available';
    grayscaleToggle.disabled = true;
    grayscaleToggle.style.opacity = '0.5';
    grayscaleToggle.style.cursor = 'default';
    return;
  }

  currentSiteNameEl.textContent = currentHostname;
  grayscaleToggle.setAttribute('aria-label', 'Toggle grayscale for ' + currentHostname);

  const data = await chrome.storage.local.get({
    sites: {},
    onboardingSeen: false,
    installDate: null,
    lastActiveDate: null,
    ratingPromptDismissed: false,
    useCount: 0
  });

  const sites = data.sites;
  const now = Date.now();

  if (!data.installDate) {
    await chrome.storage.local.set({ installDate: now });
  }

  const useCount = data.useCount + 1;
  await chrome.storage.local.set({ useCount: useCount, lastActiveDate: now });

  const siteData = sites[currentHostname] || { grayscale: false, hideMetrics: false };

  setToggleState(grayscaleToggle, siteData.grayscale);

  if (SUPPORTED_METRIC_SITES[currentHostname]) {
    metricsSection.hidden = false;
    metricsSublabel.textContent = SUPPORTED_METRIC_SITES[currentHostname];
    metricsToggle.setAttribute('aria-label', 'Toggle engagement metric hiding for ' + currentHostname);
    setToggleState(metricsToggle, siteData.hideMetrics);
  }

  if (!data.onboardingSeen) {
    onboardingSection.hidden = false;
  } else {
    sitesSection.hidden = false;
    renderSitesList(sites);
  }

  if (data.onboardingSeen && data.lastActiveDate) {
    const timeSinceActive = now - data.lastActiveDate;
    const allOff = Object.values(sites).every(s => !s.grayscale);
    if (timeSinceActive > THREE_DAYS_MS && allOff && Object.keys(sites).length > 0) {
      welcomeBanner.hidden = false;
      setTimeout(() => {
        welcomeBanner.hidden = true;
      }, 5000);
    }
  }

  if (!data.ratingPromptDismissed && useCount >= RATING_USE_THRESHOLD) {
    ratingPrompt.hidden = false;
    ratingLink.href = 'https://chrome.google.com/webstore/detail/' + chrome.runtime.id;
  }

  grayscaleToggle.addEventListener('click', async () => {
    const isOn = grayscaleToggle.getAttribute('aria-checked') === 'true';
    const newState = !isOn;
    setToggleState(grayscaleToggle, newState);

    await saveSiteSetting(currentHostname, 'grayscale', newState);
    await applyGrayscaleToTab(currentTab.id, newState);

    dismissWelcomeBanner();
  });

  metricsToggle.addEventListener('click', async () => {
    const isOn = metricsToggle.getAttribute('aria-checked') === 'true';
    const newState = !isOn;
    setToggleState(metricsToggle, newState);

    await saveSiteSetting(currentHostname, 'hideMetrics', newState);
    await sendMessageToTab(currentTab.id, {
      action: 'toggleMetrics',
      hide: newState
    });

    dismissWelcomeBanner();
  });

  onboardingDismiss.addEventListener('click', async () => {
    await chrome.storage.local.set({ onboardingSeen: true });
    onboardingSection.hidden = true;
    sitesSection.hidden = false;
    const freshData = await chrome.storage.local.get({ sites: {} });
    renderSitesList(freshData.sites);
  });

  sitesExpandBtn.addEventListener('click', () => {
    sitesExpanded = !sitesExpanded;
    sitesListContainer.hidden = !sitesExpanded;
    expandChevron.classList.toggle('expanded', sitesExpanded);
    sitesExpandBtn.setAttribute('aria-label',
      sitesExpanded ? 'Collapse managed sites list' : 'Expand managed sites list'
    );
  });

  addCurrentSiteBtn.addEventListener('click', async () => {
    await saveSiteSetting(currentHostname, 'grayscale', false);
    const freshData = await chrome.storage.local.get({ sites: {} });
    renderSitesList(freshData.sites);
    addCurrentSiteBtn.hidden = true;
  });

  ratingDismiss.addEventListener('click', async () => {
    await chrome.storage.local.set({ ratingPromptDismissed: true });
    ratingPrompt.hidden = true;
  });

  ratingLink.addEventListener('click', async () => {
    await chrome.storage.local.set({ ratingPromptDismissed: true });
  });

  function setToggleState(toggleEl, isOn) {
    toggleEl.setAttribute('aria-checked', String(isOn));
  }

  async function saveSiteSetting(hostname, key, value) {
    const result = await chrome.storage.local.get({ sites: {} });
    const currentSites = result.sites;
    if (!currentSites[hostname]) {
      currentSites[hostname] = { grayscale: false, hideMetrics: false };
    }
    currentSites[hostname][key] = value;
    await chrome.storage.local.set({ sites: currentSites });
  }

  async function applyGrayscaleToTab(tabId, enable) {
    try {
      const response = await sendMessageToTab(tabId, {
        action: 'setGrayscale',
        enable: enable
      });
      if (response && response.ok) {
        return;
      }
    } catch (e) {
      // Content script not available, fall through to scripting API
    }

    try {
      await chrome.scripting.executeScript({
        target: { tabId: tabId },
        files: ['grayscale-toggle.js']
      });
    } catch (e) {
      // Tab may not allow scripting (chrome:// pages, etc.)
    }
  }

  async function sendMessageToTab(tabId, message) {
    try {
      return await chrome.tabs.sendMessage(tabId, message);
    } catch (e) {
      return null;
    }
  }

  function renderSitesList(allSites) {
    sitesList.textContent = '';
    const hostnames = Object.keys(allSites).sort();

    let currentSiteInList = false;

    for (const hostname of hostnames) {
      if (hostname === currentHostname) {
        currentSiteInList = true;
      }
      const row = document.createElement('div');
      row.className = 'site-list-row';

      const nameSpan = document.createElement('span');
      nameSpan.className = 'site-list-hostname';
      nameSpan.textContent = hostname;

      const toggleBtn = document.createElement('button');
      toggleBtn.className = 'toggle-switch';
      toggleBtn.setAttribute('role', 'switch');
      toggleBtn.setAttribute('aria-checked', String(allSites[hostname].grayscale));
      toggleBtn.setAttribute('aria-label', 'Toggle grayscale for ' + hostname);

      const knob = document.createElement('span');
      knob.className = 'toggle-knob';
      toggleBtn.appendChild(knob);

      toggleBtn.addEventListener('click', async () => {
        const isOn = toggleBtn.getAttribute('aria-checked') === 'true';
        const newState = !isOn;
        setToggleState(toggleBtn, newState);
        await saveSiteSetting(hostname, 'grayscale', newState);

        if (hostname === currentHostname) {
          setToggleState(grayscaleToggle, newState);
          await applyGrayscaleToTab(currentTab.id, newState);
        }
      });

      row.appendChild(nameSpan);
      row.appendChild(toggleBtn);
      sitesList.appendChild(row);
    }

    if (!currentSiteInList && currentHostname) {
      addCurrentSiteBtn.hidden = false;
      addSiteLabel.textContent = 'Add ' + currentHostname;
      addCurrentSiteBtn.setAttribute('aria-label', 'Add ' + currentHostname + ' to managed sites');
    } else {
      addCurrentSiteBtn.hidden = true;
    }
  }

  function dismissWelcomeBanner() {
    if (!welcomeBanner.hidden) {
      welcomeBanner.hidden = true;
    }
  }
});