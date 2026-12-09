/* TAPO's diary — generated stationery art (no external assets) */
(function () {
  'use strict';

  const TAU = Math.PI * 2;

  function canv(w, h) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    return c;
  }

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function rr(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  function heartPath(ctx, cx, cy, s) {
    ctx.beginPath();
    ctx.moveTo(cx, cy + s * 0.34);
    ctx.bezierCurveTo(cx - s * 0.66, cy - s * 0.06, cx - s * 0.36, cy - s * 0.56, cx, cy - s * 0.22);
    ctx.bezierCurveTo(cx + s * 0.36, cy - s * 0.56, cx + s * 0.66, cy - s * 0.06, cx, cy + s * 0.34);
    ctx.closePath();
  }

  function starPath(ctx, cx, cy, rOuter, rInner, points) {
    const n = points || 5;
    ctx.beginPath();
    for (let i = 0; i < n * 2; i++) {
      const r = i % 2 ? rInner : rOuter;
      const a = -Math.PI / 2 + (i * Math.PI) / n;
      const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }

  /* ---------- grain ---------- */
  let _grain = null;
  function grainCanvas() {
    if (_grain) return _grain;
    const s = 160, c = canv(s, s), ctx = c.getContext('2d');
    const img = ctx.createImageData(s, s);
    const rnd = mulberry32(20261209);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = 96 + Math.floor(rnd() * 74);
      img.data[i] = v; img.data[i + 1] = v - 4; img.data[i + 2] = v - 10;
      img.data[i + 3] = rnd() < 0.38 ? 9 : 0;
    }
    ctx.putImageData(img, 0, 0);
    _grain = c;
    return c;
  }
  let _grainPat = null;
  function grainPattern(ctx) {
    if (!_grainPat) _grainPat = ctx.createPattern(grainCanvas(), 'repeat');
    return _grainPat;
  }

  /* ---------- torn tape edge ---------- */
  function tornPath(w, h, rnd, amp) {
    const p = new Path2D();
    const st = 9;
    const a = amp || 2.2;
    p.moveTo(a * rnd(), 0.5);
    for (let i = 1; i <= st; i++) {
      p.lineTo(w * i / st - a * 0.55 * rnd(), (rnd() - 0.5) * 1.1);
    }
    for (let i = 1; i <= 5; i++) {
      p.lineTo(w - a * (0.35 + 0.75 * rnd()), h * i / 5);
    }
    for (let i = st - 1; i >= 0; i--) {
      p.lineTo(w * i / st + a * 0.5 * rnd(), h - (rnd() - 0.5) * 1.1);
    }
    for (let i = 4; i >= 0; i--) {
      p.lineTo(a * (0.35 + 0.75 * rnd()), h * i / 5);
    }
    p.closePath();
    return p;
  }

  /* ---------- tapes ---------- */
  const TAPES = [
    {
      key: 'gingham-lemon', name: '옐로 깅엄', w: 232, h: 62, seed: 11,
      draw(ctx, w, h) {
        ctx.fillStyle = '#F3DC82'; ctx.fillRect(0, 0, w, h);
        const u = 14;
        ctx.fillStyle = 'rgba(255,255,255,.60)';
        for (let x = 0; x < w; x += u * 2) ctx.fillRect(x, 0, u, h);
        for (let y = 0; y < h; y += u * 2) ctx.fillRect(0, y, w, u);
      }
    },
    {
      key: 'dot-black', name: '블랙 도트', w: 232, h: 62, seed: 23,
      draw(ctx, w, h) {
        ctx.fillStyle = '#F7F4EB'; ctx.fillRect(0, 0, w, h);
        const u = 13.5, r = 2.55;
        ctx.fillStyle = 'rgba(32,29,28,.92)';
        for (let row = 0; row * u < h + u; row++) {
          const off = (row % 2) * u / 2;
          for (let x = off; x < w + u; x += u) {
            ctx.beginPath(); ctx.arc(x, row * u + u / 2, r, 0, TAU); ctx.fill();
          }
        }
      }
    },
    {
      key: 'grid-grey', name: '그레이 체크', w: 232, h: 62, seed: 31,
      draw(ctx, w, h) {
        ctx.fillStyle = 'rgba(253,252,248,.93)'; ctx.fillRect(0, 0, w, h);
        const u = 11;
        ctx.strokeStyle = 'rgba(176,172,160,.85)'; ctx.lineWidth = 1;
        for (let x = u; x < w; x += u) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
        for (let y = u; y < h; y += u) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
      }
    },
    {
      key: 'paper-white', name: '화이트 페이퍼', w: 232, h: 62, seed: 43,
      draw(ctx, w, h) {
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, 'rgba(255,254,249,.97)');
        g.addColorStop(1, 'rgba(248,245,236,.95)');
        ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
        const rnd = mulberry32(5);
        ctx.strokeStyle = 'rgba(150,135,115,.10)'; ctx.lineWidth = .7;
        for (let i = 0; i < 90; i++) {
          const x = rnd() * w, y = rnd() * h, len = 3 + rnd() * 10, ang = (rnd() - .5) * .5;
          ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len); ctx.stroke();
        }
      }
    },
    {
      key: 'kraft', name: '크라프트', w: 232, h: 62, seed: 57,
      draw(ctx, w, h) {
        ctx.fillStyle = '#CBA97F'; ctx.fillRect(0, 0, w, h);
        const rnd = mulberry32(77);
        for (let i = 0; i < 260; i++) {
          const x = rnd() * w, y = rnd() * h;
          ctx.fillStyle = rnd() < .5 ? 'rgba(255,238,210,.16)' : 'rgba(120,88,52,.13)';
          ctx.fillRect(x, y, 1.2 + rnd() * 2.2, .9);
        }
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, 'rgba(255,236,205,.22)'); g.addColorStop(1, 'rgba(120,86,50,.10)');
        ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      }
    },
    {
      key: 'glitter-pink', name: '핑크 글리터', w: 232, h: 62, seed: 71,
      draw(ctx, w, h) {
        const g = ctx.createLinearGradient(0, 0, w, h);
        g.addColorStop(0, '#F5C0CE'); g.addColorStop(.55, '#EDA9BC'); g.addColorStop(1, '#F3BFCD');
        ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
        const rnd = mulberry32(91);
        for (let i = 0; i < 900; i++) {
          const x = rnd() * w, y = rnd() * h, s = .5 + rnd() * 1.5;
          ctx.fillStyle = rnd() < .55 ? 'rgba(255,255,255,.75)' : 'rgba(255,225,235,.6)';
          ctx.globalAlpha = .35 + rnd() * .55;
          ctx.beginPath(); ctx.arc(x, y, s, 0, TAU); ctx.fill();
        }
        ctx.globalAlpha = 1;
      }
    },
    {
      key: 'mint-stripe', name: '민트 스트라이프', w: 232, h: 62, seed: 83,
      draw(ctx, w, h) {
        ctx.fillStyle = '#BFE3D2'; ctx.fillRect(0, 0, w, h);
        ctx.save();
        ctx.strokeStyle = 'rgba(255,255,255,.62)'; ctx.lineWidth = 7;
        for (let x = -h; x < w + h; x += 22) {
          ctx.beginPath(); ctx.moveTo(x, h); ctx.lineTo(x + h, 0); ctx.stroke();
        }
        ctx.restore();
      }
    },
    {
      key: 'tracing', name: '반투명 트레이싱', w: 232, h: 62, seed: 97, translucent: true,
      draw(ctx, w, h) {
        ctx.fillStyle = 'rgba(252,253,255,.30)'; ctx.fillRect(0, 0, w, h);
        const g = ctx.createLinearGradient(0, 0, w, h);
        g.addColorStop(0, 'rgba(255,255,255,.55)');
        g.addColorStop(.42, 'rgba(255,255,255,.06)');
        g.addColorStop(.62, 'rgba(255,255,255,.34)');
        g.addColorStop(1, 'rgba(238,244,250,.18)');
        ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(0, 1); ctx.lineTo(w, 1); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, h - 1); ctx.lineTo(w, h - 1); ctx.stroke();
      }
    }
  ];

  const tapeCache = new Map();
  function tape(spec) {
    const key = spec.key + ':' + spec.w + 'x' + spec.h;
    if (tapeCache.has(key)) return tapeCache.get(key);
    const S = 2.6, w = spec.w, h = spec.h;
    const c = canv(w * S, h * S), ctx = c.getContext('2d');
    ctx.scale(S, S);
    const rnd = mulberry32(spec.seed || 7);
    const path = tornPath(w, h, mulberry32(spec.seed || 7), 2.2);
    ctx.save();
    ctx.clip(path);
    spec.draw(ctx, w, h, rnd);
    ctx.save();
    ctx.globalAlpha = .45;
    ctx.fillStyle = grainPattern(ctx);
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
    if (!spec.translucent) {
      const sh = ctx.createLinearGradient(0, 0, 0, h);
      sh.addColorStop(0, 'rgba(255,255,255,.30)');
      sh.addColorStop(.28, 'rgba(255,255,255,.02)');
      sh.addColorStop(.72, 'rgba(255,255,255,.05)');
      sh.addColorStop(1, 'rgba(255,255,255,.20)');
      ctx.fillStyle = sh; ctx.fillRect(0, 0, w, h);
    }
    ctx.restore();
    ctx.save();
    ctx.strokeStyle = 'rgba(84,64,45,.13)'; ctx.lineWidth = .9;
    ctx.stroke(path);
    ctx.restore();
    const url = c.toDataURL('image/png');
    tapeCache.set(key, url);
    return url;
  }

  /* ---------- memos ---------- */
  function drawSpaced(ctx, text, x, y, spacing) {
    let cx = x;
    for (const ch of text) {
      ctx.fillText(ch, cx, y);
      cx += ctx.measureText(ch).width + spacing;
    }
    return cx;
  }

  const MEMOS = [
    {
      key: 'receipt', name: '빈티지 영수증', w: 300, h: 462, pad: { l: .075, r: .06, t: .30, b: .055 },
      ink: '#3E4B5C', size: 22, font: 'mono',
      draw(ctx, w, h) {
        const rnd = mulberry32(1209);
        ctx.save();
        rr(ctx, 0, 0, w, h, 6); ctx.clip();
        const base = ctx.createLinearGradient(0, 0, w, h);
        base.addColorStop(0, '#EBD8B4'); base.addColorStop(.5, '#E6D2AC'); base.addColorStop(1, '#DFC9A1');
        ctx.fillStyle = base; ctx.fillRect(0, 0, w, h);
        /* paper grain */
        for (let i = 0; i < 420; i++) {
          const x = rnd() * w, y = rnd() * h;
          ctx.fillStyle = rnd() < .5 ? 'rgba(255,246,225,.35)' : 'rgba(140,108,66,.10)';
          ctx.fillRect(x, y, 1 + rnd() * 2.4, .8);
        }
        /* title */
        ctx.fillStyle = 'rgba(56,86,120,.92)';
        ctx.font = 'italic 700 ' + Math.round(w * .158) + 'px "Snell Roundhand","Brush Script MT","Segoe Script",cursive';
        ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
        ctx.fillText('Thank You!', w * .5, h * .112);
        /* header rules */
        ctx.strokeStyle = 'rgba(56,86,120,.55)'; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(w * .045, h * .163); ctx.lineTo(w * .955, h * .163); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(w * .045, h * .207); ctx.lineTo(w * .955, h * .207); ctx.stroke();
        /* vertical dividers */
        ctx.strokeStyle = 'rgba(56,86,120,.42)'; ctx.lineWidth = 1.1;
        [.30, .545].forEach(fx => {
          ctx.beginPath(); ctx.moveTo(w * fx, h * .163); ctx.lineTo(w * fx, h * .285); ctx.stroke();
        });
        /* labels */
        ctx.fillStyle = 'rgba(48,74,104,.85)';
        ctx.font = '600 8.6px "Courier New",monospace';
        ctx.textAlign = 'left';
        drawSpaced(ctx, 'TABLE', w * .062, h * .191, 1.3);
        drawSpaced(ctx, 'WAITER', w * .318, h * .191, 1.3);
        drawSpaced(ctx, 'CHECK NO.', w * .562, h * .191, 1.3);
        /* check number */
        ctx.fillStyle = 'rgba(168,72,52,.88)';
        ctx.font = '400 25px "Courier New",monospace';
        ctx.textAlign = 'left';
        ctx.fillText('496371', w * .562, h * .252);
        /* grid */
        const top = h * .288, bottom = h * .965;
        ctx.strokeStyle = 'rgba(56,86,120,.34)'; ctx.lineWidth = 1;
        const stepY = (h * .0375);
        for (let y = top; y <= bottom; y += stepY) {
          ctx.beginPath(); ctx.moveTo(w * .045, y); ctx.lineTo(w * .955, y); ctx.stroke();
        }
        const stepX = w * .167;
        for (let x = w * .045 + stepX; x < w * .95; x += stepX) {
          ctx.beginPath(); ctx.moveTo(x, h * .288); ctx.lineTo(x, bottom); ctx.stroke();
        }
        ctx.strokeStyle = 'rgba(56,86,120,.5)'; ctx.lineWidth = 1.3;
        ctx.beginPath(); ctx.moveTo(w * .045, h * .288); ctx.lineTo(w * .955, h * .288); ctx.stroke();
        /* edge shading */
        const eg = ctx.createLinearGradient(0, 0, w * .1, 0);
        eg.addColorStop(0, 'rgba(120,92,54,.18)'); eg.addColorStop(1, 'rgba(120,92,54,0)');
        ctx.fillStyle = eg; ctx.fillRect(0, 0, w * .1, h);
        const eg2 = ctx.createLinearGradient(w, 0, w * .9, 0);
        eg2.addColorStop(0, 'rgba(120,92,54,.16)'); eg2.addColorStop(1, 'rgba(120,92,54,0)');
        ctx.fillStyle = eg2; ctx.fillRect(w * .9, 0, w * .1, h);
        ctx.restore();
        ctx.strokeStyle = 'rgba(120,95,60,.28)'; ctx.lineWidth = 1;
        rr(ctx, .5, .5, w - 1, h - 1, 6); ctx.stroke();
      }
    },
    {
      key: 'grid', name: '모눈 메모지', w: 300, h: 300, pad: { l: .07, r: .07, t: .07, b: .07 },
      ink: '#3B3733', size: 20, font: 'hand',
      draw(ctx, w, h) {
        rr(ctx, 0, 0, w, h, 3); ctx.fillStyle = '#FDFBF4'; ctx.fill();
        ctx.save(); rr(ctx, 0, 0, w, h, 3); ctx.clip();
        const u = 15;
        ctx.lineWidth = .8;
        for (let x = u; x < w; x += u) {
          ctx.strokeStyle = (Math.round(x / u) % 5 === 0) ? 'rgba(150,146,132,.55)' : 'rgba(170,166,152,.38)';
          ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
        }
        for (let y = u; y < h; y += u) {
          ctx.strokeStyle = (Math.round(y / u) % 5 === 0) ? 'rgba(150,146,132,.55)' : 'rgba(170,166,152,.38)';
          ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
        }
        ctx.strokeStyle = 'rgba(160,150,130,.45)'; ctx.lineWidth = 1.2;
        ctx.strokeRect(u, u, w - 2 * u, h - 2 * u);
        ctx.restore();
      }
    },
    {
      key: 'kraft-torn', name: '크라프트 찢은 메모', w: 300, h: 220, pad: { l: .08, r: .08, t: .1, b: .16 },
      ink: '#4A3B2A', size: 19, font: 'hand',
      draw(ctx, w, h) {
        const rnd = mulberry32(455);
        ctx.beginPath();
        ctx.moveTo(4, 0); ctx.lineTo(w - 4, 0);
        ctx.quadraticCurveTo(w, 0, w, 5); ctx.lineTo(w, h - 16);
        const steps = 11;
        for (let i = 1; i <= steps; i++) {
          const nx = w - (w * i / steps);
          const y = h - (i % 2 ? 2 + rnd() * 10 : 1 + rnd() * 4);
          ctx.lineTo(nx, y);
        }
        ctx.lineTo(0, h - 18); ctx.lineTo(0, 5);
        ctx.quadraticCurveTo(0, 0, 4, 0); ctx.closePath();
        const g = ctx.createLinearGradient(0, 0, w * .8, h);
        g.addColorStop(0, '#D3B78F'); g.addColorStop(1, '#C6A67A');
        ctx.fillStyle = g; ctx.fill();
        ctx.save(); ctx.clip();
        for (let i = 0; i < 340; i++) {
          const x = rnd() * w, y = rnd() * h;
          ctx.fillStyle = rnd() < .5 ? 'rgba(255,241,214,.26)' : 'rgba(120,88,52,.12)';
          ctx.fillRect(x, y, 1 + rnd() * 3, .9);
        }
        ctx.restore();
      }
    },
    {
      key: 'lined-cream', name: '크림 줄노트', w: 300, h: 340, pad: { l: .15, r: .07, t: .07, b: .07 },
      ink: '#3C3A46', size: 20, font: 'hand',
      draw(ctx, w, h) {
        rr(ctx, 0, 0, w, h, 3); ctx.fillStyle = '#FCF6E9'; ctx.fill();
        ctx.save(); rr(ctx, 0, 0, w, h, 3); ctx.clip();
        const step = 22;
        ctx.strokeStyle = 'rgba(206,187,157,.55)'; ctx.lineWidth = .9;
        for (let y = 44; y < h; y += step) {
          ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
        }
        ctx.strokeStyle = 'rgba(226,160,158,.55)'; ctx.lineWidth = 1.1;
        ctx.beginPath(); ctx.moveTo(w * .115, 0); ctx.lineTo(w * .115, h); ctx.stroke();
        /* top corner fold hint */
        ctx.fillStyle = 'rgba(233,220,199,.55)';
        ctx.beginPath(); ctx.moveTo(w, 0); ctx.lineTo(w, 26); ctx.lineTo(w - 26, 0); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
    },
    {
      key: 'postit', name: '연노랑 포스트잇', w: 250, h: 250, pad: { l: .08, r: .08, t: .12, b: .1 },
      ink: '#4B4530', size: 19, font: 'hand',
      draw(ctx, w, h) {
        ctx.fillStyle = '#FCEF9E'; ctx.fillRect(0, 0, w, h);
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, 'rgba(255,247,180,.9)'); g.addColorStop(.14, 'rgba(252,239,158,0)');
        g.addColorStop(.92, 'rgba(232,214,120,.22)'); g.addColorStop(1, 'rgba(224,204,110,.35)');
        ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
        const rnd = mulberry32(21);
        for (let i = 0; i < 160; i++) {
          const x = rnd() * w, y = rnd() * h;
          ctx.fillStyle = 'rgba(255,250,205,.35)';
          ctx.fillRect(x, y, 1 + rnd() * 2, .8);
        }
        ctx.strokeStyle = 'rgba(190,170,80,.25)'; ctx.lineWidth = 1;
        ctx.strokeRect(.5, .5, w - 1, h - 1);
      }
    },
    {
      key: 'pink-dot', name: '연핑크 도트 메모', w: 270, h: 270, pad: { l: .08, r: .08, t: .08, b: .08 },
      ink: '#6B4048', size: 19, font: 'hand',
      draw(ctx, w, h) {
        rr(ctx, 0, 0, w, h, 4); ctx.fillStyle = '#FBE0E8'; ctx.fill();
        ctx.save(); rr(ctx, 0, 0, w, h, 4); ctx.clip();
        const u = 22;
        ctx.fillStyle = 'rgba(255,255,255,.62)';
        for (let y = u / 2; y < h; y += u) {
          for (let x = u / 2; x < w; x += u) {
            ctx.beginPath(); ctx.arc(x, y, 2.1, 0, TAU); ctx.fill();
          }
        }
        ctx.restore();
      }
    }
  ];

  const memoCache = new Map();
  function memo(spec) {
    const key = spec.key + ':' + spec.w + 'x' + spec.h;
    if (memoCache.has(key)) return memoCache.get(key);
    const S = 2;
    const c = canv(spec.w * S, spec.h * S), ctx = c.getContext('2d');
    ctx.scale(S, S);
    ctx.clearRect(0, 0, spec.w, spec.h);
    spec.draw(ctx, spec.w, spec.h);
    const url = c.toDataURL('image/png');
    memoCache.set(key, url);
    return url;
  }

  /* ---------- stickers ---------- */
  function denim(ctx, path, w, h, light, dark) {
    ctx.save(); ctx.clip(path);
    const g = ctx.createLinearGradient(0, 0, w * .3, h);
    g.addColorStop(0, light); g.addColorStop(.55, dark); g.addColorStop(1, light);
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    /* weave */
    ctx.lineWidth = .9;
    for (let i = -h; i < w + h; i += 3) {
      ctx.strokeStyle = 'rgba(255,255,255,.075)';
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + h, h); ctx.stroke();
      ctx.strokeStyle = 'rgba(20,30,45,.075)';
      ctx.beginPath(); ctx.moveTo(i + 1.5, 0); ctx.lineTo(i + h + 1.5, h); ctx.stroke();
    }
    const rnd = mulberry32(66);
    for (let i = 0; i < 220; i++) {
      ctx.fillStyle = rnd() < .5 ? 'rgba(255,255,255,.10)' : 'rgba(15,25,40,.10)';
      ctx.fillRect(rnd() * w, rnd() * h, 1.4, 1);
    }
    ctx.restore();
  }

  function stitch(ctx, path, color, dash, width) {
    ctx.save();
    ctx.setLineDash(dash || [5, 4]);
    ctx.strokeStyle = color;
    ctx.lineWidth = width || 2.4;
    ctx.lineCap = 'round';
    ctx.stroke(path);
    ctx.restore();
  }

  const STICKERS = [
    {
      key: 'denim-heart', name: '데님 하트', w: 170, h: 160,
      draw(ctx, w, h) {
        const p = new Path2D();
        p.moveTo(w * .5, h * .84);
        p.bezierCurveTo(w * .04, h * .52, w * .12, h * .10, w * .5, h * .30);
        p.bezierCurveTo(w * .88, h * .10, w * .96, h * .52, w * .5, h * .84);
        p.closePath();
        ctx.save(); ctx.shadowColor = 'rgba(30,20,12,.18)'; ctx.shadowBlur = 5; ctx.shadowOffsetY = 2;
        denim(ctx, p, w, h, '#4A6C93', '#2F4A6C');
        ctx.restore();
        const ip = new Path2D();
        const k = .80, cx = w * .5, cy = h * .5;
        ip.moveTo(cx, cy + h * .34 * k + h * .02);
        ip.bezierCurveTo(cx - w * .46 * k, cy - h * .06 * k, cx - w * .30 * k, cy - h * .40 * k, cx, cy - h * .18 * k);
        ip.bezierCurveTo(cx + w * .30 * k, cy - h * .40 * k, cx + w * .46 * k, cy - h * .06 * k, cx, cy + h * .34 * k + h * .02);
        stitch(ctx, ip, 'rgba(183,209,233,.95)', [4.5, 4], 2.2);
      }
    },
    {
      key: 'pink-heart', name: '핑크 자수 하트', w: 170, h: 160,
      draw(ctx, w, h) {
        const p = new Path2D();
        p.moveTo(w * .5, h * .85);
        p.bezierCurveTo(w * .03, h * .52, w * .11, h * .09, w * .5, h * .29);
        p.bezierCurveTo(w * .89, h * .09, w * .97, h * .52, w * .5, h * .85);
        p.closePath();
        ctx.save(); ctx.clip(p);
        const g = ctx.createLinearGradient(0, 0, w, h);
        g.addColorStop(0, '#EFA9BB'); g.addColorStop(.6, '#DE8FA5'); g.addColorStop(1, '#E9A2B6');
        ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
        /* embroidery strokes */
        const rnd = mulberry32(303);
        for (let i = 0; i < 520; i++) {
          const x = rnd() * w, y = rnd() * h;
          const len = 6 + rnd() * 11, ang = -0.85 + (rnd() - .5) * .5;
          ctx.strokeStyle = rnd() < .5 ? 'rgba(255,214,226,.42)' : 'rgba(196,104,128,.28)';
          ctx.lineWidth = 1.5 + rnd();
          ctx.beginPath(); ctx.moveTo(x, y);
          ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len); ctx.stroke();
        }
        ctx.restore();
        const ip = new Path2D();
        const k = .80, cx = w * .5, cy = h * .5;
        ip.moveTo(cx, cy + h * .36 * k);
        ip.bezierCurveTo(cx - w * .46 * k, cy - h * .06 * k, cx - w * .30 * k, cy - h * .40 * k, cx, cy - h * .18 * k);
        ip.bezierCurveTo(cx + w * .30 * k, cy - h * .40 * k, cx + w * .46 * k, cy - h * .06 * k, cx, cy + h * .36 * k);
        stitch(ctx, ip, 'rgba(255,240,244,.92)', [4, 3.5], 2);
      }
    },
    {
      key: 'glitter-star', name: '글리터 별', w: 170, h: 170,
      draw(ctx, w, h) {
        const p = new Path2D();
        const cx = w / 2, cy = h / 2 + 3, ro = w * .47, ri = ro * .45;
        p.moveTo(cx, cy - ro);
        for (let i = 1; i < 10; i++) {
          const a = -Math.PI / 2 + i * Math.PI / 5;
          const r = i % 2 ? ri : ro;
          p.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
        }
        p.closePath();
        ctx.save(); ctx.shadowColor = 'rgba(120,80,20,.22)'; ctx.shadowBlur = 6; ctx.shadowOffsetY = 2;
        ctx.save(); ctx.clip(p);
        const g = ctx.createLinearGradient(0, 0, w, h);
        g.addColorStop(0, '#E8C97A'); g.addColorStop(.45, '#CFA552'); g.addColorStop(1, '#E4C374');
        ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
        const rnd = mulberry32(808);
        for (let i = 0; i < 1200; i++) {
          const x = rnd() * w, y = rnd() * h, s = .6 + rnd() * 1.8;
          ctx.globalAlpha = .3 + rnd() * .6;
          ctx.fillStyle = rnd() < .6 ? '#FFF3CB' : '#FFFDF3';
          ctx.beginPath(); ctx.arc(x, y, s, 0, TAU); ctx.fill();
        }
        ctx.globalAlpha = 1;
        ctx.restore(); ctx.restore();
        /* stitch */
        const ip = new Path2D();
        const k = .82, ro2 = ro * k;
        ip.moveTo(cx, cy - ro2);
        for (let i = 1; i < 10; i++) {
          const a = -Math.PI / 2 + i * Math.PI / 5;
          const r = i % 2 ? ro2 * .45 : ro2;
          ip.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
        }
        ip.closePath();
        stitch(ctx, ip, 'rgba(255,247,214,.75)', [3, 3.5], 1.8);
      }
    },
    {
      key: 'denim-star', name: '데님 별', w: 170, h: 170,
      draw(ctx, w, h) {
        const p = new Path2D();
        const cx = w / 2, cy = h / 2 + 3, ro = w * .46, ri = ro * .45;
        p.moveTo(cx, cy - ro);
        for (let i = 1; i < 10; i++) {
          const a = -Math.PI / 2 + i * Math.PI / 5;
          const r = i % 2 ? ri : ro;
          p.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
        }
        p.closePath();
        ctx.save(); ctx.shadowColor = 'rgba(30,20,12,.18)'; ctx.shadowBlur = 5; ctx.shadowOffsetY = 2;
        denim(ctx, p, w, h, '#4E7096', '#2C4767');
        ctx.restore();
        const ip = new Path2D();
        const k = .82, ro2 = ro * k;
        ip.moveTo(cx, cy - ro2);
        for (let i = 1; i < 10; i++) {
          const a = -Math.PI / 2 + i * Math.PI / 5;
          const r = i % 2 ? ro2 * .45 : ro2;
          ip.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
        }
        ip.closePath();
        stitch(ctx, ip, 'rgba(190,214,236,.95)', [4, 4], 2.1);
      }
    },
    {
      key: 'gingham-heart', name: '깅엄 하트', w: 170, h: 160,
      draw(ctx, w, h) {
        const p = new Path2D();
        p.moveTo(w * .5, h * .84);
        p.bezierCurveTo(w * .03, h * .52, w * .11, h * .09, w * .5, h * .29);
        p.bezierCurveTo(w * .89, h * .09, w * .97, h * .52, w * .5, h * .84);
        p.closePath();
        ctx.save(); ctx.clip(p);
        ctx.fillStyle = '#F4E08A'; ctx.fillRect(0, 0, w, h);
        const u = 15;
        ctx.fillStyle = 'rgba(255,255,255,.62)';
        for (let x = 0; x < w; x += u * 2) ctx.fillRect(x, 0, u, h);
        for (let y = 0; y < h; y += u * 2) ctx.fillRect(0, y, w, u);
        ctx.restore();
        const ip = new Path2D();
        const k = .78, cx = w * .5, cy = h * .5;
        ip.moveTo(cx, cy + h * .34 * k);
        ip.bezierCurveTo(cx - w * .46 * k, cy - h * .06 * k, cx - w * .30 * k, cy - h * .40 * k, cx, cy - h * .18 * k);
        ip.bezierCurveTo(cx + w * .30 * k, cy - h * .40 * k, cx + w * .46 * k, cy - h * .06 * k, cx, cy + h * .34 * k);
        stitch(ctx, ip, 'rgba(150,120,60,.75)', [4, 4], 1.9);
      }
    },
    {
      key: 'cream-flower', name: '크림 플라워', w: 170, h: 170,
      draw(ctx, w, h) {
        const cx = w / 2, cy = h / 2;
        ctx.save();
        ctx.shadowColor = 'rgba(60,45,30,.16)'; ctx.shadowBlur = 5; ctx.shadowOffsetY = 2;
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * TAU - Math.PI / 2;
          const px = cx + Math.cos(a) * w * .17, py = cy + Math.sin(a) * h * .17;
          ctx.save();
          ctx.translate(px, py); ctx.rotate(a);
          const g = ctx.createLinearGradient(-w * .1, 0, w * .1, 0);
          g.addColorStop(0, '#FBF4E6'); g.addColorStop(1, '#EFE2CB');
          ctx.fillStyle = g;
          ctx.beginPath(); ctx.ellipse(0, 0, w * .19, h * .135, 0, 0, TAU); ctx.fill();
          ctx.restore();
        }
        ctx.fillStyle = '#DDB65F';
        ctx.beginPath(); ctx.arc(cx, cy, w * .095, 0, TAU); ctx.fill();
        ctx.restore();
        const rnd = mulberry32(909);
        ctx.fillStyle = 'rgba(180,140,60,.32)';
        for (let i = 0; i < 26; i++) {
          const a = rnd() * TAU, r = rnd() * w * .07;
          ctx.beginPath(); ctx.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 1.1, 0, TAU); ctx.fill();
        }
        /* petal stitches */
        ctx.strokeStyle = 'rgba(205,182,140,.8)';
        ctx.lineWidth = 1.5; ctx.setLineDash([3, 3]);
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * TAU - Math.PI / 2;
          ctx.beginPath();
          ctx.ellipse(cx + Math.cos(a) * w * .17, cy + Math.sin(a) * h * .17, w * .145, h * .098, a, 0, TAU);
          ctx.stroke();
        }
        ctx.setLineDash([]);
      }
    }
  ];

  const stickerCache = new Map();
  function sticker(spec) {
    const key = spec.key + ':' + spec.w;
    if (stickerCache.has(key)) return stickerCache.get(key);
    const S = 2.6;
    const c = canv(spec.w * S, spec.h * S), ctx = c.getContext('2d');
    ctx.scale(S, S);
    spec.draw(ctx, spec.w, spec.h);
    const url = c.toDataURL('image/png');
    stickerCache.set(key, url);
    return url;
  }

  function noiseCSS() {
    const c = grainCanvas();
    return 'url(' + c.toDataURL('image/png') + ')';
  }

  window.TapoArt = {
    TAPES, MEMOS, STICKERS,
    tape, memo, sticker,
    tapeSpec: k => TAPES.find(t => t.key === k),
    memoSpec: k => MEMOS.find(m => m.key === k),
    stickerSpec: k => STICKERS.find(s => s.key === k),
    noiseCSS,
    grainCanvas,
    heartPath, starPath, rr, canv, mulberry: mulberry32
  };
})();
