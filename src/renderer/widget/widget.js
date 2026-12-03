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
    combo: 0,
    comboResetTimer: 0,
  };

  function rollNewBossHp() {
    // 随机生成长短不一的血条：脆皮 1500 ~ 厚颜无耻 Boss 12000
    const maxHp = Math.round((1500 + Math.random() * 10500) / 100) * 100;
    const ratio = (maxHp - 1500) / 10500;
    const barWidth = Math.round(54 + ratio * 58); // 54px ~ 112px
    bossState.maxHp = maxHp;
    bossState.hp = maxHp;
    bossState.ghostHp = maxHp;
    bossState.barWidth = barWidth;
    bossState.bruiseTimer = 0;
    bossState.curseTimer = 0;
    bossState.koTimer = 0;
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

    // 物理击飞：向左上/左下狠狠撞去并旋转
    bossState.vx = -220 - Math.random() * 110;
    bossState.vy = (Math.random() - 0.5) * 200;
    bossState.vAngle = (Math.random() > 0.5 ? 1 : -1) * (10 + Math.random() * 6);

    triggerCardEffect('shake-heavy');
    audioManager.play('punch');

    // 飞出夸张大武器砸向老板（重型办公设备冲击力更强、伤害更高）
    const weapon = PUNCH_WEAPONS[Math.floor(Math.random() * PUNCH_WEAPONS.length)];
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

    // 计算真实扣血伤害（重型设备 + 连击加成）
    const baseDmg = weapon.heavy ? 480 + Math.random() * 380 : 180 + Math.random() * 240;
    const dmg = Math.round(baseDmg * (1 + Math.min(2, bossState.combo * 0.08)));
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

    if (bossState.hp <= 0) {
      triggerBossKO();
      return;
    }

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

  // ==================== 角色与舞台绘制 ====================

  function drawBossHpBar() {
    const barW = bossState.barWidth;
    const barH = 7;
    const x = Math.max(8, BOSS_BASE_X - barW / 2 + 8);
    const y = 6;

    const hpRatio = Math.max(0, Math.min(1, bossState.hp / bossState.maxHp));
    const ghostRatio = Math.max(0, Math.min(1, bossState.ghostHp / bossState.maxHp));

    ctx.save();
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

      // 表情渲染（优先级：受伤 > 诅咒 > 奖赏 > 掏钱 > 普通）
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 1.8;
      ctx.lineCap = 'round';

      if (isBruised) {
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

  function drawWorker(x, y) {
    ctx.save();
    const bob = Math.sin(animTime * 3) * 1.4;
    ctx.translate(x, y + bob);

    if (workerImg) {
      drawCircularAvatar(workerImg, 0, 0, 20, '#fbbf24');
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

      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 3, 4, 0.1 * Math.PI, 0.9 * Math.PI);
      ctx.stroke();
    }

    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 10px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(currentConfig.workerName || '我', 0, 44);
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
    const dt = Math.min(0.05, (now - lastFrameTime) / 1000);
    lastFrameTime = now;
    animTime += dt;

    if (bossShakeTimer > 0) bossShakeTimer = Math.max(0, bossShakeTimer - dt);
    if (jarBounceTimer > 0) jarBounceTimer = Math.max(0, jarBounceTimer - dt);
    if (bossState.bruiseTimer > 0) bossState.bruiseTimer = Math.max(0, bossState.bruiseTimer - dt);
    if (bossState.curseTimer > 0) bossState.curseTimer = Math.max(0, bossState.curseTimer - dt);
    if (bossState.rewardTimer > 0) bossState.rewardTimer = Math.max(0, bossState.rewardTimer - dt);
    if (bossState.koTimer > 0) {
      bossState.koTimer = Math.max(0, bossState.koTimer - dt);
      if (bossState.koTimer === 0) {
        rollNewBossHp();
        floatingTexts.push({
          x: BOSS_BASE_X + 20,
          y: 34,
          text: '💼 新老板空降!',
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

    // 2. 右侧玻璃金币杯 & 打工人
    const dailyProgress = currentSnapshot && currentSnapshot.perDay > 0
      ? currentSnapshot.todayEarned / currentSnapshot.perDay
      : 0.1;
    drawGlassJar(JAR_X, JAR_Y, dailyProgress, jarBounceTimer);
    drawWorker(WORKER_X, WORKER_Y);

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
      ctx.translate(154, 24);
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

  document.getElementById('widgetCard').addEventListener('contextmenu', (e) => {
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
