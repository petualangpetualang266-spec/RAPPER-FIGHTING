'use strict';
const C = document.getElementById('c'), X = C.getContext('2d');
const W = 800, H = 450, G = 370, $ = id => document.getElementById(id);

/* ---------- Data karakter (fiktif) ---------- */
const ROSTER = [
  { n: 'Bang Kelam', c: '#e63946', h: '#ffd23f', spd: 3.2, pow: 1.0,  u: 'Bass Gempa' },
  { n: 'Mbak Nada',  c: '#19c3e6', h: '#ff3d81', spd: 4.0, pow: 0.85, u: 'Falsetto Kilat' },
  { n: 'Kang Rima',  c: '#8ac926', h: '#f1f1f1', spd: 2.7, pow: 1.25, u: 'Rima Maut' }
];
// [durasi, frame kena, damage, jangkauan]
const ATK = { p: [16, 8, 6, 70], k: [26, 14, 10, 92], a: [24, 12, 8, 75], l: [24, 12, 7, 88], u: [26, 12, 0, 0] };

/* ---------- Input ---------- */
const KEYS = { a:'left', d:'right', w:'up', s:'down', shift:'run', i:'block', j:'punch', k:'kick', l:'ult',
  arrowleft:'left', arrowright:'right', arrowup:'up', arrowdown:'down' };
const inp = {};
addEventListener('keydown', e => {
  const k = e.key.toLowerCase(), a = KEYS[k];
  if (a) { inp[a] = 1; e.preventDefault(); }
  if (k === 'm') toggleSound();
  if (k === 'enter' && S === 'sel' && !$('menu').hidden && document.activeElement.id !== 'nm') start();
});
addEventListener('keyup', e => { const a = KEYS[e.key.toLowerCase()]; if (a) inp[a] = 0; });
document.querySelectorAll('[data-k]').forEach(b => {
  const k = b.dataset.k;
  b.addEventListener('pointerdown', e => { e.preventDefault(); inp[k] = 1; b.classList.add('on'); });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(t =>
    b.addEventListener(t, () => { inp[k] = 0; b.classList.remove('on'); }));
});
addEventListener('contextmenu', e => { if (e.target.closest('#pad')) e.preventDefault(); });

/* ---------- Suara ---------- */
let AC, mute = false;
function snd(f, d = .08, t = 'square', v = .05) {
  if (mute) return;
  try {
    AC = AC || new AudioContext();
    const o = AC.createOscillator(), g = AC.createGain();
    o.type = t; o.frequency.value = f; g.gain.setValueAtTime(v, AC.currentTime);
    g.gain.exponentialRampToValueAtTime(.001, AC.currentTime + d);
    o.connect(g); g.connect(AC.destination); o.start(); o.stop(AC.currentTime + d);
  } catch (e) {}
}
function toggleSound() { mute = !mute; $('snd').textContent = 'Suara: ' + (mute ? 'mati' : 'nyala'); }
$('snd').onclick = toggleSound;

/* ---------- Simpanan (browser) ---------- */
let save = null;
try { save = JSON.parse(localStorage.getItem('rf_save')); } catch (e) {}
save = save || { name: '', tr: 0, w: 0, l: 0 };
const store = () => { try { localStorage.setItem('rf_save', JSON.stringify(save)); } catch (e) {} };

/* ---------- Menu ---------- */
let S = 'sel', pick = 0;
function buildMenu() {
  $('nm').value = save.name;
  $('cards').innerHTML = ROSTER.map((r, i) => `
    <button class="card ${i === pick ? 'sel' : ''}" data-i="${i}" style="--c:${r.c};--h:${r.h}">
      <span class="face"></span>
      <span><b>${r.n}</b><small>Ulti: ${r.u}</small>
        <span class="st">Cepat <i style="width:${r.spd * 14}px"></i> Tenaga <i style="width:${r.pow * 40}px"></i></span></span>
    </button>`).join('');
  document.querySelectorAll('.card').forEach(b => b.onclick = () => { pick = +b.dataset.i; buildMenu(); });
  $('stat').textContent = `Tropi: ${save.tr}   Menang: ${save.w}   Kalah: ${save.l}`;
}
$('go').onclick = () => start();

/* ---------- Pertarungan ---------- */
let P, E, shots = [], fx = [], timer, round, wins, introT, banner = '', shake = 0, eIdx;

