'use strict';

// API calls hit our Vercel proxy - key never in browser
// POST /api/generate     -> Axilon (rate limited: 5/day per IP)
// GET  /api/inbox?email= -> Axilon inbox
// GET  /api/limit        -> check remaining uses

let currentEmail  = null;
let autoTimer     = null;
let expiryTimer   = null;
let expiryMax     = 600;
let expirySecs    = 600;
let seenIds       = new Set();
let totalReceived = 0;

document.addEventListener('DOMContentLoaded', () => {
  initLoader();
  initTheme();
  initCursor();
  initNoise();
  initClock();
  initNavbar();
  initSmoothScroll();
  initReveal();
  initParticles();
  initTerminal();
  initModals();
  initFooterYear();
  checkLimitThenGenerate();
});

// ================================================================
//  RATE LIMIT CHECK + UI
// ================================================================

async function checkLimitThenGenerate() {
  try {
    const res  = await fetch('/api/limit');
    const data = await res.json();
    updateLimitUI(data);
    if (data.blocked) {
      showRateLimitWall(data.resetIn);
      return;
    }
  } catch (_) {
    // KV unavailable - proceed anyway
  }
  generateEmail();
}

function updateLimitUI(data) {
  const el = document.getElementById('limit-counter');
  if (!el) return;
  const { remaining, limit, blocked, resetIn } = data;
  if (blocked) {
    el.innerHTML = '<span class="limit-blocked">0 / ' + limit + ' used &mdash; resets in ' + resetIn + '</span>';
  } else {
    const pct   = (remaining / limit) * 100;
    const color = remaining > 2 ? 'var(--c-teal)' : remaining > 0 ? 'var(--c-amber)' : 'var(--c-red)';
    el.innerHTML =
      '<span class="limit-label">Emails today</span>' +
      '<span class="limit-track"><span class="limit-fill" style="width:' + pct + '%;background:' + color + '"></span></span>' +
      '<span class="limit-num" style="color:' + color + '">' + remaining + ' / ' + limit + '</span>';
  }
}

function showRateLimitWall(resetIn) {
  const addrEl = document.getElementById('email-addr');
  const statusLbl = document.getElementById('status-label');
  const statusDot = document.getElementById('status-dot');

  if (addrEl)    { addrEl.className = 'ead-value'; addrEl.textContent = 'limit reached'; addrEl.style.color = 'var(--c-red)'; }
  if (statusLbl) { statusLbl.textContent = 'blocked'; statusLbl.style.color = 'var(--c-red)'; }
  if (statusDot) statusDot.className = 'avail-dot offline';

  // Disable generate buttons
  ['hero-gen-btn'].forEach(id => {
    const btn = document.getElementById(id);
    if (btn) { btn.disabled = true; btn.style.opacity = '.4'; btn.style.pointerEvents = 'none'; }
  });
  document.querySelectorAll('.eact-btn').forEach(btn => {
    if (btn.getAttribute('onclick') === 'generateEmail()') {
      btn.disabled = true; btn.style.opacity = '.4'; btn.style.pointerEvents = 'none';
    }
  });

  // Show wall in inbox
  const list = document.getElementById('inbox-list');
  if (list) {
    list.innerHTML = '';
    const wall = document.createElement('div');
    wall.className = 'inbox-empty';
    wall.innerHTML =
      '<svg width="52" height="52" viewBox="0 0 52 52" fill="none">' +
        '<circle cx="26" cy="26" r="22" stroke="var(--c-red)" stroke-width="1.5" opacity=".4"/>' +
        '<path d="M20 20l12 12M32 20L20 32" stroke="var(--c-red)" stroke-width="1.5" stroke-linecap="round"/>' +
      '</svg>' +
      '<p class="inbox-empty-title" style="color:var(--c-red)">Daily limit reached</p>' +
      '<p class="inbox-empty-sub">You\'ve used all 5 free emails for today.<br>' +
      'Come back in <strong style="color:var(--c-text)">' + (resetIn || 'a few hours') + '</strong>.</p>';
    list.appendChild(wall);
  }

  // Update expiry timer to show blocked
  const fill = document.getElementById('timer-fill');
  const val  = document.getElementById('timer-val');
  if (fill) { fill.style.width = '0%'; fill.style.background = 'var(--c-red)'; }
  if (val)  { val.textContent = 'blocked'; val.style.color = 'var(--c-red)'; }

  showToast('Daily limit reached — resets in ' + (resetIn || 'a few hours'), true);
  clearInterval(autoTimer);
  clearInterval(expiryTimer);
}

