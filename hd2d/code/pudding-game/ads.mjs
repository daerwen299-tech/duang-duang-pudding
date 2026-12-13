import { AD_CONFIG } from './ad-config.mjs';

function isLocalPlaytest({ protocol, hostname }) {
  return protocol === 'file:' || (['http:', 'https:'].includes(protocol)
    && ['localhost', '127.0.0.1', '[::1]'].includes(hostname));
}

const ended = () => ({ rewarded: true, reason: 'ended' });
const closedEarly = () => ({ rewarded: false, reason: 'closed-early', message: '看完广告才能获得奖励' });
const unavailable = (reason = 'unavailable') => ({
  rewarded: false, reason, message: '广告暂时不可用，请稍后再试',
});

function playMockAd(document, placement, seconds, clock) {
  const dialog = document?.getElementById('rewarded-ad');
  const close = document?.getElementById('ad-close');
  const countdown = document?.getElementById('ad-seconds');
  if (!dialog?.showModal || !close || !countdown) return unavailable();

  const trigger = document.activeElement;
  return new Promise(resolve => {
    let timer;
    let remaining = seconds * 1000;
    let deadline;
    let settled = false;

    function finish(result) {
      if (settled) return;
      settled = true;
      clock.clearTimeout(timer);
      document.removeEventListener('visibilitychange', syncVisibility);
      close.removeEventListener('click', dismiss);
      dialog.removeEventListener('cancel', dismiss);
      dialog.removeEventListener('close', onClose);
      if (dialog.open) dialog.close();
      trigger?.focus?.({ preventScroll: true });
      resolve(result);
    }

    function dismiss(event) {
      event.preventDefault();
      finish(deadline !== undefined && clock.now() >= deadline ? ended() : closedEarly());
    }

    function onClose(event) {
      if (!dialog.open) dismiss(event);
    }

    function tick() {
      const left = deadline - clock.now();
      if (left <= 0) return finish(ended());
      const displayed = Math.ceil(left / 1000);
      countdown.textContent = String(displayed);
      timer = clock.setTimeout(tick, left - (displayed - 1) * 1000);
    }

    function syncVisibility() {
      clock.clearTimeout(timer);
      if (document.hidden) {
        if (deadline !== undefined) remaining = Math.max(0, deadline - clock.now());
        deadline = undefined;
      } else {
        deadline ??= clock.now() + remaining;
        tick();
      }
    }

    try {
      dialog.dataset.placement = placement;
      dialog.showModal();
      close.focus({ preventScroll: true });
      close.addEventListener('click', dismiss);
      dialog.addEventListener('cancel', dismiss);
      dialog.addEventListener('close', onClose);
      document.addEventListener('visibilitychange', syncVisibility);
      syncVisibility();
    } catch {
      finish(unavailable('error'));
    }
  });
}

// 有 off 接口时，每次展示解绑自己的回调。旧接口只安装一个转发器，空闲时忽略事件。
function subscribeAdEvent(ad, event) {
  const on = ad['on' + event].bind(ad);
  const off = ad['off' + event];
  if (typeof off === 'function') {
    return listener => {
      on(listener);
      return () => off.call(ad, listener);
    };
  }
  let active;
  on(value => active?.(value));
  return listener => {
    active = listener;
    return () => { active = undefined; };
  };
}

function playWechatAd({ ad, subscribeClose, subscribeError }) {
  return new Promise(resolve => {
    let settled = false;
    let detachClose;
    let detachError;

    function finish(result) {
      if (settled) return;
      settled = true;
      try { detachClose?.(); } catch {}
      try { detachError?.(); } catch {}
      resolve(result);
    }

    async function show() {
      try {
        await ad.show();
      } catch {
        if (settled) return;
        await ad.load();
        if (!settled) await ad.show();
      }
    }

    const fail = () => finish(unavailable('error'));
    try {
      // 旧基础库的 close 可能没有 res。宽松判断 isEnded !== false 会误发奖励，只认显式 true。
      detachClose = subscribeClose(res => finish(res?.isEnded === true ? ended() : closedEarly()));
      detachError = subscribeError(fail);
      void show().catch(fail);
    } catch {
      fail();
    }
  });
}

export function createRewardedAdService({
  config = AD_CONFIG,
  wxApi = typeof wx === 'undefined' ? undefined : wx,
  document = globalThis.document,
  clock = {
    now: () => performance.now(),
    setTimeout: (fn, delay) => setTimeout(fn, delay),
    clearTimeout: timer => clearTimeout(timer),
  },
} = {}) {
  // 浏览器按实际页面地址判定。无页面的 Node 用例从本地文件加载模块。
  const localPlaytest = !wxApi && isLocalPlaytest(document?.location ?? globalThis.location ?? new URL(import.meta.url));
  const wechatAds = new Map();
  let busy = false;
  let toastTimer;
  const retired = new WeakSet();

  function adsAvailable() {
    if (!wxApi) return localPlaytest && !!document?.getElementById('rewarded-ad')?.showModal;
    const id = config.rewardedVideoAdUnitId?.trim();
    return !!id && !/REPLACE_ME|placeholder/i.test(id) && typeof wxApi.createRewardedVideoAd === 'function';
  }

  function notify(message) {
    const toast = document?.getElementById('ad-toast');
    if (!toast) {
      wxApi?.showToast?.({ title: message, icon: 'none', duration: 2000 });
      return;
    }
    function visible() {
      clock.clearTimeout(toastTimer);
      if (document.hidden) return;
      toastTimer = clock.setTimeout(() => {
        toast.hidden = true;
        document.removeEventListener('visibilitychange', visible);
      }, 2000);
    }
    clearNotice?.();
    clearNotice = () => document.removeEventListener('visibilitychange', visible);
    toast.textContent = message;
    toast.hidden = false;
    document.addEventListener('visibilitychange', visible);
    visible();
  }
  let clearNotice;

  async function showRewardedAd(placement) {
    if (busy) return { rewarded: false, reason: 'unavailable', message: '广告播放中' };
    busy = true;
    let result;
    try {
      if (wxApi) {
        const adUnitId = config.rewardedVideoAdUnitId;
        if (!adsAvailable()) {
          result = unavailable();
        } else {
          if (!wechatAds.has(adUnitId)) {
            const ad = wxApi.createRewardedVideoAd({ adUnitId });
            if (retired.has(ad)) throw Error('无法隔离上次广告回调');
            wechatAds.set(adUnitId, {
              ad,
              subscribeClose: subscribeAdEvent(ad, 'Close'),
              subscribeError: subscribeAdEvent(ad, 'Error'),
            });
          }
          const entry = wechatAds.get(adUnitId);
          result = await playWechatAd(entry);
          if (result.reason === 'error' && (!entry.ad.offClose || !entry.ad.offError)) {
            retired.add(entry.ad);
            wechatAds.delete(adUnitId);
          }
        }
      } else if (localPlaytest) {
        result = await playMockAd(document, placement, config.mockCountdownSeconds, clock);
      } else {
        result = unavailable();
      }
    } catch {
      result = unavailable('error');
    } finally {
      busy = false;
    }
    if (result.message) {
      try { notify(result.message); } catch {}
    }
    return result;
  }

  return { showRewardedAd, adsAvailable, notifyAd: notify, localPlaytest };
}

export const { showRewardedAd, adsAvailable, notifyAd, localPlaytest } = createRewardedAdService();
