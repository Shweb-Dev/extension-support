/* Shweb Dev extension site. Self-hosted, no dependencies, no analytics, no network requests. */
(() => {
  'use strict';
  const doc = document.documentElement;
  doc.classList.add('js');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  const ready = (fn) => (document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', fn, { once: true }) : fn());

  /* ---------- WebGL shader backdrop ---------- */
  function initShader() {
    const canvas = $('#shader');
    if (!canvas) return;
    const gl = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power', premultipliedAlpha: false });
    if (!gl) return;

    const vert = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
    const frag = `precision mediump float;
uniform vec2 u_res;uniform float u_time;uniform vec2 u_mouse;uniform float u_scroll;uniform float u_energy;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453123);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);vec2 u=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1.,0.)),u.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),u.x),u.y);}
float fbm(vec2 p){float v=0.,a=.5;mat2 m=mat2(1.6,1.2,-1.2,1.6);for(int i=0;i<5;i++){v+=a*noise(p);p=m*p;a*=.5;}return v;}
void main(){
 vec2 p=(gl_FragCoord.xy-.5*u_res)/u_res.y;
 float t=u_time*.055;
 vec2 m=(u_mouse-.5)*vec2(u_res.x/u_res.y,1.);
 p+=vec2(0.,u_scroll*.35);
 vec2 q=vec2(fbm(p*1.5+vec2(t,-t*.6)),fbm(p*1.5+vec2(3.1,-t)));
 vec2 r=vec2(fbm(p*1.3+2.2*q+vec2(1.7,9.2)+t*1.4),fbm(p*1.3+2.2*q+vec2(8.3,2.8)-t*.9));
 float f=fbm(p*1.1+2.6*r+m*.15);
 vec3 deep=vec3(.07,.015,.17);
 vec3 vio=vec3(.50,.31,.95);
 vec3 lil=vec3(.80,.62,1.);
 vec3 mag=vec3(.78,.30,.88);
 vec3 col=mix(vec3(0.),deep,smoothstep(.15,.75,f));
 col=mix(col,vio,smoothstep(.5,1.,f*f*1.7+r.x*.25)*.85);
 col=mix(col,mag,pow(clamp(r.y*1.15,0.,1.),5.)*.45);
 col+=lil*pow(clamp(f*1.2,0.,1.),7.)*.55;
 float d=length(p-m*.9);
 col+=vio*exp(-d*d*4.)*.22*u_energy;
 float vig=smoothstep(1.45,.15,length(p*vec2(.75,1.05)));
 col*=vig*(.35+.65*u_energy);
 col+=(hash(gl_FragCoord.xy+fract(u_time)*100.)-.5)*.025;
 gl_FragColor=vec4(max(col,0.),1.);
}`;
    const compile = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
    };
    const vs = compile(gl.VERTEX_SHADER, vert);
    const fs = compile(gl.FRAGMENT_SHADER, frag);
    if (!vs || !fs) return;
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const u = (n) => gl.getUniformLocation(prog, n);
    const uRes = u('u_res'), uTime = u('u_time'), uMouse = u('u_mouse'), uScroll = u('u_scroll'), uEnergy = u('u_energy');

    const scale = 0.5;
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const w = Math.max(1, Math.round(window.innerWidth * dpr * scale));
      const h = Math.max(1, Math.round(window.innerHeight * dpr * scale));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        gl.viewport(0, 0, w, h);
      }
    };
    resize();

    const mouse = { x: 0.5, y: 0.6, tx: 0.5, ty: 0.6 };
    window.addEventListener('pointermove', (e) => {
      mouse.tx = e.clientX / window.innerWidth;
      mouse.ty = 1 - e.clientY / window.innerHeight;
    }, { passive: true });

    let energy = 1;
    const start = performance.now();
    let raf = 0;
    let running = false;
    const draw = (now) => {
      resize();
      mouse.x += (mouse.tx - mouse.x) * 0.04;
      mouse.y += (mouse.ty - mouse.y) * 0.04;
      const sy = window.scrollY / Math.max(1, window.innerHeight);
      const target = clamp(1 - sy * 0.7, 0.35, 1);
      energy += (target - energy) * 0.06;
      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.uniform1f(uTime, reduceMotion.matches ? 12 : (now - start) / 1000);
      gl.uniform2f(uMouse, mouse.x, mouse.y);
      gl.uniform1f(uScroll, sy);
      gl.uniform1f(uEnergy, energy);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    const loop = (now) => {
      draw(now);
      raf = running ? requestAnimationFrame(loop) : 0;
    };
    const play = () => {
      if (reduceMotion.matches) { running = false; draw(performance.now()); return; }
      if (!running) { running = true; raf = requestAnimationFrame(loop); }
    };
    const pause = () => { running = false; cancelAnimationFrame(raf); };
    document.addEventListener('visibilitychange', () => (document.hidden ? pause() : play()));
    reduceMotion.addEventListener?.('change', () => { pause(); play(); });
    window.addEventListener('resize', () => { if (!running) draw(performance.now()); }, { passive: true });
    window.addEventListener('scroll', () => { if (!running) draw(performance.now()); }, { passive: true });
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); pause(); canvas.classList.remove('is-ready'); });
    play();
    draw(performance.now());
    requestAnimationFrame(() => canvas.classList.add('is-ready'));
  }

  /* ---------- Split headline into words ---------- */
  function initSplit() {
    $$('.split').forEach((el) => {
      let i = 0;
      const walk = (node) => {
        Array.from(node.childNodes).forEach((child) => {
          if (child.nodeType === 3) {
            const parts = child.textContent.split(/(\s+)/);
            const frag = document.createDocumentFragment();
            parts.forEach((part) => {
              if (!part) return;
              if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(part)); return; }
              const span = document.createElement('span');
              span.className = 'word';
              span.style.setProperty('--i', i++);
              span.textContent = part;
              frag.appendChild(span);
            });
            child.replaceWith(frag);
          } else if (child.nodeType === 1) {
            if (child.classList.contains('grad')) {
              child.classList.add('word');
              child.style.setProperty('--i', i++);
            } else walk(child);
          }
        });
      };
      el.setAttribute('aria-label', el.textContent.replace(/\s+/g, ' ').trim());
      walk(el);
      $$('.word', el).forEach((w) => w.setAttribute('aria-hidden', 'true'));
    });
  }

  /* ---------- Scroll reveal ---------- */
  function initReveal() {
    const els = $$('[data-reveal]');
    if (!('IntersectionObserver' in window) || reduceMotion.matches) { els.forEach((e) => e.classList.add('is-in')); return; }
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (en.isIntersecting) { en.target.classList.add('is-in'); io.unobserve(en.target); }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    els.forEach((e) => io.observe(e));
  }

  /* ---------- Header: progress, hide on scroll, mobile menu, scrollspy ---------- */
  function initHeader() {
    const header = $('.site-header');
    const toTop = $('.to-top');
    const backdrop = $('.backdrop');
    let lastY = window.scrollY;
    let ticking = false;
    const onScroll = () => {
      const y = window.scrollY;
      const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const p = clamp(y / max, 0, 1);
      doc.style.setProperty('--p', p.toFixed(4));
      if (header) {
        const menuOpen = $('.site-nav.is-open');
        header.classList.toggle('is-hidden', !menuOpen && y > lastY && y > 320);
      }
      if (toTop) toTop.classList.toggle('is-on', y > window.innerHeight * 0.9);
      if (backdrop) backdrop.style.setProperty('--veil', clamp(y / (window.innerHeight * 1.6), 0, 0.55).toFixed(3));
      lastY = y;
      ticking = false;
    };
    window.addEventListener('scroll', () => {
      if (!ticking) { ticking = true; requestAnimationFrame(onScroll); }
    }, { passive: true });
    onScroll();

    toTop?.addEventListener('click', () => window.scrollTo({ top: 0, behavior: reduceMotion.matches ? 'auto' : 'smooth' }));

    const toggle = $('.nav-toggle');
    const nav = $('.site-nav');
    if (toggle && nav) {
      const set = (open) => {
        toggle.setAttribute('aria-expanded', String(open));
        nav.classList.toggle('is-open', open);
      };
      toggle.addEventListener('click', () => set(toggle.getAttribute('aria-expanded') !== 'true'));
      nav.addEventListener('click', (e) => { if (e.target.closest('a')) set(false); });
      document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && nav.classList.contains('is-open')) { set(false); toggle.focus(); } });
    }

    const links = $$('.site-nav a[href^="#"]');
    const targets = links.map((a) => $(a.getAttribute('href'))).filter(Boolean);
    if (targets.length && 'IntersectionObserver' in window) {
      const spy = new IntersectionObserver((entries) => {
        entries.forEach((en) => {
          if (!en.isIntersecting) return;
          links.forEach((a) => a.toggleAttribute('aria-current', a.getAttribute('href') === '#' + en.target.id));
          links.forEach((a) => { if (a.hasAttribute('aria-current')) a.setAttribute('aria-current', 'true'); });
        });
      }, { rootMargin: '-45% 0px -50% 0px' });
      targets.forEach((t) => spy.observe(t));
    }
  }

  /* ---------- Hero screenshot tilt on scroll ---------- */
  function initTilt() {
    const shot = $('.shot');
    if (!shot) return;
    const update = () => {
      const r = shot.getBoundingClientRect();
      const vh = window.innerHeight;
      const t = clamp((r.top - vh * 0.15) / (vh * 0.7), 0, 1);
      shot.style.setProperty('--tilt', reduceMotion.matches ? '0' : t.toFixed(3));
    };
    let ticking = false;
    window.addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(() => { update(); ticking = false; }); } }, { passive: true });
    window.addEventListener('resize', update, { passive: true });
    update();
  }

  /* ---------- Cursor glow, magnetic buttons, card spotlight and tilt ---------- */
  function initPointerFx() {
    if (!finePointer.matches || reduceMotion.matches) return;
    const glow = document.createElement('div');
    glow.className = 'cursor-glow';
    glow.setAttribute('aria-hidden', 'true');
    document.body.appendChild(glow);
    window.addEventListener('pointermove', (e) => {
      glow.style.setProperty('--cx', e.clientX + 'px');
      glow.style.setProperty('--cy', e.clientY + 'px');
      glow.classList.add('is-on');
    }, { passive: true });
    document.addEventListener('pointerleave', () => glow.classList.remove('is-on'));

    $$('.btn-primary.magnetic').forEach((btn) => {
      btn.addEventListener('pointermove', (e) => {
        const r = btn.getBoundingClientRect();
        btn.style.setProperty('--mx', ((e.clientX - r.left - r.width / 2) * 0.18).toFixed(1) + 'px');
        btn.style.setProperty('--my', ((e.clientY - r.top - r.height / 2) * 0.28).toFixed(1) + 'px');
      });
      btn.addEventListener('pointerleave', () => { btn.style.setProperty('--mx', '0px'); btn.style.setProperty('--my', '0px'); });
    });

    $$('.card').forEach((card) => {
      const tilt = card.hasAttribute('data-tilt');
      card.addEventListener('pointermove', (e) => {
        const r = card.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width;
        const y = (e.clientY - r.top) / r.height;
        card.style.setProperty('--x', (x * 100).toFixed(1) + '%');
        card.style.setProperty('--y', (y * 100).toFixed(1) + '%');
        if (tilt) {
          card.style.setProperty('--rx', ((0.5 - y) * 6).toFixed(2) + 'deg');
          card.style.setProperty('--ry', ((x - 0.5) * 8).toFixed(2) + 'deg');
        }
      });
      card.addEventListener('pointerleave', () => { card.style.setProperty('--rx', '0deg'); card.style.setProperty('--ry', '0deg'); });
    });
  }

  /* ---------- Count-up numbers ---------- */
  function initCounters() {
    const els = $$('[data-count]');
    if (!els.length) return;
    const run = (el) => {
      const end = Number(el.dataset.count);
      if (reduceMotion.matches || !end) { el.textContent = String(end); return; }
      const dur = 1400;
      const t0 = performance.now();
      const tick = (now) => {
        const k = clamp((now - t0) / dur, 0, 1);
        const eased = 1 - Math.pow(1 - k, 4);
        el.textContent = String(Math.round(end * eased));
        if (k < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    };
    if (!('IntersectionObserver' in window)) { els.forEach(run); return; }
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => { if (en.isIntersecting) { run(en.target); io.unobserve(en.target); } });
    }, { threshold: 0.6 });
    els.forEach((e) => { e.textContent = '0'; io.observe(e); });
  }

  /* ---------- How-it-works scrollytelling ---------- */
  function initLayers() {
    const flow = $('.flow');
    const steps = $$('.step');
    const legend = $('.flow-legend');
    const picks = $$('.flow-pick button');
    if (!flow || !steps.length) return;
    // On phones the diagram sits above the steps instead of beside them,
    // so the layer is picked with buttons (or cycles while in view), not by scrolling.
    const narrow = window.matchMedia('(max-width: 880px)');
    const activate = (step) => {
      steps.forEach((s) => s.classList.toggle('is-active', s === step));
      picks.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.step === step.dataset.step)));
      flow.dataset.step = step.dataset.step;
      if (legend && step.dataset.legend) legend.innerHTML = step.dataset.legend;
    };
    const stepFor = (n) => steps.find((s) => s.dataset.step === String(n)) || steps[0];
    activate(steps[0]);

    let timer = 0;
    let picked = false;
    let inView = false;
    const stopCycle = () => { clearInterval(timer); timer = 0; };
    const startCycle = () => {
      if (timer || picked || !inView || !narrow.matches || reduceMotion.matches || document.hidden) return;
      timer = setInterval(() => {
        const next = (Number(flow.dataset.step) % steps.length) + 1;
        activate(stepFor(next));
      }, 3200);
    };
    picks.forEach((b) => b.addEventListener('click', () => {
      picked = true;
      stopCycle();
      activate(stepFor(b.dataset.step));
    }));
    document.addEventListener('visibilitychange', () => { if (document.hidden) stopCycle(); else startCycle(); });
    narrow.addEventListener?.('change', () => { stopCycle(); startCycle(); });
    reduceMotion.addEventListener?.('change', () => { stopCycle(); startCycle(); });

    if (!('IntersectionObserver' in window)) return;
    new IntersectionObserver((entries) => {
      inView = entries[0].isIntersecting;
      if (inView) startCycle(); else stopCycle();
    }, { threshold: 0.5 }).observe(flow);
    const io = new IntersectionObserver((entries) => {
      if (narrow.matches) return;
      entries.forEach((en) => { if (en.isIntersecting) activate(en.target); });
    }, { rootMargin: '-40% 0px -45% 0px' });
    steps.forEach((s) => io.observe(s));
  }

  /* ---------- Timeline line drawn by scroll ---------- */
  function initTimeline() {
    const tl = $('.timeline');
    if (!tl) return;
    const update = () => {
      const r = tl.getBoundingClientRect();
      const vh = window.innerHeight;
      const k = clamp((vh * 0.75 - r.top) / r.height, 0, 1);
      tl.style.setProperty('--tl', reduceMotion.matches ? '1' : k.toFixed(3));
    };
    let ticking = false;
    window.addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(() => { update(); ticking = false; }); } }, { passive: true });
    update();
  }

  /* ---------- Generic tabs (gallery + install) ---------- */
  function initTabs() {
    $$('[role="tablist"]').forEach((list) => {
      const tabs = $$('[role="tab"]', list);
      const select = (tab, focus) => {
        tabs.forEach((t) => {
          const on = t === tab;
          t.setAttribute('aria-selected', String(on));
          t.tabIndex = on ? 0 : -1;
          const panel = t.getAttribute('aria-controls') && document.getElementById(t.getAttribute('aria-controls'));
          if (panel && list.dataset.mode !== 'gallery') panel.hidden = !on;
        });
        if (focus) tab.focus();
        list.dispatchEvent(new CustomEvent('tabchange', { detail: tab }));
      };
      tabs.forEach((t, i) => {
        t.addEventListener('click', () => select(t));
        t.addEventListener('keydown', (e) => {
          const k = e.key;
          let n = null;
          if (k === 'ArrowRight' || k === 'ArrowDown') n = tabs[(i + 1) % tabs.length];
          if (k === 'ArrowLeft' || k === 'ArrowUp') n = tabs[(i - 1 + tabs.length) % tabs.length];
          if (k === 'Home') n = tabs[0];
          if (k === 'End') n = tabs[tabs.length - 1];
          if (n) { e.preventDefault(); select(n, true); }
        });
      });
      list._select = select;
      const initial = tabs.find((t) => t.getAttribute('aria-selected') === 'true') || tabs[0];
      if (initial) select(initial);
    });
  }

  /* ---------- Gallery viewer + lightbox ---------- */
  function initGallery() {
    const list = $('.gallery [role="tablist"]');
    const img = $('#viewer-img');
    const cap = $('#viewer-cap');
    const zoom = $('.viewer .zoom');
    const dialog = $('#lightbox');
    if (!list || !img) return;
    const tabs = $$('[role="tab"]', list);
    let index = 0;
    const show = (tab) => {
      index = tabs.indexOf(tab);
      const src = tab.dataset.src;
      if (img.getAttribute('src') === src) return;
      const swap = () => {
        img.src = src;
        img.alt = tab.dataset.alt;
        img.width = Number(tab.dataset.w);
        img.height = Number(tab.dataset.h);
        cap.textContent = tab.dataset.caption;
        const done = () => img.classList.remove('is-swapping');
        if (img.complete) requestAnimationFrame(done); else img.addEventListener('load', done, { once: true });
      };
      if (reduceMotion.matches) { swap(); return; }
      img.classList.add('is-swapping');
      setTimeout(swap, 220);
    };
    list.addEventListener('tabchange', (e) => show(e.detail));
    // Preload the rest once the gallery comes near.
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver((en) => {
        if (en[0].isIntersecting) { tabs.forEach((t) => { const i = new Image(); i.src = t.dataset.src; }); io.disconnect(); }
      }, { rootMargin: '600px' });
      io.observe(list);
    }
    if (!dialog || typeof dialog.showModal !== 'function') return;
    const lbImg = $('img', dialog);
    const lbCap = $('.lb-caption', dialog);
    const fill = () => {
      const t = tabs[index];
      lbImg.src = t.dataset.src;
      lbImg.alt = t.dataset.alt;
      lbCap.textContent = `${index + 1} of ${tabs.length}: ${t.textContent.trim()}`;
    };
    const step = (d) => { index = (index + d + tabs.length) % tabs.length; fill(); list._select(tabs[index]); };
    zoom?.addEventListener('click', () => { fill(); dialog.showModal(); });
    $('[data-lb="prev"]', dialog)?.addEventListener('click', () => step(-1));
    $('[data-lb="next"]', dialog)?.addEventListener('click', () => step(1));
    $('[data-lb="close"]', dialog)?.addEventListener('click', () => dialog.close());
    dialog.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') step(1);
      if (e.key === 'ArrowLeft') step(-1);
    });
    dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
  }

  /* ---------- Keyboard shortcut demo ---------- */
  function initKeyboard() {
    const kb = $('.keyboard');
    const out = $('.key-readout');
    if (!kb || !out) return;
    const keys = $$('.key', kb);
    const show = (key) => {
      keys.forEach((k) => k.classList.toggle('is-pressed', k === key));
      out.innerHTML = '';
      const kbd = document.createElement('kbd');
      kbd.textContent = key.dataset.label || key.firstChild.textContent.trim();
      const span = document.createElement('span');
      span.textContent = key.dataset.does;
      out.append(kbd, span);
      out.classList.remove('flash');
      void out.offsetWidth;
      out.classList.add('flash');
      clearTimeout(show._t);
      show._t = setTimeout(() => key.classList.remove('is-pressed'), 420);
    };
    keys.forEach((k) => k.addEventListener('click', () => { kb.focus({ preventScroll: true }); show(k); }));
    kb.addEventListener('focus', () => kb.classList.add('is-armed'));
    kb.addEventListener('blur', () => kb.classList.remove('is-armed'));
    kb.addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const name = e.key === ' ' ? 'Space' : e.key.length === 1 ? e.key.toLowerCase() : e.key;
      const key = keys.find((k) => (k.dataset.keys || '').split(',').includes(name));
      if (!key) return;
      e.preventDefault();
      show(key);
    });
  }

  /* ---------- Browser detection for downloads/install ---------- */
  function initBrowserPick() {
    const isFirefox = /firefox\//i.test(navigator.userAgent);
    const which = isFirefox ? 'firefox' : 'chrome';
    $$(`[data-dl="${which}"]`).forEach((el) => el.classList.add('is-suggested'));
    const hero = $('[data-hero-dl]');
    if (hero) {
      const label = $('span', hero);
      hero.href = hero.dataset[which] || hero.href;
      const text = hero.dataset[isFirefox ? 'labelFirefox' : 'labelChrome'];
      if (label && text) label.textContent = text;
    }
    const tab = $(`#tab-${which}`);
    const list = tab?.closest('[role="tablist"]');
    if (tab && list?._select) list._select(tab);
  }

  /* ---------- Copy buttons + toast ---------- */
  function initCopy() {
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.setAttribute('role', 'status');
    toast.setAttribute('aria-live', 'polite');
    document.body.appendChild(toast);
    const say = (msg) => {
      toast.textContent = msg;
      toast.classList.add('is-on');
      clearTimeout(say._t);
      say._t = setTimeout(() => toast.classList.remove('is-on'), 2200);
    };
    $$('[data-copy]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const text = btn.dataset.copy;
        try {
          await navigator.clipboard.writeText(text);
          say(`Copied ${text}`);
        } catch {
          const ta = document.createElement('textarea');
          ta.value = text;
          ta.setAttribute('readonly', '');
          ta.style.position = 'fixed';
          ta.style.opacity = '0';
          document.body.appendChild(ta);
          ta.select();
          try { document.execCommand('copy'); say(`Copied ${text}`); } catch { say('Select the address and copy it'); }
          ta.remove();
        }
      });
    });
  }

  /* ---------- FAQ filter + one-open-at-a-time links ---------- */
  function initFaq() {
    const input = $('#faq-filter');
    const items = $$('.faq details');
    const empty = $('.faq-empty');
    if (!input || !items.length) return;
    input.addEventListener('input', () => {
      const q = input.value.trim().toLowerCase();
      let shown = 0;
      items.forEach((d) => {
        const hit = !q || d.textContent.toLowerCase().includes(q);
        d.hidden = !hit;
        if (hit) shown++;
      });
      if (empty) empty.hidden = shown !== 0;
    });
    if (location.hash) {
      const target = document.getElementById(location.hash.slice(1));
      if (target && target.tagName === 'DETAILS') target.open = true;
    }
  }

  ready(() => {
    initShader();
    initSplit();
    initReveal();
    initHeader();
    initTilt();
    initPointerFx();
    initCounters();
    initLayers();
    initTimeline();
    initTabs();
    initGallery();
    initKeyboard();
    initBrowserPick();
    initCopy();
    initFaq();
  });
})();
