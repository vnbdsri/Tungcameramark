/* Tungcameramark 1.0 – bản web-app cho iPhone (Safari) */
'use strict';
{
const APP = 'Tungcameramark', VER = '1.0';
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sleep = ms => new Promise(r => setTimeout(r, ms));

// ================= Dữ liệu & cài đặt =================
const ACCENTS = ['#FFB300', '#2E7D32', '#1565C0', '#C62828', '#6A1B9A', '#FFFFFF'];
const POSITIONS = ['Dưới trái', 'Dưới phải', 'Trên trái', 'Trên phải', 'Dưới, hết chiều ngang'];
const DEF_WM = {
  title: '', note: '', showTime: true, showDate: true, showWeekday: true, showPlace: true, showAddress: true,
  showCoords: true, showAltitude: false, showAccuracy: false, showWeather: false, showProject: false,
  showNote: true, showLogo: true, position: 0, scale: 1, bgAlpha: 110, accent: 0
};
const TEMPLATES = [
  { id: 0, name: 'Thời gian', header: false, bigTime: true, labeled: false, minimal: false, def: { showCoords: false } },
  { id: 1, name: 'Ghi chép công việc', header: true, bigTime: false, labeled: true, minimal: false, def: { title: 'Ghi chép công việc' } },
  { id: 2, name: 'Theo dõi thí nghiệm', header: true, bigTime: false, labeled: true, minimal: false, def: { title: 'Theo dõi thí nghiệm', showAltitude: true, showWeather: true, showProject: true, accent: 1 } },
  { id: 3, name: 'Tọa độ GPS', header: true, bigTime: false, labeled: true, minimal: false, def: { title: 'Tọa độ GPS', showAltitude: true, showAccuracy: true, showWeekday: false, showNote: false, accent: 2 } },
  { id: 4, name: 'Thời tiết', header: false, bigTime: true, labeled: false, minimal: false, def: { showWeather: true, showCoords: false, accent: 2 } },
  { id: 5, name: 'Kiểm tra / Nghiệm thu', header: true, bigTime: false, labeled: true, minimal: false, def: { title: 'Kiểm tra hiện trường', showProject: true, accent: 3 } },
  { id: 6, name: 'Tối giản', header: false, bigTime: false, labeled: false, minimal: true, def: { showAddress: false, showCoords: false, showNote: false, showLogo: false, position: 1, bgAlpha: 0 } }
];
const DEF_S = {
  templateId: 0, wm: {}, jpegQuality: 0.95, saveOriginal: false, askSave: true, shutterSound: true, showGrid: false,
  frameMode: 0, mirrorFront: false, timerSec: 0, torch: false, videoQuality: 2, recordAudio: true,
  time24h: true, showSeconds: false, dateFormat: 0, coordDms: false, useTrueTime: true,
  project: 'Chung', projects: ['Chung'], fixedLocationId: '', customLocations: [], front: false
};
const store = {
  get(k) { try { return localStorage.getItem(k) } catch (e) { return null } },
  set(k, v) { try { localStorage.setItem(k, v) } catch (e) { } },
  del(k) { try { localStorage.removeItem(k) } catch (e) { } }
};
let S;
try { S = Object.assign({}, DEF_S, JSON.parse(store.get('tcm_settings') || '{}')) } catch (e) { S = Object.assign({}, DEF_S) }
if (!Array.isArray(S.projects) || !S.projects.length) S.projects = ['Chung'];
if (!S.projects.includes(S.project)) S.project = S.projects[0];
// Khung ảnh: 0 toàn màn hình, 1 = 4:3, 2 = 16:9 (bản cũ lưu "aspect169")
if (![0, 1, 2].includes(S.frameMode)) S.frameMode = S.aspect169 ? 2 : 0;
delete S.aspect169;
const FRAME_LABELS = ['Toàn màn hình', '4:3', '16:9'];
const saveS = () => store.set('tcm_settings', JSON.stringify(S));
const upd = p => { Object.assign(S, p); saveS(); refreshUI() };
const tpl = id => TEMPLATES.find(t => t.id === id) || TEMPLATES[0];
const wm = id => Object.assign({}, DEF_WM, tpl(id).def, S.wm[id] || {});
const updWm = (id, p) => { S.wm[id] = Object.assign(wm(id), p); saveS() };

let logoImg = null;
function loadLogo() {
  const d = store.get('tcm_logo');
  if (!d) { logoImg = null; return }
  const im = new Image(); im.onload = () => { logoImg = im }; im.src = d;
}
loadLogo();

// ================= Định dạng =================
const p2 = n => String(n).padStart(2, '0');
const DATE_LABELS = ['31/12/2026', '2026-12-31', '31-12-2026', '31.12.2026', '12/31/2026'];
const WD = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
const F = {
  time(t) {
    const d = new Date(t); let h = d.getHours(); let suf = '';
    if (!S.time24h) { suf = h < 12 ? ' AM' : ' PM'; h = h % 12 || 12 }
    return p2(h) + ':' + p2(d.getMinutes()) + (S.showSeconds ? ':' + p2(d.getSeconds()) : '') + suf;
  },
  timeFull(t) { const d = new Date(t); return p2(d.getHours()) + ':' + p2(d.getMinutes()) + ':' + p2(d.getSeconds()) },
  date(t) {
    const d = new Date(t), D = p2(d.getDate()), M = p2(d.getMonth() + 1), Y = d.getFullYear();
    return [`${D}/${M}/${Y}`, `${Y}-${M}-${D}`, `${D}-${M}-${Y}`, `${D}.${M}.${Y}`, `${M}/${D}/${Y}`][S.dateFormat] || `${D}/${M}/${Y}`;
  },
  wd(t) { return WD[new Date(t).getDay()] },
  coords(lat, lon) {
    if (S.coordDms) return dms(lat, 'N', 'S') + ' ' + dms(lon, 'E', 'W');
    return Math.abs(lat).toFixed(6) + '°' + (lat >= 0 ? 'N' : 'S') + ', ' + Math.abs(lon).toFixed(6) + '°' + (lon >= 0 ? 'E' : 'W');
  },
  stamp(t) { const d = new Date(t); return '' + d.getFullYear() + p2(d.getMonth() + 1) + p2(d.getDate()) + '_' + p2(d.getHours()) + p2(d.getMinutes()) + p2(d.getSeconds()) }
};
function dms(v, pos, neg) {
  const a = Math.abs(v), d = Math.floor(a), mf = (a - d) * 60, m = Math.floor(mf), s = (mf - m) * 60;
  return `${d}°${p2(m)}'${s.toFixed(1).padStart(4, '0')}"${v >= 0 ? pos : neg}`;
}
function distM(a, b, c, d) {
  const R = 6371000, r = x => x * Math.PI / 180;
  const dl = r(c - a), dn = r(d - b);
  const h = Math.sin(dl / 2) ** 2 + Math.cos(r(a)) * Math.cos(r(c)) * Math.sin(dn / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

// ================= Vị trí, địa chỉ, thời tiết, giờ chuẩn =================
const G = { lat: null, lon: null, alt: null, acc: null, address: '', weather: '', offset: 0, netTime: false, err: '' };
let geoAt = null, wxAt = null, wxTime = 0, watchId = null;
function startGeo() {
  if (!navigator.geolocation || watchId !== null) return;
  watchId = navigator.geolocation.watchPosition(p => {
    const c = p.coords;
    G.lat = c.latitude; G.lon = c.longitude; G.alt = c.altitude; G.acc = c.accuracy; G.err = '';
    maybeAddress(); maybeWeather(); refreshChips();
  }, e => { G.err = e.code === 1 ? 'Chưa cho phép dùng vị trí' : 'Chưa tìm được vị trí' }, { enableHighAccuracy: true, maximumAge: 3000, timeout: 30000 });
}
async function maybeAddress(force) {
  if (G.lat == null) return;
  if (!force && geoAt && distM(geoAt[0], geoAt[1], G.lat, G.lon) < 25 && G.address) return;
  geoAt = [G.lat, G.lon];
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${G.lat}&lon=${G.lon}&zoom=18&accept-language=vi`);
    const j = await r.json();
    if (j && j.display_name) {
      G.address = j.display_name.split(', ').filter(x => !/^\d{5,6}$/.test(x) && x !== 'Việt Nam').join(', ');
      refreshChips(); return;
    }
  } catch (e) { }
  try {
    const r = await fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${G.lat}&longitude=${G.lon}&localityLanguage=vi`);
    const j = await r.json();
    G.address = [j.locality, j.city, j.principalSubdivision].filter(Boolean).join(', ');
    refreshChips();
  } catch (e) { geoAt = null }
}
const WX = c => c === 0 ? 'Trời quang' : c === 1 ? 'Ít mây' : c === 2 ? 'Có mây' : c === 3 ? 'Nhiều mây' : (c === 45 || c === 48) ? 'Sương mù' :
  (c >= 51 && c <= 57) ? 'Mưa phùn' : (c === 65 || c === 67) ? 'Mưa to' : (c >= 61 && c <= 67) ? 'Mưa' : (c >= 71 && c <= 77) ? 'Tuyết' :
  (c === 80 || c === 81) ? 'Mưa rào' : c === 82 ? 'Mưa rào mạnh' : c === 95 ? 'Dông' : (c === 96 || c === 99) ? 'Dông, mưa đá' : 'Thời tiết';
async function maybeWeather(force) {
  if (G.lat == null) return;
  const now = Date.now();
  if (!force && wxAt && now - wxTime < 30 * 60000 && distM(wxAt[0], wxAt[1], G.lat, G.lon) < 5000) return;
  wxAt = [G.lat, G.lon]; wxTime = now;
  try {
    const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${G.lat.toFixed(4)}&longitude=${G.lon.toFixed(4)}&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m&timezone=auto`);
    const c = (await r.json()).current;
    G.weather = `${WX(c.weather_code)} ${Math.round(c.temperature_2m)}°C, ẩm ${c.relative_humidity_2m}%, gió ${Math.round(c.wind_speed_10m)} km/h`;
  } catch (e) { wxTime = 0 }
}
async function syncTime() {
  const srcs = [
    () => fetch('https://worldtimeapi.org/api/timezone/Etc/UTC', { cache: 'no-store' }).then(r => r.json()).then(j => Date.parse(j.utc_datetime)),
    () => fetch('https://timeapi.io/api/Time/current/zone?timeZone=UTC', { cache: 'no-store' }).then(r => r.json())
      .then(j => Date.UTC(j.year, j.month - 1, j.day, j.hour, j.minute, j.seconds, j.milliSeconds))
  ];
  for (const f of srcs) {
    try {
      const t0 = Date.now(); const ms = await f(); const t1 = Date.now();
      if (ms && isFinite(ms)) { G.offset = ms - (t0 + t1) / 2; G.netTime = true; return }
    } catch (e) { }
  }
}
function resolvePlace() {
  if (S.fixedLocationId) { const f = S.customLocations.find(l => l.id === S.fixedLocationId); if (f) return f.name }
  if (G.lat == null) return '';
  let best = null, bd = 1e18;
  for (const l of S.customLocations) { const d = distM(G.lat, G.lon, l.lat, l.lon); if (d <= l.radius && d < bd) { bd = d; best = l } }
  return best ? best.name : '';
}
function snap() {
  const t = tpl(S.templateId), cfg = wm(t.id);
  return {
    tpl: t, cfg, logo: cfg.showLogo ? logoImg : null,
    d: {
      time: Date.now() + (S.useTrueTime ? G.offset : 0), lat: G.lat, lon: G.lon, alt: G.alt, acc: G.acc,
      address: G.address, place: resolvePlace(), weather: G.weather, project: S.project
    }
  };
}

// ================= Vẽ watermark =================
const FONT = '-apple-system, "SF Pro Text", "Helvetica Neue", Helvetica, Arial, sans-serif';
const font = (px, b) => `${b ? 700 : 400} ${px}px ${FONT}`;
function wrap(ctx, s, f, maxW) {
  ctx.font = f;
  if (maxW <= 0) return [s];
  const out = [];
  for (const para of String(s).split('\n')) {
    let line = '';
    for (const word of para.split(' ')) {
      const cand = line ? line + ' ' + word : word;
      if (ctx.measureText(cand).width <= maxW) { line = cand; continue }
      if (line) out.push(line);
      line = word;
      while (line.length > 1 && ctx.measureText(line).width > maxW) {
        let n = line.length - 1;
        while (n > 1 && ctx.measureText(line.slice(0, n)).width > maxW) n--;
        out.push(line.slice(0, n)); line = line.slice(n);
      }
    }
    out.push(line);
  }
  return out;
}
function ellip(ctx, s, f, maxW) {
  ctx.font = f;
  if (ctx.measureText(s).width <= maxW) return s;
  let t = s;
  while (t && ctx.measureText(t + '…').width > maxW) t = t.slice(0, -1);
  return t + '…';
}
function rrect(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function drawWM(ctx, w, h, sn) {
  if (w <= 0 || h <= 0) return;
  const { tpl: T, cfg: c, d, logo } = sn;
  const u = Math.min(w, h) / 30 * c.scale, margin = u * 0.9, pad = u * 0.55;
  const accent = ACCENTS[Math.max(0, Math.min(ACCENTS.length - 1, c.accent))];
  const fText = font(u, false), fBold = font(u, true);
  const timeStr = F.time(d.time), dateStr = F.date(d.time), wd = F.wd(d.time);
  const coordStr = d.lat != null ? F.coords(d.lat, d.lon) : 'Chưa có tọa độ';
  const right = c.position === 1 || c.position === 3;
  const place = (bw, bh) => c.position === 1 ? [w - margin - bw, h - margin - bh] : c.position === 2 ? [margin, margin] :
    c.position === 3 ? [w - margin - bw, margin] : [margin, h - margin - bh];
  const shadowOn = () => { ctx.shadowColor = 'rgba(0,0,0,.67)'; ctx.shadowBlur = u * 0.25; ctx.shadowOffsetX = 0; ctx.shadowOffsetY = u * 0.06 };
  const shadowOff = () => { ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0 };
  ctx.save(); ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';

  if (T.minimal) {
    const parts = [];
    if (c.showDate) parts.push(dateStr); if (c.showTime) parts.push(timeStr); if (c.showWeekday) parts.push(wd);
    let line = parts.join('  ');
    if (c.showPlace && d.place) line += '  ' + d.place;
    if (c.showCoords) line += '  ' + coordStr;
    if (c.showNote && c.note) line += '  ' + c.note;
    line = line.trim();
    if (!line) { ctx.restore(); return }
    const fz = u * 1.15, f = font(fz, true);
    const lines = wrap(ctx, line, f, w - 2 * margin), lh = fz * 1.25;
    ctx.font = f;
    const bw = Math.max(...lines.map(l => ctx.measureText(l).width)), bh = lh * lines.length;
    const [x, y] = place(bw, bh);
    if (c.bgAlpha > 0) { ctx.fillStyle = `rgba(0,0,0,${c.bgAlpha / 255})`; ctx.fillRect(x - pad / 2, y - pad / 2, bw + pad, bh + pad) }
    ctx.fillStyle = accent === '#FFFFFF' ? '#fff' : accent; shadowOn(); ctx.font = f;
    lines.forEach((l, i) => ctx.fillText(l, right ? x + bw - ctx.measureText(l).width : x, y + lh * i + fz));
    ctx.restore(); return;
  }

  const rows = [];
  if (!T.bigTime && (c.showTime || c.showDate || c.showWeekday)) {
    const p = []; if (c.showDate) p.push(dateStr); if (c.showWeekday) p.push(wd); if (c.showTime) p.push(timeStr);
    rows.push(['Thời gian', p.join(' ')]);
  }
  if (c.showProject && d.project) rows.push(['Dự án', d.project]);
  if (c.showPlace && d.place) rows.push(['Địa điểm', d.place]);
  if (c.showAddress) rows.push(['Địa chỉ', d.address || 'Chưa có địa chỉ']);
  if (c.showCoords) rows.push(['Tọa độ', coordStr]);
  if (c.showAltitude) rows.push(['Độ cao', d.alt != null ? Math.round(d.alt) + ' m' : '--']);
  if (c.showAccuracy) rows.push(['Sai số', d.acc != null ? '±' + Math.round(d.acc) + ' m' : '--']);
  if (c.showWeather) rows.push(['Thời tiết', d.weather || '--']);
  if (c.showNote && c.note) rows.push(['Ghi chú', c.note]);

  const full = c.position === 4;
  const maxBoxW = full ? w - 2 * margin : Math.min(w - 2 * margin, u * 21);
  const inner = maxBoxW - 2 * pad;
  ctx.font = fText;
  const labelW = T.labeled && rows.length ? Math.max(...rows.map(r => ctx.measureText(r[0] + ':').width)) + u * 0.5 : 0;
  const wrapped = rows.map(r => [r[0], wrap(ctx, r[1], fText, inner - labelW)]);
  const lh = u * 1.32;
  const hasHeader = T.header && !!c.title;
  const headerH = hasHeader ? u * 2 : 0;
  const fTitle = font(u * 1.1, true);
  const headerLogoH = headerH * 0.75, blockLogoH = u * 2.6;
  const logoW = logo ? logo.naturalWidth / Math.max(1, logo.naturalHeight) * (hasHeader ? headerLogoH : blockLogoH) : 0;

  const showBig = T.bigTime && (c.showTime || c.showDate || c.showWeekday);
  let bigPx = u * 3, bigW = 0, bigH = 0;
  const fSmall = font(u * 0.95, false);
  if (showBig) {
    ctx.font = font(bigPx, true);
    let tw = c.showTime ? ctx.measureText(timeStr).width : 0;
    ctx.font = fSmall;
    const sw = Math.max(c.showDate ? ctx.measureText(dateStr).width : 0, c.showWeekday ? ctx.measureText(wd).width : 0);
    const gap = tw > 0 && sw > 0 ? u * 1.1 : 0;
    if (tw + gap + sw > inner && tw > 0) {
      const avail = inner - gap - sw;
      if (avail > u) { bigPx *= avail / tw; ctx.font = font(bigPx, true); tw = ctx.measureText(timeStr).width }
    }
    bigW = tw + gap + sw;
    bigH = c.showTime ? Math.max(u * 3.2, bigPx * 1.07) : u * 2.4;
  }
  const titleLineH = !T.header && c.title ? lh : 0;
  const logoBlockH = !hasHeader && logo ? blockLogoH + u * 0.4 : 0;
  const nLines = wrapped.reduce((a, r) => a + r[1].length, 0);
  const rowsH = nLines * lh;
  if (!hasHeader && !showBig && !rowsH && !titleLineH && !logoBlockH) { ctx.restore(); return }

  let contentW = 0;
  ctx.font = fText;
  wrapped.forEach(r => r[1].forEach(l => { contentW = Math.max(contentW, labelW + ctx.measureText(l).width) }));
  contentW = Math.max(contentW, bigW);
  if (titleLineH) { ctx.font = fBold; contentW = Math.max(contentW, Math.min(inner, ctx.measureText(c.title).width)) }
  if (hasHeader) { ctx.font = fTitle; contentW = Math.max(contentW, Math.min(inner, ctx.measureText(c.title).width + (logo ? logoW + u * 0.5 : 0))) }
  if (logoBlockH) contentW = Math.max(contentW, Math.min(inner, logoW));
  const boxW = full ? maxBoxW : Math.min(maxBoxW, contentW + 2 * pad);
  const boxH = headerH + pad + logoBlockH + titleLineH + bigH + (bigH && rowsH ? u * 0.3 : 0) + rowsH + pad;
  const [bx, by] = place(boxW, boxH);
  const rad = u * 0.45;
  shadowOff();
  if (c.bgAlpha > 0) { ctx.fillStyle = `rgba(0,0,0,${Math.min(255, c.bgAlpha) / 255})`; rrect(ctx, bx, by, boxW, boxH, rad); ctx.fill() }
  let y = by;
  if (hasHeader) {
    ctx.save(); rrect(ctx, bx, by, boxW, boxH, rad); ctx.clip();
    ctx.fillStyle = accent; ctx.fillRect(bx, by, boxW, headerH); ctx.restore();
    let tx = bx + pad;
    if (logo) { ctx.drawImage(logo, tx, by + (headerH - headerLogoH) / 2, logoW, headerLogoH); tx += logoW + u * 0.5 }
    ctx.fillStyle = accent === '#FFFFFF' ? '#000' : '#fff';
    const t = ellip(ctx, c.title, fTitle, bx + boxW - pad - tx);
    ctx.font = fTitle; ctx.textBaseline = 'middle'; ctx.fillText(t, tx, by + headerH / 2); ctx.textBaseline = 'alphabetic';
    y += headerH;
  }
  y += pad;
  const left = bx + pad;
  if (logoBlockH && logo) { ctx.drawImage(logo, left, y, logoW, blockLogoH); y += logoBlockH }
  shadowOn(); ctx.fillStyle = '#fff';
  if (titleLineH) { const t = ellip(ctx, c.title, fBold, inner); ctx.font = fBold; ctx.fillText(t, left, y + u); y += titleLineH }
  if (showBig) {
    let x = left; const base = y + bigH * 0.86;
    if (c.showTime) {
      ctx.font = font(bigPx, true); ctx.fillStyle = '#fff'; ctx.fillText(timeStr, x, base);
      x += ctx.measureText(timeStr).width + u * 0.45;
      if (c.showDate || c.showWeekday) { shadowOff(); ctx.fillStyle = accent; ctx.fillRect(x, y + bigH * 0.18, u * 0.22, base - (y + bigH * 0.18)); shadowOn(); x += u * 0.65 }
    }
    const top = c.showTime ? y + bigH * 0.18 : y;
    ctx.font = fSmall; ctx.fillStyle = '#fff';
    if (c.showDate) ctx.fillText(dateStr, x, top + u * 0.95);
    if (c.showWeekday) ctx.fillText(wd, x, top + u * (c.showDate ? 2.15 : 0.95));
    y += bigH + (rowsH ? u * 0.3 : 0);
  }
  for (const [label, lines] of wrapped) {
    lines.forEach((l, i) => {
      if (T.labeled && i === 0) { ctx.font = fText; ctx.fillStyle = '#e0e0e0'; ctx.fillText(label + ':', left, y + u) }
      ctx.font = fText; ctx.fillStyle = '#fff'; ctx.fillText(l, left + labelW, y + u);
      y += lh;
    });
  }
  ctx.restore();
}

// ================= Kho ảnh (IndexedDB) =================
let db = null, REC = [];
function openDB() {
  return new Promise((res, rej) => {
    const r = indexedDB.open('tungcameramark', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('media', { keyPath: 'id' });
    r.onsuccess = () => { db = r.result; res() };
    r.onerror = () => rej(r.error);
  });
}
const os = mode => db.transaction('media', mode).objectStore('media');
const dbPut = rec => new Promise((res, rej) => { const q = os('readwrite').put(rec); q.onsuccess = () => res(); q.onerror = () => rej(q.error) });
const dbDel = id => new Promise(res => { const q = os('readwrite').delete(id); q.onsuccess = q.onerror = () => res() });
const dbAll = () => new Promise(res => { const q = os('readonly').getAll(); q.onsuccess = () => res(q.result || []); q.onerror = () => res([]) });
async function loadRecords() { if (!db) return; REC = (await dbAll()).sort((a, b) => b.time - a.time); refreshThumb() }
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
function recFile(r) {
  const ext = r.isVideo ? (r.blob.type.includes('webm') ? 'webm' : 'mp4') : 'jpg';
  return new File([r.blob], `${r.isVideo ? 'VID' : r.original ? 'GOC' : 'IMG'}_${F.stamp(r.time)}_${r.id.slice(-4)}.${ext}`, { type: r.blob.type || (r.isVideo ? 'video/mp4' : 'image/jpeg') });
}

// ================= Tiện ích =================
let toastT = 0;
function toast(m, ms = 2200) { const t = $('toast'); t.textContent = m; t.style.display = 'block'; clearTimeout(toastT); toastT = setTimeout(() => t.style.display = 'none', ms) }
const busy = (on, text) => { $('busyTxt').textContent = text || 'Đang xử lý…'; $('busy').style.display = on ? 'flex' : 'none' };
const toBlob = (c, type, q) => new Promise(res => c.toBlob(res, type, q));
async function shareFiles(files, title) {
  try {
    if (navigator.canShare && navigator.canShare({ files })) { await navigator.share({ files, title }); return true }
  } catch (e) { if (e && e.name === 'AbortError') return true }
  for (const f of files) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 20000);
  }
  return false;
}
let actx = null;
function click() {
  if (!S.shutterSound || !actx) return;
  try {
    const n = actx.sampleRate * 0.07, b = actx.createBuffer(1, n, actx.sampleRate), ch = b.getChannelData(0);
    for (let i = 0; i < n; i++) ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3);
    const s = actx.createBufferSource(); s.buffer = b; s.connect(actx.destination); s.start();
  } catch (e) { }
}
function blobToDataURL(b) { return new Promise(res => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(b) }) }
async function dataURLToBlob(u) { return (await fetch(u)).blob() }
async function addExif(blob, d) {
  if (!window.piexif) return blob;
  try {
    const P = window.piexif, dt = new Date(d.time);
    const ts = `${dt.getFullYear()}:${p2(dt.getMonth() + 1)}:${p2(dt.getDate())} ${p2(dt.getHours())}:${p2(dt.getMinutes())}:${p2(dt.getSeconds())}`;
    const zero = { '0th': {}, Exif: {}, GPS: {} };
    zero['0th'][P.ImageIFD.Software] = `${APP} ${VER}`;
    zero['0th'][P.ImageIFD.DateTime] = ts;
    zero.Exif[P.ExifIFD.DateTimeOriginal] = ts;
    if (d.lat != null) {
      const r3 = v => { const a = Math.abs(v), dd = Math.floor(a), mf = (a - dd) * 60, m = Math.floor(mf); return [[dd, 1], [m, 1], [Math.round((mf - m) * 60 * 100), 100]] };
      zero.GPS[P.GPSIFD.GPSLatitudeRef] = d.lat >= 0 ? 'N' : 'S'; zero.GPS[P.GPSIFD.GPSLatitude] = r3(d.lat);
      zero.GPS[P.GPSIFD.GPSLongitudeRef] = d.lon >= 0 ? 'E' : 'W'; zero.GPS[P.GPSIFD.GPSLongitude] = r3(d.lon);
      if (d.alt != null) { zero.GPS[P.GPSIFD.GPSAltitudeRef] = d.alt >= 0 ? 0 : 1; zero.GPS[P.GPSIFD.GPSAltitude] = [Math.round(Math.abs(d.alt) * 100), 100] }
    }
    const out = P.insert(P.dump(zero), await blobToDataURL(blob));
    return await dataURLToBlob(out);
  } catch (e) { return blob }
}
async function thumbOf(src, sw, sh) {
  const k = 320 / Math.max(sw, sh), c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(sw * k)); c.height = Math.max(1, Math.round(sh * k));
  c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
  return toBlob(c, 'image/jpeg', 0.8);
}

// ================= Camera =================
const video = $('video'), view = $('view'), vctx = view.getContext('2d');
let stream = null, track = null, caps = {}, zoom = 1, videoMode = false, recording = null, busyShot = false, countdown = 0, flashUntil = 0;
async function startCamera() {
  if (stream) stream.getTracks().forEach(t => t.stop());
  const fm = S.front ? 'user' : 'environment';
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: fm }, width: { ideal: S.frameMode !== 1 ? 3840 : 4032 }, height: { ideal: S.frameMode !== 1 ? 2160 : 3024 } } });
  } catch (e) {
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: fm } }) }
    catch (e2) { throw e2 }
  }
  video.srcObject = stream;
  try { await video.play() } catch (e) { }
  track = stream.getVideoTracks()[0];
  try { caps = track.getCapabilities ? track.getCapabilities() : {} } catch (e) { caps = {} }
  applyTorch(); refreshUI();
}
function applyTorch() {
  if (!track || !caps.torch) return;
  track.applyConstraints({ advanced: [{ torch: !!S.torch }] }).catch(() => { });
}
function srcRect(vw, vh, a, z) {
  let sw = vw, sh = vw / a;
  if (sh > vh) { sh = vh; sw = vh * a }
  sw /= z; sh /= z;
  return [(vw - sw) / 2, (vh - sh) / 2, sw, sh];
}
function drawFrame(ctx, W, H, mirror, z) {
  const vw = video.videoWidth, vh = video.videoHeight;
  if (!vw) { ctx.fillStyle = '#111'; ctx.fillRect(0, 0, W, H); return }
  const [sx, sy, sw, sh] = srcRect(vw, vh, W / H, z);
  ctx.save();
  if (mirror) { ctx.translate(W, 0); ctx.scale(-1, 1) }
  ctx.drawImage(video, sx, sy, sw, sh, 0, 0, W, H);
  ctx.restore();
}
// Tỉ lệ khung ảnh (rộng/cao). Toàn màn hình: đúng bằng vùng camera trên màn hình, ảnh lưu ra đúng phần đang thấy
function frameAspect() {
  if (S.frameMode === 0) { const st = $('stage'); return (st.clientWidth && st.clientHeight) ? st.clientWidth / st.clientHeight : 9 / 16 }
  return S.frameMode === 2 ? 9 / 16 : 3 / 4;
}
// Khung ngắm rộng hết chiều ngang màn hình, đúng tỉ lệ ảnh sẽ lưu
function layoutView() {
  const st = $('stage'), W = st.clientWidth, H = st.clientHeight, a = frameAspect();
  let w = W, h = W / a;
  if (h > H) { h = H; w = H * a }
  w = Math.floor(w); h = Math.floor(h);
  $('frame').style.width = w + 'px'; $('frame').style.height = h + 'px';
  view.style.width = w + 'px'; view.style.height = h + 'px';
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  view.width = Math.round(w * dpr); view.height = Math.round(h * dpr);
}
let sheetOpen = false, loopLive = false;
function loop() {
  requestAnimationFrame(loop);
  if (recording) drawRecFrame();
  if (sheetOpen) return;
  const W = view.width, H = view.height;
  const live = !!video.videoWidth;
  if (live !== loopLive) { loopLive = live; $('loading').style.display = live ? 'none' : 'flex' }
  drawFrame(vctx, W, H, S.front, zoom);
  if (S.showGrid) {
    vctx.strokeStyle = 'rgba(255,255,255,.45)'; vctx.lineWidth = 1;
    vctx.beginPath();
    for (let i = 1; i < 3; i++) { vctx.moveTo(W * i / 3, 0); vctx.lineTo(W * i / 3, H); vctx.moveTo(0, H * i / 3); vctx.lineTo(W, H * i / 3) }
    vctx.stroke();
  }
  drawWM(vctx, W, H, snap());
  if (Date.now() < flashUntil) { vctx.fillStyle = 'rgba(0,0,0,.5)'; vctx.fillRect(0, 0, W, H) }
}
// Thu phóng bằng hai ngón
let pinch = null;
view.addEventListener('touchstart', e => { if (e.touches.length === 2) pinch = { d: tdist(e), z: zoom } }, { passive: true });
view.addEventListener('touchmove', e => { if (pinch && e.touches.length === 2) { setZoom(pinch.z * tdist(e) / pinch.d); e.preventDefault() } }, { passive: false });
view.addEventListener('touchend', () => { pinch = null });
const tdist = e => Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
function setZoom(z) { zoom = Math.max(1, Math.min(8, z)); renderZooms() }
function renderZooms() {
  const zs = [1, 2, 3, 5];
  const onPreset = zs.some(z => Math.abs(zoom - z) < .05);
  $('zooms').innerHTML = zs.map(z => `<button class="zb ${Math.abs(zoom - z) < .05 ? 'on' : ''}" data-z="${z}" aria-label="Thu phóng ${z}x">${z}x</button>`).join('') +
    (onPreset ? '' : `<span class="zb on" style="display:flex;align-items:center;justify-content:center">${zoom.toFixed(1)}x</span>`);
  $('zooms').querySelectorAll('[data-z]').forEach(b => b.onclick = () => setZoom(+b.dataset.z));
}

// ----- Chụp ảnh -----
let lastFile = null;
async function capturePhoto() {
  if (busyShot || !video.videoWidth) return;
  busyShot = true; refreshUI();
  try {
    click(); flashUntil = Date.now() + 120;
    const sn = snap(), a = frameAspect();
    const [, , bw, bh] = srcRect(video.videoWidth, video.videoHeight, a, 1);
    const W = Math.round(bw), H = Math.round(bh);
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const ctx = c.getContext('2d');
    drawFrame(ctx, W, H, S.front && S.mirrorFront, zoom);
    if (S.saveOriginal) {
      let ob = await toBlob(c, 'image/jpeg', S.jpegQuality); ob = await addExif(ob, sn.d);
      await saveRec({ id: uid(), blob: ob, thumb: await thumbOf(c, W, H), isVideo: false, original: true, ...meta(sn) });
    }
    drawWM(ctx, W, H, sn);
    let blob = await toBlob(c, 'image/jpeg', S.jpegQuality);
    blob = await addExif(blob, sn.d);
    const r = { id: uid(), blob, thumb: await thumbOf(c, W, H), isVideo: false, ...meta(sn) };
    await saveRec(r);
    afterShot(r);
  } catch (e) { console.error(e); toast('Chụp chưa thành công, hãy thử lại.') }
  busyShot = false; refreshUI();
}
const meta = sn => ({ time: sn.d.time, lat: sn.d.lat, lon: sn.d.lon, alt: sn.d.alt, address: sn.d.address, place: sn.d.place, weather: sn.d.weather, project: sn.d.project, note: sn.cfg.note });
async function saveRec(r) {
  try { await dbPut(r) } catch (e) { toast('Bộ nhớ đã đầy. Hãy xóa bớt ảnh trong Thư viện của ứng dụng.', 3500) }
  REC.unshift(r); refreshThumb();
}
let afterUrl = null;
function afterShot(r) {
  lastFile = recFile(r);
  if (afterUrl) URL.revokeObjectURL(afterUrl);
  afterUrl = URL.createObjectURL(r.thumb);
  $('afterImg').src = afterUrl;
  $('afterTxt').textContent = r.isVideo ? 'Đã lưu video' : 'Đã lưu ảnh';
  if (S.askSave) $('after').style.display = 'flex'; else toast($('afterTxt').textContent);
}
$('afterSave').onclick = () => { if (lastFile) shareFiles([lastFile], APP); $('after').style.display = 'none' };
$('afterClose').onclick = () => { $('after').style.display = 'none' };

// ----- Quay video -----
const recC = document.createElement('canvas'), recX = recC.getContext('2d');
let mr = null, chunks = [], recStart = 0, audioStream = null, recSnapMeta = null;
function drawRecFrame() {
  drawFrame(recX, recC.width, recC.height, S.front && S.mirrorFront, zoom);
  drawWM(recX, recC.width, recC.height, snap());
  const s = Math.floor((Date.now() - recStart) / 1000);
  $('rec').textContent = `● ${p2(Math.floor(s / 60))}:${p2(s % 60)}`;
}
async function toggleVideo() {
  if (recording) { recording = null; try { mr.stop() } catch (e) { } refreshUI(); return }
  if (!video.videoWidth) return;
  if (!window.MediaRecorder || !recC.captureStream) { toast('Máy này chưa quay được video có watermark. Hãy cập nhật iOS mới nhất.', 3500); return }
  const a = frameAspect();
  let [, , bw, bh] = srcRect(video.videoWidth, video.videoHeight, a, 1);
  const cap = [640, 1280, 1920, 3840][S.videoQuality] || 1920, k = Math.min(1, cap / Math.max(bw, bh));
  recC.width = Math.round(bw * k / 2) * 2; recC.height = Math.round(bh * k / 2) * 2;
  const cs = recC.captureStream(30);
  if (S.recordAudio) {
    try { audioStream = await navigator.mediaDevices.getUserMedia({ audio: true }); audioStream.getAudioTracks().forEach(t => cs.addTrack(t)) }
    catch (e) { audioStream = null; toast('Chưa bật được micro, video sẽ không có tiếng.') }
  }
  const mime = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find(m => MediaRecorder.isTypeSupported(m)) || '';
  const bps = [1.5e6, 4e6, 8e6, 20e6][S.videoQuality] || 8e6;
  try { mr = new MediaRecorder(cs, mime ? { mimeType: mime, videoBitsPerSecond: bps } : undefined) }
  catch (e) { mr = new MediaRecorder(cs) }
  chunks = [];
  const sn = snap(); recSnapMeta = meta(sn);
  drawRecFrame();
  const thumb = await thumbOf(recC, recC.width, recC.height);
  mr.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data) };
  mr.onstop = async () => {
    if (audioStream) { audioStream.getTracks().forEach(t => t.stop()); audioStream = null }
    const type = (mr.mimeType || mime || 'video/mp4').split(';')[0];
    const blob = new Blob(chunks, { type });
    if (!blob.size) { toast('Không lưu được video, hãy thử lại.'); return }
    const r = { id: uid(), blob, thumb, isVideo: true, ...recSnapMeta };
    await saveRec(r); afterShot(r);
  };
  recStart = Date.now(); mr.start(1000); recording = true; click(); refreshUI();
}

// ----- Nút chụp -----
async function shutter() {
  if (videoMode) return toggleVideo();
  if (busyShot || countdown) return;
  if (S.timerSec > 0) {
    for (let i = S.timerSec; i > 0; i--) { countdown = i; $('count').textContent = i; $('count').style.display = 'flex'; await sleep(1000) }
    countdown = 0; $('count').style.display = 'none';
  }
  capturePhoto();
}

// ================= Giao diện chính =================
const IC = {
  plus: '<path d="M12 5v14M5 12h14"/>',
  check: '<path d="M20 6L9 17l-5-5"/>',
  close: '<path d="M18 6L6 18M6 6l12 12"/>',
  refresh: '<path d="M21 12a9 9 0 1 1-2.6-6.4L21 8"/><path d="M21 3v5h-5"/>'
};
const rb = (id, ic, label) => `<button class="rb" id="${id}" aria-label="${esc(label)}"><i><svg viewBox="0 0 24 24">${IC[ic]}</svg></i></button>`;
function refreshChips() {
  $('cProj').textContent = 'Dự án: ' + S.project;
  $('tplName').textContent = tpl(S.templateId).name;
  $('cLoc').textContent = '📍 ' + (resolvePlace() || G.address || 'Chọn địa điểm');
  const src = !S.useTrueTime ? 'Giờ máy' : G.netTime ? 'Giờ Internet' : 'Giờ máy';
  const gps = G.lat == null ? (G.err || 'Đang tìm vị trí…') : 'GPS ±' + Math.round(G.acc || 0) + ' m';
  $('status').textContent = src + ' · ' + gps;
}
function refreshUI() {
  $('bFlash').style.display = caps.torch ? '' : 'none';
  $('bFlash').textContent = 'Đèn: ' + (S.torch ? 'Bật' : 'Tắt');
  $('bFlash').classList.toggle('on', !!S.torch && !!caps.torch);
  $('bTimer').style.display = videoMode ? 'none' : '';
  $('bTimer').textContent = S.timerSec ? 'Hẹn giờ: ' + S.timerSec + ' giây' : 'Hẹn giờ';
  $('bTimer').classList.toggle('on', S.timerSec > 0);
  $('bRatio').textContent = FRAME_LABELS[S.frameMode];
  $('bGrid').classList.toggle('on', S.showGrid);
  if (recording) setPanel(false);   // đang quay: thu bảng lại cho thấy rõ khung hình
  $('bMore').disabled = !!recording;
  $('mPhoto').classList.toggle('on', !videoMode); $('mVideo').classList.toggle('on', videoMode);
  const sh = $('bShot'); sh.className = 'shutter' + (videoMode ? ' video' : '') + (recording ? ' recording' : '') + (busyShot ? ' busy' : '');
  sh.setAttribute('aria-label', recording ? 'Dừng quay' : videoMode ? 'Bắt đầu quay' : 'Chụp ảnh');
  $('rec').style.display = recording ? 'block' : 'none';
  ['bSet', 'bEdit', 'bFlip'].forEach(id => { $(id).disabled = !!recording });
  refreshChips();
}
let thumbUrl = null;
function refreshThumb() {
  const r = REC[0];
  if (thumbUrl) URL.revokeObjectURL(thumbUrl);
  thumbUrl = r && r.thumb ? URL.createObjectURL(r.thumb) : null;
  $('bGal').style.backgroundImage = thumbUrl ? `url(${thumbUrl})` : 'none';
}
$('bFlash').onclick = () => { upd({ torch: !S.torch }); applyTorch() };
$('bTimer').onclick = () => upd({ timerSec: { 0: 3, 3: 5, 5: 10 }[S.timerSec] || 0 });
$('bRatio').onclick = () => { if (!recording) { upd({ frameMode: (S.frameMode + 1) % 3 }); layoutView() } };
// Nút mũi tên: mở/thu bảng điều chỉnh. Chạm vào khung hình cũng thu bảng lại.
function setPanel(open) {
  $('cpanel').classList.toggle('open', open);
  $('bMore').classList.toggle('open', open);
  $('bMore').setAttribute('aria-label', open ? 'Thu bảng điều chỉnh' : 'Mở bảng điều chỉnh');
}
$('bMore').onclick = () => setPanel(!$('cpanel').classList.contains('open'));
view.addEventListener('click', () => setPanel(false));
$('bGrid').onclick = () => upd({ showGrid: !S.showGrid });
$('bSet').onclick = () => { if (!recording) openSettings() };
$('bTpl').onclick = () => { if (!recording) templateDialog() };
$('bEdit').onclick = () => { if (!recording) openWmEditor() };
$('mPhoto').onclick = () => { if (!recording) { videoMode = false; refreshUI() } };
$('mVideo').onclick = () => { if (!recording) { videoMode = true; refreshUI() } };
$('bShot').onclick = shutter;
$('bFlip').onclick = () => {
  if (recording) return;
  upd({ front: !S.front, torch: false });
  startCamera().catch(() => toast('Không đổi được camera, hãy thử lại.'));
};
$('bGal').onclick = () => { if (!recording) openGallery() };
$('cProj').onclick = () => { if (!recording) projectDialog() };
$('cLoc').onclick = () => { if (!recording) openLocations() };
window.addEventListener('resize', () => setTimeout(layoutView, 200));
window.addEventListener('orientationchange', () => setTimeout(layoutView, 300));
if (window.visualViewport) visualViewport.addEventListener('resize', () => setTimeout(layoutView, 200));

// ================= Hộp thoại =================
function dlg(html, bind) { $('dlgBox').innerHTML = html; $('dlg').classList.add('show'); if (bind) bind($('dlgBox')) }
const closeDlg = () => $('dlg').classList.remove('show');
$('dlg').onclick = e => { if (e.target === $('dlg')) closeDlg() };
function projectDialog() {
  dlg(`<h3>Chọn dự án</h3>${S.projects.map((p, i) => `<button class="opt ${p === S.project ? 'on' : ''}" data-i="${i}"><span class="r"></span>${esc(p)}</button>`).join('')}
    <div class="field" style="margin-top:14px"><label for="np">Tên dự án mới</label><input id="np" enterkeyhint="done" placeholder="Ví dụ: Khảo nghiệm giống 2027"></div>
    <div class="btns"><button class="btn2" id="dc">Đóng</button><button class="btn" id="da" disabled>Thêm</button></div>`, b => {
    const np = b.querySelector('#np'), da = b.querySelector('#da');
    const add = () => {
      const n = np.value.trim(); if (!n) return;
      upd({ projects: [...new Set([...S.projects, n])], project: n }); closeDlg();
    };
    b.querySelectorAll('[data-i]').forEach(x => x.onclick = () => { upd({ project: S.projects[+x.dataset.i] }); closeDlg() });
    b.querySelector('#dc').onclick = closeDlg;
    np.oninput = () => { da.disabled = !np.value.trim() };
    np.onkeydown = e => { if (e.key === 'Enter') add() };
    da.onclick = add;
  });
}
function templateDialog() {
  dlg(`<h3>Chọn mẫu watermark</h3>${TEMPLATES.map(t => `<button class="opt ${t.id === S.templateId ? 'on' : ''}" data-t="${t.id}"><span class="r"></span>${esc(t.name)}</button>`).join('')}
    <div class="btns"><button class="btn2" id="dc">Đóng</button><button class="btn" id="de">Chỉnh sửa mẫu</button></div>`, b => {
    b.querySelectorAll('[data-t]').forEach(x => x.onclick = () => { upd({ templateId: +x.dataset.t }); closeDlg() });
    b.querySelector('#dc').onclick = closeDlg;
    b.querySelector('#de').onclick = () => { closeDlg(); openWmEditor() };
  });
}
function confirmDlg(title, text, okLabel, onOk) {
  dlg(`<h3>${esc(title)}</h3><p class="hint" style="font-size:15px">${esc(text)}</p><div class="btns"><button class="btn2" id="dc">Hủy</button><button class="btn" id="dk" style="background:var(--danger)">${esc(okLabel)}</button></div>`, b => {
    b.querySelector('#dc').onclick = closeDlg;
    b.querySelector('#dk').onclick = () => { closeDlg(); onOk() };
  });
}

// ================= Màn hình phụ =================
const stack = [];
function openSheet(title, render, opts = {}) { stack.push({ title, render, opts }); showTop() }
function showTop() {
  const top = stack[stack.length - 1];
  if (!top) { $('sheet').classList.remove('show'); sheetOpen = false; clearInterval(prevTimer); refreshUI(); return }
  sheetOpen = true; $('sheet').classList.add('show');
  $('sheetTitle').textContent = typeof top.title === 'function' ? top.title() : top.title;
  $('sheetTools').innerHTML = ''; $('sheetTop').innerHTML = ''; $('sheetFoot').innerHTML = '';
  clearInterval(prevTimer);
  const body = $('sheetBody'); body.style.padding = ''; body.scrollTop = 0;
  top.render(body);
}
function back() { const t = stack.pop(); if (t && t.opts.onClose) t.opts.onClose(); showTop() }
$('sheetBack').onclick = back;
const swRow = (label, key, val) => `<label class="row"><span class="l">${esc(label)}</span><span class="sw"><input type="checkbox" data-sw="${key}" ${val ? 'checked' : ''}><span></span></span></label>`;
const selRow = (label, key, opts, val) => `<div class="row"><span class="l">${esc(label)}</span><select data-sel="${key}" aria-label="${esc(label)}">${opts.map(([v, t]) => `<option value="${v}" ${String(v) === String(val) ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></div>`;
const navRow = (id, label) => `<button class="row" id="${id}"><span class="l">${esc(label)}</span><span class="v">›</span></button>`;
const group = (title, inner) => `${title ? `<div class="sec">${esc(title)}</div>` : ''}<div class="grp">${inner}</div>`;
const emptyBox = (title, hint) => `<div class="empty"><div class="ic"></div><b>${esc(title)}</b>${esc(hint)}</div>`;

// ----- Cài đặt -----
function openSettings() {
  openSheet('Cài đặt', el => {
    el.innerHTML =
      group('Camera',
        swRow('Âm thanh khi chụp', 'shutterSound', S.shutterSound) +
        swRow('Hiện lưới căn khung', 'showGrid', S.showGrid) +
        swRow('Lật gương ảnh camera trước', 'mirrorFront', S.mirrorFront) +
        selRow('Khung ảnh', 'frameMode', FRAME_LABELS.map((l, i) => [i, l]), S.frameMode) +
        selRow('Hẹn giờ chụp', 'timerSec', [[0, 'Tắt'], [3, '3 giây'], [5, '5 giây'], [10, '10 giây']], S.timerSec)) +
      group('Ảnh',
        selRow('Chất lượng ảnh', 'jpegQuality', [[0.95, 'Cao'], [0.85, 'Vừa'], [0.7, 'Tiết kiệm']], S.jpegQuality) +
        swRow('Lưu thêm ảnh gốc (không watermark)', 'saveOriginal', S.saveOriginal) +
        swRow('Hỏi lưu vào ứng dụng Ảnh sau khi chụp', 'askSave', S.askSave)) +
      group('Video',
        selRow('Độ phân giải', 'videoQuality', [[0, 'SD 480p'], [1, 'HD 720p'], [2, 'Full HD 1080p'], [3, '4K']], S.videoQuality) +
        swRow('Thu âm khi quay', 'recordAudio', S.recordAudio)) +
      group('Thời gian & vị trí',
        swRow('Định dạng 24 giờ', 'time24h', S.time24h) +
        swRow('Hiện giây', 'showSeconds', S.showSeconds) +
        selRow('Định dạng ngày', 'dateFormat', DATE_LABELS.map((l, i) => [i, l]), S.dateFormat) +
        selRow('Định dạng tọa độ', 'coordDms', [[0, 'Thập phân'], [1, 'Độ-phút-giây']], S.coordDms ? 1 : 0) +
        swRow('Dùng giờ chuẩn Internet', 'useTrueTime', S.useTrueTime) +
        navRow('goLoc', `Địa điểm tùy chỉnh (${S.customLocations.length})`) +
        navRow('goWm', 'Mẫu watermark')) +
      group('Dự án', S.projects.map((p, i) => `<div class="row"><span class="l">${esc(p)}${p === S.project ? ' <span style="color:var(--clay2);font-size:12px;margin-left:6px">Đang dùng</span>' : ''}</span>${S.projects.length > 1 ? `<button class="link danger" data-dp="${i}" aria-label="Xóa dự án ${esc(p)}">Xóa</button>` : ''}</div>`).join('')) +
      group('Giới thiệu', `<p class="p">${APP} phiên bản ${VER}</p>
        <p class="hint" style="margin:0 0 12px">Camera chụp ảnh, quay video có in giờ, ngày, tọa độ GPS, địa chỉ, độ cao, thời tiết và ghi chú.
        Giờ in trên ảnh lấy theo giờ chuẩn Internet, không phụ thuộc giờ cài trên máy.
        Ảnh và video được giữ trong Thư viện của ứng dụng; bấm “Lưu vào Ảnh” để chép sang ứng dụng Ảnh của iPhone.</p>`);
    const num = ['timerSec', 'jpegQuality', 'videoQuality', 'dateFormat', 'frameMode'];
    el.querySelectorAll('[data-sw]').forEach(x => x.onchange = () => upd({ [x.dataset.sw]: x.checked }));
    el.querySelectorAll('[data-sel]').forEach(x => x.onchange = () => {
      const k = x.dataset.sel, v = x.value;
      if (k === 'coordDms') upd({ [k]: v === '1' }); else if (num.includes(k)) upd({ [k]: +v }); else upd({ [k]: v });
      if (k === 'frameMode') layoutView();
    });
    el.querySelectorAll('[data-dp]').forEach(x => x.onclick = () => {
      const p = S.projects[+x.dataset.dp], l = S.projects.filter(q => q !== p);
      upd({ projects: l, project: S.project === p ? l[0] : S.project }); showTop();
    });
    el.querySelector('#goLoc').onclick = openLocations;
    el.querySelector('#goWm').onclick = openWmEditor;
  });
}

// ----- Chỉnh watermark -----
let prevTimer = 0;
function openWmEditor() {
  openSheet('Mẫu watermark', el => {
    const T = tpl(S.templateId), c = wm(T.id);
    $('sheetTop').innerHTML = '<div class="wmprev"><canvas id="pv"></canvas></div>';
    const pv = $('pv');
    const drawPv = () => {
      const r = pv.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
      pv.width = Math.round(r.width * dpr) || 450; pv.height = Math.round(r.height * dpr) || 600;
      const x = pv.getContext('2d'), g = x.createLinearGradient(0, 0, 0, pv.height);
      g.addColorStop(0, '#9DB3A3'); g.addColorStop(.6, '#5B6F5F'); g.addColorStop(1, '#3B4A3E');
      x.fillStyle = g; x.fillRect(0, 0, pv.width, pv.height);
      drawWM(x, pv.width, pv.height, snap());
    };
    const sw = (l, k) => swRow(l, 'wm.' + k, c[k]);
    el.innerHTML = `
      <div class="sec">Chọn mẫu</div>
      <div class="pills">${TEMPLATES.map(t => `<button class="pill ${t.id === T.id ? 'on' : ''}" data-t="${t.id}">${esc(t.name)}</button>`).join('')}</div>
      ${group('Nội dung', `
        ${T.minimal ? '' : `<div class="field"><label for="wTitle">${T.header ? 'Tiêu đề' : 'Tiêu đề (không bắt buộc)'}</label><input id="wTitle" enterkeyhint="next" value="${esc(c.title)}"></div>`}
        <div class="field"><label for="wNote">Ghi chú</label><textarea id="wNote" rows="2" placeholder="Ví dụ: Lô 3 – Lần lặp 2">${esc(c.note)}</textarea></div>`)}
      ${group('Thông tin hiển thị',
        sw('Giờ', 'showTime') + sw('Ngày', 'showDate') + sw('Thứ', 'showWeekday') + sw('Tên địa điểm tùy chỉnh', 'showPlace') +
        (T.minimal ? '' : sw('Địa chỉ', 'showAddress')) + sw('Tọa độ GPS', 'showCoords') +
        (T.minimal ? '' : sw('Độ cao', 'showAltitude') + sw('Sai số GPS', 'showAccuracy') + sw('Thời tiết', 'showWeather') + sw('Tên dự án', 'showProject')) +
        sw('Ghi chú', 'showNote') + (T.minimal ? '' : sw('Logo', 'showLogo')))}
      ${group('Bố cục', `
        <div class="sec" style="margin:12px 0 8px">Vị trí trên ảnh</div>
        <div class="pills">${POSITIONS.map((p, i) => `<button class="pill ${c.position === i ? 'on' : ''}" data-pos="${i}">${p}</button>`).join('')}</div>
        <div class="sec" style="margin:12px 0 0">Cỡ chữ: <span id="scV">${c.scale.toFixed(1)}x</span></div>
        <input type="range" id="wScale" min="0.6" max="2" step="0.1" value="${c.scale}" aria-label="Cỡ chữ">
        <div class="sec" style="margin:4px 0 0">Độ đậm nền: <span id="bgV">${Math.round(c.bgAlpha * 100 / 255)}%</span></div>
        <input type="range" id="wBg" min="0" max="255" step="5" value="${c.bgAlpha}" aria-label="Độ đậm nền">
        <div class="sec" style="margin:4px 0 0">Màu nhấn</div>
        <div class="dots">${ACCENTS.map((a, i) => `<button class="dotb" data-acc="${i}" aria-label="Chọn màu ${i + 1}"><span class="dot" style="background:${a};color:${a === '#FFFFFF' || a === '#FFB300' ? '#1F1E1D' : '#fff'}">${c.accent === i ? '✓' : ''}</span></button>`).join('')}</div>`)}
      ${group('Logo', `<div style="display:flex;gap:8px;padding:12px 0"><label class="btn" style="display:inline-flex;align-items:center">${logoImg ? 'Đổi logo' : 'Chọn logo'}<input type="file" id="wLogo" accept="image/*" style="display:none"></label>
        ${logoImg ? '<button class="btn2" id="wLogoDel">Xóa logo</button>' : ''}</div>`)}
      <p style="text-align:center"><button class="link" id="wReset">Khôi phục mặc định cho mẫu này</button></p>`;
    const set = p => { updWm(T.id, p); drawPv() };
    el.querySelectorAll('[data-t]').forEach(x => x.onclick = () => { upd({ templateId: +x.dataset.t }); showTop() });
    el.querySelectorAll('[data-sw]').forEach(x => x.onchange = () => set({ [x.dataset.sw.slice(3)]: x.checked }));
    el.querySelectorAll('[data-pos]').forEach(x => x.onclick = () => { set({ position: +x.dataset.pos }); el.querySelectorAll('[data-pos]').forEach(y => y.classList.toggle('on', y === x)) });
    el.querySelectorAll('[data-acc]').forEach(x => x.onclick = () => {
      set({ accent: +x.dataset.acc });
      el.querySelectorAll('[data-acc]').forEach(y => { y.firstChild.textContent = y === x ? '✓' : '' });
    });
    const ti = el.querySelector('#wTitle'); if (ti) ti.oninput = () => set({ title: ti.value });
    el.querySelector('#wNote').oninput = e => set({ note: e.target.value });
    el.querySelector('#wScale').oninput = e => { set({ scale: +e.target.value }); $('scV').textContent = (+e.target.value).toFixed(1) + 'x' };
    el.querySelector('#wBg').oninput = e => { set({ bgAlpha: +e.target.value }); $('bgV').textContent = Math.round(e.target.value * 100 / 255) + '%' };
    el.querySelector('#wLogo').onchange = e => {
      const f = e.target.files[0]; if (!f) return;
      const u = URL.createObjectURL(f), im = new Image();
      im.onload = () => {
        const k = Math.min(1, 512 / Math.max(im.width, im.height)), c2 = document.createElement('canvas');
        c2.width = Math.round(im.width * k); c2.height = Math.round(im.height * k);
        c2.getContext('2d').drawImage(im, 0, 0, c2.width, c2.height);
        URL.revokeObjectURL(u);
        store.set('tcm_logo', c2.toDataURL('image/png')); loadLogo(); setTimeout(showTop, 150);
      };
      im.onerror = () => { URL.revokeObjectURL(u); toast('Không đọc được ảnh này, hãy chọn ảnh khác.') };
      im.src = u;
    };
    const ld = el.querySelector('#wLogoDel'); if (ld) ld.onclick = () => { store.del('tcm_logo'); logoImg = null; showTop() };
    el.querySelector('#wReset').onclick = () => { delete S.wm[T.id]; saveS(); showTop() };
    requestAnimationFrame(drawPv);
    prevTimer = setInterval(drawPv, 1000);
  });
}

// ----- Địa điểm tùy chỉnh -----
function openLocations() {
  openSheet('Địa điểm tùy chỉnh', el => {
    $('sheetTools').innerHTML = rb('lRef', 'refresh', 'Làm mới địa chỉ và thời tiết');
    $('lRef').onclick = async () => { busy(true, 'Đang cập nhật…'); await Promise.all([maybeAddress(true), maybeWeather(true)]); busy(false); showTop() };
    $('sheetFoot').innerHTML = `<button class="btn" id="lAdd" style="position:absolute;right:16px;bottom:calc(16px + env(safe-area-inset-bottom));border-radius:18px;padding:14px 20px;box-shadow:0 6px 20px rgba(0,0,0,.2)">+ Thêm địa điểm</button>`;
    $('lAdd').onclick = () => locDialog(null);
    const here = G.lat != null
      ? `<p class="p" style="margin-bottom:4px">${esc(F.coords(G.lat, G.lon))}</p>${G.address ? `<p class="hint" style="margin:0 0 4px">${esc(G.address)}</p>` : ''}${G.weather ? `<p class="hint" style="margin:0 0 12px">${esc(G.weather)}</p>` : ''}`
      : `<p class="p">${esc(G.err || 'Đang tìm vị trí. Ra chỗ thoáng để bắt GPS nhanh hơn.')}</p>`;
    el.innerHTML =
      group('Vị trí hiện tại', here) +
      group('Cách hiển thị tên địa điểm', `
        <button class="opt ${!S.fixedLocationId ? 'on' : ''}" id="lAuto" style="border:0"><span class="r"></span>Tự động: hiện tên khi đứng trong bán kính của địa điểm</button>
        ${S.customLocations.map(l => `
          <div class="loc"><button class="opt ${S.fixedLocationId === l.id ? 'on' : ''}" data-fix="${esc(l.id)}" style="width:auto;border:0" aria-label="Cố định ${esc(l.name)}"><span class="r"></span></button>
          <div class="l"><div class="n">${esc(l.name)}</div><div class="hint">${esc(F.coords(l.lat, l.lon))} • bán kính ${l.radius} m${G.lat != null ? ' • cách đây ' + Math.round(distM(G.lat, G.lon, l.lat, l.lon)) + ' m' : ''}</div></div>
          <button class="link" data-ed="${esc(l.id)}" style="color:var(--ink2)">Sửa</button><button class="link danger" data-del="${esc(l.id)}">Xóa</button></div>`).join('')}`) +
      (S.customLocations.length ? '' : emptyBox('Chưa có địa điểm nào', 'Bấm “Thêm địa điểm” để đặt tên cho vị trí đang đứng, ví dụ: Ruộng thí nghiệm – Lô A.')) +
      `<p class="hint" style="margin:16px 4px 80px">Chọn một địa điểm để cố định tên đó cho mọi ảnh; chọn “Tự động” để ứng dụng tự nhận theo GPS. Tọa độ in trên ảnh luôn là tọa độ GPS thật.</p>`;
    el.querySelector('#lAuto').onclick = () => { upd({ fixedLocationId: '' }); showTop() };
    el.querySelectorAll('[data-fix]').forEach(x => x.onclick = () => { upd({ fixedLocationId: x.dataset.fix }); showTop() });
    el.querySelectorAll('[data-ed]').forEach(x => x.onclick = () => locDialog(S.customLocations.find(l => l.id === x.dataset.ed)));
    el.querySelectorAll('[data-del]').forEach(x => x.onclick = () => {
      const id = x.dataset.del, l = S.customLocations.find(q => q.id === id);
      confirmDlg(`Xóa “${l ? l.name : ''}”?`, 'Ảnh đã chụp không bị ảnh hưởng.', 'Xóa', () => {
        upd({ customLocations: S.customLocations.filter(q => q.id !== id), fixedLocationId: S.fixedLocationId === id ? '' : S.fixedLocationId }); showTop();
      });
    });
  });
}
function locDialog(l) {
  const v = (x, d) => x != null ? x : d;
  const fld = (id, label, val, mode, err) => `<div class="field" id="f_${id}"><label for="${id}">${label}</label><input id="${id}" inputmode="${mode}" enterkeyhint="next" value="${esc(val)}"><div class="err">${err}</div></div>`;
  dlg(`<h3>${l ? 'Sửa địa điểm' : 'Thêm địa điểm'}</h3>
    ${fld('ln', 'Tên địa điểm', l ? l.name : '', 'text', 'Nhập tên địa điểm')}
    ${fld('la', 'Vĩ độ', v(l && l.lat, G.lat != null ? G.lat.toFixed(6) : ''), 'decimal', 'Vĩ độ từ -90 đến 90')}
    ${fld('lo', 'Kinh độ', v(l && l.lon, G.lon != null ? G.lon.toFixed(6) : ''), 'decimal', 'Kinh độ từ -180 đến 180')}
    ${fld('lr', 'Bán kính nhận diện (m)', l ? l.radius : 200, 'numeric', 'Nhập số mét lớn hơn 0')}
    <button class="link" id="lcur">${G.lat != null ? 'Dùng vị trí hiện tại' : 'Đang chờ GPS…'}</button>
    <div class="btns"><button class="btn2" id="dc">Hủy</button><button class="btn" id="ds">Lưu</button></div>`, b => {
    const q = s => b.querySelector(s), num = s => parseFloat(q(s).value.replace(',', '.'));
    q('#dc').onclick = closeDlg;
    q('#lcur').onclick = () => { if (G.lat != null) { q('#la').value = G.lat.toFixed(6); q('#lo').value = G.lon.toFixed(6) } };
    q('#ds').onclick = () => {
      const n = q('#ln').value.trim(), la = num('#la'), lo = num('#lo'), r = parseInt(q('#lr').value, 10);
      const bad = { ln: !n, la: !isFinite(la) || Math.abs(la) > 90, lo: !isFinite(lo) || Math.abs(lo) > 180, lr: !(r > 0) };
      Object.keys(bad).forEach(k => q('#f_' + k).classList.toggle('bad', bad[k]));
      if (Object.values(bad).some(Boolean)) return;
      const item = { id: l ? l.id : uid(), name: n, lat: la, lon: lo, radius: r };
      upd({ customLocations: [...S.customLocations.filter(x => x.id !== item.id), item] });
      closeDlg(); showTop();
    };
  });
}

// ----- Thư viện -----
let gFilter = '', gSel = new Set(), gUrls = [];
function freeUrls() { gUrls.forEach(u => URL.revokeObjectURL(u)); gUrls = [] }
function openGallery() {
  gSel = new Set();
  openSheet('Thư viện', renderGallery, { onClose: freeUrls });
}
function renderGallery(el) {
  freeUrls();
  const list = REC.filter(r => !gFilter || r.project === gFilter);
  const sel = gSel.size > 0;
  $('sheetTitle').textContent = sel ? `Đã chọn ${gSel.size}` : 'Thư viện';
  $('sheetTools').innerHTML = list.length ? (sel ? rb('gNone', 'close', 'Bỏ chọn') : '') + rb('gAll', 'check', 'Chọn tất cả') : '';
  if ($('gAll')) $('gAll').onclick = () => { list.forEach(r => gSel.add(r.id)); renderGallery(el) };
  if ($('gNone')) $('gNone').onclick = () => { gSel.clear(); renderGallery(el) };
  const projs = [...new Set([...S.projects, ...REC.map(r => r.project).filter(Boolean)])];
  $('sheetTop').innerHTML = projs.length > 1 ? `<div class="pills fpills"><button class="pill ${!gFilter ? 'on' : ''}" data-f="">Tất cả</button>${projs.map(p => `<button class="pill ${p === gFilter ? 'on' : ''}" data-f="${esc(p)}">${esc(p)}</button>`).join('')}</div>` : '';
  $('sheetTop').querySelectorAll('[data-f]').forEach(x => x.onclick = () => { gFilter = x.dataset.f; gSel.clear(); renderGallery(el) });
  if (!list.length) {
    el.style.padding = '';
    el.innerHTML = emptyBox(gFilter ? `Dự án “${gFilter}” chưa có ảnh` : 'Chưa có ảnh nào', `Ảnh và video bạn chụp bằng ${APP} sẽ hiện ở đây, kèm giờ và vị trí.`);
    $('sheetFoot').innerHTML = ''; return;
  }
  el.style.padding = '0';
  el.innerHTML = `<div class="grid">${list.map(r => {
    const u = r.thumb ? URL.createObjectURL(r.thumb) : ''; if (u) gUrls.push(u);
    return `<button class="cell ${gSel.has(r.id) ? 'sel' : ''}" data-id="${r.id}" style="background-image:url(${u})" aria-label="${r.isVideo ? 'Video' : 'Ảnh'} ${F.date(r.time)} ${F.time(r.time)}">${r.isVideo ? '<span class="pl">▶</span>' : ''}<span class="t">${F.date(r.time)} ${F.time(r.time)}${r.original ? ' • gốc' : ''}</span></button>`;
  }).join('')}</div>${sel ? '' : '<p class="hint" style="text-align:center;margin:-88px 16px 24px">Nhấn giữ một ảnh để chọn nhiều ảnh, rồi chia sẻ hoặc xuất báo cáo</p>'}`;
  el.querySelectorAll('[data-id]').forEach(x => {
    const id = x.dataset.id;
    let held = false, tm = 0;
    const toggle = () => { gSel.has(id) ? gSel.delete(id) : gSel.add(id); renderGallery(el) };
    x.addEventListener('touchstart', () => { held = false; tm = setTimeout(() => { held = true; toggle() }, 450) }, { passive: true });
    ['touchend', 'touchmove', 'touchcancel'].forEach(ev => x.addEventListener(ev, () => clearTimeout(tm), { passive: true }));
    x.oncontextmenu = e => { e.preventDefault(); if (!held) { held = true; toggle() } };
    x.onclick = () => {
      if (held) { held = false; return }
      if (gSel.size) toggle(); else openDetail(REC.find(r => r.id === id));
    };
  });
  if (!sel) { $('sheetFoot').innerHTML = ''; return }
  $('sheetFoot').innerHTML = `<div class="actions"><button id="gSh">Lưu / Chia sẻ</button><button id="gPdf">Báo cáo PDF</button><button id="gCsv">Excel</button><button class="danger" id="gDel">Xóa</button></div>`;
  const chosen = () => REC.filter(r => gSel.has(r.id)).sort((a, b) => a.time - b.time);
  $('gSh').onclick = () => shareFiles(chosen().map(recFile), APP);
  $('gPdf').onclick = () => makePdf(chosen());
  $('gCsv').onclick = () => readyDlg([makeCsv(chosen())], 'Bảng Excel đã sẵn sàng');
  $('gDel').onclick = () => {
    const c = chosen();
    confirmDlg(`Xóa ${c.length} tệp?`, 'Ảnh/video sẽ bị xóa khỏi Thư viện của ứng dụng. Bản đã lưu sang ứng dụng Ảnh vẫn còn.', 'Xóa', async () => {
      for (const r of c) await dbDel(r.id);
      REC = REC.filter(r => !gSel.has(r.id)); gSel.clear(); refreshThumb(); renderGallery(el);
    });
  };
}
function openDetail(r) {
  if (!r) return;
  let url = null;
  openSheet(r.isVideo ? 'Video' : 'Ảnh', el => {
    url = URL.createObjectURL(r.blob);
    const line = (l, v) => v ? `<div class="row"><span class="k">${l}</span><span class="val">${esc(v)}</span></div>` : '';
    el.innerHTML = (r.isVideo ? `<video class="media" src="${url}" controls playsinline></video>` : `<img class="media" src="${url}" alt="">`) +
      group('Thông tin', `<div class="info">
        ${line('Thời gian', `${F.date(r.time)} ${F.timeFull(r.time)} (${F.wd(r.time)})`)}${line('Dự án', r.project)}${line('Địa điểm', r.place)}
        ${line('Địa chỉ', r.address)}${r.lat != null ? line('Tọa độ', F.coords(r.lat, r.lon)) : ''}${r.alt != null ? line('Độ cao', Math.round(r.alt) + ' m') : ''}
        ${line('Thời tiết', r.weather)}${line('Ghi chú', r.note)}</div>`) +
      `<button class="btn" id="dSave" style="width:100%;margin-top:16px;height:52px">Lưu vào Ảnh / Chia sẻ</button>
       <p style="text-align:center"><button class="link danger" id="dDel">Xóa tệp này</button></p>`;
    el.querySelector('#dSave').onclick = () => shareFiles([recFile(r)], APP);
    el.querySelector('#dDel').onclick = () => confirmDlg('Xóa tệp này?', 'Tệp sẽ bị xóa khỏi Thư viện của ứng dụng.', 'Xóa', async () => {
      await dbDel(r.id); REC = REC.filter(x => x.id !== r.id); refreshThumb(); back();
    });
  }, { onClose: () => { if (url) URL.revokeObjectURL(url) } });
}

// ----- Báo cáo -----
function makeCsv(list) {
  const q = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
  const rows = [['STT', 'Loại', 'Ngày', 'Giờ', 'Thứ', 'Vĩ độ', 'Kinh độ', 'Độ cao (m)', 'Địa điểm', 'Địa chỉ', 'Thời tiết', 'Dự án', 'Ghi chú', 'Tệp']];
  list.forEach((r, i) => rows.push([i + 1, r.isVideo ? 'Video' : 'Ảnh', F.date(r.time), F.timeFull(r.time), F.wd(r.time),
    r.lat != null ? r.lat.toFixed(6) : '', r.lon != null ? r.lon.toFixed(6) : '', r.alt != null ? Math.round(r.alt) : '',
    r.place, r.address, r.weather, r.project, r.note, recFile(r).name]));
  return new File(['﻿' + rows.map(r => r.map(q).join(',')).join('\n')], `DanhSach_${F.stamp(Date.now())}.csv`, { type: 'text/csv' });
}
function loadImg(blob) {
  return new Promise((res, rej) => { const u = URL.createObjectURL(blob), im = new Image(); im.onload = () => { res(im); setTimeout(() => URL.revokeObjectURL(u), 1000) }; im.onerror = rej; im.src = u });
}
async function makePdf(list) {
  busy(true, `Đang tạo báo cáo PDF (${list.length} ảnh)…`);
  try {
    const PW = 1240, PH = 1754, M = 75, pages = [];
    for (let i = 0; i < list.length; i += 2) pages.push(list.slice(i, i + 2));
    const imgs = [];
    for (let pi = 0; pi < pages.length; pi++) {
      const c = document.createElement('canvas'); c.width = PW; c.height = PH;
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, PW, PH); x.fillStyle = '#000';
      let y = M;
      if (pi === 0) {
        x.font = font(34, true); x.fillText('BÁO CÁO HÌNH ẢNH' + (gFilter ? ' – ' + gFilter.toUpperCase() : ''), M, y + 34); y += 54;
        x.font = font(20, false); x.fillText(`Lập ngày: ${F.date(Date.now())} • Số ảnh/video: ${list.length}`, M, y + 20); y += 46;
      }
      const slotH = (PH - M - 30 - y) / 2;
      for (let k = 0; k < pages[pi].length; k++) {
        const r = pages[pi][k], top = y + k * slotH;
        const info = [`Thời gian: ${F.date(r.time)} ${F.timeFull(r.time)} (${F.wd(r.time)})`];
        if (r.project) info.push('Dự án: ' + r.project);
        if (r.place) info.push('Địa điểm: ' + r.place);
        if (r.address) info.push('Địa chỉ: ' + r.address);
        if (r.lat != null) info.push('Tọa độ: ' + F.coords(r.lat, r.lon) + (r.alt != null ? ` • Độ cao: ${Math.round(r.alt)} m` : ''));
        if (r.weather) info.push('Thời tiết: ' + r.weather);
        if (r.note) info.push('Ghi chú: ' + r.note);
        const lines = info.flatMap(t => wrap(x, t, font(20, false), PW - 2 * M - 40));
        const infoH = lines.length * 27 + 16, boxH = slotH - infoH - 16;
        try {
          const im = await loadImg(r.isVideo ? r.thumb : r.blob);
          const s = Math.min((PW - 2 * M) / im.naturalWidth, boxH / im.naturalHeight), dw = im.naturalWidth * s, dh = im.naturalHeight * s;
          x.drawImage(im, (PW - dw) / 2, top, dw, dh);
        } catch (e) { x.font = font(20, false); x.fillText('Không mở được tệp', M, top + 30) }
        let ty = top + boxH + 30;
        x.fillStyle = '#000'; x.font = font(20, true); x.fillText((pi * 2 + k + 1) + '.', M, ty);
        x.font = font(20, false); lines.forEach(l => { x.fillText(l, M + 40, ty); ty += 27 });
      }
      x.fillStyle = '#888'; x.font = font(16, false); x.fillText(`Trang ${pi + 1}/${pages.length} — ${APP} ${VER}`, M, PH - M + 30);
      imgs.push(c.toDataURL('image/jpeg', 0.85));
    }
    if (window.jspdf && window.jspdf.jsPDF) {
      const pdf = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4', compress: true });
      imgs.forEach((d, i) => { if (i) pdf.addPage(); pdf.addImage(d, 'JPEG', 0, 0, 210, 297) });
      const file = new File([pdf.output('blob')], `BaoCao_${F.stamp(Date.now())}.pdf`, { type: 'application/pdf' });
      busy(false); readyDlg([file], 'Báo cáo đã sẵn sàng');
    } else {
      const files = [];
      for (let i = 0; i < imgs.length; i++) files.push(new File([await dataURLToBlob(imgs[i])], `BaoCao_trang${i + 1}.jpg`, { type: 'image/jpeg' }));
      busy(false);
      readyDlg(files, 'Báo cáo đã sẵn sàng', 'Máy đang không có mạng nên báo cáo được xuất thành ảnh JPG, mỗi trang một ảnh.');
    }
  } catch (e) { console.error(e); busy(false); toast('Chưa tạo được báo cáo. Hãy thử chọn ít ảnh hơn.') }
}
function readyDlg(files, title, note) {
  dlg(`<h3>${esc(title)}</h3><p class="hint">${files.map(f => esc(f.name)).join('<br>')}</p>${note ? `<p class="hint">${esc(note)}</p>` : ''}<p class="hint">Bấm “Lưu / Gửi” để lưu vào ứng dụng Tệp hoặc gửi qua Zalo, Mail…</p>
    <div class="btns"><button class="btn2" id="dc">Đóng</button><button class="btn" id="dk">Lưu / Gửi</button></div>`, b => {
    b.querySelector('#dc').onclick = closeDlg;
    b.querySelector('#dk').onclick = () => { shareFiles(files, title); closeDlg() };
  });
}

// ================= Khởi động =================
let started = false;
async function start() {
  if (started) return;
  try { actx = new (window.AudioContext || window.webkitAudioContext)() } catch (e) { }
  $('startHint').textContent = 'Đang mở camera…';
  try {
    await startCamera();
  } catch (e) {
    console.error(e);
    $('startHint').innerHTML = 'Chưa mở được camera. Vào <b>Cài đặt › Safari › Camera</b>, chọn <b>Cho phép</b>, rồi mở lại ứng dụng.';
    return;
  }
  started = true;
  $('start').style.display = 'none';
  layoutView(); renderZooms(); refreshUI();
  startGeo(); syncTime(); setInterval(syncTime, 10 * 60000);
  try { if (navigator.wakeLock) await navigator.wakeLock.request('screen') } catch (e) { }
  requestAnimationFrame(loop);
  setInterval(refreshChips, 2000);
}
$('bStart').onclick = start;
document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState === 'visible' && started) {
    if (!track || track.readyState === 'ended') startCamera().catch(() => { });
    try { if (navigator.wakeLock) await navigator.wakeLock.request('screen') } catch (e) { }
  }
});
(async () => {
  const standalone = window.navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  if (!standalone && /iPhone|iPad|iPod/.test(navigator.userAgent)) {
    $('startHint').innerHTML = 'Để dùng như ứng dụng: bấm nút <b>Chia sẻ</b> của Safari, chọn <b>Thêm vào MH chính</b>.';
  }
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    $('startHint').textContent = 'Trình duyệt này không mở được camera. Hãy mở bằng Safari trên iPhone (iOS 15 trở lên).';
    $('bStart').disabled = true;
  }
  try { await openDB(); await loadRecords() } catch (e) { toast('Không mở được Thư viện của ứng dụng.') }
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { });
})();
}
