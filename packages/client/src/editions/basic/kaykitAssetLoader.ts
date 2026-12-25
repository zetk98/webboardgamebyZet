import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { PlayerColor, TerrainType } from '@zet/shared';

const ASSET_BASE_PATH = '/assets/3dmap/';
const gltfLoader = new GLTFLoader();
const modelTemplateCache = new Map<string, Promise<THREE.Group>>();

export const KAYKIT_HEX_RADIUS = 2 / Math.sqrt(3); // ~1.154700538

export function loadKayKitModel(relativePath: string): Promise<THREE.Group> {
  let cachedPromise = modelTemplateCache.get(relativePath);
  if (!cachedPromise) {
    cachedPromise = new Promise<THREE.Group>((resolve, reject) => {
      gltfLoader.load(
        `${ASSET_BASE_PATH}${relativePath}`,
        (gltf) => {
          const root = gltf.scene;
          root.traverse((obj) => {
            if (obj instanceof THREE.Mesh) {
              obj.castShadow = true;
              obj.receiveShadow = true;
            }
          });
          resolve(root);
        },
        undefined,
        (err) => reject(err),
      );
    });
    modelTemplateCache.set(relativePath, cachedPromise);
  }
  return cachedPromise.then((template) => template.clone(true));
}

export function tintModel(root: THREE.Object3D, tintHex: number, strength = 0.35): void {
  const tintColor = new THREE.Color(tintHex);
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const applyMaterialTint = (material: THREE.Material) => {
      const cloned = material.clone();
      if ('color' in cloned && cloned.color instanceof THREE.Color) {
        cloned.color.lerp(tintColor, strength);
      }
      if ('roughness' in cloned && typeof cloned.roughness === 'number') {
        cloned.roughness = Math.min(0.92, Math.max(0.45, cloned.roughness));
      }
      return cloned;
    };
    obj.material = Array.isArray(obj.material)
      ? obj.material.map(applyMaterialTint)
      : applyMaterialTint(obj.material);
  });
}

export const TERRAIN_BASE_COLORS: Record<
  TerrainType,
  { surfaceHex: number; padHex: number }
> = {
  wood: { surfaceHex: 0x2e7d32, padHex: 0x3b8f3f }, // Forest lush green
  sheep: { surfaceHex: 0x84cc16, padHex: 0x99dc2e }, // Bright meadow lime-green
  wheat: { surfaceHex: 0xfacc15, padHex: 0xfde047 }, // Bright golden yellow
  desert: { surfaceHex: 0xc98828, padHex: 0xd99b38 }, // Deep warm sand-gold
  brick: { surfaceHex: 0xd95d24, padHex: 0xe36f3a }, // Deep terracotta orange
  ore: { surfaceHex: 0x7a869a, padHex: 0x94a3b8 }, // Distinct slate stone grey
};

/**
 * Replace the baked green grass texture on hex_grass.gltf with a crisp matte KayKit-style
 * biome color so each terrain (grey ore, yellow wheat, deep gold desert, deep orange brick,
 * lush green forest, bright lime sheep) is unmistakably distinct.
 */
function applyDistinctTerrainBaseMaterial(baseTile: THREE.Object3D, surfaceHex: number): void {
  const mat = new THREE.MeshStandardMaterial({
    color: surfaceHex,
    roughness: 0.85,
    metalness: 0.04,
    flatShading: true,
  });
  baseTile.name = 'terrainBaseHex';
  baseTile.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.material = mat;
      obj.receiveShadow = true;
      obj.castShadow = true;
    }
  });
}

const grayscaleTextureCache = new WeakMap<THREE.Texture, THREE.CanvasTexture>();

function getGrayscaleTexture(sourceTex: THREE.Texture): THREE.CanvasTexture | null {
  const cached = grayscaleTextureCache.get(sourceTex);
  if (cached) return cached;

  const img = sourceTex.image as HTMLImageElement | HTMLCanvasElement | ImageBitmap | undefined;
  if (!img || !('width' in img) || !img.width || !img.height) return null;

  const canvas = document.createElement('canvas');
  canvas.width = img.width;
  canvas.height = img.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.drawImage(img as CanvasImageSource, 0, 0);
  const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = imgData.data;
  for (let i = 0; i < data.length; i += 4) {
    const lum = Math.round((data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114) * 0.68);
    data[i] = lum;
    data[i + 1] = lum;
    data[i + 2] = lum;
  }
  ctx.putImageData(imgData, 0, 0);

  const grayTex = new THREE.CanvasTexture(canvas);
  grayTex.colorSpace = THREE.SRGBColorSpace;
  grayTex.flipY = sourceTex.flipY;
  grayTex.wrapS = sourceTex.wrapS;
  grayTex.wrapT = sourceTex.wrapT;
  grayTex.needsUpdate = true;
  grayscaleTextureCache.set(sourceTex, grayTex);
  return grayTex;
}

function toGrayscaleMaterial(material: THREE.Material): THREE.Material {
  const cloned = material.clone();
  if (cloned instanceof THREE.MeshStandardMaterial || cloned instanceof THREE.MeshBasicMaterial) {
    if (cloned.map) {
      const grayMap = getGrayscaleTexture(cloned.map);
      if (grayMap) {
        cloned.map = grayMap;
      }
      cloned.color.setHex(0x88919e);
    } else {
      const hsl = { h: 0, s: 0, l: 0 };
      cloned.color.getHSL(hsl);
      const grayL = Math.max(0.18, Math.min(0.46, hsl.l * 0.65));
      cloned.color.setHSL(0, 0, grayL);
    }
    if (cloned instanceof THREE.MeshStandardMaterial) {
      cloned.emissive.setHex(0x000000);
      cloned.emissiveIntensity = 0;
      cloned.roughness = Math.max(0.85, cloned.roughness);
    }
    cloned.needsUpdate = true;
  }
  return cloned;
}

