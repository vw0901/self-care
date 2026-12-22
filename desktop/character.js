import {check} from '../journal.js';
import {defaultLook, defaultEquipment, features, presets, slots, ways, resolveOutfit, collision} from './renderer/catalog.js';

const oldBases = [
  ['cap','crown'], ['glasses','shades'], ['coat','sweater'],
  ['bag','pack'], ['book','wand'], ['boots','sneakers']
];
const haircuts = {
  short: {fringe:'sweep', sides:'short', rear:'crop', texture:'straight'},
  long: {fringe:'sweep', sides:'long', rear:'long', texture:'straight'},
  curly: {fringe:'curl', sides:'waves', rear:'fluffy', texture:'curly'},
  bald: {fringe:'none', sides:'none', rear:'none', texture:'straight'}
};

export function color(value) {
  check(typeof value === 'string' && /^#[\da-f]{6}$/i.test(value), '颜色格式有误');
  return value;
}

export function readLook(input, current = defaultLook) {
  check(input && typeof input === 'object' && !Array.isArray(input), '外观参数无效');
  const result = {...current};
  for (const [key,value] of Object.entries(input)) {
    if (key === 'hairColor' || key === 'skin') result[key] = color(value);
    else {
      check(Object.hasOwn(features,key) && typeof value === 'string' && Object.hasOwn(features[key],value), '外观部件无效');
      result[key] = value;
    }
  }
  return result;
}

export function legacyLook(a, current) {
  check(a && typeof a.hair === 'string' && Object.hasOwn(haircuts,a.hair) &&
    ['round','long','square'].includes(a.face), '外观参数无效');
  return readLook({...haircuts[a.hair], face:a.face, skin:a.skin, hairColor:a.hairColor,
    beard:a.beard === true ? 'chin' : 'none'}, current);
}

export function hasBase(slot, id) {
  return presets.some(item => item.slot === slot && item.id === id);
}

export function equipmentSlot(slot, base) {
  if (typeof slot === 'string') {
    check(Object.hasOwn(slots,slot));
    return slot;
  }
  check(Number.isInteger(slot) && oldBases[slot]);
  const ids = oldBases[slot];
  check(base === null || ids.includes(base));
  return presets.find(item => item.id === (base ?? ids[0])).slot;
}

export function migrateCharacter(s) {
  check(typeof s.look?.beard === 'boolean' && Array.isArray(s.items));
  check(Array.isArray(s.equipped) && s.equipped.length === oldBases.length);
  const equipped = {...defaultEquipment, outer:null, back:null, shoes:null};
  s.equipped.forEach((id, index) => {
    if (id === null) return;
    const custom = s.items.find(i => i.slot === index && i.id === id);
    equipped[equipmentSlot(index, custom ? custom.base : id)] = id;
  });
  s.items = s.items.map(i => {
    check(Number.isInteger(i.slot) && oldBases[i.slot]?.includes(i.base));
    return {...i, slot:equipmentSlot(i.slot,i.base)};
  });
  s.look = legacyLook(s.look);
  s.equipped = equipped;
}

export function validateOutfit(equipped, memory, inventory) {
  check(equipped && typeof equipped === 'object' && Object.keys(equipped).length === Object.keys(slots).length, '穿搭部位不完整');
  check(memory && typeof memory === 'object' && !Array.isArray(memory), '穿法无效');
  const gear = resolveOutfit(equipped, inventory, memory);
  for (const [slot,name] of Object.entries(slots)) {
    check(equipped[slot] === null || gear[slot], name + '物品不在该部位的衣柜中');
  }
  for (const [id,way] of Object.entries(memory)) {
    const item = inventory.find(i => i.id === id);
    check(item && ways.has(item.base) && (way === 0 || way === 1),
      (item ? slots[item.slot] : '未知单品') + '穿法无效');
  }
  check(!collision(gear), '王冠与戴上的兜帽冲突，请选择保留一件');
}

export function validateCharacter(s) {
  check(s.look && Object.keys(defaultLook).every(key => Object.hasOwn(s.look,key)));
  readLook(s.look);
  check(Array.isArray(s.items));
  const byId = new Map(presets.map(item => [item.id,item.slot]));
  for (const i of s.items) {
    check(typeof i.id === 'string' && /^[\w-]{1,60}$/.test(i.id) && !byId.has(i.id));
    check(hasBase(i.slot,i.base) && typeof i.name === 'string' && typeof i.info === 'string');
    color(i.color);
    byId.set(i.id,i.slot);
  }
  validateOutfit(s.equipped, s.wear === undefined ? {} : s.wear, [...presets,...s.items]);
}
