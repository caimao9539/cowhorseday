const {
  app,
  BrowserWindow,
  Tray,
  Menu,
  ipcMain,
  globalShortcut,
  dialog,
  nativeImage,
  Notification,
  shell,
  screen,
} = require('electron');
const path = require('path');
const fs = require('fs');
const { ConfigStore } = require('./configStore');
const { PluginManager } = require('./pluginManager');
const { calculateSalarySnapshot } = require('../shared/salaryEngine');
const { checkForUpdates, applyGitUpdate } = require('./updater');

let widgetWindow = null;
let anchorWindow = null;
let webOverlayWindow = null;
let settingsWindow = null;
let tray = null;
let configStore = null;
let pluginManager = null;
let tickTimer = null;
let latestSnapshot = null;
let lastMinuteKey = null;
let lastEarningState = null;

// 牵牛绳滑出/缩回状态
const WIDGET_W = 380;
const WIDGET_H = 260;
const ANCHOR_W = 156;
const ANCHOR_H = 44;
let isWidgetExpanded = false;
let isWidgetHovered = false;
let slideAnimTimer = null;
let retractTimer = null;

/**
 * 生成 16x16 金币样式的托盘图标（BGRA 像素格式，避免外部图标文件缺失）
 */
function createTrayIcon() {
  const size = 16;
  const buf = Buffer.alloc(size * size * 4);
  const cx = 7.5;
  const cy = 7.5;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const dist = Math.hypot(x - cx, y - cy);
      if (dist <= 7.2) {
        const isBorder = dist > 5.5;
        const isInnerMark = Math.abs(x - 7.5) < 1.2 && y >= 4 && y <= 11;
        if (isBorder) {
          // 深金色边框 (BGRA)
          buf[idx] = 20;
          buf[idx + 1] = 140;
          buf[idx + 2] = 215;
          buf[idx + 3] = 255;
        } else if (isInnerMark) {
          // 高光内纹
          buf[idx] = 180;
          buf[idx + 1] = 245;
          buf[idx + 2] = 255;
          buf[idx + 3] = 255;
        } else {
          // 亮金色填充
          buf[idx] = 45;
          buf[idx + 1] = 200;
          buf[idx + 2] = 255;
          buf[idx + 3] = 255;
        }
      } else {
        buf[idx + 3] = 0;
      }
    }
  }
  return nativeImage.createFromBitmap(buf, { width: size, height: size });
}

function sendToWidget(channel, payload) {
  if (widgetWindow && !widgetWindow.isDestroyed()) {
    widgetWindow.webContents.send(channel, payload);
  }
}

function sendToAllWindows(channel, payload) {
  sendToWidget(channel, payload);
  if (anchorWindow && !anchorWindow.isDestroyed()) {
    anchorWindow.webContents.send(channel, payload);
  }
  if (settingsWindow && !settingsWindow.isDestroyed()) {
    settingsWindow.webContents.send(channel, payload);
  }
}

function getAnchorCenter() {
  if (anchorWindow && !anchorWindow.isDestroyed()) {
    const [ax, ay] = anchorWindow.getPosition();
    return { x: ax + 22, y: ay + ANCHOR_H / 2 };
  }
  const primaryDisplay = screen.getPrimaryDisplay();
  const { x: wx, y: wy, width: workW } = primaryDisplay.workArea;
  return { x: wx + workW - 90, y: wy + 80 };
}

function getScreenCenterTarget() {
  const primaryDisplay = screen.getPrimaryDisplay();
  const { x: wx, y: wy, width: workW, height: workH } = primaryDisplay.workArea;
  return {
    x: wx + Math.round((workW - WIDGET_W) / 2),
    y: wy + Math.round((workH - WIDGET_H) / 2),
  };
}

function sendWebLineUpdate(visible, swingOffset = 0) {
  if (!webOverlayWindow || webOverlayWindow.isDestroyed()) return;
  if (!visible || !widgetWindow || widgetWindow.isDestroyed()) {
    webOverlayWindow.webContents.send('web-overlay:update', { visible: false });
    return;
  }
  const from = getAnchorCenter();
  const [wx, wy] = widgetWindow.getPosition();
  const to = { x: wx + WIDGET_W / 2, y: wy + 8 };
  webOverlayWindow.webContents.send('web-overlay:update', {
    visible: true,
    from,
    to,
    swingOffset,
  });
}

