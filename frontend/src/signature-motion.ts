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
   4. AGENTIC BUILD VISUALIZATION — Continuous Pen-Drawn SVG Workflow Line
   --------------------------------------------------------------------------- */
export interface PipelineMotionController {
  setActiveIndex(idx: number): void;
  destroy(): void;
}

function easePenStroke(t: number): number {
  // Deliberate fountain-pen cadence: smooth start, steady glide, crisp deceleration settle
  const clamped = Math.max(0, Math.min(1, t));
  return clamped < 0.5
    ? 4 * clamped * clamped * clamped
    : 1 - Math.pow(-2 * clamped + 2, 3) / 2;
}

export function initAgenticPipeline(root: HTMLElement | null): PipelineMotionController {
  const noop: PipelineMotionController = { setActiveIndex: () => {}, destroy: () => {} };
  if (!root) return noop;

  const railWrap = root.querySelector<HTMLElement>(".pipeline-rail-wrap");
  const svg = root.querySelector<SVGSVGElement>("#pipeline-connector-svg");
  const ghostPath = root.querySelector<SVGPathElement>("#pipeline-pen-ghost");
  const penPath = root.querySelector<SVGPathElement>("#pipeline-pen-path");
  const activePath = root.querySelector<SVGPathElement>("#pipeline-active-path");
  const ticksGroup = root.querySelector<SVGGElement>("#pipeline-ticks-group");
  const waypointsGroup = root.querySelector<SVGGElement>("#pipeline-waypoints-group");
  const penHalo = root.querySelector<SVGCircleElement>("#pipeline-pen-halo");
  const penTip = root.querySelector<SVGCircleElement>("#pipeline-pen-tip");
  const nodes = Array.from(root.querySelectorAll<HTMLButtonElement>("[data-pipeline-stage]"));

  if (!railWrap || !svg || !ghostPath || !penPath || !activePath || !ticksGroup || !waypointsGroup || !nodes.length) {
    return noop;
  }

  const SVG_NS = "http://www.w3.org/2000/svg";
  const reduced = prefersReducedMotion();
  let activeIndex = 0;
  let hasTriggered = false;
  let isDrawComplete = false;
  let rafId = 0;
  let stopFractions: number[] = nodes.map((_, i) => (nodes.length > 1 ? i / (nodes.length - 1) : 0));
  let waypointCircles: SVGCircleElement[] = [];
  let waypointRings: SVGCircleElement[] = [];
  let tickLines: SVGLineElement[] = [];

  const updateActivePath = (animate: boolean) => {
    const frac = stopFractions[Math.max(0, Math.min(stopFractions.length - 1, activeIndex))] ?? 0;
    activePath.style.transition = animate && !reduced ? "stroke-dashoffset 420ms cubic-bezier(0.22, 1, 0.36, 1)" : "none";
    if (!isDrawComplete && !reduced) {
      activePath.style.strokeDashoffset = "1";
    } else {
      activePath.style.strokeDashoffset = String(Math.max(0, 1 - frac));
    }
    waypointCircles.forEach((c, i) => {
      c.dataset.active = String(i === activeIndex);
      c.dataset.passed = String(i <= activeIndex);
    });
    waypointRings.forEach((r, i) => {
      r.dataset.active = String(i === activeIndex);
    });
  };

  const buildGeometry = () => {
    const isMobileRail = window.innerWidth <= 860;
    const layerRect = svg.parentElement?.getBoundingClientRect();
    const wrapRect = railWrap.getBoundingClientRect();
    if (!layerRect || layerRect.width < 10 || layerRect.height < 10) return;

    const w = Math.max(24, Math.round(layerRect.width));
    const h = Math.max(24, Math.round(layerRect.height));
    svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
    svg.setAttribute("width", String(w));
    svg.setAttribute("height", String(h));

    const pts: Array<{ x: number; y: number; tickX: number; tickY: number }> = [];

    if (!isMobileRail) {
      // Desktop horizontal pen rail directly beneath the 5 stage cards
      const baseY = Math.round(h * 0.62);
      nodes.forEach((node) => {
        const r = node.getBoundingClientRect();
        const cx = Math.max(12, Math.min(w - 12, r.left - layerRect.left + r.width / 2));
        pts.push({ x: cx, y: baseY, tickX: cx, tickY: 2 });
      });
    } else {
      // Mobile vertical editorial pen spine inside the left 34px gutter connecting all 5 stages
      const spineX = Math.round(w * 0.46);
      nodes.forEach((node) => {
        const r = node.getBoundingClientRect();
        const cy = Math.max(12, Math.min(h - 12, r.top - wrapRect.top + r.height / 2));
        pts.push({ x: spineX, y: cy, tickX: w - 2, tickY: cy });
      });
    }

    if (pts.length < 2) return;

    // Construct continuous calligraphic cubic Bezier path passing smoothly through all 5 stage anchors
    let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      if (!isMobileRail) {
        const dx = p1.x - p0.x;
        const arc = i % 2 === 0 ? -4.5 : 4.2;
        const c1x = p0.x + dx * 0.34;
        const c1y = p0.y + arc;
        const c2x = p0.x + dx * 0.66;
        const c2y = p1.y - arc * 0.55;
        d += ` C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
      } else {
        const dy = p1.y - p0.y;
        const sway = i % 2 === 0 ? -3.4 : 3.4;
        const c1x = p0.x + sway;
        const c1y = p0.y + dy * 0.35;
        const c2x = p1.x - sway * 0.5;
        const c2y = p0.y + dy * 0.65;
        d += ` C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
      }
    }

    ghostPath.setAttribute("d", d);
    penPath.setAttribute("d", d);
    activePath.setAttribute("d", d);

    // Measure exact normalized arc fractions for each stage waypoint
    const totalSpan = isMobileRail
      ? Math.max(1, pts[pts.length - 1].y - pts[0].y)
      : Math.max(1, pts[pts.length - 1].x - pts[0].x);
    stopFractions = pts.map((p) => {
      const delta = isMobileRail ? p.y - pts[0].y : p.x - pts[0].x;
      return Math.max(0, Math.min(1, delta / totalSpan));
    });

    // Rebuild anchor ticks and waypoint nodes aligned to exact card coordinates
    ticksGroup.replaceChildren();
    waypointsGroup.replaceChildren();
    tickLines = [];
    waypointCircles = [];
    waypointRings = [];

    pts.forEach((p, i) => {
      const tick = document.createElementNS(SVG_NS, "line");
      tick.setAttribute("x1", p.x.toFixed(1));
      tick.setAttribute("y1", p.y.toFixed(1));
      tick.setAttribute("x2", p.tickX.toFixed(1));
      tick.setAttribute("y2", p.tickY.toFixed(1));
      tick.setAttribute("class", "pipeline-anchor-tick");
      tick.dataset.reached = String(isDrawComplete || reduced);
      ticksGroup.appendChild(tick);
      tickLines.push(tick);

      const ring = document.createElementNS(SVG_NS, "circle");
      ring.setAttribute("cx", p.x.toFixed(1));
      ring.setAttribute("cy", p.y.toFixed(1));
      ring.setAttribute("r", "7.5");
      ring.setAttribute("class", "pipeline-waypoint-ring");
      ring.dataset.active = String(i === activeIndex);
      ring.dataset.reached = String(isDrawComplete || reduced);
      waypointsGroup.appendChild(ring);
      waypointRings.push(ring);

      const dot = document.createElementNS(SVG_NS, "circle");
      dot.setAttribute("cx", p.x.toFixed(1));
      dot.setAttribute("cy", p.y.toFixed(1));
      dot.setAttribute("r", "3.8");
      dot.setAttribute("class", "pipeline-waypoint-dot");
      dot.dataset.active = String(i === activeIndex);
      dot.dataset.passed = String(i <= activeIndex);
      dot.dataset.reached = String(isDrawComplete || reduced);
      waypointsGroup.appendChild(dot);
      waypointCircles.push(dot);
    });

    if (isDrawComplete || reduced) {
      penPath.style.strokeDashoffset = "0";
      ghostPath.style.opacity = "0.28";
      if (penTip) penTip.setAttribute("opacity", "0");
      if (penHalo) penHalo.setAttribute("opacity", "0");
      nodes.forEach((n) => (n.dataset.stageRevealed = "true"));
      root.dataset.penDrawn = "true";
      updateActivePath(false);
    } else {
      penPath.style.strokeDashoffset = "1";
      activePath.style.strokeDashoffset = "1";
      ghostPath.style.opacity = "0";
      if (penTip) {
        penTip.setAttribute("cx", pts[0].x.toFixed(1));
        penTip.setAttribute("cy", pts[0].y.toFixed(1));
        penTip.setAttribute("opacity", "0");
      }
      if (penHalo) {
        penHalo.setAttribute("cx", pts[0].x.toFixed(1));
        penHalo.setAttribute("cy", pts[0].y.toFixed(1));
        penHalo.setAttribute("opacity", "0");
      }
    }
  };

  const runPenDrawAnimation = () => {
    if (hasTriggered) return;
    hasTriggered = true;
    buildGeometry();

    if (reduced) {
      isDrawComplete = true;
      buildGeometry();
      return;
    }

    const totalLen = typeof penPath.getTotalLength === "function" ? penPath.getTotalLength() : 0;
    const durationMs = 1480;
    const startDelayMs = 260; // Coordinate smoothly right after the heading brush stroke begins
    const startStamp = performance.now() + startDelayMs;
    root.dataset.penDrawing = "true";

    const step = (now: number) => {
      if (now < startStamp) {
        rafId = requestAnimationFrame(step);
        return;
      }
      const raw = Math.min(1, (now - startStamp) / durationMs);
      const eased = easePenStroke(raw);
      penPath.style.strokeDashoffset = String(Math.max(0, 1 - eased));
      ghostPath.style.opacity = String(Math.min(0.28, raw * 0.45));

      if (totalLen > 0 && penTip && penHalo) {
        const pt = penPath.getPointAtLength(eased * totalLen);
        penTip.setAttribute("cx", pt.x.toFixed(1));
        penTip.setAttribute("cy", pt.y.toFixed(1));
        penHalo.setAttribute("cx", pt.x.toFixed(1));
        penHalo.setAttribute("cy", pt.y.toFixed(1));
        // Fade tip in immediately at stroke start, gently lift off at finish
        const tipAlpha = raw < 0.06 ? raw / 0.06 : raw > 0.9 ? (1 - raw) / 0.1 : 1;
        penTip.setAttribute("opacity", tipAlpha.toFixed(3));
        penHalo.setAttribute("opacity", (tipAlpha * 0.34).toFixed(3));
      }

      // Light up each stage waypoint & settle its stage card cleanly as the pen stroke reaches it
      stopFractions.forEach((frac, i) => {
        if (eased + 0.015 >= frac) {
          if (waypointCircles[i]) waypointCircles[i].dataset.reached = "true";
          if (waypointRings[i]) waypointRings[i].dataset.reached = "true";
          if (tickLines[i]) tickLines[i].dataset.reached = "true";
          if (nodes[i]) nodes[i].dataset.stageRevealed = "true";
        }
      });

      if (raw < 1) {
        rafId = requestAnimationFrame(step);
      } else {
        isDrawComplete = true;
        root.dataset.penDrawing = "false";
        root.dataset.penDrawn = "true";
        penPath.style.strokeDashoffset = "0";
        if (penTip) penTip.setAttribute("opacity", "0");
        if (penHalo) penHalo.setAttribute("opacity", "0");
        nodes.forEach((n) => (n.dataset.stageRevealed = "true"));
        waypointCircles.forEach((c) => (c.dataset.reached = "true"));
        waypointRings.forEach((r) => (r.dataset.reached = "true"));
        tickLines.forEach((t) => (t.dataset.reached = "true"));
        updateActivePath(true);
      }
    };

    rafId = requestAnimationFrame(step);
  };

  buildGeometry();

  const ro = new ResizeObserver(() => {
    buildGeometry();
  });
  ro.observe(railWrap);

  const observeTarget = root.closest("section") || root;
  let io: IntersectionObserver | null = null;
  if (reduced) {
    isDrawComplete = true;
    hasTriggered = true;
    buildGeometry();
  } else if ("IntersectionObserver" in window) {
    io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          io?.disconnect();
          io = null;
          runPenDrawAnimation();
        }
      },
      { threshold: 0.22 }
    );
    io.observe(observeTarget);
  } else {
    runPenDrawAnimation();
  }

  return {
    setActiveIndex(idx: number) {
      activeIndex = Math.max(0, Math.min(nodes.length - 1, idx));
      updateActivePath(true);
    },
    destroy() {
      cancelAnimationFrame(rafId);
      io?.disconnect();
      ro.disconnect();
    },
  };
}

