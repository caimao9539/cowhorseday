(function () {
  const audioManager = new window.AudioManager();

  const canvas = document.getElementById('stageCanvas');
  const ctx = canvas.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  const W = 356;
  const H = 136;
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  ctx.scale(dpr, dpr);

  const elWidgetCard = document.getElementById('widgetCard');
  const elStatusDot = document.getElementById('statusDot');
  const elStatusText = document.getElementById('statusText');
  const elRateBadge = document.getElementById('rateBadge');
  const elTodayAmount = document.getElementById('todayAmount');
  const elMonthAmount = document.getElementById('monthAmount');
  const elMinuteProgress = document.getElementById('minuteProgress');
  const elBtnOvertime = document.getElementById('btnOvertime');
  const elBtnMute = document.getElementById('btnMute');
  const elBtnSettings = document.getElementById('btnSettings');
  const elBtnHide = document.getElementById('btnHide');
  const elToastBanner = document.getElementById('toastBanner');
  const elBossHotspot = document.getElementById('bossHotspot');

  let currentConfig = {};
  let currentSnapshot = null;
  let bossImg = null;
  let workerImg = null;
  let toastTimer = null;

  // 舞台坐标基准
  const BOSS_BASE_X = 52;
  const BOSS_BASE_Y = 68;
  const JAR_X = 248;
  const JAR_Y = 72;
  const WORKER_X = 308;
  const WORKER_Y = 68;

  // 动画实体池
  const flyingCoins = [];
  const particles = [];
  const floatingTexts = [];
  const flyingWeapons = [];
  const lightningBolts = [];
  const impactFlashes = [];
  const bullets = [];
  const heavyProjectiles = [];
  const explosions = [];

  let bossShakeTimer = 0;
  let jarBounceTimer = 0;
  let animTime = 0;

  // 老板互动状态机
  const bossState = {
    ox: 0,
    oy: 0,
    vx: 0,
    vy: 0,
    angle: 0,
    vAngle: 0,
    bruiseTimer: 0,  // 鼻青脸肿 + 创可贴 + 金星转圈
    curseTimer: 0,   // 中诅咒：变绿 + 发抖 + 乌云
    rewardTimer: 0,  // 奖赏：戴皇冠 + 比心 + 金光
    koTimer: 0,      // KO 倒地晕厥计时
    koBannerTimer: 0,// 屏幕中央 K.O.! 大字展示计时
    hp: 3000,
    maxHp: 3000,
    ghostHp: 3000,
    barWidth: 78,    // 血条随机视觉宽度 (54 ~ 112px)
    hpBarTimer: 0,   // >0 时显示血条，平时隐藏
    combo: 0,
    comboResetTimer: 0,
  };

  // 打工人亲自飞身 KO 终结技状态机
  const FINISHER_MOVES = [
    { type: 'punch', title: '⚡ 超人升龙拳!', badge: '🥊' },
    { type: 'kick', title: '⚡ 佛山无影脚!', badge: '🦶' },
    { type: 'elbow', title: '⚡ 泰山霸王肘!', badge: '💪' },
    { type: 'headbutt', title: '⚡ 铁头功爆击!', badge: '🤯' },
  ];

  const finisherState = {
    active: false,
    phase: 'idle', // 'dash' | 'slowmo' | 'hitstop' | 'return'
    timer: 0,
    move: FINISHER_MOVES[0],
    workerX: WORKER_X,
    workerY: WORKER_Y,
    trails: [],    // 运动残影 [{ x, y, alpha }]
    flashAlpha: 0, // 命中瞬间的全屏闪白
  };

  function startFinisherKO() {
    if (finisherState.active) return;
    finisherState.active = true;
    finisherState.phase = 'dash';
    finisherState.timer = 0.22;
    finisherState.move = FINISHER_MOVES[Math.floor(Math.random() * FINISHER_MOVES.length)];
    finisherState.workerX = WORKER_X;
    finisherState.workerY = WORKER_Y;
    finisherState.trails = [];
    finisherState.flashAlpha = 0;

    audioManager.play('slowmo');
  }

  function rollNewBossHp() {
    // 终极耐揍 Boss：随机血量在 30000 ~ 150000 之间，血条视觉长度 160 ~ 336px（可横跨全舞台）
    const maxHp = Math.round((30000 + Math.random() * 120000) / 2000) * 2000;
    const ratio = (maxHp - 30000) / 120000;
    const barWidth = Math.round(160 + ratio * 176); // 160px ~ 336px
    bossState.maxHp = maxHp;
    bossState.hp = maxHp;
    bossState.ghostHp = maxHp;
    bossState.barWidth = barWidth;
    bossState.bruiseTimer = 0;
    bossState.curseTimer = 0;
    bossState.koTimer = 0;
    bossState.hpBarTimer = 0;
  }
  rollNewBossHp();

  const CURSE_TEXTS = [
    '脱发 ×2 💀',
    '泡面没调料包 🍜',
    'WiFi 永远转圈 🌀',
    'PPT 忘保存 💥',
    '咖啡洒裤子上 ☕',
    '开会必卡顿 📶',
    '电梯永远满员 🛗',
  ];

  const PUNCH_WEAPONS = [
    // 随身/日常物品
    { emoji: '🥊', size: 28, heavy: false },
    { emoji: '👟', size: 28, heavy: false },
    { emoji: '👠', size: 28, heavy: false },
    { emoji: '🩴', size: 28, heavy: false },
    { emoji: '🗡️', size: 28, heavy: false },
    { emoji: '🪨', size: 28, heavy: false },
    { emoji: '🧱', size: 30, heavy: true },
    { emoji: '🍳', size: 30, heavy: false },
    { emoji: '🔨', size: 28, heavy: false },
    // 办公室文具/桌面物品
    { emoji: '✏️', size: 26, heavy: false },
    { emoji: '✂️', size: 26, heavy: false },
    { emoji: '📏', size: 26, heavy: false },
    { emoji: '📎', size: 26, heavy: false },
    { emoji: '☕', size: 26, heavy: false },
    { emoji: '📘', size: 28, heavy: false },
    { emoji: '🗑️', size: 30, heavy: false },
    { emoji: '⌨️', size: 30, heavy: false },
    { emoji: '🖱️', size: 24, heavy: false },
    // 办公室重型大杀器
    { emoji: '💻', size: 32, heavy: true },
    { emoji: '🖥️', size: 34, heavy: true },
    { emoji: '🖨️', size: 38, heavy: true },
    { emoji: '📠', size: 38, heavy: true },
    { emoji: '🪑', size: 36, heavy: true },
    { emoji: '🗄️', size: 38, heavy: true },
  ];

  function loadAvatarImage(filePath, assignFn) {
    if (!filePath) {
      assignFn(null);
      return;
    }
    const img = new Image();
    img.onload = () => assignFn(img);
    img.onerror = () => assignFn(null);
    img.src = `file://${filePath.replace(/\\/g, '/')}`;
  }

  function formatMoney(num) {
    return Number(num || 0).toLocaleString('zh-CN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  }

  function showToast(text) {
    elToastBanner.textContent = text;
    elToastBanner.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      elToastBanner.classList.remove('show');
    }, 3600);
  }

  function triggerCardEffect(className) {
    elWidgetCard.classList.remove('shake-heavy', 'curse-flash', 'reward-glow');
    void elWidgetCard.offsetWidth; // 强制重排以重新触发 CSS 动画
    elWidgetCard.classList.add(className);
  }

  function spawnCoinAnimation({ count = 1, label = '', isMilestone = false }) {
    bossShakeTimer = isMilestone ? 0.8 : 0.45;
    const startX = BOSS_BASE_X + 12 + bossState.ox;
    const startY = BOSS_BASE_Y + bossState.oy;

    for (let i = 0; i < count; i++) {
      const delay = i * (isMilestone ? 0.04 : 0.07);
      flyingCoins.push({
        delay,
        t: 0,
        duration: isMilestone ? 0.52 + Math.random() * 0.2 : 0.62,
        sx: startX + (Math.random() - 0.5) * 12,
        sy: startY + (Math.random() - 0.5) * 10,
        tx: JAR_X + (Math.random() - 0.5) * 16,
        ty: JAR_Y + 8 + (Math.random() - 0.5) * 6,
        arcHeight: 40 + Math.random() * (isMilestone ? 30 : 14),
        spinOffset: Math.random() * Math.PI * 2,
        isMilestone,
      });
    }

    if (label) {
      floatingTexts.push({
        x: JAR_X,
        y: 38,
        text: label,
        life: 0,
        maxLife: isMilestone ? 1.8 : 1.2,
        color: isMilestone ? '#fde047' : '#fbbf24',
        fontSize: isMilestone ? 13 : 12,
      });
    }
  }

  function spawnJarSplash(x, y, isMilestone) {
    jarBounceTimer = 0.28;
    const count = isMilestone ? 10 : 5;
    const colors = ['#fde047', '#f59e0b', '#fb7185', '#38bdf8', '#34d399'];
    for (let i = 0; i < count; i++) {
      const angle = -Math.PI * (0.15 + Math.random() * 0.7);
      const speed = 38 + Math.random() * (isMilestone ? 85 : 48);
      particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0,
        maxLife: 0.45 + Math.random() * 0.25,
        size: isMilestone ? 3.2 : 2.2,
        color: isMilestone ? colors[i % colors.length] : '#fde047',
      });
    }
  }

  // ==================== 三大夸张解压互动 ====================

  function triggerBossKO() {
    bossState.hp = 0;
    bossState.koTimer = 3.6;
    bossState.koBannerTimer = 1.6;
    bossState.bruiseTimer = 3.6;
    bossState.vx = -260;
    bossState.vy = 120;
    bossState.vAngle = 14;

    triggerCardEffect('shake-heavy');
    audioManager.play('ko');
    showToast('💥 K.O.！成功放倒本轮老板，爆出私房钱！');

    // KO 大爆金币雨
    spawnCoinAnimation({ count: 12, label: 'K.O. 爆金币!', isMilestone: true });

    // 烟花粒子
    const colors = ['#fde047', '#ef4444', '#38bdf8', '#a855f7', '#34d399'];
    for (let i = 0; i < 28; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 80 + Math.random() * 160;
      particles.push({
        x: BOSS_BASE_X,
        y: BOSS_BASE_Y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 40,
        life: 0,
        maxLife: 0.7 + Math.random() * 0.4,
        size: 3.5,
        color: colors[i % colors.length],
      });
    }

    window.niumaAPI.reportBossAction('ko', bossState.combo);
  }

  function performPunchBoss() {
    if (finisherState.active) return;
    if (bossState.koTimer > 0) {
      floatingTexts.push({
        x: BOSS_BASE_X + 16,
        y: 36,
        text: 'KO 晕倒中...',
        life: 0,
        maxLife: 0.7,
        color: '#9ca3af',
        fontSize: 11,
      });
      return;
    }

    bossState.combo += 1;
    bossState.comboResetTimer = 1.6;
    bossState.bruiseTimer = 6.5;
    bossState.hpBarTimer = 6.5;

    // 胖揍随机集成重火力军火库（连击越高越容易掏出大杀器）
    const roll = Math.random();
    if ((bossState.combo >= 8 && roll < 0.16) || roll < 0.04) {
      fireHeavyWeapon(Math.random() < 0.5 ? 'nuke' : 'missile');
      return;
    }
    if (roll < 0.24) {
      const gunPool = ['pistol', 'machinegun', 'mortar'];
      fireHeavyWeapon(gunPool[Math.floor(Math.random() * gunPool.length)]);
      return;
    }

    const weapon = PUNCH_WEAPONS[Math.floor(Math.random() * PUNCH_WEAPONS.length)];
    const baseDmg = weapon.heavy ? 480 + Math.random() * 380 : 180 + Math.random() * 240;
    const dmg = Math.round(baseDmg * (1 + Math.min(2, bossState.combo * 0.08)));

    // 如果这一击足以 KO 老板，改为打工人亲自飞身慢镜头终结技！
    if (bossState.hp - dmg <= 0) {
      bossState.hp = 1; // 留 1 滴丝血等终结技命中瞬间归零
      floatingTexts.push({
        x: BOSS_BASE_X + 24,
        y: 32,
        text: '必杀一击!',
        life: 0,
        maxLife: 0.8,
        color: '#fde047',
        fontSize: 14,
      });
      startFinisherKO();
      return;
    }

    // 物理击飞：向左上/左下狠狠撞去并旋转
    bossState.vx = -220 - Math.random() * 110;
    bossState.vy = (Math.random() - 0.5) * 200;
    bossState.vAngle = (Math.random() > 0.5 ? 1 : -1) * (10 + Math.random() * 6);

    triggerCardEffect('shake-heavy');
    audioManager.play('punch');

    // 飞出夸张大武器砸向老板（重型办公设备冲击力更强、伤害更高）
    if (weapon.heavy) {
      bossState.vx *= 1.35;
      bossState.vy *= 1.25;
    }
    flyingWeapons.push({
      emoji: weapon.emoji,
      size: weapon.size,
      sx: 175,
      sy: 25 + Math.random() * 75,
      tx: BOSS_BASE_X + 6,
      ty: BOSS_BASE_Y - 4,
      t: 0,
      duration: weapon.heavy ? 0.16 : 0.13,
      spin: (Math.random() - 0.5) * 3.5,
    });

    // 爆炸星形闪光
    impactFlashes.push({
      x: BOSS_BASE_X + (Math.random() - 0.5) * 12,
      y: BOSS_BASE_Y - 4 + (Math.random() - 0.5) * 10,
      life: 0,
      maxLife: 0.24,
      color: '#fef08a',
    });

    // 飞溅星星与汗水粒子
    for (let i = 0; i < 12; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 70 + Math.random() * 130;
      particles.push({
        x: BOSS_BASE_X,
        y: BOSS_BASE_Y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 30,
        life: 0,
        maxLife: 0.35 + Math.random() * 0.25,
        size: 2.8,
        color: i % 2 === 0 ? '#ef4444' : '#fde047',
      });
    }

    bossState.hp = Math.max(0, bossState.hp - dmg);

    // 暴击伤害数字
    floatingTexts.push({
      x: BOSS_BASE_X + 18 + (Math.random() - 0.5) * 24,
      y: 36,
      text: weapon.heavy || bossState.combo >= 5 ? `暴击 -${dmg}!` : `-${dmg}!`,
      life: 0,
      maxLife: 0.9,
      color: weapon.heavy ? '#fbbf24' : '#f87171',
      fontSize: weapon.heavy || bossState.combo >= 5 ? 15 : 13,
    });

    // 连击震出私房钱彩蛋金币（不改真实薪资）
    const dropCount = bossState.combo % 5 === 0 ? 5 : 1;
    spawnCoinAnimation({
      count: dropCount,
      label: bossState.combo % 5 === 0 ? '震出私房钱!' : '',
      isMilestone: bossState.combo % 5 === 0,
    });

    window.niumaAPI.reportBossAction('punch', bossState.combo);
  }

  function performCurseBoss() {
    bossState.curseTimer = 6.5;
    bossState.vx = (Math.random() - 0.5) * 80;
    bossState.vy = 40;

    triggerCardEffect('curse-flash');
    audioManager.play('curse');

    // 生成两道锯齿状紫色闪电
    for (let b = 0; b < 2; b++) {
      const pts = [];
      const sx = BOSS_BASE_X + (b === 0 ? -12 : 14);
      let cx = sx;
      let cy = 4;
      pts.push({ x: cx, y: cy });
      for (let step = 1; step <= 5; step++) {
        cy = 4 + (BOSS_BASE_Y - 8) * (step / 5);
        cx = sx + (Math.random() - 0.5) * 22;
        pts.push({ x: cx, y: cy });
      }
      lightningBolts.push({ pts, life: 0, maxLife: 0.35 });
    }

    // 暗紫符咒粒子
    for (let i = 0; i < 16; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 45 + Math.random() * 90;
      particles.push({
        x: BOSS_BASE_X,
        y: BOSS_BASE_Y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 20,
        life: 0,
        maxLife: 0.55 + Math.random() * 0.3,
        size: 3,
        color: i % 2 === 0 ? '#a855f7' : '#4ade80',
      });
    }

    const curseText = CURSE_TEXTS[Math.floor(Math.random() * CURSE_TEXTS.length)];
    floatingTexts.push({
      x: BOSS_BASE_X + 26,
      y: 34,
      text: `🔮 ${curseText}`,
      life: 0,
      maxLife: 1.6,
      color: '#c084fc',
      fontSize: 12,
    });

    window.niumaAPI.reportBossAction('curse', 1);
  }

  function performRewardBoss() {
    bossState.rewardTimer = 5.5;
    bossState.bruiseTimer = 0;
    bossState.curseTimer = 0;
    bossState.vy = -110; // 开心蹦起来

    triggerCardEffect('reward-glow');
    audioManager.play('reward');

    // 金粉与爱心粒子雨
    const colors = ['#fde047', '#fb7185', '#34d399', '#fbbf24'];
    for (let i = 0; i < 20; i++) {
      const a = -Math.PI * Math.random();
      const spd = 60 + Math.random() * 110;
      particles.push({
        x: BOSS_BASE_X,
        y: BOSS_BASE_Y - 12,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 25,
        life: 0,
        maxLife: 0.65 + Math.random() * 0.35,
        size: 3.2,
        color: colors[i % colors.length],
      });
    }

    floatingTexts.push({
      x: BOSS_BASE_X + 22,
      y: 32,
      text: '🍖 老板大发慈悲!',
      life: 0,
      maxLife: 1.4,
      color: '#fde047',
      fontSize: 12,
    });

    // 老板开心吐出一波大金币雨
    spawnCoinAnimation({ count: 8, label: '额外赏赐!', isMilestone: true });
    window.niumaAPI.reportBossAction('reward', 1);
  }

  // ==================== 重火力军火库（手枪/机关枪/迫击炮/原子弹/东风导弹） ====================

  function applyHeavyDamage(dmg, labelColor = '#f87171', isHuge = false) {
    if (bossState.koTimer > 0) return;
    bossState.hpBarTimer = 7.0;
    bossState.bruiseTimer = 6.5;
    bossState.hp = Math.max(0, bossState.hp - dmg);

    floatingTexts.push({
      x: BOSS_BASE_X + 18 + (Math.random() - 0.5) * 24,
      y: 34,
      text: isHuge ? `💥 -${dmg}!` : `-${dmg}!`,
      life: 0,
      maxLife: isHuge ? 1.4 : 0.85,
      color: labelColor,
      fontSize: isHuge ? 17 : 13,
    });

    if (bossState.hp <= 0) {
      triggerBossKO();
    }
  }

  function spawnExplosion(x, y, type = 'normal') {
    if (type === 'nuke') {
      finisherState.flashAlpha = 0.95;
      triggerCardEffect('shake-heavy');
      explosions.push({ x, y, life: 0, maxLife: 1.5, type: 'nuke' });
      for (let i = 0; i < 36; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = 80 + Math.random() * 190;
        particles.push({
          x, y,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd - 60,
          life: 0,
          maxLife: 0.7 + Math.random() * 0.5,
          size: 4,
          color: i % 3 === 0 ? '#fef08a' : i % 3 === 1 ? '#f97316' : '#ef4444',
        });
      }
    } else {
      triggerCardEffect('shake-heavy');
      explosions.push({ x, y, life: 0, maxLife: 0.75, type });
      const count = type === 'missile' ? 28 : 18;
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = 60 + Math.random() * 150;
        particles.push({
          x, y,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd - 40,
          life: 0,
          maxLife: 0.45 + Math.random() * 0.35,
          size: 3.2,
          color: i % 2 === 0 ? '#f97316' : '#fde047',
        });
      }
    }
  }

  function fireHeavyWeapon(weaponType) {
    if (finisherState.active) return;
    if (bossState.koTimer > 0) {
      floatingTexts.push({
        x: BOSS_BASE_X + 16,
        y: 36,
        text: 'KO 晕倒中...',
        life: 0,
        maxLife: 0.7,
        color: '#9ca3af',
        fontSize: 11,
      });
      return;
    }

    bossState.hpBarTimer = 7.0;
    bossState.bruiseTimer = 6.5;

    if (weaponType === 'pistol') {
      audioManager.play('pistol');
      for (let i = 0; i < 3; i++) {
        bullets.push({
          delay: i * 0.13,
          sx: WORKER_X - 18,
          sy: WORKER_Y - 2,
          tx: BOSS_BASE_X + 8,
          ty: BOSS_BASE_Y + (Math.random() - 0.5) * 14,
          t: 0,
          duration: 0.09,
          dmg: 420,
        });
      }
    } else if (weaponType === 'machinegun') {
      audioManager.play('machinegun');
      for (let i = 0; i < 14; i++) {
        bullets.push({
          delay: i * 0.065,
          sx: WORKER_X - 20,
          sy: WORKER_Y + (Math.random() - 0.5) * 10,
          tx: BOSS_BASE_X + 8,
          ty: BOSS_BASE_Y + (Math.random() - 0.5) * 22,
          t: 0,
          duration: 0.075,
          dmg: 160,
        });
      }
    } else if (weaponType === 'mortar') {
      audioManager.play('mortar');
      heavyProjectiles.push({
        type: 'mortar',
        emoji: '💣',
        label: '',
        sx: WORKER_X - 16,
        sy: WORKER_Y - 6,
        tx: BOSS_BASE_X,
        ty: BOSS_BASE_Y + 6,
        arcHeight: 58,
        t: 0,
        duration: 0.44,
        dmg: 1800,
      });
    } else if (weaponType === 'nuke') {
      audioManager.play('nuke');
      showToast('☢️ 警告：战术核打击已锁定老板！');
      heavyProjectiles.push({
        type: 'nuke',
        emoji: '☢️',
        label: '核弹降临',
        sx: BOSS_BASE_X,
        sy: -24,
        tx: BOSS_BASE_X,
        ty: BOSS_BASE_Y + 4,
        arcHeight: 0,
        t: 0,
        duration: 0.55,
        dmg: 7500,
      });
    } else if (weaponType === 'missile') {
      audioManager.play('missile');
      showToast('🚀 东风导弹 DF-41 精准制导中！');
      heavyProjectiles.push({
        type: 'missile',
        emoji: '🚀',
        label: 'DF-41',
        sx: W + 20,
        sy: -16,
        tx: BOSS_BASE_X + 4,
        ty: BOSS_BASE_Y,
        arcHeight: 0,
        t: 0,
        duration: 0.46,
        dmg: 5500,
      });
    }

    window.niumaAPI.reportBossAction(weaponType, 1);
  }

  // ==================== 角色与舞台绘制 ====================

  function drawBossHpBar() {
    const isVisible = bossState.hpBarTimer > 0 || finisherState.active || bossState.koTimer > 0;
    if (!isVisible) return;

    const barW = bossState.barWidth;
    const barH = 8;
    const x = 10;
    const y = 6;

    const hpRatio = Math.max(0, Math.min(1, bossState.hp / bossState.maxHp));
    const ghostRatio = Math.max(0, Math.min(1, bossState.ghostHp / bossState.maxHp));

    ctx.save();
    if (!finisherState.active && bossState.koTimer <= 0 && bossState.hpBarTimer < 0.8) {
      ctx.globalAlpha = Math.max(0, bossState.hpBarTimer / 0.8);
    }
    // 血条外框与暗底
    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    roundRect(ctx, x - 1, y - 1, barW + 2, barH + 2, 4);
    ctx.fill();
    ctx.strokeStyle = hpRatio < 0.25 && Math.sin(animTime * 16) > 0 ? '#ef4444' : 'rgba(255, 255, 255, 0.28)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // 残影掉血条（白色/浅红）
    if (ghostRatio > hpRatio) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
      roundRect(ctx, x, y, barW * ghostRatio, barH, 3);
      ctx.fill();
    }

    // 主血条（绿 -> 橙 -> 红）
    if (hpRatio > 0) {
      const hpColor = hpRatio > 0.5 ? '#22c55e' : hpRatio > 0.25 ? '#f59e0b' : '#ef4444';
      ctx.fillStyle = hpColor;
      roundRect(ctx, x, y, Math.max(4, barW * hpRatio), barH, 3);
      ctx.fill();
    }

    // 血量数字小字
    ctx.fillStyle = '#e5e7eb';
    ctx.font = 'bold 9px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`HP ${bossState.hp}/${bossState.maxHp}`, x, y + barH + 10);
    ctx.restore();
  }

  function drawBoss(x, y, shakeAmount) {
    ctx.save();
    const isKO = bossState.koTimer > 0;
    const isCursed = bossState.curseTimer > 0;
    const isBruised = bossState.bruiseTimer > 0;
    const isRewarded = bossState.rewardTimer > 0;

    const curseJitterX = isCursed && !isKO ? Math.sin(animTime * 55) * 2.2 : 0;
    const shakeX = shakeAmount > 0 ? Math.sin(animTime * 45) * 2.5 : 0;
    const idleY = isKO ? 14 : Math.sin(animTime * 2.2) * 1.2;

    const finalX = x + bossState.ox + curseJitterX + shakeX;
    const finalY = y + bossState.oy + idleY;

    ctx.translate(finalX, finalY);
    ctx.rotate(isKO ? -Math.PI / 2.1 + bossState.angle * 0.2 : bossState.angle);

    // 奖赏金光光环
    if (isRewarded) {
      ctx.save();
      ctx.fillStyle = 'rgba(253, 224, 71, 0.2)';
      ctx.beginPath();
      ctx.arc(0, 2, 28 + Math.sin(animTime * 8) * 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    if (bossImg) {
      const borderColor = isCursed ? '#a855f7' : isBruised ? '#ef4444' : isRewarded ? '#fde047' : '#9ca3af';
      drawCircularAvatar(bossImg, 0, 0, 22, borderColor);
      if (isCursed) {
        ctx.fillStyle = 'rgba(74, 222, 128, 0.35)';
        ctx.beginPath();
        ctx.arc(0, 0, 22, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // 西装身体
      ctx.fillStyle = isCursed ? '#3f3f46' : '#334155';
      roundRect(ctx, -18, 12, 36, 22, 8);
      ctx.fill();

      // 领带
      ctx.fillStyle = isRewarded ? '#f59e0b' : '#ef4444';
      ctx.beginPath();
      ctx.moveTo(0, 14);
      ctx.lineTo(-4, 24);
      ctx.lineTo(0, 32);
      ctx.lineTo(4, 24);
      ctx.closePath();
      ctx.fill();

      // 头部（中诅咒时发绿，普通肉色）
      ctx.fillStyle = isCursed ? '#86efac' : '#fed7aa';
      ctx.beginPath();
      ctx.arc(0, -2, 16, 0, Math.PI * 2);
      ctx.fill();

      // 稀疏地中海发型
      ctx.fillStyle = '#475569';
      ctx.beginPath();
      ctx.arc(-13, -6, 5, 0, Math.PI * 2);
      ctx.arc(13, -6, 5, 0, Math.PI * 2);
      ctx.fill();

      // 表情渲染（优先级：被必杀锁定惊恐 > 受伤 > 诅咒 > 奖赏 > 掏钱 > 普通）
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 1.8;
      ctx.lineCap = 'round';

      if (finisherState.active && (finisherState.phase === 'slowmo' || finisherState.phase === 'hitstop')) {
        // 慢镜头极度惊恐表情：瞳孔缩成点 + 张大嘴尖叫 + 狂冒冷汗
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(-5, -3, 4.2, 0, Math.PI * 2);
        ctx.arc(5, -3, 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(-5, -3, 1.4, 0, Math.PI * 2);
        ctx.arc(5, -3, 1.4, 0, Math.PI * 2);
        ctx.fill();
        // O型惊叫嘴
        ctx.fillStyle = '#7f1d1d';
        ctx.beginPath();
        ctx.ellipse(0, 6, 4, 5, 0, 0, Math.PI * 2);
        ctx.fill();
        // 大滴冷汗
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(14, -9, 3, 0, Math.PI * 2);
        ctx.fill();
      } else if (isBruised) {
        // 紫青熊猫眼 + X_X 眼 + 创可贴
        ctx.fillStyle = 'rgba(109, 40, 217, 0.55)';
        ctx.beginPath();
        ctx.arc(-6, -3, 5.2, 0, Math.PI * 2);
        ctx.fill();

        // X 眼
        ctx.beginPath();
        ctx.moveTo(-8, -5); ctx.lineTo(-4, -1);
        ctx.moveTo(-4, -5); ctx.lineTo(-8, -1);
        ctx.moveTo(4, -5); ctx.lineTo(8, -1);
        ctx.moveTo(8, -5); ctx.lineTo(4, -1);
        ctx.stroke();

        // 肿包与创可贴
        ctx.fillStyle = '#f87171';
        ctx.beginPath();
        ctx.arc(8, 3, 3.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.save();
        ctx.translate(-6, 5);
        ctx.rotate(-0.35);
        ctx.fillStyle = '#fde68a';
        roundRect(ctx, -6, -2.5, 12, 5, 1.5);
        ctx.fill();
        ctx.restore();
      } else if (isCursed) {
        // 惊恐波浪嘴 + 螺旋眼
        ctx.beginPath();
        ctx.arc(-5, -3, 3, 0, Math.PI * 1.6);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(5, -3, 3, 0, Math.PI * 1.6);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(-6, 5);
        ctx.quadraticCurveTo(-2, 2, 0, 5);
        ctx.quadraticCurveTo(2, 8, 6, 5);
        ctx.stroke();
      } else if (isRewarded) {
        // 开心弯弯眼 ^ ^ + 腮红
        ctx.beginPath();
        ctx.arc(-5, -2, 3.2, Math.PI, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(5, -2, 3.2, Math.PI, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = 'rgba(251, 113, 133, 0.55)';
        ctx.beginPath();
        ctx.arc(-9, 2, 2.8, 0, Math.PI * 2);
        ctx.arc(9, 2, 2.8, 0, Math.PI * 2);
        ctx.fill();

        ctx.beginPath();
        ctx.arc(0, 3, 4.5, 0.1 * Math.PI, 0.9 * Math.PI);
        ctx.stroke();
      } else if (shakeAmount > 0) {
        // 掏钱肉痛 >_<
        ctx.beginPath();
        ctx.moveTo(-8, -5); ctx.lineTo(-4, -3); ctx.lineTo(-8, -1);
        ctx.moveTo(8, -5); ctx.lineTo(4, -3); ctx.lineTo(8, -1);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 5, 3, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(14, -8, 2.5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = '#1e293b';
        ctx.beginPath();
        ctx.arc(-5, -3, 1.8, 0, Math.PI * 2);
        ctx.arc(5, -3, 1.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(-4, 5);
        ctx.lineTo(4, 5);
        ctx.stroke();
      }
    }

    // 头顶附加装饰：金星转圈 / 乌云 / 皇冠
    if (isBruised) {
      for (let s = 0; s < 3; s++) {
        const angle = animTime * 5 + (s * Math.PI * 2) / 3;
        const sx = Math.cos(angle) * 16;
        const sy = -24 + Math.sin(angle) * 4;
        ctx.fillStyle = '#fde047';
        ctx.font = '10px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('★', sx, sy);
      }
    }
    if (isCursed) {
      // 暗紫乌云
      ctx.fillStyle = '#4c1d95';
      ctx.beginPath();
      ctx.arc(-8, -28, 7, 0, Math.PI * 2);
      ctx.arc(0, -31, 9, 0, Math.PI * 2);
      ctx.arc(9, -28, 7, 0, Math.PI * 2);
      ctx.fill();
    }
    if (isRewarded) {
      // 金色小皇冠
      ctx.font = '15px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('👑', 0, -21);
    }

    // 名字标签
    ctx.fillStyle = '#9ca3af';
    ctx.font = '10px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(currentConfig.bossName || '老板', 0, 44);
    ctx.restore();
  }

  function drawGlassJar(x, y, fillRatio, bounce) {
    ctx.save();
    const scaleY = bounce > 0 ? 1 - Math.sin((bounce / 0.28) * Math.PI) * 0.1 : 1;
    const scaleX = bounce > 0 ? 1 + Math.sin((bounce / 0.28) * Math.PI) * 0.08 : 1;
    ctx.translate(x, y + 22);
    ctx.scale(scaleX, scaleY);
    ctx.translate(0, -22);

    const jarW = 42;
    const jarH = 48;
    const left = -jarW / 2;
    const top = -jarH / 2;

    const clampedFill = Math.max(0.06, Math.min(0.88, fillRatio));
    const fillH = jarH * clampedFill;
    const fillTop = top + jarH - fillH;

    ctx.save();
    roundRect(ctx, left + 2, top + 4, jarW - 4, jarH - 6, 8);
    ctx.clip();

    const grad = ctx.createLinearGradient(0, fillTop, 0, top + jarH);
    grad.addColorStop(0, '#fde047');
    grad.addColorStop(1, '#d97706');
    ctx.fillStyle = grad;
    ctx.fillRect(left, fillTop, jarW, fillH);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
    for (let cy = fillTop + 5; cy < top + jarH - 4; cy += 7) {
      for (let cx = left + 8; cx < left + jarW - 6; cx += 11) {
        ctx.beginPath();
        ctx.ellipse(cx + (cy % 2) * 2, cy, 4.5, 2.2, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    ctx.strokeStyle = 'rgba(186, 230, 253, 0.72)';
    ctx.lineWidth = 2;
    roundRect(ctx, left, top, jarW, jarH, 9);
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(0, top + 1, jarW / 2 - 1, 4, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(186, 230, 253, 0.14)';
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(left + 5, top + 10);
    ctx.lineTo(left + 5, top + jarH - 10);
    ctx.stroke();

    ctx.restore();
  }

  function drawWorker(x, y, pose = null) {
    ctx.save();
    const bob = pose ? 0 : Math.sin(animTime * 3) * 1.4;
    ctx.translate(x, y + bob);

    // 终结技动作倾斜与专属武器/肢体特写
    if (pose === 'kick') {
      ctx.rotate(-0.35);
    } else if (pose === 'headbutt') {
      ctx.rotate(-0.52);
    } else if (pose === 'elbow') {
      ctx.rotate(-0.22);
    } else if (pose === 'punch') {
      ctx.rotate(-0.15);
    }

    if (workerImg) {
      drawCircularAvatar(workerImg, 0, 0, 20, pose ? '#ef4444' : '#fbbf24');
    } else {
      ctx.fillStyle = '#0ea5e9';
      roundRect(ctx, -16, 12, 32, 22, 8);
      ctx.fill();

      ctx.fillStyle = '#ffedd5';
      ctx.beginPath();
      ctx.arc(0, -2, 15, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.arc(0, -6, 15, Math.PI, Math.PI * 2);
      ctx.fill();

      // 眼神（放大招时变成红色/金色愤怒必杀眼）
      if (pose) {
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-8, -5); ctx.lineTo(-3, -2);
        ctx.moveTo(8, -5); ctx.lineTo(3, -2);
        ctx.stroke();
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.arc(-5, -2, 2.2, 0, Math.PI * 2);
        ctx.arc(5, -2, 2.2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = '#1e293b';
        ctx.beginPath();
        ctx.arc(-5, -2, 2, 0, Math.PI * 2);
        ctx.arc(5, -2, 2, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = 'rgba(251, 113, 133, 0.45)';
        ctx.beginPath();
        ctx.arc(-9, 2, 2.5, 0, Math.PI * 2);
        ctx.arc(9, 2, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      if (pose) {
        ctx.moveTo(-4, 5);
        ctx.lineTo(4, 4);
      } else {
        ctx.arc(0, 3, 4, 0.1 * Math.PI, 0.9 * Math.PI);
      }
      ctx.stroke();
    }

    // 终结技专属招式特效（朝向左方老板的方向出击）
    if (pose === 'punch') {
      // 硕大发光飞拳
      ctx.fillStyle = '#fef08a';
      ctx.shadowColor = '#f59e0b';
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(-26, 2, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.font = '18px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('🥊', -26, 2);
    } else if (pose === 'kick') {
      // 凌空侧踹飞腿 + 蓝色风刃
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-4, 16);
      ctx.lineTo(-30, 4);
      ctx.stroke();
      ctx.font = '18px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('👟', -32, 2);
    } else if (pose === 'elbow') {
      // 霸王肘击 + 烈焰护肘
      ctx.strokeStyle = '#f97316';
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-2, 12);
      ctx.lineTo(-20, 4);
      ctx.lineTo(-10, -4);
      ctx.stroke();
      ctx.fillStyle = 'rgba(249, 115, 22, 0.65)';
      ctx.beginPath();
      ctx.arc(-22, 4, 8, 0, Math.PI * 2);
      ctx.fill();
    } else if (pose === 'headbutt') {
      // 铁头功金光护罩
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(-6, -4, 18, Math.PI * 0.65, Math.PI * 1.45);
      ctx.stroke();
    }

    if (!pose) {
      ctx.fillStyle = '#fbbf24';
      ctx.font = 'bold 10px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(currentConfig.workerName || '我', 0, 44);
    }
    ctx.restore();
  }

  function drawCircularAvatar(img, x, y, radius, borderColor) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(img, x - radius, y - radius, radius * 2, radius * 2);
    ctx.restore();

    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.stroke();
  }

  function roundRect(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }

  let lastFrameTime = performance.now();
  function renderLoop(now) {
    const rawDt = Math.min(0.05, (now - lastFrameTime) / 1000);
    lastFrameTime = now;

    // 慢镜头与定格时间缩放
    let dt = rawDt;
    if (finisherState.active) {
      if (finisherState.phase === 'slowmo') dt = rawDt * 0.12;
      else if (finisherState.phase === 'hitstop') dt = 0;
    }

    animTime += dt;

    // 终结技状态机推进（使用 rawDt 确保慢镜头时长准确）
    if (finisherState.active) {
      finisherState.timer -= rawDt;
      if (finisherState.phase === 'dash') {
        const p = 1 - Math.max(0, finisherState.timer / 0.22);
        finisherState.workerX = WORKER_X + (BOSS_BASE_X + 66 - WORKER_X) * p;
        finisherState.workerY = WORKER_Y - Math.sin(p * Math.PI) * 26;
        finisherState.trails.push({ x: finisherState.workerX, y: finisherState.workerY, alpha: 0.55 });
        if (finisherState.trails.length > 6) finisherState.trails.shift();
        if (finisherState.timer <= 0) {
          finisherState.phase = 'slowmo';
          finisherState.timer = 0.82;
        }
      } else if (finisherState.phase === 'slowmo') {
        const p = 1 - Math.max(0, finisherState.timer / 0.82);
        finisherState.workerX = (BOSS_BASE_X + 66) + (BOSS_BASE_X + 26 - (BOSS_BASE_X + 66)) * p;
        finisherState.workerY = WORKER_Y - (1 - p) * 6;
        if (finisherState.timer <= 0) {
          finisherState.phase = 'hitstop';
          finisherState.timer = 0.14;
          finisherState.flashAlpha = 0.88;
        }
      } else if (finisherState.phase === 'hitstop') {
        finisherState.flashAlpha = Math.max(0, finisherState.flashAlpha - rawDt * 3.5);
        if (finisherState.timer <= 0) {
          triggerBossKO();
          finisherState.phase = 'return';
          finisherState.timer = 0.36;
          finisherState.trails = [];
        }
      } else if (finisherState.phase === 'return') {
        finisherState.flashAlpha = Math.max(0, finisherState.flashAlpha - rawDt * 4);
        const p = 1 - Math.max(0, finisherState.timer / 0.36);
        finisherState.workerX = (BOSS_BASE_X + 26) + (WORKER_X - (BOSS_BASE_X + 26)) * p;
        finisherState.workerY = WORKER_Y - Math.sin(p * Math.PI) * 24;
        if (finisherState.timer <= 0) {
          finisherState.active = false;
          finisherState.phase = 'idle';
          finisherState.workerX = WORKER_X;
          finisherState.workerY = WORKER_Y;
        }
      }
    }

    if (!finisherState.active && finisherState.flashAlpha > 0) {
      finisherState.flashAlpha = Math.max(0, finisherState.flashAlpha - rawDt * 2.5);
    }

    for (let i = finisherState.trails.length - 1; i >= 0; i--) {
      finisherState.trails[i].alpha -= rawDt * 2.2;
      if (finisherState.trails[i].alpha <= 0) finisherState.trails.splice(i, 1);
    }

    if (bossShakeTimer > 0) bossShakeTimer = Math.max(0, bossShakeTimer - dt);
    if (jarBounceTimer > 0) jarBounceTimer = Math.max(0, jarBounceTimer - dt);
    if (bossState.bruiseTimer > 0) bossState.bruiseTimer = Math.max(0, bossState.bruiseTimer - dt);
    if (bossState.hpBarTimer > 0) bossState.hpBarTimer = Math.max(0, bossState.hpBarTimer - dt);
    if (bossState.curseTimer > 0) bossState.curseTimer = Math.max(0, bossState.curseTimer - dt);
    if (bossState.rewardTimer > 0) bossState.rewardTimer = Math.max(0, bossState.rewardTimer - dt);
    if (bossState.koTimer > 0) {
      bossState.koTimer = Math.max(0, bossState.koTimer - dt);
      if (bossState.koTimer === 0) {
        rollNewBossHp();
        floatingTexts.push({
          x: BOSS_BASE_X + 24,
          y: 34,
          text: '💪 老板又站起来了!',
          life: 0,
          maxLife: 1.4,
          color: '#38bdf8',
          fontSize: 12,
        });
      }
    }
    if (bossState.koBannerTimer > 0) bossState.koBannerTimer = Math.max(0, bossState.koBannerTimer - dt);
    if (bossState.ghostHp > bossState.hp) {
      bossState.ghostHp = Math.max(bossState.hp, bossState.ghostHp - Math.max(200, bossState.maxHp * 0.6) * dt);
    }

    if (bossState.comboResetTimer > 0) {
      bossState.comboResetTimer -= dt;
      if (bossState.comboResetTimer <= 0) bossState.combo = 0;
    }

    // 老板弹簧物理回弹与撞墙反弹
    const springK = 140;
    const damping = 11;
    bossState.vx += (-springK * bossState.ox - damping * bossState.vx) * dt;
    bossState.vy += (-springK * bossState.oy - damping * bossState.vy) * dt;
    bossState.ox += bossState.vx * dt;
    bossState.oy += bossState.vy * dt;

    // 撞到左侧墙面弹回
    if (BOSS_BASE_X + bossState.ox < 24) {
      bossState.ox = 24 - BOSS_BASE_X;
      bossState.vx = Math.abs(bossState.vx) * 0.65;
    }
    if (BOSS_BASE_Y + bossState.oy < 26) {
      bossState.oy = 26 - BOSS_BASE_Y;
      bossState.vy = Math.abs(bossState.vy) * 0.65;
    }
    if (BOSS_BASE_Y + bossState.oy > H - 36) {
      bossState.oy = H - 36 - BOSS_BASE_Y;
      bossState.vy = -Math.abs(bossState.vy) * 0.65;
    }

    bossState.vAngle += (-120 * bossState.angle - 10 * bossState.vAngle) * dt;
    bossState.angle += bossState.vAngle * dt;

    ctx.clearRect(0, 0, W, H);

    // 慢镜头聚光灯镜头缩放（聚焦老板与打工人撞击点）
    const isSlowMoFocus = finisherState.active && (finisherState.phase === 'slowmo' || finisherState.phase === 'hitstop');
    ctx.save();
    if (isSlowMoFocus) {
      const zoom = finisherState.phase === 'hitstop' ? 1.18 : 1.13;
      ctx.translate(72, BOSS_BASE_Y);
      ctx.scale(zoom, zoom);
      ctx.translate(-72, -BOSS_BASE_Y);
    }

    // 传输虚线轨迹提示
    ctx.save();
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.16)';
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(86, BOSS_BASE_Y);
    ctx.quadraticCurveTo(162, 24, 224, JAR_Y);
    ctx.stroke();
    ctx.restore();

    // 1. 左侧老板与随机血条
    drawBoss(BOSS_BASE_X, BOSS_BASE_Y, bossShakeTimer);
    drawBossHpBar();

    // 2. 右侧玻璃金币杯
    const dailyProgress = currentSnapshot && currentSnapshot.perDay > 0
      ? currentSnapshot.todayEarned / currentSnapshot.perDay
      : 0.1;
    drawGlassJar(JAR_X, JAR_Y, dailyProgress, jarBounceTimer);

    // 慢镜头暗幕与漫画集中线
    if (isSlowMoFocus) {
      ctx.save();
      ctx.fillStyle = 'rgba(5, 8, 18, 0.58)';
      ctx.fillRect(-40, -40, W + 80, H + 80);

      // 漫画集中线
      ctx.strokeStyle = 'rgba(253, 224, 71, 0.35)';
      ctx.lineWidth = 1.4;
      const cx = BOSS_BASE_X + 16;
      const cy = BOSS_BASE_Y;
      for (let i = 0; i < 24; i++) {
        const a = (i * Math.PI * 2) / 24 + now * 0.002;
        const r1 = 44 + ((i * 13) % 18);
        const r2 = 240;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
        ctx.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 打工人高速残影
    for (const tr of finisherState.trails) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, tr.alpha * 0.55);
      drawWorker(tr.x, tr.y, finisherState.move.type);
      ctx.restore();
    }

    // 打工人本体（终结技中在动态坐标，平时在 WORKER_X）
    const activePose = finisherState.active && finisherState.phase !== 'return' ? finisherState.move.type : null;
    drawWorker(finisherState.active ? finisherState.workerX : WORKER_X, finisherState.active ? finisherState.workerY : WORKER_Y, activePose);

    // 3. 诅咒闪电绘制
    for (let i = lightningBolts.length - 1; i >= 0; i--) {
      const bolt = lightningBolts[i];
      bolt.life += dt;
      if (bolt.life >= bolt.maxLife) {
        lightningBolts.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.globalAlpha = 1 - bolt.life / bolt.maxLife;
      ctx.strokeStyle = '#e9d5ff';
      ctx.shadowColor = '#a855f7';
      ctx.shadowBlur = 10;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      bolt.pts.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
      ctx.stroke();
      ctx.restore();
    }

    // 4. 撞击爆炸闪光
    for (let i = impactFlashes.length - 1; i >= 0; i--) {
      const imp = impactFlashes[i];
      imp.life += dt;
      if (imp.life >= imp.maxLife) {
        impactFlashes.splice(i, 1);
        continue;
      }
      const p = imp.life / imp.maxLife;
      ctx.save();
      ctx.translate(imp.x, imp.y);
      ctx.globalAlpha = 1 - p;
      ctx.strokeStyle = imp.color;
      ctx.lineWidth = 2.5;
      const rInner = 8 + p * 10;
      const rOuter = 20 + p * 26;
      for (let k = 0; k < 8; k++) {
        const a = (k * Math.PI) / 4;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * rInner, Math.sin(a) * rInner);
        ctx.lineTo(Math.cos(a) * rOuter, Math.sin(a) * rOuter);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 5. 飞行武器
    for (let i = flyingWeapons.length - 1; i >= 0; i--) {
      const w = flyingWeapons[i];
      w.t += dt / w.duration;
      if (w.t >= 1) {
        flyingWeapons.splice(i, 1);
        continue;
      }
      const wx = w.sx + (w.tx - w.sx) * w.t;
      const wy = w.sy + (w.ty - w.sy) * w.t;
      ctx.save();
      ctx.translate(wx, wy);
      ctx.rotate(w.spin * w.t * Math.PI);
      ctx.font = `${w.size || 28}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(w.emoji, 0, 0);
      ctx.restore();
    }

    // 5.5 手枪/机关枪高速子弹
    for (let i = bullets.length - 1; i >= 0; i--) {
      const b = bullets[i];
      if (b.delay > 0) {
        b.delay -= dt;
        continue;
      }
      b.t += dt / b.duration;
      if (b.t >= 1) {
        bossState.vx = -160 - Math.random() * 80;
        bossState.vy = (Math.random() - 0.5) * 140;
        triggerCardEffect('shake-heavy');
        impactFlashes.push({
          x: b.tx, y: b.ty, life: 0, maxLife: 0.14, color: '#fde047',
        });
        applyHeavyDamage(b.dmg, '#fbbf24', false);
        bullets.splice(i, 1);
        continue;
      }
      const bx = b.sx + (b.tx - b.sx) * b.t;
      const by = b.sy + (b.ty - b.sy) * b.t;
      ctx.save();
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(bx + 14, by);
      ctx.lineTo(bx, by);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(bx, by, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 5.6 迫击炮 / 原子弹 / 东风导弹
    for (let i = heavyProjectiles.length - 1; i >= 0; i--) {
      const hp = heavyProjectiles[i];
      hp.t += dt / hp.duration;
      if (hp.t >= 1) {
        bossState.vx = -300;
        bossState.vy = -120;
        spawnExplosion(hp.tx, hp.ty, hp.type);
        applyHeavyDamage(hp.dmg, '#fde047', true);
        heavyProjectiles.splice(i, 1);
        continue;
      }
      const p = hp.t;
      const px = hp.sx + (hp.tx - hp.sx) * p;
      const py = hp.sy + (hp.ty - hp.sy) * p - Math.sin(p * Math.PI) * hp.arcHeight;

      // 尾焰烟雾粒子
      particles.push({
        x: px + (hp.type === 'missile' ? 10 : 0),
        y: py - 6,
        vx: (Math.random() - 0.5) * 30,
        vy: -20 - Math.random() * 20,
        life: 0,
        maxLife: 0.25,
        size: hp.type === 'nuke' ? 3 : 4,
        color: hp.type === 'missile' ? '#f97316' : '#cbd5e1',
      });

      ctx.save();
      ctx.translate(px, py);
      if (hp.type === 'missile') ctx.rotate(-2.55);
      ctx.font = hp.type === 'mortar' ? '26px sans-serif' : '34px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(hp.emoji, 0, 0);
      ctx.restore();

      if (hp.label) {
        ctx.save();
        ctx.fillStyle = '#fde047';
        ctx.font = 'bold 10px "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(hp.label, px, py - 20);
        ctx.restore();
      }
    }

    // 5.7 爆炸火球与核爆蘑菇云
    for (let i = explosions.length - 1; i >= 0; i--) {
      const ex = explosions[i];
      ex.life += rawDt;
      if (ex.life >= ex.maxLife) {
        explosions.splice(i, 1);
        continue;
      }
      const p = ex.life / ex.maxLife;
      ctx.save();
      if (ex.type === 'nuke') {
        const alpha = p < 0.7 ? 1 : 1 - (p - 0.7) / 0.3;
        ctx.globalAlpha = alpha;
        // 蘑菇云柱子
        const stemH = Math.min(54, p * 120);
        ctx.fillStyle = '#f97316';
        roundRect(ctx, ex.x - 10, ex.y - stemH, 20, stemH + 10, 6);
        ctx.fill();
        // 蘑菇云顶盖
        const capR = 16 + Math.min(28, p * 55);
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(ex.x, ex.y - stemH, capR, 0, Math.PI * 2);
        ctx.arc(ex.x - capR * 0.55, ex.y - stemH + 6, capR * 0.65, 0, Math.PI * 2);
        ctx.arc(ex.x + capR * 0.55, ex.y - stemH + 6, capR * 0.65, 0, Math.PI * 2);
        ctx.fill();
        // 顶部白亮核心
        ctx.fillStyle = 'rgba(254, 240, 138, 0.75)';
        ctx.beginPath();
        ctx.arc(ex.x, ex.y - stemH - 4, capR * 0.5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const r = (ex.type === 'missile' ? 48 : 34) * Math.sin(p * Math.PI * 0.85);
        ctx.globalAlpha = 1 - p;
        const grad = ctx.createRadialGradient(ex.x, ex.y, 2, ex.x, ex.y, Math.max(4, r));
        grad.addColorStop(0, '#fef08a');
        grad.addColorStop(0.5, '#f97316');
        grad.addColorStop(1, 'rgba(239, 68, 68, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(ex.x, ex.y, Math.max(4, r), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 6. 飞行金币
    for (let i = flyingCoins.length - 1; i >= 0; i--) {
      const c = flyingCoins[i];
      if (c.delay > 0) {
        c.delay -= dt;
        continue;
      }
      c.t += dt / c.duration;
      if (c.t >= 1) {
        spawnJarSplash(c.tx, c.ty - 14, c.isMilestone);
        flyingCoins.splice(i, 1);
        continue;
      }

      const p = c.t;
      const cx = c.sx + (c.tx - c.sx) * p;
      const cy = c.sy + (c.ty - c.sy) * p - Math.sin(p * Math.PI) * c.arcHeight;
      const scaleX = Math.max(0.25, Math.abs(Math.cos(p * Math.PI * 4 + c.spinOffset)));

      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(scaleX, 1);
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(0, 0, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = '#92400e';
      ctx.font = 'bold 8px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('¥', 0, 0.5);
      ctx.restore();
    }

    // 7. 粒子
    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.life += dt;
      if (pt.life >= pt.maxLife) {
        particles.splice(i, 1);
        continue;
      }
      pt.vy += 170 * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      ctx.fillStyle = pt.color;
      ctx.globalAlpha = 1 - pt.life / pt.maxLife;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // 8. 飘字提示
    for (let i = floatingTexts.length - 1; i >= 0; i--) {
      const ft = floatingTexts[i];
      ft.life += dt;
      if (ft.life >= ft.maxLife) {
        floatingTexts.splice(i, 1);
        continue;
      }
      const p = ft.life / ft.maxLife;
      ctx.save();
      ctx.globalAlpha = p < 0.7 ? 1 : 1 - (p - 0.7) / 0.3;
      ctx.fillStyle = ft.color;
      ctx.font = `bold ${ft.fontSize || 12}px "Microsoft YaHei", sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(ft.text, ft.x, ft.y - p * 22);
      ctx.restore();
    }

    // 9. 连击 Combo 计数器
    if (bossState.combo > 1) {
      ctx.save();
      const pulse = 1 + Math.sin(animTime * 20) * 0.06;
      ctx.translate(180, 38);
      ctx.scale(pulse, pulse);
      ctx.fillStyle = '#fde047';
      ctx.font = 'italic bold 14px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.shadowColor = 'rgba(239, 68, 68, 0.8)';
      ctx.shadowBlur = 6;
      ctx.fillText(`COMBO ×${bossState.combo}!`, 0, 0);
      ctx.restore();
    }

    // 10. 街机风 K.O.! 震撼大字
    if (bossState.koBannerTimer > 0) {
      const p = 1 - bossState.koBannerTimer / 1.6;
      const scale = p < 0.18 ? 0.6 + (p / 0.18) * 0.7 : 1.15;
      ctx.save();
      ctx.translate(W / 2, H / 2 - 6);
      ctx.scale(scale, scale);
      ctx.globalAlpha = p > 0.75 ? 1 - (p - 0.75) / 0.25 : 1;
      ctx.font = 'italic 900 38px "Microsoft YaHei", Impact, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#7f1d1d';
      ctx.strokeText('K.O.!', 0, 0);
      ctx.fillStyle = '#fde047';
      ctx.fillText('K.O.!', 0, 0);
      ctx.restore();
    }

    ctx.restore(); // 结束镜头缩放变换

    // 11. 必杀技横幅（不受镜头缩放影响，清晰居顶展示）
    if (isSlowMoFocus) {
      ctx.save();
      ctx.fillStyle = 'rgba(220, 38, 38, 0.88)';
      roundRect(ctx, W / 2 - 78, 8, 156, 22, 11);
      ctx.fill();
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = '#fef08a';
      ctx.font = 'italic bold 12px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(finisherState.move.title, W / 2, 19);
      ctx.restore();
    }

    // 12. 命中瞬间全屏闪白
    if (finisherState.flashAlpha > 0) {
      ctx.save();
      ctx.fillStyle = `rgba(255, 255, 255, ${finisherState.flashAlpha})`;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }

    requestAnimationFrame(renderLoop);
  }

  function applyConfig(cfg) {
    currentConfig = cfg || {};
    audioManager.updateConfig(currentConfig);
    elBtnMute.textContent = currentConfig.muted ? '🔇' : '🔊';
    elBtnMute.classList.toggle('muted', Boolean(currentConfig.muted));
    loadAvatarImage(currentConfig.bossAvatarPath, (img) => { bossImg = img; });
    loadAvatarImage(currentConfig.workerAvatarPath, (img) => { workerImg = img; });
  }

  function applySnapshot(snap) {
    if (!snap) return;
    currentSnapshot = snap;

    elStatusText.textContent = snap.statusText;
    elStatusDot.className = `status-dot ${snap.statusCode}`;
    elRateBadge.textContent = `¥${(snap.perMinute || 0).toFixed(2)}/分`;
    elTodayAmount.textContent = `¥${formatMoney(snap.todayEarned)}`;
    elMonthAmount.textContent = `¥${formatMoney(snap.monthEarned)}`;

    const pct = snap.isEarning ? Math.round((snap.minuteProgress || 0) * 100) : 0;
    elMinuteProgress.style.width = `${pct}%`;

    elBtnOvertime.classList.toggle('active', Boolean(snap.overtimeMode));
  }

  // 老板热点互动：直接点击触发胖揍，点击气泡按钮触发对应动作
  elBossHotspot.addEventListener('click', (e) => {
    const actBtn = e.target.closest('.boss-act-btn');
    if (actBtn) {
      e.stopPropagation();
      const action = actBtn.dataset.action;
      if (action === 'punch') performPunchBoss();
      else if (action === 'curse') performCurseBoss();
      else if (action === 'reward') performRewardBoss();
      return;
    }
    performPunchBoss();
  });

  // 顶部按钮事件
  elBtnOvertime.addEventListener('click', () => window.niumaAPI.toggleOvertime());
  elBtnMute.addEventListener('click', () => window.niumaAPI.toggleMute());
  elBtnSettings.addEventListener('click', () => window.niumaAPI.openSettings());
  elBtnHide.addEventListener('click', () => window.niumaAPI.hideWidget());

  elWidgetCard.addEventListener('mouseenter', () => window.niumaAPI.widgetHoverState(true));
  elWidgetCard.addEventListener('mouseleave', () => window.niumaAPI.widgetHoverState(false));

  let lastActivityNotify = 0;
  function notifyActivity() {
    const now = Date.now();
    if (now - lastActivityNotify > 500) {
      lastActivityNotify = now;
      window.niumaAPI.widgetUserActivity();
    }
  }
  elWidgetCard.addEventListener('mousemove', notifyActivity);
  elWidgetCard.addEventListener('mousedown', notifyActivity);
  window.addEventListener('keydown', notifyActivity);

  elWidgetCard.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    window.niumaAPI.openSettings();
  });

  window.niumaAPI.onSnapshot(applySnapshot);
  window.niumaAPI.onConfigUpdated(applyConfig);
  window.niumaAPI.onTriggerAnimation(spawnCoinAnimation);
  window.niumaAPI.onPlaySound((type) => audioManager.play(type));
  window.niumaAPI.onShowToast(showToast);

  window.niumaAPI.getInitialState().then(({ config, snapshot }) => {
    applyConfig(config);
    applySnapshot(snapshot);
    requestAnimationFrame(renderLoop);
  });
})();
