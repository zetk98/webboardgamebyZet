import fs from 'node:fs';
import {
  createBasicMatch,
  compileCustomMapPreset,
  buildDefaultMapVaultPresets,
  getAvailableSettlementSpotsOnBoard,
  generateHexGridByEdgeLengths,
  runBasicBotStep,
} from '../packages/shared/src/index.ts';

const seats = [
  { id: 'p1', username: 'A', color: 'red', isBot: true },
  { id: 'p2', username: 'B', color: 'blue', isBot: true },
  { id: 'p3', username: 'C', color: 'orange', isBot: true },
  { id: 'p4', username: 'D', color: 'white', isBot: true },
];

let ok = true;
const check = (cond, msg) => {
  console.log((cond ? 'PASS ' : 'FAIL ') + msg);
  if (!cond) ok = false;
};

// 1. Kiểm tra file ảnh 3D Hoang Mạc mới
const desertImgPath = new URL(
  '../packages/client/public/assets/3d/terrain_desert.jpg',
  import.meta.url,
);
check(
  fs.existsSync(desertImgPath) && fs.statSync(desertImgPath).size > 50_000,
  '3D Desert image terrain_desert.jpg exists and is valid',
);

// 2. Luật Khoảng Cách nhà mình vs nhà đối thủ
const m = createBasicMatch(seats);
const v0 = m.graph.vertices[20].id;
const neighbor = m.graph.vertexNeighbors[v0][0];
const base = {
  ...m,
  buildings: [
    { vertexId: v0, playerId: 'p1', playerColor: 'red', kind: 'settlement', actionSeq: 1 },
  ],
};
check(
  getAvailableSettlementSpotsOnBoard(base, 'p1', true).includes(neighbor),
  'Own settlement does NOT block 1-edge neighbor',
);
check(
  !getAvailableSettlementSpotsOnBoard(base, 'p2', true).includes(neighbor),
  'Opponent settlement DOES block 1-edge neighbor',
);

// 3. Kiểm tra biên dịch Map với cả Ô Random + Số Random + Số Cố Định
const mixedCoords = generateHexGridByEdgeLengths(3, 3);
const mixedMap = {
  id: 'test_mixed_random',
  name: 'Test Mixed Random',
  description: '',
  author: 'Admin',
  updatedAt: '2026-12-07',
  edgeLengthA: 3,
  edgeLengthB: 3,
  victoryPointsToWin: 10,
  autoRandomizeNumbersIfEmpty: true,
  autoPlaceHarborsIfEmpty: true,
  slots: mixedCoords.map((coord, idx) => ({
    coord,
    terrain: idx === 0 ? 'desert' : idx % 2 === 0 ? 'random' : 'wood',
    numberToken: idx === 0 ? null : idx === 1 ? 8 : 'random',
    hasRobber: idx === 0,
  })),
  harbors: [],
};
const compiledMixed = compileCustomMapPreset(mixedMap);
check(
  compiledMixed.tiles[1].numberToken === 8 &&
    compiledMixed.tiles.filter((t) => t.terrain !== 'desert').every((t) => typeof t.numberToken === 'number'),
  'Mixed map preserves fixed numbers (8) and resolves all random numbers',
);

// 4. Chạy thử toàn bộ các preset + mô phỏng 1 ván Bot đánh 350 bước không treo
for (const p of buildDefaultMapVaultPresets()) {
  const mm = createBasicMatch(seats, p);
  const land = p.slots.filter((s) => s.terrain !== 'sea').length;
  check(
    mm.tiles.length === land && mm.graph.harbors.length > 0,
    `${p.name}: ${mm.tiles.length} tiles, ${mm.graph.harbors.length} harbors`,
  );
}

let sim = createBasicMatch(seats);
for (let step = 0; step < 400 && sim.phase !== 'finished'; step++) {
  sim = runBasicBotStep(sim);
}
check(
  sim.turnNumber > 5,
  `Full bot match simulation ran cleanly without soft-lock (reached turn ${sim.turnNumber}, phase=${sim.phase})`,
);

process.exit(ok ? 0 : 1);
