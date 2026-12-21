// ==UserScript==
// @name         MC联机乱斗pro
// @namespace    zytt-lantian
// @version      1.0.0
// @author       蓝天_zip
// @description  MC联机乱斗 
// @match        https://ccw.site/*
// @match        https://www.ccw.site/*
// @match        https://*.ccw.site/*
// @grant        unsafeWindow
// @run-at       document-idle
// ==/UserScript==
(function () {
  'use strict';
  const W = typeof unsafeWindow === 'undefined' ? window : unsafeWindow;
  const KEY = '__ZYTT_MC_CHEAT__';
  if (W[KEY]) { W[KEY].show(); return; }

  const HP_ID = 'v{F9D%{u,=8l=c3$8E?(';
  const KILL_MS = 8000;
  const KILL_GAP = 180;
  const MAX_POWER = 1000000000000;
  const MAX_HP = 1000000000000;

  function findVM() {
    const cands = [];
    const queued = new Set();
    const add = (o, depth) => {
      if (!o || (typeof o !== 'object' && typeof o !== 'function') || queued.has(o)) return;
      queued.add(o);
      cands.push([o, depth]);
    };
    for (const root of [W, window]) {
      const getters = [
        () => root.__CCW_VM__, () => root.eureka && root.eureka.vm, () => root.vm,
        () => root.Scratch && root.Scratch.vm,
        () => root.Scratch && root.Scratch.runtime && root.Scratch.runtime.extensionManager && root.Scratch.runtime.extensionManager.vm,
        () => root.store, () => root.ReduxStore, () => root.__REDUX_STORE__
      ];
      for (const g of getters) { try { add(g(), 0); } catch (e) { /* ignore */ } }
    }
    const hosts = [document.getElementById('app'), document.getElementById('root'), document.querySelector('[class*="gui"]'), document.body];
    for (const el of hosts) {
      if (!el) continue;
      for (const k of Object.keys(el)) {
        if (/^__react(Container|Fiber|Props|InternalInstance)/.test(k)) add(el[k], 0);
      }
    }
    const seen = new Set();
    const t0 = performance.now();
    for (let i = 0; i < cands.length && i < 4000; i++) {
      if (i % 0x40 === 0 && performance.now() - t0 > 14) break;
      const obj = cands[i][0];
      const depth = cands[i][1];
      if (seen.has(obj)) continue;
      seen.add(obj);
      try {
        if (obj.runtime && Array.isArray(obj.runtime.targets)) return obj;
        if (depth >= 11 || obj === window || obj === W || obj === document) continue;
        if (typeof Element !== 'undefined' && obj instanceof Element) continue;
        if (typeof obj.getState === 'function') add(obj.getState(), depth + 1);
        for (const k of Object.keys(obj).slice(0, 60)) {
          if (['alternate', '_debugOwner', 'renderer', 'storage', 'gl', 'document', 'window'].includes(k)) continue;
          try { add(obj[k], depth + 1); } catch (e) { /* ignore */ }
        }
      } catch (e) { /* ignore */ }
    }
    return null;
  }

  function getStage(vm) {
    try {
      if (typeof vm.runtime.getTargetForStage === 'function') {
        const st = vm.runtime.getTargetForStage();
        if (st) return st;
      }
    } catch (e) { /* ignore */ }
    return vm.runtime.targets.find((t) => t && t.isStage);
  }

  function getVar(target, key) {
    try {
      if (target && target.variables && typeof target.variables.get === 'function') return target.variables.get(key);
      return target && target.variables ? target.variables[key] : undefined;
    } catch (e) { return undefined; }
  }

  function invoke(vm, stage, op, args, target) {
    const prims = vm.runtime._primitives;
    const fn = prims && prims[op];
    if (typeof fn !== 'function') throw new Error('接口未加载：' + op);
    return Reflect.apply(fn, prims, [args || {}, { target: target || stage, runtime: vm.runtime }]);
  }

  function getOwnSid(vm, stage) {
    let sid = '';
    try { sid = String(invoke(vm, stage, 'CCWMMO_getRoomInfo', { TYPE: 'sessionId' }, stage) || ''); } catch (e) { /* ignore */ }
    return sid;
  }

  function listPlayers(vm, stage) {
    const count = Number(invoke(vm, stage, 'CCWMMO_getPlayerCount', {}, stage));
    if (!Number.isInteger(count) || count < 0 || count > 256) throw new Error('玩家数量返回异常');
    const players = [];
    for (let i = 0; i < count; i++) {
      const sid = String(invoke(vm, stage, 'CCWMMO_getPlayerInfoFromIndex', { INDEX: i, PLAYER_INFO: 'sessionId' }, stage) || '');
      if (!sid) continue;
      const nick = String(invoke(vm, stage, 'CCWMMO_getPlayerInfoFromIndex', { INDEX: i, PLAYER_INFO: 'name' }, stage) || sid);
      players.push({ sid: sid, nick: nick });
    }
    return players;
  }

  let burst = null;
  let burstTimer = null;

  function stopBurst() {
    burst = null;
    if (burstTimer) { clearInterval(burstTimer); burstTimer = null; }
  }

  function killRound(vm, stage, power, own) {
    const players = listPlayers(vm, stage);
    let n = 0;
    const seen = new Set();
    for (const p of players) {
      if (!p.sid || p.sid === own || seen.has(p.sid)) continue;
      seen.add(p.sid);
      const content = p.sid + ',' + power + ',0,1';
      invoke(vm, stage, 'CCWMMO_broadcastMsg', { TYPE: '攻击', CONTENT: content }, stage);
      n++;
    }
    return n;
  }

  function killTick() {
    if (!burst) return;
    if (Date.now() >= burst.until) {
      stopBurst();
      setMsg('秒杀连发结束', true);
      return;
    }
    try {
      const n = killRound(burst.vm, burst.stage, burst.power, burst.own);
      if (!n) { stopBurst(); setMsg('房间已无其他玩家', true); }
    } catch (e) {
      stopBurst();
      setMsg(e && e.message ? e.message : String(e), false);
    }
  }

  function startKill(rawPower) {
    const power = Number(rawPower);
    if (!Number.isFinite(power) || power < 1 || power > MAX_POWER) throw new Error('攻击力请输入 1 至 ' + MAX_POWER + ' 的数字');
    const vm = findVM();
    if (!vm) throw new Error('未发现 VM，请先运行作品');
    const stage = getStage(vm);
    if (!stage) throw new Error('未找到舞台');
    const own = getOwnSid(vm, stage);
    if (!own) throw new Error('尚未取得自己的会话 ID，请先进入房间');
    stopBurst();
    const n = killRound(vm, stage, power, own);
    if (!n) throw new Error('当前房间没有其他在线玩家');
    burst = { vm: vm, stage: stage, power: power, own: own, until: Date.now() + KILL_MS };
    burstTimer = setInterval(killTick, KILL_GAP);
    return n;
  }

  let locked = null;

  function unlockHP() {
    if (!locked) return false;
    const lk = locked;
    locked = null;
    try {
      Object.defineProperty(lk.obj, 'value', {
        value: lk.store.raw, writable: true, enumerable: lk.enumerable, configurable: true
      });
    } catch (e) { /* ignore */ }
    return true;
  }

  function lockHP(floor) {
    if (locked) unlockHP();
    const vm = findVM();
    if (!vm) throw new Error('未发现 VM，请先运行作品');
    const stage = getStage(vm);
    if (!stage) throw new Error('未找到舞台');
    const v = getVar(stage, HP_ID);
    if (!v) throw new Error('未找到血量变量');
    const desc = Object.getOwnPropertyDescriptor(v, 'value') || {};
    const cur = Number(v.value);
    const store = { raw: Number.isFinite(cur) ? Math.max(cur, floor) : floor };
    const enumerable = desc.enumerable !== false;
    let setterValue = store;
    Object.defineProperty(v, 'value', {
      configurable: true,
      enumerable: enumerable,
      get: function () { return setterValue.raw; },
      set: function (x) {
        let n = Number(x);
        if (!Number.isFinite(n) || n < floor) n = floor;
        setterValue.raw = n;
      }
    });
    locked = { obj: v, store: store, enumerable: enumerable };
  }

  let host = null;
  let shadow = null;
  let elMsg = null;
  let elPower = null;
  let elHp = null;
  let elKill = null;
  let elLock = null;

  function setMsg(text, ok) {
    if (!elMsg) return;
    elMsg.textContent = text;
    elMsg.style.color = ok ? '#8ce6d2' : '#f5bdc9';
  }

  function refreshLockBtn() {
    if (elLock) elLock.textContent = locked ? '关闭锁血（已锁 ' + locked.store.raw + '）' : '开启锁血';
  }

  function onKill() {
    try {
      const n = startKill(String(elPower.value || '').trim());
      setMsg('已锁定 ' + n + ' 名其他玩家，秒杀连发 ' + Math.round(KILL_MS / 1000) + ' 秒', true);
    } catch (e) {
      setMsg(e && e.message ? e.message : String(e), false);
    }
  }

  function onLock() {
    try {
      if (locked) {
        const val = locked.store.raw;
        unlockHP();
        refreshLockBtn();
        setMsg('已解除锁血（当前血量 ' + val + '）', true);
        return;
      }
      const floor = Number(String(elHp.value || '').trim());
      if (!Number.isFinite(floor) || floor < 1 || floor > MAX_HP) throw new Error('锁血值请输入 1 以上的有限数字');
      lockHP(floor);
      refreshLockBtn();
      setMsg('锁血已开启：血量不会低于 ' + floor, true);
    } catch (e) {
      setMsg(e && e.message ? e.message : String(e), false);
    }
  }

  function ensureUi() {
    if (host && shadow) return;
    host = document.createElement('div');
    host.id = 'zytt-mc-cheat';
    host.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:2147483647;isolation:isolate';
    shadow = host.attachShadow({ mode: 'open' });
    shadow.innerHTML =
      '<style>' +
      ':host{font:13px/1.6 system-ui,-apple-system,"Segoe UI","Microsoft Yahei",sans-serif;color:#e9f3f9}' +
      '.box{width:292px;padding:12px;border-radius:16px;border:1px solid #6ca5c24d;background:linear-gradient(155deg,#142a3b,#091724 65%);box-shadow:0 16px 48px #000a}' +
      '.head{display:flex;align-items:center;justify-content:space-between;font-weight:650;font-size:14px;margin-bottom:8px}' +
      '.head small{font:9px/1.2 ui-monospace,monospace;letter-spacing:1.5px;color:#8cabbc;font-weight:400}' +
      '.x{cursor:pointer;border:0;background:#ffffff10;color:#8cabbc;border-radius:8px;width:22px;height:22px;line-height:1;padding:0}' +
      '.row{display:flex;gap:6px;margin-top:8px}' +
      'input{width:112px;box-sizing:border-box;border:1px solid #53849d48;background:#05131d;color:#e4f1f7;border-radius:9px;padding:8px 9px;font:12px/1.4 ui-monospace,monospace;outline:none}' +
      'button.go{flex:1;border:1px solid #ed91a650;border-radius:10px;padding:8px 8px;color:#fff1f4;font:650 13px/1.4 system-ui;cursor:pointer;background:linear-gradient(100deg,#5a2c3d,#3a2545)}' +
      'button.lock{border-color:#8ce6d250;color:#e9fff8;background:linear-gradient(100deg,#1f5048,#24405a)}' +
      'button.go:active{transform:translateY(1px)}' +
      '.msg{margin-top:8px;font-size:11px;line-height:1.6;overflow-wrap:anywhere;color:#8cabbc}' +
      '.foot{margin-top:8px;padding-top:6px;border-top:1px solid #7dc9df22;font-size:10px;color:#8cabbc;text-align:right}' +
      '</style>' +
      '<div class="box">' +
      '<div class="head"><span>MC联机乱斗 · 挂<br><small>ONE CLICK KILL · HP LOCK</small></span><button class="x" id="x" title="收起">×</button></div>' +
      '<div class="row"><input id="power" type="text" value="1000000000" aria-label="攻击力" title="单次攻击力"><button class="go" id="kill">一键秒杀（全图）</button></div>' +
      '<div class="row"><input id="hp" type="text" value="20" aria-label="锁血值" title="锁血值"><button class="go lock" id="lock">开启锁血</button></div>' +
      '<div class="msg" id="msg">先运行作品并进入房间。秒杀默认连发 8 秒，覆盖复活无敌时间。</div>' +
      '<div class="foot">署名：蓝天_zip</div>' +
      '</div>';
    document.body.appendChild(host);
    const q = (id) => shadow.getElementById(id);
    elPower = q('power');
    elHp = q('hp');
    elKill = q('kill');
    elLock = q('lock');
    elMsg = q('msg');
    q('x').addEventListener('click', function () { host.style.display = 'none'; });
    elKill.addEventListener('click', onKill);
    elLock.addEventListener('click', onLock);
    refreshLockBtn();
  }

  function show() {
    ensureUi();
    if (host) host.style.display = '';
  }

  W[KEY] = { show: show, kill: startKill, lock: lockHP, unlock: unlockHP, version: 1 };
  ensureUi();
})();
