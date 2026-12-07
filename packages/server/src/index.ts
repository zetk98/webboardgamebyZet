import { BASIC_EDITION_CONFIG, generateRegularHexIslandCoords } from '@zet/shared';

const tileCount = generateRegularHexIslandCoords(BASIC_EDITION_CONFIG.boardSideLength).length;
console.log(
  `[ZetBoard Server] Edition "${BASIC_EDITION_CONFIG.id}" ready (${tileCount} hexes, side=${BASIC_EDITION_CONFIG.boardSideLength}).`,
);
