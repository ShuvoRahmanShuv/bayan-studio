/**
 * Bayan Studio V8.0 — Coordinated Signature Motion Engine
 *
 * Implements the 10 coordinated visual/motion experiences with strict performance
 * budgets, IntersectionObserver pausing, DPR capping (<= 2), mobile fallbacks,
 * and automatic bypass under prefers-reduced-motion: reduce.
 */

const REDUCED_MOTION_MQ = "(prefers-reduced-motion: reduce)";

export function prefersReducedMotion(): boolean {
  return window.matchMedia(REDUCED_MOTION_MQ).matches;
}

export function isCoarsePointer(): boolean {
  return window.matchMedia("(pointer: coarse)").matches;
}

/* ---------------------------------------------------------------------------
   1. PARTICLE ASSEMBLY — Acoustic Waveform -> Multilingual Script Formations
   --------------------------------------------------------------------------- */
interface SignalParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  tx: number;
  ty: number;
  size: number;
  accent: boolean;
  phase: number;
}

export interface ParticleSignalController {
  setMode(modeIndex: number): void;
  destroy(): void;
}

export function initHeroParticleSignal(canvas: HTMLCanvasElement | null): ParticleSignalController {
  const noop: ParticleSignalController = { setMode: () => {}, destroy: () => {} };
  if (!canvas) return noop;
  const ctx = canvas.getContext("2d");
  if (!ctx) return noop;

  const isMobile = window.innerWidth < 768;
  const count = isMobile ? 54 : 116;
  const particles: SignalParticle[] = [];
  let width = 0;
  let height = 0;
  let mode = 0; // 0: waveform, 1: Arabic RTL cadence, 2: Bengali cadence, 3: English track bars
  let visible = true;
  let rafId = 0;
  let lastFrame = 0;
  const reduced = prefersReducedMotion();

  const computeTargets = (w: number, h: number, m: number) => {
    const cy = h * 0.5;
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const u = i / Math.max(1, particles.length - 1);
      if (m === 0) {
        // Acoustic 48kHz waveform envelope
        const x = w * (0.08 + u * 0.84);
        const env = Math.sin(u * Math.PI);
        const wave = Math.sin(u * 28 + p.phase) * 0.55 + Math.cos(u * 13) * 0.45;
        p.tx = x;
        p.ty = cy + wave * env * h * 0.32;
      } else if (m === 1) {
        // Arabic RTL calligraphic baseline ribbon (flowing right-to-left wave + diacritic dots)
        const x = w * (0.88 - u * 0.76);
        const isDot = i % 9 === 0;
        const curve = Math.sin(u * 10.5) * h * 0.14 - Math.cos(u * 4.2) * h * 0.08;
        p.tx = x;
        p.ty = isDot ? cy + curve - h * 0.2 : cy + curve;
      } else if (m === 2) {
        // Bengali Matra horizontal headline bar + hanging letterforms
        const isMatra = i % 3 === 0;
        const x = w * (0.12 + u * 0.76);
        p.tx = x;
        p.ty = isMatra ? cy - h * 0.14 : cy - h * 0.04 + Math.abs(Math.sin(u * 18)) * h * 0.22;
      } else {
        // Synchronized two-track English + RTL subtitle timeline bars
        const track = i % 2 === 0 ? -1 : 1;
        const seg = Math.floor(u * 5);
        const localU = (u * 5) % 1;
        const segStart = 0.08 + seg * 0.175;
        p.tx = w * (segStart + localU * 0.145);
        p.ty = cy + track * h * 0.16 + Math.sin(localU * Math.PI) * 3;
      }
    }
  };

  const resize = () => {
    const rect = canvas.getBoundingClientRect();
    width = Math.max(240, Math.floor(rect.width));
    height = Math.max(88, Math.floor(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (particles.length === 0) {
      for (let i = 0; i < count; i++) {
        particles.push({
          x: width * (0.1 + Math.random() * 0.8),
          y: height * (0.2 + Math.random() * 0.6),
          vx: 0,
          vy: 0,
          tx: width * 0.5,
          ty: height * 0.5,
          size: i % 7 === 0 ? 2.6 : 1.7,
          accent: i % 6 === 0,
          phase: i * 0.43,
        });
      }
    }
    computeTargets(width, height, mode);
    if (reduced) {
      for (const p of particles) {
        p.x = p.tx;
        p.y = p.ty;
      }
      drawFrame(0);
    }
  };

  const drawFrame = (t: number) => {
    ctx.clearRect(0, 0, width, height);
    const isLight = document.documentElement.dataset.resolvedTheme === "light";
    const baseColor = isLight ? "rgba(31, 27, 22, 0.34)" : "rgba(239, 233, 222, 0.38)";
    const accentColor = isLight ? "rgba(181, 56, 26, 0.88)" : "rgba(236, 106, 69, 0.92)";
    const lineColor = isLight ? "rgba(31, 27, 22, 0.08)" : "rgba(239, 233, 222, 0.08)";

    // Subtle hairline center playhead grid
    ctx.strokeStyle = lineColor;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(width * 0.06, height * 0.5);
    ctx.lineTo(width * 0.94, height * 0.5);
    ctx.stroke();

    // Moving vermilion playhead needle across waveform
    const sweep = reduced ? 0.52 : ((t * 0.00011) % 0.84) + 0.08;
    const headX = width * sweep;
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(headX, height * 0.14);
    ctx.lineTo(headX, height * 0.86);
    ctx.stroke();

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      if (!reduced) {
        const drift = Math.sin(t * 0.0018 + p.phase) * 2.2;
        const dx = p.tx - p.x;
        const dy = p.ty + drift - p.y;
        p.vx = (p.vx + dx * 0.095) * 0.78;
        p.vy = (p.vy + dy * 0.095) * 0.78;
        p.x += p.vx;
        p.y += p.vy;
      }
      const nearPlayhead = Math.abs(p.x - headX) < 26;
      ctx.fillStyle = p.accent || nearPlayhead ? accentColor : baseColor;
      ctx.beginPath();
      ctx.arc(p.x, p.y, nearPlayhead ? p.size * 1.35 : p.size, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  const tick = (now: number) => {
    rafId = requestAnimationFrame(tick);
    if (!visible || document.hidden) return;
    if (now - lastFrame < 32) return; // ~30fps cap for cool laptop/phone thermals
    lastFrame = now;
    drawFrame(now);
  };

  const io = new IntersectionObserver(
    ([entry]) => {
      visible = Boolean(entry?.isIntersecting);
    },
    { threshold: 0.05 }
  );
  io.observe(canvas);

  const ro = new ResizeObserver(() => resize());
  ro.observe(canvas);
  resize();

  if (!reduced) {
    rafId = requestAnimationFrame(tick);
  }

  return {
    setMode(nextMode: number) {
      mode = ((nextMode % 4) + 4) % 4;
      computeTargets(width, height, mode);
      if (reduced) {
        for (const p of particles) {
          p.x = p.tx;
          p.y = p.ty;
        }
        drawFrame(0);
      }
    },
    destroy() {
      cancelAnimationFrame(rafId);
      io.disconnect();
      ro.disconnect();
    },
  };
}

/* ---------------------------------------------------------------------------
   2. LIQUID CURSOR REVEAL — Pointer-tracked Raw vs. Translated Subtitle Lens
   --------------------------------------------------------------------------- */
export function initLiquidCursorReveal(stageEl: HTMLElement | null): void {
  if (!stageEl || prefersReducedMotion() || isCoarsePointer()) return;

  let targetX = 50;
  let targetY = 50;
  let curX = 50;
  let curY = 50;
  let active = false;
  let rafId = 0;

  const step = () => {
    curX += (targetX - curX) * 0.16;
    curY += (targetY - curY) * 0.16;
    stageEl.style.setProperty("--lens-x", `${curX.toFixed(2)}%`);
    stageEl.style.setProperty("--lens-y", `${curY.toFixed(2)}%`);
    if (active || Math.abs(targetX - curX) > 0.15 || Math.abs(targetY - curY) > 0.15) {
      rafId = requestAnimationFrame(step);
    } else {
      rafId = 0;
    }
  };

  stageEl.addEventListener("pointerenter", () => {
    active = true;
    stageEl.dataset.lensActive = "true";
    if (!rafId) rafId = requestAnimationFrame(step);
  });

  stageEl.addEventListener("pointermove", (e) => {
    const rect = stageEl.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    targetX = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
    targetY = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
    if (!rafId) rafId = requestAnimationFrame(step);
  });

  stageEl.addEventListener("pointerleave", () => {
    active = false;
    stageEl.dataset.lensActive = "false";
  });
}

/* ---------------------------------------------------------------------------
   3. 3D PRODUCT FLIP — Output Reel <-> Live Studio Multi-Track Timeline
   --------------------------------------------------------------------------- */
export function initProductFlip3D(
  flipCard: HTMLElement | null,
  toggleButtons: NodeListOf<HTMLButtonElement> | HTMLButtonElement[]
): void {
  if (!flipCard) return;
  const btns = Array.from(toggleButtons);
  const sync = (flipped: boolean) => {
    flipCard.dataset.flipped = String(flipped);
    btns.forEach((btn) => {
      btn.setAttribute("aria-pressed", String(flipped));
      const frontLabel = btn.dataset.labelFront || "Inspect timeline";
      const backLabel = btn.dataset.labelBack || "Show output video";
      btn.textContent = flipped ? backLabel : frontLabel;
    });
  };
  btns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const next = flipCard.dataset.flipped !== "true";
      sync(next);
    });
  });
  sync(false);
}

