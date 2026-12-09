// ===== MODULE GRAPHES =====
// Trace des fonctions y = f(x). Ce fichier réutilise le moteur de calcul (tokenize, parse, ev)
// et l'éditeur 2D (Row, fromJ, toJ, ser, renderRow, stretch, root, cur, render) de index.html.
(() => {
  const COLORS = ['#d64545', '#3a9bd9', '#2e9e5b', '#8a5cd6', '#c99a00', '#e06aa8'];
  const MAX = COLORS.length;
  const SUB = '₀₁₂₃₄₅₆₇₈₉';
  const sub = n => String(n).split('').map(d => SUB[d]).join('');

  const css = document.createElement('style');
  css.textContent = `
  #graphView{flex:1; min-height:0; display:flex; flex-direction:column; background:var(--panel)}
  #gTabs{display:flex; border-bottom:1px solid var(--line)}
  #gTabs button{flex:1; border:none; background:none; padding:9px 0 7px; font:600 14px system-ui,-apple-system,"Segoe UI",Roboto,sans-serif; color:var(--muted); border-bottom:2.5px solid transparent}
  #gTabs button.on{color:var(--accent-ink); border-bottom-color:var(--accent-strong)}
  #gList{flex:1; overflow-y:auto}
  #gPlot{flex:1; position:relative; min-height:0}
  body[data-gs=list] #gPlot, body[data-gs=plot] #gList{display:none}
  body[data-app=graph][data-gs=plot] #line, body[data-app=graph][data-gs=plot] #pad{display:none}
  #gCanvas{position:absolute; inset:0; width:100%; height:100%; touch-action:none; display:block}
  #gCtl{position:absolute; right:10px; bottom:calc(env(safe-area-inset-bottom) + 12px); display:flex; gap:6px}
  #gCtl button{min-width:44px; height:44px; border:none; border-radius:12px; background:var(--k-op); color:#fff; font:600 18px system-ui,-apple-system,"Segoe UI",Roboto,sans-serif; padding:0 10px; opacity:.92}
  #gCtl button:active{filter:brightness(1.35)}
  #gInfo{position:absolute; left:10px; top:8px; background:rgba(255,255,255,.92); border:1px solid var(--line); border-radius:8px; padding:5px 9px; font-size:14px; color:var(--ink); display:none; pointer-events:none; font-variant-numeric:tabular-nums}
  .gi{display:flex; align-items:center; gap:10px; padding:10px 12px 10px 14px; border-bottom:1px solid var(--line)}
  .gi.edit{background:#e4f3fc}
  .gdot{flex:none; width:22px; height:22px; border-radius:50%; border:3px solid; background:currentColor; padding:0}
  .gdot.off{background:transparent}
  .gname{flex:none; font:italic 20px Georgia,'Times New Roman',serif}
  .gexpr{flex:1; min-width:0; overflow-x:auto; white-space:nowrap; font-size:20px; color:var(--ink); cursor:pointer}
  .gi.off .gexpr{opacity:.45}
  .gdel{flex:none; border:none; background:none; color:var(--muted); font-size:18px; padding:4px 6px}
  #gCalc{position:absolute; left:10px; bottom:calc(env(safe-area-inset-bottom) + 12px); height:44px; border:none; border-radius:12px; background:var(--accent); color:var(--accent-ink); font:700 15px system-ui,-apple-system,"Segoe UI",Roboto,sans-serif; padding:0 14px}
  #gSheet{position:absolute; left:0; right:0; bottom:0; max-height:46%; overflow-y:auto; background:#fff; border-top:2px solid var(--accent-strong); box-shadow:0 -4px 14px rgba(0,0,0,.12); padding:6px 12px calc(env(safe-area-inset-bottom) + 12px); display:none; font-size:15px; color:var(--ink)}
  #gSheet.open{display:block}
  #gSheet .gsh{display:flex; align-items:center; gap:6px; padding:4px 0 6px}
  #gSheet .gsh b{flex:1; font-weight:600}
  #gSheet .gx{border:none; background:none; font-size:20px; color:var(--muted); padding:2px 8px}
  #gSheet .gsec{font-size:12px; font-weight:700; color:var(--muted); text-transform:uppercase; letter-spacing:.5px; margin:8px 0 6px}
  #gSheet .gchips{display:flex; flex-wrap:wrap; gap:8px}
  #gSheet .gchips button{border:1px solid var(--line); background:#f6f7f9; border-radius:10px; padding:8px 12px; font-size:16px; color:var(--ink)}
  #gSheet .gres{display:flex; flex-direction:column}
  #gSheet .gres button{display:flex; justify-content:space-between; gap:12px; border:none; border-bottom:1px solid var(--line); background:none; padding:10px 6px; font-size:16px; color:var(--ink); font-variant-numeric:tabular-nums; text-align:left}
  #gSheet .gres button.on{background:#e4f3fc}
  #gSheet .gnote{color:var(--muted); font-size:14px; margin:8px 0}
  #gEmpty{color:var(--muted); text-align:center; padding:36px 20px; font-size:14px; line-height:1.5}`;
  document.head.appendChild(css);

  const $ = id => document.getElementById(id);
  const listEl = $('gList'), plotEl = $('gPlot'), cv = $('gCanvas'), info = $('gInfo');
  const ctx2 = cv.getContext('2d');

  // fns : [{tree, color, on}] ; win : fenêtre visible en coordonnées mathématiques
  let fns = store.get('calc.fns', []);
  let win = store.get('calc.win', null);
  let editIdx = -1;      // -1 : la ligne de saisie crée une nouvelle fonction
  let gs = 'list';       // sous-onglet : 'list' ou 'plot'
  let trace = null;      // {i, x} : point affiché après un toucher sur le graphe
  let W = 0, H = 0, dpr = 1;
  document.body.dataset.gs = gs;

  // ----- Compilation : l'arbre 2D devient un arbre de calcul évalué pour chaque x -----
  const cache = new WeakMap();
  function compile(f) {
    if (cache.has(f)) return cache.get(f);
    let ast = null;
    try { ast = parse(tokenize(ser(fromJ(f.tree, Row(null))))); } catch (e) {}
    cache.set(f, ast);
    return ast;
  }
  function valueAt(ast, x) {
    try { const y = ev(ast, { mode, ans, x }); return typeof y === 'number' ? y : NaN; } catch (e) { return NaN; }
  }
  const save = () => { found = null; sheet.classList.remove('open'); store.set('calc.fns', fns.map(({ tree, color, on }) => ({ tree, color, on }))); };
  const saveWin = () => store.set('calc.win', win);

  // ----- Liste des fonctions -----
  function nextColor() { return COLORS.find(c => !fns.some(f => f.color === c)) || COLORS[0]; }
  function updateLabel() {
    const lbl = $('lbl');
    const i = editIdx >= 0 ? editIdx : fns.length;
    lbl.textContent = 'y' + sub(i + 1) + ' =';
    lbl.style.color = editIdx >= 0 ? fns[editIdx].color : (fns.length >= MAX ? 'var(--muted)' : nextColor());
  }
  function renderList() {
    listEl.innerHTML = '';
    if (!fns.length) {
      listEl.innerHTML = '<div id="gEmpty">Saisis une fonction de <i>x</i> puis EXE.<br>Exemple : x² − 2<br>EXE sur une ligne vide ouvre le graphe.</div>';
      updateLabel(); return;
    }
    fns.forEach((f, i) => {
      const it = document.createElement('div');
      it.className = 'gi' + (f.on ? '' : ' off') + (i === editIdx ? ' edit' : '');
      const dot = document.createElement('button');
      dot.className = 'gdot' + (f.on ? '' : ' off'); dot.style.color = f.color;
      dot.setAttribute('aria-label', f.on ? 'Masquer' : 'Afficher');
      dot.onclick = () => { f.on = !f.on; save(); renderList(); };
      const nm = document.createElement('span'); nm.className = 'gname'; nm.style.color = f.color; nm.textContent = 'y' + sub(i + 1) + ' =';
      const ex = document.createElement('div'); ex.className = 'gexpr';
      ex.appendChild(renderRow(fromJ(f.tree, Row(null)), false));
      ex.onclick = () => edit(i);
      const del = document.createElement('button'); del.className = 'gdel'; del.textContent = '✕'; del.setAttribute('aria-label', 'Supprimer');
      del.onclick = () => remove(i);
      it.append(dot, nm, ex, del); listEl.appendChild(it);
    });
    stretch(listEl);
    updateLabel();
  }
  function edit(i) {
    editIdx = i;
    root = fromJ(fns[i].tree, Row(null)); cur = { row: root, i: root.items.length };
    renderList(); render();
  }
  function remove(i) {
    fns.splice(i, 1);
    if (editIdx === i) editIdx = -1; else if (editIdx > i) editIdx--;
    if (trace && trace.i === i) trace = null; else if (trace && trace.i > i) trace.i--;
    save(); renderList();
  }

  // EXE : valide la ligne ; une ligne vide ouvre le graphe
  function exe() {
    if (!root.items.length) {
      if (editIdx >= 0) { editIdx = -1; renderList(); render(); }   // ligne vidée : on abandonne la modification
      else if (fns.length) setSub('plot');
      return;
    }
    const tree = toJ(root);
    try { parse(tokenize(ser(root))); } catch (e) { showErr(e.message); render(); return; }
    if (editIdx >= 0) fns[editIdx] = { tree, color: fns[editIdx].color, on: fns[editIdx].on };
    else if (fns.length >= MAX) { showErr(MAX + ' fonctions au maximum'); return; }
    else fns.push({ tree, color: nextColor(), on: true });
    save();
    editIdx = -1; root = Row(null); cur = { row: root, i: 0 };
    renderList(); render();
  }

  // ----- Fenêtre et conversions -----
  function measure() {
    const r = plotEl.getBoundingClientRect();
    dpr = window.devicePixelRatio || 1; W = r.width; H = r.height;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  }
  function standardWin() {
    const half = H && W ? 10 * H / W : 7;  // repère orthonormé
    return { xmin: -10, xmax: 10, ymin: -half, ymax: half };
  }
  const X = x => (x - win.xmin) / (win.xmax - win.xmin) * W;
  const Y = y => H - (y - win.ymin) / (win.ymax - win.ymin) * H;
  const iX = px => win.xmin + px / W * (win.xmax - win.xmin);
  const iY = py => win.ymin + (H - py) / H * (win.ymax - win.ymin);

  function niceStep(range, px) {
    const raw = range / Math.max(1, px / 60);
    const p = Math.pow(10, Math.floor(Math.log10(raw))), m = raw / p;
    return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p;
  }
  function tickLabel(v, step) {
    if (Math.abs(v) < step * 1e-6) return '0';
    const a = Math.abs(v);
    if (a >= 1e6 || a < 1e-4) return fmt(Number(v.toPrecision(3)));
    const dec = Math.max(0, -Math.floor(Math.log10(step) + 1e-9));
    return v.toFixed(dec).replace('-', '−');
  }

  // ----- Dessin -----
  let queued = false;
  function redraw() {
    if (queued) return; queued = true;
    requestAnimationFrame(() => { queued = false; draw(); });
  }
  function draw() {
    if (document.body.dataset.app !== 'graph' || gs !== 'plot') return;
    if (!W || !H) measure();
    if (!W || !H) return;
    if (!win) { win = standardWin(); saveWin(); }
    const g = ctx2;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, H);

    const sx = niceStep(win.xmax - win.xmin, W), sy = niceStep(win.ymax - win.ymin, H);
    // Quadrillage
    g.lineWidth = 1; g.strokeStyle = '#eceff3'; g.beginPath();
    for (let x = Math.ceil(win.xmin / sx) * sx; x <= win.xmax; x += sx) { const p = Math.round(X(x)) + .5; g.moveTo(p, 0); g.lineTo(p, H); }
    for (let y = Math.ceil(win.ymin / sy) * sy; y <= win.ymax; y += sy) { const p = Math.round(Y(y)) + .5; g.moveTo(0, p); g.lineTo(W, p); }
    g.stroke();
    // Axes (collés au bord quand l'origine sort de l'écran)
    const ax = Math.round(Math.min(Math.max(Y(0), 0), H - 1)) + .5;
    const ay = Math.round(Math.min(Math.max(X(0), 0), W - 1)) + .5;
    g.strokeStyle = '#7a8190'; g.lineWidth = 1.2; g.beginPath();
    if (win.ymin <= 0 && win.ymax >= 0) { g.moveTo(0, ax); g.lineTo(W, ax); }
    if (win.xmin <= 0 && win.xmax >= 0) { g.moveTo(ay, 0); g.lineTo(ay, H); }
    g.stroke();
    // Graduations
    g.font = '11px system-ui,-apple-system,"Segoe UI",Roboto,sans-serif'; g.fillStyle = '#5d6472';
    const lx = Math.min(Math.max(ax + 4, 4), H - 16);
    g.textAlign = 'center'; g.textBaseline = 'top';
    for (let x = Math.ceil(win.xmin / sx) * sx; x <= win.xmax; x += sx) {
      if (Math.abs(x) < sx * 1e-6) continue;
      const p = X(x); if (p < 12 || p > W - 12) continue;
      g.fillText(tickLabel(x, sx), p, lx);
    }
    const ly = ay + 5 > W - 40 ? ay - 5 : ay + 5;
    g.textAlign = ay + 5 > W - 40 ? 'right' : 'left'; g.textBaseline = 'middle';
    for (let y = Math.ceil(win.ymin / sy) * sy; y <= win.ymax; y += sy) {
      if (Math.abs(y) < sy * 1e-6) continue;
      const p = Y(y); if (p < 10 || p > H - 10) continue;
      g.fillText(tickLabel(y, sy), Math.max(ly, 4), p);
    }

    // Courbes
    g.lineWidth = 2.2; g.lineJoin = 'round'; g.lineCap = 'round';
    fns.forEach(f => {
      const ast = f.on && compile(f); if (!ast) return;
      g.strokeStyle = f.color; g.beginPath();
      const step = 0.5;  // un échantillon par demi-pixel
      let pen = false, prevY = 0, prevX = 0;
      const clampP = v => Math.max(-4 * H, Math.min(5 * H, v));
      for (let px = 0; px <= W + step; px += step) {
        const x = iX(px), y = valueAt(ast, x);
        if (!isFinite(y)) { pen = false; continue; }
        const py = Y(y);
        if (pen && Math.abs(py - prevY) > H / 2) {
          // Saut important : on vérifie au milieu s'il s'agit d'une asymptote (tan, 1/x…)
          const ym = valueAt(ast, (x + prevX) / 2);
          const lo = Math.min(y, iY(prevY)), hi = Math.max(y, iY(prevY));
          if (!isFinite(ym) || ym < lo - 1e-9 * Math.abs(lo) || ym > hi + 1e-9 * Math.abs(hi)) pen = false;
        }
        if (pen) g.lineTo(px, clampP(py)); else g.moveTo(px, clampP(py));
        pen = true; prevY = py; prevX = x;
      }
      g.stroke();
    });

    drawFound(g);

    // Point tracé
    if (trace && fns[trace.i] && fns[trace.i].on) {
      const f = fns[trace.i], y = valueAt(compile(f), trace.x);
      if (isFinite(y)) {
        const px = X(trace.x), py = Y(y);
        g.setLineDash([4, 4]); g.strokeStyle = f.color; g.lineWidth = 1; g.beginPath();
        g.moveTo(px, 0); g.lineTo(px, H); g.stroke(); g.setLineDash([]);
        g.fillStyle = '#fff'; g.strokeStyle = f.color; g.lineWidth = 2.5;
        g.beginPath(); g.arc(px, py, 5, 0, 2 * Math.PI); g.fill(); g.stroke();
      }
      const num = v => isFinite(v) ? fmt(Number(v.toPrecision(6))) : 'Indéfini';
      info.innerHTML = `<b style="color:${f.color};font-style:italic;font-family:Georgia,serif">y${sub(trace.i + 1)}</b>&nbsp; x = ${num(trace.x)} &nbsp; y = ${num(y)}`;
      info.style.display = 'block';
    } else info.style.display = 'none';
  }

  // ----- Zoom et déplacement -----
  function zoomAt(px, py, k) {   // k < 1 : zoom avant
    const wx = iX(px), wy = iY(py);
    const xr = (win.xmax - win.xmin) * k, yr = (win.ymax - win.ymin) * k;
    if (xr < 1e-9 || xr > 1e9 || yr < 1e-9 || yr > 1e9) return;
    win = { xmin: wx - px / W * xr, xmax: wx + (1 - px / W) * xr, ymin: wy - (H - py) / H * yr, ymax: wy + py / H * yr };
  }
  document.getElementById('gCtl').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    const z = b.dataset.z;
    if (z === 'in') zoomAt(W / 2, H / 2, 1 / 1.6);
    else if (z === 'out') zoomAt(W / 2, H / 2, 1.6);
    else if (z === 'reset') win = standardWin();
    else if (z === 'auto') { smartFrame(); store.set('calc.frameSig', frameSig()); }
    saveWin(); redraw();
  });

  // Un doigt déplace, deux doigts zooment ; un toucher bref affiche le point le plus proche
  const pts = new Map();
  let gest = null, moved = false;
  const pos = e => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  function startGesture() {
    const p = [...pts.values()];
    const c = p.length > 1 ? { x: (p[0].x + p[1].x) / 2, y: (p[0].y + p[1].y) / 2 } : p[0];
    const d = p.length > 1 ? Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) : 0;
    gest = { win: { ...win }, wx: iX(c.x), wy: iY(c.y), d };
  }
  cv.addEventListener('pointerdown', e => {
    e.preventDefault();
    try { cv.setPointerCapture(e.pointerId); } catch (err) {}
    pts.set(e.pointerId, pos(e));
    if (pts.size === 1) moved = false; else moved = true;
    startGesture();
  });
  cv.addEventListener('pointermove', e => {
    if (!pts.has(e.pointerId) || !gest) return;
    const p0 = pts.get(e.pointerId), p1 = pos(e);
    if (!moved && Math.hypot(p1.x - p0.x, p1.y - p0.y) < 6 && pts.size === 1) return;
    moved = true;
    pts.set(e.pointerId, p1);
    const p = [...pts.values()];
    const c = p.length > 1 ? { x: (p[0].x + p[1].x) / 2, y: (p[0].y + p[1].y) / 2 } : p[0];
    let k = 1;
    if (p.length > 1 && gest.d > 0) k = gest.d / Math.max(10, Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y));
    const xr = (gest.win.xmax - gest.win.xmin) * k, yr = (gest.win.ymax - gest.win.ymin) * k;
    if (xr < 1e-9 || xr > 1e9) return;
    win = { xmin: gest.wx - c.x / W * xr, xmax: gest.wx + (1 - c.x / W) * xr,
            ymin: gest.wy - (H - c.y) / H * yr, ymax: gest.wy + c.y / H * yr };
    redraw();
  });
  function endPointer(e) {
    if (!pts.has(e.pointerId)) return;
    const p = pts.get(e.pointerId);
    pts.delete(e.pointerId);
    if (!moved && e.type === 'pointerup') tap(p);
    if (pts.size) startGesture(); else { gest = null; saveWin(); }
  }
  cv.addEventListener('pointerup', endPointer);
  cv.addEventListener('pointercancel', endPointer);
  cv.addEventListener('wheel', e => {
    e.preventDefault(); const p = pos(e);
    zoomAt(p.x, p.y, e.deltaY > 0 ? 1.15 : 1 / 1.15); saveWin(); redraw();
  }, { passive: false });

  function tap(p) {
    const x = iX(p.x); let best = null;
    fns.forEach((f, i) => {
      const ast = f.on && compile(f); if (!ast) return;
      const y = valueAt(ast, x); if (!isFinite(y)) return;
      const d = Math.abs(Y(y) - p.y);
      if (!best || d < best.d) best = { i, d };
    });
    trace = best && best.d < 60 ? { i: best.i, x } : null;
    redraw();
  }

  // ----- Calculs sur le graphe : zéros et intersections, cherchés sur la zone visible -----
  let found = null;   // {title, color, i, pts:[{x, y}]}
  const sheet = document.createElement('div'); sheet.id = 'gSheet';
  const calcBtn = document.createElement('button'); calcBtn.id = 'gCalc'; calcBtn.textContent = 'Calculer';
  plotEl.append(calcBtn, sheet);

  function findRoots(h, a, b) {
    const N = 1200, dx = (b - a) / N, xs = [], hs = [];
    for (let i = 0; i <= N; i++) { xs[i] = a + i * dx; hs[i] = h(xs[i]); }
    const tol = 1e-7 * (win.ymax - win.ymin);
    const roots = [];
    const add = (x, rough) => {
      const y = h(x);
      if (!isFinite(y) || Math.abs(y) > tol) return;          // pôle (1/x, tan) : rejeté
      if (Math.abs(x) < dx * 1e-6) x = 0;
      if (rough) x = Number(x.toPrecision(7));                // racine double : précision limitée
      if (roots.some(r => Math.abs(r - x) < dx * .6)) return;
      roots.push(x);
    };
    const sg = v => v > 0 ? 1 : v < 0 ? -1 : 0;
    for (let i = 0; i < N && roots.length < 50; i++) {
      const h0 = hs[i], h1 = hs[i + 1];
      if (h0 === 0) { add(xs[i]); continue; }
      if (!isFinite(h0) || !isFinite(h1)) continue;
      if (h0 * h1 < 0) {                                       // changement de signe : dichotomie
        let lo = xs[i], hi = xs[i + 1], hl = h0;
        for (let k = 0; k < 80; k++) {
          const m = (lo + hi) / 2, hm = h(m);
          if (hm === 0 || !isFinite(hm)) { lo = hi = m; break; }
          if (sg(hm) === sg(hl)) { lo = m; hl = hm; } else hi = m;
          if (hi - lo <= Math.abs(lo) * 1e-15) break;
        }
        add((lo + hi) / 2);
        continue;
      }
      // Courbe qui touche l'axe sans le traverser (x² en 0) : minimum local de |h|
      const hp = hs[i - 1];
      if (i > 0 && isFinite(hp) && sg(hp) === sg(h0) && sg(h0) === sg(h1) &&
          Math.abs(h0) <= Math.abs(hp) && Math.abs(h0) <= Math.abs(h1) && Math.abs(h0) < tol * 1e5) {
        let lo = xs[i - 1], hi = xs[i + 1];
        const r = (Math.sqrt(5) - 1) / 2;
        for (let k = 0; k < 90; k++) {
          const m1 = hi - r * (hi - lo), m2 = lo + r * (hi - lo);
          if (Math.abs(h(m1)) < Math.abs(h(m2))) hi = m2; else lo = m1;
        }
        add((lo + hi) / 2, true);
      }
    }
    return roots.sort((p, q) => p - q);
  }

  const fnOf = i => { const ast = compile(fns[i]); return x => valueAt(ast, x); };
  const visible = () => fns.map((f, i) => i).filter(i => fns[i].on && compile(fns[i]));
  const yName = i => `<i style="color:${fns[i].color};font-family:Georgia,serif">y${sub(i + 1)}</i>`;
  const num = v => fmt(Number(v.toPrecision(10)));

  function openMenu() {
    const v = visible();
    let h = '<div class="gsh"><b>Calculer sur la zone visible</b><button class="gx" data-a="close" aria-label="Fermer">✕</button></div>';
    if (!v.length) h += '<p class="gnote">Aucune courbe affichée.</p>';
    else {
      h += '<div class="gsec">Zéros</div><div class="gchips">' +
        v.map(i => `<button data-a="zero" data-i="${i}">${yName(i)} = 0</button>`).join('') + '</div>';
      if (v.length > 1) {
        h += '<div class="gsec">Intersections</div><div class="gchips">';
        for (let p = 0; p < v.length; p++) for (let q = p + 1; q < v.length; q++)
          h += `<button data-a="inter" data-i="${v[p]}" data-j="${v[q]}">${yName(v[p])} ∩ ${yName(v[q])}</button>`;
        h += '</div>';
      }
    }
    sheet.innerHTML = h; sheet.classList.add('open');
  }
  function showResults() {
    const f = found;
    let h = `<div class="gsh"><b>${f.title}</b><button class="gx" data-a="back" aria-label="Retour">‹</button><button class="gx" data-a="close" aria-label="Fermer">✕</button></div>`;
    if (!f.pts.length) h += '<p class="gnote">Aucun résultat dans la zone visible. Déplace ou élargis la vue, puis relance.</p>';
    else {
      h += '<div class="gres">' + f.pts.map((p, k) =>
        `<button data-a="go" data-k="${k}"><span>x = ${num(p.x)}</span>${f.inter ? `<span>y = ${num(p.y)}</span>` : ''}</button>`).join('') + '</div>';
      if (f.pts.length >= 50) h += '<p class="gnote">50 premiers résultats seulement. Zoome pour affiner.</p>';
    }
    sheet.innerHTML = h; sheet.classList.add('open');
  }
  sheet.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    const a = b.dataset.a;
    if (a === 'close') { sheet.classList.remove('open'); found = null; redraw(); return; }
    if (a === 'back') { openMenu(); return; }
    if (a === 'zero') {
      const i = +b.dataset.i, fi = fnOf(i);
      found = { title: `Zéros de ${yName(i)}`, color: fns[i].color, i,
        pts: findRoots(fi, win.xmin, win.xmax).map(x => ({ x, y: 0 })) };
    } else if (a === 'inter') {
      const i = +b.dataset.i, j = +b.dataset.j, fi = fnOf(i), fj = fnOf(j);
      found = { title: `Intersections ${yName(i)} ∩ ${yName(j)}`, color: '#1d2129', i, inter: true,
        pts: findRoots(x => fi(x) - fj(x), win.xmin, win.xmax).map(x => ({ x, y: fi(x) })) };
    } else if (a === 'go') {
      const p = found.pts[+b.dataset.k];
      trace = { i: found.i, x: p.x };
      sheet.querySelectorAll('.gres button').forEach(x => x.classList.toggle('on', x === b));
      redraw(); return;
    }
    trace = found.pts.length ? { i: found.i, x: found.pts[0].x } : null;
    showResults(); redraw();
    const first = sheet.querySelector('.gres button'); if (first) first.classList.add('on');
  });
  calcBtn.addEventListener('click', openMenu);

  function drawFound(g) {
    if (!found) return;
    g.lineWidth = 2;
    found.pts.forEach(p => {
      const px = X(p.x), py = Y(p.y);
      if (px < -10 || px > W + 10 || py < -10 || py > H + 10) return;
      g.fillStyle = found.color; g.strokeStyle = '#fff';
      g.beginPath(); g.arc(px, py, 4.5, 0, 2 * Math.PI); g.fill(); g.stroke();
    });
  }

  // ----- Cadrage automatique : choisit la fenêtre qui montre le comportement des courbes -----
  // Fonctions trigonométriques : deux périodes de chaque côté (±360° en DEG, ±2π en RAD).
  // Autres fonctions : on repère zéros, extremums, asymptotes et bords de domaine sur [−100 ; 100]
  // et la fenêtre en x les englobe. La fenêtre en y suit les valeurs, sans laisser une asymptote tout écraser.
  const TRIG = ['sin', 'cos', 'tan'];
  function hasTrig(tree) {
    return tree.some(it => typeof it === 'object' &&
      ((it.t === 'fn' && TRIG.includes(it.name)) || ['num', 'den', 'exp', 'arg'].some(k => it[k] && hasTrig(it[k]))));
  }
  function features(h, a, b, N) {
    const dx = (b - a) / N, xs = [], ys = [];
    for (let i = 0; i <= N; i++) { xs[i] = a + i * dx; ys[i] = h(xs[i]); }
    const out = { pts: [], poles: [], ext: [] };
    for (let i = 0; i < N; i++) {
      const y0 = ys[i], y1 = ys[i + 1], f0 = isFinite(y0), f1 = isFinite(y1);
      if (f0 !== f1) { out.poles.push(f0 ? xs[i] : xs[i + 1]); continue; }   // bord du domaine (√x, ln x, 1/x en 0)
      if (!f0) continue;
      if (y0 === 0) out.pts.push(xs[i]);
      else if (y0 * y1 < 0) {
        const ym = h((xs[i] + xs[i + 1]) / 2);
        if (isFinite(ym) && Math.abs(ym) > Math.max(Math.abs(y0), Math.abs(y1))) out.poles.push(xs[i]);  // asymptote
        else out.pts.push((xs[i] + xs[i + 1]) / 2);                                                         // zéro
      }
      if (i > 0 && isFinite(ys[i - 1])) {
        const d0 = y0 - ys[i - 1], d1 = y1 - y0;
        if (d0 * d1 < 0 && Math.abs(d0) + Math.abs(d1) > 1e-12 * (1 + Math.abs(y0))) out.ext.push(xs[i]);   // extremum
      }
    }
    return out;
  }
  function smartFrame() {
    if (!W || !H) measure();
    const list = fns.map((f, i) => i).filter(i => fns[i].on && compile(fns[i]));
    if (!list.length) { win = standardWin(); return; }
    const P = mode === 'deg' ? 360 : 2 * Math.PI;
    let xmin = Infinity, xmax = -Infinity, poles = false;
    const keep = x => { xmin = Math.min(xmin, x); xmax = Math.max(xmax, x); };
    for (const i of list) {
      const h = fnOf(i);
      if (hasTrig(fns[i].tree)) { keep(-P); keep(P); continue; }
      const ft = features(h, -100, 100, 8000);
      if (ft.poles.length) poles = true;
      let xsF = [...ft.pts, ...ft.ext, ...ft.poles].sort((p, q) => p - q);
      if (xsF.length > 40) xsF = xsF.slice(Math.floor(xsF.length * .1), Math.ceil(xsF.length * .9));  // oscillations : on garde le cœur
      xsF.forEach(keep);
    }
    if (!isFinite(xmin)) { xmin = -4; xmax = 4; }   // aucun point remarquable (eˣ…) : vue resserrée autour de 0
    // On garde l'axe des y visible quand il n'est pas trop loin
    let span = xmax - xmin;
    if (xmin > 0 && xmin < 2 * Math.max(span, 1)) xmin = 0;
    if (xmax < 0 && -xmax < 2 * Math.max(span, 1)) xmax = 0;
    span = xmax - xmin;
    if (span < 4) { const c = (xmin + xmax) / 2; xmin = c - 2; xmax = c + 2; span = 4; }
    const isTrigOnly = list.every(i => hasTrig(fns[i].tree));
    // La fenêtre en y se règle sur le cœur de la vue (points remarquables + 10 %) :
    // les branches qui partent vers l'infini sortent de l'écran au lieu d'écraser la courbe
    const ya = xmin - span * .1, yb = xmax + span * .1;
    const pad = isTrigOnly ? .02 : .25;
    xmin -= span * pad; xmax += span * pad;
    const ys = [];
    for (const i of list) {
      const h = fnOf(i);
      for (let k = 0; k <= 600; k++) { const y = h(ya + (yb - ya) * k / 600); if (isFinite(y)) { ys.push(y); if (Math.abs(y) > 1e7) poles = true; } }
    }
    if (!ys.length) { win = { xmin, xmax, ymin: -5, ymax: 5 }; return; }
    ys.sort((p, q) => p - q);
    const q = poles || list.some(i => hasTrig(fns[i].tree) && JSON.stringify(fns[i].tree).includes('"tan"')) ? .06 : 0;
    let lo = ys[Math.floor(ys.length * q)], hi = ys[Math.ceil(ys.length * (1 - q)) - 1];
    // L'axe des x reste visible s'il est proche
    const ys0 = hi - lo || 1;
    if (lo > 0 && lo < .6 * ys0) lo = 0;
    if (hi < 0 && -hi < .6 * ys0) hi = 0;
    if (hi - lo < 1e-9) { lo -= 1; hi += 1; }
    const m = (hi - lo) * .12;
    win = { xmin, xmax, ymin: lo - m, ymax: hi + m };
  }
  const frameSig = () => JSON.stringify([mode, fns.filter(f => f.on).map(f => f.tree)]);
  function autoIfChanged() {
    const sig = frameSig();
    if (store.get('calc.frameSig', '') === sig && win) return;
    smartFrame(); saveWin(); store.set('calc.frameSig', sig);
  }

  // ----- Navigation -----
  function setSub(s) {
    gs = s; document.body.dataset.gs = s;
    document.querySelectorAll('#gTabs button').forEach(b => b.classList.toggle('on', b.dataset.s === s));
    if (s === 'plot') { measure(); autoIfChanged(); draw(); } else { renderList(); render(); }
  }
  document.querySelectorAll('#gTabs button').forEach(b => b.addEventListener('click', () => setSub(b.dataset.s)));
  new ResizeObserver(() => { if (gs === 'plot' && document.body.dataset.app === 'graph') { measure(); draw(); } }).observe(plotEl);

  const api = {
    enter() { setSub(gs); },
    leave() {},
    exe,
    redraw,
    modeChanged() { if (gs === 'plot') { autoIfChanged(); redraw(); } },
    onClear() { editIdx = -1; renderList(); },
  };
  window.Graph = api;
  if (store.get('calc.app', 'calc') === 'graph') switchApp('graph');
})();
