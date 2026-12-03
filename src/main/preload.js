const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('niumaAPI', {
  // 读取与订阅
  getInitialState: () => ipcRenderer.invoke('app:get-initial-state'),
  getPlugins: () => ipcRenderer.invoke('plugins:list'),
  reloadPlugins: () => ipcRenderer.invoke('plugins:reload'),
  togglePlugin: (fileName, enabled) => ipcRenderer.invoke('plugins:toggle', { fileName, enabled }),
  openPluginsDir: () => ipcRenderer.invoke('plugins:open-dir'),
  checkUpdate: () => ipcRenderer.invoke('app:check-update'),
  applyUpdate: () => ipcRenderer.invoke('app:apply-update'),
  openExternalUrl: (url) => ipcRenderer.invoke('app:open-url', url),

  // 配置与控制
  updateConfig: (partial) => ipcRenderer.invoke('config:update', partial),
  toggleMute: () => ipcRenderer.invoke('widget:toggle-mute'),
  toggleOvertime: () => ipcRenderer.invoke('widget:toggle-overtime'),
  openSettings: () => ipcRenderer.invoke('app:open-settings'),
  hideWidget: () => ipcRenderer.invoke('widget:hide'),
  selectFile: (options) => ipcRenderer.invoke('dialog:select-file', options),
  testAnimation: (type) => ipcRenderer.invoke('widget:test-animation', type),
  reportBossAction: (action, combo) => ipcRenderer.invoke('widget:boss-action', { action, combo }),

  // 蜘蛛丝锚点与滑出控制
  anchorHoverExpand: () => ipcRenderer.send('anchor:hover-expand'),
  moveAnchorBy: (dx, dy) => ipcRenderer.send('anchor:move-by', { dx, dy }),
  widgetHoverState: (hovered) => ipcRenderer.send('widget:hover-state', hovered),
  widgetUserActivity: () => ipcRenderer.send('widget:user-activity'),
  onWebLineUpdate: (cb) => {
    const handler = (_, data) => cb(data);
    ipcRenderer.on('web-overlay:update', handler);
    return () => ipcRenderer.off('web-overlay:update', handler);
  },

  // 主进程推送事件监听
  onSnapshot: (cb) => {
    const handler = (_, data) => cb(data);
    ipcRenderer.on('salary:snapshot', handler);
    return () => ipcRenderer.off('salary:snapshot', handler);
  },
  onConfigUpdated: (cb) => {
    const handler = (_, cfg) => cb(cfg);
    ipcRenderer.on('config:updated', handler);
    return () => ipcRenderer.off('config:updated', handler);
  },
  onTriggerAnimation: (cb) => {
    const handler = (_, payload) => cb(payload);
    ipcRenderer.on('widget:trigger-animation', handler);
    return () => ipcRenderer.off('widget:trigger-animation', handler);
  },
  onPlaySound: (cb) => {
    const handler = (_, type) => cb(type);
    ipcRenderer.on('widget:play-sound', handler);
    return () => ipcRenderer.off('widget:play-sound', handler);
  },
  onShowToast: (cb) => {
    const handler = (_, text) => cb(text);
    ipcRenderer.on('widget:show-toast', handler);
    return () => ipcRenderer.off('widget:show-toast', handler);
  },
});