function isInsideNamedSubtree(obj: THREE.Object3D, name: string): boolean {
  let curr: THREE.Object3D | null = obj;
  while (curr) {
    if (curr.name === name) return true;
    curr = curr.parent;
  }
  return false;
}

/**
 * Grayscale the entire terrain hex (base + all trees/sheep/buildings/props on top) when blocked by Robber.
 * Desert hexes are explicitly excluded and never grayed out.
 */
export function setTerrainHexRobberDarkened(
  tileGroup: THREE.Group,
  terrain: TerrainType,
  isBlockedByRobber: boolean,
): void {
  const shouldGrayOut = isBlockedByRobber && terrain !== 'desert';

  tileGroup.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (isInsideNamedSubtree(obj, 'numberToken') || obj.name === 'robberDarkAura') return;

    if (shouldGrayOut) {
      if (!obj.userData.originalRobberMaterial) {
        obj.userData.originalRobberMaterial = obj.material;
      }
      const orig = obj.userData.originalRobberMaterial as THREE.Material | THREE.Material[];
      if (!obj.userData.grayRobberMaterial) {
        obj.userData.grayRobberMaterial = Array.isArray(orig)
          ? orig.map((m) => toGrayscaleMaterial(m))
          : toGrayscaleMaterial(orig);
      }
      obj.material = obj.userData.grayRobberMaterial;
    } else if (obj.userData.originalRobberMaterial) {
      obj.material = obj.userData.originalRobberMaterial;
    }
  });

  const existingAura = tileGroup.getObjectByName('robberDarkAura');
  if (shouldGrayOut && !existingAura) {
    const aura = new THREE.Mesh(
      new THREE.CylinderGeometry(1.06, 1.06, 0.025, 6),
      new THREE.MeshBasicMaterial({
        color: 0x0f172a,
        transparent: true,
        opacity: 0.3,
      }),
    );
    aura.position.y = 0.02;
    aura.name = 'robberDarkAura';
    tileGroup.add(aura);
  } else if (!shouldGrayOut && existingAura) {
    tileGroup.remove(existingAura);
  }
}

/**
 * KayKit-style 3D Medieval Plank & Stone Road Bridge between two vertices
 */
export function createMedievalRoadBridge3D(length: number, teamColorHex: string): THREE.Group {
  const bridge = new THREE.Group();
  const teamMat = new THREE.MeshStandardMaterial({
    color: teamColorHex,
    roughness: 0.42,
    metalness: 0.14,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x92400e,
    roughness: 0.78,
  });
  const plankAltMat = new THREE.MeshStandardMaterial({
    color: 0xb45309,
    roughness: 0.76,
  });
  const postCapMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    roughness: 0.4,
  });

  // Main deck bed + team-colored center strip
  const deck = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.055, length), woodMat);
  deck.position.y = 0.03;
  deck.castShadow = true;
  deck.receiveShadow = true;
  bridge.add(deck);

  // Individual crosswise planks alternating wood & team accent
  const plankCount = Math.max(4, Math.round(length / 0.14));
  const plankGeo = new THREE.BoxGeometry(0.19, 0.028, 0.085);
  for (let i = 0; i < plankCount; i++) {
    const z = -length / 2 + ((i + 0.5) / plankCount) * length;
    const plank = new THREE.Mesh(plankGeo, i % 2 === 0 ? teamMat : plankAltMat);
    plank.position.set(0, 0.068, z);
    plank.castShadow = true;
    plank.receiveShadow = true;
    bridge.add(plank);
  }

  // Team-colored medieval side railings + 4 corner posts
  const railGeo = new THREE.BoxGeometry(0.04, 0.07, length * 0.96);
  for (const side of [-1, 1]) {
    const rail = new THREE.Mesh(railGeo, teamMat);
    rail.position.set(side * 0.105, 0.095, 0);
    rail.castShadow = true;
    bridge.add(rail);

    for (const end of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.13, 0.055), teamMat);
      post.position.set(side * 0.105, 0.095, end * (length * 0.45));
      post.castShadow = true;
      bridge.add(post);

      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.025, 0.065), postCapMat);
      cap.position.set(side * 0.105, 0.165, end * (length * 0.45));
      bridge.add(cap);
    }
  }

  return bridge;
}

/**
 * Detailed Wooden Plank Pier extending from a coastal vertex out to a Harbor Trade Boat
 */
