// CThing_Creature_Player: the tenth entry is bound to the zero key.
export const slots = [1,2,3,4,5,6,7,8,9,10] as const;
export type Slot = typeof slots[number];
export const isSlot = (value: unknown): value is Slot => slots.includes(value as Slot);
// Keep the internal IDs stable for snapshots, inventory and animation clips.
export const fieldOrder:readonly Slot[] = [1,6,2,4,3,5,7,8,9,10];
// HUD label, localized name, unlock, initial capacity, double and quadruple capacity.
export const inventory = {
  1:  ['PISTOL', '手枪', 1, 0, Infinity, Infinity],
  2:  ['UZI', 'UZI', 5, 100, 17, 39],
  3:  ['SHOTGUN', '霰弹枪', 10, 20, 21, 41],
  4:  ['BARREL', '油桶', 15, 10, 26, 36],
  5:  ['GRENADE', '手雷', 20, 20, 42, 52],
  6:  ['WALL', '路障', 30, 5, 37, 53],
  7:  ['MINE', '地雷', 40, 10, 54, 64],
  8:  ['ROCKET', '火箭筒', 50, 20, 66, 85],
  9:  ['CHARGE', '遥控炸药', 55, 10, 68, 76],
  10: ['RAILGUN', '轨道炮', 70, 15, 80, 110],
} as const;
export function capacity(slot: Slot, best: number) {
  const [, , , base, double, quad] = inventory[slot];
  return base * (best >= quad ? 4 : best >= double ? 2 : 1);
}
// Multipliers for the object (4, 7, 9) or its flying effect (5, 8).
const effects = {
  4: [Infinity, 32, 44], 5: [33, 45, 57], 7: [47, 58, 62],
  8: [Infinity, 72, 105], 9: [63, 74, 95],
} as const;
// The AS setter applies each upgrade once. Object upgrades are deliberately
// separate: they must not refill inventory or reset the selected slot.
const changes: [number, Slot, string][] = [
  [3,1,'手枪自动连发'], [8,1,'手枪双倍伤害'], [13,2,'UZI 快速连发'],
  [18,3,'霰弹枪自动连发'], [23,2,'UZI 射程提升'], [31,3,'霰弹枪扩散'],
  [35,3,'霰弹枪射程提升'], [43,3,'霰弹枪快速连发'],
  [48,2,'UZI 双倍伤害'], [51,3,'霰弹枪扩散增强'],
  [56,3,'霰弹枪双倍伤害'], [59,8,'火箭筒自动连发'],
  [61,2,'UZI 超长射程'], [78,10,'轨道炮自动连发'],
  [90,2,'UZI 四倍伤害'], [100,10,'轨道炮快速连发'],
  [120,8,'火箭筒快速连发'], [125,10,'轨道炮射程提升'],
];
export const upgrades: [number,string][] = [];
for (const slot of slots.slice(1)) {
  const [, name, start, , double, quad] = inventory[slot];
  upgrades.push([start, '解锁' + (slot === 2 ? ' ' : '') + name]);
  changes.push([double,slot,name + ' 双倍弹量'], [quad,slot,name + ' 四倍弹量']);
}
for (const slot of [4,5,7,8,9] as const) {
  const name = inventory[slot][1];
  const [split, big, bigger] = effects[slot];
  const add = (level: number, label: string) => {
    if (slot === 5 || slot === 8) changes.push([level,slot,name + label]);
    else upgrades.push([level,name + label]);
  };
  if (Number.isFinite(split)) add(split,'分裂');
  add(big,'爆炸增强');
  add(bigger,'爆炸再增强');
}
const changedSlots = new Map<number, Slot>();
for (const [level,slot,label] of changes) {
  changedSlots.set(level,slot);
  upgrades.push([level,label]);
}
upgrades.sort(([a],[b]) => a-b);

// Use the same nine unlock milestones as classic, in field order.
export const fieldUnlock = (slot:Slot) => inventory[slots[fieldOrder.indexOf(slot)]][2];
const fieldAuto = 22; // The shotgun now unlocks at 20, after its classic auto milestone.
export const fieldUpgrades:[number,string][] = upgrades.map(([level,label]):[number,string]=>{
  const pos=slots.findIndex(slot=>inventory[slot][2]===level);
  if (pos>0) {
    const slot=fieldOrder[pos];
    return [level,'解锁 ['+((pos+1)%10)+'] '+inventory[slot][1]];
  }
  return [level===18 ? fieldAuto : level,label];
}).sort(([a],[b])=>a-b);

export function automatic(slot: Slot, best: number, field=false) {
  return slot === 1 ? best >= 3 : slot === 2 || (slot === 3 && best >= (field ? fieldAuto : 18)) ||
    (slot === 8 && best >= 59) || (slot === 10 && best >= 78);
}
function rapid(slot: Slot, best: number) {
  return (slot === 2 && best >= 13) || (slot === 3 && best >= 43) ||
    (slot === 8 && best >= 120) || (slot === 10 && best >= 100);
}
const intervals = [0,8,4,12,1,12,1,1,12,1,5] as const;
export function interval(slot: Slot, best: number) {
  const base = intervals[slot];
  return rapid(slot,best) ? Math.round(Math.max(base/4,2)) : base;
}
export function strength(slot: Slot, best: number) {
  if (slot === 1) return best >= 8 ? 52 : 26;
  if (slot === 2) return best >= 90 ? 140 : best >= 48 ? 70 : 35;
  if (slot === 3) return best >= 56 ? 102 : 51;
  return slot === 8 ? 250 : slot === 4 || slot === 5 || slot === 9 ? 150 : 100;
}
export function reach(slot: Slot, best: number) {
  if (slot === 1) return 8;
  if (slot === 2) return best >= 61 ? 100 : best >= 23 ? 12 : 8;
  if (slot === 3) return best >= 35 ? 10.5 : 7;
  if (slot === 5) return 6;
  if (slot === 10) return best >= 125 ? 15 : 10;
  return 0;
}
export function widthLevel(best: number) {
  return best >= 51 ? 2 : best >= 31 ? 1 : 0;
}
export type EffectSlot = keyof typeof effects;
export function effectLevels(slot: EffectSlot, best: number) {
  const [split,big,bigger] = effects[slot];
  return { split: best >= split, level: best >= bigger ? 2 : best >= big ? 1 : 0 };
}

// ApplyUpgrade_Weapon re-applies all enabled flags when the class IDCount changes.
export function applyMilestones(team: {weapon: Slot; stock: number[]; cooldown: number}[],
  old: number, best: number) {
  for (let level = old + 1; level <= best; level++) {
    const slot = changedSlots.get(level);
    if (!slot) continue;
    for (const state of team) {
      if (level >= inventory[slot][4]) state.stock[slot] = capacity(slot,level);
      if (state.weapon === slot && rapid(slot,level)) state.cooldown = 0;
    }
  }
}
