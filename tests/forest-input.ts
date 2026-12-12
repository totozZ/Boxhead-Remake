// One-tick direction taps. Press fire every eighth tick.
const legacy = new Map([
  [32, 6],
  [416, 2],
  [456, 6],
  [624, 2],
  [704, 1],
  [824, 2],
  [960, 0],
  [1080, 1],
  [1088, 0],
  [1096, 1],
  [1104, 0],
  [1136, 6],
  [1168, 0],
  [1184, 1],
  [1192, 0],
  [1224, 6],
]);

// The original input aimed along the player's centre. Reposition to align
// the off-centre animation marker with the last two groups.
const current = new Map([
  [32, 6],
  [416, 2],
  [456, 6],
  [624, 2],
  [984, 6],
  [1072, 1],
  [1073, 1],
  [1074, 1],
  [1075, 1],
  [1076, 0],
  [1144, 6],
  [1161, 4],
  [1162, 4],
  [1163, 4],
  [1164, 4],
  [1165, 4],
  [1166, 6],
]);
export function oldInput(i: number, previous = false) {
  const taps = previous ? legacy : current;
  const dir = taps.get(i);
  const a = ((dir ?? 0) * Math.PI) / 4;
  return {
    x: dir === undefined ? 0 : Math.round(Math.cos(a)),
    y: dir === undefined ? 0 : Math.round(Math.sin(a)),
    spread: false,
    fire: i <= (previous ? 1248 : 1192) && i % 8 === 0,
  };
}

// Take the west corridor and hold the northwest corner. All actions are
// predetermined key presses, independent of enemy positions.
export function forestInput(i: number) {
  return {
    x: i >= 12 && i < 132 ? -1 : i === 242 || i === 1700 ? 1 : 0,
    y:
      (i >= 2640 && i < 2700) || i < 12 || i === 1300 || i === 1700
        ? 1
        : i >= 132 && i < 242
          ? -1
          : 0,
    spread: false,
    fire: i <= 2344 && i % 8 === 0,
  };
}