export function createWoodenPlankPier3D(
  length: number,
  ownerColorHex?: string | null,
): THREE.Group {
  const pier = new THREE.Group();
  const beamMat = new THREE.MeshStandardMaterial({
    color: ownerColorHex ? ownerColorHex : 0x5c2d0c,
    roughness: 0.72,
  });
  const plankMat = new THREE.MeshStandardMaterial({
    color: 0xb45309,
    roughness: 0.75,
  });
  const plankAltMat = new THREE.MeshStandardMaterial({
    color: 0x92400e,
    roughness: 0.78,
  });

  // Two longitudinal support beams
  const beamGeo = new THREE.BoxGeometry(0.032, 0.04, length);
  for (const side of [-0.065, 0.065]) {
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.set(side, 0, 0);
    beam.castShadow = true;
    pier.add(beam);
  }

  // Individual wooden planks laid across the pier
  const plankCount = Math.max(5, Math.round(length / 0.12));
  const plankGeo = new THREE.BoxGeometry(0.2, 0.024, 0.075);
  for (let i = 0; i < plankCount; i++) {
    const z = -length / 2 + ((i + 0.5) / plankCount) * length;
    const plank = new THREE.Mesh(plankGeo, i % 2 === 0 ? plankMat : plankAltMat);
    plank.position.set(0, 0.028, z);
    plank.castShadow = true;
    plank.receiveShadow = true;
    pier.add(plank);
  }

  // Wooden pilings anchored into the water
  const pilingGeo = new THREE.CylinderGeometry(0.025, 0.028, 0.36, 7);
  for (const endZ of [-length * 0.35, length * 0.35]) {
    for (const side of [-0.085, 0.085]) {
      const piling = new THREE.Mesh(pilingGeo, beamMat);
      piling.position.set(side, -0.14, endZ);
      pier.add(piling);
    }
  }

  return pier;
}

const teamTextureCache = new Map<PlayerColor, Promise<THREE.CanvasTexture>>();

const TEAM_ROOF_RGB: Record<PlayerColor, [number, number, number]> = {
  red: [239, 68, 68],
  blue: [59, 130, 246],
  orange: [249, 115, 22],
  white: [248, 250, 252],
};

/**
 * Recolor ONLY the red roof/banner swatches inside KayKit's hexagons_medieval.png palette
 * so Settlement & City roofs match each player's exact color while walls/wood/stone stay untouched!
 */
export function getTeamBuildingTexture(color: PlayerColor): Promise<THREE.CanvasTexture> {
  let cached = teamTextureCache.get(color);
  if (!cached) {
    cached = new Promise<THREE.CanvasTexture>((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d')!;
        ctx.drawImage(img, 0, 0);

        const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const data = imgData.data;
        const [tr, tg, tb] = TEAM_ROOF_RGB[color];

        for (let i = 0; i < data.length; i += 4) {
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          // Detect KayKit's red team roof/banner swatch pixels
          if (r > 125 && r > g * 1.48 && r > b * 1.48) {
            const shade = Math.min(1.18, Math.max(0.55, r / 205));
            data[i] = Math.min(255, Math.round(tr * shade));
            data[i + 1] = Math.min(255, Math.round(tg * shade));
            data[i + 2] = Math.min(255, Math.round(tb * shade));
          }
        }

        ctx.putImageData(imgData, 0, 0);
        const tex = new THREE.CanvasTexture(canvas);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.flipY = false;
        tex.needsUpdate = true;
        resolve(tex);
      };
      img.onerror = (err) => reject(err);
      img.src = `${ASSET_BASE_PATH}buildings/red/hexagons_medieval.png`;
    });
    teamTextureCache.set(color, cached);
  }
  return cached;
}

/**
 * Load a KayKit Settlement or City model with its roof & banners recolored to exact player color
 */
export async function loadTeamKayKitBuilding(
  kind: 'settlement' | 'city',
  color: PlayerColor,
): Promise<THREE.Group> {
  const path =
    kind === 'city'
      ? 'buildings/red/building_castle_red.gltf'
      : 'buildings/red/building_home_A_red.gltf';
  const [model, teamTex] = await Promise.all([
    loadKayKitModel(path),
    getTeamBuildingTexture(color),
  ]);

  model.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const cloneWithTeamTex = (mat: THREE.Material) => {
      const cloned = mat.clone();
      if ('map' in cloned) {
        (cloned as THREE.MeshStandardMaterial).map = teamTex;
        (cloned as THREE.MeshStandardMaterial).needsUpdate = true;
      }
      return cloned;
    };
    obj.material = Array.isArray(obj.material)
      ? obj.material.map(cloneWithTeamTex)
      : cloneWithTeamTex(obj.material);
  });

  return model;
}

/**
 * Subtle flat clearing pad at center (0, 0) so the Number Token always sits cleanly unobstructed
 */
function createCenterTokenPad(colorHex: number): THREE.Mesh {
  const pad = new THREE.Mesh(
    new THREE.CylinderGeometry(0.39, 0.42, 0.024, 24),
    new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.92 }),
  );
  pad.position.y = 0.012;
  pad.receiveShadow = true;
  pad.name = 'centerTokenPad';
  return pad;
}

/**
 * Stylized 3D Saguaro Cactus for Desert hexes
 */
function createDesertCactus3D(scale = 1): THREE.Group {
  const cactus = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x2f855a, roughness: 0.78 });
  const bloomMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xd97706,
    emissiveIntensity: 0.25,
  });

  const trunk = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.32, 6, 10), bodyMat);
  trunk.position.y = 0.21;
  trunk.castShadow = true;
  cactus.add(trunk);

  // Left arm
  const leftJoint = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.09, 5, 8), bodyMat);
  leftJoint.rotation.z = Math.PI / 2;
  leftJoint.position.set(-0.08, 0.19, 0);
  const leftUp = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.14, 5, 8), bodyMat);
  leftUp.position.set(-0.125, 0.28, 0);
  leftUp.castShadow = true;
  cactus.add(leftJoint, leftUp);

  // Right arm
  const rightJoint = new THREE.Mesh(new THREE.CapsuleGeometry(0.034, 0.08, 5, 8), bodyMat);
  rightJoint.rotation.z = Math.PI / 2;
  rightJoint.position.set(0.075, 0.14, 0.01);
  const rightUp = new THREE.Mesh(new THREE.CapsuleGeometry(0.034, 0.12, 5, 8), bodyMat);
  rightUp.position.set(0.115, 0.22, 0.01);
  rightUp.castShadow = true;
  cactus.add(rightJoint, rightUp);

  // Tiny yellow desert bloom on top
  const bloom = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 6), bloomMat);
  bloom.position.y = 0.43;
  cactus.add(bloom);

  cactus.scale.setScalar(scale);
  return cactus;
}

