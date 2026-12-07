import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { PlayerColor, TerrainType } from '@zet/shared';

const BASE_PATH = '/assets/3dmap/';
const loader = new GLTFLoader();
const templateCache = new Map<string, Promise<THREE.Group>>();

export const KAYKIT_HEX_RADIUS = 2 / Math.sqrt(3); // ~1.154700538

export function loadKayKitModel(relativePath: string): Promise<THREE.Group> {
  let cached = templateCache.get(relativePath);
  if (!cached) {
    cached = new Promise<THREE.Group>((resolve, reject) => {
      loader.load(
        `${BASE_PATH}${relativePath}`,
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
    templateCache.set(relativePath, cached);
  }
  return cached.then((tpl) => tpl.clone(true));
}

/**
 * Nhân bản vật liệu và phủ nhẹ màu sắc sinh học để phân biệt rõ 6 loại địa hình Catan
 * mà vẫn giữ nguyên 100% họa tiết medieval sắc nét của KayKit.
 */
export function tintModel(root: THREE.Object3D, tintHex: number, strength = 0.35): void {
  const tintColor = new THREE.Color(tintHex);
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const applyOne = (mat: THREE.Material) => {
      const cloned = mat.clone();
      if ('color' in cloned && cloned.color instanceof THREE.Color) {
        cloned.color.lerp(tintColor, strength);
      }
      if ('roughness' in cloned && typeof cloned.roughness === 'number') {
        cloned.roughness = Math.min(0.92, Math.max(0.45, cloned.roughness));
      }
      return cloned;
    };
    obj.material = Array.isArray(obj.material)
      ? obj.material.map(applyOne)
      : applyOne(obj.material);
  });
}

export const TERRAIN_TINT_HEX: Record<TerrainType, { hex: number; strength: number }> = {
  wood: { hex: 0x2d6a4f, strength: 0.36 },
  brick: { hex: 0xd96b38, strength: 0.56 },
  sheep: { hex: 0x8be26b, strength: 0.28 },
  wheat: { hex: 0xf4c430, strength: 0.48 },
  ore: { hex: 0x7b8794, strength: 0.52 },
  desert: { hex: 0xe6be7a, strength: 0.62 },
};

export function getKayKitBuildingPath(
  kind: 'settlement' | 'city',
  color: PlayerColor,
): { path: string; tint?: { hex: number; strength: number } } {
  const folder =
    color === 'red'
      ? 'red'
      : color === 'blue'
        ? 'blue'
        : color === 'orange'
          ? 'yellow'
          : 'blue';

  const file =
    kind === 'city'
      ? `buildings/${folder}/building_castle_${folder}.gltf`
      : `buildings/${folder}/building_home_A_${folder}.gltf`;

  if (color === 'orange') {
    return { path: file, tint: { hex: 0xf97316, strength: 0.42 } };
  }
  if (color === 'white') {
    return { path: file, tint: { hex: 0xf8fafc, strength: 0.72 } };
  }
  return { path: file };
}

/**
 * Tạo đàn cừu 3D mini đáng yêu đặt trên ô Đồng Thảo Nguyên
 */
export function createMiniSheepFlock(): THREE.Group {
  const flock = new THREE.Group();
  const woolMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.9 });
  const faceMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.8 });

  const placements = [
    { x: -0.35, z: -0.25, rot: 0.4 },
    { x: 0.32, z: -0.3, rot: -1.1 },
    { x: -0.18, z: 0.15, rot: 2.1 },
    { x: 0.42, z: 0.12, rot: -0.5 },
  ];

  for (const p of placements) {
    const sheep = new THREE.Group();
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), woolMat);
    body.scale.set(1.25, 0.95, 0.95);
    body.position.y = 0.12;
    body.castShadow = true;
    sheep.add(body);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), faceMat);
    head.position.set(0.12, 0.15, 0);
    sheep.add(head);

    sheep.position.set(p.x, 0, p.z);
    sheep.rotation.y = p.rot;
    flock.add(sheep);
  }
  return flock;
}

/**
 * Dựng trọn vẹn 1 khối ô địa hình Catan 3D bằng mô hình KayKit Medieval Hexagon Pack
 */
