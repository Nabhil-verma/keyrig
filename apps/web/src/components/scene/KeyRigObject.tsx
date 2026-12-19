import { useEffect, useRef, useState } from "react";
import { buildKeyModel } from "../../lib/keyModel";
import { observeSceneMotion, readSceneMotionReduced } from "../../lib/sceneMotion";
import { observeSceneTheme, readSceneColours } from "../../lib/sceneTheme";

/** The camera sits here, and the key is scaled to a share of the frame. */
const CAMERA_Z = 6;
const KEY_FILL_X = 0.9;
const KEY_FILL_Y = 0.66;
/** The key sits left of centre, as a share of the frame, to leave room right. */
const KEY_SHIFT = 0.03;

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

/** Frame-rate independent easing toward a target. */
const damp = (current: number, target: number, speed: number, delta: number): number =>
  current + (target - current) * (1 - Math.exp(-speed * delta));

/**
 * The hero object: the key as a small, playful 3D charm.
 *
 * The look is deliberately not realistic. A four-step toon ramp gives flat
 * bands of light instead of chrome, so the key reads as a toy. The shape is a
 * short handle, three cyan links, a long shaft and two teeth.
 *
 * The motion is damped, not animated: the pointer eases the rig, the page
 * scroll tilts it, and a slow idle drift keeps it alive. BR-09 applies to the
 * brand mark, not to this object.
 */