// ================================================================
//  LOADER
// ================================================================
function initLoader() {
  const loader = document.getElementById('loader');
  const bar    = document.getElementById('ldr-bar');
  const status = document.getElementById('ldr-status');
  if (!loader) return;

  const STEPS = [
    { pct: 15,  msg: 'booting system'     },
    { pct: 35,  msg: 'loading assets'     },
    { pct: 55,  msg: 'connecting to api'  },
    { pct: 75,  msg: 'checking limits'    },
    { pct: 95,  msg: 'generating address' },
    { pct: 100, msg: 'ready'              },
  ];

  let step = 0;
  const tick = () => {
    if (step >= STEPS.length) { setTimeout(() => loader.classList.add('out'), 260); return; }
    const { pct, msg } = STEPS[step++];
    if (bar)    bar.style.width    = pct + '%';
    if (status) status.textContent = msg;
    setTimeout(tick, step < STEPS.length ? 220 : 400);
  };
  setTimeout(tick, 200);
  window.addEventListener('load', () => setTimeout(() => loader.classList.add('out'), 600));
}

// ================================================================
//  THEME
// ================================================================
function initTheme() {
  const btn  = document.getElementById('theme-btn');
  const root = document.documentElement;
  const stored = localStorage.getItem('co3er-theme');
  const system = window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  root.dataset.theme = stored || system;
  btn && btn.addEventListener('click', () => {
    const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
    root.dataset.theme = next;
    localStorage.setItem('co3er-theme', next);
    window.dispatchEvent(new CustomEvent('co3er:theme', { detail: next }));
  });
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', e => {
    if (!localStorage.getItem('co3er-theme')) root.dataset.theme = e.matches ? 'dark' : 'light';
  });
}

// ================================================================
//  CURSOR
// ================================================================
function initCursor() {
  if (window.matchMedia('(hover: none)').matches) return;
  const dot   = document.getElementById('cur-dot');
  const trail = document.getElementById('cur-trail');
  if (!dot || !trail) return;

  const TRAIL_LEN = 8;
  const points    = [];
  for (let i = 0; i < TRAIL_LEN; i++) {
    const pt = document.createElement('div');
    pt.className = 'trail-pt';
    pt.style.cssText = 'transform:scale(' + (1 - i * 0.09) + ');opacity:0;';
    trail.appendChild(pt);
    points.push({ x: -100, y: -100, el: pt });
  }

  let mx = -100, my = -100, rafId = null;
  const lerpFactors = points.map((_, i) => 0.22 - i * 0.018);
  const lerp = (a, b, t) => a + (b - a) * t;

  function animateTrail() {
    points[0].x = lerp(points[0].x, mx, lerpFactors[0]);
    points[0].y = lerp(points[0].y, my, lerpFactors[0]);
    for (let i = 1; i < points.length; i++) {
      points[i].x = lerp(points[i].x, points[i-1].x, lerpFactors[i]);
      points[i].y = lerp(points[i].y, points[i-1].y, lerpFactors[i]);
    }
    points.forEach((p, i) => {
      p.el.style.left    = p.x + 'px';
      p.el.style.top     = p.y + 'px';
      p.el.style.opacity = String((1 - i / TRAIL_LEN) * 0.55);
    });
    rafId = requestAnimationFrame(animateTrail);
  }

  document.addEventListener('mousemove', e => {
    mx = e.clientX; my = e.clientY;
    dot.style.left = mx + 'px'; dot.style.top = my + 'px';
    if (!rafId) animateTrail();
  });
  document.addEventListener('mouseleave', () => {
    cancelAnimationFrame(rafId); rafId = null;
    points.forEach(p => { p.el.style.opacity = '0'; });
  });

  document.querySelectorAll('a,button,input,textarea,select,.feat-card,.email-item,.faq-q,.step').forEach(el => {
    el.addEventListener('mouseenter', () => dot.classList.add('big'));
    el.addEventListener('mouseleave', () => dot.classList.remove('big'));
  });
}

