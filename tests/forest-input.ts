// One-tick direction taps. Press fire every eighth tick.
const taps = new Map([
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

export function forestInput(i: number) {
  const dir = taps.get(i);
  const a = ((dir ?? 0) * Math.PI) / 4;
  return {
    x: dir === undefined ? 0 : Math.round(Math.cos(a)),
    y: dir === undefined ? 0 : Math.round(Math.sin(a)),
    fire: i <= 1248 && i % 8 === 0,
  };
}
