const api = window.optionsAPI;

// Tab navigation
document.querySelectorAll('.nav-item').forEach(btn => {
  btn.addEventListener('click', () => {
    const tab = btn.dataset.tab;
    document.querySelectorAll('.nav-item').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.tab-pane').forEach(p => p.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById('tab-' + tab).classList.add('active');
  });
});

// Back button & Escape key
document.getElementById('back-btn').addEventListener('click', () => {
  api.closeOptions();
});

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    const addModal = document.getElementById('add-filter-modal');
    if (addModal && !addModal.hidden) return;
    api.closeOptions();
  }
});

// App settings tab
const startWithSystem = document.getElementById('start-with-system');
const openLastSongEl = document.getElementById('open-last-song');
const resumePlayEl = document.getElementById('resume-playback');
const minToTrayEl = document.getElementById('minimize-to-tray');
const mpOnMinimizeEl = document.getElementById('miniplayer-on-minimize');
const resumeRow = document.getElementById('resume-row');
const mpMinimizeRow = document.getElementById('miniplayer-on-minimize-row');

function syncSubToggles() {
  resumeRow.classList.toggle('enabled', openLastSongEl.checked);
  mpMinimizeRow.classList.toggle('enabled', minToTrayEl.checked);
}

async function autoSaveAppSettings() {
  syncSubToggles();
  await api.saveAppSettings({
    startWithSystem: startWithSystem.checked,
    openLastSong: openLastSongEl.checked,
    resumePlayback: resumePlayEl.checked,
    minimizeToTray: minToTrayEl.checked,
    openMiniPlayerOnMinimize: mpOnMinimizeEl.checked,
  });
}

[startWithSystem, openLastSongEl, resumePlayEl, minToTrayEl, mpOnMinimizeEl].forEach(el => {
  if (el) el.addEventListener('change', autoSaveAppSettings);
});

async function loadAppSettings() {
  const s = await api.getAppSettings();
  startWithSystem.checked = s.startWithSystem;
  openLastSongEl.checked = s.openLastSong;
  resumePlayEl.checked = s.resumePlayback;
  minToTrayEl.checked = s.minimizeToTray;
  mpOnMinimizeEl.checked = s.openMiniPlayerOnMinimize;
  syncSubToggles();
}

// Ad & filters tab
let allFilters = [];

let filterSaveTimer = null;
function autoSaveFilters() {
  if (filterSaveTimer) clearTimeout(filterSaveTimer);
  filterSaveTimer = setTimeout(() => {
    const toSave = allFilters.map(f => ({ name: f.name, url: f.url, description: f.description, enabled: f.enabled, isDefault: !!f.isDefault }));
    api.saveFilters(toSave);
    api.saveAdSkipperSettings({
      enabled: document.getElementById('ad-skipper-enabled').checked,
      speed: parseInt(document.getElementById('ad-skip-speed').value),
    });
    setTimeout(updateAdblockStatus, 200);
  }, 200);
}

const adblockStateEl = document.getElementById('adblock-state');
const adblockListsEl = document.getElementById('adblock-enabled-lists');
const adblockCheckedEl = document.getElementById('adblock-checked');
const adblockBlockedEl = document.getElementById('adblock-blocked');

async function updateAdblockStatus() {
  try {
    const stats = await api.getAdblockStats();
    const isActive = !!stats.active;

    adblockStateEl.className = 'status-value state-indicator ' + (isActive ? 'active' : 'inactive');
    adblockStateEl.textContent = isActive ? 'Active' : 'Inactive';

    adblockListsEl.textContent = (stats.enabledLists ?? 0).toLocaleString();
    adblockCheckedEl.textContent = (stats.checked ?? 0).toLocaleString();
    adblockBlockedEl.textContent = (stats.blocked ?? 0).toLocaleString();
  } catch { }
}