/**
 * Sculpted golden sand dunes around the Desert perimeter
 */
function createSandDunes3D(): THREE.Group {
  const dunes = new THREE.Group();
  const duneMatLight = new THREE.MeshStandardMaterial({ color: 0xf1d392, roughness: 0.94 });
  const duneMatWarm = new THREE.MeshStandardMaterial({ color: 0xdfb263, roughness: 0.94 });

  const duneSpecs = [
    { x: -0.45, z: -0.42, sx: 0.42, sy: 0.11, sz: 0.26, rot: 0.4, mat: duneMatLight },
    { x: 0.46, z: -0.36, sx: 0.38, sy: 0.13, sz: 0.24, rot: -0.5, mat: duneMatWarm },
    { x: 0.52, z: 0.28, sx: 0.36, sy: 0.1, sz: 0.22, rot: 0.85, mat: duneMatLight },
    { x: -0.48, z: 0.34, sx: 0.4, sy: 0.12, sz: 0.25, rot: -0.7, mat: duneMatWarm },
    { x: 0.0, z: -0.66, sx: 0.38, sy: 0.09, sz: 0.2, rot: 0.05, mat: duneMatLight },
  ];

  for (const spec of duneSpecs) {
    const mound = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), spec.mat);
    mound.scale.set(spec.sx, spec.sy, spec.sz);
    mound.position.set(spec.x, 0, spec.z);
    mound.rotation.y = spec.rot;
    mound.receiveShadow = true;
    dunes.add(mound);
  }
  return dunes;
}

/**
 * Stacked Terracotta Brick Pile on a wooden pallet (for Brick hex)
 */
function createBrickPile3D(): THREE.Group {
  const pile = new THREE.Group();
  const palletMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.85 });
  const brickMatA = new THREE.MeshStandardMaterial({ color: 0xc84b31, roughness: 0.78 });
  const brickMatB = new THREE.MeshStandardMaterial({ color: 0xa83820, roughness: 0.82 });

  const pallet = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.04, 0.34), palletMat);
  pallet.position.y = 0.02;
  pallet.receiveShadow = true;
  pallet.castShadow = true;
  pile.add(pallet);

  const brickGeo = new THREE.BoxGeometry(0.12, 0.06, 0.075);
  const layers = [
    { y: 0.07, cols: 3, rows: 3 },
    { y: 0.132, cols: 3, rows: 2 },
    { y: 0.194, cols: 2, rows: 2 },
  ];

  layers.forEach((layer, layerIdx) => {
    for (let col = 0; col < layer.cols; col++) {
      for (let row = 0; row < layer.rows; row++) {
        const brick = new THREE.Mesh(
          brickGeo,
          (col + row + layerIdx) % 2 === 0 ? brickMatA : brickMatB,
        );
        const bx = (col - (layer.cols - 1) / 2) * 0.132;
        const bz = (row - (layer.rows - 1) / 2) * 0.09;
        brick.position.set(bx, layer.y, bz);
        brick.castShadow = true;
        brick.receiveShadow = true;
        pile.add(brick);
      }
    }
  });

  return pile;
}

/**
 * Mini 3D sheep flock grazing around the perimeter ring (keeping center clear for Number Token)
 */
export function createMiniSheepFlock(): THREE.Group {
  const flock = new THREE.Group();
  const woolMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.9 });
  const faceMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.8 });

  const placements = [
    { x: -0.58, z: 0.08, rot: 0.4 },
    { x: 0.56, z: 0.22, rot: -1.1 },
    { x: -0.26, z: 0.58, rot: 2.0 },
    { x: 0.28, z: -0.58, rot: -0.6 },
  ];

  for (const pos of placements) {
    const sheep = new THREE.Group();
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 8), woolMat);
    body.scale.set(1.25, 0.95, 0.95);
    body.position.y = 0.12;
    body.castShadow = true;
    sheep.add(body);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), faceMat);
    head.position.set(0.12, 0.15, 0);
    sheep.add(head);

    sheep.position.set(pos.x, 0, pos.z);
    sheep.rotation.y = pos.rot;
    flock.add(sheep);
  }
  return flock;
}

/**
 * Lush KayKit-style low-poly golden wheat field with plowed crop beds,
 * wind-swept wheat rows, wooden farm fence, and tied hay bales.
 * Keeps center clearing (r <= 0.44) and windmill spot (-0.52, -0.40) unobstructed.
 */
