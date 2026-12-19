import { useEffect, useRef, useState } from "react";
import { shouldAnimateVaultScene, vaultScenePixelRatio } from "../../lib/vaultScene";
import { buildKeyModel } from "../../lib/keyModel";
import { observeSceneTheme, readSceneColours } from "../../lib/sceneTheme";

/**
 * Backlog #10: the first-run and vault-unlock scene.
 *
 * The scene is a small WebGL canvas with low-segment geometry and no shadows.
 * It renders only while the tab is visible and the canvas is on screen. With
 * reduced motion it draws one still frame. three.js loads on demand, so a
 * person who skips the scene pays for no renderer.
 */
export function VaultScene({ onSkip }: { onSkip: () => void }) {
  const host = useRef<HTMLDivElement | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const mount = host.current;
    if (mount === null) {
      return;
    }
    let disposed = false;
    let cleanup: (() => void) | null = null;

    void (async () => {
      try {
        const THREE = await import("three");
        if (disposed) {
          return;
        }

        const measure = (): { width: number; height: number } => ({
          width: Math.max(mount.clientWidth, 240),
          height: Math.max(mount.clientHeight, 160),
        });
        const size = measure();
        const renderer = new THREE.WebGLRenderer({
          antialias: true,
          alpha: true,
          powerPreference: "low-power",
        });
        renderer.setPixelRatio(vaultScenePixelRatio(window.devicePixelRatio || 1));
        renderer.setSize(size.width, size.height, false);
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        // No tone map. The toon ramp draws flat bands, not a photo.
        renderer.toneMapping = THREE.NoToneMapping;
        renderer.domElement.style.display = "block";
        renderer.domElement.style.width = "100%";
        renderer.domElement.style.height = "100%";
        mount.appendChild(renderer.domElement);

        const world = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(34, size.width / size.height, 0.1, 80);
        camera.position.set(0, 0.1, 9);
        camera.lookAt(0, 0, 0);

        const geometries: import("three").BufferGeometry[] = [];
        const materials: import("three").Material[] = [];
        const textures: import("three").Texture[] = [];
        const trackGeometry = (geometry: import("three").BufferGeometry): import("three").BufferGeometry => {
          geometries.push(geometry);
          return geometry;
        };
        const trackMaterial = (material: import("three").Material): import("three").Material => {
          materials.push(material);
          return material;
        };
        const trackTexture = (texture: import("three").Texture): import("three").Texture => {
          textures.push(texture);
          return texture;
        };

        const rig = new THREE.Group();
        world.add(rig);

        let colours = readSceneColours();

        // The same key as the home plate. One model, one look.
        const built = buildKeyModel(
          THREE,
          {
            geometry: trackGeometry,
            material: trackMaterial,
            texture: trackTexture,
          },
          colours,
        );
        const key = built.group;
        rig.add(key);

        // The key fills a share of the canvas, as it does on the home plate.
        const fitScene = (next: { width: number; height: number }): void => {
          const aspect = next.width / next.height;
          camera.aspect = aspect;
          camera.updateProjectionMatrix();
          const half = Math.tan((camera.fov * Math.PI) / 360);
          const visibleW = 2 * camera.position.z * half * aspect;
          const visibleH = 2 * camera.position.z * half;
          const fit = Math.min((visibleW * 0.86) / built.span.x, (visibleH * 0.66) / built.span.y);
          key.scale.setScalar(fit);
          key.position.set(-built.centre.x * fit, -built.centre.y * fit, -built.centre.z * fit);
        };
        fitScene(size);

        const orbitMaterial = trackMaterial(
          new THREE.MeshBasicMaterial({ color: colours.link, transparent: true, opacity: 0.24 }),
        ) as import("three").MeshBasicMaterial;
        const orbit = new THREE.Mesh(
          trackGeometry(new THREE.TorusGeometry(built.span.x * 0.34, 0.006, 4, 96)),
          orbitMaterial,
        );
        orbit.rotation.set(1.1, 0.2, 0.4);
        world.add(orbit);

        // Flat light keeps the key graphic. Bright, glossy light makes it real.
        world.add(new THREE.AmbientLight(0xbcc4d0, 0.55));
        const keyLight = new THREE.DirectionalLight(0xfff4dc, 2.1);
        keyLight.position.set(-2.2, 3.4, 3.4);
        world.add(keyLight);
        const fillLight = new THREE.DirectionalLight(0x6fd8e6, 0.8);
        fillLight.position.set(-3.4, -1.2, 2.2);
        world.add(fillLight);

        rig.rotation.set(-0.04, -0.26, 0.02);

        let frame = 0;
        let running = false;
        let visible = true;
        const motionQuery =
          typeof window.matchMedia === "function"
            ? window.matchMedia("(prefers-reduced-motion: reduce)")
            : null;
        let reduced = motionQuery?.matches ?? false;
        const startedAt = performance.now();

        const setRunning = (next: boolean): void => {
          mount.dataset.running = String(next);
        };
        const render = (): void => renderer.render(world, camera);
        const stopTheme = observeSceneTheme(() => {
          colours = readSceneColours();
          built.updateColours(colours);
          orbitMaterial.color.set(colours.link);
          if (!document.hidden) {
            render();
          }
        });
        // Read the document state each time. A tab that was hidden during load
        // sends no later event, so a snapshot can leave the scene paused.
        const shouldAnimate = (): boolean =>
          !disposed &&
          shouldAnimateVaultScene({ reducedMotion: reduced, hidden: document.hidden, visible });

        const tick = (): void => {
          if (!shouldAnimate()) {
            running = false;
            setRunning(false);
            return;
          }
          const time = (performance.now() - startedAt) / 1000;
          rig.rotation.y = -0.26 + Math.sin(time * 0.24) * 0.16;
          rig.rotation.x = -0.04 + Math.cos(time * 0.18) * 0.04;
          rig.position.y = Math.sin(time * 0.6) * 0.04;
          orbit.rotation.z = 0.4 + time * 0.05;
          render();
          frame = window.requestAnimationFrame(tick);
        };

        const start = (): void => {
          // A sync while the loop runs must not mark the scene as stopped.
          if (running) {
            return;
          }
          if (!shouldAnimate()) {
            setRunning(false);
            return;
          }
          running = true;
          setRunning(true);
          frame = window.requestAnimationFrame(tick);
        };

        const stop = (): void => {
          running = false;
          if (frame !== 0) {
            window.cancelAnimationFrame(frame);
            frame = 0;
          }
          setRunning(false);
        };

        const sync = (): void => {
          if (shouldAnimate()) {
            start();
            return;
          }
          stop();
          if (!document.hidden) {
            render();
          }
        };

        mount.dataset.motion = reduced ? "still" : "full";
        render();
        sync();

        const onVisibility = (): void => {
          sync();
        };
        document.addEventListener("visibilitychange", onVisibility);

        const intersection = new IntersectionObserver(
          (entries) => {
            const entry = entries[0];
            if (entry === undefined) {
              return;
            }
            visible = entry.isIntersecting;
            sync();
          },
          { threshold: 0.02 },
        );
        intersection.observe(mount);

        const onMotion = (): void => {
          reduced = motionQuery?.matches ?? false;
          mount.dataset.motion = reduced ? "still" : "full";
          sync();
        };
        motionQuery?.addEventListener("change", onMotion);

        const onResize = (): void => {
          const next = measure();
          renderer.setSize(next.width, next.height, false);
          fitScene(next);
          if (!running) {
            render();
          }
        };
        const resizeObserver = new ResizeObserver(onResize);
        resizeObserver.observe(mount);

        cleanup = () => {
          stop();
          stopTheme();
          resizeObserver.disconnect();
          intersection.disconnect();
          document.removeEventListener("visibilitychange", onVisibility);
          motionQuery?.removeEventListener("change", onMotion);
          for (const geometry of geometries) {
            geometry.dispose();
          }
          for (const material of materials) {
            material.dispose();
          }
          for (const texture of textures) {
            texture.dispose();
          }
          renderer.dispose();
          renderer.domElement.remove();
        };
      } catch {
        if (!disposed) {
          setFailed(true);
        }
      }
    })();

    return () => {
      disposed = true;
      cleanup?.();
    };
  }, []);

  return (
    <figure className="vault-scene" aria-labelledby="vault-scene-title">
      <div className="vault-scene-head">
        <span className="eyebrow eyebrow--amber">The vault</span>
        <strong id="vault-scene-title">Your key. Your link.</strong>
        <button type="button" className="btn btn--quiet btn--sm vault-scene-skip" onClick={onSkip}>
          Skip the scene
        </button>
      </div>
      <div
        className="vault-scene-canvas"
        ref={host}
        data-fx="off"
        data-failed={failed}
        aria-hidden="true"
      />
      <figcaption>The key and the link follow the theme. The scene stays in this browser.</figcaption>
    </figure>
  );
}
