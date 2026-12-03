/**
 * 示例插件：里程碑趣味播报员
 * 当今日收入满百或本月满千时，在挂件上方弹出趣味打气气泡
 */
module.exports = {
  name: '里程碑趣味播报员',
  version: '1.0.0',
  description: '每当今日收入达到整百元或本月达到整千元时，自动弹出趣味打气文案。',

  setup(ctx) {
    const dailyQuotes = [
      '今日又进账一百块，晚上加个鸡腿！🍗',
      '老板的钱包又瘦了一圈，继续保持！💰',
      '摸鱼也是生产力，百元大钞到手！✨',
      '每一分钟都在变富，牛马也有春天！🚀',
    ];

    ctx.on('onMilestone', ({ type, value }) => {
      if (type === 'daily') {
        const quote = dailyQuotes[Math.floor(Math.random() * dailyQuotes.length)];
        ctx.showToast(`🎉 今日突破 ¥${value}！${quote}`);
      } else if (type === 'monthly') {
        ctx.showToast(`🏆 本月累计突破 ¥${value}！离财务自由又近一步！`);
      }
    });

    ctx.log('插件已激活，正在监听里程碑事件...');

    return () => {
      ctx.log('插件已卸载');
    };
  },
};