// ================================================================
//  NOISE
// ================================================================
function initNoise() {
  const canvas = document.getElementById('c-noise');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  let W, H, rafId;

  function resize() {
    W = canvas.width  = Math.ceil(window.innerWidth  / 2);
    H = canvas.height = Math.ceil(window.innerHeight / 2);
    canvas.style.width  = window.innerWidth  + 'px';
    canvas.style.height = window.innerHeight + 'px';
  }
  function draw() {
    const d = ctx.createImageData(W, H);
    const b = d.data;
    for (let i = 0; i < b.length; i += 4) {
      const v = Math.random() * 255 | 0;
      b[i] = b[i+1] = b[i+2] = v; b[i+3] = 22;
    }
    ctx.putImageData(d, 0, 0);
    rafId = requestAnimationFrame(draw);
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { cancelAnimationFrame(rafId); rafId = null; }
    else if (!rafId) draw();
  });
  window.addEventListener('resize', resize, { passive: true });
  resize(); draw();
}

// ================================================================
//  CLOCK
// ================================================================
function initClock() {
  const el = document.getElementById('clk-time');
  if (!el) return;
  const tick = () => {
    const now = new Date(), pad = n => String(n).padStart(2,'0');
    el.textContent = pad(now.getHours()) + ':' + pad(now.getMinutes()) + ':' + pad(now.getSeconds());
  };
  tick(); setInterval(tick, 1000);
}

// ================================================================
//  NAVBAR
// ================================================================
function initNavbar() {
  const navbar = document.getElementById('navbar');
  const ham    = document.getElementById('nav-ham');
  const drawer = document.getElementById('nav-drawer');
  const links  = document.getElementById('nav-links');
  if (!navbar) return;

  const onScroll = () => navbar.classList.toggle('scrolled', window.scrollY > 50);
  window.addEventListener('scroll', onScroll, { passive: true }); onScroll();

  ham && ham.addEventListener('click', () => {
    const open = drawer.classList.toggle('open');
    ham.classList.toggle('open', open);
    ham.setAttribute('aria-expanded', String(open));
    drawer.setAttribute('aria-hidden', String(!open));
    document.body.style.overflow = open ? 'hidden' : '';
  });
  drawer && drawer.querySelectorAll('.drawer-a').forEach(a => {
    a.addEventListener('click', () => {
      drawer.classList.remove('open'); ham && ham.classList.remove('open');
      ham && ham.setAttribute('aria-expanded','false');
      drawer.setAttribute('aria-hidden','true');
      document.body.style.overflow = '';
    });
  });
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    drawer && drawer.classList.remove('open');
    ham && ham.classList.remove('open');
    ham && ham.setAttribute('aria-expanded','false');
    drawer && drawer.setAttribute('aria-hidden','true');
    document.body.style.overflow = '';
    closeAllModals();
  });

  const sections = document.querySelectorAll('section[id]');
  const linkMap  = {};
  links && links.querySelectorAll('.nav-a[href^="#"]').forEach(l => {
    linkMap[l.getAttribute('href').slice(1)] = l;
  });
  const sectionObs = new IntersectionObserver(entries => {
    entries.forEach(e => {
      if (!e.isIntersecting) return;
      Object.values(linkMap).forEach(l => l.classList.remove('act'));
      if (linkMap[e.target.id]) linkMap[e.target.id].classList.add('act');
    });
  }, { rootMargin: '-38% 0px -38% 0px', threshold: 0 });
  sections.forEach(s => sectionObs.observe(s));
}

