/**
 * Register: a stack of six bound folios on a desk blotter, the input register
 * itself. The pointer scrubs down the stack; the folio under it slides out of
 * the pile and its neighbours shift a little, staggered outwards from it. At
 * rest the pile is untidy and the top folio sits proud with the bright edge.
 * On an empty-state stage (data-empty) the blotter's four corner holders stand
 * with nothing in them, and the one nearest the pointer takes the bright edge.
 * The slider is the stagger, in ms.
 */
const {
  Cam, clamp, facing, fit, prism, proj, rings, seg, unproj, flatDot, place,
  tdone, tset, tval, tween, disposer, mk, pointer, put, register, solid,
} = HL;

const N = 6, W = 112, D = 78, T = 7, OUT = 40, BX0 = -16, BY0 = -14, BX1 = W + 16, BY1 = D + 14, BT = 4;
const REST = [[0, 0], [3, -2], [-2, 2], [4, 1], [-1, -2], [9, 5]];
const SHARE = [1, 0.2, 0.07, 0, 0, 0];
const CORNERS = [[0, 0], [W, 0], [W, D], [0, D]];

function mount({ stage, svg, read }, value) {
  const bag = disposer();
  const empty = stage.hasAttribute("data-empty");
  let step = value;

  const C = Cam(45, 0.5, 1.72);
  fit(C, [[BX0, BY0, -BT], [BX1, BY1, -BT], [BX1, BY0, -BT], [BX0, BY1, -BT], [W + OUT + 9, D + 5, N * T], [0, 0, N * T]], 200, 166);
  const P = proj(C), front = facing(C);
  const g = mk("g", {}, svg);

  // the blotter: one plate, never moves
  const [br, bi] = rings(BX0, BY0, BX1, BY1, 8, 2);
  put(solid(g), prism(P, front, br, bi, -BT, 0));
  mk("path", { d: seg(P(BX0 + 10, BY1 - 9, 0), P(BX1 - 10, BY1 - 9, 0)), class: "nf lo" }, g);

  if (empty) {
    // four corner holders, painted back to front, with nothing between them
    const order = [0, 3, 1, 2], hold = [];
    mk("path", { d: seg(P(0, 0, 0), P(W, 0, 0)) + seg(P(W, 0, 0), P(W, D, 0)) + seg(P(W, D, 0), P(0, D, 0)) + seg(P(0, D, 0), P(0, 0, 0)), class: "nf dash" }, g);
    for (const k of order) {
      const [cx, cy] = CORNERS[k], sx = cx ? -1 : 1, sy = cy ? -1 : 1;
      const [r, i] = rings(Math.min(cx, cx + sx * 18) - 3, Math.min(cy, cy + sy * 18) - 3, Math.max(cx, cx + sx * 18) + 3, Math.max(cy, cy + sy * 18) + 3, 3, 1);
      const s = solid(g); put(s, prism(P, front, r, i, 0, 5)); hold[k] = s;
    }
    const mark = flatDot(g, C, 1.6, "dot"); place(mark, P(W / 2, D / 2, 0));
    let act = -2;
    const pick = (a) => {
      if (a === act) return; act = a;
      hold.forEach((s, k) => s.sil.classList.toggle("hi", k === a));
      mark.setAttribute("class", a < 0 ? "dot" : "dot off");
      read.textContent = a < 0 ? "rest" : `corner ${a + 1} · 0`;
    };
    pick(-1);
    // the ground plane never moves: nearest holder in world units, inside the blotter
    bag.add(pointer(stage, {
      move: ([x, y]) => {
        const [wx, wy] = unproj(C, x, y, 0);
        if (wx < BX0 || wx > BX1 || wy < BY0 || wy > BY1) return pick(-1);
        let best = 0, bd = 1e9; CORNERS.forEach(([cx, cy], k) => { const d = Math.hypot(wx - cx, wy - cy); if (d < bd) { bd = d; best = k; } });
        pick(best);
      },
      leave: () => pick(-1),
    }));
    bag.add(() => svg.replaceChildren());
    return { set: (v) => { step = v; }, destroy: bag.dispose };
  }

  // the folios, bottom to top, so a higher one covers the one under it
  const folios = REST.map(([rx, ry], i) => {
    const s = solid(g), page = mk("path", { class: "nf lo" }, s.g), spine = mk("path", { class: "nf lo" }, s.g);
    return { rx, ry, s, page, spine, out: tween(0), last: null };
  });
  folios[N - 1].s.sil.classList.add("hi");

  function draw(f, i, dx) {
    if (f.last === dx) return;
    f.last = dx;
    const x0 = f.rx + dx, y0 = f.ry, z0 = i * T, z1 = z0 + T, zm = z0 + T / 2;
    const [r, inn] = rings(x0, y0, x0 + W, y0 + D, 3.5, 1.2);
    put(f.s, prism(P, front, r, inn, z0, z1));
    f.page.setAttribute("d", seg(P(x0 + 5, y0 + D, zm), P(x0 + W - 5, y0 + D, zm)) + seg(P(x0 + W, y0 + 5, zm), P(x0 + W, y0 + D - 5, zm)));
    f.spine.setAttribute("d", seg(P(x0 + 11, y0 + 3, z1), P(x0 + 11, y0 + D - 3, z1)));
  }

  const B = register(stage, (_dt, now) => {
    let moving = false;
    folios.forEach((f, i) => { draw(f, i, tval(f.out, now)); if (!tdone(f.out, now)) moving = true; });
    return moving;
  });
  bag.add(B.unregister);

  // hit: rest centres of the folios' near corners, top to bottom, in screen y; the pile's rest box bounds it
  const ys = REST.map(([rx, ry], i) => P(rx + W, ry + D, i * T + T / 2)[1]);
  const left = P(BX0, BY1, 0)[0], right = P(BX1, BY0, 0)[0], topY = P(0, 0, N * T)[1], botY = P(BX1, BY1, -BT)[1];
  function hit([x, y]) {
    if (x < left || x > right || y < topY - 6 || y > botY) return -1;
    const t = (ys[0] - y) / (ys[0] - ys[N - 1]);
    return clamp(Math.round(t * (N - 1)), 0, N - 1);
  }

  let act = -1;
  function setActive(a) {
    if (a === act) return;
    const now = performance.now(), from = a >= 0 ? a : act;
    act = a;
    folios.forEach((f, i) => {
      tset(f.out, a < 0 ? 0 : OUT * SHARE[Math.abs(i - a)], now, Math.abs(i - from) * step);
      f.s.sil.classList.toggle("hi", a < 0 ? i === N - 1 : i === a);
    });
    read.textContent = a < 0 ? "rest" : `folio ${String(N - a).padStart(2, "0")}`;
    B.wake();
  }

  bag.add(pointer(stage, { move: (p) => setActive(hit(p)), leave: () => setActive(-1) }));
  bag.add(() => svg.replaceChildren());
  return { set: (v) => { step = v; }, destroy: bag.dispose };
}

hairline({
  name: "register",
  means: "The input register as a pile of folios: the one under the pointer slides out, its neighbours shift in turn.",
  rules: [1, 2, 5, 8],
  range: [0, 45, 90],
  tour: [[200, 120], [215, 170], [205, 205], null],
  mount,
});
