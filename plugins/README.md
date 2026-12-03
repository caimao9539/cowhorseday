# 牛马一天 - 详细插件开发指南

「牛马一天」内置了基于事件总线的轻量 JS 插件系统。无需修改主程序或重新编译，只需编写一个标准 `.js` 文件放入插件目录，即可监听薪资与工作状态事件，实现自定义提醒、Webhook 推送、特效联动等扩展功能。

---

## 1. 插件存放位置与加载优先级

系统启动或点击「重载插件」时，会按以下顺序扫描 `.js` 文件：

1. **用户插件目录（优先）**：通过设置窗口「🧩 插件扩展 → 📂 打开插件目录」打开（Windows 下通常为 `%APPDATA%\niuma-day\plugins\`）。
2. **项目内置插件目录**：项目根目录下的 `plugins/` 文件夹。

> 同名 `.js` 文件以**用户插件目录**为优先。在设置窗口中可随时启用、禁用或一键热重载插件。

---

## 2. 插件基本结构

每个插件都是一个导出固定对象的 CommonJS 模块：

```js
module.exports = {
  // 插件显示名称（必填）
  name: '我的自定义插件',
  // 版本号（可选，默认 1.0.0）
  version: '1.0.0',
  // 插件描述（可选，展示在设置面板中）
  description: '一句话描述插件功能',

  /**
   * 插件初始化入口（启用时自动调用）
   * @param {object} ctx 插件上下文接口
   * @returns {Function | void} 可选：返回清理函数，在禁用或重载插件时自动执行
   */
  setup(ctx) {
    ctx.log('插件已启动');

    // 在此注册事件监听或定时器...
    const timer = setInterval(() => {
      // 定时逻辑
    }, 60000);

    // 返回清理函数（强烈建议清理自定义定时器或外部连接）
    return () => {
      clearInterval(timer);
      ctx.log('插件已卸载');
    };
  },
};
```

> 使用 `ctx.on(...)` 注册的事件监听器会在插件卸载或重载时**自动清理**，无需手动取消订阅。

---

## 3. 事件钩子清单 (`ctx.on`)

| 事件名 | 触发时机 | 回调参数 `payload` |
| --- | --- | --- |
| `onSecondTick` | 每秒计薪刷新时 | `snapshot`（薪资快照对象） |
| `onMinuteTick` | 工作/加班时段内每逢整分钟第 0 秒 | `snapshot`（薪资快照对象） |
| `onMilestone` | 今日收入满百或本月收入满千时 | `{ type: 'daily' \| 'monthly', value, step, snapshot }` |
| `onWorkStart` | 从非计薪状态进入计薪状态时 | `snapshot` |
| `onWorkEnd` | 从计薪状态退出（午休或下班）时 | `snapshot` |
| `onOvertimeToggle` | 手动切换加班模式开关时 | `{ overtimeMode: boolean, snapshot }` |
| `onBossAction` | 点击/触发胖揍、诅咒、奖赏或 KO 老板时 | `{ action: 'punch' \| 'curse' \| 'reward' \| 'ko', combo: number, snapshot }` |
| `onConfigChange` | 用户在设置中修改配置并保存时 | `newConfig`（最新完整配置对象） |

### `snapshot` 薪资快照结构

```js
{
  isEarning: true,             // 当前是否正在计薪（上班时段或加班模式）
  overtimeMode: false,         // 是否处于手动加班模式
  inWorkWindow: true,          // 是否处于配置的上班时段内
  inLunchBreak: false,         // 是否处于午休时段
  statusCode: 'working',       // 'working' | 'overtime' | 'lunch' | 'off'
  statusText: '搬砖中',        // 状态显示文案
  perSecond: 0.0239,           // 每秒收入（元）
  perMinute: 1.4368,           // 每分钟收入（元）
  perHour: 86.2069,            // 每小时收入（元）
  perDay: 689.6552,            // 每日应计薪资（元）
  todayWorkedSeconds: 3600,    // 今日已计薪秒数
  todayEarned: 86.21,          // 今日累计已赚（元）
  monthEarned: 3482.10,        // 本月累计已赚（元）
  minuteProgress: 0.5,         // 当前分钟进度 (0 ~ 1)
  timestamp: 1796280000000     // 当前时间戳 (ms)
}
```

---

## 4. 插件上下文 API (`ctx`)

| 方法 | 参数说明 | 功能描述 |
| --- | --- | --- |
| `ctx.on(event, handler)` | `event: string`, `handler: Function` | 订阅生命周期事件，返回取消订阅函数 |
| `ctx.getConfig()` | 无 | 获取当前应用配置的浅拷贝 |
| `ctx.getSnapshot()` | 无 | 主动获取最新的薪资快照 `snapshot` |
| `ctx.triggerCoinAnimation(opts)` | `{ count?: number, label?: string, isMilestone?: boolean }` | 主动在挂件上触发一轮抛金币动画与飘字 |
| `ctx.showToast(text)` | `text: string` | 在挂件上方弹出一条金色气泡提示 |
| `ctx.playSound(type)` | `type: 'minute' \| 'milestone'` | 触发玻璃杯当啷声或里程碑欢呼音效（受静音设置控制） |
| `ctx.notify(title, body)` | `title: string`, `body: string` | 发送 Windows 原生系统桌面通知 |
| `ctx.log(...args)` | 任意参数 | 输出带 `[Plugin:插件名]` 前缀的控制台日志 |

---

## 5. 实战插件示例

### 示例一：下班自动提醒 + 桌面通知

```js
module.exports = {
  name: '下班准点报时',
  version: '1.0.0',
  description: '进入休息或下班状态时发送系统桌面通知，提醒停止内卷。',

  setup(ctx) {
    ctx.on('onWorkEnd', (snapshot) => {
      if (snapshot.statusCode === 'off') {
        ctx.notify('到点下班啦！', `今日已赚 ¥${snapshot.todayEarned.toFixed(2)}，快收拾东西回家吧！`);
        ctx.showToast('🎉 到点下班，停止内卷！');
      }
    });
  },
};
```

### 示例二：每赚够整百元推送 Webhook（如飞书 / 钉钉 / 企业微信）

```js
module.exports = {
  name: '里程碑 Webhook 播报',
  version: '1.0.0',
  description: '今日收入每突破整百元时，自动向本地或群机器人发送一条通知。',

  setup(ctx) {
    const WEBHOOK_URL = 'https://open.feishu.cn/open-apis/bot/v2/hook/你的Token';

    ctx.on('onMilestone', async ({ type, value, snapshot }) => {
      if (type !== 'daily') return;
      try {
        await fetch(WEBHOOK_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            msg_type: 'text',
            content: {
              text: `💰 今日搬砖突破 ¥${value}！当前累计 ¥${snapshot.todayEarned.toFixed(2)}`,
            },
          }),
        });
      } catch (err) {
        ctx.log('Webhook 推送失败:', err.message);
      }
    });
  },
};
```

---

## 6. 调试与排错

1. 将写好的 `.js` 文件放入插件目录后，打开挂件设置 → **「🧩 插件扩展」** → 点击 **「🔄 重载插件」**。
2. 如果插件语法或加载阶段存在异常，设置面板中对应插件下方会直接显示红色 `加载错误: ...` 提示。
3. 运行过程中 `ctx.on` 回调内抛出的异常会被插件管理器安全捕获，不会导致主挂件崩溃。
