/* --- telefono: la pagina segue il dito e si ferma quando lo stacchi, senza inerzia --- */
let tid = null, x0 = 0, y0 = 0, top0 = 0, axis = "", goal = null, raf = 0;
const move = () => { raf = 0; if (goal !== null) scrollTo({ top: goal, behavior: "instant" }); };
const drop = () => { if (raf) { cancelAnimationFrame(raf); move(); } tid = goal = null; axis = ""; };
addEventListener("touchstart", (e) => {
  if (e.touches.length > 1) return drop();                       // due dita: resta lo zoom del telefono
  const t = e.touches[0], area = e.target.closest?.("textarea");
  if (area && area.scrollHeight > area.clientHeight + 2) return drop();
  tid = t.identifier; x0 = t.clientX; y0 = t.clientY; axis = ""; goal = null;
}, { passive: true });
addEventListener("touchmove", (e) => {
  const t = [...e.touches].find((q) => q.identifier === tid); if (!t || e.touches.length > 1 || visualViewport?.scale > 1.01) return;
  const dx = t.clientX - x0, dy = t.clientY - y0;
  if (!axis) { if (Math.max(Math.abs(dx), Math.abs(dy)) < 4) return; axis = Math.abs(dy) >= Math.abs(dx) ? "y" : "x"; top0 = scrollY; y0 = t.clientY; }
  if (axis !== "y") return;
  if (e.cancelable) e.preventDefault();
  goal = top0 - (t.clientY - y0); raf ||= requestAnimationFrame(move);
}, { passive: false });
addEventListener("touchend", drop); addEventListener("touchcancel", drop);
