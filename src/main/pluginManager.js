const fs = require('fs');
const path = require('path');
const { EventEmitter } = require('events');

/**
 * 插件管理器与事件总线
 * 支持从内置 plugins/ 和 userData/plugins/ 加载 .js 插件
 */
class PluginManager {
  /**
   * @param {object} options
   * @param {string[]} options.pluginDirs 插件扫描目录列表
   * @param {() => object} options.getConfig 获取当前配置
   * @param {() => object} options.getSnapshot 获取当前薪资快照
   * @param {(channel: string, payload: any) => void} options.sendToWidget 向挂件发送指令
   * @param {(title: string, body: string) => void} options.showNotification 发送系统通知
   */
  constructor(options) {
    this.pluginDirs = options.pluginDirs || [];
    this.getConfig = options.getConfig;
    this.getSnapshot = options.getSnapshot;
    this.sendToWidget = options.sendToWidget;
    this.showNotification = options.showNotification;

    this.emitter = new EventEmitter();
    this.emitter.setMaxListeners(50);
    this.loadedPlugins = []; // { fileName, filePath, name, version, description, enabled, error }
    this.cleanupFns = [];
  }

  /**
   * 扫描并加载所有插件
   */
  reload() {
    this.unloadAll();
    const config = this.getConfig();
    const disabledSet = new Set(config.disabledPlugins || []);
    const seenFiles = new Set();

    for (const dir of this.pluginDirs) {
      if (!dir || !fs.existsSync(dir)) continue;

      const entries = fs.readdirSync(dir, { withFileTypes: true });
      for (const entry of entries) {
        if (!entry.isFile() || !entry.name.endsWith('.js')) continue;
        if (seenFiles.has(entry.name)) continue;
        seenFiles.add(entry.name);

        const filePath = path.join(dir, entry.name);
        const enabled = !disabledSet.has(entry.name);
        this._loadSinglePlugin(entry.name, filePath, enabled);
      }
    }
  }

  _loadSinglePlugin(fileName, filePath, enabled) {
    const meta = {
      fileName,
      filePath,
      name: fileName.replace(/\.js$/, ''),
      version: '1.0.0',
      description: '无描述',
      enabled,
      error: null,
    };

    try {
      // 清除 require 缓存，支持热重载
      delete require.cache[require.resolve(filePath)];
      const mod = require(filePath);

      if (mod.name) meta.name = String(mod.name);
      if (mod.version) meta.version = String(mod.version);
      if (mod.description) meta.description = String(mod.description);

      if (enabled && typeof mod.setup === 'function') {
        const pluginListeners = [];
        const ctx = this._createContext(meta.name, pluginListeners);
        const teardown = mod.setup(ctx);

        this.cleanupFns.push(() => {
          for (const { eventName, fn } of pluginListeners) {
            this.emitter.off(eventName, fn);
          }
          if (typeof teardown === 'function') {
            try {
              teardown();
            } catch (e) {
              console.error(`[Plugin:${meta.name}] 卸载出错:`, e);
            }
          }
        });
      }
    } catch (err) {
      meta.error = err.message || String(err);
      console.error(`[PluginManager] 加载插件失败 (${fileName}):`, err);
    }

    this.loadedPlugins.push(meta);
  }

  _createContext(pluginName, pluginListeners) {
    return {
      on: (eventName, handler) => {
        if (typeof handler !== 'function') return () => {};
        const wrapped = (payload) => {
          try {
            handler(payload);
          } catch (err) {
            console.error(`[Plugin:${pluginName}] 事件 ${eventName} 执行异常:`, err);
          }
        };
        this.emitter.on(eventName, wrapped);
        pluginListeners.push({ eventName, fn: wrapped });
        return () => this.emitter.off(eventName, wrapped);
      },
      getConfig: () => ({ ...this.getConfig() }),
      getSnapshot: () => ({ ...this.getSnapshot() }),
      triggerCoinAnimation: (opts = {}) => {
        this.sendToWidget('widget:trigger-animation', {
          count: opts.count || 6,
          label: opts.label || '',
          isMilestone: Boolean(opts.isMilestone),
        });
      },
      showToast: (text) => {
        if (text) {
          this.sendToWidget('widget:show-toast', String(text));
        }
      },
      playSound: (type = 'minute') => {
        this.sendToWidget('widget:play-sound', type);
      },
      notify: (title, body) => {
        this.showNotification(title, body);
      },
      log: (...args) => {
        console.log(`[Plugin:${pluginName}]`, ...args);
      },
    };
  }

  emit(eventName, payload) {
    this.emitter.emit(eventName, payload);
  }

  unloadAll() {
    for (const fn of this.cleanupFns) {
      fn();
    }
    this.cleanupFns = [];
    this.loadedPlugins = [];
  }

  getPluginList() {
    return this.loadedPlugins.map((p) => ({ ...p }));
  }
}

module.exports = { PluginManager };
