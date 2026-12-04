// Monta a esteira 3D só quando a secção se aproxima do ecrã (o Three.js não pesa no carregamento inicial).
const el = document.getElementById("incubadora");

if (el) {
  const io = new IntersectionObserver(async (entries) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    io.disconnect();
    try {
      const { mountIncubator } = await import("./esteira/src/incubator/index.js?v=7");
      window.incubadora = await mountIncubator(el, {
        // dentro de uma estação o scroll da página pára e o cartão da etapa esconde-se
        onVisitChange: (id) => {
          el.closest(".reveal").classList.toggle("is-inside", Boolean(id));
          const pinned = el.closest(".reveal.is-pinned");
          if (id && pinned) window.__lenis?.stop();
          else window.__lenis?.start();
        },
      });
    } catch (err) {
      console.error("Não foi possível montar a esteira 3D:", err);
    }
  }, { rootMargin: "150% 0px" });
  // Em desktop a esteira está escondida dentro da secção fixa, por isso observa-se a secção inteira
  const pinned = matchMedia("(min-width: 901px) and (prefers-reduced-motion: no-preference)").matches;
  io.observe(pinned ? el.closest(".paths") : el);
}
