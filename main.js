(() => {
  gsap.registerPlugin(ScrollTrigger);

  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Scroll suave (Lenis) ligado ao ScrollTrigger
  if (!reduce && window.Lenis) {
    const lenis = new Lenis({ lerp: 0.1, smoothWheel: true });
    window.__lenis = lenis;
    lenis.on("scroll", ScrollTrigger.update);
    gsap.ticker.add((t) => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
  }

  const mm = gsap.matchMedia();

  // Entrada do hero
  mm.add("(prefers-reduced-motion: no-preference)", () => {
    gsap.from(".hero__copy > *", { y: 28, opacity: 0, duration: 0.9, ease: "power3.out", stagger: 0.09, delay: 0.1 });
    gsap.from(".hero__photo", { xPercent: 8, opacity: 0, duration: 1.1, ease: "power3.out" });
    gsap.from(".hero__note", { y: 24, opacity: 0, duration: 0.8, ease: "power3.out", delay: 0.7 });
  });

  // Secção "Qual é o seu próximo passo?": pin + painéis de altura total da direita para a esquerda
  mm.add("(min-width: 901px) and (prefers-reduced-motion: no-preference)", () => {
    const section = document.querySelector(".paths");
    const track = section.querySelector(".paths__track");
    const photos = gsap.utils.toArray(".path__photo i");
    const lines = gsap.utils.toArray(".paths__head .line > span");
    const outroLines = gsap.utils.toArray(".paths__outro .line > span");
    const outroText = gsap.utils.toArray(".paths__outro .eyebrow, .paths__outro-text");
    const outro = section.querySelector(".paths__outro");
    const reveal = section.querySelector(".reveal");
    const frame = reveal.querySelector(".reveal__frame");
    const scene = reveal.querySelector(".reveal__scene");
    const header = document.querySelector(".site-header").offsetHeight;

    reveal.classList.add("is-pinned");

    const tl = gsap.timeline({
      defaults: { ease: "none" },
      // a esteira só aceita rato/toque depois de o painel de texto ter saído
      onUpdate: () => frame.classList.toggle("is-live", tl.time() > 4.25),
      scrollTrigger: {
        trigger: section,
        start: `top top+=${header}`,
        end: () => "+=" + Math.round(window.innerHeight * 11.5),
        pin: true,
        scrub: 0.8,
        anticipatePin: 1,
        invalidateOnRefresh: true,
      },
    });

    // Estado inicial: painéis fora do ecrã, à direita; título pronto a entrar
    gsap.set(track, { xPercent: 100 });
    gsap.set(reveal, { yPercent: 101 }); // fora de vista (não gasta GPU) até os cartões taparem o ecrã
    gsap.set(photos, { xPercent: 11 });
    gsap.set(lines, { yPercent: 115 });
    gsap.set(".paths__intro", { opacity: 0, y: 20 });

    // 0 → 0.3: o título aparece e o utilizador tem tempo de o ler
    tl.to(lines, { yPercent: 0, duration: 0.25, stagger: 0.05, ease: "power3.out" }, 0)
      .to(".paths__intro", { opacity: 1, y: 0, duration: 0.25, ease: "power2.out" }, 0.08);

    // 0.45 → 1.65: os 3 painéis atravessam o ecrã até o preencherem;
    // 1.65 → 2.85: sem parar e à mesma velocidade, a faixa continua até os painéis saírem todos e ficar só o texto "O processo"
    tl.fromTo(track, { xPercent: 100 }, { xPercent: -100, duration: 2.4, immediateRender: false }, 0.45)
      .to(photos, { xPercent: -11, duration: 2.4 }, 0.45)                   // parallax das fotos
      .to(".paths__inner", { xPercent: -6, duration: 1.2 }, 0.45)         // o título inicial recua
      .to(".paths__shade", { opacity: 0.75, duration: 1.2, ease: "power1.in" }, 0.45)
      .fromTo(outroLines, { yPercent: 115 }, { yPercent: 0, duration: 0.4, stagger: 0.1, ease: "power3.out" }, 1.95)
      .fromTo(outroText, { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 0.35, stagger: 0.12, ease: "power2.out" }, 1.98);

    // 2.85 → 3.1: pausa curta para ler o texto
    // 3.1 → 4.3: o scroll horizontal continua; o painel de texto sai pela esquerda e revela a esteira por trás
    tl.set(reveal, { yPercent: 0 }, 1.7)
      .fromTo(outro, { borderRadius: "0px 0px 0px 0px" }, { borderRadius: "0px 56px 56px 0px", duration: 0.12 }, 3.1)
      .to(track, { xPercent: -207, duration: 1.24 }, 3.1) // 7% a mais para a sombra do painel também sair
      .fromTo(scene, { scale: 1.15, xPercent: 6 }, { scale: 1, xPercent: 0, duration: 1.2 }, 3.1);

    // 4.3 → 7.1: com o ecrã todo da esteira, o scroll conduz a câmara por cada estação, com pausas
    const caption = section.querySelector(".reveal__caption");
    const stages = {
      submissao: ["01", "Submissão", "A equipa regista o projeto e o problema que quer resolver."],
      avaliacao: ["02", "Avaliação", "Analisamos o potencial, o mercado e a adequação ao programa."],
      desenvolvimento: ["03", "Desenvolvimento", "Mentoria e engenharia TIS transformam a ideia num protótipo."],
      validacao: ["04", "Validação", "O protótipo é testado com um cliente real, numa prova de conceito."],
      implementacao: ["05", "Implementação", "A solução entra em operação, com apoio para crescer."],
    };
    const tour = { t: 0 };
    let lastStage;
    tl.to(tour, {
      t: 1, duration: 2.8, ease: "none",
      onUpdate: () => {
        const api = window.incubadora;
        if (!api || !api.tour) return;
        const stage = api.tour(tour.t);
        if (stage === lastStage) return;
        lastStage = stage;
        api.highlight(stage);
        const info = stages[stage];
        if (info) {
          caption.querySelector(".reveal__cap-n").textContent = `Etapa ${info[0]} / 05`;
          caption.querySelector(".reveal__cap-title").textContent = info[1];
          caption.querySelector(".reveal__cap-text").textContent = info[2];
        }
        caption.classList.toggle("is-on", Boolean(info));
      },
    }, 4.3);
    tl.to({}, { duration: 0.1 });

    return () => {
      reveal.classList.remove("is-pinned");
      frame.classList.remove("is-live");
      gsap.set([track, photos, lines, outro, outroLines, outroText, reveal, scene, ".paths__intro", ".paths__inner", ".paths__shade"], { clearProps: "all" });
    };
  });

  // Secção "Da ideia ao cliente": a linha vertical preenche-se com o scroll e os círculos acendem-se à passagem
  (() => {
    const section = document.querySelector(".journey");
    const track = section.querySelector(".journey__track");
    const fill = section.querySelector(".journey__fill");
    const steps = gsap.utils.toArray(".journey .step");
    const badges = steps.map((s) => s.querySelector(".step__badge"));
    const LINE = 0.55; // a "linha de leitura" fica a 55% da altura do ecrã
    let lh = 0;

    const layout = () => {
      const top = track.getBoundingClientRect().top;
      const c = (b) => b.getBoundingClientRect().top - top + b.offsetHeight / 2;
      const first = c(badges[0]), last = c(badges[badges.length - 1]);
      lh = last - first;
      track.style.setProperty("--lt", first + "px");
      track.style.setProperty("--lh", lh + "px");
    };

    const update = () => {
      const y = window.innerHeight * LINE;
      const firstY = badges[0].getBoundingClientRect().top + badges[0].offsetHeight / 2;
      fill.style.transform = `scaleY(${lh > 0 ? gsap.utils.clamp(0, 1, (y - firstY) / lh) : 0})`;
      let idx = -1;
      badges.forEach((b, i) => { if (b.getBoundingClientRect().top + b.offsetHeight / 2 <= y) idx = i; });
      steps.forEach((s, i) => { s.classList.toggle("is-active", i === idx); s.classList.toggle("is-seen", i < idx); });
    };

    if (reduce) {
      steps.forEach((s) => s.classList.add("is-seen"));
      layout();
      fill.style.transform = "scaleY(1)";
      window.addEventListener("resize", () => { layout(); fill.style.transform = "scaleY(1)"; });
      return;
    }

    ScrollTrigger.create({
      trigger: track,
      start: "top bottom",
      end: "bottom top",
      onUpdate: update,
      onRefresh: () => { layout(); update(); },
    });
  })();

  // Entradas suaves (texto e cartão da chamada em destaque)
  mm.add("(prefers-reduced-motion: no-preference)", () => {
    gsap.utils.toArray(".call [data-reveal]").forEach((el, i) => {
      gsap.from(el, {
        y: 36, opacity: 0, duration: 0.9, ease: "power3.out", delay: i * 0.12,
        scrollTrigger: { trigger: ".call", start: "top 70%", once: true },
      });
    });
  });

  // Entrada suave da secção "Impacto e confiança" (cartão e linhas, em cascata)
  mm.add("(prefers-reduced-motion: no-preference)", () => {
    gsap.from(".impact [data-reveal]", {
      y: 32, opacity: 0, duration: 0.8, ease: "power3.out", stagger: 0.1,
      scrollTrigger: { trigger: ".impact__body", start: "top 78%", once: true },
    });
  });

  window.addEventListener("load", () => ScrollTrigger.refresh());
})();