export function KeyRigObject() {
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
          width: Math.max(mount.clientWidth, 200),
          height: Math.max(mount.clientHeight, 200),
        });

        const size = measure();
        const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setSize(size.width, size.height, false);
        renderer.toneMapping = THREE.NoToneMapping;
        renderer.domElement.style.width = "100%";
        renderer.domElement.style.height = "100%";
        renderer.domElement.style.display = "block";
        mount.appendChild(renderer.domElement);

        const world = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(34, size.width / size.height, 0.1, 80);
        camera.position.set(0, 0.1, 9);
        camera.lookAt(0, 0, 0);

        const geometries: import("three").BufferGeometry[] = [];
        const materials: import("three").Material[] = [];
        const textures: import("three").Texture[] = [];

        const geo = (geometry: import("three").BufferGeometry): import("three").BufferGeometry => {
          geometries.push(geometry);
          return geometry;
        };
        const mat = (material: import("three").Material): import("three").Material => {
          materials.push(material);
          return material;
        };

        const rig = new THREE.Group();
        world.add(rig);

        let colours = readSceneColours();

        // One model for every scene. The vault scene builds the same key.
        const built = buildKeyModel(
          THREE,
          {
            geometry: geo,
            material: mat,
            texture: (texture) => {
              textures.push(texture);
              return texture;
            },
          },
          colours,
        );
        const key = built.group;
        const { span, centre } = built;
        rig.add(key);
        let keyWidth = span.x;

        // One dotted orbit marks the link. Cyan is always the link (BR-02).
        const orbitCount = 72;
        const orbitPositions = new Float32Array(orbitCount * 3);
        for (let index = 0; index < orbitCount; index += 1) {
          const angle = (index / orbitCount) * Math.PI * 2;
          orbitPositions[index * 3] = Math.cos(angle);
          orbitPositions[index * 3 + 1] = Math.sin(angle) * 0.62;
          orbitPositions[index * 3 + 2] = 0;
        }
        const orbitGeometry = geo(new THREE.BufferGeometry());
        orbitGeometry.setAttribute("position", new THREE.BufferAttribute(orbitPositions, 3));
        const orbitMaterial = mat(
          new THREE.PointsMaterial({
            color: colours.link,
            size: 0.045,
            transparent: true,
            opacity: 0.55,
            sizeAttenuation: true,
          }),
        ) as import("three").PointsMaterial;
        const orbit = new THREE.Points(orbitGeometry, orbitMaterial);
        orbit.rotation.set(0.98, 0.1, 0.26);
        world.add(orbit);

        // Three small charms drift near the key. They give the scene life
        // without asking for attention.
        const charms: { mesh: import("three").Object3D; baseX: number; baseY: number; phase: number }[] = [];
        const charmSpots = [
          [-1.28, 0.92, -0.4],
          [1.42, -0.82, -0.9],
          [1.1, 0.95, -1.3],
        ] as const;
        const charmDeepMaterial = mat(
          new THREE.MeshBasicMaterial({ color: colours.keyDeep }),
        ) as import("three").MeshBasicMaterial;
        const charmLinkMaterial = mat(
          new THREE.MeshBasicMaterial({ color: colours.link }),
        ) as import("three").MeshBasicMaterial;
        charmSpots.forEach((spot, index) => {
          const charm = new THREE.Mesh(
            geo(new THREE.OctahedronGeometry(0.06, 0)),
            index === 0 ? charmDeepMaterial : charmLinkMaterial,
          );
          charm.position.set(spot[0], spot[1], spot[2]);
          charm.rotation.set(0.4, 0.6, 0.2);
          world.add(charm);
          charms.push({ mesh: charm, baseX: spot[0], baseY: spot[1], phase: index * 1.7 });
        });

        // A small field of dust gives the depth that a flat page cannot show.
        const count = 40;
        const positions = new Float32Array(count * 3);
        for (let index = 0; index < count; index += 1) {
          const radius = 1.8 + Math.random() * 1.4;
          const theta = Math.random() * Math.PI * 2;
          const phi = Math.acos(2 * Math.random() - 1);
          positions[index * 3] = radius * Math.sin(phi) * Math.cos(theta);
          positions[index * 3 + 1] = radius * Math.cos(phi);
          positions[index * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);
        }
        const dustGeometry = geo(new THREE.BufferGeometry());
        dustGeometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
        const dustMaterial = mat(
          new THREE.PointsMaterial({
            color: colours.dust,
            size: 0.02,
            transparent: true,
            opacity: 0.26,
            sizeAttenuation: true,
          }),
        ) as import("three").PointsMaterial;
        const dust = new THREE.Points(dustGeometry, dustMaterial);
        world.add(dust);

        // Flat light keeps the key graphic. Bright, glossy light makes it real.
        world.add(new THREE.AmbientLight(0xbcc4d0, 0.55));
        const keyLight = new THREE.DirectionalLight(0xfff4dc, 2.1);
        keyLight.position.set(-2.2, 3.4, 3.4);
        world.add(keyLight);
        const fillLight = new THREE.DirectionalLight(0x6fd8e6, 0.8);
        fillLight.position.set(-3.4, -1.2, 2.2);
        world.add(fillLight);
        // A cool rim from behind separates the shaft from the page.
        const rimLight = new THREE.DirectionalLight(0xbfe9ff, 0.65);
        rimLight.position.set(2.8, -2.6, -3.4);
        world.add(rimLight);

        // The pointer target and its damped twin. Motion eases, it does not snap.
        const pointer = { x: 0, y: 0 };
        const eased = { x: 0, y: 0 };
        const onPointer = (event: PointerEvent): void => {
          pointer.x = (event.clientX / window.innerWidth) * 2 - 1;
          pointer.y = (event.clientY / window.innerHeight) * 2 - 1;
        };

        // The scroll tilt reads a cached offset, so no frame forces layout.
        let scrollY = window.scrollY;
        let mountTop = mount.getBoundingClientRect().top + scrollY;
        const onScroll = (): void => {
          scrollY = window.scrollY;
        };

        const fitPlate = (next: { width: number; height: number }): void => {
          const aspect = next.width / next.height;
          camera.aspect = aspect;
          camera.position.z = CAMERA_Z;
          camera.updateProjectionMatrix();

          const half = Math.tan((camera.fov * Math.PI) / 360);
          const visibleW = 2 * CAMERA_Z * half * aspect;
          const visibleH = 2 * CAMERA_Z * half;
          const fit = Math.min((visibleW * KEY_FILL_X) / span.x, (visibleH * KEY_FILL_Y) / span.y);

          key.scale.setScalar(fit);
          key.position.set(-centre.x * fit - visibleW * KEY_SHIFT, -centre.y * fit, -centre.z * fit);
          keyWidth = span.x * fit;
          orbit.scale.setScalar(keyWidth * 0.8);
        };
        fitPlate(size);

        const render = (): void => renderer.render(world, camera);
        const stopTheme = observeSceneTheme(() => {
          colours = readSceneColours();
          built.updateColours(colours);
          orbitMaterial.color.set(colours.link);
          charmDeepMaterial.color.set(colours.keyDeep);
          charmLinkMaterial.color.set(colours.link);
          dustMaterial.color.set(colours.dust);
          if (!document.hidden) {
            render();
          }
        });

        let frame = 0;
        let running = false;
        let elapsed = 0;
        let reduced = readSceneMotionReduced();
        let onScreen = true;
        const clock = new THREE.Clock();
        const stillPose = (): void => {
          rig.rotation.set(-0.12, -0.26, 0.02);
        };
        const shouldAnimate = (): boolean => !disposed && !reduced && onScreen && !document.hidden;

        const draw = (): void => {
          frame = 0;
          if (!shouldAnimate()) {
            running = false;
            return;
          }
          const delta = Math.min(clock.getDelta(), 0.05);
          elapsed += delta;

          // The intro settles the key in place once, then the loop keeps it calm.
          const intro = clamp(elapsed / 1.5, 0, 1);
          const introEase = 1 - (1 - intro) ** 3;

          eased.x = damp(eased.x, pointer.x, 3.4, delta);
          eased.y = damp(eased.y, pointer.y, 3.4, delta);

          const scrollTilt = clamp((scrollY - mountTop + window.innerHeight * 0.35) / window.innerHeight, -1, 1);
          const idle = Math.sin(elapsed * 0.5);

          // The key faces the viewer at rest. A shallow turn keeps the depth
          // without shortening the shape, and the intro only turns it in.
          rig.rotation.y = -0.26 + idle * 0.08 + eased.x * 0.3 + scrollTilt * 0.4;
          rig.rotation.x = -0.04 + eased.y * 0.12 + scrollTilt * 0.1;
          rig.rotation.z = idle * 0.012;
          rig.scale.setScalar(0.96 + introEase * 0.04);
          rig.position.y = Math.sin(elapsed * 0.7) * 0.05;

          orbit.rotation.z = 0.26 + elapsed * 0.05;
          dust.rotation.y = elapsed * 0.022;
          dust.rotation.x = Math.sin(elapsed * 0.2) * 0.05;

          for (const charm of charms) {
            charm.mesh.position.y = charm.baseY + Math.sin(elapsed * 0.8 + charm.phase) * 0.09;
            charm.mesh.position.x = charm.baseX + Math.cos(elapsed * 0.5 + charm.phase) * 0.05;
            charm.mesh.rotation.y = elapsed * 0.4 + charm.phase;
          }

          camera.position.x = eased.x * 0.14;
          camera.position.y = 0.1 - eased.y * 0.1;
          camera.lookAt(0, 0, 0);
          render();
          frame = window.requestAnimationFrame(draw);
        };

        const start = (): void => {
          if (running || !shouldAnimate()) {
            return;
          }
          running = true;
          clock.getDelta();
          frame = window.requestAnimationFrame(draw);
        };

        const stop = (): void => {
          running = false;
          if (frame !== 0) {
            window.cancelAnimationFrame(frame);
            frame = 0;
          }
        };

        const sync = (): void => {
          mount.dataset.motion = reduced ? "still" : "full";
          if (shouldAnimate()) {
            start();
            return;
          }
          stop();
          if (reduced) {
            stillPose();
          }
          if (!document.hidden) {
            render();
          }
        };

        window.addEventListener("pointermove", onPointer, { passive: true });
        window.addEventListener("scroll", onScroll, { passive: true });

        const visible = new IntersectionObserver(
          (entries) => {
            const entry = entries[0];
            if (!entry) {
              return;
            }
            onScreen = entry.isIntersecting;
            sync();
          },
          { threshold: 0.02 },
        );
        visible.observe(mount);

        const onVisibility = (): void => {
          sync();
        };
        document.addEventListener("visibilitychange", onVisibility);

        const stopMotion = observeSceneMotion(() => {
          const next = readSceneMotionReduced();
          if (next === reduced) {
            return;
          }
          reduced = next;
          sync();
        });

        sync();

        const onResize = (): void => {
          const next = measure();
          renderer.setSize(next.width, next.height, false);
          fitPlate(next);
          mountTop = mount.getBoundingClientRect().top + window.scrollY;
          render();
        };
        const observer = new ResizeObserver(onResize);
        observer.observe(mount);

        cleanup = () => {
          stop();
          stopTheme();
          stopMotion();
          observer.disconnect();
          visible.disconnect();
          document.removeEventListener("visibilitychange", onVisibility);
          window.removeEventListener("pointermove", onPointer);
          window.removeEventListener("scroll", onScroll);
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
    <div className="hp-object" ref={host} data-fx="off" data-failed={failed} aria-hidden="true" />
  );
}