function renderFilters() {
  const list = document.getElementById('filter-list');
  list.innerHTML = '';
  allFilters.forEach((filter, i) => {
    const item = document.createElement('div');
    item.className = 'filter-item';

    const content = document.createElement('div');
    content.className = 'filter-content';

    const label = document.createElement('label');
    const cb = document.createElement('input');
    cb.type = 'checkbox'; cb.checked = filter.enabled;
    cb.addEventListener('change', e => {
      filter.enabled = e.target.checked;
      autoSaveFilters();
    });
    label.appendChild(cb);
    label.appendChild(document.createTextNode(filter.name));
    content.appendChild(label);

    const desc = document.createElement('div');
    desc.className = 'filter-desc';
    desc.textContent = filter.description || 'Custom filter list';
    content.appendChild(desc);
    item.appendChild(content);

    if (!filter.isDefault) {
      const del = document.createElement('button');
      del.className = 'delete-btn'; del.title = 'Delete';
      del.innerHTML = '<svg viewBox="0 0 24 24" fill="currentColor" width="16" height="16"><path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z"/></svg>';
      del.addEventListener('click', () => {
        allFilters.splice(i, 1);
        renderFilters();
        autoSaveFilters();
      });
      item.appendChild(del);
    }
    list.appendChild(item);
  });
}

async function loadFilters() {
  allFilters = await api.getFilters();
  renderFilters();
  const s = await api.getAdSkipperSettings();
  document.getElementById('ad-skipper-enabled').checked = s.enabled;
  document.getElementById('ad-skip-speed').value = s.speed;
}

// Registered once to avoid stacking duplicate listeners
document.getElementById('ad-skipper-enabled').addEventListener('change', autoSaveFilters);
document.getElementById('ad-skip-speed').addEventListener('change', autoSaveFilters);

document.getElementById('reset-filters-btn').addEventListener('click', () => {
  api.resetFilters();
  setTimeout(loadFilters, 500);
});

document.getElementById('more-filters').addEventListener('click', e => {
  e.preventDefault();
  api.openExternal('https://github.com/uBlockOrigin/uAssets/tree/master');
});

// Add filter modal
const addModal = document.getElementById('add-filter-modal');
const addNameEl = document.getElementById('add-filter-name');
const addUrlEl = document.getElementById('add-filter-url');
const addErrorEl = document.getElementById('add-filter-error');

function showAddModal() { addNameEl.value = ''; addUrlEl.value = ''; addErrorEl.hidden = true; addModal.hidden = false; addNameEl.focus(); }
function hideAddModal() { addModal.hidden = true; }

function validateUrl(raw) {
  const t = raw.trim(); if (!t) return null;
  let parsed;
  try { parsed = new URL(t); } catch { try { parsed = new URL('https://' + t); } catch { return null; } }
  // Only HTTPS lists are allowed
  if (parsed.protocol !== 'https:') return null;
  return parsed.toString();
}

function confirmAdd() {
  const name = addNameEl.value.trim();
  if (!name) { addErrorEl.textContent = 'Please enter a filter name.'; addErrorEl.hidden = false; addNameEl.focus(); return; }
  const url = validateUrl(addUrlEl.value);
  if (!url) { addErrorEl.textContent = 'Please enter a valid URL.'; addErrorEl.hidden = false; addUrlEl.focus(); return; }
  allFilters.push({ name, url, description: 'Custom filter list', enabled: true, isDefault: false });
  renderFilters();
  hideAddModal();
  autoSaveFilters();
}

document.getElementById('add-filter-btn').addEventListener('click', showAddModal);
document.getElementById('add-filter-cancel').addEventListener('click', hideAddModal);
document.getElementById('add-filter-confirm').addEventListener('click', confirmAdd);
addModal.addEventListener('click', e => { if (e.target === addModal) hideAddModal(); });
[addNameEl, addUrlEl].forEach(el => el.addEventListener('keydown', e => {
  if (addModal.hidden) return;
  if (e.key === 'Escape') { e.preventDefault(); hideAddModal(); }
  if (e.key === 'Enter') { e.preventDefault(); confirmAdd(); }
}));

