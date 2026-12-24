/* ミミ：関節＋指つきベクターキャラクター（画像ファイル不要）
   腕は肩→ひじ→手首を1本の曲線で描き、手は指1本ずつの長さ・角度を補間して形を変える。 */
(function () {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg', INK = '#2e2733';
  const TAU = Math.PI * 2, sin = Math.sin, cos = Math.cos;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, k) => a + (b - a) * k;
  const ease = k => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };
  let uid = 0;

  /* ---- 手の形：指 [付け根x, 付け根y, 角度, 長さ, 太さ] ×3 ＋ 親指。pad=肉球, crease=にぎり線 ---- */
  const HANDS = {
    open:  { f: [[-11, -25, -27, 13, 15], [0, -28, 0, 15, 15.5], [11, -25, 27, 13, 15]], th: [13, -11, 72, 13, 13.5], pr: 17.5, pad: 1, cr: 0 },
    flat:  { f: [[-10, -25, -5, 13, 15], [0, -27, 0, 15, 15], [10, -25, 5, 13, 15]], th: [12, -12, 30, 11, 12], pr: 17, pad: 0, cr: .9 },
    relax: { f: [[-9, -24, -7, 5, 15], [0, -26, 0, 6, 15], [9, -24, 7, 5, 15]], th: [-12, -13, -34, 8, 12], pr: 17, pad: 0, cr: 0.75 },
    fist:  { f: [[-10, -23, -6, 1, 15], [0, -25, 0, 1, 15], [10, -23, 6, 1, 15]], th: [9, -14, -58, 7, 12], pr: 18.5, pad: 0, cr: 1 },
    point: { f: [[-10, -21, -10, 1, 14], [1, -27, 0, 22, 14.5], [10, -21, 10, 1, 14]], th: [10, -12, -60, 8, 12], pr: 18, pad: 0, cr: 0.6 },
    thumb: { f: [[-10, -23, -6, 1, 15], [0, -25, 0, 1, 15], [10, -23, 6, 1, 15]], th: [-11, -14, -88, 19, 14.5], pr: 18.5, pad: 0, cr: 1 }
  };
  const packHand = n => { const h = HANDS[n]; return [].concat(h.f[0], h.f[1], h.f[2], h.th, [h.pr, h.pad, h.cr]); };
  const HAND_VEC = {}; Object.keys(HANDS).forEach(n => { HAND_VEC[n] = packHand(n); });

  /* ---- 基本姿勢（lx..=画面左の手 / rx..=画面右の手, 回転0=指が上） ---- */
  const REST = {
    lx: 117, ly: 326, lr: 192, lh: 'relax', rx: 283, ry: 326, rr: -192, rh: 'relax',
    body: 0, bx: 0, by: 0, head: 0, hx: 0, hy: 0, earL: 0, earR: 0, gx: 0, gy: 0,
    eye: 1, happy: 0, wide: 0, browA: 0, browY: 0, brow: 0, smile: 1, open: 0, mw: 1, blush: .35,
    hop: 0, tailAmp: 1, tailUp: 0, mega: 0, fan: 0, flag: 0, spark: 0, footL: 0, footR: 0
  };
  const NUM = Object.keys(REST).filter(k => typeof REST[k] === 'number');
  /* バネ定数（硬さ, 減衰比） 手は少し行き過ぎて戻る */
  const SPR = { lx: [130, .72], ly: [130, .72], rx: [130, .72], ry: [130, .72], lr: [150, .7], rr: [150, .7], head: [90, .62], earL: [170, .38], earR: [170, .38], hop: [600, 1], eye: [900, 1], open: [900, 1], happy: [900, 1], gx: [260, .9], gy: [260, .9], by: [140, .6], mega: [160, .85], fan: [160, .85], flag: [160, .85] };

  function svg(tag, at, parent) {
    const e = document.createElementNS(NS, tag);
    for (const k in at) e.setAttribute(k, at[k]);
    if (parent) parent.appendChild(e);
    return e;
  }

  /* ---- しぐさ：t=しぐさ開始からの秒, v=声の大きさ ---- */
  const G = {
    stand: (t) => ({ head: sin(t * 1.1) * 2, tailAmp: 1 }),
    look: (t) => { const k = sin(t * 1.5); return { gx: k * 8, head: k * 4, hx: k * 3, earL: k > .3 ? -8 : 0, earR: k < -.3 ? 8 : 0, brow: .5, browY: -2 }; },
    wave: (t, v) => { const w = sin(t * 9); return { rx: 330 + w * 13, ry: 176 - Math.abs(w) * 3, rr: 14 + w * 22, rh: 'open', lx: 126, ly: 318, lr: 200, head: -4 + w * 1.2, body: -1.5, happy: t % 3 > 2.1 ? 1 : 0, blush: .8, open: .45, earL: -4, earR: 4 }; },
    explain: (t, v) => { const a = sin(t * 2.6), b = sin(t * 2.6 + 2); return { lx: 84 + a * 10, ly: 276 + b * 9, lr: -48 + a * 12, lh: 'open', rx: 316 + b * 10, ry: 276 - a * 9, rr: 48 - b * 12, rh: 'open', head: a * 3.5, hy: -v * 3, body: a * 1.6 }; },
    pointUp: (t, v) => { const b = Math.abs(sin(t * 4)); return { rx: 312, ry: 192 - b * 6, rr: 8, rh: 'point', lx: 134, ly: 316, lr: 120, lh: 'fist', head: -4, brow: .8, browY: -4, wide: .3 }; },
    mega: (t, v) => ({ mega: 1, lx: 104 - v * 3, ly: 236 - v * 2, lr: 8, lh: 'fist', rx: 316 + sin(t * 3) * 7, ry: 272 - v * 14, rr: 46 + sin(t * 3) * 10, rh: 'open', head: 3 + sin(t * 3.2) * 2, hx: 5, hy: -v * 3, body: 1.5, brow: .9, browA: .5, gx: -2 }),
    choice: (t, v) => ({ rx: 306, ry: 306 + sin(t * 7) * 5, rr: 172, rh: 'point', lx: 88, ly: 268, lr: -42, lh: 'open', gy: 6, gx: 2, head: 3, hy: 2, brow: .5, browY: -2 }),
    cheer: (t, v) => { const j = Math.abs(sin(t * 4.6)), s = sin(t * 9.2); return { hop: j * 34, lx: 66 + s * 6, ly: 150 - j * 14, lr: -20 - s * 13, lh: 'open', rx: 334 - s * 6, ry: 150 - j * 14, rr: 20 + s * 13, rh: 'open', head: sin(t * 4.6) * 4, happy: 1, open: .85, mw: 1.12, blush: 1, tailAmp: 2.2, by: -j * 3 + (1 - j) * 4, earL: -10 + j * 8, earR: 10 - j * 8, footL: j * 7, footR: j * 7, spark: 1 }; },
    fan: (t, v) => { const s = sin(t * 7); const j = Math.abs(sin(t * 3.5)); return { hop: j * 14, fan: 1, rx: 332 + s * 7, ry: 214 - j * 6, rr: 3 + s * 15, rh: 'fist', lx: 72 - s * 8, ly: 176 + s * 8, lr: -24 - s * 12, lh: 'open', happy: 1, open: .7, blush: 1, body: s * 2.4, head: -s * 4, tailAmp: 1.8, spark: 1 }; },
    flag: (t, v) => { const s = sin(t * 5), j = Math.abs(sin(t * 2.5)); return { hop: j * 16, flag: 1, rx: 316 + s * 5, ry: 226 - j * 5, rr: 6 + s * 7, rh: 'fist', lx: 66, ly: 156 - j * 8, lr: -18 + s * 12, lh: 'open', happy: 1, open: .75, mw: 1.1, blush: 1, head: s * 3, tailAmp: 2, spark: 1 }; },
    clap: (t, v) => { const c = Math.pow(Math.abs(sin(t * 8)), .6); return { lx: 178 - c * 40, ly: 306 - c * 8, lr: 12 - c * 16, lh: 'flat', rx: 222 + c * 40, ry: 306 - c * 8, rr: -12 + c * 16, rh: 'flat', happy: 1, open: .6, blush: 1, by: -c * 2, tailAmp: 1.7 }; },
    good: (t, v) => { const b = Math.exp(-t * 3) * sin(t * 16) * 8; return { rx: 322, ry: 258 + b, rr: -88, rh: 'thumb', lx: 128, ly: 318, lr: 128, lh: 'fist', head: -5, eye: 1, happy: t % 2.6 > 1.9 ? 1 : 0, blush: .9, open: .3, smile: 1.2 }; },
    think: (t, v) => ({ rx: 246, ry: 262 + sin(t * 2) * 2, rr: -26, rh: 'point', lx: 226, ly: 326, lr: 82, lh: 'relax', head: 7 + sin(t * 1.4) * 2, gx: -5, gy: -7, brow: 1, browA: -.55, browY: -3, smile: .15, mw: .7, earL: 5, earR: 10, tailAmp: .6 }),
    fight: (t, v) => { const p = Math.max(0, sin(t * 6)); return { lx: 114, ly: 284 - p * 22, lr: -4, lh: 'fist', rx: 286, ry: 284 - p * 22, rr: 4, rh: 'fist', by: (1 - p) * 4, head: sin(t * 3) * 3, brow: 1, browA: .35, browY: -2, blush: .7, open: .35 }; },
    oops: (t, v) => ({ lx: 104, ly: 248, lr: 8, lh: 'open', rx: 296, ry: 248, rr: -8, rh: 'open', head: sin(t * 13) * 3 * Math.exp(-t * 1.6), wide: 1, brow: 1, browY: -8, browA: -.5, smile: -.5, open: .55, mw: .55, earL: -14, earR: 14, by: 4 }),
    salute: (t, v) => ({ rx: 330, ry: 172, rr: -42, rh: 'flat', lx: 116, ly: 330, lr: 190, body: 0, by: -4, head: 0, brow: .7, browA: .3, smile: 1.1, earL: -5, earR: 5 }),
    groom: (t, v) => { const s = sin(t * 7); return { rx: 288 + s * 5, ry: 230 + s * 9, rr: -34 + s * 9, rh: 'relax', head: 9 + s * 2, happy: 1, blush: .6, smile: 1.1, tailAmp: .7 }; },
    pet: (t, v) => { const s = sin(t * 5); return { lx: 132, ly: 262 + s * 4, lr: 14, lh: 'relax', rx: 268, ry: 262 + s * 4, rr: -14, rh: 'relax', happy: 1, blush: 1, earL: -22, earR: 22, head: s * 5, body: s * 2, hy: 4, smile: 1.25, tailAmp: 2 }; },
    dance: (t, v) => { const s = sin(t * 5.4), j = Math.abs(sin(t * 5.4)); return { hop: j * 12, bx: s * 14, body: s * 5, head: -s * 6, lx: 86 + s * 24, ly: s > 0 ? 292 : 186, lr: s > 0 ? -60 : -18, lh: 'open', rx: 314 + s * 24, ry: s > 0 ? 186 : 292, rr: s > 0 ? 18 : 60, rh: 'open', happy: 1, open: .55, blush: .9, tailAmp: 2, footL: s > 0 ? 7 : 0, footR: s > 0 ? 0 : 7, spark: 1 }; },
    yarn: (t, v, m) => { const c = m.yarn, hit = c.hit; return { lx: mix(108, c.x + 24, hit), ly: mix(300, 356, hit), lr: mix(-60, 215, hit), lh: hit > .4 ? 'open' : 'relax', rx: 288, ry: 300, rr: -160, body: -hit * 5, by: 6 + hit * 5, gx: clamp((c.x - 200) / 14, -9, 9), gy: 7, head: -4 - hit * 4, hy: 5, wide: .5, happy: 0, smile: 1.1, earL: -7, earR: 7, tailAmp: 2 }; }
  };

  function Mimi(host, opt) {
    opt = opt || {};
    this.host = host; this.id = 'mm' + (++uid); this.t = Math.random() * 20;
    this.cur = {}; this.vel = {}; NUM.forEach(k => { this.cur[k] = REST[k]; this.vel[k] = 0; });
    this.hand = { l: HAND_VEC.relax.slice(), r: HAND_VEC.relax.slice() };
    this.mood = opt.mood || 'idle'; this.gest = 'stand'; this.gt = 0; this.gEnd = 0; this.level = 0;
    this.blinkAt = 1.5; this.blink = 0; this.petT = 0; this.earAt = 2; this.sparkAt = 0; this.queue = [];
    this.yarn = { x: 70, y: 0, vx: 0, vy: 0, rot: 0, hit: 0, show: 0, cool: 0 };
    this.build(); this.setMood(this.mood); this.step(0.016);
  }
  const P = Mimi.prototype;

  P.build = function () {
    const id = this.id, s = this.svg = svg('svg', { viewBox: '-10 -14 420 454', class: 'mimi-svg', role: 'img', 'aria-label': 'マスコットのミミ' });
    const d = svg('defs', {}, s);
    const lg = (n, a, b, x2, y2, c) => { const g = svg('linearGradient', { id: id + n, x1: 0, y1: 0, x2: x2 || 0, y2: y2 === undefined ? 1 : y2 }, d); svg('stop', { offset: 0, 'stop-color': a }, g); if (c) svg('stop', { offset: .55, 'stop-color': c }, g); svg('stop', { offset: 1, 'stop-color': b }, g); };
    lg('fur', '#a3a1b0', '#74717f'); lg('furD', '#83808f', '#625f6d'); lg('vest', '#ff9a3d', '#ee5a12'); lg('helm', '#ffffff', '#ccd6e2', .25, 1, '#f6f9fc');
    lg('iris', '#5f9e2f', '#dcf58d', 0, 1, '#a5d74c'); lg('mouth', '#7c2438', '#b8374b'); lg('scarf', '#ff5a4e', '#cf2333'); lg('ear', '#ffc3cb', '#f58ea0'); lg('horn', '#ffffff', '#d5dde6', 1, 0);
    const rg = svg('radialGradient', { id: id + 'bl' }, d); svg('stop', { offset: 0, 'stop-color': '#ff7f93', 'stop-opacity': .85 }, rg); svg('stop', { offset: 1, 'stop-color': '#ff7f93', 'stop-opacity': 0 }, rg);
    const cp = svg('clipPath', { id: id + 'mc' }, d); this.mClip = svg('path', {}, cp);
    const u = n => 'url(#' + id + n + ')';
    const line = { fill: 'none', stroke: INK, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };
    const O = Object.assign;
    this.shadow = svg('ellipse', { cx: 200, cy: 424, rx: 84, ry: 10, fill: '#16324f', opacity: .18 }, s);
    const y = this.yarnG = svg('g', { opacity: 0 }, s);
    this.yarnBall = svg('g', {}, y);
    svg('circle', { r: 21, fill: '#ff8fc0', stroke: INK, 'stroke-width': 3.5 }, this.yarnBall);
    ['M-17 -8 Q0 6 18 -7', 'M-18 5 Q2 -8 17 9', 'M-8 -18 Q2 0 -9 18', 'M9 -18 Q-3 1 10 17'].forEach((p, i) => svg('path', O({}, line, { d: p, stroke: i % 2 ? '#d94a8c' : '#ffc4de', 'stroke-width': 3 }), this.yarnBall));
    const root = this.root = svg('g', {}, s);
    this.tail = [svg('path', O({}, line, { 'stroke-width': 27 }), root), svg('path', O({}, line, { stroke: '#7d7a88', 'stroke-width': 20 }), root), svg('path', O({}, line, { stroke: '#a3a1b0', 'stroke-width': 5, opacity: .55 }), root)];
    /* 足 */
    this.legs = [-1, 1].map(sd => { const g = svg('g', {}, root);
      svg('path', { d: `M${200 + sd * 6} 352 L${200 + sd * 9} 398 Q${200 + sd * 4} 420 ${200 + sd * 30} 420 Q${200 + sd * 60} 421 ${200 + sd * 55} 403 Q${200 + sd * 50} 393 ${200 + sd * 47} 384 L${200 + sd * 48} 350 Z`, fill: u('furD'), stroke: INK, 'stroke-width': 4.5, 'stroke-linejoin': 'round' }, g);
      svg('path', O({}, line, { d: `M${200 + sd * 27} 419 v-8 M${200 + sd * 41} 418 v-8`, 'stroke-width': 3 }), g); return g; });
    const bg = this.bodyG = svg('g', {}, root);
    /* 胴：ベスト */
    svg('path', { d: 'M150 246 Q200 230 250 246 Q268 300 262 366 Q200 384 138 366 Q132 300 150 246Z', fill: u('vest'), stroke: INK, 'stroke-width': 4.5, 'stroke-linejoin': 'round' }, bg);
    svg('path', { d: 'M139 322 Q200 338 261 322 L262 341 Q200 357 138 341Z', fill: '#eef3f7' }, bg);
    svg('path', { d: 'M138.5 326 Q200 342 261.5 326 M138 337 Q200 353 262 337', fill: 'none', stroke: '#c9ea3c', 'stroke-width': 3.5 }, bg);
    svg('path', { d: 'M160 244 L170 326 M240 244 L230 326', fill: 'none', stroke: '#eef3f7', 'stroke-width': 9 }, bg);
    svg('path', O({}, line, { d: 'M200 262 V374', 'stroke-width': 3 }), bg);
    svg('path', { d: 'M139 322 Q200 338 261 322 L262 341 Q200 357 138 341Z M250 246 Q268 300 262 366 Q251 370 240 372 Q250 310 236 243Z', fill: '#8c2a05', opacity: .13 }, bg);
    svg('rect', { x: 212, y: 291, width: 38, height: 17, rx: 3, fill: '#fff', stroke: INK, 'stroke-width': 2.5, transform: 'rotate(-3 231 300)' }, bg);
    svg('text', { x: 231, y: 304, 'text-anchor': 'middle', 'font-size': 12.5, 'font-weight': 900, 'font-family': 'Arial,sans-serif', fill: '#1b6b46', transform: 'rotate(-3 231 300)' }, bg).textContent = 'DWA';
    svg('path', { d: 'M150 291 h30 v18 q-15 7 -30 0z', fill: '#f4701e', stroke: INK, 'stroke-width': 2.5, 'stroke-linejoin': 'round' }, bg);
    /* スカーフ */
    svg('path', { d: 'M156 240 Q200 226 244 240 Q246 256 216 262 L200 288 L184 262 Q154 256 156 240Z', fill: u('scarf'), stroke: INK, 'stroke-width': 4, 'stroke-linejoin': 'round' }, bg);
    svg('path', { d: 'M178 262 Q200 270 222 262', fill: 'none', stroke: '#fff', 'stroke-width': 3, opacity: .85 }, bg);
    /* 頭 */
    const hg = this.headG = svg('g', {}, root);
    this.ears = [-1, 1].map(sd => { const g = svg('g', {}, hg), X = x => 200 + sd * x;
      svg('path', { d: `M${X(94)} 112 Q${X(104)} 52 ${X(98)} 18 Q${X(62)} 26 ${X(34)} 68Z`, fill: u('fur'), stroke: INK, 'stroke-width': 4.5, 'stroke-linejoin': 'round' }, g);
      svg('path', { d: `M${X(86)} 88 Q${X(92)} 56 ${X(89)} 34 Q${X(66)} 44 ${X(52)} 68Z`, fill: u('ear') }, g); return g; });
    svg('path', { d: 'M200 62 C268 62 312 100 312 160 C312 216 266 246 200 246 C134 246 88 216 88 160 C88 100 132 62 200 62Z', fill: u('fur'), stroke: INK, 'stroke-width': 4.5 }, hg);
    svg('path', { d: 'M91 178 C100 220 146 243 200 243 C254 243 300 220 309 178 C296 212 254 230 200 230 C146 230 104 212 91 178Z', fill: '#55515f', opacity: .28 }, hg);
    /* あごひも */
    svg('path', O({}, line, { d: 'M99 132 Q104 206 168 241', 'stroke-width': 8 }), hg); svg('path', O({}, line, { d: 'M99 132 Q104 206 168 241', stroke: '#f3f6f9', 'stroke-width': 3.6 }), hg);
    svg('path', O({}, line, { d: 'M301 132 Q296 206 232 241', 'stroke-width': 8 }), hg); svg('path', O({}, line, { d: 'M301 132 Q296 206 232 241', stroke: '#f3f6f9', 'stroke-width': 3.6 }), hg);
    const fg = this.faceG = svg('g', {}, hg);
    this.bl = [138, 262].map(x => svg('ellipse', { cx: x, cy: 203, rx: 22, ry: 13, fill: u('bl') }, fg));
    svg('ellipse', { cx: 200, cy: 208, rx: 37, ry: 24, fill: '#c5c3cf', opacity: .6 }, fg);
    svg('path', O({}, line, { d: 'M116 196 L78 189 M117 207 L80 212 M284 196 L322 189 M283 207 L320 212', 'stroke-width': 2.6, opacity: .8 }), fg);
    /* 目 */
    this.eyes = [-1, 1].map(sd => { const cx = 200 + sd * 46, g = svg('g', {}, fg), o = svg('g', {}, g);
      svg('ellipse', { rx: 26, ry: 29.5, fill: u('iris'), stroke: INK, 'stroke-width': 4 }, o);
      const pu = svg('g', {}, o);
      svg('ellipse', { rx: 16, ry: 20.5, fill: '#1c1722' }, pu); svg('ellipse', { cx: 0, cy: 11, rx: 9, ry: 6, fill: '#6fa03a', opacity: .55 }, pu);
      const hi = svg('g', {}, o); svg('ellipse', { cx: -7, cy: -11, rx: 7.2, ry: 8.4, fill: '#fff' }, hi); svg('circle', { cx: 8, cy: 8, r: 3.6, fill: '#fff', opacity: .9 }, hi);
      svg('path', O({}, line, { d: `M-26 -7 Q-19 -31 0 -31 Q19 -31 26 -7`, 'stroke-width': 7 }), o);
      svg('path', O({}, line, { d: `M${sd * 24} -13 L${sd * 33} -20`, 'stroke-width': 5 }), o);
      const c = svg('path', O({}, line, { 'stroke-width': 6 }), g);
      const b = svg('path', O({}, line, { 'stroke-width': 5 }), fg);
      return { cx, sd, g, o, pu, hi, c, b }; });
    /* 口・鼻 */
    this.mFill = svg('path', { fill: u('mouth') }, fg);
    const mg = svg('g', { 'clip-path': `url(#${id}mc)` }, fg);
    this.tongue = svg('ellipse', { cx: 200, rx: 15, ry: 10, fill: '#ff8d9b' }, mg);
    this.fang = [svg('path', { d: 'M184 209 l8 0 l-4 8z', fill: '#fff' }, mg), svg('path', { d: 'M208 209 l8 0 l-4 8z', fill: '#fff' }, mg)];
    this.mLine = svg('path', O({}, line, { 'stroke-width': 3.8 }), fg);
    this.mTop = svg('path', O({}, line, { 'stroke-width': 4 }), fg);
    svg('path', { d: 'M190 189 Q200 184 210 189 Q208 198 200 201 Q192 198 190 189Z', fill: '#ff8fa0', stroke: INK, 'stroke-width': 3, 'stroke-linejoin': 'round' }, fg);
    svg('ellipse', { cx: 196.5, cy: 190.5, rx: 3, ry: 1.6, fill: '#fff', opacity: .8 }, fg);
    /* ヘルメット */
    const he = this.helm = svg('g', {}, hg);
    svg('path', { d: 'M98 116 C98 44 146 14 200 14 C254 14 302 44 302 116 Q200 88 98 116Z', fill: u('helm'), stroke: INK, 'stroke-width': 4.5, 'stroke-linejoin': 'round' }, he);
    svg('path', { d: 'M178 17 Q172 54 174 95 M222 17 Q228 54 226 95', fill: 'none', stroke: '#b7c3d1', 'stroke-width': 3, 'stroke-linecap': 'round' }, he);
    svg('path', { d: 'M99.5 100 Q200 70 300.5 100 L302 113 Q200 84 98 113Z', fill: '#159a5b' }, he);
    svg('path', { d: 'M118 74 Q132 40 164 28', fill: 'none', stroke: '#fff', 'stroke-width': 9, 'stroke-linecap': 'round' }, he);
    svg('path', { d: 'M86 122 Q200 82 314 122 Q318 134 304 134 Q200 104 96 134 Q82 134 86 122Z', fill: u('helm'), stroke: INK, 'stroke-width': 4.5, 'stroke-linejoin': 'round' }, he);
    svg('path', { d: 'M193 24 h14 v10 h10 v14 h-10 v10 h-14 v-10 h-10 v-14 h10z', fill: '#159a5b' }, he);
    svg('text', { x: 200, y: 84, 'text-anchor': 'middle', 'font-size': 23, 'font-weight': 900, 'font-family': 'Arial Black,Arial,sans-serif', fill: '#e23a2a', 'letter-spacing': 1 }, he).textContent = 'DWA';
    /* 小物（手の下に描く） */
    const M = this.megaG = svg('g', {}, root);
    svg('path', { d: 'M10 14 l4 30 q6 5 12 0 l0 -30z', fill: '#3b3542', stroke: INK, 'stroke-width': 4, 'stroke-linejoin': 'round' }, M);
    svg('path', { d: 'M30 -17 L-52 -45 L-52 45 L30 17Z', fill: u('horn'), stroke: INK, 'stroke-width': 4.5, 'stroke-linejoin': 'round' }, M);
    svg('path', { d: 'M30 -17 L4 -26 L4 26 L30 17Z', fill: '#ff7a1a', stroke: INK, 'stroke-width': 4 }, M);
    svg('rect', { x: 30, y: -13, width: 15, height: 26, rx: 5, fill: '#3b3542', stroke: INK, 'stroke-width': 4 }, M);
    svg('ellipse', { cx: -53, cy: 0, rx: 15, ry: 46, fill: '#ff7a1a', stroke: INK, 'stroke-width': 4.5 }, M); svg('ellipse', { cx: -54, cy: 0, rx: 8.5, ry: 35, fill: '#7a2e08' }, M);
    this.waves = [0, 1, 2].map(i => svg('path', O({}, line, { d: `M${-82 - i * 15} ${-22 - i * 8} Q${-94 - i * 17} 0 ${-82 - i * 15} ${22 + i * 8}`, stroke: '#ff7a1a', 'stroke-width': 6 }), M));
    const F = this.fanG = svg('g', {}, root);
    svg('path', O({}, line, { d: 'M0 22 L0 -40', 'stroke-width': 11 }), F); svg('path', O({}, line, { d: 'M0 22 L0 -40', stroke: '#e6b566', 'stroke-width': 5 }), F);
    svg('path', { d: 'M0 -34 C-34 -34 -50 -58 -44 -84 C-38 -108 -18 -114 0 -114 C18 -114 38 -108 44 -84 C50 -58 34 -34 0 -34Z', fill: '#e5293c', stroke: INK, 'stroke-width': 4.5 }, F);
    svg('circle', { cx: 0, cy: -76, r: 27, fill: '#fff' }, F);
    svg('text', { x: 0, y: -63, 'text-anchor': 'middle', 'font-size': 37, 'font-weight': 900, fill: '#e5293c' }, F).textContent = '祭';
    const L = this.flagG = svg('g', {}, root);
    svg('path', O({}, line, { d: 'M0 62 L0 -128', 'stroke-width': 12 }), L); svg('path', O({}, line, { d: 'M0 62 L0 -128', stroke: '#e0aa55', 'stroke-width': 6 }), L); svg('circle', { cx: 0, cy: -132, r: 7, fill: '#ffd23f', stroke: INK, 'stroke-width': 3.5 }, L);
    this.flagC = svg('path', { fill: '#ffd23f', stroke: INK, 'stroke-width': 4.5, 'stroke-linejoin': 'round' }, L);
    this.flagT = svg('text', { x: -44, y: -83, 'text-anchor': 'middle', 'font-size': 27, 'font-weight': 900, fill: '#16324f' }, L); this.flagT.textContent = '防災';
    /* 腕と手 */
    this.arms = ['l', 'r'].map(k => { const g = svg('g', {}, root), q = {}; q.g = g;
      const lay = (st, w, n) => { const o = {}; o.arm = svg('path', O({}, line, { stroke: st, 'stroke-width': 23 + w }), g); return o; };
      q.o = lay(INK, 8.6); q.oh = this.handLayer(g, INK, 9);
      q.f = lay('#8c8998', 0); q.fh = this.handLayer(g, '#8c8998', 0);
      q.hl = svg('path', O({}, line, { stroke: '#b4b2c0', 'stroke-width': 6, opacity: .6 }), g);
      q.det = svg('g', {}, g);
      q.pad = svg('g', {}, q.det); svg('ellipse', { cx: 0, cy: -13, rx: 9.5, ry: 8, fill: '#ff9fb0' }, q.pad); q.beans = [0, 1, 2].map(() => svg('ellipse', { rx: 4, ry: 4.8, fill: '#ff9fb0' }, q.pad));
      q.cr = svg('path', O({}, line, { d: 'M-5.5 -33 L-5 -23 M5.5 -33 L5 -23', 'stroke-width': 2.8 }), q.det);
      q.tl = svg('path', O({}, line, { 'stroke-width': 2.6 }), q.det);
      q.s0 = svg('circle', { r: 20.5, fill: INK }, g); q.so = svg('path', O({}, line, { 'stroke-width': 41, 'stroke-linecap': 'butt' }), g); q.s1 = svg('circle', { r: 16, fill: '#ff8128' }, g); q.s2 = svg('ellipse', { rx: 15, ry: 14, fill: '#ff8a2c' }, g); q.sf = svg('path', O({}, line, { stroke: '#ff8128', 'stroke-width': 32, 'stroke-linecap': 'butt' }), g);
      q.sb = svg('path', O({}, line, { stroke: '#eef3f7', 'stroke-width': 32, 'stroke-linecap': 'butt' }), g); q.sc = svg('path', O({}, line, { 'stroke-width': 4 }), g);
      return q; });
    this.fx = svg('g', {}, s);
    this.host.textContent = ''; this.host.appendChild(s);
  };
  P.handLayer = function (g, col, w) {
    const h = svg('g', {}, g); h._w = w;
    h._p = svg('ellipse', { cx: 0, cy: -15, fill: col }, h);
    h._f = [0, 1, 2, 3].map(() => svg('path', { fill: 'none', stroke: col, 'stroke-linecap': 'round' }, h)); return h;
  };

  /* ---- 場面ごとのしぐさの流れ ---- */
  const FLOW = {
    idle: [['stand', 2.4], ['look', 3], ['yarn', 6], ['wave', 2.4], ['groom', 2.8], ['dance', 3.2], ['fan', 3.4]],
    title: [['wave', 3.2], ['stand', 1.6], ['fan', 3.6], ['yarn', 6], ['look', 2.4], ['dance', 3.4], ['salute', 2]],
    guide: [['explain', 3], ['stand', 1.6], ['pointUp', 2.4], ['look', 2]],
    ask: [['stand', 2], ['look', 2.4], ['think', 3]],
    choose: [['think', 3.2], ['look', 2.2], ['pointUp', 1.8], ['stand', 1.8]],
    correct: [['cheer', 3], ['clap', 1.8], ['good', 2.8], ['fan', 3]],
    wrong: [['oops', 1.3], ['fight', 2.6], ['pointUp', 2.2], ['explain', 3]],
    result: [['flag', 4], ['cheer', 2.6], ['clap', 1.8], ['fan', 3.4]],
    resultTry: [['clap', 2], ['good', 2.8], ['fight', 2.6], ['wave', 2.6]]
  };
  const TALK = { title: [['wave', 2.6], ['explain', 3]], guide: [['explain', 3.2], ['pointUp', 2]], ask: [['mega', 60]], choose: [['mega', 60]], correct: [['cheer', 2.2], ['good', 2.4], ['explain', 3.4], ['pointUp', 2.4]], wrong: [['oops', 1.1], ['fight', 1.8], ['explain', 3.4], ['pointUp', 2.4]], result: [['flag', 4], ['cheer', 2.4]], resultTry: [['good', 2.4], ['explain', 3]], idle: [['explain', 3]] };
  P.setMood = function (m) { this.mood = m; this.flowI = -1; this.gEnd = 0; };
  P.setTalking = function (on) { if (this.talk === !!on) return; this.talk = !!on; if (!(this.mood === 'correct' || this.mood === 'wrong')) this.flowI = -1; this.gEnd = Math.min(this.gEnd, .12); this.choice = false; };
  P.setChoice = function (i) { this.choice = typeof i === 'number'; this.gEnd = 0; };
  P.pet = function () { this.petT = 1.9; this.heart(4); };
  P.force = function (g) { this.forced = g; this.gt = 0; };
  P.nextGesture = function () {
    if (this.choice) { this.gest = 'choice'; this.gEnd = 60; this.gt = 0; return; }
    const f = (this.talk ? TALK : FLOW)[this.mood] || FLOW.idle; this.flowI = (this.flowI + 1) % f.length;
    const g = f[this.flowI]; if (g[0] !== this.gest) this.gt = 0; this.gest = g[0]; this.gEnd = g[1] * (.9 + Math.random() * .25);
  };
  P.particle = function (kind, x, y, col) {
    const e = kind === 'h' ? svg('path', { d: 'M0 6 C-12 -4 -7 -13 0 -7 C7 -13 12 -4 0 6Z', fill: '#ff5f7e', stroke: '#fff', 'stroke-width': 2 }, this.fx) : svg('path', { d: 'M0 -12 L3.4 -3.4 L12 0 L3.4 3.4 L0 12 L-3.4 3.4 L-12 0 L-3.4 -3.4Z', fill: col, stroke: '#fff', 'stroke-width': 1.5 }, this.fx);
    (this.parts = this.parts || []).push({ e, x, y, vx: (Math.random() - .5) * 60, vy: -70 - Math.random() * 40, t: 0, r: Math.random() * 60, s: .9 + Math.random() * .7 });
  };
  P.heart = function (n) { for (let i = 0; i < n; i++) this.particle('h', 120 + Math.random() * 160, 60 + Math.random() * 90); };

  P.step = function (dt) {
    dt = Math.min(dt, .05); this.t += dt; this.gt += dt; this.gEnd -= dt;
    if (this.petT > 0) this.petT -= dt;
    if (this.gEnd <= 0 && !this.forced) this.nextGesture();
    const g = this.forced || (this.petT > 0 ? 'pet' : this.gest), t = this.t, v = this.level;
    /* 毛糸玉 */
    const Y = this.yarn, on = g === 'yarn'; Y.show += ((on ? 1 : 0) - Y.show) * Math.min(1, dt * 6);
    if (on) { Y.cool -= dt; if (Y.x < 34) { Y.x = 34; Y.vx = Math.abs(Y.vx) * .7; }
      if (Y.vx > 0 && Y.x > 104) Y.vx *= -.6;
      if (Y.cool < .28 && Y.cool > 0) Y.hit += (1 - Y.hit) * Math.min(1, dt * 16); else Y.hit += (0 - Y.hit) * Math.min(1, dt * 9);
      if (Y.cool <= 0) { Y.cool = 1.15 + Math.random() * .5; Y.vx = -120 - Math.random() * 60; Y.vy = 130 + Math.random() * 80; }
      if (Math.abs(Y.vx) < 14 && Y.x < 80) Y.vx += 60 * dt; }
    Y.vy -= 620 * dt; Y.x += Y.vx * dt; Y.y += Y.vy * dt; if (Y.y < 0) { Y.y = 0; Y.vy = Y.vy < -60 ? -Y.vy * .5 : 0; } Y.vx *= Math.pow(.42, dt); Y.rot += Y.vx * dt * 2.7;
    const T = Object.assign({}, REST, G[g](this.gt, v, this));
    /* 声と口 */
    if (this.talk) { T.open = Math.max(v * 1.05, .05);  T.hy -= v * 2; }
    else if (T.open && !['cheer', 'fan', 'flag', 'dance', 'clap', 'oops', 'wave'].includes(g)) T.open = 0;
    /* まばたき・耳ぴく・呼吸 */
    this.blinkAt -= dt; if (this.blinkAt < 0) { this.blink = .15; this.blinkAt = 1.8 + Math.random() * 3; if (Math.random() < .2) this.blinkAt = .28; }
    if (this.blink > 0) { this.blink -= dt; T.eye = 0; }
    this.earAt -= dt; if (this.earAt < 0) { this.vel[Math.random() < .5 ? 'earL' : 'earR'] += 330 * (Math.random() < .5 ? 1 : -1); this.earAt = 2 + Math.random() * 4; }
    T.by += sin(t * 2.3) * 1.6; T.ly += sin(t * 2.3 - .5) * 1.8; T.ry += sin(t * 2.3 - .5) * 1.8;
    if (!T.gx && !T.gy) { T.gx = sin(t * .7) * 2.4; T.gy = sin(t * .9 + 1) * 1.2; }
    /* バネで追従 */
    const n = Math.max(1, Math.ceil(dt / .009)), h = dt / n;
    NUM.forEach(k => { const s = SPR[k] || [110, .8], w = s[0], c = 2 * s[1] * Math.sqrt(w); let x = this.cur[k], q = this.vel[k]; for (let i = 0; i < n; i++) { q += (w * (T[k] - x) - c * q) * h; x += q * h; } this.cur[k] = x; this.vel[k] = q; });
    ['l', 'r'].forEach(k => { const to = HAND_VEC[T[k + 'h']], a = this.hand[k], z = 1 - Math.exp(-dt * 17); for (let i = 0; i < a.length; i++) a[i] += (to[i] - a[i]) * z; });
    if (T.spark) { this.sparkAt -= dt; if (this.sparkAt < 0) { this.sparkAt = .2; const sd = Math.random() < .5 ? -1 : 1; this.particle('s', 200 + sd * (105 + Math.random() * 60), 70 + Math.random() * 180, ['#ffc61a', '#ff6b6b', '#3fb6f0', '#46c98b'][Math.random() * 4 | 0]); } }
    if (this.parts) this.parts = this.parts.filter(p => { p.t += dt; const k = p.t / 1.1; if (k >= 1) { p.e.remove(); return false; } p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 50 * dt; p.e.setAttribute('transform', `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) rotate(${(p.r + p.t * 90 * (p.vx > 0 ? 1 : -1) * .4).toFixed(0)}) scale(${(p.s * Math.min(1, k * 6)).toFixed(2)})`); p.e.setAttribute('opacity', (1 - k * k).toFixed(2)); return true; });
    this.draw();
  };

  const F1 = x => x.toFixed(1);
  P.draw = function () {
    const c = this.cur, t = this.t, S = (e, k, v) => e.setAttribute(k, v);
    const hop = Math.max(0, c.hop);
    S(this.root, 'transform', `translate(${F1(c.bx)} ${F1(-hop)})`);
    S(this.shadow, 'rx', F1(84 - hop * .7)); S(this.shadow, 'cx', F1(200 + c.bx)); S(this.shadow, 'opacity', (.18 - hop * .002).toFixed(3));
    S(this.yarnG, 'opacity', this.yarn.show.toFixed(2)); S(this.yarnG, 'transform', `translate(${F1(this.yarn.x)} ${F1(402 - this.yarn.y)})`); S(this.yarnBall, 'transform', `rotate(${F1(this.yarn.rot)})`);
    /* しっぽ：根元から先へ遅れて伝わる */
    let x = 242, y = 356, a = .15; const pts = [[x, y]];
    for (let i = 0; i < 6; i++) { a -= [.05, .5, .62, .42, .1, -.35][i]; const w = sin(t * 3.1 - i * .62) * .075 * c.tailAmp * (i + 1) * .55; x += cos(a + w) * 19; y += sin(a + w) * 19; pts.push([x, y]); }
    let d = `M${F1(pts[0][0])} ${F1(pts[0][1])}`; for (let i = 1; i < pts.length - 1; i++) { const m = [(pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2]; d += ` Q${F1(pts[i][0])} ${F1(pts[i][1])} ${F1(m[0])} ${F1(m[1])}`; } d += ` L${F1(pts[6][0])} ${F1(pts[6][1])}`;
    this.tail.forEach(e => S(e, 'd', d));
    S(this.legs[0], 'transform', `translate(0 ${F1(-c.footL)}) rotate(${F1(c.footL)} 178 360)`); S(this.legs[1], 'transform', `translate(0 ${F1(-c.footR)}) rotate(${F1(-c.footR)} 222 360)`);
    const by = c.by, st = 1 - by * .004;
    S(this.bodyG, 'transform', `translate(0 ${F1(by * .5)}) rotate(${F1(c.body)} 200 372) translate(200 372) scale(${(1 / st).toFixed(3)} ${st.toFixed(3)}) translate(-200 -372)`);
    const br = c.body * Math.PI / 180, hx = c.hx + sin(br) * 130, hy = c.hy + by;
    S(this.headG, 'transform', `translate(${F1(hx)} ${F1(hy)}) rotate(${F1(c.head + c.body * .5)} 200 236)`);
    S(this.faceG, 'transform', `translate(${F1(c.gx * .5)} ${F1(c.gy * .35)})`);
    S(this.ears[0], 'transform', `rotate(${F1(c.earL)} 136 92)`); S(this.ears[1], 'transform', `rotate(${F1(c.earR)} 264 92)`);
    /* 目 */
    const hp = clamp(c.happy, 0, 1), op = clamp(c.eye, 0, 1) * (1 - ease((hp - .35) / .3)), wd = 1 + clamp(c.wide, 0, 1.2) * .1;
    this.eyes.forEach(e => {
      S(e.g, 'transform', `translate(${e.cx} 168)`); const show = op > .5;
      S(e.o, 'opacity', show ? 1 : 0); S(e.c, 'opacity', show ? 0 : 1);
      if (show) { S(e.o, 'transform', `translate(0 ${F1((1 - op) * 7)}) scale(${wd.toFixed(3)} ${(op * wd).toFixed(3)})`); S(e.pu, 'transform', `translate(${F1(c.gx * .75)} ${F1(c.gy * .75)}) scale(${(1 - clamp(c.wide, 0, 1) * .16).toFixed(2)})`); S(e.hi, 'transform', `translate(${F1(c.gx * .45)} ${F1(c.gy * .45)})`); }
      else S(e.c, 'd', hp > .5 ? 'M-23 8 Q0 -22 23 8' : 'M-23 4 Q0 16 23 4');
      const by0 = 131 + c.browY - (c.wide > 0 ? c.wide * 2 : 0), tilt = c.browA * 9;
      S(e.b, 'opacity', clamp(c.brow, 0, 1).toFixed(2)); S(e.b, 'd', `M${F1(e.cx - 14)} ${F1(by0 + (e.sd < 0 ? -tilt : tilt))} Q${e.cx} ${F1(by0 - 6)} ${F1(e.cx + 14)} ${F1(by0 + (e.sd < 0 ? tilt : -tilt))}`);
    });
    this.bl.forEach(b => S(b, 'opacity', clamp(c.blush, 0, 1).toFixed(2)));
    /* 口：上はω型のまま、下あごだけが開く */
    const w = 23 * clamp(c.mw, .4, 1.3), sm = clamp(c.smile, -1, 1.4), o = clamp(c.open, 0, 1.1), cy = 206, ey = cy - sm * 3 + 1, dip = 6 + sm * 2.5;
    const top = `M${F1(200 - w)} ${F1(ey)} Q${F1(200 - w * .55)} ${F1(cy + dip)} 200 ${F1(cy)} Q${F1(200 + w * .55)} ${F1(cy + dip)} ${F1(200 + w)} ${F1(ey)}`;
    S(this.mTop, 'd', `M200 200 V${cy} ` + top);
    if (o > .06) { const iw = w * .74, iy = cy + dip * .42, dp = 5 + o * 25, jaw = `M${F1(200 - iw)} ${F1(iy)} Q${F1(200 - w * .42)} ${F1(cy + dip * .8)} 200 ${F1(cy)} Q${F1(200 + w * .42)} ${F1(cy + dip * .8)} ${F1(200 + iw)} ${F1(iy)} C${F1(200 + iw)} ${F1(iy + dp * .85)} ${F1(200 + iw * .5)} ${F1(iy + dp)} 200 ${F1(iy + dp)} C${F1(200 - iw * .5)} ${F1(iy + dp)} ${F1(200 - iw)} ${F1(iy + dp * .85)} ${F1(200 - iw)} ${F1(iy)}Z`;
      S(this.mFill, 'd', jaw); S(this.mLine, 'd', jaw); S(this.mClip, 'd', jaw); S(this.tongue, 'cy', F1(iy + dp + 1 - o * 2)); S(this.tongue, 'ry', F1(4 + o * 8)); this.fang.forEach(f => S(f, 'opacity', o > .3 ? 1 : 0)); [this.mFill, this.mLine, this.tongue].forEach(e => S(e, 'opacity', 1)); }
    else { [this.mFill, this.mLine, this.tongue].concat(this.fang).forEach(e => S(e, 'opacity', 0)); }
    /* 腕：IK */
    ['l', 'r'].forEach((k, i) => {
      const q = this.arms[i], sd = i ? 1 : -1, sx = 200 + sd * 50 + sin(br) * 105, sy = 266 + by * .8, L = 47;
      let wx = c[k + 'x'], wy = c[k + 'y'] + by * .5; const dx = wx - sx, dy = wy - sy; let D = Math.hypot(dx, dy) || 1; const mx = L * 2 * 1.42;
      if (D > mx) { wx = sx + dx / D * mx; wy = sy + dy / D * mx; D = mx; }
      const l = Math.max(L, D / 2 * 1.03), hh = Math.sqrt(Math.max(0, l * l - D * D / 4)); const ux = (wx - sx) / D, uy = (wy - sy) / D;
      const nx = -uy, ny = ux, want = clamp((nx * sd * .55 + ny) * 5, -1, 1); q.bend = q.bend === undefined ? want : q.bend + (want - q.bend) * .16;
      const Mx = (sx + wx) / 2, My = (sy + wy) / 2, cx = Mx + nx * hh * 1.45 * q.bend, cyy = My + ny * hh * 1.45 * q.bend;
      const at = z => { const m = 1 - z; return [m * m * sx + 2 * m * z * cx + z * z * wx, m * m * sy + 2 * m * z * cyy + z * z * wy]; };
      const sub = (z0, z1) => { const A = at(z0), B = at(z1), C = [(1 - z0) * (1 - z1) * sx + (z0 * (1 - z1) + z1 * (1 - z0)) * cx + z0 * z1 * wx, (1 - z0) * (1 - z1) * sy + (z0 * (1 - z1) + z1 * (1 - z0)) * cyy + z0 * z1 * wy]; return `M${F1(A[0])} ${F1(A[1])} Q${F1(C[0])} ${F1(C[1])} ${F1(B[0])} ${F1(B[1])}`; };
      const ad = sub(0, 1); S(q.o.arm, 'd', ad); S(q.f.arm, 'd', ad); S(q.hl, 'd', sub(.45, .9)); S(q.hl, 'transform', `translate(${sd * -1.5} -5)`);
      const len = Math.hypot(sx - cx, sy - cyy) + Math.hypot(cx - wx, cyy - wy), z = clamp(34 / len, .16, .4);
      const E = at(z), E2 = at(z + .012), an = Math.atan2(E2[1] - E[1], E2[0] - E[0]), px = -sin(an) * 18.3, py = cos(an) * 18.3; [q.s0, q.s1].forEach(e => { S(e, 'cx', F1(sx)); S(e, 'cy', F1(sy)); }); S(q.s2, 'cx', F1(sx - sd * 9)); S(q.s2, 'cy', F1(sy + 3));
      S(q.so, 'd', sub(0, z)); S(q.sf, 'd', sub(0, z)); S(q.sb, 'd', sub(z * .62, z * .86)); S(q.sc, 'd', `M${F1(E[0] + px)} ${F1(E[1] + py)} L${F1(E[0] - px)} ${F1(E[1] - py)}`);
      const rot = c[k + 'r'], tr = `translate(${F1(wx)} ${F1(wy)}) rotate(${F1(rot)}) scale(${i ? -1 : 1} 1)`; const H = this.hand[k];
      [q.oh, q.fh].forEach(h => { S(h, 'transform', tr); S(h._p, 'rx', F1(H[20] + h._w / 2)); S(h._p, 'ry', F1(H[20] * .97 + h._w / 2)); for (let j = 0; j < 4; j++) { const b = j * 5, an = H[b + 2] * Math.PI / 180; S(h._f[j], 'd', `M${F1(H[b])} ${F1(H[b + 1])} l${F1(sin(an) * H[b + 3])} ${F1(-cos(an) * H[b + 3] - .01)}`); S(h._f[j], 'stroke-width', F1(H[b + 4] + h._w)); } });
      S(q.det, 'transform', tr); S(q.pad, 'opacity', clamp(H[21] * 1.6 - .6, 0, 1).toFixed(2)); S(q.cr, 'opacity', clamp(H[22], 0, 1).toFixed(2)); { const e = Math.min(H[3], H[8], H[13]); S(q.cr, 'd', `M-5.6 ${F1(-32 - e)} L-5 ${F1(-23 - e * .15)} M5.6 ${F1(-32 - e)} L5 ${F1(-23 - e * .15)}`); }
      q.beans.forEach((e, j) => { const b = j * 5, an = H[b + 2] * Math.PI / 180, r = H[b + 3] * .8; S(e, 'transform', `translate(${F1(H[b] + sin(an) * r)} ${F1(H[b + 1] - cos(an) * r)}) rotate(${F1(H[b + 2])})`); });
      const ta = H[17] * Math.PI / 180, tx = H[15] + sin(ta) * H[18], ty = H[16] - cos(ta) * H[18], inside = H[15] > 0 && H[17] < 0 ? 1 : 0;
      S(q.tl, 'opacity', (inside * clamp(H[22], 0, 1)).toFixed(2)); S(q.tl, 'd', `M${F1(H[15] + 2)} ${F1(H[16] - 7)} L${F1(tx + 1)} ${F1(ty - 6)} Q${F1(tx - 6)} ${F1(ty)} ${F1(tx + 1)} ${F1(ty + 6)}`);
      if (!i) { S(this.megaG, 'opacity', clamp(c.mega * 1.4 - .3, 0, 1).toFixed(2)); S(this.megaG, 'transform', `translate(${F1(wx - 18)} ${F1(wy - 50)}) rotate(${F1(8 + sin(t * 4) * 1.5)}) scale(${(.7 + .3 * clamp(c.mega, 0, 1.1)).toFixed(3)})`); const lv = this.level; this.waves.forEach((e, j) => S(e, 'opacity', clamp(lv * 2.2 - j * .45, 0, 1).toFixed(2))); }
      else { const gr = rot * Math.PI / 180, gx = wx + sin(gr) * 18, gy = wy - cos(gr) * 18;
        S(this.fanG, 'opacity', clamp(c.fan * 1.4 - .3, 0, 1).toFixed(2)); S(this.fanG, 'transform', `translate(${F1(gx)} ${F1(gy)}) rotate(${F1(rot)}) scale(${(.6 + .4 * clamp(c.fan, 0, 1.1)).toFixed(3)})`);
        S(this.flagG, 'opacity', clamp(c.flag * 1.4 - .3, 0, 1).toFixed(2)); S(this.flagG, 'transform', `translate(${F1(gx)} ${F1(gy)}) rotate(${F1(rot)})`);
        if (c.flag > .05) { const f = j => sin(t * 6 - j * 1.3) * (2 + j * 2.4); S(this.flagC, 'd', `M0 -124 Q-28 ${F1(-124 + f(1))} -52 ${F1(-122 + f(2))} T-94 ${F1(-122 + f(3))} L-94 ${F1(-66 + f(3))} Q-70 ${F1(-66 + f(2.5))} -52 ${F1(-64 + f(2))} T0 -64Z`); S(this.flagT, 'transform', `rotate(${F1(-f(2) * .7)} -44 -92) translate(0 ${F1(f(1.5) * .6)})`); } }
    });
  };
  /* 見えているミミだけ動かす */
  const all = new Set(); let last = 0, level = 0;
  function loop(now) { requestAnimationFrame(loop); const dt = Math.min(.05, (now - last) / 1000 || .016); last = now; if (Mimi.onFrame) level = Mimi.onFrame(dt); all.forEach(m => { if (m.host.offsetParent !== null || m.host.getClientRects().length) { m.level = level; m.step(dt); } }); }
  Mimi.create = (host, o) => { const m = new Mimi(host, o); all.add(m); return m; };
  Mimi.remove = m => all.delete(m);
  Mimi.all = all; Mimi.gestures = Object.keys(G);
  if (!window.__MIMI_TEST) requestAnimationFrame(loop);
  window.Mimi = Mimi;
})();
