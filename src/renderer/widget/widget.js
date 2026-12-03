(function () {
  const audioManager = new window.AudioManager();

  const canvas = document.getElementById('stageCanvas');
  const ctx = canvas.getContext('2d');
  // 高分屏 DPR 适配
  const dpr = window.devicePixelRatio || 1;
  const W = 336;
  const H = 96;
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  ctx.scale(dpr, dpr);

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

  let currentConfig = {};
  let currentSnapshot = null;
  let bossImg = null;
  let workerImg = null;
  let toastTimer = null;

  // 动画实体
  const flyingCoins = [];
  const particles = [];
  const floatingTexts = [];
  let bossShakeTimer = 0; // >0 时老板做出肉痛掏钱抖动
  let jarBounceTimer = 0; // >0 时玻璃杯弹跳
  let animTime = 0;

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

  function spawnCoinAnimation({ count = 1, label = '', isMilestone = false }) {
    bossShakeTimer = isMilestone ? 0.8 : 0.45;

    const startX = 56;
    const startY = 48;
    const targetX = 232;
    const targetY = 58;

    for (let i = 0; i < count; i++) {
      const delay = i * (isMilestone ? 0.045 : 0.08);
      flyingCoins.push({
        delay,
        t: 0,
        duration: isMilestone ? 0.55 + Math.random() * 0.2 : 0.62,
        sx: startX + (Math.random() - 0.5) * 10,
        sy: startY + (Math.random() - 0.5) * 8,
        tx: targetX + (Math.random() - 0.5) * 16,
        ty: targetY + (Math.random() - 0.5) * 6,
        arcHeight: 34 + Math.random() * (isMilestone ? 26 : 12),
        spinOffset: Math.random() * Math.PI * 2,
        isMilestone,
      });
    }

    if (label) {
      floatingTexts.push({
        x: targetX,
        y: 30,
        text: label,
        life: 0,
        maxLife: isMilestone ? 1.8 : 1.2,
        color: isMilestone ? '#fde047' : '#fbbf24',
      });
    }
  }

  function spawnJarSplash(x, y, isMilestone) {
    jarBounceTimer = 0.28;
    const count = isMilestone ? 10 : 5;
    const colors = ['#fde047', '#f59e0b', '#fb7185', '#38bdf8', '#34d399'];
    for (let i = 0; i < count; i++) {
      const angle = -Math.PI * (0.15 + Math.random() * 0.7);
      const speed = 35 + Math.random() * (isMilestone ? 75 : 45);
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

  // 绘制 Q 版老板（或自定义头像）
  function drawBoss(x, y, shakeAmount) {
    ctx.save();
    const ox = shakeAmount > 0 ? Math.sin(animTime * 45) * 2.5 : 0;
    const oy = shakeAmount > 0 ? Math.abs(Math.cos(animTime * 35)) * -2 : Math.sin(animTime * 2.2) * 1.2;
    ctx.translate(x + ox, y + oy);

    if (bossImg) {
      drawCircularAvatar(bossImg, 0, 0, 22, shakeAmount > 0 ? '#ef4444' : '#9ca3af');
    } else {
      // Q 版老板卡通形象：西装 + 领带 + 肉痛/淡定表情
      ctx.fillStyle = '#334155';
      roundRect(ctx, -18, 12, 36, 22, 8);
      ctx.fill();

      // 领带
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.moveTo(0, 14);
      ctx.lineTo(-4, 24);
      ctx.lineTo(0, 32);
      ctx.lineTo(4, 24);
      ctx.closePath();
      ctx.fill();

      // 头部
      ctx.fillStyle = '#fed7aa';
      ctx.beginPath();
      ctx.arc(0, -2, 16, 0, Math.PI * 2);
      ctx.fill();

      // 稀疏地中海发型
      ctx.fillStyle = '#475569';
      ctx.beginPath();
      ctx.arc(-13, -6, 5, 0, Math.PI * 2);
      ctx.arc(13, -6, 5, 0, Math.PI * 2);
      ctx.fill();

      // 眼睛 & 表情（掏钱时变成 >_< 肉痛表情 + 冒冷汗）
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 1.8;
      ctx.lineCap = 'round';
      if (shakeAmount > 0) {
        // 肉痛皱眉 >_<
        ctx.beginPath();
        ctx.moveTo(-8, -5);
        ctx.lineTo(-4, -3);
        ctx.lineTo(-8, -1);
        ctx.moveTo(8, -5);
        ctx.lineTo(4, -3);
        ctx.lineTo(8, -1);
        ctx.stroke();

        // O型嘴
        ctx.beginPath();
        ctx.arc(0, 5, 3, 0, Math.PI * 2);
        ctx.stroke();

        // 冷汗滴
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(14, -8, 2.5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // 平常眯眼盯梢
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

    // 名字标签
    ctx.fillStyle = '#9ca3af';
    ctx.font = '10px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(currentConfig.bossName || '老板', 0, 44);
    ctx.restore();
  }

  // 绘制玻璃金币杯
  function drawGlassJar(x, y, fillRatio, bounce) {
    ctx.save();
    const scaleY = bounce > 0 ? 1 - Math.sin((bounce / 0.28) * Math.PI) * 0.1 : 1;
    const scaleX = bounce > 0 ? 1 + Math.sin((bounce / 0.28) * Math.PI) * 0.08 : 1;
    ctx.translate(x, y + 22);
    ctx.scale(scaleX, scaleY);
    ctx.translate(0, -22);

    const jarW = 40;
    const jarH = 44;
    const left = -jarW / 2;
    const top = -jarH / 2;

    // 杯内金币水位填充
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

    // 堆叠小金币纹理
    ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
    for (let cy = fillTop + 5; cy < top + jarH - 4; cy += 7) {
      for (let cx = left + 8; cx < left + jarW - 6; cx += 11) {
        ctx.beginPath();
        ctx.ellipse(cx + (cy % 2) * 2, cy, 4.5, 2.2, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    // 玻璃杯外壳与高光
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.72)';
    ctx.lineWidth = 2;
    roundRect(ctx, left, top, jarW, jarH, 9);
    ctx.stroke();

    // 杯口椭圆
    ctx.beginPath();
    ctx.ellipse(0, top + 1, jarW / 2 - 1, 4, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(186, 230, 253, 0.14)';
    ctx.fill();
    ctx.stroke();

    // 左侧玻璃反光条
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(left + 5, top + 10);
    ctx.lineTo(left + 5, top + jarH - 10);
    ctx.stroke();

    ctx.restore();
  }

  // 绘制 Q 版打工人（或自定义头像）
  function drawWorker(x, y) {
    ctx.save();
    const bob = Math.sin(animTime * 3) * 1.4;
    ctx.translate(x, y + bob);

    if (workerImg) {
      drawCircularAvatar(workerImg, 0, 0, 20, '#fbbf24');
    } else {
      // 身体（卫衣）
      ctx.fillStyle = '#0ea5e9';
      roundRect(ctx, -16, 12, 32, 22, 8);
      ctx.fill();

      // 头部
      ctx.fillStyle = '#ffedd5';
      ctx.beginPath();
      ctx.arc(0, -2, 15, 0, Math.PI * 2);
      ctx.fill();

      // 头发
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.arc(0, -6, 15, Math.PI, Math.PI * 2);
      ctx.fill();

      // 开心亮晶晶眼睛
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.arc(-5, -2, 2, 0, Math.PI * 2);
      ctx.arc(5, -2, 2, 0, Math.PI * 2);
      ctx.fill();

      // 腮红
      ctx.fillStyle = 'rgba(251, 113, 133, 0.45)';
      ctx.beginPath();
      ctx.arc(-9, 2, 2.5, 0, Math.PI * 2);
      ctx.arc(9, 2, 2.5, 0, Math.PI * 2);
      ctx.fill();

      // 微笑嘴型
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

    ctx.clearRect(0, 0, W, H);

    // 绘制传输虚线轨迹提示
    ctx.save();
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.15)';
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(76, 48);
    ctx.quadraticCurveTo(145, 16, 210, 48);
    ctx.stroke();
    ctx.restore();

    // 1. 左侧老板
    drawBoss(44, 42, bossShakeTimer);

    // 2. 右侧玻璃金币杯 & 打工人
    const dailyProgress = currentSnapshot && currentSnapshot.perDay > 0
      ? currentSnapshot.todayEarned / currentSnapshot.perDay
      : 0.1;
    drawGlassJar(232, 46, dailyProgress, jarBounceTimer);
    drawWorker(292, 42);

    // 3. 飞行中的金币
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

    // 4. 溅射粒子
    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.life += dt;
      if (pt.life >= pt.maxLife) {
        particles.splice(i, 1);
        continue;
      }
      pt.vy += 160 * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      const alpha = 1 - pt.life / pt.maxLife;
      ctx.fillStyle = pt.color;
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // 5. 飘字提示 (+¥1.44 / 突破¥100!)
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
      ctx.font = 'bold 12px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(ft.text, ft.x, ft.y - p * 20);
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

  // 按钮事件绑定
  elBtnOvertime.addEventListener('click', () => window.niumaAPI.toggleOvertime());
  elBtnMute.addEventListener('click', () => window.niumaAPI.toggleMute());
  elBtnSettings.addEventListener('click', () => window.niumaAPI.openSettings());
  elBtnHide.addEventListener('click', () => window.niumaAPI.hideWidget());

  // 右键打开设置
  document.getElementById('widgetCard').addEventListener('contextmenu', (e) => {
    e.preventDefault();
    window.niumaAPI.openSettings();
  });

  // 订阅主进程事件
  window.niumaAPI.onSnapshot(applySnapshot);
  window.niumaAPI.onConfigUpdated(applyConfig);
  window.niumaAPI.onTriggerAnimation(spawnCoinAnimation);
  window.niumaAPI.onPlaySound((type) => audioManager.play(type));
  window.niumaAPI.onShowToast(showToast);

  // 初始化拉取状态并启动动画循环
  window.niumaAPI.getInitialState().then(({ config, snapshot }) => {
    applyConfig(config);
    applySnapshot(snapshot);
    requestAnimationFrame(renderLoop);
  });
})();
