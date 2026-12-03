# 牛马一天 - 插件扩展开发指南

将 `.js` 插件文件放入本目录（或在设置窗口点击「打开插件目录」放入用户数据目录下的 `plugins` 文件夹），即可在设置窗口中启用或重载。

## 插件标准结构

```js
module.exports = {
  name: '我的自定义插件',
  version: '1.0.0',
  description: '一句话描述插件功能',

  /**
   * @param {object} ctx 插件上下文接口
   * @returns {Function | void} 可选的卸载清理函数
   */
  setup(ctx) {
    // 1. 监听每分钟进账事件
    ctx.on('onMinuteTick', (snapshot) => {
      ctx.log('本分钟进账:', snapshot.perMinute.toFixed(2));
    });

    // 2. 监听里程碑事件（type: 'daily' | 'monthly'）
    ctx.on('onMilestone', ({ type, value, snapshot }) => {
      ctx.showToast(`突破 ¥${value}！`);
    });

    // 3. 监听上下班与加班切换
    ctx.on('onWorkStart', (snapshot) => {});
    ctx.on('onWorkEnd', (snapshot) => {});
    ctx.on('onOvertimeToggle', ({ overtimeMode, snapshot }) => {});
    ctx.on('onConfigChange', (newConfig) => {});
  },
};
```

## 可用 `ctx` 接口

| 方法 | 说明 |
| --- | --- |
| `ctx.on(event, handler)` | 订阅事件，返回取消订阅函数 |
| `ctx.getConfig()` | 获取当前应用配置副本 |
| `ctx.getSnapshot()` | 获取最新薪资快照（含 `todayEarned`, `monthEarned`, `perMinute` 等） |
| `ctx.triggerCoinAnimation({ count, label, isMilestone })` | 主动触发挂件抛金币动画 |
| `ctx.showToast(text)` | 在挂件上方弹出趣味气泡提示 |
| `ctx.playSound('minute' \| 'milestone')` | 触发内置或自定义音效 |
| `ctx.notify(title, body)` | 发送 Windows 系统桌面通知 |
| `ctx.log(...args)` | 输出带插件名称前缀的控制台日志 |
