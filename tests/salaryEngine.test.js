const assert = require('assert');
const {
  parseTimeToMinutes,
  getDailyWorkSeconds,
  getTodayWorkedSeconds,
  calculateSalarySnapshot,
} = require('../src/shared/salaryEngine');
const { DEFAULT_CONFIG } = require('../src/shared/defaultConfig');

function runTests() {
  // 1. 时间解析
  assert.strictEqual(parseTimeToMinutes('09:30'), 570);
  assert.strictEqual(parseTimeToMinutes('18:00'), 1080);

  // 2. 单日有效工作秒数（09:00 - 18:00 扣 1 小时午休 = 8 小时 = 28800 秒）
  const dailySec = getDailyWorkSeconds(DEFAULT_CONFIG);
  assert.strictEqual(dailySec, 8 * 3600);

  // 3. 工作日 10:00（周一 2026-11-30 10:00:00）
  const monday10am = new Date(2026, 10, 30, 10, 0, 0);
  const worked10am = getTodayWorkedSeconds(DEFAULT_CONFIG, monday10am);
  assert.strictEqual(worked10am.inWorkWindow, true);
  assert.strictEqual(worked10am.inLunchBreak, false);
  assert.strictEqual(worked10am.workedSeconds, 3600);

  // 4. 午休时间 12:30 不计薪，且已工作秒数停留在 3 小时 (10800 秒)
  const mondayLunch = new Date(2026, 10, 30, 12, 30, 0);
  const workedLunch = getTodayWorkedSeconds(DEFAULT_CONFIG, mondayLunch);
  assert.strictEqual(workedLunch.inWorkWindow, false);
  assert.strictEqual(workedLunch.inLunchBreak, true);
  assert.strictEqual(workedLunch.workedSeconds, 3 * 3600);

  // 5. 薪资快照计算（月薪 15000，21.75 天，每天 8 小时 => 每小时 ≈ 86.2069，每分钟 ≈ 1.43678）
  const snap = calculateSalarySnapshot(DEFAULT_CONFIG, monday10am, {
    overtimeMode: false,
    overtimeSeconds: 0,
  });
  assert.strictEqual(snap.isEarning, true);
  const expectedPerDay = 15000 / 21.75;
  assert.ok(Math.abs(snap.perDay - expectedPerDay) < 1e-6);
  assert.ok(Math.abs(snap.todayEarned - expectedPerDay / 8) < 1e-6);

  // 6. 非工作时段开启加班模式
  const monday9pm = new Date(2026, 10, 30, 21, 0, 0);
  const snapOvertime = calculateSalarySnapshot(DEFAULT_CONFIG, monday9pm, {
    overtimeMode: true,
    overtimeSeconds: 600, // 加班 10 分钟
  });
  assert.strictEqual(snapOvertime.isEarning, true);
  assert.strictEqual(snapOvertime.statusCode, 'overtime');
  assert.ok(snapOvertime.todayEarned > snapOvertime.perDay);

  console.log('All salaryEngine tests passed!');
}

runTests();
