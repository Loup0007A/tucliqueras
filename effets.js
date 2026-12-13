/* ==========================================================================
   Tu Cliqueras Quand Même — moteur d'effets et évents de rareté
   Deux calques <canvas> (derrière et devant la machine), des sprites
   lumineux mis en cache, une secousse « trauma », et un effet par évent.
   ========================================================================== */
window.Effets = function (deps) {
  'use strict';
  const { container, siteTitle, clickBtn, marquee } = deps;
  const TAU = Math.PI * 2;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, k) => a + (b - a) * k;
  const smooth = (a, b, x) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
  const easeOutCubic = (k) => 1 - Math.pow(1 - k, 3);
  const easeOutBack = (k) => { const c = 1.70158; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); };
  function prune(a, keep) { let j = 0; for (let i = 0; i < a.length; i++) if (keep(a[i])) a[j++] = a[i]; a.length = j; }
  const hexToRgb = (h) => { const n = parseInt(h.replace('#', ''), 16); return ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255); };

  // ---------------------------------------------------------------- pointeur
  const ptr = { x: innerWidth / 2, y: innerHeight / 2 };
  addEventListener('pointermove', (e) => { ptr.x = e.clientX; ptr.y = e.clientY; }, { passive: true });

  // ---------------------------------------------------------------- moteur
  const FX = (function () {
    function mk(id, z) {
      const c = document.createElement('canvas');
      c.id = id; c.className = 'fx-canvas'; c.setAttribute('aria-hidden', 'true'); c.style.zIndex = z;
      document.body.appendChild(c);
      return { c, ctx: c.getContext('2d'), sys: new Set() };
    }
    const layers = { back: mk('fxBack', 0), front: mk('fxFront', 300) };
    let W = 0, H = 0, dpr = 1;
    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 1.5); W = innerWidth; H = innerHeight;
      for (const k in layers) {
        const L = layers[k];
        L.c.width = Math.round(W * dpr); L.c.height = Math.round(H * dpr);
        L.c.style.width = W + 'px'; L.c.style.height = H + 'px';
        L.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    }
    resize(); addEventListener('resize', resize);
    let raf = null, last = 0;
    function loop(now) {
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000)); last = now;
      let any = false;
      for (const k in layers) {
        const L = layers[k], ctx = L.ctx;
        ctx.clearRect(0, 0, W, H);
        for (const s of L.sys) {
          if (s.dying) { s.fade -= dt / (s.fadeTime || 0.8); if (s.fade <= 0) { L.sys.delete(s); if (s.onEnd) s.onEnd(); continue; } }
          s.t += dt;
          let alive = true;
          try { alive = s.update ? s.update(dt, s.t) : true; } catch (e) { alive = false; if (window.__fxDebug) console.error(e); }
          if (alive === false) { L.sys.delete(s); if (s.onEnd) s.onEnd(); continue; }
          if (s.draw) { ctx.save(); try { s.draw(ctx, Math.max(0, s.fade), s.t); } catch (e) { if (window.__fxDebug) console.error(e); } ctx.restore(); }
        }
        if (L.sys.size) any = true;
      }
      raf = any ? requestAnimationFrame(loop) : null;
    }
    return {
      add(s, layer) { s.t = 0; s.fade = 1; s.dying = false; layers[layer || 'front'].sys.add(s); if (!raf) { last = performance.now(); raf = requestAnimationFrame(loop); } return s; },
      kill(s) { if (s) s.dying = true; },
      get W() { return W; }, get H() { return H; },
      scale() { return clamp((W * H) / (1440 * 900), 0.45, 1); },
      raise(on) { layers.front.c.style.zIndex = on ? 760 : 300; }
    };
  })();

  // ---------------------------------------------------------------- sprites
  const spriteCache = {};
  function glowSprite(rgb) {
    if (spriteCache[rgb]) return spriteCache[rgb];
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(' + rgb + ',1)'); gr.addColorStop(0.22, 'rgba(' + rgb + ',0.65)'); gr.addColorStop(0.55, 'rgba(' + rgb + ',0.18)'); gr.addColorStop(1, 'rgba(' + rgb + ',0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return (spriteCache[rgb] = c);
  }
  function drawGlow(ctx, rgb, x, y, r, a) { if (a <= 0 || r <= 0) return; ctx.globalAlpha = Math.min(1, a); ctx.drawImage(glowSprite(rgb), x - r, y - r, r * 2, r * 2); }

  // ---------------------------------------------------------------- secousse
  const Shake = (function () {
    let trauma = 0, sys = null;
    return {
      add(a) {
        if (deps.motionReduced()) return;
        trauma = Math.min(1, trauma + a);
        if (sys) return;
        sys = FX.add({
          update(dt, t) {
            trauma = Math.max(0, trauma - dt * 1.3);
            const s = trauma * trauma;
            container.style.transform = 'translate(' + (Math.sin(t * 61) * 20 * s).toFixed(1) + 'px,' + (Math.cos(t * 47) * 14 * s).toFixed(1) + 'px) rotate(' + (Math.sin(t * 37) * 1.3 * s).toFixed(2) + 'deg)';
            if (trauma <= 0) return false;
          },
          onEnd() { container.style.transform = ''; sys = null; }
        });
      }
    };
  })();

  function resetContainer() {
    ['filter', 'rotate', 'translate', 'scale'].forEach((p) => { container.style[p] = ''; });
  }

  // ---------------------------------------------------------------- outils
  function burstAt(x, y, o) {
    o = o || {};
    const parts = [], n = o.n || 24, rgbs = o.rgbs || [o.rgb || '255,210,120'];
    for (let i = 0; i < n; i++) {
      const a = rnd(0, TAU), v = rnd(0.35, 1) * (o.speed || 320);
      parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - (o.lift || 0), life: rnd(0.5, 1) * (o.life || 0.8), max: o.life || 0.8, rgb: pick(rgbs), s: rnd(0.6, 1) * (o.size || 5) });
    }
    return FX.add({
      update(dt) {
        for (const p of parts) { p.vx *= Math.exp(-2 * dt); p.vy = p.vy * Math.exp(-2 * dt) + (o.gravity || 0) * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; }
        prune(parts, (p) => p.life > 0);
        if (!parts.length) return false;
      },
      draw(ctx, f) { ctx.globalCompositeOperation = 'lighter'; for (const p of parts) { const k = p.life / p.max; drawGlow(ctx, p.rgb, p.x, p.y, p.s * (1 + k) * 2, f * k); drawGlow(ctx, '255,255,255', p.x, p.y, p.s * 0.8, f * k); } }
    });
  }

  const CONFETTI = ['#ff4651', '#f1bf4f', '#3fc27a', '#fff3c4', '#9b6bff', '#38bdf8', '#ff8a3d'];
  function makeConfetti(list, x, y, ang, n, spread, speed, pal) {
    for (let i = 0; i < n; i++) {
      const a = ang + rnd(-spread, spread), v = rnd(0.45, 1) * speed;
      list.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, w: rnd(6, 11), h: rnd(9, 16), rot: rnd(0, TAU), vr: rnd(-9, 9), tilt: rnd(0, TAU), vt: rnd(5, 13), col: pick(pal || CONFETTI), life: rnd(3, 5.5), round: Math.random() < 0.14 });
    }
  }
  function stepConfetti(list, dt) {
    for (const p of list) {
      p.vx *= Math.exp(-1.5 * dt); p.vy = p.vy * Math.exp(-1.5 * dt) + 620 * dt;
      p.tilt += p.vt * dt; p.rot += p.vr * dt;
      p.x += p.vx * dt + Math.sin(p.tilt) * 26 * dt; p.y += p.vy * dt; p.life -= dt;
    }
    prune(list, (p) => p.life > 0 && p.y < FX.H + 40);
  }
  function drawConfetti(ctx, list, f) {
    for (const p of list) {
      ctx.globalAlpha = f * Math.min(1, p.life);
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.scale(1, Math.cos(p.tilt));
      ctx.fillStyle = p.col;
      if (p.round) { ctx.beginPath(); ctx.arc(0, 0, p.w * 0.5, 0, TAU); ctx.fill(); }
      else { ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * 0.3); }
      ctx.restore();
    }
  }
  function confettiBlast(pal) {
    const list = [], W = FX.W, H = FX.H, n = Math.round(110 * FX.scale() + 30);
    makeConfetti(list, -10, H + 10, -Math.PI / 3, n, 0.35, H * 1.55, pal);
    makeConfetti(list, W + 10, H + 10, -Math.PI * 2 / 3, n, 0.35, H * 1.55, pal);
    return FX.add({ update(dt) { stepConfetti(list, dt); if (!list.length) return false; }, draw(ctx, f) { drawConfetti(ctx, list, f); } });
  }

  function fireworksShow(dur, palette) {
    const rockets = [], parts = []; let next = 0;
    palette = palette || ['255,90,100', '241,191,79', '63,194,122', '120,200,255', '200,140,255'];
    return FX.add({
      update(dt, t) {
        const W = FX.W, H = FX.H;
        if (t < dur && !this.dying) {
          next -= dt;
          if (next <= 0) { next = rnd(0.22, 0.55); rockets.push({ x: rnd(0.12, 0.88) * W, y: H + 10, vx: rnd(-50, 50), vy: -rnd(H * 0.95, H * 1.25), ty: rnd(0.12, 0.42) * H, rgb: pick(palette) }); }
        }
        for (const r of rockets) {
          r.vy += 520 * dt; r.x += r.vx * dt; r.y += r.vy * dt;
          parts.push({ x: r.x, y: r.y, vx: rnd(-15, 15), vy: rnd(20, 50), life: 0.45, max: 0.45, rgb: '255,220,170', s: 2.4, g: 0 });
          if (r.y <= r.ty || r.vy > -80) {
            r.dead = true;
            const n = Math.round(rnd(55, 85) * FX.scale() + 25), ring = Math.random() < 0.3, alt = pick(palette);
            for (let i = 0; i < n; i++) {
              const a = ring ? (i / n) * TAU : rnd(0, TAU), v = ring ? 280 : rnd(50, 330);
              parts.push({ x: r.x, y: r.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rnd(1, 1.8), max: 1.8, rgb: Math.random() < 0.25 ? alt : r.rgb, s: rnd(2.4, 3.8), g: 1, crackle: Math.random() < 0.18 });
            }
            parts.push({ x: r.x, y: r.y, vx: 0, vy: 0, life: 0.25, max: 0.25, rgb: '255,255,255', s: 40, g: 0 });
          }
        }
        prune(rockets, (r) => !r.dead);
        for (const p of parts) {
          p.px = p.x; p.py = p.y;
          p.vx *= Math.exp(-1.7 * dt); p.vy = p.vy * Math.exp(-1.7 * dt) + (p.g ? 170 * dt : 0);
          p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt;
        }
        prune(parts, (p) => p.life > 0);
        if (t > dur && !rockets.length && !parts.length) return false;
      },
      draw(ctx, f) {
        ctx.globalCompositeOperation = 'lighter';
        for (const p of parts) {
          const a = f * Math.min(1, (p.life / p.max) * 1.6) * (p.crackle ? (Math.random() < 0.5 ? 1 : 0.15) : 1);
          drawGlow(ctx, p.rgb, p.x, p.y, p.s * 3, a);
          if (p.g) { ctx.globalAlpha = a * 0.7; ctx.strokeStyle = 'rgb(' + p.rgb + ')'; ctx.lineWidth = p.s * 0.55; ctx.beginPath(); ctx.moveTo(p.px, p.py); ctx.lineTo(p.x, p.y); ctx.stroke(); }
        }
      }
    });
  }

  function coinShower(fromEl) {
    const coins = [], W = FX.W, H = FX.H, n = Math.round(70 * FX.scale() + 20);
    let ox = W / 2, oy = H / 2;
    if (fromEl) { const r = fromEl.getBoundingClientRect(); ox = r.left + r.width / 2; oy = r.top + r.height / 2; }
    for (let i = 0; i < n; i++) {
      const fromTop = i % 3 === 0;
      coins.push(fromTop
        ? { x: rnd(0, W), y: rnd(-H * 0.6, -20), vx: rnd(-40, 40), vy: rnd(100, 300), r: rnd(10, 17), ph: rnd(0, TAU), vp: rnd(6, 14), life: 3.5 }
        : { x: ox, y: oy, vx: rnd(-420, 420), vy: rnd(-1000, -500), r: rnd(10, 17), ph: rnd(0, TAU), vp: rnd(6, 14), life: 3.5 });
    }
    return FX.add({
      update(dt) {
        for (const c of coins) {
          c.vy += 1500 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.ph += c.vp * dt; c.life -= dt;
          if (c.y > FX.H - c.r) { c.y = FX.H - c.r; c.vy *= -0.45; c.vx *= 0.75; c.vp *= 0.7; }
        }
        prune(coins, (c) => c.life > 0);
        if (!coins.length) return false;
      },
      draw(ctx, f) {
        for (const c of coins) {
          const sx = Math.abs(Math.cos(c.ph)), face = Math.cos(c.ph) > 0;
          ctx.globalAlpha = f * Math.min(1, c.life);
          ctx.save(); ctx.translate(c.x, c.y); ctx.scale(Math.max(0.08, sx), 1);
          ctx.fillStyle = '#7a5518'; ctx.beginPath(); ctx.arc(1.5, 1.5, c.r, 0, TAU); ctx.fill();
          const g = ctx.createRadialGradient(-c.r * 0.35, -c.r * 0.4, 1, 0, 0, c.r);
          g.addColorStop(0, '#fff3c4'); g.addColorStop(0.45, face ? '#f1bf4f' : '#d9a441'); g.addColorStop(1, '#a87a2a');
          ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, c.r, 0, TAU); ctx.fill();
          ctx.strokeStyle = 'rgba(122,85,24,0.8)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(0, 0, c.r * 0.74, 0, TAU); ctx.stroke();
          if (face && sx > 0.35) { ctx.fillStyle = 'rgba(122,85,24,0.85)'; ctx.font = 'bold ' + Math.round(c.r * 1.1) + 'px Bungee, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('€', 0, 1); }
          ctx.restore();
        }
      }
    });
  }

  // ======================================================================
  //  ÉVENTS — chaque fonction lance l'effet et renvoie sa fonction d'arrêt
  // ======================================================================

  // ---------- RARE : Piñata ----------
  function effectPinata() {
    const COLORS = ['#ff4f8b', '#ffd23f', '#3ec7ff', '#ff8a3d', '#7ae582', '#b06bff'];
    const CANDY = ['#ff4f8b', '#ffd23f', '#3ec7ff', '#7ae582', '#ff8a3d', '#ffffff'];
    let theta = 0.35, omega = 0, hits = 0, hitT = 0, alive = true, respawn = 0, drop = -320;
    const candies = [], sparks = [];
    function pos() { const L = Math.min(FX.H * 0.27, 230); return { x: FX.W / 2 + Math.sin(theta) * L, y: -6 + Math.cos(theta) * L + drop, L }; }
    const sys = FX.add({
      update(dt) {
        if (alive) {
          drop = Math.min(0, drop + dt * 1100);
          const L = pos().L;
          omega += (-(1800 / L) * Math.sin(theta) - 0.7 * omega) * dt; theta += omega * dt;
          hitT += dt;
          if (hitT > 0.55 && drop >= 0) {
            hitT = 0; hits++; omega += (Math.random() < 0.5 ? -1 : 1) * rnd(2.4, 3.6); Shake.add(0.12);
            const p = pos(); for (let i = 0; i < 10; i++) { const a = rnd(0, TAU), v = rnd(80, 260); sparks.push({ x: p.x, y: p.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.4 }); }
            if (hits >= 6) {
              alive = false; respawn = 1.7; Shake.add(0.45);
              const n = Math.round(80 * FX.scale() + 20);
              for (let i = 0; i < n; i++) candies.push({ x: p.x, y: p.y, vx: rnd(-520, 520), vy: rnd(-950, -150), rot: rnd(0, TAU), vr: rnd(-10, 10), col: pick(CANDY), kind: Math.random() < 0.6 ? 'wrap' : Math.random() < 0.5 ? 'pop' : 'star', life: rnd(3, 4.2) });
              for (let i = 0; i < 40; i++) { const a = rnd(0, TAU), v = rnd(120, 520); sparks.push({ x: p.x, y: p.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.7 }); }
            }
          }
        } else if (!this.dying) {
          respawn -= dt;
          if (respawn <= 0) { alive = true; hits = 0; theta = rnd(-0.5, 0.5); omega = 0; drop = -320; }
        }
        for (const c of candies) {
          c.vy += 1700 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.rot += c.vr * dt; c.life -= dt;
          if (c.y > FX.H - 12) { c.y = FX.H - 12; c.vy *= -0.4; c.vx *= 0.78; c.vr *= 0.6; }
        }
        prune(candies, (c) => c.life > 0);
        for (const s of sparks) { s.vx *= 0.94; s.vy *= 0.94; s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt; }
        prune(sparks, (s) => s.life > 0);
      },
      draw(ctx, f) {
        if (alive) {
          const p = pos(), R = 30;
          ctx.globalAlpha = f; ctx.strokeStyle = '#e9d6a8'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(FX.W / 2, -6); ctx.lineTo(p.x, p.y - R); ctx.stroke();
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(-theta);
          for (let i = 0; i < 5; i++) {
            const a = -Math.PI / 2 + TAU / 10 + (i * TAU) / 5;
            ctx.save(); ctx.rotate(a);
            const g = ctx.createLinearGradient(R * 0.5, 0, R * 2.2, 0);
            g.addColorStop(0, COLORS[i]); g.addColorStop(1, COLORS[(i + 2) % COLORS.length]);
            ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(R * 0.55, -R * 0.42); ctx.lineTo(R * 2.15, 0); ctx.lineTo(R * 0.55, R * 0.42); ctx.closePath(); ctx.fill();
            ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1.5;
            for (let s = 0; s < 3; s++) { const x = R * (0.85 + s * 0.38), h = R * 0.42 * (1 - (x - R * 0.55) / (R * 1.6)); ctx.beginPath(); ctx.moveTo(x, -h); ctx.lineTo(x, h); ctx.stroke(); }
            for (let k = 0; k < 3; k++) { ctx.strokeStyle = COLORS[(i + k) % COLORS.length]; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(R * 2.15, 0); ctx.lineTo(R * 2.15 + 14, (k - 1) * 6 + Math.sin(omega + k) * 3); ctx.stroke(); }
            ctx.restore();
          }
          ctx.save(); ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.clip();
          for (let y = -R, k = 0; y < R; y += 7, k++) { ctx.fillStyle = COLORS[k % COLORS.length]; ctx.fillRect(-R, y, R * 2, 7); }
          ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1;
          for (let y = -R; y < R; y += 7) { ctx.beginPath(); for (let x = -R; x <= R; x += 4) ctx.lineTo(x, y + 3 + (x % 8 === 0 ? 2 : 0)); ctx.stroke(); }
          const hl = ctx.createRadialGradient(-R * 0.4, -R * 0.45, 1, 0, 0, R); hl.addColorStop(0, 'rgba(255,255,255,0.55)'); hl.addColorStop(0.5, 'rgba(255,255,255,0)'); hl.addColorStop(1, 'rgba(0,0,0,0.3)');
          ctx.fillStyle = hl; ctx.fillRect(-R, -R, R * 2, R * 2);
          ctx.restore();
          ctx.restore();
        }
        for (const c of candies) {
          ctx.globalAlpha = f * Math.min(1, c.life);
          ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(c.rot); ctx.fillStyle = c.col;
          if (c.kind === 'wrap') {
            ctx.beginPath(); ctx.ellipse(0, 0, 9, 6, 0, 0, TAU); ctx.fill();
            ctx.beginPath(); ctx.moveTo(-8, 0); ctx.lineTo(-15, -6); ctx.lineTo(-15, 6); ctx.closePath(); ctx.moveTo(8, 0); ctx.lineTo(15, -6); ctx.lineTo(15, 6); ctx.closePath(); ctx.fill();
            ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.beginPath(); ctx.ellipse(-2, -2.5, 4, 1.6, 0, 0, TAU); ctx.fill();
          } else if (c.kind === 'pop') {
            ctx.strokeStyle = '#f7ecd4'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, 6); ctx.lineTo(0, 20); ctx.stroke();
            ctx.beginPath(); ctx.arc(0, 0, 8, 0, TAU); ctx.fill();
            ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, 4.5, 0, Math.PI * 1.4); ctx.stroke();
          } else {
            ctx.fillStyle = '#f1bf4f'; ctx.beginPath();
            for (let k = 0; k < 10; k++) { const r = k % 2 ? 4 : 10, a = (k / 10) * TAU - Math.PI / 2; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
            ctx.closePath(); ctx.fill();
          }
          ctx.restore();
        }
        ctx.globalCompositeOperation = 'lighter';
        for (const s of sparks) drawGlow(ctx, '255,220,150', s.x, s.y, 10, f * s.life * 2);
      }
    });
    return () => FX.kill(sys);
  }

  // ---------- RARE : Pluie de météorites ----------
  function effectMeteors() {
    const ms = [], sparks = [], booms = []; let acc = 0;
    const HUES = ['255,220,160', '170,215,255', '255,165,110'];
    const sys = FX.add({
      update(dt) {
        const W = FX.W, H = FX.H;
        if (!this.dying) { acc += dt; while (acc > 0.16) { acc -= 0.16; const big = Math.random() < 0.16, ang = rnd(0.55, 0.95), sp = rnd(900, 1500) * (big ? 0.75 : 1); ms.push({ x: rnd(-0.3, 0.9) * W, y: -rnd(20, 200), vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, len: rnd(150, 290) * (big ? 1.5 : 1), r: big ? rnd(5, 8) : rnd(2, 3.5), big, rgb: pick(HUES), die: rnd(0.55, 0.92) * H }); } }
        for (const m of ms) {
          m.x += m.vx * dt; m.y += m.vy * dt;
          if (Math.random() < (m.big ? 1 : 0.45)) sparks.push({ x: m.x, y: m.y, vx: rnd(-70, 70) - m.vx * 0.04, vy: rnd(-70, 70) - m.vy * 0.04, life: rnd(0.25, 0.6), max: 0.6, rgb: m.rgb, g: 0 });
          if (m.big && m.y > m.die) {
            m.dead = true; booms.push({ x: m.x, y: m.y, t: 0 }); Shake.add(0.22);
            for (let i = 0; i < 34; i++) { const a = rnd(0, TAU), v = rnd(120, 460); sparks.push({ x: m.x, y: m.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 140, life: rnd(0.6, 1.2), max: 1.2, rgb: '255,190,110', g: 1 }); }
          }
          if (m.x > W + 400 || m.y > H + 400) m.dead = true;
        }
        prune(ms, (m) => !m.dead);
        for (const s of sparks) { s.x += s.vx * dt; s.y += s.vy * dt; if (s.g) s.vy += 700 * dt; s.life -= dt; }
        prune(sparks, (s) => s.life > 0);
        for (const b of booms) b.t += dt;
        prune(booms, (b) => b.t < 0.7);
      },
      draw(ctx, f) {
        ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
        for (const m of ms) {
          const sp = Math.hypot(m.vx, m.vy), tx = m.x - (m.vx / sp) * m.len, ty = m.y - (m.vy / sp) * m.len;
          const g = ctx.createLinearGradient(m.x, m.y, tx, ty);
          g.addColorStop(0, 'rgba(' + m.rgb + ',0.95)'); g.addColorStop(0.3, 'rgba(' + m.rgb + ',0.35)'); g.addColorStop(1, 'rgba(' + m.rgb + ',0)');
          ctx.globalAlpha = f; ctx.strokeStyle = g; ctx.lineWidth = m.r * 1.7; ctx.beginPath(); ctx.moveTo(m.x, m.y); ctx.lineTo(tx, ty); ctx.stroke();
          drawGlow(ctx, m.rgb, m.x, m.y, m.r * 7, f); drawGlow(ctx, '255,255,255', m.x, m.y, m.r * 2, f);
        }
        for (const s of sparks) drawGlow(ctx, s.rgb, s.x, s.y, 5, f * (s.life / s.max));
        for (const b of booms) {
          const k = b.t / 0.7;
          drawGlow(ctx, '255,200,130', b.x, b.y, 150 * (1 - k), f * (1 - k));
          ctx.globalAlpha = f * (1 - k); ctx.strokeStyle = 'rgba(255,220,170,1)'; ctx.lineWidth = 3 * (1 - k) + 0.5;
          ctx.beginPath(); ctx.ellipse(b.x, b.y, 280 * easeOutCubic(k), 90 * easeOutCubic(k), 0, 0, TAU); ctx.stroke();
        }
      }
    });
    return () => FX.kill(sys);
  }

  // ---------- RARE : Séisme ----------
  function effectQuake() {
    const cracks = [], dust = []; let next = 0.15;
    function grow(x, y, ang, len, depth, out) {
      const pts = [[x, y]]; let d = 0;
      while (d < len) { const step = rnd(14, 28); ang += rnd(-0.45, 0.45); x += Math.cos(ang) * step; y += Math.sin(ang) * step; d += step; pts.push([x, y]); if (depth < 2 && Math.random() < 0.18) grow(x, y, ang + rnd(-1, 1), len * 0.4, depth + 1, out); }
      out.push({ pts, w: 3.2 - depth });
    }
    function spawnCrack() {
      const W = FX.W, H = FX.H, side = Math.floor(rnd(0, 3));
      let x, y, a;
      if (side === 0) { x = rnd(0.1, 0.9) * W; y = H; a = -Math.PI / 2; }
      else if (side === 1) { x = 0; y = rnd(0.3, 0.9) * H; a = 0; }
      else { x = W; y = rnd(0.3, 0.9) * H; a = Math.PI; }
      const lines = []; grow(x, y, a + rnd(-0.4, 0.4), rnd(0.28, 0.5) * Math.min(W, H), 0, lines);
      cracks.push({ lines, p: 0 }); if (cracks.length > 7) cracks.shift();
    }
    const sys = FX.add({
      update(dt) {
        if (!this.dying) {
          next -= dt;
          if (next <= 0) {
            next = rnd(2, 2.8); Shake.add(0.9); spawnCrack();
            for (let i = 0; i < 70 * FX.scale(); i++) dust.push({ x: rnd(0, FX.W), y: rnd(-30, FX.H * 0.25), vx: rnd(-15, 15), vy: rnd(30, 140), life: rnd(1.5, 3), r: rnd(1, 2.8) });
          }
        }
        for (const c of cracks) c.p = Math.min(1, c.p + dt * 2.8);
        for (const d of dust) { d.x += d.vx * dt; d.y += d.vy * dt; d.vy += 60 * dt; d.life -= dt; }
        prune(dust, (d) => d.life > 0);
      },
      draw(ctx, f) {
        ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        for (const c of cracks) {
          for (const l of c.lines) {
            const n = Math.max(2, Math.ceil(l.pts.length * c.p));
            ctx.globalAlpha = f * 0.85; ctx.strokeStyle = 'rgba(8,0,2,0.9)'; ctx.lineWidth = l.w;
            ctx.beginPath(); for (let i = 0; i < n; i++) ctx.lineTo(l.pts[i][0], l.pts[i][1]); ctx.stroke();
            ctx.globalAlpha = f * 0.4; ctx.strokeStyle = 'rgba(255,230,200,1)'; ctx.lineWidth = 0.8;
            ctx.beginPath(); for (let i = 0; i < n; i++) ctx.lineTo(l.pts[i][0] + 1.2, l.pts[i][1] + 1.2); ctx.stroke();
          }
        }
        for (const d of dust) { ctx.globalAlpha = f * Math.min(0.55, d.life / 2); ctx.fillStyle = '#cdb79c'; ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, TAU); ctx.fill(); }
      }
    });
    return () => FX.kill(sys);
  }


  // ---------- RARE : Pétales de cerisier ----------
  const petalSprites = (function () {
    return ['#ffd1e1', '#ffb3cc', '#fff0f5'].map((c) => {
      const cv = document.createElement('canvas'); cv.width = 28; cv.height = 32; const g = cv.getContext('2d');
      g.translate(14, 16);
      const gr = g.createLinearGradient(0, -14, 0, 14); gr.addColorStop(0, c); gr.addColorStop(1, '#ff7fa8');
      g.fillStyle = gr; g.beginPath(); g.moveTo(0, 14);
      g.bezierCurveTo(-13, 6, -12, -10, -4, -14); g.lineTo(0, -9); g.lineTo(4, -14); g.bezierCurveTo(12, -10, 13, 6, 0, 14); g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, 12); g.lineTo(0, -6); g.stroke();
      return cv;
    });
  })();
  function effectPetals() {
    const ps = [], n = Math.round(120 * FX.scale() + 30);
    for (let i = 0; i < n; i++) ps.push({ x: rnd(0, FX.W), y: rnd(-FX.H, 0), vy: rnd(40, 95), sz: rnd(0.6, 1.25), ph: rnd(0, TAU), flip: rnd(1, 3), rot: rnd(0, TAU), vr: rnd(-1.5, 1.5), spr: Math.floor(rnd(0, 3)) });
    const sys = FX.add({
      update(dt, t) {
        const wind = Math.sin(t * 0.35) * 70 + Math.max(0, Math.sin(t * 1.3)) * 60;
        for (const p of ps) {
          p.ph += p.flip * dt; p.rot += p.vr * dt;
          p.x += (wind + Math.sin(t * 1.4 + p.ph) * 30) * dt; p.y += p.vy * dt;
          const dx = p.x - ptr.x, dy = p.y - ptr.y, d = Math.hypot(dx, dy);
          if (d < 110 && d > 0.1) { p.x += (dx / d) * 220 * dt; p.y += (dy / d) * 220 * dt; }
          if (p.y > FX.H + 20 && !this.dying) { p.y = -20; p.x = rnd(-0.2, 1) * FX.W; }
          if (p.x > FX.W + 30) p.x = -30;
        }
      },
      draw(ctx, f) {
        for (const p of ps) {
          ctx.globalAlpha = f * 0.92;
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.scale(Math.cos(p.ph) * p.sz, p.sz);
          ctx.drawImage(petalSprites[p.spr], -14, -16); ctx.restore();
        }
      }
    });
    return () => FX.kill(sys);
  }

  // ---------- RARE : Bourré ----------
  function effectDrunk() {
    const bubbles = [], hics = []; let hicT = 0.5;
    const sys = FX.add({
      update(dt, t) {
        if (!this.dying) {
          const o = 5 + 4 * Math.sin(t * 1.3);
          container.style.filter = 'blur(0.5px) drop-shadow(' + o.toFixed(1) + 'px 0 0 rgba(255,60,120,.45)) drop-shadow(' + (-o).toFixed(1) + 'px 0 0 rgba(60,200,255,.45))';
          container.style.rotate = (Math.sin(t * 1.7) * 2.2).toFixed(2) + 'deg';
          container.style.translate = (Math.sin(t * 1.1) * 12).toFixed(1) + 'px ' + (Math.sin(t * 2.3) * 5).toFixed(1) + 'px';
          for (let i = 0; i < 2; i++) if (Math.random() < 0.5) bubbles.push({ x: rnd(0, FX.W), y: FX.H + 10, r: rnd(2, 8), vy: rnd(70, 170), ph: rnd(0, TAU) });
          hicT -= dt;
          if (hicT <= 0) { hicT = rnd(1.1, 2.2); hics.push({ x: rnd(0.15, 0.85) * FX.W, y: rnd(0.2, 0.7) * FX.H, t: 0, rot: rnd(-0.35, 0.35) }); Shake.add(0.22); }
        }
        for (const b of bubbles) { b.y -= b.vy * dt; b.x += Math.sin(t * 3 + b.ph) * 25 * dt; }
        prune(bubbles, (b) => b.y > -20);
        for (const h of hics) h.t += dt;
        prune(hics, (h) => h.t < 1.2);
      },
      draw(ctx, f, t) {
        const vx = FX.W / 2 + Math.sin(t * 0.9) * 120, g = ctx.createRadialGradient(vx, FX.H / 2, FX.H * 0.25, vx, FX.H / 2, FX.H * 0.95);
        g.addColorStop(0, 'rgba(10,8,40,0)'); g.addColorStop(1, 'rgba(10,8,40,0.5)');
        ctx.globalAlpha = f; ctx.fillStyle = g; ctx.fillRect(0, 0, FX.W, FX.H);
        for (const b of bubbles) {
          ctx.globalAlpha = f * 0.75; ctx.strokeStyle = 'rgba(255,236,170,0.8)'; ctx.lineWidth = 1.2;
          ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, TAU); ctx.stroke();
          ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.beginPath(); ctx.arc(b.x - b.r * 0.35, b.y - b.r * 0.35, b.r * 0.25, 0, TAU); ctx.fill();
        }
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        for (const h of hics) {
          const s = easeOutBack(Math.min(1, h.t / 0.28)), a = 1 - Math.max(0, (h.t - 0.8) / 0.4);
          ctx.save(); ctx.translate(h.x, h.y - h.t * 30); ctx.rotate(h.rot); ctx.scale(s, s);
          ctx.globalAlpha = f * a; ctx.font = '46px Bungee, sans-serif';
          ctx.lineWidth = 8; ctx.strokeStyle = '#2a1218'; ctx.strokeText('hic !', 0, 0);
          ctx.fillStyle = '#ffd86b'; ctx.fillText('hic !', 0, 0); ctx.restore();
        }
      }
    });
    return () => { FX.kill(sys); resetContainer(); };
  }


  // ---------- ÉPIQUE : Aurore boréale ----------
  const auroraSprites = [150, 175, 200, 280, 320, 40].map((h) => {
    const c = document.createElement('canvas'); c.width = 4; c.height = 128; const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, 128);
    gr.addColorStop(0, 'hsla(' + h + ',100%,65%,0)'); gr.addColorStop(0.35, 'hsla(' + h + ',100%,65%,0.9)'); gr.addColorStop(0.5, 'hsla(' + ((h + 30) % 360) + ',100%,75%,0.6)'); gr.addColorStop(1, 'hsla(' + h + ',100%,60%,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 4, 128); return c;
  });

  // ---------- ÉPIQUE : Éclipse totale ----------
  function effectEclipse() {
    const stars = Array.from({ length: 140 }, () => ({ x: Math.random(), y: Math.random(), p: rnd(0, TAU), s: rnd(0.8, 2) }));
    const rays = Array.from({ length: 60 }, (_, i) => ({ a: (i / 60) * TAU + rnd(-0.05, 0.05), l: rnd(1.4, 2.6) }));
    const sys = FX.add({
      draw(ctx, f, t) {
        const W = FX.W, H = FX.H, R = Math.min(W, H) * 0.09, sx = W / 2, sy = H * 0.3;
        const p = clamp(t / 9.5, 0, 1), mx = sx + lerp(-3.4 * R, 3.4 * R, p), my = sy + lerp(-0.5 * R, 0.5 * R, p);
        const d = Math.hypot(mx - sx, my - sy), c = clamp(1 - d / (2 * R), 0, 1), dark = 0.84 * smooth(0.15, 0.97, c);
        ctx.globalAlpha = f; ctx.fillStyle = 'rgba(3,3,14,' + dark + ')'; ctx.fillRect(0, 0, W, H);
        for (const s of stars) { ctx.globalAlpha = f * dark * (0.4 + 0.6 * Math.abs(Math.sin(t * 2 + s.p))); ctx.fillStyle = '#fff'; ctx.fillRect(s.x * W, s.y * H, s.s, s.s); }
        ctx.globalCompositeOperation = 'lighter';
        drawGlow(ctx, '255,225,160', sx, sy, R * 7, f * (1 - dark) * 0.8);
        const corona = smooth(0.75, 1, c);
        if (corona > 0) {
          drawGlow(ctx, '235,240,255', sx, sy, R * 3.4, f * corona * 0.9);
          ctx.lineCap = 'round';
          for (const r of rays) {
            const a = r.a + t * 0.04, len = R * r.l * (0.9 + 0.1 * Math.sin(t * 3 + r.a * 5));
            const g = ctx.createLinearGradient(sx + Math.cos(a) * R, sy + Math.sin(a) * R, sx + Math.cos(a) * len, sy + Math.sin(a) * len);
            g.addColorStop(0, 'rgba(240,245,255,0.5)'); g.addColorStop(1, 'rgba(240,245,255,0)');
            ctx.globalAlpha = f * corona; ctx.strokeStyle = g; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.moveTo(sx + Math.cos(a) * R, sy + Math.sin(a) * R); ctx.lineTo(sx + Math.cos(a) * len, sy + Math.sin(a) * len); ctx.stroke();
          }
        }
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = f; ctx.fillStyle = '#fff4d6'; ctx.beginPath(); ctx.arc(sx, sy, R, 0, TAU); ctx.fill();
        ctx.fillStyle = '#04030a'; ctx.beginPath(); ctx.arc(mx, my, R * 1.03, 0, TAU); ctx.fill();
        ctx.strokeStyle = 'rgba(255,240,210,' + (0.25 * c) + ')'; ctx.lineWidth = 1.5; ctx.stroke();
        if (c > 0.86 && c < 0.995) {
          const vx = sx - mx, vy = sy - my, vl = Math.hypot(vx, vy) || 1, bx = sx + (vx / vl) * R, by = sy + (vy / vl) * R;
          ctx.globalCompositeOperation = 'lighter'; drawGlow(ctx, '255,255,255', bx, by, 70, f); drawGlow(ctx, '255,255,255', bx, by, 18, f);
        }
      }
    });
    return () => FX.kill(sys);
  }

  // ---------- ÉPIQUE : Orage ----------
  function effectStorm() {
    const rain = [], bolts = []; let next = 0.6, flash = 0;
    const n = Math.round(260 * FX.scale() + 60);
    for (let i = 0; i < n; i++) rain.push({ x: rnd(0, FX.W * 1.2), y: rnd(-FX.H, FX.H), len: rnd(12, 26), sp: rnd(900, 1400) });
    function bolt(x0, y0, x1, y1, disp, out, depth) {
      let pts = [[x0, y0], [x1, y1]];
      for (let it = 0; it < 6; it++) {
        const np = [pts[0]];
        for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i]; np.push([(a[0] + b[0]) / 2 + rnd(-disp, disp), (a[1] + b[1]) / 2 + rnd(-disp, disp) * 0.3]); np.push(b); }
        pts = np; disp *= 0.55;
      }
      out.push({ pts, w: depth ? 1 : 2.4 });
      if (depth < 2) for (let k = 0; k < 3; k++) if (Math.random() < 0.6) { const s = pts[Math.floor(rnd(0.2, 0.7) * pts.length)]; bolt(s[0], s[1], s[0] + rnd(-220, 220), s[1] + rnd(80, 260), disp * 2.5, out, depth + 1); }
    }
    const sys = FX.add({
      update(dt) {
        for (const r of rain) { r.y += r.sp * dt; r.x -= r.sp * 0.22 * dt; if (r.y > FX.H) { r.y = rnd(-120, -10); r.x = rnd(0, FX.W * 1.2); } }
        if (!this.dying) {
          next -= dt;
          if (next <= 0) {
            next = rnd(1.3, 2.6); const segs = [], x0 = rnd(0.1, 0.9) * FX.W;
            bolt(x0, -10, x0 + rnd(-200, 200), rnd(0.55, 0.95) * FX.H, 140, segs, 0);
            bolts.push({ segs, life: 0.45, end: segs[0].pts[segs[0].pts.length - 1] }); flash = 1; Shake.add(0.3);
          }
        }
        for (const b of bolts) b.life -= dt;
        prune(bolts, (b) => b.life > 0);
        flash = Math.max(0, flash - dt * 3);
      },
      draw(ctx, f, t) {
        ctx.globalAlpha = f * Math.min(1, t) * 0.42; ctx.fillStyle = '#05060f'; ctx.fillRect(0, 0, FX.W, FX.H);
        ctx.globalAlpha = f * 0.35; ctx.strokeStyle = 'rgba(170,200,255,1)'; ctx.lineWidth = 1;
        ctx.beginPath(); for (const r of rain) { ctx.moveTo(r.x, r.y); ctx.lineTo(r.x + r.len * 0.22, r.y - r.len); } ctx.stroke();
        if (flash > 0) { ctx.globalAlpha = f * flash * 0.16; ctx.fillStyle = '#dfe6ff'; ctx.fillRect(0, 0, FX.W, FX.H); }
        ctx.globalCompositeOperation = 'lighter'; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
        for (const b of bolts) {
          const a = f * (b.life > 0.3 ? 1 : Math.random() < 0.5 ? 0.9 : 0.25);
          for (const s of b.segs) {
            [[s.w * 5, 'rgba(140,120,255,0.18)'], [s.w * 2.2, 'rgba(200,190,255,0.55)'], [s.w, 'rgba(255,255,255,1)']].forEach(([w, c]) => {
              ctx.globalAlpha = a; ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); for (const p of s.pts) ctx.lineTo(p[0], p[1]); ctx.stroke();
            });
          }
          drawGlow(ctx, '200,190,255', b.end[0], b.end[1], 120, a * 0.8);
        }
      }
    });
    return () => FX.kill(sys);
  }

  // ---------- ÉPIQUE : Brasier ----------
  function effectFire() {
    const flames = [], embers = [];
    const sys = FX.add({
      update(dt, t) {
        const W = FX.W, H = FX.H, sc = FX.scale();
        if (!this.dying) {
          container.style.filter = 'saturate(1.25) sepia(0.12)';
          const n = Math.round(260 * sc * dt * 1.2 + Math.random());
          for (let i = 0; i < n * 2; i++) { const x = rnd(-20, W + 20); flames.push({ x, y: H + 25, vx: rnd(-20, 20), vy: -rnd(140, 280) * (1 + 0.45 * Math.sin(x * 0.012 + t * 1.5)), life: rnd(0.8, 1.5), max: 1.5, s: rnd(26, 58), ph: rnd(0, TAU) }); }
          if (Math.random() < 0.7) embers.push({ x: rnd(0, W), y: H, vx: rnd(-30, 30), vy: -rnd(160, 340), life: rnd(1.8, 3), max: 3, ph: rnd(0, TAU) });
        }
        for (const p of flames) { p.vy *= Math.exp(-0.4 * dt); p.x += (p.vx + Math.sin(t * 4 + p.ph) * 30) * dt; p.y += p.vy * dt; p.life -= dt; }
        prune(flames, (p) => p.life > 0);
        for (const e of embers) { e.x += (e.vx + Math.sin(t * 3 + e.ph) * 50) * dt; e.y += e.vy * dt; e.life -= dt; }
        prune(embers, (e) => e.life > 0);
      },
      draw(ctx, f) {
        const W = FX.W, H = FX.H, g = ctx.createLinearGradient(0, H, 0, H * 0.55);
        g.addColorStop(0, 'rgba(255,110,30,0.5)'); g.addColorStop(1, 'rgba(255,110,30,0)');
        ctx.globalAlpha = f; ctx.fillStyle = g; ctx.fillRect(0, H * 0.55, W, H * 0.45);
        for (const p of flames) { const k = 1 - p.life / p.max; if (k > 0.65) { ctx.globalAlpha = f * 0.18 * (1 - k); ctx.fillStyle = '#2a1a1a'; ctx.beginPath(); ctx.arc(p.x, p.y, p.s * (0.6 + k), 0, TAU); ctx.fill(); } }
        ctx.globalCompositeOperation = 'lighter';
        for (const p of flames) {
          const k = 1 - p.life / p.max; if (k > 0.75) continue;
          const rgb = k < 0.2 ? '255,240,190' : k < 0.42 ? '255,180,70' : '255,90,30';
          drawGlow(ctx, rgb, p.x, p.y, p.s * (1 - k * 0.55), f * (0.55 - k * 0.6));
        }
        for (const e of embers) drawGlow(ctx, '255,190,90', e.x, e.y, 6, f * (e.life / e.max) * (0.6 + 0.4 * Math.sin(e.life * 30)));
      }
    });
    return () => { FX.kill(sys); resetContainer(); };
  }

  // ---------- ÉPIQUE : Mer de nuages ----------
  function makeCloud(w) {
    const h = w * 0.5, c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
    const puffs = 9 + Math.floor(Math.random() * 6);
    for (let i = 0; i < puffs; i++) {
      const px = rnd(0.18, 0.82) * w, py = rnd(0.45, 0.7) * h, r = rnd(0.14, 0.26) * w;
      const gr = g.createRadialGradient(px, py - r * 0.25, r * 0.1, px, py, r);
      gr.addColorStop(0, 'rgba(255,255,255,0.95)'); gr.addColorStop(0.6, 'rgba(236,228,240,0.6)'); gr.addColorStop(1, 'rgba(210,200,220,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(px, py, r, 0, TAU); g.fill();
    }
    return c;
  }

  // ---------- ÉPIQUE : Marée montante ----------
  function effectTide() {
    let level = 0, target = 0.42;
    const bubbles = [], drops = [];
    const onClick = () => { target = Math.min(0.62, target + 0.06); const y = FX.H * (1 - level); for (let i = 0; i < 14; i++) drops.push({ x: rnd(0, FX.W), y, vx: rnd(-80, 80), vy: -rnd(150, 380), life: 1 }); };
    clickBtn.addEventListener('click', onClick);
    const sys = FX.add({
      fadeTime: 1.4,
      update(dt) {
        level += (target - level) * dt * 0.6;
        if (Math.random() < 0.6) bubbles.push({ x: rnd(0, FX.W), y: FX.H + 5, r: rnd(2, 6), vy: rnd(50, 120), ph: rnd(0, TAU) });
        const surf = FX.H * (1 - level);
        for (const b of bubbles) { b.y -= b.vy * dt; b.x += Math.sin(b.y * 0.05 + b.ph) * 15 * dt; }
        prune(bubbles, (b) => b.y > surf + 4);
        for (const d of drops) { d.vy += 900 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.life -= dt; }
        prune(drops, (d) => d.life > 0 && d.y < FX.H * (1 - level) + 10);
      },
      draw(ctx, f, t) {
        const W = FX.W, H = FX.H, surf = H * (1 - level);
        const wave = (x, ph, amp) => surf + Math.sin(x * 0.011 + t * 1.6 + ph) * amp + Math.sin(x * 0.027 - t * 2.3 + ph) * amp * 0.4;
        ctx.globalAlpha = f; ctx.fillStyle = 'rgba(25,110,190,0.38)';
        ctx.beginPath(); ctx.moveTo(0, H); for (let x = 0; x <= W + 12; x += 12) ctx.lineTo(x, wave(x, 2, 12) - 8); ctx.lineTo(W, H); ctx.fill();
        const g = ctx.createLinearGradient(0, surf, 0, H); g.addColorStop(0, 'rgba(90,200,255,0.55)'); g.addColorStop(1, 'rgba(8,50,130,0.78)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, H); for (let x = 0; x <= W + 12; x += 12) ctx.lineTo(x, wave(x, 0, 10)); ctx.lineTo(W, H); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 2; ctx.beginPath(); for (let x = 0; x <= W + 12; x += 12) ctx.lineTo(x, wave(x, 0, 10)); ctx.stroke();
        ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = 'rgba(160,230,255,0.08)'; ctx.lineWidth = 3;
        for (let k = 0; k < 5; k++) { ctx.beginPath(); for (let x = 0; x <= W; x += 20) ctx.lineTo(x, surf + 30 + k * 34 + Math.sin(x * 0.02 + t * 1.2 + k * 2) * 8); ctx.stroke(); }
        ctx.globalCompositeOperation = 'source-over';
        for (const b of bubbles) { ctx.globalAlpha = f * 0.7; ctx.strokeStyle = 'rgba(220,245,255,0.9)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, TAU); ctx.stroke(); }
        for (const d of drops) { ctx.globalAlpha = f * d.life; ctx.fillStyle = 'rgba(170,225,255,0.9)'; ctx.beginPath(); ctx.arc(d.x, d.y, 3, 0, TAU); ctx.fill(); }
      }
    });
    return () => { clickBtn.removeEventListener('click', onClick); FX.kill(sys); };
  }

  // ---------- ÉPIQUE : Bug de l'écran ----------
  function ensureGlitchFilter() {
    if (document.getElementById('glitchSvg')) return;
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.id = 'glitchSvg'; svg.setAttribute('aria-hidden', 'true'); svg.style.cssText = 'position:absolute;width:0;height:0;';
    svg.innerHTML = '<filter id="glitchF" x="-5%" y="-5%" width="110%" height="110%"><feColorMatrix in="SourceGraphic" type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="r"/><feOffset id="glitchR" in="r" dx="6" dy="0" result="ro"/><feColorMatrix in="SourceGraphic" type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 1 0" result="gb"/><feOffset id="glitchGB" in="gb" dx="-6" dy="0" result="gbo"/><feBlend in="ro" in2="gbo" mode="screen"/></filter>';
    document.body.appendChild(svg);
  }
  function effectGlitch() {
    ensureGlitchFilter();
    const offR = document.getElementById('glitchR'), offGB = document.getElementById('glitchGB');
    const WORDS = ['ERREUR 0x7F3A', 'SEGFAULT', 'NaN pts', 'sortie.exe', 'NE PAS CLIQUER', '404 récompense', 'undefined', 'EXIT_SUCCESS'];
    let burst = 0, next = 0.3; const blocks = [], texts = [];
    const sys = FX.add({
      update(dt) {
        if (this.dying) return;
        next -= dt;
        if (next <= 0) { burst = rnd(0.15, 0.4); next = rnd(0.5, 1.3); }
        if (burst > 0) {
          burst -= dt;
          const d = rnd(3, 14); offR.setAttribute('dx', d.toFixed(1)); offGB.setAttribute('dx', (-d).toFixed(1));
          container.style.filter = 'url(#glitchF)' + (Math.random() < 0.3 ? ' hue-rotate(' + Math.round(rnd(-90, 90)) + 'deg)' : '');
          container.style.translate = rnd(-14, 14).toFixed(0) + 'px ' + rnd(-4, 4).toFixed(0) + 'px';
          if (Math.random() < 0.6) blocks.push({ x: rnd(0, FX.W), y: rnd(0, FX.H), w: rnd(40, 320), h: rnd(3, 40), c: pick(['255,0,180', '0,255,240', '120,255,60', '255,255,255']), life: rnd(0.05, 0.18) });
          if (Math.random() < 0.15) texts.push({ x: rnd(0.05, 0.7) * FX.W, y: rnd(0.1, 0.9) * FX.H, s: pick(WORDS), life: 0.35 });
          if (burst <= 0) { container.style.filter = ''; container.style.translate = ''; }
        }
        for (const b of blocks) b.life -= dt; prune(blocks, (b) => b.life > 0);
        for (const x of texts) x.life -= dt; prune(texts, (x) => x.life > 0);
      },
      draw(ctx, f, t) {
        ctx.globalAlpha = f * 0.08; ctx.fillStyle = '#000';
        for (let y = (t * 40) % 3; y < FX.H; y += 3) ctx.fillRect(0, y, FX.W, 1);
        ctx.globalCompositeOperation = 'difference';
        for (const b of blocks) { ctx.globalAlpha = f * 0.75; ctx.fillStyle = 'rgb(' + b.c + ')'; ctx.fillRect(b.x, b.y, b.w, b.h); }
        ctx.globalCompositeOperation = 'source-over'; ctx.font = 'bold 22px "Courier Prime", monospace';
        for (const x of texts) { ctx.globalAlpha = f; ctx.fillStyle = '#ff00b4'; ctx.fillText(x.s, x.x - 3, x.y); ctx.fillStyle = '#00fff0'; ctx.fillText(x.s, x.x + 3, x.y); ctx.fillStyle = '#fff'; ctx.fillText(x.s, x.x, x.y); }
      }
    });
    return () => { FX.kill(sys); resetContainer(); };
  }

  // ---------- LÉGENDAIRE : Coups de katana ----------
  function effectKatana() {
    const slashes = [], sparks = []; let next = 0.1;
    const q = (p0, c, p1, s) => [(1 - s) * (1 - s) * p0[0] + 2 * (1 - s) * s * c[0] + s * s * p1[0], (1 - s) * (1 - s) * p0[1] + 2 * (1 - s) * s * c[1] + s * s * p1[1]];
    const sys = FX.add({
      update(dt) {
        if (!this.dying) {
          next -= dt;
          if (next <= 0) {
            next = rnd(1, 1.5);
            const W = FX.W, H = FX.H, a = rnd(-0.7, 0.7) + (Math.random() < 0.5 ? 0 : Math.PI), cx = rnd(0.3, 0.7) * W, cy = rnd(0.3, 0.7) * H, L = Math.hypot(W, H) * 0.7;
            const p0 = [cx - Math.cos(a) * L, cy - Math.sin(a) * L], p1 = [cx + Math.cos(a) * L, cy + Math.sin(a) * L], k = rnd(-140, 140), c = [cx - Math.sin(a) * k, cy + Math.cos(a) * k];
            slashes.push({ p0, c, p1, t: 0 }); Shake.add(0.5);
            for (let i = 0; i < 50; i++) { const s = rnd(0.2, 0.8), p = q(p0, c, p1, s), n = a + Math.PI / 2 * (Math.random() < 0.5 ? 1 : -1) + rnd(-0.4, 0.4), v = rnd(100, 500); sparks.push({ x: p[0], y: p[1], vx: Math.cos(n) * v, vy: Math.sin(n) * v, life: rnd(0.3, 0.8), max: 0.8 }); }
          }
        }
        for (const s of slashes) s.t += dt; prune(slashes, (s) => s.t < 1.4);
        for (const p of sparks) { p.vy += 600 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; } prune(sparks, (p) => p.life > 0);
      },
      draw(ctx, f) {
        ctx.lineCap = 'round';
        for (const s of slashes) {
          const prog = Math.min(1, s.t / 0.12);
          if (s.t < 0.12) { ctx.globalAlpha = f * 0.12 * (1 - s.t / 0.12); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, FX.W, FX.H); }
          const steps = 40, pts = []; for (let i = 0; i <= steps * prog; i++) pts.push(q(s.p0, s.c, s.p1, i / steps));
          const fadeK = s.t < 0.25 ? 1 : 1 - (s.t - 0.25) / 1.15;
          ctx.globalCompositeOperation = 'lighter';
          [[24, 'rgba(120,200,255,0.18)'], [9, 'rgba(200,235,255,0.5)'], [2.5, 'rgba(255,255,255,1)']].forEach(([w, c], i) => {
            ctx.globalAlpha = f * (i === 2 ? 1 : Math.max(0, 1 - s.t * 3)); ctx.strokeStyle = c; ctx.lineWidth = w;
            ctx.beginPath(); pts.forEach((p) => ctx.lineTo(p[0], p[1])); ctx.stroke();
          });
          ctx.globalCompositeOperation = 'source-over';
          ctx.globalAlpha = f * fadeK; ctx.strokeStyle = 'rgba(255,60,80,0.9)'; ctx.lineWidth = 1.5; ctx.shadowColor = '#ff3a4a'; ctx.shadowBlur = 12;
          ctx.beginPath(); pts.forEach((p) => ctx.lineTo(p[0], p[1] + 2)); ctx.stroke(); ctx.shadowBlur = 0;
        }
        ctx.globalCompositeOperation = 'lighter';
        for (const p of sparks) drawGlow(ctx, '255,230,180', p.x, p.y, 6, f * p.life / p.max);
      }
    });
    return () => FX.kill(sys);
  }

  // ---------- LÉGENDAIRE : La machine fond ----------
  function effectMelt() {
    if (!document.getElementById('liquidSvgFilter')) {
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.id = 'liquidSvgFilter'; svg.setAttribute('aria-hidden', 'true'); svg.style.cssText = 'position:absolute;width:0;height:0;';
      svg.innerHTML = '<filter id="liquidF"><feTurbulence type="fractalNoise" baseFrequency="0.008 0.02" numOctaves="2" result="warp"><animate attributeName="baseFrequency" values="0.006 0.016;0.012 0.03;0.006 0.016" dur="5s" repeatCount="indefinite"/></feTurbulence><feDisplacementMap in="SourceGraphic" in2="warp" scale="22" xChannelSelector="R" yChannelSelector="G"/></filter>';
      document.body.appendChild(svg);
    }
    const drips = []; let acc = 0;
    const COLS = ['42,75,143', '241,191,79', '20,34,74'];
    const sys = FX.add({
      update(dt) {
        if (!this.dying) {
          container.style.filter = 'url(#liquidF)';
          acc += dt;
          while (acc > 0.12) { acc -= 0.12; drips.push({ x: rnd(0, FX.W), y: 14, len: 0, max: rnd(18, 50), vy: 0, r: rnd(4, 10), rgb: pick(COLS), state: 0 }); }
        }
        for (const d of drips) {
          if (d.state === 0) { d.len += dt * rnd(25, 45); if (d.len > d.max) d.state = 1; }
          else { d.vy += 950 * dt; d.y += d.vy * dt; }
        }
        prune(drips, (d) => d.y < FX.H + 40);
      },
      draw(ctx, f, t) {
        const W = FX.W;
        ctx.globalAlpha = f;
        const band = ctx.createLinearGradient(0, 0, 0, 30); band.addColorStop(0, '#101d42'); band.addColorStop(1, '#2a4b8f');
        ctx.fillStyle = band; ctx.beginPath(); ctx.moveTo(0, 0);
        for (let x = 0; x <= W + 10; x += 10) ctx.lineTo(x, 14 + Math.sin(x * 0.03 + t) * 5 + Math.sin(x * 0.11 + t * 2) * 2);
        ctx.lineTo(W, 0); ctx.fill();
        for (const d of drips) {
          ctx.fillStyle = 'rgb(' + d.rgb + ')';
          if (d.state === 0) { ctx.beginPath(); ctx.moveTo(d.x - d.r * 0.6, 14); ctx.quadraticCurveTo(d.x, 14 + d.len * 1.2, d.x + d.r * 0.6, 14); ctx.fill(); ctx.beginPath(); ctx.arc(d.x, 14 + d.len, d.r * 0.7, 0, TAU); ctx.fill(); }
          else {
            ctx.globalAlpha = f * 0.5; ctx.strokeStyle = 'rgb(' + d.rgb + ')'; ctx.lineWidth = d.r * 0.35; ctx.beginPath(); ctx.moveTo(d.x, Math.max(14, d.y - 120)); ctx.lineTo(d.x, d.y); ctx.stroke();
            ctx.globalAlpha = f; ctx.beginPath(); ctx.arc(d.x, d.y, d.r * 0.8, 0, TAU); ctx.moveTo(d.x - d.r * 0.55, d.y - d.r * 0.5); ctx.lineTo(d.x, d.y - d.r * 2); ctx.lineTo(d.x + d.r * 0.55, d.y - d.r * 0.5); ctx.fill();
          }
          ctx.globalAlpha = f * 0.6; ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.beginPath(); ctx.arc(d.x - d.r * 0.25, (d.state ? d.y : 14 + d.len) - d.r * 0.25, d.r * 0.18, 0, TAU); ctx.fill(); ctx.globalAlpha = f;
        }
      }
    });
    return () => { FX.kill(sys); resetContainer(); };
  }

  // ---------- LÉGENDAIRE : Gravité ----------
  function effectGravity() {
    const els = Array.from(document.querySelectorAll('#siteTitle, #tagline, .meter-value, .reels, .plaque, .quest-head strong, .lb-list, .ticket h2')).filter((e) => e.getClientRects().length);
    const bodies = els.map((el) => { el.classList.add('gravity-el'); return { el, r: el.getBoundingClientRect(), x: 0, y: 0, vx: rnd(-80, 80), vy: rnd(-260, -40), a: 0, va: rnd(-60, 60), drag: false, delay: rnd(0, 0.7) }; });
    const handlers = [];
    bodies.forEach((b) => {
      let lx = 0, ly = 0, lt = 0, ox = 0, oy = 0;
      const down = (e) => { b.drag = true; ox = e.clientX - b.x; oy = e.clientY - b.y; lx = e.clientX; ly = e.clientY; lt = performance.now(); b.vx = b.vy = 0; try { b.el.setPointerCapture(e.pointerId); } catch (_) {} e.preventDefault(); };
      const move = (e) => { if (!b.drag) return; const now = performance.now(), dt = Math.max(1, now - lt) / 1000; b.vx = (e.clientX - lx) / dt; b.vy = (e.clientY - ly) / dt; lx = e.clientX; ly = e.clientY; lt = now; b.x = e.clientX - ox; b.y = e.clientY - oy; };
      const up = () => { if (!b.drag) return; b.drag = false; b.vx = clamp(b.vx, -2200, 2200); b.vy = clamp(b.vy, -2200, 2200); b.va = b.vx * 0.15; };
      b.el.addEventListener('pointerdown', down); b.el.addEventListener('pointermove', move); b.el.addEventListener('pointerup', up); b.el.addEventListener('pointercancel', up);
      handlers.push(() => { b.el.removeEventListener('pointerdown', down); b.el.removeEventListener('pointermove', move); b.el.removeEventListener('pointerup', up); b.el.removeEventListener('pointercancel', up); });
    });
    const sys = FX.add({
      update(dt, t) {
        if (this.dying) return;
        for (const b of bodies) {
          if (!b.drag && t > b.delay) {
            b.vy += 2300 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.va * dt;
            const floor = innerHeight - b.r.bottom - 6, minX = -b.r.left + 4, maxX = innerWidth - b.r.right - 4;
            if (b.y > floor) { b.y = floor; b.vy *= -0.36; b.vx *= 0.8; b.va *= 0.55; if (Math.abs(b.vy) < 50) b.vy = 0; if (Math.abs(b.vy) > 300) Shake.add(0.06); }
            if (b.y < -b.r.top) { b.y = -b.r.top; b.vy *= -0.4; }
            if (b.x < minX) { b.x = minX; b.vx *= -0.5; } if (b.x > maxX) { b.x = maxX; b.vx *= -0.5; }
          }
          b.el.style.translate = b.x.toFixed(1) + 'px ' + b.y.toFixed(1) + 'px';
          b.el.style.rotate = clamp(b.a, -35, 35).toFixed(1) + 'deg';
        }
      }
    });
    return () => {
      FX.kill(sys); handlers.forEach((h) => h());
      bodies.forEach((b) => { b.el.style.transition = 'translate 0.8s cubic-bezier(.34,1.56,.64,1), rotate 0.8s ease'; b.el.style.translate = ''; b.el.style.rotate = ''; });
      setTimeout(() => bodies.forEach((b) => { b.el.style.transition = ''; b.el.classList.remove('gravity-el'); }), 850);
    };
  }

  // ---------- LÉGENDAIRE : La parade ----------
  function effectParade() {
    const ANIMALS = ['🦊', '🐢', '🐇', '🦆', '🐿️', '🦔', '🐈', '🐕', '🦙', '🐓'];
    const walkers = [], puffs = [], notes = []; let next = 0;
    const sys = FX.add({
      update(dt) {
        if (!this.dying) {
          next -= dt;
          if (next <= 0) { next = rnd(0.7, 1.2); const dir = Math.random() < 0.5 ? 1 : -1; walkers.push({ e: pick(ANIMALS), dir, x: dir > 0 ? -60 : FX.W + 60, lane: rnd(0, 60), sp: rnd(90, 180), sz: rnd(34, 54), hop: rnd(7, 16), f: rnd(7, 11), ph: rnd(0, TAU), last: 0 }); }
        }
        for (const w of walkers) {
          w.x += w.dir * w.sp * dt; w.ph += w.f * dt;
          const s = Math.sin(w.ph);
          if (w.last > 0 && s <= 0) { puffs.push({ x: w.x - w.dir * 10, y: FX.H - 20 - w.lane, t: 0 }); if (Math.random() < 0.12) notes.push({ x: w.x, y: FX.H - 40 - w.lane - w.sz, t: 0, s: pick(['♪', '♫', '♥']) }); }
          w.last = s;
        }
        prune(walkers, (w) => w.x > -100 && w.x < FX.W + 100);
        for (const p of puffs) p.t += dt; prune(puffs, (p) => p.t < 0.6);
        for (const n of notes) n.t += dt; prune(notes, (n) => n.t < 1.4);
      },
      draw(ctx, f) {
        const g = ctx.createLinearGradient(0, FX.H - 120, 0, FX.H); g.addColorStop(0, 'rgba(20,60,30,0)'); g.addColorStop(1, 'rgba(20,90,40,0.35)');
        ctx.globalAlpha = f; ctx.fillStyle = g; ctx.fillRect(0, FX.H - 120, FX.W, 120);
        for (const p of puffs) { ctx.globalAlpha = f * 0.35 * (1 - p.t / 0.6); ctx.fillStyle = '#e8d9c0'; ctx.beginPath(); ctx.arc(p.x, p.y, 4 + p.t * 18, 0, TAU); ctx.fill(); }
        walkers.sort((a, b) => b.lane - a.lane);
        ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
        for (const w of walkers) {
          const ground = FX.H - 16 - w.lane, h = Math.abs(Math.sin(w.ph)) * w.hop, squash = Math.max(0, 0.12 - h / w.hop * 0.12);
          ctx.globalAlpha = f * 0.3; ctx.fillStyle = '#000'; ctx.beginPath(); ctx.ellipse(w.x, ground, w.sz * 0.35 * (1 - h / 40), 5, 0, 0, TAU); ctx.fill();
          ctx.globalAlpha = f; ctx.save(); ctx.translate(w.x, ground - h); ctx.scale((w.dir > 0 ? -1 : 1) * (1 + squash), 1 - squash);
          ctx.font = w.sz + 'px serif'; ctx.fillText(w.e, 0, 2); ctx.restore();
        }
        ctx.font = '22px Bungee, sans-serif';
        for (const n of notes) { ctx.globalAlpha = f * (1 - n.t / 1.4); ctx.fillStyle = '#ffd86b'; ctx.fillText(n.s, n.x + Math.sin(n.t * 6) * 8, n.y - n.t * 50); }
      }
    });
    return () => FX.kill(sys);
  }

  // ---------- LÉGENDAIRE : Lettres en fuite ----------
  function effectLetters() {
    const cs = getComputedStyle(siteTitle), COLS = ['#f1bf4f', '#ff5fa2', '#4fe3ff', '#7dff8a', '#fff3c4', '#ff8a3d'];
    const letters = [], walker = document.createTreeWalker(siteTitle, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      for (let i = 0; i < node.length; i++) {
        const ch = node.data[i]; if (!ch.trim()) continue;
        const rg = document.createRange(); rg.setStart(node, i); rg.setEnd(node, i + 1);
        const r = rg.getBoundingClientRect(), col = pick(COLS), sp = document.createElement('span');
        sp.className = 'letter-fly'; sp.setAttribute('aria-hidden', 'true'); sp.textContent = ch;
        sp.style.cssText = 'left:' + r.left + 'px;top:' + r.top + 'px;font-family:' + cs.fontFamily + ';font-size:' + cs.fontSize + ';line-height:' + r.height + 'px;color:' + col + ';text-shadow:0 0 12px ' + col + ',0 0 28px ' + col + ',0 3px 0 #4a2e08;';
        document.body.appendChild(sp);
        letters.push({ sp, hx: r.left + r.width / 2, hy: r.top + r.height / 2, x: 0, y: 0, vx: rnd(-300, 300), vy: rnd(-500, -150), ph: rnd(0, TAU), fq: rnd(0.4, 0.9) });
      }
    }
    siteTitle.style.visibility = 'hidden';
    const sys = FX.add({
      update(dt, t) {
        if (this.dying) return;
        for (const L of letters) {
          const tx = FX.W / 2 + Math.cos(t * L.fq + L.ph) * FX.W * 0.4, ty = FX.H / 2 + Math.sin(t * L.fq * 1.3 + L.ph * 1.7) * FX.H * 0.38;
          const px = L.hx + L.x, py = L.hy + L.y;
          L.vx += ((tx - px) * 1.6 - L.vx * 1.1) * dt; L.vy += ((ty - py) * 1.6 - L.vy * 1.1) * dt;
          L.x += L.vx * dt; L.y += L.vy * dt;
          L.sp.style.transform = 'translate(' + L.x.toFixed(1) + 'px,' + L.y.toFixed(1) + 'px) rotate(' + (Math.sin(t * 2 + L.ph) * 25 + L.vx * 0.03).toFixed(1) + 'deg) scale(' + (1 + 0.25 * Math.sin(t * 3 + L.ph)).toFixed(2) + ')';
        }
      }
    });
    return () => {
      FX.kill(sys);
      letters.forEach((L, i) => { L.sp.style.transition = 'transform 0.9s cubic-bezier(.6,0,.2,1) ' + (i * 0.02).toFixed(2) + 's'; L.sp.style.transform = 'translate(0,0) rotate(0deg) scale(1)'; });
      setTimeout(() => { letters.forEach((L) => L.sp.remove()); siteTitle.style.visibility = ''; }, 900 + letters.length * 20 + 80);
    };
  }


  // ---------- LÉGENDAIRE : Onde de choc ----------
  function effectShockwave() {
    const rings = [], parts = []; let next = 0.2;
    const spring = { x: 0, y: 0, vx: 0, vy: 0 };
    function hit(x, y) {
      rings.push({ x, y, t: 0, max: rnd(260, 420) }); Shake.add(0.2);
      const r = container.getBoundingClientRect(), dx = r.left + r.width / 2 - x, dy = r.top + r.height / 2 - y, d = Math.hypot(dx, dy) || 1;
      spring.vx += (dx / d) * 420; spring.vy += (dy / d) * 420;
      for (let i = 0; i < 28; i++) { const a = rnd(0, TAU), v = rnd(200, 600); parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rnd(0.4, 0.8), max: 0.8 }); }
    }
    const onDown = (e) => hit(e.clientX, e.clientY);
    document.addEventListener('pointerdown', onDown);
    const sys = FX.add({
      update(dt) {
        if (!this.dying) { next -= dt; if (next <= 0) { next = rnd(0.7, 1.1); hit(rnd(0.1, 0.9) * FX.W, rnd(0.15, 0.85) * FX.H); } }
        spring.vx += (-120 * spring.x - 9 * spring.vx) * dt; spring.vy += (-120 * spring.y - 9 * spring.vy) * dt;
        spring.x += spring.vx * dt; spring.y += spring.vy * dt;
        if (!this.dying) container.style.translate = spring.x.toFixed(1) + 'px ' + spring.y.toFixed(1) + 'px';
        for (const r of rings) r.t += dt; prune(rings, (r) => r.t < 0.9);
        for (const p of parts) { p.vx *= 0.93; p.vy *= 0.93; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; } prune(parts, (p) => p.life > 0);
      },
      draw(ctx, f) {
        for (const r of rings) {
          const k = r.t / 0.9, rad = easeOutCubic(k) * r.max, w = 26 * (1 - k) + 1;
          ctx.globalAlpha = f * 0.25 * (1 - k); ctx.strokeStyle = 'rgba(0,0,0,1)'; ctx.lineWidth = w * 0.7; ctx.beginPath(); ctx.arc(r.x, r.y, Math.max(0, rad - w * 0.8), 0, TAU); ctx.stroke();
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = f * 0.4 * (1 - k); ctx.strokeStyle = 'rgba(150,215,255,1)'; ctx.lineWidth = w; ctx.beginPath(); ctx.arc(r.x, r.y, rad, 0, TAU); ctx.stroke();
          ctx.globalAlpha = f * 0.9 * (1 - k); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(r.x, r.y, rad, 0, TAU); ctx.stroke();
          drawGlow(ctx, '200,235,255', r.x, r.y, 90 * (1 - k), f * (1 - k));
          ctx.globalCompositeOperation = 'source-over';
        }
        ctx.globalCompositeOperation = 'lighter';
        for (const p of parts) drawGlow(ctx, '190,230,255', p.x, p.y, 6, f * p.life / p.max);
      }
    });
    return () => { document.removeEventListener('pointerdown', onDown); FX.kill(sys); resetContainer(); };
  }

  // ---------- MYTHIQUE : Trou noir ----------
  function effectBlackhole() {
    const disk = [], stream = [], n = Math.round(700 * FX.scale() + 150);
    const R0 = () => Math.min(FX.W, FX.H) * 0.065;
    for (let i = 0; i < n; i++) disk.push({ k: rnd(1.5, 5.2), a: rnd(0, TAU), s: rnd(1, 2.4) });
    let cx = FX.W / 2, cy = FX.H / 2;
    const sys = FX.add({
      fadeTime: 1.1,
      update(dt, t) {
        cx += (FX.W / 2 + (ptr.x - FX.W / 2) * 0.1 - cx) * dt * 2; cy += (FX.H / 2 + (ptr.y - FX.H / 2) * 0.08 - cy) * dt * 2;
        if (!this.dying) container.style.scale = (0.965 + 0.012 * Math.sin(t * 2)).toFixed(3);
        for (const p of disk) { p.a += 1.5 * Math.pow(2 / p.k, 1.5) * dt; }
        if (!this.dying && Math.random() < 0.9) { const a = rnd(0, TAU), d = Math.hypot(FX.W, FX.H) * 0.6; stream.push({ x: cx + Math.cos(a) * d, y: cy + Math.sin(a) * d }); }
        for (const p of stream) {
          const dx = cx - p.x, dy = cy - p.y, d = Math.hypot(dx, dy) || 1, v = 120 + 90000 / (d + 40);
          p.px = p.x; p.py = p.y; p.x += ((dx / d) * 0.55 - (dy / d) * 0.85) * v * dt; p.y += ((dy / d) * 0.55 + (dx / d) * 0.85) * v * dt;
          p.dead = d < R0() * 1.2;
        }
        prune(stream, (p) => !p.dead);
      },
      draw(ctx, f, t) {
        const R = R0(), W = FX.W, H = FX.H;
        const vg = ctx.createRadialGradient(cx, cy, R * 2, cx, cy, Math.hypot(W, H) * 0.6); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.7)');
        ctx.globalAlpha = f; ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
        ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
        for (const p of stream) { if (p.px === undefined) continue; ctx.globalAlpha = f * 0.7; ctx.strokeStyle = 'rgba(255,170,90,1)'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(p.px, p.py); ctx.lineTo(p.x, p.y); ctx.stroke(); }
        const col = (k) => (k < 2.2 ? '255,245,225' : k < 3.4 ? '255,190,95' : '235,95,45');
        const drawHalf = (front) => { for (const p of disk) { const s = Math.sin(p.a); if ((s >= 0) !== front) continue; const x = cx + Math.cos(p.a) * p.k * R, y = cy + s * p.k * R * 0.28; const dop = 0.6 + 0.4 * Math.cos(p.a); drawGlow(ctx, col(p.k), x, y, p.s * 3.2, f * dop * 0.85); } };
        drawHalf(false);
        ctx.globalAlpha = f * 0.75; ctx.strokeStyle = 'rgba(255,190,100,0.9)'; ctx.lineWidth = 5;
        ctx.beginPath(); ctx.ellipse(cx, cy - R * 0.15, R * 1.75, R * 1.3, 0, Math.PI, TAU); ctx.stroke();
        ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(255,245,220,1)'; ctx.beginPath(); ctx.ellipse(cx, cy - R * 0.15, R * 1.7, R * 1.25, 0, Math.PI, TAU); ctx.stroke();
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = f; ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.fill();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = 'rgba(255,200,120,' + (0.8 + 0.2 * Math.sin(t * 5)) + ')'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.arc(cx, cy, R * 1.06, 0, TAU); ctx.stroke();
        drawHalf(true);
      },
      onEnd() { const x = cx, y = cy; burstAt(x, y, { n: 60, rgbs: ['255,220,160', '200,140,255'], speed: 700, life: 1 }); }
    });
    return () => { FX.kill(sys); resetContainer(); };
  }

  // ---------- MYTHIQUE : Réalité fracturée ----------
  function effectFracture() {
    const impacts = [], falling = []; let second = 6;
    function impact(cx, cy) {
      const W = FX.W, H = FX.H, n = Math.floor(rnd(14, 20)), maxR = Math.hypot(W, H);
      const rings = [36, 85, 150, 240, 370, 560, maxR].map((r, i, a) => (i === a.length - 1 ? r : r * rnd(0.85, 1.15)));
      const radials = []; for (let i = 0; i < n; i++) { const a = (i / n) * TAU + rnd(-0.12, 0.12); radials.push(rings.map((r) => { const aa = a + rnd(-0.05, 0.05); return [cx + Math.cos(aa) * r, cy + Math.sin(aa) * r]; })); }
      const shards = [];
      for (let i = 0; i < n; i++) { const A = radials[i], B = radials[(i + 1) % n]; for (let j = -1; j < rings.length - 1; j++) { const poly = j < 0 ? [[cx, cy], A[0], B[0]] : [A[j], A[j + 1], B[j + 1], B[j]]; shards.push({ poly, tint: rnd(0, 0.09), ox: rnd(-3, 3), oy: rnd(-3, 3) }); } }
      impacts.push({ cx, cy, radials, rings, shards, p: 0 });
      Shake.add(0.8); burstAt(cx, cy, { n: 50, rgbs: ['255,255,255', '200,230,255'], speed: 650, life: 0.9, gravity: 600 });
    }
    impact(rnd(0.35, 0.65) * FX.W, rnd(0.35, 0.6) * FX.H);
    const sys = FX.add({
      fadeTime: 1.5,
      update(dt) {
        for (const im of impacts) im.p = Math.min(1, im.p + dt * 2.2);
        if (!this.dying) { second -= dt; if (second <= 0) { second = 99; impact(rnd(0.15, 0.85) * FX.W, rnd(0.2, 0.8) * FX.H); } }
        else if (!falling.length && impacts.length) {
          impacts.forEach((im) => im.shards.forEach((s) => { const c = s.poly.reduce((a, p) => [a[0] + p[0] / s.poly.length, a[1] + p[1] / s.poly.length], [0, 0]); falling.push({ poly: s.poly.map((p) => [p[0] - c[0], p[1] - c[1]]), x: c[0], y: c[1], vx: rnd(-80, 80), vy: rnd(-200, 50), a: 0, va: rnd(-3, 3), tint: s.tint + 0.05 }); }));
          impacts.length = 0;
        }
        for (const s of falling) { s.vy += 1400 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.a += s.va * dt; }
      },
      draw(ctx, f, t) {
        ctx.lineJoin = 'round';
        for (const im of impacts) {
          for (const s of im.shards) { ctx.globalAlpha = f * Math.min(1, im.p * 1.5); ctx.fillStyle = 'rgba(255,255,255,' + (s.tint * (0.7 + 0.3 * Math.sin(t * 2 + s.ox))) + ')'; ctx.beginPath(); s.poly.forEach((p) => ctx.lineTo(p[0] + s.ox, p[1] + s.oy)); ctx.closePath(); ctx.fill(); }
          const reach = Math.ceil(im.p * im.rings.length);
          [[3.2, 'rgba(10,10,20,0.75)'], [1, 'rgba(255,255,255,0.85)']].forEach(([w, c], pass) => {
            ctx.globalAlpha = f; ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath();
            for (const R of im.radials) { ctx.moveTo(im.cx + pass, im.cy + pass); for (let j = 0; j < reach; j++) ctx.lineTo(R[j][0] + pass, R[j][1] + pass); }
            if (im.p > 0.4) for (let j = 0; j < Math.min(reach, im.rings.length - 1); j++) { for (let i = 0; i < im.radials.length; i++) { if (Math.random() < 0.0 || (i + j) % 3 === 0) continue; const A = im.radials[i][j], B = im.radials[(i + 1) % im.radials.length][j]; ctx.moveTo(A[0] + pass, A[1] + pass); ctx.lineTo(B[0] + pass, B[1] + pass); } }
            ctx.stroke();
          });
          ctx.globalCompositeOperation = 'lighter'; drawGlow(ctx, '255,255,255', im.cx, im.cy, 60, f * 0.8); ctx.globalCompositeOperation = 'source-over';
        }
        for (const s of falling) { ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.a); ctx.globalAlpha = f; ctx.fillStyle = 'rgba(255,255,255,' + s.tint + ')'; ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 1; ctx.beginPath(); s.poly.forEach((p) => ctx.lineTo(p[0], p[1])); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore(); }
      }
    });
    return () => FX.kill(sys);
  }

  // ---------- MYTHIQUE : Surcharge divine ----------
  function effectDivine() {
    const motes = [], feathers = [];
    for (let i = 0; i < 14; i++) feathers.push({ x: rnd(0, FX.W), y: rnd(-FX.H, 0), ph: rnd(0, TAU), sz: rnd(0.7, 1.3), vy: rnd(30, 60) });
    const sys = FX.add({
      update(dt, t) {
        if (!this.dying) container.style.filter = 'brightness(' + (1.12 + 0.05 * Math.sin(t * 2)).toFixed(2) + ') saturate(1.15)';
        if (Math.random() < 0.8) motes.push({ x: rnd(0, FX.W), y: FX.H + 10, vy: rnd(40, 110), ph: rnd(0, TAU), life: rnd(4, 7) });
        for (const m of motes) { m.y -= m.vy * dt; m.x += Math.sin(t + m.ph) * 15 * dt; m.life -= dt; } prune(motes, (m) => m.life > 0);
        for (const fe of feathers) { fe.y += fe.vy * dt; fe.x += Math.sin(t * 1.2 + fe.ph) * 40 * dt; if (fe.y > FX.H + 40 && !this.dying) { fe.y = -40; fe.x = rnd(0, FX.W); } }
      },
      draw(ctx, f, t) {
        const W = FX.W, H = FX.H, ox = W / 2, oy = -H * 0.18;
        ctx.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 18; i++) {
          const a = Math.PI / 2 + (i - 8.5) * 0.085 + Math.sin(t * 0.4 + i) * 0.04, len = H * 1.5, wdt = 0.025 + 0.015 * Math.sin(t + i * 1.7);
          const g = ctx.createLinearGradient(ox, oy, ox + Math.cos(a) * len, oy + Math.sin(a) * len); g.addColorStop(0, 'rgba(255,225,150,0.45)'); g.addColorStop(1, 'rgba(255,225,150,0)');
          ctx.globalAlpha = f * (0.55 + 0.45 * Math.sin(t * 1.5 + i * 2)); ctx.fillStyle = g;
          ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(ox + Math.cos(a - wdt) * len, oy + Math.sin(a - wdt) * len); ctx.lineTo(ox + Math.cos(a + wdt) * len, oy + Math.sin(a + wdt) * len); ctx.closePath(); ctx.fill();
        }
        const mr = marquee.getBoundingClientRect(), hx = mr.left + mr.width / 2, hy = Math.max(30, mr.top - 4) + Math.sin(t * 2) * 4;
        drawGlow(ctx, '255,220,130', hx, hy, mr.width * 0.4, f * 0.6);
        ctx.globalAlpha = f; ctx.strokeStyle = 'rgba(255,230,160,0.95)'; ctx.lineWidth = 5; ctx.beginPath(); ctx.ellipse(hx, hy, mr.width * 0.3, 14, 0, 0, TAU); ctx.stroke();
        ctx.lineWidth = 1.5; ctx.strokeStyle = '#fff'; ctx.stroke();
        for (const m of motes) drawGlow(ctx, '255,215,120', m.x, m.y, 7, f * Math.min(1, m.life) * (0.5 + 0.5 * Math.sin(t * 6 + m.ph)));
        for (let i = 1; i <= 4; i++) { const k = i * 0.22; drawGlow(ctx, i % 2 ? '255,200,140' : '180,220,255', lerp(ox, ptr.x, k * 1.8), lerp(oy + H * 0.2, ptr.y, k * 1.8), 30 + i * 12, f * 0.18); }
        ctx.globalCompositeOperation = 'source-over';
        for (const fe of feathers) {
          ctx.save(); ctx.translate(fe.x, fe.y); ctx.rotate(Math.sin(t * 1.2 + fe.ph) * 0.6); ctx.scale(fe.sz, fe.sz); ctx.globalAlpha = f * 0.9;
          ctx.fillStyle = '#fffaf0'; ctx.beginPath(); ctx.moveTo(0, -22); ctx.bezierCurveTo(10, -14, 9, 10, 0, 20); ctx.bezierCurveTo(-9, 10, -10, -14, 0, -22); ctx.fill();
          ctx.strokeStyle = 'rgba(200,180,150,0.8)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(0, -20); ctx.lineTo(0, 26); ctx.stroke(); ctx.restore();
        }
      }
    });
    return () => { FX.kill(sys); resetContainer(); };
  }

  // ---------- MYTHIQUE : Effondrement temporel ----------
  function effectTemporal() {
    const ghosts = [], ROMAN = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
    let hand = 0, ghostT = 0.2;
    const back = FX.add({
      update(dt, t) { hand -= dt * (0.6 + t * t * 0.25); },
      draw(ctx, f) {
        const cx = FX.W / 2, cy = FX.H / 2, R = Math.min(FX.W, FX.H) * 0.44;
        ctx.globalAlpha = f * 0.35; ctx.strokeStyle = '#f1bf4f'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.stroke();
        ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(cx, cy, R * 0.93, 0, TAU); ctx.stroke();
        for (let i = 0; i < 60; i++) { const a = (i / 60) * TAU, l = i % 5 ? 0.96 : 0.9; ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * R * l, cy + Math.sin(a) * R * l); ctx.lineTo(cx + Math.cos(a) * R * 0.99, cy + Math.sin(a) * R * 0.99); ctx.stroke(); }
        ctx.fillStyle = '#f1bf4f'; ctx.font = Math.round(R * 0.11) + 'px Georgia, serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ROMAN.forEach((r, i) => { const a = (i / 12) * TAU - Math.PI / 2; ctx.fillText(r, cx + Math.cos(a) * R * 0.8, cy + Math.sin(a) * R * 0.8); });
        ctx.lineCap = 'round';
        [[hand / 12, 0.5, 8, '#f1bf4f'], [hand, 0.75, 5, '#f1bf4f'], [hand * 6, 0.85, 2, '#ff4651']].forEach(([a, l, w, c]) => { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a - Math.PI / 2) * R * l, cy + Math.sin(a - Math.PI / 2) * R * l); ctx.stroke(); });
      }
    }, 'back');
    const front = FX.add({
      update(dt) {
        if (this.dying) return;
        container.style.filter = 'sepia(0.75) contrast(1.08)';
        ghostT -= dt;
        if (ghostT <= 0) {
          ghostT = 1.6;
          const rect = container.getBoundingClientRect(), g = container.cloneNode(true);
          g.removeAttribute('id'); g.querySelectorAll('[id]').forEach((n) => n.removeAttribute('id'));
          g.setAttribute('aria-hidden', 'true'); g.classList.add('ghost-copy'); g.style.filter = 'sepia(1)';
          g.style.left = rect.left + rnd(-30, 30) + 'px'; g.style.top = rect.top + rnd(-30, 30) + 'px'; g.style.width = rect.width + 'px'; g.style.margin = '0';
          document.body.appendChild(g); ghosts.push(g); setTimeout(() => { g.remove(); const i = ghosts.indexOf(g); if (i > -1) ghosts.splice(i, 1); }, 2600);
        }
      },
      draw(ctx, f, t) {
        const W = FX.W, H = FX.H;
        ctx.globalAlpha = f * 0.16; ctx.fillStyle = '#704214'; ctx.fillRect(0, 0, W, H);
        ctx.globalAlpha = f * 0.3;
        for (let i = 0; i < 600 * FX.scale(); i++) { ctx.fillStyle = Math.random() < 0.5 ? '#fff' : '#000'; ctx.fillRect(Math.random() * W, Math.random() * H, 1.2, 1.2); }
        ctx.globalAlpha = f * 0.35; ctx.strokeStyle = '#f7ecd4'; ctx.lineWidth = 1;
        for (let i = 0; i < 3; i++) if (Math.random() < 0.6) { const x = Math.random() * W; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + rnd(-6, 6), H); ctx.stroke(); }
        const v = ctx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.9); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(30,15,0,' + (0.55 + 0.1 * Math.sin(t * 20)) + ')');
        ctx.globalAlpha = f; ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
      }
    });
    return () => { FX.kill(back); FX.kill(front); ghosts.forEach((g) => g.remove()); resetContainer(); };
  }

  // ---------- MYTHIQUE : Dimension parallèle ----------
  function effectDimension() {
    const stream = [], chips = []; let chipT = 1;
    const P = () => [[FX.W * 0.13, FX.H * 0.5, '90,190,255'], [FX.W * 0.87, FX.H * 0.5, '255,150,60']];
    const sys = FX.add({
      update(dt, t) {
        if (!this.dying) container.style.filter = 'invert(1) hue-rotate(180deg)';
        if (!this.dying) for (let i = 0; i < 3; i++) stream.push({ s: 0, sp: rnd(0.25, 0.5), off: rnd(-40, 40) });
        for (const p of stream) p.s += p.sp * dt; prune(stream, (p) => p.s < 1);
        chipT -= dt; if (chipT <= 0 && !this.dying) { chipT = rnd(1.2, 2.2); chips.push({ s: 0, rot: 0 }); }
        for (const c of chips) { c.s += dt * 0.35; c.rot += dt * 8; } prune(chips, (c) => c.s < 1);
      },
      draw(ctx, f, t) {
        const [A, B] = P(), C = [FX.W / 2, FX.H * 0.18 + Math.sin(t * 0.8) * FX.H * 0.15];
        const q = (s, off) => { const x = (1 - s) * (1 - s) * A[0] + 2 * (1 - s) * s * C[0] + s * s * B[0], y = (1 - s) * (1 - s) * A[1] + 2 * (1 - s) * s * C[1] + s * s * B[1]; return [x, y + off * Math.sin(s * Math.PI)]; };
        ctx.globalCompositeOperation = 'lighter';
        for (const p of stream) { const [x, y] = q(p.s, p.off), rgb = p.s < 0.5 ? '90,190,255' : '255,150,60'; drawGlow(ctx, rgb, x, y, 9, f * Math.sin(p.s * Math.PI)); }
        [A, B].forEach(([x, y, rgb], k) => {
          const rx = Math.min(70, FX.W * 0.08), ry = Math.min(150, FX.H * 0.2);
          drawGlow(ctx, rgb, x, y, ry * 1.6, f * 0.6);
          ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = f; ctx.fillStyle = '#05010a'; ctx.beginPath(); ctx.ellipse(x, y, rx * 0.8, ry * 0.8, 0, 0, TAU); ctx.fill();
          ctx.globalCompositeOperation = 'lighter';
          for (let r = 0; r < 5; r++) {
            ctx.globalAlpha = f * (0.9 - r * 0.15); ctx.strokeStyle = 'rgb(' + rgb + ')'; ctx.lineWidth = 3 - r * 0.4;
            ctx.setLineDash([18 + r * 6, 10 + r * 4]); ctx.lineDashOffset = (k ? -1 : 1) * t * (80 + r * 40);
            ctx.beginPath(); ctx.ellipse(x, y, rx * (0.85 + r * 0.09), ry * (0.85 + r * 0.06), 0, 0, TAU); ctx.stroke();
          }
          ctx.setLineDash([]);
        });
        ctx.globalCompositeOperation = 'source-over';
        for (const c of chips) {
          const [x, y] = q(c.s, 0);
          ctx.save(); ctx.translate(x, y); ctx.rotate(c.rot); ctx.globalAlpha = f * Math.sin(c.s * Math.PI);
          ctx.fillStyle = '#c2121f'; ctx.beginPath(); ctx.arc(0, 0, 16, 0, TAU); ctx.fill();
          ctx.strokeStyle = '#fff'; ctx.lineWidth = 4; ctx.setLineDash([5, 5]); ctx.beginPath(); ctx.arc(0, 0, 13, 0, TAU); ctx.stroke(); ctx.setLineDash([]); ctx.restore();
        }
      }
    });
    return () => { FX.kill(sys); resetContainer(); };
  }

  // ---------- MYTHIQUE : Le Dévoreur de mondes ----------
  function effectDragon() {
    const SEG = 48, hist = [], fire = []; let flight = { dir: 1, t: 0, dur: 6.4, pause: 0 }, breath = 0;
    const headPos = (p, dir) => { const W = FX.W, H = FX.H; return [dir > 0 ? -260 + (W + 520) * p : W + 260 - (W + 520) * p, H * 0.4 + Math.sin(p * TAU * 1.3) * H * 0.17 + Math.sin(p * TAU * 3.3) * H * 0.04]; };
    function samples(spacing) {
      const out = [hist[0]]; let need = spacing, acc = 0;
      for (let i = 1; i < hist.length && out.length < SEG; i++) {
        const a = hist[i - 1], b = hist[i], d = Math.hypot(b[0] - a[0], b[1] - a[1]); acc += d;
        while (acc >= need && out.length < SEG) { const k = 1 - (acc - need) / (d || 1); out.push([lerp(a[0], b[0], k), lerp(a[1], b[1], k)]); need += spacing; }
      }
      return out;
    }
    const sys = FX.add({
      update(dt) {
        if (flight.pause > 0) { flight.pause -= dt; if (flight.pause <= 0) { flight.t = 0; hist.length = 0; } }
        else {
          flight.t += dt; const p = flight.t / flight.dur;
          hist.unshift(headPos(p, flight.dir)); if (hist.length > 900) hist.pop();
          if (p > 0.32 && p < 0.58 && !this.dying) {
            breath = Math.min(1, breath + dt * 4);
            const h = hist[0], h2 = hist[3] || h, a = Math.atan2(h[1] - h2[1], h[0] - h2[0]);
            for (let i = 0; i < 9; i++) { const aa = a + rnd(-0.22, 0.22), v = rnd(450, 800); fire.push({ x: h[0] + Math.cos(a) * 36, y: h[1] + Math.sin(a) * 36, vx: Math.cos(aa) * v, vy: Math.sin(aa) * v, life: rnd(0.5, 0.95), max: 0.95, s: rnd(14, 30) }); }
            if (Math.random() < 0.1) Shake.add(0.18);
          } else breath = Math.max(0, breath - dt * 3);
          if (p >= 1) { flight.dir *= -1; flight.pause = this.dying ? 99 : 0.6; }
        }
        for (const p of fire) { p.vx *= Math.exp(-1.8 * dt); p.vy = p.vy * Math.exp(-1.8 * dt) - 60 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; }
        prune(fire, (p) => p.life > 0);
      },
      draw(ctx, f, t) {
        ctx.globalAlpha = f * 0.3; ctx.fillStyle = '#04050f'; ctx.fillRect(0, 0, FX.W, FX.H);
        if (hist.length > 2 && flight.pause <= 0) {
          const sc = clamp(FX.W / 1200, 0.6, 1.1), pts = samples(15 * sc);
          for (let i = pts.length - 1; i >= 1; i--) {
            const p = pts[i], q2 = pts[i - 1], a = Math.atan2(q2[1] - p[1], q2[0] - p[0]), u = i / SEG;
            const r = (4 + 24 * Math.pow(1 - u, 0.7) * Math.min(1, 0.55 + i * 0.12)) * sc;
            const nx = -Math.sin(a) * flight.dir, ny = Math.cos(a) * flight.dir;
            if (i % 2 === 0) { ctx.globalAlpha = f; ctx.fillStyle = '#f1bf4f'; ctx.beginPath(); ctx.moveTo(p[0] - nx * r * 0.6 - Math.cos(a) * r * 0.4, p[1] - ny * r * 0.6 - Math.sin(a) * r * 0.4); ctx.lineTo(p[0] - nx * r * 1.7, p[1] - ny * r * 1.7); ctx.lineTo(p[0] - nx * r * 0.6 + Math.cos(a) * r * 0.5, p[1] - ny * r * 0.6 + Math.sin(a) * r * 0.5); ctx.fill(); }
            if (i === 9 || i === 25) { ctx.strokeStyle = '#7d0712'; ctx.lineWidth = 4 * sc; ctx.lineCap = 'round'; for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(p[0] + nx * r * 1.6 + Math.cos(a + s) * 8, p[1] + ny * r * 1.6 + Math.sin(a + s) * 8); ctx.stroke(); } }
            const g = ctx.createRadialGradient(p[0] - nx * r * 0.3, p[1] - ny * r * 0.3, r * 0.1, p[0], p[1], r);
            g.addColorStop(0, '#ff5a4a'); g.addColorStop(0.6, '#c3121f'); g.addColorStop(1, '#5c0510');
            ctx.globalAlpha = f; ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p[0], p[1], r, 0, TAU); ctx.fill();
            ctx.fillStyle = 'rgba(246,215,138,0.85)'; ctx.beginPath(); ctx.arc(p[0] + nx * r * 0.55, p[1] + ny * r * 0.55, r * 0.38, 0, TAU); ctx.fill();
            ctx.strokeStyle = 'rgba(241,191,79,0.45)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(p[0], p[1], r * 0.7, a + Math.PI * 0.6, a + Math.PI * 1.4); ctx.stroke();
          }
          const h = pts[0], h2 = pts[1] || h, a = Math.atan2(h[1] - h2[1], h[0] - h2[0]);
          ctx.save(); ctx.translate(h[0], h[1]); ctx.rotate(a); ctx.scale(sc * 1.15, sc * 1.15 * flight.dir);
          ctx.globalAlpha = f;
          ctx.strokeStyle = '#f6d78a'; ctx.lineWidth = 2; ctx.lineCap = 'round';
          for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(30, 2 * s); ctx.bezierCurveTo(10, 30 * s, -40, 20 * s + Math.sin(t * 6 + s) * 12, -80, 34 * s + Math.sin(t * 5 + s) * 16); ctx.stroke(); }
          ctx.fillStyle = '#7d0712'; for (let k = 0; k < 5; k++) { ctx.beginPath(); ctx.moveTo(-14 - k * 6, -12); ctx.lineTo(-40 - k * 9, -26 - (k % 2) * 8 + Math.sin(t * 8 + k) * 3); ctx.lineTo(-22 - k * 6, -6); ctx.fill(); }
          const jaw = breath * 0.35;
          ctx.save(); ctx.rotate(jaw); ctx.fillStyle = '#a3121e'; ctx.beginPath(); ctx.moveTo(-14, 4); ctx.lineTo(34, 6); ctx.lineTo(30, 14); ctx.lineTo(-12, 16); ctx.fill();
          ctx.fillStyle = '#fff'; for (let k = 0; k < 4; k++) { ctx.beginPath(); ctx.moveTo(4 + k * 7, 6); ctx.lineTo(7 + k * 7, 1); ctx.lineTo(10 + k * 7, 6); ctx.fill(); } ctx.restore();
          const hg = ctx.createLinearGradient(0, -18, 0, 10); hg.addColorStop(0, '#ff5a4a'); hg.addColorStop(1, '#8a0712');
          ctx.fillStyle = hg; ctx.beginPath(); ctx.moveTo(-22, -16); ctx.quadraticCurveTo(8, -22, 40, -6); ctx.lineTo(44, 2); ctx.lineTo(36, 6); ctx.lineTo(-18, 10); ctx.closePath(); ctx.fill();
          ctx.strokeStyle = '#f1bf4f'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-18, -14); ctx.quadraticCurveTo(10, -20, 38, -6); ctx.stroke();
          ctx.lineWidth = 4; ctx.strokeStyle = '#f1bf4f'; ctx.beginPath(); ctx.moveTo(-8, -15); ctx.quadraticCurveTo(-26, -40, -48, -42); ctx.stroke(); ctx.beginPath(); ctx.moveTo(-14, -12); ctx.quadraticCurveTo(-36, -30, -52, -24); ctx.stroke();
          ctx.globalCompositeOperation = 'lighter'; drawGlow(ctx, '255,220,80', 10, -8, 14, f); ctx.globalCompositeOperation = 'source-over';
          ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.ellipse(10, -8, 5, 3.4, -0.2, 0, TAU); ctx.fill(); ctx.fillStyle = '#000'; ctx.fillRect(9.2, -11, 1.6, 6);
          ctx.fillStyle = '#3a0408'; ctx.beginPath(); ctx.arc(38, -2, 1.8, 0, TAU); ctx.fill();
          ctx.restore();
        }
        ctx.globalCompositeOperation = 'lighter';
        for (const p of fire) { const k = 1 - p.life / p.max, rgb = k < 0.25 ? '255,245,200' : k < 0.55 ? '255,170,60' : '255,70,30'; drawGlow(ctx, rgb, p.x, p.y, p.s * (1 + k), f * (1 - k) * 0.8); }
      }
    });
    return () => FX.kill(sys);
  }

  // ======================================================================
  //  ÉVENTS AJOUTÉS (décembre 2026) ET ÉVENTS REFAITS
  // ======================================================================
  function hslRgb(h, s, l) {
    h = ((h % 360) + 360) % 360; s /= 100; l /= 100;
    const a = s * Math.min(l, 1 - l), fn = (n) => { const k = (n + h / 30) % 12; return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); };
    return fn(0) + ',' + fn(8) + ',' + fn(4);
  }
  const hueCache = {};
  const hueRgb = (h) => { const k = (Math.round((((h % 360) + 360) % 360) / 10) * 10) % 360; return hueCache[k] || (hueCache[k] = hslRgb(k, 95, 62)); };
  function rrect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

  // ---------- RARE (refait) : Canons à confettis ----------
  function effectConfetti() {
    const list = [], streamers = [], smoke = [];
    const cannons = [{ side: -1, kick: 0, flash: 0 }, { side: 1, kick: 0, flash: 0 }];
    const PAL = ['#ff4651', '#f1bf4f', '#3fc27a', '#fff3c4', '#9b6bff', '#38bdf8', '#ff8a3d', '#ff5fa2'];
    let next = 0.2, shots = 0;
    const geom = (c) => { const s = clamp(FX.W / 1200, 0.6, 1); return { s, x: c.side < 0 ? 58 * s : FX.W - 58 * s, y: FX.H - 36 * s, ang: c.side < 0 ? -Math.PI * 0.31 : -Math.PI * 0.69 }; };
    function streamer(x, y, a, v) {
      const pts = []; for (let i = 0; i < 16; i++) pts.push([x, y]);
      streamers.push({ pts, vx: Math.cos(a) * v, vy: Math.sin(a) * v, col: pick(PAL), w: rnd(4, 7), life: rnd(3.5, 5), ph: rnd(0, TAU) });
    }
    function fire(c, big) {
      const g = geom(c), L = 78 * g.s, mx = g.x + Math.cos(g.ang) * L, my = g.y + Math.sin(g.ang) * L;
      makeConfetti(list, mx, my, g.ang, Math.round((big ? 90 : 55) * FX.scale() + 20), 0.26, FX.H * (big ? 1.7 : 1.45), PAL);
      for (let k = 0; k < (big ? 5 : 3); k++) streamer(mx, my, g.ang + rnd(-0.22, 0.22), FX.H * rnd(1.1, 1.6));
      for (let i = 0; i < 12; i++) smoke.push({ x: mx, y: my, vx: Math.cos(g.ang) * rnd(30, 170) + rnd(-40, 40), vy: Math.sin(g.ang) * rnd(30, 170) + rnd(-30, 10), r: rnd(9, 20) * g.s, life: rnd(0.8, 1.5), max: 1.5 });
      c.kick = 1; c.flash = 1; Shake.add(big ? 0.35 : 0.16);
    }
    const onDown = (e) => { makeConfetti(list, e.clientX, e.clientY, -Math.PI / 2, 28, Math.PI, 520, PAL); burstAt(e.clientX, e.clientY, { n: 14, rgb: '255,240,200', speed: 300 }); };
    document.addEventListener('pointerdown', onDown);
    const sys = FX.add({
      update(dt, t) {
        if (!this.dying) {
          next -= dt;
          if (next <= 0) { shots++; const big = shots % 4 === 0; next = big ? 1.1 : 0.7; if (big) { fire(cannons[0], true); fire(cannons[1], true); } else fire(cannons[shots % 2]); }
        }
        for (const c of cannons) { c.kick = Math.max(0, c.kick - dt * 5); c.flash = Math.max(0, c.flash - dt * 7); }
        stepConfetti(list, dt);
        for (const s of streamers) {
          s.vx *= Math.exp(-1.3 * dt); s.vy = s.vy * Math.exp(-1.3 * dt) + 520 * dt;
          const h = s.pts[0]; h[0] += (s.vx + Math.sin(t * 7 + s.ph) * 40) * dt; h[1] += s.vy * dt;
          for (let i = 1; i < s.pts.length; i++) {
            const a = s.pts[i - 1], b = s.pts[i]; b[1] += 35 * dt;
            const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy);
            if (d > 11) { b[0] = a[0] + (dx / d) * 11; b[1] = a[1] + (dy / d) * 11; }
          }
          s.life -= dt;
        }
        prune(streamers, (s) => s.life > 0 && s.pts[s.pts.length - 1][1] < FX.H + 60);
        for (const p of smoke) { p.vx *= Math.exp(-2.5 * dt); p.vy = p.vy * Math.exp(-2.5 * dt) - 30 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.r += 22 * dt; p.life -= dt; }
        prune(smoke, (p) => p.life > 0);
      },
      draw(ctx, f, t) {
        for (const p of smoke) drawGlow(ctx, '225,215,200', p.x, p.y, p.r * 2.2, f * 0.45 * (p.life / p.max));
        ctx.lineCap = 'round';
        for (const s of streamers) {
          ctx.strokeStyle = s.col;
          for (let i = 1; i < s.pts.length; i++) {
            const a = s.pts[i - 1], b = s.pts[i];
            ctx.globalAlpha = f * Math.min(1, s.life) * (0.75 + 0.25 * Math.sin(i * 0.9 + t * 8 + s.ph));
            ctx.lineWidth = s.w * (0.3 + 0.7 * Math.abs(Math.sin(i * 0.7 + t * 5 + s.ph)));
            ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
          }
        }
        drawConfetti(ctx, list, f);
        for (const c of cannons) {
          const g = geom(c), s = g.s;
          ctx.save(); ctx.globalAlpha = f; ctx.translate(g.x, g.y);
          ctx.fillStyle = '#101d42'; ctx.beginPath(); ctx.moveTo(-36 * s, 34 * s); ctx.lineTo(36 * s, 34 * s); ctx.lineTo(14 * s, -2 * s); ctx.lineTo(-14 * s, -2 * s); ctx.closePath(); ctx.fill();
          ctx.save(); ctx.rotate(g.ang); ctx.translate(-c.kick * 16 * s, 0);
          const bg = ctx.createLinearGradient(0, -17 * s, 0, 17 * s); bg.addColorStop(0, '#fff3c4'); bg.addColorStop(0.35, '#f1bf4f'); bg.addColorStop(1, '#7a5518');
          ctx.fillStyle = bg; ctx.beginPath(); ctx.moveTo(-20 * s, -16 * s); ctx.lineTo(76 * s, -11 * s); ctx.lineTo(76 * s, 11 * s); ctx.lineTo(-20 * s, 16 * s); ctx.closePath(); ctx.fill();
          ctx.fillStyle = 'rgba(122,85,24,0.85)'; ctx.fillRect(4 * s, -15 * s, 6 * s, 30 * s); ctx.fillRect(40 * s, -13 * s, 6 * s, 26 * s);
          ctx.fillStyle = '#1d356b'; ctx.fillRect(66 * s, -13 * s, 12 * s, 26 * s);
          ctx.fillStyle = '#05070f'; ctx.beginPath(); ctx.ellipse(78 * s, 0, 3 * s, 10 * s, 0, 0, TAU); ctx.fill();
          ctx.restore();
          ctx.fillStyle = '#2a4b8f'; ctx.strokeStyle = '#f1bf4f'; ctx.lineWidth = 3 * s; ctx.beginPath(); ctx.arc(0, 20 * s, 15 * s, 0, TAU); ctx.fill(); ctx.stroke();
          ctx.lineWidth = 2 * s; ctx.beginPath(); for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU + c.kick * 1.4; ctx.moveTo(0, 20 * s); ctx.lineTo(Math.cos(a) * 13 * s, 20 * s + Math.sin(a) * 13 * s); } ctx.stroke();
          ctx.restore();
          if (c.flash > 0) {
            const mx = g.x + Math.cos(g.ang) * 84 * s, my = g.y + Math.sin(g.ang) * 84 * s;
            ctx.globalCompositeOperation = 'lighter'; drawGlow(ctx, '255,220,150', mx, my, 74 * s * (0.6 + c.flash), f * c.flash); drawGlow(ctx, '255,255,255', mx, my, 24 * s, f * c.flash); ctx.globalCompositeOperation = 'source-over';
          }
        }
      }
    });
    return () => { document.removeEventListener('pointerdown', onDown); FX.kill(sys); };
  }

  // ---------- RARE (refait) : Lucioles — elles finissent par écrire un conseil ----------
  function textPoints(str, maxW, maxH) {
    const c = document.createElement('canvas'), g = c.getContext('2d');
    let fs = Math.floor(Math.min(maxH, maxW / (str.length * 0.62)));
    g.font = fs + 'px Bungee, sans-serif';
    const mw = g.measureText(str).width; if (mw > maxW) fs = Math.floor((fs * maxW) / mw);
    c.width = Math.ceil(maxW); c.height = Math.ceil(fs * 1.4);
    g.font = fs + 'px Bungee, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff';
    g.fillText(str, c.width / 2, c.height / 2);
    const d = g.getImageData(0, 0, c.width, c.height).data, pts = [], step = Math.max(4, Math.round(fs / 8));
    for (let y = 0, row = 0; y < c.height; y += step, row++) for (let x = row % 2 ? step / 2 : 0; x < c.width; x += step) if (d[(y * c.width + Math.floor(x)) * 4 + 3] > 140) pts.push([x - c.width / 2, y - c.height / 2]);
    return pts;
  }
  function effectFireflies() {
    const W0 = FX.W, H0 = FX.H;
    const targets = textPoints('VA DEHORS', Math.min(W0 * 0.86, 980), Math.min(H0 * 0.16, 150));
    const n = Math.max(targets.length + 25, Math.round(70 * FX.scale() + 20)), flies = [];
    for (let i = 0; i < n; i++) flies.push({ x: rnd(0, W0), y: rnd(0, H0), vx: 0, vy: 0, a: rnd(0, TAU), sp: rnd(25, 60), ph: rnd(0, TAU), rate: rnd(1.5, 3.2), tg: i < targets.length ? i : -1, hx: [] });
    for (let i = flies.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)), tmp = flies[i].tg; flies[i].tg = flies[j].tg; flies[j].tg = tmp; }
    const blades = []; for (let x = -10; x < W0 + 10; x += 5) blades.push({ x, h: rnd(0.35, 1) * Math.min(H0 * 0.09, 78), b: rnd(-0.3, 0.3), ph: rnd(0, TAU), w: rnd(2, 4) });
    const T_GATHER = 1.8, T_HOLD = 4.2, T_SCATTER = 7.2, cx = () => FX.W / 2, cy = () => FX.H * 0.3;
    let scattered = false;
    const sys = FX.add({
      update(dt, t) {
        const gathering = !this.dying && t > T_GATHER && t < T_SCATTER;
        if (!scattered && t >= T_SCATTER) { scattered = true; for (const p of flies) { if (p.tg < 0) continue; const a = rnd(0, TAU), v = rnd(140, 420); p.vx = Math.cos(a) * v; p.vy = Math.sin(a) * v; } Shake.add(0.12); }
        for (const p of flies) {
          if (gathering && p.tg >= 0) {
            const k = smooth(T_GATHER, T_HOLD, t), gx = cx() + targets[p.tg][0] + Math.sin(t * 2 + p.ph) * 2, gy = cy() + targets[p.tg][1] + Math.cos(t * 2.3 + p.ph) * 2;
            const stiff = lerp(3, 42, k), damp = 2 * Math.sqrt(stiff);
            p.vx += ((gx - p.x) * stiff - p.vx * damp) * dt; p.vy += ((gy - p.y) * stiff - p.vy * damp) * dt;
          } else {
            p.a += rnd(-1, 1) * dt * 3;
            const dx = ptr.x - p.x, dy = ptr.y - p.y, d = Math.hypot(dx, dy);
            if (d < 260) { const want = Math.atan2(dy, dx), diff = ((want - p.a + Math.PI * 3) % TAU) - Math.PI; p.a += diff * dt * 1.2; }
            const k = Math.min(1, dt * 1.6); p.vx += (Math.cos(p.a) * p.sp - p.vx) * k; p.vy += (Math.sin(p.a) * p.sp - p.vy) * k;
          }
          p.x += p.vx * dt; p.y += p.vy * dt;
          if (!gathering) { if (p.x < -20) p.x = FX.W + 20; else if (p.x > FX.W + 20) p.x = -20; if (p.y < -20) p.y = FX.H + 20; else if (p.y > FX.H + 20) p.y = -20; }
          p.hx.unshift(p.x, p.y); if (p.hx.length > 10) p.hx.length = 10;
        }
      },
      draw(ctx, f, t) {
        const W = FX.W, H = FX.H;
        const sky = ctx.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, 'rgba(4,8,26,0.62)'); sky.addColorStop(0.7, 'rgba(6,16,30,0.32)'); sky.addColorStop(1, 'rgba(6,26,16,0.55)');
        ctx.globalAlpha = f; ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
        const hold = smooth(T_HOLD - 0.6, T_HOLD, t) * (1 - smooth(T_SCATTER - 0.2, T_SCATTER + 0.3, t)), sync = Math.pow(Math.max(0, Math.sin(t * 5)), 3);
        ctx.globalCompositeOperation = 'lighter';
        if (hold > 0) drawGlow(ctx, '170,255,110', cx(), cy(), Math.min(W * 0.5, 520), f * 0.16 * hold);
        for (const p of flies) {
          let I = Math.pow(Math.max(0, Math.sin(t * p.rate + p.ph)), 5);
          if (p.tg >= 0) I = lerp(I, 0.55 + 0.45 * sync, hold);
          for (let k = 2; k < p.hx.length; k += 2) drawGlow(ctx, '190,255,110', p.hx[k], p.hx[k + 1], 6, f * (0.1 + 0.45 * I) * (1 - k / p.hx.length));
          drawGlow(ctx, '190,255,110', p.x, p.y, 24 * (0.5 + I), f * (0.18 + 0.8 * I));
          drawGlow(ctx, '255,255,220', p.x, p.y, 4, f * (0.4 + 0.6 * I));
        }
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = f; ctx.fillStyle = '#030d08'; ctx.beginPath();
        for (const b of blades) { const sw = Math.sin(t * 1.4 + b.ph + b.x * 0.01) * 6 + b.b * b.h; ctx.moveTo(b.x - b.w, H); ctx.quadraticCurveTo(b.x, H - b.h * 0.6, b.x + sw, H - b.h); ctx.quadraticCurveTo(b.x + b.w * 0.3, H - b.h * 0.5, b.x + b.w, H); }
        ctx.fill();
      }
    });
    return () => FX.kill(sys);
  }

  // ---------- ÉPIQUE (refait) : Aurore boréale — montagnes, lac et étoiles filantes ----------
  function effectAurora() {
    const stars = Array.from({ length: 170 }, () => ({ x: Math.random(), y: Math.random() * 0.72, p: rnd(0, TAU), s: rnd(0.8, 2) }));
    const ridges = [{ amp: 0.17, ph: [rnd(0, TAU), rnd(0, TAU), rnd(0, TAU)], col: '#0a1532' }, { amp: 0.1, ph: [rnd(0, TAU), rnd(0, TAU), rnd(0, TAU)], col: '#040816' }];
    const ridgeY = (r, x, W, H, hz) => hz - H * r.amp * (0.55 + 0.25 * Math.sin((x / W) * 5.3 + r.ph[0]) + 0.14 * Math.sin((x / W) * 13 + r.ph[1]) + 0.06 * Math.sin((x / W) * 37 + r.ph[2]));
    const shooting = []; let shootT = 0.8;
    function curtains(ctx, f, t, W, H, step) {
      for (let k = 0; k < 5; k++) {
        const base = H * (0.07 + 0.065 * k);
        for (let x = 0; x < W; x += step) {
          const y = base + Math.sin(x * 0.004 + t * 0.6 + k * 1.7) * 46 + Math.sin(x * 0.012 - t * 0.9 + k) * 16;
          const h = 170 + 90 * Math.sin(x * 0.006 + t * 0.8 + k * 2);
          const hueIdx = Math.floor(((x / W) * 3 + t * 0.15 + k) % auroraSprites.length);
          ctx.globalAlpha = f * (0.17 + 0.13 * Math.sin(x * 0.02 + t * 2 + k)); ctx.drawImage(auroraSprites[hueIdx], x, y - h * 0.35, step + 1, h);
        }
      }
    }
    function mountains(ctx, f, W, H, hz) {
      for (const r of ridges) {
        ctx.globalAlpha = f; ctx.fillStyle = r.col; ctx.beginPath(); ctx.moveTo(0, hz + 1);
        for (let x = 0; x <= W + 20; x += 20) ctx.lineTo(x, ridgeY(r, x, W, H, hz));
        ctx.lineTo(W, hz + 1); ctx.closePath(); ctx.fill();
      }
      ctx.globalAlpha = f * 0.35; ctx.strokeStyle = 'rgba(150,255,210,1)'; ctx.lineWidth = 1; ctx.beginPath();
      for (let x = 0; x <= W + 20; x += 20) ctx.lineTo(x, ridgeY(ridges[0], x, W, H, hz)); ctx.stroke();
    }
    const sys = FX.add({
      update(dt, t) {
        if (!this.dying) {
          container.style.filter = 'hue-rotate(' + Math.round(Math.sin(t * 0.5) * 35) + 'deg) saturate(1.15)';
          shootT -= dt;
          if (shootT <= 0) { shootT = rnd(1.1, 2.4); const dir = Math.random() < 0.5 ? 1 : -1, a = rnd(0.25, 0.55); shooting.push({ x: rnd(0.15, 0.85) * FX.W, y: rnd(0.03, 0.3) * FX.H, vx: Math.cos(a) * 950 * dir, vy: Math.sin(a) * 950, life: 0.7 }); }
        }
        for (const s of shooting) { s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt; }
        prune(shooting, (s) => s.life > 0);
      },
      draw(ctx, f, t) {
        const W = FX.W, H = FX.H, hz = H * 0.8;
        const sky = ctx.createLinearGradient(0, 0, 0, hz); sky.addColorStop(0, 'rgba(2,6,22,0.8)'); sky.addColorStop(1, 'rgba(8,22,40,0.55)');
        ctx.globalAlpha = f; ctx.fillStyle = sky; ctx.fillRect(0, 0, W, hz);
        for (const s of stars) { ctx.globalAlpha = f * (0.3 + 0.55 * Math.abs(Math.sin(t * 1.5 + s.p))); ctx.fillStyle = '#fff'; ctx.fillRect(s.x * W, s.y * H, s.s, s.s); }
        ctx.globalCompositeOperation = 'lighter'; curtains(ctx, f, t, W, H, 6); ctx.globalCompositeOperation = 'source-over';
        mountains(ctx, f, W, H, hz);
        // le lac : reflet écrasé des voiles et des montagnes
        ctx.globalAlpha = f; ctx.fillStyle = 'rgba(2,5,16,0.88)'; ctx.fillRect(0, hz, W, H - hz);
        ctx.save(); ctx.beginPath(); ctx.rect(0, hz, W, H - hz); ctx.clip();
        ctx.translate(Math.sin(t * 1.3) * 2, hz * 1.26); ctx.scale(1, -0.26);
        ctx.globalCompositeOperation = 'lighter'; curtains(ctx, f * 0.45, t, W, H, 16); ctx.globalCompositeOperation = 'source-over';
        ctx.restore();
        ctx.save(); ctx.beginPath(); ctx.rect(0, hz, W, H - hz); ctx.clip(); ctx.translate(0, hz * 2); ctx.scale(1, -1);
        for (const r of ridges) { ctx.globalAlpha = f * 0.8; ctx.fillStyle = r.col; ctx.beginPath(); ctx.moveTo(0, hz); for (let x = 0; x <= W + 20; x += 20) ctx.lineTo(x, hz - (hz - ridgeY(r, x, W, H, hz)) * 0.6); ctx.lineTo(W, hz); ctx.closePath(); ctx.fill(); }
        ctx.restore();
        ctx.globalAlpha = f * 0.18; ctx.strokeStyle = '#bfffe0'; ctx.lineWidth = 1;
        for (let k = 0; k < 7; k++) { const y = hz + 6 + k * (H - hz) / 7, x0 = (Math.sin(t * 0.7 + k * 2.1) * 0.5 + 0.5) * W * 0.7; ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x0 + W * (0.08 + 0.05 * Math.sin(k)), y); ctx.stroke(); }
        ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
        for (const s of shooting) {
          const sp = Math.hypot(s.vx, s.vy), tx = s.x - (s.vx / sp) * 140, ty = s.y - (s.vy / sp) * 140, g = ctx.createLinearGradient(s.x, s.y, tx, ty);
          g.addColorStop(0, 'rgba(255,255,255,0.95)'); g.addColorStop(1, 'rgba(180,220,255,0)');
          ctx.globalAlpha = f * Math.min(1, s.life * 3); ctx.strokeStyle = g; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(tx, ty); ctx.stroke();
          drawGlow(ctx, '220,240,255', s.x, s.y, 10, f * Math.min(1, s.life * 3));
        }
      }
    }, 'back');
    return () => { FX.kill(sys); resetContainer(); };
  }

  // ---------- ÉPIQUE (refait) : Mer de nuages — coucher de soleil et montgolfière ----------
  function makeCloudWarm(w) {
    const h = w * 0.5, c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
    const puffs = 10 + Math.floor(Math.random() * 6);
    for (let i = 0; i < puffs; i++) {
      const px = rnd(0.16, 0.84) * w, py = rnd(0.45, 0.7) * h, r = rnd(0.14, 0.26) * w;
      const gr = g.createRadialGradient(px, py - r * 0.3, r * 0.1, px, py, r);
      gr.addColorStop(0, 'rgba(255,248,238,0.97)'); gr.addColorStop(0.6, 'rgba(255,214,196,0.62)'); gr.addColorStop(1, 'rgba(240,170,170,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(px, py, r, 0, TAU); g.fill();
    }
    g.globalCompositeOperation = 'source-atop';
    const sh = g.createLinearGradient(0, h * 0.35, 0, h); sh.addColorStop(0, 'rgba(120,70,130,0)'); sh.addColorStop(1, 'rgba(120,70,130,0.45)');
    g.fillStyle = sh; g.fillRect(0, 0, w, h);
    return c;
  }
  function drawBalloon(ctx, x, y, s, f, t) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.rotate(Math.sin(t * 0.9) * 0.05); ctx.globalAlpha = f;
    ctx.strokeStyle = 'rgba(60,40,30,0.85)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(-24, 50); ctx.lineTo(-12, 92); ctx.moveTo(24, 50); ctx.lineTo(12, 92); ctx.moveTo(-8, 58); ctx.lineTo(-4, 92); ctx.moveTo(8, 58); ctx.lineTo(4, 92); ctx.stroke();
    ctx.fillStyle = '#6b3f1c'; ctx.fillRect(-14, 92, 28, 19); ctx.fillStyle = '#a8733a'; ctx.fillRect(-14, 92, 28, 4);
    const env = () => { ctx.beginPath(); ctx.moveTo(0, 62); ctx.bezierCurveTo(-30, 50, -62, 10, -60, -22); ctx.bezierCurveTo(-58, -64, -26, -86, 0, -86); ctx.bezierCurveTo(26, -86, 58, -64, 60, -22); ctx.bezierCurveTo(62, 10, 30, 50, 0, 62); ctx.closePath(); };
    ctx.save(); env(); ctx.clip();
    const COLS = ['#f1bf4f', '#1d356b', '#fff3c4', '#2a4b8f'];
    for (let i = -4; i < 4; i++) {
      ctx.fillStyle = COLS[(i + 8) % 4]; ctx.beginPath();
      const a = i * 15, b = a + 15, bend = (v) => v * 1.25;
      ctx.moveTo(a * 0.15, -90); ctx.quadraticCurveTo(bend(a), -20, a * 0.1, 66); ctx.lineTo(b * 0.1, 66); ctx.quadraticCurveTo(bend(b), -20, b * 0.15, -90); ctx.closePath(); ctx.fill();
    }
    const sh = ctx.createRadialGradient(-22, -42, 4, 0, -10, 92); sh.addColorStop(0, 'rgba(255,255,255,0.4)'); sh.addColorStop(0.45, 'rgba(255,255,255,0)'); sh.addColorStop(1, 'rgba(30,10,40,0.5)');
    ctx.fillStyle = sh; ctx.fillRect(-64, -92, 128, 160);
    ctx.restore();
    ctx.strokeStyle = 'rgba(20,12,30,0.5)'; ctx.lineWidth = 1.5; env(); ctx.stroke();
    const burn = Math.max(0, Math.sin(t * 1.7) - 0.55) * 2.2;
    if (burn > 0) { ctx.globalCompositeOperation = 'lighter'; drawGlow(ctx, '255,180,80', 0, 70, 34, f * burn); drawGlow(ctx, '255,255,220', 0, 74, 8, f * burn); }
    ctx.restore();
  }
  function effectClouds() {
    const clouds = [];
    for (let i = 0; i < 12; i++) { const z = rnd(0.35, 1); clouds.push({ img: makeCloudWarm(Math.round(lerp(170, 430, z))), x: rnd(-0.3, 1) * FX.W, y: rnd(0.05, 0.72) * FX.H, z, sp: lerp(10, 42, z) }); }
    clouds.sort((a, b) => a.z - b.z);
    const birds = Array.from({ length: 7 }, (_, i) => { const row = Math.ceil(i / 2), side = i % 2 ? -1 : 1; return { dx: -row * 26, dy: i ? side * row * 14 : 0, ph: rnd(0, TAU) }; });
    let flock = -120;
    const front = Array.from({ length: 3 }, () => ({ img: makeCloudWarm(560), x: rnd(-0.5, 1) * FX.W, y: rnd(0.6, 0.88) * FX.H, sp: 70 }));
    const sysB = FX.add({
      update(dt) {
        for (const c of clouds) { c.x += c.sp * dt; if (c.x > FX.W + 60) c.x = -c.img.width - 40; }
        flock += 110 * dt; if (flock > FX.W + 260) flock = -120;
      },
      draw(ctx, f, t) {
        const W = FX.W, H = FX.H, sx = W * 0.74, sy = H * 0.6, R = Math.min(W, H) * 0.07;
        const sky = ctx.createLinearGradient(0, 0, 0, H);
        sky.addColorStop(0, 'rgba(36,56,140,0.55)'); sky.addColorStop(0.45, 'rgba(220,110,130,0.38)'); sky.addColorStop(0.72, 'rgba(255,165,90,0.42)'); sky.addColorStop(1, 'rgba(255,200,150,0.3)');
        ctx.globalAlpha = f; ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
        ctx.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 14; i++) {
          const a = (i / 14) * TAU + t * 0.05, L = Math.hypot(W, H), g = ctx.createLinearGradient(sx, sy, sx + Math.cos(a) * L, sy + Math.sin(a) * L);
          g.addColorStop(0, 'rgba(255,210,150,0.16)'); g.addColorStop(1, 'rgba(255,210,150,0)');
          ctx.globalAlpha = f; ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + Math.cos(a - 0.06) * L, sy + Math.sin(a - 0.06) * L); ctx.lineTo(sx + Math.cos(a + 0.06) * L, sy + Math.sin(a + 0.06) * L); ctx.closePath(); ctx.fill();
        }
        drawGlow(ctx, '255,170,100', sx, sy, H * 0.55, f * 0.55); drawGlow(ctx, '255,225,170', sx, sy, R * 3, f * 0.8);
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = f; ctx.fillStyle = '#fff1c9'; ctx.beginPath(); ctx.arc(sx, sy, R, 0, TAU); ctx.fill();
        for (const c of clouds) { ctx.globalAlpha = f * lerp(0.6, 0.97, c.z); ctx.drawImage(c.img, c.x, c.y); }
        ctx.globalAlpha = f * 0.85; ctx.strokeStyle = '#2a1a22'; ctx.lineWidth = 2; ctx.lineCap = 'round';
        for (const b of birds) { const x = flock + b.dx, y = H * 0.2 + b.dy + Math.sin(t * 1.3) * 6, w = Math.sin(t * 9 + b.ph) * 6; ctx.beginPath(); ctx.moveTo(x - 10, y - w); ctx.quadraticCurveTo(x - 4, y - 4, x, y); ctx.quadraticCurveTo(x + 4, y - 4, x + 10, y - w); ctx.stroke(); }
      }
    }, 'back');
    const sysF = FX.add({
      update(dt) { for (const c of front) { c.x += c.sp * dt; if (c.x > FX.W + 60) c.x = -620; } },
      draw(ctx, f, t) {
        const s = clamp(FX.W / 1400, 0.55, 1), bx = lerp(-120 * s, FX.W + 120 * s, t / 12), by = FX.H * 0.3 + Math.sin(t * 0.8) * 22;
        drawBalloon(ctx, bx, by, s, f, t);
        for (const c of front) { ctx.globalAlpha = f * 0.4; ctx.drawImage(c.img, c.x, c.y); }
      }
    });
    return () => { FX.kill(sysB); FX.kill(sysF); };
  }

  // ---------- LÉGENDAIRE (refait) : Tourbillon — il aspire pièces, cartes et points ----------
  function effectVortex() {
    const ps = [], n = Math.round(520 * FX.scale() + 120), COLS = ['241,191,79', '200,120,255', '255,95,162', '255,243,196'];
    const maxR = () => Math.hypot(FX.W, FX.H) * 0.55;
    for (let i = 0; i < n; i++) ps.push({ r: rnd(20, maxR()), a: rnd(0, TAU), rgb: pick(COLS), s: rnd(1, 2.6) });
    const debris = [], arcs = []; let debT = 0, arcT = 0.4, spin = 0;
    const mk = () => ({ r: maxR() * rnd(0.85, 1.02), a: rnd(0, TAU), kind: pick(['coin', 'coin', 'card', 'pts', 'clock']), rot: rnd(0, TAU), vr: rnd(-6, 6), s: rnd(0.85, 1.3), label: pick(['+1', '+10', '×2', '+5', '+100']), suit: pick([['♠', '#141b36'], ['♥', '#c8102e'], ['♦', '#c8102e'], ['♣', '#141b36']]) });
    const omega = (r) => 2.4 * Math.pow(140 / (r + 40), 0.85);
    const sys = FX.add({
      update(dt, t) {
        spin += dt * 0.9;
        if (!this.dying) {
          container.style.rotate = (Math.sin(t * 1.1) * 4 * (1 + t * 0.12)).toFixed(2) + 'deg';
          container.style.scale = (0.97 - Math.min(0.05, t * 0.005) + 0.03 * Math.cos(t * 1.1)).toFixed(3);
          debT -= dt; if (debT <= 0) { debT = 0.16; debris.push(mk()); }
          arcT -= dt;
          if (arcT <= 0) {
            arcT = rnd(0.25, 0.7); const a0 = rnd(0, TAU), a1 = a0 + rnd(1, 2.5), r0 = rnd(40, 110), r1 = rnd(40, 110), pts = [];
            for (let i = 0; i <= 10; i++) { const k = i / 10, a = lerp(a0, a1, k), r = lerp(r0, r1, k) + (i % 10 ? rnd(-14, 14) : 0); pts.push([Math.cos(a) * r, Math.sin(a) * r * 0.85]); }
            arcs.push({ pts, life: 0.2 });
          }
        }
        for (const p of ps) {
          p.pa = p.a; p.pr = p.r;
          p.a += omega(p.r) * dt; p.r -= dt * (25 + 5200 / (p.r + 60));
          if (p.r < 14) { p.r = rnd(0.7, 1) * maxR(); p.a = rnd(0, TAU); p.pa = p.a; p.pr = p.r; }
        }
        for (const d of debris) { d.a += omega(d.r) * dt * 0.9; d.r -= dt * (40 + 9000 / (d.r + 80)); d.rot += d.vr * dt * (1 + 200 / (d.r + 40)); }
        for (const d of debris) if (d.r < 22) { d.dead = true; burstAt(FX.W / 2, FX.H / 2, { n: 6, rgbs: ['255,230,160', '200,140,255'], speed: 220, life: 0.5 }); }
        prune(debris, (d) => !d.dead);
        for (const a of arcs) a.life -= dt; prune(arcs, (a) => a.life > 0);
      },
      draw(ctx, f, t) {
        const cx = FX.W / 2, cy = FX.H / 2, R = maxR();
        ctx.globalAlpha = f * 0.45; ctx.fillStyle = '#0a0014'; ctx.fillRect(0, 0, FX.W, FX.H);
        ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
        for (let arm = 0; arm < 3; arm++) {
          ctx.beginPath();
          for (let r = 24; r < R; r *= 1.08) { const a = arm * (TAU / 3) + spin + 1.7 * Math.log(R / r); ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.85); }
          ctx.globalAlpha = f * 0.16; ctx.strokeStyle = 'rgb(225,160,255)'; ctx.lineWidth = 7; ctx.stroke();
        }
        const bk = {};
        for (const p of ps) { const lv = p.r > 100 ? 2 : p.r > 45 ? 1 : 0, key = p.rgb + lv; (bk[key] || (bk[key] = { rgb: p.rgb, a: [0.25, 0.5, 0.88][lv], l: [] })).l.push(p); }
        ctx.lineWidth = 1.8;
        for (const k in bk) {
          const b = bk[k]; ctx.globalAlpha = f * b.a; ctx.strokeStyle = 'rgb(' + b.rgb + ')'; ctx.beginPath();
          for (const p of b.l) { ctx.moveTo(cx + Math.cos(p.pa) * p.pr, cy + Math.sin(p.pa) * p.pr * 0.85); ctx.lineTo(cx + Math.cos(p.a) * p.r, cy + Math.sin(p.a) * p.r * 0.85); }
          ctx.stroke();
        }
        ctx.globalCompositeOperation = 'source-over';
        for (const d of debris) {
          const k = clamp(d.r / 280, 0.12, 1) * d.s, x = cx + Math.cos(d.a) * d.r, y = cy + Math.sin(d.a) * d.r * 0.85;
          ctx.save(); ctx.translate(x, y); ctx.globalAlpha = f * clamp(d.r / 60, 0, 1);
          if (d.kind === 'coin') {
            ctx.scale(k * Math.max(0.12, Math.abs(Math.cos(d.rot))), k);
            ctx.fillStyle = '#f1bf4f'; ctx.beginPath(); ctx.arc(0, 0, 14, 0, TAU); ctx.fill(); ctx.strokeStyle = '#a87a2a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, 10, 0, TAU); ctx.stroke();
            ctx.fillStyle = '#7a5518'; ctx.font = 'bold 14px Bungee, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('€', 0, 1);
          } else if (d.kind === 'card') {
            ctx.rotate(d.rot); ctx.scale(k, k); ctx.fillStyle = '#fffdf6'; ctx.fillRect(-12, -16, 24, 32); ctx.strokeStyle = '#b9ab8a'; ctx.lineWidth = 1; ctx.strokeRect(-12, -16, 24, 32);
            ctx.fillStyle = d.suit[1]; ctx.font = '18px serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(d.suit[0], 0, 1);
          } else if (d.kind === 'pts') {
            ctx.rotate(d.rot * 0.3); ctx.scale(k, k); ctx.font = '22px Bungee, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            ctx.lineWidth = 5; ctx.strokeStyle = '#0a1026'; ctx.strokeText(d.label, 0, 0); ctx.fillStyle = '#f1bf4f'; ctx.fillText(d.label, 0, 0);
          } else {
            ctx.rotate(d.rot * 0.5); ctx.scale(k, k); ctx.fillStyle = '#fff3c4'; ctx.strokeStyle = '#7a5518'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(0, 0, 15, 0, TAU); ctx.fill(); ctx.stroke();
            ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -10); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(t * 6) * 8, Math.sin(t * 6) * 8); ctx.stroke();
          }
          ctx.restore();
        }
        ctx.globalCompositeOperation = 'lighter';
        for (const a of arcs) {
          [[6, 'rgba(200,140,255,0.35)'], [1.6, 'rgba(255,255,255,1)']].forEach(([w, c]) => { ctx.globalAlpha = f * a.life * 5; ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); for (const p of a.pts) ctx.lineTo(cx + p[0], cy + p[1]); ctx.stroke(); });
        }
        drawGlow(ctx, '200,120,255', cx, cy, 210 + 24 * Math.sin(t * 3), f * 0.75); drawGlow(ctx, '255,255,255', cx, cy, 54, f);
      }
    });
    return () => { FX.kill(sys); resetContainer(); };
  }

  // ---------- RARE : Neige ----------
  const flakeSprites = (function () {
    const out = [];
    for (let v = 0; v < 4; v++) {
      const S = 64, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d');
      g.translate(S / 2, S / 2);
      const gl = g.createRadialGradient(0, 0, 0, 0, 0, S / 2); gl.addColorStop(0, 'rgba(210,230,255,0.5)'); gl.addColorStop(1, 'rgba(210,230,255,0)');
      g.fillStyle = gl; g.beginPath(); g.arc(0, 0, S / 2, 0, TAU); g.fill();
      g.strokeStyle = '#ffffff'; g.lineCap = 'round'; g.lineWidth = 2.2;
      const arm = S * 0.4, b1 = rnd(0.3, 0.5), b2 = rnd(0.6, 0.82), bl = rnd(0.18, 0.3);
      for (let k = 0; k < 6; k++) {
        g.save(); g.rotate((k / 6) * TAU); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -arm);
        [b1, b2].forEach((p, j) => { const L = arm * bl * (j ? 0.7 : 1); g.moveTo(0, -arm * p); g.lineTo(-L, -arm * p - L); g.moveTo(0, -arm * p); g.lineTo(L, -arm * p - L); });
        g.stroke(); g.restore();
      }
      if (v % 2) { g.fillStyle = '#fff'; g.beginPath(); for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU; g.lineTo(Math.cos(a) * 6, Math.sin(a) * 6); } g.fill(); }
      out.push(c);
    }
    return out;
  })();
  function effectSnow() {
    const flakes = [], n = Math.round(220 * FX.scale() + 60), BIN = 8;
    const spawn = (top) => { const z = Math.random(); return { x: rnd(-0.1, 1.1) * FX.W, y: top ? rnd(-FX.H, 0) : -20, z, s: lerp(4, 24, z * z), vy: lerp(30, 110, z), ph: rnd(0, TAU), rot: rnd(0, TAU), vr: rnd(-1, 1), spr: Math.floor(rnd(0, 4)) }; };
    for (let i = 0; i < n; i++) { const p = spawn(true); p.y = rnd(-0.2, 1) * FX.H; flakes.push(p); }
    let ground = [], roof = [], wind = 0;
    const sys = FX.add({
      fadeTime: 1.4,
      update(dt, t) {
        const W = FX.W, H = FX.H, nb = Math.ceil(W / BIN) + 1;
        if (ground.length !== nb) { ground = new Array(nb).fill(0); roof = new Array(nb).fill(0); }
        if (!this.dying) container.style.filter = 'saturate(0.8) brightness(1.04)';
        wind += ((ptr.x / W - 0.5) * 170 + Math.sin(t * 0.4) * 40 - wind) * Math.min(1, dt * 0.8);
        const mr = marquee.getBoundingClientRect(), i0 = Math.max(0, Math.ceil(mr.left / BIN)), i1 = Math.min(nb - 1, Math.floor(mr.right / BIN));
        for (const p of flakes) {
          p.ph += dt * 1.5; p.rot += p.vr * dt;
          p.x += (wind * (0.4 + p.z) + Math.sin(p.ph) * 18) * dt; p.y += p.vy * dt;
          const bi = clamp(Math.round(p.x / BIN), 0, nb - 1);
          let landed = false;
          if (p.z > 0.5 && bi >= i0 && bi <= i1 && p.y > mr.top - roof[bi] && p.y < mr.top + 10) { roof[bi] = Math.min(26, roof[bi] + 3); landed = true; }
          else if (p.y > H - ground[bi]) { ground[bi] = Math.min(H * 0.08, ground[bi] + 3 * (0.5 + p.z)); landed = true; }
          if (landed || p.y > H + 30) { if (this.dying) p.dead = true; else Object.assign(p, spawn(false)); }
          if (p.x > W + 40) p.x = -40; else if (p.x < -40) p.x = W + 40;
        }
        prune(flakes, (p) => !p.dead);
        if (!this.dying) for (let i = 0; i < nb; i++) { ground[i] = Math.min(H * 0.08, ground[i] + dt * rnd(0, 6)); if (i >= i0 && i <= i1) roof[i] = Math.min(26, roof[i] + dt * rnd(0, 4.5)); }
        for (const arr of [ground, roof]) for (let i = 1; i < nb - 1; i++) arr[i] += ((arr[i - 1] + arr[i + 1]) / 2 - arr[i]) * Math.min(1, dt * 3);
        for (let i = 0; i < nb; i++) if (i < i0 || i > i1) roof[i] = 0;
        this.mr = mr; this.i0 = i0; this.i1 = i1;
      },
      draw(ctx, f, t) {
        const W = FX.W, H = FX.H;
        ctx.globalAlpha = f; ctx.fillStyle = 'rgba(14,30,70,0.24)'; ctx.fillRect(0, 0, W, H);
        const Rr = Math.min(W, H) * 0.5;
        for (const [x, y] of [[0, 0], [W, 0], [0, H], [W, H]]) { const g = ctx.createRadialGradient(x, y, 0, x, y, Rr); g.addColorStop(0, 'rgba(230,242,255,0.45)'); g.addColorStop(0.45, 'rgba(210,230,255,0.12)'); g.addColorStop(1, 'rgba(210,230,255,0)'); ctx.fillStyle = g; ctx.fillRect(x - Rr, y - Rr, Rr * 2, Rr * 2); }
        for (const p of flakes) {
          if (p.s < 9) { drawGlow(ctx, '235,245,255', p.x, p.y, p.s, f * (0.5 + p.z)); continue; }
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.globalAlpha = f * 0.95; ctx.drawImage(flakeSprites[p.spr], -p.s, -p.s, p.s * 2, p.s * 2); ctx.restore();
        }
        const pile = (arr, a, b, baseY) => {
          if (b <= a) return;
          ctx.beginPath(); ctx.moveTo(a * BIN, baseY);
          for (let i = a; i <= b; i++) ctx.lineTo(i * BIN, baseY - arr[i]);
          ctx.lineTo(b * BIN, baseY); ctx.closePath();
          const g = ctx.createLinearGradient(0, baseY - 28, 0, baseY); g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#c4d6f2');
          ctx.globalAlpha = f; ctx.fillStyle = g; ctx.fill();
        };
        pile(ground, 0, ground.length - 1, H);
        if (this.mr) pile(roof, this.i0, this.i1, this.mr.top + 2);
        ctx.globalCompositeOperation = 'lighter';
        for (let i = 0; i < ground.length; i += 7) if (ground[i] > 4) { const tw = Math.pow(Math.max(0, Math.sin(t * 3 + i * 1.7)), 8); if (tw > 0.05) drawGlow(ctx, '255,255,255', i * BIN, H - ground[i] + 3, 6, f * tw); }
      }
    });
    return () => { FX.kill(sys); resetContainer(); };
  }

  // ---------- RARE : Bulles de savon ----------
  let bubbleRim = null, bubbleShine = null;
  function bubbleSprites() {
    if (bubbleRim) return;
    const S = 128, r = S / 2 - 2, stops = ['255,110,200', '255,215,110', '110,255,190', '110,170,255', '200,120,255', '255,110,200'];
    bubbleRim = document.createElement('canvas'); bubbleRim.width = bubbleRim.height = S;
    let g = bubbleRim.getContext('2d'); g.translate(S / 2, S / 2);
    let fill;
    if (g.createConicGradient) fill = g.createConicGradient(0, 0, 0); else fill = g.createLinearGradient(-r, -r, r, r);
    stops.forEach((c, i) => fill.addColorStop(i / (stops.length - 1), 'rgba(' + c + ',0.9)'));
    g.fillStyle = fill; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill();
    g.globalCompositeOperation = 'destination-out';
    const hole = g.createRadialGradient(0, 0, 0, 0, 0, r); hole.addColorStop(0, 'rgba(0,0,0,0.96)'); hole.addColorStop(0.62, 'rgba(0,0,0,0.88)'); hole.addColorStop(0.9, 'rgba(0,0,0,0.3)'); hole.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = hole; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill();
    bubbleShine = document.createElement('canvas'); bubbleShine.width = bubbleShine.height = S;
    g = bubbleShine.getContext('2d'); g.translate(S / 2, S / 2);
    g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 1.6; g.beginPath(); g.arc(0, 0, r - 1, 0, TAU); g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.92)'; g.beginPath(); g.ellipse(-r * 0.42, -r * 0.46, r * 0.2, r * 0.1, -0.7, 0, TAU); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.5)'; g.beginPath(); g.ellipse(r * 0.5, r * 0.4, r * 0.1, r * 0.05, -0.7, 0, TAU); g.fill();
  }
  function effectBubbles() {
    bubbleSprites();
    const bubbles = [], pops = [], drops = []; let gustT = 0.1, gustSide = 1, ambT = 0, lx = ptr.x, ly = ptr.y;
    const mk = (x, y, vx, vy, r) => { const life = rnd(5, 9); if (bubbles.length < 80) bubbles.push({ x, y, vx, vy, r, rot: rnd(0, TAU), vr: rnd(-0.8, 0.8), ph: rnd(0, TAU), life, max: life }); };
    function pop(b) {
      b.dead = true; pops.push({ x: b.x, y: b.y, r: b.r, t: 0 });
      const n = Math.round(8 + b.r / 5); for (let i = 0; i < n; i++) { const a = rnd(0, TAU), v = rnd(60, 200); drops.push({ x: b.x + Math.cos(a) * b.r, y: b.y + Math.sin(a) * b.r, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rnd(0.3, 0.6), rgb: pick(['255,170,230', '170,255,220', '170,200,255', '255,240,170']) }); }
    }
    const onDown = (e) => { for (const b of bubbles) if (!b.dead && Math.hypot(b.x - e.clientX, b.y - e.clientY) < b.r + 70) pop(b); };
    document.addEventListener('pointerdown', onDown);
    const sys = FX.add({
      update(dt, t) {
        const W = FX.W, H = FX.H, sc = clamp(W / 1200, 0.6, 1);
        if (!this.dying) {
          gustT -= dt;
          if (gustT <= 0) { gustT = 1.15; gustSide *= -1; const x0 = gustSide < 0 ? 30 : W - 30; for (let i = 0; i < 8; i++) mk(x0, H - rnd(30, 120), -gustSide * rnd(60, 260), -rnd(50, 170), rnd(14, 52) * sc); }
          ambT -= dt; if (ambT <= 0) { ambT = rnd(0.3, 0.7); mk(rnd(0.1, 0.9) * W, H + 40, rnd(-30, 30), -rnd(40, 90), rnd(18, 60) * sc); }
          const md = Math.hypot(ptr.x - lx, ptr.y - ly);
          if (md > 45) { mk(ptr.x, ptr.y, (ptr.x - lx) * 1.2, (ptr.y - ly) * 1.2 - 40, rnd(8, 22) * sc); lx = ptr.x; ly = ptr.y; }
        }
        for (const b of bubbles) {
          b.vy += -14 * dt; b.vx *= Math.exp(-0.5 * dt); b.vy *= Math.exp(-0.25 * dt);
          b.vx += Math.sin(t * 0.7 + b.ph) * 10 * dt; b.vy = Math.max(b.vy, -140);
          b.x += b.vx * dt; b.y += b.vy * dt; b.rot += b.vr * dt; b.life -= dt;
          if (b.life <= 0 && !b.dead) pop(b);
          else if (!b.dead && b.life < b.max - 0.6 && Math.hypot(b.x - ptr.x, b.y - ptr.y) < b.r * 0.85) pop(b);
        }
        prune(bubbles, (b) => !b.dead && b.y > -b.r - 20);
        for (const p of pops) p.t += dt; prune(pops, (p) => p.t < 0.3);
        for (const d of drops) { d.vy += 500 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.life -= dt; } prune(drops, (d) => d.life > 0);
      },
      draw(ctx, f, t) {
        for (const b of bubbles) {
          const w = 1 + 0.05 * Math.sin(t * 3 + b.ph), D = b.r * 2;
          ctx.save(); ctx.translate(b.x, b.y); ctx.scale(w, 2 - w); ctx.globalAlpha = f * Math.min(1, (b.max - b.life) * 3);
          ctx.save(); ctx.rotate(b.rot + t * 0.4); ctx.drawImage(bubbleRim, -b.r, -b.r, D, D); ctx.restore();
          ctx.drawImage(bubbleShine, -b.r, -b.r, D, D); ctx.restore();
        }
        for (const p of pops) { const k = p.t / 0.3; ctx.globalAlpha = f * (1 - k); ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 2 * (1 - k) + 0.5; ctx.setLineDash([4, 6]); ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (1 + 0.5 * k), 0, TAU); ctx.stroke(); }
        ctx.setLineDash([]);
        ctx.globalCompositeOperation = 'lighter';
        for (const d of drops) drawGlow(ctx, d.rgb, d.x, d.y, 4, f * d.life * 2);
      }
    });
    return () => { document.removeEventListener('pointerdown', onDown); FX.kill(sys); };
  }

  // ---------- ÉPIQUE : Hyperespace ----------
  function effectHyper() {
    const n = Math.round(460 * FX.scale() + 120), stars = [], rings = [];
    const COLS = ['255,255,255', '190,215,255', '150,190,255', '215,190,255'];
    const mk = (z) => ({ x: rnd(-1, 1), y: rnd(-1, 1), z, pz: z, rgb: pick(COLS) });
    for (let i = 0; i < n; i++) stars.push(mk(rnd(0.05, 1)));
    let speed = 0.05, jumped = false, flash = 0, ringT = 0, cx = FX.W / 2, cy = FX.H / 2;
    const T_J = 1.6;
    const sys = FX.add({
      fadeTime: 1.2,
      update(dt, t) {
        const k = Math.min(1, dt * 2);
        cx += (FX.W / 2 + (ptr.x - FX.W / 2) * 0.22 - cx) * k; cy += (FX.H / 2 + (ptr.y - FX.H / 2) * 0.22 - cy) * k;
        const target = this.dying ? 0.04 : t < T_J ? 0.05 + t * 0.12 : 1.9;
        speed += (target - speed) * Math.min(1, dt * (t < T_J ? 1.5 : 2.2));
        if (!jumped && t >= T_J && !this.dying) { jumped = true; flash = 1; Shake.add(0.6); }
        flash = Math.max(0, flash - dt * 2);
        for (const s of stars) { s.pz = s.z; s.z -= speed * dt; if (s.z <= 0.03) Object.assign(s, mk(1)); }
        if (jumped && !this.dying) { ringT -= dt; if (ringT <= 0) { ringT = 0.16; rings.push({ z: 1, rgb: pick(['120,170,255', '170,130,255']) }); } }
        for (const r of rings) r.z -= speed * dt; prune(rings, (r) => r.z > 0.04);
        if (!this.dying) container.style.scale = (jumped ? 0.965 + 0.006 * Math.sin(t * 23) : 1 - 0.035 * smooth(0, T_J, t)).toFixed(3);
      },
      draw(ctx, f, t) {
        const W = FX.W, H = FX.H, F = Math.max(W, H) * 0.42, D = Math.hypot(W, H);
        ctx.globalAlpha = f * 0.64; ctx.fillStyle = '#02040f'; ctx.fillRect(0, 0, W, H);
        ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
        for (const r of rings) { const rad = (F * 0.15) / r.z; if (rad > D) continue; ctx.globalAlpha = f * 0.4 * (1 - r.z); ctx.strokeStyle = 'rgb(' + r.rgb + ')'; ctx.lineWidth = 0.6 / r.z + 1; ctx.beginPath(); ctx.arc(cx, cy, rad, 0, TAU); ctx.stroke(); }
        const stretch = 1 + speed * 3, bk = {};
        for (const s of stars) {
          const x = cx + (s.x / s.z) * F, y = cy + (s.y / s.z) * F;
          if (x < -60 || x > W + 60 || y < -60 || y > H + 60) continue;
          const lv = Math.min(3, Math.floor((1.15 - s.z) * 4)), key = s.rgb + lv;
          (bk[key] || (bk[key] = { rgb: s.rgb, lv: Math.max(0, lv), l: [] })).l.push(s, x, y);
        }
        for (const k in bk) {
          const b = bk[k], br = 0.15 + b.lv * 0.28; ctx.globalAlpha = f * br; ctx.strokeStyle = 'rgb(' + b.rgb + ')'; ctx.lineWidth = br * 2.4 + 0.3; ctx.beginPath();
          for (let i = 0; i < b.l.length; i += 3) { const s = b.l[i], x = b.l[i + 1], y = b.l[i + 2], px = cx + (s.x / s.pz) * F, py = cy + (s.y / s.pz) * F; ctx.moveTo(x + (px - x) * stretch, y + (py - y) * stretch); ctx.lineTo(x, y); }
          ctx.stroke();
        }
        drawGlow(ctx, '140,180,255', cx, cy, F * (0.25 + speed * 0.15), f * (0.25 + 0.2 * Math.min(1, speed)));
        drawGlow(ctx, '255,255,255', cx, cy, 30 + speed * 20, f * 0.6);
        ctx.globalCompositeOperation = 'source-over';
        const v = ctx.createRadialGradient(cx, cy, F * 0.6, cx, cy, D * 0.7); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,10,0.6)');
        ctx.globalAlpha = f; ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
        if (flash > 0) { ctx.globalAlpha = f * flash * 0.85; ctx.fillStyle = '#dfe8ff'; ctx.fillRect(0, 0, W, H); }
      }
    });
    return () => { FX.kill(sys); resetContainer(); };
  }

  // ---------- ÉPIQUE : Lanternes célestes ----------
  let lanternSprite = null;
  function makeLantern() {
    const c = document.createElement('canvas'); c.width = 64; c.height = 84; const g = c.getContext('2d');
    g.translate(32, 0);
    const body = () => { g.beginPath(); g.moveTo(-26, 8); g.quadraticCurveTo(0, -2, 26, 8); g.lineTo(19, 70); g.quadraticCurveTo(0, 74, -19, 70); g.closePath(); };
    const gr = g.createLinearGradient(0, 0, 0, 74); gr.addColorStop(0, '#d9622a'); gr.addColorStop(0.55, '#ffb347'); gr.addColorStop(1, '#ffe7a3');
    body(); g.fillStyle = gr; g.fill();
    const core = g.createRadialGradient(0, 62, 1, 0, 58, 26); core.addColorStop(0, 'rgba(255,255,230,0.95)'); core.addColorStop(1, 'rgba(255,220,140,0)');
    g.save(); body(); g.clip(); g.fillStyle = core; g.fillRect(-30, 20, 60, 60); g.restore();
    g.strokeStyle = 'rgba(140,50,10,0.35)'; g.lineWidth = 1.2; g.beginPath(); [-13, 0, 13].forEach((x) => { g.moveTo(x, 5 + Math.abs(x) * 0.1); g.lineTo(x * 0.74, 71); }); g.stroke();
    g.fillStyle = '#7a3a12'; g.fillRect(-19, 69, 38, 3);
    g.fillStyle = '#fff6d0'; g.beginPath(); g.ellipse(0, 77, 3, 5, 0, 0, TAU); g.fill();
    return c;
  }
  function effectLanterns() {
    if (!lanternSprite) lanternSprite = makeLantern();
    const all = [], stars = Array.from({ length: 110 }, () => ({ x: Math.random(), y: Math.random() * 0.7, p: rnd(0, TAU) }));
    const hz = () => FX.H * 0.84;
    const mk = (x, y, z) => ({ x, y, z, vy: -lerp(10, 44, z), ph: rnd(0, TAU), fl: rnd(0, TAU), sz: lerp(10, 58, z) * clamp(FX.W / 1200, 0.65, 1.1) });
    for (let i = 0; i < 30; i++) all.push(mk(rnd(0, FX.W), rnd(0.08, 0.95) * FX.H, i % 3 ? rnd(0, 0.45) : rnd(0.55, 1)));
    let next = 0;
    const onDown = (e) => { all.push(mk(e.clientX, e.clientY, 1)); burstAt(e.clientX, e.clientY, { n: 12, rgb: '255,200,120', speed: 180 }); };
    document.addEventListener('pointerdown', onDown);
    const lx = (L, t) => L.x + Math.sin(t * 0.6 + L.ph) * 16 * (0.3 + L.z);
    const flick = (L, t) => 0.82 + 0.18 * Math.sin(t * 11 + L.fl) * Math.sin(t * 6.3 + L.ph);
    function drawL(ctx, L, f, t) {
      const fl = flick(L, t), x = lx(L, t), w = L.sz, h = (w * 84) / 64;
      ctx.globalCompositeOperation = 'lighter'; drawGlow(ctx, '255,160,70', x, L.y + h * 0.2, w * 2.3, f * 0.55 * fl * (0.4 + 0.6 * L.z));
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = f * (0.55 + 0.45 * L.z) * fl; ctx.drawImage(lanternSprite, x - w / 2, L.y - h / 2, w, h);
    }
    const back = FX.add({
      update(dt) {
        if (!this.dying) {
          next -= dt;
          if (next <= 0) { next = rnd(0.3, 0.6); if (Math.random() < 0.6) all.push(mk(rnd(0.05, 0.95) * FX.W, hz() - rnd(0, 30), rnd(0, 0.45))); else all.push(mk(rnd(0.05, 0.95) * FX.W, FX.H + 40, rnd(0.6, 1))); }
        }
        for (const L of all) { L.y += L.vy * dt; L.sz *= Math.exp(-0.035 * dt); }
        prune(all, (L) => L.y > -80);
        if (all.length > 70) all.splice(0, all.length - 70);
      },
      draw(ctx, f, t) {
        const W = FX.W, H = FX.H, h0 = hz();
        const sky = ctx.createLinearGradient(0, 0, 0, h0); sky.addColorStop(0, 'rgba(8,10,36,0.82)'); sky.addColorStop(0.6, 'rgba(40,24,72,0.62)'); sky.addColorStop(1, 'rgba(150,72,64,0.58)');
        ctx.globalAlpha = f; ctx.fillStyle = sky; ctx.fillRect(0, 0, W, h0);
        for (const s of stars) { ctx.globalAlpha = f * (0.25 + 0.45 * Math.abs(Math.sin(t * 1.2 + s.p))); ctx.fillStyle = '#fff3c4'; ctx.fillRect(s.x * W, s.y * h0, 1.4, 1.4); }
        ctx.globalAlpha = f; ctx.fillStyle = '#0b0a1e'; ctx.beginPath(); ctx.moveTo(0, h0 + 1);
        for (let x = 0; x <= W + 30; x += 30) ctx.lineTo(x, h0 - 18 - 14 * Math.sin(x * 0.006) - 8 * Math.sin(x * 0.019 + 1)); ctx.lineTo(W, h0 + 1); ctx.fill();
        const lake = ctx.createLinearGradient(0, h0, 0, H); lake.addColorStop(0, 'rgba(30,18,46,0.9)'); lake.addColorStop(1, 'rgba(5,6,20,0.92)');
        ctx.fillStyle = lake; ctx.fillRect(0, h0, W, H - h0);
        ctx.globalCompositeOperation = 'lighter';
        const spr = glowSprite('255,170,80');
        for (const L of all) {
          const ry = h0 + (h0 - L.y) * 0.22 + 6; if (ry > H + 20 || ry < h0) continue;
          const x = lx(L, t) + Math.sin(t * 3 + ry * 0.05) * 3, w = L.sz * 1.2;
          ctx.globalAlpha = f * 0.35 * (0.3 + 0.7 * L.z) * flick(L, t); ctx.drawImage(spr, x - w, ry - w * 1.8, w * 2, w * 3.6);
        }
        ctx.globalCompositeOperation = 'source-over';
        for (const L of all) if (L.z < 0.5) drawL(ctx, L, f, t);
      }
    }, 'back');
    const front = FX.add({ draw(ctx, f, t) { for (const L of all) if (L.z >= 0.5) drawL(ctx, L, f, t); } });
    return () => { document.removeEventListener('pointerdown', onDown); FX.kill(back); FX.kill(front); };
  }

  // ---------- LÉGENDAIRE : Kaléidoscope ----------
  function effectKaleido() {
    const parts = [], shards = [], WED = TAU / 12;
    let hue = rnd(0, 360), rot = 0, acc = 0, shT = 0;
    const sys = FX.add({
      fadeTime: 1.2,
      update(dt, t) {
        rot += dt * 0.22; hue += dt * 45;
        const R = Math.hypot(FX.W, FX.H) * 0.5;
        if (!this.dying) {
          acc += dt * (36 * FX.scale() + 12);
          while (acc > 1) { acc--; parts.push({ r: rnd(0, 40), a: rnd(0, WED), vr: rnd(50, 210), va: rnd(-0.35, 0.35), s: rnd(5, 14), h: hue + rnd(-40, 40), life: rnd(2.2, 3.4), max: 3.4 }); }
          const dx = ptr.x - FX.W / 2, dy = ptr.y - FX.H / 2;
          let pa = Math.atan2(dy, dx) - rot; pa = ((pa % (2 * WED)) + 2 * WED) % (2 * WED); if (pa > WED) pa = 2 * WED - pa;
          if (Math.random() < 0.35) parts.push({ r: Math.hypot(dx, dy), a: pa, vr: rnd(-30, 30), va: 0, s: rnd(6, 12), h: hue + 180, life: 1.2, max: 1.2 });
          shT -= dt; if (shT <= 0) { shT = 0.2; shards.push({ r: rnd(20, R * 0.85), a: rnd(0, WED), sz: rnd(18, 70), rot: rnd(0, TAU), vrot: rnd(-1.5, 1.5), vr: rnd(-25, 40), h: hue + rnd(-60, 60), life: rnd(1.8, 2.8), max: 2.8, n: pick([3, 3, 4, 5]) }); }
          container.style.filter = 'hue-rotate(' + Math.round(Math.sin(t * 0.6) * 60) + 'deg) saturate(1.3)';
        }
        for (const p of parts) { p.r += p.vr * dt; p.a = clamp(p.a + p.va * dt, 0, WED); p.life -= dt; }
        prune(parts, (p) => p.life > 0 && p.r < R * 1.1);
        for (const s of shards) { s.r += s.vr * dt; s.rot += s.vrot * dt; s.life -= dt; }
        prune(shards, (s) => s.life > 0);
      },
      draw(ctx, f, t) {
        const W = FX.W, H = FX.H, D = Math.hypot(W, H);
        ctx.globalAlpha = f * 0.74; ctx.fillStyle = '#05030f'; ctx.fillRect(0, 0, W, H);
        ctx.translate(W / 2, H / 2); ctx.rotate(rot);
        ctx.globalCompositeOperation = 'lighter';
        for (let k = 0; k < 6; k++) for (const m of [1, -1]) {
          ctx.save(); ctx.rotate(k * 2 * WED); ctx.scale(1, m);
          for (const s of shards) {
            const life = Math.sin(Math.PI * (1 - s.life / s.max));
            ctx.save(); ctx.translate(Math.cos(s.a) * s.r, Math.sin(s.a) * s.r); ctx.rotate(s.rot);
            ctx.beginPath(); for (let i = 0; i < s.n; i++) { const a = (i / s.n) * TAU; ctx.lineTo(Math.cos(a) * s.sz, Math.sin(a) * s.sz * 0.6); } ctx.closePath();
            ctx.globalAlpha = f * life * 0.16; ctx.fillStyle = 'rgb(' + hueRgb(s.h) + ')'; ctx.fill();
            ctx.globalAlpha = f * life * 0.55; ctx.strokeStyle = 'rgb(' + hueRgb(s.h + 30) + ')'; ctx.lineWidth = 1.5; ctx.stroke();
            ctx.restore();
          }
          for (const p of parts) { const q = p.life / p.max; drawGlow(ctx, hueRgb(p.h), Math.cos(p.a) * p.r, Math.sin(p.a) * p.r, p.s * (0.6 + q), f * Math.min(1, q * 2) * 0.8); }
          ctx.restore();
        }
        drawGlow(ctx, hueRgb(hue), 0, 0, 120 + 20 * Math.sin(t * 3), f * 0.6); drawGlow(ctx, '255,255,255', 0, 0, 28, f * 0.8);
        ctx.globalAlpha = f * 0.08; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1; ctx.beginPath();
        for (let k = 0; k < 12; k++) { ctx.moveTo(0, 0); ctx.lineTo(Math.cos(k * WED) * D, Math.sin(k * WED) * D); } ctx.stroke();
      }
    });
    return () => { FX.kill(sys); resetContainer(); };
  }

  // ---------- LÉGENDAIRE : La Réussite (la cascade de cartes) ----------
  let cardFaces = null;
  function buildCards() {
    const RANKS = ['K', 'Q', 'J', '10', '9', '8', '7', '6', '5', '4', '3', '2', 'A'], SUITS = [['♠', '#141b36'], ['♥', '#c8102e'], ['♣', '#141b36'], ['♦', '#c8102e']];
    const w = 72, h = 100, out = [];
    for (const rk of RANKS) for (const [su, col] of SUITS) {
      const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
      rrect(g, 0.5, 0.5, w - 1, h - 1, 7); g.fillStyle = '#fffdf6'; g.fill(); g.strokeStyle = '#b9ab8a'; g.lineWidth = 1; g.stroke();
      rrect(g, 4, 4, w - 8, h - 8, 4); g.strokeStyle = 'rgba(241,191,79,0.6)'; g.stroke();
      g.fillStyle = col; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = '700 17px "Bricolage Grotesque", sans-serif'; g.fillText(rk, 14, 15); g.font = '14px serif'; g.fillText(su, 14, 30);
      g.save(); g.translate(w - 14, h - 15); g.rotate(Math.PI); g.font = '700 17px "Bricolage Grotesque", sans-serif'; g.fillText(rk, 0, 0); g.font = '14px serif'; g.fillText(su, 0, 15); g.restore();
      g.font = '42px serif'; g.fillText(su, w / 2, h / 2 + 2);
      out.push(c);
    }
    return out;
  }
  function effectSolitaire() {
    if (!cardFaces) cardFaces = buildCards();
    let trail = null, tg = null, tw = 0, th = 0, idx = 0, next = 0.3, fadeAcc = 0;
    const cards = [];
    const dims = () => { const cw = clamp(FX.W * 0.055, 46, 76); return [cw, (cw * 100) / 72]; };
    const pileX = (k) => { const cw = dims()[0]; return FX.W / 2 + (k - 1.5) * (cw + 14) - cw / 2; }, pileY = () => Math.max(14, FX.H * 0.05);
    const launch = (x, y, img) => { const dir = Math.random() < 0.5 ? -1 : 1; cards.push({ x, y, vx: dir * rnd(140, 420), vy: rnd(-420, -60), img }); };
    const onDown = (e) => { const [cw, ch] = dims(); launch(e.clientX - cw / 2, e.clientY - ch / 2, cardFaces[Math.floor(rnd(0, 52))]); };
    document.addEventListener('pointerdown', onDown);
    const sys = FX.add({
      fadeTime: 1,
      update(dt) {
        const W = FX.W, H = FX.H, [cw, ch] = dims();
        if (!trail || tw !== W || th !== H) { trail = document.createElement('canvas'); trail.width = tw = W; trail.height = th = H; tg = trail.getContext('2d'); }
        if (!this.dying) { next -= dt; if (next <= 0) { next = 0.32; launch(pileX(idx % 4), pileY(), cardFaces[idx % 52]); idx++; } }
        for (const c of cards) {
          c.vy += 1500 * dt; c.x += c.vx * dt; c.y += c.vy * dt;
          if (c.y + ch > H) { c.y = H - ch; c.vy = -Math.abs(c.vy) * 0.78; if (Math.abs(c.vy) < 260) c.vy = -rnd(420, 680); }
          tg.drawImage(c.img, c.x, c.y, cw, ch);
        }
        prune(cards, (c) => c.x > -cw - 10 && c.x < W + 10);
        fadeAcc += dt;
        if (fadeAcc > 0.1) { fadeAcc = 0; tg.globalCompositeOperation = 'destination-out'; tg.fillStyle = 'rgba(0,0,0,0.09)'; tg.fillRect(0, 0, W, H); tg.globalCompositeOperation = 'source-over'; }
      },
      draw(ctx, f) {
        const [cw, ch] = dims();
        ctx.globalAlpha = f; if (trail) ctx.drawImage(trail, 0, 0, FX.W, FX.H);
        for (let k = 0; k < 4; k++) {
          const x = pileX(k), y = pileY();
          ctx.globalAlpha = f * 0.92; ctx.fillStyle = 'rgba(16,29,66,0.88)'; ctx.strokeStyle = 'rgba(241,191,79,0.85)'; ctx.lineWidth = 1.5;
          rrect(ctx, x - 4, y - 4, cw + 8, ch + 8, 9); ctx.fill(); ctx.stroke();
          if (!this.dying) { ctx.globalAlpha = f; ctx.drawImage(cardFaces[(idx + ((k - (idx % 4) + 4) % 4)) % 52], x, y, cw, ch); }
        }
        ctx.globalAlpha = f; for (const c of cards) ctx.drawImage(c.img, c.x, c.y, cw, ch);
      }
    });
    return () => { document.removeEventListener('pointerdown', onDown); FX.kill(sys); };
  }

  // ---------- MYTHIQUE : Supernova ----------
  function effectSupernova() {
    const inflow = [], debris = [], puffs = [], rings = [];
    const stars = Array.from({ length: 150 }, () => ({ x: Math.random(), y: Math.random(), p: rnd(0, TAU), s: rnd(0.6, 1.8) }));
    const T_C = 3.2, T_B = 3.9, NEB = ['255,70,150', '80,190,255', '255,160,60', '160,100,255', '255,230,180'];
    let boomed = false, flash = 0, beam = 0, neb = null, nbg = null;
    const C = () => [FX.W / 2, FX.H * 0.45];
    function boom() {
      boomed = true; flash = 1; Shake.add(1);
      const [cx, cy] = C(), n = Math.round(520 * FX.scale() + 140);
      for (let i = 0; i < n; i++) { const a = rnd(0, TAU), v = Math.sqrt(Math.random()) * rnd(500, 1700); debris.push({ x: cx, y: cy, px: cx, py: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v, rgb: pick(NEB), life: rnd(1.4, 3.6), max: 3.6 }); }
      for (let i = 0; i < 70; i++) puffs.push({ a: rnd(0, TAU), d: Math.pow(Math.random(), 0.6) * rnd(0.25, 1), r: rnd(0.08, 0.2), rgb: pick(NEB), va: rnd(-0.05, 0.05), ph: rnd(0, TAU) });
      [0, 0.18, 0.42].forEach((d, i) => rings.push({ t: -d, rgb: i === 1 ? '255,180,120' : '190,225,255', w: 40 - i * 10 }));
    }
    const sys = FX.add({
      fadeTime: 1.4,
      update(dt, t) {
        const [cx, cy] = C(), Rm = Math.hypot(FX.W, FX.H) * 0.6;
        if (!boomed) {
          if (!this.dying) for (let i = 0; i < 3; i++) { const a = rnd(0, TAU), d = Rm * rnd(0.6, 1); inflow.push({ x: cx + Math.cos(a) * d, y: cy + Math.sin(a) * d }); }
          for (const p of inflow) {
            const dx = cx - p.x, dy = cy - p.y, d = Math.hypot(dx, dy) || 1, v = 160 + (70000 / (d + 30)) * (1 + t * 0.4);
            p.px = p.x; p.py = p.y; p.x += ((dx / d) * 0.6 - (dy / d) * 0.8) * v * dt; p.y += ((dy / d) * 0.6 + (dx / d) * 0.8) * v * dt; p.dead = d < 18;
          }
          prune(inflow, (p) => !p.dead);
          if (t > 1.2 && Math.random() < dt * 3) Shake.add(0.05 + t * 0.02);
          if (!this.dying) { container.style.filter = 'brightness(' + (1 - 0.4 * smooth(0, T_C, t)).toFixed(2) + ')'; if (t >= T_B) boom(); }
        } else {
          flash = Math.max(0, flash - dt * 0.9);
          if (!this.dying) container.style.filter = flash > 0.01 ? 'brightness(' + (1 + 0.9 * flash).toFixed(2) + ') saturate(' + (1 + 0.4 * flash).toFixed(2) + ')' : '';
          for (const p of debris) { p.px = p.x; p.py = p.y; p.vx *= Math.exp(-0.9 * dt); p.vy *= Math.exp(-0.9 * dt); p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; }
          prune(debris, (p) => p.life > 0);
          for (const r of rings) r.t += dt; prune(rings, (r) => r.t < 2);
          for (const p of puffs) p.a += p.va * dt;
          beam += dt * 2.4; inflow.length = 0;
        }
      },
      draw(ctx, f, t) {
        const W = FX.W, H = FX.H, [cx, cy] = C(), Rm = Math.hypot(W, H) * 0.6, sc = Math.min(W, H) / 900;
        const dark = boomed ? 0.7 : 0.2 + 0.55 * smooth(0, T_B, t);
        ctx.globalAlpha = f * dark; ctx.fillStyle = '#03020c'; ctx.fillRect(0, 0, W, H);
        for (const s of stars) { ctx.globalAlpha = f * dark * (0.3 + 0.5 * Math.abs(Math.sin(t * 1.3 + s.p))); ctx.fillStyle = '#fff'; ctx.fillRect(s.x * W, s.y * H, s.s, s.s); }
        ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
        if (!boomed) {
          ctx.strokeStyle = 'rgba(255,190,120,1)'; ctx.lineWidth = 1.4; ctx.globalAlpha = f * 0.7; ctx.beginPath();
          for (const p of inflow) if (p.px !== undefined) { ctx.moveTo(p.px, p.py); ctx.lineTo(p.x, p.y); }
          ctx.stroke();
          const grow = smooth(0, T_C, t), shrink = smooth(T_C, T_B, t), beat = 1 + 0.16 * Math.pow(Math.abs(Math.sin(t * (2 + t * 2.2))), 6);
          const rs = lerp(6, 52, grow) * (1 - shrink * 0.96) * beat * sc + 1;
          drawGlow(ctx, '255,200,140', cx, cy, rs * 7, f * (0.5 + 0.5 * grow));
          drawGlow(ctx, '255,245,225', cx, cy, rs * 2.6, f); drawGlow(ctx, '255,255,255', cx, cy, rs * 1.2, f);
          if (shrink > 0) drawGlow(ctx, '180,210,255', cx, cy, 30 * sc + 240 * sc * (1 - shrink), f * shrink);
        } else {
          const tb = t - T_B, grow = easeOutCubic(Math.min(1, tb / 6));
          const q = 4, nw = Math.ceil(W / q), nh = Math.ceil(H / q);
          if (!neb || neb.width !== nw || neb.height !== nh) { neb = document.createElement('canvas'); neb.width = nw; neb.height = nh; nbg = neb.getContext('2d'); }
          nbg.clearRect(0, 0, nw, nh); nbg.globalCompositeOperation = 'lighter';
          for (const p of puffs) { const d = p.d * Rm * (0.15 + 0.85 * grow); drawGlow(nbg, p.rgb, (cx + Math.cos(p.a) * d) / q, (cy + Math.sin(p.a) * d * 0.8) / q, (p.r * Rm * (0.5 + grow)) / q, 0.3 * (0.75 + 0.25 * Math.sin(t * 0.8 + p.ph))); }
          ctx.globalAlpha = f; ctx.drawImage(neb, 0, 0, W, H);
          for (const r of rings) {
            if (r.t < 0) continue;
            const k = r.t / 2, rad = easeOutCubic(k) * Rm * 1.1;
            ctx.globalAlpha = f * (1 - k) * 0.55; ctx.strokeStyle = 'rgb(' + r.rgb + ')'; ctx.lineWidth = r.w * (1 - k) + 1; ctx.beginPath(); ctx.ellipse(cx, cy, rad, rad * 0.8, 0, 0, TAU); ctx.stroke();
            ctx.globalAlpha = f * (1 - k); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
          }
          ctx.lineWidth = 2; const bk = {};
          for (const p of debris) { const lv = Math.min(2, Math.floor((p.life / p.max) * 4.5)), key = p.rgb + lv; (bk[key] || (bk[key] = { rgb: p.rgb, a: [0.35, 0.7, 1][lv], l: [] })).l.push(p); }
          for (const k in bk) { const b = bk[k]; ctx.globalAlpha = f * b.a; ctx.strokeStyle = 'rgb(' + b.rgb + ')'; ctx.beginPath(); for (const p of b.l) { ctx.moveTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03); ctx.lineTo(p.x, p.y); } ctx.stroke(); }
          const pul = smooth(1.2, 2.5, tb);
          if (pul > 0) {
            const L = Rm * 0.9;
            for (const s of [0, Math.PI]) {
              const a = beam + s, g = ctx.createLinearGradient(cx, cy, cx + Math.cos(a) * L, cy + Math.sin(a) * L);
              g.addColorStop(0, 'rgba(200,230,255,0.55)'); g.addColorStop(1, 'rgba(200,230,255,0)');
              ctx.globalAlpha = f * pul; ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a - 0.05) * L, cy + Math.sin(a - 0.05) * L); ctx.lineTo(cx + Math.cos(a + 0.05) * L, cy + Math.sin(a + 0.05) * L); ctx.closePath(); ctx.fill();
            }
            const pp = 0.7 + 0.3 * Math.sin(t * 18); drawGlow(ctx, '200,230,255', cx, cy, 60 * sc * pp + 10, f * pul); drawGlow(ctx, '255,255,255', cx, cy, 14 * sc + 4, f * pul);
          }
        }
        ctx.globalCompositeOperation = 'source-over';
        if (flash > 0) { ctx.globalAlpha = f * flash * flash; ctx.fillStyle = '#fffaf0'; ctx.fillRect(0, 0, W, H); }
      }
    });
    return () => { FX.kill(sys); resetContainer(); };
  }

  // ---------- MYTHIQUE : Décollage — la machine part sans toi, puis revient ----------
  function effectLiftoff() {
    const cab = document.getElementById('cabinet');
    if (!cab) return () => {};
    const r0 = cab.getBoundingClientRect(), cw = r0.width, chh = r0.height, sc = clamp(cw / 700, 0.5, 1.1);
    const smoke = [], fire = [], nozzles = [0.22, 0.5, 0.78];
    const T_LIFT = 2.4, T_BACK = 7.4, DESC = 4.4;
    let y = 0, vy = 0, rot = 0, launched = false, back = false, landed = false, landT = 0, startY = 0;
    cab.style.transition = 'none';
    const sys = FX.add({
      update(dt, t) {
        if (this.dying) return;
        const r = cab.getBoundingClientRect(), base = r.bottom;
        const puff = (n, spread, gy) => { for (let i = 0; i < n; i++) smoke.push({ x: r.left + cw * pick(nozzles) + rnd(-12, 12), y: Math.min(gy, FX.H - 6), vx: rnd(-1, 1) * spread, vy: rnd(-40, 30), r: rnd(14, 30) * sc, life: rnd(1.4, 2.6), max: 2.6, c: pick(['210,205,200', '180,178,186', '235,228,215']) }); };
        if (t < T_LIFT) {
          if (t > 0.5) Shake.add(dt * (0.12 + t * 0.22));
          if (t > 1.2) puff(1 + Math.floor(t), 130, base);
        } else if (t < T_BACK) {
          if (!launched) { launched = true; Shake.add(0.7); puff(40, 460, base); }
          vy -= (700 + (t - T_LIFT) * 1600) * dt; y += vy * dt;
          const minY = -(r0.bottom + 300); if (y < minY) { y = minY; vy = 0; }
          if (base > -60) { for (const k of nozzles) for (let i = 0; i < 3; i++) fire.push({ x: r.left + cw * k + rnd(-8, 8) * sc, y: base, vx: rnd(-40, 40), vy: rnd(500, 900), life: rnd(0.25, 0.5), max: 0.5, s: rnd(16, 30) * sc }); if (base < FX.H + 400) puff(3, 280, FX.H); }
        } else {
          if (!back) { back = true; startY = -(r0.bottom + chh * 0.7 + 60); }
          const k = clamp((t - T_BACK) / DESC, 0, 1);
          y = lerp(startY, 0, 1 - (1 - k) * (1 - k)); rot = Math.sin(t * 1.7) * 4 * (1 - k);
          if (k >= 1 && !landed) { landed = true; landT = t; rot = 0; Shake.add(0.45); puff(26, 320, base); }
        }
        cab.style.translate = '0 ' + y.toFixed(1) + 'px'; cab.style.rotate = rot.toFixed(2) + 'deg';
        for (const p of smoke) { p.vx *= Math.exp(-1.2 * dt); p.vy = p.vy * Math.exp(-1.2 * dt) - 14 * dt; p.x += p.vx * dt; p.y = Math.min(FX.H - 6, p.y + p.vy * dt); p.r += 26 * dt; p.life -= dt; }
        prune(smoke, (p) => p.life > 0);
        for (const p of fire) { p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; }
        prune(fire, (p) => p.life > 0);
      },
      draw(ctx, f, t) {
        const W = FX.W, H = FX.H, r = cab.getBoundingClientRect();
        ctx.globalCompositeOperation = 'lighter';
        if (t > 1.6 && t < T_BACK && r.bottom > -80) {
          const pow = t < T_LIFT ? 0.5 * smooth(1.6, T_LIFT, t) : 1;
          for (const k of nozzles) {
            const nx = r.left + cw * k;
            drawGlow(ctx, '255,200,120', nx, r.bottom + 10, 60 * sc * pow, f * pow);
            for (let j = 0; j < 6; j++) drawGlow(ctx, '255,' + (235 - j * 28) + ',' + (170 - j * 26), nx, r.bottom + j * 26 * sc * pow, (24 - j * 2.5) * sc, f * pow * (1 - j / 7));
          }
        }
        for (const p of fire) { const k = 1 - p.life / p.max; drawGlow(ctx, k < 0.3 ? '255,240,200' : k < 0.6 ? '255,170,70' : '255,90,40', p.x, p.y, p.s * (1 + k), f * (1 - k) * 0.8); }
        ctx.globalCompositeOperation = 'source-over';
        for (const p of smoke) drawGlow(ctx, p.c, p.x, p.y, p.r * 2, f * 0.6 * Math.min(1, (p.life / p.max) * 1.5));
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        if (t < T_LIFT + 0.6) {
          const idx = Math.min(3, Math.floor(t / 0.8)), lab = idx < 3 ? String(3 - idx) : 'Décollage !', lt = t - idx * 0.8;
          const s2 = easeOutBack(Math.min(1, lt / 0.3)), a = idx < 3 ? 1 - smooth(0.55, 0.8, lt) : 1 - smooth(0.3, 0.6, lt);
          ctx.save(); ctx.translate(W / 2, H * 0.22); ctx.scale(s2, s2); ctx.globalAlpha = f * a;
          ctx.font = Math.round(Math.min(W * (idx < 3 ? 0.2 : 0.1), 150)) + 'px Bungee, sans-serif';
          ctx.lineWidth = 10; ctx.lineJoin = 'round'; ctx.strokeStyle = '#0a1026'; ctx.strokeText(lab, 0, 0); ctx.fillStyle = '#f1bf4f'; ctx.fillText(lab, 0, 0); ctx.restore();
        }
        const gone = smooth(T_LIFT + 1.2, T_LIFT + 1.8, t) * (1 - smooth(T_BACK + 0.6, T_BACK + 1.4, t));
        if (gone > 0) {
          const fs = Math.round(Math.min(W * 0.065, 46));
          ctx.globalAlpha = f * gone; ctx.font = fs + 'px Bungee, sans-serif'; ctx.lineWidth = 8; ctx.lineJoin = 'round'; ctx.strokeStyle = '#0a1026';
          ctx.strokeText('La machine est partie.', W / 2, H * 0.42); ctx.fillStyle = '#f1bf4f'; ctx.fillText('La machine est partie.', W / 2, H * 0.42);
          ctx.font = '600 ' + Math.round(fs * 0.6) + 'px "Bricolage Grotesque", sans-serif'; ctx.fillStyle = '#fff3c4'; ctx.fillText('Toi aussi, tu peux.', W / 2, H * 0.42 + fs * 1.3);
        }
        if (back) {
          const col = landed ? smooth(0, 1.2, t - landT) : 0;
          if (col < 1) {
            ctx.save(); ctx.translate(r.left + r.width / 2, r.top + r.height / 2); ctx.rotate((rot * Math.PI) / 180);
            const room = clamp(r0.top, 70, 400), top = -chh / 2, R = cw * 0.5, gap = clamp(room * 0.42, 28, cw * 0.3), hh = clamp(room * 0.46, 30, R * 0.5) * (1 - col * 0.7), py = top - gap + col * gap * 0.8;
            ctx.globalAlpha = f * (1 - col);
            ctx.strokeStyle = 'rgba(241,191,79,0.8)'; ctx.lineWidth = 1.5; ctx.beginPath();
            for (let i = 0; i <= 6; i++) { const px = -R + (2 * R * i) / 6; ctx.moveTo(px, py); ctx.lineTo(i <= 3 ? -cw * 0.36 : cw * 0.36, top); }
            ctx.stroke();
            ctx.save(); ctx.beginPath(); ctx.ellipse(0, py, R, hh, 0, Math.PI, TAU);
            for (let i = 6; i > 0; i--) { const x0 = -R + (2 * R * i) / 6, x1 = -R + (2 * R * (i - 1)) / 6; ctx.quadraticCurveTo((x0 + x1) / 2, py - hh * 0.14, x1, py); }
            ctx.closePath(); ctx.clip();
            for (let i = 0; i < 6; i++) { ctx.fillStyle = i % 2 ? '#1d356b' : '#f1bf4f'; ctx.fillRect(-R + (2 * R * i) / 6, py - hh - 2, (2 * R) / 6 + 1, hh + 4); }
            const sh = ctx.createLinearGradient(0, py - hh, 0, py); sh.addColorStop(0, 'rgba(255,255,255,0.3)'); sh.addColorStop(1, 'rgba(10,16,38,0.35)');
            ctx.fillStyle = sh; ctx.fillRect(-R, py - hh - 2, 2 * R, hh + 4);
            ctx.restore(); ctx.restore();
          }
        }
      }
    });
    return () => {
      FX.kill(sys);
      cab.style.transition = 'translate 0.7s cubic-bezier(.34,1.4,.64,1), rotate 0.7s ease, filter 1.2s ease';
      cab.style.translate = ''; cab.style.rotate = '';
      setTimeout(() => { cab.style.transition = ''; }, 760);
    };
  }

  // ======================================================================
  //  CINÉMATIQUES — 20 courts-métrages de 19 secondes
  //  Grammaire commune : bandes noires, carton-titre, sous-titres, « Fin ».
  // ======================================================================
  const CINE_LEN = 19.2, SCENE_END = 17.2, CINE_RUNS = {};
  const F_SIGN = 'Bungee, sans-serif', F_TEXT = '"Bricolage Grotesque", sans-serif', F_MONO = '"Courier Prime", monospace';
  let grainTile = null;
  function getGrain() {
    if (grainTile) return grainTile;
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), im = g.createImageData(128, 128);
    for (let i = 0; i < im.data.length; i += 4) { const v = Math.random() * 255; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255; }
    g.putImageData(im, 0, 0); return (grainTile = c);
  }
  function setFont(ctx, text, weight, family, size, maxW) {
    ctx.font = weight + ' ' + size + 'px ' + family;
    const w = ctx.measureText(text).width;
    if (w > maxW) { size = Math.max(9, Math.floor((size * maxW) / w)); ctx.font = weight + ' ' + size + 'px ' + family; }
    return size;
  }
  function mixHex(a, b, k) {
    const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16), m = (s) => Math.round(lerp((pa >> s) & 255, (pb >> s) & 255, clamp(k, 0, 1)));
    return 'rgb(' + m(16) + ',' + m(8) + ',' + m(0) + ')';
  }
  // couleur interpolée sur une suite d'étapes [[k, '#hex'], ...]
  function ramp(stops, k) {
    for (let i = 1; i < stops.length; i++) if (k <= stops[i][0]) return mixHex(stops[i - 1][1], stops[i][1], (k - stops[i - 1][0]) / (stops[i][0] - stops[i - 1][0]));
    return stops[stops.length - 1][1];
  }
  function vgrad(ctx, y0, y1, stops) { const g = ctx.createLinearGradient(0, y0, 0, y1); for (const [o, c] of stops) g.addColorStop(o, c); return g; }
  function noise1(x, s) { return Math.sin(x * 1.7 + s) * 0.5 + Math.sin(x * 3.1 + s * 2.3) * 0.3 + Math.sin(x * 7.3 + s * 4.1) * 0.2; }
  function ridge(ctx, x0, x1, baseY, amp, freq, seed, bottom, fill, step) {
    step = step || 10; ctx.beginPath(); ctx.moveTo(x0, bottom);
    for (let x = x0; x <= x1 + step; x += step) ctx.lineTo(x, baseY - amp * (0.5 + 0.5 * noise1(x * freq, seed)));
    ctx.lineTo(x1 + step, bottom); ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
  }
  function mkStars(n) { return Array.from({ length: n }, () => ({ x: Math.random(), y: Math.random(), s: rnd(0.6, 1.9), p: rnd(0, TAU) })); }
  function drawStars(ctx, stars, W, H, t, a, ox, oy) {
    if (a <= 0) return; ctx.fillStyle = '#fff';
    for (const s of stars) { ctx.globalAlpha = a * (0.3 + 0.7 * Math.abs(Math.sin(t * 1.1 + s.p))); ctx.fillRect((((s.x * W + (ox || 0)) % W) + W) % W, s.y * H + (oy || 0), s.s, s.s); }
    ctx.globalAlpha = 1;
  }
  // immeubles : [{x, w, h, wins:[{x, y, off}]}]
  function mkCity(W, x0, x1, hMin, hMax, gap) {
    const out = []; let x = x0;
    while (x < x1) {
      const w = rnd(0.035, 0.09) * W, h = rnd(hMin, hMax), wins = [];
      for (let wy = 10; wy < h - 8; wy += 13) for (let wx = 6; wx < w - 8; wx += 10) if (Math.random() < 0.55) wins.push({ x: wx, y: wy, off: Math.random(), c: Math.random() });
      out.push({ x, w, h, wins, ant: Math.random() < 0.25 }); x += w + rnd(0, gap || 4);
    }
    return out;
  }
  function drawCity(ctx, city, baseY, fill, winCol, winA, t, offK) {
    ctx.fillStyle = fill;
    for (const b of city) { ctx.fillRect(b.x, baseY - b.h, b.w, b.h + 2); if (b.ant) ctx.fillRect(b.x + b.w / 2 - 1, baseY - b.h - 18, 2, 18); }
    if (winA <= 0) return;
    ctx.fillStyle = winCol;
    for (const b of city) for (const w of b.wins) { if (offK !== undefined && w.off < offK) continue; ctx.globalAlpha = winA * (0.55 + 0.45 * w.c); ctx.fillRect(b.x + w.x, baseY - b.h + w.y, 5, 6); }
    ctx.globalAlpha = 1;
  }
  function cam(ctx, W, H, z, cx, cy) { ctx.translate(W / 2, H / 2); ctx.scale(z, z); ctx.translate(-cx, -cy); }
  // pictogramme du coureur des panneaux de sortie (y = pieds, s = hauteur)
  function runner(ctx, x, y, s, dir, col, ph) {
    ctx.save(); ctx.translate(x, y); ctx.scale((dir * s) / 100, s / 100);
    ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = 11;
    const sw = Math.sin(ph || 0) * 0.35;
    ctx.beginPath(); ctx.arc(10, -88, 9, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.moveTo(5, -72); ctx.lineTo(-4, -40); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-4, -40); ctx.lineTo(-18 + sw * 20, -20); ctx.lineTo(-26, 0); ctx.moveTo(-4, -40); ctx.lineTo(12 - sw * 20, -18); ctx.lineTo(28, -10); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(3, -66); ctx.lineTo(-16, -56); ctx.lineTo(-24, -66); ctx.moveTo(3, -66); ctx.lineTo(18, -54); ctx.lineTo(30, -60); ctx.stroke();
    ctx.restore();
  }
  // panneau vert « SORTIE »
  function exitSign(ctx, x, y, w, text, arrow, glow) {
    const h = w * 0.34;
    if (glow) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; drawGlow(ctx, '40,220,120', x + w / 2, y + h / 2, w * 0.9, glow); ctx.restore(); }
    ctx.globalAlpha = 1; rrect(ctx, x, y, w, h, h * 0.16); ctx.fillStyle = '#00843f'; ctx.fill(); ctx.lineWidth = Math.max(1.5, w * 0.02); ctx.strokeStyle = '#e9fff1'; ctx.stroke();
    runner(ctx, x + h * 0.55, y + h * 0.86, h * 0.72, 1, '#ffffff', 0.6);
    ctx.fillStyle = '#ffffff'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    setFont(ctx, text + (arrow ? ' ' + arrow : ''), '400', F_SIGN, Math.round(h * 0.42), w - h * 1.15);
    ctx.fillText(text + (arrow ? ' ' + arrow : ''), x + h * 1.0, y + h * 0.53);
  }
  // le gros bouton rouge du site
  function bigButton(ctx, x, y, r, press) {
    ctx.save(); ctx.translate(x, y);
    const ring = ctx.createLinearGradient(0, -r * 1.25, 0, r * 1.25); ring.addColorStop(0, '#fff3c4'); ring.addColorStop(0.4, '#f1bf4f'); ring.addColorStop(1, '#7a5518');
    ctx.fillStyle = ring; ctx.beginPath(); ctx.arc(0, 0, r * 1.22, 0, TAU); ctx.fill();
    const b = ctx.createRadialGradient(-r * 0.3, -r * 0.35 + (press || 0), r * 0.1, 0, 0, r); b.addColorStop(0, '#ff6a6f'); b.addColorStop(0.6, '#d81e2b'); b.addColorStop(1, '#7a0a12');
    ctx.fillStyle = b; ctx.beginPath(); ctx.arc(0, press || 0, r, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.ellipse(-r * 0.32, -r * 0.42, r * 0.34, r * 0.18, -0.5, 0, TAU); ctx.fill();
    ctx.restore();
  }
  // flèche de souris
  function cursorArrow(ctx, x, y, s, rot, fill) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot || 0); ctx.scale(s / 24, s / 24);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 22); ctx.lineTo(5.5, 17); ctx.lineTo(9.5, 26); ctx.lineTo(13, 24.5); ctx.lineTo(9, 15.5); ctx.lineTo(16, 15.5); ctx.closePath();
    ctx.fillStyle = fill || '#ffffff'; ctx.fill(); ctx.lineWidth = 1.6; ctx.strokeStyle = '#0a1026'; ctx.stroke(); ctx.restore();
  }
  function bolt(ctx, x0, y0, x1, y1, a, spread) {
    const pts = [[x0, y0]], n = 12;
    for (let i = 1; i < n; i++) { const k = i / n; pts.push([lerp(x0, x1, k) + rnd(-1, 1) * (spread || 30), lerp(y0, y1, k) + rnd(-6, 6)]); }
    pts.push([x1, y1]);
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineJoin = 'round';
    [[8, 'rgba(160,190,255,0.35)'], [2.2, 'rgba(255,255,255,1)']].forEach(([w, c]) => { ctx.globalAlpha = a; ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.stroke(); });
    ctx.restore();
  }
  const exitRect = () => { const q = document.getElementById('quitBtn'); const r = q && q.getBoundingClientRect(); return r && r.width ? r : { left: FX.W - 150, top: 18, width: 130, height: 48, right: FX.W - 20, bottom: 66 }; };

  // spec : { genre, subs: [[début, fin, texte]], subFont, init(W,H,meta), update(dt,t,W,H), draw(ctx,t,W,H), cleanup() }
  function film(spec) {
    return function (meta) {
      meta = meta || {};
      const st = { trauma: 0, meta };
      st.quake = (a) => { if (!deps.motionReduced()) st.trauma = Math.min(1, st.trauma + a); };
      if (spec.init) spec.init.call(st, FX.W, FX.H, meta);
      const scene = FX.add({
        fadeTime: 0.4,
        update(dt, t) { st.trauma = Math.max(0, st.trauma - dt * 1.4); if (spec.update) spec.update.call(st, dt, t, FX.W, FX.H); },
        draw(ctx, f, t) {
          if (t < 0.45 || t > SCENE_END + 0.05) return;
          const q = st.trauma * st.trauma;
          if (q > 0) ctx.translate(Math.sin(t * 61) * 20 * q, Math.cos(t * 47) * 14 * q);
          spec.draw.call(st, ctx, t, FX.W, FX.H);
        }
      });
      const chrome = FX.add({
        fadeTime: 0.4,
        draw(ctx, f, t) {
          const W = FX.W, H = FX.H, L = CINE_LEN;
          if (t > 0.45 && t < SCENE_END) {
            const v = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.hypot(W, H) * 0.62);
            v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.55)');
            ctx.globalAlpha = f; ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
            if (!st.grainPat) st.grainPat = ctx.createPattern(getGrain(), 'repeat');
            ctx.save(); ctx.translate(rnd(-64, 0), rnd(-64, 0)); ctx.globalAlpha = f * 0.05; ctx.fillStyle = st.grainPat; ctx.fillRect(0, 0, W + 64, H + 64); ctx.restore();
          }
          const black = t < 2.6 ? smooth(0, 0.5, t) : t < 3.6 ? 1 - smooth(2.6, 3.6, t) : t < SCENE_END - 0.8 ? 0 : t < L - 1.1 ? smooth(SCENE_END - 0.8, SCENE_END, t) : 1 - smooth(L - 1.1, L - 0.3, t);
          if (black > 0) { ctx.globalAlpha = f * black; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); }
          const bh = H * 0.11 * smooth(0, 0.9, t) * (1 - smooth(L - 1.2, L - 0.3, t));
          ctx.globalAlpha = f; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, bh); ctx.fillRect(0, H - bh, W, bh);
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          // carton-titre
          const ta = smooth(0.6, 1.2, t) * (1 - smooth(2.7, 3.3, t));
          if (ta > 0) {
            const cy = H * 0.46, big = Math.min(W * 0.08, 74), mw = W * 0.86;
            ctx.globalAlpha = f * ta; ctx.fillStyle = '#c9b98f';
            setFont(ctx, 'Tu cliqueras quand même présente', 'italic 500', F_TEXT, Math.round(clamp(W * 0.018, 12, 18)), mw);
            ctx.fillText('Tu cliqueras quand même présente', W / 2, cy - big * 1.05);
            const s = 1 + 0.06 * (1 - smooth(0.6, 3.2, t));
            ctx.save(); ctx.translate(W / 2, cy); ctx.scale(s, s);
            setFont(ctx, meta.title || '', '400', F_SIGN, Math.round(big), mw);
            ctx.shadowColor = 'rgba(241,191,79,0.55)'; ctx.shadowBlur = 24; ctx.fillStyle = '#f1bf4f'; ctx.fillText(meta.title || '', 0, 0); ctx.restore();
            const lw = Math.min(W * 0.4, 360) * smooth(0.9, 1.9, t);
            ctx.globalAlpha = f * ta; ctx.fillStyle = '#f1bf4f'; ctx.fillRect(W / 2 - lw / 2, cy + big * 0.62, lw, 1.5);
            ctx.fillStyle = '#e8e0c8'; setFont(ctx, spec.genre, '400', F_MONO, Math.round(clamp(W * 0.02, 13, 19)), mw); ctx.fillText(spec.genre, W / 2, cy + big * 0.98);
            const tag = 'Évent cinématique' + (meta.isNew ? ' · nouveau succès' : '');
            ctx.fillStyle = '#8fdcff'; setFont(ctx, tag, '700', F_TEXT, Math.round(clamp(W * 0.014, 11, 14)), mw); ctx.fillText(tag, W / 2, cy + big * 1.4);
          }
          // sous-titres, tapés à la machine
          const fs0 = Math.round(clamp(W * 0.021, 13, 22)), sy = bh > fs0 * 2.2 ? H - bh / 2 : H - fs0 * 2;
          for (const [a, b, txt] of spec.subs || []) {
            if (t < a || t > b + 0.4) continue;
            const n = Math.min(txt.length, Math.floor((t - a) * 42)), shown = txt.slice(0, n);
            ctx.globalAlpha = f * smooth(a, a + 0.15, t) * (1 - smooth(b, b + 0.4, t));
            setFont(ctx, txt, spec.subFont ? '400' : '600', spec.subFont || F_TEXT, fs0, W * 0.92);
            ctx.fillStyle = '#f3ecd6'; ctx.textAlign = 'left';
            const full = ctx.measureText(txt).width; ctx.fillText(shown, W / 2 - full / 2, sy); ctx.textAlign = 'center';
          }
          // fin
          const fa = smooth(SCENE_END - 0.1, SCENE_END + 0.5, t) * (1 - smooth(L - 1.4, L - 0.7, t));
          if (fa > 0) {
            ctx.globalAlpha = f * fa; ctx.fillStyle = '#e8e0c8';
            setFont(ctx, '— Fin —', '700', F_MONO, Math.round(clamp(W * 0.045, 24, 44)), W * 0.8); ctx.fillText('— Fin —', W / 2, H * 0.46);
            ctx.fillStyle = '#3fd17a'; setFont(ctx, 'La sortie est en haut à droite.', '600', F_TEXT, Math.round(clamp(W * 0.018, 12, 17)), W * 0.86); ctx.fillText('La sortie est en haut à droite.', W / 2, H * 0.46 + clamp(W * 0.05, 30, 48));
          }
        }
      });
      return () => { FX.kill(scene); FX.kill(chrome); if (spec.cleanup) spec.cleanup.call(st); };
    };
  }

  // ---------- 1. Le Dernier Clic (western) ----------
  function cowboy(ctx, x, y, s, dir, col, hat) {
    ctx.save(); ctx.translate(x, y); ctx.scale((dir * s) / 100, s / 100); ctx.fillStyle = col;
    ctx.beginPath(); ctx.moveTo(-14, 0); ctx.lineTo(-8, -46); ctx.lineTo(8, -46); ctx.lineTo(14, 0); ctx.lineTo(7, 0); ctx.lineTo(0, -34); ctx.lineTo(-7, 0); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-16, -40); ctx.lineTo(-13, -78); ctx.quadraticCurveTo(0, -84, 13, -78); ctx.lineTo(17, -40); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(10, -76); ctx.lineTo(21, -56); ctx.lineTo(19, -45); ctx.lineTo(14, -46); ctx.lineTo(15, -56); ctx.lineTo(7, -70); ctx.fill();
    ctx.beginPath(); ctx.arc(0, -89, 7, 0, TAU); ctx.fill();
    if (hat) {
      ctx.save(); ctx.translate(hat.x, hat.y); ctx.rotate(hat.r);
      ctx.beginPath(); ctx.ellipse(0, -95, 17, 3.2, 0, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-8, -95); ctx.quadraticCurveTo(-9, -108, 0, -106); ctx.quadraticCurveTo(9, -108, 8, -95); ctx.fill(); ctx.restore();
    }
    ctx.restore();
  }
  const cineWestern = film({
    genre: 'Un western',
    subs: [[4, 7, 'Midi pile. Deux silhouettes, une seule ville.'], [7.3, 10.3, "D'un côté, toi. De l'autre… la sortie."], [10.9, 13.8, 'La sortie a dégainé la première.'], [14.1, 16.9, "Elle t'attend en haut à droite, cowboy."]],
    init() {
      this.dust = Array.from({ length: 70 }, () => ({ x: Math.random(), y: rnd(0.6, 1), s: rnd(1, 3), v: rnd(0.01, 0.05) }));
      this.weed = { x: -0.1, y: 0, vy: 0, rot: 0 }; this.hat = { x: 0, y: 0, r: 0, vx: 0, vy: 0 }; this.cur = { x: 0, y: 0, vx: 0, vy: 0, r: 0 };
      this.flash = 0; this.shot = false;
      this.mesas = [[-0.1, 0.18, 0.2], [0.12, 0.34, 0.13], [0.62, 0.8, 0.17], [0.78, 1.1, 0.24]];
    },
    update(dt, t) {
      for (const d of this.dust) { d.x += d.v * dt; if (d.x > 1.05) d.x = -0.05; }
      const w = this.weed; w.x += dt * 0.085; w.rot += dt * 4; w.vy += 900 * dt; w.y += w.vy * dt; if (w.y > 0) { w.y = 0; w.vy = -rnd(140, 240); }
      if (!this.shot && t > 13.4) { this.shot = true; this.flash = 1; this.quake(0.8); Object.assign(this.hat, { vx: -60, vy: -190 }); Object.assign(this.cur, { vx: -40, vy: -160 }); }
      this.flash = Math.max(0, this.flash - dt * 2);
      if (this.shot) for (const o of [this.hat, this.cur]) { o.vy += 260 * dt; o.x += o.vx * dt; o.y = Math.min(o === this.hat ? 95 : 70, o.y + o.vy * dt); o.r += dt * (o.y >= 70 ? 0 : 6); }
    },
    draw(ctx, t, W, H) {
      const u = t - 3, hz = H * 0.64, lx = W * 0.27, rx = W * 0.73, fy = hz + H * 0.17, fs = H * 0.24;
      let z = 1 + Math.max(0, u) * 0.012, cx = W / 2, cy = H / 2;
      if (u > 4.3 && u < 6.3) { z = 2; cx = lx; cy = fy - fs * 0.62; }
      else if (u > 6.3 && u < 8.3) { z = 2; cx = rx; cy = fy - fs * 0.62; }
      else if (u > 8.3 && u < 10.4) { z = 1.3 + (u - 8.3) * 0.28; cx = W / 2; cy = fy - fs * 0.5; }
      ctx.save(); cam(ctx, W, H, z, cx, cy);
      ctx.fillStyle = vgrad(ctx, -H * 0.3, hz, [[0, '#17123c'], [0.45, '#5c2a5c'], [0.78, '#de7438'], [1, '#f7c65c']]); ctx.fillRect(-W, -H, W * 3, hz + H + 2);
      const sx = W * 0.5, sy = hz - H * 0.05, sr = Math.min(W, H) * 0.17;
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; drawGlow(ctx, '255,180,100', sx, sy, sr * 3.4, 0.55); ctx.restore();
      ctx.fillStyle = '#ffe2a0';
      for (let y = -sr; y < Math.min(sr, hz - sy); y += 3) { const w = Math.sqrt(Math.max(0, sr * sr - y * y)), off = Math.sin(y * 0.16 + t * 7) * (y > 0 ? 3 : 1); ctx.fillRect(sx - w + off, sy + y, w * 2, 3.3); }
      ctx.fillStyle = '#4a1d3a';
      for (const [a, b, hh] of this.mesas) { const x0 = a * W, x1 = b * W, top = hz - hh * H; ctx.beginPath(); ctx.moveTo(x0, hz + 1); ctx.lineTo(x0 + (x1 - x0) * 0.12, top + 8); ctx.lineTo(x0 + (x1 - x0) * 0.2, top); ctx.lineTo(x1 - (x1 - x0) * 0.22, top); ctx.lineTo(x1 - (x1 - x0) * 0.1, top + 10); ctx.lineTo(x1, hz + 1); ctx.fill(); }
      ctx.fillStyle = vgrad(ctx, hz, H * 1.3, [[0, '#9a5230'], [0.5, '#5a2c1c'], [1, '#1f0f0b']]); ctx.fillRect(-W, hz, W * 3, H * 2);
      // ombres allongées
      ctx.fillStyle = 'rgba(30,10,8,0.45)';
      for (const x of [lx, rx]) { ctx.beginPath(); ctx.ellipse(x + (x < W / 2 ? -1 : 1) * fs * 0.6, fy + 2, fs * 0.7, fs * 0.05, 0, 0, TAU); ctx.fill(); }
      // la sortie (à droite) : silhouette verte lumineuse
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; drawGlow(ctx, '40,230,120', rx, fy - fs * 0.5, fs * 0.9, 0.35 + 0.2 * Math.sin(t * 3) + this.flash); ctx.restore();
      runner(ctx, rx, fy, fs, -1, '#1fd27a', u > 10.4 ? t * 9 : 0);
      if (this.flash > 0) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; drawGlow(ctx, '200,255,220', rx - fs * 0.3, fy - fs * 0.6, fs * 1.6 * this.flash, this.flash); ctx.restore(); }
      // toi (à gauche), une souris à la main
      cowboy(ctx, lx, fy, fs, 1, '#1a0b10', { x: this.hat.x, y: this.hat.y, r: this.hat.r });
      ctx.save(); ctx.translate(lx + fs * 0.2 + (this.cur.x * fs) / 100, fy - fs * 0.45 + (this.cur.y * fs) / 100); cursorArrow(ctx, 0, 0, fs * 0.16, this.cur.r - 0.3, '#fff3c4'); ctx.restore();
      ctx.fillStyle = 'rgba(255,214,160,0.9)'; ctx.textAlign = 'center'; ctx.font = '400 ' + Math.round(fs * 0.07) + 'px ' + F_SIGN;
      if (u > 3.6 && u < 8.6) { ctx.fillText('TOI', lx, fy + fs * 0.12); ctx.fillText('LA SORTIE', rx, fy + fs * 0.12); }
      // virevoltant
      const w = this.weed, wx = lerp(-0.1, 1.1, w.x) * W, wy = fy + fs * 0.05 + w.y * 0.3, wr = fs * 0.1;
      ctx.save(); ctx.translate(wx, wy - wr); ctx.rotate(w.rot); ctx.strokeStyle = '#6b3d1e'; ctx.lineWidth = 1.6;
      for (let k = 0; k < 9; k++) { ctx.beginPath(); ctx.arc(rnd(-2, 2) * 0 + Math.cos(k) * wr * 0.2, Math.sin(k * 1.7) * wr * 0.2, wr * (0.55 + (k % 3) * 0.18), k, k + 4.2); ctx.stroke(); }
      ctx.restore();
      ctx.fillStyle = 'rgba(255,220,170,0.5)'; for (const d of this.dust) ctx.fillRect(d.x * W * 1.2 - W * 0.1, hz + d.y * (H - hz) - 20, d.s, d.s);
      // horloge de la tension
      if (u > 8.3 && u < 10.4) { ctx.globalAlpha = 0.85; ctx.fillStyle = '#fff3c4'; ctx.font = '400 ' + Math.round(fs * 0.12) + 'px ' + F_SIGN; ctx.fillText(Math.floor((u - 8.3) * 3) % 2 ? 'TIC' : 'TAC', W / 2, fy - fs * 1.05); ctx.globalAlpha = 1; }
      ctx.restore();
      if (this.flash > 0) { ctx.globalAlpha = this.flash * 0.75; ctx.fillStyle = '#eafff2'; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
    }
  });

  // ---------- 2. Odyssée (space opera) ----------
  const cineOdyssey = film({
    genre: 'Une odyssée spatiale',
    subs: [[4, 7, "Année 2026. L'humanité a conquis les étoiles."], [7.3, 10.5, 'Mais toi, tu es resté devant un bouton rouge.'], [10.9, 13.9, "Là-haut, quelqu'un rentre à la maison."], [14.1, 16.9, 'Fais comme lui. La sortie est en haut à droite.']],
    init() { this.layers = [mkStars(160), mkStars(80), mkStars(40)]; this.trail = []; },
    update(dt, t, W, H) {
      const u = t - 3, k = clamp((u + 1) / 14, 0, 1), x = lerp(-0.12, 1.12, k) * W, y = H * (0.3 + 0.08 * Math.sin(k * 3));
      this.ship = { x, y, rot: Math.cos(k * 3) * 0.12, s: Math.min(W, H) * 0.0016 * (0.7 + k * 0.5) };
      this.trail.unshift([x, y]); if (this.trail.length > 60) this.trail.length = 60;
    },
    draw(ctx, t, W, H) {
      const u = t - 3, rise = easeOutCubic(clamp((u + 1.5) / 12, 0, 1)), R = Math.min(W, H) * 0.4, px = W * 0.5, py = lerp(H + R * 1.1, H * 0.66, rise);
      ctx.fillStyle = '#02030c'; ctx.fillRect(0, 0, W, H);
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      drawGlow(ctx, '120,60,200', W * 0.2, H * 0.25, W * 0.4, 0.35); drawGlow(ctx, '40,120,220', W * 0.85, H * 0.4, W * 0.35, 0.3); ctx.restore();
      this.layers.forEach((L, i) => drawStars(ctx, L, W, H, t, 0.9, -u * (4 + i * 10), -u * (2 + i * 6)));
      // soleil qui se lève derrière le limbe
      const sa = -2.15, sr = R * (1.0 + 0.04 * smooth(2, 8, u)), sx = px + Math.cos(sa) * sr, sy = py + Math.sin(sa) * sr, sun = smooth(1.5, 7, u);
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      drawGlow(ctx, '255,220,170', sx, sy, R * 0.9, 0.55 * sun); drawGlow(ctx, '255,255,240', sx, sy, R * 0.12, sun);
      ctx.restore();
      ctx.save(); ctx.translate(px, py); ctx.rotate(-0.22);
      const ring = (front) => { for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.ellipse(0, 0, R * (1.32 + i * 0.09), R * (1.32 + i * 0.09) * 0.24, 0, front ? 0 : Math.PI, front ? Math.PI : TAU); ctx.strokeStyle = ['rgba(230,200,150,0.5)', 'rgba(200,170,130,0.3)', 'rgba(240,215,170,0.45)', 'rgba(180,150,120,0.25)', 'rgba(230,205,160,0.35)', 'rgba(200,180,140,0.2)'][i]; ctx.lineWidth = R * 0.035; ctx.stroke(); } };
      ring(false);
      ctx.save(); ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.clip();
      const bands = ['#2b3f86', '#3f5cb0', '#6b86cf', '#c5a46e', '#8b6a4a', '#4b62a8', '#2a3a74', '#d8c08a', '#5a78c0'], bg = ctx.createLinearGradient(0, -R, 0, R);
      for (let i = 0; i <= 14; i++) bg.addColorStop(i / 14, bands[(i * 3) % bands.length]);
      ctx.fillStyle = bg; ctx.fillRect(-R, -R, 2 * R, 2 * R);
      ctx.globalAlpha = 0.18; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = R * 0.012;
      for (let i = 0; i < 9; i++) { const y = -R + (i + 0.5) * (2 * R) / 9; ctx.beginPath(); for (let x = -R; x <= R; x += R / 20) ctx.lineTo(x, y + Math.sin(x / R * 6 + i + u * 0.3) * R * 0.02); ctx.stroke(); }
      ctx.globalAlpha = 1;
      const sh = ctx.createRadialGradient(-R * 0.45, -R * 0.55, R * 0.1, 0, 0, R * 1.05); sh.addColorStop(0, 'rgba(255,240,220,0.25)'); sh.addColorStop(0.5, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,10,0.85)');
      ctx.fillStyle = sh; ctx.fillRect(-R, -R, 2 * R, 2 * R); ctx.restore();
      const atm = ctx.createRadialGradient(0, 0, R * 0.97, 0, 0, R * 1.09); atm.addColorStop(0, 'rgba(120,200,255,0.65)'); atm.addColorStop(1, 'rgba(120,200,255,0)');
      ctx.fillStyle = atm; ctx.beginPath(); ctx.arc(0, 0, R * 1.09, 0, TAU); ctx.fill();
      ring(true); ctx.restore();
      // reflets de l'objectif
      if (sun > 0.05) {
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        [[0.25, 30, '120,200,255'], [0.5, 14, '255,200,120'], [0.75, 52, '150,120,255'], [1.15, 22, '120,255,200'], [1.45, 70, '255,170,120']].forEach(([k, r, c]) => drawGlow(ctx, c, lerp(sx, W / 2, k * 1.4), lerp(sy, H / 2, k * 1.4), r * Math.min(W, H) / 700, 0.25 * sun));
        ctx.globalAlpha = 0.18 * sun; ctx.strokeStyle = '#fff6e0'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(sx - W * 0.4, sy); ctx.lineTo(sx + W * 0.4, sy); ctx.stroke(); ctx.restore();
      }
      // vaisseau
      const s = this.ship;
      if (s) {
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
        for (let i = 1; i < this.trail.length; i++) { const a = this.trail[i - 1], b = this.trail[i]; ctx.globalAlpha = (1 - i / this.trail.length) * 0.5; ctx.strokeStyle = '#8fdcff'; ctx.lineWidth = 3 * (1 - i / this.trail.length); ctx.beginPath(); ctx.moveTo(a[0] - 60 * s.s * 50 / 50, a[1]); ctx.lineTo(b[0] - 60 * s.s, b[1]); ctx.stroke(); }
        ctx.restore();
        ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.rot); ctx.scale(s.s * 60, s.s * 60);
        ctx.fillStyle = '#c9d3e8'; ctx.beginPath(); ctx.moveTo(1.6, 0); ctx.quadraticCurveTo(0.6, -0.32, -1, -0.26); ctx.lineTo(-1.1, 0.24); ctx.quadraticCurveTo(0.6, 0.3, 1.6, 0); ctx.fill();
        ctx.fillStyle = '#5a6a90'; ctx.beginPath(); ctx.moveTo(0.1, 0.1); ctx.lineTo(-0.7, 0.75); ctx.lineTo(-1, 0.72); ctx.lineTo(-0.6, 0.12); ctx.fill(); ctx.beginPath(); ctx.moveTo(0.1, -0.12); ctx.lineTo(-0.6, -0.6); ctx.lineTo(-0.9, -0.58); ctx.lineTo(-0.6, -0.14); ctx.fill();
        ctx.fillStyle = '#8fdcff'; ctx.beginPath(); ctx.ellipse(0.75, -0.08, 0.28, 0.09, 0, 0, TAU); ctx.fill();
        ctx.globalCompositeOperation = 'lighter'; drawGlow(ctx, '120,200,255', -1.15, 0, 0.6 + 0.1 * Math.sin(t * 30), 0.9); drawGlow(ctx, '255,255,255', -1.1, 0, 0.18, 1);
        ctx.restore();
      }
    }
  });

  // ---------- 3. Grand Bleu (documentaire sous-marin) ----------
  function whale(ctx, x, y, L, t) {
    ctx.save(); ctx.translate(x, y); ctx.scale(L / 340, L / 340);
    const flap = Math.sin(t * 1.4) * 14;
    const body = () => { ctx.beginPath(); ctx.moveTo(-170, 4); ctx.bezierCurveTo(-150, -34, -60, -46, 40, -34); ctx.bezierCurveTo(100, -26, 140, -12, 160, -4 + flap * 0.2); ctx.lineTo(164, 4 + flap * 0.2); ctx.bezierCurveTo(130, 18, 60, 34, -30, 36); ctx.bezierCurveTo(-110, 36, -160, 26, -170, 4); ctx.closePath(); };
    const g = ctx.createLinearGradient(0, -46, 0, 36); g.addColorStop(0, '#1c3c5e'); g.addColorStop(0.6, '#10263d'); g.addColorStop(1, '#3e6a86');
    body(); ctx.fillStyle = g; ctx.fill();
    ctx.fillStyle = '#10263d'; ctx.beginPath(); ctx.moveTo(158, flap * 0.2); ctx.quadraticCurveTo(190, -30 + flap, 214, -36 + flap); ctx.quadraticCurveTo(196, -6 + flap, 178, flap * 0.5); ctx.quadraticCurveTo(196, 10 + flap, 214, 30 + flap); ctx.quadraticCurveTo(186, 26 + flap, 158, 8 + flap * 0.2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-70, 24); ctx.quadraticCurveTo(-40, 70 + Math.sin(t * 1.1) * 8, -10, 74); ctx.quadraticCurveTo(-30, 44, -36, 28); ctx.fill();
    ctx.strokeStyle = 'rgba(180,220,240,0.25)'; ctx.lineWidth = 1.5; for (let k = 0; k < 6; k++) { ctx.beginPath(); ctx.moveTo(-150 + k * 4, 14 + k * 3); ctx.quadraticCurveTo(-90, 30 + k * 2, -40, 30 + k); ctx.stroke(); }
    ctx.fillStyle = '#cfe9f5'; ctx.beginPath(); ctx.arc(-128, -2, 2.4, 0, TAU); ctx.fill();
    ctx.restore();
  }
  const cineAbyss = film({
    genre: 'Un documentaire sous-marin',
    subs: [[4, 7, 'À 200 mètres sous la surface, personne ne clique.'], [7.3, 10.5, 'La baleine bleue parcourt 20 000 km par an.'], [10.9, 13.9, 'Toi, tu as parcouru… trois centimètres de souris.'], [14.1, 16.9, 'Remonte à la surface. Respire.']],
    init(W, H) {
      this.snow = Array.from({ length: 140 }, () => ({ x: Math.random(), y: Math.random(), s: rnd(0.6, 2.2), v: rnd(4, 14) }));
      this.bub = Array.from({ length: 36 }, () => ({ x: Math.random(), y: Math.random(), r: rnd(1.5, 5), v: rnd(30, 70), ph: rnd(0, TAU) }));
      this.fish = Array.from({ length: 46 }, () => ({ ox: rnd(-1, 1), oy: rnd(-1, 1), ph: rnd(0, TAU) }));
      this.jelly = Array.from({ length: 7 }, () => ({ x: rnd(0.08, 0.92), y: rnd(0.25, 0.85), s: rnd(0.6, 1.3), ph: rnd(0, TAU), c: pick(['120,230,255', '200,140,255', '120,255,210']) }));
    },
    update(dt) { for (const p of this.snow) { p.y += (p.v * dt) / 600; if (p.y > 1) p.y = 0; } for (const b of this.bub) { b.y -= (b.v * dt) / 600; if (b.y < -0.05) { b.y = 1.05; b.x = Math.random(); } } },
    draw(ctx, t, W, H) {
      const u = t - 3, d = smooth(-1, 14, u);
      ctx.fillStyle = vgrad(ctx, 0, H, [[0, ramp([[0, '#2a9ac8'], [0.5, '#0f4f7a'], [1, '#04162c']], d)], [1, ramp([[0, '#0b3a64'], [0.5, '#062242'], [1, '#01060f']], d)]]);
      ctx.fillRect(0, 0, W, H);
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 8; i++) {
        const x0 = W * (i / 7) + Math.sin(t * 0.4 + i) * 40, w = W * 0.05, g = ctx.createLinearGradient(0, 0, 0, H * 0.9);
        g.addColorStop(0, 'rgba(180,240,255,' + (0.2 * (1 - d)).toFixed(3) + ')'); g.addColorStop(1, 'rgba(180,240,255,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x0 - w * 0.3, 0); ctx.lineTo(x0 + w * 0.3, 0); ctx.lineTo(x0 + w * 1.6 + W * 0.08, H * 0.9); ctx.lineTo(x0 + W * 0.08 - w * 0.6, H * 0.9); ctx.fill();
      }
      ctx.globalAlpha = 0.25 * (1 - d); ctx.strokeStyle = '#d8fbff'; ctx.lineWidth = 1.2;
      for (let k = 0; k < 5; k++) { ctx.beginPath(); for (let x = 0; x <= W; x += 20) ctx.lineTo(x, H * 0.12 + k * 7 + Math.sin(x * 0.02 + t * 2 + k) * 4); ctx.stroke(); }
      ctx.restore();
      // banc de poissons
      const fcx = W * (0.5 + 0.35 * Math.sin(t * 0.25)), fcy = H * (0.32 + 0.08 * Math.cos(t * 0.4)), head = Math.cos(t * 0.25) > 0 ? 1 : -1;
      ctx.fillStyle = 'rgba(200,225,240,' + (0.85 - d * 0.5).toFixed(2) + ')';
      for (const f of this.fish) {
        const x = fcx + f.ox * W * 0.12 + Math.sin(t * 2 + f.ph) * 8, y = fcy + f.oy * H * 0.07 + Math.cos(t * 1.7 + f.ph) * 5, s = 7;
        ctx.beginPath(); ctx.moveTo(x + head * s, y); ctx.lineTo(x - head * s * 0.6, y - s * 0.35); ctx.lineTo(x - head * s * 0.6, y + s * 0.35); ctx.fill();
        ctx.beginPath(); ctx.moveTo(x - head * s * 0.5, y); ctx.lineTo(x - head * s * 1.1, y - s * 0.4); ctx.lineTo(x - head * s * 1.1, y + s * 0.4); ctx.fill();
      }
      // la baleine
      const wk = clamp((u + 0.5) / 14.5, 0, 1), L = Math.max(W * 0.62, 420);
      whale(ctx, lerp(W + L * 0.7, -L * 0.75, wk), H * 0.56 + Math.sin(u * 0.5) * 18, L, t);
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      const song = (u % 3.2) / 3.2; if (u > 1 && u < 11) { ctx.globalAlpha = 0.25 * (1 - song); ctx.strokeStyle = '#bff3ff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(lerp(W + L * 0.7, -L * 0.75, wk) - L * 0.4, H * 0.56, 40 + song * 260, 0, TAU); ctx.stroke(); }
      // méduses des profondeurs
      const ja = smooth(6, 10, u);
      if (ja > 0) for (const j of this.jelly) {
        const x = j.x * W + Math.sin(t * 0.5 + j.ph) * 20, y = j.y * H - ((t * 12 * j.s) % H) * 0.1, r = 26 * j.s * (1 + 0.12 * Math.sin(t * 2.4 + j.ph));
        drawGlow(ctx, j.c, x, y, r * 3, 0.35 * ja);
        ctx.globalAlpha = 0.55 * ja; ctx.fillStyle = 'rgba(' + j.c + ',0.5)'; ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.72, 0, Math.PI, TAU); ctx.fill();
        ctx.strokeStyle = 'rgba(' + j.c + ',0.7)'; ctx.lineWidth = 1.3;
        for (let k = 0; k < 6; k++) { const tx = x - r * 0.8 + (k * r * 1.6) / 5; ctx.beginPath(); ctx.moveTo(tx, y); ctx.bezierCurveTo(tx + Math.sin(t * 2 + k) * 10, y + r, tx - Math.sin(t * 2.3 + k) * 12, y + r * 2, tx + Math.sin(t * 1.7 + k) * 8, y + r * 3); ctx.stroke(); }
      }
      ctx.restore();
      ctx.fillStyle = 'rgba(220,240,255,0.6)'; for (const p of this.snow) ctx.fillRect(p.x * W, p.y * H, p.s, p.s);
      ctx.strokeStyle = 'rgba(220,250,255,0.55)'; ctx.lineWidth = 1; for (const b of this.bub) { ctx.beginPath(); ctx.arc(b.x * W + Math.sin(t * 3 + b.ph) * 4, b.y * H, b.r, 0, TAU); ctx.stroke(); }
      ctx.fillStyle = '#bff3ff'; ctx.textAlign = 'left'; ctx.font = '700 ' + Math.round(clamp(W * 0.016, 12, 16)) + 'px ' + F_MONO;
      ctx.fillText('Profondeur : −' + Math.round(lerp(12, 420, d)) + ' m', W * 0.04, H * 0.15);
    }
  });

  // ---------- 4. Le Phare (drame maritime) ----------
  const cineLighthouse = film({
    genre: 'Un drame maritime',
    subs: [[4, 7, "Cette nuit-là, la tempête n'épargna personne."], [7.3, 10.5, 'Un petit bateau cherchait encore la côte.'], [10.9, 13.9, "Le phare, lui, n'éclaire qu'une seule direction."], [14.1, 16.9, 'Celle de la sortie.']],
    init() { this.rain = Array.from({ length: 260 }, () => ({ x: Math.random(), y: Math.random(), l: rnd(14, 30), v: rnd(0.9, 1.4) })); this.clouds = Array.from({ length: 16 }, () => ({ x: Math.random(), y: rnd(0.05, 0.4), r: rnd(0.12, 0.25) })); this.flash = 0; this.next = 1.5; this.bolt = null; },
    update(dt, t) {
      for (const r of this.rain) { r.y += r.v * dt * 1.6; r.x -= dt * 0.25; if (r.y > 1) { r.y = 0; r.x = Math.random() * 1.2; } }
      for (const c of this.clouds) { c.x -= dt * 0.02; if (c.x < -0.3) c.x = 1.3; }
      this.next -= dt; if (this.next <= 0 && t > 4 && t < 15) { this.next = rnd(2.2, 4); this.flash = 1; this.bolt = [rnd(0.5, 0.95), rnd(0.2, 0.6)]; this.quake(0.2); }
      this.flash = Math.max(0, this.flash - dt * 3);
    },
    draw(ctx, t, W, H) {
      const u = t - 3;
      ctx.fillStyle = vgrad(ctx, 0, H * 0.7, [[0, '#04060f'], [1, '#141f38']]); ctx.fillRect(0, 0, W, H);
      for (const c of this.clouds) drawGlow(ctx, '34,40,62', c.x * W, c.y * H, c.r * W, 0.9);
      if (this.flash > 0) { ctx.globalAlpha = this.flash * 0.35; ctx.fillStyle = '#c8d6ff'; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; if (this.flash > 0.6) bolt(ctx, this.bolt[0] * W, 0, this.bolt[0] * W + rnd(-60, 60), this.bolt[1] * H + H * 0.2, this.flash, 40); }
      // phare
      const lx = W * 0.22, base = H * 0.68, th = H * 0.38, bw = Math.max(36, W * 0.065), tw = bw * 0.62, top = base - th;
      ctx.fillStyle = '#05070d'; ctx.beginPath(); ctx.moveTo(lx - bw * 2.6, H); ctx.lineTo(lx - bw * 2.2, base + 8); ctx.lineTo(lx - bw, base - 6); ctx.lineTo(lx + bw * 1.4, base); ctx.lineTo(lx + bw * 2.8, base + 30); ctx.lineTo(lx + bw * 3.4, H); ctx.fill();
      ctx.save(); ctx.beginPath(); ctx.moveTo(lx - bw / 2, base); ctx.lineTo(lx - tw / 2, top); ctx.lineTo(lx + tw / 2, top); ctx.lineTo(lx + bw / 2, base); ctx.closePath(); ctx.clip();
      for (let i = 0; i < 6; i++) { ctx.fillStyle = i % 2 ? '#1d356b' : '#d9dfeb'; ctx.fillRect(lx - bw, top + (i * th) / 6, bw * 2, th / 6 + 1); }
      ctx.fillStyle = 'rgba(0,0,10,0.45)'; ctx.fillRect(lx, top, bw, th); ctx.restore();
      ctx.fillStyle = '#0c1226'; ctx.fillRect(lx - tw * 0.75, top - 4, tw * 1.5, 6);
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; drawGlow(ctx, '255,230,160', lx, top - tw * 0.4, tw * 1.6, 0.9); ctx.restore();
      ctx.fillStyle = '#ffe9a8'; ctx.fillRect(lx - tw * 0.4, top - tw * 0.75, tw * 0.8, tw * 0.7);
      ctx.fillStyle = '#0c1226'; ctx.beginPath(); ctx.moveTo(lx - tw * 0.55, top - tw * 0.75); ctx.quadraticCurveTo(lx, top - tw * 1.35, lx + tw * 0.55, top - tw * 0.75); ctx.fill();
      // faisceau : il balaie, puis se fige vers la sortie
      const lamp = [lx, top - tw * 0.4], er = exitRect(), ex = er.left + er.width / 2, ey = er.top + er.height / 2;
      const lock = smooth(8.8, 10.6, u), phi = t * 1.3, Lb = Math.hypot(W, H) * 1.1;
      const sweep = [lamp[0] + Math.cos(phi) * Lb, lamp[1] + Math.sin(phi) * Lb * 0.06 + 10], aim = Math.atan2(ey - lamp[1], ex - lamp[0]);
      const tgt = [lamp[0] + Math.cos(aim) * Lb, lamp[1] + Math.sin(aim) * Lb];
      const end = [lerp(sweep[0], tgt[0], lock), lerp(sweep[1], tgt[1], lock)], ang = Math.atan2(end[1] - lamp[1], end[0] - lamp[0]);
      const depth = Math.sin(phi) * (1 - lock), width = lerp(0.07 + 0.12 * Math.max(0, depth), 0.06, lock), bright = 0.32 + 0.5 * lock;
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      const bg = ctx.createLinearGradient(lamp[0], lamp[1], end[0], end[1]); bg.addColorStop(0, 'rgba(255,240,190,' + bright.toFixed(2) + ')'); bg.addColorStop(1, 'rgba(255,240,190,0)');
      ctx.fillStyle = bg; ctx.beginPath(); ctx.moveTo(lamp[0], lamp[1]); ctx.lineTo(lamp[0] + Math.cos(ang - width) * Lb, lamp[1] + Math.sin(ang - width) * Lb); ctx.lineTo(lamp[0] + Math.cos(ang + width) * Lb, lamp[1] + Math.sin(ang + width) * Lb); ctx.fill();
      if (depth > 0.85) drawGlow(ctx, '255,250,220', lamp[0], lamp[1], tw * 6 * (depth - 0.85) * 6, 0.8);
      if (lock > 0.5) drawGlow(ctx, '60,255,140', ex, ey, er.width * 1.4, (lock - 0.5) * 1.4 * (0.8 + 0.2 * Math.sin(t * 6)));
      ctx.restore();
      // mer
      for (let k = 0; k < 4; k++) {
        const by = H * (0.66 + k * 0.085), amp = 10 + k * 9, sp = 0.8 + k * 0.5;
        ctx.beginPath(); ctx.moveTo(0, H);
        for (let x = 0; x <= W + 20; x += 16) ctx.lineTo(x, by + Math.sin(x * 0.012 + t * sp + k * 2) * amp + Math.sin(x * 0.031 - t * sp * 1.3) * amp * 0.4);
        ctx.lineTo(W, H); ctx.closePath(); ctx.fillStyle = ['#0e1d3a', '#0a1730', '#071226', '#040b1a'][k]; ctx.fill();
        if (k === 2) {
          const bx = W * 0.7, byy = by + Math.sin(bx * 0.012 + t * sp + 4) * amp, rot = Math.cos(bx * 0.012 + t * sp + 4) * 0.25;
          ctx.save(); ctx.translate(bx, byy - 4); ctx.rotate(rot); const s = clamp(W / 1200, 0.6, 1.1);
          ctx.fillStyle = '#070b16'; ctx.beginPath(); ctx.moveTo(-34 * s, 0); ctx.lineTo(34 * s, 0); ctx.lineTo(26 * s, 12 * s); ctx.lineTo(-26 * s, 12 * s); ctx.fill();
          ctx.fillRect(-2 * s, -46 * s, 3 * s, 46 * s); ctx.beginPath(); ctx.moveTo(2 * s, -44 * s); ctx.lineTo(26 * s, -4 * s); ctx.lineTo(2 * s, -4 * s); ctx.fill();
          ctx.globalCompositeOperation = 'lighter'; drawGlow(ctx, '255,210,130', -12 * s, -4 * s, 12 * s, 0.8); ctx.restore();
        }
        ctx.globalAlpha = 0.25; ctx.strokeStyle = '#cfe0ff'; ctx.lineWidth = 1.5; ctx.beginPath();
        for (let x = 0; x <= W; x += 16) { const y = by + Math.sin(x * 0.012 + t * sp + k * 2) * amp + Math.sin(x * 0.031 - t * sp * 1.3) * amp * 0.4; if (Math.sin(x * 0.012 + t * sp + k * 2) < -0.7) { ctx.moveTo(x, y); ctx.lineTo(x + 12, y + 1); } }
        ctx.stroke(); ctx.globalAlpha = 1;
      }
      ctx.strokeStyle = 'rgba(190,210,255,0.35)'; ctx.lineWidth = 1; ctx.beginPath();
      for (const r of this.rain) { const x = r.x * W, y = r.y * H; ctx.moveTo(x, y); ctx.lineTo(x - r.l * 0.3, y + r.l); }
      ctx.stroke();
    }
  });

  // ---------- 5. Train de nuit ----------
  const cineTrain = film({
    genre: 'Un road-movie ferroviaire',
    subs: [[4, 7, 'Le train de nuit file vers le sud.'], [7.3, 10.5, 'Les passagers dorment. Les villes défilent.'], [10.9, 13.9, 'Prochain arrêt : ta vraie vie.'], [14.1, 16.9, 'Descends ici. Côté sortie.']],
    init(W) { this.sc = 0; this.stars = mkStars(90); this.drops = Array.from({ length: 34 }, () => ({ x: Math.random(), y: Math.random(), r: rnd(1.5, 4), v: rnd(0.05, 0.18) })); this.city = mkCity(W, 0, W * 3, 40, 160, 6); this.lights = Array.from({ length: 50 }, () => ({ x: Math.random() * 4, y: rnd(0, 1) })); },
    update(dt, t, W) { const u = t - 3, speed = 1 - 0.85 * smooth(11, 15.3, u); this.speed = speed; this.sc += speed * dt * W * 0.9; for (const d of this.drops) { d.x -= d.v * dt * speed * 2; d.y += d.v * dt * 0.6; if (d.x < 0 || d.y > 1) { d.x = 1; d.y = Math.random(); } } },
    draw(ctx, t, W, H) {
      const u = t - 3, sc = this.sc, bob = Math.pow(Math.max(0, Math.sin(t * 7)), 12) * 3 * this.speed;
      const wx = W * 0.08, wy = H * 0.17, ww = W * 0.84, wh = H * 0.6;
      ctx.save(); ctx.translate(0, bob);
      ctx.fillStyle = vgrad(ctx, 0, H, [[0, '#050a1e'], [0.7, '#13204a'], [1, '#1d2a52']]); ctx.fillRect(0, 0, W, H);
      drawStars(ctx, this.stars, W, H * 0.6, t, 0.8, -sc * 0.01, 0);
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; drawGlow(ctx, '220,230,255', W * 0.72, H * 0.26, H * 0.2, 0.45); ctx.restore();
      ctx.fillStyle = '#eef2ff'; ctx.beginPath(); ctx.arc(W * 0.72, H * 0.26, H * 0.04, 0, TAU); ctx.fill();
      ctx.save(); ctx.translate(-sc * 0.04, 0); ridge(ctx, sc * 0.04 - 20, sc * 0.04 + W + 20, H * 0.55, H * 0.16, 0.004, 1.3, H, '#121a3a', 16); ctx.restore();
      const tunnel = smooth(8.2, 8.5, u) * (1 - smooth(9.9, 10.2, u)), city = smooth(10, 10.3, u);
      if (city < 1) {
        ctx.save(); ctx.translate(-sc * 0.2, 0); ridge(ctx, sc * 0.2 - 20, sc * 0.2 + W + 20, H * 0.66, H * 0.09, 0.006, 4.2, H, '#0b1029', 14);
        ctx.fillStyle = '#ffd27a'; for (const l of this.lights) { const x = (l.x * W * 1.5 + Math.floor((sc * 0.2) / (W * 1.5)) * W * 1.5); for (const off of [0, W * 1.5]) ctx.fillRect(x + off, H * 0.64 + l.y * H * 0.05, 2.5, 2.5); }
        ctx.restore();
      } else {
        ctx.save(); ctx.translate(-((sc * 0.3) % (W * 2)), 0); drawCity(ctx, this.city, H * 0.74, '#090d22', '#ffd27a', 0.9, t); ctx.restore();
      }
      // arbres et poteaux au premier plan
      ctx.fillStyle = '#03050c'; const tp = W * 0.22, off = sc % tp;
      for (let x = -off - tp; x < W + tp; x += tp) {
        ctx.beginPath(); ctx.ellipse(x + tp * 0.3, H * 0.7, tp * 0.22, H * 0.12, 0, 0, TAU); ctx.fill();
        ctx.fillRect(x + tp * 0.8, H * 0.32, 5, H * 0.5);
        ctx.strokeStyle = '#03050c'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x + tp * 0.8, H * 0.34); ctx.quadraticCurveTo(x + tp * 1.3, H * 0.4, x + tp * 1.8, H * 0.34); ctx.stroke();
      }
      if (tunnel > 0) {
        ctx.globalAlpha = tunnel; ctx.fillStyle = '#020306'; ctx.fillRect(0, 0, W, H);
        ctx.globalCompositeOperation = 'lighter'; for (let k = 0; k < 4; k++) { const x = W - ((sc * 1.6 + k * W * 0.27) % (W * 1.1)); ctx.fillStyle = 'rgba(255,200,120,0.8)'; ctx.fillRect(x, H * 0.47, W * 0.12, 4); drawGlow(ctx, '255,190,110', x + W * 0.06, H * 0.47, 60, 0.5 * tunnel); }
        ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
      }
      // le quai et son panneau
      const pk = smooth(11.6, 15.3, u);
      if (pk > 0) {
        const px = lerp(W * 1.1, W * 0.52, easeOutCubic(pk));
        ctx.fillStyle = '#1a2240'; ctx.fillRect(0, H * 0.72, W, H * 0.3);
        ctx.fillStyle = '#2c3866'; ctx.fillRect(px - 4, H * 0.42, 6, H * 0.3);
        exitSign(ctx, px - W * 0.1, H * 0.34, W * 0.2, 'SORTIE', '→', 0.6);
      }
      ctx.restore();
      // la fenêtre du wagon
      ctx.save(); rrect(ctx, wx, wy, ww, wh, 26); ctx.rect(W, 0, -W, H); ctx.fillStyle = vgrad(ctx, 0, H, [[0, '#18234a'], [1, '#0d1430']]); ctx.fill('evenodd');
      rrect(ctx, wx, wy, ww, wh, 26); ctx.lineWidth = 6; ctx.strokeStyle = '#a87a2a'; ctx.stroke();
      ctx.beginPath(); rrect(ctx, wx, wy, ww, wh, 26); ctx.clip();
      ctx.globalCompositeOperation = 'lighter'; drawGlow(ctx, '255,200,130', wx + ww * 0.12, wy + wh * 0.15, wh * 0.5, 0.12);
      ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = 'rgba(210,225,255,0.5)'; ctx.strokeStyle = 'rgba(210,225,255,0.25)'; ctx.lineWidth = 1;
      for (const d of this.drops) { const x = wx + d.x * ww, y = wy + d.y * wh; ctx.beginPath(); ctx.arc(x, y, d.r, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 26 * this.speed, y - 6); ctx.stroke(); }
      ctx.restore();
      ctx.fillStyle = '#0a0f24'; ctx.fillRect(wx - 10, wy + wh + 10, ww + 20, 14); ctx.fillStyle = '#a87a2a'; ctx.fillRect(wx - 10, wy + wh + 10, ww + 20, 3);
    }
  });

  // ---------- 6. Ville néon (thriller futuriste) ----------
  const cineNeon = film({
    genre: 'Un thriller futuriste',
    subs: [[4, 7, '2099. La ville ne dort jamais.'], [7.3, 10.5, 'Les publicités te supplient de cliquer encore.'], [10.9, 13.9, 'Mais même ici, une enseigne dit la vérité.'], [14.1, 16.9, 'Sortie. Toujours en vert.']],
    init(W, H) {
      this.far = mkCity(W, -40, W + 40, H * 0.2, H * 0.45, 2); this.mid = mkCity(W, -40, W + 40, H * 0.25, H * 0.55, 10); this.near = mkCity(W, -60, W + 60, H * 0.12, H * 0.42, 30);
      this.rain = Array.from({ length: 220 }, () => ({ x: Math.random(), y: Math.random(), l: rnd(10, 24), v: rnd(1.2, 1.8) }));
      this.cars = Array.from({ length: 16 }, () => ({ y: rnd(0.15, 0.55), x: Math.random(), v: rnd(0.04, 0.16) * (Math.random() < 0.5 ? -1 : 1), d: rnd(0.4, 1), c: pick(['255,230,160', '140,220,255', '255,140,220']) }));
      const nb = this.near.filter((b) => b.w > W * 0.05 && b.x > W * 0.02 && b.x < W * 0.92);
      const words = [['NUIT', '255,90,200'], ['OUVERT 24/7', '120,220,255'], ['HÔTEL', '255,200,90'], ['RAMEN', '255,120,170']];
      this.signs = nb.slice(0, 4).map((b, i) => ({ b, txt: words[i][0], c: words[i][1], fl: rnd(0, TAU) }));
      const host = this.mid.reduce((a, b) => (Math.abs(b.x - W * 0.58) < Math.abs(a.x - W * 0.58) ? b : a), this.mid[0]);
      this.board = host; this.exitB = this.near.reduce((a, b) => (Math.abs(b.x + b.w / 2 - W * 0.76) < Math.abs(a.x + a.w / 2 - W * 0.76) ? b : a), this.near[0]); this.signs = this.signs.filter((sg) => sg.b !== this.exitB);
    },
    update(dt) { for (const r of this.rain) { r.y += r.v * dt; r.x -= dt * 0.08; if (r.y > 1) { r.y = 0; r.x = Math.random() * 1.1; } } for (const c of this.cars) { c.x += c.v * dt; if (c.x > 1.2) c.x = -0.2; if (c.x < -0.2) c.x = 1.2; } },
    draw(ctx, t, W, H) {
      const u = t - 3, gy = H * 0.8, z = 1 + Math.max(0, u) * 0.012;
      ctx.save(); cam(ctx, W, H, z, W / 2, H * 0.55);
      ctx.fillStyle = vgrad(ctx, 0, gy, [[0, '#07041a'], [0.6, '#24103f'], [1, '#4a1d55']]); ctx.fillRect(-W, -H, W * 3, H * 3);
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; drawGlow(ctx, '255,80,200', W * 0.5, gy, W * 0.6, 0.35); ctx.restore();
      drawCity(ctx, this.far, gy, '#1c1744', '#7fd3ff', 0.35, t);
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (const c of this.cars) if (c.d < 0.7) { const x = c.x * W, y = c.y * H; ctx.globalAlpha = 0.6 * c.d; ctx.fillStyle = 'rgb(' + c.c + ')'; ctx.fillRect(x - 30 * Math.sign(c.v), y, 30 * Math.sign(c.v), 2); drawGlow(ctx, c.c, x, y, 8 * c.d, 0.9); }
      ctx.restore();
      drawCity(ctx, this.mid, gy, '#120b2c', '#ff8ad8', 0.5, t);
      // le grand écran publicitaire
      const b = this.board, bw = b.w * 1.6, bh = bw * 0.5, bx = b.x + b.w / 2 - bw / 2, by = gy - b.h + 20, glitch = u > 9.4 && u < 10.6;
      const word = u < 10 ? 'CLIQUE ENCORE' : 'VA DORMIR', col = u < 10 ? '255,70,190' : '90,230,255';
      ctx.fillStyle = '#05030f'; ctx.fillRect(bx - 4, by - 4, bw + 8, bh + 8);
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; drawGlow(ctx, col, bx + bw / 2, by + bh / 2, bw * 0.8, 0.5); ctx.restore();
      ctx.fillStyle = 'rgba(' + col + ',0.18)'; ctx.fillRect(bx, by, bw, bh);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; setFont(ctx, word, '400', F_SIGN, Math.round(bh * 0.34), bw * 0.9);
      if (glitch) { for (let k = 0; k < 5; k++) { ctx.save(); ctx.beginPath(); const sy = by + rnd(0, bh); ctx.rect(bx, sy, bw, rnd(4, 14)); ctx.clip(); ctx.fillStyle = pick(['#5ae6ff', '#ff46be', '#ffffff']); ctx.fillText(pick(['CLIQUE ENCORE', 'VA DORMIR']), bx + bw / 2 + rnd(-20, 20), by + bh / 2); ctx.restore(); } }
      else { ctx.shadowColor = 'rgb(' + col + ')'; ctx.shadowBlur = 18; ctx.fillStyle = '#fff'; ctx.fillText(word, bx + bw / 2, by + bh / 2); ctx.shadowBlur = 0; }
      drawCity(ctx, this.near, gy, '#05030c', '#ffd98a', 0.25, t);
      // enseignes
      for (const s of this.signs) {
        const on = Math.sin(t * 13 + s.fl) > -0.92 ? 1 : 0.2, x = s.b.x + s.b.w / 2, y = gy - s.b.h * 0.55;
        ctx.save(); ctx.translate(x, y); ctx.rotate(-Math.PI / 2); setFont(ctx, s.txt, '400', F_SIGN, Math.round(s.b.w * 0.32), s.b.h * 0.6);
        ctx.globalCompositeOperation = 'lighter'; ctx.shadowColor = 'rgb(' + s.c + ')'; ctx.shadowBlur = 16; ctx.globalAlpha = on; ctx.fillStyle = 'rgb(' + s.c + ')'; ctx.fillText(s.txt, 0, 0); ctx.restore();
      }
      const eb = this.exitB, glowK = 0.5 + 0.5 * smooth(10.5, 12, u);
      exitSign(ctx, eb.x + eb.w / 2 - W * 0.06, gy - eb.h - W * 0.05, W * 0.12, 'SORTIE', '', glowK);
      // rue mouillée
      ctx.fillStyle = vgrad(ctx, gy, H * 1.2, [[0, '#0c0620'], [1, '#020108']]); ctx.fillRect(-W, gy, W * 3, H);
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (const s of this.signs) { const x = s.b.x + s.b.w / 2; ctx.globalAlpha = 0.3; ctx.drawImage(glowSprite(s.c), x - 14, gy + 4, 28, H * 0.18); }
      ctx.globalAlpha = 0.35; ctx.drawImage(glowSprite(col), bx, gy + 2, bw, H * 0.2); ctx.drawImage(glowSprite('40,230,120'), eb.x, gy + 2, eb.w, H * 0.2);
      ctx.globalAlpha = 0.25; ctx.strokeStyle = '#ffd0f0'; ctx.lineWidth = 1; for (let k = 0; k < 9; k++) { const y = gy + 8 + k * 9, x0 = ((k * 173 + t * 40) % W); ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x0 + W * 0.1, y); ctx.stroke(); }
      for (const c of this.cars) if (c.d >= 0.7) { const x = c.x * W, y = c.y * H * 0.9; ctx.globalAlpha = 0.8; ctx.fillStyle = 'rgb(' + c.c + ')'; ctx.fillRect(x - 60 * Math.sign(c.v), y, 60 * Math.sign(c.v), 3); drawGlow(ctx, c.c, x, y, 16, 1); }
      ctx.restore();
      ctx.strokeStyle = 'rgba(170,190,255,0.3)'; ctx.lineWidth = 1; ctx.beginPath(); for (const r of this.rain) { const x = r.x * W, y = r.y * H; ctx.moveTo(x, y); ctx.lineTo(x - r.l * 0.15, y + r.l); } ctx.stroke();
      ctx.restore();
    }
  });

  // ---------- 7. Le Casse (film de casse) ----------
  const cineHeist = film({
    genre: 'Un film de casse',
    subs: [[4, 7, 'Le plan est simple. Personne ne doit cliquer.'], [7.3, 10.5, 'Trois lasers. Deux caméras. Une seule chance.'], [10.9, 13.9, "Dans le coffre, pas d'or…"], [14.1, 16.9, '…juste ta soirée. Reprends-la.']],
    init() { this.dust = Array.from({ length: 110 }, () => ({ x: Math.random(), y: Math.random(), v: rnd(-0.01, 0.01), s: rnd(0.8, 2) })); this.path = [[0, 0.08, 0.86], [1.5, 0.22, 0.8], [2.6, 0.27, 0.62], [3.8, 0.36, 0.7], [5, 0.44, 0.6], [6.2, 0.47, 0.55], [14, 0.47, 0.55]]; },
    update(dt) { for (const d of this.dust) { d.y += d.v * dt; d.x += Math.sin(d.y * 20) * 0.0004; } },
    draw(ctx, t, W, H) {
      const u = t - 3, cx = W / 2, cy = H * 0.42, R = Math.min(W, H) * 0.24, vpY = H * 0.4;
      ctx.fillStyle = '#05080f'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = vgrad(ctx, 0, H * 0.66, [[0, '#0c1428'], [1, '#121c36']]); ctx.fillRect(W * 0.08, H * 0.08, W * 0.84, H * 0.6);
      ctx.fillStyle = '#070b16'; ctx.beginPath(); ctx.moveTo(0, H); ctx.lineTo(W * 0.08, H * 0.68); ctx.lineTo(W * 0.92, H * 0.68); ctx.lineTo(W, H); ctx.fill();
      ctx.strokeStyle = 'rgba(100,140,220,0.18)'; ctx.lineWidth = 1; ctx.beginPath();
      for (let i = -8; i <= 8; i++) { ctx.moveTo(cx + i * W * 0.05, H * 0.68); ctx.lineTo(cx + i * W * 0.16, H); }
      for (let k = 1; k < 7; k++) { const y = H * 0.68 + (H * 0.32) * Math.pow(k / 7, 1.8); ctx.moveTo(0, y); ctx.lineTo(W, y); }
      ctx.stroke();
      // porte du coffre
      const open = easeOutCubic(smooth(9.2, 11.4, u)), spin = u < 7 ? 0 : (u - 7) * (u < 9.2 ? 6 : 0) + (u >= 9.2 ? 13.2 : 0);
      if (open > 0) {
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; drawGlow(ctx, '255,245,210', cx, cy, R * 2.6 * open, open); ctx.restore();
        ctx.fillStyle = '#fffbe9'; ctx.beginPath(); ctx.arc(cx, cy, R * 0.98, 0, TAU); ctx.fill();
        exitSign(ctx, cx - R * 0.6, cy - R * 0.2, R * 1.2, 'SORTIE', '', open * 0.8);
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU + t * 0.1, g = ctx.createLinearGradient(cx, cy, cx + Math.cos(a) * W, cy + Math.sin(a) * W); g.addColorStop(0, 'rgba(255,240,200,' + (0.22 * open).toFixed(2) + ')'); g.addColorStop(1, 'rgba(255,240,200,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a - 0.08) * W, cy + Math.sin(a - 0.08) * W); ctx.lineTo(cx + Math.cos(a + 0.08) * W, cy + Math.sin(a + 0.08) * W); ctx.fill(); }
        ctx.restore();
      }
      const hinge = cx - R, sxk = Math.cos(open * 1.45);
      ctx.save(); ctx.translate(hinge, cy); ctx.scale(Math.max(0.04, sxk), 1); ctx.translate(R, 0);
      for (let i = 0; i < 5; i++) { const r = R * (1 - i * 0.14), g = ctx.createLinearGradient(-r, -r, r, r); g.addColorStop(0, i % 2 ? '#3a4c78' : '#6f84b4'); g.addColorStop(1, i % 2 ? '#141d36' : '#26345c'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill(); }
      ctx.fillStyle = '#c9d3ea'; for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; ctx.beginPath(); ctx.arc(Math.cos(a) * R * 0.92, Math.sin(a) * R * 0.92, R * 0.03, 0, TAU); ctx.fill(); }
      ctx.save(); ctx.rotate(spin); ctx.strokeStyle = '#d8e2f6'; ctx.lineWidth = R * 0.05; ctx.lineCap = 'round';
      for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * R * 0.42, Math.sin(a) * R * 0.42); ctx.stroke(); ctx.beginPath(); ctx.arc(Math.cos(a) * R * 0.42, Math.sin(a) * R * 0.42, R * 0.05, 0, TAU); ctx.fillStyle = '#d8e2f6'; ctx.fill(); }
      ctx.fillStyle = '#f1bf4f'; ctx.beginPath(); ctx.arc(0, 0, R * 0.12, 0, TAU); ctx.fill(); ctx.restore();
      ctx.restore();
      // projecteurs des caméras
      const off = smooth(9, 9.6, u);
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (const [x0, ph] of [[W * 0.06, 0], [W * 0.94, 2]]) {
        const tx = cx + Math.sin(t * 0.7 + ph) * W * 0.35, ty = H * 0.9, g = ctx.createLinearGradient(x0, H * 0.1, tx, ty);
        g.addColorStop(0, 'rgba(200,220,255,' + (0.25 * (1 - off)).toFixed(2) + ')'); g.addColorStop(1, 'rgba(200,220,255,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x0, H * 0.1); ctx.lineTo(tx - W * 0.08, ty); ctx.lineTo(tx + W * 0.08, ty); ctx.fill();
      }
      // lasers
      const beams = [];
      for (let i = 0; i < 5; i++) { const y0 = H * (0.5 + i * 0.07) + Math.sin(t * (0.8 + i * 0.2) + i) * H * 0.06, y1 = H * (0.56 + i * 0.06) + Math.cos(t * (0.7 + i * 0.25)) * H * 0.07; beams.push([W * 0.08, y0, W * 0.92, y1]); }
      ctx.lineCap = 'round';
      for (const [x0, y0, x1, y1] of beams) { [[7, 0.18], [1.6, 0.9]].forEach(([w, a]) => { ctx.globalAlpha = a * (1 - off); ctx.strokeStyle = 'rgb(80,255,200)'; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); }); drawGlow(ctx, '80,255,200', x0, y0, 10, 1 - off); }
      for (const d of this.dust) { const x = d.x * W, y = d.y * H; let near = 0; for (const [x0, y0, x1, y1] of beams) { const yy = y0 + ((x - x0) / (x1 - x0)) * (y1 - y0); near = Math.max(near, 1 - Math.abs(y - yy) / 20); } drawGlow(ctx, '150,255,220', x, y, d.s * 2, 0.15 + 0.8 * Math.max(0, near) * (1 - off)); }
      ctx.restore();
      // le voleur : une flèche de souris
      const p = this.path; let i = 0; while (i < p.length - 2 && u > p[i + 1][0]) i++;
      const k = smooth(p[i][0], p[i + 1][0], u), px = lerp(p[i][1], p[i + 1][1], k) * W, py = lerp(p[i][2], p[i + 1][2], k) * H;
      if (open < 0.6) { ctx.save(); ctx.globalAlpha = 1 - open; cursorArrow(ctx, px, py, Math.min(W, H) * 0.05, -0.2, '#fff3c4'); ctx.restore(); }
    }
  });

  // ---------- 8. Film noir ----------
  const cineNoir = film({
    genre: 'Un film noir',
    subFont: F_MONO,
    subs: [[4, 7, 'Il pleuvait sur la ville depuis trois jours.'], [7.3, 10.5, 'Elle est entrée. Elle voulait juste cliquer encore une fois.'], [10.9, 13.9, 'Je connais ce genre de soirée. Ça finit toujours mal.'], [14.1, 16.9, 'Je lui ai montré la porte. Elle a compris.']],
    init() { this.drops = Array.from({ length: 60 }, () => ({ x: Math.random(), y: Math.random(), v: rnd(0.04, 0.12), r: rnd(1, 3) })); this.bokeh = Array.from({ length: 18 }, () => ({ x: Math.random(), y: rnd(0.3, 0.9), r: rnd(8, 26), a: rnd(0.15, 0.5) })); this.flash = 0; this.fired = {}; },
    update(dt, t) { for (const d of this.drops) { d.y += d.v * dt; if (d.y > 1) { d.y = 0; d.x = Math.random(); } } for (const at of [6.4, 12.1]) if (t > at && !this.fired[at]) { this.fired[at] = 1; this.flash = 1; } this.flash = Math.max(0, this.flash - dt * 2.5); },
    draw(ctx, t, W, H) {
      const u = t - 3, dx = -smooth(0, 14, u) * W * 0.05;
      ctx.save(); ctx.translate(dx, 0);
      ctx.fillStyle = '#141414'; ctx.fillRect(-W, 0, W * 3, H);
      ctx.fillStyle = vgrad(ctx, 0, H, [[0, '#1d1d1d'], [1, '#0a0a0a']]); ctx.fillRect(0, 0, W * 1.1, H * 0.8);
      // fenêtre
      const wx = W * 0.08, wy = H * 0.16, ww = W * 0.36, wh = H * 0.5;
      ctx.fillStyle = '#2a2a2a'; ctx.fillRect(wx, wy, ww, wh);
      ctx.save(); ctx.beginPath(); ctx.rect(wx, wy, ww, wh); ctx.clip(); ctx.globalCompositeOperation = 'lighter';
      for (const b of this.bokeh) drawGlow(ctx, '230,230,230', wx + b.x * ww, wy + b.y * wh, b.r, b.a + this.flash * 0.5);
      ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = 'rgba(220,220,220,0.5)'; ctx.strokeStyle = 'rgba(220,220,220,0.3)';
      for (const d of this.drops) { const x = wx + d.x * ww, y = wy + d.y * wh; ctx.beginPath(); ctx.arc(x, y, d.r, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - d.r * 8); ctx.stroke(); }
      ctx.restore();
      ctx.fillStyle = '#0c0c0c'; for (let k = 0; k < 14; k++) ctx.fillRect(wx, wy + (k * wh) / 14, ww, wh / 28);
      ctx.strokeStyle = '#050505'; ctx.lineWidth = 8; ctx.strokeRect(wx, wy, ww, wh);
      // stores projetés en bandes de lumière
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(235,235,235,' + (0.07 + this.flash * 0.25).toFixed(3) + ')';
      for (let k = 0; k < 10; k++) { const y = H * 0.22 + k * H * 0.06; ctx.beginPath(); ctx.moveTo(W * 0.46, y); ctx.lineTo(W * 1.05, y + H * 0.24); ctx.lineTo(W * 1.05, y + H * 0.24 + H * 0.026); ctx.lineTo(W * 0.46, y + H * 0.018); ctx.fill(); }
      ctx.restore();
      // porte vitrée : « SORTIE » vu de l'intérieur
      const dxp = W * 0.72, dyp = H * 0.14, dw = W * 0.18, dh = H * 0.66, lit = smooth(10.5, 13, u);
      ctx.fillStyle = '#0e0e0e'; ctx.fillRect(dxp - 8, dyp - 8, dw + 16, dh + 8);
      ctx.fillStyle = mixHex('#3a3a3a', '#f2f2f2', lit * (0.85 + 0.15 * Math.sin(t * 4))); ctx.fillRect(dxp, dyp, dw, dh * 0.5);
      ctx.fillStyle = '#1a1a1a'; ctx.fillRect(dxp, dyp + dh * 0.5, dw, dh * 0.5);
      ctx.save(); ctx.translate(dxp + dw / 2, dyp + dh * 0.25); ctx.scale(-1, 1); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      setFont(ctx, 'SORTIE', '700', F_MONO, Math.round(dw * 0.2), dw * 0.85); ctx.fillStyle = lit > 0.4 ? '#0a0a0a' : '#d8d8d8'; ctx.fillText('SORTIE', 0, 0); ctx.restore();
      if (lit > 0) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; const g = ctx.createLinearGradient(dxp, 0, dxp - W * 0.4, 0); g.addColorStop(0, 'rgba(240,240,240,' + (0.25 * lit).toFixed(2) + ')'); g.addColorStop(1, 'rgba(240,240,240,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(dxp, dyp + dh); ctx.lineTo(dxp - W * 0.5, H); ctx.lineTo(dxp + dw * 0.4, H); ctx.lineTo(dxp + dw, dyp + dh); ctx.fill(); ctx.restore(); }
      ctx.fillStyle = '#9a9a9a'; ctx.beginPath(); ctx.arc(dxp + dw * 0.12, dyp + dh * 0.58, 4, 0, TAU); ctx.fill();
      // le détective, à la fenêtre
      const sx = W * 0.4, sy = H * 0.82, s = H * 0.62;
      ctx.fillStyle = '#030303'; ctx.beginPath();
      ctx.moveTo(sx - s * 0.16, sy); ctx.lineTo(sx - s * 0.12, sy - s * 0.62); ctx.quadraticCurveTo(sx - s * 0.1, sy - s * 0.74, sx - s * 0.02, sy - s * 0.76); ctx.lineTo(sx + s * 0.08, sy - s * 0.74); ctx.quadraticCurveTo(sx + s * 0.13, sy - s * 0.7, sx + s * 0.14, sy - s * 0.6); ctx.lineTo(sx + s * 0.18, sy); ctx.fill();
      ctx.beginPath(); ctx.arc(sx + s * 0.02, sy - s * 0.82, s * 0.06, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(sx + s * 0.02, sy - s * 0.86, s * 0.12, s * 0.018, -0.08, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.moveTo(sx - s * 0.05, sy - s * 0.86); ctx.quadraticCurveTo(sx - s * 0.04, sy - s * 0.95, sx + s * 0.03, sy - s * 0.94); ctx.quadraticCurveTo(sx + s * 0.09, sy - s * 0.95, sx + s * 0.08, sy - s * 0.86); ctx.fill();
      // bureau, lampe, café
      ctx.fillStyle = '#080808'; ctx.fillRect(-W * 0.05, H * 0.8, W * 0.7, H * 0.25);
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; const lg = ctx.createRadialGradient(W * 0.12, H * 0.8, 4, W * 0.12, H * 0.8, H * 0.3); lg.addColorStop(0, 'rgba(230,230,230,0.5)'); lg.addColorStop(1, 'rgba(230,230,230,0)'); ctx.fillStyle = lg; ctx.fillRect(-W * 0.1, H * 0.5, W * 0.5, H * 0.5); ctx.restore();
      ctx.fillStyle = '#1c1c1c'; ctx.beginPath(); ctx.moveTo(W * 0.08, H * 0.74); ctx.lineTo(W * 0.16, H * 0.74); ctx.lineTo(W * 0.14, H * 0.69); ctx.lineTo(W * 0.1, H * 0.69); ctx.fill(); ctx.fillRect(W * 0.118, H * 0.74, 4, H * 0.06);
      ctx.fillStyle = '#d0d0d0'; ctx.fillRect(W * 0.3, H * 0.76, W * 0.03, H * 0.04);
      ctx.strokeStyle = 'rgba(220,220,220,0.35)'; ctx.lineWidth = 2;
      for (let k = 0; k < 3; k++) { ctx.beginPath(); const x = W * 0.31 + k * 6; for (let y = 0; y < H * 0.12; y += 4) ctx.lineTo(x + Math.sin(y * 0.08 + t * 2 + k) * 5, H * 0.75 - y); ctx.stroke(); }
      ctx.restore();
      if (this.flash > 0) { ctx.globalAlpha = this.flash * 0.3; ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
    }
  });

  // ---------- 9. Le Colosse (film catastrophe) ----------
  const cineColossus = film({
    genre: 'Un film de monstre géant',
    subs: [[4, 7, 'Ce soir-là, la baie se mit à trembler.'], [7.3, 10.5, 'Quarante mètres de pierre et de colère.'], [10.9, 13.9, 'Il regarda la ville. Il regarda ton écran.'], [14.1, 16.9, 'Puis il montra la sortie, et s\'en alla.']],
    init(W, H) { this.city = mkCity(W, -30, W + 30, H * 0.08, H * 0.3, 3); this.birds = Array.from({ length: 22 }, () => ({ x: rnd(0.3, 0.8), y: rnd(0.3, 0.5), ph: rnd(0, TAU), v: rnd(0.8, 1.3) })); this.step = 0; this.dust = []; },
    update(dt, t, W, H) {
      const u = t - 3;
      if (u > 5 && u < 14) { this.step -= dt; if (this.step <= 0) { this.step = 1.5; this.quake(0.32); for (let i = 0; i < 14; i++) this.dust.push({ x: this.cx + rnd(-1, 1) * W * 0.12, y: H * 0.7, vx: rnd(-80, 80), vy: rnd(-60, -10), r: rnd(20, 50), life: 1.6 }); } }
      for (const d of this.dust) { d.x += d.vx * dt; d.y += d.vy * dt; d.r += 30 * dt; d.life -= dt; }
      prune(this.dust, (d) => d.life > 0);
    },
    draw(ctx, t, W, H) {
      const u = t - 3, gy = H * 0.7;
      ctx.fillStyle = vgrad(ctx, 0, gy, [[0, '#14173a'], [0.55, '#4b2e62'], [1, '#c77a52']]); ctx.fillRect(0, 0, W, H);
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 3; i++) { const a = -Math.PI / 2 + Math.sin(t * 0.6 + i * 2) * 0.5, x0 = W * (0.25 + i * 0.25), g = ctx.createLinearGradient(x0, gy, x0 + Math.cos(a) * H, gy + Math.sin(a) * H); g.addColorStop(0, 'rgba(220,230,255,0.22)'); g.addColorStop(1, 'rgba(220,230,255,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x0, gy); ctx.lineTo(x0 + Math.cos(a - 0.05) * H, gy + Math.sin(a - 0.05) * H); ctx.lineTo(x0 + Math.cos(a + 0.05) * H, gy + Math.sin(a + 0.05) * H); ctx.fill(); }
      ctx.restore();
      // le colosse
      const rise = easeOutCubic(smooth(1, 7, u)), leave = smooth(13, 16, u), S = H * 0.6 * (1 - leave * 0.35);
      const cx = W * 0.52 + leave * W * 0.3, base = gy + (1 - rise) * S * 1.05; this.cx = cx;
      const point = smooth(9.6, 11.2, u) * (1 - smooth(13.2, 14, u));
      ctx.save(); ctx.translate(cx, base); ctx.scale(S / 100, S / 100); ctx.globalAlpha = 1 - leave * 0.6;
      ctx.fillStyle = '#121022';
      ctx.beginPath(); ctx.moveTo(-34, 0); ctx.lineTo(-38, -46); ctx.quadraticCurveTo(-40, -70, -26, -78); ctx.lineTo(26, -78); ctx.quadraticCurveTo(40, -70, 38, -46); ctx.lineTo(34, 0); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-14, -78); ctx.lineTo(-12, -94); ctx.quadraticCurveTo(0, -102, 12, -94); ctx.lineTo(14, -78); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-30, -74); ctx.quadraticCurveTo(-52, -52, -48, -20); ctx.lineTo(-38, -22); ctx.quadraticCurveTo(-40, -48, -24, -62); ctx.fill();
      ctx.save(); ctx.translate(30, -72); ctx.rotate(lerp(0.5, -1.15, point)); ctx.beginPath(); ctx.moveTo(-4, -6); ctx.quadraticCurveTo(14, 18, 12, 48); ctx.lineTo(2, 48); ctx.quadraticCurveTo(0, 22, -10, 6); ctx.fill(); ctx.restore();
      ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = 'rgba(255,170,80,0.75)'; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(-10, -70); ctx.lineTo(-4, -50); ctx.lineTo(-12, -30); ctx.moveTo(14, -64); ctx.lineTo(8, -40); ctx.lineTo(18, -16); ctx.stroke();
      drawGlow(ctx, '255,190,90', -5, -88, 4, 1); drawGlow(ctx, '255,190,90', 5, -88, 4, 1); drawGlow(ctx, '255,120,50', 0, -50, 26, 0.25);
      ctx.restore();
      for (const d of this.dust) drawGlow(ctx, '120,100,120', d.x, d.y, d.r, 0.35 * d.life);
      drawCity(ctx, this.city, gy, '#07060f', '#ffd27a', 0.85, t, this.trauma * 0.6);
      ctx.fillStyle = vgrad(ctx, gy, H, [[0, '#1b1530'], [1, '#05040c']]); ctx.fillRect(0, gy, W, H - gy);
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.25; ctx.fillStyle = '#ffd27a';
      for (let k = 0; k < 40; k++) { const x = (k * 97) % W, y = gy + 6 + ((k * 13) % (H - gy - 10)); ctx.fillRect(x + Math.sin(t * 2 + k) * 6, y, 14, 1.5); }
      if (rise > 0 && rise < 0.98) { ctx.globalAlpha = 0.4; ctx.strokeStyle = '#d8d0ff'; for (let k = 0; k < 3; k++) { const r = ((t * 120 + k * 80) % 260); ctx.beginPath(); ctx.ellipse(cx, gy + 20, r * 2, r * 0.25, 0, 0, TAU); ctx.stroke(); } }
      ctx.restore();
      ctx.strokeStyle = '#0a0812'; ctx.lineWidth = 1.6;
      for (const b of this.birds) { if (u < 2.5) continue; const k = (u - 2.5) * 0.09 * b.v, x = (b.x - k) * W, y = (b.y - k * 0.5) * H, w = Math.sin(t * 12 + b.ph) * 5; ctx.beginPath(); ctx.moveTo(x - 7, y - w); ctx.lineTo(x, y); ctx.lineTo(x + 7, y - w); ctx.stroke(); }
    }
  });

  // ---------- 10. Éruption ----------
  const cineEruption = film({
    genre: 'Un film catastrophe',
    subs: [[4, 7, 'Le volcan dormait depuis mille ans.'], [7.3, 10.5, 'Il s\'est réveillé au trois-centième clic.'], [10.9, 13.9, 'Évacuation immédiate de la page.'], [14.1, 16.9, 'Suivez les panneaux verts.']],
    init(W, H) {
      this.smoke = []; this.lava = []; this.embers = Array.from({ length: 80 }, () => ({ x: Math.random(), y: Math.random(), v: rnd(0.02, 0.07), s: rnd(1, 2.5) }));
      this.houses = Array.from({ length: 14 }, (_, i) => ({ x: (i / 13) * 1.1 - 0.05, w: rnd(0.04, 0.07), h: rnd(0.04, 0.08), lit: Math.random() < 0.7 }));
      this.cars = Array.from({ length: 6 }, (_, i) => ({ x: 0.3 + i * 0.12, v: rnd(0.04, 0.07) }));
      this.flows = [-0.6, 0.1, 0.7].map((d) => ({ d, seed: rnd(0, 10) })); this.erupted = false; this.boltT = 0; this.bolt = null;
    },
    update(dt, t, W, H) {
      const u = t - 3, crater = [W * 0.5, H * 0.3], power = smooth(2, 3, u) * (1 - smooth(12.5, 14, u));
      if (!this.erupted && u > 2.2) { this.erupted = true; this.quake(1); }
      this.sAcc = (this.sAcc || 0) + dt * (u < 2.2 ? 6 : 16);
      if (u > 0.5 && u < 13.5) while (this.sAcc > 1) { this.sAcc--; this.smoke.push({ x: crater[0] + rnd(-20, 20), y: crater[1], vx: rnd(-14, 14) + 10, vy: -rnd(40, 90) * (u < 2.2 ? 0.5 : 1.4), r: rnd(18, 34), life: rnd(4.5, 6.5), max: 6.5 }); }
      for (const s of this.smoke) { s.x += s.vx * dt; s.y += s.vy * dt; s.vy *= Math.exp(-0.25 * dt); s.r += 14 * dt; s.life -= dt; }
      prune(this.smoke, (s) => s.life > 0 && s.y > -200);
      this.lAcc = (this.lAcc || 0) + dt * 130 * power;
      while (this.lAcc > 1) { this.lAcc--; const a = -Math.PI / 2 + rnd(-0.55, 0.55), v = rnd(200, 520) * (H / 800); this.lava.push({ x: crater[0] + rnd(-10, 10), y: crater[1], vx: Math.cos(a) * v, vy: Math.sin(a) * v, big: Math.random() < 0.08, life: 3 }); }
      for (const p of this.lava) { p.vy += 420 * (H / 800) * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; }
      prune(this.lava, (p) => p.life > 0 && p.y < H);
      if (u > 4 && u < 13) { this.boltT -= dt; if (this.boltT <= 0) { this.boltT = rnd(0.4, 1.2); this.bolt = { x: crater[0] + rnd(-W * 0.15, W * 0.15), y: crater[1] - rnd(H * 0.12, H * 0.25), a: 1 }; } }
      if (this.bolt) this.bolt.a -= dt * 5;
      for (const e of this.embers) { e.y -= e.v * dt; e.x += Math.sin(t + e.y * 10) * 0.0006; if (e.y < 0) { e.y = 1; e.x = Math.random(); } }
      for (const c of this.cars) c.x -= c.v * dt * smooth(9, 10, u);
    },
    draw(ctx, t, W, H) {
      const u = t - 3, gy = H * 0.78, px = W * 0.5, py = H * 0.3, glow = smooth(2, 3.5, u);
      ctx.fillStyle = vgrad(ctx, 0, gy, [[0, '#0e0820'], [0.55, mixHex('#2b1640', '#4b1f3a', glow)], [1, mixHex('#5a2a3a', '#c2582a', glow)]]); ctx.fillRect(0, 0, W, H);
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; drawGlow(ctx, '255,120,40', px, py, W * 0.45, 0.25 + 0.35 * glow); ctx.restore();
      for (const s of this.smoke) { const k = s.life / s.max; drawGlow(ctx, '104,88,102', s.x, s.y, s.r * 2.2, 0.85 * Math.min(1, k * 2)); }
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; for (const s of this.smoke) if (s.y > py - H * 0.25) drawGlow(ctx, '255,110,40', s.x, s.y, s.r * 1.4, 0.12 * glow); ctx.restore();
      if (this.bolt && this.bolt.a > 0) bolt(ctx, this.bolt.x, this.bolt.y, this.bolt.x + rnd(-40, 40), this.bolt.y + H * 0.12, this.bolt.a, 16);
      // le cône
      ctx.fillStyle = '#1a0e14'; ctx.beginPath(); ctx.moveTo(W * 0.02, gy + 2);
      for (let x = W * 0.02; x <= px - W * 0.05; x += 12) ctx.lineTo(x, gy - (gy - py) * Math.pow((x - W * 0.02) / (px - W * 0.07), 1.6) + noise1(x * 0.02, 3) * 6);
      ctx.lineTo(px - W * 0.05, py); ctx.lineTo(px + W * 0.05, py);
      for (let x = px + W * 0.05; x <= W * 0.98; x += 12) ctx.lineTo(x, gy - (gy - py) * Math.pow((W * 0.98 - x) / (W * 0.98 - px - W * 0.05), 1.6) + noise1(x * 0.02, 7) * 6);
      ctx.lineTo(W * 0.98, gy + 2); ctx.fill();
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      drawGlow(ctx, '255,160,60', px, py + 4, W * 0.07, glow);
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      for (const fl of this.flows) {
        const prog = smooth(3, 11, u); if (prog <= 0) continue; ctx.beginPath(); ctx.moveTo(px + fl.d * W * 0.03, py);
        const n = 30; for (let i = 1; i <= n * prog; i++) { const k = i / n, x = px + fl.d * W * 0.3 * k + noise1(k * 6, fl.seed) * W * 0.03, y = py + (gy - py) * k; ctx.lineTo(x, y); }
        [[12, 'rgba(255,90,30,0.5)'], [4, 'rgba(255,210,110,0.95)']].forEach(([w, c]) => { ctx.lineWidth = w * (H / 800); ctx.strokeStyle = c; ctx.stroke(); });
      }
      for (const p of this.lava) { const k = clamp(p.life / 3, 0, 1); drawGlow(ctx, k > 0.6 ? '255,230,140' : '255,130,40', p.x, p.y, (p.big ? 9 : 4) * (H / 800), 0.9 * k + 0.2); }
      ctx.fillStyle = '#ffb060'; for (const e of this.embers) { ctx.globalAlpha = 0.6 * glow; ctx.fillRect(e.x * W, e.y * H, e.s, e.s); }
      ctx.restore();
      // le village qui évacue
      ctx.fillStyle = '#07040a'; ctx.fillRect(0, gy, W, H - gy);
      for (const h of this.houses) { const x = h.x * W, w = h.w * W, hh = h.h * H; ctx.fillStyle = '#07040a'; ctx.fillRect(x, gy - hh, w, hh); ctx.beginPath(); ctx.moveTo(x - 4, gy - hh); ctx.lineTo(x + w / 2, gy - hh - w * 0.4); ctx.lineTo(x + w + 4, gy - hh); ctx.fill(); if (h.lit) { ctx.fillStyle = '#ffcf7a'; ctx.fillRect(x + w * 0.3, gy - hh * 0.6, w * 0.22, hh * 0.25); } }
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (const c of this.cars) { const x = c.x * W, y = gy + H * 0.05; drawGlow(ctx, '255,250,220', x, y, 14, 0.9); ctx.globalAlpha = 0.4; const g = ctx.createLinearGradient(x, y, x - W * 0.12, y); g.addColorStop(0, 'rgba(255,250,220,0.6)'); g.addColorStop(1, 'rgba(255,250,220,0)'); ctx.fillStyle = g; ctx.fillRect(x - W * 0.12, y - 4, W * 0.12, 8); ctx.globalAlpha = 1; }
      ctx.restore();
      const sk = smooth(8, 9.5, u); if (sk > 0) { ctx.fillStyle = '#3a3a3a'; ctx.fillRect(W * 0.12, gy - H * 0.02, 6, H * 0.16); exitSign(ctx, W * 0.04, gy - H * 0.14, W * 0.18, 'SORTIE', '←', sk * (0.7 + 0.3 * Math.sin(t * 5))); }
    }
  });

  // ---------- 11. Forêt enchantée (conte) ----------
  const cineForest = film({
    genre: 'Un conte',
    subs: [[4, 7, 'Il était une fois une forêt où le temps s\'arrêtait.'], [7.3, 10.5, 'Ceux qui y entraient oubliaient de repartir.'], [10.9, 13.9, 'Les esprits, eux, connaissaient le chemin.'], [14.1, 16.9, 'Suis la lumière. Elle mène dehors.']],
    init(W, H) {
      this.trunks = [0, 1, 2].map((d) => Array.from({ length: 7 + d * 2 }, () => ({ x: Math.random() * 1.1 - 0.05, w: rnd(0.02, 0.05) * (1 + d * 0.7), lean: rnd(-0.04, 0.04) })));
      this.shrooms = Array.from({ length: 16 }, () => ({ x: Math.random(), s: rnd(0.6, 1.4), c: pick(['90,255,220', '140,200,255', '200,140,255']), ph: rnd(0, TAU) }));
      this.wisps = Array.from({ length: 9 }, () => ({ cx: rnd(0.15, 0.85), cy: rnd(0.25, 0.6), r: rnd(0.04, 0.12), sp: rnd(0.4, 1), ph: rnd(0, TAU), tr: [] }));
      this.flies = Array.from({ length: 50 }, () => ({ x: Math.random(), y: rnd(0.3, 0.9), ph: rnd(0, TAU) }));
    },
    draw(ctx, t, W, H) {
      const u = t - 3, gy = H * 0.82, door = [W * 0.64, gy], dh = H * 0.36, dw = dh * 0.45, open = smooth(7.5, 10, u);
      ctx.fillStyle = vgrad(ctx, 0, H, [[0, '#02070f'], [0.6, '#0a2030'], [1, '#05121b']]); ctx.fillRect(0, 0, W, H);
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; drawGlow(ctx, '200,230,255', W * 0.3, H * 0.05, H * 0.45, 0.35);
      for (let i = 0; i < 4; i++) { const x0 = W * (0.15 + i * 0.12), g = ctx.createLinearGradient(x0, 0, x0 + W * 0.25, H); g.addColorStop(0, 'rgba(200,230,255,0.09)'); g.addColorStop(1, 'rgba(200,230,255,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x0, 0); ctx.lineTo(x0 + W * 0.04, 0); ctx.lineTo(x0 + W * 0.36, H); ctx.lineTo(x0 + W * 0.22, H); ctx.fill(); }
      ctx.restore();
      const cols = ['#0d2533', '#081822', '#02070b'];
      this.trunks.forEach((layer, d) => {
        ctx.fillStyle = cols[d];
        for (const tr of layer) { const x = tr.x * W, w = tr.w * W; ctx.beginPath(); ctx.moveTo(x - w * 0.8, gy + 4); ctx.quadraticCurveTo(x - w * 0.5, gy - 20, x - w / 2 + tr.lean * W, 0); ctx.lineTo(x + w / 2 + tr.lean * W, 0); ctx.quadraticCurveTo(x + w * 0.5, gy - 20, x + w * 0.9, gy + 4); ctx.fill(); }
        ctx.fillStyle = 'rgba(120,200,210,' + (0.06 + 0.03 * Math.sin(t * 0.5 + d)).toFixed(3) + ')'; ctx.fillRect(0, gy - H * (0.18 - d * 0.04) + Math.sin(t * 0.3 + d) * 8, W, H * 0.12);
      });
      ctx.fillStyle = vgrad(ctx, gy, H, [[0, '#06141c'], [1, '#010407']]); ctx.fillRect(0, gy, W, H - gy);
      // porte de lumière et chemin de pierres
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      if (open > 0) {
        drawGlow(ctx, '150,255,210', door[0], door[1] - dh * 0.5, dh * 1.1, open * 0.8);
        const g = ctx.createLinearGradient(0, door[1] - dh, 0, door[1]); g.addColorStop(0, 'rgba(220,255,240,' + (0.9 * open).toFixed(2) + ')'); g.addColorStop(1, 'rgba(120,255,200,' + (0.5 * open).toFixed(2) + ')');
        ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(door[0] - dw / 2, door[1]); ctx.lineTo(door[0] - dw / 2, door[1] - dh * 0.72); ctx.quadraticCurveTo(door[0], door[1] - dh * 1.08, door[0] + dw / 2, door[1] - dh * 0.72); ctx.lineTo(door[0] + dw / 2, door[1]); ctx.fill();
        const n = 14; for (let i = 0; i < n; i++) { const k = i / n; if (k > smooth(8.5, 11.5, u)) break; const x = lerp(W * 0.38, door[0], k) + Math.sin(k * 6) * W * 0.04, y = lerp(H * 1.02, door[1] + 4, Math.pow(k, 0.7)); drawGlow(ctx, '150,255,210', x, y, lerp(18, 6, k), 0.7 + 0.3 * Math.sin(t * 4 + i)); }
      }
      for (const m of this.shrooms) {
        const x = m.x * W, s = m.s * Math.min(W, H) * 0.022, pul = 0.7 + 0.3 * Math.sin(t * 2 + m.ph);
        drawGlow(ctx, m.c, x, gy - s * 1.3, s * 4, 0.35 * pul);
        ctx.globalAlpha = 0.9; ctx.fillStyle = 'rgb(' + m.c + ')'; ctx.beginPath(); ctx.ellipse(x, gy - s * 1.5, s * 1.3, s * 0.8, 0, Math.PI, TAU); ctx.fill();
        ctx.fillStyle = 'rgba(220,255,250,0.7)'; ctx.fillRect(x - s * 0.18, gy - s * 1.5, s * 0.36, s * 1.5);
      }
      for (const wsp of this.wisps) {
        const go = smooth(10.5, 13.5, u), a = t * wsp.sp + wsp.ph;
        let x = (wsp.cx + Math.cos(a) * wsp.r) * W, y = (wsp.cy + Math.sin(a * 1.3) * wsp.r * 0.6) * H;
        x = lerp(x, door[0], go); y = lerp(y, door[1] - dh * 0.45, go);
        wsp.tr.unshift(x, y); if (wsp.tr.length > 24) wsp.tr.length = 24;
        for (let k = 2; k < wsp.tr.length; k += 2) drawGlow(ctx, '170,255,230', wsp.tr[k], wsp.tr[k + 1], 8 * (1 - k / 24), 0.5 * (1 - k / 24));
        drawGlow(ctx, '170,255,230', x, y, 22, 0.8); drawGlow(ctx, '255,255,255', x, y, 5, 1);
      }
      for (const f of this.flies) { const I = Math.pow(Math.max(0, Math.sin(t * 2 + f.ph)), 4); drawGlow(ctx, '220,255,140', f.x * W + Math.sin(t * 0.7 + f.ph) * 20, f.y * H + Math.cos(t * 0.5 + f.ph) * 14, 10, I); }
      ctx.restore();
    }
  });

  // ---------- 12. Invasion (science-fiction) ----------
  function cow(ctx, x, y, s, rot) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(s / 60, s / 60);
    ctx.fillStyle = '#f2efe6'; ctx.beginPath(); ctx.ellipse(0, 0, 30, 16, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#16151c'; ctx.beginPath(); ctx.ellipse(-8, -4, 9, 7, 0.4, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.ellipse(12, 5, 7, 5, -0.3, 0, TAU); ctx.fill();
    ctx.fillStyle = '#f2efe6'; ctx.beginPath(); ctx.ellipse(32, -8, 11, 8, 0.3, 0, TAU); ctx.fill(); ctx.fillStyle = '#e8a9a0'; ctx.beginPath(); ctx.ellipse(40, -5, 5, 4, 0.3, 0, TAU); ctx.fill();
    ctx.fillStyle = '#16151c'; for (const lx of [-20, -10, 12, 22]) ctx.fillRect(lx, 12, 4, 13);
    ctx.restore();
  }
  function car(ctx, x, y, s, rot) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(s / 70, s / 70);
    ctx.fillStyle = '#2a4b8f'; ctx.beginPath(); ctx.moveTo(-35, 6); ctx.lineTo(-33, -6); ctx.lineTo(-16, -8); ctx.lineTo(-8, -18); ctx.lineTo(14, -18); ctx.lineTo(24, -8); ctx.lineTo(35, -6); ctx.lineTo(35, 6); ctx.fill();
    ctx.fillStyle = '#9fc6ff'; ctx.fillRect(-6, -15, 9, 7); ctx.fillRect(6, -15, 9, 7);
    ctx.fillStyle = '#0a0f1f'; ctx.beginPath(); ctx.arc(-20, 7, 6, 0, TAU); ctx.arc(20, 7, 6, 0, TAU); ctx.fill();
    ctx.restore();
  }
  const cineInvasion = film({
    genre: 'Un film de science-fiction',
    subs: [[4, 7, 'Ils sont venus de très loin.'], [7.3, 10.5, 'Ils ont étudié la Terre. Ses vaches. Ses voitures.'], [10.9, 13.9, 'Puis ils ont essayé ton bouton rouge…'], [14.1, 16.9, '…et ils ont préféré repartir.']],
    init() { this.stars = mkStars(140); this.motes = Array.from({ length: 60 }, () => ({ x: rnd(-1, 1), y: Math.random(), v: rnd(0.15, 0.4) })); this.drop = { y: 0, vy: 0, done: false, bounce: 0 }; },
    update(dt, t) { for (const m of this.motes) { m.y -= m.v * dt; if (m.y < 0) { m.y = 1; m.x = rnd(-1, 1); } } },
    draw(ctx, t, W, H) {
      const u = t - 3, gy = H * 0.8, Ws = Math.min(W * 0.62, 760), hs = Ws * 0.16;
      const arrive = easeOutCubic(smooth(0.3, 4.2, u)), leave = Math.pow(smooth(13.4, 14.6, u), 2);
      const sx = W / 2 + Math.sin(t * 0.7) * 10, sy = lerp(-H * 0.3, H * 0.28, arrive) - leave * H * 1.2 + Math.sin(t * 1.3) * 5;
      ctx.fillStyle = vgrad(ctx, 0, gy, [[0, '#02040e'], [1, '#0f1d3c']]); ctx.fillRect(0, 0, W, H);
      drawStars(ctx, this.stars, W, gy, t, 0.8);
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; drawGlow(ctx, '120,200,255', sx, sy, Ws * 0.9, 0.18 * arrive * (1 - leave)); ctx.restore();
      // champs, ferme
      ctx.fillStyle = '#071410'; ctx.fillRect(0, gy, W, H - gy); ridge(ctx, -20, W + 20, gy + 2, H * 0.03, 0.01, 2, gy + 4, '#071410', 14);
      ctx.fillStyle = '#0a0c18'; ctx.fillRect(W * 0.08, gy - H * 0.12, W * 0.1, H * 0.12); ctx.beginPath(); ctx.moveTo(W * 0.07, gy - H * 0.12); ctx.lineTo(W * 0.13, gy - H * 0.19); ctx.lineTo(W * 0.19, gy - H * 0.12); ctx.fill();
      ctx.fillStyle = '#ffcf7a'; ctx.fillRect(W * 0.115, gy - H * 0.08, W * 0.02, H * 0.03);
      ctx.strokeStyle = '#0d1222'; ctx.lineWidth = 2; ctx.beginPath(); for (let x = W * 0.22; x < W * 0.95; x += 26) { ctx.moveTo(x, gy + 4); ctx.lineTo(x, gy - 14); } ctx.moveTo(W * 0.22, gy - 10); ctx.lineTo(W * 0.95, gy - 10); ctx.stroke();
      // faisceau tracteur
      const beam = smooth(4.6, 5.2, u) * (1 - smooth(12.6, 13.2, u)) * (0.85 + 0.15 * Math.sin(t * 20));
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      if (beam > 0) {
        const g = ctx.createLinearGradient(0, sy, 0, gy); g.addColorStop(0, 'rgba(160,240,255,' + (0.55 * beam).toFixed(2) + ')'); g.addColorStop(1, 'rgba(160,240,255,' + (0.12 * beam).toFixed(2) + ')');
        ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(sx - Ws * 0.12, sy + hs * 0.4); ctx.lineTo(sx + Ws * 0.12, sy + hs * 0.4); ctx.lineTo(sx + Ws * 0.3, gy + 6); ctx.lineTo(sx - Ws * 0.3, gy + 6); ctx.fill();
        drawGlow(ctx, '160,240,255', sx, gy, Ws * 0.35, 0.5 * beam);
        for (const m of this.motes) drawGlow(ctx, '220,250,255', sx + m.x * Ws * 0.22 * (0.4 + m.y), lerp(sy + hs, gy, m.y), 3, beam);
      }
      ctx.restore();
      // ce que le faisceau emporte
      const lift = (a, b) => smooth(a, b, u), topY = sy + hs * 0.3;
      const c1 = lift(5, 7.4); if (c1 < 1) cow(ctx, sx - Ws * 0.05, lerp(gy - 18, topY, easeOutCubic(c1)), Ws * 0.16 * (1 - c1 * 0.6), Math.sin(t * 2) * 0.3 * c1);
      const c2 = lift(7.4, 9.6); if (c2 < 1) car(ctx, sx + Ws * 0.18 - c2 * Ws * 0.18, lerp(gy - 10, topY, easeOutCubic(c2)), Ws * 0.18 * (1 - c2 * 0.6), Math.sin(t * 1.6) * 0.4 * c2);
      const c3 = lift(9.8, 11.8), d = this.drop, br = Ws * 0.07;
      if (u > 11.9) { if (!d.done) { d.done = true; d.y = topY; d.vy = 0; } d.vy += 2200 * (1 / 60); d.y += d.vy / 60; if (d.y > gy - br * 1.2) { d.y = gy - br * 1.2; if (d.vy > 200) { this.quake(0.35); d.vy = -d.vy * 0.35; } else d.vy = 0; } }
      if (u > 9.6) bigButton(ctx, sx + Math.sin(t * 3) * 4 * (u < 11.9 ? 1 : 0), u < 11.9 ? lerp(gy - br * 1.2, topY + br, easeOutCubic(c3)) : d.y, br, 0);
      if (u > 11.9 && u < 13.4) { ctx.fillStyle = '#8fdcff'; ctx.textAlign = 'center'; ctx.font = '400 ' + Math.round(Ws * 0.04) + 'px ' + F_SIGN; ctx.fillText('NON MERCI.', sx, sy - hs * 1.3); }
      // la soucoupe
      ctx.save(); ctx.translate(sx, sy);
      ctx.fillStyle = 'rgba(150,230,255,0.35)'; ctx.beginPath(); ctx.ellipse(0, -hs * 0.35, Ws * 0.16, hs * 0.75, 0, Math.PI, TAU); ctx.fill();
      const hull = ctx.createLinearGradient(0, -hs * 0.4, 0, hs * 0.5); hull.addColorStop(0, '#c6d0e4'); hull.addColorStop(0.5, '#56627e'); hull.addColorStop(1, '#1a2034');
      ctx.fillStyle = hull; ctx.beginPath(); ctx.ellipse(0, 0, Ws / 2, hs * 0.5, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#121828'; ctx.beginPath(); ctx.ellipse(0, hs * 0.22, Ws * 0.22, hs * 0.22, 0, 0, TAU); ctx.fill();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 18; i++) { const a = (i / 18) * TAU + t * 1.5, x = Math.cos(a) * Ws * 0.46, y = Math.sin(a) * hs * 0.28; if (Math.sin(a) < -0.2) continue; drawGlow(ctx, i % 3 ? '140,230,255' : '200,160,255', x, y + hs * 0.05, 12, 0.9); }
      drawGlow(ctx, '160,240,255', 0, hs * 0.25, Ws * 0.12, 0.6 + 0.3 * beam);
      ctx.restore();
    }
  });

  // ---------- 13. Course-poursuite (action) ----------
  const cineChase = film({
    genre: "Un film d'action",
    subs: [[4, 7, 'Ils te poursuivent depuis le premier clic.'], [7.3, 10.5, 'Les notifications. Les « encore un ». Les minutes.'], [10.9, 13.9, 'Une seule issue possible.'], [14.1, 16.9, 'Prends la sortie. Maintenant.']],
    init(W, H) { this.travel = 0; this.city = mkCity(W, -40, W + 40, H * 0.04, H * 0.14, 2); },
    update(dt) { this.travel += dt * 55; },
    draw(ctx, t, W, H) {
      const u = t - 3, hy = H * 0.44, F = H * 0.62, camH = 1.6, steer = smooth(12.4, 14.2, u);
      const vpx = W / 2 - steer * W * 0.22 + Math.sin(t * 0.6) * W * 0.02, proj = (X, d) => [vpx + (X - steer * 5) * F / d, hy + (camH * F) / d];
      ctx.fillStyle = vgrad(ctx, 0, hy, [[0, '#04050f'], [1, '#1a1840']]); ctx.fillRect(0, 0, W, H);
      ctx.save(); ctx.translate(vpx - W / 2, 0); drawCity(ctx, this.city, hy + 2, '#0a0b1e', '#ffd27a', 0.7, t); ctx.restore();
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; drawGlow(ctx, '255,160,90', vpx, hy, W * 0.3, 0.25); ctx.restore();
      ctx.fillStyle = '#05060c'; ctx.fillRect(0, hy, W, H - hy);
      const road = (x0, x1, col) => { const a = proj(x0, 2), b = proj(x1, 2), c = proj(x1, 300), d = proj(x0, 300); ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(c[0], c[1]); ctx.lineTo(d[0], d[1]); ctx.fill(); };
      road(-5, 5, '#1b1f36');
      ctx.strokeStyle = 'rgba(232,224,200,0.55)'; ctx.lineWidth = 2; ctx.beginPath(); for (const X of [-4.8, 4.8]) { const a = proj(X, 1.6), b = proj(X, 300); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); } ctx.stroke();
      if (steer > 0) { ctx.globalAlpha = steer; road(5, 10, '#15182a'); ctx.globalAlpha = 1; }
      ctx.fillStyle = '#e8e0c8';
      for (let k = 0; k < 40; k++) { const d0 = 2 + k * 8 - (this.travel % 8); if (d0 < 1.6) continue; for (const X of [-1.7, 1.7]) { const a = proj(X - 0.07, d0), b = proj(X + 0.07, d0), c = proj(X + 0.07, d0 + 3), e = proj(X - 0.07, d0 + 3); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(c[0], c[1]); ctx.lineTo(e[0], e[1]); ctx.fill(); } }
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (let k = 0; k < 16; k++) { const d0 = 2 + k * 18 - (this.travel % 18); if (d0 < 1.5) continue; for (const X of [-6.5, 6.5]) { const p = proj(X, d0), top = proj(X, d0)[1] - (5 * F) / d0; const s = F / d0; ctx.globalAlpha = 1; ctx.fillStyle = '#20243a'; ctx.fillRect(p[0] - s * 0.06, top, s * 0.12, p[1] - top); drawGlow(ctx, '255,210,140', p[0], top, s * 1.2, clamp(4 / d0, 0, 0.9)); } }
      // portiques
      for (const [at, txt, arr] of [[6.6, 'SORTIE 1 km', ''], [10.2, 'SORTIE', '→']]) {
        if (u < at || u > at + 3.4) continue; const d0 = 2.2 + 90 * Math.pow(1 - smooth(at, at + 3.4, u), 2);
        const l = proj(-6, d0), r = proj(6, d0), top = l[1] - (7 * F) / d0, s = F / d0;
        ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = '#262b44'; ctx.fillRect(l[0], top, s * 0.25, l[1] - top); ctx.fillRect(r[0] - s * 0.25, top, s * 0.25, r[1] - top); ctx.fillRect(l[0], top, r[0] - l[0], s * 0.3);
        exitSign(ctx, lerp(l[0], r[0], 0.55), top + s * 0.35, s * 4.4, txt, arr, 0.5);
      }
      ctx.restore();
      // lignes de vitesse
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = 'rgba(220,230,255,0.25)'; ctx.lineWidth = 1.5; ctx.beginPath();
      for (let i = 0; i < 26; i++) { const a = (i / 26) * TAU + Math.floor(t * 20) * 0.37, r0 = W * (0.3 + ((t * 3 + i * 0.37) % 1) * 0.5); ctx.moveTo(vpx + Math.cos(a) * r0, hy + Math.sin(a) * r0 * 0.6); ctx.lineTo(vpx + Math.cos(a) * (r0 + W * 0.12), hy + Math.sin(a) * (r0 + W * 0.12) * 0.6); }
      ctx.stroke(); ctx.restore();
      // notre voiture, vue de dos
      const cs = Math.min(W * 0.34, H * 0.5), cx = W / 2 + steer * W * 0.12 + Math.sin(t * 5) * 3, cy = H * 0.86;
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(steer * 0.06 * Math.sin(Math.PI * steer)); ctx.scale(cs / 200, cs / 200);
      ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.beginPath(); ctx.ellipse(0, 30, 110, 12, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#0f1630'; ctx.beginPath(); ctx.moveTo(-96, 24); ctx.lineTo(-92, -10); ctx.lineTo(-60, -20); ctx.lineTo(-44, -52); ctx.lineTo(44, -52); ctx.lineTo(60, -20); ctx.lineTo(92, -10); ctx.lineTo(96, 24); ctx.fill();
      ctx.fillStyle = '#2a4b8f'; ctx.beginPath(); ctx.moveTo(-40, -47); ctx.lineTo(40, -47); ctx.lineTo(52, -22); ctx.lineTo(-52, -22); ctx.fill();
      ctx.fillStyle = '#f1bf4f'; ctx.fillRect(-22, 2, 44, 10);
      ctx.globalCompositeOperation = 'lighter'; for (const s of [-1, 1]) { ctx.fillStyle = '#ff8a3d'; ctx.fillRect(s * 62 - 18, -10, 36, 8); drawGlow(ctx, '255,120,60', s * 70, -6, 26, 0.7); }
      drawGlow(ctx, '120,180,255', -60, 30, 18 + Math.random() * 8, 0.6); drawGlow(ctx, '120,180,255', 60, 30, 18 + Math.random() * 8, 0.6);
      ctx.restore();
      // gyrophares des poursuivants (bleu et violet)
      const chase = 1 - steer, bl = Math.sin(t * 14) > 0;
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      drawGlow(ctx, bl ? '70,120,255' : '170,90,255', bl ? 0 : W, H, W * 0.5, 0.45 * chase); ctx.restore();
      // compteur
      const sp = Math.round(170 + 30 * Math.sin(t * 0.8) + 20 * smooth(0, 3, u)), r = Math.min(W, H) * 0.07, hx = W * 0.09, hy2 = H * 0.8;
      ctx.strokeStyle = 'rgba(255,255,255,0.2)'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(hx, hy2, r, Math.PI * 0.8, Math.PI * 2.2); ctx.stroke();
      ctx.strokeStyle = '#8fdcff'; ctx.beginPath(); ctx.arc(hx, hy2, r, Math.PI * 0.8, Math.PI * (0.8 + 1.4 * sp / 260)); ctx.stroke();
      ctx.fillStyle = '#fff3c4'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = '400 ' + Math.round(r * 0.5) + 'px ' + F_SIGN; ctx.fillText(String(sp), hx, hy2); ctx.font = '600 ' + Math.round(r * 0.22) + 'px ' + F_TEXT; ctx.fillText('km/h', hx, hy2 + r * 0.45);
    }
  });

  // ---------- 14. Le Bal (comédie romantique) ----------
  const cineBall = film({
    genre: 'Une comédie romantique',
    subs: [[4, 7, 'Au bal, on ne compte pas les heures.'], [7.3, 10.5, "On danse, on tourne, on oublie l'horloge."], [10.9, 13.9, 'Mais à minuit, tout le monde rentre.'], [14.1, 16.9, 'Même toi. Surtout toi.']],
    init() {
      this.pairs = Array.from({ length: 9 }, (_, i) => ({ a: (i / 9) * TAU, r: rnd(0.55, 1), col: pick(['#2a4b8f', '#f1bf4f', '#8a3d7a', '#3fa7a0', '#fff3c4']), ph: rnd(0, TAU) }));
      this.dust = Array.from({ length: 90 }, () => ({ x: Math.random(), y: Math.random(), v: rnd(0.005, 0.02), p: rnd(0, TAU) })); this.chimed = 0;
    },
    update(dt, t) { const u = t - 3; for (const d of this.dust) { d.y -= d.v * dt; if (d.y < 0) d.y = 1; } const c = Math.floor(clamp((u - 10) / 0.45, 0, 3)); if (c > this.chimed) { this.chimed = c; this.quake(0.12); } },
    draw(ctx, t, W, H) {
      const u = t - 3, fy = H * 0.56, dim = smooth(10.4, 12, u), leaveK = smooth(11, 14.5, u);
      ctx.fillStyle = vgrad(ctx, 0, fy, [[0, '#140c1c'], [1, '#3a2232']]); ctx.fillRect(0, 0, W, fy);
      // fenêtres hautes et clair de lune
      ctx.save();
      for (let i = 0; i < 4; i++) {
        const x = W * (0.12 + i * 0.22), w = W * 0.07, top = H * 0.12, h = H * 0.34;
        ctx.fillStyle = '#1d2c5a'; ctx.beginPath(); ctx.moveTo(x, top + h); ctx.lineTo(x, top + w * 0.5); ctx.arc(x + w / 2, top + w * 0.5, w / 2, Math.PI, TAU); ctx.lineTo(x + w, top + h); ctx.fill();
        ctx.globalCompositeOperation = 'lighter'; const g = ctx.createLinearGradient(x, top, x + W * 0.1, H); g.addColorStop(0, 'rgba(170,200,255,0.16)'); g.addColorStop(1, 'rgba(170,200,255,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x, top + h); ctx.lineTo(x + w, top + h); ctx.lineTo(x + w + W * 0.12, H); ctx.lineTo(x + W * 0.05, H); ctx.fill(); ctx.globalCompositeOperation = 'source-over';
      }
      ctx.restore();
      ctx.fillStyle = '#4a3030'; for (let i = 0; i < 5; i++) { const x = W * (0.01 + i * 0.22); const g = ctx.createLinearGradient(x, 0, x + W * 0.04, 0); g.addColorStop(0, '#6b4b2a'); g.addColorStop(0.5, '#c9a15a'); g.addColorStop(1, '#5a3d22'); ctx.fillStyle = g; ctx.fillRect(x, H * 0.06, W * 0.04, fy - H * 0.06); }
      // horloge
      const ckx = W / 2, cky = H * 0.2, cr = Math.min(W, H) * 0.07, mins = lerp(50, 60, smooth(0, 10, u));
      ctx.fillStyle = '#fff3c4'; ctx.beginPath(); ctx.arc(ckx, cky, cr, 0, TAU); ctx.fill(); ctx.strokeStyle = '#a87a2a'; ctx.lineWidth = cr * 0.12; ctx.stroke();
      ctx.strokeStyle = '#141b36'; ctx.lineCap = 'round'; ctx.lineWidth = cr * 0.08; const ma = (mins / 60) * TAU - Math.PI / 2, ha = ((11 + mins / 60) / 12) * TAU - Math.PI / 2;
      ctx.beginPath(); ctx.moveTo(ckx, cky); ctx.lineTo(ckx + Math.cos(ma) * cr * 0.8, cky + Math.sin(ma) * cr * 0.8); ctx.moveTo(ckx, cky); ctx.lineTo(ckx + Math.cos(ha) * cr * 0.5, cky + Math.sin(ha) * cr * 0.5); ctx.stroke();
      if (u > 10) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; for (let k = 0; k < 3; k++) { const p = (u - 10 - k * 0.45); if (p > 0 && p < 1.2) { ctx.globalAlpha = 1 - p / 1.2; ctx.strokeStyle = '#f1bf4f'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(ckx, cky, cr * (1 + p * 2.5), 0, TAU); ctx.stroke(); } } ctx.restore(); }
      // parquet en damier
      ctx.fillStyle = '#2a1820'; ctx.fillRect(0, fy, W, H - fy);
      for (let r = 0; r < 10; r++) { const y0 = fy + (H - fy) * Math.pow(r / 10, 1.6), y1 = fy + (H - fy) * Math.pow((r + 1) / 10, 1.6), n = 12; for (let c = -n; c < n; c++) { if ((r + c) % 2) continue; const k0 = (y0 - fy) / (H - fy), k1 = (y1 - fy) / (H - fy), xa = W / 2 + (c / n) * W * lerp(0.6, 1.6, k0), xb = W / 2 + ((c + 1) / n) * W * lerp(0.6, 1.6, k0), xc = W / 2 + ((c + 1) / n) * W * lerp(0.6, 1.6, k1), xd = W / 2 + (c / n) * W * lerp(0.6, 1.6, k1); ctx.fillStyle = '#4a3036'; ctx.beginPath(); ctx.moveTo(xa, y0); ctx.lineTo(xb, y0); ctx.lineTo(xc, y1); ctx.lineTo(xd, y1); ctx.fill(); } }
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; drawGlow(ctx, '255,200,120', W / 2, fy + H * 0.12, W * 0.35, 0.3 * (1 - dim)); ctx.restore();
      // les couples
      const list = this.pairs.map((p) => { const a = p.a + t * 0.35 * (1 - leaveK), rx = W * 0.32 * p.r, ry = H * 0.12 * p.r; let x = W / 2 + Math.cos(a) * rx, y = fy + H * 0.16 + Math.sin(a) * ry; x = lerp(x, W * 0.94, leaveK * leaveK); y = lerp(y, fy + H * 0.06, leaveK); return { p, x, y }; }).sort((a, b) => a.y - b.y);
      for (const { p, x, y } of list) {
        const s = lerp(0.6, 1.25, (y - fy) / (H * 0.3)) * H * 0.0024, spin = Math.sin(t * 2.4 + p.ph);
        ctx.save(); ctx.translate(x, y); ctx.scale(s * 100 / 100, s * 100 / 100);
        ctx.fillStyle = p.col; ctx.beginPath(); ctx.moveTo(-6 + spin * 3, -52); ctx.lineTo(6 + spin * 3, -52); ctx.quadraticCurveTo(26, -6, 22 + spin * 6, 0); ctx.lineTo(-22 + spin * 6, 0); ctx.quadraticCurveTo(-26, -6, -6 + spin * 3, -52); ctx.fill();
        ctx.beginPath(); ctx.arc(spin * 3, -60, 6, 0, TAU); ctx.fill();
        ctx.fillStyle = '#0a0710'; ctx.fillRect(12 - spin * 3, -56, 12, 56); ctx.beginPath(); ctx.arc(18 - spin * 3, -64, 6.5, 0, TAU); ctx.fill();
        ctx.restore();
      }
      // lustre
      const lx = W / 2 + Math.sin(t * 0.8) * 6, ly = H * 0.06;
      ctx.strokeStyle = '#a87a2a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(W / 2, 0); ctx.lineTo(lx, ly); ctx.stroke();
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (let tier = 0; tier < 3; tier++) { const r = W * (0.05 + tier * 0.035), y = ly + H * (0.03 + tier * 0.035); for (let i = 0; i < 10 + tier * 4; i++) { const a = (i / (10 + tier * 4)) * TAU + t * 0.2, x = lx + Math.cos(a) * r, yy = y + Math.sin(a) * r * 0.18; drawGlow(ctx, '255,220,150', x, yy, 10, (0.7 + 0.3 * Math.sin(t * 8 + i)) * (1 - dim * 0.7)); } }
      for (const d of this.dust) drawGlow(ctx, '255,215,140', d.x * W, d.y * H, 3, 0.5 * Math.abs(Math.sin(t + d.p)) * (1 - dim * 0.5));
      ctx.restore();
      // porte, puis la pantoufle de verre
      const door = smooth(11, 12, u); ctx.fillStyle = mixHex('#1a1018', '#fff1c9', door); ctx.fillRect(W * 0.9, fy - H * 0.22, W * 0.08, H * 0.22);
      if (door > 0) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; drawGlow(ctx, '255,230,170', W * 0.94, fy - H * 0.1, H * 0.25, door * 0.7); ctx.restore(); }
      if (dim > 0) { ctx.globalAlpha = dim * 0.45; ctx.fillStyle = '#05030a'; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
      const sl = smooth(12.6, 13.4, u);
      if (sl > 0) { const x = W * 0.32, y = H * 0.84; ctx.save(); ctx.globalAlpha = sl; ctx.strokeStyle = 'rgba(200,235,255,0.95)'; ctx.fillStyle = 'rgba(200,235,255,0.25)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x - 26, y); ctx.quadraticCurveTo(x - 24, y - 14, x - 6, y - 10); ctx.lineTo(x + 18, y - 22); ctx.lineTo(x + 22, y); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.globalCompositeOperation = 'lighter'; drawGlow(ctx, '255,255,255', x + 16, y - 18, 14 * (0.6 + 0.4 * Math.sin(t * 6)), sl); ctx.restore(); }
    }
  });

  // ---------- 15. Générique de fin ----------
  const cineCredits = film({
    genre: 'Le générique',
    subs: [],
    init(W, H, meta) {
      const s = (meta.stats && meta.stats()) || {}, clicks = s.clicks || 0, mins = Math.max(1, s.minutes || 1);
      this.stars = mkStars(150);
      this.lines = [['h', 'Tu cliqueras quand même'], ['s', 'Un film interactif'], ['g'], ['r', 'Réalisation', 'Ton index droit'], ['r', 'Scénario', 'Aucun, c\'est bien le problème'], ['r', 'Rôle principal', 'Toi'], ['r', 'Second rôle', 'Le bouton rouge'], ['r', 'Figuration', clicks + ' clic' + (clicks > 1 ? 's' : '') + ' de cette session'], ['r', 'Durée du tournage', mins + ' minute' + (mins > 1 ? 's' : '')], ['r', 'Effets spéciaux', '56 évents, dont celui-ci'], ['r', 'Cascades', 'Aucune. Tu es resté assis.'], ['r', 'Musique', 'Le silence de ta chambre'], ['r', 'Cantine', 'Le frigo, à deux pas'], ['r', 'Remerciements', 'Ton lit, qui t\'attend toujours'], ['g'], ['s', 'Aucun pouce n\'a été blessé pendant le tournage.'], ['g'], ['g'], ['e', 'Maintenant, va vivre.']];
    },
    draw(ctx, t, W, H) {
      const u = t - 3, lh = clamp(H * 0.055, 26, 44), total = this.lines.length * lh, endY = H * 0.5;
      ctx.fillStyle = '#020309'; ctx.fillRect(0, 0, W, H); drawStars(ctx, this.stars, W, H, t, 0.5, 0, -u * 4);
      const y0 = lerp(H * 0.95, endY - total + lh, smooth(-0.5, 13, u));
      ctx.textBaseline = 'middle';
      this.lines.forEach((l, i) => {
        const y = y0 + i * lh; if (y < -lh || y > H + lh) return;
        const fadeEdge = clamp(Math.min(y - H * 0.12, H * 0.88 - y) / (H * 0.08), 0, 1);
        ctx.globalAlpha = l[0] === 'e' ? 1 : fadeEdge;
        if (l[0] === 'h') { ctx.textAlign = 'center'; ctx.fillStyle = '#f1bf4f'; setFont(ctx, l[1], '400', F_SIGN, Math.round(lh * 0.9), W * 0.85); ctx.fillText(l[1], W / 2, y); }
        else if (l[0] === 's') { ctx.textAlign = 'center'; ctx.fillStyle = '#c9b98f'; setFont(ctx, l[1], 'italic 500', F_TEXT, Math.round(lh * 0.5), W * 0.85); ctx.fillText(l[1], W / 2, y); }
        else if (l[0] === 'r') { const fs = Math.round(clamp(W * 0.02, 12, lh * 0.5)); ctx.font = '400 ' + fs + 'px ' + F_MONO; ctx.fillStyle = '#9aa6c8'; ctx.textAlign = 'right'; ctx.fillText(l[1], W / 2 - 14, y); ctx.font = '700 ' + fs + 'px ' + F_TEXT; ctx.fillStyle = '#f3ecd6'; ctx.textAlign = 'left'; ctx.fillText(l[2], W / 2 + 14, y); }
        else if (l[0] === 'e') { ctx.textAlign = 'center'; ctx.fillStyle = '#3fd17a'; ctx.shadowColor = 'rgba(63,209,122,0.6)'; ctx.shadowBlur = 20; setFont(ctx, l[1], '400', F_SIGN, Math.round(lh * 0.95), W * 0.85); ctx.fillText(l[1], W / 2, y); ctx.shadowBlur = 0; }
      });
      ctx.globalAlpha = 1;
    }
  });

  // ---------- 16. Aube (time-lapse) ----------
  const cineDawn = film({
    genre: 'Un time-lapse',
    subs: [[4, 7, 'Il est deux heures du matin. Tu cliques.'], [7.3, 10.5, 'Quatre heures. Les derniers noctambules rentrent.'], [10.9, 13.9, 'Six heures. La ville se réveille sans toi.'], [14.1, 16.9, 'Il est déjà demain. Va dormir.']],
    init(W, H) { this.city = mkCity(W, -30, W + 30, H * 0.1, H * 0.42, 3); this.stars = mkStars(160); this.clouds = Array.from({ length: 9 }, () => ({ x: Math.random(), y: rnd(0.08, 0.4), w: rnd(0.12, 0.3) })); this.birds = Array.from({ length: 9 }, (_, i) => ({ dx: -Math.ceil(i / 2) * 22, dy: (i % 2 ? -1 : 1) * Math.ceil(i / 2) * 10, ph: rnd(0, TAU) })); },
    update(dt) { for (const c of this.clouds) { c.x += dt * 0.09; if (c.x > 1.3) c.x = -0.35; } },
    draw(ctx, t, W, H) {
      const u = t - 3, k = smooth(-0.5, 13.5, u), gy = H * 0.8;
      const top = ramp([[0, '#02040c'], [0.35, '#151a44'], [0.6, '#3a4f96'], [1, '#5aa0e0']], k), mid = ramp([[0, '#0a1230'], [0.35, '#4a2f66'], [0.6, '#e08a7a'], [1, '#9cc8ef']], k), low = ramp([[0, '#141f44'], [0.35, '#a85a62'], [0.6, '#ffc98a'], [1, '#e6f2ff']], k);
      ctx.fillStyle = vgrad(ctx, 0, gy, [[0, top], [0.6, mid], [1, low]]); ctx.fillRect(0, 0, W, H);
      drawStars(ctx, this.stars, W, gy, t, clamp(1 - k * 2.4, 0, 1));
      const ma = clamp(1 - k * 1.8, 0, 1); if (ma > 0) { const mx = W * lerp(0.3, 0.05, k), my = H * lerp(0.2, 0.75, k); ctx.save(); ctx.globalCompositeOperation = 'lighter'; drawGlow(ctx, '220,230,255', mx, my, H * 0.16, 0.4 * ma); ctx.restore(); ctx.globalAlpha = ma; ctx.fillStyle = '#eef2ff'; ctx.beginPath(); ctx.arc(mx, my, H * 0.035, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; }
      const sk = smooth(0.5, 0.95, k), sx = W * 0.72, sy = lerp(gy + H * 0.1, H * 0.38, sk);
      if (sk > 0) {
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU + t * 0.05, L = Math.hypot(W, H), g = ctx.createLinearGradient(sx, sy, sx + Math.cos(a) * L, sy + Math.sin(a) * L); g.addColorStop(0, 'rgba(255,220,160,' + (0.16 * sk).toFixed(2) + ')'); g.addColorStop(1, 'rgba(255,220,160,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + Math.cos(a - 0.05) * L, sy + Math.sin(a - 0.05) * L); ctx.lineTo(sx + Math.cos(a + 0.05) * L, sy + Math.sin(a + 0.05) * L); ctx.fill(); }
        drawGlow(ctx, '255,190,110', sx, sy, H * 0.5, 0.6 * sk); ctx.restore();
        ctx.fillStyle = '#fff4d0'; ctx.beginPath(); ctx.arc(sx, sy, H * 0.06, 0, TAU); ctx.fill();
      }
      const cc = ramp([[0, '#1a1d38'], [0.4, '#7a5a8a'], [0.65, '#ffc0a0'], [1, '#ffffff']], k);
      for (const c of this.clouds) { ctx.globalAlpha = 0.55; ctx.fillStyle = cc; for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.ellipse(c.x * W + i * c.w * W * 0.22, c.y * H + Math.sin(i * 2) * 6, c.w * W * 0.18, c.w * H * 0.07, 0, 0, TAU); ctx.fill(); } }
      ctx.globalAlpha = 1;
      drawCity(ctx, this.city, gy, ramp([[0, '#04060e'], [0.7, '#1c2140'], [1, '#3a4a72']], k), '#ffd27a', 1, t, k * 1.1);
      ctx.fillStyle = ramp([[0, '#03050c'], [1, '#2a3555']], k); ctx.fillRect(0, gy, W, H - gy);
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; const sl = 1 - smooth(0.55, 0.62, k); for (let x = W * 0.05; x < W; x += W * 0.12) { ctx.fillStyle = '#2a2a3a'; drawGlow(ctx, '255,200,120', x, gy - 6, 26, 0.7 * sl); } ctx.restore();
      if (k > 0.72) { ctx.strokeStyle = '#1a2440'; ctx.lineWidth = 1.8; const bx = lerp(-W * 0.1, W * 1.1, smooth(0.72, 1, k)), by = H * 0.3; for (const b of this.birds) { const x = bx + b.dx, y = by + b.dy, w = Math.sin(t * 10 + b.ph) * 5; ctx.beginPath(); ctx.moveTo(x - 7, y - w); ctx.lineTo(x, y); ctx.lineTo(x + 7, y - w); ctx.stroke(); } }
      const hours = 2 + 5.5 * k, hh = Math.floor(hours), mm = Math.floor((hours - hh) * 60);
      ctx.fillStyle = k < 0.6 ? '#ffd27a' : '#141b36'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.font = '400 ' + Math.round(clamp(W * 0.045, 24, 46)) + 'px ' + F_SIGN;
      ctx.fillText(String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0'), W * 0.05, H * 0.2);
    }
  });

  // ---------- 17. Le Labyrinthe (aventure) ----------
  const cineMaze = film({
    genre: "Un film d'aventure",
    subs: [[4, 7, 'Chaque page est un labyrinthe.'], [7.3, 10.5, 'Des impasses. Des boutons. Des « encore un ».'], [10.9, 13.9, 'Mais tout labyrinthe a une sortie.'], [14.1, 16.9, 'Et tu viens de la trouver.']],
    init(W, H) {
      const cell = clamp(Math.min(W, H) / 19, 20, 42); let cols = Math.floor((W * 0.86) / cell), rows = Math.floor((H * 0.62) / cell);
      if (cols % 2 === 0) cols--; if (rows % 2 === 0) rows--; cols = Math.max(cols, 9); rows = Math.max(rows, 7);
      const g = Array.from({ length: rows }, () => new Array(cols).fill(1)), carve = [], at = (x, y) => y >= 0 && y < rows && x >= 0 && x < cols;
      const stack = [[1, 1]]; g[1][1] = 0; carve.push([1, 1]);
      while (stack.length) {
        const [x, y] = stack[stack.length - 1], nb = [[2, 0], [-2, 0], [0, 2], [0, -2]].filter(([dx, dy]) => at(x + dx, y + dy) && x + dx > 0 && y + dy > 0 && x + dx < cols - 1 && y + dy < rows - 1 && g[y + dy][x + dx] === 1);
        if (!nb.length) { stack.pop(); continue; }
        const [dx, dy] = pick(nb); g[y + dy / 2][x + dx / 2] = 0; g[y + dy][x + dx] = 0; carve.push([x + dx / 2, y + dy / 2], [x + dx, y + dy]); stack.push([x + dx, y + dy]);
      }
      const start = [0, 1], goal = [cols - 1, rows - 2]; g[1][0] = 0; g[rows - 2][cols - 1] = 0;
      const prev = {}, order = [], q = [start], key = (p) => p[0] + ',' + p[1]; prev[key(start)] = null;
      while (q.length) { const c = q.shift(); order.push(c); if (c[0] === goal[0] && c[1] === goal[1]) break; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = [c[0] + dx, c[1] + dy]; if (at(n[0], n[1]) && g[n[1]][n[0]] === 0 && !(key(n) in prev)) { prev[key(n)] = c; q.push(n); } } }
      const path = []; for (let c = goal; c; c = prev[key(c)]) path.unshift(c);
      const carvedAt = Array.from({ length: rows }, () => new Array(cols).fill(-1)); carve.forEach(([x, y], i) => { carvedAt[y][x] = i / carve.length; }); carvedAt[1][0] = 0; carvedAt[rows - 2][cols - 1] = 1;
      const visitAt = {}; order.forEach((c, i) => { visitAt[key(c)] = i / order.length; });
      Object.assign(this, { cell, cols, rows, g, carvedAt, visitAt, path, key, ox: (W - cols * cell) / 2, oy: H * 0.5 - (rows * cell) / 2 });
    },
    draw(ctx, t, W, H) {
      const u = t - 3, { cell, cols, rows, g, ox, oy } = this, carveK = smooth(-0.8, 4, u), floodK = smooth(4.2, 8, u), pathK = smooth(8.2, 12.4, u), done = smooth(12.4, 13, u);
      const pi = Math.min(this.path.length - 1, pathK * (this.path.length - 1)), i0 = Math.floor(pi), fr = pi - i0, a = this.path[i0], b = this.path[Math.min(i0 + 1, this.path.length - 1)];
      const ex = ox + (lerp(a[0], b[0], fr) + 0.5) * cell, ey = oy + (lerp(a[1], b[1], fr) + 0.5) * cell, follow = smooth(8, 8.8, u) * (1 - smooth(12.6, 13.6, u));
      ctx.fillStyle = '#05070f'; ctx.fillRect(0, 0, W, H);
      ctx.save(); cam(ctx, W, H, lerp(1, 1.9, follow), lerp(W / 2, ex, follow), lerp(H / 2, ey, follow));
      ctx.fillStyle = '#0d1226'; ctx.fillRect(ox, oy, cols * cell, rows * cell);
      for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
        const px = ox + x * cell, py = oy + y * cell, open = g[y][x] === 0 && this.carvedAt[y][x] <= carveK;
        if (!open) { ctx.fillStyle = done > 0 ? mixHex('#1d356b', '#2a8f5a', done * (0.6 + 0.4 * Math.sin(t * 4 + x * 0.3))) : '#1d356b'; ctx.fillRect(px, py, cell + 0.5, cell + 0.5); ctx.fillStyle = 'rgba(241,191,79,0.35)'; ctx.fillRect(px, py, cell, 2); continue; }
        const v = this.visitAt[this.key([x, y])];
        if (v !== undefined && v <= floodK) { ctx.fillStyle = 'rgba(90,220,255,' + (0.1 + 0.18 * (1 - Math.min(1, (floodK - v) * 3))).toFixed(3) + ')'; ctx.fillRect(px, py, cell, cell); }
      }
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      if (pathK > 0) { ctx.strokeStyle = 'rgba(241,191,79,0.9)'; ctx.lineWidth = cell * 0.25; ctx.beginPath(); for (let i = 0; i <= i0; i++) { const p = this.path[i]; ctx.lineTo(ox + (p[0] + 0.5) * cell, oy + (p[1] + 0.5) * cell); } ctx.lineTo(ex, ey); ctx.stroke(); }
      drawGlow(ctx, '255,220,140', ex, ey, cell * 2.2, pathK > 0 ? 1 : 0); drawGlow(ctx, '255,255,255', ex, ey, cell * 0.35, pathK > 0 ? 1 : 0);
      const gx = ox + cols * cell, gyy = oy + (rows - 1.5) * cell; drawGlow(ctx, '40,230,120', gx, gyy, cell * 2.5, 0.6 + 0.4 * Math.sin(t * 3) + done);
      ctx.restore();
      ctx.fillStyle = '#3fd17a'; ctx.textAlign = 'right'; ctx.textBaseline = 'bottom'; ctx.font = '400 ' + Math.round(cell * 0.6) + 'px ' + F_SIGN; ctx.fillText('SORTIE ↓', gx, oy + (rows - 2) * cell - 4);
      if (follow > 0) { const rg = ctx.createRadialGradient(ex, ey, cell * 1.5, ex, ey, cell * 7); rg.addColorStop(0, 'rgba(5,7,15,0)'); rg.addColorStop(1, 'rgba(5,7,15,' + (0.85 * follow).toFixed(2) + ')'); ctx.fillStyle = rg; ctx.fillRect(ox - W, oy - H, cols * cell + W * 2, rows * cell + H * 2); }
      ctx.restore();
      if (done > 0 && done < 1) burstAt(ox + cols * this.cell, oy + (rows - 1.5) * this.cell, { n: 4, rgbs: ['60,255,150', '255,255,255'], speed: 260, life: 0.7 });
    }
  });

  // ---------- 18. Big Bang (épopée cosmique) ----------
  const cineBigBang = film({
    genre: 'Une épopée cosmique',
    subs: [[4, 7, "Au début, il n'y avait rien."], [7.3, 10.5, 'Puis la lumière, les galaxies, les étoiles.'], [10.9, 13.9, "13,8 milliards d'années d'évolution…"], [14.1, 16.9, '…pour en arriver à ce clic. Ça mérite mieux.']],
    init(W, H) {
      this.parts = Array.from({ length: Math.round(500 * FX.scale() + 150) }, () => { const a = rnd(0, TAU), v = Math.sqrt(Math.random()); return { a, v, c: pick(['255,230,190', '255,170,90', '200,150,255', '150,200,255']) }; });
      this.gal = Array.from({ length: 7 }, (_, i) => ({ x: i === 0 ? 0.62 : rnd(0.08, 0.92), y: i === 0 ? 0.42 : rnd(0.15, 0.85), r: rnd(0.05, 0.1), rot: rnd(0, TAU), c: pick(['200,170,255', '150,200,255', '255,210,170']) }));
      this.gstars = Array.from({ length: 160 }, () => ({ arm: Math.floor(Math.random() * 2), d: Math.pow(Math.random(), 0.7), j: rnd(-0.25, 0.25) }));
      this.banged = false;
    },
    update(dt, t) { if (!this.banged && t > 3.6) { this.banged = true; this.quake(0.9); } },
    draw(ctx, t, W, H) {
      const u = t - 3, cx = W / 2, cy = H / 2, D = Math.hypot(W, H);
      ctx.fillStyle = '#010104'; ctx.fillRect(0, 0, W, H);
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      if (u < 0.6) drawGlow(ctx, '255,255,255', cx, cy, 6 + 4 * Math.sin(t * 20), 1);
      const ex = smooth(0.6, 4, u), fade = 1 - smooth(3.4, 5.6, u);
      if (ex > 0 && fade > 0) {
        drawGlow(ctx, '255,240,220', cx, cy, D * 0.6 * easeOutCubic(ex), fade * (1 - ex * 0.6));
        drawGlow(ctx, '255,150,80', cx, cy, D * 0.9 * easeOutCubic(ex), fade * 0.5);
        drawGlow(ctx, '170,110,255', cx, cy, D * 1.2 * easeOutCubic(ex), fade * 0.35);
        for (const p of this.parts) { const r = p.v * D * 0.55 * easeOutCubic(ex); drawGlow(ctx, p.c, cx + Math.cos(p.a) * r, cy + Math.sin(p.a) * r, 3, fade); }
      }
      // galaxies, puis zoom sur l'une d'elles
      const gk = smooth(3.8, 6.2, u) * (1 - smooth(9.6, 10.6, u)), zoom = 1 + 7 * Math.pow(smooth(6.4, 10.2, u), 2), g0 = this.gal[0];
      if (gk > 0) {
        ctx.save(); cam(ctx, W, H, zoom, lerp(W / 2, g0.x * W, smooth(6.4, 8, u)), lerp(H / 2, g0.y * H, smooth(6.4, 8, u)));
        for (const g of this.gal) {
          const R = g.r * Math.min(W, H) * 2, rot = g.rot + t * 0.25;
          drawGlow(ctx, g.c, g.x * W, g.y * H, R * 0.6, 0.6 * gk);
          for (const s of this.gstars) { const a = rot + s.arm * Math.PI + s.d * 5 + s.j, r = s.d * R; ctx.globalAlpha = gk * (1 - s.d * 0.6); ctx.fillStyle = 'rgb(' + g.c + ')'; ctx.fillRect(g.x * W + Math.cos(a) * r, g.y * H + Math.sin(a) * r * 0.55, 1.6 / zoom * 1.4, 1.6 / zoom * 1.4); }
        }
        ctx.restore();
      }
      // système solaire, puis la Terre
      const sk = smooth(10, 11, u), pz = smooth(12.2, 14.2, u);
      if (sk > 0) {
        const R0 = Math.min(W, H) * 0.42, earthA = t * 0.6, earth = [cx + Math.cos(earthA) * R0 * 0.55, cy + Math.sin(earthA) * R0 * 0.55 * 0.45];
        ctx.save(); cam(ctx, W, H, 1 + 30 * Math.pow(pz, 3), lerp(cx, earth[0], pz), lerp(cy, earth[1], pz));
        drawGlow(ctx, '255,210,140', cx, cy, R0 * 0.35, sk); drawGlow(ctx, '255,255,230', cx, cy, R0 * 0.06, sk);
        ctx.globalCompositeOperation = 'source-over'; ctx.strokeStyle = 'rgba(160,180,255,0.18)'; ctx.lineWidth = 1 / (1 + 30 * Math.pow(pz, 3));
        [0.25, 0.38, 0.55, 0.75, 0.95].forEach((r, i) => { ctx.globalAlpha = sk; ctx.beginPath(); ctx.ellipse(cx, cy, R0 * r, R0 * r * 0.45, 0, 0, TAU); ctx.stroke(); const a = t * (1.2 - i * 0.2) + i * 1.7, x = cx + Math.cos(a) * R0 * r, y = cy + Math.sin(a) * R0 * r * 0.45; if (r !== 0.55) { ctx.fillStyle = ['#c9b98f', '#e0a060', '', '#d98a5a', '#9ab0d8'][i]; ctx.beginPath(); ctx.arc(x, y, R0 * 0.018, 0, TAU); ctx.fill(); } });
        const er = R0 * 0.02; ctx.fillStyle = '#2a6fd0'; ctx.beginPath(); ctx.arc(earth[0], earth[1], er, 0, TAU); ctx.fill(); ctx.fillStyle = '#3fa86a'; ctx.beginPath(); ctx.arc(earth[0] - er * 0.3, earth[1] - er * 0.2, er * 0.45, 0, TAU); ctx.fill();
        ctx.fillStyle = 'rgba(0,0,20,0.55)'; ctx.beginPath(); ctx.arc(earth[0], earth[1], er, -Math.PI / 2 + earthA, Math.PI / 2 + earthA); ctx.fill();
        ctx.globalCompositeOperation = 'lighter'; drawGlow(ctx, '255,240,200', earth[0] + Math.cos(earthA) * er * 0.5, earth[1] + Math.sin(earthA) * er * 0.5, er * 0.12, pz * (0.7 + 0.3 * Math.sin(t * 9)));
        ctx.restore();
      }
      ctx.restore();
      const label = u < 3 ? "Il y a 13,8 milliards d'années" : u < 7 ? "Il y a 13 milliards d'années" : u < 10.5 ? "Il y a 4,6 milliards d'années" : 'Ce soir';
      ctx.fillStyle = '#c9b98f'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; setFont(ctx, label, '700', F_MONO, Math.round(clamp(W * 0.02, 13, 19)), W * 0.8); ctx.fillText(label, W / 2, H * 0.17);
      if (pz > 0.85) { ctx.fillStyle = '#f1bf4f'; setFont(ctx, '↑ toi, ici', '700', F_TEXT, Math.round(clamp(W * 0.02, 13, 20)), W * 0.6); ctx.fillText('↑ toi, ici', W / 2, H * 0.62); }
    }
  });

  // ---------- 19. L'Ascension (alpinisme) ----------
  const cineClimb = film({
    genre: "Un film d'alpinisme",
    subs: [[4, 7, '8 848 mètres. Le toit du monde.'], [7.3, 10.5, 'Chaque pas coûte. Chaque souffle compte.'], [10.9, 13.9, "Au sommet, il n'y a pas de bouton."], [14.1, 16.9, 'Juste la vue. Et la descente vers chez soi.']],
    init() { this.snow = Array.from({ length: 160 }, () => ({ x: Math.random(), y: Math.random(), v: rnd(0.3, 0.9), s: rnd(1, 2.6) })); this.seed = rnd(0, 10); },
    update(dt) { for (const s of this.snow) { s.x += s.v * dt * 0.5; s.y += s.v * dt * 0.12; if (s.x > 1) { s.x = 0; s.y = Math.random(); } } },
    draw(ctx, t, W, H) {
      const u = t - 3, WH = H * 3, k = smooth(-0.5, 11.5, u), camY = lerp(WH - H, 0, k * k * (3 - 2 * k) * 0.6 + k * 0.4), peak = [W * 0.56, H * 0.32];
      ctx.save(); ctx.translate(0, -camY);
      ctx.fillStyle = vgrad(ctx, 0, WH, [[0, '#0b1640'], [0.3, '#3a5aa0'], [0.55, '#9cc8ef'], [1, '#c8d8ee']]); ctx.fillRect(0, 0, W, WH);
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; drawGlow(ctx, '255,220,170', W * 0.15, H * 0.7, H * 0.7, 0.55); drawGlow(ctx, '255,250,230', W * 0.15, H * 0.7, H * 0.08, 1); ctx.restore();
      const slope = (x) => { const d = Math.abs(x - peak[0]) / W; return peak[1] + d * WH * 1.4 + noise1(x * 0.012, this.seed) * H * 0.04; };
      ctx.beginPath(); ctx.moveTo(-10, WH); for (let x = -10; x <= W + 10; x += 8) ctx.lineTo(x, Math.min(WH, slope(x))); ctx.lineTo(W + 10, WH); ctx.closePath();
      ctx.save(); ctx.clip();
      ctx.fillStyle = vgrad(ctx, peak[1], WH, [[0, '#f4f8ff'], [0.35, '#c9d6ec'], [0.5, '#5a6680'], [1, '#262c3c']]); ctx.fillRect(0, 0, W, WH);
      ctx.strokeStyle = 'rgba(40,50,80,0.35)'; ctx.lineWidth = 2; for (let i = 0; i < 40; i++) { const x = (i * 131) % W, y = slope(x) + ((i * 97) % (WH * 0.6)); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 30, y + 60); ctx.stroke(); }
      ctx.fillStyle = 'rgba(80,100,150,0.35)'; ctx.beginPath(); ctx.moveTo(peak[0], peak[1]); for (let y = peak[1]; y < WH; y += 20) ctx.lineTo(peak[0] + (y - peak[1]) * 0.25 + noise1(y * 0.01, 2) * 20, y); ctx.lineTo(W, WH); ctx.lineTo(W, peak[1]); ctx.fill();
      ctx.restore();
      // mer de nuages
      ctx.save(); ctx.globalAlpha = 0.85; ctx.fillStyle = '#f2f6ff';
      for (let i = 0; i < 22; i++) { const x = ((i * 0.07 + t * 0.01) % 1.3 - 0.15) * W, y = H * 1.55 + Math.sin(i * 1.7) * H * 0.06; ctx.beginPath(); ctx.ellipse(x, y, W * 0.12, H * 0.07, 0, 0, TAU); ctx.fill(); }
      ctx.restore();
      // camp de base
      for (let i = 0; i < 4; i++) { const x = W * (0.3 + i * 0.09), y = WH - H * 0.06; ctx.fillStyle = ['#f1bf4f', '#2a4b8f', '#f08a24', '#3fa7a0'][i]; ctx.beginPath(); ctx.moveTo(x - 24, y); ctx.lineTo(x, y - 30); ctx.lineTo(x + 24, y); ctx.fill(); ctx.save(); ctx.globalCompositeOperation = 'lighter'; drawGlow(ctx, '255,210,140', x, y - 10, 30, 0.5); ctx.restore(); }
      // cordée de grimpeurs
      const cp = smooth(0, 11, u);
      for (let i = 0; i < 4; i++) { const kk = clamp(cp - i * 0.04, 0, 0.97), y = lerp(WH * 0.92, peak[1] + 30, kk), x = peak[0] - (y - peak[1]) / (WH * 1.4) * W * 0.98; ctx.fillStyle = '#141b36'; ctx.fillRect(x - 3, y - 14, 6, 14); ctx.beginPath(); ctx.arc(x, y - 17, 3.5, 0, TAU); ctx.fill(); ctx.save(); ctx.globalCompositeOperation = 'lighter'; drawGlow(ctx, '255,250,220', x + 3, y - 17, 10, 0.9); ctx.restore(); }
      // drapeau au sommet
      const fl = smooth(11.2, 12.2, u);
      if (fl > 0) { const fx = peak[0], fy = peak[1], fh = H * 0.16 * fl; ctx.fillStyle = '#d8dfeb'; ctx.fillRect(fx - 2, fy - fh, 4, fh); ctx.beginPath(); ctx.moveTo(fx + 2, fy - fh); for (let i = 0; i <= 10; i++) ctx.lineTo(fx + 2 + i * H * 0.016, fy - fh + Math.sin(t * 6 + i * 0.6) * 4 * (i / 10)); for (let i = 10; i >= 0; i--) ctx.lineTo(fx + 2 + i * H * 0.016, fy - fh + H * 0.08 + Math.sin(t * 6 + i * 0.6) * 4 * (i / 10)); ctx.fillStyle = '#00843f'; ctx.fill(); runner(ctx, fx + H * 0.07, fy - fh + H * 0.07, H * 0.06, 1, '#ffffff', 0.4); ctx.save(); ctx.globalCompositeOperation = 'lighter'; drawGlow(ctx, '60,230,140', fx + H * 0.08, fy - fh + H * 0.04, H * 0.14, 0.5 * fl); ctx.restore(); }
      ctx.restore();
      ctx.fillStyle = 'rgba(255,255,255,0.75)'; for (const s of this.snow) ctx.fillRect(s.x * W, s.y * H, s.s * 4, s.s * 0.8);
      ctx.fillStyle = '#fff3c4'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.font = '700 ' + Math.round(clamp(W * 0.018, 12, 17)) + 'px ' + F_MONO; ctx.fillText('Altitude : ' + Math.round(lerp(5364, 8848, k)).toLocaleString('fr-FR') + ' m', W * 0.04, H * 0.16);
    }
  });

  // ---------- 20. Rideau (théâtre) ----------
  const cineCurtain = film({
    genre: 'Une pièce en un acte',
    subs: [[4, 7, 'Mesdames et messieurs, le bouton rouge !'], [7.3, 10.5, 'Il a tout donné. Il ne sait rien faire d\'autre.'], [10.9, 13.9, 'Le rideau tombe. La salle se rallume.'], [14.1, 16.9, 'Le spectacle est terminé. Les sorties sont à votre droite.']],
    init() { this.roses = []; this.heads = Array.from({ length: 28 }, (_, i) => ({ x: (i % 14) / 13, row: Math.floor(i / 14), ph: rnd(0, TAU), s: rnd(0.85, 1.15) })); },
    update(dt, t, W, H) { const u = t - 3; if (u > 7 && u < 10.5 && Math.random() < dt * 9) { const side = Math.random() < 0.5 ? -1 : 1; this.roses.push({ x: W / 2 + side * W * 0.45, y: H * 0.95, vx: -side * rnd(120, 260), vy: -rnd(520, 700), r: rnd(0, TAU), vr: rnd(-6, 6), land: H * rnd(0.6, 0.66) }); } for (const r of this.roses) { if (r.vy === 0 && r.y >= r.land) continue; r.vy += 900 * dt; r.x += r.vx * dt; r.y += r.vy * dt; r.r += r.vr * dt; if (r.vy > 0 && r.y > r.land) { r.y = r.land; r.vy = 0; r.vx = 0; r.vr = 0; } } },
    draw(ctx, t, W, H) {
      const u = t - 3, sf = H * 0.66, open = easeOutCubic(smooth(0.8, 3.2, u)) * (1 - easeOutCubic(smooth(11.6, 13.4, u))), house = smooth(13.4, 14.4, u);
      ctx.fillStyle = '#05060f'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = vgrad(ctx, sf, H, [[0, '#5a3a22'], [1, '#2a1a10']]); ctx.beginPath(); ctx.moveTo(W * 0.1, sf); ctx.lineTo(W * 0.9, sf); ctx.lineTo(W, H * 0.8); ctx.lineTo(0, H * 0.8); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 1; ctx.beginPath(); for (let i = -10; i <= 10; i++) { ctx.moveTo(W / 2 + i * W * 0.04, sf); ctx.lineTo(W / 2 + i * W * 0.05, H * 0.8); } ctx.stroke();
      // projecteur et le bouton-vedette
      const bow = Math.max(0, Math.sin(Math.PI * smooth(9.6, 11, u))), br = Math.min(W, H) * 0.08, bx = W / 2, by = sf - br * 1.4 + Math.sin(t * 3) * 4 * (1 - bow);
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createLinearGradient(bx, 0, bx, sf); g.addColorStop(0, 'rgba(255,240,200,0.05)'); g.addColorStop(1, 'rgba(255,240,200,0.3)'); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(bx - W * 0.03, 0); ctx.lineTo(bx + W * 0.03, 0); ctx.lineTo(bx + br * 2.6, sf + 10); ctx.lineTo(bx - br * 2.6, sf + 10); ctx.fill();
      drawGlow(ctx, '255,240,200', bx, sf + 4, br * 3, 0.5); ctx.restore();
      ctx.fillStyle = '#c9a15a'; ctx.fillRect(bx - br * 0.9, sf - br * 0.25, br * 1.8, br * 0.3);
      ctx.save(); ctx.translate(bx, by + br); ctx.rotate(-bow * 0.35); ctx.scale(1, 1 - bow * 0.12); bigButton(ctx, 0, -br, br, 0); ctx.restore();
      for (const r of this.roses) { ctx.save(); ctx.translate(r.x, r.y); ctx.rotate(r.r); ctx.strokeStyle = '#2f7a3a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 16); ctx.stroke(); ctx.fillStyle = '#e0466a'; ctx.beginPath(); ctx.arc(0, 0, 5, 0, TAU); ctx.fill(); ctx.fillStyle = '#ff7a9a'; ctx.beginPath(); ctx.arc(-1, -1, 2.4, 0, TAU); ctx.fill(); ctx.restore(); }
      // rampe
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; for (let i = 0; i < 12; i++) drawGlow(ctx, '255,220,150', W * (0.14 + i * 0.065), H * 0.8 - 4, 18, 0.7); ctx.restore();
      // rideaux bleu nuit
      const half = W * 0.5 * (1 - open * 0.82), folds = 9;
      for (const side of [-1, 1]) {
        const x0 = side < 0 ? 0 : W - half;
        for (let i = 0; i < folds; i++) { const fw = half / folds, x = x0 + i * fw, gg = ctx.createLinearGradient(x, 0, x + fw, 0); gg.addColorStop(0, '#0a1530'); gg.addColorStop(0.5, '#2a4b8f'); gg.addColorStop(1, '#0a1530'); ctx.fillStyle = gg; ctx.fillRect(x, 0, fw + 1, H * 0.82); }
        ctx.fillStyle = '#f1bf4f'; ctx.fillRect(side < 0 ? half - 6 : x0, 0, 6, H * 0.82);
      }
      ctx.fillStyle = '#1d356b'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(W, 0); ctx.lineTo(W, H * 0.12); for (let i = 8; i >= 0; i--) ctx.quadraticCurveTo(W * (i + 0.5) / 8, H * 0.2, W * i / 8, H * 0.12); ctx.fill();
      ctx.strokeStyle = '#f1bf4f'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(W, H * 0.12); for (let i = 8; i >= 0; i--) ctx.quadraticCurveTo(W * (i + 0.5) / 8, H * 0.2, W * i / 8, H * 0.12); ctx.stroke();
      // public au premier plan
      ctx.fillStyle = '#020207';
      for (const h of this.heads) { const clap = u > 6.5 && u < 12 ? Math.abs(Math.sin(t * 9 + h.ph)) * 6 : 0, x = h.x * W + h.row * W * 0.035, y = H * (0.8 + h.row * 0.045) - clap, s = H * 0.04 * h.s; ctx.beginPath(); ctx.arc(x, y - s, s * 0.7, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.ellipse(x, y + s * 0.6, s * 1.4, s, 0, Math.PI, TAU); ctx.fill(); ctx.fillRect(x - s * 1.4, y + s * 0.6, s * 2.8, H * 0.1); }
      // éclairage de salle et panneaux de sortie
      if (house > 0) { ctx.globalAlpha = house * 0.22; ctx.fillStyle = '#ffe2a6'; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
      const sg = 0.4 + 0.6 * smooth(11, 12, u);
      exitSign(ctx, W * 0.86, H * 0.3, W * 0.11, 'SORTIE', '', sg * (0.8 + 0.2 * Math.sin(t * 4)));
      exitSign(ctx, W * 0.03, H * 0.3, W * 0.11, 'SORTIE', '', sg * 0.6);
    }
  });

  Object.assign(CINE_RUNS, {
    c039: cineWestern, c040: cineOdyssey, c041: cineAbyss, c042: cineLighthouse, c043: cineTrain,
    c044: cineNeon, c045: cineHeist, c046: cineNoir, c047: cineColossus, c048: cineEruption,
    c049: cineForest, c050: cineInvasion, c051: cineChase, c052: cineBall, c053: cineCredits,
    c054: cineDawn, c055: cineMaze, c056: cineBigBang, c057: cineClimb, c058: cineCurtain
  });

  // ---------- UNIQUE : Le gardien du jeu ----------
  function effectGuardian(lines, onType) {
    const striations = Array.from({ length: 110 }, () => ({ a: rnd(0, TAU), l: rnd(0.55, 1), d: Math.random() < 0.5 }));
    const veins = Array.from({ length: 9 }, () => { const side = Math.random() < 0.5 ? -1 : 1; return { side, y: rnd(-0.5, 0.5), c1: [rnd(0.25, 0.4), rnd(-0.4, 0.4)], end: [rnd(0.12, 0.28), rnd(-0.3, 0.3)] }; });
    let blinkT = 2.5, blink = 0, lineIdx = 0, lineT = 0;
    const txt = document.createElement('div'); txt.className = 'guardian-text'; txt.setAttribute('role', 'status'); document.body.appendChild(txt);
    let typing = null;
    function nextLine() { clearInterval(typing); const s = lines[lineIdx++ % lines.length]; txt.textContent = ''; let i = 0; typing = setInterval(() => { txt.textContent += s[i++] || ''; if (i >= s.length) clearInterval(typing); }, 38); }
    const sys = FX.add({
      fadeTime: 1,
      update(dt, t) {
        blinkT -= dt; if (blinkT <= 0) { blinkT = rnd(2.2, 4); blink = 1; }
        blink = Math.max(0, blink - dt * 4.5);
        lineT -= dt; if (lineT <= 0 && !this.dying) { lineT = 3.8; nextLine(); }
        const H = FX.H, w = Math.min(FX.W * 0.72, 560); txt.style.top = (H * 0.42 + w * 0.3) + 'px';
      },
      draw(ctx, f, t) {
        const W = FX.W, H = FX.H, cx = W / 2, cy = H * 0.42, w = Math.min(W * 0.72, 560), h = w * 0.42;
        const intro = smooth(0, 1.2, t), open = intro * (1 - Math.sin(Math.min(1, blink) * Math.PI));
        ctx.globalAlpha = f * 0.78 * intro; ctx.fillStyle = '#050104'; ctx.fillRect(0, 0, W, H);
        ctx.globalCompositeOperation = 'lighter'; drawGlow(ctx, '241,191,79', cx, cy, w * 0.75, f * 0.35 * intro); ctx.globalCompositeOperation = 'source-over';
        const eyePath = () => { ctx.beginPath(); ctx.moveTo(cx - w / 2, cy); ctx.quadraticCurveTo(cx, cy - h * 1.2 * open, cx + w / 2, cy); ctx.quadraticCurveTo(cx, cy + h * 1.2 * open, cx - w / 2, cy); ctx.closePath(); };
        ctx.save(); eyePath(); ctx.clip();
        const sg = ctx.createRadialGradient(cx, cy, h * 0.2, cx, cy, w * 0.55); sg.addColorStop(0, '#fffaf0'); sg.addColorStop(1, '#cdb79c');
        ctx.globalAlpha = f; ctx.fillStyle = sg; ctx.fillRect(cx - w / 2, cy - h, w, h * 2);
        ctx.strokeStyle = 'rgba(180,30,40,0.35)'; ctx.lineWidth = 1.2;
        for (const v of veins) { ctx.beginPath(); ctx.moveTo(cx + v.side * w * 0.5, cy + v.y * h); ctx.quadraticCurveTo(cx + v.side * w * v.c1[0], cy + v.c1[1] * h, cx + v.side * w * v.end[0], cy + v.end[1] * h); ctx.stroke(); }
        const ri = h * 0.62, ix = cx + clamp((ptr.x - cx) * 0.14, -w * 0.22, w * 0.22), iy = cy + clamp((ptr.y - cy) * 0.12, -h * 0.25, h * 0.25);
        const ig = ctx.createRadialGradient(ix, iy, ri * 0.2, ix, iy, ri); ig.addColorStop(0, '#ffe08a'); ig.addColorStop(0.45, '#d9902a'); ig.addColorStop(0.85, '#6b2a08'); ig.addColorStop(1, '#2a0c02');
        ctx.fillStyle = ig; ctx.beginPath(); ctx.arc(ix, iy, ri, 0, TAU); ctx.fill();
        const rp = ri * (0.34 + 0.07 * Math.sin(t * 0.9));
        for (const s of striations) { ctx.strokeStyle = s.d ? 'rgba(255,230,160,0.28)' : 'rgba(60,20,0,0.35)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(ix + Math.cos(s.a) * rp, iy + Math.sin(s.a) * rp); ctx.lineTo(ix + Math.cos(s.a) * ri * s.l, iy + Math.sin(s.a) * ri * s.l); ctx.stroke(); }
        ctx.strokeStyle = 'rgba(30,8,0,0.7)'; ctx.lineWidth = ri * 0.1; ctx.beginPath(); ctx.arc(ix, iy, ri * 0.95, 0, TAU); ctx.stroke();
        ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(ix, iy, rp, 0, TAU); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.beginPath(); ctx.ellipse(ix - rp * 0.6, iy - rp * 0.7, rp * 0.32, rp * 0.22, -0.5, 0, TAU); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.4)'; ctx.beginPath(); ctx.arc(ix + rp * 0.5, iy + rp * 0.55, rp * 0.1, 0, TAU); ctx.fill();
        const lid = ctx.createLinearGradient(0, cy - h, 0, cy); lid.addColorStop(0, 'rgba(40,10,5,0.55)'); lid.addColorStop(0.5, 'rgba(40,10,5,0)');
        ctx.fillStyle = lid; ctx.fillRect(cx - w / 2, cy - h, w, h);
        ctx.restore();
        eyePath(); ctx.globalAlpha = f * intro; ctx.strokeStyle = '#1a0508'; ctx.lineWidth = 7; ctx.stroke(); ctx.strokeStyle = 'rgba(241,191,79,0.8)'; ctx.lineWidth = 1.5; ctx.stroke();
      }
    });
    return () => { FX.kill(sys); clearInterval(typing); txt.style.transition = 'opacity 0.8s'; txt.style.opacity = '0'; setTimeout(() => txt.remove(), 850); };
  }

  // ---------------------------------------------------------------- export
  return {
    FX, Shake, burstAt, confettiBlast, fireworksShow, coinShower, hexToRgb, resetContainer,
    runs: {
      r001: effectPinata, r002: effectMeteors, r003: effectQuake, r004: effectConfetti, r005: effectPetals, r006: effectDrunk, r007: effectFireflies,
      e008: effectAurora, e009: effectEclipse, e010: effectStorm, e011: effectFire, e012: effectClouds, e013: effectTide, e014: effectGlitch,
      l015: effectKatana, l016: effectMelt, l017: effectGravity, l018: effectParade, l019: effectLetters, l020: effectVortex, l021: effectShockwave,
      m025: effectBlackhole, m026: effectFracture, m027: effectDivine, m028: effectTemporal, m029: effectDimension, m030: effectDragon,
      r031: effectSnow, r032: effectBubbles, e033: effectHyper, e034: effectLanterns, l035: effectKaleido, l036: effectSolitaire, m037: effectSupernova, m038: effectLiftoff,
      ...CINE_RUNS
    },
    guardian: effectGuardian
  };
};