function createAnchorWindow() {
  const cfg = configStore.getConfig();
  const primaryDisplay = screen.getPrimaryDisplay();
  const { x: wx, y: wy, width: workW } = primaryDisplay.workArea;
  const defaultX = wx + workW - ANCHOR_W - 18;
  const defaultY = wy + 100;

  const x = Number.isFinite(cfg.anchorBounds?.x) ? cfg.anchorBounds.x : defaultX;
  const y = Number.isFinite(cfg.anchorBounds?.y) ? cfg.anchorBounds.y : defaultY;

  anchorWindow = new BrowserWindow({
    width: ANCHOR_W,
    height: ANCHOR_H,
    x,
    y,
    transparent: true,
    frame: false,
    resizable: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    hasShadow: false,
    show: Boolean(cfg.enableSpiderHide),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  anchorWindow.loadFile(path.join(__dirname, '../renderer/anchor/index.html'));

  let moveTimeout = null;
  anchorWindow.on('moved', () => {
    if (isWidgetExpanded) sendWebLineUpdate(true);
    clearTimeout(moveTimeout);
    moveTimeout = setTimeout(() => {
      if (!anchorWindow || anchorWindow.isDestroyed()) return;
      const [nx, ny] = anchorWindow.getPosition();
      configStore.updateConfig({ anchorBounds: { x: nx, y: ny } });
    }, 250);
  });

  anchorWindow.on('closed', () => {
    anchorWindow = null;
  });
}

function createWebOverlayWindow() {
  const primaryDisplay = screen.getPrimaryDisplay();
  const { x, y, width, height } = primaryDisplay.workArea;

  webOverlayWindow = new BrowserWindow({
    x,
    y,
    width,
    height,
    transparent: true,
    frame: false,
    resizable: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    focusable: false,
    hasShadow: false,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  webOverlayWindow.setIgnoreMouseEvents(true, { forward: true });
  webOverlayWindow.loadFile(path.join(__dirname, '../renderer/web-overlay/index.html'));

  webOverlayWindow.on('closed', () => {
    webOverlayWindow = null;
  });
}

function createWidgetWindow() {
  const cfg = configStore.getConfig();
  const primaryDisplay = screen.getPrimaryDisplay();
  const { width: workW, height: workH } = primaryDisplay.workAreaSize;

  const defaultX = workW - WIDGET_W - 28;
  const defaultY = workH - WIDGET_H - 28;

  const x = Number.isFinite(cfg.widgetBounds?.x) ? cfg.widgetBounds.x : defaultX;
  const y = Number.isFinite(cfg.widgetBounds?.y) ? cfg.widgetBounds.y : defaultY;

  widgetWindow = new BrowserWindow({
    width: WIDGET_W,
    height: WIDGET_H,
    x,
    y,
    transparent: true,
    frame: false,
    resizable: false,
    alwaysOnTop: Boolean(cfg.alwaysOnTop),
    skipTaskbar: true,
    hasShadow: false,
    show: !cfg.enableSpiderHide,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  widgetWindow.loadFile(path.join(__dirname, '../renderer/widget/index.html'));

  let moveTimeout = null;
  widgetWindow.on('moved', () => {
    if (isWidgetExpanded && configStore.getConfig().enableSpiderHide) {
      sendWebLineUpdate(true);
    }
    clearTimeout(moveTimeout);
    moveTimeout = setTimeout(() => {
      if (!widgetWindow || widgetWindow.isDestroyed()) return;
      if (!configStore.getConfig().enableSpiderHide) {
        const [nx, ny] = widgetWindow.getPosition();
        configStore.updateConfig({ widgetBounds: { x: nx, y: ny } });
      }
    }, 300);
  });

  widgetWindow.on('closed', () => {
    widgetWindow = null;
  });
}

function easeSlideProgress(t, mode) {
  if (mode === 'spring') {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  }
  if (mode === 'swing') {
    return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  }
  // linear / smooth easeOutCubic
  return 1 - Math.pow(1 - t, 3);
}

function animateWidgetSlide(expanding) {
  if (!widgetWindow || widgetWindow.isDestroyed()) return;
  clearInterval(slideAnimTimer);
  clearTimeout(retractTimer);

  const cfg = configStore.getConfig();
  const mode = cfg.slideMode || 'spring';
  const anchorCenter = getAnchorCenter();
  const anchorStart = {
    x: Math.round(anchorCenter.x - WIDGET_W / 2),
    y: Math.round(anchorCenter.y - 12),
  };
  const screenCenter = getScreenCenterTarget();

  const [curX, curY] = widgetWindow.getPosition();
  const from = expanding ? anchorStart : { x: curX, y: curY };
  const to = expanding ? screenCenter : anchorStart;

  if (expanding) {
    isWidgetExpanded = true;
    widgetWindow.setPosition(from.x, from.y);
    if (webOverlayWindow && !webOverlayWindow.isDestroyed()) {
      webOverlayWindow.showInactive();
    }
    widgetWindow.show();
    widgetWindow.focus();
  }

  const duration = mode === 'instant' ? 70 : mode === 'spring' ? 480 : 380;
  const startTime = Date.now();

  slideAnimTimer = setInterval(() => {
    if (!widgetWindow || widgetWindow.isDestroyed()) {
      clearInterval(slideAnimTimer);
      return;
    }

    const elapsed = Date.now() - startTime;
    const rawT = Math.min(1, elapsed / duration);
    const eased = easeSlideProgress(rawT, mode);

    let nx = from.x + (to.x - from.x) * eased;
    let ny = from.y + (to.y - from.y) * eased;
    let swingOffset = 0;

    if (mode === 'swing') {
      const arc = Math.sin(rawT * Math.PI) * 85;
      ny += arc;
      swingOffset = Math.sin(rawT * Math.PI) * 28;
    }

    widgetWindow.setPosition(Math.round(nx), Math.round(ny));
    sendWebLineUpdate(true, swingOffset);

    if (rawT >= 1) {
      clearInterval(slideAnimTimer);
      slideAnimTimer = null;
      if (!expanding) {
        isWidgetExpanded = false;
        widgetWindow.hide();
        sendWebLineUpdate(false);
        if (webOverlayWindow && !webOverlayWindow.isDestroyed()) {
          webOverlayWindow.hide();
        }
      } else {
        sendWebLineUpdate(true, 0);
        scheduleAutoRetractIfNeeded();
      }
      updateTrayMenu();
    }
  }, 16);
}

function scheduleAutoRetractIfNeeded() {
  clearTimeout(retractTimer);
  const cfg = configStore.getConfig();
  if (!cfg.enableSpiderHide || !cfg.autoRetract || !isWidgetExpanded) return;
  // 如果设置窗口开着，不自动缩回以免打扰
  if (settingsWindow && !settingsWindow.isDestroyed()) return;

  const delay = Math.max(3000, Number(cfg.retractDelayMs) || 15000);
  retractTimer = setTimeout(() => {
    if (isWidgetExpanded && configStore.getConfig().enableSpiderHide) {
      animateWidgetSlide(false);
    }
  }, delay);
}

function openSettingsWindow() {
  if (settingsWindow && !settingsWindow.isDestroyed()) {
    settingsWindow.focus();
    return;
  }

  settingsWindow = new BrowserWindow({
    width: 680,
    height: 640,
    minWidth: 560,
    minHeight: 520,
    title: '牛马一天 - 设置与插件扩展',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  settingsWindow.loadFile(path.join(__dirname, '../renderer/settings/index.html'));
  settingsWindow.on('closed', () => {
    settingsWindow = null;
  });
}

function toggleWidgetVisibility() {
  if (!widgetWindow || widgetWindow.isDestroyed()) {
    createWidgetWindow();
    return;
  }
  const cfg = configStore.getConfig();
  if (cfg.enableSpiderHide) {
    animateWidgetSlide(!isWidgetExpanded);
    return;
  }
  if (widgetWindow.isVisible()) {
    widgetWindow.hide();
  } else {
    widgetWindow.show();
    widgetWindow.focus();
  }
  updateTrayMenu();
}

function registerBossKey() {
  globalShortcut.unregisterAll();
  const cfg = configStore.getConfig();
  const shortcut = cfg.bossKey || 'CommandOrControl+Shift+H';
  try {
    globalShortcut.register(shortcut, () => {
      toggleWidgetVisibility();
    });
  } catch (err) {
    console.error('[BossKey] 注册快捷键失败:', shortcut, err);
  }
}

function updateTrayMenu() {
  if (!tray) return;
  const cfg = configStore.getConfig();
  const runtime = configStore.getRuntime();
  const isVisible = widgetWindow && !widgetWindow.isDestroyed() && widgetWindow.isVisible();

  const contextMenu = Menu.buildFromTemplate([
    {
      label: isVisible ? '隐藏挂件 (老板键)' : '显示挂件 (老板键)',
      click: () => toggleWidgetVisibility(),
    },
    {
      label: cfg.muted ? '取消静音 🔊' : '一键静音 🔇',
      click: () => {
        const updated = configStore.updateConfig({ muted: !cfg.muted });
        sendToAllWindows('config:updated', updated);
        updateTrayMenu();
      },
    },
    {
      label: runtime.overtimeMode ? '关闭加班模式' : '开启加班模式 🔥',
      click: () => toggleOvertimeMode(),
    },
    { type: 'separator' },
    {
      label: '打开设置与插件...',
      click: () => openSettingsWindow(),
    },
    {
      label: '重载所有插件',
      click: () => {
        pluginManager.reload();
        sendToWidget('widget:show-toast', '插件已重新加载');
      },
    },
    {
      label: `检查更新 (v${app.getVersion()})`,
      click: async () => {
        const res = await checkForUpdates(app.getVersion());
        if (!res.ok) {
          sendToWidget('widget:show-toast', `检查更新失败: ${res.error}`);
          return;
        }
        if (res.hasUpdate) {
          openSettingsWindow();
          sendToWidget('widget:show-toast', `🎉 发现新版本 v${res.latestVersion}，可在设置中更新！`);
        } else {
          sendToWidget('widget:show-toast', `当前已是最新版本 v${res.currentVersion}`);
        }
      },
    },
    { type: 'separator' },
    {
      label: '退出牛马一天',
      click: () => app.quit(),
    },
  ]);

  tray.setContextMenu(contextMenu);
}

function toggleOvertimeMode() {
  const runtime = configStore.getRuntime();
  runtime.overtimeMode = !runtime.overtimeMode;
  configStore.saveRuntime();
  const snap = computeAndBroadcastTick(false);
  pluginManager.emit('onOvertimeToggle', {
    overtimeMode: runtime.overtimeMode,
    snapshot: snap,
  });
  updateTrayMenu();
  return snap;
}

function computeAndBroadcastTick(advanceSecond = true) {
  const now = new Date();
  configStore.ensureDateRollover(now);

  const cfg = configStore.getConfig();
  const runtime = configStore.getRuntime();

  // 先预判是否在正常工作时段外开启了加班模式
  const preSnap = calculateSalarySnapshot(cfg, now, runtime);
  if (advanceSecond && runtime.overtimeMode && !preSnap.inWorkWindow) {
    runtime.overtimeSeconds += 1;
    // 每 15 秒持久化一次，减少磁盘 IO
    if (runtime.overtimeSeconds % 15 === 0) {
      configStore.saveRuntime();
    }
  }

  const snap = calculateSalarySnapshot(cfg, now, runtime);
  latestSnapshot = snap;

  // 上下班状态变化钩子
  if (lastEarningState !== null && lastEarningState !== snap.isEarning) {
    pluginManager.emit(snap.isEarning ? 'onWorkStart' : 'onWorkEnd', snap);
  }
  lastEarningState = snap.isEarning;

  // 推送给挂件和迷你牛牛锚点刷新显示
  sendToWidget('salary:snapshot', snap);
  if (anchorWindow && !anchorWindow.isDestroyed()) {
    anchorWindow.webContents.send('salary:snapshot', snap);
  }
  pluginManager.emit('onSecondTick', snap);

  // 每分钟整点（第 0 秒）触发抛金币动画与玻璃杯音效
  const currentMinKey = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}-${now.getHours()}-${now.getMinutes()}`;
  if (advanceSecond && snap.isEarning && now.getSeconds() === 0 && lastMinuteKey !== currentMinKey) {
    lastMinuteKey = currentMinKey;
    sendToWidget('widget:trigger-animation', {
      count: 1,
      label: `+¥${snap.perMinute.toFixed(2)}`,
      isMilestone: false,
    });
    sendToWidget('widget:play-sound', 'minute');
    pluginManager.emit('onMinuteTick', snap);
  }

  // 检测今日满百 & 本月满千里程碑
  const dailyStep = Math.max(1, Number(cfg.dailyMilestoneStep) || 100);
  const monthlyStep = Math.max(1, Number(cfg.monthlyMilestoneStep) || 1000);

  const currentDailyLevel = Math.floor(snap.todayEarned / dailyStep);
  if (currentDailyLevel > runtime.lastDailyMilestone && currentDailyLevel > 0) {
    runtime.lastDailyMilestone = currentDailyLevel;
    configStore.saveRuntime();
    const milestoneVal = currentDailyLevel * dailyStep;
    sendToWidget('widget:trigger-animation', {
      count: 12,
      label: `今日突破 ¥${milestoneVal}!`,
      isMilestone: true,
    });
    sendToWidget('widget:play-sound', 'milestone');
    pluginManager.emit('onMilestone', {
      type: 'daily',
      value: milestoneVal,
      step: dailyStep,
      snapshot: snap,
    });
  }

  const currentMonthlyLevel = Math.floor(snap.monthEarned / monthlyStep);
  if (currentMonthlyLevel > runtime.lastMonthlyMilestone && currentMonthlyLevel > 0) {
    runtime.lastMonthlyMilestone = currentMonthlyLevel;
    configStore.saveRuntime();
    const milestoneVal = currentMonthlyLevel * monthlyStep;
    sendToWidget('widget:trigger-animation', {
      count: 18,
      label: `本月突破 ¥${milestoneVal}!`,
      isMilestone: true,
    });
    sendToWidget('widget:play-sound', 'milestone');
    pluginManager.emit('onMilestone', {
      type: 'monthly',
      value: milestoneVal,
      step: monthlyStep,
      snapshot: snap,
    });
  }

  return snap;
}

function setupIPC() {
  ipcMain.handle('app:get-initial-state', () => ({
    config: configStore.getConfig(),
    snapshot: latestSnapshot || computeAndBroadcastTick(false),
  }));

  ipcMain.handle('config:update', (_, partial) => {
    const prev = configStore.getConfig();
    const updated = configStore.updateConfig(partial);

    if (widgetWindow && !widgetWindow.isDestroyed() && prev.alwaysOnTop !== updated.alwaysOnTop) {
      widgetWindow.setAlwaysOnTop(Boolean(updated.alwaysOnTop));
    }
    if (prev.bossKey !== updated.bossKey) {
      registerBossKey();
    }
    if (prev.enableSpiderHide !== updated.enableSpiderHide) {
      if (updated.enableSpiderHide) {
        if (anchorWindow && !anchorWindow.isDestroyed()) anchorWindow.showInactive();
        isWidgetExpanded = false;
        if (widgetWindow && !widgetWindow.isDestroyed()) widgetWindow.hide();
        sendWebLineUpdate(false);
        if (webOverlayWindow && !webOverlayWindow.isDestroyed()) webOverlayWindow.hide();
      } else {
        clearTimeout(retractTimer);
        clearInterval(slideAnimTimer);
        if (anchorWindow && !anchorWindow.isDestroyed()) anchorWindow.hide();
        sendWebLineUpdate(false);
        if (webOverlayWindow && !webOverlayWindow.isDestroyed()) webOverlayWindow.hide();
        if (widgetWindow && !widgetWindow.isDestroyed()) widgetWindow.show();
      }
    }

    sendToAllWindows('config:updated', updated);
    computeAndBroadcastTick(false);
    updateTrayMenu();
    pluginManager.emit('onConfigChange', updated);
    return updated;
  });

  ipcMain.handle('widget:toggle-mute', () => {
    const cfg = configStore.getConfig();
    const updated = configStore.updateConfig({ muted: !cfg.muted });
    sendToAllWindows('config:updated', updated);
    updateTrayMenu();
    return updated;
  });

  ipcMain.handle('widget:toggle-overtime', () => toggleOvertimeMode());
  ipcMain.handle('app:open-settings', () => openSettingsWindow());
  ipcMain.handle('widget:hide', () => toggleWidgetVisibility());

  ipcMain.handle('widget:test-animation', (_, type) => {
    const isMilestone = type === 'milestone';
    sendToWidget('widget:trigger-animation', {
      count: isMilestone ? 12 : 1,
      label: isMilestone ? '突破 ¥100!' : `+¥${(latestSnapshot?.perMinute || 1.44).toFixed(2)}`,
      isMilestone,
    });
    sendToWidget('widget:play-sound', isMilestone ? 'milestone' : 'minute');
  });

  ipcMain.on('anchor:hover-expand', () => {
    if (!configStore.getConfig().enableSpiderHide) return;
    if (!isWidgetExpanded) {
      animateWidgetSlide(true);
    }
  });

  ipcMain.on('anchor:move-by', (_, { dx, dy }) => {
    if (!anchorWindow || anchorWindow.isDestroyed()) return;
    const [ax, ay] = anchorWindow.getPosition();
    const nx = Math.round(ax + dx);
    const ny = Math.round(ay + dy);
    anchorWindow.setPosition(nx, ny);
  });

  ipcMain.on('widget:hover-state', (_, hovered) => {
    isWidgetHovered = Boolean(hovered);
    if (isWidgetHovered) {
      clearTimeout(retractTimer);
    } else {
      scheduleAutoRetractIfNeeded();
    }
  });

  ipcMain.on('widget:user-activity', () => {
    if (isWidgetExpanded) {
      scheduleAutoRetractIfNeeded();
    }
  });

  ipcMain.handle('widget:boss-action', (_, { action, combo }) => {
    const snap = latestSnapshot || computeAndBroadcastTick(false);
    pluginManager.emit('onBossAction', {
      action,
      combo: Number(combo) || 1,
      snapshot: snap,
    });
    return true;
  });

  ipcMain.handle('dialog:select-file', async (_, options) => {
    const res = await dialog.showOpenDialog({
      title: options?.title || '选择文件',
      properties: ['openFile'],
      filters: options?.filters || [],
    });
    if (res.canceled || res.filePaths.length === 0) return '';
    return res.filePaths[0];
  });

  ipcMain.handle('plugins:list', () => pluginManager.getPluginList());
  ipcMain.handle('plugins:reload', () => {
    pluginManager.reload();
    return pluginManager.getPluginList();
  });
  ipcMain.handle('plugins:toggle', (_, { fileName, enabled }) => {
    const cfg = configStore.getConfig();
    const disabledSet = new Set(cfg.disabledPlugins || []);
    if (enabled) {
      disabledSet.delete(fileName);
    } else {
      disabledSet.add(fileName);
    }
    configStore.updateConfig({ disabledPlugins: Array.from(disabledSet) });
    pluginManager.reload();
    return pluginManager.getPluginList();
  });
  ipcMain.handle('plugins:open-dir', () => {
    const userPluginDir = path.join(app.getPath('userData'), 'plugins');
    fs.mkdirSync(userPluginDir, { recursive: true });
    shell.openPath(userPluginDir);
  });

  ipcMain.handle('app:check-update', async () => checkForUpdates(app.getVersion()));
  ipcMain.handle('app:apply-update', async () => {
    const res = await applyGitUpdate();
    if (res.ok) {
      setTimeout(() => {
        app.relaunch();
        app.exit(0);
      }, 600);
    }
    return res;
  });
  ipcMain.handle('app:open-url', (_, url) => {
    if (url && typeof url === 'string' && url.startsWith('https://')) {
      shell.openExternal(url);
    }
  });
}

app.whenReady().then(() => {
  const userDataDir = app.getPath('userData');
  configStore = new ConfigStore(userDataDir);

  const builtInPluginsDir = path.join(__dirname, '../../plugins');
  const userPluginsDir = path.join(userDataDir, 'plugins');
  fs.mkdirSync(userPluginsDir, { recursive: true });

  pluginManager = new PluginManager({
    pluginDirs: [userPluginsDir, builtInPluginsDir],
    getConfig: () => configStore.getConfig(),
    getSnapshot: () => latestSnapshot || calculateSalarySnapshot(configStore.getConfig(), new Date(), configStore.getRuntime()),
    sendToWidget,
    showNotification: (title, body) => {
      if (Notification.isSupported()) {
        new Notification({ title, body }).show();
      }
    },
  });

  setupIPC();
  createWebOverlayWindow();
  createAnchorWindow();
  createWidgetWindow();

  tray = new Tray(createTrayIcon());
  tray.setToolTip('牛马一天 - 实时摸鱼算薪挂件');
  tray.on('double-click', () => toggleWidgetVisibility());
  updateTrayMenu();

  registerBossKey();
  pluginManager.reload();
  computeAndBroadcastTick(false);

  tickTimer = setInterval(() => {
    computeAndBroadcastTick(true);
  }, 1000);

  // 启动后延迟 5 秒静默检查一次更新
  setTimeout(async () => {
    const res = await checkForUpdates(app.getVersion());
    if (res.ok && res.hasUpdate) {
      sendToWidget('widget:show-toast', `🎉 发现新版本 v${res.latestVersion}，打开设置可一键更新`);
      if (Notification.isSupported()) {
        new Notification({
          title: '牛马一天发现新版本',
          body: `最新版本 v${res.latestVersion} 已发布（当前 v${res.currentVersion}），打开设置即可更新！`,
        }).show();
      }
    }
  }, 5000);
});

app.on('will-quit', () => {
  if (tickTimer) clearInterval(tickTimer);
  if (configStore) configStore.saveRuntime();
  if (pluginManager) pluginManager.unloadAll();
  globalShortcut.unregisterAll();
});

app.on('window-all-closed', (e) => {
  // 托盘常驻，不随窗口隐藏而退出
  e.preventDefault();
});
