const DEFAULT_SETTINGS = {
  enabled: true,
  mode: 'mixed',
  targetCount: 1,
  gameMode: true,
  autoRespawn: true,
  streamSpawn: true,
  camouflageLevel: 'adaptive',
  toneStyle: 'auto',
  soundEnabled: true,
  volume: 0.30,
  customIdleImage: '',
  customLaughImage: '',
  customLaughAudio: '',
  caughtCount: 0,
  disabledHosts: []
};

let currentTabId = null;
let currentHost = '';
let currentSettings = { ...DEFAULT_SETTINGS };

const els = {
  enabledToggle: document.getElementById('enabledToggle'),
  hiddenCount: document.getElementById('hiddenCount'),
  caughtCount: document.getElementById('caughtCount'),
  rehideBtn: document.getElementById('rehideBtn'),
  hintBtn: document.getElementById('hintBtn'),
  restoreBtn: document.getElementById('restoreBtn'),
  modeSelect: document.getElementById('modeSelect'),
  toneSelect: document.getElementById('toneSelect'),
  camouflageSelect: document.getElementById('camouflageSelect'),
  targetCountSelect: document.getElementById('targetCountSelect'),
  gameModeToggle: document.getElementById('gameModeToggle'),
  respawnToggle: document.getElementById('respawnToggle'),
  streamToggle: document.getElementById('streamToggle'),
  soundToggle: document.getElementById('soundToggle'),
  volumeRange: document.getElementById('volumeRange'),
  volumeLabel: document.getElementById('volumeLabel'),
  hostRow: document.getElementById('hostRow'),
  hostLabel: document.getElementById('hostLabel'),
  hostToggle: document.getElementById('hostToggle'),
  idleFileInput: document.getElementById('idleFileInput'),
  laughFileInput: document.getElementById('laughFileInput'),
  audioFileInput: document.getElementById('audioFileInput'),
  clearIdleBtn: document.getElementById('clearIdleBtn'),
  clearLaughBtn: document.getElementById('clearLaughBtn'),
  clearAudioBtn: document.getElementById('clearAudioBtn'),
  customStatus: document.getElementById('customStatus')
};

async function sendToActiveTab(message) {
  if (!currentTabId) return null;
  try { return await chrome.tabs.sendMessage(currentTabId, message); }
  catch (_) { return null; }
}

function renderSettingsUI() {
  els.enabledToggle.checked = Boolean(currentSettings.enabled);
  els.modeSelect.value = currentSettings.mode || 'mixed';
  els.toneSelect.value = currentSettings.toneStyle || 'auto';
  els.camouflageSelect.value = currentSettings.camouflageLevel || 'subtle';
  els.targetCountSelect.value = String(currentSettings.targetCount || 1);
  els.gameModeToggle.checked = currentSettings.gameMode !== false;
  els.respawnToggle.checked = Boolean(currentSettings.autoRespawn);
  els.streamToggle.checked = Boolean(currentSettings.streamSpawn);
  els.soundToggle.checked = Boolean(currentSettings.soundEnabled);

  const volPct = Math.round((Number(currentSettings.volume ?? 0.30)) * 100);
  els.volumeRange.value = String(volPct);
  els.volumeLabel.textContent = `${volPct}%`;
  els.caughtCount.textContent = String(currentSettings.caughtCount || 0);

  if (currentHost) {
    els.hostRow.style.display = 'flex';
    const shortHost = currentHost.length > 18 ? currentHost.slice(0, 17) + '…' : currentHost;
    els.hostLabel.textContent = `在 ${shortHost} 启用`;
    els.hostToggle.checked = !(currentSettings.disabledHosts || []).includes(currentHost);
  } else {
    els.hostRow.style.display = 'none';
  }

  const parts = [];
  if (currentSettings.customIdleImage) parts.push('自定义凝视图');
  if (currentSettings.customLaughImage) parts.push('自定义大笑图');
  if (currentSettings.customLaughAudio) parts.push('自定义笑声音频');
  els.customStatus.textContent = parts.length > 0
    ? '已启用：' + parts.join('、') + '。'
    : '当前使用内置原版奶蛙图像、24 帧透明大笑动画与轻音版原声 MP3。';
}

async function saveAndNotify(patch, rehide = true) {
  currentSettings = { ...currentSettings, ...patch };
  await chrome.storage.local.set(patch);
  renderSettingsUI();
  if (rehide) {
    await sendToActiveTab({ type: 'NAILONG_SETTINGS_UPDATED' });
    await refreshTabStatus();
  }
}