/* ---------------------------------------------------------------------------
   4. AGENTIC BUILD VISUALIZATION — Live Signal Packet Beam Along 5 Stages
   --------------------------------------------------------------------------- */
export function initAgenticPipeline(root: HTMLElement | null): void {
  if (!root) return;
  const nodes = Array.from(root.querySelectorAll<HTMLButtonElement>("[data-pipeline-stage]"));
  const beam = root.querySelector<HTMLElement>("[data-pipeline-beam]");
  if (!nodes.length) return;

  const updateBeam = (idx: number) => {
    if (!beam) return;
    const pct = nodes.length > 1 ? (idx / (nodes.length - 1)) * 100 : 0;
    beam.style.setProperty("--beam-progress", `${pct}%`);
  };

  nodes.forEach((node, idx) => {
    node.addEventListener("click", () => updateBeam(idx));
  });
  updateBeam(0);
}

/* ---------------------------------------------------------------------------
   5. COLOR FLOOD CHAPTERS & 6. BRUSHSTROKE REVEALS
   --------------------------------------------------------------------------- */
export function initEditorialReveals(): void {
  const chapters = document.querySelectorAll<HTMLElement>("[data-color-flood]");
  const brushes = document.querySelectorAll<HTMLElement>(".brush-reveal");
  const reduced = prefersReducedMotion();

  if (reduced) {
    chapters.forEach((el) => (el.dataset.flooded = "true"));
    brushes.forEach((el) => (el.dataset.drawn = "true"));
    return;
  }

  const io = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const el = entry.target as HTMLElement;
        if (el.hasAttribute("data-color-flood")) {
          el.dataset.flooded = "true";
        }
        if (el.classList.contains("brush-reveal")) {
          el.dataset.drawn = "true";
        }
      }
    },
    { threshold: 0.14 }
  );

  chapters.forEach((el) => io.observe(el));
  brushes.forEach((el) => io.observe(el));
}

