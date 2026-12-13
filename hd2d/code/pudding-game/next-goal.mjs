// 只为橱窗生成文字。选择、解锁、教学和星级仍由原流程负责。
export function nextGoal(orders, stage, cleared, stars, isUnlocked) {
  const chapter = orders[stage].chapter;
  const pending = i => !cleared[i] && isUnlocked(i);
  let index = orders.findIndex((order, i) => order.chapter === chapter && pending(i));
  if (index < 0) index = orders.findIndex((_, i) => pending(i));
  let action = '下个目标';
  if (index < 0) {
    index = orders.findIndex((_, i) => cleared[i] && stars[i] < 3 && isUnlocked(i));
    if (index < 0) return '已集齐全部星星，任选一关重温';
    action = '再拿 ' + (3 - stars[index]) + ' 星';
  } else if (index > 0) {
    action = orders[index].stage === 1 ? '下一款' : '下一关';
  }
  const order = orders[index];
  const where = order.chapter === chapter ? '' : order.chapter + ' · ';
  return action + ' · ' + where + order.name + '第 ' + order.stage + ' 关';
}
