/* eslint-disable @typescript-eslint/no-this-alias, @typescript-eslint/no-unused-vars --
   the drawing code below the controller is the prototype's, kept as written. */
// The picture drawn behind the hero, and the fade-in of the rows below it as they scroll into view.
//
// Ported from the PlythosAI prototype (a Design Component). Only the controller at the top of the
// class is new: it replaces the prototype's runtime hooks (renderVals, props, setState) with
// mount()/unmount() for React. Everything from _kill() down, the drawing code included, is the
// prototype's own, except that the canvas reads the mono font's name from the page (see MONO).

/**
 * The prototype's Tweaks, at the values the site uses. Comments in the drawing code that speak of
 * "Tweaks" mean these.
 */
export const FIELD_SETTINGS = {
  /** 'Light' | 'Dark' */
  theme: 'Light',
  /** Fade each row in as it scrolls into view. */
  reveal: true,
  /**
   * The hero picture: 'ZOPA large', 'ZOPA diagonal', 'ZOPA', 'World model', 'Adversary', 'Learning',
   * 'Gaussian', 'Single', 'Planning', 'Tape', 'Many', 'Tree', 'Sperner' or 'Activations'.
   */
  field: 'ZOPA diagonal',
  /** Show the green figure when a deal closes. */
  ping: true,
  /** 0.4 to 1.8 */
  density: 1,
  /** 0.4 to 2 */
  strength: 1,
  /** Draw the bargaining rule inside the lens (ZOPA pictures). */
  rule: true,
  /** 0.5 to 2 */
  pace: 1,
  /** A small picture beside the Agents and Measurement rows. */
  rowFigures: false,
};

/** The mono face's family as the page loaded it: next/font gives it a generated name. */
const monoFamily = () => {
  let v = '';
  try { v = window.getComputedStyle(document.documentElement).getPropertyValue('--font-geist-mono').trim(); } catch { v = ''; }
  return (v ? v + ', ' : '"Geist Mono", ') + 'ui-monospace, "SF Mono", Menlo, Consolas, monospace';
};

