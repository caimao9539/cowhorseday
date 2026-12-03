const fs = require('fs');
const path = require('path');
const { DEFAULT_CONFIG } = require('../shared/defaultConfig');

/**
 * 配置与运行时状态持久化存储
 */
class ConfigStore {
  constructor(userDataDir) {
    this.userDataDir = userDataDir;
    this.configPath = path.join(userDataDir, 'config.json');
    this.runtimePath = path.join(userDataDir, 'runtime.json');
    this.config = this._loadJson(this.configPath, DEFAULT_CONFIG);
    this.runtime = this._loadRuntime();
  }

  _loadJson(filePath, fallback) {
    try {
      if (fs.existsSync(filePath)) {
        const raw = fs.readFileSync(filePath, 'utf-8');
        return { ...fallback, ...JSON.parse(raw) };
      }
    } catch (err) {
      console.error(`[ConfigStore] 读取 ${filePath} 失败:`, err);
    }
    return { ...fallback };
  }

  _getTodayKey(now = new Date()) {
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  _getMonthKey(now = new Date()) {
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    return `${y}-${m}`;
  }

  _loadRuntime() {
    const now = new Date();
    const todayKey = this._getTodayKey(now);
    const monthKey = this._getMonthKey(now);
    const saved = this._loadJson(this.runtimePath, {});

    return {
      dateKey: saved.dateKey === todayKey ? todayKey : todayKey,
      monthKey: saved.monthKey === monthKey ? monthKey : monthKey,
      overtimeMode: Boolean(saved.dateKey === todayKey && saved.overtimeMode),
      overtimeSeconds: saved.dateKey === todayKey ? Number(saved.overtimeSeconds) || 0 : 0,
      lastDailyMilestone: saved.dateKey === todayKey ? Number(saved.lastDailyMilestone) || 0 : 0,
      lastMonthlyMilestone: saved.monthKey === monthKey ? Number(saved.lastMonthlyMilestone) || 0 : 0,
    };
  }

  /**
   * 跨天/跨月自动重置统计字段
   */
  ensureDateRollover(now = new Date()) {
    const todayKey = this._getTodayKey(now);
    const monthKey = this._getMonthKey(now);
    let changed = false;

    if (this.runtime.dateKey !== todayKey) {
      this.runtime.dateKey = todayKey;
      this.runtime.overtimeMode = false;
      this.runtime.overtimeSeconds = 0;
      this.runtime.lastDailyMilestone = 0;
      changed = true;
    }
    if (this.runtime.monthKey !== monthKey) {
      this.runtime.monthKey = monthKey;
      this.runtime.lastMonthlyMilestone = 0;
      changed = true;
    }
    if (changed) {
      this.saveRuntime();
    }
  }

  getConfig() {
    return { ...this.config };
  }

  updateConfig(partial) {
    this.config = { ...this.config, ...partial };
    this._saveJson(this.configPath, this.config);
    return this.getConfig();
  }

  getRuntime() {
    return this.runtime;
  }

  saveRuntime() {
    this._saveJson(this.runtimePath, this.runtime);
  }

  _saveJson(filePath, data) {
    try {
      fs.mkdirSync(path.dirname(filePath), { recursive: true });
      fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
    } catch (err) {
      console.error(`[ConfigStore] 写入 ${filePath} 失败:`, err);
    }
  }
}

module.exports = { ConfigStore };