/* ---------------------------------------------------------------------------
   5. COLOR FLOOD CHAPTERS & 6. BRUSHSTROKE PEN REVEALS
   --------------------------------------------------------------------------- */
export function initEditorialReveals(): void {
  const chapters = document.querySelectorAll<HTMLElement>("[data-color-flood]");
  const brushes = document.querySelectorAll<SVGSVGElement>(".brush-reveal");
  const reduced = prefersReducedMotion();

  const animateBrush = (svg: SVGSVGElement) => {
    if (svg.dataset.drawn === "true") return;
    svg.dataset.drawn = "true";
    const path = svg.querySelector<SVGPathElement>("path");
    const core = svg.querySelector<SVGCircleElement>(".brush-tip-core");
    const halo = svg.querySelector<SVGCircleElement>(".brush-tip-halo");
    if (!path) return;
    if (reduced || typeof path.getTotalLength !== "function") {
      path.style.strokeDashoffset = "0";
      if (core) core.setAttribute("opacity", "0");
      if (halo) halo.setAttribute("opacity", "0");
      return;
    }

    const len = path.getTotalLength();
    const start = performance.now();
    const dur = 860;
    const frame = (now: number) => {
      const raw = Math.min(1, (now - start) / dur);
      const eased = easePenStroke(raw);
      path.style.strokeDashoffset = String(Math.max(0, 1 - eased));
      if (core && halo && len > 0) {
        const pt = path.getPointAtLength(eased * len);
        core.setAttribute("cx", pt.x.toFixed(1));
        core.setAttribute("cy", pt.y.toFixed(1));
        halo.setAttribute("cx", pt.x.toFixed(1));
        halo.setAttribute("cy", pt.y.toFixed(1));
        const a = raw < 0.08 ? raw / 0.08 : raw > 0.88 ? (1 - raw) / 0.12 : 1;
        core.setAttribute("opacity", a.toFixed(3));
        halo.setAttribute("opacity", (a * 0.35).toFixed(3));
      }
      if (raw < 1) {
        requestAnimationFrame(frame);
      } else {
        path.style.strokeDashoffset = "0";
        if (core) core.setAttribute("opacity", "0");
        if (halo) halo.setAttribute("opacity", "0");
      }
    };
    requestAnimationFrame(frame);
  };

  if (reduced) {
    chapters.forEach((el) => (el.dataset.flooded = "true"));
    brushes.forEach((svg) => animateBrush(svg));
    return;
  }

  const io = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const el = entry.target as HTMLElement;
        if (el.hasAttribute("data-color-flood")) {
          el.dataset.flooded = "true";
          io.unobserve(el);
        }
        if (el.classList.contains("brush-reveal")) {
          animateBrush(el as unknown as SVGSVGElement);
          io.unobserve(el);
        }
      }
    },
    { threshold: 0.22 }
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

