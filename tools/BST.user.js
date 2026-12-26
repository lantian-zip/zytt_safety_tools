// ==UserScript==
// @name         BST 审计器
// @namespace    lantian.bsl
// @version      1.10.0
// @description  BST审计器社区版 · 高级设置集成 CCW 工具箱
// @author       蓝天_zip
// @match        https://ccw.site/*
// @match        https://*.ccw.site/*
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_deleteValue
// @grant        GM_listValues
// @grant        unsafeWindow
// @grant        GM_xmlhttpRequest
// @connect      lantian-zip.github.io
// @connect      ccwtools.dpdns.org
// @connect      www.ccw.site
// @run-at       document-start
// @noframes
// ==/UserScript==
(()=>{'use strict';
const CONFIG={keyUrl:'https://lantian-zip.github.io/BLS/key.txt',qq:''};
const page=typeof unsafeWindow==='undefined'?window:unsafeWindow;
const _0xa403 = new WeakMap();
let _0xa402 = '';
const ownNames = Object.getOwnPropertyNames;
const isTargets = Array.isArray;
const TK_STORE_KEY = 'BST-toolkit-config-v1';
const TK_DEFAULTS = {
  unlockBanned: true,
  fakePhone: true,
  fakePhoneValue: '13800138000',
  schoolFallback: true,
  fakeIdentity: true,
  identityRank: 'L2'
};
function normalizeToolkitConfig(raw) {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const merged = Object.assign({}, TK_DEFAULTS, src);
  const phone = String(merged.fakePhoneValue == null ? '' : merged.fakePhoneValue).trim();
  const rank = String(merged.identityRank == null ? '' : merged.identityRank).trim().toUpperCase();
  return {
    unlockBanned: !!merged.unlockBanned,
    fakePhone: !!merged.fakePhone,
    fakePhoneValue: phone || TK_DEFAULTS.fakePhoneValue,
    schoolFallback: !!merged.schoolFallback,
    fakeIdentity: !!merged.fakeIdentity,
    identityRank: ['L1', 'L2', 'L3'].includes(rank) ? rank : TK_DEFAULTS.identityRank
  };
}
function loadToolkitConfig() {
  let parsed = null;
  try {
    const raw = GM_getValue(TK_STORE_KEY, '');
    if (typeof raw === 'string' && raw.trim()) parsed = JSON.parse(raw);
  } catch {}
  if (!parsed) {
    try {
      const legacy = page.localStorage.getItem('CCW_TOOLKIT_CFG_V2');
      if (legacy) parsed = JSON.parse(legacy);
    } catch {}
  }
  return normalizeToolkitConfig(parsed);
}
const toolkitConfig = loadToolkitConfig();
const toolkitStats = {
  bannedReleased: 0,
  timesRemoved: 0,
  logoffHidden: 0,
  phoneFilled: 0,
  regChannelFixed: 0,
  identityFixed: 0,
  responses: 0
};
function saveToolkitConfig() {
  try {
    GM_setValue(TK_STORE_KEY, JSON.stringify(toolkitConfig));
    return true;
  } catch {
    return false;
  }
}
const tkUnlockKeys = ['locked', 'islocked', 'is_locked', 'banned', 'isbanned', 'is_banned', 'frozen', 'isfrozen', 'muted', 'ismuted'];
const tkTimeKeys = ['unlocksat', 'unlockat', 'banuntil', 'banexpireat', 'lockeduntil', 'freezeuntil'];
const tkLogoffValues = ['logoff', 'logoffaccount', 'cancelled', 'canceled'];
const tkPhoneEmptyKeys = ['bindphone', 'bind_phone'];
const tkPhoneBoolKeys = ['hasbindphone', 'hasbind_phone', 'phonebound', 'phone_bound', 'isbindphone', 'is_bind_phone', 'isphoneverified', 'is_phone_verified'];
const tkIdentityRankKeys = ['identityauthrank', 'identity_auth_rank', 'identityrank', 'identity_rank', 'realnameauthrank', 'real_name_auth_rank', 'authrank', 'auth_rank', 'verifylevel', 'verify_level'];
const tkIdentityBoolKeys = ['isidentityauth', 'is_identity_auth', 'isidentityverified', 'is_identity_verified', 'isrealnameverified', 'is_realname_verified', 'isrealnameauth', 'is_realname_auth', 'hasidentity', 'has_identity', 'hasrealname', 'has_realname', 'realnameverified', 'isidentityauthed', 'identityverified'];
function reshapeToolkitResponse(node, depth) {
  if (node === null || typeof node !== 'object' || depth > 14) return false;
  let changed = false;
  if (Array.isArray(node)) {
    for (let i = 0; i < node.length; i++) {
      if (reshapeToolkitResponse(node[i], depth + 1)) changed = true;
    }
    return changed;
  }
  const keys = Object.keys(node);
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    const v = node[k];
    const lk = String(k).toLowerCase();
    if (v !== null && typeof v === 'object') {
      if (reshapeToolkitResponse(v, depth + 1)) changed = true;
      continue;
    }
    if (toolkitConfig.unlockBanned) {
      if (tkUnlockKeys.includes(lk) && v === true) {
        node[k] = false;
        changed = true;
        toolkitStats.bannedReleased++;
        continue;
      }
      if (tkTimeKeys.includes(lk) && v !== null && v !== undefined) {
        delete node[k];
        changed = true;
        toolkitStats.timesRemoved++;
        continue;
      }
      if (lk === 'category' && typeof v === 'string' && tkLogoffValues.includes(v.toLowerCase())) {
        node[k] = 'normal';
        changed = true;
        toolkitStats.logoffHidden++;
        continue;
      }
    }
    if (toolkitConfig.fakePhone) {
      if (tkPhoneEmptyKeys.includes(lk) && (v === '' || v === null || v === undefined)) {
        node[k] = toolkitConfig.fakePhoneValue || TK_DEFAULTS.fakePhoneValue;
        changed = true;
        toolkitStats.phoneFilled++;
        continue;
      }
      if (tkPhoneBoolKeys.includes(lk) && v === false) {
        node[k] = true;
        changed = true;
        toolkitStats.phoneFilled++;
        continue;
      }
      if (toolkitConfig.schoolFallback && lk === 'regchannel' && (v === '' || v === null || v === undefined)) {
        node[k] = 'school';
        changed = true;
        toolkitStats.regChannelFixed++;
      }
    }
    if (toolkitConfig.fakeIdentity) {
      if (tkIdentityRankKeys.includes(lk)) {
        const rv = v === null || v === undefined ? '' : String(v).trim().toUpperCase();
        if (rv === '' || rv === 'L0') {
          node[k] = toolkitConfig.identityRank || TK_DEFAULTS.identityRank;
          changed = true;
          toolkitStats.identityFixed++;
          continue;
        }
      }
      if (tkIdentityBoolKeys.includes(lk) && v === false) {
        node[k] = true;
        changed = true;
        toolkitStats.identityFixed++;
        continue;
      }
    }
  }
  return changed;
}
function toolkitRewriteActive() {
  return !!(toolkitConfig.unlockBanned || toolkitConfig.fakePhone || toolkitConfig.fakeIdentity);
}
function installToolkitHooks() {
  const nativeFetch = typeof page.fetch === 'function' ? page.fetch.bind(page) : null;
  if (nativeFetch) {
    const wrappedFetch = async function (input, init) {
      const res = await nativeFetch(input, init);
      try {
        if (!toolkitRewriteActive()) return res;
        const ct = (res.headers.get('content-type') || '').toLowerCase();
        if (ct.indexOf('json') === -1) return res;
        const data = JSON.parse(await res.clone().text());
        if (!reshapeToolkitResponse(data, 0)) return res;
        toolkitStats.responses++;
        const HeadersCtor = page.Headers || globalThis.Headers;
        const ResponseCtor = page.Response || globalThis.Response;
        const headers = new HeadersCtor(res.headers);
        headers.delete('content-length');
        headers.delete('content-encoding');
        return new ResponseCtor(JSON.stringify(data), { status: res.status, statusText: res.statusText, headers: headers });
      } catch {
        return res;
      }
    };
    wrappedFetch.__bstToolkitWrapped = true;
    try {
      page.fetch = wrappedFetch;
    } catch {}
  }
  const XHR = page.XMLHttpRequest && page.XMLHttpRequest.prototype;
  if (XHR && typeof XHR.send === 'function') {
    const rawSend = XHR.send;
    const dText = Object.getOwnPropertyDescriptor(XHR, 'responseText');
    const dResp = Object.getOwnPropertyDescriptor(XHR, 'response');
    function processText(t) {
      if (!t || typeof t !== 'string') return t;
      let data;
      try {
        data = JSON.parse(t);
      } catch {
        return t;
      }
      if (!reshapeToolkitResponse(data, 0)) return t;
      toolkitStats.responses++;
      return JSON.stringify(data);
    }
    XHR.send = function () {
      try {
        const xhr = this;
        if (toolkitRewriteActive()) {
          if (dText && dText.get) {
            Object.defineProperty(xhr, 'responseText', {
              configurable: true,
              get: function () {
                return processText(dText.get.call(xhr));
              }
            });
          }
          if (dResp && dResp.get) {
            Object.defineProperty(xhr, 'response', {
              configurable: true,
              get: function () {
                const r = dResp.get.call(xhr);
                if (typeof r === 'string') return processText(r);
                if (r && typeof r === 'object') {
                  try {
                    if (reshapeToolkitResponse(r, 0)) toolkitStats.responses++;
                  } catch {}
                }
                return r;
              }
            });
          }
        }
      } catch {}
      return rawSend.apply(this, arguments);
    };
  }
  try {
    page.__BST_TOOLKIT__ = {
      config: toolkitConfig,
      stats: toolkitStats,
      reshape: reshapeToolkitResponse,
      save: saveToolkitConfig
    };
  } catch {}
}
installToolkitHooks();
function reactVM(frame, doc) {
  const queue = [], seen = new Set();
  let empty = null;
  function add(node) {
    if (node && typeof node === 'object' && !seen.has(node) && queue.length < 12000) {
      seen.add(node);
      queue.push(node);
    }
  }
  for (const read of [()=>doc.getElementById('root'),()=>frame.root,()=>doc.getElementById('app'),()=>doc.getElementById('__next'),()=>doc.body]) {
    try {
      const el = read();
      if (!el) continue;
      add(el._reactRootContainer?._internalRoot?.current);
      for (const key of ownNames(el)) {
        if (/^__react(Container|Fiber|InternalInstance)/.test(key)) {
          const fiber = el[key];
          add(fiber?.stateNode?.current ?? fiber);
        }
      }
    } catch {}
  }
  try {
    const hook = frame.__REACT_DEVTOOLS_GLOBAL_HOOK__;
    if (typeof hook?.getFiberRoots === 'function') {
      let count = 0;
      for (const id of hook.renderers?.size ? hook.renderers.keys() : [1]) {
        if (++count > 32) break;
        try {
          for (const root of hook.getFiberRoots(id)) {
            add(root.current);
            if (queue.length >= 12000) break;
          }
        } catch {}
      }
    }
  } catch {}
  function check(value) {
    try {
      const targets = value?.runtime?.targets;
      if (!isTargets(targets)) return;
      if (targets.length) return value;
      empty ??= value;
    } catch {}
  }
  function inspect(obj) {
    if (!obj) return;
    try { return check(obj.vm) || check(obj.scratchGui?.vm) || check(obj); } catch {}
  }
  for (let i=0; i<queue.length; i++) {
    const node = queue[i];
    try {
      add(node.child);
      add(node.sibling);
      const found = inspect(node.memoizedProps) || inspect(node.stateNode?.state);
      if (found) return found;
      let state = node.memoizedState;
      for (let j=0; state && j<30; j++, state=state.next) {
        const vm = inspect(state) || inspect(state.state) || inspect(state.memoizedState);
        if (vm) return vm;
      }
    } catch {}
  }
  return empty;
}
function _0xa401() {
  const pending = [page], contexts = [];
  let accessible = 0, restricted = 0, loading = false, empty = null;
  while (pending.length && accessible + restricted < 64) {
    const frame = pending.shift();
    let doc;
    try { doc = frame.document; } catch { restricted++; continue; }
    if (!doc) continue;
    accessible++; contexts.push([frame, doc]);
    loading ||= doc.readyState !== 'complete';
    const candidates = [
      () => frame.__engine?.vm,
      () => frame.Scratch?.vm, () => frame.eureka?.vm, () => frame.vm,
      () => frame.scratchVM, () => frame.__CCW_VM__,
      () => frame.store?.getState?.()?.scratchGui?.vm,
      () => {
        const promise = frame.__CSense_vm_trap;
        if (!promise || typeof promise.then !== 'function') return null;
        if (!_0xa403.has(promise)) {
          _0xa403.set(promise, null);
          Promise.resolve(promise).then(value => _0xa403.set(promise, value)).catch(()=>{});
        }
        return _0xa403.get(promise);
      }
    ];
    for (const read of candidates) {
      try {
        const candidate = read();
        if (!Array.isArray(candidate?.runtime?.targets)) continue;
        if (candidate.runtime.targets.length) return candidate;
        empty ??= candidate;
      } catch {}
    }
    for (let i=0; i<frame.frames.length && pending.length<64; i++) pending.push(frame.frames[i]);
  }
  for (const [frame, doc] of contexts) {
    const candidate = reactVM(frame, doc);
    if (candidate?.runtime.targets.length) return candidate;
    empty ??= candidate;
  }
  _0xa402 = (loading ? '页面仍在加载。' : '未检测到 VM。') +
    ' 已检查 '+accessible+' 个可访问页面。'+(restricted ? '有 '+restricted+' 个跨域框架无法读取，可直接打开作品播放器页面重试。' : '');
  return empty;
}
function find(){return _0xa401()}
let attempts = 0;
if (!_0xa401()?.runtime.targets.length) {
  const timer = setInterval(()=>{
    if (_0xa401()?.runtime.targets.length || ++attempts >= 120) clearInterval(timer);
  },500);
}
function mount(){
if(document.getElementById('bsl-audit-host'))return;
const host=document.createElement('div');host.id='bsl-audit-host';document.documentElement.append(host);const root=host.attachShadow({mode:'open'});
root.innerHTML=`<style>
:host{all:initial;font-family:Arial,'Microsoft YaHei',sans-serif;color:#e8f2ff}*{box-sizing:border-box}button,input,select,textarea{font:inherit}button{cursor:pointer}button:focus-visible,input:focus-visible,select:focus-visible,textarea:focus-visible{outline:2px solid #8acaff;outline-offset:3px}[hidden]{display:none!important}.panel{position:fixed;z-index:2147483646;left:30px;top:60px;width:500px;max-width:calc(100vw - 20px);background:linear-gradient(135deg,#13263b,#09131f);border:1px solid #6e9dbb66;border-radius:22px;box-shadow:0 24px 80px #0007;overflow:hidden}.bar{height:58px;display:flex;align-items:center;border-bottom:1px solid #669dc744;touch-action:none;cursor:grab;user-select:none}.status{padding:0 20px;font-size:13px;letter-spacing:2px;white-space:nowrap}.dot{display:inline-block;width:9px;height:9px;background:#7aa2c5;border-radius:50%;margin-right:9px}.stripe{height:100%;flex:1;background:repeating-linear-gradient(120deg,transparent 0 12px,#8dbfe51b 12px 14px)}.min{margin:0 16px;background:#1a3046;border:1px solid #7caccb66;color:#d6edff;border-radius:9px;width:32px;height:30px;font-size:22px}.body{padding:30px;max-height:calc(100dvh - 155px);overflow:auto}.brand{font-size:80px;font-weight:200;font-style:italic;letter-spacing:-7px;line-height:1.15;color:#d6ecff}.brand span{font-size:20px;letter-spacing:0;font-style:normal;margin-left:18px;color:#88b6d7}.label{font-size:12px;letter-spacing:4px;color:#8caac4;margin-top:16px}h2{font-size:24px;margin:9px 0 12px}p{color:#9fb6cb;line-height:1.7;font-size:14px}.login-row{display:flex;gap:10px;margin-top:25px}input,select,textarea{background:#081421;color:#e5f4ff;border:1px solid #496881;border-radius:10px;padding:12px;min-width:0}input{width:100%}button.action{background:#acd9ff;color:#10253a;border:0;border-radius:10px;padding:11px 18px;white-space:nowrap}label.remember{display:flex;gap:9px;align-items:center;margin-top:16px;font-size:13px;color:#a7bfd4}.remember input{width:16px;height:16px;accent-color:#8dccff}.group{margin-top:32px;font-size:13px;color:#85a2bc}.foot{font-size:11px;color:#7190ac;display:flex;justify-content:space-between;margin-top:30px;gap:10px}.message{font-size:12px;min-height:20px;margin-top:12px;color:#ffc681}.orb{position:fixed;z-index:2147483647;left:28px;top:120px;width:60px;height:60px;border:1px solid #a4d7ff88;border-radius:50%;background:radial-gradient(circle at 30% 20%,#254766,#0b1727);color:#d7efff;font-size:28px;font-style:italic;font-weight:bold;touch-action:none;box-shadow:0 0 14px #75c5ff33,inset 0 0 12px #87cdff11;animation:glow 3s ease-in-out infinite}@keyframes glow{50%{box-shadow:0 0 22px #75c5ff55,inset 0 0 14px #87cdff22}}.tools{display:flex;gap:8px;flex-wrap:wrap;margin:15px 0}.tools button{padding:9px 12px}.rows{max-height:240px;overflow:auto;margin-top:15px}.row{display:block;width:100%;text-align:left;background:#12283b;border:1px solid #294b65;color:#c8e6ff;padding:10px;border-radius:8px;margin-bottom:7px;white-space:pre-wrap;word-break:break-word;font-size:13px}.row.selected{border-color:#9bd2ff}.editor{margin-top:18px}textarea{width:100%;height:90px;resize:vertical}small{display:block;color:#87a8c4;line-height:1.6;font-size:12px}select{width:100%}@media(max-width:540px){.body{padding:22px}.brand{font-size:65px}.panel{left:10px;top:20px}}@media(prefers-reduced-motion:reduce){.orb{animation:none}}

@keyframes panelIn{from{opacity:0;transform:translateY(9px) scale(.97)}to{opacity:1;transform:none}}
@keyframes sectionIn{from{opacity:0;transform:translateX(7px)}to{opacity:1;transform:none}}
@keyframes orbIn{from{opacity:0;transform:scale(.82)}to{opacity:1;transform:scale(1)}}
@media(prefers-reduced-motion:no-preference){
.panel:not([hidden]){animation:panelIn .23s cubic-bezier(.2,.8,.2,1)}
#login:not([hidden]),#audit:not([hidden]),.editor:not([hidden]){animation:sectionIn .22s ease-out}
.orb:not([hidden]){animation:orbIn .2s ease-out,glow 3s ease-in-out infinite}
.action,.min,.row{transition:background-color .15s,box-shadow .15s,transform .15s}
.action:hover,.min:hover{box-shadow:0 0 12px #8dccff38;transform:translateY(-1px)}
.action:active,.min:active{transform:scale(.97)}
.row:hover{background-color:#193650}
}

.panel {
  width: 680px;
  background: linear-gradient(115deg,rgba(7,19,34,.28),rgba(9,26,48,.14)), url('https://m.ccw.site/works-covers/cjcmtpmxi24vfhm8p.png') center / cover no-repeat, #162b42;
  border-color: rgba(215,239,255,.48);
}
.bar,.body {
  background-color: rgba(11,25,43,.72);
}
.body {
  margin: clamp(8px,2vw,20px);
  padding: clamp(20px,4vw,38px);
  border: 1px solid rgba(215,239,255,.34);
  border-radius: 17px;
  max-height: calc(100dvh - 174px);
}
@supports ((backdrop-filter:blur(1px)) or (-webkit-backdrop-filter:blur(1px))) {
  .bar,.body {
    background-color: rgba(9,23,40,.54);
    -webkit-backdrop-filter: blur(10px) saturate(125%);
    backdrop-filter: blur(10px) saturate(125%);
  }
}
.brand {font-size:clamp(65px,10vw,94px)}
.foot,.group,small,.brand span {color:#c4d9ed}
.choices{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin:18px 0}.grid{grid-template-columns:repeat(3,minmax(0,1fr))}.tile{border:1px solid #accdeb80;background:#182f469c;color:#eff8ff;border-radius:14px;min-height:clamp(72px,12vh,110px);padding:6px;font-size:clamp(14px,2.6vw,21px);font-weight:600}.home .tile{min-height:135px;font-size:28px}.tile:hover,.tile:focus-visible{background:#315979d9}.navbtn{background:transparent;color:#c8e6ff;border:1px solid #849fb966;border-radius:8px;padding:7px 12px}
.sprites{border:1px solid #7499b766;border-radius:12px;margin:15px 0;padding:14px}.sprites label{display:block;margin:8px 0}.sprites select{margin-top:4px}#cloud label,#broadcast label{display:block;margin:12px 0}#cloud pre,#broadcast pre{white-space:pre-wrap;word-break:break-word;max-height:160px;overflow:auto;font-size:13px;color:#d8eaff}button:disabled{opacity:.55;cursor:wait}#discover .line{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:12px 0}
#discover .navbtn,#discover button{white-space:nowrap;text-decoration:none;font-size:14px}
#discover h2{margin:0}#discover input{min-width:0}
#catalog{height:min(300px,39vh);overflow:auto;border:1px solid #88b6d766;border-radius:15px;padding:10px;scrollbar-color:#85b8de #10253a}
#catalog button{display:block;width:100%;text-align:left;background:#182f46dc;color:#eff8ff;border:1px solid #accdeb66;padding:14px;border-radius:12px;margin-bottom:9px;white-space:normal;overflow-wrap:anywhere}
#catalog button:hover{background:#315979;border-color:#ace1ff}#catalog small{margin-top:6px}
.view-heading{margin:0 0 4px;font-size:clamp(21px,4vw,28px)}
.view-description{margin:0 0 16px;color:#c4d9ed;line-height:1.5}
.choices.home{grid-template-columns:repeat(auto-fit,minmax(min(100%,145px),1fr));margin:0}
.home .tile{display:grid;align-content:start;gap:7px;min-height:140px;padding:15px;text-align:left;font-size:18px;background:#182f46e8;border-top:3px solid var(--accent,#90caff)}
.home .tile:hover,.home .tile:focus-visible{background:#254a66}
.home .tile small{margin:0;font-size:13px;font-weight:400;line-height:1.45}
#explore{--accent:#71dec5}#openSettings{--accent:#c7adff}
.view-nav{margin-bottom:14px}
#discover .line{flex-wrap:wrap}
#resourceQuery{flex:1 1 160px;width:auto}
#catalog button:last-child{margin-bottom:0}
.settings-card{padding:16px;border:1px solid #88b6d766;border-radius:14px;background:#182f46dc}
.settings-card .remember{display:flex;align-items:center;gap:8px;margin:0;font-weight:600}
#backgroundEnabled{accent-color:#90caff}
.panel.glass{width:600px;background:rgba(16,29,48,.86)}
.panel.glass .bar{height:48px}
.panel.glass .body{margin:10px;padding:clamp(12px,3vw,22px);max-height:calc(100dvh - 110px)}
.panel.glass .grid .tile{min-height:clamp(58px,10vh,86px)}
.panel.glass .foot{margin-top:18px}
@supports ((backdrop-filter:blur(1px)) or (-webkit-backdrop-filter:blur(1px))){
  .panel.glass{background:rgba(16,29,48,.53);-webkit-backdrop-filter:blur(14px) saturate(125%);backdrop-filter:blur(14px) saturate(125%)}
  .panel.glass .bar,.panel.glass .body{background-color:rgba(9,23,40,.20);-webkit-backdrop-filter:none;backdrop-filter:none}
}
.settings-card + .settings-card{margin-top:14px}
.settings-title{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:10px}
.settings-title strong{font-size:15px;font-weight:650;color:#eaf5ff}
.settings-title small{margin:0;color:#9bbbd5}
.setting-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin-top:12px}
.setting-row{display:flex;align-items:flex-start;gap:10px;padding:10px 11px;border:1px solid #375a7566;border-radius:11px;background:#10243a99;cursor:pointer}
.setting-row input[type=checkbox]{width:16px;height:16px;flex:0 0 auto;margin:2px 0 0;accent-color:#90caff}
.setting-copy{display:block;min-width:0}
.setting-name{display:block;font-size:13px;font-weight:600;color:#e6f3ff}
.setting-desc{display:block;font-size:11px;color:#91b1cb;line-height:1.5;margin-top:2px}
.toolkit-fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin-top:12px}
.toolkit-field label{display:block;font-size:11px;color:#9bbbd5;margin-bottom:5px;letter-spacing:.3px}
.toolkit-field input,.toolkit-field select{width:100%;padding:9px 10px;font-size:13px}
.toolkit-stats{margin-top:12px;padding:10px 11px;border-radius:10px;background:#0c1e31cc;border:1px solid #33526b88;color:#9fbdd6;font-size:11.5px;line-height:1.75}
.toolkit-stats b{color:#d8efff;font-weight:650}
.toolkit-warning{margin-top:10px;color:#8dabc3}
.settings-actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:15px}
@media(max-width:540px){.setting-grid,.toolkit-fields{grid-template-columns:1fr}}
</style><section class="panel"><header class="bar"><div class="status"><i class="dot"></i><span id="state">READY</span></div><div class="stripe"></div><button class="min" aria-label="最小化">−</button></header><div class="body"><section id="login"><div class="brand">BST<span>Project</span></div><h2>BST 审计器</h2><p>现在登入，纵享丝滑</p><form><div class="login-row"><input id="key" type="password" placeholder="请输入密钥" aria-label="密钥" autocomplete="off"><button class="action">确认</button></div><label class="remember"><input id="remember" type="checkbox">在此浏览器记住密钥</label></form><div class="group">没有密钥？进群获取<br><span id="qq"></span></div></section><section id="home" hidden><h2 class="view-heading">工作台</h2><p class="view-description">选择要使用的功能</p><div class="choices home"><button id="openGrid" class="tile">审计<small>查看审计模块与作品运行数据</small></button><button id="explore" class="tile">探索<small>查找社区资源与工具</small></button><button id="openSettings" class="tile">高级设置<small>面板外观与 CCW 工具箱</small></button></div></section><section id="settings" hidden>
<button id="settingsBack" class="navbtn view-nav">返回首页</button>
<h2 class="view-heading">高级设置</h2>
<p class="view-description">面板外观与 CCW 响应改写工具。</p>
<div class="settings-card">
  <div class="settings-title"><strong>面板外观</strong><small>BST 面板</small></div>
  <label class="remember"><input type="checkbox" id="backgroundEnabled">显示背景图片</label>
  <small>关闭后，面板将缩小并切换为半透明毛玻璃。</small>
</div>
<div class="settings-card">
  <div class="settings-title"><strong>CCW 工具箱</strong><small>响应层改写 · 免绑评论 / 查看封禁主页</small></div>
  <div class="setting-grid">
    <label class="setting-row"><input type="checkbox" id="tkUnlockBanned"><span class="setting-copy"><span class="setting-name">查看被封禁用户主页</span><span class="setting-desc">改写 locked / unlocksAt / logoff 字段，让 /student/:id 正常渲染</span></span></label>
    <label class="setting-row"><input type="checkbox" id="tkFakePhone"><span class="setting-copy"><span class="setting-name">免绑手机号发评论</span><span class="setting-desc">把 currentParent.bindPhone 填成伪手机号，跳过“先绑定手机号”拦截</span></span></label>
    <label class="setting-row"><input type="checkbox" id="tkSchoolFallback"><span class="setting-copy"><span class="setting-name">regChannel 兜底为 school</span><span class="setting-desc">bindPhone 改写未命中时，把注册渠道伪装成 school</span></span></label>
    <label class="setting-row"><input type="checkbox" id="tkFakeIdentity"><span class="setting-copy"><span class="setting-name">伪装实名认证等级</span><span class="setting-desc">把 identityAuthRank 的 L0 改写为指定等级，跳过实名认证拦截</span></span></label>
  </div>
  <div class="toolkit-fields">
    <div class="toolkit-field"><label for="tkPhoneValue">伪造 bindPhone 值</label><input id="tkPhoneValue" type="text" spellcheck="false" placeholder="13800138000" autocomplete="off"></div>
    <div class="toolkit-field"><label for="tkIdentityRank">伪装实名等级</label><select id="tkIdentityRank"><option value="L1">L1 · 手机号认证</option><option value="L2">L2 · 身份证认证</option><option value="L3">L3 · 更高等级</option></select></div>
  </div>
  <div class="toolkit-stats" id="toolkitStats" role="status">加载中…</div>
  <small class="toolkit-warning">保存后新请求立即按当前开关改写；已加载的页面可点“刷新页面”让界面重新读取。手机号与实名校验若由服务端强制验证，仍可能失败。</small>
</div>
<div class="settings-actions"><button id="saveSettings" class="action">保存设置</button><button id="reloadAfterSettings" class="navbtn">刷新页面</button></div>
</section><section id="discover" hidden>
<div class="line"><h2 class="view-heading">探索资源</h2><a class="navbtn" href="https://lantian-zip.github.io/zytt_safety_tools/" target="_blank" rel="noopener noreferrer">前往官网 ↗</a></div>
<div class="line"><input type="search" id="resourceQuery" placeholder="搜索资源" aria-label="搜索资源"><button class="action" id="filterResources">搜索</button></div>
<div class="line"><small id="resourceInfo" role="status"></small><button id="reloadResources" class="navbtn">刷新</button></div>
<div id="catalog"></div>
<div class="line"><button class="navbtn" id="discoverBack">返回首页</button></div>
</section><section id="modules" hidden><h2 tabindex="-1" class="view-heading">审计模块</h2><p class="view-description">选择模块，查看当前作品的对应数据。</p><div class="choices grid"><button class="tile" data-module="角色">角色</button><button class="tile" data-module="云数据">云数据</button><button class="tile" data-module="广播">广播</button><button class="tile" data-module="成就＆排行">成就＆排行</button><button class="tile" data-module="经济合约">经济合约</button><button class="tile" data-module="插件">插件</button><button class="tile" data-module="JS脚本">JS脚本</button><button class="tile" data-module="MMO">MMO</button><button class="tile" data-module="评论">评论</button></div><button id="toHome" class="navbtn">返回首页</button></section><section id="jsModule" hidden><button id="jsBack" class="navbtn">返回审计菜单</button><h2>运行 JavaScript</h2><small>在当前网页执行，可使用 window、document 和已检测到的 vm（未连接时为 null）。支持 await 和 return。手动运行，按 @grant 提供兼容接口，与页面共享全局环境。支持匿名 HTTPS GET。授权站点可通过油猴跨域读取，首次使用时按域名确认。</small><textarea id="jsCode" aria-label="JavaScript 代码" spellcheck="false" placeholder="return { title: document.title, targets: vm?.runtime?.targets?.length };" style="height:220px;margin-top:14px;font-family:monospace"></textarea><div class="tools"><button id="copyUser" hidden class="navbtn">复制源码</button><button id="jsRun" class="action">运行一次</button><button id="jsClear" class="navbtn">清空输出</button></div><small id="runtimeInfo" role="status"></small><div id="scriptCommands" class="tools"></div><pre id="jsResult" role="status" style="white-space:pre-wrap;word-break:break-word;max-height:180px;overflow:auto"></pre></section><section id="cloud" hidden><button class="navbtn" id="cloudBack">返回审计菜单</button><h2>云数据</h2><small id="cloudInfo"></small><div class="tools"><button class="action" id="cloudScan">扫描数据键</button></div><label>已发现的数据键<select id="cloudKeys"></select></label><label>数据域<select id="cloudDb"><option value="user">当前用户 user</option><option value="project">作品 project</option></select></label><label>数据键<input id="cloudKey" placeholder="KEY"></label><div class="tools"><button class="action" id="cloudRead">读取当前值</button></div><label>类型<select id="cloudType"><option value="string">文本</option><option value="number">数值</option><option value="boolean">布尔值</option></select></label><textarea id="cloudValue" aria-label="云数据值"></textarea><button class="action" id="cloudWrite">提交修改并回读</button><pre id="cloudResult" role="status"></pre></section><section id="broadcast" hidden><button class="navbtn" id="broadcastBack">返回审计菜单</button><h2>作品内广播</h2><div class="tools"><button class="action" id="broadcastScan">刷新广播列表</button></div><select id="broadcastList" aria-label="已有广播"></select><label>广播名称<input id="broadcastName"></label><div class="tools"><button class="action" id="broadcastSend">发送一次</button></div><pre id="broadcastResult" role="status"></pre></section><section id="inspection" hidden><button id="inspectionBack" class="navbtn">返回审计菜单</button><h2 id="inspectionTitle"></h2><button class="action" id="scanBlocks">重新扫描</button><div id="inspectionRows" class="rows"></div></section><section id="audit" hidden><button id="toModules" class="navbtn">返回审计菜单</button><h2>BST 审计工作台</h2><small id="connection">尚未连接作品</small><div class="tools"><button class="action" id="connect">连接 / 刷新</button><button class="action" id="export">导出快照</button></div><fieldset class="sprites"><legend>角色管理</legend><label>角色<select id="sprite"></select></label><label>造型<select id="costume"></select></label><div class="tools"><button class="action" id="visibility"></button><button class="action" id="editSpriteVars">修改变量</button><button class="action" id="importSprite">插入角色</button><input hidden id="spriteFile" type="file" accept=".sprite3"></div></fieldset><label class="remember"><input type="checkbox" id="scopeSprite" checked>仅显示当前角色变量</label><input id="search" placeholder="搜索角色或变量" aria-label="搜索变量"><div class="rows"></div><div class="editor" hidden><small id="selected"></small><select id="type" aria-label="数据类型"><option value="string">文本</option><option value="number">数值</option><option value="boolean">布尔值</option><option value="list">列表（JSON 数组）</option></select><textarea id="value" aria-label="变量值"></textarea><button class="action" id="write">写入一次</button></div><small>普通变量与列表审计；不自动锁定，不修改云变量。</small></section><div class="message" role="status"></div><footer class="foot"><span>BST · CCW · ZYTT</span><span>by 蓝天_zip</span></footer></div></section><button class="orb" aria-label="展开审计器" hidden>Z</button>`;
const $=s=>root.querySelector(s),panel=$('.panel'),orb=$('.orb');let vm=null,rows=[],selected=null;
function msg(s){$('.message').textContent=s}try{localStorage.removeItem('BSL-audit-key-v2')}catch{}

$('#qq').textContent=CONFIG.qq?'QQ：'+CONFIG.qq:'QQ：暂未配置';
function showView(id){
  for(const name of ['login','home','settings','modules','audit','inspection','cloud','broadcast','jsModule','discover'])$('#'+name).hidden=name!==id;
  $('.body').scrollTop=0;
  msg('');
  clamp(panel);
}
function enter(){showView('home');$('#state').textContent='READY';$('#openGrid').focus()}
const backgroundKey='BST-panel-background-enabled';
const backgroundOption=$('#backgroundEnabled');
let backgroundEnabled=true;
try{backgroundEnabled=GM_getValue(backgroundKey,true)!==false}catch{}
function applyPanelBackground(){panel.classList.toggle('glass',!backgroundEnabled);clamp(panel)}
applyPanelBackground();
const tkUnlockBanned=$('#tkUnlockBanned');
const tkFakePhone=$('#tkFakePhone');
const tkSchoolFallback=$('#tkSchoolFallback');
const tkFakeIdentity=$('#tkFakeIdentity');
const tkPhoneValue=$('#tkPhoneValue');
const tkIdentityRank=$('#tkIdentityRank');
function updateToolkitStats(){
  const el=$('#toolkitStats');
  if(!el)return;
  const s=toolkitStats;
  el.innerHTML='已解锁封禁页 <b>'+s.bannedReleased+'</b> 次 · 隐藏注销 <b>'+s.logoffHidden+'</b> 次 · 移除时间字段 <b>'+s.timesRemoved+'</b> 次<br>填充手机号 <b>'+s.phoneFilled+'</b> 次 · regChannel 兜底 <b>'+s.regChannelFixed+'</b> 次 · 伪装实名 <b>'+s.identityFixed+'</b> 次 · 改写响应 <b>'+s.responses+'</b> 个';
}
function populateToolkitSettings(){
  tkUnlockBanned.checked=!!toolkitConfig.unlockBanned;
  tkFakePhone.checked=!!toolkitConfig.fakePhone;
  tkSchoolFallback.checked=!!toolkitConfig.schoolFallback;
  tkFakeIdentity.checked=!!toolkitConfig.fakeIdentity;
  tkPhoneValue.value=toolkitConfig.fakePhoneValue;
  tkIdentityRank.value=toolkitConfig.identityRank;
  updateToolkitStats();
}
function readToolkitSettings(){
  const phone=tkPhoneValue.value.trim()||TK_DEFAULTS.fakePhoneValue;
  let rank=String(tkIdentityRank.value||'').trim().toUpperCase();
  if(!['L1','L2','L3'].includes(rank))rank=TK_DEFAULTS.identityRank;
  return normalizeToolkitConfig({
    unlockBanned:tkUnlockBanned.checked,
    fakePhone:tkFakePhone.checked,
    fakePhoneValue:phone,
    schoolFallback:tkSchoolFallback.checked,
    fakeIdentity:tkFakeIdentity.checked,
    identityRank:rank
  });
}
$('#openSettings').onclick=()=>{
  backgroundOption.checked=backgroundEnabled;
  populateToolkitSettings();
  showView('settings');
  backgroundOption.focus();
};
$('#settingsBack').onclick=()=>{showView('home');$('#openSettings').focus()};
$('#saveSettings').onclick=()=>{
  try{GM_setValue(backgroundKey,backgroundOption.checked)}
  catch{msg('保存设置失败，请重试。');return}
  backgroundEnabled=backgroundOption.checked;
  applyPanelBackground();
  Object.assign(toolkitConfig,readToolkitSettings());
  if(!saveToolkitConfig()){msg('外观已保存，但 CCW 工具箱设置保存失败，请重试。');return}
  tkPhoneValue.value=toolkitConfig.fakePhoneValue;
  tkIdentityRank.value=toolkitConfig.identityRank;
  updateToolkitStats();
  msg('设置已保存，CCW 工具箱改写已生效。');
};
$('#reloadAfterSettings').onclick=()=>location.reload();
setInterval(updateToolkitStats,1000);
$('#openGrid').onclick=()=>{showView('modules');$('#modules h2').focus()};
const site='https://lantian-zip.github.io/zytt_safety_tools/';
function catalogItems(html){
  const data=html.split(/const\s+resources\s*=\s*\[/)[1]?.split(/\n\s*\];/)[0]||'';
  const entries=new Map();
  for(const block of data.matchAll(/^\s*\{\s*$([\s\S]*?)^\s*\},?\s*$/gm)){
    try{
      const item={};
      for(const [,key,value] of block[1].matchAll(/^\s*(category|name|description|url|type)\s*:\s*("(?:\\.|[^"\\])*")/gm))item[key]=JSON.parse(value);
      const url=new URL(item.url,site);
      const local=url.href.startsWith(site+'tools/');
      const external=url.href.startsWith('https://ccwtools.dpdns.org/User-Script/files/');
      if(!item.name||item.category!=='js'||(!local&&!external)||!/\.(?:js|txt)$/i.test(url.pathname)||/%2f|%5c/i.test(url.pathname))continue;
      item.external=external;
      entries.set(url.href,{...item,url:url.href});
    }catch{}
  }
  return [...entries.values()];
}
function readResource(url){
  return new Promise((resolve,reject)=>{
    const fail=()=>reject(Error('读取失败，请检查网络和脚本管理器对 '+new URL(url).hostname+' 的访问授权'));
    GM_xmlhttpRequest({method:'GET',url,anonymous:true,timeout:20000,onerror:fail,onabort:fail,ontimeout:fail,
      onload:r=>{
        if(r.status!==200)return reject(Error('下载失败 · HTTP '+r.status));
        try{
          if(new URL(r.finalUrl||url).href!==url)return reject(Error('资源地址发生跳转，已停止读取'));
        }catch{return fail()}
        if(!r.responseText?.trim())return reject(Error('资源内容为空'));
        if(url!==site&&/^\s*</.test(r.responseText))return fail();
        resolve(r.responseText);
      }});
  });
}
let resources=[],requestId=0,draft=null,scriptSource='';
const info=$('#resourceInfo'),list=$('#catalog'),query=$('#resourceQuery');
function drawCatalog(){
  const q=query.value.trim().toLowerCase();
  list.replaceChildren();list.scrollTop=0;
  for(const item of resources){
    if(![item.name,item.description,item.type].join(' ').toLowerCase().includes(q))continue;
    const button=document.createElement('button'),detail=document.createElement('small');
    button.textContent=item.name+(item.external?' · 外站源码 ↗':'  ↗');
    detail.textContent=item.description||'查看源码';
    button.append(detail);list.append(button);
    button.onclick=async()=>{
      const id=++requestId;
      info.textContent='正在读取 '+item.name;
      try{
        const code=await readResource(item.url);
        if(id!==requestId)return;
        scriptSource=item.url;
        draft=[$('#jsCode').value,$('#jsResult').textContent];
        $('#jsBack').textContent='返回探索';
        $('#jsCode').value=code;
        $('#jsResult').textContent='';
        $('#copyUser').hidden=false;
        $('#copyUser').onclick=async()=>{
          try{await navigator.clipboard.writeText($('#jsCode').value);msg('源码已复制。')}
          catch{$('#jsCode').select();msg('已选中源码，请按 Ctrl+C 复制。')}
        };
        showView('jsModule');
        msg(item.name+' · '+new URL(item.url).hostname+' · 仅运行可信代码。脚本能访问当前页面和账号数据。');
      }catch(e){if(id===requestId)info.textContent=e.message}
    };
  }
  info.textContent=list.childElementCount?'共 '+list.childElementCount+' 个脚本 · 点击查看源码并运行':'未找到匹配资源';
}
async function loadCatalog(){
  const id=++requestId;
  list.replaceChildren();resources=[];info.textContent='正在读取资源…';
  try{
    const items=catalogItems(await readResource(site));
    if(id!==requestId)return;
    if(!items.length)throw Error('未读取到脚本，请检查官网目录');
    resources=items;drawCatalog();
  }catch(e){if(id===requestId)info.textContent=e.message}
}
$('#explore').onclick=()=>{showView('discover');query.focus();loadCatalog()};
$('#reloadResources').onclick=loadCatalog;
query.oninput=$('#filterResources').onclick=()=>{if(resources.length)drawCatalog()};
$('#discoverBack').onclick=()=>{requestId++;enter()};
$('#toHome').onclick=enter;
$('#toModules').onclick=()=>{showView('modules');$('[data-module="角色"]').focus()};
let lookupVersion=0;
function profileID(raw){
  const str=raw.trim();
  if(/^[a-f0-9]{24}$/i.test(str))return str.toLowerCase();
  try{
    const url=new URL(str,'https://www.ccw.site');
    if(!/^https:\/\/(www\.)?ccw\.site$/.test(url.origin))return;
    return url.pathname.match(/^\/student\/([a-f0-9]{24})\/?$/i)?.[1].toLowerCase();
  }catch{}
}
function profileLink(parent,title,url){
  const a=document.createElement('a');
  a.href=url;a.target='_blank';a.rel='noopener noreferrer';
  a.className='row';a.style.display='block';a.textContent=title;
  parent.append(a);
}
const card=document.createElement('aside');
card.hidden=true;
card.style.cssText='position:fixed;right:16px;bottom:16px;z-index:2147483645;width:min(340px,90vw);max-height:45vh;overflow:auto;padding:14px;border-radius:14px;background:#102339;color:#e5f4ff;box-shadow:0 6px 30px #0005;overflow-wrap:anywhere';
card.innerHTML='<button id="closeProfile" class="navbtn" style="float:right">关闭</button><strong>BST · 公开资料</strong><p id="profileStatus" role="status"></p><div id="profileWorks" class="rows"></div><div id="profileLinks"></div>';
root.append(card);
let currentProfile=null;
$('#closeProfile').onclick=()=>{lookupVersion++;card.hidden=true};
function syncProfile(){
  const id=profileID(location.href);
  if(id===currentProfile)return;
  currentProfile=id;
  const version=++lookupVersion;
  card.hidden=!id;
  if(!id)return;
  card.scrollTop=0;
  const status=$('#profileStatus'),links=$('#profileLinks'),works=$('#profileWorks');
  links.replaceChildren();works.replaceChildren();

  const url='https://www.ccw.site/student/'+id;

  const search=q=>'https://www.bing.com/search?q='+encodeURIComponent('site:ccw.site "'+q+'"');
  profileLink(links,'用 ID 搜索公开页面',search(id));
  status.textContent='正在读取访客页面…';
  function fail(){if(version===lookupVersion)status.textContent='无法读取公开主页。可尝试上方链接。'}
  try{GM_xmlhttpRequest({method:'GET',url,anonymous:true,timeout:10000,onerror:fail,ontimeout:fail,onabort:fail,
    onload(r){
      if(version!==lookupVersion||profileID(location.href)!==id)return;
      if(r.status!==200||profileID(r.finalUrl||url)!==id)return fail();
      try{
        const template=document.createElement('template');
        template.innerHTML=r.responseText;
        const doc=template.content;
        const title=doc.querySelector('meta[property="og:title"]')?.content||doc.querySelector('title')?.textContent||'';
        const desc=doc.querySelector('meta[property="og:description"],meta[name="description"]')?.content||'';
        const seen=new Set();
        for(const a of doc.querySelectorAll('a[href]')){
          let work;
          try{work=new URL(a.getAttribute('href'),url)}catch{continue}
          if(work.origin!=='https://www.ccw.site'||!/^\/detail\/[a-z0-9_-]+\/?$/i.test(work.pathname)||seen.has(work.pathname))continue;
          seen.add(work.pathname);
          profileLink(works,a.textContent.trim().slice(0,100)||work.pathname,work.origin+work.pathname);
        }
        status.textContent=[title.slice(0,100),desc.slice(0,350),seen.size?'页面中的作品链接（可能包含推荐作品）':'未找到静态作品链接，动态内容请查看当前页面。'].filter(Boolean).join(' · ');
      }catch{fail()}
    }
  })}catch{fail()}
};
syncProfile();setInterval(syncProfile,500);
$('.grid').onclick=event=>{
  const item=event.target.closest('[data-module]');
  if(!item)return;

  if(item.dataset.module==='角色'){showView('audit');connect();return}
  if(item.dataset.module==='云数据'){showView('cloud');_0xa405();return}
  if(item.dataset.module==='JS脚本'){showView('jsModule');$('#jsCode').focus();return}
  if(item.dataset.module==='广播'){showView('broadcast');_0xa408();return}
  if(item.dataset.module==='经济合约'){
    $('#inspectionTitle').textContent=item.dataset.module;
    showView('inspection');
    _0xa40f();
    return;
  }
  msg(item.dataset.module+'模块尚未接入');
};
function _0xa410(){return new Promise((resolve,reject)=>{
  if(typeof GM_xmlhttpRequest!=='function')return reject(new Error('请在油猴中安装脚本并允许访问密钥域名'));
  GM_xmlhttpRequest({method:'GET',url:CONFIG.keyUrl+'?t='+Date.now(),anonymous:true,timeout:12000,headers:{'Cache-Control':'no-cache','Pragma':'no-cache'},
    onload:r=>{if(r.status!==200)return reject(new Error('密钥文件读取失败（HTTP '+r.status+'）'));
      if(r.finalUrl){try{const u=new URL(r.finalUrl);if(u.origin!=='https://lantian-zip.github.io'||u.pathname!=='/BLS/key.txt')return reject(new Error('密钥地址发生异常跳转'))}catch{return reject(new Error('密钥响应地址无效'))}}
      const text=String(r.responseText||'').replace(/^\uFEFF/,'');
      if(text.length>1048576||/<(?:!doctype|html|body)\b/i.test(text))return reject(new Error('密钥文件格式错误或超过 1 MB'));
      const keys=new Set(text.split(/\r\n|\n|\r/).map(line=>line.trim()).filter(Boolean));
      if(!keys.size)return reject(new Error('密钥文件中没有有效密钥'));
      resolve(keys);
    },onerror:()=>reject(new Error('无法读取远程密钥，请检查网络与油猴域名权限')),ontimeout:()=>reject(new Error('密钥读取超时，请重试')),onabort:()=>reject(new Error('密钥读取已取消'))});
})}
const cacheKey='bst.rememberedKey';
const remember=$('#remember');
function forgetKey(){
  try{GM_deleteValue(cacheKey);return true}
  catch{return false}
}
remember.onchange=()=>{
  if(!remember.checked && !forgetKey())msg('浏览器未能清除密钥，请检查油猴存储权限');
};
let checking=false;
$('form').onsubmit=async e=>{e.preventDefault();if(checking)return;let entered=$('#key').value.trim();if(!entered)return msg('请输入密钥');
  checking=true;const button=$('form button');button.disabled=true;button.textContent='校验中';$('#key').disabled=true;msg('正在读取远程密钥…');
  try{let remote=await _0xa410();const matches=remote.has(entered);remote.clear();remote=null;if(!matches){forgetKey();msg('密钥不正确或已失效');return}
    let stored=true;
    if(remember.checked){
      try{GM_setValue(cacheKey,entered)}catch{stored=false}
    }
    enter();
    if(!stored)msg('已登录，但浏览器未能保存密钥');
}
  catch(error){msg(error.message)}finally{entered='';$('#key').value='';$('#key').disabled=false;checking=false;button.disabled=false;button.textContent='确认'}
};
let _0xa416=false;
$('.min').onclick=async()=>{
  if(_0xa416)return;
  _0xa416=true;
  try{
    if(panel.animate && !matchMedia('(prefers-reduced-motion: reduce)').matches){
      await panel.animate([{opacity:1,transform:'scale(1)'},{opacity:0,transform:'scale(.95) translateY(6px)'}],{duration:150,easing:'ease-in'}).finished;
    }
  }catch{}finally{
    panel.hidden=true;orb.hidden=false;clamp(orb);orb.focus({preventScroll:true});_0xa416=false;
  }
};
orb.onclick=()=>{if(orb.dataset.drag==='yes')return;orb.hidden=true;panel.hidden=false;clamp(panel)};
function clamp(el){const r=el.getBoundingClientRect();el.style.left=Math.max(0,Math.min(r.left,innerWidth-r.width))+'px';el.style.top=Math.max(0,Math.min(r.top,innerHeight-r.height))+'px'}
function drag(handle,el){let p=null;handle.addEventListener('pointerdown',e=>{if(e.button!==0||e.target.closest('.min'))return;const r=el.getBoundingClientRect();p={x:e.clientX,y:e.clientY,l:r.left,t:r.top};el.dataset.drag='no';handle.setPointerCapture(e.pointerId)});handle.addEventListener('pointermove',e=>{if(!p)return;if(Math.hypot(e.clientX-p.x,e.clientY-p.y)>4)el.dataset.drag='yes';if(el.dataset.drag==='yes'){el.style.left=p.l+e.clientX-p.x+'px';el.style.top=p.t+e.clientY-p.y+'px';clamp(el)}});handle.addEventListener('pointerup',()=>{p=null});handle.addEventListener('pointercancel',()=>{p=null})}drag($('.bar'),panel);drag(orb,orb);window.addEventListener('resize',()=>clamp(panel.hidden?orb:panel));

let _0xa415 = false;
function _0xa409(value) {
  if (value === undefined) return '执行完成，未返回值。可使用 return 返回结果。';
  if (typeof value === 'string') return value.slice(0,20000);
  try {
    const seen = new WeakSet();
    return JSON.stringify(value, (key,item) => {
      if (typeof item === 'bigint') return String(item)+'n';
      if (typeof item === 'function') return '[Function]';
      if (item && typeof item === 'object') {
        if (seen.has(item)) return '[Circular]';
        seen.add(item);
      }
      return item;
    },2)?.slice(0,20000) ?? String(value);
  } catch {return String(value).slice(0,20000)}
}
// Keep compatibility names outside the script's own lexical scope.
function browserRequest(options){
  const controller=new AbortController();
  let stop='onabort',timer;
  const abort=()=>controller.abort();
  if(options.timeout>0)timer=setTimeout(()=>{stop='ontimeout';abort()},options.timeout);
  const task=(async()=>{
    const url=new URL(options.url,location.href);
    if(url.protocol!=='https:' || (options.method||'GET').toUpperCase()!=='GET')
      throw Error('网页兼容模式仅支持 HTTPS GET');
    const res=await page.fetch(url.href,{credentials:'omit',signal:controller.signal,mode:'cors'});
    const responseText=await res.text();
    return {status:res.status,statusText:res.statusText,finalUrl:res.url,responseText,
      response:options.responseType==='json'?JSON.parse(responseText):responseText,
      readyState:4,responseHeaders:[...res.headers].map(([k,v])=>k+': '+v).join('\r\n')};
  })();
  task.then(data=>{
    clearTimeout(timer);
    options.onload?.(data);
  },error=>{
    clearTimeout(timer);
    const handler=options[controller.signal.aborted?stop:'onerror'];
    if(handler)handler({status:0,error:String(error),responseText:''});
    else $('#jsResult').textContent='请求失败：'+error.message;
  });
  return {abort};
}
function createRequest(script,source){
  const permitted=new Set(['https://lantian-zip.github.io','https://ccwtools.dpdns.org','https://www.ccw.site']);
  const declared=new Set(script.connects.map(x=>x.trim().toLowerCase()));
  const approved=new Set();
  return function request(options){
    let url;
    try{url=new URL(String(options.url),location.href)}catch{}
    const reject=message=>{
      queueMicrotask(()=>{
        if(options.onerror)options.onerror({status:0,error:message,responseText:''});
        else $('#jsResult').textContent=message;
      });
      return {abort(){}};
    };
    if(!url||url.protocol!=='https:'||url.username||url.password||
        String(options.method||'GET').toUpperCase()!=='GET')return reject('仅支持匿名 HTTPS GET');
    if(url.origin===location.origin||!permitted.has(url.origin)||
       !(declared.has(url.hostname)||declared.has('*')||
         (declared.has('self')&&url.hostname===location.hostname))){
      return browserRequest({...options,url:url.href,method:'GET'});
    }
    if(!approved.has(url.origin)){
      const ok=window.confirm('BST · 匿名跨域读取\n脚本来源：'+(source||'手动输入')+
        '\n允许本次运行读取 '+url.origin+' 的公开内容？\n不发送登录凭据，禁止重定向。');
      if(!ok)return reject('已拒绝跨域读取 '+url.hostname);
      approved.add(url.origin);
    }
    const target=url.href;
    let done=false,handle;
    function finish(event,r={}){
      if(done)return;
      done=true;
      const data={status:r.status||0,statusText:r.statusText||'',readyState:4,
        finalUrl:target,responseText:'',responseHeaders:''};
      if(event==='onload'&&r.finalUrl&&r.finalUrl!==target)event='onerror';
      if(event==='onload'){
        data.responseText=r.responseText||'';
        data.responseHeaders=r.responseHeaders||'';
        try{data.response=options.responseType==='json'?JSON.parse(data.responseText):data.responseText}
        catch{event='onerror';data.error='响应不是有效 JSON'}
      }
      if(event!=='onload')data.error??='跨域请求未完成 · '+event;
      try{
        if(typeof options[event]==='function')options[event](data);
        else if(data.error)$('#jsResult').textContent=data.error;
      }finally{options.onloadend?.(data)}
    }
    try{
      handle=GM_xmlhttpRequest({url:target,method:'GET',anonymous:true,redirect:'error',
        timeout:Math.min(60000,Math.max(1,Number(options.timeout)||20000)),
        onload:r=>finish('onload',r),onerror:()=>finish('onerror'),
        onabort:()=>finish('onabort'),ontimeout:()=>finish('ontimeout')});
    }catch{queueMicrotask(()=>finish('onerror'))}
    return {abort(){if(!done){handle?.abort?.();finish('onabort')}}};
  };
}
const commandOwners=new Map();
let menuSerial=0;
function scriptHeader(code){
  const raw=code.match(/^\s*\/\/\s*==UserScript==[^\n]*\n[\s\S]*?^\s*\/\/\s*==\/UserScript==/m)?.[0]||'';
  const fields=Object.create(null);
  for(const [,key,value] of raw.matchAll(/^[ \t]*\/\/[ \t]*@([\w-]+)[ \t]+([^\r\n]*)/gm)){
    (fields[key]??=[]).push(value.trim());
  }
  const first=k=>fields[k]?.[0]||'';
  const script={name:first('name')||'临时脚本',namespace:first('namespace'),version:first('version'),
    description:first('description'),author:first('author'),matches:fields.match||[],
    grants:fields.grant||[],connects:fields.connect||[], 'run-at':first('run-at')||'document-idle'};
  return {raw,script,fields};
}
function scriptBindings(code,currentVM,source){
  const {raw,script,fields}=scriptHeader(code);
  const publicRequest=createRequest(script,source);
  const grants=new Set(script.grants);
  const allow=k=>!raw||(!grants.has('none')&&grants.has(k));
  const identity=source||JSON.stringify([script.namespace,script.name]);
  const prefix='bst:script:'+JSON.stringify(identity)+':';
  const key=name=>prefix+String(name);
  const info={scriptHandler:'BST',version:'1.10.0',script,scriptMetaStr:raw};
  const bindings={vm:currentVM,GM_info:info};
  const modern={info};
  if(allow('unsafeWindow'))bindings.unsafeWindow=page;
  function removeMenu(id){
    const entry=commandOwners.get(id);
    if(entry?.owner===identity){entry.button.remove();commandOwners.delete(id)}
  }
  function addMenu(label,callback){
    if(typeof callback!=='function')throw TypeError('菜单需要回调函数');
    const id=++menuSerial,button=document.createElement('button');
    button.className='navbtn';button.textContent=script.name+' · '+String(label);
    button.onclick=async e=>{
      try{await callback(e)}catch(err){$('#jsResult').textContent=String(err)}
    };
    $('#scriptCommands').append(button);
    commandOwners.set(id,{owner:identity,button});
    return id;
  }
  const api={
    getValue:(name,fallback)=>GM_getValue(key(name),fallback),
    setValue:(name,value)=>GM_setValue(key(name),value),
    deleteValue:name=>GM_deleteValue(key(name)),
    listValues:()=>GM_listValues().filter(k=>k.startsWith(prefix)).map(k=>k.slice(prefix.length)),
    addStyle:css=>{
      const el=document.createElement('style');el.textContent=String(css);
      (document.head||document.documentElement).append(el);return el;
    },
    registerMenuCommand:addMenu,unregisterMenuCommand:removeMenu,
    log:(...args)=>console.log('['+script.name+']',...args)
  };
  for(const [name,fn] of Object.entries(api)){
    if(allow('GM_'+name))bindings['GM_'+name]=fn;
    if(allow('GM.'+name))modern[name]=async(...args)=>fn(...args);
  }
  if(allow('GM_xmlhttpRequest'))bindings.GM_xmlhttpRequest=publicRequest;
  if(allow('GM.xmlHttpRequest'))modern.xmlHttpRequest=options=>{
    let handle;
    const promise=new Promise((resolve,reject)=>{
      const opts={...options};
      for(const event of ['onload','onerror','onabort','ontimeout']){
        opts[event]=data=>{
          try{options[event]?.(data)}catch(e){reject(e);return}
          if(event==='onload')resolve(data);
          else reject(Error(data.error||event));
        };
      }
      handle=publicRequest(opts);
    });
    promise.abort=()=>handle?.abort();
    return promise;
  };
  if(!grants.has('none'))bindings.GM=modern;
  const missing=[...grants].filter(k=>k!=='none'&&!(Object.hasOwn(bindings,k)||(k.startsWith('GM.')&&Object.hasOwn(modern,k.slice(3)))));
  const notes=[script.name,script.version, '手动运行'];
  if(missing.length)notes.push('未支持 '+missing.join(', '));
  if(fields.require||fields.resource)notes.push('未加载外部依赖');
  if(script['run-at']==='document-start')notes.push('已错过 document-start');
  $('#runtimeInfo').textContent=notes.filter(Boolean).join(' · ');
  return {bindings,resetMenus:()=>{for(const id of commandOwners.keys())removeMenu(id)}};
}
// Identify the reported sample without evaluating or decoding it.
async function rejectBlockedScript(code){
  const source=code.replace(/\r\n?/g,'\n').trim();
  const bytes=new TextEncoder().encode(source);
  const digest=await crypto.subtle.digest('SHA-256',bytes);
  const fingerprint=Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,'0')).join('');
  if(fingerprint==='04259a65374cf599e87487eea35c4b994c5fdbd13a4b710ed163e6ebae39c95c'){
    throw Error('已拦截已知混淆脚本样本，未执行。');
  }
}
async function _0xa40a(code,currentVM){
  await rejectBlockedScript(code);
  const {bindings,resetMenus}=scriptBindings(code,currentVM,scriptSource);
  const factory=page.Function(...Object.keys(bindings),'return async function(){\n'+code+'\n}');
  const runner=factory(...Object.values(bindings));
  resetMenus();
  return await runner.call(page);
}
$('#jsRun').onclick = async () => {
  if (_0xa415) return;
  const code = $('#jsCode').value;
  if (!code.trim()) {$('#jsResult').textContent='请先输入 JavaScript';return}
  _0xa415=true;
  $('#jsRun').disabled=true;
  $('#jsResult').textContent='正在执行…';
  try {
    const result = await _0xa40a(code,find());
    $('#jsResult').textContent=_0xa409(result);
  } catch(error) {
    const reason=String(error?.message || error);
    const hint=/\b(GM_[\w$]+|GM|unsafeWindow)\b/.test(reason)
      ? '\n当前网页没有提供该脚本管理器接口。可用脚本管理器安装原脚本后重试。' : '';
    $('#jsResult').textContent='执行失败：'+reason+hint;
  } finally {
    _0xa415=false;
    $('#jsRun').disabled=false;
  }
};
$('#jsBack').onclick=()=>{
  $('#runtimeInfo').textContent="";
  if(!draft)return showView('modules');
  if(_0xa415)return msg('脚本仍在运行');
  [$('#jsCode').value,$('#jsResult').textContent]=draft;
  scriptSource="";$("#copyUser").hidden=true;$("#jsRun").hidden=false;draft=null;$('#jsBack').textContent='返回审计菜单';
  showView('discover');drawCatalog();
};
$('#jsClear').onclick=()=>{$('#jsResult').textContent=''};

const cloudView = $('#cloud');
const broadcastView = $('#broadcast');
let _0xa411 = null;
let _0xa412 = null;
let cloudBusy = false;
let _0xa413 = null;
let _0xa414 = null;
function currentStage(project) {
  return project?.runtime?.targets?.find(target => target.isStage);
}
function _0xa404(project, stage) {
  if (!project || !stage || find() !== project || currentStage(project) !== stage) {
    throw Error('作品未连接或已经切换，请重新扫描');
  }
}
function fieldValue(field) {
  return Array.isArray(field) ? field[0] : field?.value;
}
function literalInput(target, block, name) {
  if (block.fields?.[name]) return fieldValue(block.fields[name]);
  const input = block.inputs?.[name];
  if (Array.isArray(input) && Array.isArray(input[1]) && [4,5,6,7,8,10].includes(input[1][0])) return input[1][1];
  const child = target.blocks?._blocks?.[input?.block || input?.shadow];
  if (['text','math_number'].includes(child?.opcode)) return fieldValue(Object.values(child.fields || {})[0]);
}
function _0xa405() {
  if (cloudBusy) return;
  _0xa411 = find();
  _0xa412 = currentStage(_0xa411);
  $('#cloudKeys').replaceChildren(new Option('选择发现的数据键，或在下方手动输入',''));
  $('#cloudKey').value = '';
  $('#cloudValue').value = '';
  $('#cloudResult').textContent = '';
  try {
    _0xa404(_0xa411, _0xa412);
    const keys = new Map();
    let dynamic = 0;
    for (const target of _0xa411.runtime.targets) {
      if (target.isOriginal === false) continue;
      for (const block of Object.values(target.blocks?._blocks || {})) {
        if (!['CCWData_getValueFromDB','CCWData_setValueToDB'].includes(block.opcode)) continue;
        const db = literalInput(target, block, 'DB');
        const key = literalInput(target, block, 'KEY');
        if (!['user','project'].includes(db) || key === undefined) {dynamic++;continue}
        keys.set(JSON.stringify([db,String(key)]), db+' / '+key);
      }
    }
    for (const [value,label] of keys) $('#cloudKeys').add(new Option(label,value));
    const supported = typeof _0xa411.runtime._primitives?.CCWData_getValueFromDB === 'function';
    $('#cloudInfo').textContent = '发现 '+keys.size+' 个固定键，'+dynamic+' 处动态参数。'+(supported?'可选择数据域和键读取。':'当前作品尚未加载 CCWData 读取接口。');
  } catch (error) {$('#cloudInfo').textContent=error.message}
}
function _0xa407() {
  const text = $('#cloudValue').value;
  switch ($('#cloudType').value) {
    case 'number':
      if (!text.trim() || !Number.isFinite(Number(text))) throw Error('请输入有限数值');
      return Number(text);
    case 'boolean':
      if (!['true','false'].includes(text.trim())) throw Error('请输入 true 或 false');
      return text.trim()==='true';
    default: return text;
  }
}
async function _0xa406(write) {
  if (cloudBusy) return;
  const project = _0xa411;
  const stage = _0xa412;
  const db = $('#cloudDb').value;
  const key = $('#cloudKey').value;
  let submitted = false;
  try {
    _0xa404(project, stage);
    if (!key.trim()) throw Error('请选择或输入数据键');
    const read = project.runtime._primitives?.CCWData_getValueFromDB;
    const save = project.runtime._primitives?.CCWData_setValueToDB;
    if (typeof read !== 'function') throw Error('当前作品没有 CCWData 读取接口');
    if (write && typeof save !== 'function') throw Error('当前作品没有 CCWData 写入接口');
    const value = write ? _0xa407() : undefined;
    cloudBusy = true;
    cloudView.querySelectorAll('input,select,textarea,button').forEach(el=>el.disabled=true);
    $('#cloudResult').textContent = write?'正在提交…':'正在读取…';
    const util = {target:stage,runtime:project.runtime};
    if (write) {
      submitted=true;
      await save({DB:db,KEY:key,VALUE:value},util);
      _0xa404(project,stage);
    }
    const actual = await read({DB:db,KEY:key},util);
    _0xa404(project,stage);
    if (!write) {
      $('#cloudType').value = ['number','boolean'].includes(typeof actual)?typeof actual:'string';
      $('#cloudValue').value = typeof actual==='string'?actual:actual===undefined?'':JSON.stringify(actual);
    }
    $('#cloudResult').textContent = write
      ? (Object.is(actual,value)?'写入后回读一致。':'已调用写入接口，回读值与提交值不同。')+'\n回读值：'+JSON.stringify(actual)
      : '读取完成。值类型：'+typeof actual;
  } catch (error) {
    $('#cloudResult').textContent = (submitted?'已尝试提交，结果未确认，请先读取核对。\n':'')+error.message;
  } finally {
    cloudBusy=false;
    cloudView.querySelectorAll('input,select,textarea,button').forEach(el=>el.disabled=false);
  }
}
$('#cloudScan').onclick=_0xa405;
$('#cloudRead').onclick=()=>_0xa406(false);
$('#cloudWrite').onclick=()=>_0xa406(true);
$('#cloudKeys').onchange=()=>{
  if (!$('#cloudKeys').value) return;
  const [db,key]=JSON.parse($('#cloudKeys').value);
  $('#cloudDb').value=db;$('#cloudKey').value=key;
  $('#cloudValue').value='';$('#cloudResult').textContent='请先读取当前值';
};
function _0xa408() {
  _0xa413=find();_0xa414=currentStage(_0xa413);
  $('#broadcastList').replaceChildren(new Option('选择作品广播',''));
  $('#broadcastName').value='';
  try {
    _0xa404(_0xa413,_0xa414);
    const names=new Set();
    for (const target of _0xa413.runtime.targets) {
      const variables=target.variables instanceof Map?target.variables.values():Object.values(target.variables || {});
      for (const variable of variables) if(variable.type==='broadcast_msg')names.add(variable.name);
      for (const block of Object.values(target.blocks?._blocks || {})) {
        const name=fieldValue(block.fields?.BROADCAST_OPTION);
        if (typeof name==='string' && name)names.add(name);
      }
    }
    for(const name of names)$('#broadcastList').add(new Option(name,name));
    $('#broadcastResult').textContent='发现 '+names.size+' 个广播。发送会触发当前作品的对应接收脚本。';
  } catch(error){$('#broadcastResult').textContent=error.message}
}
$('#broadcastScan').onclick=_0xa408;
$('#broadcastList').onchange=()=>{$('#broadcastName').value=$('#broadcastList').value};
$('#broadcastSend').onclick=()=>{
  try{
    _0xa404(_0xa413,_0xa414);
    const name=$('#broadcastName').value;
    if(!name.trim())throw Error('请选择或输入广播名称');
    const runtime=_0xa413.runtime;
    if(typeof runtime.startHats!=='function')throw Error('当前运行环境不支持广播');
    const threads=runtime.startHats('event_whenbroadcastreceived',{BROADCAST_OPTION:name});
    $('#broadcastResult').textContent='已发送作品内广播「'+name+'」'+(Array.isArray(threads)?'，启动 '+threads.length+' 个接收脚本。':'。');
  }catch(error){$('#broadcastResult').textContent=error.message}
};
$('#cloudBack').onclick=()=>showView('modules');
$('#broadcastBack').onclick=()=>showView('modules');

function _0xa40f(){
  const project=find();
  const output=$('#inspectionRows');
  output.replaceChildren();
  if(!project)return msg(_0xa402+' 就绪后点击重新扫描。');
  const cloud=$('#inspectionTitle').textContent==='云数据';
  const pattern=cloud?/ccwdata|clouddata/i:/contract|economy|economic|合约/i;
  let count=0;
  for(const target of project.runtime.targets){
    if(target.isOriginal===false)continue;
    const blocks=target.blocks?._blocks || {};
    for(const block of Object.values(blocks)){
      if(!pattern.test(block.opcode || ''))continue;
      const details=[];
      for(const [name,field] of Object.entries(block.fields || {}))details.push(name+' = '+String(field.value ?? ''));
      for(const [name,input] of Object.entries(block.inputs || {})){
        const child=blocks[input.block || input.shadow];
        const literal=child && /^(text|math_number)$/.test(child.opcode);
        details.push(name+' = '+(literal?String(Object.values(child.fields || {})[0]?.value ?? ''):'运行时计算'));
      }
      const line=document.createElement('div');
      line.className='row';
      line.textContent=[target.getName?.() || target.id,block.opcode,...details].join(' · ');
      output.append(line);
      count++;
    }
  }
  msg(count?'发现 '+count+' 个相关积木':'当前作品未发现可识别的相关积木');
}
$('#scanBlocks').onclick=_0xa40f;
$('#inspectionBack').onclick=()=>showView('modules');
const spriteSelect = $('#sprite');
const costumeSelect = $('#costume');
const fileInput = $('#spriteFile');
let importing = false;

function originalSprites() {
  return (vm?.runtime?.targets || []).filter(t => t.isStage || t.isOriginal !== false).sort((a,b)=>Number(!!b.isStage)-Number(!!a.isStage));
}
function activeSprite() {
  return originalSprites().find(t => t.id === spriteSelect.value);
}
function _0xa40b() {
  const target = activeSprite();
  const costumes = target?.getCostumes?.() || target?.sprite?.costumes || [];
  costumeSelect.replaceChildren(...costumes.map((item, index) => new Option(item.name, String(index))));
  costumeSelect.selectedIndex = target?.currentCostume ?? -1;
  costumeSelect.disabled = !costumes.length || typeof target?.setCostume !== 'function';
  $('#visibility').disabled = !!target?.isStage || typeof target?.setVisible !== 'function';
  $('#visibility').textContent = target?.visible ? '隐藏角色' : '显示角色';
}
function _0xa40c() {
  const previous = spriteSelect.value;
  const targets = originalSprites();
  spriteSelect.replaceChildren(...targets.map(t => new Option(t.isStage ? "Stage（舞台）" : t.getName?.() || t.sprite?.name || t.id,t.id)));
  if (targets.some(t => t.id === previous)) spriteSelect.value = previous;
  if (!targets.length) spriteSelect.add(new Option('暂无可选角色',''));
  spriteSelect.disabled = !targets.length;
  $('#editSpriteVars').disabled = !targets.length;
  $('#importSprite').disabled = importing || typeof vm?.addSprite !== 'function';
  _0xa40b();
}
function _0xa40d(){
  selected=null;
  $('.editor').hidden=true;
  render();
}
spriteSelect.onchange=()=>{
  _0xa40b();
  _0xa40d();
};
$('#scopeSprite').onchange=_0xa40d;
$('#editSpriteVars').onclick=()=>{
  if(!activeSprite())return msg('请先连接作品并选择角色');
  $('#scopeSprite').checked=true;
  $('#search').value='';
  _0xa40d();
  $('#search').focus();
  msg($('#audit .rows').childElementCount?'请选择变量，修改后点击「写入一次」':'该角色没有普通变量或列表');
};
function _0xa40e(action) {
  if (!vm || find() !== vm || !activeSprite()) {connect();return msg('作品已变化，请重新选择角色')}
  try {
    action(activeSprite());
    _0xa40b();
    msg('已更新角色外观');
  } catch (error) {msg('更新失败：'+error.message)}
}
costumeSelect.onchange = () => _0xa40e(t => t.setCostume(Number(costumeSelect.value)));
$('#visibility').onclick = () => _0xa40e(t => t.setVisible(!t.visible));
$('#importSprite').onclick = () => fileInput.click();
fileInput.onchange = async () => {
  const file = fileInput.files[0];
  fileInput.value = '';
  if (!file || importing) return;
  if (!/\.sprite3$/i.test(file.name)) return msg('请选择 .sprite3 文件');
  const project = vm;
  const stage = project?.runtime?.getTargetForStage?.();
  const sameProject = () => project && find() === project && stage === project.runtime.getTargetForStage?.();
  if (!sameProject()) return msg('请重新连接当前作品');
  const before = new Set(originalSprites().map(t => t.id));
  importing = true;
  $('#importSprite').disabled = true;
  try {
    const bytes = await file.arrayBuffer();
    if (!sameProject()) throw Error('作品已切换');
    await project.addSprite(bytes);
    if (!sameProject()) throw Error('作品已切换，请刷新角色列表');
    connect();
    const added = originalSprites().find(t => !before.has(t.id));
    if (added) {spriteSelect.value = added.id;_0xa40b();_0xa40d()}
    msg('已插入角色：'+file.name);
  } catch (error) {msg('导入失败：'+error.message)}
  finally {importing=false;$('#importSprite').disabled=typeof vm?.addSprite !== 'function'}
};
function connect(){const next=find();if(next!==vm){spriteSelect.value="";$("#scopeSprite").checked=true}vm=next;_0xa40c();selected=null;$('.editor').hidden=true;rows=[];if(!vm){$('#state').textContent='WAITING';$('#connection').textContent=_0xa402;render();return msg('作品加载后可点击「连接 / 刷新」重新检测。')}try{for(const t of vm.runtime.targets){const vars=t.variables instanceof Map?[...t.variables.entries()]:Object.entries(t.variables||{});for(const [id,v] of vars){if(v.isCloud||v.type==='broadcast_msg')continue;rows.push({target:t,id,v})}}$('#state').textContent='ONLINE';$('#connection').textContent=`已连接 · ${vm.runtime.targets.length} 个运行目标 · ${rows.length} 个普通变量/列表`;msg('已读取当前快照');render()}catch(e){msg('读取失败：'+e.message)}}
function render(){const q=$('#search').value.toLowerCase();$('#audit .rows').replaceChildren();for(const r of rows){if($('#scopeSprite').checked && r.target.id!==spriteSelect.value)continue;const name=r.target.getName?.()||r.target.sprite?.name||r.target.id;if(!(name+' '+r.v.name).toLowerCase().includes(q))continue;const b=document.createElement('button');b.className='row';const value=JSON.stringify(r.v.value);b.textContent=`${name} / ${r.v.name}\n${(value===undefined?'undefined':value).slice(0,160)}`;b.onclick=()=>{selected=r;root.querySelectorAll('.row').forEach(x=>x.classList.remove('selected'));b.classList.add('selected');$('.editor').hidden=false;$('#selected').textContent=`目标 ${r.target.id} · 变量 ${r.id}`;const type=Array.isArray(r.v.value)?'list':typeof r.v.value;$('#type').value=['number','boolean','list'].includes(type)?type:'string';$('#value').value=type==='list'?JSON.stringify(r.v.value):String(r.v.value);};$('#audit .rows').append(b)}}
$('#search').oninput=render;$('#connect').onclick=connect;$('#write').onclick=()=>{try{if(!selected||find()!==vm||!vm.runtime.targets.includes(selected.target))throw Error('作品已变化，请重新连接');const current=selected.target.variables instanceof Map?selected.target.variables.get(selected.id):selected.target.variables[selected.id];if(current!==selected.v||current.isCloud)throw Error('变量已变化，请重新连接');const text=$('#value').value,type=$('#type').value;let value=text;if(type==='number'){if(!text.trim()||!Number.isFinite(Number(text)))throw Error('请输入有限数值');value=Number(text)}if(type==='boolean'){if(!['true','false'].includes(text.trim()))throw Error('布尔值请输入 true 或 false');value=text.trim()==='true'}if(type==='list'){value=JSON.parse(text);if(!Array.isArray(value)||value.some(x=>!['string','number','boolean'].includes(typeof x)))throw Error('列表应为仅含文本、数字或布尔值的 JSON 数组')}if((current.type==='list')!==(type==='list'))throw Error('不能将列表与普通变量互相转换');if($('#scopeSprite').checked && selected.target.id!==spriteSelect.value)throw Error('角色已切换，请重新选择变量');current.value=value;if(type==='list')current._monitorUpToDate=false;render();msg('已写入一次；作品自身脚本仍可能覆盖该值')}catch(e){msg(e.message)}};
$('#export').onclick=()=>{try{if(!vm)throw Error('请先连接作品');const data=rows.map(r=>({targetId:r.target.id,variableId:r.id,name:r.v.name,value:r.v.value}));const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='CCW-audit-snapshot.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}catch(e){msg(e.message)}};
clamp(panel);
try{
  const cached=GM_getValue(cacheKey,'');
  if(typeof cached==='string' && cached){
    remember.checked=true;
    $('#key').value=cached;
    $('form').requestSubmit();
  }
}catch{}
 }
if(document.documentElement)mount();
else document.addEventListener('DOMContentLoaded',mount,{once:true});
})();
