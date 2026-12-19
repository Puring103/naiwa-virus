// Background service worker: manages badge count and default settings (v2.0)
const DEFAULT_SETTINGS = {
  enabled: true,
  mode: 'mixed', // 'mixed' | 'image' | 'text' | 'peek'
  targetCount: 1, // Starts with 1 sneaky Naiwa; clicking it begins the escalating game!
  gameMode: true, // Each catch spawns more until the entire screen is filled!
  autoRespawn: true, // Spawn a new Naiwa in a fresh spot after catching one!
  streamSpawn: true, // Automatically hide fresh Naiwas as infinite-scroll / streaming feeds load!
  camouflageLevel: 'adaptive', // Mostly colorful Naiwas, subtle B&W only for stealth spots
  toneStyle: 'auto', // 'auto' | 'bw' | 'vivid'
  soundEnabled: true,
  volume: 0.30, // Softer, gentle volume
  customIdleImage: '',
  customLaughImage: '',
  customLaughAudio: '',
  caughtCount: 0,
  disabledHosts: []
};

chrome.runtime.onInstalled.addListener(async () => {
  const existing = await chrome.storage.local.get(Object.keys(DEFAULT_SETTINGS));
  const toSet = {};
  for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) {
    if (existing[k] === undefined) toSet[k] = v;
  }
  if (Object.keys(toSet).length > 0) {
    await chrome.storage.local.set(toSet);
  }
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg && msg.type === 'NAILONG_UPDATE_BADGE' && sender.tab && sender.tab.id) {
    const count = Number(msg.hiddenCount || 0);
    chrome.action.setBadgeText({
      tabId: sender.tab.id,
      text: count > 0 ? String(count) : ''
    });
    chrome.action.setBadgeBackgroundColor({
      tabId: sender.tab.id,
      color: '#43A047'
    });
    sendResponse({ ok: true });
    return true;
  }
  return false;
});