/* ---------------------------------------------------------------------------
   11. V8.2 OPENING CHOREOGRAPHY — Non-Blocking First-Frame Reveal
   --------------------------------------------------------------------------- */
export function initOpeningChoreography(): void {
  const root = document.documentElement;
  if (prefersReducedMotion()) {
    root.classList.remove("motion-armed");
    root.classList.add("motion-ready");
    return;
  }
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      root.classList.add("motion-ready");
    });
  });
}

/* ---------------------------------------------------------------------------
   12. SCROLL-RESPONSIVE HEADER + 2PX VERMILION PLAYHEAD PROGRESS BAR
   --------------------------------------------------------------------------- */
export function initScrollHeaderAndProgress(): void {
  const header = document.getElementById("site-header");
  const bar = document.getElementById("scroll-progress-bar");
  if (!header && !bar) return;

  let scheduled = false;
  const update = () => {
    scheduled = false;
    const scrollY = window.scrollY || window.pageYOffset || 0;
    if (header) {
      header.dataset.scrolled = scrollY > 18 ? "true" : "false";
    }
    if (bar) {
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      const ratio = docHeight > 0 ? Math.max(0, Math.min(1, scrollY / docHeight)) : 0;
      bar.style.setProperty("--scroll-progress", ratio.toFixed(4));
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
   13. SUBTLE HERO DEPTH PARALLAX (Desktop Only, Non-Blocking)
   --------------------------------------------------------------------------- */
export function initHeroParallaxDesktop(): void {
  if (prefersReducedMotion() || isCoarsePointer() || window.innerWidth < 1024) return;
  const hero = document.getElementById("hero");
  const stage = document.getElementById("hero-stage-parallax");
  if (!hero || !stage) return;

  let scheduled = false;
  const update = () => {
    scheduled = false;
    const rect = hero.getBoundingClientRect();
    if (rect.bottom < 0 || rect.top > window.innerHeight) return;
    const progress = Math.max(0, Math.min(1, -rect.top / Math.max(1, rect.height)));
    const offset = progress * 18;
    stage.style.transform = `translate3d(0, ${offset.toFixed(1)}px, 0)`;
  };

  const onScroll = () => {
    if (!scheduled) {
      scheduled = true;
      requestAnimationFrame(update);
    }
  };

  window.addEventListener("scroll", onScroll, { passive: true });
  update();
}

/* ---------------------------------------------------------------------------
   14. MAGNETIC PRIMARY CTA MICRO-INTERACTION (Fine Pointer Desktop Only)
   --------------------------------------------------------------------------- */
export function initMagneticButtons(): void {
  if (prefersReducedMotion() || isCoarsePointer()) return;
  const buttons = Array.from(document.querySelectorAll<HTMLElement>("[data-magnetic]"));
  for (const btn of buttons) {
    btn.addEventListener("pointermove", (ev: PointerEvent) => {
      if (ev.pointerType !== "mouse") return;
      const rect = btn.getBoundingClientRect();
      const dx = (ev.clientX - (rect.left + rect.width / 2)) / (rect.width / 2);
      const dy = (ev.clientY - (rect.top + rect.height / 2)) / (rect.height / 2);
      const mx = Math.max(-5, Math.min(5, dx * 5));
      const my = Math.max(-4, Math.min(4, dy * 4));
      btn.style.transform = `translate3d(${mx.toFixed(1)}px, ${my.toFixed(1)}px, 0)`;
    });
    btn.addEventListener("pointerleave", () => {
      btn.style.transform = "";
    });
  }
}

/* ---------------------------------------------------------------------------
   15. SECTION-BY-SECTION ONE-SHOT CHOREOGRAPHY + CLOSING PEN FLOURISH
   --------------------------------------------------------------------------- */
export function initSectionChoreography(): void {
  const reduced = prefersReducedMotion();
  const targets = Array.from(document.querySelectorAll<HTMLElement>("[data-reveal], [data-reveal-stagger]"));
  const flourishSvg = document.getElementById("closing-flourish-svg") as SVGSVGElement | null;

  const animateFlourish = (svg: SVGSVGElement | null) => {
    if (!svg || svg.dataset.drawn === "true") return;
    svg.dataset.drawn = "true";
    const path = svg.querySelector<SVGPathElement>(".closing-flourish-path");
    const tip = svg.querySelector<SVGCircleElement>(".closing-flourish-tip");
    const halo = svg.querySelector<SVGCircleElement>(".closing-flourish-halo");
    if (!path) return;
    if (reduced || typeof path.getTotalLength !== "function") {
      path.style.strokeDashoffset = "0";
      if (tip) tip.setAttribute("opacity", "0");
      if (halo) halo.setAttribute("opacity", "0");
      return;
    }

    const totalLen = path.getTotalLength();
    const start = performance.now();
    const dur = 920;
    const step = (now: number) => {
      const raw = Math.min(1, (now - start) / dur);
      const eased = easePenStroke(raw);
      path.style.strokeDashoffset = String(Math.max(0, 1 - eased));
      if (tip && halo && totalLen > 0) {
        const pt = path.getPointAtLength(eased * totalLen);
        tip.setAttribute("cx", pt.x.toFixed(1));
        tip.setAttribute("cy", pt.y.toFixed(1));
        halo.setAttribute("cx", pt.x.toFixed(1));
        halo.setAttribute("cy", pt.y.toFixed(1));
        const alpha = raw < 0.08 ? raw / 0.08 : raw > 0.88 ? (1 - raw) / 0.12 : 1;
        tip.setAttribute("opacity", alpha.toFixed(3));
        halo.setAttribute("opacity", (alpha * 0.34).toFixed(3));
      }
      if (raw < 1) {
        requestAnimationFrame(step);
      } else {
        path.style.strokeDashoffset = "0";
        if (tip) tip.setAttribute("opacity", "0");
        if (halo) halo.setAttribute("opacity", "0");
      }
    };
    requestAnimationFrame(step);
  };

  if (reduced || !("IntersectionObserver" in window)) {
    targets.forEach((el) => (el.dataset.inview = "true"));
    animateFlourish(flourishSvg);
    return;
  }

  const io = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const el = entry.target as HTMLElement;
        el.dataset.inview = "true";
        if (flourishSvg && el.contains(flourishSvg)) {
          window.setTimeout(() => animateFlourish(flourishSvg), 180);
        }
        io.unobserve(el);
      }
    },
    { threshold: 0.14, rootMargin: "0px 0px -32px 0px" }
  );

  targets.forEach((el) => io.observe(el));

  // Dedicated heading-anchored observer so the Get Bayan Studio pen line draws reliably
  // as soon as the heading enters the viewport on tall mobile or desktop screens.
  if (flourishSvg) {
    const flourishTrigger = flourishSvg.closest<HTMLElement>(".install-heading-lockup") || flourishSvg;
    const fio = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          window.setTimeout(() => animateFlourish(flourishSvg), 140);
          fio.unobserve(entry.target);
        }
      },
      { threshold: 0.2, rootMargin: "0px 0px -20px 0px" },
    );
    fio.observe(flourishTrigger);
  }
}

