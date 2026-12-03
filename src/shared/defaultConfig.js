/**
 * 默认应用配置
 * 所有设置项均可通过独立设置窗口修改，并持久化到 userData/config.json
 */
const DEFAULT_CONFIG = {
  // 薪资与排班
  monthlySalary: 15000,         // 月薪（元）
  workDaysPerMonth: 21.75,      // 每月计薪工作日（默认 21.75 天）
  workDaysOfWeek: [1, 2, 3, 4, 5], // 工作日（0=周日, 1=周一 ... 6=周六）
  workStartTime: '09:00',       // 上班时间 HH:mm
  workEndTime: '18:00',         // 下班时间 HH:mm
  enableLunchBreak: true,       // 是否扣除午休时间
  lunchStartTime: '12:00',      // 午休开始 HH:mm
  lunchEndTime: '13:00',        // 午休结束 HH:mm

  // 人物设定与自定义头像（留空则使用内置 Q 版矢量卡通角色）
  bossName: '老板',
  workerName: '我',
  bossAvatarPath: '',           // 自定义老板头像本地路径
  workerAvatarPath: '',         // 自定义打工人头像本地路径

  // 音效与里程碑
  muted: false,                 // 是否静音
  volume: 0.75,                 // 音量 0.0 - 1.0
  minuteSoundPath: '',          // 自定义每分钟金币落入玻璃杯音效路径（留空用内置合成音）
  milestoneSoundPath: '',       // 自定义整数里程碑音效路径（留空用内置合成音）
  dailyMilestoneStep: 100,      // 今日收入每满 N 元触发特效（默认 100）
  monthlyMilestoneStep: 1000,   // 本月收入每满 N 元触发特效（默认 1000）

  // 挂件窗口与交互
  alwaysOnTop: true,            // 窗口置顶
  bossKey: 'CommandOrControl+Shift+H', // 老板键（一键隐藏/显示）
  enableSpiderHide: true,       // 启用小牛锚点 + 牵牛绳隐藏模式（隐藏到桌面任意位置，触发后拉出挂件）
  cowActionTheme: 'keyboard',   // 小牛桌面动画样式: 'keyboard' | 'farming' | 'writing' | 'bricklaying'
  anchorTriggerMode: 'dblclick_or_longpress', // 锚点触发弹出方式: 'dblclick_or_longpress' | 'dblclick' | 'longpress' | 'hover'
  slideMode: 'spring',          // 滑动方式: 'spring' | 'linear' | 'swing' | 'instant'
  autoRetract: false,           // 默认打开后不自动隐藏（方便录屏与常驻），仅点击 👁️ 或按老板键时缩回
  retractDelayMs: 30000,        // 若开启自动缩回，无操作延迟（毫秒）
  anchorBounds: {
    x: null,
    y: null,
  },
  widgetBounds: {
    x: null,
    y: null,
  },

  // 插件管理
  disabledPlugins: [],          // 已禁用的插件文件名列表
};

module.exports = { DEFAULT_CONFIG };