function createWheatField3D(): THREE.Group {
  const field = new THREE.Group();

  const soilMatA = new THREE.MeshStandardMaterial({
    color: 0x92581c,
    roughness: 0.92,
    flatShading: true,
  });
  const soilMatB = new THREE.MeshStandardMaterial({
    color: 0xa16207,
    roughness: 0.92,
    flatShading: true,
  });
  const furrowMat = new THREE.MeshStandardMaterial({
    color: 0x78350f,
    roughness: 0.95,
    flatShading: true,
  });
  const fenceWoodMat = new THREE.MeshStandardMaterial({
    color: 0x78350f,
    roughness: 0.85,
    flatShading: true,
  });
  const fenceRailMat = new THREE.MeshStandardMaterial({
    color: 0x92400e,
    roughness: 0.82,
    flatShading: true,
  });
  const hayMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.88,
    flatShading: true,
  });
  const twineMat = new THREE.MeshStandardMaterial({
    color: 0x5c2d0c,
    roughness: 0.85,
  });

  // 3 cultivated farmland plots positioned around the center clearing & away from windmill (-0.52, -0.40)
  const plotSpecs = [
    { cx: 0.56, cz: -0.24, w: 0.48, d: 0.52, rotY: -0.28, rows: 4, cols: 9, mat: soilMatA },
    { cx: 0.02, cz: 0.64, w: 0.66, d: 0.34, rotY: 0.08, rows: 3, cols: 12, mat: soilMatB },
    { cx: -0.58, cz: 0.24, w: 0.42, d: 0.46, rotY: 0.42, rows: 4, cols: 8, mat: soilMatA },
  ];

  const stalkTransforms: Array<{
    x: number;
    y: number;
    z: number;
    rx: number;
    rz: number;
    sy: number;
  }> = [];

  plotSpecs.forEach((plot, pIdx) => {
    const plotGroup = new THREE.Group();
    plotGroup.position.set(plot.cx, 0, plot.cz);
    plotGroup.rotation.y = plot.rotY;

    const bed = new THREE.Mesh(new THREE.BoxGeometry(plot.w, 0.028, plot.d), plot.mat);
    bed.position.y = 0.014;
    bed.receiveShadow = true;
    bed.castShadow = true;
    plotGroup.add(bed);

    const cosR = Math.cos(plot.rotY);
    const sinR = Math.sin(plot.rotY);

    for (let r = 0; r < plot.rows; r++) {
      const localZ = ((r + 0.5) / plot.rows - 0.5) * (plot.d * 0.84);
      const furrow = new THREE.Mesh(
        new THREE.BoxGeometry(plot.w * 0.92, 0.012, 0.022),
        furrowMat,
      );
      furrow.position.set(0, 0.03, localZ);
      furrow.receiveShadow = true;
      plotGroup.add(furrow);

      for (let c = 0; c < plot.cols; c++) {
        const seed = (pIdx + 1) * 31 + r * 17 + c * 13;
        const jitterX = ((seed % 7) - 3) * 0.006;
        const jitterZ = (((seed * 3) % 5) - 2) * 0.005;
        const localX = ((c + 0.5) / plot.cols - 0.5) * (plot.w * 0.86) + jitterX;
        const lz = localZ + jitterZ;

        // Transform local plot coordinates into hex space to verify clearing & perimeter bounds
        const worldX = plot.cx + localX * cosR + lz * sinR;
        const worldZ = plot.cz - localX * sinR + lz * cosR;
        const distFromCenter = Math.hypot(worldX, worldZ);
        const distFromWindmill = Math.hypot(worldX + 0.52, worldZ + 0.4);
        if (distFromCenter <= 0.44 || distFromCenter > 0.9 || distFromWindmill < 0.24) {
          continue;
        }

        const heightScale = 0.86 + ((seed % 9) / 8) * 0.28;
        const windLeanZ = 0.12 + ((seed % 5) - 2) * 0.025;
        const windLeanX = -0.14 + (((seed * 7) % 5) - 2) * 0.025;

        stalkTransforms.push({
          x: worldX,
          y: 0.028,
          z: worldZ,
          rx: windLeanZ,
          rz: windLeanX,
          sy: heightScale,
        });
      }
    }

    field.add(plotGroup);
  });

  // Dense wind-swept golden wheat stalks + plump nodding grain ears via InstancedMesh
  if (stalkTransforms.length > 0) {
    const stalkMat = new THREE.MeshStandardMaterial({
      color: 0xeab308,
      roughness: 0.82,
      flatShading: true,
    });
    const headMat = new THREE.MeshStandardMaterial({
      color: 0xfde047,
      roughness: 0.72,
      flatShading: true,
    });

    const stalkGeo = new THREE.CylinderGeometry(0.011, 0.015, 0.21, 5);
    const headGeo = new THREE.CapsuleGeometry(0.02, 0.075, 4, 6);

    const stalkMesh = new THREE.InstancedMesh(stalkGeo, stalkMat, stalkTransforms.length);
    const headMesh = new THREE.InstancedMesh(headGeo, headMat, stalkTransforms.length);
    stalkMesh.castShadow = true;
    stalkMesh.receiveShadow = true;
    headMesh.castShadow = true;
    headMesh.receiveShadow = true;

    const dummy = new THREE.Object3D();
    const headOffset = new THREE.Vector3();

    stalkTransforms.forEach((st, idx) => {
      const stalkH = 0.21 * st.sy;
      dummy.rotation.set(st.rx, 0, st.rz);
      dummy.scale.set(1, st.sy, 1);

      // Stalk center sits half-height along its tilted up-axis
      headOffset.set(0, stalkH * 0.5, 0).applyEuler(dummy.rotation);
      dummy.position.set(st.x + headOffset.x, st.y + headOffset.y, st.z + headOffset.z);
      dummy.updateMatrix();
      stalkMesh.setMatrixAt(idx, dummy.matrix);

      // Plump grain head nods slightly further with the breeze at the tip
      dummy.rotation.set(st.rx + 0.18, 0, st.rz - 0.14);
      dummy.scale.set(1, 0.95 + (st.sy - 1) * 0.5, 1);
      headOffset.set(0, stalkH + 0.025, 0).applyEuler(new THREE.Euler(st.rx, 0, st.rz));
      dummy.position.set(st.x + headOffset.x, st.y + headOffset.y, st.z + headOffset.z);
      dummy.updateMatrix();
      headMesh.setMatrixAt(idx, dummy.matrix);
    });

    stalkMesh.instanceMatrix.needsUpdate = true;
    headMesh.instanceMatrix.needsUpdate = true;
    field.add(stalkMesh, headMesh);
  }

  // Short low-poly wooden post-and-rail farm fence along the South plot edge
  const fence = new THREE.Group();
  fence.position.set(-0.24, 0, 0.79);
  fence.rotation.y = 0.08;
  const postGeo = new THREE.BoxGeometry(0.032, 0.15, 0.032);
  for (const px of [-0.16, 0, 0.16]) {
    const post = new THREE.Mesh(postGeo, fenceWoodMat);
    post.position.set(px, 0.075, 0);
    post.castShadow = true;
    fence.add(post);
  }
  const railGeo = new THREE.BoxGeometry(0.36, 0.022, 0.018);
  for (const ry of [0.055, 0.115]) {
    const rail = new THREE.Mesh(railGeo, fenceRailMat);
    rail.position.set(0, ry, 0);
    rail.castShadow = true;
    fence.add(rail);
  }
  field.add(fence);

  // 2 tied cylindrical golden hay bales near the harvest sack
  const baleSpecs = [
    { x: 0.34, y: 0.075, z: 0.58, ry: 0.55 },
    { x: 0.44, y: 0.075, z: 0.52, ry: -0.35 },
  ];
  const baleGeo = new THREE.CylinderGeometry(0.075, 0.075, 0.14, 10);
  const twineGeo = new THREE.CylinderGeometry(0.078, 0.078, 0.016, 10);
  for (const bs of baleSpecs) {
    const bale = new THREE.Group();
    const cyl = new THREE.Mesh(baleGeo, hayMat);
    cyl.rotation.z = Math.PI / 2;
    cyl.castShadow = true;
    cyl.receiveShadow = true;
    bale.add(cyl);

    for (const tx of [-0.035, 0.035]) {
      const twine = new THREE.Mesh(twineGeo, twineMat);
      twine.rotation.z = Math.PI / 2;
      twine.position.x = tx;
      bale.add(twine);
    }

    bale.position.set(bs.x, bs.y, bs.z);
    bale.rotation.y = bs.ry;
    field.add(bale);
  }

  return field;
}

