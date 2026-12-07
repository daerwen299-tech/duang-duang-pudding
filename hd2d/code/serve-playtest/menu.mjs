import { BEAT_SECONDS } from './music.mjs';

export const ORDERS = Object.freeze([
  Object.freeze({ id: 'caramel', name: '焦糖布丁', duration: 25, target: 8, tossTarget: 0 }),
  Object.freeze({ id: 'matcha', name: '抹茶布丁', duration: 25, target: 10, tossTarget: 3 }),
  Object.freeze({ id: 'cocoa', name: '可可布丁', duration: 22, target: 12, tossTarget: 5 }),
]);

export const MENU_COURSES = Object.freeze(['橱窗初见', '果香花园', '浓香甜点', '工坊新作', '经典回归']);
const order = (id, name, duration, target, tossTarget, course, difficulty, handling) => Object.freeze({
  id, name, duration, target, tossTarget, chapter: MENU_COURSES[course], difficulty, handling, material: id,
});

export const PATISSERIE_ORDERS = Object.freeze([
  order('caramel', '焦糖布丁', 14, 6, 0, 0, 1, '回弹均衡，用小幅横摇找节奏。'),
  order('strawberry', '草莓奶冻', 15, 7, 1, 0, 2, '软弹偏轻，轻颠后留一点收势时间。'),
  order('matcha', '抹茶布丁', 16, 8, 2, 0, 2, '回弹紧实，横摇可以稍有力。'),
  order('peach', '蜜桃奶冻', 16, 8, 3, 1, 2, '底部偏滑，轻颠落下后先端平。'),
  order('vanilla', '香草奶冻', 16, 9, 3, 1, 2, '底座抓盘，停手后余震很快收住。'),
  order('blueberry', '蓝莓奶冻', 17, 10, 4, 1, 3, '轻颠回弹快，落盘别压得太重。'),
  order('cocoa', '浓可可布丁', 17, 11, 4, 2, 3, '厚实稳重，用清楚的反向动作带出回弹。'),
  order('coffee', '咖啡布丁', 18, 11, 5, 2, 3, '回弹快，横摇后要及时回中。'),
  order('raspberry', '覆盆子奶冻', 19, 12, 6, 2, 4, '灵敏且容易偏盘，动作做小一点。'),
  order('panna-cotta', '意式奶冻', 18, 8, 2, 3, 2, '压得深、弹起低，等它慢慢回正。'),
  order('mango-sago', '芒果西米冻', 18, 10, 4, 3, 3, '轻颠还会带起余震，落盘时先稳住。'),
  order('coconut-jelly', '椰汁千层冻', 19, 10, 5, 3, 4, '轻斜时抓盘，滑起来后要及早收手。'),
  order('strawberry-jelly', '草莓果冻', 19, 11, 4, 4, 3, '弹得快又容易过头，连摇时缩小幅度。'),
  order('matcha-yokan', '抹茶羊羹', 20, 10, 4, 4, 4, '底座抓盘、回弹短，出手要更有力。'),
  order('water-mochi', '水信玄饼', 21, 11, 5, 4, 5, '最灵敏也最滑，轻摇轻颠，及时端平。'),
]);

export const CAMPAIGN_TEMPO_SCALE = 1.2;
const BEATS_PER_BAR = 4;

export const CAMPAIGN_ORDERS = Object.freeze(PATISSERIE_ORDERS.flatMap((dessert, index) =>
  [15, 16, 17].map((bars, step) => Object.freeze({
    ...dessert,
    id: `${dessert.id}-${step + 1}`,
    stage: step + 1,
    duration: bars * BEATS_PER_BAR * BEAT_SECONDS / CAMPAIGN_TEMPO_SCALE,
    target: 22 + Math.floor(index * 6 / (PATISSERIE_ORDERS.length - 1)) + step * 5,
    tossTarget: Math.max(index === 0 ? 0 : 2, dessert.tossTarget * 2 - 2) + step * 4,
    holdUntilEnd: true,
  }))));

export function createCampaignProgress(orders, records) {
  function clearedCount() {
    const firstUncleared = orders.findIndex(({ id }) =>
      records.best(id, 'touch') <= 0 && records.best(id, 'motion') <= 0);
    return firstUncleared < 0 ? orders.length : firstUncleared;
  }

  function isStage(index) {
    return Number.isInteger(index) && index >= 0 && index < orders.length;
  }

  return {
    clearedCount,
    isCleared: index => isStage(index) && index < clearedCount(),
    isUnlocked: index => isStage(index) && index <= clearedCount(),
  };
}

export function createOrderRecords(getStorage, namespace = 'duang.menu.v1') {
  const session = new Map();
  const keyFor = (order, mode) => `${namespace}.${order}.${mode}`;

  function best(order, mode) {
    const key = keyFor(order, mode);
    let stored = 0;
    try {
      const value = Number(getStorage()?.getItem(key));
      if (Number.isSafeInteger(value) && value > 0) stored = value;
    } catch {}
    return Math.max(stored, session.get(key) ?? 0);
  }

  function record(order, mode, { phase, score }) {
    if (phase !== 'served' || score <= best(order, mode)) return false;
    const key = keyFor(order, mode);
    session.set(key, score);
    try { getStorage()?.setItem(key, String(score)); } catch {}
    return true;
  }

  return { best, record };
}
