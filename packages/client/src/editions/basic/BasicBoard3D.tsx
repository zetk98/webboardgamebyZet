import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  axialToPixel,
  BoardGraph,
  computeCoordsHorizontalOffset,
  HexTile,
  PlacedBuilding,
  PlacedRoad,
  PLAYER_COLOR_HEX,
  PlayerColor,
  RESOURCE_META,
} from '@zet/shared';
import {
  buildKayKitTerrainHex,
  createHarborBadgeSprite,
  createMedievalSailboat3D,
  createNumberTokenMesh,
  createRobberPawn3D,
  getKayKitBuildingPath,
  KAYKIT_HEX_RADIUS,
  loadKayKitModel,
  tintModel,
} from './kaykitAssetLoader';

export type BoardActionMode = 'none' | 'road' | 'settlement' | 'city' | 'robber';

interface BasicBoard3DProps {
  tiles: HexTile[];
  graph: BoardGraph;
  hexRadius: number;
  rolledSum: number | null;
  harvestHighlightActive: boolean;
  latestActionSeq: number;
  robberActionSeq: number;
  showEmptyFrameOnly: boolean;
  actionMode: BoardActionMode;
  activePlayerId: string;
  activePlayerColor: PlayerColor;
  roads: PlacedRoad[];
  buildings: PlacedBuilding[];
  legalRoadEdgeIds: string[];
  legalSettlementVertexIds: string[];
  legalCityVertexIds: string[];
  ownedHarborIds: string[];
  allowSameTeamAdjacent?: boolean;
  statusBannerText?: string | null;
  onSelectTile?: (tile: HexTile) => void;
  onPlaceRoad?: (edgeId: string) => void;
  onPlaceSettlement?: (vertexId: string) => void;
  onUpgradeCity?: (vertexId: string) => void;
  onMoveRobber?: (tileId: string) => void;
}

interface ClickTargetData {
  kind: 'tile' | 'vertex_settlement' | 'vertex_city' | 'edge_road';
  id: string;
  tile?: HexTile;
}

const AXIAL_DIRS = [
  { q: 1, r: 0 },
  { q: -1, r: 0 },
  { q: 0, r: 1 },
  { q: 0, r: -1 },
  { q: 1, r: -1 },
  { q: -1, r: 1 },
];