// Mini player tab
async function loadMiniPlayer() {
  const theme = await api.getMiniPlayerTheme();
  const aot = await api.getMiniPlayerAlwaysOnTop();
  markMpTheme(theme);
  document.getElementById('always-on-top').checked = aot;
  applyMpPreview(theme);
}

function markMpTheme(theme) {
  document.querySelectorAll('.theme-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.theme === theme);
  });
}

function hexToRgba(hex, alpha) {
  const h = String(hex || '#000000').replace('#', '');
  const r = parseInt(h.substr(0, 2), 16) || 0;
  const g = parseInt(h.substr(2, 2), 16) || 0;
  const b = parseInt(h.substr(4, 2), 16) || 0;
  return `rgba(${r},${g},${b},${alpha})`;
}

async function applyMpPreview(theme) {
  const card = document.getElementById('mp-preview-card');
  if (!card) return;
  const previewThemes = {
    dark: { background: '#000000', border: '1px solid rgba(255,255,255,0.15)', color: '#eeeeee', backdropFilter: 'none' },
    blur: { background: 'rgba(20,20,20,0.55)', border: '1px solid rgba(255,255,255,0.2)', color: '#ffffff', backdropFilter: 'blur(16px)' },
    light: { background: 'rgba(255,255,255,0.85)', border: '1px solid rgba(0,0,0,0.15)', color: '#1a1a1a', backdropFilter: 'blur(16px)' },
  };
  let t = previewThemes[theme];
  if (theme === 'custom') {
    const c = (await api.getMiniPlayerCustomTheme()) || {};
    t = {
      background: hexToRgba(c['bg-color'], c['bg-opacity'] ?? 0.55),
      border: '1px solid rgba(255,255,255,0.15)',
      color: c['text-color'] || '#eeeeee',
      backdropFilter: `blur(${c['blur-strength'] ?? 14}px)`,
    };
  }
  t = t || previewThemes.dark;
  card.style.background = t.background;
  card.style.border = t.border;
  card.style.color = t.color;
  card.style.backdropFilter = t.backdropFilter;
}

document.querySelectorAll('.theme-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    const theme = btn.dataset.theme;
    markMpTheme(theme);
    api.setMiniPlayerTheme(theme);
    applyMpPreview(theme);
    if (theme === 'custom') api.openCustomThemeEditor();
  });
});

// Keep this tab in sync when the theme changes from the mini player settings
api.onMiniPlayerThemeChanged(theme => {
  markMpTheme(theme);
  applyMpPreview(theme);
});
api.onMiniPlayerCustomThemeUpdated(() => {
  const active = document.querySelector('.theme-btn.active');
  if (active && active.dataset.theme === 'custom') applyMpPreview('custom');
});

document.getElementById('always-on-top').addEventListener('change', e => {
  api.setMiniPlayerAlwaysOnTop(e.target.checked);
});

// About tab
async function loadAbout() {
  const info = await api.getAboutInfo();
  document.getElementById('about-name').textContent = info.appName;
  document.getElementById('about-desc').textContent = info.appDescription;
  document.getElementById('about-version').textContent = info.translations.version;
  const disclaimerEl = document.getElementById('about-disclaimer');
  if (disclaimerEl && info.disclaimer) disclaimerEl.textContent = info.disclaimer;
  const gh = document.getElementById('about-github');
  gh.addEventListener('click', e => { e.preventDefault(); api.openExternal(info.githubUrl); });
}

document.getElementById('check-updates-btn').addEventListener('click', async () => {
  const btn = document.getElementById('check-updates-btn');
  const status = document.getElementById('update-status');
  btn.disabled = true; status.textContent = 'Checking…';
  try {
    const result = await api.checkForUpdates();
    status.textContent = result.message || 'Check complete.';
  } catch (e) {
    status.textContent = 'Could not check for updates.';
  } finally {
    btn.disabled = false;
  }
});

// Init - load everything
(async () => {
  await Promise.all([
    loadAppSettings(),
    loadFilters(),
    loadMiniPlayer(),
    loadAbout(),
    updateAdblockStatus(),
  ]);
  setInterval(updateAdblockStatus, 2000);
})();

