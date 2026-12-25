import "./dito.js";
const $ = (q, r = document) => r.querySelector(q), $$ = (q, r = document) => [...r.querySelectorAll(q)];
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const story = $("#casa"), steps = $$(".step", story), copies = steps.map((s) => $(".copy", s)), figures = steps.map((s) => $("figure", s)), closing = $("#preventivo"), nav = $(".nav");
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const TONE = ["light", "light", "light", "light", "light", "light", "light", "dark"];

/* Posizione nella storia: ogni tappa resta ferma finché il testo è agganciato, poi si passa alla successiva. */
function getView() {
  const vh = innerHeight, c = closing.getBoundingClientRect();
  if (story.getBoundingClientRect().bottom < 0) return c.top < vh && c.bottom > 0 ? steps.length : null;
  let v = 0;
  for (let i = 1; i < steps.length; i++) v += clamp(1 - steps[i].getBoundingClientRect().top / vh, 0, 1);
  return v;
}

function onScroll() {
  const vh = innerHeight, v = getView(), flat = document.body.classList.contains("no3d");
  steps.forEach((s, i) => {
    const r = s.getBoundingClientRect(), inn = i ? clamp((vh * .42 - r.top) / (vh * .3), 0, 1) : 1, out = clamp((r.bottom - vh * .55) / (vh * .3), 0, 1), a = flat ? 1 : Math.min(inn, out);
    for (const e of [copies[i], figures[i]]) if (e) {
      const t = flat ? 0 : e.getBoundingClientRect().top;                          // ciò che esce svanisce prima di passare sotto il logo
      e.style.maskImage = t < 0 && t > -vh ? `linear-gradient(transparent ${72 - t}px, #000 ${98 - t}px)` : "";
      e.style.opacity = a.toFixed(3);
    }
    copies[i].inert = a < .25;
  });
  const probe = $$("[data-tone]").filter((e) => { const r = e.getBoundingClientRect(); return r.top <= 40 && r.bottom > 40; }).at(-1);   // la più interna
  nav.style.backgroundColor = !probe || probe === story ? "transparent" : probe === closing ? "#ffffff" : getComputedStyle(probe).backgroundColor;
  if (flat && probe === story && scrollY > vh * .8) nav.style.backgroundColor = "#ffffff";
  nav.dataset.on = flat && probe === story ? "light" : probe === story ? TONE[Math.round(v ?? 0)] : probe?.dataset.tone || "light";
}
let q = false;
addEventListener("scroll", () => { if (!q) { q = true; requestAnimationFrame(() => { q = false; onScroll(); }); } }, { passive: true });
addEventListener("resize", onScroll); onScroll();

/* --- scena 3D: arriva dopo testo e immagine di riserva --- */
const labels = $$(".tag").map((el) => ({ el, at: el.dataset.at.split(",").map(Number), view: +el.dataset.view, title: el.dataset.title, lift: "lift" in el.dataset }));
let stage;
const boot = () => import("./stage.js").then(({ initStage }) => {
  stage = initStage({ canvas: $("#stage"), getView, labels, onReady: () => document.body.classList.replace("wait3d", "has3d") });
  window.__stage = stage; stage.setTitle(current); stage.setClass(+range.value / 9);
}).catch((e) => { console.warn("Scena 3D non disponibile:", e.message); document.body.classList.replace("wait3d", "no3d"); onScroll(); });

/* --- titoli edilizi --- */
let current = "cila";
const tabs = $$("[data-pick]");
function pick(b, focus) {
  current = b.dataset.pick;
  tabs.forEach((t) => { const on = t === b; t.setAttribute("aria-selected", on); t.tabIndex = on ? 0 : -1; $("#" + t.getAttribute("aria-controls")).hidden = !on; });
  if (focus) b.focus(); stage?.setTitle(current);
}
tabs.forEach((b, i) => {
  b.addEventListener("click", () => pick(b));
  b.addEventListener("keydown", (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); pick(tabs[(i + d + tabs.length) % tabs.length], true); } });
});

/* --- classe energetica --- */
const CLS = ["A4", "A3", "A2", "A1", "B", "C", "D", "E", "F", "G"], range = $("#classe"), out = $("#classe-out");
const setCls = () => { out.textContent = CLS[range.value]; range.setAttribute("aria-valuetext", "Classe " + CLS[range.value]); stage?.setClass(+range.value / 9); };
range.addEventListener("input", setCls); setCls();
boot();

/* --- i link ai servizi aprono la riga corrispondente --- */
const openRow = (h) => { const d = h.startsWith("#s-") && $(h); if (d) d.open = true; };
$$('a[href^="#s-"]').forEach((a) => a.addEventListener("click", () => openRow(a.hash)));
openRow(location.hash);

/* --- modulo --- */
const form = $("form"), status = $(".status"), sel = form.elements.servizio;
$$("[data-service]").forEach((a) => a.addEventListener("click", () => { sel.value = a.dataset.service; }));
const contact = form.elements.contatto;
const okContact = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) || v.replace(/\D/g, "").length >= 8;
const checkContact = () => contact.setCustomValidity(okContact(contact.value.trim()) ? "" : "Scrivi un telefono o un’email validi.");
contact.addEventListener("input", checkContact); checkContact();
const sync = (el) => {
  if (!el.dataset?.error) return;
  const bad = el.matches(":user-invalid") || (el.dataset.tried && !el.validity.valid);
  el.setAttribute("aria-invalid", bad); $("#" + el.dataset.error).hidden = !bad;
  bad ? el.setAttribute("aria-describedby", el.dataset.error) : el.removeAttribute("aria-describedby");
};
["blur", "input", "change"].forEach((t) => form.addEventListener(t, (e) => sync(e.target), true));
form.addEventListener("submit", (e) => {
  e.preventDefault();
  const fields = [...form.elements].filter((f) => f.dataset.error);
  fields.forEach((f) => { f.dataset.tried = 1; sync(f); });
  const bad = fields.find((f) => !f.validity.valid);
  if (bad) { status.textContent = ""; bad.focus(); return; }
  const d = new FormData(form), text = `Richiesta di preventivo: ${d.get("servizio")}\nNome: ${d.get("nome")}\nContatto: ${d.get("contatto")}\n\n${d.get("messaggio")}`;
  if (e.submitter?.value === "whatsapp") {
    window.open(`https://wa.me/393494520171?text=${encodeURIComponent(text)}`, "_blank", "noopener");
    status.textContent = "Messaggio pronto su WhatsApp. Premi invio per spedirlo.";
  } else {
    location.href = `mailto:info@studiogiannetta.com?subject=${encodeURIComponent("Richiesta di preventivo: " + d.get("servizio"))}&body=${encodeURIComponent(text)}`;
    status.textContent = "Messaggio preparato nella tua app di posta. Se non si è aperta, scrivi a info@studiogiannetta.com.";
  }
});
