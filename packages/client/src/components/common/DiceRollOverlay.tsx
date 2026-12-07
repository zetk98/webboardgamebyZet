import React, { useEffect, useRef, useState } from 'react';

interface DiceRollOverlayProps {
  visible: boolean;
  dice: [number, number];
  rollerName: string;
  rollerColorHex: string;
  rollKey: number;
  onClose: () => void;
}

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

interface PolyFace {
  kind: 'main' | 'bevel' | 'corner';
  faceValue?: number; // 1..6 for main faces
  verts: Vec3[];
  normal: Vec3;
  uAxis?: Vec3;
  vAxis?: Vec3;
  center: Vec3;
}

const PIP_COORDS_2D: Record<number, Array<[number, number]>> = {
  1: [[0, 0]],
  2: [
    [-0.42, -0.42],
    [0.42, 0.42],
  ],
  3: [
    [-0.44, -0.44],
    [0, 0],
    [0.44, 0.44],
  ],
  4: [
    [-0.42, -0.42],
    [0.42, -0.42],
    [-0.42, 0.42],
    [0.42, 0.42],
  ],
  5: [
    [-0.43, -0.43],
    [0.43, -0.43],
    [0, 0],
    [-0.43, 0.43],
    [0.43, 0.43],
  ],
  6: [
    [-0.42, -0.45],
    [0.42, -0.45],
    [-0.42, 0],
    [0.42, 0],
    [-0.42, 0.45],
    [0.42, 0.45],
  ],
};

function vAdd(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
}
function vSub(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}
function vScale(a: Vec3, s: number): Vec3 {
  return { x: a.x * s, y: a.y * s, z: a.z * s };
}
function vDot(a: Vec3, b: Vec3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}
function vCross(a: Vec3, b: Vec3): Vec3 {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}
function vNorm(a: Vec3): Vec3 {
  const len = Math.hypot(a.x, a.y, a.z) || 1;
  return { x: a.x / len, y: a.y / len, z: a.z / len };
}

function rotX(v: Vec3, a: number): Vec3 {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return { x: v.x, y: v.y * c - v.z * s, z: v.y * s + v.z * c };
}
function rotY(v: Vec3, a: number): Vec3 {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return { x: v.x * c + v.z * s, y: v.y, z: -v.x * s + v.z * c };
}
function rotZ(v: Vec3, a: number): Vec3 {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return { x: v.x * c - v.y * s, y: v.x * s + v.y * c, z: v.z };
}

/**
 * Xây dựng khối Xúc Xắc Vát Cạnh 3D khép kín tuyệt đối (26 đa giác lồi khít 100% đỉnh):
 * - 6 mặt chính chứa nút chấm (1..6, tổng 2 mặt đối diện = 7)
 * - 12 mặt vát cạnh chữ nhật (bevels)
 * - 8 mặt vát góc tam giác (corners)
 * => Không bao giờ bị hở góc, mất mặt hay lỗi CSS preserve-3d!
 */