async function refreshTabStatus() {
  const res = await sendToActiveTab({ type: 'NAILONG_GET_STATUS' });
  if (res) {
    els.hiddenCount.textContent = `${res.hiddenCount} 只`;
    if (typeof res.caughtCount === 'number') {
      els.caughtCount.textContent = String(res.caughtCount);
    }
  } else {
    els.hiddenCount.textContent = '不可用';
  }
}

function readFileAsDataUrl(file, maxSizeBytes = 1.6 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    if (!file) return reject(new Error('未选择文件'));
    if (file.size > maxSizeBytes) {
      reject(new Error('文件太大，请选择小于 1.5MB 的图片或短音频'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('读取文件失败'));
    reader.readAsDataURL(file);
  });
}

async function init() {
  const stored = await chrome.storage.local.get(Object.keys(DEFAULT_SETTINGS));
  currentSettings = { ...DEFAULT_SETTINGS, ...stored };

  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tabs && tabs[0]) {
    currentTabId = tabs[0].id;
    try {
      const url = new URL(tabs[0].url || '');
      if (url.protocol === 'http:' || url.protocol === 'https:') currentHost = url.hostname;
    } catch (_) {}
  }

  renderSettingsUI();
  await refreshTabStatus();

  els.enabledToggle.addEventListener('change', () => saveAndNotify({ enabled: els.enabledToggle.checked }));
  els.modeSelect.addEventListener('change', () => saveAndNotify({ mode: els.modeSelect.value }));
  els.toneSelect.addEventListener('change', () => saveAndNotify({ toneStyle: els.toneSelect.value }));
  els.camouflageSelect.addEventListener('change', () => saveAndNotify({ camouflageLevel: els.camouflageSelect.value }));
  els.targetCountSelect.addEventListener('change', () => saveAndNotify({ targetCount: Number(els.targetCountSelect.value) || 1 }));
  els.gameModeToggle.addEventListener('change', () => saveAndNotify({ gameMode: els.gameModeToggle.checked }));
  els.respawnToggle.addEventListener('change', () => saveAndNotify({ autoRespawn: els.respawnToggle.checked }));
  els.streamToggle.addEventListener('change', () => saveAndNotify({ streamSpawn: els.streamToggle.checked }));
  els.soundToggle.addEventListener('change', () => saveAndNotify({ soundEnabled: els.soundToggle.checked }));
  els.volumeRange.addEventListener('input', () => {
    els.volumeLabel.textContent = `${els.volumeRange.value}%`;
  });
  els.volumeRange.addEventListener('change', () => {
    saveAndNotify({ volume: Number(els.volumeRange.value) / 100 });
  });

  els.hostToggle.addEventListener('change', () => {
    if (!currentHost) return;
    const set = new Set(currentSettings.disabledHosts || []);
    if (els.hostToggle.checked) set.delete(currentHost);
    else set.add(currentHost);
    saveAndNotify({ disabledHosts: Array.from(set) });
  });

  els.rehideBtn.addEventListener('click', async () => {
    const res = await sendToActiveTab({ type: 'NAILONG_REHIDE' });
    if (res) els.hiddenCount.textContent = `${res.hiddenCount} 只`;
  });

  els.hintBtn.addEventListener('click', async () => {
    await sendToActiveTab({ type: 'NAILONG_HINT' });
  });

  els.restoreBtn.addEventListener('click', async () => {
    await sendToActiveTab({ type: 'NAILONG_RESTORE_ALL' });
    els.hiddenCount.textContent = '0 只';
  });

  els.idleFileInput.addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    try { await saveAndNotify({ customIdleImage: await readFileAsDataUrl(file) }); }
    catch (err) { els.customStatus.textContent = err.message; }
    e.target.value = '';
  });

  els.laughFileInput.addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    try { await saveAndNotify({ customLaughImage: await readFileAsDataUrl(file) }); }
    catch (err) { els.customStatus.textContent = err.message; }
    e.target.value = '';
  });

  els.audioFileInput.addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    try { await saveAndNotify({ customLaughAudio: await readFileAsDataUrl(file) }); }
    catch (err) { els.customStatus.textContent = err.message; }
    e.target.value = '';
  });

  els.clearIdleBtn.addEventListener('click', () => saveAndNotify({ customIdleImage: '' }));
  els.clearLaughBtn.addEventListener('click', () => saveAndNotify({ customLaughImage: '' }));
  els.clearAudioBtn.addEventListener('click', () => saveAndNotify({ customLaughAudio: '' }));
}

init();