const mk = (r, x, f) => ({ r, x, y: G, vx: 0, vy: 0, hp: 100, ult: 0, f, at: 0, t: '', cd: 0, hit: 0,
  blk: false, cr: false, aiT: 0, mode: 0 });

function start() {
  save.name = $('nm').value.trim() || 'Pemain'; store();
  $('menu').hidden = true; $('msg').hidden = true;
  eIdx = (pick + 1 + (Math.random() * 2 | 0)) % ROSTER.length;
  wins = [0, 0]; round = 1; newRound();
}
function newRound() {
  P = mk(ROSTER[pick], 200, 1); E = mk(ROSTER[eIdx], 600, -1);
  shots = []; fx = []; timer = 3600; introT = 100; banner = ''; S = 'intro';
}
function spark(x, y, c) {
  for (let i = 0; i < 8; i++) fx.push({ x, y, vx: (Math.random() - .5) * 8, vy: (Math.random() - .8) * 6, l: 18, c });
}
function hurt(o, f, d) {
  const front = (f.x - o.x) * o.f > 0;
  if (o.blk && front) {
    d *= .15; o.vx = -o.f * 3; snd(120, .06, 'sawtooth'); spark(o.x + o.f * 25, o.y - 40, '#9ef');
  } else {
    o.hit = 14; o.at = 0; o.vx = f.f * (d > 9 ? 9 : 5); if (o.y < G) o.vy = -4;
    snd(d > 9 ? 90 : 160, .12, 'sawtooth', .08); spark(o.x, o.y - 50, '#ffd23f'); shake = 6;
  }
  o.hp = Math.max(0, o.hp - d);
  f.ult = Math.min(100, f.ult + d * 1.4); o.ult = Math.min(100, o.ult + d * .7);
}
function step(f, o, i) {
  const R = f.r, ground = f.y >= G;
  if (f.hit > 0) f.hit--;
  if (f.cd > 0) f.cd--;
  const free = f.hit <= 0 && f.at <= 0;
  f.blk = free && ground && !!i.block;
  f.cr = free && ground && !!i.down && !f.blk;
  if (free) {
    if (ground) f.f = o.x > f.x ? 1 : -1;
    if (!f.blk && !f.cr) {
      const s = R.spd * (i.run ? 1.7 : 1) * (ground ? 1 : .8);
      if (i.left) f.x -= s;
      if (i.right) f.x += s;
      if (i.up && ground) { f.vy = -13.5; snd(300, .1, 'sine'); }
    }
    if (f.cd <= 0) {
      let t = '';
      if (i.ult && f.ult >= 100) { t = 'u'; f.ult = 0; }
      else if (i.punch || i.kick) t = !ground ? 'a' : f.cr ? 'l' : i.punch ? 'p' : 'k';
      if (t) { f.t = t; f.at = ATK[t][0]; f.cd = ATK[t][0] + 6; snd(t === 'u' ? 200 : 260, .07); }
    }
  }
  if (f.at > 0) {
    f.at--;
    const [d, fr, dm, re] = ATK[f.t], el = d - f.at;
    if (el === fr) {
      if (f.t === 'u') {
        shots.push({ x: f.x + f.f * 40, y: f.y - 50, v: f.f * 7, o: f, dm: 22 * R.pow, life: 120 });
        snd(70, .4, 'sawtooth', .1);
      } else {
        const dx = (o.x - f.x) * f.f;
        if (dx > 0 && dx < re && Math.abs(o.y - f.y) < 70 && (f.t !== 'l' || o.y >= G)) hurt(o, f, dm * R.pow);
      }
    }
  }
  f.vy += .75; f.y += f.vy;
  if (f.y >= G) { f.y = G; f.vy = 0; }
  f.x += f.vx; f.vx *= .85;
  if (Math.abs(o.x - f.x) < 36 && f.y >= G && o.y >= G) f.x -= Math.sign(o.x - f.x) * 2;
  f.x = Math.max(30, Math.min(W - 30, f.x));
}
function aiInp(f, o) {
  const i = {}, d = Math.abs(o.x - f.x), toward = o.x > f.x ? 'right' : 'left', away = toward === 'right' ? 'left' : 'right';
  if (--f.aiT <= 0) { f.aiT = 14 + Math.random() * 24; f.mode = Math.random(); }
  if (d > 95) { i[toward] = 1; if (f.mode > .85) i.up = 1; if (f.ult >= 100) i.ult = 1; }
  else if (o.at > 0 && f.mode < .35) i.block = 1;
  else if (f.mode < .65) i.punch = 1;
  else if (f.mode < .85) i.kick = 1;
  else i[away] = 1;
  return i;
}
function endRound() {
  const w = P.hp === E.hp ? -1 : P.hp > E.hp ? 0 : 1;
  if (w >= 0) wins[w]++;
  banner = (P.hp <= 0 || E.hp <= 0) ? 'KO!' : 'WAKTU HABIS';
  S = 'over'; snd(80, .5, 'sawtooth', .1);
  setTimeout(() => { (wins[0] >= 2 || wins[1] >= 2) ? finish() : (round++, newRound()); }, 1800);
}
function finish() {
  const won = wins[0] > wins[1];
  if (won) { save.tr++; save.w++; } else save.l++;
  store(); S = 'end';
  const m = $('msg'); m.hidden = false;
  m.innerHTML = `<h2>${won ? 'Kamu menang!' : 'Kalah, coba lagi.'}</h2>
    <p>${save.name}: ${save.tr} tropi, ${save.w} menang, ${save.l} kalah</p>
    <button id="again">Main lagi</button><button id="back" class="ghost">Pilih rapper</button>`;
  $('again').onclick = start;
  $('back').onclick = () => { m.hidden = true; S = 'sel'; buildMenu(); $('menu').hidden = false; };
}