function buildWatertightBeveledDieMesh(): PolyFace[] {
  const c = 0.78;
  const faces: PolyFace[] = [];

  const addPoly = (
    kind: PolyFace['kind'],
    verts: Vec3[],
    outwardHint: Vec3,
    faceValue?: number,
    uAxis?: Vec3,
    vAxis?: Vec3,
  ) => {
    const center = vScale(
      verts.reduce((acc, p) => vAdd(acc, p), { x: 0, y: 0, z: 0 }),
      1 / verts.length,
    );
    let n = vNorm(vCross(vSub(verts[1], verts[0]), vSub(verts[2], verts[0])));
    let ordered = verts;
    if (vDot(n, outwardHint) < 0) {
      ordered = [...verts].reverse();
      n = vScale(n, -1);
    }
    faces.push({ kind, faceValue, verts: ordered, normal: n, uAxis, vAxis, center });
  };

  // 6 Mặt chính: +Y=1, -Y=6, +Z=2, -Z=5, +X=3, -X=4
  addPoly(
    'main',
    [
      { x: -c, y: 1, z: -c },
      { x: c, y: 1, z: -c },
      { x: c, y: 1, z: c },
      { x: -c, y: 1, z: c },
    ],
    { x: 0, y: 1, z: 0 },
    1,
    { x: 1, y: 0, z: 0 },
    { x: 0, y: 0, z: 1 },
  );
  addPoly(
    'main',
    [
      { x: -c, y: -1, z: c },
      { x: c, y: -1, z: c },
      { x: c, y: -1, z: -c },
      { x: -c, y: -1, z: -c },
    ],
    { x: 0, y: -1, z: 0 },
    6,
    { x: 1, y: 0, z: 0 },
    { x: 0, y: 0, z: -1 },
  );
  addPoly(
    'main',
    [
      { x: -c, y: -c, z: 1 },
      { x: c, y: -c, z: 1 },
      { x: c, y: c, z: 1 },
      { x: -c, y: c, z: 1 },
    ],
    { x: 0, y: 0, z: 1 },
    2,
    { x: 1, y: 0, z: 0 },
    { x: 0, y: 1, z: 0 },
  );
  addPoly(
    'main',
    [
      { x: c, y: -c, z: -1 },
      { x: -c, y: -c, z: -1 },
      { x: -c, y: c, z: -1 },
      { x: c, y: c, z: -1 },
    ],
    { x: 0, y: 0, z: -1 },
    5,
    { x: -1, y: 0, z: 0 },
    { x: 0, y: 1, z: 0 },
  );
  addPoly(
    'main',
    [
      { x: 1, y: -c, z: c },
      { x: 1, y: -c, z: -c },
      { x: 1, y: c, z: -c },
      { x: 1, y: c, z: c },
    ],
    { x: 1, y: 0, z: 0 },
    3,
    { x: 0, y: 0, z: -1 },
    { x: 0, y: 1, z: 0 },
  );
  addPoly(
    'main',
    [
      { x: -1, y: -c, z: -c },
      { x: -1, y: -c, z: c },
      { x: -1, y: c, z: c },
      { x: -1, y: c, z: -c },
    ],
    { x: -1, y: 0, z: 0 },
    4,
    { x: 0, y: 0, z: 1 },
    { x: 0, y: 1, z: 0 },
  );

  // 12 Mặt vát cạnh (Edge Bevels)
  const signs = [-1, 1];
  for (const sy of signs) {
    for (const sz of signs) {
      addPoly(
        'bevel',
        [
          { x: -c, y: sy, z: sz * c },
          { x: c, y: sy, z: sz * c },
          { x: c, y: sy * c, z: sz },
          { x: -c, y: sy * c, z: sz },
        ],
        { x: 0, y: sy, z: sz },
      );
    }
    for (const sx of signs) {
      addPoly(
        'bevel',
        [
          { x: sx * c, y: sy, z: -c },
          { x: sx * c, y: sy, z: c },
          { x: sx, y: sy * c, z: c },
          { x: sx, y: sy * c, z: -c },
        ],
        { x: sx, y: sy, z: 0 },
      );
    }
  }
  for (const sx of signs) {
    for (const sz of signs) {
      addPoly(
        'bevel',
        [
          { x: sx, y: -c, z: sz * c },
          { x: sx, y: c, z: sz * c },
          { x: sx * c, y: c, z: sz },
          { x: sx * c, y: -c, z: sz },
        ],
        { x: sx, y: 0, z: sz },
      );
    }
  }

  // 8 Mặt vát góc tam giác (Corners)
  for (const sx of signs) {
    for (const sy of signs) {
      for (const sz of signs) {
        addPoly(
          'corner',
          [
            { x: sx, y: sy * c, z: sz * c },
            { x: sx * c, y: sy, z: sz * c },
            { x: sx * c, y: sy * c, z: sz },
          ],
          { x: sx, y: sy, z: sz },
        );
      }
    }
  }

  return faces;
}

const DIE_MESH = buildWatertightBeveledDieMesh();

// Đưa mặt có giá trị `val` hướng thẳng lên trục +Y thế giới
function getTopFaceBaseAngles(val: number): { rx: number; rz: number } {
  switch (val) {
    case 1:
      return { rx: 0, rz: 0 };
    case 6:
      return { rx: Math.PI, rz: 0 };
    case 2:
      return { rx: -Math.PI / 2, rz: 0 };
    case 5:
      return { rx: Math.PI / 2, rz: 0 };
    case 3:
      return { rx: 0, rz: Math.PI / 2 };
    case 4:
      return { rx: 0, rz: -Math.PI / 2 };
    default:
      return { rx: 0, rz: 0 };
  }
}