/**
 * Stylized low-poly mountain crag for Ore hex perimeter
 */
function createOreCrag3D(height: number, radius: number): THREE.Group {
  const crag = new THREE.Group();
  const rockMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.88,
    flatShading: true,
  });
  const snowMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.65,
    flatShading: true,
  });
  const oreVeinMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.35,
    metalness: 0.7,
    roughness: 0.25,
  });

  const mainPeak = new THREE.Mesh(new THREE.ConeGeometry(radius, height, 6), rockMat);
  mainPeak.position.y = height / 2;
  mainPeak.castShadow = true;
  mainPeak.receiveShadow = true;
  crag.add(mainPeak);

  const cap = new THREE.Mesh(new THREE.ConeGeometry(radius * 0.42, height * 0.36, 6), snowMat);
  cap.position.y = height * 0.83;
  crag.add(cap);

  const vein = new THREE.Mesh(new THREE.OctahedronGeometry(0.065, 0), oreVeinMat);
  vein.position.set(radius * 0.46, height * 0.28, radius * 0.22);
  crag.add(vein);

  return crag;
}

/**
 * Animated 3D Medieval Wooden Sailing Boat for ocean ambiance outside harbors
 */
export function createMedievalSailboat3D(
  sailHex: number | string,
  pennantHex: number | string = 0xf59e0b,
): THREE.Group {
  const boat = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({ color: 0x6b3a1d, roughness: 0.75 });
  const trimMat = new THREE.MeshStandardMaterial({ color: pennantHex, roughness: 0.55 });
  const mastMat = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.85 });
  const sailMat = new THREE.MeshStandardMaterial({
    color: sailHex,
    roughness: 0.55,
    side: THREE.DoubleSide,
  });
  const wakeMat = new THREE.MeshBasicMaterial({
    color: 0xe0f2fe,
    transparent: true,
    opacity: 0.42,
    side: THREE.DoubleSide,
  });

  // Hull (+Z is bow / forward)
  const hull = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.68), hullMat);
  hull.position.y = 0.08;
  hull.castShadow = true;
  boat.add(hull);

  const bow = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.28, 4), trimMat);
  bow.rotation.x = Math.PI / 2;
  bow.rotation.y = Math.PI / 4;
  bow.position.set(0, 0.1, 0.46);
  bow.castShadow = true;
  boat.add(bow);

  // Mast
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.03, 0.82, 8), mastMat);
  mast.position.set(0, 0.48, 0.04);
  mast.castShadow = true;
  boat.add(mast);

  // Crossbar
  const yard = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.48, 6), mastMat);
  yard.rotation.z = Math.PI / 2;
  yard.position.set(0, 0.66, 0.07);
  boat.add(yard);

  // Billowing sail
  const sail = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.46, 4, 4), sailMat);
  const posAttr = sail.geometry.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const px = posAttr.getX(i);
    const py = posAttr.getY(i);
    const bulge = (1 - (px / 0.24) ** 2) * (1 - (py / 0.25) ** 2) * 0.11;
    posAttr.setZ(i, bulge);
  }
  sail.geometry.computeVertexNormals();
  sail.position.set(0, 0.46, 0.09);
  sail.castShadow = true;
  boat.add(sail);

  // Pennant flag at top of mast
  const flag = new THREE.Mesh(
    new THREE.ConeGeometry(0.05, 0.2, 3),
    new THREE.MeshStandardMaterial({ color: pennantHex, roughness: 0.45 }),
  );
  flag.rotation.z = -Math.PI / 2;
  flag.position.set(0.09, 0.86, 0.04);
  boat.add(flag);

  // Water ripple ring under boat
  const wake = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.45, 18), wakeMat);
  wake.rotation.x = -Math.PI / 2;
  wake.scale.set(0.75, 1.35, 1);
  wake.position.y = 0.015;
  boat.add(wake);

  return boat;
}

