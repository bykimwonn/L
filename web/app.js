(() => {
  'use strict';

  const APP_SEEDS = [
    { id: 'phone', label: 'Phone', symbol: '⌕', bg: '#dff2e9', ink: '#398667', category: 'connect' },
    { id: 'bt-dialer', label: 'BT Dialer', symbol: '☎', bg: '#dcf2e6', ink: '#348566', category: 'connect' },
    { id: 'messages', label: 'Messages', symbol: '▤', bg: '#e4eeff', ink: '#477ac2', category: 'connect' },
    { id: 'photos', label: 'Photos', symbol: '✿', bg: '#fff1dc', ink: '#d28939', category: 'media' },
    { id: 'camera', label: 'Camera', symbol: '◉', bg: '#e7eaf4', ink: '#647298', category: 'media' },
    { id: 'bt-player', label: 'BT Player', symbol: '♫', bg: '#e2edff', ink: '#4a7dc0', category: 'media' },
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
  const WALLPAPERS = [
    { id: 'classic', label: 'BT Graphite', file: './wallpapers/graphite.jpg' },
    { id: 'chessboard', label: 'Chessboard', file: './wallpapers/chessboard.jpg' },
    { id: 'metallurgy', label: 'Liquid steel', file: './wallpapers/metallurgy.jpg' },
  ];

  const initialPrefs = {
    theme: 'light', accent: 'blue', autoArrange: 'manual',
    gridColumns: 4, iconSize: 48, wallpaper: 'classic',
    batteryThreshold: 20, batteryAlerts: false,
    islandEnabled: true, mediaControls: true, islandExpand: false,
    shelfEnabled: true, shelfEdge: 'right', bluetoothShortcut: true,
    homeSearch: true, layoutLocked: false, motion: true,
    smartSuggestions: false, weatherSuggestions: false,
    weatherCity: '', page: 0, manualOrder: [], usage: {}, folders: [],
    lastBatteryLevel: null,
  };

  let prefs = loadPrefs();
  let apps = APP_SEEDS.map((app) => ({ ...app, type: 'app', component: app.id, nativeIcon: '' }));
  let currentPage = Math.max(0, Number(prefs.page) || 0);
  let editMode = false;
  const selectedAppIds = new Set();
  let islandOpen = false;
  let shelfOpen = false;
  let settingsOpen = false;
  let activeSettings = 'home';
  let filterText = '';
  let activeMedia = null;
  let lastMediaWasPlaying = false;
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
      const loaded = { ...initialPrefs, ...stored };
      if (!WALLPAPERS.some((wallpaper) => wallpaper.id === loaded.wallpaper)) loaded.wallpaper = initialPrefs.wallpaper;
      if (![36, 40, 44, 48, 52, 56, 60, 64].includes(Number(loaded.iconSize))) loaded.iconSize = initialPrefs.iconSize;
      return loaded;
    } catch {
      return { ...initialPrefs };
    }
  }

  function savePrefs() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(prefs)); } catch { /* storage can be disabled */ }
  }

  function wallpaperFor(id) {
    return WALLPAPERS.find((wallpaper) => wallpaper.id === id) || WALLPAPERS[0];
  }

  function syncWallpaper() {
    const screen = byId('deviceScreen');
    if (!screen) return;
    const wallpaper = wallpaperFor(prefs.wallpaper);
    screen.classList.toggle('has-wallpaper', Boolean(wallpaper.file));
    if (wallpaper.file) screen.style.setProperty('--home-wallpaper', `url("${wallpaper.file}")`);
    else screen.style.removeProperty('--home-wallpaper');
  }

  function syncRootTheme() {
    document.documentElement.dataset.theme = prefs.theme;
    document.documentElement.dataset.accent = prefs.accent;
    document.documentElement.classList.toggle('motion-disabled', prefs.motion === false);
    const iconSize = Math.max(36, Math.min(64, Number(prefs.iconSize) || 48));
    document.documentElement.style.setProperty('--app-icon-size', `${iconSize}px`);
    syncWallpaper();
    syncShelfPlacement();
    syncSearchVisibility();
    syncLayoutLock();
    syncShortcutVisibility();
    syncMediaControlVisibility();
    if (bridge && typeof bridge.setTheme === 'function') bridge.setTheme(prefs.theme);
  }

  function syncShelfPlacement() {
    const shelf = byId('shelfPanel');
    if (shelf) shelf.classList.toggle('is-left', prefs.shelfEdge === 'left');
  }

  function syncSearchVisibility() {
    const search = byId('appSearch');
    const searchBox = byId('searchBox');
    if (searchBox) searchBox.hidden = prefs.homeSearch === false;
    if (prefs.homeSearch === false && search && search.value) {
      search.value = '';
      filterText = '';
      currentPage = 0;
      if (byId('homeGrid')) renderApps();
    }
  }

  function syncLayoutLock() {
    const button = byId('editLayout');
    if (!button) return;
    button.disabled = prefs.layoutLocked === true;
    button.title = prefs.layoutLocked ? 'Unlock the home layout in BT Settings to arrange apps' : 'Arrange apps on your home pages';
  }

  function syncShortcutVisibility() {
    const bluetoothShortcut = byId('bluetoothShelfShortcut');
    if (bluetoothShortcut) bluetoothShortcut.hidden = prefs.bluetoothShortcut === false;
  }

  function syncMediaControlVisibility() {
    const mediaSection = byId('mediaControlSection');
    const disabledNote = byId('mediaControlDisabled');
    if (mediaSection) mediaSection.hidden = prefs.mediaControls === false;
    if (disabledNote) disabledNote.hidden = prefs.mediaControls !== false;
    if (prefs.mediaControls === false) {
      byId('islandSummary').textContent = 'Media controls off';
      byId('mediaDevice').textContent = 'Disabled in BT Settings';
    }
  }

  function applyHomeWidgets(widgets) {
    const area = byId('homeWidgetArea');
    const stack = byId('homeWidgetStack');
    if (!area || !stack) return;
    const list = Array.isArray(widgets) ? widgets : [];
    if (!bridge || list.length === 0) {
      area.hidden = true;
      stack.style.height = '0px';
      return;
    }
    const totalHeight = list.reduce((total, widget) => total + Math.max(110, Number(widget.minHeight) || 140) + 8, 0);
    stack.style.height = `${Math.min(300, totalHeight)}px`;
    area.hidden = false;
    byId('widgetCountLabel').textContent = `${list.length} HOME WIDGET${list.length === 1 ? '' : 'S'}`;
    window.requestAnimationFrame(updateHomeWidgetBounds);
  }

  function updateHomeWidgetBounds() {
    const stack = byId('homeWidgetStack');
    if (!bridge || !bridge.setHomeWidgetBounds || !stack || byId('homeWidgetArea').hidden) return;
    const bounds = stack.getBoundingClientRect();
    if (bounds.width > 0 && bounds.height > 0) {
      bridge.setHomeWidgetBounds(bounds.left, bounds.top, bounds.width, bounds.height, window.devicePixelRatio || 1);
    }
  }

  function refreshHomeWidgets() {
    if (!bridge || typeof bridge.getHomeWidgets !== 'function') {
      applyHomeWidgets([]);
      return;
    }
    try { applyHomeWidgets(JSON.parse(bridge.getHomeWidgets() || '[]')); }
    catch { applyHomeWidgets([]); }
  }

  function setHomeWidgetsVisible(visible) {
    if (bridge && bridge.setHomeWidgetsVisible) bridge.setHomeWidgetsVisible(Boolean(visible));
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
      if (!Array.isArray(parsed)) return false;
      const nativeApps = parsed.map((item, index) => ({
        id: String(item.component || item.packageName || `native-${index}`),
        component: String(item.component || item.packageName || ''),
        packageName: String(item.packageName || ''),
        label: String(item.label || item.packageName || 'App'),
        category: String(item.category || ''),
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
      return base.sort((a, b) => categoryForApp(a).localeCompare(categoryForApp(b)) || a.label.localeCompare(b.label));
    }
    const order = Array.isArray(prefs.manualOrder) ? prefs.manualOrder : [];
    const positions = new Map(order.map((id, index) => [id, index]));
    return base.sort((a, b) => {
      const aPos = positions.has(a.id) ? positions.get(a.id) : Number.MAX_SAFE_INTEGER;
      const bPos = positions.has(b.id) ? positions.get(b.id) : Number.MAX_SAFE_INTEGER;
      return aPos - bPos || a.label.localeCompare(b.label);
    });
  }

  function categoryForApp(app) {
    const platformCategory = String(app.category || '').toLowerCase();
    if (/game/.test(platformCategory)) return '01-games';
    if (/productivity/.test(platformCategory)) return '06-work';
    if (/audio|video|image|media/.test(platformCategory)) return '03-media';
    if (/social/.test(platformCategory)) return '04-connect';
    if (/news|maps/.test(platformCategory)) return '05-daily';
    return categoryFor(app.label);
  }

  function categoryFor(label) {
    const text = String(label).toLowerCase();
    if (/chess|checkers|board game|puzzle|strategy/.test(text)) return '01-games';
    if (/metallurg|metals?|materials?|engineering|foundry|forge|steel|alloy/.test(text)) return '02-engineering';
    if (/photo|camera|video|music|player|gallery|sound|recorder/.test(text)) return '03-media';
    if (/phone|dial|call|message|contact|bluetooth|social/.test(text)) return '04-connect';
    if (/map|ride|travel|weather|clock|calendar|health|fitness|news/.test(text)) return '05-daily';
    if (/note|file|mail|drive|office|work|download|browser/.test(text)) return '06-work';
    if (/setting|store|system|security/.test(text)) return '07-system';
    return '08-other';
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
    prefs.page = currentPage;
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
    if (app.id === 'bt-player') message = 'Browser preview only. The Android build includes BT Player for audio files you select; its media session connects to BT Island after access is granted.';
    if (app.id === 'bt-dialer') message = 'Browser preview only. Android includes a BT Dialer keypad that hands numbers to the selected system phone app for confirmation.';
    if (app.id === 'phone') message = 'Browser preview only. Android opens the installed Phone app.';
    if (app.id === 'settings') message = 'BT Settings keeps launcher controls together; protected system settings remain under your control.';
    openLaunchPreview(demoTitle, message, app.symbol || initials(app.label), app.bg, app.ink);
  }

  function openLaunchPreview(title, message, symbol, bg, ink) {
    setHomeWidgetsVisible(false);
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
    setHomeWidgetsVisible(!settingsOpen && !shelfOpen);
  }

  function openFolder(folder) {
    setHomeWidgetsVisible(false);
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

  function formatMediaTime(milliseconds) {
    const totalSeconds = Math.floor(Math.max(0, Number(milliseconds) || 0) / 1000);
    return `${Math.floor(totalSeconds / 60)}:${String(totalSeconds % 60).padStart(2, '0')}`;
  }

  function applyMediaStatus(media) {
    const nativeRuntime = Boolean(bridge && typeof bridge.getActiveMedia === 'function');
    if (media && typeof media === 'object') activeMedia = media;
    if (prefs.mediaControls === false || (media && media.enabled === false)) {
      lastMediaWasPlaying = false;
      byId('islandSummary').textContent = 'Media controls off';
      byId('mediaDevice').textContent = 'Disabled in BT Settings';
      return;
    }
    if (media && media.allowed === false) {
      lastMediaWasPlaying = false;
      byId('islandSummary').textContent = 'Enable media access';
      byId('mediaDevice').textContent = 'Permission needed';
      byId('trackTitle').textContent = 'Allow media access';
      byId('trackArtist').textContent = 'Enable BT Home in Android Settings';
      byId('mediaPlay').textContent = '▶';
      return;
    }
    if (media && media.title) {
      const isPlaying = Boolean(media.isPlaying);
      const shouldExpand = prefs.islandExpand && isPlaying && !lastMediaWasPlaying;
      lastMediaWasPlaying = isPlaying;
      byId('trackTitle').textContent = media.title;
      byId('trackArtist').textContent = media.artist || media.packageName || 'Media session';
      byId('islandSummary').textContent = media.title;
      byId('mediaDevice').textContent = isPlaying ? 'Playing' : 'Paused';
      byId('mediaSource').textContent = media.packageName ? media.packageName.split('.').pop().toUpperCase() : 'MEDIA SESSION';
      const duration = Math.max(0, Number(media.duration) || 0);
      const position = Math.max(0, Number(media.position) || 0);
      byId('progressFill').style.width = duration ? `${Math.min(100, (position / duration) * 100)}%` : '0%';
      byId('mediaElapsed').textContent = `${formatMediaTime(position)}${duration ? ` / ${formatMediaTime(duration)}` : ''}`;
      demoPlaying = isPlaying;
      byId('mediaPlay').textContent = demoPlaying ? 'Ⅱ' : '▶';
      if (shouldExpand && !islandOpen) window.setTimeout(() => toggleIsland(true), 0);
      return;
    }
    lastMediaWasPlaying = false;
    if (nativeRuntime) {
      byId('trackTitle').textContent = 'No active media';
      byId('trackArtist').textContent = 'Start a music app to connect';
      byId('islandSummary').textContent = 'No active player';
      byId('mediaDevice').textContent = 'Waiting for playback';
      byId('mediaSource').textContent = 'MEDIA SESSION';
      byId('mediaPlay').textContent = '▶';
      byId('progressFill').style.width = '0%';
      byId('mediaElapsed').textContent = '0:00';
      return;
    }
    byId('trackTitle').textContent = demoPlaying ? 'Night Drive' : 'Music app preview';
    byId('trackArtist').textContent = 'Preview only';
    byId('islandSummary').textContent = demoPlaying ? 'Night Drive · Playing' : 'Preview mode';
    byId('mediaDevice').textContent = demoPlaying ? 'Preview playing' : 'Preview mode';
  }

  function readMediaStatus() {
    if (prefs.mediaControls === false) {
      applyMediaStatus({ enabled: false });
      return;
    }
    if (bridge && typeof bridge.getActiveMedia === 'function') {
      try { applyMediaStatus(JSON.parse(bridge.getActiveMedia() || '{}')); return; } catch { /* preview fallback */ }
    }
    applyMediaStatus(null);
  }

  function openSettings(section = 'home') {
    settingsOpen = true;
    setHomeWidgetsVisible(false);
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
    setHomeWidgetsVisible(!shelfOpen && byId('appLaunchOverlay').hidden);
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
        ${settingRow('App organization', 'Manual, A–Z, category or most-used placement.', `<select class="setting-select" data-pref="autoArrange" aria-label="App organization"><option value="manual">Manual</option><option value="az">A to Z</option><option value="category">By category</option><option value="most-used">Most used</option></select>`)}
        ${settingRow('Grid density', 'Choose four or five columns.', `<select class="setting-select" data-pref="gridColumns" aria-label="Grid density"><option value="4">4 columns</option><option value="5">5 columns</option></select>`)}
        ${settingRow('Lock home layout', 'Prevent accidental moves until you unlock it.', toggleButton('layoutLocked', prefs.layoutLocked, 'Lock home layout'))}
        ${settingRow('Search on home', 'Filter installed apps in place—never opens a drawer.', toggleButton('homeSearch', prefs.homeSearch, 'Search on home'))}
      </div>
      <div class="setting-card"><div class="setting-copy"><b>Home widgets</b><small>Add standard Android widgets to the scrollable home widget slot. Android's widget provider supplies their content and touch actions.</small></div></div>
      <button class="settings-action" type="button" data-action="add-widget">Add Android widget <span>↗</span></button>
      <div class="setting-card"><div class="setting-copy"><b>How auto-arrange behaves</b><small>Manual is the default. A–Z, category and most-used are optional. Dragging switches back to Manual. Chess and engineering apps are grouped by their names when Android has no app-category metadata.</small></div></div>
      <button class="settings-action" type="button" data-action="enable-edit">Arrange apps on home <span>↗</span></button>
      <p class="settings-note">No app drawer is included. Newly installed apps are appended to the home pages without overwriting manual placements.</p>`;

    if (section === 'appearance') return `
      <h3 class="settings-section-title">Appearance</h3>
      <div class="setting-card">
        ${settingRow('Color theme', 'Choose a comfortable BT Home look.', `<select class="setting-select" data-pref="theme" aria-label="Color theme"><option value="light">Light</option><option value="dark">Dark</option></select>`)}
        ${settingRow('Icon size', 'Scale installed-app icons without replacing their artwork.', `<input class="setting-range" type="range" min="36" max="64" step="4" value="${Number(prefs.iconSize) || 48}" data-pref="iconSize" aria-label="App icon size"><span class="setting-value" id="iconSizeValue">${Number(prefs.iconSize) || 48}px</span>`)}
        <div class="setting-row"><div class="setting-copy"><b>Accent color</b><small>Applied to BT Home controls.</small></div><div class="setting-control palette-row"><button class="palette-chip palette-blue" data-accent="blue" type="button" aria-label="Blue accent"></button><button class="palette-chip palette-mint" data-accent="mint" type="button" aria-label="Mint accent"></button><button class="palette-chip palette-violet" data-accent="violet" type="button" aria-label="Violet accent"></button></div></div>
        ${settingRow('Motion', 'Turn launcher transitions on or off.', toggleButton('motion', prefs.motion, 'Motion'))}
      </div>
      <div class="setting-card wallpaper-card">
        <div class="setting-copy"><b>Home wallpaper</b><small>${bridge ? 'Tap a design to preview it and apply it to the Android Home wallpaper. The lock-screen wallpaper is left alone.' : 'Browser preview only. The Android build can apply a selected design to Home without changing the lock screen.'}</small></div>
        <div class="wallpaper-picker" role="group" aria-label="Choose a home wallpaper">
          <button class="wallpaper-option" type="button" data-wallpaper="classic" aria-pressed="false"><span class="wallpaper-preview wallpaper-classic"></span><span class="wallpaper-name">BT Graphite</span></button>
          <button class="wallpaper-option" type="button" data-wallpaper="chessboard" aria-pressed="false"><span class="wallpaper-preview wallpaper-chess"></span><span class="wallpaper-name">Chessboard</span></button>
          <button class="wallpaper-option" type="button" data-wallpaper="metallurgy" aria-pressed="false"><span class="wallpaper-preview wallpaper-metallurgy"></span><span class="wallpaper-name">Liquid steel</span></button>
        </div>
      </div>
      <div class="setting-card"><div class="setting-copy"><b>Scope</b><small>BT Home themes and wallpapers do not override protected HyperOS controls. App icons come from Android at high resolution.</small></div></div>`;

    if (section === 'island') return `
      <h3 class="settings-section-title">BT Island</h3>
      <div class="setting-card">
        ${settingRow('Show BT Island', 'Keep the compact pill on the home screen.', toggleButton('islandEnabled', prefs.islandEnabled, 'Show BT Island'))}
        ${settingRow('Media controls', 'Use Android media sessions when allowed.', toggleButton('mediaControls', prefs.mediaControls, 'Media controls'))}
        ${settingRow('Expand on activity', 'Expand when playback starts (native integration).', toggleButton('islandExpand', prefs.islandExpand, 'Expand on activity'))}
      </div>
      <button class="settings-action" type="button" data-system="notification-access">Allow media & notification access <span>↗</span></button>
      <p class="settings-note">Access is optional and required to read media-session details. BT Player only opens audio files you explicitly select with Android's file picker.</p>`;

    if (section === 'shelf') return `
      <h3 class="settings-section-title">BT Shelf</h3>
      <div class="setting-card">
        ${settingRow('Enable BT Shelf', 'Quick shortcuts from the home screen.', toggleButton('shelfEnabled', prefs.shelfEnabled, 'Enable BT Shelf'))}
        ${settingRow('Edge handle', 'Tap the handle to open the in-launcher shelf.', `<select class="setting-select" data-pref="shelfEdge" aria-label="Shelf edge"><option value="right">Right edge</option><option value="left">Left edge</option></select>`)}
        ${settingRow('Show device shortcut', 'Open Android Bluetooth settings.', toggleButton('bluetoothShortcut', prefs.bluetoothShortcut, 'Show device shortcut'))}
      </div>
      <p class="settings-note">BT Shelf works inside BT Home. Drawing over other apps would require special overlay access and may conflict with system Back gestures.</p>`;

    if (section === 'care') return `
      <h3 class="settings-section-title">BT Care</h3>
      <div class="setting-card">
        ${settingRow('Battery alert', bridge ? 'Monitor your chosen threshold with a visible Android foreground service.' : 'Preview only. Android requires notification permission and may restrict background service delivery.', toggleButton('batteryAlerts', prefs.batteryAlerts, 'Battery alert'))}
        <div class="setting-row"><div class="setting-copy"><b>Alert at</b><small>Choose a low-battery reminder point.</small></div><div class="setting-control"><input class="setting-range" type="range" min="5" max="50" step="5" value="${Number(prefs.batteryThreshold) || 20}" data-pref="batteryThreshold" aria-label="Battery alert percentage"><span class="setting-value" id="thresholdValue">${Number(prefs.batteryThreshold) || 20}%</span></div></div>
        ${settingRow('Weather suggestions', 'Use a chosen city; suggestions only.', toggleButton('weatherSuggestions', prefs.weatherSuggestions, 'Weather suggestions'))}
        <div class="setting-row"><div class="setting-copy"><b>Weather city</b><small>Optional; no GPS. City is sent only when you request a forecast.</small></div><div class="setting-control"><input class="setting-input" type="text" maxlength="40" placeholder="Enter city" value="${escapeHtml(prefs.weatherCity || '')}" data-pref="weatherCity" aria-label="Weather city"></div></div>
      </div>
      <button class="settings-action" type="button" data-action="fetch-weather">Get forecast for this city <span>↗</span></button>
      <p class="settings-note">Forecast source: Open-Meteo. No device location is requested.</p>
      <button class="settings-action" type="button" data-action="battery-permission">Enable Android battery notifications <span>↗</span></button>
      <button class="settings-action" type="button" data-system="battery-sound">Choose battery alert sound <span>↗</span></button>
      <button class="settings-action" type="button" data-system="battery">Open battery settings <span>↗</span></button>
      <button class="settings-action" type="button" data-system="app-info">Allow BT Home background activity <span>↗</span></button>
      <p class="settings-note">HyperOS may need Autostart or unrestricted battery access for background alerts. Its battery manager can still stop third-party services.</p>
      <div class="setting-card"><div class="setting-copy"><b>Safe system care</b><small>Android manages memory and protected thermal limits. BT Care reports public status and links to settings; it won't kill other apps or claim to clear their caches.</small></div></div>
      <div class="setting-card care-suggestion" id="careSuggestionCard" hidden><div class="setting-copy"><b id="careSuggestionTitle">BT Care suggestion</b><small id="careSuggestionText">No action recommended.</small></div></div>`;

    if (section === 'integrations') return `
      <h3 class="settings-section-title">BT app integrations</h3>
      <div class="setting-card">
        <div class="setting-row"><div class="setting-copy"><b>BT Player</b><small>Plays audio files you choose and publishes standard Android media-session controls for BT Island.</small></div><span class="care-status"><i></i><span id="playerIntegrationState">${bridge ? 'Built in' : 'Preview'}</span></span></div>
        <div class="setting-row"><div class="setting-copy"><b>BT Dialer</b><small>Private keypad; asks Android's selected phone app to review and confirm calls. It does not silently place calls or replace the system in-call screen.</small></div><button class="mini-action" type="button" data-system="default-apps">Default apps</button></div>
        <div class="setting-row"><div class="setting-copy"><b>Future BT apps</b><small>Use explicit links and limited permissions.</small></div><span class="integration-mark">API</span></div>
      </div>
      <button class="settings-action" type="button" data-action="media-access">Check media access <span>↗</span></button>
      <p class="settings-note">BT Home does not collect contacts or call logs. Only Android media-session metadata and playback controls are used after the user grants access.</p>`;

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
    const nav = byId('settingsNav');
    nav.innerHTML = settingSections.map((item) => `<button type="button" data-settings-section="${item.id}" aria-current="${item.id === activeSettings ? 'page' : 'false'}">${item.label}</button>`).join('');
    nav.scrollLeft = 0;
    const activeTab = nav.querySelector(`[data-settings-section="${activeSettings}"]`);
    if (activeTab) {
      const navBounds = nav.getBoundingClientRect();
      const tabBounds = activeTab.getBoundingClientRect();
      const tabLeft = tabBounds.left - navBounds.left + nav.scrollLeft;
      nav.scrollLeft = Math.max(0, tabLeft - (nav.clientWidth - activeTab.offsetWidth) / 2);
    }
    byId('settingsContent').innerHTML = settingsPageMarkup(activeSettings);
    byId('settingsContent').closest('.settings-body').scrollTop = 0;
    syncSettingsControls();
    bindSettingsEvents();
    renderCareSuggestion();
  }

  function syncSettingsControls() {
    document.querySelectorAll('[data-pref]').forEach((control) => {
      const key = control.dataset.pref;
      if (key in prefs) control.value = String(prefs[key]);
    });
    document.querySelectorAll('[data-toggle]').forEach((control) => {
      const key = control.dataset.toggle;
      control.setAttribute('aria-checked', prefs[key] ? 'true' : 'false');
    });
    document.querySelectorAll('[data-wallpaper]').forEach((button) => {
      button.setAttribute('aria-pressed', button.dataset.wallpaper === prefs.wallpaper ? 'true' : 'false');
    });
    document.querySelectorAll('[data-accent]').forEach((button) => button.setAttribute('aria-pressed', button.dataset.accent === prefs.accent ? 'true' : 'false'));
    const threshold = byId('thresholdValue');
    if (threshold) threshold.textContent = `${Number(prefs.batteryThreshold) || 20}%`;
    const iconSize = byId('iconSizeValue');
    if (iconSize) iconSize.textContent = `${Number(prefs.iconSize) || 48}px`;
  }

  function applyWallpaperSelection(id) {
    const wallpaper = wallpaperFor(id);
    prefs.wallpaper = wallpaper.id;
    savePrefs();
    syncWallpaper();
    syncSettingsControls();
    if (!bridge || typeof bridge.setWallpaper !== 'function') {
      showToast(`${wallpaper.label} preview selected`);
      return;
    }
    let applied = false;
    try { applied = bridge.setWallpaper(wallpaper.id); } catch { applied = false; }
    if (applied) showToast(`${wallpaper.label} set as Android Home wallpaper`);
    else showToast('BT Home preview updated; Android could not change the system wallpaper');
  }

  function bindSettingsEvents() {
    byId('settingsNav').querySelectorAll('[data-settings-section]').forEach((button) => {
      button.addEventListener('click', () => renderSettings(button.dataset.settingsSection));
    });
    byId('settingsContent').querySelectorAll('[data-pref]').forEach((control) => {
      const update = () => {
        const key = control.dataset.pref;
        if (['batteryThreshold', 'gridColumns', 'iconSize'].includes(key)) prefs[key] = Number(control.value);
        else if (key === 'weatherCity') prefs[key] = control.value.trim();
        else prefs[key] = control.value;
        savePrefs();
        if (key === 'theme' || key === 'iconSize') syncRootTheme();
        if (key === 'shelfEdge') syncShelfPlacement();
        if (key === 'homeSearch') syncSearchVisibility();
        if (key === 'batteryThreshold') {
          const value = byId('thresholdValue');
          if (value) value.textContent = `${prefs.batteryThreshold}%`;
          if (bridge && bridge.setBatteryThreshold) bridge.setBatteryThreshold(String(prefs.batteryThreshold));
          updateDeviceStatus({ battery: Number(byId('batteryPercent').textContent.replace('%', '')) || 76, thermal: byId('thermalLabel').textContent });
        }
        if (key === 'iconSize') {
          const value = byId('iconSizeValue');
          if (value) value.textContent = `${prefs.iconSize}px`;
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
        if (key in prefs) prefs[key] = next;
        savePrefs();
        if (key === 'batteryAlerts' && bridge && bridge.setBatteryAlerts) bridge.setBatteryAlerts(next);
        if (key === 'mediaControls') {
          syncMediaControlVisibility();
          if (bridge && bridge.setMediaControlsEnabled) bridge.setMediaControlsEnabled(next);
          if (next) readMediaStatus();
        }
        if (key === 'islandEnabled') byId('islandToggle').hidden = !next;
        if (key === 'shelfEnabled') byId('shelfToggle').hidden = !next;
        if (key === 'bluetoothShortcut') syncShortcutVisibility();
        if (key === 'homeSearch') syncSearchVisibility();
        if (key === 'motion') syncRootTheme();
        if (key === 'layoutLocked') {
          if (next && editMode) setEditMode(false);
          syncLayoutLock();
        }
        if (key === 'weatherSuggestions') updateWeatherCard();
        if (key === 'smartSuggestions') renderCareSuggestion();
        showToast(next ? 'Setting enabled' : 'Setting turned off');
      });
    });
    byId('settingsContent').querySelectorAll('[data-wallpaper]').forEach((button) => {
      button.addEventListener('click', () => applyWallpaperSelection(button.dataset.wallpaper));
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
    if (action === 'add-widget') {
      if (bridge && bridge.addHomeWidget) bridge.addHomeWidget();
      else showToast('Android home widgets are available in the installed launcher build.');
      return;
    }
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
    return ({ display: 'Display', battery: 'Battery', bluetooth: 'Bluetooth', accessibility: 'Accessibility', 'default-apps': 'Default apps', 'notification-access': 'Notification access', 'app-info': 'BT Home app info' })[type] || 'Settings';
  }

  function setEditMode(enabled) {
    if (enabled && prefs.layoutLocked) {
      showToast('Unlock the home layout in BT Settings before arranging apps');
      return;
    }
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
    setHomeWidgetsVisible(!shelfOpen && !settingsOpen && byId('appLaunchOverlay').hidden);
  }

  function mediaAction(action) {
    if (prefs.mediaControls === false) { showToast('Turn on Media controls in BT Settings first'); return; }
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
      byId('trackArtist').textContent = 'Browser preview';
      byId('progressFill').style.width = '0%';
    }
    if (action === 'previous') {
      byId('trackTitle').textContent = 'Night Drive';
      byId('trackArtist').textContent = 'Browser preview';
      byId('progressFill').style.width = '0%';
    }
    if (action !== 'play-pause') demoPlaying = true;
    byId('mediaPlay').textContent = demoPlaying ? 'Ⅱ' : '▶';
    byId('islandSummary').textContent = demoPlaying ? `${byId('trackTitle').textContent} · Playing` : 'Preview mode';
    byId('mediaDevice').textContent = demoPlaying ? 'Preview playing' : 'Preview mode';
    if (bridge) showToast('Media control sent to the active session');
  }

  function openActivePlayer() {
    if (bridge && typeof bridge.openActiveMediaApp === 'function') {
      bridge.openActiveMediaApp();
      return;
    }
    openShortcut('bt-player');
  }

  function openShortcut(id) {
    const normalize = (value) => String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const normalizedId = normalize(id);
    const match = apps.find((app) => app.id === id
      || normalize(app.label) === normalizedId
      || ((normalizedId === 'btplayer' || normalizedId === 'player') && /player|music/.test(normalize(app.label)))
      || ((normalizedId === 'btdialer' || normalizedId === 'dialer') && /dialer|phone/.test(normalize(app.label))));
    if (match) { launchApp(match); return; }
    if ((normalizedId === 'btplayer' || normalizedId === 'player') && bridge && bridge.openMusicApp) { bridge.openMusicApp(); return; }
    if ((normalizedId === 'btdialer' || normalizedId === 'dialer' || normalizedId === 'phone') && bridge && bridge.openDialer) { bridge.openDialer(); return; }
    if (id === 'bluetooth') { openNativeSettings('bluetooth'); return; }
    if (id === 'care') { openSettings('care'); return; }
    if (id === 'shelf') { toggleShelf(true); return; }
    if (id === 'settings') { openSettings(); return; }
    const missingMessage = ['dialer', 'phone', 'bt-dialer'].includes(id) ? 'No compatible phone app found' : ['player', 'bt-player'].includes(id) ? 'No compatible music app found' : 'Shortcut not available';
    showToast(missingMessage);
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
    if (bridge && bridge.setWallpaper) bridge.setWallpaper(prefs.wallpaper);
    if (bridge && bridge.setMediaControlsEnabled) bridge.setMediaControlsEnabled(prefs.mediaControls);
    if (bridge && bridge.setBatteryThreshold) bridge.setBatteryThreshold(String(prefs.batteryThreshold));
    if (bridge && bridge.setBatteryAlerts) bridge.setBatteryAlerts(prefs.batteryAlerts);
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
    byId('openPlayer').addEventListener('click', openActivePlayer);
    byId('shelfToggle').addEventListener('click', () => toggleShelf());
    byId('closeShelf').addEventListener('click', () => toggleShelf(false));
    byId('railSettings').addEventListener('click', () => openSettings());
    byId('trySettings').addEventListener('click', () => { byId('deviceScreen').scrollIntoView({ behavior: 'smooth', block: 'center' }); openSettings('home'); });
    byId('tryArrange').addEventListener('click', () => { byId('deviceScreen').scrollIntoView({ behavior: 'smooth', block: 'center' }); setEditMode(true); });
    byId('editLayout').addEventListener('click', () => setEditMode(!editMode));
    byId('addHomeWidget').addEventListener('click', () => {
      if (bridge && bridge.addHomeWidget) bridge.addHomeWidget();
      else showToast('Android home widgets are available in the installed launcher build.');
    });
    window.addEventListener('resize', () => window.requestAnimationFrame(updateHomeWidgetBounds));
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
    refreshHomeWidgets();
    setHomeWidgetsVisible(true);
    updateClock();
    window.setInterval(updateClock, 15000);
    readDeviceStatus();
    window.setInterval(readDeviceStatus, 30000);
    readMediaStatus();
    updateWeatherCard();
    byId('islandToggle').hidden = !prefs.islandEnabled;
    byId('shelfToggle').hidden = !prefs.shelfEnabled;
    syncMediaControlVisibility();
    syncShortcutVisibility();
    syncLayoutLock();
    syncSearchVisibility();
    if (bridge && bridge.setMediaControlsEnabled) bridge.setMediaControlsEnabled(Boolean(prefs.mediaControls));
    if (bridge) {
      if (bridge.setBatteryThreshold) bridge.setBatteryThreshold(String(prefs.batteryThreshold));
      if (bridge.setBatteryAlerts) bridge.setBatteryAlerts(Boolean(prefs.batteryAlerts));
    }
  }

  window.btNativeState = updateDeviceStatus;
  window.btMediaState = applyMediaStatus;
  window.btWeatherState = applyWeatherStatus;
  window.btWidgetsChanged = applyHomeWidgets;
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