// ================================================================
//  SMOOTH SCROLL
// ================================================================
function initSmoothScroll() {
  document.querySelectorAll('a[href^="#"]').forEach(a => {
    a.addEventListener('click', e => {
      const id = a.getAttribute('href');
      const target = document.querySelector(id);
      if (!target || id === '#') return;
      e.preventDefault();
      const navH = (document.getElementById('navbar') || { offsetHeight: 74 }).offsetHeight;
      window.scrollTo({ top: target.getBoundingClientRect().top + window.scrollY - navH, behavior: 'smooth' });
      history.pushState(null, '', id);
    });
  });
}

// ================================================================
//  REVEAL
// ================================================================
function initReveal() { observeReveal(document.querySelectorAll('[data-r]'), true); }

function observeReveal(els, stagger) {
  if (!els.length) return;
  if (stagger) {
    const parents = new Map();
    els.forEach(el => {
      const p = el.parentElement;
      if (!parents.has(p)) parents.set(p, []);
      parents.get(p).push(el);
    });
    parents.forEach(children => children.forEach((el, i) => { el.style.transitionDelay = (i * 80) + 'ms'; }));
  }
  const obs = new IntersectionObserver(entries => {
    entries.forEach(e => { if (!e.isIntersecting) return; e.target.classList.add('vis'); obs.unobserve(e.target); });
  }, { threshold: 0.10 });
  els.forEach(el => obs.observe(el));
}

// ================================================================
//  PARTICLES
// ================================================================
function initParticles() {
  const canvas = document.getElementById('c-hero');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  let W, H, pts = [], rafId = null;
  const PC = 80, CD = 100, MOUSE = { x: -999, y: -999 };

  const getAccent = () => getComputedStyle(document.documentElement).getPropertyValue('--c-teal').trim() || '#14dca0';
  const resize = () => { W = canvas.width = canvas.offsetWidth; H = canvas.height = canvas.offsetHeight; };

  class Dot {
    constructor(r) { this.init(r); }
    init(r) {
      this.x = Math.random()*W; this.y = r ? Math.random()*H : H+8;
      this.vx = (Math.random()-.5)*.20; this.vy = -(Math.random()*.28+.06);
      this.r = Math.random()*1.3+.3; this.a = 0; this.maxA = Math.random()*.30+.06;
    }
    update() {
      const dx=this.x-MOUSE.x, dy=this.y-MOUSE.y, d=Math.hypot(dx,dy);
      if (d<120) { const f=(120-d)/120*.4; this.vx+=(dx/d)*f; this.vy+=(dy/d)*f; }
      this.vx*=.99; this.vy*=.99; this.x+=this.vx; this.y+=this.vy;
      this.a=Math.min(this.a+.003,this.maxA);
      if (this.y<-12||this.x<-20||this.x>W+20) this.init(false);
    }
    draw(accent) {
      ctx.globalAlpha=this.a; ctx.beginPath(); ctx.arc(this.x,this.y,this.r,0,Math.PI*2);
      ctx.fillStyle=accent; ctx.fill();
    }
  }

  function frame() {
    ctx.clearRect(0,0,W,H); ctx.globalAlpha=1;
    const accent = getAccent();
    for (let i=0;i<pts.length;i++) for (let j=i+1;j<pts.length;j++) {
      const dx=pts[i].x-pts[j].x, dy=pts[i].y-pts[j].y, d=Math.hypot(dx,dy);
      if (d<CD) {
        ctx.globalAlpha=(1-d/CD)*.055; ctx.strokeStyle=accent; ctx.lineWidth=.7;
        ctx.beginPath(); ctx.moveTo(pts[i].x,pts[i].y); ctx.lineTo(pts[j].x,pts[j].y); ctx.stroke();
      }
    }
    pts.forEach(p => { p.update(); p.draw(accent); });
    rafId = requestAnimationFrame(frame);
  }

  const heroEl = document.getElementById('home');
  if (heroEl) {
    heroEl.addEventListener('mousemove', e => { const r=canvas.getBoundingClientRect(); MOUSE.x=e.clientX-r.left; MOUSE.y=e.clientY-r.top; });
    heroEl.addEventListener('mouseleave', () => { MOUSE.x=MOUSE.y=-999; });
  }
  const visObs = new IntersectionObserver(([e]) => {
    if (e.isIntersecting) { if (!rafId) frame(); } else { cancelAnimationFrame(rafId); rafId=null; }
  });
  if (heroEl) visObs.observe(heroEl);
  window.addEventListener('resize', resize, { passive:true });
  resize(); pts = Array.from({length:PC}, () => new Dot(true)); frame();
}

