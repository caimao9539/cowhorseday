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
    } else if (type === 'punch') {
      this.playPunchSound();
    } else if (type === 'curse') {
      this.playCurseSound();
    } else if (type === 'reward') {
      this.playRewardSound();
    } else if (type === 'ko') {
      this.playKoSound();
    } else if (type === 'slowmo') {
      this.playSlowMoChargeSound();
    } else if (type === 'pistol') {
      this.playPistolSound();
    } else if (type === 'machinegun') {
      this.playMachineGunSound();
    } else if (type === 'mortar') {
      this.playMortarSound();
    } else if (type === 'nuke') {
      this.playNukeSound();
    } else if (type === 'missile') {
      this.playMissileSound();
    } else {
      this.playGlassClink();
    }
  }

  /**
   * 合成：手枪清脆三连点射
   */
  playPistolSound() {
    const ctx = this._ensureContext();
    const now = ctx.currentTime;
    [0, 0.13, 0.26].forEach((offset) => {
      this._triggerNoiseBurst(ctx, now + offset, 0.09, 3200, 0.45 * this.volume);
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(320, now + offset);
      osc.frequency.exponentialRampToValueAtTime(65, now + offset + 0.08);
      gain.gain.setValueAtTime(0.32 * this.volume, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.09);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.1);
    });
  }

  /**
   * 合成：机关枪哒哒哒高速扫射
   */
  playMachineGunSound() {
    const ctx = this._ensureContext();
    const now = ctx.currentTime;
    for (let i = 0; i < 14; i++) {
      const t = now + i * 0.065;
      this._triggerNoiseBurst(ctx, t, 0.045, 2600, 0.36 * this.volume);
    }
  }

  /**
   * 合成：迫击炮呼啸 + 轰炸
   */
  playMortarSound() {
    const ctx = this._ensureContext();
    const now = ctx.currentTime;
    // 炮弹呼啸下降音
    const whistle = ctx.createOscillator();
    const wGain = ctx.createGain();
    whistle.type = 'sine';
    whistle.frequency.setValueAtTime(950, now);
    whistle.frequency.exponentialRampToValueAtTime(220, now + 0.42);
    wGain.gain.setValueAtTime(0.14 * this.volume, now);
    wGain.gain.exponentialRampToValueAtTime(0.001, now + 0.44);
    whistle.connect(wGain);
    wGain.connect(ctx.destination);
    whistle.start(now);
    whistle.stop(now + 0.45);

    // 落地大爆炸
    this._triggerNoiseBurst(ctx, now + 0.42, 0.5, 480, 0.65 * this.volume);
  }

  /**
   * 合成：原子弹警报 + 惊天核爆震荡波
   */
  playNukeSound() {
    const ctx = this._ensureContext();
    const now = ctx.currentTime;
    // 防空警报短鸣
    const siren = ctx.createOscillator();
    const sGain = ctx.createGain();
    siren.type = 'sawtooth';
    siren.frequency.setValueAtTime(520, now);
    siren.frequency.linearRampToValueAtTime(780, now + 0.25);
    siren.frequency.linearRampToValueAtTime(480, now + 0.5);
    sGain.gain.setValueAtTime(0.15 * this.volume, now);
    sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
    siren.connect(sGain);
    sGain.connect(ctx.destination);
    siren.start(now);
    siren.stop(now + 0.56);

    // 0.55s 核爆超重低音震荡
    this._triggerNoiseBurst(ctx, now + 0.55, 1.35, 320, 0.85 * this.volume);
  }

  /**
   * 合成：东风导弹俯冲呼啸 + 猛烈爆破
   */
  playMissileSound() {
    const ctx = this._ensureContext();
    const now = ctx.currentTime;
    const jet = ctx.createOscillator();
    const jGain = ctx.createGain();
    jet.type = 'sawtooth';
    jet.frequency.setValueAtTime(1600, now);
    jet.frequency.exponentialRampToValueAtTime(140, now + 0.45);
    jGain.gain.setValueAtTime(0.18 * this.volume, now);
    jGain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
    jet.connect(jGain);
    jGain.connect(ctx.destination);
    jet.start(now);
    jet.stop(now + 0.5);

    this._triggerNoiseBurst(ctx, now + 0.45, 0.85, 420, 0.78 * this.volume);
  }

  /**
   * 合成：慢镜头时间减速与蓄力嗡鸣音效
   */
  playSlowMoChargeSound() {
    const ctx = this._ensureContext();
    const now = ctx.currentTime;

    // 低频时间减速下沉 (220Hz -> 55Hz)
    const bass = ctx.createOscillator();
    const bassGain = ctx.createGain();
    bass.type = 'triangle';
    bass.frequency.setValueAtTime(220, now);
    bass.frequency.exponentialRampToValueAtTime(55, now + 0.55);

    bassGain.gain.setValueAtTime(0.35 * this.volume, now);
    bassGain.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
    bass.connect(bassGain);
    bassGain.connect(ctx.destination);
    bass.start(now);
    bass.stop(now + 0.68);

    // 高频蓄力升调 (380Hz -> 920Hz)
    const riser = ctx.createOscillator();
    const riserGain = ctx.createGain();
    riser.type = 'sine';
    riser.frequency.setValueAtTime(380, now + 0.15);
    riser.frequency.exponentialRampToValueAtTime(920, now + 0.95);

    riserGain.gain.setValueAtTime(0.001, now + 0.15);
    riserGain.gain.linearRampToValueAtTime(0.16 * this.volume, now + 0.85);
    riserGain.gain.exponentialRampToValueAtTime(0.001, now + 0.98);
    riser.connect(riserGain);
    riserGain.connect(ctx.destination);
    riser.start(now + 0.15);
    riser.stop(now + 1.0);
  }

  /**
   * 合成：老板被 KO 爆炸 + 街机胜利音效
   */
  playKoSound() {
    const ctx = this._ensureContext();
    const now = ctx.currentTime;

    // 低频重磅爆炸
    this._triggerNoiseBurst(ctx, now, 0.45, 420, 0.65 * this.volume);
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((freq, i) => {
      this._triggerBellTone(ctx, now + 0.1 + i * 0.07, freq, 0.22 * this.volume, 0.4);
    });
  }

  /**
   * 合成：胖揍重击 + 平底锅 Duang 打击音效
   */
  playPunchSound() {
    const ctx = this._ensureContext();
    const now = ctx.currentTime;

    // 1. 低频拳击闷响 (160Hz -> 38Hz)
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(165, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.14);

    gain.gain.setValueAtTime(0.55 * this.volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.19);

    // 2. 清脆“啪！”瞬态噪声
    this._triggerNoiseBurst(ctx, now, 0.08, 1800, 0.35 * this.volume);

    // 3. 卡通平底锅金属共鸣尾音
    this._triggerBellTone(ctx, now + 0.02, 720, 0.14 * this.volume, 0.25);
    this._triggerBellTone(ctx, now + 0.02, 1140, 0.09 * this.volume, 0.22);
  }

  /**
   * 合成：诅咒乌云雷劈 + 电流噼啪声
   */
  playCurseSound() {
    const ctx = this._ensureContext();
    const now = ctx.currentTime;

    // 1. 闪电劈下高频锯齿滑音
    const zap = ctx.createOscillator();
    const zapGain = ctx.createGain();
    zap.type = 'sawtooth';
    zap.frequency.setValueAtTime(1400, now);
    zap.frequency.exponentialRampToValueAtTime(120, now + 0.18);

    zapGain.gain.setValueAtTime(0.26 * this.volume, now);
    zapGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    zap.connect(zapGain);
    zapGain.connect(ctx.destination);
    zap.start(now);
    zap.stop(now + 0.23);

    // 2. 低沉雷鸣隆隆声
    this._triggerNoiseBurst(ctx, now + 0.04, 0.55, 240, 0.45 * this.volume);
  }

  /**
   * 合成：奖赏老板欢快撒花和弦
   */
  playRewardSound() {
    const ctx = this._ensureContext();
    const now = ctx.currentTime;
    const notes = [587.33, 739.99, 880, 1174.66]; // D5 F#5 A5 D6
    notes.forEach((freq, i) => {
      const t = now + i * 0.065;
      this._triggerBellTone(ctx, t, freq, 0.2 * this.volume, 0.35);
    });
  }

  _triggerNoiseBurst(ctx, startTime, duration, cutoffFreq, peakGain) {
    const sampleRate = ctx.sampleRate;
    const length = Math.floor(sampleRate * duration);
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (length * 0.45));
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoffFreq, startTime);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(Math.max(0.001, peakGain), startTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(startTime);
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
