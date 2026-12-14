(() => {
  'use strict';

  const APP_SEEDS = [
    { id: 'phone', label: 'Phone', symbol: '⌕', bg: '#dff2e9', ink: '#398667', category: 'connect' },
    { id: 'messages', label: 'Messages', symbol: '▤', bg: '#e4eeff', ink: '#477ac2', category: 'connect' },
    { id: 'photos', label: 'Photos', symbol: '✿', bg: '#fff1dc', ink: '#d28939', category: 'media' },
    { id: 'camera', label: 'Camera', symbol: '◉', bg: '#e7eaf4', ink: '#647298', category: 'media' },
    { id: 'bt-player', label: 'BT Player', symbol: '♫', bg: '#e2edff', ink: '#4a7dc0', category: 'media' },
    { id: 'bt-dialer', label: 'BT Dialer', symbol: '☎', bg: '#dcf2e6', ink: '#348566', category: 'connect' },
    { id: 'maps', label: 'Maps', symbol: '⌖', bg: '#e2f2e5', ink: '#388562', category: 'travel' },
    { id: 'weather', label: 'Weather', symbol: '☼', bg: '#fff3d8', ink: '#ce9634', category: 'daily' },
    { id: 'calendar', label: 'Calendar', symbol: '▦', bg: '#ffe6e3', ink: '#ce6e66', category: 'daily' },
    { id: 'notes', label: 'Notes', symbol: '≡', bg: '#fff0c9', ink: '#bd8b2f', category: 'work' },
    { id: 'files', label: 'Files', symbol: '▰', bg: '#e8e9ff', ink: '#666ac5', category: 'work' },
    { id: 'settings', label: 'BT Settings', symbol: '⚙', bg: '#e8eaff', ink: '#6574b4', category: 'system' },
    { id: 'clock', label: 'Clock', symbol: '◷', bg: '#e6edff', ink: '#5776b7', category: 'daily' },
    { id: 'recorder', label: 'Recorder', symbol: '◖', bg: '#f7e9e4', ink: '#b66a5d', category: 'media' },
    { id: 'store', label: 'App Store', symbol: '◇', bg: '#e1f0ff', ink: '#4d88bd', category: 'system' },
    { id: 'calculator', label: 'Calculator', symbol: '▦', bg: '#e9e9ed', ink: '#656c74', category: 'daily' },
    { id: 'mail', label: 'Mail', symbol: '✉', bg: '#e1efff', ink: '#5081bc', category: 'work' },
    { id: 'browser', label: 'Browser', symbol: '◎', bg: '#e4f3eb', ink: '#4c9474', category: 'work' },
    { id: 'gallery', label: 'Gallery', symbol: '✺', bg: '#ffeddd', ink: '#d28443', category: 'media' },
    { id: 'health', label: 'Health', symbol: '♥', bg: '#e2f3ed', ink: '#419579', category: 'daily' },
    { id: 'downloads', label: 'Downloads', symbol: '↓', bg: '#e8edff', ink: '#657dc1', category: 'work' },
    { id: 'bluetooth', label: 'Bluetooth', symbol: 'ᛒ', bg: '#e5edff', ink: '#597bc2', category: 'connect' },
    { id: 'voice', label: 'Voice', symbol: '◉', bg: '#f6e8f1', ink: '#b36195', category: 'media' },
    { id: 'smart-home', label: 'Smart Home', symbol: '⌂', bg: '#e2f1e7', ink: '#50936d', category: 'daily' },
  ];
  const ITEMS_PER_PAGE = 12;
  const STORE_KEY = 'bt-home-prototype-v1';
  const byId = (id) => document.getElementById(id);
  const bridge = window.BTBridge || null;

  const initialPrefs = {
    theme: 'light', accent: 'blue', autoArrange: 'manual',
    gridColumns: 4, batteryThreshold: 20, batteryAlerts: false,
    islandEnabled: true, shelfEnabled: true, smartSuggestions: false,
    weatherCity: '', page: 0, manualOrder: [], usage: {}, folders: [],
    lastBatteryLevel: null,
  };

  let prefs = loadPrefs();
  let apps = APP_SEEDS.map((app) => ({ ...app, type: 'app', component: app.id, nativeIcon: '' }));
  let currentPage = 0;
  let editMode = false;
  const selectedAppIds = new Set();
  let islandOpen = false;
  let shelfOpen = false;
  let settingsOpen = false;
  let activeSettings = 'home';
  let filterText = '';
  let activeMedia = null;
  let weatherData = null;
  let weatherRequestToken = 0;
  let lastDeviceStatus = null;
  let demoPlaying = false;
  let toastTimer = null;
  let dragTimer = null;
  let dragCandidate = null;
  let draggingId = null;
  let dragMoved = false;
  let pressOrigin = null;
  let pointerStartX = null;
  let pointerStartY = null;
  let touchMoved = false;
  let noSystemAccessShown = false;
  let lastThermalWarning = '';

  function loadPrefs() {
    try {
      const stored = JSON.parse(localStorage.getItem(STORE_KEY) || '{}');
      return { ...initialPrefs, ...stored };
    } catch {
      return { ...initialPrefs };
    }
  }

  function savePrefs() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(prefs)); } catch { /* storage can be disabled */ }
  }

  function syncRootTheme() {
    document.documentElement.dataset.theme = prefs.theme;
    document.documentElement.dataset.accent = prefs.accent;
    if (bridge && typeof bridge.setTheme === 'function') bridge.setTheme(prefs.theme);
  }

  function iconMarkup(app, small = false) {
    if (app.type === 'folder') {
      const dots = (app.apps || []).slice(0, 4).map((child) => `<span class="folder-dot" style="--icon-bg:${safeCss(child.bg)};--icon-ink:${safeCss(child.ink)}">${escapeHtml(child.symbol || '•')}</span>`).join('');
      return `<span class="app-icon folder-icon">${dots || '<span class="folder-dot">+</span>'}</span>`;
    }
    if (app.nativeIcon && /^data:image\//.test(app.nativeIcon)) {
      return `<span class="app-icon"><img src="${app.nativeIcon}" alt="" loading="lazy"></span>`;
    }
    return `<span class="app-icon" style="--icon-bg:${safeCss(app.bg || '#e5edf0')};--icon-ink:${safeCss(app.ink || '#50728a')}">${escapeHtml(app.symbol || initials(app.label))}</span>`;
  }

  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
  }

  function safeCss(value) {
    return /^#[\da-f]{3,8}$/i.test(String(value || '')) ? value : '#e6edf0';
  }

  function initials(label) {
    return String(label || 'App').trim().slice(0, 1).toUpperCase();
  }

  function readNativeApps() {
    if (!bridge || typeof bridge.getApps !== 'function') return false;
    try {
      const parsed = JSON.parse(bridge.getApps() || '[]');
      if (!Array.isArray(parsed) || !parsed.length) return false;
      const nativeApps = parsed.map((item, index) => ({
        id: String(item.component || item.packageName || `native-${index}`),
        component: String(item.component || item.packageName || ''),
        packageName: String(item.packageName || ''),
        label: String(item.label || item.packageName || 'App'),
        nativeIcon: String(item.icon || ''),
        type: 'app',
        bg: '#e7edf0', ink: '#506a76', symbol: initials(item.label || 'A'),
      }));
      const nativeIds = new Set(nativeApps.map((app) => app.id));
      prefs.folders = (prefs.folders || []).map((folder) => ({
        ...folder,
        apps: (folder.apps || []).filter((id) => nativeIds.has(id)),
      })).filter((folder) => folder.apps.length > 0);
      const validIds = new Set([...nativeIds, ...prefs.folders.map((folder) => folder.id)]);
      const savedOrder = Array.isArray(prefs.manualOrder) ? prefs.manualOrder : [];
      prefs.manualOrder = savedOrder.filter((id) => validIds.has(id));
      apps = nativeApps;
      if (document.body) document.body.classList.add('native-runtime');
      byId('runtimeLabel').textContent = 'ANDROID SHELL CONNECTED';
      return true;
    } catch (error) {
      console.warn('BT Home could not read installed apps:', error);
      return false;
    }
  }

  function homeEntries() {
    const appMap = new Map(apps.map((app) => [app.id, app]));
    const hiddenIds = new Set();
    const folders = (prefs.folders || []).map((folder) => {
      const children = (folder.apps || []).map((id) => appMap.get(id)).filter(Boolean);
      children.forEach((app) => hiddenIds.add(app.id));
      return {
        id: folder.id,
        label: folder.name || 'Folder',
        type: 'folder',
        apps: children,
        bg: '#e8edff',
        ink: '#657dc1',
        symbol: '▦',
      };
    }).filter((folder) => folder.apps.length > 0);
    return [...folders, ...apps.filter((app) => !hiddenIds.has(app.id))];
  }

  function sortedApps() {
    if (filterText.trim()) {
      const query = filterText.trim().toLocaleLowerCase();
      return apps.filter((app) => app.label.toLocaleLowerCase().includes(query));
    }
    const base = homeEntries();
    if (prefs.autoArrange === 'az') return base.sort((a, b) => a.label.localeCompare(b.label));
    if (prefs.autoArrange === 'most-used') {
      return base.sort((a, b) => (prefs.usage[b.id] || 0) - (prefs.usage[a.id] || 0) || a.label.localeCompare(b.label));
    }
    if (prefs.autoArrange === 'category') {
      return base.sort((a, b) => String(a.category || categoryFor(a.label)).localeCompare(String(b.category || categoryFor(b.label))) || a.label.localeCompare(b.label));
    }
    const order = Array.isArray(prefs.manualOrder) ? prefs.manualOrder : [];
    const positions = new Map(order.map((id, index) => [id, index]));
    return base.sort((a, b) => {
      const aPos = positions.has(a.id) ? positions.get(a.id) : Number.MAX_SAFE_INTEGER;
      const bPos = positions.has(b.id) ? positions.get(b.id) : Number.MAX_SAFE_INTEGER;
      return aPos - bPos || a.label.localeCompare(b.label);
    });
  }

  function categoryFor(label) {
    const text = String(label).toLowerCase();
    if (/photo|camera|video|music|player|gallery|sound|recorder/.test(text)) return '01-media';
    if (/phone|dial|call|message|contact|bluetooth/.test(text)) return '02-connect';
    if (/map|ride|travel|weather|clock|calendar|health|fitness/.test(text)) return '03-daily';
    if (/note|file|mail|drive|office|work|download|browser/.test(text)) return '04-work';
    if (/setting|store|system|security/.test(text)) return '05-system';
    return '06-other';
  }

  function renderApps() {
    const list = sortedApps();
    const totalPages = Math.max(1, Math.ceil(list.length / ITEMS_PER_PAGE));
    currentPage = Math.min(Math.max(0, currentPage), totalPages - 1);
    const start = currentPage * ITEMS_PER_PAGE;
    const pageApps = list.slice(start, start + ITEMS_PER_PAGE);
    const grid = byId('homeGrid');
    grid.style.gridTemplateColumns = `repeat(${Number(prefs.gridColumns) === 5 ? 5 : 4}, minmax(0, 1fr))`;
    grid.classList.toggle('is-editing', editMode && !filterText);
    grid.innerHTML = pageApps.map((app) => {
      const folderClass = app.type === 'folder' ? ' is-folder' : '';
      const selectedClass = selectedAppIds.has(app.id) ? ' is-selected' : '';
      return `<button class="app-tile${folderClass}${selectedClass}" type="button" data-app-id="${escapeHtml(app.id)}" aria-label="${escapeHtml(app.label)}" aria-pressed="${selectedAppIds.has(app.id) ? 'true' : 'false'}" draggable="false">${iconMarkup(app)}<span class="app-label">${escapeHtml(app.label)}</span></button>`;
    }).join('');
    byId('emptyState').hidden = list.length !== 0;
    grid.hidden = list.length === 0;
    byId('pageControls').innerHTML = totalPages > 1
      ? `${Array.from({ length: totalPages }, (_, index) => `<button class="page-dot" type="button" data-page="${index}" aria-label="${filterText ? 'Search results' : 'Home page'} ${index + 1}" ${index === currentPage ? 'aria-current="page"' : ''}></button>`).join('')}<span class="page-label">${filterText ? 'Results' : 'Home'} ${currentPage + 1} / ${totalPages}</span>`
      : `<span class="page-label">${filterText ? 'Home search results' : 'Your home page'}</span>`;
    const label = filterText ? `${list.length} result${list.length === 1 ? '' : 's'}` : `${apps.length} apps · ${totalPages} page${totalPages === 1 ? '' : 's'}`;
    byId('appCount').textContent = label;
    bindTileEvents();
    savePrefs();
  }

  function displayedEntryById(id) {
    return homeEntries().find((item) => item.id === id) || apps.find((item) => item.id === id);
  }

  function bindTileEvents() {
    document.querySelectorAll('.app-tile').forEach((tile) => {
      tile.addEventListener('click', (event) => {
        if (dragMoved) { dragMoved = false; event.preventDefault(); return; }
        if (Date.now() < (tile._suppressClickUntil || 0)) { event.preventDefault(); return; }
        const app = displayedEntryById(tile.dataset.appId);
        if (!app) return;
        if (editMode && !filterText && app.type === 'app') { toggleAppSelection(app.id); return; }
        if (app.type === 'folder') { openFolder(app); return; }
        launchApp(app);
      });
      tile.addEventListener('pointerdown', (event) => onTilePointerDown(event, tile));
      tile.addEventListener('contextmenu', (event) => event.preventDefault());
    });
  }

  function onTilePointerDown(event, tile) {
    if (!editMode || filterText) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    clearTimeout(dragTimer);
    dragMoved = false;
    dragCandidate = tile.dataset.appId;
    pressOrigin = { x: event.clientX, y: event.clientY, pointerId: event.pointerId };
    tile._suppressClickUntil = 0;
    dragTimer = window.setTimeout(() => {
      if (!pressOrigin || !dragCandidate) return;
      draggingId = dragCandidate;
      tile.classList.add('dragging');
      tile._suppressClickUntil = Date.now() + 450;
      showToast('Drag to a new home-screen position');
      if (navigator.vibrate) navigator.vibrate(18);
    }, 330);
  }

  window.addEventListener('pointermove', (event) => {
    if (!pressOrigin) return;
    if (!draggingId) {
      const dx = event.clientX - pressOrigin.x;
      const dy = event.clientY - pressOrigin.y;
      if (Math.abs(dx) + Math.abs(dy) > 10) clearTimeout(dragTimer);
      return;
    }
    dragMoved = true;
    const target = document.elementFromPoint(event.clientX, event.clientY)?.closest('.app-tile');
    document.querySelectorAll('.app-tile.drop-target').forEach((node) => node.classList.remove('drop-target'));
    if (target && target.dataset.appId !== draggingId) target.classList.add('drop-target');
  });

  window.addEventListener('pointerup', (event) => {
    clearTimeout(dragTimer);
    if (draggingId) {
      const source = document.querySelector(`.app-tile[data-app-id="${CSS.escape(draggingId)}"]`);
      const target = document.elementFromPoint(event.clientX, event.clientY)?.closest('.app-tile');
      if (source) source.classList.remove('dragging');
      document.querySelectorAll('.app-tile.drop-target').forEach((node) => node.classList.remove('drop-target'));
      if (target && target.dataset.appId !== draggingId) {
        const visible = sortedApps();
        const from = visible.findIndex((app) => app.id === draggingId);
        const to = visible.findIndex((app) => app.id === target.dataset.appId);
        if (from >= 0 && to >= 0) {
          const reordered = visible.slice();
          const [moved] = reordered.splice(from, 1);
          reordered.splice(to, 0, moved);
          prefs.manualOrder = reordered.map((app) => app.id);
          prefs.autoArrange = 'manual';
          activeSettings = 'home';
          renderApps();
          showToast('Home layout saved');
        }
      }
      dragMoved = true;
      window.setTimeout(() => { dragMoved = false; }, 90);
      if (source) source._suppressClickUntil = Date.now() + 400;
    }
    draggingId = null;
    dragCandidate = null;
    pressOrigin = null;
  });

  function launchApp(app) {
    prefs.usage[app.id] = (prefs.usage[app.id] || 0) + 1;
    savePrefs();
    if (bridge && typeof bridge.launchApp === 'function' && app.component) {
      try {
        const launched = bridge.launchApp(app.component);
        if (launched) return;
      } catch (error) {
        console.warn('Could not launch app:', error);
      }
    }
    const demoTitle = app.label;
    let message = 'Browser preview only. On Android this opens the installed app.';
    if (app.id === 'bt-player') message = 'BT Player connects through Android media controls when notification access is enabled.';
    if (app.id === 'bt-dialer' || app.id === 'phone') message = 'Call handling uses the phone app or the user-selected default dialer.';
    if (app.id === 'settings') message = 'BT Settings keeps launcher controls together; protected system settings remain under your control.';
    openLaunchPreview(demoTitle, message, app.symbol || initials(app.label), app.bg, app.ink);
  }

  function openLaunchPreview(title, message, symbol, bg, ink) {
    byId('launchTitle').textContent = title;
    byId('launchMessage').textContent = message;
    byId('launchIcon').textContent = symbol;
    byId('launchIcon').style.background = bg || 'var(--accent-wash)';
    byId('launchIcon').style.color = ink || 'var(--accent-strong)';
    byId('appLaunchOverlay').hidden = false;
  }

  function closeLaunchPreview() {
    byId('appLaunchOverlay').hidden = true;
    byId('folderContent').hidden = true;
    byId('folderContent').innerHTML = '';
    byId('folderUnpack').hidden = true;
    byId('launchAction').hidden = false;
  }

  function openFolder(folder) {
    byId('launchTitle').textContent = folder.label;
    byId('launchMessage').textContent = editMode ? 'Tap an app to open it, or remove this folder to return apps to your home pages.' : 'Your apps, kept together on your home screen.';
    byId('launchIcon').textContent = '▦';
    byId('launchIcon').style.background = '#e8edff';
    byId('launchIcon').style.color = '#657dc1';
    byId('launchAction').hidden = true;
    byId('folderUnpack').hidden = !editMode;
    byId('folderContent').hidden = false;
    byId('folderContent').innerHTML = (folder.apps || []).map((app) => `<button class="folder-app" type="button" data-folder-app-id="${escapeHtml(app.id)}">${iconMarkup(app)}<span>${escapeHtml(app.label)}</span></button>`).join('');
    byId('appLaunchOverlay').hidden = false;
    byId('folderContent').querySelectorAll('[data-folder-app-id]').forEach((button) => {
      button.addEventListener('click', () => {
        const app = apps.find((item) => item.id === button.dataset.folderAppId);
        if (!app) return;
        closeLaunchPreview();
        launchApp(app);
      });
    });
    byId('folderUnpack').onclick = () => unpackFolder(folder);
  }

  function unpackFolder(folder) {
    const entries = sortedApps();
    const folderIndex = entries.findIndex((entry) => entry.id === folder.id);
    const childIds = (folder.apps || []).map((app) => app.id);
    const remaining = entries.filter((entry) => entry.id !== folder.id);
    const insertionIndex = Math.max(0, folderIndex);
    const childEntries = childIds.map((id) => apps.find((app) => app.id === id)).filter(Boolean);
    remaining.splice(insertionIndex, 0, ...childEntries);
    prefs.folders = (prefs.folders || []).filter((item) => item.id !== folder.id);
    prefs.autoArrange = 'manual';
    prefs.manualOrder = remaining.map((entry) => entry.id);
    selectedAppIds.clear();
    closeLaunchPreview();
    renderApps();
    showToast('Folder removed; its apps are back on your home pages');
  }

  function toggleAppSelection(id) {
    if (selectedAppIds.has(id)) selectedAppIds.delete(id);
    else selectedAppIds.add(id);
    updateEditHint();
    renderApps();
  }

  function updateEditHint() {
    const count = selectedAppIds.size;
    byId('selectedCount').textContent = String(count);
    byId('createFolder').disabled = count < 2;
    byId('editHintText').textContent = count
      ? `${count} app${count === 1 ? '' : 's'} selected. Hold and drag to arrange.`
      : 'Tap apps to select them for a folder, or hold and drag to arrange.';
  }

  function createFolderFromSelection() {
    if (selectedAppIds.size < 2) return;
    const entries = sortedApps();
    const chosen = new Set(selectedAppIds);
    const firstSelectedIndex = entries.findIndex((entry) => chosen.has(entry.id));
    if (firstSelectedIndex < 0) return;
    const insertAt = entries.slice(0, firstSelectedIndex).filter((entry) => !chosen.has(entry.id)).length;
    const childIds = entries.filter((entry) => chosen.has(entry.id) && entry.type === 'app').map((entry) => entry.id);
    if (childIds.length < 2) return;
    const folder = { id: `folder-${Date.now()}`, name: `Folder ${(prefs.folders || []).length + 1}`, apps: childIds };
    prefs.folders = [...(prefs.folders || []), folder];
    const remaining = entries.filter((entry) => !chosen.has(entry.id));
    const folderEntry = { ...folder, type: 'folder', apps: childIds.map((id) => apps.find((app) => app.id === id)).filter(Boolean) };
    remaining.splice(insertAt, 0, folderEntry);
    prefs.autoArrange = 'manual';
    prefs.manualOrder = remaining.map((entry) => entry.id);
    selectedAppIds.clear();
    currentPage = Math.floor(insertAt / ITEMS_PER_PAGE);
    updateEditHint();
    renderApps();
    showToast(`${folder.name} created. Tap it to open.`);
  }

  function showToast(message) {
    const toast = byId('toast');
    toast.textContent = message;
    toast.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove('is-visible'), 2200);
  }

  function formatClock(date = new Date()) {
    return new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', hour12: false }).format(date);
  }

  function updateClock() {
    const now = new Date();
    const time = formatClock(now);
    byId('statusTime').textContent = time;
    byId('bigClock').textContent = time;
    byId('dateLine').textContent = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' }).format(now);
    const hour = now.getHours();
    byId('greetingText').textContent = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  }

  function updateDeviceStatus(status) {
    if (!status || typeof status !== 'object') return;
    lastDeviceStatus = status;
    const battery = Number(status.battery);
    if (Number.isFinite(battery) && battery >= 0) {
      byId('batteryPercent').textContent = `${battery}%`;
      byId('batteryGaugeFill').style.width = `${Math.max(0, Math.min(100, battery))}%`;
      if (battery <= Number(prefs.batteryThreshold)) byId('batteryPercent').classList.add('battery-low');
      else byId('batteryPercent').classList.remove('battery-low');
    }
    if (status.thermal) {
      byId('thermalLabel').textContent = status.thermal;
      const warning = ['Severe', 'Critical', 'Emergency', 'Shutdown risk'].includes(status.thermal);
      byId('careCard').classList.toggle('thermal-hot', warning);
      if (warning && status.thermal !== lastThermalWarning && status.isNative) showToast(`Device thermal status: ${status.thermal}`);
      lastThermalWarning = warning ? status.thermal : '';
    }
    if (status.batteryTemperature != null && Number.isFinite(Number(status.batteryTemperature))) {
      byId('temperatureLabel').textContent = `Battery ${Number(status.batteryTemperature).toFixed(1)}°C`;
    } else if (status.thermal) {
      byId('temperatureLabel').textContent = 'Thermal status';
    }
    if (status.isNative) byId('runtimeLabel').textContent = 'ANDROID SHELL CONNECTED';
    renderCareSuggestion();
  }

  function readDeviceStatus() {
    if (bridge && typeof bridge.getDeviceStatus === 'function') {
      try { updateDeviceStatus(JSON.parse(bridge.getDeviceStatus() || '{}')); return; } catch { /* stay in preview mode */ }
    }
    updateDeviceStatus({ battery: 76, thermal: 'Preview', isNative: false });
    if (!noSystemAccessShown) {
      byId('temperatureLabel').textContent = 'Sample device data';
      noSystemAccessShown = true;
    }
  }

  function applyMediaStatus(media) {
    if (media && typeof media === 'object') {
      activeMedia = media;
      if (media.title) {
        byId('trackTitle').textContent = media.title;
        byId('trackArtist').textContent = media.artist || media.packageName || 'Media session';
        byId('islandSummary').textContent = media.title;
        byId('mediaDevice').textContent = media.isPlaying ? 'Playing' : 'Paused';
        byId('mediaSource').textContent = media.packageName ? media.packageName.split('.').pop().toUpperCase() : 'MEDIA SESSION';
        demoPlaying = Boolean(media.isPlaying);
        byId('mediaPlay').textContent = demoPlaying ? 'Ⅱ' : '▶';
        return;
      }
      if (media.allowed === false) {
        byId('islandSummary').textContent = 'Enable media access';
        byId('mediaDevice').textContent = 'Permission needed';
        return;
      }
    }
    byId('islandSummary').textContent = demoPlaying ? 'Night Drive · Playing' : 'Ready for BT Player';
    byId('mediaDevice').textContent = demoPlaying ? 'Preview playing' : 'Preview mode';
  }

  function readMediaStatus() {
    if (bridge && typeof bridge.getActiveMedia === 'function') {
      try { applyMediaStatus(JSON.parse(bridge.getActiveMedia() || '{}')); return; } catch { /* preview fallback */ }
    }
    applyMediaStatus(null);
  }

  function openSettings(section = 'home') {
    settingsOpen = true;
    islandOpen = false;
    shelfOpen = false;
    byId('islandExpanded').hidden = true;
    byId('shelfPanel').hidden = true;
    byId('islandToggle').setAttribute('aria-expanded', 'false');
    byId('shelfToggle').setAttribute('aria-expanded', 'false');
    byId('settingsPanel').hidden = false;
    activeSettings = section;
    renderSettings(section);
  }

  function closeSettings() {
    settingsOpen = false;
    byId('settingsPanel').hidden = true;
  }

  const settingSections = [
    { id: 'home', label: 'Home & apps' },
    { id: 'appearance', label: 'Appearance' },
    { id: 'island', label: 'BT Island' },
    { id: 'shelf', label: 'BT Shelf' },
    { id: 'care', label: 'BT Care' },
    { id: 'integrations', label: 'Apps' },
    { id: 'privacy', label: 'AI & privacy' },
    { id: 'system', label: 'System' },
  ];

  function toggleButton(key, value, label, disabled = false) {
    return `<button class="toggle" type="button" role="switch" aria-checked="${value ? 'true' : 'false'}" data-toggle="${key}" aria-label="${escapeHtml(label)}" ${disabled ? 'disabled aria-disabled="true"' : ''}></button>`;
  }

  function settingRow(label, description, control) {
    return `<div class="setting-row"><div class="setting-copy"><b>${label}</b><small>${description}</small></div><div class="setting-control">${control}</div></div>`;
  }

  function settingsPageMarkup(section) {
    if (section === 'home') return `
      <h3 class="settings-section-title">Home & apps</h3>
      <div class="setting-card">
        ${settingRow('App organization', 'Auto-place apps or keep your own layout.', `<select class="setting-select" data-pref="autoArrange" aria-label="App organization"><option value="manual">Manual</option><option value="az">A to Z</option><option value="category">By category</option><option value="most-used">Most used</option></select>`)}
        ${settingRow('Grid density', 'Four columns fit the BT Home preview.', `<select class="setting-select" data-pref="gridColumns" aria-label="Grid density"><option value="4">4 columns</option><option value="5">5 columns</option></select>`)}
        ${settingRow('Keep manual changes', 'Manual drags are stored on this device.', toggleButton('manualLock', true, 'Keep manual changes'))}
        ${settingRow('Search on home', 'Filter apps in place—never opens a drawer.', toggleButton('homeSearch', true, 'Search on home'))}
      </div>
      <div class="setting-card"><div class="setting-copy"><b>How auto-arrange behaves</b><small>Manual is the default. A–Z, category and most-used are optional. Dragging an app switches back to Manual so your placement is respected.</small></div></div>
      <button class="settings-action" type="button" data-action="enable-edit">Arrange apps on home <span>↗</span></button>
      <p class="settings-note">No app drawer is included. New apps appear on the next available home-page slot.</p>`;

    if (section === 'appearance') return `
      <h3 class="settings-section-title">Appearance</h3>
      <div class="setting-card">
        ${settingRow('Color theme', 'Choose a comfortable BT Home look.', `<select class="setting-select" data-pref="theme" aria-label="Color theme"><option value="light">Light</option><option value="dark">Dark</option></select>`)}
        <div class="setting-row"><div class="setting-copy"><b>Accent color</b><small>Applied to BT Home controls.</small></div><div class="setting-control palette-row"><button class="palette-chip palette-blue" data-accent="blue" type="button" aria-label="Blue accent"></button><button class="palette-chip palette-mint" data-accent="mint" type="button" aria-label="Mint accent"></button><button class="palette-chip palette-violet" data-accent="violet" type="button" aria-label="Violet accent"></button></div></div>
        ${settingRow('Motion', 'Use subtle transitions; respects reduced-motion.', toggleButton('motion', true, 'Motion'))}
      </div>
      <div class="setting-card"><div class="setting-copy"><b>Scope</b><small>Themes style BT Home and compatible BT apps. Android system-wide themes remain controlled by HyperOS.</small></div></div>`;

    if (section === 'island') return `
      <h3 class="settings-section-title">BT Island</h3>
      <div class="setting-card">
        ${settingRow('Show BT Island', 'Keep the compact pill on the home screen.', toggleButton('islandEnabled', prefs.islandEnabled, 'Show BT Island'))}
        ${settingRow('Media controls', 'Use Android media sessions when allowed.', toggleButton('mediaControls', true, 'Media controls'))}
        ${settingRow('Expand on activity', 'Expand when playback starts (native integration).', toggleButton('islandExpand', false, 'Expand on activity'))}
      </div>
      <button class="settings-action" type="button" data-system="notification-access">Allow media & notification access <span>↗</span></button>
      <p class="settings-note">Access is optional. It is needed to read other apps' media sessions; BT Player can be integrated more directly in its own app.</p>`;

    if (section === 'shelf') return `
      <h3 class="settings-section-title">BT Shelf</h3>
      <div class="setting-card">
        ${settingRow('Enable BT Shelf', 'Quick shortcuts from the home screen.', toggleButton('shelfEnabled', prefs.shelfEnabled, 'Enable BT Shelf'))}
        ${settingRow('Edge handle', 'Tap the handle to open the in-launcher shelf.', `<select class="setting-select" data-pref="shelfEdge" aria-label="Shelf edge"><option value="right">Right edge</option><option value="left">Left edge</option></select>`)}
        ${settingRow('Show device shortcut', 'Open Android Bluetooth settings.', toggleButton('bluetoothShortcut', true, 'Show device shortcut'))}
      </div>
      <p class="settings-note">BT Shelf works inside BT Home. Drawing over other apps would require special overlay access and may conflict with system Back gestures.</p>`;

    if (section === 'care') return `
      <h3 class="settings-section-title">BT Care</h3>
      <div class="setting-card">
        ${settingRow('Battery alert', 'Notify when battery falls to your threshold.', toggleButton('batteryAlerts', prefs.batteryAlerts, 'Battery alert'))}
        <div class="setting-row"><div class="setting-copy"><b>Alert at</b><small>Choose a low-battery reminder point.</small></div><div class="setting-control"><input class="setting-range" type="range" min="5" max="50" step="5" value="${Number(prefs.batteryThreshold) || 20}" data-pref="batteryThreshold" aria-label="Battery alert percentage"><span class="setting-value" id="thresholdValue">${Number(prefs.batteryThreshold) || 20}%</span></div></div>
        ${settingRow('Weather suggestions', 'Use a chosen city; suggestions only.', toggleButton('weatherSuggestions', prefs.weatherSuggestions, 'Weather suggestions'))}
        <div class="setting-row"><div class="setting-copy"><b>Weather city</b><small>Optional; no GPS. City is sent only when you request a forecast.</small></div><div class="setting-control"><input class="setting-input" type="text" maxlength="40" placeholder="Enter city" value="${escapeHtml(prefs.weatherCity || '')}" data-pref="weatherCity" aria-label="Weather city"></div></div>
      </div>
      <button class="settings-action" type="button" data-action="fetch-weather">Get forecast for this city <span>↗</span></button>
      <p class="settings-note">Forecast source: Open-Meteo. No device location is requested.</p>
      <button class="settings-action" type="button" data-action="battery-permission">Enable Android battery notifications <span>↗</span></button>
      <button class="settings-action" type="button" data-system="battery-sound">Choose battery alert sound <span>↗</span></button>
      <button class="settings-action" type="button" data-system="battery">Open battery settings <span>↗</span></button>
      <div class="setting-card"><div class="setting-copy"><b>Safe system care</b><small>Android manages memory and protected thermal limits. BT Care reports public status and links to settings; it won't kill other apps or claim to clear their caches.</small></div></div>
      <div class="setting-card care-suggestion" id="careSuggestionCard" hidden><div class="setting-copy"><b id="careSuggestionTitle">BT Care suggestion</b><small id="careSuggestionText">No action recommended.</small></div></div>`;

    if (section === 'integrations') return `
      <h3 class="settings-section-title">BT app integrations</h3>
      <div class="setting-card">
        <div class="setting-row"><div class="setting-copy"><b>BT Player</b><small>Media session controls for Island actions.</small></div><span class="care-status"><i></i><span id="playerIntegrationState">${bridge ? 'Android ready' : 'Preview'}</span></span></div>
        <div class="setting-row"><div class="setting-copy"><b>BT Dialer</b><small>Full call actions require default-dialer role.</small></div><button class="mini-action" type="button" data-system="default-apps">Choose default</button></div>
        <div class="setting-row"><div class="setting-copy"><b>Future BT apps</b><small>Use explicit links and limited permissions.</small></div><span class="integration-mark">API</span></div>
      </div>
      <button class="settings-action" type="button" data-action="media-access">Check media access <span>↗</span></button>
      <p class="settings-note">BT Home does not collect contacts or call logs. A separate BT Dialer can request the dialer role only when its owner opts in.</p>`;

    if (section === 'privacy') return `
      <h3 class="settings-section-title">AI & privacy</h3>
      <div class="setting-card">
        ${settingRow('AI helper', 'Not connected yet; waiting for a secure provider setup.', toggleButton('aiEnabled', false, 'AI helper', true))}
        ${settingRow('Local suggestions', 'Simple on-device hints; no cloud account.', toggleButton('smartSuggestions', prefs.smartSuggestions, 'Local suggestions'))}
        ${settingRow('Share device data', 'Locked until a trusted, opt-in service exists.', toggleButton('shareDeviceData', false, 'Share device data', true))}
      </div>
      <div class="setting-card"><div class="setting-copy"><b>Privacy by design</b><small>No analytics or external AI calls are made by this prototype. Never store a private AI API key in the launcher client; use a secure backend if you add an AI provider.</small></div></div>`;

    return `
      <h3 class="settings-section-title">System & permissions</h3>
      <div class="setting-card"><div class="setting-copy"><b>Android controls stay yours</b><small>Some functions are managed by Android or HyperOS. Use the links below to change them in the official system screens.</small></div></div>
      <button class="settings-action" type="button" data-system="display">Display & brightness settings <span>↗</span></button>
      <button class="settings-action" type="button" data-system="bluetooth">Bluetooth settings <span>↗</span></button>
      <button class="settings-action" type="button" data-system="accessibility">Accessibility settings <span>↗</span></button>
      <button class="settings-action" type="button" data-system="default-apps">Default apps settings <span>↗</span></button>
      <p class="settings-note">Changing system navigation, closing other apps, or clearing their caches requires capabilities a standard launcher does not have.</p>`;
  }

  function renderSettings(section = activeSettings) {
    activeSettings = settingSections.some((item) => item.id === section) ? section : 'home';
    byId('settingsNav').innerHTML = settingSections.map((item) => `<button type="button" data-settings-section="${item.id}" aria-current="${item.id === activeSettings ? 'page' : 'false'}">${item.label}</button>`).join('');
    byId('settingsContent').innerHTML = settingsPageMarkup(activeSettings);
    syncSettingsControls();
    bindSettingsEvents();
    renderCareSuggestion();
  }

  function syncSettingsControls() {
    document.querySelectorAll('[data-pref]').forEach((control) => {
      const key = control.dataset.pref;
      if (key === 'autoArrange') control.value = prefs.autoArrange;
      else if (key === 'theme') control.value = prefs.theme;
      else if (key === 'gridColumns') control.value = String(prefs.gridColumns || 4);
      else if (key === 'batteryThreshold') control.value = String(prefs.batteryThreshold || 20);
      else if (key === 'weatherCity') control.value = prefs.weatherCity || '';
      else if (key === 'shelfEdge') control.value = prefs.shelfEdge || 'right';
    });
    document.querySelectorAll('[data-toggle]').forEach((control) => {
      const key = control.dataset.toggle;
      let value = true;
      if (key === 'islandEnabled') value = prefs.islandEnabled;
      if (key === 'shelfEnabled') value = prefs.shelfEnabled;
      if (key === 'batteryAlerts') value = prefs.batteryAlerts;
      if (key === 'smartSuggestions') value = prefs.smartSuggestions;
      if (key === 'aiEnabled') value = Boolean(prefs.aiEnabled);
      if (key === 'weatherSuggestions') value = Boolean(prefs.weatherSuggestions);
      if (key === 'shareDeviceData') value = Boolean(prefs.shareDeviceData);
      if (key === 'islandExpand') value = Boolean(prefs.islandExpand);
      control.setAttribute('aria-checked', value ? 'true' : 'false');
    });
    document.querySelectorAll('[data-accent]').forEach((button) => button.setAttribute('aria-pressed', button.dataset.accent === prefs.accent ? 'true' : 'false'));
    const threshold = byId('thresholdValue');
    if (threshold) threshold.textContent = `${Number(prefs.batteryThreshold) || 20}%`;
  }

  function bindSettingsEvents() {
    byId('settingsNav').querySelectorAll('[data-settings-section]').forEach((button) => {
      button.addEventListener('click', () => renderSettings(button.dataset.settingsSection));
    });
    byId('settingsContent').querySelectorAll('[data-pref]').forEach((control) => {
      const update = () => {
        const key = control.dataset.pref;
        if (key === 'batteryThreshold') prefs.batteryThreshold = Number(control.value);
        else if (key === 'gridColumns') prefs.gridColumns = Number(control.value);
        else if (key === 'autoArrange') prefs.autoArrange = control.value;
        else if (key === 'theme') { prefs.theme = control.value; syncRootTheme(); }
        else if (key === 'weatherCity') prefs.weatherCity = control.value.trim();
        else prefs[key] = control.value;
        savePrefs();
        if (key === 'batteryThreshold') {
          const value = byId('thresholdValue');
          if (value) value.textContent = `${prefs.batteryThreshold}%`;
          if (bridge && bridge.setBatteryThreshold) bridge.setBatteryThreshold(String(prefs.batteryThreshold));
          updateDeviceStatus({ battery: Number(byId('batteryPercent').textContent.replace('%', '')) || 76, thermal: byId('thermalLabel').textContent });
        }
        if (key === 'weatherCity') updateWeatherCard();
        if (key === 'autoArrange' || key === 'gridColumns') { currentPage = 0; renderApps(); }
      };
      control.addEventListener(control.type === 'range' || control.type === 'text' ? 'input' : 'change', update);
      if (control.type === 'text') control.addEventListener('change', update);
    });
    byId('settingsContent').querySelectorAll('[data-toggle]').forEach((control) => {
      control.addEventListener('click', () => {
        const key = control.dataset.toggle;
        const next = control.getAttribute('aria-checked') !== 'true';
        control.setAttribute('aria-checked', next ? 'true' : 'false');
        if (key === 'islandEnabled') prefs.islandEnabled = next;
        else if (key === 'shelfEnabled') prefs.shelfEnabled = next;
        else if (key === 'batteryAlerts') prefs.batteryAlerts = next;
        else if (key === 'smartSuggestions') prefs.smartSuggestions = next;
        else prefs[key] = next;
        savePrefs();
        if (key === 'batteryAlerts' && bridge && bridge.setBatteryAlerts) bridge.setBatteryAlerts(next);
        if (key === 'islandEnabled') byId('islandToggle').hidden = !next;
        if (key === 'shelfEnabled') byId('shelfToggle').hidden = !next;
        if (key === 'weatherSuggestions') updateWeatherCard();
        if (key === 'smartSuggestions') renderCareSuggestion();
        showToast(next ? 'Setting enabled' : 'Setting turned off');
      });
    });
    byId('settingsContent').querySelectorAll('[data-accent]').forEach((button) => {
      button.addEventListener('click', () => {
        prefs.accent = button.dataset.accent;
        savePrefs(); syncRootTheme(); syncSettingsControls();
      });
    });
    byId('settingsContent').querySelectorAll('[data-system]').forEach((button) => {
      button.addEventListener('click', () => openNativeSettings(button.dataset.system));
    });
    byId('settingsContent').querySelectorAll('[data-action]').forEach((button) => {
      button.addEventListener('click', () => handleSettingsAction(button.dataset.action));
    });
  }

  function handleSettingsAction(action) {
    if (action === 'enable-edit') { closeSettings(); setEditMode(true); return; }
    if (action === 'media-access') { openNativeSettings('notification-access'); readMediaStatus(); showToast('If enabled, reopen BT Island to check active media.'); return; }
    if (action === 'fetch-weather') { requestWeather(); return; }
    if (action === 'battery-permission') {
      if (bridge && bridge.requestBatteryNotifications) bridge.requestBatteryNotifications();
      else showToast('Android notification permission is requested by the native build.');
    }
  }

  function openNativeSettings(type) {
    if (bridge && typeof bridge.openSystemSettings === 'function') {
      try { bridge.openSystemSettings(type); return; } catch { /* fallback below */ }
    }
    if (type === 'notification-access' && bridge && bridge.openNotificationListenerSettings) {
      bridge.openNotificationListenerSettings(); return;
    }
    if (type === 'default-apps' && bridge && bridge.openDefaultAppsSettings) {
      bridge.openDefaultAppsSettings(); return;
    }
    showToast(`Android ${nativeSettingName(type)} opens from the installed app.`);
  }

  function nativeSettingName(type) {
    return ({ display: 'Display', battery: 'Battery', bluetooth: 'Bluetooth', accessibility: 'Accessibility', 'default-apps': 'Default apps', 'notification-access': 'Notification access' })[type] || 'Settings';
  }

  function setEditMode(enabled) {
    editMode = Boolean(enabled);
    if (editMode && filterText) {
      filterText = '';
      byId('appSearch').value = '';
      currentPage = 0;
    }
    if (!editMode) selectedAppIds.clear();
    byId('editLayout').setAttribute('aria-pressed', editMode ? 'true' : 'false');
    byId('editLayoutLabel').textContent = editMode ? 'Done' : 'Arrange';
    byId('editHint').hidden = !editMode;
    byId('appSearch').disabled = editMode;
    byId('appSearch').placeholder = editMode ? 'Tap to select · hold to drag' : 'Find an app on your pages';
    updateEditHint();
    renderApps();
    if (editMode) showToast('Tap apps to create a folder, or hold and drag to arrange');
    else showToast('Home layout saved');
  }

  function renderCareSuggestion() {
    const card = byId('careSuggestionCard');
    if (!card) return;
    card.hidden = !prefs.smartSuggestions;
    if (!prefs.smartSuggestions) return;
    const thermal = String(lastDeviceStatus?.thermal || byId('thermalLabel').textContent || 'Unavailable');
    const battery = Number(lastDeviceStatus?.battery ?? byId('batteryPercent').textContent.replace('%', ''));
    let title = 'No action needed';
    let message = 'Current status looks normal. Android manages memory; no cache-cleaner action is recommended.';
    if (['Severe', 'Critical', 'Emergency', 'Shutdown risk'].includes(thermal)) {
      title = `Thermal status: ${thermal}`;
      message = 'Give the phone a chance to cool and consider closing work you opened yourself. BT Home will not force-stop other apps.';
    } else if (Number.isFinite(battery) && battery <= Number(prefs.batteryThreshold) && !lastDeviceStatus?.charging) {
      title = `Battery at ${battery}%`;
      message = 'Consider Battery Saver from Android Settings. Your threshold alert is user-controlled.';
    } else if (weatherData && /rain|storm/i.test(String(weatherData.tomorrow || ''))) {
      title = 'Weather heads-up';
      message = `${weatherData.tomorrow} expected tomorrow in ${weatherData.city}. Check the forecast before heading out.`;
    } else if (thermal === 'Unavailable') {
      title = 'Thermal data unavailable';
      message = 'This phone does not expose a public thermal status right now; no performance change is recommended.';
    }
    byId('careSuggestionTitle').textContent = title;
    byId('careSuggestionText').textContent = message;
  }

  function updateWeatherCard() {
    const sameCity = weatherData && String(weatherData.city || '').toLowerCase() === String(prefs.weatherCity || '').toLowerCase();
    if (sameCity && weatherData.temperature !== undefined && weatherData.temperature !== null && Number.isFinite(Number(weatherData.temperature))) {
      byId('weatherHeadline').textContent = `${Math.round(Number(weatherData.temperature))}° · ${weatherData.condition || 'Forecast'}`;
      const hasRainChance = weatherData.rainChance !== undefined && weatherData.rainChance !== null && Number.isFinite(Number(weatherData.rainChance));
      const rain = hasRainChance ? ` · ${weatherData.rainChance}% rain` : '';
      byId('weatherSubline').textContent = `${weatherData.city} · Tomorrow: ${weatherData.tomorrow || 'Forecast'}${rain}`;
    } else if (prefs.weatherCity) {
      byId('weatherHeadline').textContent = `Weather · ${prefs.weatherCity}`;
      byId('weatherSubline').textContent = prefs.weatherSuggestions ? 'Tap BT Care to get a forecast' : 'Enable weather suggestions in BT Care';
    } else {
      byId('weatherHeadline').textContent = 'Weather setup';
      byId('weatherSubline').textContent = 'Choose a city in BT Settings';
    }
  }

  function applyWeatherStatus(data) {
    if (!data || typeof data !== 'object') return;
    if (data.error) {
      weatherData = null;
      updateWeatherCard();
      showToast(data.error);
      return;
    }
    weatherData = data;
    updateWeatherCard();
    renderCareSuggestion();
    showToast(`Forecast updated · ${data.source || 'weather provider'}`);
  }

  function describeWeatherCode(code) {
    const labels = { 0: 'Clear', 1: 'Mainly clear', 2: 'Partly cloudy', 3: 'Overcast', 45: 'Foggy', 48: 'Foggy', 51: 'Drizzle', 53: 'Drizzle', 55: 'Drizzle', 56: 'Freezing drizzle', 57: 'Freezing drizzle', 61: 'Rain', 63: 'Rain', 65: 'Heavy rain', 66: 'Freezing rain', 67: 'Freezing rain', 71: 'Snow', 73: 'Snow', 75: 'Heavy snow', 77: 'Snow', 80: 'Showers', 81: 'Showers', 82: 'Heavy showers', 85: 'Snow showers', 86: 'Snow showers', 95: 'Thunderstorm', 96: 'Thunderstorm', 99: 'Thunderstorm' };
    return labels[Number(code)] || 'Conditions available';
  }

  async function requestWeather() {
    const city = String(prefs.weatherCity || '').trim();
    if (!prefs.weatherSuggestions) { showToast('Turn on Weather suggestions first'); return; }
    if (city.length < 2) { showToast('Enter a city in BT Care settings first'); return; }
    const requestId = ++weatherRequestToken;
    showToast(`Getting forecast for ${city}…`);
    if (bridge && typeof bridge.fetchWeather === 'function') {
      bridge.fetchWeather(city);
      return;
    }
    try {
      const locationResponse = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=en&format=json`, { credentials: 'omit', referrerPolicy: 'no-referrer' });
      if (!locationResponse.ok) throw new Error('Location lookup failed');
      const locationData = await locationResponse.json();
      const place = locationData.results && locationData.results[0];
      if (!place) throw new Error('City not found. Try a larger nearby city.');
      const query = new URLSearchParams({
        latitude: String(place.latitude), longitude: String(place.longitude),
        current: 'temperature_2m,apparent_temperature,weather_code',
        daily: 'temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code',
        forecast_days: '2', timezone: 'auto',
      });
      const forecastResponse = await fetch(`https://api.open-meteo.com/v1/forecast?${query.toString()}`, { credentials: 'omit', referrerPolicy: 'no-referrer' });
      if (!forecastResponse.ok) throw new Error('Forecast request failed');
      const forecast = await forecastResponse.json();
      if (requestId !== weatherRequestToken) return;
      const daily = forecast.daily || {};
      applyWeatherStatus({
        city: place.name || city,
        temperature: Number(forecast.current?.temperature_2m),
        condition: describeWeatherCode(forecast.current?.weather_code),
        tomorrow: describeWeatherCode(daily.weather_code?.[1]),
        tomorrowHigh: daily.temperature_2m_max?.[1],
        tomorrowLow: daily.temperature_2m_min?.[1],
        rainChance: daily.precipitation_probability_max?.[1],
        source: 'Open-Meteo',
      });
    } catch (error) {
      if (requestId !== weatherRequestToken) return;
      applyWeatherStatus({ error: error.message || 'Forecast unavailable. Try again later.' });
    }
  }

  function toggleIsland(force) {
    islandOpen = typeof force === 'boolean' ? force : !islandOpen;
    byId('islandExpanded').hidden = !islandOpen;
    byId('islandToggle').setAttribute('aria-expanded', islandOpen ? 'true' : 'false');
    if (islandOpen) readMediaStatus();
  }

  function toggleShelf(force) {
    shelfOpen = typeof force === 'boolean' ? force : !shelfOpen;
    byId('shelfPanel').hidden = !shelfOpen;
    byId('shelfToggle').setAttribute('aria-expanded', shelfOpen ? 'true' : 'false');
  }

  function mediaAction(action) {
    if (bridge && typeof bridge.controlMedia === 'function') {
      try {
        const done = bridge.controlMedia(action);
        if (done) { window.setTimeout(readMediaStatus, 400); return; }
        showToast('No active media session. Start a player or enable BT Island access.');
        return;
      } catch { showToast('Media controls are unavailable right now.'); return; }
    }
    if (action === 'play-pause') demoPlaying = !demoPlaying;
    if (action === 'next') {
      byId('trackTitle').textContent = 'Slow Harbor';
      byId('trackArtist').textContent = 'BT Player preview';
      byId('progressFill').style.width = '0%';
    }
    if (action === 'previous') {
      byId('trackTitle').textContent = 'Night Drive';
      byId('trackArtist').textContent = 'BT Player preview';
      byId('progressFill').style.width = '0%';
    }
    if (action !== 'play-pause') demoPlaying = true;
    byId('mediaPlay').textContent = demoPlaying ? 'Ⅱ' : '▶';
    byId('islandSummary').textContent = demoPlaying ? `${byId('trackTitle').textContent} · Playing` : 'Ready for BT Player';
    byId('mediaDevice').textContent = demoPlaying ? 'Preview playing' : 'Preview mode';
    if (bridge) showToast('Media control sent to the active session');
  }

  function openShortcut(id) {
    const normalize = (value) => String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const normalizedId = normalize(id);
    const match = apps.find((app) => app.id === id
      || normalize(app.label) === normalizedId
      || (normalizedId === 'btplayer' && /player/.test(normalize(app.label)))
      || (normalizedId === 'btdialer' && /dialer|phone/.test(normalize(app.label))));
    if (match) { launchApp(match); return; }
    if (id === 'bluetooth') { openNativeSettings('bluetooth'); return; }
    if (id === 'care') { openSettings('care'); return; }
    if (id === 'shelf') { toggleShelf(true); return; }
    if (id === 'settings') { openSettings(); return; }
    showToast(`${id === 'dialer' ? 'BT Dialer' : 'Shortcut'} can be connected in BT Settings`);
  }

  function resetDemo() {
    if (!window.confirm('Reset BT Home layout and settings on this device?')) return;
    localStorage.removeItem(STORE_KEY);
    prefs = { ...initialPrefs };
    currentPage = 0;
    editMode = false;
    selectedAppIds.clear();
    filterText = '';
    byId('appSearch').value = '';
    syncRootTheme();
    renderApps();
    closeSettings();
    updateWeatherCard();
    readDeviceStatus();
    showToast('Demo layout reset');
  }

  function pageSwipeStart(event) {
    if (editMode) return;
    pointerStartX = event.clientX;
    pointerStartY = event.clientY;
    touchMoved = false;
  }

  function pageSwipeEnd(event) {
    if (pointerStartX == null || editMode) { pointerStartX = null; return; }
    const dx = event.clientX - pointerStartX;
    const dy = event.clientY - pointerStartY;
    if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      const totalPages = Math.max(1, Math.ceil(sortedApps().length / ITEMS_PER_PAGE));
      currentPage = Math.min(totalPages - 1, Math.max(0, currentPage + (dx < 0 ? 1 : -1)));
      renderApps();
    }
    pointerStartX = null;
    pointerStartY = null;
  }

  function setupEvents() {
    byId('islandToggle').addEventListener('click', () => toggleIsland());
    byId('mediaPlay').addEventListener('click', () => mediaAction('play-pause'));
    document.querySelectorAll('[data-media-action]').forEach((button) => button.addEventListener('click', () => mediaAction(button.dataset.mediaAction)));
    byId('openPlayer').addEventListener('click', () => openShortcut('bt-player'));
    byId('shelfToggle').addEventListener('click', () => toggleShelf());
    byId('closeShelf').addEventListener('click', () => toggleShelf(false));
    byId('railSettings').addEventListener('click', () => openSettings());
    byId('trySettings').addEventListener('click', () => { byId('deviceScreen').scrollIntoView({ behavior: 'smooth', block: 'center' }); openSettings('home'); });
    byId('tryArrange').addEventListener('click', () => { byId('deviceScreen').scrollIntoView({ behavior: 'smooth', block: 'center' }); setEditMode(true); });
    byId('editLayout').addEventListener('click', () => setEditMode(!editMode));
    byId('createFolder').addEventListener('click', createFolderFromSelection);
    byId('closeSettings').addEventListener('click', closeSettings);
    byId('careCard').addEventListener('click', () => openSettings('care'));
    byId('weatherCard').addEventListener('click', () => openSettings('care'));
    byId('resetDemo').addEventListener('click', resetDemo);
    byId('themeQuickToggle').addEventListener('click', () => {
      prefs.theme = prefs.theme === 'dark' ? 'light' : 'dark';
      savePrefs(); syncRootTheme();
      if (settingsOpen) renderSettings(activeSettings);
    });
    byId('appSearch').addEventListener('input', (event) => {
      filterText = event.target.value;
      currentPage = 0;
      renderApps();
    });
    byId('homeGrid').addEventListener('pointerdown', pageSwipeStart, { passive: true });
    byId('homeGrid').addEventListener('pointerup', pageSwipeEnd, { passive: true });
    byId('pageControls').addEventListener('click', (event) => {
      const button = event.target.closest('[data-page]');
      if (!button) return;
      currentPage = Number(button.dataset.page) || 0;
      renderApps();
    });
    byId('shelfPanel').addEventListener('click', (event) => {
      const action = event.target.closest('[data-shelf-action]');
      const settings = event.target.closest('[data-open-settings]');
      if (action) { toggleShelf(false); openShortcut(action.dataset.shelfAction); }
      if (settings) { toggleShelf(false); openSettings(settings.dataset.openSettings); }
    });
    document.querySelectorAll('[data-dock]').forEach((button) => button.addEventListener('click', () => {
      const id = button.dataset.dock;
      if (id === 'shelf') toggleShelf();
      else if (id === 'settings') openSettings();
      else if (id === 'phone') openShortcut('phone');
      else openShortcut('bt-player');
    }));
    byId('closeLaunch').addEventListener('click', closeLaunchPreview);
    byId('launchAction').addEventListener('click', closeLaunchPreview);
    byId('appLaunchOverlay').addEventListener('click', (event) => { if (event.target === byId('appLaunchOverlay')) closeLaunchPreview(); });
    document.addEventListener('keydown', (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); byId('appSearch').focus(); }
      if (event.key === 'Escape') {
        if (!byId('appLaunchOverlay').hidden) closeLaunchPreview();
        else if (settingsOpen) closeSettings();
        else if (shelfOpen) toggleShelf(false);
        else if (islandOpen) toggleIsland(false);
      }
      if (!settingsOpen && !byId('appLaunchOverlay').hidden) return;
      if (event.key === 'ArrowRight' && document.activeElement !== byId('appSearch')) { currentPage += 1; renderApps(); }
      if (event.key === 'ArrowLeft' && document.activeElement !== byId('appSearch')) { currentPage = Math.max(0, currentPage - 1); renderApps(); }
    });
  }

  function boot() {
    syncRootTheme();
    setupEvents();
    readNativeApps();
    renderApps();
    updateClock();
    window.setInterval(updateClock, 15000);
    readDeviceStatus();
    window.setInterval(readDeviceStatus, 30000);
    readMediaStatus();
    updateWeatherCard();
    byId('islandToggle').hidden = !prefs.islandEnabled;
    byId('shelfToggle').hidden = !prefs.shelfEnabled;
    if (bridge && prefs.batteryAlerts) {
      if (bridge.setBatteryThreshold) bridge.setBatteryThreshold(String(prefs.batteryThreshold));
      if (bridge.setBatteryAlerts) bridge.setBatteryAlerts(true);
    }
  }

  window.btNativeState = updateDeviceStatus;
  window.btMediaState = applyMediaStatus;
  window.btWeatherState = applyWeatherStatus;
  window.btRefreshApps = () => {
    if (readNativeApps()) {
      currentPage = Math.min(currentPage, Math.max(0, Math.ceil(apps.length / ITEMS_PER_PAGE) - 1));
      renderApps();
    }
  };
  window.btHomeBack = () => {
    if (!byId('appLaunchOverlay').hidden) closeLaunchPreview();
    else if (settingsOpen) closeSettings();
    else if (shelfOpen) toggleShelf(false);
    else if (islandOpen) toggleIsland(false);
    else if (editMode) setEditMode(false);
    return true;
  };

  boot();
})();
