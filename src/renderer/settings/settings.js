(function () {
  let config = {};

  // Tab 切换
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
      document.querySelectorAll('.panel').forEach((p) => p.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById(`tab-${btn.dataset.tab}`).classList.add('active');
    });
  });

  const el = (id) => document.getElementById(id);

  function updateRatePreview() {
    const salary = Number(el('monthlySalary').value) || 0;
    const days = Math.max(1, Number(el('workDaysPerMonth').value) || 21.75);
    const [sh, sm] = (el('workStartTime').value || '09:00').split(':').map(Number);
    const [eh, em] = (el('workEndTime').value || '18:00').split(':').map(Number);
    let mins = Math.max(60, (eh * 60 + em) - (sh * 60 + sm));
    if (el('enableLunchBreak').checked) {
      const [lsh, lsm] = (el('lunchStartTime').value || '12:00').split(':').map(Number);
      const [leh, lem] = (el('lunchEndTime').value || '13:00').split(':').map(Number);
      const overlap = Math.max(0, Math.min(eh * 60 + em, leh * 60 + lem) - Math.max(sh * 60 + sm, lsh * 60 + lsm));
      mins = Math.max(60, mins - overlap);
    }
    const totalMins = days * mins;
    const perMin = salary / totalMins;
    const perHour = perMin * 60;
    const perDay = salary / days;
    el('ratePreview').textContent = `每分钟 ¥${perMin.toFixed(2)} · 每小时 ¥${perHour.toFixed(2)} · 每日 ¥${perDay.toFixed(2)}`;
  }

  function renderForm(cfg) {
    config = { ...cfg };

    el('monthlySalary').value = cfg.monthlySalary ?? 15000;
    el('workDaysPerMonth').value = cfg.workDaysPerMonth ?? 21.75;
    el('workStartTime').value = cfg.workStartTime || '09:00';
    el('workEndTime').value = cfg.workEndTime || '18:00';
    el('enableLunchBreak').checked = Boolean(cfg.enableLunchBreak);
    el('lunchStartTime').value = cfg.lunchStartTime || '12:00';
    el('lunchEndTime').value = cfg.lunchEndTime || '13:00';
    el('lunchTimesRow').style.opacity = cfg.enableLunchBreak ? '1' : '0.45';

    const workDays = new Set(cfg.workDaysOfWeek || [1, 2, 3, 4, 5]);
    document.querySelectorAll('.day-chip').forEach((chip) => {
      chip.classList.toggle('active', workDays.has(Number(chip.dataset.day)));
    });

    el('bossName').value = cfg.bossName || '老板';
    el('workerName').value = cfg.workerName || '我';
    el('bossAvatarLabel').textContent = cfg.bossAvatarPath || '使用内置 Q 版卡通老板';
    el('workerAvatarLabel').textContent = cfg.workerAvatarPath || '使用内置 Q 版打工人';

    el('muted').checked = Boolean(cfg.muted);
    el('volume').value = cfg.volume ?? 0.75;
    el('volumeLabel').textContent = `${Math.round((cfg.volume ?? 0.75) * 100)}%`;
    el('minuteSoundLabel').textContent = cfg.minuteSoundPath || '使用内置玻璃杯合成音效';
    el('milestoneSoundLabel').textContent = cfg.milestoneSoundPath || '使用内置欢呼合成音效';
    el('dailyMilestoneStep').value = cfg.dailyMilestoneStep ?? 100;
    el('monthlyMilestoneStep').value = cfg.monthlyMilestoneStep ?? 1000;

    el('alwaysOnTop').checked = Boolean(cfg.alwaysOnTop);
    el('bossKey').value = cfg.bossKey || 'CommandOrControl+Shift+H';
    el('enableSpiderHide').checked = cfg.enableSpiderHide !== false;
    el('cowActionTheme').value = cfg.cowActionTheme || 'keyboard';
    el('anchorTriggerMode').value = cfg.anchorTriggerMode || 'dblclick_or_longpress';
    el('slideMode').value = cfg.slideMode || 'spring';
    el('autoRetract').checked = cfg.autoRetract !== false;
    el('retractDelayMs').value = cfg.retractDelayMs ?? 15000;

    updateRatePreview();
  }

  async function saveForm() {
    const workDaysOfWeek = Array.from(document.querySelectorAll('.day-chip.active')).map((c) => Number(c.dataset.day));
    const partial = {
      monthlySalary: Number(el('monthlySalary').value) || 0,
      workDaysPerMonth: Number(el('workDaysPerMonth').value) || 21.75,
      workStartTime: el('workStartTime').value || '09:00',
      workEndTime: el('workEndTime').value || '18:00',
      enableLunchBreak: el('enableLunchBreak').checked,
      lunchStartTime: el('lunchStartTime').value || '12:00',
      lunchEndTime: el('lunchEndTime').value || '13:00',
      workDaysOfWeek,
      bossName: el('bossName').value.trim() || '老板',
      workerName: el('workerName').value.trim() || '我',
      bossAvatarPath: config.bossAvatarPath || '',
      workerAvatarPath: config.workerAvatarPath || '',
      muted: el('muted').checked,
      volume: Number(el('volume').value),
      minuteSoundPath: config.minuteSoundPath || '',
      milestoneSoundPath: config.milestoneSoundPath || '',
      dailyMilestoneStep: Math.max(1, Number(el('dailyMilestoneStep').value) || 100),
      monthlyMilestoneStep: Math.max(10, Number(el('monthlyMilestoneStep').value) || 1000),
      alwaysOnTop: el('alwaysOnTop').checked,
      bossKey: el('bossKey').value.trim() || 'CommandOrControl+Shift+H',
      enableSpiderHide: el('enableSpiderHide').checked,
      cowActionTheme: el('cowActionTheme').value || 'keyboard',
      anchorTriggerMode: el('anchorTriggerMode').value || 'dblclick_or_longpress',
      slideMode: el('slideMode').value || 'spring',
      autoRetract: el('autoRetract').checked,
      retractDelayMs: Math.max(3000, Number(el('retractDelayMs').value) || 15000),
    };

    const updated = await window.niumaAPI.updateConfig(partial);
    config = updated;
    el('saveStatus').textContent = '✅ 已保存并实时生效';
    setTimeout(() => {
      el('saveStatus').textContent = '修改后自动保存并实时生效';
    }, 2000);
  }

  function renderPlugins(list) {
    const container = el('pluginList');
    container.innerHTML = '';
    if (!list || list.length === 0) {
      container.innerHTML = '<p class="hint">暂无发现插件，可点击上方“打开插件目录”添加 .js 插件。</p>';
      return;
    }

    list.forEach((p) => {
      const item = document.createElement('div');
      item.className = 'plugin-item';
      item.innerHTML = `
        <div class="plugin-meta">
          <div class="plugin-name">${p.name} <small style="color:#9ca3af;font-weight:400;">v${p.version} (${p.fileName})</small></div>
          <div class="plugin-desc">${p.description}</div>
          ${p.error ? `<div class="plugin-error">加载错误: ${p.error}</div>` : ''}
        </div>
        <label class="checkbox-label">
          <input type="checkbox" ${p.enabled ? 'checked' : ''} />
          <span>启用</span>
        </label>
      `;
      const checkbox = item.querySelector('input[type="checkbox"]');
      checkbox.addEventListener('change', async () => {
        const nextList = await window.niumaAPI.togglePlugin(p.fileName, checkbox.checked);
        renderPlugins(nextList);
      });
      container.appendChild(item);
    });
  }

  // 星期选择
  document.querySelectorAll('.day-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      chip.classList.toggle('active');
      saveForm();
    });
  });

  // 实时预览与自动保存
  ['monthlySalary', 'workDaysPerMonth', 'workStartTime', 'workEndTime', 'lunchStartTime', 'lunchEndTime', 'enableLunchBreak'].forEach((id) => {
    el(id).addEventListener('input', () => {
      el('lunchTimesRow').style.opacity = el('enableLunchBreak').checked ? '1' : '0.45';
      updateRatePreview();
    });
    el(id).addEventListener('change', saveForm);
  });

  ['bossName', 'workerName', 'muted', 'dailyMilestoneStep', 'monthlyMilestoneStep', 'alwaysOnTop', 'bossKey', 'enableSpiderHide', 'cowActionTheme', 'anchorTriggerMode', 'slideMode', 'autoRetract', 'retractDelayMs'].forEach((id) => {
    el(id).addEventListener('change', saveForm);
  });

  el('volume').addEventListener('input', () => {
    el('volumeLabel').textContent = `${Math.round(Number(el('volume').value) * 100)}%`;
  });
  el('volume').addEventListener('change', saveForm);

  // 文件选择按钮
  const imageFilter = [{ name: '图片文件', extensions: ['png', 'jpg', 'jpeg', 'gif', 'webp'] }];
  const audioFilter = [{ name: '音频文件', extensions: ['mp3', 'wav', 'ogg', 'm4a'] }];

  el('btnPickBossAvatar').addEventListener('click', async () => {
    const file = await window.niumaAPI.selectFile({ title: '选择老板头像', filters: imageFilter });
    if (file) {
      config.bossAvatarPath = file;
      el('bossAvatarLabel').textContent = file;
      await saveForm();
    }
  });
  el('btnClearBossAvatar').addEventListener('click', async () => {
    config.bossAvatarPath = '';
    el('bossAvatarLabel').textContent = '使用内置 Q 版卡通老板';
    await saveForm();
  });

  el('btnPickWorkerAvatar').addEventListener('click', async () => {
    const file = await window.niumaAPI.selectFile({ title: '选择我的头像', filters: imageFilter });
    if (file) {
      config.workerAvatarPath = file;
      el('workerAvatarLabel').textContent = file;
      await saveForm();
    }
  });
  el('btnClearWorkerAvatar').addEventListener('click', async () => {
    config.workerAvatarPath = '';
    el('workerAvatarLabel').textContent = '使用内置 Q 版打工人';
    await saveForm();
  });

  el('btnPickMinuteSound').addEventListener('click', async () => {
    const file = await window.niumaAPI.selectFile({ title: '选择每分钟进账音效', filters: audioFilter });
    if (file) {
      config.minuteSoundPath = file;
      el('minuteSoundLabel').textContent = file;
      await saveForm();
    }
  });
  el('btnClearMinuteSound').addEventListener('click', async () => {
    config.minuteSoundPath = '';
    el('minuteSoundLabel').textContent = '使用内置玻璃杯合成音效';
    await saveForm();
  });

  el('btnPickMilestoneSound').addEventListener('click', async () => {
    const file = await window.niumaAPI.selectFile({ title: '选择里程碑欢呼音效', filters: audioFilter });
    if (file) {
      config.milestoneSoundPath = file;
      el('milestoneSoundLabel').textContent = file;
      await saveForm();
    }
  });
  el('btnClearMilestoneSound').addEventListener('click', async () => {
    config.milestoneSoundPath = '';
    el('milestoneSoundLabel').textContent = '使用内置欢呼合成音效';
    await saveForm();
  });

  el('btnTestMinute').addEventListener('click', () => window.niumaAPI.testAnimation('minute'));
  el('btnTestMilestone').addEventListener('click', () => window.niumaAPI.testAnimation('milestone'));

  el('btnReloadPlugins').addEventListener('click', async () => {
    const list = await window.niumaAPI.reloadPlugins();
    renderPlugins(list);
  });
  el('btnOpenPluginsDir').addEventListener('click', () => window.niumaAPI.openPluginsDir());
  el('btnSave').addEventListener('click', saveForm);

  // 版本与自动更新
  let latestUpdateInfo = null;
  async function runCheckUpdate(silent = false) {
    if (!silent) el('updateStatusText').textContent = '正在连接 GitHub 检查更新...';
    const res = await window.niumaAPI.checkUpdate();
    latestUpdateInfo = res;
    if (!res.ok) {
      el('updateStatusText').textContent = `检查失败: ${res.error}`;
      return;
    }
    if (res.hasUpdate) {
      el('updateStatusText').textContent = `🎉 发现新版本 v${res.latestVersion}（当前 v${res.currentVersion}）`;
      el('btnApplyUpdate').style.display = res.canGitPull ? 'inline-block' : 'none';
      el('btnOpenRelease').style.display = 'inline-block';
    } else {
      el('updateStatusText').textContent = `✅ 当前已是最新版本 v${res.currentVersion}`;
      el('btnApplyUpdate').style.display = 'none';
      el('btnOpenRelease').style.display = 'none';
    }
  }

  el('btnCheckUpdate').addEventListener('click', () => runCheckUpdate(false));
  el('btnApplyUpdate').addEventListener('click', async () => {
    el('updateStatusText').textContent = '正在拉取最新代码，即将重启...';
    const res = await window.niumaAPI.applyUpdate();
    if (!res.ok) {
      el('updateStatusText').textContent = `更新失败: ${res.error}`;
    }
  });
  el('btnOpenRelease').addEventListener('click', () => {
    if (latestUpdateInfo?.downloadUrl) {
      window.niumaAPI.openExternalUrl(latestUpdateInfo.downloadUrl);
    }
  });

  window.niumaAPI.onConfigUpdated(renderForm);

  Promise.all([window.niumaAPI.getInitialState(), window.niumaAPI.getPlugins()]).then(([{ config: initCfg }, plugins]) => {
    renderForm(initCfg);
    renderPlugins(plugins);
    runCheckUpdate(true);
  });
})();