/* ---------------------------------------------------------------------------
   7. 3D PAGE FLYTHROUGH — Scroll-Linked Perspective Settle (Desktop Only)
   --------------------------------------------------------------------------- */
export function initSpatialFlythrough3D(): void {
  if (prefersReducedMotion() || window.innerWidth < 900) return;
  const targets = Array.from(document.querySelectorAll<HTMLElement>("[data-flythrough]"));
  if (!targets.length) return;

  let scheduled = false;
  const update = () => {
    scheduled = false;
    const vh = window.innerHeight || 900;
    for (const el of targets) {
      const rect = el.getBoundingClientRect();
      // Progress 0 when entering bottom edge -> 1 when comfortably in view
      const raw = (vh - rect.top) / (vh * 0.72);
      const p = Math.max(0, Math.min(1, raw));
      const ease = 1 - Math.pow(1 - p, 3);
      const rotX = (1 - ease) * 5.5;
      const transY = (1 - ease) * 24;
      const scale = 0.972 + ease * 0.028;
      el.style.transform = `perspective(1200px) rotateX(${rotX.toFixed(2)}deg) translate3d(0, ${transY.toFixed(1)}px, 0) scale(${scale.toFixed(4)})`;
    }
  };

  const onScroll = () => {
    if (!scheduled) {
      scheduled = true;
      requestAnimationFrame(update);
    }
  };

  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll, { passive: true });
  update();
}

/* ---------------------------------------------------------------------------
   8. GRAIN DISSOLVE REVEAL — Optical Film-Grain Switch for Screening Room
   --------------------------------------------------------------------------- */
export function triggerGrainDissolve(stageEl: HTMLElement | null): void {
  if (!stageEl || prefersReducedMotion()) return;
  stageEl.dataset.dissolving = "true";
  window.setTimeout(() => {
    stageEl.dataset.dissolving = "false";
  }, 260);
}

/* ---------------------------------------------------------------------------
   9. OBJECT CLICK MOMENTUM — Tactile Damped Spring Rebound (WAAPI)
   --------------------------------------------------------------------------- */
export function initClickMomentum(): void {
  if (prefersReducedMotion()) return;
  document.addEventListener("click", (event) => {
    const target = (event.target as HTMLElement | null)?.closest<HTMLElement>(
      "[data-momentum], .btn-primary, .btn-secondary, .filmstrip-btn"
    );
    if (!target || typeof target.animate !== "function") return;
    target.animate(
      [
        { transform: "scale(0.965)" },
        { transform: "scale(1.012)", offset: 0.58 },
        { transform: "scale(1)" },
      ],
      { duration: 210, easing: "cubic-bezier(0.22, 1, 0.36, 1)" }
    );
  });
}

/* ---------------------------------------------------------------------------
   10. HYPERSPACE TUNNEL — Optional Desktop Launch Portal into /studio/
   --------------------------------------------------------------------------- */
export function initHyperspaceLaunch(): void {
  if (prefersReducedMotion() || isCoarsePointer() || window.innerWidth < 768) return;

  document.addEventListener("click", (event) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return;
    }
    const anchor = (event.target as HTMLElement | null)?.closest<HTMLAnchorElement>(
      "a[data-hyperspace-launch]"
    );
    if (!anchor || !anchor.href) return;
    event.preventDefault();

    const overlay = document.createElement("div");
    overlay.className = "hyperspace-portal";
    overlay.setAttribute("aria-hidden", "true");
    overlay.innerHTML = `<div class="hyperspace-rays"></div><div class="hyperspace-core"><span class="cue-tick"></span><span>Opening Bayan Studio</span></div>`;
    document.body.appendChild(overlay);
    requestAnimationFrame(() => overlay.classList.add("active"));

    window.setTimeout(() => {
      window.location.href = anchor.href;
    }, 340);
  });
}
