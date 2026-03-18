chrome.commands.onCommand.addListener(async (command) => {
  if (command !== 'toggle-grayscale') {
    return;
  }

  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  const tab = tabs[0];
  if (!tab || !tab.url) {
    return;
  }

  let hostname;
  try {
    const url = new URL(tab.url);
    hostname = url.hostname.replace(/^www\./, '');
  } catch (e) {
    return;
  }

  if (tab.url.startsWith('chrome://') || tab.url.startsWith('chrome-extension://')) {
    return;
  }

  const data = await chrome.storage.local.get({ sites: {} });
  const sites = data.sites;
  const siteData = sites[hostname] || { grayscale: false, hideMetrics: false };
  const newGrayscaleState = !siteData.grayscale;

  siteData.grayscale = newGrayscaleState;
  sites[hostname] = siteData;
  await chrome.storage.local.set({ sites: sites });

  try {
    await chrome.tabs.sendMessage(tab.id, {
      action: 'setGrayscale',
      enable: newGrayscaleState
    });
  } catch (e) {
    try {
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: ['grayscale-toggle.js']
      });
    } catch (scriptErr) {
      // Cannot inject into this page
    }
  }
});

chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === 'install') {
    chrome.storage.local.set({
      sites: {},
      onboardingSeen: false,
      installDate: Date.now(),
      lastActiveDate: Date.now(),
      ratingPromptDismissed: false,
      useCount: 0
    });
  }
});