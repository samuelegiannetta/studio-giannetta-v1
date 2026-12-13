import Lenis from "lenis";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
gsap.registerPlugin(ScrollTrigger);
if ("scrollRestoration" in history) history.scrollRestoration = "manual";

const lenis = new Lenis({ lerp: 0.1, smoothWheel: true });
lenis.on("scroll", ScrollTrigger.update);
gsap.ticker.add((t) => lenis.raf(t * 1000));
gsap.ticker.lagSmoothing(0);

// la scena 3D si carica dopo il testo: prima compaiono poster e copy
import("./stage.js").then(({ initStage }) => initStage({ lenis }));

// testata che si fa solida
const top = document.getElementById("top");
const onScroll = () => top.classList.toggle("is-solid", scrollY > innerHeight * 0.6);
lenis.on("scroll", onScroll);
onScroll();

// i link interni scorrono con lenis
document.querySelectorAll('a[href^="#"]').forEach((a) => {
  a.addEventListener("click", (e) => {
    const id = a.getAttribute("href");
    if (id.length < 2) return;
    const el = document.querySelector(id);
    if (!el) return;
    e.preventDefault();
    lenis.scrollTo(el, { offset: id === "#contatti" ? 0 : -10 });
  });
});

// apparizioni
const io = new IntersectionObserver((entries) => entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("is-in"); io.unobserve(e.target); } }), { threshold: 0.12, rootMargin: "0px 0px -6% 0px" });
document.querySelectorAll("[data-reveal]").forEach((el, i) => { el.style.transitionDelay = (i % 3) * 70 + "ms"; io.observe(el); });

// galleria ingrandita
const lb = document.getElementById("lightbox"), lbImg = lb.querySelector("img");
document.querySelectorAll(".g").forEach((f) => f.addEventListener("click", () => {
  const img = f.querySelector("img");
  lbImg.src = img.src; lbImg.alt = img.alt; lb.hidden = false; lenis.stop();
}));
const closeLb = () => { lb.hidden = true; lenis.start(); };
lb.addEventListener("click", closeLb);
addEventListener("keydown", (e) => { if (e.key === "Escape" && !lb.hidden) closeLb(); });

// modulo: apre la posta con il messaggio già scritto
const form = document.getElementById("form"), note = document.getElementById("formNote");
form.addEventListener("submit", (e) => {
  e.preventDefault();
  const d = new FormData(form);
  let ok = true;
  ["nome", "contatto"].forEach((n) => {
    const f = form.elements[n];
    const bad = !String(d.get(n) || "").trim();
    f.classList.toggle("is-bad", bad);
    if (bad) ok = false;
  });
  if (!ok) { note.textContent = "Inserisci il tuo nome e un recapito, così possiamo risponderti."; return; }
  const body = `Nome: ${d.get("nome")}\nRecapito: ${d.get("contatto")}\nRichiesta: ${d.get("tipo")}\n\n${d.get("msg") || ""}`;
  location.href = `mailto:info@studiogiannetta.com?subject=${encodeURIComponent("Richiesta dal sito: " + d.get("tipo"))}&body=${encodeURIComponent(body)}`;
  note.textContent = "Grazie. Si è aperto il tuo programma di posta: invia il messaggio e ti rispondiamo entro 24 ore.";
});

if (import.meta.env.DEV) { window.__lenis = lenis; window.__ST = ScrollTrigger; }
