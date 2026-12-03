/**
 * 高精度实时计薪引擎（纯函数，主进程与渲染进程均可复用）
 */

/**
 * 将 "HH:mm" 解析为当天从 00:00 起的分钟数
 * @param {string} hhmm
 * @returns {number}
 */
function parseTimeToMinutes(hhmm) {
  if (!hhmm || typeof hhmm !== 'string') return 0;
  const [h, m] = hhmm.split(':').map(Number);
  return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
}

/**
 * 计算单日有效工作总秒数（扣除午休重叠部分）
 * @param {object} config
 * @returns {number}
 */
function getDailyWorkSeconds(config) {
  const startMin = parseTimeToMinutes(config.workStartTime);
  const endMin = parseTimeToMinutes(config.workEndTime);
  if (endMin <= startMin) return 8 * 3600; // 兜底 8 小时

  let totalMin = endMin - startMin;
  if (config.enableLunchBreak) {
    const lunchStart = parseTimeToMinutes(config.lunchStartTime);
    const lunchEnd = parseTimeToMinutes(config.lunchEndTime);
    const overlapStart = Math.max(startMin, lunchStart);
    const overlapEnd = Math.min(endMin, lunchEnd);
    if (overlapEnd > overlapStart) {
      totalMin -= overlapEnd - overlapStart;
    }
  }
  return Math.max(60, totalMin * 60);
}

/**
 * 计算当天在指定时刻（精确到秒）已经累计的工作秒数
 * @param {object} config
 * @param {Date} now
 * @returns {{ workedSeconds: number, inWorkWindow: boolean, inLunchBreak: boolean }}
 */
function getTodayWorkedSeconds(config, now) {
  const dayOfWeek = now.getDay();
  const isWorkDay = Array.isArray(config.workDaysOfWeek)
    ? config.workDaysOfWeek.includes(dayOfWeek)
    : dayOfWeek >= 1 && dayOfWeek <= 5;

  const startSec = parseTimeToMinutes(config.workStartTime) * 60;
  const endSec = parseTimeToMinutes(config.workEndTime) * 60;
  const currentSec = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();

  if (!isWorkDay) {
    return { workedSeconds: 0, inWorkWindow: false, inLunchBreak: false };
  }

  if (currentSec < startSec) {
    return { workedSeconds: 0, inWorkWindow: false, inLunchBreak: false };
  }

  const effectiveSec = Math.min(currentSec, endSec);
  let worked = Math.max(0, effectiveSec - startSec);
  let inLunchBreak = false;

  if (config.enableLunchBreak) {
    const lunchStartSec = parseTimeToMinutes(config.lunchStartTime) * 60;
    const lunchEndSec = parseTimeToMinutes(config.lunchEndTime) * 60;
    const overlapStart = Math.max(startSec, lunchStartSec);
    const overlapEnd = Math.min(endSec, lunchEndSec);

    if (overlapEnd > overlapStart) {
      if (effectiveSec > overlapStart) {
        worked -= Math.min(effectiveSec, overlapEnd) - overlapStart;
      }
      if (currentSec >= overlapStart && currentSec < overlapEnd) {
        inLunchBreak = true;
      }
    }
  }

  const inWorkWindow = currentSec >= startSec && currentSec < endSec && !inLunchBreak;
  return { workedSeconds: Math.max(0, worked), inWorkWindow, inLunchBreak };
}

/**
 * 统计本月截至昨天（不含今天）已经历的工作日天数
 * @param {object} config
 * @param {Date} now
 * @returns {number}
 */
function getPastWorkDaysInMonth(config, now) {
  const year = now.getFullYear();
  const month = now.getMonth();
  const todayDate = now.getDate();
  const workDays = Array.isArray(config.workDaysOfWeek)
    ? config.workDaysOfWeek
    : [1, 2, 3, 4, 5];

  let count = 0;
  for (let d = 1; d < todayDate; d++) {
    const date = new Date(year, month, d);
    if (workDays.includes(date.getDay())) {
      count += 1;
    }
  }
  return count;
}

/**
 * 计算当前时刻的完整薪资快照
 * @param {object} config 配置对象
 * @param {Date} now 当前时间
 * @param {object} runtimeState 运行时状态 { overtimeMode: boolean, overtimeSeconds: number }
 * @returns {object} 薪资快照
 */
function calculateSalarySnapshot(config, now = new Date(), runtimeState = {}) {
  const monthlySalary = Math.max(0, Number(config.monthlySalary) || 0);
  const workDaysPerMonth = Math.max(1, Number(config.workDaysPerMonth) || 21.75);
  const dailyWorkSeconds = getDailyWorkSeconds(config);
  const monthlyWorkSeconds = workDaysPerMonth * dailyWorkSeconds;

  const perSecond = monthlySalary / monthlyWorkSeconds;
  const perMinute = perSecond * 60;
  const perHour = perSecond * 3600;
  const perDay = monthlySalary / workDaysPerMonth;

  const { workedSeconds, inWorkWindow, inLunchBreak } = getTodayWorkedSeconds(config, now);
  const overtimeMode = Boolean(runtimeState.overtimeMode);
  const overtimeSeconds = Math.max(0, Number(runtimeState.overtimeSeconds) || 0);

  const isEarning = inWorkWindow || overtimeMode;
  const totalTodaySeconds = workedSeconds + overtimeSeconds;

  const todayEarned = totalTodaySeconds * perSecond;
  const pastWorkDays = getPastWorkDaysInMonth(config, now);
  const monthEarned = pastWorkDays * perDay + todayEarned;

  let statusText = '搬砖中';
  let statusCode = 'working';
  if (overtimeMode && !inWorkWindow) {
    statusText = '加班加薪中';
    statusCode = 'overtime';
  } else if (inLunchBreak) {
    statusText = '午休回血中';
    statusCode = 'lunch';
  } else if (!inWorkWindow) {
    statusText = '已下班/休息';
    statusCode = 'off';
  }

  return {
    isEarning,
    overtimeMode,
    inWorkWindow,
    inLunchBreak,
    statusCode,
    statusText,
    perSecond,
    perMinute,
    perHour,
    perDay,
    todayWorkedSeconds: totalTodaySeconds,
    todayEarned,
    monthEarned,
    // 当前分钟内已过去的秒数比例 (0 ~ 1)
    minuteProgress: (now.getSeconds() % 60) / 60,
    timestamp: now.getTime(),
  };
}

module.exports = {
  parseTimeToMinutes,
  getDailyWorkSeconds,
  getTodayWorkedSeconds,
  getPastWorkDaysInMonth,
  calculateSalarySnapshot,
};