/* ---------------------------------------------------------------------------
   16. INTERACTIVE ANIMATED SVG HYBRID PRIVACY DATA-BOUNDARY SCHEMATIC
   --------------------------------------------------------------------------- */
export function initPrivacyFlowDiagram(): void {
  const card = document.getElementById("privacy-flow-card");
  if (!card) return;
  const statusEl = document.getElementById("privacy-flow-status");
  const modeBtns = Array.from(document.querySelectorAll<HTMLButtonElement>("[data-privacy-mode]"));
  const reduced = prefersReducedMotion();

  const setMode = (mode: "cloud" | "offline") => {
    card.dataset.flowMode = mode;
    modeBtns.forEach((btn) => {
      const active = btn.dataset.privacyMode === mode;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", String(active));
    });
    if (statusEl) {
      statusEl.textContent =
        mode === "cloud"
          ? "0 bytes video uploaded · Consented 16 kHz mono audio only"
          : "100% Offline Desktop Mode · Zero network audio · Local Whisper + NLLB";
    }
  };

  modeBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      setMode(btn.dataset.privacyMode === "offline" ? "offline" : "cloud");
    });
  });

  if (reduced || !("IntersectionObserver" in window)) {
    card.dataset.drawn = "true";
    return;
  }

  const io = new IntersectionObserver(
    (entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        card.dataset.drawn = "true";
        io.disconnect();
      }
    },
    { threshold: 0.2 }
  );
  io.observe(card);
}