function bounceHeightCurve(p: number): number {
  if (p >= 1) return 0;
  // Quỹ đạo thả rơi -> nảy 2 nhịp vật lý êm ái trên khay gỗ nỉ xanh
  if (p < 0.52) {
    const t = p / 0.52;
    return 142 * (1 - t * t);
  }
  if (p < 0.8) {
    const u = (p - 0.52) / 0.28;
    return 54 * 4 * u * (1 - u);
  }
  const u = (p - 0.8) / 0.2;
  return 16 * 4 * u * (1 - u);
}

function easeOutQuart(t: number): number {
  const x = Math.min(1, Math.max(0, t));
  return 1 - Math.pow(1 - x, 4);
}

export const DiceRollOverlay: React.FC<DiceRollOverlayProps> = ({
  visible,
  dice,
  rollerName,
  rollerColorHex,
  rollKey,
  onClose,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const [settled, setSettled] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setSettled(false);

    let rafId = 0;
    const startTime = performance.now();
    const rollDurationMs = 1220;
    const totalShowMs = 2280;
    let settledTriggered = false;
    let closedTriggered = false;

    const camPos: Vec3 = { x: 0, y: 275, z: 430 };
    const camTarget: Vec3 = { x: 0, y: 12, z: 0 };
    const camForward = vNorm(vSub(camTarget, camPos));
    const camRight = vNorm(vCross(camForward, { x: 0, y: 1, z: 0 }));
    const camUp = vCross(camRight, camForward);
    const lightDir = vNorm({ x: -0.42, y: 0.82, z: 0.45 });

    const LOGICAL_W = 600;
    const LOGICAL_H = 380;
    const FOCAL = 515;
    const DIE_RADIUS = 34;

    const project = (pt: Vec3): { sx: number; sy: number; depth: number } => {
      const rel = vSub(pt, camPos);
      const xc = vDot(rel, camRight);
      const yc = vDot(rel, camUp);
      const zc = Math.max(40, vDot(rel, camForward));
      return {
        sx: LOGICAL_W / 2 + (xc * FOCAL) / zc,
        sy: LOGICAL_H / 2 - (yc * FOCAL) / zc,
        depth: zc,
      };
    };

    const drawOctagonTray = (ctx: CanvasRenderingContext2D, isSevenNow: boolean) => {
      const rx = 215;
      const rz = 128;
      const cut = 0.72;
      const trayPts3D: Vec3[] = [
        { x: -rx * cut, y: 0, z: -rz },
        { x: rx * cut, y: 0, z: -rz },
        { x: rx, y: 0, z: -rz * cut },
        { x: rx, y: 0, z: rz * cut },
        { x: rx * cut, y: 0, z: rz },
        { x: -rx * cut, y: 0, z: rz },
        { x: -rx, y: 0, z: rz * cut },
        { x: -rx, y: 0, z: -rz * cut },
      ];

      const outerRim3D = trayPts3D.map((p) => ({ x: p.x * 1.08, y: 8, z: p.z * 1.08 }));
      const baseRim3D = trayPts3D.map((p) => ({ x: p.x * 1.1, y: -12, z: p.z * 1.1 }));

      const tracePoly = (pts: Vec3[]) => {
        ctx.beginPath();
        pts.forEach((p, idx) => {
          const s = project(p);
          if (idx === 0) ctx.moveTo(s.sx, s.sy);
          else ctx.lineTo(s.sx, s.sy);
        });
        ctx.closePath();
      };

      // Bóng đổ dưới khay xúc xắc
      ctx.save();
      ctx.shadowColor = 'rgba(2, 6, 23, 0.85)';
      ctx.shadowBlur = 32;
      ctx.shadowOffsetY = 14;
      tracePoly(baseRim3D);
      ctx.fillStyle = '#2A1205';
      ctx.fill();
      ctx.restore();

      // Thành gỗ gụ 3D của khay đổ xúc xắc
      tracePoly(outerRim3D);
      const woodGrad = ctx.createLinearGradient(120, 90, 480, 320);
      woodGrad.addColorStop(0, '#92400E');
      woodGrad.addColorStop(0.5, '#5C2608');
      woodGrad.addColorStop(1, '#3B1604');
      ctx.fillStyle = woodGrad;
      ctx.fill();
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = isSevenNow ? '#F87171' : '#FBBF24';
      ctx.stroke();

      // Lòng thảm nỉ Hoàng Gia bên trong khay
      tracePoly(trayPts3D);
      const feltGrad = ctx.createRadialGradient(
        LOGICAL_W / 2,
        LOGICAL_H / 2 + 8,
        14,
        LOGICAL_W / 2,
        LOGICAL_H / 2 + 8,
        210,
      );
      if (isSevenNow) {
        feltGrad.addColorStop(0, '#7F1D1D');
        feltGrad.addColorStop(0.7, '#450A0A');
        feltGrad.addColorStop(1, '#1F0404');
      } else {
        feltGrad.addColorStop(0, '#0F5132');
        feltGrad.addColorStop(0.68, '#083322');
        feltGrad.addColorStop(1, '#041E14');
      }
      ctx.fillStyle = feltGrad;
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = 'rgba(253, 224, 71, 0.45)';
      ctx.stroke();
    };

    const transformDiePoint = (
      local: Vec3,
      targetValue: number,
      spinX: number,
      spinY: number,
      spinZ: number,
      restingYaw: number,
      pos: Vec3,
    ): Vec3 => {
      const base = getTopFaceBaseAngles(targetValue);
      // Lúc kết thúc (spin=0): Áp dụng base (đưa mặt targetValue lên +Y) rồi xoay nhẹ quanh trục Y
      let v = rotX(local, spinX);
      v = rotY(v, spinY);
      v = rotZ(v, spinZ);
      v = rotX(v, base.rx);
      v = rotZ(v, base.rz);
      v = rotY(v, restingYaw);
      return vAdd(vScale(v, DIE_RADIUS), pos);
    };

    const transformDieDir = (
      dir: Vec3,
      targetValue: number,
      spinX: number,
      spinY: number,
      spinZ: number,
      restingYaw: number,
    ): Vec3 => {
      const base = getTopFaceBaseAngles(targetValue);
      let v = rotX(dir, spinX);
      v = rotY(v, spinY);
      v = rotZ(v, spinZ);
      v = rotX(v, base.rx);
      v = rotZ(v, base.rz);
      v = rotY(v, restingYaw);
      return vNorm(v);
    };

    const renderFrame = (now: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (canvas.width !== LOGICAL_W * dpr || canvas.height !== LOGICAL_H * dpr) {
        canvas.width = LOGICAL_W * dpr;
        canvas.height = LOGICAL_H * dpr;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const elapsed = now - startTime;
      const pLeft = Math.min(1, elapsed / (rollDurationMs * 0.94));
      const pRight = Math.min(1, Math.max(0, (elapsed - 55) / (rollDurationMs * 0.96)));

      if (elapsed >= rollDurationMs && !settledTriggered) {
        settledTriggered = true;
        setSettled(true);
      }

      const isSeven = dice[0] + dice[1] === 7;

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, LOGICAL_W, LOGICAL_H);

      // 1. Vẽ khay đổ xúc xắc bát giác 3D
      drawOctagonTray(ctx, settledTriggered && isSeven);

      // Cấu hình quỹ đạo 2 viên xúc xắc (1 lượt mượt mà nằm gọn 100% trong khay)
      const eL = easeOutQuart(pLeft);
      const eR = easeOutQuart(pRight);

      const leftPos: Vec3 = {
        x: -158 * (1 - eL) + -62 * eL,
        y: DIE_RADIUS + bounceHeightCurve(pLeft),
        z: 74 * (1 - eL) + 8 * eL,
      };
      const rightPos: Vec3 = {
        x: 162 * (1 - eR) + 62 * eR,
        y: DIE_RADIUS + bounceHeightCurve(pRight),
        z: 82 * (1 - eR) + -6 * eR,
      };

      const diceConfigs = [
        {
          val: dice[0],
          pos: leftPos,
          uSpin: 1 - eL,
          multX: 4 * Math.PI,
          multY: -4 * Math.PI,
          multZ: 2 * Math.PI,
          yaw: -0.34,
        },
        {
          val: dice[1],
          pos: rightPos,
          uSpin: 1 - eR,
          multX: -4 * Math.PI,
          multY: 4 * Math.PI,
          multZ: -2 * Math.PI,
          yaw: 0.42,
        },
      ];

      // 2. Vẽ bóng đổ động mềm trên mặt nỉ dưới chân từng viên xúc xắc
      for (const dc of diceConfigs) {
        const heightAboveTray = Math.max(0, dc.pos.y - DIE_RADIUS);
        const shadowScale = Math.max(0.55, 1 - heightAboveTray / 240);
        const shadowAlpha = Math.max(0.18, 0.62 - heightAboveTray / 230);
        const sp = project({ x: dc.pos.x + 6, y: 0.5, z: dc.pos.z + 6 });

        ctx.save();
        ctx.translate(sp.sx, sp.sy);
        ctx.scale(1.18 * shadowScale, 0.72 * shadowScale);
        const grad = ctx.createRadialGradient(0, 0, 4, 0, 0, 44);
        grad.addColorStop(0, `rgba(2, 6, 23, ${shadowAlpha})`);
        grad.addColorStop(0.65, `rgba(2, 6, 23, ${shadowAlpha * 0.48})`);
        grad.addColorStop(1, 'rgba(2, 6, 23, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, 44, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 3. Sắp xếp 2 viên theo khoảng cách tới Camera (viên ở xa vẽ trước)
      const sortedDice = [...diceConfigs].sort(
        (a, b) => project(b.pos).depth - project(a.pos).depth,
      );

      for (const dc of sortedDice) {
        const sX = dc.uSpin * dc.multX;
        const sY = dc.uSpin * dc.multY;
        const sZ = dc.uSpin * dc.multZ;

        const visiblePolys = DIE_MESH.map((poly) => {
          const worldVerts = poly.verts.map((v) =>
            transformDiePoint(v, dc.val, sX, sY, sZ, dc.yaw, dc.pos),
          );
          const worldCenter = transformDiePoint(
            poly.center,
            dc.val,
            sX,
            sY,
            sZ,
            dc.yaw,
            dc.pos,
          );
          const worldNormal = transformDieDir(poly.normal, dc.val, sX, sY, sZ, dc.yaw);
          const toCam = vNorm(vSub(camPos, worldCenter));
          const facing = vDot(worldNormal, toCam);
          const projCenter = project(worldCenter);

          return {
            poly,
            worldVerts,
            worldCenter,
            worldNormal,
            facing,
            depth: projCenter.depth,
          };
        })
          .filter((item) => item.facing > -0.02)
          .sort((a, b) => b.depth - a.depth);

        for (const item of visiblePolys) {
          const screenPts = item.worldVerts.map(project);
          const diffuse = Math.max(0, vDot(item.worldNormal, lightDir));
          const halfVec = vNorm(vAdd(lightDir, vNorm(vSub(camPos, item.worldCenter))));
          const spec = Math.pow(Math.max(0, vDot(item.worldNormal, halfVec)), 22);

          // Tô màu ngà voi 3D (Ivory Gold Resin) tùy theo độ đón sáng
          let fillHex: string;
          if (item.poly.kind === 'main') {
            const r = Math.min(255, Math.round(232 + diffuse * 23 + spec * 15));
            const g = Math.min(255, Math.round(216 + diffuse * 34 + spec * 18));
            const b = Math.min(255, Math.round(176 + diffuse * 54 + spec * 24));
            fillHex = `rgb(${r}, ${g}, ${b})`;
          } else if (item.poly.kind === 'bevel') {
            const r = Math.min(255, Math.round(208 + diffuse * 38 + spec * 25));
            const g = Math.min(255, Math.round(172 + diffuse * 52 + spec * 28));
            const b = Math.min(255, Math.round(112 + diffuse * 64 + spec * 32));
            fillHex = `rgb(${r}, ${g}, ${b})`;
          } else {
            const r = Math.min(255, Math.round(195 + diffuse * 45 + spec * 30));
            const g = Math.min(255, Math.round(154 + diffuse * 58 + spec * 30));
            const b = Math.min(255, Math.round(92 + diffuse * 68 + spec * 34));
            fillHex = `rgb(${r}, ${g}, ${b})`;
          }

          ctx.beginPath();
          screenPts.forEach((sp, i) => {
            if (i === 0) ctx.moveTo(sp.sx, sp.sy);
            else ctx.lineTo(sp.sx, sp.sy);
          });
          ctx.closePath();
          ctx.fillStyle = fillHex;
          ctx.fill();
          ctx.lineWidth = 0.95;
          ctx.lineJoin = 'round';
          ctx.strokeStyle = fillHex;
          ctx.stroke();

          // Vẽ các chấm tròn Pips khắc lõm 3D theo đúng mặt phẳng phối cảnh của mặt xúc xắc
          if (item.poly.kind === 'main' && item.poly.faceValue && item.poly.uAxis && item.poly.vAxis) {
            const fVal = item.poly.faceValue;
            const pips = PIP_COORDS_2D[fVal] ?? [];
            const isRedPip = fVal === 1 || fVal === 4;
            const pipRadius = fVal === 1 ? 0.21 : 0.135;
            const worldU = transformDieDir(item.poly.uAxis, dc.val, sX, sY, sZ, dc.yaw);
            const worldV = transformDieDir(item.poly.vAxis, dc.val, sX, sY, sZ, dc.yaw);

            for (const [pu, pv] of pips) {
              const pipCenter3D = vAdd(
                item.worldCenter,
                vAdd(
                  vScale(worldU, pu * DIE_RADIUS * 0.82),
                  vScale(worldV, pv * DIE_RADIUS * 0.82),
                ),
              );

              // Đa giác tròn 16 đỉnh nằm phẳng khít trên mặt xúc xắc 3D
              const segments = 16;
              ctx.beginPath();
              for (let k = 0; k < segments; k++) {
                const ang = (k / segments) * Math.PI * 2;
                const rimPt = vAdd(
                  pipCenter3D,
                  vAdd(
                    vScale(worldU, Math.cos(ang) * pipRadius * DIE_RADIUS),
                    vScale(worldV, Math.sin(ang) * pipRadius * DIE_RADIUS),
                  ),
                );
                const sp = project(rimPt);
                if (k === 0) ctx.moveTo(sp.sx, sp.sy);
                else ctx.lineTo(sp.sx, sp.sy);
              }
              ctx.closePath();
              ctx.fillStyle = isRedPip ? '#DC2626' : '#0F172A';
              ctx.fill();
              ctx.lineWidth = isRedPip ? 1.1 : 0.8;
              ctx.strokeStyle = isRedPip ? 'rgba(251, 191, 36, 0.7)' : 'rgba(148, 163, 184, 0.35)';
              ctx.stroke();
            }
          }
        }
      }

      ctx.restore();

      if (elapsed >= totalShowMs) {
        if (!closedTriggered) {
          closedTriggered = true;
          onCloseRef.current();
        }
        return;
      }

      rafId = requestAnimationFrame(renderFrame);
    };

    rafId = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(rafId);
  }, [visible, rollKey, dice]);

  if (!visible) return null;

  const sum = dice[0] + dice[1];
  const isSeven = sum === 7;

  return (
    <div
      onClick={() => onCloseRef.current()}
      className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-slate-950/55 backdrop-blur-[2px]"
    >
      {/* Nhãn tên người chơi đang tung xúc xắc */}
      <div className="mb-1 flex items-center gap-2 rounded-full border border-amber-300/40 bg-slate-950/92 px-4 py-1.5 text-xs font-extrabold text-white shadow-xl">
        <span
          className="h-3.5 w-3.5 rounded-full border border-white/80"
          style={{ backgroundColor: rollerColorHex }}
        />
        <span>
          {settled ? `${rollerName} vừa đổ ra:` : `${rollerName} đang tung xúc xắc 3D...`}
        </span>
      </div>

      {/* Khung Canvas 3D Rộng Rãi — Khối xúc xắc đặc 26 mặt không bao giờ mất hình hay hở góc */}
      <canvas
        ref={canvasRef}
        className="pointer-events-none h-[340px] w-[540px] max-w-[95vw] object-contain"
      />

      {/* Bảng kết quả bật lên sắc nét khi 2 viên xúc xắc dừng lại */}
      <div
        className={`-mt-3 flex flex-col items-center rounded-2xl border px-6 py-2 shadow-2xl transition-all duration-250 ${
          settled ? 'translate-y-0 scale-100 opacity-100' : 'translate-y-3 scale-95 opacity-0'
        } ${
          isSeven
            ? 'border-red-400 bg-gradient-to-r from-red-950/95 via-rose-900/95 to-red-950/95 text-red-100'
            : 'border-amber-300 bg-gradient-to-r from-slate-900/95 via-amber-950/95 to-slate-900/95 text-amber-100'
        }`}
      >
        <div className="text-[10.5px] font-extrabold tracking-widest uppercase opacity-90">
          {rollerName} • {dice[0]} + {dice[1]}
        </div>
        <div className="text-lg font-black tracking-tight text-white">
          {isSeven ? '🦹 SỐ 7 — QUÂN CƯỚP XUẤT KÍCH!' : `🎲 TỔNG SỐ ${sum}!`}
        </div>
      </div>
    </div>
  );
};
