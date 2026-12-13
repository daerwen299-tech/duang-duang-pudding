import { MENU_COURSES, createCampaignProgress } from '../serve-playtest/menu.mjs';
import { createSafeStorage, safeLocalStorage } from './safe-storage.mjs';

export const PUDDING_STORAGE_NAMESPACE = 'duang.pudding-game.v1';

function isRewardChapter(chapter) {
  return Number.isInteger(chapter) && chapter >= 2 && chapter <= MENU_COURSES.length;
}

export function createAdUnlocks({
  getLocalStorage, safeStorage,
  getWx = () => typeof wx === 'undefined' ? undefined : wx,
} = {}) {
  const webStorage = safeStorage ?? (getLocalStorage ? createSafeStorage(getLocalStorage) : safeLocalStorage);
  const memory = new Map();
  const unsaved = new Set();
  // 各章独立存储，同时从两个标签页解锁不同章节时也能保留两个奖励。
  const keyFor = chapter => PUDDING_STORAGE_NAMESPACE + '.ads.chapter.' + chapter;

  function storage() {
    const wechat = getWx();
    if (typeof wechat?.getStorageSync === 'function' && typeof wechat.setStorageSync === 'function') {
      return {
        getItem: key => wechat.getStorageSync(key),
        setItem: (key, value) => wechat.setStorageSync(key, value),
      };
    }
    return webStorage;
  }

  function isAdUnlocked(chapter) {
    if (!isRewardChapter(chapter)) return false;
    if (!unsaved.has(chapter)) {
      try { memory.set(chapter, storage().getItem(keyFor(chapter)) === '1'); } catch {}
    }
    return memory.get(chapter) === true;
  }

  function setUnlocked(chapter, unlocked) {
    memory.set(chapter, unlocked);
    try {
      const store = storage();
      const key = keyFor(chapter);
      const saved = store.setItem(key, unlocked ? '1' : '0', { retry: unlocked });
      if (saved === false || (saved !== true && unlocked && store.getItem(key) !== '1')) {
        unsaved.add(chapter);
        return false;
      }
      unsaved.delete(chapter);
      return true;
    } catch {
      // 本局内保留刚取得的奖励或重置结果，防止下次读取旧值将其覆盖。
      unsaved.add(chapter);
      return false;
    }
  }

  function unlockChapterByAd(chapter) {
    if (isRewardChapter(chapter)) return setUnlocked(chapter, true);
  }

  function resetAdUnlocks() {
    for (let chapter = 2; chapter <= MENU_COURSES.length; chapter++) setUnlocked(chapter, false);
  }

  return { isAdUnlocked, unlockChapterByAd, resetAdUnlocks };
}

export const { isAdUnlocked, unlockChapterByAd, resetAdUnlocks } = createAdUnlocks();

export function resetAdsFromSearch(search, reset = resetAdUnlocks) {
  if (new URLSearchParams(search).get('resetAds') !== '1') return false;
  reset();
  return true;
}

export function createAdProgress({ orders, records, progress, isAdUnlocked }) {
  const entries = [];
  for (const [index, chapter] of MENU_COURSES.entries()) {
    const first = orders.findIndex(order => order.chapter === chapter);
    if (index > 0 && first >= 0) {
      // 从广告入口起，复用原规则查找首个未通关的位置，可自然延续到下一章。
      entries.push({ chapter: index + 1, first, progress: createCampaignProgress(orders.slice(first), records) });
    }
  }

  function isStageUnlocked(stage) {
    if (!Number.isInteger(stage) || stage < 0 || stage >= orders.length) return false;
    return progress.isUnlocked(stage) || entries.some(entry => stage >= entry.first
      && isAdUnlocked(entry.chapter) && entry.progress.isUnlocked(stage - entry.first));
  }

  function isStageCleared(stage) {
    if (!Number.isInteger(stage) || stage < 0 || stage >= orders.length) return false;
    const { id } = orders[stage];
    return records.best(id, 'touch') > 0 || records.best(id, 'motion') > 0;
  }

  return { isStageUnlocked, isStageCleared };
}

export function shouldShowAdRetry(resultPhase) {
  return resultPhase === 'spill' || resultPhase === 'timeout';
}