/* ---------------------------------------------------------------------------
   17. INTERACTIVE MULTILINGUAL RTL/LTR SCRIPT ASSEMBLY STAGE
   --------------------------------------------------------------------------- */
interface LangPreviewSpec {
  id: string;
  sourceLabel: string;
  sourceText: string;
  sourceLang: string;
  sourceDir: "rtl" | "ltr";
  targetLabel: string;
  targetText: string;
  targetLang: string;
  targetDir: "rtl" | "ltr";
  meta: string;
  shapingNote: string;
  statusLabel: string;
  statusClass: "status-ok" | "status-warn";
}

const LANG_PREVIEWS: Record<string, LangPreviewSpec> = {
  ar: {
    id: "ar",
    sourceLabel: "Source transcript · Modern Standard Arabic",
    sourceText: "ولد الإمام ابن تيمية في مدينة حران عام 661 للهجرة",
    sourceLang: "ar",
    sourceDir: "rtl",
    targetLabel: "Subtitle output · English & Bangla ready",
    targetText: "Imam Ibn Taymiyyah was born in the city of Harran in 661 AH.",
    targetLang: "en",
    targetDir: "ltr",
    meta: "RTL HarfBuzz · 00:04.20 · 14.8 CPS",
    shapingNote: "Zero letter-spacing drift · Connected Arabic ligatures preserved on Canvas & Android Media3",
    statusLabel: "Verified primary",
    statusClass: "status-ok",
  },
  bn: {
    id: "bn",
    sourceLabel: "Source transcript · Bengali (বাংলা)",
    sourceText: "আধুনিক বাংলা ভিডিওর জন্য নির্ভুল সাবটাইটেল ও ইংরেজি অনুবাদ",
    sourceLang: "bn",
    sourceDir: "ltr",
    targetLabel: "Subtitle output · Natural English",
    targetText: "Accurate subtitles and natural English translation for modern Bengali video.",
    targetLang: "en",
    targetDir: "ltr",
    meta: "Bangla Script Guard · 00:06.10 · 15.2 CPS",
    shapingNote: "Native Bengali Unicode verification prevents Devanagari drift on noisy audio",
    statusLabel: "Benchmarked",
    statusClass: "status-ok",
  },
  ur: {
    id: "ur",
    sourceLabel: "Source transcript · Urdu (اردو)",
    sourceText: "اردو ویڈیو کے لیے درست انگریزی سب ٹائٹلز اور وقت کی ہم آہنگی",
    sourceLang: "ur",
    sourceDir: "rtl",
    targetLabel: "Subtitle output · Natural English",
    targetText: "Accurate English subtitles and tight timing alignment for Urdu video.",
    targetLang: "en",
    targetDir: "ltr",
    meta: "RTL Urdu Guard · 00:08.40 · 14.4 CPS",
    shapingNote: "Explicit Urdu decoding keeps Perso-Arabic script distinct from Hindi",
    statusLabel: "Benchmarked",
    statusClass: "status-ok",
  },
  fa: {
    id: "fa",
    sourceLabel: "Source transcript · Persian (فارسی)",
    sourceText: "زیرنویس دقیق فارسی و ترجمه طبیعی انگلیسی روی دستگاه شما",
    sourceLang: "fa",
    sourceDir: "rtl",
    targetLabel: "Subtitle output · Natural English",
    targetText: "Clean Persian captions and natural English translation rendered on your device.",
    targetLang: "en",
    targetDir: "ltr",
    meta: "RTL Persian · 00:11.05 · 15.6 CPS",
    shapingNote: "True RTL glyph shaping with human-review guidance for fast colloquial speech",
    statusLabel: "Review advised",
    statusClass: "status-warn",
  },
  en: {
    id: "en",
    sourceLabel: "Source transcript · English",
    sourceText: "Keep your original video on your device while generating natural Bangla subtitles.",
    sourceLang: "en",
    sourceDir: "ltr",
    targetLabel: "Subtitle output · Bangladeshi Bangla (বাংলা)",
    targetText: "মূল ভিডিও আপনার ডিভাইসেই রাখুন এবং স্বাভাবিক বাংলা সাবটাইটেল তৈরি করুন।",
    targetLang: "bn",
    targetDir: "ltr",
    meta: "EN → বাংলা · 00:03.80 · 13.9 CPS",
    shapingNote: "Direct any-language → Bangla (bn-BD) pipeline with Bengali font shaping on Web, Android & Windows",
    statusLabel: "Verified live",
    statusClass: "status-ok",
  },
};