/**
 * Build a complete Catan 3D terrain hex with a clean central clearing for the Number Token
 */
export async function buildKayKitTerrainHex(terrain: TerrainType): Promise<THREE.Group> {
  const group = new THREE.Group();

  const baseTile = await loadKayKitModel('tiles/base/hex_grass.gltf');
  const palette = TERRAIN_BASE_COLORS[terrain];
  applyDistinctTerrainBaseMaterial(baseTile, palette.surfaceHex);
  group.add(baseTile);

  if (terrain === 'wood') {
    group.add(createCenterTokenPad(palette.padHex));
    const [tree1, tree2, tree3, tree4, tree5, lumber] = await Promise.all([
      loadKayKitModel('decoration/nature/tree_single_A.gltf'),
      loadKayKitModel('decoration/nature/tree_single_B.gltf'),
      loadKayKitModel('decoration/nature/tree_single_A.gltf'),
      loadKayKitModel('decoration/nature/tree_single_B.gltf'),
      loadKayKitModel('decoration/nature/tree_single_A.gltf'),
      loadKayKitModel('decoration/props/resource_lumber.gltf'),
    ]);
    const treePlacements = [
      { obj: tree1, x: -0.58, z: -0.34, s: 0.78, ry: 0.3 },
      { obj: tree2, x: 0.04, z: -0.66, s: 0.84, ry: 1.2 },
      { obj: tree3, x: 0.58, z: -0.32, s: 0.74, ry: 2.1 },
      { obj: tree4, x: -0.56, z: 0.36, s: 0.76, ry: -0.8 },
      { obj: tree5, x: 0.02, z: 0.68, s: 0.7, ry: 0.9 },
    ];
    for (const tp of treePlacements) {
      tp.obj.scale.setScalar(tp.s);
      tp.obj.position.set(tp.x, 0, tp.z);
      tp.obj.rotation.y = tp.ry;
      group.add(tp.obj);
    }
    lumber.scale.setScalar(0.8);
    lumber.position.set(0.52, 0, 0.36);
    lumber.rotation.y = 0.55;
    group.add(lumber);
  } else if (terrain === 'brick') {
    // Brick Kiln hex: 1 Kiln House + 1 Stacked Brick Pile + clear center for token
    group.add(createCenterTokenPad(palette.padHex));
    const [kilnHouse, wheelbarrow] = await Promise.all([
      loadKayKitModel('buildings/red/building_blacksmith_red.gltf'),
      loadKayKitModel('decoration/props/wheelbarrow.gltf'),
    ]);
    kilnHouse.scale.setScalar(0.42);
    kilnHouse.position.set(-0.48, 0, -0.36);
    kilnHouse.rotation.y = 0.55;
    group.add(kilnHouse);

    const brickPile = createBrickPile3D();
    brickPile.position.set(0.5, 0, -0.22);
    brickPile.rotation.y = -0.38;
    group.add(brickPile);

    wheelbarrow.scale.setScalar(1.2);
    wheelbarrow.position.set(0.46, 0, 0.42);
    wheelbarrow.rotation.y = -1.1;
    group.add(wheelbarrow);
  } else if (terrain === 'sheep') {
    group.add(createCenterTokenPad(palette.padHex));
    const [hill, tree] = await Promise.all([
      loadKayKitModel('decoration/nature/hill_single_A.gltf'),
      loadKayKitModel('decoration/nature/tree_single_B.gltf'),
    ]);
    hill.scale.setScalar(0.45);
    hill.position.set(-0.48, 0, -0.44);
    group.add(hill);

    tree.scale.setScalar(0.66);
    tree.position.set(0.54, 0, -0.34);
    group.add(tree);

    group.add(createMiniSheepFlock());
  } else if (terrain === 'wheat') {
    group.add(createCenterTokenPad(palette.padHex));
    const [windmill, sack] = await Promise.all([
      loadKayKitModel('buildings/yellow/building_windmill_yellow.gltf'),
      loadKayKitModel('decoration/props/sack.gltf'),
    ]);
    windmill.scale.setScalar(0.34);
    windmill.position.set(-0.52, 0, -0.4);
    windmill.rotation.y = 0.6;
    group.add(windmill);

    sack.scale.setScalar(2.0);
    sack.position.set(0.52, 0, 0.38);
    group.add(sack);

    group.add(createWheatField3D());
  } else if (terrain === 'ore') {
    group.add(createCenterTokenPad(palette.padHex));
    const [rockA, rockC, stoneStack] = await Promise.all([
      loadKayKitModel('decoration/nature/rock_single_A.gltf'),
      loadKayKitModel('decoration/nature/rock_single_C.gltf'),
      loadKayKitModel('decoration/props/resource_stone.gltf'),
    ]);

    const peak1 = createOreCrag3D(0.95, 0.36);
    peak1.position.set(-0.46, 0, -0.44);
    const peak2 = createOreCrag3D(0.82, 0.32);
    peak2.position.set(0.48, 0, -0.38);
    const peak3 = createOreCrag3D(0.68, 0.28);
    peak3.position.set(-0.54, 0, 0.34);
    group.add(peak1, peak2, peak3);

    tintModel(rockA, 0x475569, 0.5);
    rockA.scale.setScalar(1.3);
    rockA.position.set(0.06, 0, -0.68);
    group.add(rockA);

    tintModel(rockC, 0x475569, 0.5);
    rockC.scale.setScalar(1.1);
    rockC.position.set(0.08, 0, 0.66);
    group.add(rockC);

    stoneStack.scale.setScalar(0.92);
    stoneStack.position.set(0.5, 0, 0.36);
    group.add(stoneStack);
  } else {
    // Desert: Golden sand dunes + Saguaro Cacti + sandstone rocks
    group.add(createSandDunes3D());

    const cactusPlacements = [
      { x: -0.56, z: -0.26, s: 0.95, ry: 0.4 },
      { x: 0.54, z: -0.32, s: 0.82, ry: -0.8 },
      { x: 0.46, z: 0.44, s: 0.88, ry: 1.5 },
      { x: -0.42, z: 0.48, s: 0.72, ry: -1.6 },
    ];
    for (const cp of cactusPlacements) {
      const cactus = createDesertCactus3D(cp.s);
      cactus.position.set(cp.x, 0, cp.z);
      cactus.rotation.y = cp.ry;
      group.add(cactus);
    }

    const rock = await loadKayKitModel('decoration/nature/rock_single_B.gltf');
    tintModel(rock, 0xc97b42, 0.65);
    rock.scale.setScalar(1.25);
    rock.position.set(0.0, 0, -0.62);
    group.add(rock);
  }

  return group;
}