function update() {
  if (S === 'intro') { if (--introT <= 0) S = 'fight'; return; }
  if (S === 'fight' || S === 'over') {
    if (S === 'fight') { step(P, E, inp); step(E, P, aiInp(E, P)); timer--; }
    else { step(P, E, {}); step(E, P, {}); }
    shots = shots.filter(s => {
      s.x += s.v; s.life--;
      const t = s.o === P ? E : P;
      if (Math.abs(s.x - t.x) < 30 && Math.abs(s.y - (t.y - 50)) < 60) { hurt(t, s.o, s.dm); return false; }
      return s.life > 0 && s.x > -20 && s.x < W + 20;
    });
    if (S === 'fight' && (P.hp <= 0 || E.hp <= 0 || timer <= 0)) endRound();
  }
  fx.forEach(p => { p.x += p.vx; p.y += p.vy; p.vy += .3; p.l--; });
  fx = fx.filter(p => p.l > 0);
  if (shake > 0) shake--;
}

/* ---------- Gambar ---------- */
function drawBG() {
  const g = X.createLinearGradient(0, 0, 0, G);
  g.addColorStop(0, '#1b1530'); g.addColorStop(1, '#4a1d4f');
  X.fillStyle = g; X.fillRect(0, 0, W, H);
  X.fillStyle = '#120f1c';
  [[0,200,90],[100,150,70],[190,230,110],[320,170,80],[420,210,100],[540,140,90],[650,190,80],[730,160,70]]
    .forEach(([x, y, w]) => X.fillRect(x, y, w, G - y));
  X.fillStyle = '#ffd23f33';
  for (let i = 0; i < 40; i++) X.fillRect(10 + (i * 53) % 780, 190 + ((i * 37) % 150), 6, 8);
  X.save(); X.translate(400, 130); X.rotate(-.06); X.fillStyle = '#ff3d8166';
  X.font = "900 70px Impact,'Arial Black',sans-serif"; X.textAlign = 'center'; X.fillText('RAP FIGHTER', 0, 0); X.restore();
  X.fillStyle = '#2b2733'; X.fillRect(0, G, W, H - G);
  X.fillStyle = '#ffd23f'; X.fillRect(0, G, W, 4);
}
function drawF(f) {
  const R = f.r, h = f.cr ? 46 : 70, skin = '#e8b28a', ac = f.at > 0 ? f.t : '';
  X.save(); X.translate(f.x, f.y); X.scale(f.f, 1);
  X.fillStyle = 'rgba(0,0,0,.35)'; X.beginPath(); X.ellipse(0, 0, 26, 6, 0, 0, 7); X.fill();
  X.fillStyle = '#222';
  X.fillRect(-14, -(f.cr ? 20 : 32), 12, f.cr ? 20 : 32);
  if (ac === 'k') X.fillRect(4, -42, 54, 12);
  else if (ac === 'l') X.fillRect(4, -14, 56, 12);
  else if (ac === 'a') X.fillRect(4, -30, 44, 12);
  else X.fillRect(2, -(f.cr ? 20 : 32), 12, f.cr ? 20 : 32);
  X.fillStyle = f.hit > 0 && f.hit % 4 < 2 ? '#fff' : R.c;
  X.fillRect(-17, -h, 34, h - (f.cr ? 18 : 30));
  X.fillStyle = skin; X.beginPath(); X.arc(0, -h - 14, 14, 0, 7); X.fill();
  X.fillStyle = R.h; X.fillRect(-15, -h - 30, 30, 10);
  X.fillStyle = '#111'; X.fillRect(5, -h - 17, 4, 4);
  if (ac === 'p' || ac === 'a') {
    X.fillStyle = skin; X.fillRect(10, -h + 14, 50, 10);
    X.fillStyle = '#111'; X.beginPath(); X.arc(62, -h + 19, 7, 0, 7); X.fill();
  } else if (ac === 'u') {
    X.fillStyle = skin; X.fillRect(10, -h + 14, 40, 10);
    X.fillStyle = R.h; X.globalAlpha = .6; X.beginPath(); X.arc(55, -h + 19, 16, 0, 7); X.fill(); X.globalAlpha = 1;
  } else { X.fillStyle = skin; X.fillRect(10, -h + 14, 12, 26); }
  if (f.blk) { X.strokeStyle = '#9ef'; X.lineWidth = 5; X.beginPath(); X.arc(18, -h / 2, 40, -1.2, 1.2); X.stroke(); }
  X.restore();
}
function bar(x, w, v, c, r, y, hh) {
  X.fillStyle = '#0009'; X.fillRect(x, y, w, hh);
  const ww = w * v / 100; X.fillStyle = c; X.fillRect(r ? x + w - ww : x, y, ww, hh);
  X.strokeStyle = '#fff'; X.lineWidth = 2; X.strokeRect(x, y, w, hh);
}
function text(s, x, y, size, c, al = 'center') {
  X.font = `900 ${size}px Impact,'Arial Black',sans-serif`; X.textAlign = al; X.fillStyle = c; X.fillText(s, x, y);
}
function hud() {
  bar(20, 320, P.hp, '#ffd23f', false, 16, 20); bar(460, 320, E.hp, '#ffd23f', true, 16, 20);
  bar(20, 200, P.ult, P.ult >= 100 && Date.now() % 400 < 200 ? '#fff' : '#ff3d81', false, 42, 9);
  bar(580, 200, E.ult, E.ult >= 100 && Date.now() % 400 < 200 ? '#fff' : '#ff3d81', true, 42, 9);
  text(P.r.n, 20, 70, 18, '#fff', 'left'); text(E.r.n, 780, 70, 18, '#fff', 'right');
  text(Math.max(0, Math.ceil(timer / 60)), 400, 42, 34, '#fff');
  [0, 1].forEach(s => [0, 1].forEach(k => {
    X.fillStyle = wins[s] > k ? '#ffd23f' : '#ffffff44';
    X.beginPath(); X.arc(s ? 415 + k * 18 : 385 - k * 18, 60, 6, 0, 7); X.fill();
  }));
}
function render() {
  X.save();
  if (shake > 0) X.translate((Math.random() - .5) * shake, (Math.random() - .5) * shake);
  drawBG();
  if (P) {
    drawF(P); drawF(E);
    shots.forEach(s => {
      X.strokeStyle = s.o.r.h; X.lineWidth = 5;
      for (let k = 0; k < 3; k++) { X.beginPath(); X.arc(s.x - s.v * k * 1.5, s.y, 10 + k * 8, -1, 1); X.stroke(); }
    });
    fx.forEach(p => { X.fillStyle = p.c; X.fillRect(p.x, p.y, 4, 4); });
    hud();
    if (S === 'intro') text(introT > 40 ? `RONDE ${round}` : 'LAWAN!', 400, 220, 64, '#ffd23f');
    if (S === 'over') text(banner, 400, 220, 80, '#ff3d81');
  }
  X.restore();
}

/* ---------- Loop ---------- */
let last = 0, acc = 0;
function loop(t) {
  acc += Math.min(100, t - last); last = t;
  while (acc >= 16.67) { update(); acc -= 16.67; }
  render(); requestAnimationFrame(loop);
}
buildMenu();
requestAnimationFrame(t => { last = t; loop(t); });