export const BasicBoard3D: React.FC<BasicBoard3DProps> = ({
  tiles,
  graph,
  hexRadius,
  rolledSum,
  harvestHighlightActive,
  latestActionSeq,
  robberActionSeq,
  showEmptyFrameOnly,
  actionMode,
  activePlayerId,
  activePlayerColor,
  roads,
  buildings,
  legalRoadEdgeIds,
  legalSettlementVertexIds,
  legalCityVertexIds,
  ownedHarborIds,
  allowSameTeamAdjacent = true,
  statusBannerText,
  onSelectTile,
  onPlaceRoad,
  onPlaceSettlement,
  onUpgradeCity,
  onMoveRobber,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [cameraTiltLabel, setCameraTiltLabel] = useState<'3D' | 'Cao' | 'Nghiêng'>('3D');
  const [zoomPct, setZoomPct] = useState<number>(100);
  const [isLoadingModels, setIsLoadingModels] = useState(true);

  // Refs tới scene layers để cập nhật mượt mà không cần khởi tạo lại WebGLRenderer!
  const threeRef = useRef<{
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    tilesLayer: THREE.Group;
    waterLayer: THREE.Group;
    boatsLayer: THREE.Group;
    harborsLayer: THREE.Group;
    piecesLayer: THREE.Group;
    markersLayer: THREE.Group;
    robberLayer: THREE.Group;
    tileMeshesById: Map<string, THREE.Group>;
    boatsList: Array<{
      mesh: THREE.Group;
      orbitRadiusX: number;
      orbitRadiusZ: number;
      speed: number;
      phase: number;
      direction: 1 | -1;
      bobOffset: number;
    }>;
    interactiveMeshes: THREE.Object3D[];
    hoveredMesh: THREE.Object3D | null;
    animatedDrops: Array<{ obj: THREE.Object3D; startY: number; targetY: number; t: number }>;
    baseDistance: number;
  } | null>(null);

  const callbacksRef = useRef({
    onSelectTile,
    onPlaceRoad,
    onPlaceSettlement,
    onUpgradeCity,
    onMoveRobber,
    actionMode,
  });
  callbacksRef.current = {
    onSelectTile,
    onPlaceRoad,
    onPlaceSettlement,
    onUpgradeCity,
    onMoveRobber,
    actionMode,
  };

  const harvestRef = useRef({ harvestHighlightActive, rolledSum });
  harvestRef.current = { harvestHighlightActive, rolledSum };

  const worldScale = KAYKIT_HEX_RADIUS / (hexRadius || 54);
  const qOffset = useMemo(
    () => computeCoordsHorizontalOffset(tiles.map((t) => t.coord)),
    [tiles],
  );

  // Khóa duy nhất khi bản đồ đổi sang map mới
  const boardLayoutKey = useMemo(
    () => tiles.map((t) => `${t.id}:${t.terrain}:${t.numberToken}`).join('|'),
    [tiles],
  );

  // ==================== 1. KHỞI TẠO WEBGL SCENE, ÁNH SÁNG & ORBIT CONTROLS ====================
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x071a30);
    scene.fog = new THREE.FogExp2(0x071a30, 0.016);

    const width = container.clientWidth || 1000;
    const height = container.clientHeight || 700;

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.2, 160);
    camera.position.set(0, 11.2, 12.6);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.maxPolarAngle = Math.PI * 0.44;
    controls.minPolarAngle = 0.18;
    controls.minDistance = 6.5;
    controls.maxDistance = 30;
    controls.target.set(0, -0.35, 0.4);
    controls.update();

    // Hệ thống ánh sáng Hoàng hôn Địa Trung Hải làm nổi bật các khối KayKit 3D
    const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x1e3a5f, 0.95);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xfff5db, 1.95);
    sunLight.position.set(11, 18, 9);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(2048, 2048);
    sunLight.shadow.camera.near = 2;
    sunLight.shadow.camera.far = 48;
    const d = 14;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.0008;
    scene.add(sunLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.55);
    rimLight.position.set(-12, 8, -10);
    scene.add(rimLight);

    // Mặt biển đại dương vô tận bên dưới đảo lục giác KayKit
    const oceanGeo = new THREE.CircleGeometry(65, 48);
    const oceanMat = new THREE.MeshStandardMaterial({
      color: 0x0b3b64,
      roughness: 0.35,
      metalness: 0.15,
    });
    const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
    oceanMesh.rotation.x = -Math.PI / 2;
    oceanMesh.position.y = -0.36;
    oceanMesh.receiveShadow = true;
    scene.add(oceanMesh);

    const waterLayer = new THREE.Group();
    const boatsLayer = new THREE.Group();
    const tilesLayer = new THREE.Group();
    const harborsLayer = new THREE.Group();
    const piecesLayer = new THREE.Group();
    const markersLayer = new THREE.Group();
    const robberLayer = new THREE.Group();
    scene.add(waterLayer, boatsLayer, tilesLayer, harborsLayer, piecesLayer, markersLayer, robberLayer);

    const stateObj = {
      renderer,
      scene,
      camera,
      controls,
      tilesLayer,
      waterLayer,
      boatsLayer,
      harborsLayer,
      piecesLayer,
      markersLayer,
      robberLayer,
      tileMeshesById: new Map<string, THREE.Group>(),
      boatsList: [] as Array<{
        mesh: THREE.Group;
        orbitRadiusX: number;
        orbitRadiusZ: number;
        speed: number;
        phase: number;
        direction: 1 | -1;
        bobOffset: number;
      }>,
      interactiveMeshes: [] as THREE.Object3D[],
      hoveredMesh: null as THREE.Object3D | null,
      animatedDrops: [] as Array<{
        obj: THREE.Object3D;
        startY: number;
        targetY: number;
        t: number;
      }>,
      baseDistance: 16.8,
    };
    threeRef.current = stateObj;

    // Raycaster xử lý Hover & Click chính xác (tách biệt Drag camera vs Click đặt quân)
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downX = 0;
    let downY = 0;

    const getPointerNDC = (ev: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const findTargetData = (obj: THREE.Object3D | null): ClickTargetData | null => {
      let curr: THREE.Object3D | null = obj;
      while (curr) {
        if (curr.userData?.clickTarget) {
          return curr.userData.clickTarget as ClickTargetData;
        }
        curr = curr.parent;
      }
      return null;
    };

    const onPointerDown = (ev: PointerEvent) => {
      downX = ev.clientX;
      downY = ev.clientY;
    };

    const onPointerMove = (ev: PointerEvent) => {
      getPointerNDC(ev);
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(stateObj.interactiveMeshes, true);
      const hitObj = hits[0]?.object ?? null;
      const target = findTargetData(hitObj);

      if (stateObj.hoveredMesh && stateObj.hoveredMesh !== hitObj) {
        stateObj.hoveredMesh.scale.setScalar(1);
        stateObj.hoveredMesh = null;
      }

      if (target && target.kind !== 'tile') {
        renderer.domElement.style.cursor = 'pointer';
        let rootMarker: THREE.Object3D | null = hitObj;
        while (rootMarker && !rootMarker.userData?.clickTarget) {
          rootMarker = rootMarker.parent;
        }
        if (rootMarker) {
          rootMarker.scale.setScalar(1.22);
          stateObj.hoveredMesh = rootMarker;
        }
      } else if (target && target.kind === 'tile' && callbacksRef.current.actionMode === 'robber') {
        renderer.domElement.style.cursor = 'pointer';
      } else {
        renderer.domElement.style.cursor = 'grab';
      }
    };

    const onPointerUp = (ev: PointerEvent) => {
      if (Math.hypot(ev.clientX - downX, ev.clientY - downY) > 6) return;
      getPointerNDC(ev);
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(stateObj.interactiveMeshes, true);
      if (hits.length === 0) return;

      // Ưu tiên nhấn trúng điểm xây dựng (vertex/edge) trước rồi mới tới ô đất (tile)
      let chosen: ClickTargetData | null = null;
      for (const h of hits) {
        const data = findTargetData(h.object);
        if (!data) continue;
        if (data.kind !== 'tile') {
          chosen = data;
          break;
        }
        if (!chosen) chosen = data;
      }

      if (!chosen) return;
      const cb = callbacksRef.current;
      if (chosen.kind === 'vertex_settlement') {
        cb.onPlaceSettlement?.(chosen.id);
      } else if (chosen.kind === 'vertex_city') {
        cb.onUpgradeCity?.(chosen.id);
      } else if (chosen.kind === 'edge_road') {
        cb.onPlaceRoad?.(chosen.id);
      } else if (chosen.kind === 'tile' && chosen.tile) {
        if (cb.actionMode === 'robber' && !chosen.tile.hasRobber) {
          cb.onMoveRobber?.(chosen.id);
        } else {
          cb.onSelectTile?.(chosen.tile);
        }
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 1000;
      const h = container.clientHeight || 700;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    // Vòng lặp Render 60fps: hiệu ứng nổi khối ô thu hoạch + quân cờ rơi mượt + nhịp thở điểm xây dựng
    let rafId = 0;
    const clock = new THREE.Clock();

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(0.05, clock.getDelta());
      const elapsed = clock.getElapsedTime();

      controls.update();

      const dist = camera.position.distanceTo(controls.target);
      const pct = Math.round((stateObj.baseDistance / Math.max(4, dist)) * 100);
      setZoomPct((prev) => (Math.abs(prev - pct) >= 3 ? pct : prev));

      // Hiệu ứng ô trúng số xúc xắc nổi bổng 3D lên khỏi mặt biển!
      const { harvestHighlightActive: activeHarvest, rolledSum: sumNow } = harvestRef.current;
      stateObj.tileMeshesById.forEach((tileGroup) => {
        const meta = tileGroup.userData.tileMeta as HexTile | undefined;
        if (!meta) return;
        const isHit =
          activeHarvest &&
          sumNow !== null &&
          sumNow !== 7 &&
          meta.numberToken === sumNow &&
          !meta.hasRobber;
        const targetY = isHit ? 0.52 + Math.sin(elapsed * 7) * 0.08 : 0;
        tileGroup.position.y += (targetY - tileGroup.position.y) * Math.min(1, dt * 9);
      });

      // Hiệu ứng rơi từ trên xuống cho Nhà, Đường, Thành Phố, Quân Cướp mới đặt
      for (let i = stateObj.animatedDrops.length - 1; i >= 0; i--) {
        const item = stateObj.animatedDrops[i];
        item.t = Math.min(1, item.t + dt * 2.4);
        const ease = 1 - Math.pow(1 - item.t, 3);
        const bounce = Math.sin(item.t * Math.PI) * 0.14 * (1 - item.t);
        item.obj.position.y = item.startY + (item.targetY - item.startY) * ease + bounce;
        if (item.t >= 1) {
          item.obj.position.y = item.targetY;
          stateObj.animatedDrops.splice(i, 1);
        }
      }

      // Nhịp nhấp nháy nhẹ trên các điểm đặt quân hợp lệ
      stateObj.markersLayer.children.forEach((child, idx) => {
        if (child !== stateObj.hoveredMesh && child.userData.pulseMarker) {
          const s = 1 + Math.sin(elapsed * 4.5 + idx * 0.4) * 0.1;
          child.scale.setScalar(s);
        }
      });

      // Đội thuyền buồm 3D bơi lượn êm ái quanh vùng biển ngoài cảng
      for (const boat of stateObj.boatsList) {
        const angle = boat.phase + elapsed * boat.speed * boat.direction;
        const bx = Math.cos(angle) * boat.orbitRadiusX;
        const bz = Math.sin(angle) * boat.orbitRadiusZ;
        const vx = -Math.sin(angle) * boat.orbitRadiusX * boat.direction;
        const vz = Math.cos(angle) * boat.orbitRadiusZ * boat.direction;

        boat.mesh.position.set(
          bx,
          -0.27 + Math.sin(elapsed * 2.2 + boat.bobOffset) * 0.045,
          bz,
        );
        boat.mesh.rotation.y = Math.atan2(vx, vz);
        boat.mesh.rotation.z = Math.sin(elapsed * 1.9 + boat.bobOffset) * 0.075;
        boat.mesh.rotation.x = Math.cos(elapsed * 1.6 + boat.bobOffset) * 0.035;
      }

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      threeRef.current = null;
    };
  }, []);

  // ==================== 2. XÂY DỰNG ĐẢO KAYKIT 3D & VÒNG BIỂN KHI ĐỔI MAP ====================
  useEffect(() => {
    const ctx = threeRef.current;
    if (!ctx) return;
    let cancelled = false;
    setIsLoadingModels(true);

    const buildIsland = async () => {
      ctx.tilesLayer.clear();
      ctx.waterLayer.clear();
      ctx.boatsLayer.clear();
      ctx.boatsList = [];
      ctx.tileMeshesById.clear();

      // Tự động căn khoảng cách camera vừa khít kích thước Map (2x2 -> 5x5)
      let maxR = 4.5;
      const landSet = new Set<string>();
      for (const t of tiles) {
        landSet.add(`${t.coord.q},${t.coord.r}`);
        const p = axialToPixel(t.coord.q, t.coord.r, hexRadius, qOffset);
        const d = Math.hypot(p.x * worldScale, p.y * worldScale);
        if (d > maxR) maxR = d;
      }

      // Thả 5 chiếc thuyền buồm 3D bơi vòng quanh vùng biển ngoài cảng
      const sailColors = [0xfffbeb, 0xfef08a, 0xfecaca, 0xbae6fd, 0xfde68a];
      const boatConfigs = [
        { rx: maxR + 2.55, rz: maxR + 2.25, speed: 0.16, phase: 0.3, dir: 1 as const },
        { rx: maxR + 3.05, rz: maxR + 2.7, speed: 0.13, phase: 2.1, dir: -1 as const },
        { rx: maxR + 2.75, rz: maxR + 3.15, speed: 0.15, phase: 4.0, dir: 1 as const },
        { rx: maxR + 3.45, rz: maxR + 2.95, speed: 0.11, phase: 5.3, dir: -1 as const },
        { rx: maxR + 2.35, rz: maxR + 2.85, speed: 0.17, phase: 1.15, dir: 1 as const },
      ];
      boatConfigs.forEach((bc, idx) => {
        const boatMesh = createMedievalSailboat3D(sailColors[idx % sailColors.length]);
        boatMesh.scale.setScalar(0.82 + (idx % 2) * 0.12);
        ctx.boatsLayer.add(boatMesh);
        ctx.boatsList.push({
          mesh: boatMesh,
          orbitRadiusX: bc.rx,
          orbitRadiusZ: bc.rz,
          speed: bc.speed,
          phase: bc.phase,
          direction: bc.dir,
          bobOffset: idx * 1.4,
        });
      });

      const idealDist = Math.max(12.5, maxR * 2.65);
      ctx.baseDistance = idealDist;
      ctx.camera.position.set(0, idealDist * 0.68, idealDist * 0.78);
      ctx.controls.target.set(0, -0.3, 0.35);
      ctx.controls.update();

      // Sinh vòng ô nước biển KayKit bao quanh đảo
      const waterCoords: Array<{ q: number; r: number }> = [];
      const seenWater = new Set<string>(landSet);
      for (const t of tiles) {
        for (const dir of AXIAL_DIRS) {
          const nq = t.coord.q + dir.q;
          const nr = t.coord.r + dir.r;
          const key = `${nq},${nr}`;
          if (!seenWater.has(key)) {
            seenWater.add(key);
            waterCoords.push({ q: nq, r: nr });
          }
        }
      }

      const waterPromises = waterCoords.map(async (wc) => {
        const wModel = await loadKayKitModel('tiles/base/hex_water.gltf');
        const p = axialToPixel(wc.q, wc.r, hexRadius, qOffset);
        wModel.position.set(p.x * worldScale, 0, p.y * worldScale);
        return wModel;
      });

      const tilePromises = tiles.map(async (tile) => {
        const group = showEmptyFrameOnly
          ? await loadKayKitModel('tiles/base/hex_grass.gltf')
          : await buildKayKitTerrainHex(tile.terrain);

        const p = axialToPixel(tile.coord.q, tile.coord.r, hexRadius, qOffset);
        group.position.set(p.x * worldScale, 0, p.y * worldScale);
        group.userData.tileMeta = tile;
        group.userData.clickTarget = {
          kind: 'tile',
          id: tile.id,
          tile,
        } satisfies ClickTargetData;

        if (!showEmptyFrameOnly && tile.numberToken !== null) {
          const token = createNumberTokenMesh(tile.numberToken, false);
          token.position.set(0, 0.03, 0);
          token.name = 'numberToken';
          group.add(token);
        }

        return { tile, group };
      });

      const [waterModels, builtTiles] = await Promise.all([
        Promise.all(waterPromises),
        Promise.all(tilePromises),
      ]);

      if (cancelled) return;
      waterModels.forEach((wm) => ctx.waterLayer.add(wm));
      builtTiles.forEach(({ tile, group }) => {
        ctx.tilesLayer.add(group);
        ctx.tileMeshesById.set(tile.id, group);
      });
      setIsLoadingModels(false);
    };

    buildIsland();
    return () => {
      cancelled = true;
    };
  }, [boardLayoutKey, showEmptyFrameOnly, hexRadius, qOffset, worldScale, tiles]);

  // ==================== 3. CẬP NHẬT ĐỒNG XU NỔI SÁNG KHI TRÚNG SỐ & QUÂN CƯỚP 3D ====================
  useEffect(() => {
    const ctx = threeRef.current;
    if (!ctx) return;

    // Cập nhật đồng xu số phát sáng vàng khi trúng xúc xắc
    tiles.forEach((tile) => {
      const group = ctx.tileMeshesById.get(tile.id);
      if (!group) return;
      group.userData.tileMeta = tile;
      group.userData.clickTarget = {
        kind: 'tile',
        id: tile.id,
        tile,
      } satisfies ClickTargetData;

      const oldToken = group.getObjectByName('numberToken');
      if (oldToken) group.remove(oldToken);

      if (!showEmptyFrameOnly && tile.numberToken !== null) {
        const isRolled =
          rolledSum !== null &&
          rolledSum !== 7 &&
          tile.numberToken === rolledSum &&
          !tile.hasRobber;
        const freshToken = createNumberTokenMesh(tile.numberToken, isRolled);
        freshToken.position.set(0, 0.03, 0);
        freshToken.name = 'numberToken';
        group.add(freshToken);
      }
    });

    // Vẽ Quân Cướp 3D đứng trên ô bị phong tỏa (đặt lệch nhẹ khỏi tâm nếu ô có đồng xu số!)
    ctx.robberLayer.clear();
    const robberTile = tiles.find((t) => t.hasRobber);
    if (robberTile && !showEmptyFrameOnly) {
      const p = axialToPixel(robberTile.coord.q, robberTile.coord.r, hexRadius, qOffset);
      const pawn = createRobberPawn3D();
      const offsetX = robberTile.numberToken ? 0.42 : 0;
      const offsetZ = robberTile.numberToken ? 0.34 : 0;
      const targetY = 0.02;
      pawn.position.set(p.x * worldScale + offsetX, robberActionSeq > 0 ? 3.2 : targetY, p.y * worldScale + offsetZ);
      ctx.robberLayer.add(pawn);
      if (robberActionSeq > 0) {
        ctx.animatedDrops.push({ obj: pawn, startY: 3.2, targetY, t: 0 });
      }
    }
  }, [tiles, rolledSum, robberActionSeq, showEmptyFrameOnly, hexRadius, qOffset, worldScale]);

  // ==================== 4. VẼ CẢNG BIỂN 3D KAYKIT (CẦU TÀU + BIỂN HIỆU) ====================
  useEffect(() => {
    const ctx = threeRef.current;
    if (!ctx) return;
    let cancelled = false;
    const ownedSet = new Set(ownedHarborIds);

    const buildHarbors = async () => {
      ctx.harborsLayer.clear();
      const pierMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.8 });

      for (const h of graph.harbors) {
        const isOwned = ownedSet.has(h.id);
        const dockX = h.dockCenter.x * worldScale;
        const dockZ = h.dockCenter.y * worldScale;
        const v1X = h.v1.x * worldScale;
        const v1Z = h.v1.y * worldScale;
        const v2X = h.v2.x * worldScale;
        const v2Z = h.v2.y * worldScale;

        const hGroup = new THREE.Group();

        // 2 cầu gỗ nối từ 2 đỉnh bờ biển ra bến cảng
        for (const [vx, vz] of [
          [v1X, v1Z],
          [v2X, v2Z],
        ]) {
          const dx = dockX - vx;
          const dz = dockZ - vz;
          const len = Math.hypot(dx, dz);
          const bridge = new THREE.Mesh(
            new THREE.BoxGeometry(0.11, 0.07, len),
            isOwned
              ? new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.6 })
              : pierMat,
          );
          bridge.position.set((vx + dockX) / 2, -0.05, (vz + dockZ) / 2);
          bridge.rotation.y = Math.atan2(dx, dz);
          bridge.castShadow = true;
          hGroup.add(bridge);
        }

        // Bến cảng KayKit + Biển hiệu tỷ lệ 2:1 / 3:1
        const crate = await loadKayKitModel('decoration/props/crate_A_big.gltf');
        if (cancelled) return;
        crate.scale.setScalar(0.58);
        crate.position.set(dockX, -0.14, dockZ);
        hGroup.add(crate);

        const label =
          h.type === 'generic'
            ? '3:1 ?'
            : `2:1 ${RESOURCE_META[h.type].shortLabel.toUpperCase()}`;
        const badge = createHarborBadgeSprite(label, isOwned);
        badge.position.set(dockX, 0.56, dockZ);
        hGroup.add(badge);

        ctx.harborsLayer.add(hGroup);
      }
    };

    buildHarbors();
    return () => {
      cancelled = true;
    };
  }, [graph.harbors, ownedHarborIds, worldScale]);

  // ==================== 5. VẼ NHÀ, THÀNH PHỐ (KAYKIT GLTF) & ĐƯỜNG 3D + ĐIỂM CHỌN TƯƠNG TÁC ====================
  useEffect(() => {
    const ctx = threeRef.current;
    if (!ctx) return;
    let cancelled = false;

    const legalRoadSet = new Set(legalRoadEdgeIds);
    const legalSettleSet = new Set(legalSettlementVertexIds);
    const legalCitySet = new Set(legalCityVertexIds);
    const buildingByVertex = new Map(buildings.map((b) => [b.vertexId, b]));
    const vertexById = new Map(graph.vertices.map((v) => [v.id, v]));
    const edgeById = new Map(graph.edges.map((e) => [e.id, e]));

    const distanceBlockedSet = new Set<string>();
    for (const b of buildings) {
      if (allowSameTeamAdjacent && b.playerId === activePlayerId) continue;
      const neighbors = graph.vertexNeighbors[b.vertexId] ?? [];
      for (const nId of neighbors) {
        if (!buildingByVertex.has(nId)) distanceBlockedSet.add(nId);
      }
    }

    const rebuildPiecesAndMarkers = async () => {
      ctx.piecesLayer.clear();
      ctx.markersLayer.clear();
      const nextInteractives: THREE.Object3D[] = [];

      // Thêm toàn bộ ô đất vào danh sách Raycast (để chọn ô / đặt Quân Cướp)
      ctx.tileMeshesById.forEach((tg) => nextInteractives.push(tg));

      if (showEmptyFrameOnly) {
        ctx.interactiveMeshes = nextInteractives;
        return;
      }

      // 1. Vẽ Con Đường 3D đã xây
      for (const r of roads) {
        const edge = edgeById.get(r.edgeId);
        if (!edge) continue;
        const x1 = edge.x1 * worldScale;
        const z1 = edge.y1 * worldScale;
        const x2 = edge.x2 * worldScale;
        const z2 = edge.y2 * worldScale;
        const dx = x2 - x1;
        const dz = z2 - z1;
        const len = Math.max(0.2, Math.hypot(dx, dz) - 0.24);

        const roadGroup = new THREE.Group();
        const beam = new THREE.Mesh(
          new THREE.BoxGeometry(0.15, 0.11, len),
          new THREE.MeshStandardMaterial({
            color: PLAYER_COLOR_HEX[r.playerColor],
            roughness: 0.42,
            metalness: 0.15,
          }),
        );
        beam.castShadow = true;
        beam.receiveShadow = true;
        roadGroup.add(beam);

        const targetY = 0.065;
        const isNew = r.actionSeq === latestActionSeq;
        roadGroup.position.set((x1 + x2) / 2, isNew ? 2.4 : targetY, (z1 + z2) / 2);
        roadGroup.rotation.y = Math.atan2(dx, dz);
        ctx.piecesLayer.add(roadGroup);

        if (isNew) {
          ctx.animatedDrops.push({ obj: roadGroup, startY: 2.4, targetY, t: 0 });
        }
      }

      // 2. Vẽ Khu Định Cư (KayKit House) & Thành Phố (KayKit Castle) đã xây
      const buildingPromises = buildings.map(async (b) => {
        const v = vertexById.get(b.vertexId);
        if (!v) return null;

        const spec = getKayKitBuildingPath(b.kind, b.playerColor);
        const model = await loadKayKitModel(spec.path);
        if (spec.tint) tintModel(model, spec.tint.hex, spec.tint.strength);

        const wrapper = new THREE.Group();
        // Đế tròn màu đội dưới chân công trình để dễ phân biệt màu người chơi từ trên cao
        const plinth = new THREE.Mesh(
          new THREE.CylinderGeometry(b.kind === 'city' ? 0.34 : 0.27, 0.36, 0.08, 20),
          new THREE.MeshStandardMaterial({
            color: PLAYER_COLOR_HEX[b.playerColor],
            roughness: 0.4,
            metalness: 0.2,
          }),
        );
        plinth.position.y = 0.04;
        plinth.receiveShadow = true;
        wrapper.add(plinth);

        model.scale.setScalar(b.kind === 'city' ? 0.29 : 0.62);
        model.position.y = 0.07;
        wrapper.add(model);

        const targetY = 0.01;
        const isNew = b.actionSeq === latestActionSeq;
        wrapper.position.set(v.x * worldScale, isNew ? 2.8 : targetY, v.y * worldScale);

        // Nếu đang ở chế độ nâng cấp Thành Phố & đỉnh này hợp lệ -> gắn vòng sáng tím click được!
        if (actionMode === 'city' && legalCitySet.has(b.vertexId)) {
          const ring = new THREE.Mesh(
            new THREE.RingGeometry(0.36, 0.5, 24),
            new THREE.MeshBasicMaterial({
              color: 0xc084fc,
              side: THREE.DoubleSide,
            }),
          );
          ring.rotation.x = -Math.PI / 2;
          ring.position.y = 0.14;
          wrapper.add(ring);

          wrapper.userData.clickTarget = {
            kind: 'vertex_city',
            id: b.vertexId,
          } satisfies ClickTargetData;
          nextInteractives.push(wrapper);
        }

        return { wrapper, isNew, targetY };
      });

      const builtPieces = await Promise.all(buildingPromises);
      if (cancelled) return;
      builtPieces.forEach((item) => {
        if (!item) return;
        ctx.piecesLayer.add(item.wrapper);
        if (item.isNew) {
          ctx.animatedDrops.push({
            obj: item.wrapper,
            startY: 2.8,
            targetY: item.targetY,
            t: 0,
          });
        }
      });

      // 3. Điểm chọn xây Đường hợp lệ (vạch phát sáng vàng)
      if (actionMode === 'road') {
        const edgeMat = new THREE.MeshStandardMaterial({
          color: 0xfde047,
          emissive: 0xf59e0b,
          emissiveIntensity: 0.85,
          transparent: true,
          opacity: 0.9,
        });
        for (const eId of legalRoadSet) {
          const edge = edgeById.get(eId);
          if (!edge) continue;
          const x1 = edge.x1 * worldScale;
          const z1 = edge.y1 * worldScale;
          const x2 = edge.x2 * worldScale;
          const z2 = edge.y2 * worldScale;
          const dx = x2 - x1;
          const dz = z2 - z1;
          const len = Math.max(0.25, Math.hypot(dx, dz) - 0.18);

          const marker = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.1, len), edgeMat);
          marker.position.set((x1 + x2) / 2, 0.11, (z1 + z2) / 2);
          marker.rotation.y = Math.atan2(dx, dz);
          marker.userData.pulseMarker = true;
          marker.userData.clickTarget = {
            kind: 'edge_road',
            id: eId,
          } satisfies ClickTargetData;
          ctx.markersLayer.add(marker);
          nextInteractives.push(marker);
        }
      }

      // 4. Điểm chọn xây Nhà hợp lệ (ngọc xanh lá nổi 3D) & chấm đỏ bị khóa luật khoảng cách
      if (actionMode === 'settlement') {
        const settleMat = new THREE.MeshStandardMaterial({
          color: 0x34d399,
          emissive: 0x10b981,
          emissiveIntensity: 0.9,
        });
        const blockedMat = new THREE.MeshBasicMaterial({
          color: 0xef4444,
          transparent: true,
          opacity: 0.55,
        });

        for (const v of graph.vertices) {
          if (legalSettleSet.has(v.id)) {
            const spot = new THREE.Group();
            const orb = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 14), settleMat);
            orb.position.y = 0.22;
            const ring = new THREE.Mesh(
              new THREE.RingGeometry(0.22, 0.31, 20),
              new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }),
            );
            ring.rotation.x = -Math.PI / 2;
            ring.position.y = 0.08;
            spot.add(orb, ring);
            spot.position.set(v.x * worldScale, 0, v.y * worldScale);
            spot.userData.pulseMarker = true;
            spot.userData.clickTarget = {
              kind: 'vertex_settlement',
              id: v.id,
            } satisfies ClickTargetData;
            ctx.markersLayer.add(spot);
            nextInteractives.push(spot);
          } else if (distanceBlockedSet.has(v.id)) {
            const dot = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.04, 14), blockedMat);
            dot.position.set(v.x * worldScale, 0.08, v.y * worldScale);
            ctx.markersLayer.add(dot);
          }
        }
      }

      ctx.interactiveMeshes = nextInteractives;
    };

    rebuildPiecesAndMarkers();
    return () => {
      cancelled = true;
    };
  }, [
    roads,
    buildings,
    graph,
    actionMode,
    activePlayerId,
    activePlayerColor,
    allowSameTeamAdjacent,
    legalRoadEdgeIds,
    legalSettlementVertexIds,
    legalCityVertexIds,
    latestActionSeq,
    showEmptyFrameOnly,
    worldScale,
  ]);

  // Điều khiển nút Zoom / Nghiêng / Reset trên thanh Camera HUD
  const adjustZoom = (factor: number) => {
    const ctx = threeRef.current;
    if (!ctx) return;
    const dir = ctx.camera.position.clone().sub(ctx.controls.target);
    const nextLen = Math.max(6.5, Math.min(28, dir.length() * factor));
    dir.setLength(nextLen);
    ctx.camera.position.copy(ctx.controls.target).add(dir);
    ctx.controls.update();
  };

  const cycleCameraAngle = () => {
    const ctx = threeRef.current;
    if (!ctx) return;
    const d = ctx.camera.position.distanceTo(ctx.controls.target);
    if (cameraTiltLabel === '3D') {
      ctx.camera.position.set(0, d * 0.96, d * 0.26);
      setCameraTiltLabel('Cao');
    } else if (cameraTiltLabel === 'Cao') {
      ctx.camera.position.set(d * 0.35, d * 0.52, d * 0.78);
      setCameraTiltLabel('Nghiêng');
    } else {
      ctx.camera.position.set(0, d * 0.68, d * 0.78);
      setCameraTiltLabel('3D');
    }
    ctx.controls.update();
  };

  const resetCamera = () => {
    const ctx = threeRef.current;
    if (!ctx) return;
    const d = ctx.baseDistance;
    ctx.camera.position.set(0, d * 0.68, d * 0.78);
    ctx.controls.target.set(0, -0.3, 0.35);
    ctx.controls.update();
    setCameraTiltLabel('3D');
  };

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#071A30]">
      {/* Khung Canvas 3D Three.js + KayKit GLTF */}
      <div ref={mountRef} className="h-full w-full" />

      {isLoadingModels && (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-[#071A30]/70 backdrop-blur-sm">
          <div className="rounded-2xl border border-amber-400/50 bg-slate-950/90 px-5 py-3 text-xs font-black text-amber-300 shadow-2xl">
            🏝️ Đang dựng hòn đảo 3D KayKit Medieval...
          </div>
        </div>
      )}

      {statusBannerText && (
        <div className="pointer-events-none absolute top-2.5 left-1/2 z-20 max-w-[60%] -translate-x-1/2 rounded-full border border-amber-400/70 bg-slate-950/90 px-4 py-1 text-center text-[11.5px] font-extrabold text-amber-300 shadow-xl backdrop-blur">
          {statusBannerText}
        </div>
      )}

      {/* Điều khiển Camera 3D góc phải dưới */}
      <div className="absolute right-3 bottom-24 z-20 flex flex-col items-end gap-1.5">
        <div className="flex items-center gap-1 rounded-2xl border border-[#2A3F66] bg-slate-950/85 p-1 text-[11px] font-extrabold text-slate-200 shadow-xl backdrop-blur">
          <button
            onClick={() => adjustZoom(1.16)}
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-xl bg-[#162642] hover:bg-[#223962] active:scale-90"
          >
            −
          </button>
          <span className="min-w-11 text-center text-[10.5px] font-black text-amber-300">
            {zoomPct}%
          </span>
          <button
            onClick={() => adjustZoom(0.86)}
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-xl bg-[#162642] hover:bg-[#223962] active:scale-90"
          >
            +
          </button>

          <div className="mx-0.5 h-4 w-px bg-[#2A3F66]" />

          <button
            onClick={cycleCameraAngle}
            className="cursor-pointer rounded-xl bg-amber-500/25 px-2.5 py-1 text-[10.5px] font-black text-amber-300 ring-1 ring-amber-400/50"
          >
            Góc: {cameraTiltLabel}
          </button>

          <button
            onClick={resetCamera}
            className="cursor-pointer rounded-xl bg-[#162642] px-2 py-1 text-[10px] font-bold text-sky-300 hover:bg-[#223962]"
          >
            Reset
          </button>
        </div>
        <span className="rounded-lg bg-slate-950/70 px-2 py-0.5 text-[9.5px] font-semibold text-slate-300">
          Kéo chuột trái: Xoay 360° • Cuộn: Zoom • Chuột phải: Dịch bàn
        </span>
      </div>
    </div>
  );
};
