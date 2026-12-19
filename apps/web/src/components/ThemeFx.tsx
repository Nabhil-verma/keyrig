import { useEffect, useRef } from "react";
import { useSettings } from "../stores/settings";
import {
  addParticles,
  clampFxStep,
  createClickParticles,
  easeOut,
  followStep,
  fxRandom,
  getClickFx,
  getCursorFx,
  glowOpacity,
  orbitAngle,
  pruneParticles,
  sampleTrail,
  springStep,
  toRgba,
  type FxParticle,
  type FxSample,
} from "../lib/fx";
import type { PaletteId } from "../lib/palettes";

const EXCLUDED_SELECTOR = "input, textarea, select, [contenteditable], [data-fx='off']";
const CONTROL_SELECTOR =
  "button:not(:disabled), a[href], [role='button']:not([aria-disabled='true']), [role='tab'], [role='radio'], [role='link'], summary";

function closestElement(target: EventTarget | null, selector: string): Element | null {
  return target instanceof Element ? target.closest(selector) : null;
}

function approach(current: number, target: number, dtMs: number, tauMs: number): number {
  if (dtMs <= 0) {
    return current;
  }
  return current + (target - current) * (1 - Math.exp(-dtMs / tauMs));
}

function drawRing(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  lineWidth: number,
  colour: string,
): void {
  ctx.strokeStyle = colour;
  ctx.lineWidth = lineWidth;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.stroke();
}

/** A four-point star centred at x, y. */
function drawStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  outer: number,
  inner: number,
  rotation: number,
  colour: string,
): void {
  ctx.fillStyle = colour;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const radius = i % 2 === 0 ? outer : inner;
    const angle = rotation + (i * Math.PI) / 4;
    const px = x + Math.cos(angle) * radius;
    const py = y + Math.sin(angle) * radius;
    if (i === 0) {
      ctx.moveTo(px, py);
    } else {
      ctx.lineTo(px, py);
    }
  }
  ctx.closePath();
  ctx.fill();
}

/**
 * One canvas for the cursor and click effects (BR-02, UX-06).
 * The component never reads styles in the frame loop.
 */