export class FieldController {
  /**
   * @param {{
   *   root: HTMLElement,
   *   field: HTMLCanvasElement | null,
   *   head: HTMLElement | null,
   *   onReveal: (state: ReadonlyArray<'in' | 'wait'>) => void,
   * }} options
   *   root: the page element carrying data-theme; it takes the pointer and click listeners.
   *   field: the canvas behind the hero. head: the headline, which nothing is drawn over.
   *   onReveal: called with each row's state ('in' or 'wait') when it changes.
   */
  constructor({ root, field, head, onReveal }) {
    this._root = root;
    this._canvas = field;
    this._head = head;
    this._onReveal = onReveal;
    this._rvState = null;
    this._engines = [];
    this._timers = [];
    this._dead = false;
    // Where the visitor's pointer is. ZOPA, World model and Adversary answer to it.
    this._ptr = { cx: 0, cy: 0, on: false };
    this._onPtr = (e) => { const p = this._ptr; p.cx = e.clientX; p.cy = e.clientY; p.on = true; };
    this._onPtrOut = () => { this._ptr.on = false; };
    // A click counts for the picture it lands on.
    this._onTap = (e) => {
      const t = e && e.target, list = this._engines || [];
      if (!e || (t && t.closest && t.closest('a, button'))) return;
      for (let i = 0; i < list.length; i++) {
        const r = list[i].cv.getBoundingClientRect();
        if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) list[i].taps++;
      }
    };
  }

  mount() {
    const r = this._root;
    r.addEventListener('pointermove', this._onPtr);
    r.addEventListener('pointerleave', this._onPtrOut);
    r.addEventListener('pointercancel', this._onPtrOut);
    r.addEventListener('click', this._onTap);
    this._start();
    // Belt and braces: start again in case the layout was not ready.
    this._timers.push(setTimeout(() => this._start(), 80), setTimeout(() => this._start(), 800));
  }

  unmount() {
    this._dead = true;
    this._timers.forEach(clearTimeout);
    this._timers = [];
    const r = this._root;
    r.removeEventListener('pointermove', this._onPtr);
    r.removeEventListener('pointerleave', this._onPtrOut);
    r.removeEventListener('pointercancel', this._onPtrOut);
    r.removeEventListener('click', this._onTap);
    this._stop();
    if (this._onScroll && typeof window !== 'undefined') { window.removeEventListener('scroll', this._onScroll); window.removeEventListener('resize', this._onScroll); }
    this._onScroll = null;
  }

  // A setting's value, else the value given here.
  _tweak(name, hard) {
    const v = FIELD_SETTINGS[name];
    return v !== undefined && v !== null && v !== '' ? v : hard;
  }

  // A switch that has been turned off, however the value arrives.
  _off(v) { return v === false || v === 'false' || v === 0; }

  // Reveal on scroll. A row that is below the first screen when the page opens waits, unseen, and fades in
  // once (0.3 s, opacity only) when its top comes well into view; one scrolled past, or the last ones once the page
  // can scroll no further, show at once. The page marks the five rows with data-rv; the styles that fade them
  // are in globals.css.
  _armReveal() {
    if (this._onScroll || typeof window === 'undefined' || typeof document === 'undefined' || !document.querySelectorAll) return;
    if (document.querySelectorAll('[data-rv]').length !== 5) return;   // not drawn yet: tried again on the next start
    this._onScroll = () => this._reveal(false);
    window.addEventListener('scroll', this._onScroll, { passive: true });
    window.addEventListener('resize', this._onScroll, { passive: true });
    this._reveal(true);
  }

  _reveal(first) {
    const els = document.querySelectorAll('[data-rv]'), vh = window.innerHeight || 0, root = document.documentElement;
    const scrolls = root.scrollHeight > vh + 40, end = (window.scrollY || root.scrollTop || 0) + vh >= root.scrollHeight - 4;
    const on = !this._off(this._tweak('reveal', true)), cur = this._rvState || ['in', 'in', 'in', 'in', 'in'], next = cur.slice();
    for (let i = 0; i < els.length && i < 5; i++) {
      const r = els[i].getBoundingClientRect();
      if (!on || !scrolls || !vh) next[i] = 'in';
      else if (first) next[i] = r.top < vh && r.bottom > 0 ? 'in' : 'wait';
      else if (next[i] === 'wait' && (r.top < vh * 0.88 || r.bottom <= 0 || end)) next[i] = 'in';
    }
    if (next.join() !== cur.join()) { this._rvState = next; this._onReveal(next); }
  }

  // Starts a picture on every canvas that does not have one yet.
  _start() {
    if (this._dead || typeof window === 'undefined' || typeof document === 'undefined') return;
    this._armReveal();
    if (!this._canvas) this._canvas = document.querySelector('canvas[data-role="field"]');
    if (!this._head) this._head = document.querySelector('h1[data-role="headline"]');
    const all = [this._canvas];
    const found = document.querySelectorAll ? document.querySelectorAll('canvas[data-role="figure"]') : [];
    for (let i = 0; i < found.length; i++) all.push(found[i]);
    this._engines = (this._engines || []).filter((E) => E.on);
    for (let i = 0; i < all.length; i++) {
      const cv = all[i];
      let busy = !cv;
      for (let j = 0; j < this._engines.length && !busy; j++) busy = this._engines[j].cv === cv;
      if (busy) continue;
      // one picture failing to start must not keep the others from starting
      try { this._run(cv, (cv.getAttribute && cv.getAttribute('data-scene')) || ''); }
      catch (err) { this._halt(cv); if (window.console && console.error) console.error(err); }
    }
  }

  _kill(E) {
    E.on = false;
    if (E.raf && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(E.raf);
    E.raf = 0;
  }

  // Stops the picture on one canvas.
  _halt(cv) {
    const list = this._engines || [];
    for (let i = 0; i < list.length; i++) if (list[i].cv === cv) this._kill(list[i]);
    this._engines = list.filter((E) => E.on);
  }

  _stop() {
    const list = this._engines || [];
    for (let i = 0; i < list.length; i++) this._kill(list[i]);
    this._engines = [];
  }

  // The pictures. Each is a view of the same thing: two sides finding a point
  // they can both live with. A deal that closes pings green.
  //   Single    one negotiation drawn across the whole page
  //   Planning  the same, and the lower side looks ahead before each offer
  //   Tape      rows of negotiations scrolling left past a fixed "now" line
  //   Many      small negotiations scattered over the hero
  //   Tree      a search tree that grows, commits to a move and grows again
  //   Sperner   an endless dive through triangulations toward a fixed point
  //   Gaussian  a cloud of points that is the same bell from every side
  //   Learning  two learners' dynamics on a game that keeps changing
  //   Activations  a model reading negotiations: features firing, moves looked back at
  //   ZOPA      two balls of acceptable deals closing on each other, and the lens where they overlap
  //   World model  a belief collapsing, turn by turn, onto who is across the table
  //   Adversary a strategy sphere probed for weak spots, dented, and hardened
  // The hero's canvas shows the one picked in Tweaks, in the strip above the
  // headline. A figure beside a row shows the scene named on its canvas and
  // has the whole canvas to itself. The last three answer to the pointer.
  _run(cv, scene) {
    const ctx = cv.getContext ? cv.getContext('2d') : null;
    if (!ctx) return;
    const self = this, fig = !!scene, eng = { cv: cv, on: true, raf: 0, taps: 0 };
    this._engines.push(eng);
    const still = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    const MONO = monoFamily();
    let W = 0, H = 0, dpr = 1, deals = [], lanes = [], quiet = null, menu = [], mode = '', showPing = true, showRule = true;
    let tick = 0, lastSpawn = -9, lastNow = 0, lastDense = 1, dirty = true, origin = null, lastOpen = null;
    const head = [0, 0];

    const rnd = (a, b) => a + Math.random() * (b - a);
    const snap = (v) => Math.round(v) + 0.5;
    const same = (v) => v;
    const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
    const smooth = (a, b, v) => { const u = clamp01((v - a) / (b - a)); return u * u * (3 - 2 * u); };
    const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d);
    // Everything is drawn in two colours: ink for the picture, green for money. The ink is the page's
    // own text colour, read from the page, so the drawing always matches the theme that is showing.
    // Light marks on a dark page carry further than dark marks on a light one, so there the faint
    // ones are held back a little, and the green is a lighter one.
    let INK = '13,13,15', GRN = '15,123,70', night = false, inkSeen = '';
    const ink = (a) => 'rgba(' + INK + ',' + Math.min(1, night ? a * (0.74 + 0.26 * Math.min(1, a)) : a).toFixed(3) + ')';
    const green = (a) => 'rgba(' + GRN + ',' + Math.min(1, a).toFixed(3) + ')';
    const page = (cv.closest && cv.closest('[data-theme]')) || cv.parentElement;
    const paint = () => {
      let c = '';
      try { c = page && window.getComputedStyle ? String(window.getComputedStyle(page).color || '') : ''; } catch (e) { c = ''; }
      // a colour the page gives in a form this does not read: go by the theme that was asked for
      if (!/^rgba?\(/.test(c)) c = self._tweak('theme', 'Light') === 'Dark' ? 'rgb(237, 237, 234)' : 'rgb(13, 13, 15)';
      if (c === inkSeen) return false;
      inkSeen = c;
      const m = (c.match(/[\d.]+/g) || []).map(Number);
      if (m.length >= 3 && isFinite(m[0] + m[1] + m[2])) { INK = Math.round(m[0]) + ',' + Math.round(m[1]) + ',' + Math.round(m[2]); night = 0.299 * m[0] + 0.587 * m[1] + 0.114 * m[2] > 128; }
      else { INK = '13,13,15'; night = false; }
      GRN = night ? '71,209,143' : '15,123,70';
      return true;
    };
    const hits = (b, q) => !!q && !!b && b.x0 < q.x1 && b.x1 > q.x0 && b.y0 < q.y1 && b.y1 > q.y0;

    // The figure shown when a deal closes: the share of the opening gap that
    // the upper side gave up, on a deal of some size.
    const gain = (my, ya0, yb0) => {
      const share = (my - ya0) / Math.max(1, yb0 - ya0);
      const v = Math.max(rnd(14, 48), share * Math.exp(rnd(5.5, 8.55)));
      return '+$' + v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    };

    // The headline's real text box, in canvas pixels. Nothing is drawn over it.
    const readQuiet = () => {
      const h = self._head;
      if (fig || !h || !W || !document.createRange) return null;
      const c = cv.getBoundingClientRect();
      const range = document.createRange();
      range.selectNodeContents(h);
      const r = range.getBoundingClientRect();
      if (!c.width || !r.width) return null;
      const s = c.width / W, pad = 34;
      return { x0: (r.left - c.left) / s - pad, y0: (r.top - c.top) / s - pad, x1: (r.right - c.left) / s + pad, y1: (r.bottom - c.top) / s + pad };
    };
    // Where the words of the page's menu are, for a picture that runs up behind them.
    const readMenu = () => {
      const out = [], host = cv.parentElement;
      if (fig || !W || !host || !document.createRange) return out;
      const c = cv.getBoundingClientRect();
      if (!c.width) return out;
      const s = c.width / W, range = document.createRange();
      host.querySelectorAll('nav a').forEach((a) => {
        range.selectNodeContents(a);
        const r = range.getBoundingClientRect();
        if (r.width && r.bottom > c.top && r.top < c.bottom) out.push([(r.left - c.left) / s, (r.top - c.top) / s, (r.right - c.left) / s, (r.bottom - c.top) / s]);
      });
      return out;
    };
    const moved = (a, b) => {
      if (!a || !b) return !!a !== !!b;
      return Math.abs(a.x0 - b.x0) + Math.abs(a.x1 - b.x1) + Math.abs(a.y0 - b.y0) + Math.abs(a.y1 - b.y1) > 6;
    };
    const floor = () => (fig ? H : Math.min(H - 44, quiet ? quiet.y0 + 4 : H - 44));

    const lay = (P) => {
      const cum = [0];
      for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + Math.abs(P[i][0] - P[i - 1][0]) + Math.abs(P[i][1] - P[i - 1][1]));
      return { P: P, cum: cum, L: cum[cum.length - 1] };
    };

    // Alternating offers between an upper line (ya) and a lower line (yb).
    // Each offer concedes part of the remaining gap. If the deal closes, the
    // side whose turn it is accepts the other's standing offer at x1.
    const offers = (x0, x1, ya, yb, n, closes, lo, hi, fit) => {
      const A = [[x0, ya]], B = [[x0, yb]];
      let side = Math.random() < 0.5 ? 0 : 1;
      for (let i = 0; i < n - 1; i++) {
        const px = fit(x0 + (x1 - x0) * (0.05 + (0.88 * (i + rnd(0.2, 0.8))) / (n - 1)));
        const c = Math.min(yb - ya - 1, Math.max(1, Math.round((yb - ya) * rnd(lo, hi))));
        if (c > 0) {
          if (side === 0) { A.push([px, ya], [px, ya + c]); ya += c; }
          else { B.push([px, yb], [px, yb - c]); yb -= c; }
        }
        side = 1 - side;
      }
      let my = ya;
      if (!closes) { A.push([x1, ya]); B.push([x1, yb]); }
      else if (side === 0) { A.push([x1, ya], [x1, yb]); B.push([x1, yb]); my = yb; }
      else { B.push([x1, yb], [x1, ya]); A.push([x1, ya]); }
      return { A: lay(A), B: lay(B), my: my };
    };

    const makeMany = (now, warm) => {
      const pick = Math.random();
      const k = pick < 0.28 ? rnd(1.3, 1.8) : pick < 0.8 ? rnd(0.9, 1.2) : rnd(0.62, 0.78);
      const closes = Math.random() < 0.8;
      const tail = closes ? rnd(22, 54) * k : 0;
      const span = Math.max(70, Math.min(rnd(170, 300) * k * (W < 720 ? 0.7 : 1), W - 56 - tail));
      const g0 = rnd(18, 32) * k;
      const top = 108, bottom = H - 30;
      if (bottom - top < g0 + 8 || W - 48 - span - tail < 0) return null;
      let x = 0, y = 0, box = null;
      for (let i = 0; i < 40 && !box; i++) {
        x = rnd(24, W - 24 - span - tail);
        y = rnd(top + g0 / 2, bottom - g0 / 2);
        const b = { x0: x - 18, x1: x + span + tail + 18, y0: y - g0 / 2 - 16, y1: y + g0 / 2 + 16 };
        if (hits(b, quiet)) continue;
        let clash = false;
        for (let j = 0; j < deals.length && !clash; j++) clash = hits(b, deals[j].box);
        if (!clash) box = b;
      }
      if (!box) return null;
      const sx = snap(x), ex = snap(x + span), ya = snap(y - g0 / 2), yb = snap(y + g0 / 2);
      const o = offers(sx, ex, ya, yb, Math.floor(rnd(4, 8.99)), closes, 0.16, 0.36, snap);
      const dur = rnd(7, 13);
      const tailDur = closes ? rnd(0.9, 1.5) : 0.01;
      const hold = closes ? rnd(5, 10) : rnd(2, 4);
      let born = warm ? now - rnd(0, dur + tailDur + hold) : now + rnd(0.2, 1.4);
      if (still) born = now - (dur + tailDur + 2.2 + Math.random() * Math.max(0, hold - 2.6));
      return {
        box: box, A: o.A, B: o.B, closes: closes, mx: ex, my: o.my, tail: tail, k: k, ghost: false, fans: null,
        dur: dur, tailDur: tailDur, hold: hold, fade: rnd(2.4, 3.6), t0: born, kill: 0,
        label: closes && k > 0.85 ? gain(o.my, ya, yb) : '',
        a: k > 1.25 ? 0.34 : k > 0.85 ? 0.26 : 0.18,
        edge: smooth(92, 140, y) * (1 - smooth(H - 74, H - 26, y))
      };
    };

    const levelAt = (P, x) => {
      let y = P[0][1];
      for (let i = 1; i < P.length && P[i][0] <= x; i++) y = P[i][1];
      return y;
    };

    // Planning: before each of the lower side's offers, a few moves it could
    // make instead. They grow ahead of the line and fade once it has chosen.
    const fansFor = (S, other, reach) => {
      const P = S.P, out = [];
      for (let j = 1; j < P.length - 1; j++) {
        if (P[j + 1][0] !== P[j][0] || P[j][0] <= P[j - 1][0]) continue;
        const x = P[j][0], y = P[j][1], c = y - P[j + 1][1];
        const room = y - levelAt(other.P, x);
        const picks = [0, Math.round(c * rnd(0.35, 0.6)), Math.round(c * rnd(1.5, 2.3))];
        if (Math.random() < 0.55) picks.push(room);
        const cands = [];
        for (let k = 0; k < picks.length; k++) {
          const d = Math.min(picks[k], room);
          let skip = d < 0 || Math.abs(d - c) < 4;
          for (let q = 0; q < cands.length; q++) skip = skip || Math.abs(cands[q].d - d) < 4;
          if (skip) continue;
          const run = reach * rnd(0.42, 0.85);
          let twig = null;
          if (room - d > 8 && Math.random() < 0.7) {
            const up = y - d - Math.round(rnd(4, Math.min(14, room - d - 2)));
            twig = lay([[x + run, y - d], [x + run, up], [x + run + reach * rnd(0.12, 0.24), up]]);
          }
          cands.push({ d: d, path: lay([[x, y], [x, y - d], [x + run, y - d]]), twig: twig });
        }
        out.push({ at: S.cum[j], x: x, y: y, cands: cands, passed: -1 });
      }
      return out;
    };

    // One negotiation across the full width, kept above the headline. The two
    // offers enter from the left edge; a closed deal runs on off the right edge.
    const makeOne = (now, plan) => {
      const yTop = 118, yBot = floor(), R = yBot - yTop;
      if (R < 70 || W < 200) return null;
      const closes = Math.random() < 0.86;
      const x0 = -2.5, xe = snap(W + 2);
      const mx = closes ? snap(Math.min(W * rnd(0.6, 0.84), W - 112)) : xe;
      let ya = 0, yb = 0;
      for (let i = 0; i < 8; i++) {
        ya = snap(yTop + R * rnd(0, 0.26));
        yb = snap(yBot - R * rnd(0, 0.26));
        if (!lastOpen || (Math.abs(ya - lastOpen[0]) >= 14 && Math.abs(yb - lastOpen[1]) >= 14)) break;
      }
      lastOpen = [ya, yb];
      const o = offers(x0, mx, ya, yb, Math.floor(rnd(7, 11.99)), closes, 0.14, 0.34, snap);
      const speed = W / rnd(17, 23);
      const tail = closes ? xe - mx : 0;
      const reach = Math.max(70, Math.min(165, W * 0.11));
      return {
        box: null, A: o.A, B: o.B, closes: closes, mx: mx, my: o.my, tail: tail, ghost: true,
        k: 1.9 * Math.max(0.55, Math.min(1, W / 1100)),
        dur: (mx - x0) / speed, tailDur: closes ? tail / speed : 0.01, hold: 14, fade: 5, t0: now + 0.6, kill: 0,
        label: closes ? gain(o.my, ya, yb) : '', reach: reach, fans: plan ? fansFor(o.B, o.A, reach) : null,
        a: 0.38, edge: 1
      };
    };

    // Tape: one row. Its negotiations are laid out in time, not in pixels.
    const laneDeal = (lane, ts) => {
      const closes = Math.random() < 0.82;
      const dur = rnd(6.5, 12), g0 = rnd(14, lane.room);
      const ya = snap(lane.y - g0 / 2), yb = snap(lane.y + g0 / 2);
      const o = offers(ts, ts + dur, ya, yb, Math.floor(rnd(4, 7.99)), closes, 0.16, 0.36, same);
      return { ts: ts, te: ts + dur, tailDur: closes ? rnd(1.1, 2.2) : 0, closes: closes, A: o.A, B: o.B, my: o.my, k: 0.75, a: 0.3, label: closes ? gain(o.my, ya, yb) : '' };
    };

    const dot = (x, y, r) => { ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.fill(); };

    // Adds one stepped line to the current path, up to fraction p of its
    // length, and leaves the position of its moving end in `head`.
    const trace = (S, p) => {
      const P = S.P, cum = S.cum, s = p * S.L;
      let hx = P[0][0], hy = P[0][1];
      ctx.moveTo(hx, hy);
      for (let i = 1; i < P.length; i++) {
        if (cum[i] <= s) { hx = P[i][0]; hy = P[i][1]; ctx.lineTo(hx, hy); continue; }
        const seg = cum[i] - cum[i - 1], u = seg > 0 ? (s - cum[i - 1]) / seg : 0;
        hx = P[i - 1][0] + (P[i][0] - P[i - 1][0]) * u;
        hy = P[i - 1][1] + (P[i][1] - P[i - 1][1]) * u;
        ctx.lineTo(hx, hy);
        break;
      }
      head[0] = hx; head[1] = hy;
    };

    // The same for a line laid out in time: everything up to `now` is drawn,
    // ending at the fixed "now" position xn. Returns the level at that end.
    const traceT = (P, now, xn, v) => {
      let y = P[0][1];
      ctx.moveTo(xn - (now - P[0][0]) * v, y);
      for (let i = 1; i < P.length; i++) {
        if (P[i][0] > now) { ctx.lineTo(xn, y); return y; }
        y = P[i][1];
        ctx.lineTo(xn - (now - P[i][0]) * v, y);
      }
      return y;
    };

    // A closed deal: a ring that opens once, then the figure beside the dot.
    const ring = (x, y, since, vis, k) => {
      const u = since / 1.8;
      if (u < 0 || u >= 1) return;
      ctx.strokeStyle = showPing ? green(0.85 * (1 - u) * vis) : ink(0.5 * (1 - u) * vis);
      ctx.beginPath();
      ctx.arc(x, y, 2.5 + 15 * k * (1 - Math.pow(1 - u, 3)), 0, 6.2832);
      ctx.stroke();
    };
    const figure = (d, x, y, since, vis, size, r, left) => {
      if (!showPing || !d.label || since < 0 || since > 4.2) return;
      const la = vis * smooth(0, 0.3, since) * (1 - smooth(3, 4.2, since));
      if (la < 0.01) return;
      ctx.fillStyle = green(la);
      dot(x, y, r);
      ctx.font = size + 'px ' + MONO;
      ctx.textBaseline = 'alphabetic';
      const off = 8.5 + 15 * d.k;
      const flip = !!left || x + off + ctx.measureText(d.label).width > W - 8;
      ctx.textAlign = flip ? 'right' : 'left';
      ctx.fillText(d.label, flip ? x - off : x + off, y - 7 - 3 * (1 - Math.pow(1 - clamp01(since / 0.9), 3)));
    };

    const drawFans = (d, sB, bx, by, a, now) => {
      for (let i = 0; i < d.fans.length; i++) {
        const f = d.fans[i], dist = f.at - sB;
        if (dist > d.reach) break;
        let u = 1, fade = 1;
        if (dist > 0) u = 1 - dist / d.reach;
        else {
          if (f.passed < 0) f.passed = now;
          fade = 1 - clamp01((now - f.passed) / 0.9);
        }
        const fa = a * 0.7 * fade * smooth(0, 0.3, u);
        if (fa < 0.004) continue;
        const g = smooth(0.15, 0.95, u);
        ctx.strokeStyle = ink(fa);
        ctx.beginPath();
        if (dist > 0) { ctx.moveTo(bx, by); ctx.lineTo(f.x, f.y); }
        for (let k = 0; k < f.cands.length; k++) {
          trace(f.cands[k].path, g);
          if (f.cands[k].twig && g > 0.75) trace(f.cands[k].twig, (g - 0.75) / 0.25);
        }
        ctx.stroke();
      }
    };

    const draw = (d, now, power) => {
      const age = now - d.t0;
      if (age < 0) return;
      const p = clamp01(age / d.dur);
      const done = d.dur + d.tailDur, end = done + d.hold;
      let base = d.a * power * d.edge * smooth(0, 1.2, age) * (1 - smooth(end, end + d.fade, age));
      if (d.kill) base *= 1 - clamp01((now - d.kill) / 0.7);
      const a = d.ghost ? base * (1 - 0.8 * smooth(done + 0.4, done + 5, age)) : base;
      if (a < 0.004) return;
      ctx.lineWidth = 1;
      ctx.strokeStyle = ink(a);
      ctx.beginPath();
      trace(d.A, p);
      const ax = head[0], ay = head[1];
      trace(d.B, p);
      const bx = head[0], by = head[1];
      let tp = 0;
      if (d.closes && p >= 1) {
        tp = clamp01((age - d.dur) / d.tailDur);
        ctx.moveTo(d.mx, d.my);
        ctx.lineTo(d.mx + d.tail * tp, d.my);
      }
      ctx.stroke();
      if (d.fans) drawFans(d, p * d.B.L, bx, by, a, now);
      const r = d.ghost ? 1.7 : 1.3;
      ctx.fillStyle = ink(a * 3.2);
      if (p < 1) { dot(ax, ay, r); dot(bx, by, r); return; }
      if (!d.closes) return;
      dot(d.mx, d.my, r + 0.5);
      if (tp < 1) dot(d.mx + d.tail * tp, d.my, r);
      const loud = Math.min(1, base * 3.2);
      ring(d.mx, d.my, age - d.dur, loud, d.k);
      figure(d, d.mx, d.my, age - d.dur, loud, d.ghost ? 11 : 10, r + 0.5);
    };

    const drawLane = (d, now, xn, v, power) => {
      if (d.ts > now) return;
      const endT = d.te + d.tailDur;
      const base = d.a * power * smooth(W * 0.03, W * 0.4, Math.min(xn, xn - (now - endT) * v)) * smooth(0, 1, now - d.ts);
      if (base < 0.004) return;
      ctx.lineWidth = 1;
      ctx.strokeStyle = ink(base);
      ctx.beginPath();
      const ya = traceT(d.A.P, now, xn, v), yb = traceT(d.B.P, now, xn, v);
      const mx = xn - (now - d.te) * v;
      if (d.closes && now >= d.te) { ctx.moveTo(mx, d.my); ctx.lineTo(Math.min(xn, xn - (now - endT) * v), d.my); }
      ctx.stroke();
      const loud = Math.min(1, base * 3.2);
      ctx.fillStyle = ink(loud);
      if (now < d.te) { dot(xn, ya, 1.3); dot(xn, yb, 1.3); return; }
      if (!d.closes) return;
      dot(mx, d.my, 1.7);
      if (now < endT) dot(xn, d.my, 1.3);
      ring(mx, d.my, now - d.te, loud, d.k);
      figure(d, mx, d.my, now - d.te, loud, 10, 1.7);
    };

    // ---- shared by the variants below ----------------------------------------
    const TAU = 6.2832, S3 = 0.8660254;
    const clampTo = (v, a, b) => (v < a ? a : v > b ? b : v);
    const gaussian = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(TAU * Math.random());
    // Where these variants live: the strip of the hero above the headline, or all of a figure's canvas.
    const band = () => { const yTop = fig ? 4 : 114, yBot = floor(); return { yTop: yTop, yBot: yBot, Hb: yBot - yTop, yc: (yTop + yBot) / 2 }; };
    const rimOf = (b, y) => smooth(b.yTop - 6, b.yTop + 20, y) * (1 - smooth(b.yBot - 22, b.yBot + 4, y));
    // Softens the top and bottom of whatever has been drawn so far.
    const feather = (y0, y1, top, bottom) => {
      ctx.save();
      ctx.globalCompositeOperation = 'destination-out';
      if (top > 0) {
        const g = ctx.createLinearGradient(0, y0, 0, y0 + top);
        g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g; ctx.fillRect(0, y0 - 40, W, top + 40);
      }
      if (bottom > 0) {
        const g = ctx.createLinearGradient(0, y1 - bottom, 0, y1);
        g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,1)');
        ctx.fillStyle = g; ctx.fillRect(0, y1 - bottom, W, bottom + 40);
      }
      ctx.restore();
    };
    // Thins out whatever has been drawn so far above a line and lets it come back to full strength
    // below it: what runs up behind the page's menu stays in sight without competing with the menu.
    const veil = (y0, y1, keep) => {
      ctx.save();
      ctx.globalCompositeOperation = 'destination-out';
      const g = ctx.createLinearGradient(0, y0, 0, y1);
      for (let i = 0; i <= 6; i++) { const u = i / 6, sm = u * u * (3 - 2 * u); g.addColorStop(u, 'rgba(0,0,0,' + ((1 - keep) * (1 - sm)).toFixed(3) + ')'); }
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, y1);
      ctx.restore();
    };

    // ---- Tree: a search that never stops growing -------------------------------
    // Every branch splits at the same angle, so the tree is one shape repeated
    // at every size. Simulations run out from the current position; each adds a
    // twig where it leaves the known tree and lights the path it took. When the
    // search commits, the rest withers back to stubs, the position moves on and
    // the chosen branch opens out to become the whole tree. What is left behind
    // is the line actually played, with the roads not taken still on it.
    let tr = null;
    const twig = (parent, now) => ({
      p: parent, kids: [], n: 0, w: 0, q: clamp01((parent ? parent.q : 0.5) + rnd(-0.3, 0.3)), cap: Math.random() < 0.3 ? 3 : 2,
      slot: 0, dth: 0, lr: 0.8, born: now, hot: -9, fq: rnd(0.25, 0.7), ph: rnd(0, TAU), sw: 0, x: 0, y: 0, h: 0, l: 0, g: 1
    });
    const sway = (k, now) => k.sw * Math.sin(now * k.fq + k.ph);
    // Branches fan out less the deeper they sit, so a branch opens as it comes nearer the root.
    const turn = (k, d) => k.slot * tr.th * Math.pow(0.84, d) + k.dth;
    const layout = (node, x, y, h, l, now, d) => {
      node.x = x; node.y = y; node.h = h; node.l = l;
      for (let i = 0; i < node.kids.length; i++) {
        const k = node.kids[i], kh = h + turn(k, d) + sway(k, now), kl = l * k.lr;
        k.g = 1 - Math.pow(1 - clamp01((now - k.born) / 0.5), 3);
        layout(k, x + kl * k.g * Math.cos(kh), y + kl * k.g * Math.sin(kh), kh, kl, now, d + 1);
      }
    };
    // One simulation: down the tree by upper confidence bound, one new twig, value back up.
    const grow = (now) => {
      const T = tr, path = [T.focus];
      let node = T.focus, depth = 0;
      for (;;) {
        if (node.kids.length < node.cap && depth < 9 && node.l * 0.8 > 5) {
          const kid = twig(node, now), open = [], slots = node.cap === 3 ? [-1, 0, 1] : [-1, 1];
          for (let i = 0; i < slots.length; i++) {
            let used = false;
            for (let j = 0; j < node.kids.length; j++) used = used || node.kids[j].slot === slots[i];
            if (!used) open.push(slots[i]);
          }
          kid.slot = open[Math.floor(Math.random() * open.length)];
          kid.dth = rnd(-0.035, 0.035);
          kid.lr = kid.slot ? rnd(0.75, 0.83) : rnd(0.83, 0.9);
          kid.sw = 0.012 * (1 + 0.2 * depth);
          kid.h = node.h; kid.l = node.l * kid.lr; kid.x = node.x; kid.y = node.y;
          node.kids.push(kid); path.push(kid); node = kid;
          break;
        }
        if (!node.kids.length) break;
        let best = node.kids[0], top = -1e9;
        const ln = Math.log(node.n + 1);
        for (let i = 0; i < node.kids.length; i++) {
          const k = node.kids[i], s = k.w / (k.n + 0.001) + 0.6 * Math.sqrt(ln / (k.n + 0.001));
          if (s > top) { top = s; best = k; }
        }
        node = best; path.push(node); depth++;
      }
      const reward = clamp01(node.q + rnd(-0.2, 0.2));
      for (let i = 0; i < path.length; i++) { path[i].n++; path[i].w += reward; path[i].hot = now; }
      return node;
    };
    const weight = (k, N) => 0.075 + 0.33 * Math.sqrt(Math.min(1, k.n / N));
    // The branches not taken stay on the line as stubs.
    const freeze = (T, node, depth, N) => {
      for (let i = 0; i < node.kids.length; i++) {
        const k = node.kids[i];
        if (!depth && k === T.pick) continue;
        T.froz.push([node.x, node.y, k.x, k.y, weight(k, N) * 0.55]);
        if (!depth) freeze(T, k, 1, N);
      }
    };
    const seedTree = (now) => {
      const b = band();
      if (b.Hb < 50) { tr = null; return; }
      const L0 = clampTo(Math.min(W * (W < 720 ? 0.17 : 0.1), b.Hb * 0.4), 44, 150), ax = Math.round(W * (W < 720 ? 0.4 : 0.56));
      const root = twig(null, now - 9), th = rnd(0.4, 0.5);
      root.q = 0.5;
      tr = {
        b: b, L0: L0, ax: ax, th: th, root: root, focus: root, pick: null, phase: 'think', at: now, until: now + rnd(2.6, 4.2), acc: 0,
        rate: W < 720 ? 10 : 13, moves: 0, deal: Math.floor(rnd(2, 4.99)), pingAt: -99, label: '', sparks: [],
        Rw: [0, 0], cam0: [0, 0], h0: 0, l0: L0, stem: [], froz: []
      };
      // the line played before the page opened, with its stubs
      let x = 0, y = 0;
      const back = [];
      for (let i = 0; i < 14; i++) {
        const s = [-1, 0, 1][Math.floor(rnd(0, 3))], l = L0 * rnd(0.76, 0.88), h = s * th;
        x -= l * Math.cos(h); y -= l * Math.sin(h);
        back.push([x, y]);
        for (let o = -1; o <= 1; o++) {
          if (o === s || (o === 0 && Math.random() < 0.6)) continue;
          const l1 = L0 * rnd(0.72, 0.84), h1 = o * th, x1 = x + l1 * Math.cos(h1), y1 = y + l1 * Math.sin(h1), a1 = rnd(0.11, 0.2);
          tr.froz.push([x, y, x1, y1, a1]);
          for (let o2 = -1; o2 <= 1; o2 += 2) {
            if (Math.random() < 0.3) continue;
            const l2 = l1 * rnd(0.74, 0.84), h2 = h1 + o2 * th;
            tr.froz.push([x1, y1, x1 + l2 * Math.cos(h2), y1 + l2 * Math.sin(h2), a1 * rnd(0.5, 0.9)]);
          }
        }
      }
      tr.stem = back.reverse();
      layout(root, 0, 0, 0, L0, now, 0);
      for (let i = 0, pre = still ? 150 : 30; i < pre; i++) { grow(still ? now - 9 : now - rnd(0, 1.2)); layout(root, 0, 0, 0, L0, now, 0); }
    };
    const stepTree = (now, dt) => {
      const T = tr, el = now - T.at;
      T.acc += dt * T.rate;
      while (T.acc >= 1) {
        T.acc -= 1;
        const leaf = grow(now);
        if (Math.random() < 0.75) {
          const seg = [];
          for (let i = 0, n = Math.floor(rnd(3, 6.99)); i < n; i++) seg.push([rnd(-0.5, 0.5), rnd(0.2, 0.34)]);
          T.sparks.push({ node: leaf, seg: seg, t0: now });
        }
      }
      T.sparks = T.sparks.filter((s) => now - s.t0 < 1.3);
      if (T.phase === 'think') {
        if (now < T.until) return;
        let best = null;
        for (let i = 0; i < T.root.kids.length; i++) { const k = T.root.kids[i]; if (now - k.born > 0.6 && (!best || k.n > best.n)) best = k; }
        if (best) { T.pick = best; T.focus = best; T.phase = 'step'; T.at = now; }
      } else if (T.phase === 'step') {
        if (el < 0.75) return;
        const c = T.pick;
        freeze(T, T.root, 0, Math.max(1, T.focus.n));
        T.stem.push([T.Rw[0], T.Rw[1]]);
        if (T.stem.length > 40) T.stem.shift();
        T.cam0 = [T.Rw[0] - T.ax, T.Rw[1] - T.b.yc];
        T.h0 = c.h; T.l0 = c.l; T.Rw = [c.x, c.y];
        T.root = c; c.p = null; T.pick = null;
        T.phase = 'shift'; T.at = now;
        const left = T.cam0[0] - 60;
        T.froz = T.froz.filter((f) => f[0] > left || f[2] > left);
        if (++T.moves >= T.deal) { T.moves = 0; T.deal = Math.floor(rnd(3, 6.99)); T.pingAt = now; T.label = gain(rnd(0.25, 0.9), 0, 1); }
      } else if (el > 1.4) {
        T.phase = 'think'; T.at = now; T.until = now + rnd(2.6, 4.8);
      }
    };
    const drawTree = (now, power) => {
      const T = tr, b = T.b, el = now - T.at, c = T.pick;
      let rh = 0, rl = T.L0, cx = T.Rw[0] - T.ax, cy = T.Rw[1] - b.yc, deep = 0;
      if (T.phase === 'shift') {
        // the chosen branch turns level, opens out and grows to full size while the view follows the position
        const u = smooth(0, 1, el / 1.4);
        rh = T.h0 * (1 - u); rl = T.l0 * Math.pow(T.L0 / T.l0, u); deep = 1 - u;
        cx = T.cam0[0] + (cx - T.cam0[0]) * u; cy = T.cam0[1] + (cy - T.cam0[1]) * u;
      }
      layout(T.root, T.Rw[0], T.Rw[1], rh, rl, now, deep);
      const far = (x) => smooth(-0.02 * W, 0.4 * W, x);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, b.yTop - 8, W, b.Hb + 14);
      ctx.clip();
      ctx.lineWidth = 1;

      // stubs of the branches not taken
      for (let i = 0; i < T.froz.length; i++) {
        const f = T.froz[i], x0 = f[0] - cx, y0 = f[1] - cy, x1 = f[2] - cx, y1 = f[3] - cy;
        const a = f[4] * power * far((x0 + x1) / 2) * rimOf(b, (y0 + y1) / 2);
        if (a < 0.004) continue;
        ctx.strokeStyle = ink(a);
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
      }
      // the line played so far
      let hx = T.Rw[0] - cx, hy = T.Rw[1] - cy;
      for (let i = T.stem.length - 1; i >= 0; i--) {
        const nx = T.stem[i][0] - cx, ny = T.stem[i][1] - cy;
        if (hx < -40 && nx < -40) break;
        const a = 0.46 * power * (0.25 + 0.75 * far((hx + nx) / 2)) * rimOf(b, (hy + ny) / 2);
        ctx.strokeStyle = ink(a);
        ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(nx, ny); ctx.stroke();
        ctx.fillStyle = ink(a * 1.3); dot(nx, ny, 1.2);
        hx = nx; hy = ny;
      }

      const N = Math.max(1, T.focus.n), e = T.phase === 'step' ? smooth(0, 1, el / 0.75) : 0;
      const walk = (node, depth, lost) => {
        for (let i = 0; i < node.kids.length; i++) {
          const k = node.kids[i], gone = lost || (!depth && c && k !== c), v = gone ? (depth < 2 ? 1 - 0.45 * e : 1 - e) : 1;
          const a = Math.min(0.6, weight(k, N) + 0.22 * Math.exp((k.hot - now) * 2.6)) * v * power * rimOf(b, (node.y + k.y) / 2 - cy);
          if (a > 0.004) {
            ctx.strokeStyle = ink(a);
            ctx.beginPath(); ctx.moveTo(node.x - cx, node.y - cy); ctx.lineTo(k.x - cx, k.y - cy); ctx.stroke();
            if (!k.kids.length && k.g > 0.9) { ctx.fillStyle = ink(a * 1.5); dot(k.x - cx, k.y - cy, 1); }
          }
          if (v > 0.01) walk(k, depth + 1, gone);
        }
      };
      walk(T.root, 0, false);

      // a simulation running on past the twig it has just added
      for (let i = 0; i < T.sparks.length; i++) {
        const sk = T.sparks[i], nd = sk.node, age = now - sk.t0 - 0.4;
        if (age < 0) continue;
        let x = nd.x - cx, y = nd.y - cy, h = nd.h;
        for (let j = 0; j < sk.seg.length; j++) {
          h += sk.seg[j][0]; x += nd.l * sk.seg[j][1] * Math.cos(h); y += nd.l * sk.seg[j][1] * Math.sin(h);
          const a = 0.5 * power * clamp01(age / 0.05 - j) * (1 - clamp01((age - 0.06 * j) / 0.55)) * rimOf(b, y);
          if (a > 0.01) { ctx.fillStyle = ink(a); dot(x, y, 0.9); }
        }
      }

      // the position itself
      let px = T.Rw[0], py = T.Rw[1];
      if (c) { px += (c.x - px) * e; py += (c.y - py) * e; }
      ctx.fillStyle = ink(0.95 * power);
      dot(px - cx, py - cy, 2.3);
      ctx.restore();

      const since = now - T.pingAt, gx = T.Rw[0] - cx, gy = T.Rw[1] - cy;
      ring(gx, gy, since, Math.min(1, power), 1);
      if (showPing && T.label && since >= 0 && since < 4.2) {
        ctx.fillStyle = green(Math.min(1, power) * smooth(0, 0.3, since) * (1 - smooth(3, 4.2, since)));
        dot(gx, gy, 2.3);
        ctx.font = '11px ' + MONO;
        ctx.textBaseline = 'alphabetic';
        ctx.textAlign = 'right';
        ctx.fillText(T.label, gx - 10, T.h0 > 0.05 ? gy + 19 : gy - 10 - 3 * (1 - Math.pow(1 - clamp01(since / 0.9), 3)));
      }
    };

    // ---- Sperner: a dive toward a fixed point -----------------------------------
    // A triangle is cut into smaller ones and every corner given one of three
    // labels. A walk that enters through a door on one side and always leaves by
    // the next door has to end in a small triangle carrying all three. The view
    // falls into that triangle, which is cut up in turn, and so on without end.
    let dive = null;
    const sector = (I, x, y, a, b, c) => {
      const ux = x - I.px, uy = y - I.py, r = Math.sqrt(ux * ux + uy * uy);
      const ang = r < I.r1 ? I.turn * (1 - r / I.r1) : 0, cs = Math.cos(ang), sn = Math.sin(ang);
      const dC = (ux * sn + uy * cs) / S3, dB = ux * cs - uy * sn - 0.5 * dC, dA = -dB - dC;
      let best = 0, top = -1e9;
      if (a > 0) { top = dA; best = 0; }
      if (b > 0 && dB > top) { top = dB; best = 1; }
      if (c > 0 && dC > top) best = 2;
      return best;
    };
    const sperWalk = (I, n) => {
      const pos = (v) => [(v[1] + 0.5 * v[2]) / n, (S3 * v[2]) / n];
      const L = (v) => { const p = pos(v); return sector(I, p[0], p[1], v[0], v[1], v[2]); };
      const mid = (p, r) => { const a = pos(p), b = pos(r); return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; };
      for (let a = n; a >= 1; a--) {
        let e1 = [a, n - a, 0], e2 = [a - 1, n - a + 1, 0];
        if (L(e1) === L(e2)) continue;
        let v = [a - 1, n - a, 1];
        const pts = [mid(e1, e2)], tris = [];
        for (let step = 0; step < 6 * n * n; step++) {
          const p1 = pos(e1), p2 = pos(e2), p3 = pos(v), lv = L(v);
          tris.push([p1, p2, p3]);
          if (lv === 2) {
            pts.push([(p1[0] + p2[0] + p3[0]) / 3, (p1[1] + p2[1] + p3[1]) / 3]);
            return { pts: pts, tris: tris, found: [p1, p2, p3] };
          }
          const keep = L(e1) === lv ? e2 : e1, drop = keep === e1 ? e2 : e1;
          const nv = [keep[0] + v[0] - drop[0], keep[1] + v[1] - drop[1], keep[2] + v[2] - drop[2]];
          pts.push(mid(keep, v));
          if (nv[0] < 0 || nv[1] < 0 || nv[2] < 0) break;
          e1 = keep; e2 = v; v = nv;
        }
      }
      return null;
    };
    // One level of the dive: its own labelling and walk, and where it sits in the level above.
    const mkLevel = (rel) => {
      const n = [4, 5, 5, 6][Math.floor(rnd(0, 4))], pa = rnd(0.22, 0.56), pb = rnd(0.22, 0.78 - pa), pc = 1 - pa - pb;
      const I = { px: pb + 0.5 * pc, py: S3 * pc, r1: 0.85 * S3 * Math.min(pa, pb, pc), turn: (Math.random() < 0.5 ? -1 : 1) * TAU * rnd(0.4, 0.85) };
      let w = sperWalk(I, n);
      if (!w) { const t = [[1 / n, 0], [2 / n, 0], [1.5 / n, S3 / n]]; w = { pts: [[1.5 / n, 0], [1.5 / n, S3 / (3 * n)]], tris: [t], found: t }; }
      const f = w.found, perm = [0, 1, 2];
      for (let i = 2; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)), t = perm[i]; perm[i] = perm[j]; perm[j] = t; }
      return {
        n: n, rel: rel, pts: w.pts, tris: w.tris, found: [f[perm[0]], f[perm[1]], f[perm[2]]], startAt: -1, dur: clampTo(w.tris.length * 0.26, 1.1, 3.2), tag: null
      };
    };
    const mapTo = (C, p) => [C[0][0] + p[0] * (C[1][0] - C[0][0]) + (p[1] / S3) * (C[2][0] - (C[0][0] + C[1][0]) / 2), C[0][1] + p[0] * (C[1][1] - C[0][1]) + (p[1] / S3) * (C[2][1] - (C[0][1] + C[1][1]) / 2)];
    const sideOf = (C) => Math.sqrt((C[1][0] - C[0][0]) * (C[1][0] - C[0][0]) + (C[1][1] - C[0][1]) * (C[1][1] - C[0][1]));
    // Corners of every level on the page, adding levels until the innermost is smaller than a pixel.
    const chain = (V) => {
      V.C.length = 1;
      for (let i = 1; ; i++) {
        if (i >= V.lv.length) {
          if (sideOf(V.C[i - 1]) < 0.6 || i > 12) break;
          V.lv.push(mkLevel(V.lv[i - 1].found));
          if (!V.lv[i - 1].tag && Math.random() < 0.62) V.lv[i].tag = { label: gain(rnd(0.25, 0.9), 0, 1), k: 1 };
        }
        const P = V.C[i - 1], r = V.lv[i].rel;
        V.C.push([mapTo(P, r[0]), mapTo(P, r[1]), mapTo(P, r[2])]);
      }
    };
    const aim = (V, t) => [W * (0.5 + V.wx * Math.sin(t * 0.071 + V.p1) + 0.05 * Math.sin(t * 0.19 + V.p2)), V.b.yc + V.b.Hb * 0.13 * Math.sin(t * 0.11 + V.p3)];
    const shown = (V, i, now) => i === 0 || (V.lv[i - 1].startAt >= 0 && now >= V.lv[i - 1].startAt + V.lv[i - 1].dur);
    const stepDive = (now, dt) => {
      const V = dive, b = V.b;
      chain(V);
      let busy = false;
      for (let i = 0; i < V.lv.length && shown(V, i, now); i++) {
        const L = V.lv[i];
        if (L.startAt < 0 && sideOf(V.C[i]) >= V.trig) L.startAt = now;
        busy = busy || (L.startAt >= 0 && now < L.startAt + L.dur + 0.5);
      }
      // slow while a walk is running, quicker between walks
      V.rate += ((busy ? 0.693 / 4.6 : 0.693 / 2.3) - V.rate) * Math.min(1, dt / 0.6);
      const deep = V.C[V.C.length - 1], cx = (deep[0][0] + deep[1][0] + deep[2][0]) / 3, cy = (deep[0][1] + deep[1][1] + deep[2][1]) / 3;
      const g = aim(V, now), k = Math.exp(V.rate * dt), C0 = V.C[0];
      for (let j = 0; j < 3; j++) { C0[j] = [g[0] + k * (C0[j][0] - cx), g[1] + k * (C0[j][1] - cy)]; }
      chain(V);
      while (V.lv.length > 3 && sideOf(V.C[1]) > 3.2 * b.Hb) { V.C.shift(); V.lv.shift(); }
    };
    const seedDive = (now) => {
      const b = band();
      if (b.Hb < 50) { dive = null; return; }
      const full = b.Hb / S3, s = full * 0.55, up = Math.random() < 0.5 ? 1 : -1;
      dive = { b: b, full: full, trig: clampTo(full * 0.25, 46, 120), rate: 0.693 / 2.3, wx: W < 720 ? 0.1 : 0.24, p1: rnd(0, TAU), p2: rnd(0, TAU), p3: rnd(0, TAU), lv: [mkLevel(null)], C: [] };
      const g = aim(dive, now);
      dive.C = [[[g[0] - s / 2, g[1] + (up * s * S3) / 3], [g[0] + s / 2, g[1] + (up * s * S3) / 3], [g[0], g[1] - (up * 2 * s * S3) / 3]]];
      chain(dive);
      // start in mid-dive rather than at the first triangle
      let t = now - 11;
      for (let i = 0; i < 660; i++) { t += 1 / 60; stepDive(t, 1 / 60); }
      if (!still) return;
      // a still frame is taken just after a walk has ended
      for (let i = 0; i < 1500; i++) {
        t += 1 / 60; stepDive(t, 1 / 60);
        let hit = false;
        for (let j = 0; j < dive.lv.length && j < dive.C.length; j++) {
          const L = dive.lv[j], since = t - L.startAt - L.dur;
          hit = hit || (L.startAt >= 0 && since > 0.3 && since < 0.5 && sideOf(dive.C[j]) < 1.1 * dive.full);
        }
        if (hit) break;
      }
      for (let j = 0; j < dive.lv.length; j++) if (dive.lv[j].startAt >= 0) dive.lv[j].startAt += now - t;
    };
    // Every line of an endless triangular grid that crosses the band.
    const lattice = (vx, vy, sp, a, y0, y1) => {
      if (a < 0.004 || sp < 3) return;
      const hgt = sp * S3, o0 = (vy - y0) / 1.7320508, o1 = (vy - y1) / 1.7320508;
      ctx.strokeStyle = ink(a);
      ctx.beginPath();
      for (let y = vy + Math.ceil((y0 - vy) / hgt) * hgt; y <= y1; y += hgt) { ctx.moveTo(0, y); ctx.lineTo(W, y); }
      for (let j = Math.ceil((-Math.max(o0, o1) - vx) / sp), end = (W - Math.min(o0, o1) - vx) / sp; j <= end; j++) { ctx.moveTo(vx + j * sp + o0, y0); ctx.lineTo(vx + j * sp + o1, y1); }
      for (let j = Math.ceil((Math.min(o0, o1) - vx) / sp), end = (W + Math.max(o0, o1) - vx) / sp; j <= end; j++) { ctx.moveTo(vx + j * sp - o0, y0); ctx.lineTo(vx + j * sp - o1, y1); }
      ctx.stroke();
    };
    const drawDive = (now, power) => {
      const V = dive, b = V.b, y0 = b.yTop - 8, y1 = b.yBot + 2, tags = [];
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, y0, W, y1 - y0);
      ctx.clip();
      ctx.lineWidth = 1;
      for (let i = 0; i < V.lv.length && i < V.C.length && shown(V, i, now); i++) {
        const L = V.lv[i], C = V.C[i], side = sideOf(C), n = L.n, sp = side / n;
        if (side < 1.5) break;
        const gone = 1 - smooth(1.5 * b.Hb, 3 * b.Hb, sp), since = i ? now - V.lv[i - 1].startAt - V.lv[i - 1].dur : 9;
        const mx = (p) => C[0][0] + p[0] * (C[1][0] - C[0][0]) + (p[1] / S3) * (C[2][0] - (C[0][0] + C[1][0]) / 2);
        const my = (p) => C[0][1] + p[0] * (C[1][1] - C[0][1]) + (p[1] / S3) * (C[2][1] - (C[0][1] + C[1][1]) / 2);
        const tri = (T3) => { ctx.moveTo(mx(T3[0]), my(T3[0])); ctx.lineTo(mx(T3[1]), my(T3[1])); ctx.lineTo(mx(T3[2]), my(T3[2])); ctx.closePath(); };
        const whole = [[0, 0], [1, 0], [0.5, S3]];
        // this level's grid: everywhere once it is large, inside its own triangle before that
        const out = 0.06 * smooth(70, 200, sp) * gone * power, inn = 0.105 * smooth(3, 12, sp) * gone * power;
        lattice(C[0][0], C[0][1], sp, out, y0, y1);
        if (inn - out > 0.004) {
          ctx.strokeStyle = ink(inn - out);
          ctx.beginPath();
          for (let j = 1; j < n; j++) {
            const u = j / n;
            ctx.moveTo(mx([u * 0.5, u * S3]), my([u * 0.5, u * S3])); ctx.lineTo(mx([1 - u * 0.5, u * S3]), my([1 - u * 0.5, u * S3]));
            ctx.moveTo(mx([u, 0]), my([u, 0])); ctx.lineTo(mx([u * 0.5, u * S3]), my([u * 0.5, u * S3]));
            ctx.moveTo(mx([u, 0]), my([u, 0])); ctx.lineTo(mx([0.5 + u * 0.5, (1 - u) * S3]), my([0.5 + u * 0.5, (1 - u) * S3]));
          }
          ctx.stroke();
        }
        // its outline, darkest just after it has been found
        const edge = (0.3 * smooth(1.5, 6, side) * (1 - smooth(1.25 * V.full, 2.5 * V.full, side)) + 0.3 * (1 - smooth(0, 1.4, since))) * power;
        if (i && since < 2.6) {
          const lit = L.tag && showPing;
          ctx.fillStyle = lit ? green(0.8 * Math.min(1, power) * (1 - smooth(0.7, 2.6, since)) * (1 - smooth(30, 84, side))) : ink(0.16 * power * (1 - smooth(0, 1.1, since)));
          ctx.beginPath(); tri(whole); ctx.fill();
        }
        if (edge > 0.004) { ctx.strokeStyle = ink(edge); ctx.beginPath(); tri(whole); ctx.stroke(); }
        if (i && L.tag) tags.push([L.tag, mx([0.5, S3 / 3]), my([0.5, S3 / 3]), since, 1 - smooth(56, 120, side)]);
        if (L.startAt < 0) continue;
        // the walk
        const pr = clamp01((now - L.startAt) / L.dur), fade = 1 - smooth(70, 190, sp);
        if (fade < 0.01) continue;
        ctx.fillStyle = ink(0.055 * power * fade);
        ctx.beginPath();
        for (let j = 0, cnt = Math.min(L.tris.length, Math.floor(pr * L.tris.length + 0.001)); j < cnt; j++) tri(L.tris[j]);
        ctx.fill();
        const m = pr * (L.pts.length - 1), wh = Math.floor(m);
        let hx = mx(L.pts[0]), hy = my(L.pts[0]);
        ctx.strokeStyle = ink((pr < 1 ? 0.55 : 0.32) * power * fade);
        ctx.beginPath();
        ctx.moveTo(hx, hy);
        for (let j = 1; j <= wh; j++) { hx = mx(L.pts[j]); hy = my(L.pts[j]); ctx.lineTo(hx, hy); }
        if (wh < L.pts.length - 1) {
          const f = m - wh, p = L.pts[wh], r = L.pts[wh + 1];
          hx = mx(p) + (mx(r) - mx(p)) * f; hy = my(p) + (my(r) - my(p)) * f;
          ctx.lineTo(hx, hy);
        }
        ctx.stroke();
        if (pr < 1) { ctx.fillStyle = ink(0.9 * power); dot(hx, hy, 1.6); }
      }
      ctx.restore();
      feather(y0, y1, 24, 26);
      for (let i = 0; i < tags.length; i++) {
        const g = tags[i], vis = Math.min(1, power) * rimOf(b, g[2]) * g[4];
        ring(g[1], g[2], g[3], vis, 1);
        figure(g[0], g[1], g[2], g[3], vis, 11, 2);
      }
    };

    // ---- Gaussian: an isotropic cloud ---------------------------------------------
    // Several thousand points drawn from a Gaussian in five dimensions, turning
    // slowly in all of them. No point keeps its place and the shape never
    // changes: the rings mark one, two and three standard deviations, and a
    // line scanning down through it counts the same bell curve, taller or
    // shorter, out of whatever points it is passing. Now and then two points
    // settle a deal.
    let ball = null;
    const turnBall = (B, dt, jolt) => {
      const D = B.D, Q = B.Q;
      for (let p = 0; p < B.planes.length; p++) {
        const pl = B.planes[p];
        if (!jolt) pl.w += ((pl.mu - pl.w) / 18) * dt + pl.sd * Math.sqrt(dt / 9) * gaussian();
        const a = jolt ? rnd(0, TAU) : pl.w * dt, c = Math.cos(a), s = Math.sin(a), ri = pl.i * D, rj = pl.j * D;
        for (let k = 0; k < D; k++) { const u = Q[ri + k], v = Q[rj + k]; Q[ri + k] = c * u - s * v; Q[rj + k] = s * u + c * v; }
      }
    };
    const seen = (B, v, o) => {
      const D = B.D, Q = B.Q;
      let x = 0, y = 0;
      for (let k = 0; k < D; k++) { x += Q[k] * v[k]; y += Q[D + k] * v[k]; }
      o[0] = B.cx + B.sig * x; o[1] = B.cy - B.sig * y;
    };
    const along = (A, u, o) => { for (let k = 0; k < A.a.length; k++) o[k] = A.a[k] + (A.z[k] - A.a[k]) * u; };
    const stepped = (L, t) => {
      let v = L[0][1];
      for (let i = 1; i < L.length && t >= L[i][0]; i++) v = L[i - 1][1] + (L[i][1] - L[i - 1][1]) * smooth(0, 0.34, t - L[i][0]);
      return v;
    };
    // Two points of the cloud, conceding toward each other in turn along the line between them.
    const newPair = (B, now) => {
      const D = B.D, p = [0, 0], q = [0, 0], a = [], z = [];
      const ok = (o) => o[1] < B.b.yBot - 44 && o[1] > B.b.yTop + 10 && o[0] > 30 && o[0] < W - 30 && (o[0] - B.cx) * (o[0] - B.cx) + (o[1] - B.cy) * (o[1] - B.cy) < 5.3 * B.sig * B.sig;
      for (let tries = 0; tries < 40; tries++) {
        const i = Math.floor(Math.random() * B.n) * D, j = Math.floor(Math.random() * B.n) * D;
        for (let k = 0; k < D; k++) { a[k] = B.P[i + k]; z[k] = B.P[j + k]; }
        seen(B, a, p); seen(B, z, q);
        const d = Math.sqrt((p[0] - q[0]) * (p[0] - q[0]) + (p[1] - q[1]) * (p[1] - q[1]));
        if (!ok(p) || !ok(q) || d < 0.9 * B.sig || d > 2.3 * B.sig) continue;
        let clear = true;
        for (let m = 0; m < B.pairs.length && clear; m++) {
          const o = B.pairs[m], w = [], r = [0, 0];
          along(o, 0.5, w); seen(B, w, r);
          clear = (r[0] - (p[0] + q[0]) / 2) * (r[0] - (p[0] + q[0]) / 2) + (r[1] - (p[1] + q[1]) / 2) * (r[1] - (p[1] + q[1]) / 2) > 1.2 * B.sig * B.sig;
        }
        if (!clear) continue;
        const A = { a: a.slice(), z: z.slice(), t0: now, k: 1, closes: Math.random() < 0.9 }, up = [[0, 0]], down = [[0, 1]];
        let ua = 0, ub = 1, side = Math.random() < 0.5, t = 0.5;
        for (let s = 0, n = Math.floor(rnd(5, 8.99)); s < n - 1; s++) {
          t += rnd(0.4, 0.9);
          const c = (ub - ua) * rnd(0.16, 0.36);
          if (side) { ua += c; up.push([t, ua]); } else { ub -= c; down.push([t, ub]); }
          side = !side;
        }
        t += rnd(0.5, 0.9);
        A.um = side ? ub : ua;
        if (A.closes) { if (side) up.push([t, ub]); else down.push([t, ua]); }
        A.up = up; A.down = down; A.te = t + 0.34;
        A.end = A.te + (A.closes ? 3.6 : 1.3);
        A.label = A.closes ? gain(A.um, 0, 1) : '';
        return A;
      }
      return null;
    };
    const seedBall = (now, dense) => {
      const b = band(), phone = W < 720, D = 5;
      if (b.Hb < 50) { ball = null; return; }
      const R = Math.max(66, Math.min((b.Hb - 4) / 1.36, W * (phone ? 0.6 : 0.3))), sig = R / 3;
      const n = Math.round(clampTo(R * R * 0.13 * dense, 700, 11000));
      const P = new Float32Array(n * D), Q = new Float64Array(D * D), planes = [];
      for (let i = 0; i < n * D; i++) P[i] = gaussian();
      for (let k = 0; k < D; k++) Q[k * D + k] = 1;
      for (let i = 0; i < D; i++) for (let j = i + 1; j < D; j++) {
        planes.push({ i: i, j: j, w: 0, mu: i === 0 && j === 2 ? 0.075 : i === 0 && j === 1 ? 0.02 : 0, sd: j < 3 ? 0.03 : 0.075 });
      }
      ball = { b: b, D: D, R: R, sig: sig, cx: phone ? W / 2 : W * 0.61, cx0: phone ? W / 2 : W * 0.61, roam: phone ? W * 0.05 : W * 0.11, ph: rnd(0, TAU), cy: b.yBot - 0.36 * R, n: n, P: P, Q: Q, planes: planes, X: new Float32Array(n), Y: new Float32Array(n), K: new Uint8Array(n), pairs: [], next: now + 0.6, max: phone ? 1 : 2, bins: new Float32Array(44), sm: new Float32Array(44), cut: null, nextCut: now + 1.2 };
      turnBall(ball, 0, true);
      for (let p = 0; p < planes.length; p++) planes[p].w = planes[p].mu + planes[p].sd * gaussian();
      if (still) {
        ball.cut = { t0: now - 2, from: -0.9 * sig, v: 0, to: 9 * sig };
        for (let i = 0; i < ball.max; i++) { const A = newPair(ball, now); if (A) { A.t0 = now - A.te - 0.9; ball.pairs.push(A); } }
      }
    };
    const stepBall = (now, dt) => {
      const B = ball;
      B.cx = B.cx0 + B.roam * (0.75 * Math.sin(now * 0.043 + B.ph) + 0.25 * Math.sin(now * 0.117 + 2 * B.ph));
      turnBall(B, dt, false);
      B.pairs = B.pairs.filter((A) => now - A.t0 < A.end + 1.3);
      if (B.pairs.length < B.max && now >= B.next) {
        const A = newPair(B, now);
        if (A) B.pairs.push(A);
        B.next = now + rnd(1.2, 3);
      }
      if (B.cut && B.cut.from + B.cut.v * (now - B.cut.t0) > B.cut.to) { B.cut = null; B.nextCut = now + rnd(1, 2.6); }
      if (!B.cut && now >= B.nextCut) B.cut = { t0: now, from: -3 * B.sig + 1, v: B.sig * rnd(0.36, 0.5), to: B.b.yBot - 8 - B.cy };
    };
    const drawBall = (now, power) => {
      const B = ball, b = B.b, D = B.D, Q = B.Q, P = B.P, sig = B.sig, X = B.X, Y = B.Y, K = B.K;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, b.yTop - 10, W, b.Hb + 10);
      ctx.clip();
      for (let i = 0, o = 0; i < B.n; i++, o += D) {
        let x = 0, y = 0, z = 0;
        for (let k = 0; k < D; k++) { const v = P[o + k]; x += Q[k] * v; y += Q[D + k] * v; z += Q[2 * D + k] * v; }
        X[i] = B.cx + sig * x; Y[i] = B.cy - sig * y;
        K[i] = Y[i] > b.yBot || Y[i] < b.yTop - 10 ? 9 : z < -0.67 ? 0 : z < 0 ? 1 : z < 0.67 ? 2 : 3;
      }
      for (let pass = 0; pass < 4; pass++) {
        const sz = [0.9, 1.05, 1.25, 1.5][pass], hf = sz / 2;
        ctx.fillStyle = ink(power * [0.12, 0.18, 0.27, 0.42][pass]);
        for (let i = 0; i < B.n; i++) if (K[i] === pass) ctx.fillRect(X[i] - hf, Y[i] - hf, sz, sz);
      }
      // one, two and three standard deviations
      ctx.lineWidth = 1;
      for (let r = 1; r <= 3; r++) {
        ctx.strokeStyle = ink([0, 0.17, 0.13, 0.1][r] * power);
        ctx.beginPath(); ctx.arc(B.cx, B.cy, r * sig, 0, TAU); ctx.stroke();
      }

      // a line scanning down through the cloud, carrying the count of the points it is passing over
      if (B.cut) {
        const S = B.cut, d = S.from + S.v * (now - S.t0), yl = B.cy + d, reach = Math.sqrt(Math.max(0, 9 * sig * sig - d * d));
        const a = power * smooth(0, 0.9, now - S.t0) * smooth(0, 0.8 * sig, reach) * (1 - smooth(S.to - 0.45 * sig, S.to, d));
        if (a > 0.004) {
          const bins = B.bins, sm = B.sm, nb = bins.length, half = 3.2 * sig, bw = (2 * half) / nb, wd = 0.24 * sig;
          const one = sig / (B.n * ((2 * wd) / (sig * 2.5066)) * (bw / (sig * 2.5066)));
          bins.fill(0);
          for (let i = 0; i < B.n; i++) {
            const dy = Y[i] - yl;
            if (dy > wd || dy < -wd) continue;
            const k = Math.floor((X[i] - B.cx + half) / bw);
            if (k >= 0 && k < nb) bins[k]++;
          }
          for (let k = 0; k < nb; k++) sm[k] = (bins[Math.max(0, k - 2)] + 4 * bins[Math.max(0, k - 1)] + 6 * bins[k] + 4 * bins[Math.min(nb - 1, k + 1)] + bins[Math.min(nb - 1, k + 2)]) / 16;
          const trace = () => {
            ctx.beginPath();
            ctx.moveTo(B.cx - reach, yl);
            for (let k = 0; k < nb; k++) { const x = -half + (k + 0.5) * bw; if (x > -reach && x < reach) ctx.lineTo(B.cx + x, yl - one * sm[k]); }
            ctx.lineTo(B.cx + reach, yl);
          };
          ctx.fillStyle = ink(0.04 * a); trace(); ctx.fill();
          ctx.strokeStyle = ink(0.55 * a); trace(); ctx.stroke();
          ctx.strokeStyle = ink(0.32 * a);
          ctx.beginPath(); ctx.moveTo(B.cx - reach, yl); ctx.lineTo(B.cx + reach, yl); ctx.stroke();
        }
      }

      const w = [], p = [0, 0], q = [0, 0], tags = [];
      const part = (A, u0, u1, a) => {
        if (u1 - u0 < 0.002 || a < 0.004) return;
        ctx.strokeStyle = ink(a);
        along(A, u0, w); seen(B, w, p);
        along(A, u1, w); seen(B, w, q);
        ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); ctx.stroke();
      };
      for (let i = 0; i < B.pairs.length; i++) {
        const A = B.pairs[i], t = now - A.t0, env = power * smooth(0, 0.7, t) * (1 - smooth(A.end, A.end + 1.3, t));
        if (env < 0.004) continue;
        const ua = stepped(A.up, t), ub = stepped(A.down, t), met = A.closes && t >= A.te;
        part(A, 0, 1, 0.16 * env);
        part(A, 0, ua, 0.55 * env);
        part(A, ub, 1, 0.55 * env);
        ctx.fillStyle = ink(Math.min(1, 0.6 * env));
        seen(B, A.a, p); dot(p[0], p[1], 1.3);
        seen(B, A.z, p); dot(p[0], p[1], 1.3);
        ctx.fillStyle = ink(Math.min(1, 0.95 * env));
        if (!met) { along(A, ua, w); seen(B, w, p); dot(p[0], p[1], 1.9); along(A, ub, w); seen(B, w, p); dot(p[0], p[1], 1.9); continue; }
        along(A, A.um, w); seen(B, w, p);
        dot(p[0], p[1], 2.1);
        tags.push([A, p[0], p[1], t - A.te, Math.min(1, env) * smooth(b.yBot - 8, b.yBot - 34, p[1])]);
      }
      ctx.restore();
      feather(b.yTop - 10, b.yBot, 0, Math.min(46, b.Hb * 0.22));
      for (let i = 0; i < tags.length; i++) {
        const g = tags[i];
        money(g[0], g[1], g[2], g[3], g[4]);
      }
    };

    // ---- Learning: two learners on a game that keeps changing --------------------
    // One player walks downhill on a payoff, the other uphill. Each streak is a
    // pair of strategies learning against each other. They circle, spiral into
    // equilibria (filled dots), leave unstable ones (open) and slip past saddles
    // (crosses), and the game itself never stops shifting under them.
    let flow = null;
    const fieldAt = (F, x, y, t, o) => {
      let fx = 0, fy = 0;
      for (let i = 0; i < F.M.length; i++) {
        const m = F.M[i], c = m.a * Math.cos(m.kx * x + m.ky * y + m.ph + m.w * t);
        fx += c * m.kx; fy += c * m.ky;
      }
      o[0] = -fx; o[1] = fy;
    };
    const hessAt = (F, x, y, t, o) => {
      let xx = 0, xy = 0, yy = 0;
      for (let i = 0; i < F.M.length; i++) {
        const m = F.M[i], s = -m.a * Math.sin(m.kx * x + m.ky * y + m.ph + m.w * t);
        xx += s * m.kx * m.kx; xy += s * m.kx * m.ky; yy += s * m.ky * m.ky;
      }
      o[0] = xx; o[1] = xy; o[2] = yy;
    };
    const putLearner = (F, i) => {
      F.px[i] = rnd(-12, W + 12); F.py[i] = rnd(F.b.yTop - 4, F.b.yBot + 2);
      F.lx[i] = F.px[i]; F.ly[i] = F.py[i];
      F.age[i] = 0; F.life[i] = rnd(7, 16); F.dead[i] = 0; F.gone[i] = 0; F.st[i] = 0; F.cn[i] = 0;
    };
    // Where neither learner wants to move, and what kind of place it is.
    const equilibria = (F, t) => {
      const b = F.b, g = 46, nx = Math.ceil(W / g) + 2, ny = Math.ceil(b.Hb / g) + 2, out = [], v = [0, 0], h = [0, 0, 0];
      if (!F.gx || F.gx.length !== nx * ny) { F.gx = new Float32Array(nx * ny); F.gy = new Float32Array(nx * ny); }
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        fieldAt(F, (i - 0.5) * g, b.yTop + (j - 0.5) * g, t, v);
        F.gx[j * nx + i] = v[0]; F.gy[j * nx + i] = v[1];
      }
      for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
        const o = j * nx + i, a = F.gx[o] > 0, e = F.gy[o] > 0;
        if (a === F.gx[o + 1] > 0 && a === F.gx[o + nx] > 0 && a === F.gx[o + nx + 1] > 0) continue;
        if (e === F.gy[o + 1] > 0 && e === F.gy[o + nx] > 0 && e === F.gy[o + nx + 1] > 0) continue;
        let x = i * g, y = b.yTop + j * g, ok = false, det = 0;
        for (let it = 0; it < 7; it++) {
          fieldAt(F, x, y, t, v); hessAt(F, x, y, t, h);
          det = h[1] * h[1] - h[0] * h[2];
          if (Math.abs(det) < 1e-12) break;
          let dx = -(h[2] * v[0] + h[1] * v[1]) / det, dy = (h[1] * v[0] + h[0] * v[1]) / det;
          const m = Math.sqrt(dx * dx + dy * dy);
          if (m > g) { dx *= g / m; dy *= g / m; }
          x += dx; y += dy;
          if (m < 0.05) { ok = true; break; }
        }
        if (!ok || x < -8 || x > W + 8 || y < b.yTop + 8 || y > b.yBot - 10) continue;
        let dup = false;
        for (let q = 0; q < out.length; q++) dup = dup || (out[q].x - x) * (out[q].x - x) + (out[q].y - y) * (out[q].y - y) < 100;
        if (dup) continue;
        hessAt(F, x, y, t, h);
        out.push({ x: x, y: y, type: h[1] * h[1] - h[0] * h[2] < 0 ? 2 : h[2] - h[0] < 0 ? 0 : 1 });
      }
      return out;
    };
    const tendMarks = (F, now, dt) => {
      const Z = equilibria(F, now);
      for (let i = 0; i < F.marks.length; i++) F.marks[i].hit = false;
      for (let i = 0; i < Z.length; i++) {
        let best = null, near = 42 * 42;
        for (let j = 0; j < F.marks.length; j++) {
          const mk = F.marks[j], d = (mk.x - Z[i].x) * (mk.x - Z[i].x) + (mk.y - Z[i].y) * (mk.y - Z[i].y);
          if (!mk.hit && mk.type === Z[i].type && d < near) { near = d; best = mk; }
        }
        if (best) { best.x = Z[i].x; best.y = Z[i].y; best.hit = true; }
        else F.marks.push({ x: Z[i].x, y: Z[i].y, type: Z[i].type, a: still ? 1 : 0, hit: true, got: 0, need: Math.floor(rnd(8, 16)), pingAt: -99, label: '', k: 1 });
      }
      for (let i = 0; i < F.marks.length; i++) { const mk = F.marks[i]; mk.a = clamp01(mk.a + (mk.hit ? dt / 0.6 : -dt / 0.5)); }
      F.marks = F.marks.filter((mk) => mk.hit || mk.a > 0);
    };
    const moveLearners = (F, now, dt) => {
      const b = F.b, TL = F.TL, v = [0, 0];
      for (let i = 0; i < F.n; i++) {
        if (F.dead[i]) {
          F.gone[i] += (dt * TL) / 0.8;
          while (F.gone[i] >= 1 && F.cn[i] > 0) { F.gone[i] -= 1; F.st[i] = (F.st[i] + 1) % TL; F.cn[i]--; }
          if (!F.cn[i]) putLearner(F, i);
          continue;
        }
        let x = F.px[i], y = F.py[i];
        fieldAt(F, x, y, now, v);
        const m = Math.sqrt(v[0] * v[0] + v[1] * v[1]), k = (F.speed * dt) / (m + 0.28 * F.vref);
        x += v[0] * k; y += v[1] * k;
        F.px[i] = x; F.py[i] = y; F.age[i] += dt;
        const dx = x - F.lx[i], dy = y - F.ly[i];
        if (dx * dx + dy * dy > 5.5) {
          const o = i * TL;
          if (F.cn[i] < TL) { const j = (F.st[i] + F.cn[i]) % TL; F.tx[o + j] = x; F.ty[o + j] = y; F.cn[i]++; }
          else { F.tx[o + F.st[i]] = x; F.ty[o + F.st[i]] = y; F.st[i] = (F.st[i] + 1) % TL; }
          F.lx[i] = x; F.ly[i] = y;
        }
        let die = F.age[i] > F.life[i] || x < -26 || x > W + 26 || y < b.yTop - 16 || y > b.yBot + 12 || m < 0.03 * F.vref;
        for (let j = 0; j < F.marks.length && !die; j++) {
          const mk = F.marks[j];
          if (mk.type === 0 && (x - mk.x) * (x - mk.x) + (y - mk.y) * (y - mk.y) < 22) { die = true; mk.got++; }
        }
        if (die) { F.dead[i] = 1; F.gone[i] = 0; }
      }
    };
    const seedFlow = (now, dense) => {
      const b = band();
      if (b.Hb < 50) { flow = null; return; }
      const M = [], base = clampTo(W * 0.36, 250, 520);
      let pw = 0;
      for (let i = 0; i < 6; i++) {
        const th = 0.7854 + 1.5708 * Math.floor(rnd(0, 4)) + rnd(-0.55, 0.55), lam = base * rnd(0.7, 1.6), kx = (TAU / lam) * Math.cos(th), ky = (TAU / lam) * Math.sin(th), a = rnd(0.6, 1.2) * lam;
        M.push({ kx: kx, ky: ky, a: a, ph: rnd(0, TAU), w: rnd(0.03, 0.085) * (Math.random() < 0.5 ? -1 : 1) });
        pw += (a * a * (kx * kx + ky * ky)) / 2;
      }
      const n = Math.round(clampTo(((W * b.Hb) / 2100) * dense, 30, 520)), TL = 80;
      flow = {
        b: b, M: M, vref: Math.sqrt(pw), speed: W < 720 ? 22 : 30, n: n, TL: TL, marks: [], lastPing: -9,
        px: new Float32Array(n), py: new Float32Array(n), lx: new Float32Array(n), ly: new Float32Array(n), age: new Float32Array(n), life: new Float32Array(n),
        gone: new Float32Array(n), dead: new Uint8Array(n), st: new Uint16Array(n), cn: new Uint16Array(n), tx: new Float32Array(n * TL), ty: new Float32Array(n * TL)
      };
      for (let i = 0; i < n; i++) { putLearner(flow, i); flow.age[i] = rnd(0, flow.life[i] * 0.8); }
      tendMarks(flow, now, 1);
      for (let i = 0; i < (still ? 260 : 70); i++) moveLearners(flow, now, 1 / 60);
    };
    const stepFlow = (now, dt) => {
      const F = flow;
      tendMarks(F, now, dt);
      moveLearners(F, now, dt);
      for (let j = 0; j < F.marks.length; j++) {
        const mk = F.marks[j];
        if (mk.type === 0 && mk.got >= mk.need && now - F.lastPing > 3.2 && now - mk.pingAt > 8 && mk.a > 0.9) {
          mk.got = 0; mk.need = Math.floor(rnd(8, 18)); mk.pingAt = now; F.lastPing = now; mk.label = gain(rnd(0.25, 0.9), 0, 1);
        }
      }
    };
    const drawFlow = (now, power) => {
      const F = flow, b = F.b, TL = F.TL;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, b.yTop - 12, W, b.Hb + 16);
      ctx.clip();
      ctx.lineWidth = 1;
      for (let k = 0; k < 4; k++) {
        ctx.strokeStyle = ink(power * 0.31 * Math.pow((k + 1) / 4, 1.5));
        ctx.beginPath();
        for (let i = 0; i < F.n; i++) {
          const c = F.cn[i];
          if (c < 2) continue;
          const lo = Math.floor(((c - 1) * k) / 4), hi = Math.floor(((c - 1) * (k + 1)) / 4), o = i * TL, s0 = F.st[i];
          let j = (s0 + lo) % TL;
          ctx.moveTo(F.tx[o + j], F.ty[o + j]);
          for (let q = lo + 1; q <= hi; q++) { j = (s0 + q) % TL; ctx.lineTo(F.tx[o + j], F.ty[o + j]); }
          if (k === 3 && !F.dead[i]) ctx.lineTo(F.px[i], F.py[i]);
        }
        ctx.stroke();
      }
      ctx.fillStyle = ink(0.62 * power);
      ctx.beginPath();
      for (let i = 0; i < F.n; i++) if (!F.dead[i] && F.cn[i] > 1) { ctx.moveTo(F.px[i] + 1.05, F.py[i]); ctx.arc(F.px[i], F.py[i], 1.05, 0, TAU); }
      ctx.fill();
      ctx.restore();
      feather(b.yTop - 12, b.yBot + 4, 30, 30);
      for (let j = 0; j < F.marks.length; j++) {
        const mk = F.marks[j], a = mk.a * rimOf(b, mk.y) * Math.min(1, power);
        if (a < 0.01) continue;
        if (mk.type === 0) {
          ctx.fillStyle = ink(0.92 * a); dot(mk.x, mk.y, 2.1);
          ctx.strokeStyle = ink(0.26 * a); ctx.beginPath(); ctx.arc(mk.x, mk.y, 6, 0, TAU); ctx.stroke();
          ring(mk.x, mk.y, now - mk.pingAt, a, 1);
          figure(mk, mk.x, mk.y, now - mk.pingAt, a, 11, 2.1);
        } else if (mk.type === 1) {
          ctx.strokeStyle = ink(0.5 * a); ctx.beginPath(); ctx.arc(mk.x, mk.y, 2.6, 0, TAU); ctx.stroke();
        } else {
          ctx.strokeStyle = ink(0.42 * a);
          ctx.beginPath();
          ctx.moveTo(mk.x - 2.8, mk.y - 2.8); ctx.lineTo(mk.x + 2.8, mk.y + 2.8);
          ctx.moveTo(mk.x - 2.8, mk.y + 2.8); ctx.lineTo(mk.x + 2.8, mk.y - 2.8);
          ctx.stroke();
        }
      }
    };

    // ---- Activations: an agent reading negotiations, one move at a time ---------
    // Each column is a move, each row a feature inside the model, darker where
    // it fires. A new column fills from the bottom up, then arcs show which
    // earlier moves it looked back at. The last move of a negotiation looks
    // back at all of them.
    let acts = null;
    const actNext = (A, t) => {
      const R = A.rows, col = { t: t, gap: A.gap > 0, v: null, arcs: [], tag: null };
      if (col.gap) { A.gap--; return col; }
      if (A.left <= 0) { A.left = Math.floor(rnd(7, 15.99)); A.open = []; for (let r = 0; r < R; r++) A.s[r] *= 0.25; }
      A.left--;
      const last = A.left === 0, v = new Float32Array(R), n = A.open.length;
      for (let r = 0; r < R; r++) {
        const k = A.kind[r];
        A.s[r] = A.s[r] * k[0] + (Math.random() < k[1] ? rnd(0.45, 1) : 0);
        v[r] = clamp01(A.s[r] + rnd(0, 0.07));
      }
      if (!n) { v[A.c1] = rnd(0.8, 1); v[A.c2] = rnd(0.6, 0.9); }
      const deal = last && Math.random() < 0.86;
      if (deal) { for (let r = 0; r < R; r++) v[r] = Math.max(v[r], rnd(0.2, 0.65)); v[0] = 1; }
      col.v = v;
      if (n) {
        const want = deal ? Math.min(n, 7) : Math.min(n, 1 + Math.floor(rnd(0, 3))), used = [];
        for (let q = 0; q < want; q++) {
          const j = deal ? n - 1 - Math.floor((q * n) / want) : Math.random() < 0.45 ? n - 1 - Math.floor(rnd(0, Math.min(3, n))) : Math.random() < 0.4 ? 0 : Math.floor(rnd(0, n));
          if (used.indexOf(j) >= 0) continue;
          used.push(j);
          col.arcs.push({ to: A.open[j], w: deal ? rnd(0.5, 1) : rnd(0.2, 1) });
        }
      }
      A.open.push(col);
      if (deal) col.tag = { label: gain(rnd(0.25, 0.9), 0, 1), k: 1 };
      if (last) A.gap = Math.floor(rnd(2, 4.99));
      return col;
    };
    const seedActs = (now, dense) => {
      const b = band();
      if (b.Hb < 50) { acts = null; return; }
      const p = W < 720 ? 10 : 12, R = Math.round(clampTo((b.Hb * 0.3 * Math.sqrt(dense)) / p, 3, 10)), v = W < 720 ? 17 : 22;
      const kinds = [[0.3, 0.16], [0.55, 0.1], [0.86, 0.07], [0.93, 0.035], [0.1, 0.22]], kind = [];
      for (let r = 0; r < R; r++) kind.push(kinds[Math.floor(rnd(0, kinds.length))]);
      const y1 = Math.round(b.yBot - 26);
      acts = {
        b: b, p: p, rows: R, v: v, xn: Math.round(W * (W < 720 ? 0.84 : 0.78)), y1: y1, y0: y1 - R * p, kind: kind, s: new Float32Array(R),
        c1: Math.floor(rnd(1, R)), c2: Math.floor(rnd(1, R)), left: 0, gap: 0, open: [], cols: [], next: now - (W * 0.8 + 40) / v
      };
      stepActs(now);
    };
    const stepActs = (now) => {
      const A = acts;
      while (A.next <= now) { A.cols.push(actNext(A, A.next)); A.next += A.p / A.v; }
      A.cols = A.cols.filter((c) => A.xn - (now - c.t) * A.v > -A.p - 4);
    };
    const drawActs = (now, power) => {
      const A = acts, b = A.b, p = A.p, R = A.rows, top = b.yTop + 12, hmax = Math.max(20, A.y0 - 4 - top), tags = [];
      const X = (c) => A.xn - (now - c.t) * A.v;
      const far = (x) => smooth(-0.02 * W, 0.3 * W, x);
      for (let i = 0; i < A.cols.length; i++) {
        const c = A.cols[i];
        if (c.gap) continue;
        const x = X(c), age = now - c.t, f = far(x + p / 2) * power;
        for (let r = 0; r < R; r++) {
          const on = still ? 1 : clamp01((age - r * 0.035) / 0.14);
          if (on <= 0) break;
          const a = (0.04 + 0.5 * Math.pow(c.v[r], 1.5)) * on * f;
          if (a < 0.006) continue;
          ctx.fillStyle = c.tag && !r && showPing ? green(Math.min(1, 1.5 * a)) : ink(a);
          ctx.fillRect(x + 1, A.y1 - (r + 1) * p + 1, p - 2, p - 2);
        }
        if (c.tag) tags.push([c.tag, x + p / 2, A.y1 - p / 2, age - 0.5, Math.min(1, f)]);
      }
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, b.yTop - 6, W, A.y0 - b.yTop + 6);
      ctx.clip();
      ctx.lineWidth = 1;
      for (let i = 0; i < A.cols.length; i++) {
        const c = A.cols[i], age = now - c.t, g = still ? 1 : smooth(0, 0.5, age - 0.3);
        if (c.gap || !c.arcs.length || g <= 0) continue;
        const x1 = X(c) + p / 2, keep = 0.4 + 0.6 * (1 - smooth(0.8, 5, age));
        for (let q = 0; q < c.arcs.length; q++) {
          const k = c.arcs[q], x0 = X(k.to) + p / 2, span = x1 - x0, a = (0.09 + 0.36 * k.w) * keep * far(x0) * power;
          if (a < 0.004) continue;
          ctx.strokeStyle = ink(a);
          ctx.beginPath();
          ctx.ellipse((x0 + x1) / 2, A.y0 - 3, span / 2, hmax * (1 - Math.exp(-span / (1.15 * hmax))), 0, 0, -g * 3.14159, true);
          ctx.stroke();
        }
      }
      ctx.restore();
      feather(b.yTop - 6, b.yBot, 26, 0);
      for (let i = 0; i < tags.length; i++) {
        const g = tags[i];
        ring(g[1], g[2], g[3], g[4], 0.6);
        if (!showPing || g[3] < 0 || g[3] > 4.2) continue;
        ctx.fillStyle = green(g[4] * smooth(0, 0.3, g[3]) * (1 - smooth(3, 4.2, g[3])));
        ctx.font = '11px ' + MONO;
        ctx.textBaseline = 'alphabetic';
        ctx.textAlign = 'center';
        ctx.fillText(g[0].label, clampTo(g[1], 44, W - 44), A.y1 + 16);
      }
    };

    // ---- shared by the three sphere scenes ---------------------------------------
    // The visitor's pointer (set by the handlers on the page), page margins,
    // labels on leader lines, the readout line and the trace of a measurement.
    const ptr = self._ptr || { cx: 0, cy: 0, on: false };
    let ptrX = 0, ptrY = 0, ptrOn = false, stillNow = 0;
    const SMALL = '10px ' + MONO;
    // The page's text margins, in canvas pixels. A figure's canvas already sits inside them.
    const sides = () => { if (fig) return [1, W - 1]; const cw = Math.min(W, 1200), pad = clampTo(W * 0.04, 20, 48); return [(W - cw) / 2 + pad, (W + cw) / 2 - pad]; };
    const hover = (b) => ptrOn && ptrX > -8 && ptrX < W + 8 && ptrY > b.yTop - 24 && ptrY < b.yBot + 8;
    // The compact layout: one centred object, labels tucked into the corners, no trace.
    const phoneLike = () => fig || W < 720;
    const unit = (D) => {
      const v = [];
      let s = 0;
      for (let k = 0; k < D; k++) { v.push(gaussian()); s += v[k] * v[k]; }
      s = 1 / Math.sqrt(s);
      for (let k = 0; k < D; k++) v[k] *= s;
      return v;
    };
    // Clears a soft-edged patch so that text set over dots stays legible.
    const plate = (x0, y0, x1, y1, a) => {
      const k = 'rgba(0,0,0,' + clamp01(a === undefined ? 1 : a).toFixed(3) + ')';
      ctx.save();
      ctx.globalCompositeOperation = 'destination-out';
      ctx.shadowColor = k; ctx.shadowBlur = 7;
      ctx.fillStyle = k;
      ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
      ctx.restore();
    };
    // A label standing on a hairline shelf, tied to a point by a leader line.
    // how: 0 starts at lx, 1 ends at lx, 2 is centred on lx with the leader to its middle.
    // tone: how green it is, from 0 (or false) for ink to 1 (or true) for green.
    // sub: a second, quieter line under the shelf, saying what the thing is; sa: how much of it shows.
    const callout = (ax, ay, lx, ly, text, how, tone, a, sub, sa) => {
      if (a <= 0.03) return;
      ctx.font = SMALL;
      ctx.textBaseline = 'alphabetic';
      ctx.textAlign = 'left';
      const sv = sub ? clamp01(sa === undefined ? 1 : sa) : 0;
      const tw = ctx.measureText(text).width, sw = sv > 0.01 ? ctx.measureText(sub).width : 0, wd = tw + (Math.max(tw, sw) - tw) * sv, foot = 15 * sv;
      const x0 = how === 1 ? lx - wd : how === 2 ? lx - wd / 2 : lx, x1 = x0 + wd, y = snap(ly);
      const near = how === 2 ? lx : Math.abs(ax - x0) < Math.abs(ax - x1) ? x0 : x1, g = tone === true ? 1 : tone ? clamp01(+tone) : 0;
      const tx = how === 1 ? x1 - tw : how === 2 ? lx - tw / 2 : x0, sx = how === 1 ? x1 - sw : how === 2 ? lx - sw / 2 : x0;
      plate(x0 - 3, y - 12, x1 + 3, y + 1, a);
      if (sv > 0.01) plate(Math.min(x0, sx) - 3, y + 1, Math.max(x1, sx + sw) + 3, y + 16, a * sv);
      ctx.lineWidth = 1;
      for (let pass = 0; pass < 2; pass++) {
        const k = a * (pass ? g : 1 - g);
        if (k <= 0.004) continue;
        ctx.strokeStyle = pass ? green(0.62 * k) : ink(0.3 * k);
        ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(near, y + (how === 2 ? foot : 0)); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.stroke();
        ctx.fillStyle = pass ? green(0.95 * k) : ink(0.6 * k);
        dot(ax, ay, 1.6);
        ctx.fillStyle = pass ? green(k) : ink(0.66 * k);
        ctx.fillText(text, tx, y - 4.5);
        if (sv > 0.01) { ctx.fillStyle = pass ? green(0.8 * k * sv) : ink(0.5 * k * sv); ctx.fillText(sub, sx, y + 11.5); }
      }
    };
    // The line of figures at the lower right of the band.
    const readout = (b, label, value, status, a) => {
      const e = sides(), y = Math.round(b.yBot - 12);
      ctx.font = SMALL;
      ctx.textBaseline = 'alphabetic';
      ctx.textAlign = 'left';
      const tail = ' // ' + status, w0 = ctx.measureText(label + ' ').width, w1 = ctx.measureText(value).width, w2 = ctx.measureText(tail).width, x = e[1] - w0 - w1 - w2;
      plate(x - 6, y - 12, e[1] + 4, y + 4, a);
      ctx.fillStyle = ink(0.62 * a); ctx.fillText(label, x, y);
      ctx.fillStyle = ink(0.96 * a); ctx.fillText(value, x + w0, y);
      ctx.fillStyle = ink(0.62 * a); ctx.fillText(tail, x + w0 + w1, y);
    };
    // A deal: the ring, the green dot and the figure, on a cleared patch.
    const money = (tag, x, y, since, a, left) => {
      if (showPing && tag && tag.label && since >= 0 && since < 4.2) {
        ctx.font = '11px ' + MONO;
        const w = ctx.measureText(tag.label).width, flip = !!left || x + 23.5 + w > W - 8, la = smooth(0, 0.3, since) * (1 - smooth(3, 4.2, since));
        plate(flip ? x - 26 - w : x + 21, y - 19, flip ? x - 21 : x + 26 + w, y - 4, la * a);
      }
      ring(x, y, since, a, 1);
      figure(tag, x, y, since, a, 11, 2.3, left);
    };
    // Dots with depth: bucket 0 is the far side, 3 the near side, anything else is skipped.
    const paintDots = (n, X, Y, K, a, tones, sizes) => {
      for (let pass = 0; pass < 4; pass++) {
        const sz = sizes[pass], hf = sz / 2;
        ctx.fillStyle = ink(a * tones[pass]);
        for (let i = 0; i < n; i++) if (K[i] === pass) ctx.fillRect(X[i] - hf, Y[i] - hf, sz, sz);
      }
    };
    // A measurement kept as it changes, drawn as a strip running off to the left.
    const mkTrace = () => ({ t: [], v: [], last: -9 });
    const feed = (T, now, v) => {
      if (now - T.last < 0.06) return;
      T.last = now; T.t.push(now); T.v.push(v);
      if (T.t.length > 1100) { T.t.splice(0, 300); T.v.splice(0, 300); }
    };
    const drawTrace = (T, now, xn, y0, scale, a) => {
      const x0 = sides()[0], sp = 24;
      if (xn - x0 < 90 || a < 0.01) return;
      const fade = (k) => { const g = ctx.createLinearGradient(x0, 0, x0 + Math.min(220, (xn - x0) * 0.6), 0); g.addColorStop(0, ink(0)); g.addColorStop(1, ink(k * a)); return g; };
      ctx.lineWidth = 1;
      ctx.strokeStyle = fade(0.14);
      ctx.beginPath();
      ctx.moveTo(x0, snap(y0)); ctx.lineTo(xn, snap(y0));
      for (let s = Math.ceil((now - (xn - x0) / sp) / 5) * 5; s <= now; s += 5) { const x = xn - (now - s) * sp; ctx.moveTo(x, snap(y0)); ctx.lineTo(x, snap(y0) + 4); }
      ctx.stroke();
      ctx.strokeStyle = fade(0.5);
      ctx.beginPath();
      let hy = y0;
      for (let i = T.t.length - 1; i >= 0; i--) {
        const x = xn - (now - T.t[i]) * sp, y = y0 - T.v[i] * scale;
        if (i === T.t.length - 1) { hy = y; ctx.moveTo(xn, y); }
        ctx.lineTo(x, y);
        if (x < x0 - 2) break;
      }
      ctx.stroke();
      ctx.fillStyle = ink(0.9 * a);
      dot(xn, hy, 1.8);
    };
    // Camera: turn about the vertical axis, then tip toward the viewer. y is up.
    const cam = { c: 1, s: 0, cp: 1, sp: 0 };
    const aim3 = (yaw, pitch) => { cam.c = Math.cos(yaw); cam.s = Math.sin(yaw); cam.cp = Math.cos(pitch); cam.sp = Math.sin(pitch); };
    const see3 = (x, y, z, o) => {
      const x1 = x * cam.c + z * cam.s, z1 = z * cam.c - x * cam.s;
      o[0] = x1; o[1] = y * cam.cp - z1 * cam.sp; o[2] = y * cam.sp + z1 * cam.cp;
    };
    // The outline, as drawn, of a circle of radius r whose plane faces (nx, ny, nz) in camera space.
    const ring3 = (x, y, r, nx, ny, nz) => { ctx.ellipse(x, y, r, Math.max(0.01, r * Math.abs(nz)), Math.atan2(-nx, -ny), 0, TAU); };

    // ---- ZOPA: two sides, and the lens where they overlap ------------------------
    // Each ball is one side of a negotiation. Its centre is the deal that side
    // wants most, the ball around it is every deal it would still sign, and the
    // dots are such deals. The principal's agent holds the left; counterparties
    // come to it one after another. In each round one side gives ground, so the
    // balls move closer, and what that side then puts on the table shows as a
    // mark: a ring that fades while the other side would not sign it. Once the
    // balls overlap, the lens between them is every deal both would sign, and
    // the dots inside it are counted for the readout. From then on the two
    // bargain over where in the lens to settle: their offers close in on one
    // point from both ends, and the deal lands nearer the principal's centre by
    // as much as the other side gave way. The figure comes from the same split.
    // It runs on its own: nothing in it answers the pointer or a click, except
    // that the large pictures show their captions while the pointer is over them.
    // Inside the lens runs a rule of its own, which can be switched off: the
    // climb to the deal, described where it is drawn.
    // There are three pictures of this. Compact: two whole balls side by side,
    // each captioned with what it is. Large: the balls run off the band and turn
    // more slowly, and the captions show only while the pointer is over the
    // picture. Diagonal: as large, but the principal's ball stands at the lower
    // left and each counterparty comes down to it from the top right corner,
    // passing behind the page's menu on its way.
    let zo = null;
    // A ball of deals: three in five of them spread evenly over its surface, the rest inside.
    const zoBall = (n) => {
      const ns = Math.round(n * 0.6), P = new Float32Array(n * 3), gold = Math.PI * (3 - Math.sqrt(5)), j = 0.55 / Math.sqrt(ns);
      for (let i = 0; i < ns; i++) {
        const y = 1 - (2 * (i + 0.5)) / ns, r = Math.sqrt(1 - y * y);
        const px = r * Math.cos(gold * i) + j * gaussian(), py = y + j * gaussian(), pz = r * Math.sin(gold * i) + j * gaussian();
        const l = 1 / Math.sqrt(px * px + py * py + pz * pz);
        P[i * 3] = px * l; P[i * 3 + 1] = py * l; P[i * 3 + 2] = pz * l;
      }
      for (let i = ns; i < n; i++) {
        const u = unit(3), k = Math.cbrt(Math.random());
        P[i * 3] = u[0] * k; P[i * 3 + 1] = u[1] * k; P[i * 3 + 2] = u[2] * k;
      }
      return { n: n, ns: ns, P: P, X: new Float32Array(n), Y: new Float32Array(n), K: new Uint8Array(n), M: new Float64Array(9), k: [0, 1, 0], ang: rnd(0, TAU), w: 0.22 };
    };
    // Each ball turns about an axis of its own, near upright.
    const zoSpin = (Bl, w) => {
      const x = 0.42 * gaussian(), z = 0.42 * gaussian(), l = 1 / Math.sqrt(x * x + 1 + z * z);
      Bl.k = [x * l, l, z * l]; Bl.w = w; Bl.ang = rnd(0, TAU);
    };
    // The ball's own turn and then the camera's, as one matrix.
    const zoTurn = (Bl) => {
      const k = Bl.k, c = Math.cos(Bl.ang), s = Math.sin(Bl.ang), u = 1 - c, M = Bl.M;
      const r0 = u * k[0] * k[0] + c, r1 = u * k[0] * k[1] - s * k[2], r2 = u * k[0] * k[2] + s * k[1];
      const r3 = u * k[0] * k[1] + s * k[2], r4 = u * k[1] * k[1] + c, r5 = u * k[1] * k[2] - s * k[0];
      const r6 = u * k[0] * k[2] - s * k[1], r7 = u * k[1] * k[2] + s * k[0], r8 = u * k[2] * k[2] + c;
      const c3 = cam.s * cam.sp, c5 = -cam.c * cam.sp, c6 = -cam.s * cam.cp, c8 = cam.c * cam.cp;
      M[0] = cam.c * r0 + cam.s * r6; M[1] = cam.c * r1 + cam.s * r7; M[2] = cam.c * r2 + cam.s * r8;
      M[3] = c3 * r0 + cam.cp * r3 + c5 * r6; M[4] = c3 * r1 + cam.cp * r4 + c5 * r7; M[5] = c3 * r2 + cam.cp * r5 + c5 * r8;
      M[6] = c6 * r0 + cam.sp * r3 + c8 * r6; M[7] = c6 * r1 + cam.sp * r4 + c8 * r7; M[8] = c6 * r2 + cam.sp * r5 + c8 * r8;
    };
    // ---- the climb to the deal ------------------------------------------------------
    // Every point inside the lens is a deal both sides would sign, and it is worth something to each
    // of them: how far it lies inside that side's limit. Take the weighted product of the two gains,
    // ours to the power w and theirs to the power 1 - w. It is nothing on either face of the lens and
    // has one top, on the line between the centres: the asymmetric Nash bargaining solution. w is the
    // principal's bargaining power in this round, read off how much each side gave way on the way
    // in, and the top is where the deal will land. Three things are drawn from that product.
    // The fronts. Let every deal in the lens climb the product together. Deals that are equally good
    // at one moment stay equally good, so they form a front: a closed line round the top that closes
    // in on it, and a new one sets out from the edge of the lens as often as one arrives. The fronts
    // are drawn in the section through the two centres that faces the camera; every fourth is a main
    // one, drawn stronger, and the deals a main front is passing over stand out while it passes.
    // The offers. They follow Zeuthen's rule, in the form Harsanyi gave it: an offer is answered by
    // one that is worth more in that product. Here each answer is worth halfway between the offer on
    // the table and the top, or more, so the two sides close in on the top from either side of it.
    // The ring. It is the front through the offer on the table: every deal just as good as that
    // offer. The answer has to land inside it, and when it does the ring draws tighter round the top,
    // until the last offer closes it on the deal. A wave runs out from the ring each time.
    // The path. Offers are not all on the line between the centres: early ones leave value on the
    // table, which a deal off that line does (both sides would rather have the deal on the line
    // level with it). Each round the offers come in along two directions from the top, mirror images
    // of each other, one for each side, so that joined in order they zigzag across the top while they
    // close on it, the way gradient descent does across a narrow valley. The last offer is the top.
    // Each round also runs at its own speed: the fronts take longer to reach the top in a longer
    // negotiation, and longer or shorter again by chance.
    const ZM = 44, zoCos = new Float64Array(ZM + 1), zoSin = new Float64Array(ZM + 1);
    // the directions a front is measured along, from the top: closer together towards the tips of the lens, where it turns most
    for (let m = 0; m <= ZM; m++) { const x = m / ZM, th = Math.PI * x + 0.3 * Math.sin(TAU * x); zoCos[m] = Math.cos(th); zoSin[m] = Math.sin(th); }
    const zoRay = new Float64Array(ZM + 1), zoAt = new Float64Array(ZM + 1), zoX = new Float64Array(2 * ZM), zoY = new Float64Array(2 * ZM);
    // K: how many fronts are on their way at once, by the size of the picture; always a multiple of four
    const zoFlow = (R) => ({ K: R >= 240 ? 12 : R >= 110 ? 8 : 4, w: 0.5, ph: 0, vis: 0, lev: 0, levTo: -1, ring: 0, rip: 9, ripK: 1 });
    // What an offer is worth: the product at a point of the line between the centres, f of the way
    // across the lens from the principal's end, as a share of the product at its top.
    const zoWorth = (w, f) => Math.pow((1 - f) / w, w) * Math.pow(f / (1 - w), 1 - w);
    // How far a front of that worth has come, from the edge of the lens (0) to the top (1); the fronts
    // are spaced so that they stand about evenly.
    const zoCome = (worth) => 1 - Math.sqrt(Math.max(0, 1 - worth));
    const zoClimb = (Z, dt) => {
      const F = Z.fl, D = Z.pb - Z.pa;
      const open = showRule && Z.seen > 0.5 && D < Z.R + Z.rB - 1.5 && D > Math.abs(Z.R - Z.rB) + 1;
      F.ph = (F.ph + dt / Z.flowT) % 1;   // the time a front takes from the edge to the top is the round's own
      F.vis += ((open ? 1 : 0) - F.vis) * (1 - Math.exp(-dt / 0.25));
      // the ring draws tighter; it shows from the first offer made inside the lens
      if (F.levTo < 0) { F.ring = 0; F.lev = 0; }
      else {
        F.lev = F.ring < 0.02 ? F.levTo : F.lev + (F.levTo - F.lev) * (1 - Math.exp(-dt / 0.14));
        F.ring = Math.min(1, F.ring + dt / 0.25);
      }
      F.rip += dt;
    };
    // Dice of its own, so the rule never changes how a round goes; seeded afresh each time the picture starts, so no
    // two visits begin alike.
    const zoSeed = () => {
      try { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0]; } catch (e) { return (Date.now() * 2654435761) >>> 0; }
    };
    let zr = zoSeed();
    const zrand = () => (zr = (Math.imul(zr, 1664525) + 1013904223) >>> 0) / 4294967296;
    // The point of the section where the product stands at share v of its top, in the direction th from the top
    // (th from the line between the centres, towards the counterparty; positive towards the section's normal).
    // Found by halving, as the fronts are. out: s along the line, r across it.
    const zoPoint = (Z, v, th, out) => {
      const R = Z.R, rB = Z.rB, pa = Z.pa, pb = Z.pb, w = Z.fl.w, lo = pb - rB, L = pa + R - lo, top = lo + (1 - w) * L;
      out[0] = top; out[1] = 0;
      if (v >= 0.9999 || L < 1) return out;
      const c = Math.cos(th), sn = Math.sin(th), ta = top - pa, tb = top - pb, bA = ta * c, bB = tb * c;
      const level = w * Math.log(w * L) + (1 - w) * Math.log((1 - w) * L) + Math.log(Math.max(1e-9, v));
      let l0 = 0, l1 = Math.min(-bA + Math.sqrt(Math.max(0, bA * bA - ta * ta + R * R)), -bB + Math.sqrt(Math.max(0, bB * bB - tb * tb + rB * rB)));
      for (let it = 0; it < 16; it++) {
        const mid = (l0 + l1) / 2, s = top + mid * c, r = mid * sn;
        if (w * Math.log(Math.max(1e-9, R - Math.hypot(s - pa, r))) + (1 - w) * Math.log(Math.max(1e-9, rB - Math.hypot(s - pb, r))) > level) l0 = mid; else l1 = mid;
      }
      out[0] = top + ((l0 + l1) / 2) * c; out[1] = ((l0 + l1) / 2) * sn;
      return out;
    };
    // How far the fronts stand apart on the short side of the top, where they stand closest.
    const ZTE = 4.5;   // the time of the last move of a round, at its median over many rounds
    const zoGap = (F, L) => (Math.min(F.w, 1 - F.w) * L) / F.K;
    // ox, oy: where the line between the centres starts on screen; ux, uy: that line as the camera sees it
    const zoFronts = (Z, ox, oy, ux, uy, a0) => {
      const F = Z.fl, a = a0 * F.vis, R = Z.R, rB = Z.rB, pa = Z.pa, pb = Z.pb, D = pb - pa;
      if (a < 0.02 || !(D < R + rB - 1.5 && D > Math.abs(R - rB) + 1)) return;
      const lo = pb - rB, hi = pa + R, L = hi - lo;
      if (L < 5) return;
      const us = Math.hypot(ux, uy) || 1, nx = uy / us, ny = -ux / us, K = F.K, n = 2 * ZM;
      const w = F.w, top = lo + (1 - w) * L, ta = top - pa, tb = top - pb;
      const best = w * Math.log(w * L) + (1 - w) * Math.log((1 - w) * L);   // the logarithm of the product at its top
      // how far the lens reaches from the top, each way
      for (let m = 0; m <= ZM; m++) {
        const bA = ta * zoCos[m], bB = tb * zoCos[m];
        zoRay[m] = Math.min(-bA + Math.sqrt(bA * bA - ta * ta + R * R), -bB + Math.sqrt(bB * bB - tb * tb + rB * rB));
      }
      // The front that has come u of the way: where the product stands at that share of its top, found
      // along each direction by halving; then one half of it and its mirror image, as a closed smooth line.
      const front = (u, style) => {
        const level = best + Math.log(1 - (1 - u) * (1 - u));
        for (let m = 0; m <= ZM; m++) {
          let l0 = 0, l1 = zoRay[m];
          for (let it = 0; it < 12; it++) {
            const mid = (l0 + l1) / 2, s = top + mid * zoCos[m], r = mid * zoSin[m];
            if (w * Math.log(Math.max(1e-9, R - Math.hypot(s - pa, r))) + (1 - w) * Math.log(Math.max(1e-9, rB - Math.hypot(s - pb, r))) > level) l0 = mid; else l1 = mid;
          }
          zoAt[m] = (l0 + l1) / 2;
        }
        for (let m = 0; m < n; m++) {
          const q = m <= ZM ? m : n - m, s = top + zoAt[q] * zoCos[q], r = (m <= ZM ? 1 : -1) * zoAt[q] * zoSin[q];
          zoX[m] = ox + s * ux + r * nx; zoY[m] = oy + s * uy + r * ny;
        }
        ctx.beginPath();
        ctx.moveTo((zoX[n - 1] + zoX[0]) / 2, (zoY[n - 1] + zoY[0]) / 2);
        for (let m = 0; m < n; m++) { const m1 = (m + 1) % n; ctx.quadraticCurveTo(zoX[m], zoY[m], (zoX[m] + zoX[m1]) / 2, (zoY[m] + zoY[m1]) / 2); }
        ctx.strokeStyle = style; ctx.stroke();
      };
      // Where the fronts would stand closer than one line can be told from the next, every second one
      // is left out, and then every second one again: the map grows finer as the lens grows deeper.
      const gap = zoGap(F, L), ring = F.levTo < 0 ? 0 : zoCome(F.lev);
      const crest = (F.levTo < 0 ? 1 : zoCome(F.levTo)) * (1 - F.rip / 0.6), wave = 1.4 * F.ripK * (1 - smooth(0.3, 0.66, F.rip));
      ctx.save();
      ctx.lineWidth = 1; ctx.lineJoin = 'round';
      for (let k = 0; k < K; k++) {
        const u = (F.ph + k / K) % 1, rank = k % 4 === 0 ? 4 : k % 2 === 0 ? 2 : 1;
        let al = 0.34 * (rank === 4 ? 1.5 : 1) * smooth(2.2, 5, gap * rank) * smooth(0, 0.1, u) * (1 - smooth(0.84, 1, u));
        if (wave > 0.01) { const q = (u - crest) / 0.11; al *= 1 + wave * Math.exp(-q * q); }
        al = Math.min(0.95, al) * a;
        if (al >= 0.012) front(u, green(al));
      }
      // the ring, in the colour of the offer it goes through; it fades as it closes on the top
      const al = 0.62 * F.ring * (1 - smooth(0.9, 0.985, ring)) * smooth(2, 6, 4 * gap) * a;
      if (al >= 0.012) front(ring, ink(al));
      ctx.restore();
    };
    // What each side puts on the table once the balls overlap, across the lens from the principal's
    // end (0) to the counterparty's (1). The last offer of a round that closes is the deal itself.
    // With the climb shown the offers follow its rule; without it each side halves its way to the deal.
    const zoOffers = (Z) => {
      const fs = Z.fs, sum = Z.R + Z.rB, w = 1 - fs, moves = Z.moves;
      let lev = -1;
      for (let i = 0, kA = 0, kB = 0; i < moves.length; i++) {
        const m = moves[i];
        m.f = -1; m.v = -1;
        if (m.d >= sum - 2) continue;
        // where it stands off the line: its side's direction from the top, wobbled a little
        const phi = Z.phi + 0.14 * m.jit;
        m.th = Z.sig * (m.side ? Math.PI - phi : phi);
        if (Z.closes && i === moves.length - 1) { m.f = fs; m.v = 1; }
        else if (!showRule) m.f = m.side ? fs - (fs - 0.07) * Math.pow(0.5, kA++) : fs + (0.93 - fs) * Math.pow(0.5, kB++);
        else if (lev < 0) { m.f = m.side ? 0.07 : 0.93; lev = zoWorth(w, m.f); m.v = lev; }   // the first offer: nearly all of it for the side that makes it
        else {
          lev += 0.5 * (1 - lev);
          // the deal of that worth on the side of the top of whoever is answering
          let l0 = m.side ? 0.001 : fs, l1 = m.side ? fs : 0.999;
          for (let it = 0; it < 32; it++) { const mid = (l0 + l1) / 2; if ((zoWorth(w, mid) < lev) === m.side) l0 = mid; else l1 = mid; }
          // but no nearer its own end of the lens than a first offer stands, even where the rule would let it
          m.f = m.side ? Math.max(0.07, (l0 + l1) / 2) : Math.min(0.93, (l0 + l1) / 2);
          lev = Math.max(lev, zoWorth(w, m.f));
          m.v = lev;
        }
      }
      Z.fl.w = w;
      Z.ruled = showRule;
    };
    // The next counterparty, and the whole of its negotiation: who gives how much, when, and what each puts on the table.
    const zoNext = (Z, now) => {
      const R = Z.R, rB = R * (Z.big ? rnd(0.78, 0.93) : rnd(0.8, 1.04)), sum = R + rB, d0 = sum * rnd(1.12, 1.19);
      const closes = Math.random() < 0.86, up = [[0, 0]], down = [[0, 0]], moves = [];
      let d = d0, a = 0, c2 = 0, side = Math.random() < 0.4, t = 1.1;
      const give = (c) => {
        if (side) { a += c; up.push([t, a]); } else { c2 += c; down.push([t, c2]); }
        d -= c; moves.push({ t: t + 0.16, side: side, d: d, f: -1 });
        side = !side; t += rnd(0.42, 0.68);
      };
      // the principal's agent gives less each time than the other side does
      const part = (k, dist, shrink) => {
        const ws = [];
        let w = 0;
        for (let i = 0; i < k; i++) { ws.push(((i % 2 === 0) === side ? rnd(0.6, 1) : rnd(1.3, 1.9)) * Math.pow(shrink, i)); w += ws[i]; }
        for (let i = 0; i < k; i++) give((dist * ws[i]) / w);
      };
      if (closes) {
        // first to within reach of each other, then deeper in smaller and smaller steps
        const d1 = sum * rnd(0.955, 0.985);
        part(Math.floor(rnd(2, 3.99)), d0 - d1, 1);
        part(Math.floor(rnd(3, 5.99)), d - sum * rnd(0.6, 0.73), 0.74);
      } else {
        // or never within reach at all
        part(Math.floor(rnd(4, 5.99)), d - sum * rnd(1.03, 1.08), 0.7);
      }
      // Where the deal settles: across the lens from the principal's end (0) to the counterparty's (1).
      const share = c2 / Math.max(1e-6, a + c2), fs = clampTo(0.5 - (share - 0.5) * 0.95, 0.22, 0.62);
      Z.rB = rB; Z.d0 = d0; Z.up = up; Z.down = down; Z.moves = moves; Z.closes = closes; Z.share = share; Z.fs = fs;
      // the directions the offers come in from (in the large pictures always from the side of the lens that shows)
      const sg = zrand();
      Z.phi = 0.6 + 0.55 * zrand(); Z.sig = Z.big || sg < 0.5 ? 1 : -1;
      for (let i = 0; i < moves.length; i++) moves[i].jit = zrand() - 0.5;
      zoOffers(Z);
      Z.te = moves[moves.length - 1].t + 0.4; Z.end = Z.te + (closes ? 2.4 : 1.2); Z.t0 = now; Z.tauTo = rnd(-0.07, 0.07); Z.cf = -1; Z.fTo = -1; Z.dealt = false;
      // the round's speed: a front takes 6.5 s to reach the top in a negotiation of usual length, more in a longer one
      Z.flowT = clampTo(6.5 * Z.slow * (Z.te / ZTE) * Math.exp((zrand() - 0.5) * 0.7), 4.2, 11);
      if (Z.diag) {
        // The diagonal picture: the counterparty comes down from the top right, on a line that puts
        // its centre just under the top of the band at the point where it first stops.
        Z.tauTo = Math.asin(clampTo((Z.cy - (Z.b.yTop + 0.2 * R)) / d0, 0.26, 0.74)) + rnd(-0.025, 0.025);
        Z.tau = Z.tauTo;
      } else {
        // The line between the two cannot lean just any way: neither ball may rise past its ceiling and,
        // where the balls are whole, neither may drop past the bottom of the band, at any moment of the
        // round. The camera always lifts the far end of the line a little (by 0.016 to 0.071 of its
        // length), and that is counted in. The large balls stand right under their ceilings, so their
        // line mostly leans down; the compact ones keep the lean they drew unless it would not fit.
        const bd = Z.b, far = d0 + 0.8 * sum, near = Math.max(1, a);
        const hA = Z.cy - R - Z.topA, hB = Z.cy - rB - Z.topB;
        const rise = Math.min(hA / near, hB >= 0 ? hB / far : hB / (0.5 * sum));
        const drop = Z.dome ? 1 : Math.min((bd.yBot - 2 - Z.cy - rB) / far, (bd.yBot - 2 - Z.cy - R) / near);
        const hi = Math.min(0.07, (rise - 0.0707) / (rise < 0.0707 ? 0.969 : 0.989)), lo = Math.max(Z.big ? -0.1 : -0.07, (-drop - 0.0164) / 0.989);
        const lean = lo >= hi ? (Z.dome ? hi : (lo + hi) / 2) : Z.big ? rnd(lo, hi) : clampTo(Math.sin(Z.tauTo), lo, hi);
        Z.tauTo = Math.asin(clampTo(lean, -0.3, 0.3));
        Z.tau = Z.tauTo;   // nothing of the counterparty shows at this moment, so the line can turn at once
      }
      Z.tag = { label: closes ? gain(share, 0, 1) : '', k: 1 };
      zoSpin(Z.B, rnd(0.2, 0.42) * (Z.big ? 0.55 : 1) * (Math.random() < 0.5 ? -1 : 1));
    };
    const stepZopa = (now, dt) => {
      const Z = zo, b = Z.b;
      Z.A.ang += Z.A.w * dt; Z.B.ang += Z.B.w * dt;
      let t = (now - Z.t0) / Z.slow;   // the round's own time: the large picture takes each round more slowly
      if (Z.ruled !== showRule) zoOffers(Z);   // the climb was switched on or off: the offers of this round follow suit
      const hov = hover(b);
      Z.cap += ((Z.big && !hov ? 0 : 1) - Z.cap) * (1 - Math.exp(-dt / 0.2));   // the large picture explains itself only when asked
      if (t > Z.end + 0.95) { zoNext(Z, now); t = 0; }
      // along the line between them: where the principal's centre is, and the counterparty's
      const sum = Z.R + Z.rB, out = smooth(0, 0.95, t - Z.end), inn = smooth(0, 1.1, t);
      const pa = stepped(Z.up, t) * (1 - out);
      const pb = Z.d0 - stepped(Z.down, t) + sum * 0.8 * Math.max(out, 1 - inn);
      const k = Z.live ? 1 - Math.exp(-dt / 0.1) : 1;
      Z.pa += (pa - Z.pa) * k; Z.pb += (pb - Z.pb) * k; Z.live = true;
      Z.tau += (Z.tauTo - Z.tau) * (1 - Math.exp(-dt / 0.6));
      Z.seen = Math.min(smooth(0, 0.7, t), 1 - smooth(0.15, 0.9, t - Z.end));
      // the offer on the table: the latest one made inside the lens
      let f = -1;
      for (let i = 0; i < Z.moves.length && t >= Z.moves[i].t; i++) if (Z.moves[i].f >= 0) f = Z.moves[i].f;
      if (f >= 0 && Z.cf < 0) Z.cfAt = now;
      Z.cf = f < 0 ? -1 : Z.cf < 0 ? f : Z.cf + (f - Z.cf) * (1 - Math.exp(-dt / 0.11));
      // the ring goes through the offer on the table; a new offer sends a wave out from it, and the deal a stronger one
      if (f >= 0 && f !== Z.fTo) { Z.fl.rip = 0; Z.fl.ripK = 1; }
      Z.fTo = f;
      Z.fl.levTo = f < 0 ? -1 : Math.min(1, zoWorth(Z.fl.w, f));
      if (Z.closes && t >= Z.te && !Z.dealt) { Z.dealt = true; Z.fl.rip = 0; Z.fl.ripK = 1.6; }
      zoClimb(Z, dt);
    };
    // kind: 0 compact, 1 large, 2 diagonal
    const seedZopa = (now, dense, kind) => {
      const b = band(), big = !!kind && !fig, diag = kind === 2 && !fig;
      if (b.Hb < 50) { zo = null; return; }
      // Compact: two whole balls. Large: they run off the band, and where the band is shallower than
      // a ball, the ball stands at the top of the band and its lower part sinks out of sight behind
      // the headline.
      const R = big ? Math.max(60, Math.min(b.Hb * 0.84, W * (diag ? 0.31 : 0.4))) : Math.max(30, Math.min((b.Hb - (fig ? 76 : 44)) / 2, (W - 30) / 3.9, 170));
      const dome = big && 2 * R > b.Hb - 30, n = Math.round(clampTo(R * R * (big ? 0.058 : 0.07) * dense, 260, big ? 6000 : 2600));
      let x0 = big ? W / 2 - R : clampTo(W / 2 - R, 15 + R, Math.max(15 + R, W - 15 - 2.9 * R));
      // The ceilings: no ball rises past the top of the band. A dome stands as high as the names allow.
      // The names are written in a line along the top of the band, so the principal's ball keeps clear
      // of its own name (lower, where the ball runs off the left of the page and the name is above it),
      // and the counterparty's ball stays below that line altogether.
      let cy = b.yc - (fig ? 6 : 0), topB = b.yTop - 11;
      const top0 = b.yTop - 3;
      if (diag) {
        // The diagonal picture: the principal's ball stands at the lower left with its foot behind the
        // headline, and the pair is set so that the lens comes about the middle of the page.
        cy = Math.max(dome ? top0 + R : 0, b.yBot - 0.8 * R);
        const lean = clampTo((cy - (b.yTop + 0.2 * R)) / (2.14 * R), 0.26, 0.74);
        x0 = W / 2 - 0.85 * R * Math.sqrt(1 - lean * lean);
      }
      if (dome) {
        ctx.font = SMALL;
        const dx = sides()[0] + ctx.measureText('DEALS IT WOULD SIGN').width + 8 - x0;
        const edge = dx <= -R ? 1e9 : dx >= 0 ? top0 : top0 + R - Math.sqrt(R * R - dx * dx);   // the ball's outline under the end of the name
        const stand = top0 + R + clampTo(b.yTop + 23 - edge, 0, 26);
        cy = diag ? Math.max(cy, stand + 0.2 * R) : stand;   // on the diagonal the principal's ball climbs as it gives ground, and keeps room for that
        topB = b.yTop + 19;
      }
      zo = {
        b: b, R: R, big: big, diag: diag, dome: dome, slow: big ? 1.3 : 1, cap: big ? 0 : 1, cy: cy, topA: b.yTop - 11, topB: topB,
        x0: x0, A: zoBall(n), B: zoBall(n), fl: zoFlow(R), fTo: -1, dealt: false, pts: [], flowT: 6.5, phi: 0.9, sig: 1,
        pa: 0, pb: 0, live: false, tau: 0, tauTo: 0, seen: 0, cf: -1, cfAt: 0, lit: 0, p1: rnd(0, TAU), p2: rnd(0, TAU)
      };
      zoSpin(zo.A, big ? 0.13 : 0.24);
      zoNext(zo, now);
      if (!still) return;
      // a still frame shows a deal just closed
      let t = now;
      for (let i = 0; i < 4000; i++) {
        t += 1 / 30; stepZopa(t, 1 / 30);
        if (zo.closes && (t - zo.t0) / zo.slow > zo.te + 1 && (t - zo.t0) / zo.slow < zo.te + 1.4) break;
      }
      stillNow = t;
    };
    const drawZopa = (now, power) => {
      const Z = zo, b = Z.b, R = Z.R, rB = Z.rB, t = (now - Z.t0) / Z.slow, pw = Math.min(1, power), o = [0, 0, 0], sb = Z.seen;
      // the camera drifts a little; the line between the centres is drawn as the camera sees it
      aim3(0.2 + 0.09 * Math.sin(now * 0.21 + Z.p1), 0.2 + 0.05 * Math.sin(now * 0.17 + Z.p2));
      see3(Math.cos(Z.tau), Math.sin(Z.tau), 0, o);
      const ux = o[0], uy = -o[1], uz = o[2], us = Math.sqrt(ux * ux + uy * uy);
      const ax = Z.x0 + Z.pa * ux, bx = Z.x0 + Z.pb * ux;
      let ay = Z.cy + Z.pa * uy, by = Z.cy + Z.pb * uy;
      if (Z.big && !Z.diag) {
        // and a guard for the same: the whole picture is set lower before the top of a ball is cut off
        const lift = Math.max(0, Z.topA - (ay - R), (Z.topB - (by - rB)) * smooth(0, 0.3, sb));
        ay += lift; by += lift;
      }
      const D = Z.pb - Z.pa, dz = D * uz, d2 = D * us, phi = Math.atan2(uy, ux), lo = D - rB, hi = R;
      const over = sb > 0.5 && D < R + rB - 1.5 && D > Math.abs(R - rB) + 1;
      const done = Z.closes && t >= Z.te && t < Z.end + 0.6, since = t - Z.te, gone = 1 - smooth(Z.end - 0.25, Z.end + 0.3, t);
      const at = (p) => { o[0] = ax + (p / D) * (bx - ax); o[1] = ay + (p / D) * (by - ay); };   // a point on that line, p from the principal's centre
      zoTurn(Z.A); zoTurn(Z.B);
      ctx.save();
      ctx.beginPath();
      // the diagonal picture runs up to the top of the page; the others stop just above the band
      const yCut = Z.diag ? -4 : b.yTop - 17;
      ctx.rect(0, Z.diag ? 0 : b.yTop - 14, W, Z.diag ? b.yBot : b.Hb + 14);
      ctx.clip();
      ctx.lineWidth = 1;

      // each ball: its outline and three great circles, the near half of each drawn darker than the far half
      const wires = (Bl, x, y, r, a) => {
        const M = Bl.M;
        if (a < 0.01) return;
        ctx.strokeStyle = ink(0.3 * a); ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
        for (let i = 0; i < 3; i++) {
          const nx = M[i], ny = M[3 + i], nz = M[6 + i];
          if (nx * nx + ny * ny < 0.0004) continue;   // seen face on, it is the outline
          const rot = Math.atan2(-nx, -ny), ry = Math.max(0.01, r * Math.abs(nz)), f0 = nz > 0 ? Math.PI : 0;
          ctx.strokeStyle = ink(0.26 * a); ctx.beginPath(); ctx.ellipse(x, y, r, ry, rot, f0, f0 + Math.PI); ctx.stroke();
          ctx.strokeStyle = ink(0.075 * a); ctx.beginPath(); ctx.ellipse(x, y, r, ry, rot, f0 + Math.PI, f0 + TAU); ctx.stroke();
        }
      };
      wires(Z.B, bx, by, rB, 0.74 * power * sb);
      wires(Z.A, ax, ay, R, power);
      ctx.save();
      ctx.setLineDash([2, 4]);
      ctx.strokeStyle = ink(0.24 * power * sb);
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
      ctx.restore();

      // the deals; one that lies inside both balls is lit
      // With the climb shown, the largest size among the lit ones is kept for the deals a main front is
      // passing over, as the picture shows it: a deal's place on screen is read as a place in the section.
      const fl = Z.fl, fw = fl.w, fL = hi - lo, fK = fl.K / 4;
      const beads = showRule && over && fl.vis > 0.5 && 4 * zoGap(fl, fL) > 3.6;
      let lit = 0;
      const SZ = [0.9, 1.1, 1.35, 1.7, 2.1, 2.6, 1.6, 2.1, 2.7], AL = [0.1, 0.15, 0.22, 0.33, 0.48, 0.66, 0.5, 0.72, 0.95];
      const cloud = (Bl, x, y, z, r, ox, oy, oz, r2, a, mine) => {
        const M = Bl.M, P = Bl.P, X = Bl.X, Y = Bl.Y, K = Bl.K, q = r2 * r2;
        if (a < 0.01) return;
        for (let i = 0, j = 0; i < Bl.n; i++, j += 3) {
          const px = P[j], py = P[j + 1], pz = P[j + 2], w = M[6] * px + M[7] * py + M[8] * pz;
          const sx = x + r * (M[0] * px + M[1] * py + M[2] * pz), sy = y - r * (M[3] * px + M[4] * py + M[5] * pz), sz = z + r * w;
          X[i] = sx; Y[i] = sy;
          const k = w < -0.6 ? 0 : w < -0.2 ? 1 : w < 0.15 ? 2 : w < 0.45 ? 3 : w < 0.75 ? 4 : 5;
          if (over && (sx - ox) * (sx - ox) + (sy - oy) * (sy - oy) + (sz - oz) * (sz - oz) < q) {
            K[i] = 6 + (k >> 1);
            if (mine && i >= Bl.ns) lit++;
            if (showRule) {
              if (K[i] === 8) K[i] = 7;
              if (beads) {
                const dx = sx - ax, dy = sy - ay, p = (dx * ux + dy * uy) / (us * us), across = (dx * uy - dy * ux) / us;
                const gA = R - Math.hypot(p, across), gB = rB - Math.hypot(p - D, across);
                if (gA > 0.5 && gB > 0.5) {
                  // how far a front through this deal has come, and how near the nearest main front is to that
                  const u = 1 - Math.sqrt(Math.max(0, 1 - Math.exp(fw * Math.log(gA / (fw * fL)) + (1 - fw) * Math.log(gB / ((1 - fw) * fL)))));
                  const near = ((((u - fl.ph) % 1) + 1) % 1) * fK;
                  if (u > 0.07 && u < 0.92 && Math.abs(near - Math.round(near)) < 0.014 * fK) K[i] = 8;
                }
              }
            }
          } else K[i] = k;
          if (sy > b.yBot + 3 || sy < yCut || sx < -4 || sx > W + 4) K[i] = 99;   // counted, but out of sight
        }
        for (let k = 0; k < 9; k++) {
          const sz = SZ[k], hf = sz / 2;
          ctx.fillStyle = k > 5 ? green(AL[k] * Math.min(1, a * 1.3)) : ink(AL[k] * a);
          if (sz < 1.45) { for (let i = 0; i < Bl.n; i++) if (K[i] === k) ctx.fillRect(X[i] - hf, Y[i] - hf, sz, sz); continue; }
          ctx.beginPath();
          for (let i = 0; i < Bl.n; i++) if (K[i] === k) { ctx.moveTo(X[i] + hf, Y[i]); ctx.arc(X[i], Y[i], hf, 0, TAU); }
          ctx.fill();
        }
      };
      cloud(Z.B, bx, by, Z.pb * uz, rB, ax, ay, Z.pa * uz, R, 0.62 * power * sb, false);
      cloud(Z.A, ax, ay, Z.pa * uz, R, bx, by, Z.pb * uz, rB, power, true);
      Z.lit = lit / Math.max(1, Z.A.n - Z.A.ns);
      ctx.fillStyle = ink(0.5 * pw * sb); dot(bx, by, 2);
      ctx.fillStyle = ink(0.8 * pw); dot(ax, ay, 2);

      // the lens: the circle where the two surfaces meet, and the two faces as they are seen. Each face
      // ends on that circle, and round the two tips the outline of the lens is the circle itself.
      let tipX = 0, tipY = 0, px = 0, py = 0, tall = 0;
      if (over) {
        const a3 = (R * R - rB * rB + D * D) / (2 * D), h = Math.sqrt(Math.max(1, R * R - a3 * a3));
        tall = h;
        const rBe = Math.sqrt(Math.max(1, rB * rB - dz * dz)), Re = Math.sqrt(Math.max(1, R * R - dz * dz));
        const wa = Math.acos(clampTo((R * R - rBe * rBe + d2 * d2) / (2 * d2 * R), -1, 1)), wb = Math.acos(clampTo((rB * rB - Re * Re + d2 * d2) / (2 * d2 * rB), -1, 1));
        const flash = done ? smooth(0, 0.14, since) * (1 - smooth(0.14, 2.2, since)) : 0;   // the deal lights the lens, quickly but not in one frame
        at(a3);
        const ex = o[0], ey = o[1], rot = Math.atan2(-ux, uy), ry = Math.max(0.01, h * Math.abs(uz)), f0 = uz > 0 ? Math.PI : 0, cr = Math.cos(rot), sr = Math.sin(rot);
        const onRing = (x, y) => Math.atan2((-(x - ex) * sr + (y - ey) * cr) / ry, ((x - ex) * cr + (y - ey) * sr) / h);
        const back = (p, r) => { let d = r - p; while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU; return d < 0; };
        const a1 = phi - wa, a2 = phi + wa, b1 = phi + Math.PI - wb, b2 = phi + Math.PI + wb;
        const tA1 = onRing(ax + R * Math.cos(a1), ay + R * Math.sin(a1)), tA2 = onRing(ax + R * Math.cos(a2), ay + R * Math.sin(a2));
        const tB1 = onRing(bx + rB * Math.cos(b1), by + rB * Math.sin(b1)), tB2 = onRing(bx + rB * Math.cos(b2), by + rB * Math.sin(b2));
        ctx.beginPath();
        ctx.arc(ax, ay, R, a1, a2);
        ctx.ellipse(ex, ey, h, ry, rot, tA2, tB1, back(tA2, tB1));
        ctx.arc(bx, by, rB, b1, b2);
        ctx.ellipse(ex, ey, h, ry, rot, tB2, tA1, back(tB2, tA1));
        ctx.closePath();
        ctx.fillStyle = green((0.05 + 0.08 * flash) * pw); ctx.fill();
        ctx.strokeStyle = green((0.72 + 0.28 * flash) * pw); ctx.stroke();
        ctx.strokeStyle = green(0.62 * pw); ctx.beginPath(); ctx.ellipse(ex, ey, h, ry, rot, f0, f0 + Math.PI); ctx.stroke();
        ctx.strokeStyle = green(0.24 * pw); ctx.beginPath(); ctx.ellipse(ex, ey, h, ry, rot, f0 + Math.PI, f0 + TAU); ctx.stroke();
        tipX = ex + (h * uy) / us; tipY = ey - (h * ux) / us;
      }

      zoFronts(Z, ax - Z.pa * ux, ay - Z.pa * uy, ux, uy, pw);

      // With the rule shown, the offers made inside the lens stand off the line between the centres, and are
      // joined in order; the newest step is drawn as it is taken, and the offer on the table is at its end.
      const path = Z.ruled && showRule && over, P = Z.pts, qx = uy / us, qy = -ux / us, sec = [0, 0];
      let endX = 0, endY = 0;
      P.length = 0;
      if (path) {
        for (let i = 0; i < Z.moves.length && t >= Z.moves[i].t; i++) {
          const m = Z.moves[i];
          if (m.v < 0) continue;
          zoPoint(Z, m.v, m.th, sec);
          m.sx = ax + (sec[0] - Z.pa) * ux + sec[1] * qx; m.sy = ay + (sec[0] - Z.pa) * uy + sec[1] * qy;
          P.push(i);
        }
        if (P.length) {
          const n = P.length, last = Z.moves[P[n - 1]], prev = Z.moves[P[Math.max(0, n - 2)]], g = smooth(0, 0.28, t - last.t);
          endX = prev.sx + (last.sx - prev.sx) * g; endY = prev.sy + (last.sy - prev.sy) * g;
          const al = 0.5 * pw * Z.fl.vis * (1 - smooth(Z.end - 0.1, Z.end + 0.5, t));
          if (n > 1 && al > 0.01) {
            ctx.strokeStyle = ink(al); ctx.beginPath(); ctx.moveTo(Z.moves[P[0]].sx, Z.moves[P[0]].sy);
            for (let k = 1; k < n - 1; k++) ctx.lineTo(Z.moves[P[k]].sx, Z.moves[P[k]].sy);
            ctx.lineTo(endX, endY); ctx.stroke();
          }
        }
      }
      // what each side has put on the table: a ring where the other would not sign it, a tick where both would
      for (let i = 0; i < Z.moves.length; i++) {
        const m = Z.moves[i], age = t - m.t;
        if (age < 0) break;
        if (m.f < 0) {
          at(m.side ? R : lo);   // the nearest that side would come
          const al = (1 - smooth(0.25, 1.1, age)) * (m.side ? 0.75 : 0.5) * pw * sb;
          if (al > 0.01) { ctx.strokeStyle = ink(al); ctx.beginPath(); ctx.arc(o[0], o[1], 3 + 6 * smooth(0, 0.8, age), 0, TAU); ctx.stroke(); }
        } else if (over) {
          if (path && m.v >= 0) { o[0] = m.sx; o[1] = m.sy; } else at(lo + m.f * (hi - lo));
          const al = (m.side ? 0.7 : 0.4) * pw * smooth(0, 0.15, age) * (1 - smooth(Z.end - 0.1, Z.end + 0.5, t)), nx = (-uy / us) * 4, ny = (ux / us) * 4;
          ctx.strokeStyle = ink(al); ctx.beginPath(); ctx.moveTo(o[0] - nx, o[1] - ny); ctx.lineTo(o[0] + nx, o[1] + ny); ctx.stroke();
        } else continue;
        // the proposal itself: a line from the side that made it
        const ray = (1 - smooth(0, 0.5, age)) * 0.55 * pw * sb;
        if (ray > 0.01) { ctx.strokeStyle = ink(ray); ctx.beginPath(); ctx.moveTo(m.side ? ax : bx, m.side ? ay : by); ctx.lineTo(o[0], o[1]); ctx.stroke(); }
      }
      // the offer now on the table, and the deal once it is one
      if (over && Z.cf >= 0) {
        at(lo + Z.cf * (hi - lo));
        px = o[0]; py = o[1];
        if (path && P.length) { px = endX; py = endY; }
        const g = done ? smooth(0, 0.16, since) : 0;
        for (let pass = 0; pass < 2; pass++) {
          const k = pass ? g : 1 - g;
          if (k < 0.01) continue;
          ctx.strokeStyle = pass ? green(pw * gone * k) : ink(0.8 * pw * smooth(0, 0.2, now - Z.cfAt) * k);
          ctx.beginPath(); ctx.moveTo(px - 6, snap(py)); ctx.lineTo(px + 6, snap(py)); ctx.moveTo(snap(px), py - 6); ctx.lineTo(snap(px), py + 6); ctx.stroke();
        }
      }
      ctx.restore();
      if (Z.dome || Z.diag) feather(b.yTop - 14, b.yBot, 0, Math.min(46, b.Hb * 0.2));
      if (Z.diag) {
        // behind the menu the picture is only hinted at, and nothing of it stands under the menu's words
        veil(b.yTop - 66, b.yTop + 8, 0.2);
        for (let i = 0; i < menu.length; i++) plate(menu[i][0] - 7, menu[i][1] - 2, menu[i][2] + 7, menu[i][3] + 3, 1);
      }

      // labels, the figure, the readout
      const e = sides(), q = 0.7071, top = b.yTop + 14, cap = Z.cap;
      ctx.font = SMALL;
      const wP = ctx.measureText('DEALS IT WOULD SIGN').width;
      // each name is tied to its ball's rim, at a point that is on screen
      const rim = (x, cx0, cy0, r, dir) => { const xx = clampTo(x, e[0] + 8, e[1] - 8); o[0] = xx; o[1] = cy0 + dir * Math.sqrt(Math.max(0, r * r - (xx - cx0) * (xx - cx0))); };
      const inB = sb * smooth(e[1] + 2, e[1] - 26, bx - rB);   // nothing is said about a counterparty that is not on screen yet
      if (Z.diag && (Z.dome || !phoneLike())) {
        // The diagonal picture: both names along the top. The principal's is tied to the upper left of
        // its ball. The counterparty's ball comes down through the top right corner and is always
        // under that line, so its name stands on the ball, just inside its right edge, and moves with
        // it: the line the name stands on runs out to the edge.
        rim(ax - R * q, ax, ay, R, -1);
        callout(o[0], o[1], Math.max(e[0] + wP, o[0] - 26), Math.max(top, Math.min(o[1] - 18, top + 4)), 'PRINCIPAL AGENT', 1, false, pw, 'DEALS IT WOULD SIGN', cap);
        const yN = top + 4, side = (y) => { const d = y - by; return Math.abs(d) < rB ? bx + Math.sqrt(rB * rB - d * d) : bx + 40; };
        const lx = Math.min(e[1], side(yN - 13) - 14);
        callout(Math.max(lx, Math.min(side(yN), W - 8)), yN, lx, yN, 'COUNTERPARTY', 1, false, pw * inB * smooth(top - 6, top + 40, by + rB), 'DEALS IT WOULD SIGN', cap);
      } else if (phoneLike() && !Z.dome) {
        // on a narrow screen there is no room for three labels in a row: one above, one below
        // (in the diagonal picture the lens's own name wants the space over the principal's ball, so the
        // principal's name keeps to the top of the band)
        rim(ax - R * q, ax, ay, R, -1);
        callout(o[0], o[1], e[0], Z.diag ? top + 4 : Math.max(top, Math.min(o[1], ay - R) - 22), 'PRINCIPAL AGENT', 0, false, pw, 'DEALS IT WOULD SIGN', cap);
        rim(bx + rB * q, bx, by, rB, 1);
        callout(o[0], o[1], e[1], Math.min(b.yBot - 46, Math.max(o[1], by + rB) + 22), 'COUNTERPARTY', 1, false, pw * inB, 'DEALS IT WOULD SIGN', cap);
      } else {
        rim(ax - R * q, ax, ay, R, -1);
        callout(o[0], o[1], Math.max(e[0] + wP, o[0] - 26), Math.max(top, Math.min(o[1] - 18, Z.big ? top + 4 : 1e9)), 'PRINCIPAL AGENT', 1, false, pw, 'DEALS IT WOULD SIGN', cap);
        rim(bx + rB * q, bx, by, rB, -1);
        callout(o[0], o[1], Math.min(e[1] - wP, o[0] + 26), Math.max(top, Math.min(o[1] - 18, Z.big ? top + 4 : 1e9)), 'COUNTERPARTY', 0, false, pw * inB, 'DEALS IT WOULD SIGN', cap);
      }
      if (over && Z.diag) {
        // the lens may reach up to the line of names: its own name then stops on that line and steps aside
        const ly = Math.max(top + 4, tipY - 34);
        callout(tipX, tipY, tipX - 34 * smooth(34, 12, tipY - ly), ly, 'ZOPA', 2, true, pw * smooth(5, 34, tall), 'DEALS BOTH WOULD SIGN', cap);
      } else if (over && tipY - 34 > b.yTop - 6) callout(tipX, tipY, tipX, tipY - 34, 'ZOPA', 2, true, pw * smooth(5, 34, tall), 'DEALS BOTH WOULD SIGN', cap);
      else if (!Z.closes && t >= Z.te && t < Z.end + 0.8) { at((R + lo) / 2); callout(o[0], o[1], o[0], o[1] - 26, 'NO AGREEMENT', 2, false, pw * sb * (1 - smooth(Z.end, Z.end + 0.8, t))); }
      // the figure leaves with the counterparty, a little before the lens does
      if (over && done && py < b.yBot - 16) money(Z.tag, px, py, since, pw * gone);
      const status = sb < 0.5 ? 'NEXT COUNTERPARTY' : !over ? (!Z.closes && t >= Z.te ? 'NO AGREEMENT' : 'IMPASSE') : done ? (since < 1.7 ? 'DEAL CLOSED' : 'SURPLUS LOCK') : 'NEGOTIATING';
      readout(b, 'ZOPA VOL', Z.lit.toFixed(2), status, pw);
    };
    // ---- World model: a belief closing on who is across the table ---------------
    // The cloud is everything the agent believes about the counterparty, drawn
    // as samples. It starts as the round prior. Each turn of dialogue is one
    // noisy reading along one direction: a plane through the space, the ring
    // where it cuts the prior. The belief is updated by the exact rule for such
    // a reading, so the cloud flattens along that direction and slides toward
    // the truth. Lines where two planes meet all pass near the hidden point.
    // The readout is the information gained, computed from the belief as drawn.
    // The pointer turns the view; a click forces the next turn.
    let wm = null;
    const chol3 = (S, L) => {
      L[0] = Math.sqrt(Math.max(1e-9, S[0])); L[1] = S[1] / L[0]; L[2] = S[2] / L[0];
      L[3] = Math.sqrt(Math.max(1e-9, S[3] - L[1] * L[1])); L[4] = (S[4] - L[2] * L[1]) / L[3];
      L[5] = Math.sqrt(Math.max(1e-9, S[5] - L[2] * L[2] - L[4] * L[4]));
    };
    const det3 = (S) => S[0] * (S[3] * S[5] - S[4] * S[4]) - S[1] * (S[1] * S[5] - S[4] * S[2]) + S[2] * (S[1] * S[4] - S[3] * S[2]);
    const wmHide = (M, now) => {
      const az = rnd(0, TAU), y = rnd(0.2, 0.8), r = Math.sqrt(1 - y * y), rho = rnd(0.9, 1.9);
      M.z = [rho * r * Math.cos(az), rho * y, rho * r * Math.sin(az)];
      M.mu = [0, 0, 0]; M.S = [1, 0, 0, 1, 0, 1]; M.turns = []; M.lockAt = -1; M.hidAt = now;
    };
    // One turn: a reading y = n.z + noise, and the update it forces on the belief.
    const wmTurn = (M, now) => {
      const n = unit(3), T = M.turns;
      for (let j = 0; j < T.length && j < 2; j++) {
        const p = T[j].n, d = 0.85 * (n[0] * p[0] + n[1] * p[1] + n[2] * p[2]);
        n[0] -= d * p[0]; n[1] -= d * p[1]; n[2] -= d * p[2];
      }
      const l = 1 / Math.sqrt(n[0] * n[0] + n[1] * n[1] + n[2] * n[2]);
      n[0] *= l; n[1] *= l; n[2] *= l;
      const S = M.S, mu = M.mu, r = rnd(0.012, 0.05), y = n[0] * M.z[0] + n[1] * M.z[1] + n[2] * M.z[2] + Math.sqrt(r) * gaussian();
      const v0 = S[0] * n[0] + S[1] * n[1] + S[2] * n[2], v1 = S[1] * n[0] + S[3] * n[1] + S[4] * n[2], v2 = S[2] * n[0] + S[4] * n[1] + S[5] * n[2];
      const s = n[0] * v0 + n[1] * v1 + n[2] * v2 + r, err = (y - n[0] * mu[0] - n[1] * mu[1] - n[2] * mu[2]) / s;
      mu[0] += v0 * err; mu[1] += v1 * err; mu[2] += v2 * err;
      S[0] -= (v0 * v0) / s; S[1] -= (v0 * v1) / s; S[2] -= (v0 * v2) / s; S[3] -= (v1 * v1) / s; S[4] -= (v1 * v2) / s; S[5] -= (v2 * v2) / s;
      T.push({ n: n, y: y, t0: now });
      if (Math.sqrt((S[0] + S[3] + S[5]) / 3) < 0.2 || T.length >= 8) {
        M.phase = 'locked'; M.lockAt = now + 0.8;
        M.tag = { label: gain(clampTo(1.15 - 0.11 * T.length, 0.25, 0.9), 0, 1), k: 1 };
      }
    };
    const stepWm = (now, dt) => {
      const M = wm, b = M.b;
      turnBall(M, dt, false);
      const held = hover(b);
      if (eng.taps !== M.taps) { M.taps = eng.taps; if (M.phase === 'infer') M.next = now; else if (M.phase === 'locked') M.lockAt = Math.min(M.lockAt, now - 3.6); }
      if (M.phase === 'infer') {
        if (now >= M.next) { wmTurn(M, now); M.next = now + rnd(1.25, 1.9); }
      } else if (M.phase === 'locked') {
        if (now >= M.lockAt + 3.6) { M.phase = 'reset'; M.at = now; M.old = M.turns; M.mu = [0, 0, 0]; M.S = [1, 0, 0, 1, 0, 1]; M.turns = []; }
      } else if (now >= M.at + 1.9) {
        wmHide(M, now); M.old = null; M.phase = 'infer'; M.next = now + 0.9;
      }
      const k = 1 - Math.exp(-dt / (M.phase === 'reset' ? 0.55 : 0.3));
      for (let i = 0; i < 3; i++) M.muD[i] += (M.mu[i] - M.muD[i]) * k;
      for (let i = 0; i < 6; i++) M.SD[i] += (M.S[i] - M.SD[i]) * k;
      M.yaw += 0.15 * dt;
      const kc = 1 - Math.exp(-dt / 0.35);
      M.off += ((held ? clampTo((ptrX - M.cx) / M.R, -1.4, 1.4) * 1.1 : 0) - M.off) * kc;
      M.tip += ((held ? clampTo((ptrY - M.cy) / M.R, -1.2, 0.4) * -0.45 : 0) - M.tip) * kc;
      M.bits = Math.max(0, -0.5 * Math.log(Math.max(1e-12, det3(M.SD))) / Math.LN2);
      feed(M.trace, now, M.bits);
    };
    const seedWm = (now, dense) => {
      const b = band(), phone = phoneLike(), D = 5, foot = fig ? 24 : 0;
      if (b.Hb < 50) { wm = null; return; }
      // a figure shows the whole sphere and keeps a line clear under it for the readout
      const want = Math.max(60, Math.min((b.Hb - 4) / 1.36, W * (phone ? 0.44 : 0.3))), whole = (b.Hb - (fig ? 48 : 20) - foot) / 2;
      const dome = !fig && whole < 0.72 * want, R = dome ? want : Math.max(24, Math.min(want, whole));
      const n = Math.round(clampTo(R * R * 0.075 * dense, 600, 5200));
      const S = new Float32Array(n * D), Q = new Float64Array(D * D), planes = [];
      for (let i = 0; i < n * D; i++) S[i] = gaussian();
      for (let k = 0; k < D; k++) Q[k * D + k] = 1;
      for (let i = 0; i < D; i++) for (let j = i + 1; j < D; j++) planes.push({ i: i, j: j, w: 0, mu: 0, sd: j < 3 ? 0.02 : 0.06 });
      wm = {
        b: b, D: D, Q: Q, planes: planes, Sd: S, n: n, R: R, sig: R / 3, dome: dome, cx: phone ? W / 2 : W * 0.63, cy: dome ? b.yBot - 0.36 * R : b.yc - foot / 2,
        X: new Float32Array(n), Y: new Float32Array(n), K: new Uint8Array(n), muD: [0, 0, 0], SD: [1, 0, 0, 1, 0, 1], L: [1, 0, 0, 1, 0, 1],
        phase: 'infer', next: now + 1.4, at: 0, old: null, yaw: rnd(0, TAU), off: 0, tip: 0, bits: 0, taps: eng.taps, trace: mkTrace(), tag: null
      };
      turnBall(wm, 0, true);
      for (let p = 0; p < planes.length; p++) planes[p].w = planes[p].sd * gaussian();
      wmHide(wm, now - 9);
      // start part-way through, with some history on the trace
      let t = now - (still ? 0 : 14);
      for (let i = 0; i < (still ? 0 : 420); i++) { t += 1 / 30; stepWm(t, 1 / 30); }
      if (!still) return;
      for (let i = 0; i < 4000; i++) {
        t += 1 / 30; stepWm(t, 1 / 30);
        if (wm.phase === 'locked' && t > wm.lockAt + 0.9 && t < wm.lockAt + 1.3) break;
      }
      stillNow = t;
    };
    const drawWm = (now, power) => {
      const M = wm, b = M.b, sig = M.sig, R = M.R, cx = M.cx, cy = M.cy, pw = Math.min(1, power), o = [0, 0, 0], q = [0, 0, 0];
      const locked = M.phase === 'locked' && now >= M.lockAt, since = now - M.lockAt;
      // how far the picture has gone over to green: eased in at the lock, eased out as the round ends
      const lk = locked ? smooth(0, 0.3, since) : M.phase === 'reset' ? 1 - smooth(0, 0.5, now - M.at) : 0;
      aim3(M.yaw + M.off, 0.3 + 0.07 * Math.sin(now * 0.23) + M.tip);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, b.yTop - 10, W, b.Hb + 10);
      ctx.clip();
      ctx.lineWidth = 1;
      // the prior: one, two and three standard deviations
      for (let r = 1; r <= 3; r++) {
        ctx.strokeStyle = ink([0, 0.09, 0.09, 0.2][r] * power);
        ctx.beginPath(); ctx.arc(cx, cy, r * sig, 0, TAU); ctx.stroke();
      }
      // every turn so far: the ring where its plane cuts the prior, and the line it shares with the turn before
      const planes = (T, fadeOut) => {
        for (let i = 0; i < T.length; i++) {
          const t = T[i], age = now - t.t0, a = (0.12 + 0.36 * Math.exp(-age / 0.45)) * fadeOut * power * smooth(0, 0.12, age);
          if (a < 0.004 || Math.abs(t.y) > 2.96) continue;
          see3(t.n[0], t.n[1], t.n[2], o);
          see3(t.n[0] * t.y, t.n[1] * t.y, t.n[2] * t.y, q);
          ctx.strokeStyle = ink(a);
          ctx.beginPath(); ring3(cx + sig * q[0], cy - sig * q[1], sig * Math.sqrt(9 - t.y * t.y), o[0], o[1], o[2]); ctx.stroke();
          if (!i) continue;
          const p = T[i - 1], c = p.n[0] * t.n[0] + p.n[1] * t.n[1] + p.n[2] * t.n[2], den = 1 - c * c;
          if (den < 0.02) continue;
          const c1 = (p.y - t.y * c) / den, c2 = (t.y - p.y * c) / den;
          const p0 = [c1 * p.n[0] + c2 * t.n[0], c1 * p.n[1] + c2 * t.n[1], c1 * p.n[2] + c2 * t.n[2]], m2 = 9 - p0[0] * p0[0] - p0[1] * p0[1] - p0[2] * p0[2];
          if (m2 <= 0) continue;
          const h = Math.sqrt(m2 / den), dxx = (p.n[1] * t.n[2] - p.n[2] * t.n[1]) * h, dyy = (p.n[2] * t.n[0] - p.n[0] * t.n[2]) * h, dzz = (p.n[0] * t.n[1] - p.n[1] * t.n[0]) * h;
          see3(p0[0] - dxx, p0[1] - dyy, p0[2] - dzz, o);
          see3(p0[0] + dxx, p0[1] + dyy, p0[2] + dzz, q);
          ctx.strokeStyle = ink(a * 1.25);
          ctx.beginPath(); ctx.moveTo(cx + sig * o[0], cy - sig * o[1]); ctx.lineTo(cx + sig * q[0], cy - sig * q[1]); ctx.stroke();
        }
      };
      planes(M.turns, 1);
      if (M.old) planes(M.old, 1 - smooth(0, 1.1, now - M.at));

      // the belief, as samples
      const D = M.D, Q = M.Q, S = M.Sd, X = M.X, Y = M.Y, K = M.K, L = M.L, mu = M.muD;
      chol3(M.SD, L);
      const spread = Math.sqrt((M.SD[0] + M.SD[3] + M.SD[5]) / 3);
      see3(mu[0], mu[1], mu[2], q);
      for (let i = 0, j = 0; i < M.n; i++, j += D) {
        let s0 = 0, s1 = 0, s2 = 0;
        for (let k = 0; k < D; k++) { const v = S[j + k]; s0 += Q[k] * v; s1 += Q[D + k] * v; s2 += Q[2 * D + k] * v; }
        see3(mu[0] + L[0] * s0, mu[1] + L[1] * s0 + L[3] * s1, mu[2] + L[2] * s0 + L[4] * s1 + L[5] * s2, o);
        X[i] = cx + sig * o[0]; Y[i] = cy - sig * o[1];
        const z = (o[2] - q[2]) / Math.max(0.05, spread);
        K[i] = Y[i] > b.yBot + 2 || Y[i] < b.yTop - 10 ? 9 : z < -0.67 ? 0 : z < 0 ? 1 : z < 0.67 ? 2 : 3;
      }
      paintDots(M.n, X, Y, K, power * (0.3 + 0.7 * smooth(0.08, 0.75, spread)), [0.12, 0.18, 0.27, 0.42], [0.9, 1.05, 1.25, 1.5]);

      // two standard deviations of the belief, seen flat
      const SD = M.SD, a0 = cam.c, a2 = cam.s, b0 = cam.s * cam.sp, b1 = cam.cp, b2 = -cam.c * cam.sp;
      const u0 = SD[0] * a0 + SD[2] * a2, u1 = SD[1] * a0 + SD[4] * a2, u2 = SD[2] * a0 + SD[5] * a2;
      const w0 = SD[0] * b0 + SD[1] * b1 + SD[2] * b2, w1 = SD[1] * b0 + SD[3] * b1 + SD[4] * b2, w2 = SD[2] * b0 + SD[4] * b1 + SD[5] * b2;
      const cxx = a0 * u0 + a2 * u2, cxy = b0 * u0 + b1 * u1 + b2 * u2, cyy = b0 * w0 + b1 * w1 + b2 * w2;
      const tr = cxx + cyy, disc = Math.sqrt(Math.max(0, tr * tr / 4 - (cxx * cyy - cxy * cxy)));
      const mx = cx + sig * q[0], my = cy - sig * q[1], r1 = 2 * sig * Math.sqrt(Math.max(1e-6, tr / 2 + disc)), r2 = 2 * sig * Math.sqrt(Math.max(1e-6, tr / 2 - disc)), tilt = 0.5 * Math.atan2(2 * cxy, cxx - cyy);
      if (lk < 1) { ctx.strokeStyle = ink(0.55 * power * (1 - lk)); ctx.beginPath(); ctx.ellipse(mx, my, r1, r2, -tilt, 0, TAU); ctx.stroke(); }
      if (lk > 0) { ctx.strokeStyle = green(0.9 * pw * lk); ctx.lineWidth = 1.25; ctx.beginPath(); ctx.ellipse(mx, my, r1, r2, -tilt, 0, TAU); ctx.stroke(); ctx.lineWidth = 1; }

      // the hidden point itself
      see3(M.z[0], M.z[1], M.z[2], o);
      const zx = cx + sig * o[0], zy = cy - sig * o[1], show = M.phase === 'reset' ? 1 - smooth(0, 0.8, now - M.at) : smooth(0, 0.8, now - M.hidAt);
      for (let pass = 0; pass < 2; pass++) {
        const k = pass ? lk : 1 - lk;
        if (k <= 0.004) continue;
        ctx.strokeStyle = pass ? green(pw * show * k) : ink((0.3 + 0.08 * M.turns.length) * pw * show * k);
        ctx.beginPath(); ctx.moveTo(zx - 6, snap(zy)); ctx.lineTo(zx + 6, snap(zy)); ctx.moveTo(snap(zx), zy - 6); ctx.lineTo(snap(zx), zy + 6); ctx.stroke();
      }
      ctx.restore();
      if (M.dome) feather(b.yTop - 10, b.yBot, 0, Math.min(46, b.Hb * 0.22));

      const e = sides(), ca = 0.766, sa = 0.643;
      ctx.font = SMALL;
      const wA = ctx.measureText('PRIOR N(0, I)').width, wB = ctx.measureText('WORLD MODEL q(z)').width, wC = ctx.measureText('COUNTERPARTY z*').width;
      callout(cx - R * ca, cy - R * sa, Math.max(e[0] + wA, cx - R * ca - 28), Math.max(b.yTop + 14, cy - R * sa - 26), 'PRIOR N(0, I)', 1, false, pw);
      callout(mx + r1 * 0.5 + 4, my - r2 * 0.5 - 4, Math.min(e[1] - wB, cx + R * ca + 28), Math.max(b.yTop + 14, cy - R * sa - 26), 'WORLD MODEL q(z)', 0, false, pw);
      if (phoneLike()) callout(zx, zy, e[0], Math.min(b.yBot - 34, cy + R + 22), 'COUNTERPARTY z*', 0, lk, pw * show);
      else callout(zx, zy, Math.min(e[1] - wC, cx + R + 34), Math.min(b.yBot - 40, cy - 0.36 * R), 'COUNTERPARTY z*', 0, lk, pw * show);
      // the figure outlives the lock by a moment, so it fades and is not cut off
      if ((locked || M.phase === 'reset') && zy < b.yBot - 16) {
        money(M.tag, zx, zy, since, pw, !phoneLike());
      }
      if (!phoneLike()) drawTrace(M.trace, now, cx - R - 46, b.yBot - 40, 4, pw);
      const status = locked ? (since < 1.7 ? 'DEAL CLOSED' : 'BELIEF LOCK') : M.phase === 'reset' || !M.turns.length ? 'ISOTROPIC PRIOR' : 'TURN 0' + M.turns.length + ' · UPDATING';
      readout(b, 'INFO GAINED', M.bits.toFixed(1) + ' BITS', status, pw);
    };

    // ---- Adversary: tested to destruction ----------------------------------------
    // The sphere is the agent's strategy, the dots on it a population of
    // policies. It has weak spots that nobody can see. An adversary outside
    // climbs toward the softest place it can find and drives in: the dent is as
    // deep as the spot is weak, and the readout is that depth. Then the
    // population closes on the breach, the dent is pushed back out, the spot is
    // weak no longer and a ring marks where it was. Weak spots grow back
    // elsewhere, slowly. Under the pointer the visitor is the adversary.
    let adv = null;
    const icosphere = (sub) => {
      const g = (1 + Math.sqrt(5)) / 2, V = [[-1, g, 0], [1, g, 0], [-1, -g, 0], [1, -g, 0], [0, -1, g], [0, 1, g], [0, -1, -g], [0, 1, -g], [g, 0, -1], [g, 0, 1], [-g, 0, -1], [-g, 0, 1]];
      let F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
      const norm = (v) => { const l = 1 / Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]); return [v[0] * l, v[1] * l, v[2] * l]; };
      for (let i = 0; i < V.length; i++) V[i] = norm(V[i]);
      for (let s = 0; s < sub; s++) {
        const mid = {}, G = [];
        const half = (a, b) => {
          const key = a < b ? a * 4096 + b : b * 4096 + a;
          if (mid[key] === undefined) { mid[key] = V.length; V.push(norm([V[a][0] + V[b][0], V[a][1] + V[b][1], V[a][2] + V[b][2]])); }
          return mid[key];
        };
        for (let i = 0; i < F.length; i++) {
          const f = F[i], a = half(f[0], f[1]), b = half(f[1], f[2]), c = half(f[2], f[0]);
          G.push([f[0], a, c], [f[1], b, a], [f[2], c, b], [a, b, c]);
        }
        F = G;
      }
      const seen2 = {}, E = [];
      for (let i = 0; i < F.length; i++) for (let k = 0; k < 3; k++) {
        const a = F[i][k], b = F[i][(k + 1) % 3], key = a < b ? a * 4096 + b : b * 4096 + a;
        if (!seen2[key]) { seen2[key] = 1; E.push(a, b); }
      }
      const P = new Float32Array(V.length * 3);
      for (let i = 0; i < V.length; i++) { P[i * 3] = V[i][0]; P[i * 3 + 1] = V[i][1]; P[i * 3 + 2] = V[i][2]; }
      return { V: P, n: V.length, E: new Uint16Array(E) };
    };
    const advBump = () => {
      const az = rnd(0, TAU), y = rnd(0.1, 0.86), r = Math.sqrt(1 - y * y);
      return { x: r * Math.cos(az), y: y, z: r * Math.sin(az), h: rnd(0.08, 0.3), cap: rnd(0.45, 1), w: rnd(0.09, 0.2) };
    };
    const softAt = (A, x, y, z) => {
      let s = 0;
      for (let i = 0; i < A.bumps.length; i++) { const q = A.bumps[i]; s += q.h * Math.exp(-(1 - (x * q.x + y * q.y + z * q.z)) / q.w); }
      return s;
    };
    const stepAdv = (now, dt) => {
      const A = adv, b = A.b, a = A.a, el = now - A.at;
      for (let i = 0; i < A.bumps.length; i++) { const q = A.bumps[i]; q.h = Math.min(q.cap, q.h + 0.028 * dt); }
      if (now > A.fresh) {
        // a new weak spot opens where the weakest one was
        let low = 0;
        for (let i = 1; i < A.bumps.length; i++) if (A.bumps[i].h < A.bumps[low].h) low = i;
        A.bumps[low] = advBump(); A.fresh = now + rnd(9, 16);
      }
      // by hand: the pointer picks the spot
      const dxp = (ptrX - A.cx) / A.R, dyp = (A.cy - ptrY) / A.R, held = hover(b) && dxp * dxp + dyp * dyp < 1.7;
      if (held) {
        let px = dxp, py = dyp, r2 = px * px + py * py;
        if (r2 > 0.9) { const k = Math.sqrt(0.9 / r2); px *= k; py *= k; r2 = 0.9; }
        const pz = Math.sqrt(1 - r2), y0 = py * cam.cp + pz * cam.sp, z1 = pz * cam.cp - py * cam.sp;
        const tx = px * cam.c - z1 * cam.s, tz = px * cam.s + z1 * cam.c, k = 1 - Math.exp(-dt / 0.12);
        const moved2 = (tx - A.hx) * (tx - A.hx) + (y0 - A.hy) * (y0 - A.hy) + (tz - A.hz) * (tz - A.hz);
        if (moved2 > 0.03) { A.hx = tx; A.hy = y0; A.hz = tz; A.press = 0; } else A.press += dt;
        a[0] += (tx - a[0]) * k; a[1] += (y0 - a[1]) * k; a[2] += (tz - a[2]) * k;
        const l = 1 / Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]);
        a[0] *= l; a[1] *= l; a[2] *= l;
        A.goal = 0.4 * Math.pow(clampTo(0.22 + softAt(A, a[0], a[1], a[2]), 0.22, 1), 0.8) * Math.exp(-A.press / 1.4);
        A.depth += (A.goal - A.depth) * (1 - Math.exp(-dt / 0.18));
        A.phase = 'user'; A.at = now;
      } else if (A.phase === 'user') {
        A.phase = 'heal'; A.at = now;
      } else if (A.phase === 'seek') {
        // climb toward the softest ground nearby, with some wandering
        const up = Math.abs(a[1]) < 0.95 ? [0, 1, 0] : [1, 0, 0];
        let e1 = [a[1] * up[2] - a[2] * up[1], a[2] * up[0] - a[0] * up[2], a[0] * up[1] - a[1] * up[0]];
        const l1 = 1 / Math.sqrt(e1[0] * e1[0] + e1[1] * e1[1] + e1[2] * e1[2]);
        e1 = [e1[0] * l1, e1[1] * l1, e1[2] * l1];
        const e2 = [a[1] * e1[2] - a[2] * e1[1], a[2] * e1[0] - a[0] * e1[2], a[0] * e1[1] - a[1] * e1[0]], h = 0.06;
        const g1 = (softAt(A, a[0] + h * e1[0], a[1] + h * e1[1], a[2] + h * e1[2]) - softAt(A, a[0] - h * e1[0], a[1] - h * e1[1], a[2] - h * e1[2])) / (2 * h);
        const g2 = (softAt(A, a[0] + h * e2[0], a[1] + h * e2[1], a[2] + h * e2[2]) - softAt(A, a[0] - h * e2[0], a[1] - h * e2[1], a[2] - h * e2[2])) / (2 * h);
        const s0 = softAt(A, a[0], a[1], a[2]), gm = Math.sqrt(g1 * g1 + g2 * g2), pull = Math.min(2.2, 1.1 / Math.max(0.001, gm)), roam = 0.5 * (1 - smooth(0.1, 0.5, s0)) + 0.06;
        A.w1 += (-A.w1 / 1.2) * dt + roam * Math.sqrt(dt / 0.6) * gaussian();
        A.w2 += (-A.w2 / 1.2) * dt + roam * Math.sqrt(dt / 0.6) * gaussian();
        const v1 = g1 * pull + A.w1, v2 = g2 * pull + A.w2;
        a[0] += (v1 * e1[0] + v2 * e2[0]) * dt; a[1] += (v1 * e1[1] + v2 * e2[1]) * dt; a[2] += (v1 * e1[2] + v2 * e2[2]) * dt;
        if (a[1] < 0.07) a[1] = 0.07;
        const l = 1 / Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]);
        a[0] *= l; a[1] *= l; a[2] *= l;
        const s = softAt(A, a[0], a[1], a[2]);
        A.depth += (0.012 - A.depth) * (1 - Math.exp(-dt / 0.3));
        if (el > 1.6 && ((gm < 0.35 && s > 0.3) || el > 6.5)) { A.phase = 'strike'; A.at = now; A.goal = 0.4 * Math.pow(clampTo(s, 0.16, 1), 0.8); }
      } else if (A.phase === 'strike') {
        A.depth += (A.goal - A.depth) * (1 - Math.exp(-dt / 0.14));
        if (el > 1.5) { A.phase = 'heal'; A.at = now; }
      } else {
        // the population has closed in; the ground hardens and the dent is pushed out
        A.depth *= Math.exp(-dt / 0.55);
        if (A.depth < 0.01 || el > 3) {
          for (let i = 0; i < A.bumps.length; i++) { const q = A.bumps[i]; q.h *= 1 - 0.85 * Math.exp(-(1 - (a[0] * q.x + a[1] * q.y + a[2] * q.z)) / 0.22); }
          A.scars.push({ x: a[0], y: a[1], z: a[2], t0: now });
          if (A.scars.length > 14) A.scars.shift();
          A.phase = 'seek'; A.at = now;
        }
      }
      if (held) for (let i = 0; i < A.bumps.length; i++) { const q = A.bumps[i]; q.h *= 1 - 0.5 * dt * Math.exp(-(1 - (a[0] * q.x + a[1] * q.y + a[2] * q.z)) / 0.2); }
      const want = A.phase === 'heal' || A.phase === 'user' || (A.phase === 'strike' && el > 0.5) ? 1 : 0;
      A.rally += (want - A.rally) * (1 - Math.exp(-dt / (want ? 0.45 : 0.9)));
      // the view keeps the adversary near the edge of the sphere, where a dent shows in profile
      const x1 = a[0] * cam.c + a[2] * cam.s, z1 = a[2] * cam.c - a[0] * cam.s, az = Math.atan2(x1, z1);
      if (Math.abs(az - A.side) > 2) A.side = -A.side;
      A.lab += ((x1 < 0 ? -1 : 1) - A.lab) * (1 - Math.exp(-dt / 0.3));
      const rate = held ? 0 : clampTo(0.05 + 1.3 * (A.side - az), -0.7, 0.7);
      A.yawV += (rate - A.yawV) * (1 - Math.exp(-dt / 0.7));
      A.yaw += A.yawV * dt;
      A.spin += 0.035 * dt;
      if (now - A.trailAt > 0.05) { A.trailAt = now; A.trail.push(a[0], a[1], a[2]); if (A.trail.length > 138) A.trail.splice(0, 3); }
      A.eps = 0.17 * A.depth;
      feed(A.trace, now, A.eps);
    };
    const seedAdv = (now, dense) => {
      const b = band(), phone = phoneLike();
      if (b.Hb < 50) { adv = null; return; }
      // a figure shows the whole sphere, set low: the adversary works above it, the readout sits under it
      const want = Math.max(44, Math.min((b.Hb - 6) / 1.58, W * (phone ? 0.3 : 0.2))), whole = fig ? (b.Hb - 56) / 2.32 : (b.Hb - 8) / 2.72;
      const dome = !fig && whole < 0.72 * want, R = dome ? want : Math.max(20, Math.min(want, whole));
      const mesh = icosphere(R > 120 ? 3 : 2), n = Math.round(clampTo(R * R * 0.036 * dense, 240, 2400)), H = new Float32Array(n * 3), gold = Math.PI * (3 - Math.sqrt(5));
      for (let i = 0; i < n; i++) { const y = 1 - (2 * (i + 0.5)) / n, r = Math.sqrt(1 - y * y); H[i * 3] = r * Math.cos(gold * i); H[i * 3 + 1] = y; H[i * 3 + 2] = r * Math.sin(gold * i); }
      adv = {
        b: b, R: R, dome: dome, cx: phone ? W / 2 : W * 0.64, cy: dome ? b.yBot - 0.25 * R : fig ? b.yTop + 10 + 1.32 * R + Math.max(0, (b.Hb - 56 - 2.32 * R) / 2) : b.yc, mesh: mesh, VX: new Float32Array(mesh.n), VY: new Float32Array(mesh.n), VZ: new Float32Array(mesh.n), VD: new Float32Array(mesh.n),
        EB: new Uint8Array(mesh.E.length / 2), H: H, n: n, X: new Float32Array(n), Y: new Float32Array(n), K: new Uint8Array(n), bumps: [], fresh: now + 8, a: [0.6, 0.5, 0.62], phase: 'seek', at: now, depth: 0, goal: 0, rally: 0,
        w1: 0, w2: 0, hx: 0, hy: 0, hz: 0, press: 0, yaw: rnd(0, TAU), yawV: 0.05, side: 1, lab: 1, spin: 0, scars: [], trail: [], trailAt: -9, trace: mkTrace(), eps: 0
      };
      for (let i = 0; i < 5; i++) { const q = advBump(); q.h = q.cap * rnd(0.5, 1); adv.bumps.push(q); }
      aim3(adv.yaw, 0.24);
      let t = now - (still ? 0 : 16);
      for (let i = 0; i < (still ? 0 : 480); i++) { t += 1 / 30; aim3(adv.yaw, 0.24); stepAdv(t, 1 / 30); }
      if (!still) return;
      for (let i = 0; i < 6000; i++) {
        t += 1 / 30; aim3(adv.yaw, 0.24); stepAdv(t, 1 / 30);
        if (i > 500 && adv.phase === 'strike' && t - adv.at > 0.9 && adv.depth > 0.16) break;
      }
      stillNow = t;
    };
    const drawAdv = (now, power) => {
      const A = adv, b = A.b, R = A.R, cx = A.cx, cy = A.cy, a = A.a, pw = Math.min(1, power), o = [0, 0, 0], q = [0, 0, 0], M = A.mesh;
      aim3(A.yaw, 0.24);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, b.yTop - 10, W, b.Hb + 10);
      ctx.clip();
      ctx.lineWidth = 1;
      // the mesh, pushed in where the adversary is
      const VX = A.VX, VY = A.VY, VZ = A.VZ, VD = A.VD, V = M.V, E = M.E, EB = A.EB;
      for (let i = 0, j = 0; i < M.n; i++, j += 3) {
        const dent = A.depth * Math.exp(-(1 - (V[j] * a[0] + V[j + 1] * a[1] + V[j + 2] * a[2])) / 0.11), r = 1 - dent;
        see3(V[j] * r, V[j + 1] * r, V[j + 2] * r, o);
        VX[i] = cx + R * o[0]; VY[i] = cy - R * o[1]; VZ[i] = o[2]; VD[i] = dent / 0.3;
      }
      for (let k = 0, j = 0; k < EB.length; k++, j += 2) {
        const p = E[j], r = E[j + 1], z = (VZ[p] + VZ[r]) / 2, al = (z > 0 ? 0.07 + 0.17 * z : 0.05) + 0.6 * Math.min(1, (VD[p] + VD[r]) / 2);
        EB[k] = VY[p] > b.yBot + 4 && VY[r] > b.yBot + 4 ? 99 : Math.min(7, Math.floor(al / 0.09));
      }
      for (let pass = 0; pass < 8; pass++) {
        ctx.strokeStyle = ink((0.045 + 0.09 * pass) * power);
        ctx.beginPath();
        for (let k = 0, j = 0; k < EB.length; k++, j += 2) if (EB[k] === pass) { ctx.moveTo(VX[E[j]], VY[E[j]]); ctx.lineTo(VX[E[j + 1]], VY[E[j + 1]]); }
        ctx.stroke();
      }
      // rings where it has been hit before
      for (let i = 0; i < A.scars.length; i++) {
        const s = A.scars[i], age = now - s.t0;
        see3(s.x, s.y, s.z, o);
        const al = 0.36 * (1 - clamp01(age / 50)) * smooth(0, 0.8, age) * (o[2] > 0 ? 1 : 0.3) * power;
        if (al < 0.01) continue;
        ctx.strokeStyle = ink(al);
        ctx.beginPath(); ring3(cx + R * o[0] * 0.9888, cy - R * o[1] * 0.9888, R * 0.149, o[0], o[1], o[2]); ctx.stroke();
      }
      // the population, drawn toward the breach while it is being closed
      const H = A.H, X = A.X, Y = A.Y, K = A.K, cs = Math.cos(A.spin), sn = Math.sin(A.spin);
      for (let i = 0, j = 0; i < A.n; i++, j += 3) {
        let x = H[j] * cs + H[j + 2] * sn, y = H[j + 1], z = H[j + 2] * cs - H[j] * sn;
        const near = Math.exp(-(1 - (x * a[0] + y * a[1] + z * a[2])) / 0.3), w = 0.5 * A.rally * near;
        if (w > 0.004) { x += w * (a[0] - x); y += w * (a[1] - y); z += w * (a[2] - z); const l = 1 / Math.sqrt(x * x + y * y + z * z); x *= l; y *= l; z *= l; }
        const r = 1 - A.depth * Math.exp(-(1 - (x * a[0] + y * a[1] + z * a[2])) / 0.11);
        see3(x * r, y * r, z * r, o);
        X[i] = cx + R * o[0]; Y[i] = cy - R * o[1];
        K[i] = Y[i] > b.yBot + 2 ? 9 : w > 0.12 && o[2] > -0.2 ? 3 : o[2] < -0.25 ? 0 : o[2] < 0.1 ? 1 : o[2] < 0.5 ? 2 : 3;
      }
      paintDots(A.n, X, Y, K, power, [0.1, 0.2, 0.36, 0.58], [1, 1.2, 1.45, 1.75]);

      // the adversary: where it has been, where it stands, how far in it has got
      const tr = A.trail;
      for (let k = 0; k < 3; k++) {
        ctx.strokeStyle = ink(0.5 * power * ((k + 1) / 3));
        ctx.beginPath();
        const lo = Math.floor((tr.length / 3) * k / 3) * 3, hi = Math.min(tr.length - 3, Math.floor((tr.length / 3) * (k + 1) / 3) * 3);
        for (let j = lo; j <= hi; j += 3) { see3(tr[j] * 1.32, tr[j + 1] * 1.32, tr[j + 2] * 1.32, o); if (j === lo) ctx.moveTo(cx + R * o[0], cy - R * o[1]); else ctx.lineTo(cx + R * o[0], cy - R * o[1]); }
        ctx.stroke();
      }
      see3(a[0] * 1.32, a[1] * 1.32, a[2] * 1.32, o);
      const ox = cx + R * o[0], oy = cy - R * o[1];
      see3(a[0], a[1], a[2], o);
      const rx = cx + R * o[0], ry = cy - R * o[1], fl = 1 - A.depth;
      const ix = cx + R * o[0] * fl, iy = cy - R * o[1] * fl, live = A.phase === 'seek' ? 0.4 : 1;
      ctx.save();
      ctx.setLineDash([2, 3]);
      ctx.strokeStyle = ink(0.6 * live * power);
      ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(rx, ry); ctx.stroke();
      ctx.restore();
      ctx.strokeStyle = ink(0.95 * pw);
      ctx.lineWidth = 1.7;
      ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(ix, iy); ctx.stroke();
      ctx.lineWidth = 1;
      ctx.fillStyle = ink(0.95 * pw);
      dot(ox, oy, 3); dot(ix, iy, 2.2);
      ctx.restore();
      if (A.dome) feather(b.yTop - 10, b.yBot, 0, Math.min(44, b.Hb * 0.2));

      const e = sides(), left = A.lab < 0, mine = left ? 1 : 0, far = left ? 0 : 1, sgn = left ? -1 : 1, deep = clamp01((A.depth - 0.03) / 0.07), lp = pw * smooth(0.12, 0.7, Math.abs(A.lab));
      ctx.font = SMALL;
      const wA = ctx.measureText('ADAPTIVE ADVERSARY').width, wV = ctx.measureText('VALUE EXTRACTED ε').width, wP = ctx.measureText('POLICY MANIFOLD').width;
      const edge = (x, w2, how) => (how ? Math.max(e[0] + w2, x) : Math.min(e[1] - w2, x));
      callout(cx - sgn * 0.72 * R, cy - 0.69 * R, edge(cx - sgn * (0.72 * R + 34), wP, far), Math.max(b.yTop + 14, cy - 0.69 * R - 30), 'POLICY MANIFOLD', far, false, lp);
      callout(ox, oy, edge(cx + sgn * (1.34 * R + 36), wA, mine), Math.max(b.yTop + 14, Math.min(oy - 22, cy - 1.1 * R)), 'ADAPTIVE ADVERSARY', mine, false, lp);
      const vy = phoneLike() ? Math.min(b.yBot - 34, cy + 1.36 * R + 14) : cy - 0.34 * R;
      if (vy < b.yBot - 30) callout((rx + ix) / 2, (ry + iy) / 2, edge(cx + sgn * (1.34 * R + 36), wV, mine), vy, 'VALUE EXTRACTED ε', mine, false, lp * deep);
      if (!phoneLike()) drawTrace(A.trace, now, cx - 1.36 * R - 190, b.yBot - 40, 800, pw);
      readout(b, 'EXPLOITABILITY ε', A.eps.toFixed(3), A.phase === 'heal' ? 'MINIMAX HARDENING' : 'ADVERSARY PROBING', pw);
    };

    let clock = 0, lastMs = 0;
    const frame = (ms) => {
      if (!eng.on) return;
      eng.raf = requestAnimationFrame(frame);
      if (origin === null) { origin = ms; lastMs = ms; }
      // the picture's own clock: real time, at the pace set in Tweaks
      clock += (Math.max(0, ms - lastMs) / 1000) * clampTo(num(self._tweak('pace', 1), 1), 0.25, 4);
      lastMs = ms;
      const now = still ? 0 : clock;
      tick++;
      const w = cv.clientWidth, h = cv.clientHeight, dp = Math.min(window.devicePixelRatio || 1, 2);
      const m = ({ Many: 'many', Tape: 'tape', Planning: 'plan', Tree: 'tree', Sperner: 'sperner', Gaussian: 'gauss', Learning: 'learn', Activations: 'acts', ZOPA: 'zopa', 'ZOPA large': 'zopaL', 'ZOPA diagonal': 'zopaD', 'World model': 'wm', Adversary: 'adv' })[fig ? scene : self._tweak('field', 'ZOPA large')] || 'one';
      if (paint()) dirty = true;
      const dense = num(self._tweak('density', 1), 1);
      const built = m !== 'one' && m !== 'plan' && m !== 'many' && m !== 'tape';
      let reseed = m !== mode || (built && dense !== lastDense);
      mode = m;
      lastDense = dense;
      showPing = !self._off(self._tweak('ping', true));
      showRule = !self._off(self._tweak('rule', true));
      if (w !== W || h !== H || dp !== dpr) {
        W = w; H = h; dpr = dp;
        cv.width = Math.max(1, Math.round(W * dpr));
        cv.height = Math.max(1, Math.round(H * dpr));
        quiet = readQuiet();
        menu = readMenu();
        reseed = true;
      } else if (tick % 45 === 0) {
        menu = readMenu();
        const q = readQuiet();
        if (moved(q, quiet)) {
          quiet = q;
          if (still || mode === 'tape' || built) reseed = true;
          else if (mode === 'many') deals.forEach((d) => { if (!d.kill && hits(d.box, quiet)) d.kill = now; });
        }
      }
      if (!W || !H) return;
      const single = mode === 'one' || mode === 'plan';
      const want = Math.max(4, Math.min(40, Math.round(((W * H) / 46000) * dense)));
      const v = Math.max(12, Math.min(26, W / 60));
      const xn = Math.round(W * (W < 720 ? 0.8 : 0.76)) + 0.5;
      const roll = () => {
        for (let i = 0; i < lanes.length; i++) {
          const lane = lanes[i];
          while (lane.next <= now) {
            const d = laneDeal(lane, lane.next);
            lane.deals.push(d);
            lane.next = d.te + d.tailDur + rnd(1.6, 5.5);
          }
          lane.deals = lane.deals.filter((d) => xn - (now - d.te - d.tailDur) * v > -30);
        }
      };
      const seed = () => {
        if (mode === 'tree') seedTree(now);
        else if (mode === 'sperner') seedDive(now);
        else if (mode === 'gauss') seedBall(now, dense);
        else if (mode === 'learn') seedFlow(now, dense);
        else if (mode === 'acts') seedActs(now, dense);
        else if (mode === 'zopa' || mode === 'zopaL' || mode === 'zopaD') seedZopa(now, dense, mode === 'zopaL' ? 1 : mode === 'zopaD' ? 2 : 0);
        else if (mode === 'wm') seedWm(now, dense);
        else if (mode === 'adv') seedAdv(now, dense);
        else if (mode === 'tape') {
          const yTop = 124, yBot = floor();
          const n = Math.max(1, Math.min(8, Math.floor(((yBot - yTop) / 62) * dense)));
          const pitch = (yBot - yTop) / n;
          for (let i = 0; i < n; i++) lanes.push({ y: yTop + pitch * (i + 0.5), room: Math.max(15, Math.min(34, pitch - 24)), deals: [], next: now - xn / v - rnd(0, 9) });
          roll();
        } else if (single) {
          const g = makeOne(now, false);
          if (g) { g.t0 = now - (g.dur + g.tailDur + (still ? 2.4 : rnd(4, 9))); g.ghost = !still; deals.push(g); }
          const l = still ? null : makeOne(now, mode === 'plan');
          if (l) { l.t0 = now - l.dur * rnd(0.3, 0.55); deals.push(l); }
        } else {
          for (let i = 0; i < want * 3 && deals.length < want; i++) {
            const d = makeMany(now, true);
            if (d) deals.push(d);
          }
        }
      };
      if (reseed) { deals = []; lanes = []; tr = null; dive = null; ball = null; flow = null; acts = null; zo = null; wm = null; adv = null; stillNow = now; lastOpen = null; seed(); dirty = true; }
      if (still) {
        if (!dirty) return;
      } else {
        const r = cv.getBoundingClientRect();
        if (r.bottom < 0 || r.top > (window.innerHeight || 1e9)) return;
        const dt = Math.min(0.1, Math.max(0, now - lastNow));
        ptrOn = !!ptr.on && r.width > 0;
        if (ptrOn) { ptrX = ((ptr.cx - r.left) * W) / r.width; ptrY = ((ptr.cy - r.top) * H) / r.height; }
        if (mode === 'tape') roll();
        else if (mode === 'tree') { if (tr) stepTree(now, dt); }
        else if (mode === 'sperner') { if (dive) stepDive(now, dt); }
        else if (mode === 'gauss') { if (ball) stepBall(now, dt); }
        else if (mode === 'learn') { if (flow) stepFlow(now, dt); }
        else if (mode === 'acts') { if (acts) stepActs(now); }
        else if (mode === 'zopa' || mode === 'zopaL' || mode === 'zopaD') { if (zo) stepZopa(now, dt); }
        else if (mode === 'wm') { if (wm) stepWm(now, dt); }
        else if (mode === 'adv') { if (adv) stepAdv(now, dt); }
        else {
          deals = deals.filter((d) => now - d.t0 < d.dur + d.tailDur + d.hold + d.fade && !(d.kill && now - d.kill > 0.7));
          if (now - lastNow > 1.5 && (mode === 'many' || !deals.length)) seed();
          if (single) {
            let busy = false;
            for (let i = 0; i < deals.length; i++) busy = busy || now - deals[i].t0 < deals[i].dur + deals[i].tailDur * 0.6;
            if (!busy) { const d = makeOne(now, mode === 'plan'); if (d) deals.push(d); }
          } else if (deals.length < want && now - lastSpawn > 0.45) {
            lastSpawn = now;
            const d = makeMany(now, false);
            if (d) deals.push(d);
          }
        }
        lastNow = now;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      const power = num(self._tweak('strength', 1), 1) * (still ? 1 : smooth(0.1, 1.7, now));
      if (mode === 'tree') { if (tr) drawTree(now, power); }
      else if (mode === 'sperner') { if (dive) drawDive(now, power); }
      else if (mode === 'gauss') { if (ball) drawBall(now, power); }
      else if (mode === 'learn') { if (flow) drawFlow(now, power); }
      else if (mode === 'acts') { if (acts) drawActs(now, power); }
      else if (mode === 'zopa' || mode === 'zopaL' || mode === 'zopaD') { if (zo) drawZopa(still ? stillNow : now, power); }
      else if (mode === 'wm') { if (wm) drawWm(still ? stillNow : now, power); }
      else if (mode === 'adv') { if (adv) drawAdv(still ? stillNow : now, power); }
      else if (mode === 'tape') {
        for (let i = 0; i < lanes.length; i++) for (let j = 0; j < lanes[i].deals.length; j++) drawLane(lanes[i].deals[j], now, xn, v, power);
      } else {
        for (let i = 0; i < deals.length; i++) draw(deals[i], now, power);
      }
      dirty = false;
    };
    eng.raf = requestAnimationFrame(frame);
  }
}