export function initLanguageAssemblyStage(): void {
  const stage = document.getElementById("lang-assembly-stage");
  if (!stage) return;

  const tabs = Array.from(stage.querySelectorAll<HTMLButtonElement>("[data-lang-preview]"));
  const metaEl = document.getElementById("lang-stage-meta");
  const srcLabel = document.getElementById("lang-source-label");
  const srcViewport = document.getElementById("lang-source-viewport");
  const srcText = document.getElementById("lang-source-text");
  const tgtLabel = document.getElementById("lang-target-label");
  const tgtViewport = document.getElementById("lang-target-viewport");
  const tgtText = document.getElementById("lang-target-text");
  const shapingNote = document.getElementById("lang-shaping-note");
  const statusPill = document.getElementById("lang-status-pill");
  const reduced = prefersReducedMotion();

  const triggerWipe = (viewport: HTMLElement | null, dir: "rtl" | "ltr") => {
    if (!viewport || reduced) return;
    viewport.removeAttribute("data-wiping");
    void viewport.offsetWidth;
    viewport.dataset.wiping = dir;
  };

  const selectScript = (id: string, animate: boolean) => {
    const spec = LANG_PREVIEWS[id] || LANG_PREVIEWS.ar;
    stage.dataset.activeScript = spec.id;

    tabs.forEach((t) => {
      const active = t.dataset.langPreview === spec.id;
      t.classList.toggle("active", active);
      t.setAttribute("aria-selected", String(active));
    });

    if (metaEl) metaEl.textContent = spec.meta;
    if (srcLabel) srcLabel.textContent = spec.sourceLabel;
    if (srcText) {
      srcText.textContent = spec.sourceText;
      srcText.lang = spec.sourceLang;
      srcText.dir = spec.sourceDir;
    }
    if (tgtLabel) tgtLabel.textContent = spec.targetLabel;
    if (tgtText) {
      tgtText.textContent = spec.targetText;
      tgtText.lang = spec.targetLang;
      tgtText.dir = spec.targetDir;
    }
    if (shapingNote) shapingNote.textContent = spec.shapingNote;
    if (statusPill) {
      statusPill.textContent = spec.statusLabel;
      statusPill.className = `status-tag ${spec.statusClass}`;
    }

    if (animate) {
      triggerWipe(srcViewport, spec.sourceDir);
      triggerWipe(tgtViewport, spec.targetDir);
    }
  };

  tabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      selectScript(tab.dataset.langPreview || "ar", true);
    });
  });
}

