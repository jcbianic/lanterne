/* Lanterne: a small cave game. No build, no dependency, no network. */
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- Sound: soft chimes in a minor pentatonic, made on the fly ---------- */
  const NOTES = [440, 523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66];
  let ac = null, master = null, wet = null, muted = false, lastNote = 3;
  function audio() {
    if (ac) return ac;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ac = new AC();
    master = ac.createGain(); master.gain.value = .8; master.connect(ac.destination);
    // a short echo, filtered, for the cave
    const delay = ac.createDelay(); delay.delayTime.value = .33;
    const fb = ac.createGain(); fb.gain.value = .42;
    const lp = ac.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 1800;
    wet = ac.createGain(); wet.gain.value = .35;
    wet.connect(delay); delay.connect(lp); lp.connect(fb); fb.connect(delay); lp.connect(master);
    return ac;
  }
  function voice(freq, at, dur, vol) {
    if (muted || !audio()) return;
    const t = at || ac.currentTime;
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + .01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const o = ac.createOscillator(); o.type = "sine"; o.frequency.value = freq;
    const o2 = ac.createOscillator(); o2.type = "sine"; o2.frequency.value = freq * 3.01;
    const g2 = ac.createGain(); g2.gain.value = .12;
    o.connect(g); o2.connect(g2); g2.connect(g);
    g.connect(master); g.connect(wet);
    o.start(t); o2.start(t); o.stop(t + dur + .05); o2.stop(t + dur + .05);
  }
  function chime() {
    lastNote = Math.max(0, Math.min(NOTES.length - 1, lastNote + [-2, -1, 1, 2][(Math.random() * 4) | 0]));
    voice(NOTES[lastNote], 0, 1.8, .13);
  }
  function arpeggio(list, step, vol) { if (muted || !audio()) return; list.forEach((f, i) => voice(f, ac.currentTime + i * step, 2.2, vol)); }

  /* ---------- The cave ---------- */
  const CS = 32;                       // a cell, in world units
  const cv = $("cv"), ctx = cv.getContext("2d");
  const dark = document.createElement("canvas"), dctx = dark.getContext("2d");
  let W = 0, H = 0, dpr = 1, scale = 1, camX = 0, camY = 0;
  let cols = 0, rows = 0, grid = null, rock = null, exit = null, flies = [], motes = [], pops = [];
  // The best run is kept in this browser only
  const store = {
    get: () => { try { return JSON.parse(localStorage.getItem("lanterne.best")) || { flies: 0, depth: 0 }; } catch (e) { return { flies: 0, depth: 0 }; } },
    set: (v) => { try { localStorage.setItem("lanterne.best", JSON.stringify(v)); } catch (e) { /* private mode: no record, still playable */ } },
  };
  const game = { best: store.get(), mode: "title", depth: 1, total: 0, caught: 0, need: 0, oil: 1, t: 0, fade: 0, fadeDir: 0, dying: 0, open: false };
  const me = { x: 0, y: 0, fx: 1, fy: 0, step: 0 };

  const idx = (x, y) => y * cols + x;
  const wallCell = (x, y) => x < 0 || y < 0 || x >= cols || y >= rows || grid[idx(x, y)] === 1;
  const wallAt = (wx, wy) => wallCell(Math.floor(wx / CS), Math.floor(wy / CS));
  const roomy = (x, y) => { for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (wallCell(x + i, y + j)) return false; return true; };

  // Caves by cellular automaton; keep only the largest open region, so every firefly can be reached
  function carve(depth) {
    cols = Math.min(72, 40 + depth * 6); rows = Math.min(46, 28 + depth * 3);
    for (let attempt = 0; attempt < 30; attempt++) {
      let g = new Uint8Array(cols * rows);
      for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++)
        g[y * cols + x] = x === 0 || y === 0 || x === cols - 1 || y === rows - 1 || Math.random() < .46 ? 1 : 0;
      for (let it = 0; it < 5; it++) {
        const n = new Uint8Array(g);
        for (let y = 1; y < rows - 1; y++) for (let x = 1; x < cols - 1; x++) {
          let c = 0;
          for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if ((i || j) && g[(y + j) * cols + x + i]) c++;
          n[y * cols + x] = c >= 5 || (it < 2 && c <= 1) ? 1 : 0;
        }
        g = n;
      }
      const label = new Int32Array(cols * rows).fill(-1);
      let best = -1, bestSize = 0, id = 0;
      for (let s = 0; s < g.length; s++) {
        if (g[s] || label[s] >= 0) continue;
        let size = 0; const q = [s]; label[s] = id;
        while (q.length) {
          const c = q.pop(); size++;
          const x = c % cols, y = (c / cols) | 0;
          for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const nx = x + i, ny = y + j, k = ny * cols + nx;
            if (nx >= 0 && ny >= 0 && nx < cols && ny < rows && !g[k] && label[k] < 0) { label[k] = id; q.push(k); }
          }
        }
        if (size > bestSize) { bestSize = size; best = id; }
        id++;
      }
      for (let s = 0; s < g.length; s++) if (!g[s] && label[s] !== best) g[s] = 1;
      grid = g;
      if (bestSize > cols * rows * .36) return;
    }
  }

  // Steps from a cell to every other one, walking around the rock
  function distances(sx, sy) {
    const d = new Int32Array(cols * rows).fill(-1), q = [idx(sx, sy)];
    d[q[0]] = 0;
    for (let h = 0; h < q.length; h++) {
      const c = q[h], x = c % cols, y = (c / cols) | 0;
      for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + i, ny = y + j;
        if (!wallCell(nx, ny) && d[idx(nx, ny)] < 0) { d[idx(nx, ny)] = d[c] + 1; q.push(idx(nx, ny)); }
      }
    }
    return d;
  }

  function newCave(depth) {
    carve(depth);
    const open = [];
    for (let y = 1; y < rows - 1; y++) for (let x = 1; x < cols - 1; x++) if (roomy(x, y)) open.push([x, y]);
    const [sx, sy] = open[(Math.random() * open.length) | 0];
    me.x = (sx + .5) * CS; me.y = (sy + .5) * CS;
    const d = distances(sx, sy);
    // the passage lies at the far end of the cave, as many steps away as the rock allows
    let far = open[0];
    open.forEach((c) => { if (d[idx(c[0], c[1])] > d[idx(far[0], far[1])]) far = c; });
    exit = { x: (far[0] + .5) * CS, y: (far[1] + .5) * CS };
    // fireflies keep their distance from you and from each other
    const count = 9 + Math.min(depth, 6);
    game.need = Math.min(count - 2, 5 + depth);
    flies = [];
    const pool = open.filter((c) => d[idx(c[0], c[1])] > 5).sort(() => Math.random() - .5);
    for (const [x, y] of pool) {
      if (flies.length >= count) break;
      const wx = (x + .5) * CS, wy = (y + .5) * CS;
      if (flies.some((f) => Math.hypot(f.hx - wx, f.hy - wy) < CS * 4.5)) continue;
      flies.push({ x: wx, y: wy, hx: wx, hy: wy, a: Math.random() * 6.3, ph: Math.random() * 6.3, st: "free", t: 0 });
    }
    game.caught = 0; game.open = false;
    motes = [];
    for (let i = 0; i < 46; i++) motes.push(mote());
    paintRock();
  }
  function mote() {
    return { x: me.x + (Math.random() - .5) * CS * 14, y: me.y + (Math.random() - .5) * CS * 10, vx: (Math.random() - .5) * 6, vy: -2 - Math.random() * 5, r: .6 + Math.random() * 1.2 };
  }

  // The rock is painted once per cave: warm floor, lit rims, dark walls, a few crystals
  function paintRock() {
    rock = document.createElement("canvas");
    rock.width = cols * CS; rock.height = rows * CS;
    const x = rock.getContext("2d");
    x.fillStyle = "#3b2d21"; x.fillRect(0, 0, rock.width, rock.height);
    for (let i = 0; i < cols * rows * .7; i++) {
      x.fillStyle = Math.random() < .5 ? "rgba(255,220,170,.025)" : "rgba(0,0,0,.045)";
      x.beginPath(); x.ellipse(Math.random() * rock.width, Math.random() * rock.height, 6 + Math.random() * 22, 4 + Math.random() * 12, Math.random() * 3, 0, 6.3); x.fill();
    }
    for (let cy = 0; cy < rows; cy++) for (let cx = 0; cx < cols; cx++) {
      if (wallCell(cx, cy) || Math.random() > .14) continue;
      x.fillStyle = "rgba(170,140,110," + (.15 + Math.random() * .2) + ")";
      x.beginPath(); x.ellipse((cx + Math.random()) * CS, (cy + Math.random()) * CS, 1.5 + Math.random() * 3, 1 + Math.random() * 2, Math.random() * 3, 0, 6.3); x.fill();
    }
    // Walls: marching squares over the cell centres, with a little jitter, for organic contours
    const v = new Float32Array((cols + 2) * (rows + 2));
    const val = (cx, cy) => v[(cy + 1) * (cols + 2) + cx + 1];
    for (let cy = -1; cy <= rows; cy++) for (let cx = -1; cx <= cols; cx++)
      v[(cy + 1) * (cols + 2) + cx + 1] = wallCell(cx, cy) ? .78 + Math.random() * .22 : Math.random() * .22;
    const walls = new Path2D();
    for (let cy = -1; cy < rows; cy++) for (let cx = -1; cx < cols; cx++) {
      const P = [[cx, cy], [cx + 1, cy], [cx + 1, cy + 1], [cx, cy + 1]], pts = [];
      for (let k = 0; k < 4; k++) {
        const [ax, ay] = P[k], [bx, by] = P[(k + 1) % 4], va = val(ax, ay), vb = val(bx, by);
        if (va >= .5) pts.push([ax, ay]);
        if ((va >= .5) !== (vb >= .5)) { const t = (.5 - va) / (vb - va); pts.push([ax + (bx - ax) * t, ay + (by - ay) * t]); }
      }
      if (pts.length < 3) continue;
      walls.moveTo((pts[0][0] + .5) * CS, (pts[0][1] + .5) * CS);
      for (let k = 1; k < pts.length; k++) walls.lineTo((pts[k][0] + .5) * CS, (pts[k][1] + .5) * CS);
      walls.closePath();
    }
    x.save(); x.shadowColor = "rgba(0,0,0,.75)"; x.shadowBlur = 22; x.shadowOffsetY = 8;
    x.fillStyle = "#6a523b"; x.translate(0, -3); x.fill(walls); x.restore();
    x.fillStyle = "#4a3828"; x.save(); x.translate(0, -1.2); x.fill(walls); x.restore();
    x.fillStyle = "#1a130e"; x.save(); x.translate(0, 2); x.fill(walls); x.restore();
    x.save(); x.clip(walls);
    for (let i = 0; i < cols * rows * .5; i++) {
      x.fillStyle = Math.random() < .5 ? "rgba(120,95,70,.12)" : "rgba(0,0,0,.25)";
      x.beginPath(); x.arc(Math.random() * rock.width, Math.random() * rock.height, 2 + Math.random() * 9, 0, 6.3); x.fill();
    }
    x.restore();
    for (let cy = 0; cy < rows; cy++) for (let cx = 0; cx < cols; cx++) {
      if (!grid[idx(cx, cy)] || roomyWall(cx, cy) || Math.random() > .06) continue;
      const px = (cx + .3 + Math.random() * .4) * CS, py = (cy + .3 + Math.random() * .4) * CS, s = 1.6 + Math.random() * 2.2;
      x.fillStyle = "rgba(150,215,255,.8)";
      x.beginPath(); x.moveTo(px, py - s * 1.6); x.lineTo(px + s, py); x.lineTo(px, py + s * 1.6); x.lineTo(px - s, py); x.closePath(); x.fill();
    }
  }
  function roomyWall(cx, cy) { for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (!wallCell(cx + i, cy + j)) return false; return true; }

  /* ---------- Size ---------- */
  function resize() {
    const box = $("stage").getBoundingClientRect();
    if (!box.width) return;
    W = box.width;
    H = Math.round(W < 640 ? Math.min(600, Math.max(420, W * 1.25)) : Math.max(380, Math.min(620, W * .56)));
    dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); cv.style.height = H + "px";
    dark.width = cv.width; dark.height = cv.height;
    scale = Math.min(W, H) / ((W < 640 ? 10 : 12) * CS);
    if (game.mode !== "play") { camera(true); render(); }
  }

  /* ---------- Input ---------- */
  const keys = new Set();
  let pointer = null;
  const DIRS = { ArrowUp: [0, -1], w: [0, -1], z: [0, -1], ArrowDown: [0, 1], s: [0, 1], ArrowLeft: [-1, 0], a: [-1, 0], q: [-1, 0], ArrowRight: [1, 0], d: [1, 0] };
  const keyName = (e) => (e.key.length === 1 ? e.key.toLowerCase() : e.key);
  window.addEventListener("keydown", (e) => {
    const k = keyName(e);
    if (DIRS[k]) { if (game.mode === "play") { e.preventDefault(); keys.add(k); } return; }
    if (k === " " || k === "Escape" || k === "p") {
      const onButton = document.activeElement && document.activeElement.tagName === "BUTTON";
      if (game.mode === "play") { e.preventDefault(); pause(); }
      else if (game.mode === "pause" && k !== "Escape" && !onButton) { e.preventDefault(); resume(); }
      else if (game.mode === "title" && k === " " && !onButton) { e.preventDefault(); start(); }
    } else if (k === "m" && !e.metaKey && !e.ctrlKey) toggleMute();
  });
  window.addEventListener("keyup", (e) => keys.delete(keyName(e)));
  function aim(e) { const r = cv.getBoundingClientRect(); pointer = { x: e.clientX - r.left, y: e.clientY - r.top }; }
  cv.addEventListener("pointerdown", (e) => { if (game.mode !== "play") return; cv.setPointerCapture(e.pointerId); aim(e); });
  cv.addEventListener("pointermove", (e) => { if (pointer) aim(e); });
  ["pointerup", "pointercancel", "lostpointercapture"].forEach((n) => cv.addEventListener(n, () => (pointer = null)));
  cv.tabIndex = 0;

  /* ---------- Update ---------- */
  // The halo follows the oil: wide when the lantern is full, a few steps wide when it runs dry
  function radius() {
    let r = CS * (1.1 + 4.8 * Math.sqrt(Math.max(0, game.oil)));
    if (game.mode === "dying") r *= Math.max(0, 1 - game.dying / 1.1);
    if (!reduce) r *= 1 + Math.sin(game.t * 13) * .012 + Math.sin(game.t * 7.3) * .018 + (game.oil < .2 ? (Math.random() - .5) * .08 : 0);
    return r;
  }
  function move(dt) {
    let dx = 0, dy = 0;
    keys.forEach((k) => { dx += DIRS[k][0]; dy += DIRS[k][1]; });
    if (pointer) {
      const tx = pointer.x / scale + camX - me.x, ty = pointer.y / scale + camY - me.y, l = Math.hypot(tx, ty);
      if (l > CS * .35) { dx = tx / l; dy = ty / l; }
    }
    const l = Math.hypot(dx, dy);
    if (!l) return;
    dx /= l; dy /= l; me.fx = dx; me.fy = dy; me.step += dt;
    const sp = CS * 3.6 * dt, pr = CS * .27;
    const blocked = (x, y) => wallAt(x - pr, y - pr) || wallAt(x + pr, y - pr) || wallAt(x - pr, y + pr) || wallAt(x + pr, y + pr);
    if (!blocked(me.x + dx * sp, me.y)) me.x += dx * sp;
    if (!blocked(me.x, me.y + dy * sp)) me.y += dy * sp;
  }
  function update(dt) {
    game.t += dt;
    if (game.mode === "play") {
      move(dt);
      game.oil = Math.max(0, game.oil - dt * (.021 + game.depth * .004));
      if (game.oil <= 0) { game.mode = "dying"; game.dying = 0; voice(220, 0, 2.4, .1); voice(164.8, ac ? ac.currentTime + .25 : 0, 2.6, .09); }
    } else if (game.mode === "dying") {
      game.dying += dt;
      if (game.dying > 1.4) return over();
    }
    for (const f of flies) {
      if (f.st === "free") {
        f.a += (Math.random() - .5) * dt * 4;
        const back = Math.hypot(f.hx - f.x, f.hy - f.y) > CS * 2.2;
        if (back) f.a = Math.atan2(f.hy - f.y, f.hx - f.x);
        const nx = f.x + Math.cos(f.a) * CS * .7 * dt, ny = f.y + Math.sin(f.a) * CS * .7 * dt;
        if (wallAt(nx, ny)) f.a += Math.PI; else { f.x = nx; f.y = ny; }
        if (game.mode === "play" && Math.hypot(f.x - me.x, f.y - me.y) < CS * .62) catchFly(f);
      } else if (f.st === "caught") {
        // a caught firefly circles the lantern a moment, then fades into it
        f.t += dt;
        const a = f.ph + game.t * 2.4, rr = CS * (.55 + .2 * Math.sin(f.t * 3));
        f.x += (me.x + Math.cos(a) * rr - f.x) * Math.min(1, dt * 6);
        f.y += (me.y + Math.sin(a) * rr - f.y) * Math.min(1, dt * 6);
        if (f.t > 2.6) f.st = "gone";
      }
    }
    if (game.mode === "play" && game.open && Math.hypot(exit.x - me.x, exit.y - me.y) < CS * .7 && !game.fadeDir) game.fadeDir = 1;
    for (const m of motes) {
      m.x += m.vx * dt; m.y += m.vy * dt;
      if (Math.abs(m.x - me.x) > CS * 8 || Math.abs(m.y - me.y) > CS * 6) Object.assign(m, mote());
    }
    for (const p of pops) { p.life -= dt * .5; p.y -= dt * 14; }
    pops = pops.filter((p) => p.life > 0);
    // through the passage: fade to black, a deeper cave, a little oil back, fade in
    if (game.fadeDir) {
      game.fade += game.fadeDir * dt * 2.2;
      if (game.fade >= 1 && game.fadeDir > 0) {
        game.fade = 1; game.fadeDir = -1; game.depth++;
        newCave(game.depth); game.oil = Math.min(1, game.oil + .3); camera(true);
        arpeggio([110, 164.8, 220], .18, .08);
      } else if (game.fade <= 0 && game.fadeDir < 0) { game.fade = 0; game.fadeDir = 0; }
    }
    hud();
  }

  function catchFly(f) {
    f.st = "caught"; f.t = 0;
    game.caught++; game.total++;
    game.oil = Math.min(1, game.oil + .17);
    chime();
    if (game.caught === game.need) {
      game.open = true;
      arpeggio([523.25, 659.25, 783.99, 1046.5], .12, .09);
      pops.push({ text: "The passage glows", x: me.x, y: me.y - CS * 1.2, life: 1.4 });
    }
  }

  function hud() {
    $("flies").textContent = game.caught;
    $("need").textContent = game.need;
    $("depth").textContent = game.depth;
    $("oilFill").style.transform = "scaleX(" + game.oil.toFixed(3) + ")";
    $("oilMeter").setAttribute("aria-valuenow", Math.round(game.oil * 100));
    $("oil").toggleAttribute("data-low", game.oil < .22 && game.mode === "play");
  }

  /* ---------- Drawing ---------- */
  function camera(snap) {
    const vw = W / scale, vh = H / scale, ww = cols * CS, wh = rows * CS;
    const tx = ww <= vw ? (ww - vw) / 2 : Math.max(0, Math.min(ww - vw, me.x - vw / 2));
    const ty = wh <= vh ? (wh - vh) / 2 : Math.max(0, Math.min(wh - vh, me.y - vh / 2));
    if (snap) { camX = tx; camY = ty; } else { camX += (tx - camX) * .12; camY += (ty - camY) * .12; }
  }
  const sx = (x) => (x - camX) * scale, sy = (y) => (y - camY) * scale;

  function render() {
    if (!W || !rock) return;
    const R = radius();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = "#050406"; ctx.fillRect(0, 0, W, H);
    ctx.save(); ctx.scale(scale, scale); ctx.translate(-camX, -camY);
    ctx.drawImage(rock, 0, 0);
    // the passage: a ring of stones around a dark hole, blue once open
    ctx.fillStyle = "#020203"; ctx.beginPath(); ctx.ellipse(exit.x, exit.y, CS * .48, CS * .4, 0, 0, 6.3); ctx.fill();
    for (let i = 0; i < 9; i++) {
      const a = i / 9 * 6.283;
      ctx.fillStyle = game.open ? "#9fdcff" : "#5e4a38";
      ctx.beginPath(); ctx.arc(exit.x + Math.cos(a) * CS * .62, exit.y + Math.sin(a) * CS * .52, CS * .11, 0, 6.3); ctx.fill();
    }
    // dust in the air
    ctx.fillStyle = "rgba(255,232,196,.4)";
    for (const m of motes) { ctx.beginPath(); ctx.arc(m.x, m.y, m.r, 0, 6.3); ctx.fill(); }
    // the walker: a hooded shape, the lantern held forward
    const bob = Math.sin(me.step * 10) * 1.2;
    ctx.fillStyle = "rgba(0,0,0,.35)"; ctx.beginPath(); ctx.ellipse(me.x + 2, me.y + 5, CS * .3, CS * .18, 0, 0, 6.3); ctx.fill();
    ctx.fillStyle = "#3a2a1f"; ctx.beginPath(); ctx.arc(me.x, me.y + bob * .3, CS * .27, 0, 6.3); ctx.fill();
    ctx.fillStyle = "#5a4130"; ctx.beginPath(); ctx.arc(me.x - me.fx * 2, me.y - me.fy * 2 + bob * .3, CS * .17, 0, 6.3); ctx.fill();
    const lx = me.x + me.fx * CS * .3, ly = me.y + me.fy * CS * .3 + bob;
    ctx.fillStyle = "#fff0c4"; ctx.beginPath(); ctx.arc(lx, ly, CS * .09, 0, 6.3); ctx.fill();
    ctx.restore();

    // darkness, with holes: the lantern, each firefly's small glow, the open passage
    dctx.setTransform(1, 0, 0, 1, 0, 0);
    dctx.globalCompositeOperation = "source-over";
    dctx.clearRect(0, 0, dark.width, dark.height);
    dctx.fillStyle = "rgba(4,3,6,.985)"; dctx.fillRect(0, 0, dark.width, dark.height);
    dctx.globalCompositeOperation = "destination-out";
    hole(me.x, me.y, R, 1);
    for (const f of flies) if (f.st !== "gone") hole(f.x, f.y, CS * 1.25, .42 * blink(f));
    if (game.open) hole(exit.x, exit.y, CS * 2.1, .6 + .1 * Math.sin(game.t * 2));
    ctx.drawImage(dark, 0, 0, W, H);

    // light: the lantern's warm tint, the passage's glow, the fireflies' sparks
    ctx.globalCompositeOperation = "lighter";
    glow(lx, ly, R * .75, "255,150,60", .22);
    glow(lx, ly, CS * .5, "255,220,150", .5 * Math.min(1, R / CS));
    if (game.open) glow(exit.x, exit.y, CS * 1.3, "120,200,255", .35 + .1 * Math.sin(game.t * 2));
    for (const f of flies) {
      if (f.st === "gone") continue;
      const b = blink(f) * (f.st === "caught" ? Math.max(0, 1 - f.t / 2.6) : 1);
      glow(f.x, f.y, CS * .55, "200,255,110", .5 * b);
      glow(f.x, f.y, CS * .13, "245,255,215", .95 * b);
    }
    ctx.globalCompositeOperation = "source-over";
    // where the open passage lies, when it is off screen
    if (game.open && game.mode === "play") edgeMark(sx(exit.x), sy(exit.y));
    // words that float up
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.font = "italic " + Math.round(Math.max(20, CS * scale * .62)) + "px " + getComputedStyle(document.body).getPropertyValue("--serif");
    for (const p of pops) {
      const half = ctx.measureText(p.text).width / 2 + 12, X = Math.max(half, Math.min(W - half, sx(p.x)));
      ctx.globalAlpha = Math.min(1, p.life * 1.5); ctx.fillStyle = "#cfeeff"; ctx.fillText(p.text, X, Math.max(90, sy(p.y)));
    }
    ctx.globalAlpha = 1;
    if (game.fade > 0) { ctx.fillStyle = "rgba(4,3,6," + game.fade + ")"; ctx.fillRect(0, 0, W, H); }
  }
  function edgeMark(x, y) {
    const m = 26, top = 60;
    if (x > m && y > m + top && x < W - m && y < H - m) return;
    const a = Math.atan2(y - H / 2, x - W / 2);
    const px = Math.max(m, Math.min(W - m, x)), py = Math.max(m + top, Math.min(H - m, y));
    ctx.save(); ctx.translate(px, py); ctx.rotate(a);
    ctx.strokeStyle = "rgba(160,220,255,.9)"; ctx.lineWidth = 2.2; ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.beginPath(); ctx.moveTo(-6, -8); ctx.lineTo(4, 0); ctx.lineTo(-6, 8); ctx.stroke();
    ctx.restore();
  }
  function blink(f) { return reduce ? .85 : .55 + .45 * Math.sin(game.t * 2.3 + f.ph) ** 2; }
  function hole(x, y, r, a) {
    const X = sx(x) * dpr, Y = sy(y) * dpr, rr = r * scale * dpr;
    if (rr <= 0) return;
    const g = dctx.createRadialGradient(X, Y, 0, X, Y, rr);
    g.addColorStop(0, "rgba(0,0,0," + a + ")"); g.addColorStop(.6, "rgba(0,0,0," + a * .96 + ")"); g.addColorStop(.85, "rgba(0,0,0," + a * .55 + ")"); g.addColorStop(1, "rgba(0,0,0,0)");
    dctx.fillStyle = g; dctx.beginPath(); dctx.arc(X, Y, rr, 0, 6.3); dctx.fill();
  }
  function glow(x, y, r, color, a) {
    const X = sx(x), Y = sy(y), rr = r * scale;
    if (rr <= 0 || X < -rr || Y < -rr || X > W + rr || Y > H + rr) return;
    const g = ctx.createRadialGradient(X, Y, 0, X, Y, rr);
    g.addColorStop(0, "rgba(" + color + "," + a + ")"); g.addColorStop(1, "rgba(" + color + ",0)");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(X, Y, rr, 0, 6.3); ctx.fill();
  }

  /* ---------- Loop: it runs only while the lantern burns ---------- */
  let raf = 0, last = 0;
  function frame(now) {
    const dt = Math.min(.05, (now - last) / 1000 || 0); last = now;
    update(dt);
    if (game.mode === "play" || game.mode === "dying") { camera(); render(); raf = requestAnimationFrame(frame); }
  }
  function loop() { cancelAnimationFrame(raf); last = performance.now(); raf = requestAnimationFrame(frame); }

  function veil(id) { document.querySelectorAll(".veil").forEach((v) => (v.hidden = v.id !== id)); }
  function start() {
    audio(); if (ac && ac.state === "suspended") ac.resume();
    Object.assign(game, { depth: 1, total: 0, oil: 1, t: 0, fade: 0, fadeDir: 0, dying: 0 });
    pops = [];
    newCave(1); camera(true);
    game.mode = "play"; veil(null); keys.clear(); pointer = null;
    $("pauseBtn").disabled = false; cv.focus({ preventScroll: true });
    hud(); loop();
  }
  function pause() {
    if (game.mode !== "play") return;
    game.mode = "pause"; cancelAnimationFrame(raf); keys.clear(); pointer = null;
    veil("vPause"); setPauseIcon(); $("resumeBtn").focus({ preventScroll: true });
  }
  function resume() {
    if (game.mode !== "pause") return;
    if (ac && ac.state === "suspended") ac.resume();
    game.mode = "play"; veil(null); setPauseIcon(); cv.focus({ preventScroll: true }); loop();
  }
  function setPauseIcon() {
    const b = $("pauseBtn"), p = game.mode === "pause";
    b.querySelector("use").setAttribute("href", p ? "#i-play" : "#i-pause");
    b.setAttribute("aria-label", p ? "Resume" : "Pause");
  }
  // The light went out: the run's count, and the record kept in this browser
  function over() {
    game.mode = "over"; cancelAnimationFrame(raf); render();
    $("pauseBtn").disabled = true; setPauseIcon();
    const b = game.best, rec = game.total > b.flies;
    if (rec || game.depth > b.depth) { game.best = { flies: Math.max(b.flies, game.total), depth: Math.max(b.depth, game.depth) }; store.set(game.best); }
    $("finalFlies").textContent = game.total;
    $("finalDepth").textContent = game.depth;
    $("finalDepthLbl").textContent = game.depth === 1 ? "cave deep" : "caves deep";
    $("overBest").innerHTML = rec && game.total > 0 ? '<span class="record">Your brightest run yet</span>' : bestText();
    veil("vOver"); $("againBtn").focus({ preventScroll: true });
    bestStart(); hud();
  }
  function bestText() { return "Best: " + game.best.flies + (game.best.flies === 1 ? " firefly, " : " fireflies, ") + game.best.depth + (game.best.depth === 1 ? " cave deep" : " caves deep"); }
  function bestStart() { $("bestStart").textContent = game.best.flies ? bestText() : ""; }

  function toggleMute() {
    muted = !muted;
    const b = $("muteBtn");
    b.setAttribute("aria-pressed", muted);
    b.setAttribute("aria-label", muted ? "Unmute" : "Mute");
    b.querySelector("use").setAttribute("href", muted ? "#i-mute" : "#i-sound");
  }

  $("startBtn").addEventListener("click", start);
  $("muteBtn").addEventListener("click", toggleMute);
  $("pauseBtn").addEventListener("click", () => (game.mode === "play" ? pause() : resume()));
  $("resumeBtn").addEventListener("click", resume);
  $("quitBtn").addEventListener("click", () => { game.mode = "dying"; game.dying = 2; update(0); });
  $("againBtn").addEventListener("click", start);
  // the cave waits while you look away
  document.addEventListener("visibilitychange", () => { if (document.hidden) pause(); });
  window.addEventListener("blur", pause);
  new ResizeObserver(() => resize()).observe($("stage"));

  // A first cave already drawn behind the title, so the window is never empty at rest
  newCave(1); bestStart(); hud(); resize(); camera(true); render();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (game.mode === "title") render(); });
  window.__lanterne = { game, me, get flies() { return flies; }, get exit() { return exit; }, get cave() { return { cols, rows }; } };
})();