export async function buildKayKitTerrainHex(terrain: TerrainType): Promise<THREE.Group> {
  const group = new THREE.Group();

  const baseTile = await loadKayKitModel('tiles/base/hex_grass.gltf');
  const tint = TERRAIN_TINT_HEX[terrain];
  tintModel(baseTile, tint.hex, tint.strength);
  group.add(baseTile);

  if (terrain === 'wood') {
    const [treesA, lumber] = await Promise.all([
      loadKayKitModel('decoration/nature/trees_A_large.gltf'),
      loadKayKitModel('decoration/props/resource_lumber.gltf'),
    ]);
    treesA.scale.setScalar(0.95);
    treesA.position.set(0, 0, -0.06);
    group.add(treesA);

    lumber.scale.setScalar(0.85);
    lumber.position.set(0.32, 0, 0.42);
    lumber.rotation.y = 0.6;
    group.add(lumber);
  } else if (terrain === 'brick') {
    const [hills, rock, cart] = await Promise.all([
      loadKayKitModel('decoration/nature/hills_A.gltf'),
      loadKayKitModel('decoration/nature/rock_single_A.gltf'),
      loadKayKitModel('decoration/props/wheelbarrow.gltf'),
    ]);
    tintModel(hills, 0xc8522e, 0.65);
    hills.scale.setScalar(0.92);
    hills.position.set(-0.04, 0, -0.1);
    group.add(hills);

    tintModel(rock, 0xb84a27, 0.68);
    rock.scale.setScalar(0.85);
    rock.position.set(0.45, 0, 0.28);
    group.add(rock);

    cart.scale.setScalar(0.9);
    cart.position.set(-0.36, 0, 0.36);
    cart.rotation.y = 1.1;
    group.add(cart);
  } else if (terrain === 'sheep') {
    const [hill, tree] = await Promise.all([
      loadKayKitModel('decoration/nature/hill_single_A.gltf'),
      loadKayKitModel('decoration/nature/tree_single_B.gltf'),
    ]);
    hill.scale.setScalar(0.68);
    hill.position.set(-0.28, 0, -0.28);
    group.add(hill);

    tree.scale.setScalar(0.78);
    tree.position.set(0.44, 0, -0.18);
    group.add(tree);

    group.add(createMiniSheepFlock());
  } else if (terrain === 'wheat') {
    const [grain, mill] = await Promise.all([
      loadKayKitModel('buildings/neutral/building_grain.gltf'),
      loadKayKitModel('buildings/yellow/building_windmill_yellow.gltf'),
    ]);
    grain.scale.setScalar(0.96);
    group.add(grain);

    mill.scale.setScalar(0.42);
    mill.position.set(-0.34, 0, -0.34);
    mill.rotation.y = 0.55;
    group.add(mill);
  } else if (terrain === 'ore') {
    const [mountain, stone] = await Promise.all([
      loadKayKitModel('decoration/nature/mountain_A_grass.gltf'),
      loadKayKitModel('decoration/props/resource_stone.gltf'),
    ]);
    tintModel(mountain, 0x64748b, 0.42);
    mountain.scale.setScalar(0.92);
    mountain.position.set(0, 0, -0.12);
    group.add(mountain);

    stone.scale.setScalar(0.95);
    stone.position.set(-0.38, 0, 0.36);
    group.add(stone);
  } else {
    // Desert (Hoang Mạc)
    const [dirt, rock, tent] = await Promise.all([
      loadKayKitModel('buildings/neutral/building_dirt.gltf'),
      loadKayKitModel('decoration/nature/rock_single_B.gltf'),
      loadKayKitModel('decoration/props/tent.gltf'),
    ]);
    tintModel(dirt, 0xe8c382, 0.55);
    group.add(dirt);

    tintModel(rock, 0xc97b42, 0.55);
    rock.scale.setScalar(0.85);
    rock.position.set(-0.38, 0, -0.26);
    group.add(rock);

    tent.scale.setScalar(0.9);
    tent.position.set(0.36, 0, -0.14);
    tent.rotation.y = -0.6;
    group.add(tent);
  }

  return group;
}

/**
 * Tạo đồng xu số 3D (CanvasTexture sắc nét đặt trên khối trụ gỗ)
 */
export function createNumberTokenMesh(num: number, highlighted: boolean): THREE.Group {
  const g = new THREE.Group();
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

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;

  const sideMat = new THREE.MeshStandardMaterial({
    color: highlighted ? 0xf59e0b : 0x78350f,
    roughness: 0.6,
  });
  const topMat = new THREE.MeshStandardMaterial({
    map: tex,
    roughness: 0.35,
    emissive: highlighted ? new THREE.Color(0xf59e0b) : new THREE.Color(0x000000),
    emissiveIntensity: highlighted ? 0.35 : 0,
  });

  const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 0.1, 28), [
    sideMat,
    topMat,
    sideMat,
  ]);
  coin.position.y = 0.06;
  coin.castShadow = true;
  coin.receiveShadow = true;
  g.add(coin);

  return g;
}

/**
 * Tạo biển hiệu Cảng Biển 3D (Sprite luôn hướng về Camera)
 */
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

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.05, 0.45, 1);
  return sprite;
}

/**
 * Tạo tượng Quân Cướp 3D đứng trên ô đất
 */
export function createRobberPawn3D(): THREE.Group {
  const g = new THREE.Group();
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

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.1, 18), goldMat);
  base.position.y = 0.05;
  base.castShadow = true;
  g.add(base);

  const body = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.62, 16), cloakMat);
  body.position.y = 0.4;
  body.castShadow = true;
  g.add(body);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.145, 16, 14), cloakMat);
  head.position.y = 0.76;
  head.castShadow = true;
  g.add(head);

  const leftEye = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), eyeMat);
  leftEye.position.set(-0.048, 0.77, 0.125);
  const rightEye = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), eyeMat);
  rightEye.position.set(0.048, 0.77, 0.125);
  g.add(leftEye, rightEye);

  return g;
}