// ================================================================
//  TERMINAL
// ================================================================
function initTerminal() {
  const body = document.getElementById('term-body');
  if (!body) return;

  const LINES = [
    { type:'cmd',  text:'$ dropmail --init' },
    { type:'ok',   text:'Proxy API connected' },
    { type:'ok',   text:'Auth: server-side only (hidden)' },
    { type:'cmd',  text:'$ GET /api/limit' },
    { type:'out',  text:'{ "remaining": 4, "limit": 5 }' },
    { type:'cmd',  text:'$ POST /api/generate' },
    { type:'out',  text:'{ "email": "user@axilon.app",' },
    { type:'out',  text:'  "expires_in": 600 }' },
    { type:'info', text:'Rate limit: 5 emails / 24h / IP' },
    { type:'ok',   text:'API key: hidden in env vars' },
    { type:'cmd',  text:'$ GET /api/inbox?email=...' },
    { type:'out',  text:'{ "emails": [] }' },
    { type:'ok',   text:'Auto-refresh: 8s intervals' },
    { type:'cmd',  text:'$ status' },
    { type:'ok',   text:'Secure. Zero trace. Ready.' },
  ];

  const CLASS_MAP = { cmd:'tl-cmd', out:'tl-out', ok:'tl-ok', info:'tl-info', err:'tl-err' };
  let lineIdx=0, charIdx=0, started=false;

  function typeNextChar() {
    if (lineIdx>=LINES.length) {
      setTimeout(()=>{ body.innerHTML=''; lineIdx=charIdx=0; typeNextChar(); }, 4000); return;
    }
    const {type, text}=LINES[lineIdx];
    let lineEl=body.querySelector('.term-line[data-li="'+lineIdx+'"]');
    if (!lineEl) {
      lineEl=document.createElement('span');
      lineEl.className='term-line '+(CLASS_MAP[type]||'');
      lineEl.setAttribute('data-li',lineIdx);
      body.appendChild(lineEl);
    }
    body.querySelectorAll('.term-cursor').forEach(c=>c.remove());
    if (charIdx<text.length) {
      lineEl.textContent+=text[charIdx++];
      const c=document.createElement('span'); c.className='term-cursor'; lineEl.appendChild(c);
      setTimeout(typeNextChar, (type==='cmd'?65:22)+Math.random()*30);
    } else {
      lineEl.textContent=text; lineIdx++; charIdx=0;
      const c=document.createElement('span'); c.className='term-cursor'; body.appendChild(c);
      setTimeout(typeNextChar, type==='cmd'?380:80);
    }
    body.scrollTop=body.scrollHeight;
  }

  const section=document.getElementById('how');
  if (!section) { typeNextChar(); return; }
  new IntersectionObserver(([e])=>{
    if (e.isIntersecting&&!started) { started=true; setTimeout(typeNextChar,500); }
  }, {threshold:.2}).observe(section);
}

