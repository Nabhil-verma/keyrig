import type * as Three from "three";

/**
 * The key model. Both the hero plate and the vault scene build this key, so the
 * two scenes cannot drift apart.
 *
 * The look is deliberately not realistic. A four-step toon ramp gives flat
 * bands of light instead of chrome, so the key reads as a toy. The handle is a
 * small ring. A collar holds the shaft, and the shaft reaches into the ring, so
 * the handle and the neck form one solid part.
 */

/** The scene passes token colours. The model keeps the same materials on a theme change. */
export interface KeyModelColours {
  key: string;
  keyDeep: string;
  link: string;
}

export interface KeyModelHooks {
  geometry(geometry: Three.BufferGeometry): Three.BufferGeometry;
  material(material: Three.Material): Three.Material;
  texture(texture: Three.Texture): Three.Texture;
}

export interface KeyModel {
  group: Three.Group;
  span: Three.Vector3;
  centre: Three.Vector3;
  updateColours(colours: KeyModelColours): void;
}

/** The join between the handle and the shaft, in key units. */
export const KEY_BOW_X = -1.3;
const BOW_RADIUS = 0.5;
const BOW_TUBE = 0.105;
/** The shaft starts inside the ring, so no gap can open at the join. */
const SHAFT_X = 0.35;
const SHAFT_LENGTH = 2.2;
const SHAFT_RADIUS = 0.072;

export function buildKeyModel(
  THREE: typeof Three,
  hooks: KeyModelHooks,
  colours: KeyModelColours,
): KeyModel {
  const ramp = hooks.texture(new THREE.DataTexture(new Uint8Array([86, 148, 204, 238]), 4, 1, THREE.RedFormat));
  ramp.minFilter = THREE.NearestFilter;
  ramp.magFilter = THREE.NearestFilter;
  ramp.needsUpdate = true;

  const keyMaterial = hooks.material(
    new THREE.MeshToonMaterial({ color: colours.key, gradientMap: ramp }),
  ) as Three.MeshToonMaterial;
  const keyDeepMaterial = hooks.material(
    new THREE.MeshToonMaterial({ color: colours.keyDeep, gradientMap: ramp }),
  ) as Three.MeshToonMaterial;
  const linkMaterial = hooks.material(
    new THREE.MeshToonMaterial({
      color: colours.link,
      gradientMap: ramp,
      emissive: new THREE.Color(colours.link),
      emissiveIntensity: 0.55,
    }),
  ) as Three.MeshToonMaterial;

  const group = new THREE.Group();

  // The handle: a short ring with a link hub and three links.
  const bow = new THREE.Mesh(hooks.geometry(new THREE.TorusGeometry(BOW_RADIUS, BOW_TUBE, 16, 56)), keyMaterial);
  bow.position.x = KEY_BOW_X;
  group.add(bow);

  const hub = new THREE.Mesh(hooks.geometry(new THREE.SphereGeometry(0.075, 16, 12)), linkMaterial);
  hub.position.x = KEY_BOW_X;
  group.add(hub);

  for (let index = 0; index < 3; index += 1) {
    const angle = (index / 3) * Math.PI * 2 - Math.PI / 2;
    const reach = BOW_RADIUS - 0.06;
    const link = new THREE.Mesh(hooks.geometry(new THREE.CylinderGeometry(0.011, 0.011, reach, 6)), linkMaterial);
    link.position.set(KEY_BOW_X + Math.cos(angle) * (reach / 2), Math.sin(angle) * (reach / 2), 0);
    link.rotation.z = angle - Math.PI / 2;
    group.add(link);

    const bead = new THREE.Mesh(hooks.geometry(new THREE.SphereGeometry(0.026, 10, 8)), linkMaterial);
    bead.position.set(KEY_BOW_X + Math.cos(angle) * reach, Math.sin(angle) * reach, 0);
    group.add(bead);
  }

  // A collar sits on the join and hides the seam between the handle and the neck.
  const collar = new THREE.Mesh(hooks.geometry(new THREE.CylinderGeometry(0.1, 0.1, 0.2, 14)), keyMaterial);
  collar.rotation.z = Math.PI / 2;
  collar.position.x = KEY_BOW_X + BOW_RADIUS + BOW_TUBE - 0.01;
  group.add(collar);

  // The neck. A capsule gives the shaft soft ends and a solid join.
  const shaft = new THREE.Mesh(
    hooks.geometry(new THREE.CapsuleGeometry(SHAFT_RADIUS, SHAFT_LENGTH, 4, 12)),
    keyMaterial,
  );
  shaft.rotation.z = Math.PI / 2;
  shaft.position.x = SHAFT_X;
  group.add(shaft);

  const toothA = new THREE.Mesh(hooks.geometry(new THREE.BoxGeometry(0.14, 0.44, 0.14)), keyMaterial);
  toothA.position.set(1.02, -0.26, 0);
  group.add(toothA);

  const toothB = new THREE.Mesh(hooks.geometry(new THREE.BoxGeometry(0.14, 0.3, 0.14)), keyDeepMaterial);
  toothB.position.set(1.3, -0.2, 0);
  group.add(toothB);

  // A dark hull behind each solid part draws a thin illustrated edge. It stays
  // neutral in every theme, so the edge reads on dark and light backgrounds.
  const outline = hooks.material(new THREE.MeshBasicMaterial({ color: 0x191d26, side: THREE.BackSide }));
  const drawEdge = (mesh: Three.Mesh, thickness: number): void => {
    const shell = new THREE.Mesh(mesh.geometry, outline);
    shell.position.copy(mesh.position);
    shell.rotation.copy(mesh.rotation);
    shell.scale.setScalar(thickness);
    group.add(shell);
  };
  drawEdge(bow, 1.05);
  drawEdge(collar, 1.06);
  drawEdge(shaft, 1.04);
  drawEdge(toothA, 1.08);
  drawEdge(toothB, 1.08);

  const updateColours = (next: KeyModelColours): void => {
    keyMaterial.color.set(next.key);
    keyDeepMaterial.color.set(next.keyDeep);
    linkMaterial.color.set(next.link);
    linkMaterial.emissive.set(next.link);
  };

  const box = new THREE.Box3().setFromObject(group);
  const span = box.getSize(new THREE.Vector3());
  const centre = box.getCenter(new THREE.Vector3());

  return { group, span, centre, updateColours };
}