export function ThemeFx() {
  const settings = useSettings();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const colorsRef = useRef({ fx: "#ffffff", violet: "#a5b4fc" });

  // Read --fx-color (and the Aurora violet) when the theme changes only.
  useEffect(() => {
    const root = document.documentElement;
    const readColours = (): void => {
      const styles = getComputedStyle(root);
      colorsRef.current = {
        fx: styles.getPropertyValue("--fx-color").trim() || "#ffffff",
        violet: styles.getPropertyValue("--cyan").trim() || "#a5b4fc",
      };
    };
    readColours();
    if (settings.theme !== "system" || typeof window.matchMedia !== "function") {
      return;
    }
    const query = window.matchMedia("(prefers-color-scheme: light)");
    const onChange = (): void => readColours();
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, [settings.palette, settings.theme, settings.accent]);

  const palette: PaletteId = settings.palette;
  const cursorToggle = settings.cursorFx;
  const clickToggle = settings.clickFx;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }
    const maybeCtx = canvas.getContext("2d");
    if (!maybeCtx) {
      return;
    }
    const ctx: CanvasRenderingContext2D = maybeCtx;

    const cursorSpec = getCursorFx(palette);
    const clickSpec = getClickFx(palette);
    const finePointer =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(hover: hover) and (pointer: fine)").matches;

    let width = 0;
    let height = 0;
    let frame = 0;
    let running = false;
    let lastFrameTime = 0;
    let pointerInside = false;
    let pointerHidden = false;
    let overControl = false;
    let burstCounter = 0;
    const pointer = { x: 0, y: 0 };
    let history: FxSample[] = [];
    let particles: FxParticle[] = [];
    let cursor = { x: 0, y: 0, vx: 0, vy: 0, radius: 0, alpha: 0, initialized: false };
    let pendingTap: { id: number; x: number; y: number; target: EventTarget | null; time: number } | null =
      null;

    const cursorTargetRadius = (): number => {
      switch (cursorSpec.kind) {
        case "ring":
        case "disc":
        case "splitRing":
          return overControl ? cursorSpec.controlRadius : cursorSpec.radius;
        case "ember":
          return overControl ? cursorSpec.controlGlowRadius : cursorSpec.glowRadius;
        case "orbit":
          return overControl ? cursorSpec.controlOrbitRadius : cursorSpec.orbitRadius;
        default:
          return 0;
      }
    };

    const cursorTargetAlpha = (): number => {
      switch (cursorSpec.kind) {
        case "ring":
          return overControl ? cursorSpec.controlOpacity : cursorSpec.opacity;
        case "light":
          return overControl ? cursorSpec.controlOpacity : cursorSpec.opacity;
        case "disc":
          return cursorSpec.opacity;
        default:
          return 1;
      }
    };

    const initCursor = (x: number, y: number): void => {
      cursor = {
        x,
        y,
        vx: 0,
        vy: 0,
        radius: cursorTargetRadius(),
        alpha: cursorTargetAlpha(),
        initialized: true,
      };
    };

    const cursorEnabled = (): boolean =>
      finePointer && cursorSpec.kind !== "none" && settingsRef.current.cursorFx === "on";
    const cursorVisible = (): boolean => cursorEnabled() && pointerInside && !pointerHidden;
    const clickEnabled = (): boolean =>
      clickSpec.kind !== "none" && settingsRef.current.clickFx === "on";

    const resize = (): void => {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(1, window.innerWidth);
      height = Math.max(1, window.innerHeight);
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    };

    const stopAll = (): void => {
      if (frame) {
        cancelAnimationFrame(frame);
      }
      frame = 0;
      running = false;
      lastFrameTime = 0;
      particles = [];
      history = [];
      pendingTap = null;
      pointerInside = false;
      pointerHidden = false;
      cursor.initialized = false;
      if (width > 0 && height > 0) {
        ctx.clearRect(0, 0, width, height);
      }
    };

    function drawCursor(time: number, dtMs: number): boolean {
      const fx = colorsRef.current.fx;
      switch (cursorSpec.kind) {
        case "none":
          return true;
        case "ring": {
          const previousX = cursor.x;
          const previousY = cursor.y;
          const targetRadius = cursorTargetRadius();
          const targetAlpha = cursorTargetAlpha();
          const next = springStep(
            { x: cursor.x, y: cursor.y, vx: cursor.vx, vy: cursor.vy },
            pointer.x,
            pointer.y,
            dtMs / 1000,
            cursorSpec.stiffness,
            cursorSpec.damping,
          );
          cursor.x = next.x;
          cursor.y = next.y;
          cursor.vx = next.vx;
          cursor.vy = next.vy;
          cursor.radius = approach(cursor.radius, targetRadius, dtMs, 60);
          cursor.alpha = approach(cursor.alpha, targetAlpha, dtMs, 60);
          drawRing(ctx, cursor.x, cursor.y, cursor.radius, cursorSpec.lineWidth, toRgba(fx, cursor.alpha));
          const moved = Math.hypot(cursor.x - previousX, cursor.y - previousY);
          return (
            moved < 0.1 &&
            Math.hypot(cursor.x - pointer.x, cursor.y - pointer.y) < 0.1 &&
            Math.abs(cursor.radius - targetRadius) < 0.05 &&
            Math.abs(cursor.alpha - targetAlpha) < 0.001
          );
        }
        case "light": {
          const previousX = cursor.x;
          const previousY = cursor.y;
          const targetAlpha = cursorTargetAlpha();
          cursor.x = followStep(cursor.x, pointer.x, dtMs, cursorSpec.follow);
          cursor.y = followStep(cursor.y, pointer.y, dtMs, cursorSpec.follow);
          cursor.alpha = approach(cursor.alpha, targetAlpha, dtMs, 80);
          const gradient = ctx.createRadialGradient(
            cursor.x,
            cursor.y,
            0,
            cursor.x,
            cursor.y,
            cursorSpec.radius,
          );
          gradient.addColorStop(0, toRgba(fx, cursor.alpha));
          gradient.addColorStop(1, toRgba(fx, 0));
          ctx.fillStyle = gradient;
          ctx.beginPath();
          ctx.arc(cursor.x, cursor.y, cursorSpec.radius, 0, Math.PI * 2);
          ctx.fill();
          const moved = Math.hypot(cursor.x - previousX, cursor.y - previousY);
          return (
            moved < 0.1 &&
            Math.hypot(cursor.x - pointer.x, cursor.y - pointer.y) < 0.1 &&
            Math.abs(cursor.alpha - targetAlpha) < 0.001
          );
        }
        case "dots": {
          history.push({ x: pointer.x, y: pointer.y, t: time });
          while (history.length > 0 && time - (history[0]?.t ?? time) > cursorSpec.lagMs * 3 + 100) {
            history.shift();
          }
          let maxDistance = 0;
          for (let i = cursorSpec.dots.length - 1; i >= 0; i--) {
            const dot = cursorSpec.dots[i];
            if (!dot) {
              continue;
            }
            const at = overControl
              ? { x: pointer.x, y: pointer.y }
              : sampleTrail(history, time - i * cursorSpec.lagMs, pointer);
            ctx.fillStyle = toRgba(fx, dot.opacity);
            ctx.beginPath();
            ctx.arc(at.x, at.y, dot.radius, 0, Math.PI * 2);
            ctx.fill();
            maxDistance = Math.max(maxDistance, Math.hypot(at.x - pointer.x, at.y - pointer.y));
          }
          return maxDistance < 0.1;
        }
        case "ember": {
          cursor.radius = approach(cursor.radius, cursorTargetRadius(), dtMs, 60);
          const glow = glowOpacity(time, cursorSpec.glowMin, cursorSpec.glowMax, cursorSpec.glowCycleMs);
          const gradient = ctx.createRadialGradient(
            pointer.x,
            pointer.y,
            0,
            pointer.x,
            pointer.y,
            cursor.radius,
          );
          gradient.addColorStop(0, toRgba(fx, glow));
          gradient.addColorStop(1, toRgba(fx, 0));
          ctx.fillStyle = gradient;
          ctx.beginPath();
          ctx.arc(pointer.x, pointer.y, cursor.radius, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = toRgba(fx, 0.95);
          ctx.beginPath();
          ctx.arc(pointer.x, pointer.y, cursorSpec.dotRadius, 0, Math.PI * 2);
          ctx.fill();
          return false;
        }
        case "orbit": {
          cursor.radius = approach(cursor.radius, cursorTargetRadius(), dtMs, 60);
          const angle = orbitAngle(time, cursorSpec.orbitMs);
          const x = pointer.x + Math.cos(angle) * cursor.radius;
          const y = pointer.y + Math.sin(angle) * cursor.radius;
          const star = cursorSpec.starRadius;
          drawStar(ctx, x, y, star, star * 0.32, angle, toRgba(fx, 0.95));
          return false;
        }
        case "disc": {
          const previousX = cursor.x;
          const previousY = cursor.y;
          const targetRadius = cursorTargetRadius();
          cursor.x = followStep(cursor.x, pointer.x, dtMs, cursorSpec.follow);
          cursor.y = followStep(cursor.y, pointer.y, dtMs, cursorSpec.follow);
          cursor.radius = approach(cursor.radius, targetRadius, dtMs, 70);
          ctx.fillStyle = toRgba(fx, cursorSpec.opacity);
          ctx.beginPath();
          ctx.arc(cursor.x, cursor.y, cursor.radius, 0, Math.PI * 2);
          ctx.fill();
          const moved = Math.hypot(cursor.x - previousX, cursor.y - previousY);
          return (
            moved < 0.1 &&
            Math.hypot(cursor.x - pointer.x, cursor.y - pointer.y) < 0.1 &&
            Math.abs(cursor.radius - targetRadius) < 0.05
          );
        }
        case "splitRing": {
          const targetRadius = cursorTargetRadius();
          cursor.radius = approach(cursor.radius, targetRadius, dtMs, 60);
          const radius = cursor.radius;
          const gradient = ctx.createLinearGradient(
            pointer.x - radius,
            pointer.y,
            pointer.x + radius,
            pointer.y,
          );
          gradient.addColorStop(0, toRgba(fx, 1));
          gradient.addColorStop(1, toRgba(colorsRef.current.violet, 1));
          ctx.strokeStyle = gradient;
          ctx.lineWidth = cursorSpec.lineWidth;
          ctx.beginPath();
          ctx.arc(pointer.x, pointer.y, radius, 0, Math.PI * 2);
          ctx.stroke();
          return Math.abs(cursor.radius - targetRadius) < 0.05;
        }
      }
    }

    function drawParticles(time: number): void {
      if (particles.length === 0) {
        return;
      }
      const fx = colorsRef.current.fx;
      const violet = colorsRef.current.violet;
      for (const particle of particles) {
        const local = time - particle.bornAt - particle.delayMs;
        if (local < 0 || local >= particle.durationMs) {
          continue;
        }
        const progress = local / particle.durationMs;
        switch (clickSpec.kind) {
          case "ringTwoPhase": {
            if (local <= clickSpec.shrinkMs) {
              const radius =
                clickSpec.startRadius +
                (clickSpec.shrinkRadius - clickSpec.startRadius) * (local / clickSpec.shrinkMs);
              drawRing(ctx, particle.x, particle.y, radius, 1, toRgba(fx, clickSpec.opacity));
            } else {
              const expanded = easeOut((local - clickSpec.shrinkMs) / clickSpec.expandMs);
              const radius =
                clickSpec.shrinkRadius + (clickSpec.endRadius - clickSpec.shrinkRadius) * expanded;
              drawRing(
                ctx,
                particle.x,
                particle.y,
                radius,
                1,
                toRgba(fx, clickSpec.opacity * (1 - expanded)),
              );
            }
            break;
          }
          case "rays": {
            const eased = easeOut(progress);
            const angle =
              ((particle.slot * clickSpec.stepDeg + clickSpec.turnDeg * eased) * Math.PI) / 180;
            const inner =
              clickSpec.innerStart + (clickSpec.innerEnd - clickSpec.innerStart) * eased;
            const outer =
              clickSpec.outerStart + (clickSpec.outerEnd - clickSpec.outerStart) * eased;
            ctx.strokeStyle = toRgba(fx, 0.9 * (1 - progress));
            ctx.lineWidth = clickSpec.width;
            ctx.beginPath();
            ctx.moveTo(particle.x + Math.cos(angle) * inner, particle.y + Math.sin(angle) * inner);
            ctx.lineTo(particle.x + Math.cos(angle) * outer, particle.y + Math.sin(angle) * outer);
            ctx.stroke();
            break;
          }
          case "twoRings": {
            const radius = clickSpec.endRadius * progress;
            const width = clickSpec.startWidth + (clickSpec.endWidth - clickSpec.startWidth) * progress;
            const alpha =
              clickSpec.startOpacity + (clickSpec.endOpacity - clickSpec.startOpacity) * progress;
            drawRing(ctx, particle.x, particle.y, radius, width, toRgba(fx, alpha));
            break;
          }
          case "discRing": {
            const fade =
              local <= clickSpec.discFadeInMs
                ? local / clickSpec.discFadeInMs
                : Math.max(
                    0,
                    1 -
                      (local - clickSpec.discFadeInMs) /
                        Math.max(1, particle.durationMs - clickSpec.discFadeInMs),
                  );
            ctx.fillStyle = toRgba(fx, Math.min(1, fade));
            ctx.beginPath();
            ctx.arc(particle.x, particle.y, clickSpec.discRadius, 0, Math.PI * 2);
            ctx.fill();
            const ringProgress = local / clickSpec.ringMs;
            const ringRadius =
              clickSpec.ringStart +
              (clickSpec.ringEnd - clickSpec.ringStart) * easeOut(ringProgress);
            drawRing(ctx, particle.x, particle.y, ringRadius, 1.5, toRgba(fx, 1 - ringProgress));
            break;
          }
          case "sparks": {
            const seconds = local / 1000;
            const a = fxRandom(particle.seed, 1);
            const b = fxRandom(particle.seed, 2);
            const c = fxRandom(particle.seed, 3);
            const d = fxRandom(particle.seed, 4);
            const angle = ((-90 + (a * 2 - 1) * clickSpec.upAngleDeg) * Math.PI) / 180;
            const speed = clickSpec.minSpeed + b * (clickSpec.maxSpeed - clickSpec.minSpeed);
            const drift = (c * 2 - 1) * clickSpec.sideDrift;
            const radius = clickSpec.minRadius + d * (clickSpec.maxRadius - clickSpec.minRadius);
            const x = particle.x + Math.cos(angle) * speed * seconds + drift * seconds;
            const y =
              particle.y +
              Math.sin(angle) * speed * seconds -
              0.5 * clickSpec.accelUp * seconds * seconds;
            ctx.fillStyle = toRgba(fx, Math.max(0, 1 - progress));
            ctx.beginPath();
            ctx.arc(x, y, radius, 0, Math.PI * 2);
            ctx.fill();
            break;
          }
          case "stars": {
            const jitter = (fxRandom(particle.seed, 1) * 2 - 1) * clickSpec.jitterDeg;
            const base = particle.slot * clickSpec.stepDeg + jitter;
            const travel =
              clickSpec.minTravel +
              fxRandom(particle.seed, 2) * (clickSpec.maxTravel - clickSpec.minTravel);
            const size =
              clickSpec.minSize + fxRandom(particle.seed, 3) * (clickSpec.maxSize - clickSpec.minSize);
            const direction = (base * Math.PI) / 180;
            const distance = travel * easeOut(progress);
            const x = particle.x + Math.cos(direction) * distance;
            const y = particle.y + Math.sin(direction) * distance;
            const rotation = direction + (clickSpec.turnDeg * easeOut(progress) * Math.PI) / 180;
            drawStar(ctx, x, y, size, size * 0.32, rotation, toRgba(fx, 0.95 * (1 - progress)));
            break;
          }
          case "disc": {
            const eased = easeOut(progress);
            const radius = clickSpec.endRadius * eased;
            const alpha =
              clickSpec.startOpacity + (clickSpec.endOpacity - clickSpec.startOpacity) * eased;
            ctx.fillStyle = toRgba(fx, Math.max(0, alpha));
            ctx.beginPath();
            ctx.arc(particle.x, particle.y, radius, 0, Math.PI * 2);
            ctx.fill();
            break;
          }
          case "splitRing": {
            const radius =
              clickSpec.startRadius +
              (clickSpec.endRadius - clickSpec.startRadius) * easeOut(progress);
            const width = clickSpec.startWidth + (clickSpec.endWidth - clickSpec.startWidth) * progress;
            const fade = 1 - progress;
            const gradient = ctx.createLinearGradient(
              particle.x - radius,
              particle.y,
              particle.x + radius,
              particle.y,
            );
            gradient.addColorStop(0, toRgba(fx, fade));
            gradient.addColorStop(1, toRgba(violet, fade));
            ctx.strokeStyle = gradient;
            ctx.lineWidth = width;
            ctx.beginPath();
            ctx.arc(particle.x, particle.y, radius, 0, Math.PI * 2);
            ctx.stroke();
            break;
          }
          case "none":
            break;
        }
      }
    }

    function step(time: number): void {
      frame = 0;
      if (!running) {
        return;
      }
      const dtMs = lastFrameTime === 0 ? 0 : clampFxStep(time - lastFrameTime);
      lastFrameTime = time;
      ctx.clearRect(0, 0, width, height);
      let cursorAtRest = true;
      if (cursorVisible()) {
        if (!cursor.initialized) {
          initCursor(pointer.x, pointer.y);
        }
        cursorAtRest = drawCursor(time, dtMs);
      } else {
        history = [];
      }
      particles = pruneParticles(particles, time);
      drawParticles(time);
      if (particles.length > 0 || !cursorAtRest) {
        frame = requestAnimationFrame(step);
      } else {
        running = false;
        lastFrameTime = 0;
      }
    }

    const schedule = (): void => {
      if (running) {
        return;
      }
      running = true;
      lastFrameTime = 0;
      frame = requestAnimationFrame(step);
    };

    const updatePointer = (event: PointerEvent): void => {
      pointer.x = event.clientX;
      pointer.y = event.clientY;
      pointerHidden = closestElement(event.target, EXCLUDED_SELECTOR) !== null;
      overControl = closestElement(event.target, CONTROL_SELECTOR) !== null;
    };

    const pushHistory = (x: number, y: number, time: number): void => {
      history.push({ x, y, t: time });
      while (history.length > 0 && time - (history[0]?.t ?? time) > 320) {
        history.shift();
      }
    };

    const spawnBurst = (x: number, y: number, target: EventTarget | null): void => {
      if (!clickEnabled() || closestElement(target, EXCLUDED_SELECTOR) !== null) {
        return;
      }
      const now = performance.now();
      const seed = (Math.floor(now) ^ Math.imul(burstCounter++, 0x9e3779b1)) >>> 0;
      const fresh = createClickParticles(palette, x, y, now, seed);
      if (fresh.length === 0) {
        return;
      }
      particles = addParticles(pruneParticles(particles, now), fresh);
      schedule();
    };

    function onPointerMove(event: PointerEvent): void {
      if (pendingTap && event.pointerId === pendingTap.id) {
        if (Math.hypot(event.clientX - pendingTap.x, event.clientY - pendingTap.y) > 10) {
          pendingTap = null;
        }
      }
      if (event.pointerType === "touch" || !finePointer) {
        return;
      }
      updatePointer(event);
      pointerInside = true;
      if (!cursor.initialized) {
        initCursor(pointer.x, pointer.y);
      }
      if (cursorSpec.kind === "dots") {
        pushHistory(pointer.x, pointer.y, performance.now());
      }
      if (cursorEnabled() || particles.length > 0) {
        schedule();
      }
    }

    function onPointerDown(event: PointerEvent): void {
      if (event.button !== 0 || !event.isPrimary) {
        return;
      }
      if (event.pointerType === "touch") {
        pendingTap = {
          id: event.pointerId,
          x: event.clientX,
          y: event.clientY,
          target: event.target,
          time: performance.now(),
        };
        return;
      }
      if (finePointer) {
        updatePointer(event);
        pointerInside = true;
        if (!cursor.initialized) {
          initCursor(pointer.x, pointer.y);
        }
        if (cursorEnabled()) {
          schedule();
        }
      }
      spawnBurst(event.clientX, event.clientY, event.target);
    }

    function finishTap(event: PointerEvent, cancelled: boolean): void {
      if (!pendingTap || event.pointerId !== pendingTap.id) {
        return;
      }
      const tap = pendingTap;
      pendingTap = null;
      if (cancelled) {
        return;
      }
      const now = performance.now();
      const moved = Math.hypot(event.clientX - tap.x, event.clientY - tap.y);
      if (moved <= 10 && now - tap.time <= 600) {
        spawnBurst(tap.x, tap.y, tap.target);
      }
    }

    function onPointerUp(event: PointerEvent): void {
      finishTap(event, false);
    }

    function onPointerCancel(event: PointerEvent): void {
      finishTap(event, true);
    }

    function onPointerOut(event: PointerEvent): void {
      if (event.pointerType === "touch") {
        return;
      }
      if (event.relatedTarget === null) {
        stopAll();
      }
    }

    function onVisibility(): void {
      if (document.hidden) {
        stopAll();
      }
    }

    function onResize(): void {
      resize();
      if (cursorVisible() || particles.length > 0) {
        schedule();
      }
    }

    resize();
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerdown", onPointerDown, { passive: true });
    window.addEventListener("pointerup", onPointerUp, { passive: true });
    window.addEventListener("pointercancel", onPointerCancel, { passive: true });
    window.addEventListener("pointerout", onPointerOut);
    window.addEventListener("blur", stopAll);
    window.addEventListener("resize", onResize);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      if (frame) {
        cancelAnimationFrame(frame);
      }
      frame = 0;
      running = false;
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerCancel);
      window.removeEventListener("pointerout", onPointerOut);
      window.removeEventListener("blur", stopAll);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVisibility);
      if (width > 0 && height > 0) {
        ctx.clearRect(0, 0, width, height);
      }
    };
  }, [palette, cursorToggle, clickToggle]);

  return <canvas ref={canvasRef} className="theme-fx" aria-hidden="true" />;
}