/**
 * Crisp 3D Number Token cylinder placed cleanly at hex center (0, 0.06, 0)
 */
export function createNumberTokenMesh(num: number, highlighted: boolean): THREE.Group {
  const tokenGroup = new THREE.Group();
  const isRed = num === 6 || num === 8;
  const pipsMap: Record<number, number> = {
    2: 1, 12: 1, 3: 2, 11: 2, 4: 3, 10: 3, 5: 4, 9: 4, 6: 5, 8: 5,
  };
  const pips = pipsMap[num] ?? 0;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = highlighted ? '#FEF08A' : '#FFFDF5';
  ctx.beginPath();
  ctx.arc(128, 128, 124, 0, Math.PI * 2);
  ctx.fill();

  ctx.lineWidth = 14;
  ctx.strokeStyle = highlighted ? '#F59E0B' : isRed ? '#DC2626' : '#B45309';
  ctx.stroke();

  ctx.fillStyle = isRed ? '#DC2626' : '#0F172A';
  ctx.font = '900 112px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(num), 128, 110);

  for (let i = 0; i < pips; i++) {
    const px = 128 + (i - (pips - 1) / 2) * 26;
    ctx.beginPath();
    ctx.arc(px, 186, 8.5, 0, Math.PI * 2);
    ctx.fill();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;

  const sideMat = new THREE.MeshStandardMaterial({
    color: highlighted ? 0xf59e0b : 0x78350f,
    roughness: 0.55,
  });
  const topMat = new THREE.MeshStandardMaterial({
    map: texture,
    roughness: 0.35,
    emissive: highlighted ? new THREE.Color(0xf59e0b) : new THREE.Color(0x000000),
    emissiveIntensity: highlighted ? 0.35 : 0,
  });

  const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.36, 0.11, 28), [
    sideMat,
    topMat,
    sideMat,
  ]);
  coin.position.y = 0.065;
  coin.castShadow = true;
  coin.receiveShadow = true;
  tokenGroup.add(coin);

  return tokenGroup;
}

export function createHarborBadgeSprite(label: string, isOwned: boolean): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 110;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = isOwned ? '#059669' : '#0F172A';
  ctx.strokeStyle = isOwned ? '#6EE7B7' : '#FBBF24';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.roundRect(10, 14, 236, 82, 26);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 40px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 128, 56);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(1.05, 0.45, 1);
  return sprite;
}

export function createRobberPawn3D(): THREE.Group {
  const pawn = new THREE.Group();
  const cloakMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.55,
    metalness: 0.2,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.3,
    metalness: 0.6,
  });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xef4444,
    emissiveIntensity: 1.5,
  });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.1, 18), goldMat);
  base.position.y = 0.05;
  base.castShadow = true;
  pawn.add(base);

  const body = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.58, 16), cloakMat);
  body.position.y = 0.38;
  body.castShadow = true;
  pawn.add(body);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.135, 16, 14), cloakMat);
  head.position.y = 0.72;
  head.castShadow = true;
  pawn.add(head);

  const leftEye = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 8), eyeMat);
  leftEye.position.set(-0.045, 0.73, 0.118);
  const rightEye = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 8), eyeMat);
  rightEye.position.set(0.045, 0.73, 0.118);
  pawn.add(leftEye, rightEye);

  return pawn;
}
