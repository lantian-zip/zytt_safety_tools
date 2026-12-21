// ==UserScript==
// @name         Cave · 全图广播伤害
// @namespace    zytt-lantian-cave
// @version      2.1.0
// @author       蓝天_zip
// @description  Cave(ccw) 一键向当前房间所有其他在线玩家广播伤害并自动排除自己，可连续多轮广播；附带自动管理员的踢人广播
// @match        https://ccw.site/*
// @match        https://www.ccw.site/*
// @match        https://*.ccw.site/*
// @grant        unsafeWindow
// @run-at       document-idle
// ==/UserScript==
(function () {
  'use strict';
  const W = typeof unsafeWindow === 'undefined' ? window : unsafeWindow;
  const KEY = '__ZYTT_CAVE_AOE_BROADCAST__';
  if (W[KEY]) { W[KEY].show(); return; }

  const V = {
    outbox: '%mn8|laHhUR:,1B}4#w~',
    selfSid: 'bof^1#9W~J54?)Nt[4/9',
    admin: '706oGN$qgHr=`^Aec5hd',
    publicKeys: '(`rRKvpck@xbq9DB@QRn',
    othersExtras: ']^,oKCeo#mBw^S/~P9^x',
    symKey: 'SggJJBlg5+axAfF3KlXAoT538OFXZJgcjE+x5bxdmd0='
  };
  const MAX_AMOUNT = 1000000000;
  const OUTBOX_LIMIT = 0xbb80;
  const SID_RE = /^[A-Za-z0-9_-]{1,128}$/;
  const PUMP_GAP = 20;
  const ADMIN_PROBE = '114514';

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
    for (let i = 0; i < cands.length && i < 3500; i++) {
      if (i % 0x40 === 0 && performance.now() - t0 > 12) break;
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

  function findMmo(vm) {
    return vm.runtime.targets.find((t) => {
      if (!t || t.isStage) return false;
      let n = '';
      try { n = typeof t.getName === 'function' ? t.getName() : ''; } catch (e) { /* ignore */ }
      if (!n && t.sprite) n = t.sprite.name;
      return n === 'mmo';
    }) || null;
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
    if (!sid) sid = String((getVar(stage, V.selfSid) || {}).value || '');
    return sid;
  }

  function listPlayers(vm, stage) {
    const count = Number(invoke(vm, stage, 'CCWMMO_getPlayerCount', {}, stage));
    if (!Number.isInteger(count) || count < 0 || count > 128) throw new Error('玩家数量返回异常');
    const players = [];
    for (let i = 0; i < count; i++) {
      const sid = String(invoke(vm, stage, 'CCWMMO_getPlayerInfoFromIndex', { INDEX: i, PLAYER_INFO: 'sessionId' }, stage) || '');
      if (!sid) continue;
      const nick = String(invoke(vm, stage, 'CCWMMO_getPlayerInfoFromIndex', { INDEX: i, PLAYER_INFO: 'name' }, stage) || sid);
      players.push({ sid: sid, nick: nick });
    }
    return players;
  }

  function otherTargets(vm, stage) {
    const ownSid = getOwnSid(vm, stage);
    if (!ownSid) throw new Error('尚未取得自己的会话 ID，请进入游戏后重试');
    const players = listPlayers(vm, stage);
    const targets = [];
    const seen = new Set();
    for (const p of players) {
      if (!p.sid || p.sid === ownSid) continue;
      if (!SID_RE.test(p.sid)) continue;
      if (seen.has(p.sid)) continue;
      seen.add(p.sid);
      targets.push(p);
    }
    return { ownSid: ownSid, targets: targets };
  }

  let pumpTimer = null;
  const queue = [];
  let active = null;
  let activeInjected = false;
  let sentRounds = 0;

  function appendToOutbox(vm, packet) {
    try {
      const stage = getStage(vm);
      if (!stage) return false;
      const box = getVar(stage, V.outbox);
      if (!box || typeof box.value !== 'string') return false;
      const cur = box.value;
      if (cur.indexOf(packet) >= 0) return true;
      const joined = cur + ((cur && !/\s$/.test(cur)) ? ' ' : '') + packet;
      if (joined.length > OUTBOX_LIMIT) return false;
      const ok = Reflect.set(box, 'value', joined) && String(box.value) === joined;
      if (ok) { try { box._monitorUpToDate = false; } catch (e) { /* ignore */ } }
      return ok;
    } catch (e) { return false; }
  }

  function ensurePump() {
    if (!pumpTimer) pumpTimer = setInterval(pumpTick, PUMP_GAP);
  }

  function pumpTick() {
    if (!active) {
      if (!queue.length) {
        if (pumpTimer) { clearInterval(pumpTimer); pumpTimer = null; }
        return;
      }
      active = queue.shift();
      activeInjected = false;
    }
    let stage = null;
    try { stage = getStage(active.vm); } catch (e) { /* ignore */ }
    if (!stage) { active = null; return; }
    const box = getVar(stage, V.outbox);
    if (!box || typeof box.value !== 'string') { active = null; return; }
    const has = box.value.indexOf(active.packet) >= 0;
    if (!activeInjected) {
      if (has) return;
      if (appendToOutbox(active.vm, active.packet)) activeInjected = true;
    } else if (!has) {
      active = null;
      sentRounds++;
    }
  }

  function enqueueRound(vm, packet) {
    queue.push({ vm: vm, packet: packet });
    ensurePump();
    pumpTick();
    return queue.length + (active ? 1 : 0);
  }

  function broadcast(amount) {
    if (!Number.isFinite(amount) || amount < 0 || amount > MAX_AMOUNT) throw new Error('请输入 0 至 10 亿的有限数字');
    const vm = findVM();
    if (!vm) throw new Error('未发现 VM，请先运行作品');
    const stage = getStage(vm);
    if (!stage) throw new Error('未找到舞台');
    const box = getVar(stage, V.outbox);
    if (!box || typeof box.value !== 'string') throw new Error('联机发送队列未就绪，请先进入房间');
    const res = otherTargets(vm, stage);
    if (!res.targets.length) throw new Error('当前房间没有其他在线玩家');

    let packet = '';
    for (const p of res.targets) packet += 'damage enemy ' + p.sid + ' ' + amount + ' ';
    if (packet.length > OUTBOX_LIMIT) throw new Error('玩家数量过多，广播内容超出队列长度');
    const pending = enqueueRound(vm, packet);
    return { count: res.targets.length, amount: amount, pending: pending };
  }

  function verifyValue(v) {
    if (v === true) return true;
    const s = String(v).toLowerCase();
    return s === '1' || s === 'true';
  }

  async function acquireLocalAdmin(vm, stage, mmo) {
    let key = '';
    try { key = String((await invoke(vm, stage, 'moreDataTypes_getTempData', { NAME: 'sss' }, mmo)) || ''); } catch (e) { /* ignore */ }
    if (!key) {
      try { key = String((await invoke(vm, stage, 'digSig_loadKey', { NAME: 'sss' }, mmo)) || ''); } catch (e) { /* ignore */ }
    }
    if (!key) {
      try { key = String((await invoke(vm, stage, 'digSig_loadKey', { NAME: 'sss' }, stage)) || ''); } catch (e) { /* ignore */ }
    }
    if (!key) return null;
    const pksVar = getVar(stage, V.publicKeys);
    const pks = pksVar && Array.isArray(pksVar.value) ? pksVar.value : [];
    for (let i = 0; i < pks.length; i++) {
      let sig = '';
      try { sig = String((await invoke(vm, stage, 'digSig_signMessage', { KEY: key, MESSAGE: ADMIN_PROBE }, mmo)) || ''); } catch (e) { continue; }
      if (!sig) continue;
      let ok = false;
      try { ok = verifyValue(await invoke(vm, stage, 'digSig_verifySignature', { SIGNATURE: sig, MESSAGE: ADMIN_PROBE, KEY: pks[i] }, mmo)); } catch (e) { /* ignore */ }
      if (!ok) continue;
      try { await invoke(vm, stage, 'moreDataTypes_setTempData', { VALUE: key, NAME: 'sss', OP: 'set' }, mmo); } catch (e) { /* ignore */ }
      const av = getVar(stage, V.admin);
      if (av) { try { Reflect.set(av, 'value', i + 1); } catch (e) { /* ignore */ } }
      return { key: key, pbkey: i + 1 };
    }
    return null;
  }

  async function harvestAdminSig(vm, stage, mmo) {
    const exVar = getVar(stage, V.othersExtras);
    const extras = exVar && Array.isArray(exVar.value) ? exVar.value : [];
    const pksVar = getVar(stage, V.publicKeys);
    const pks = pksVar && Array.isArray(pksVar.value) ? pksVar.value : [];
    if (!pks.length || !extras.length) return null;
    let netNow = NaN;
    try { netNow = Number(await invoke(vm, stage, 'moreSensing_getNetWorkTimeInfo', { TYPE: 'tmstp' }, mmo)); } catch (e) { /* ignore */ }
    for (let k = extras.length - 1; k >= 0; k--) {
      const raw = extras[k];
      if (typeof raw !== 'string' || !raw) continue;
      let plain = '';
      try { plain = String((await invoke(vm, stage, 'digSig_decryptSymmetric', { CIPHER: raw, KEY: V.symKey }, mmo)) || ''); } catch (e) { continue; }
      if (!plain || plain.indexOf('mark') < 0) continue;
      const toks = plain.split(' ').filter((s) => s.length > 0);
      for (let i = 0; i < toks.length; i++) {
        if (toks[i] !== 'mark') continue;
        if (i + 2 >= toks.length) continue;
        let c = null;
        try { c = JSON.parse(toks[i + 1]); } catch (e) { continue; }
        if (!c || typeof c !== 'object' || !c.sign || c.time === undefined) continue;
        const typ = toks[i + 2];
        if (typ !== 'clear' && typ !== 'roomlock' && typ !== 'rollback') continue;
        if (String(c.pbkey) !== '1') continue;
        const t = Number(c.time);
        if (!Number.isFinite(t)) continue;
        if (Number.isFinite(netNow) && Math.abs(t - netNow) >= 8) continue;
        let ok = false;
        try { ok = verifyValue(await invoke(vm, stage, 'digSig_verifySignature', { SIGNATURE: String(c.sign), MESSAGE: String(c.time), KEY: pks[0] }, mmo)); } catch (e) { /* ignore */ }
        if (ok) return { sign: String(c.sign), time: c.time, pbkey: 1 };
      }
    }
    return null;
  }

  async function kickOthers() {
    const vm = findVM();
    if (!vm) throw new Error('未发现 VM，请先运行作品');
    const stage = getStage(vm);
    if (!stage) throw new Error('未找到舞台');
    const box = getVar(stage, V.outbox);
    if (!box || typeof box.value !== 'string') throw new Error('联机发送队列未就绪，请先进入房间');
    const res = otherTargets(vm, stage);
    if (!res.targets.length) throw new Error('当前房间没有其他在线玩家');
    const mmo = findMmo(vm);
    if (!mmo) throw new Error('未找到 mmo 角色');

    let info = null;
    let mode = '';
    const signer = await acquireLocalAdmin(vm, stage, mmo);
    if (signer) {
      const t = await invoke(vm, stage, 'moreSensing_getNetWorkTimeInfo', { TYPE: 'tmstp' }, mmo);
      const sig = String((await invoke(vm, stage, 'digSig_signMessage', { KEY: signer.key, MESSAGE: String(t) }, mmo)) || '');
      if (sig) { info = { sign: sig, time: t, pbkey: signer.pbkey }; mode = 'local'; }
    }
    if (!info) {
      const h = await harvestAdminSig(vm, stage, mmo);
      if (h) { info = h; mode = 'harvest'; }
    }
    if (!info) throw new Error('本机没有管理员私钥，且没有抓到可复用的管理员签名');

    let packet = '';
    let count = 0;
    for (const p of res.targets) {
      const json = JSON.stringify({ sign: info.sign, time: info.time, pbkey: info.pbkey, aim: p.sid });
      if (/\s/.test(json)) continue;
      packet += 'mark ' + json + ' clear ';
      count++;
    }
    if (!count) throw new Error('没有可发送的踢出目标');
    if (packet.length > OUTBOX_LIMIT) throw new Error('玩家数量过多，广播内容超出队列长度');
    enqueueRound(vm, packet);
    return { count: count, mode: mode };
  }

  let host = null;
  let shadow = null;
  let elGo = null;
  let elKick = null;
  let elAmount = null;
  let elMsg = null;

  function setMsg(text, ok) {
    if (!elMsg) return;
    elMsg.textContent = text;
    elMsg.style.color = ok ? '#8ce6d2' : '#f5bdc9';
  }

  function closeUi() {
    if (host) host.style.display = 'none';
  }

  function ensureUi() {
    if (host && host.isConnected !== false && shadow) return;
    host = document.createElement('div');
    host.id = 'zytt-cave-aoe';
    host.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:2147483647;isolation:isolate';
    shadow = host.attachShadow({ mode: 'open' });
    shadow.innerHTML =
      '<style>' +
      ':host{font:13px/1.6 system-ui,-apple-system,"Segoe UI","Microsoft Yahei",sans-serif;color:#e4f1f7}' +
      '.box{width:288px;padding:12px;border-radius:16px;border:1px solid #6ca5c24d;background:linear-gradient(155deg,#142a3b,#091724 65%);box-shadow:0 16px 48px #000a}' +
      '.head{display:flex;align-items:center;justify-content:space-between;font-weight:650;font-size:14px;margin-bottom:8px}' +
      '.head small{font:9px/1.2 ui-monospace,monospace;letter-spacing:1.5px;color:#8cabbc;font-weight:400}' +
      '.x{cursor:pointer;border:0;background:#ffffff10;color:#8cabbc;border-radius:8px;width:22px;height:22px;line-height:1;padding:0}' +
      'input{width:100%;box-sizing:border-box;border:1px solid #53849d48;background:#05131d;color:#e4f1f7;border-radius:9px;padding:8px 10px;font:12px/1.4 ui-monospace,monospace;outline:none}' +
      'button.go{width:100%;margin-top:8px;border:1px solid #ed91a650;border-radius:10px;padding:9px 10px;color:#fff1f4;font:650 13px/1.4 system-ui;cursor:pointer;background:linear-gradient(100deg,#5a2c3d,#3a2545)}' +
      'button.kick{border-color:#e5b56755;color:#fff4de;background:linear-gradient(100deg,#5a4524,#3b3045)}' +
      'button.go:active{transform:translateY(1px)}' +
      '.msg{margin-top:8px;font-size:11px;line-height:1.6;overflow-wrap:anywhere;color:#8cabbc}' +
      '</style>' +
      '<div class="box">' +
      '<div class="head"><span>全图广播<br><small>CAVE AOE · 除自己外全图</small></span><button class="x" id="x" title="收起">×</button></div>' +
      '<input id="amount" type="number" min="0" max="1000000000" step="1" value="1000000000" aria-label="伤害数值">' +
      '<button class="go" id="go">一键广播伤害（不含自己）</button>' +
      '<button class="go kick" id="kick">全图踢人（除自己 · 自动管理员）</button>' +
      '<div class="msg" id="msg">先运行作品并进入房间再点按钮。伤害默认 10 亿，可连续点击连发多轮广播。</div>' +
      '</div>';
    document.body.appendChild(host);
    const q = (id) => shadow.getElementById(id);
    elAmount = q('amount');
    elGo = q('go');
    elKick = q('kick');
    elMsg = q('msg');
    q('x').addEventListener('click', closeUi);
    elGo.addEventListener('click', onGo);
    elKick.addEventListener('click', onKick);
  }

  function onGo() {
    const raw = String(elAmount.value || '').trim();
    const amount = Number(raw);
    if (!raw || !Number.isFinite(amount)) { setMsg('请输入 0 至 10 亿的有限数字', false); return; }
    try {
      const res = broadcast(amount);
      setMsg('已向 ' + res.count + ' 名其他玩家加入广播伤害 ' + res.amount + '（不含自己，待发 ' + res.pending + ' 轮）', true);
    } catch (e) {
      setMsg(e && e.message ? e.message : String(e), false);
    }
  }

  function onKick() {
    kickOthers().then((res) => {
      if (res.mode === 'local') setMsg('已自动登录管理员，向 ' + res.count + ' 名其他玩家广播踢出请求', true);
      else setMsg('未找到本机管理员私钥，已复用最近的管理员签名：向 ' + res.count + ' 名其他玩家广播踢出请求', true);
    }).catch((e) => {
      setMsg(e && e.message ? e.message : String(e), false);
    });
  }

  function show() {
    ensureUi();
    if (host) host.style.display = '';
  }

  W[KEY] = { show: show, broadcast: broadcast, kick: kickOthers, version: 2 };
  ensureUi();
})();
