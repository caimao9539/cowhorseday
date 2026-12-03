/**
 * Web Audio API 音效管理器
 * 支持内置合成“金币落入玻璃杯当啷声”与“里程碑欢呼音效”，并支持自定义本地音频文件
 */
class AudioManager {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.volume = 0.75;
    this.minuteSoundPath = '';
    this.milestoneSoundPath = '';
  }

  updateConfig(cfg) {
    this.muted = Boolean(cfg.muted);
    this.volume = Number.isFinite(Number(cfg.volume)) ? Math.max(0, Math.min(1, Number(cfg.volume))) : 0.75;
    this.minuteSoundPath = cfg.minuteSoundPath || '';
    this.milestoneSoundPath = cfg.milestoneSoundPath || '';
  }

  _ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
    return this.ctx;
  }

  async play(type = 'minute') {
    if (this.muted || this.volume <= 0) return;

    const customPath = type === 'milestone' ? this.milestoneSoundPath : this.minuteSoundPath;
    if (customPath) {
      try {
        const audio = new Audio(`file://${customPath.replace(/\\/g, '/')}`);
        audio.volume = this.volume;
        await audio.play();
        return;
      } catch (err) {
        console.warn('[AudioManager] 自定义音频播放失败，回退至内置音效:', err);
      }
    }

    if (type === 'milestone') {
      this.playMilestoneFanfare();
    } else {
      this.playGlassClink();
    }
  }

  /**
   * 合成：金币落入玻璃杯的清脆“当啷”两下声
   */
  playGlassClink() {
    const ctx = this._ensureContext();
    const now = ctx.currentTime;

    // 第一次撞击杯壁（主音）
    this._triggerBellTone(ctx, now, 2380, 0.28 * this.volume, 0.38);
    this._triggerBellTone(ctx, now, 3760, 0.16 * this.volume, 0.25);
    this._triggerBellTone(ctx, now, 5420, 0.08 * this.volume, 0.14);

    // 95ms 后的轻微二次弹跳（金币在杯底跳动）
    this._triggerBellTone(ctx, now + 0.095, 2560, 0.15 * this.volume, 0.28);
    this._triggerBellTone(ctx, now + 0.095, 4020, 0.09 * this.volume, 0.18);
  }

  /**
   * 合成：满百/满千里程碑爆金币 + 欢呼琶音
   */
  playMilestoneFanfare() {
    const ctx = this._ensureContext();
    const now = ctx.currentTime;

    // 连续金币叮当
    [0, 0.07, 0.14, 0.22].forEach((offset, idx) => {
      const base = 2100 + idx * 240;
      this._triggerBellTone(ctx, now + offset, base, 0.22 * this.volume, 0.3);
      this._triggerBellTone(ctx, now + offset, base * 1.58, 0.12 * this.volume, 0.2);
    });

    // 明亮大调琶音 (C5 - E5 - G5 - C6)
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      const t = now + 0.08 + i * 0.085;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);

      gain.gain.setValueAtTime(0.001, t);
      gain.gain.exponentialRampToValueAtTime(0.18 * this.volume, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.45);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.46);
    });
  }

  _triggerBellTone(ctx, startTime, freq, peakGain, duration) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, startTime);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.001, peakGain), startTime + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }
}

window.AudioManager = AudioManager;