// ================================================================
//  MODALS
// ================================================================
function initModals() {
  document.getElementById('msg-close') && document.getElementById('msg-close').addEventListener('click', () => closeModal('msg-overlay'));
  document.getElementById('qr-close')  && document.getElementById('qr-close').addEventListener('click',  () => closeModal('qr-overlay'));
  ['msg-overlay','qr-overlay'].forEach(id => {
    const el = document.getElementById(id);
    el && el.addEventListener('click', e => { if (e.target===el) closeModal(id); });
  });
}
function openModal(id)    { const el=document.getElementById(id); if(el){el.classList.add('open');document.body.style.overflow='hidden';} }
function closeModal(id)   { const el=document.getElementById(id); if(el){el.classList.remove('open');document.body.style.overflow='';} }
function closeAllModals() { ['msg-overlay','qr-overlay'].forEach(closeModal); }

// ================================================================
//  FOOTER YEAR
// ================================================================
function initFooterYear() {
  const el=document.getElementById('ft-year');
  if (el) el.textContent=new Date().getFullYear();
}

// ================================================================
//  AXILON API — via Vercel proxy
// ================================================================

async function generateEmail() {
  const addrEl    = document.getElementById('email-addr');
  const statusLbl = document.getElementById('status-label');
  const statusDot = document.getElementById('status-dot');

  if (addrEl)    { addrEl.className='ead-value loading'; addrEl.textContent='generating...'; addrEl.style.color=''; }
  if (statusLbl) { statusLbl.textContent='generating...'; statusLbl.style.color=''; }
  if (statusDot) statusDot.className='avail-dot offline';

  clearInterval(autoTimer); clearInterval(expiryTimer);
  seenIds.clear(); resetInbox();

  try {
    const res = await fetch('/api/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });

    // Handle rate limit response
    if (res.status === 429) {
      const data = await res.json();
      showRateLimitWall(data.resetIn);
      // Refresh the counter UI
      updateLimitUI({ limit: data.limit, used: data.limit, remaining: 0, blocked: true, resetIn: data.resetIn });
      return;
    }

    if (!res.ok) { const t=await res.text(); throw new Error('HTTP ' + res.status + ': ' + t.slice(0,200)); }

    const data = await res.json();

    currentEmail = data.email || data.address || data.mailbox || (data.data && data.data.email) || null;
    if (!currentEmail) throw new Error('No email in response: ' + JSON.stringify(data));

    if (addrEl)    { addrEl.className='ead-value'; addrEl.textContent=currentEmail; }
    if (statusLbl) statusLbl.textContent='active';
    if (statusDot) statusDot.className='avail-dot';

    const hudEl = document.getElementById('hud-api-status');
    if (hudEl) hudEl.textContent='proxy \u00B7 secure';

    // Update limit counter after successful generation
    try {
      const limitRes = await fetch('/api/limit');
      if (limitRes.ok) updateLimitUI(await limitRes.json());
    } catch (_) {}

    expiryMax = expirySecs = data.expires_in || data.ttl || 600;
    startExpiry();
    startAutoRefresh();
    showToast('New address generated \u2713');

  } catch (err) {
    console.error('[DropMail] generate failed:', err);
    if (addrEl)    { addrEl.className='ead-value'; addrEl.textContent='Error \u2014 check console'; }
    if (statusLbl) { statusLbl.textContent='error'; }
    if (statusDot) statusDot.className='avail-dot offline';
    showToast(err.message.slice(0,80), true);
  }
}

async function fetchInbox() {
  if (!currentEmail) return;
  setRefreshSpinner(true);
  try {
    const res = await fetch('/api/inbox?email=' + encodeURIComponent(currentEmail));
    if (!res.ok) { const t=await res.text(); throw new Error('HTTP ' + res.status + ': ' + t.slice(0,200)); }
    const data = await res.json();
    const emails = data.emails || data.messages || data.data || (Array.isArray(data) ? data : []);
    renderInbox(emails);
  } catch (err) {
    console.error('[DropMail] inbox failed:', err);
    showToast('Refresh failed: ' + err.message.slice(0,60), true);
  } finally {
    setRefreshSpinner(false);
  }
}

function renderInbox(emails) {
  const list  = document.getElementById('inbox-list');
  const badge = document.getElementById('inbox-badge');
  const hudCt = document.getElementById('hud-email-count');
  const stat  = document.getElementById('stat-received');

  if (badge) badge.textContent = emails.length;
  totalReceived = Math.max(totalReceived, emails.length);
  if (hudCt) hudCt.textContent = totalReceived;
  if (stat)  stat.textContent  = totalReceived + '+';

  if (!emails.length) { list.innerHTML=''; list.appendChild(makeEmptyState()); return; }

  const newIds = new Set(emails.map(e => String(e.id||e._id||e.message_id||e.uid||JSON.stringify(e))));
  const unchanged = seenIds.size===newIds.size && Array.from(newIds).every(id=>seenIds.has(id));
  if (unchanged) return;

  const isFirst = seenIds.size===0;
  if (!isFirst && newIds.size>seenIds.size) showToast('\uD83D\uDCEC New email received!');
  seenIds = newIds;

  list.innerHTML='';
  emails.forEach(msg => {
    const from    = msg.from||msg.sender||msg.from_address||msg.from_email||'(unknown)';
    const subject = msg.subject||msg.title||'(no subject)';
    const time    = msg.date||msg.received_at||msg.created_at||msg.timestamp||'';
    const unread  = msg.read===false||msg.seen===false||msg.unread===true;

    const item = document.createElement('div');
    item.className = 'email-item' + (unread?' unread':'');
    item.innerHTML =
      '<span class="ei-from">'+esc(from)+'</span>' +
      '<span class="ei-time">'+fmtTime(time)+'</span>' +
      '<span class="ei-subject">'+esc(subject)+'</span>' +
      (unread ? '<span class="ei-unread-dot"></span>' : '');
    item.addEventListener('click', () => openMessage(msg));
    item.addEventListener('mouseenter', () => { const d=document.getElementById('cur-dot'); if(d) d.classList.add('big'); });
    item.addEventListener('mouseleave',  () => { const d=document.getElementById('cur-dot'); if(d) d.classList.remove('big'); });
    list.appendChild(item);
  });
}

function openMessage(msg) {
  const subjectEl = document.getElementById('msg-subject');
  const metaEl    = document.getElementById('msg-meta');
  const bodyEl    = document.getElementById('msg-body');
  if (subjectEl) subjectEl.textContent = msg.subject||msg.title||'(no subject)';
  if (metaEl) metaEl.innerHTML =
    'From: <span>'+esc(msg.from||msg.sender||'')+'</span><br>' +
    'To: <span>'+esc(msg.to||msg.to_address||currentEmail||'')+'</span><br>' +
    'Date: <span>'+fmtTime(msg.date||msg.received_at||'')+'</span>';
  if (bodyEl) {
    const html = msg.html||msg.body_html||msg.html_body||msg.htmlBody;
    const text = msg.text||msg.body||msg.body_text||msg.textBody||msg.content||'';
    if (html) {
      bodyEl.innerHTML='<iframe sandbox="allow-same-origin" id="msg-frame"></iframe>';
      const f=document.getElementById('msg-frame');
      f.contentDocument.open(); f.contentDocument.write(html); f.contentDocument.close();
    } else {
      bodyEl.innerHTML='<pre>'+esc(text||'(empty message)')+'</pre>';
    }
  }
  openModal('msg-overlay');
}

function copyEmail() {
  if (!currentEmail) return showToast('No email yet', true);
  navigator.clipboard.writeText(currentEmail)
    .then(() => showToast('Copied to clipboard \u2713'))
    .catch(() => {
      const ta=document.createElement('textarea'); ta.value=currentEmail;
      document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
      showToast('Copied \u2713');
    });
}

function showQR() {
  if (!currentEmail) return showToast('No email yet', true);
  const img=document.getElementById('qr-img');
  const lbl=document.getElementById('qr-label');
  if (img) img.src='https://api.qrserver.com/v1/create-qr-code/?size=200x200&data='+encodeURIComponent(currentEmail)+'&bgcolor=141418&color=14dca0&margin=10';
  if (lbl) lbl.textContent=currentEmail;
  openModal('qr-overlay');
}

function startExpiry() {
  clearInterval(expiryTimer); updateTimerUI();
  expiryTimer=setInterval(()=>{
    expirySecs--; updateTimerUI();
    if (expirySecs<=0) {
      clearInterval(expiryTimer); clearInterval(autoTimer);
      showToast('Address expired \u2014 regenerating...', true);
      setTimeout(generateEmail, 1500);
    }
  }, 1000);
}

function updateTimerUI() {
  const pct  = Math.max(0,(expirySecs/expiryMax)*100);
  const fill = document.getElementById('timer-fill');
  const val  = document.getElementById('timer-val');
  if (fill) { fill.style.width=pct+'%'; fill.style.background=pct>50?'var(--c-teal)':pct>20?'var(--c-amber)':'var(--c-red)'; }
  if (val)  { const m=Math.floor(expirySecs/60),s=expirySecs%60; val.textContent=m+':'+(s<10?'0':'')+s; val.style.color=pct>20?'var(--c-teal)':'var(--c-red)'; }
}

function startAutoRefresh() { clearInterval(autoTimer); fetchInbox(); autoTimer=setInterval(fetchInbox,8000); }

function setRefreshSpinner(on) {
  const btn=document.getElementById('inbox-refresh-btn');
  if (btn) btn.classList.toggle('spinning',on);
  const ri=document.getElementById('inbox-refresh-icon');
  if (ri) ri.style.animation=on?'spin .8s linear infinite':'';
}

function resetInbox() {
  const list=document.getElementById('inbox-list'), badge=document.getElementById('inbox-badge');
  if (list)  { list.innerHTML=''; list.appendChild(makeEmptyState()); }
  if (badge) badge.textContent='0';
  seenIds.clear();
}

function makeEmptyState() {
  const el=document.createElement('div'); el.className='inbox-empty';
  el.innerHTML=
    '<svg width="52" height="52" viewBox="0 0 52 52" fill="none">' +
      '<rect x="6" y="12" width="40" height="30" rx="5" stroke="var(--c-border2)" stroke-width="1.5"/>' +
      '<path d="M6 18l20 13 20-13" stroke="var(--c-border2)" stroke-width="1.5" stroke-linecap="round"/>' +
    '</svg>' +
    '<p class="inbox-empty-title">Inbox is empty</p>' +
    '<p class="inbox-empty-sub">Emails sent to your address appear here automatically.</p>';
  return el;
}

let _toastTimer=null;
function showToast(msg,isErr) {
  const el=document.getElementById('toast'); if (!el) return;
  clearTimeout(_toastTimer); el.classList.remove('show','is-err'); void el.offsetWidth;
  el.textContent=msg; if (isErr) el.classList.add('is-err');
  requestAnimationFrame(()=>requestAnimationFrame(()=>el.classList.add('show')));
  _toastTimer=setTimeout(()=>el.classList.remove('show'),4000);
}

function esc(v) {
  return String(v==null?'':v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
}

function fmtTime(raw) {
  if (!raw) return '';
  try {
    const d=new Date(typeof raw==='number'?raw*1000:raw);
    if (isNaN(d)) return String(raw);
    const diff=Date.now()-d;
    if (diff<60000)    return 'just now';
    if (diff<3600000)  return Math.floor(diff/60000)+'m ago';
    if (diff<86400000) return Math.floor(diff/3600000)+'h ago';
    return d.toLocaleDateString();
  } catch(_) { return String(raw); }
}