/* ---------------------------------------------------------------------------
   18. SMOOTH WAAPI ACCORDION HEIGHT & OPACITY ANIMATION (#faq)
   --------------------------------------------------------------------------- */
export function initSmoothAccordions(): void {
  const detailsList = Array.from(document.querySelectorAll<HTMLDetailsElement>("#faq details"));
  if (!detailsList.length || prefersReducedMotion()) return;

  for (const details of detailsList) {
    const summary = details.querySelector<HTMLElement>("summary");
    const content = details.querySelector<HTMLElement>(".faq-answer");
    if (!summary || !content || typeof content.animate !== "function") continue;

    let anim: Animation | null = null;
    let isClosing = false;
    let isExpanding = false;

    summary.addEventListener("click", (ev) => {
      ev.preventDefault();
      if (isClosing || !details.open) {
        if (anim) anim.cancel();
        isClosing = false;
        isExpanding = true;
        details.open = true;
        const endH = content.scrollHeight;
        anim = content.animate(
          [
            { height: "0px", opacity: 0 },
            { height: `${endH}px`, opacity: 1 },
          ],
          { duration: 300, easing: "cubic-bezier(0.22, 1, 0.36, 1)" }
        );
        anim.onfinish = () => {
          isExpanding = false;
          anim = null;
        };
      } else if (isExpanding || details.open) {
        if (anim) anim.cancel();
        isExpanding = false;
        isClosing = true;
        const startH = content.offsetHeight;
        anim = content.animate(
          [
            { height: `${startH}px`, opacity: 1 },
            { height: "0px", opacity: 0 },
          ],
          { duration: 240, easing: "cubic-bezier(0.22, 1, 0.36, 1)" }
        );
        anim.onfinish = () => {
          details.open = false;
          isClosing = false;
          anim = null;
        };
      }
    });
  }
}

/* ---------------------------------------------------------------------------
   19. 2PX VERMILION MONITOR BEFORE/AFTER CURTAIN WIPE
   --------------------------------------------------------------------------- */
export function triggerMonitorWipe(canvasEl: HTMLElement | null): void {
  if (!canvasEl || prefersReducedMotion()) return;
  canvasEl.dataset.wiping = "false";
  void canvasEl.offsetWidth;
  canvasEl.dataset.wiping = "true";
  window.setTimeout(() => {
    canvasEl.dataset.wiping = "false";
  }, 440);
}
