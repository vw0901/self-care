// Equipment slots and preset visuals shared by the web UI and server validation.
export const slots = ['头部', '面部', '身体', '背部', '手持', '脚部'];

export const presets = [
  ['cap', '棒球帽', '#e85a3d'],
  ['crown', '王冠', '#f5b532'],
  ['glasses', '圆眼镜', '#49364b'],
  ['shades', '墨镜', '#292444'],
  ['coat', '旅行外套', '#49aa87'],
  ['sweater', '条纹衫', '#697ec8'],
  ['bag', '双肩包', '#e79b41'],
  ['pack', '挎包', '#a56342'],
  ['book', '手账本', '#587dc7'],
  ['wand', '星星棒', '#b35d99'],
  ['boots', '旅行靴', '#9c5743'],
  ['sneakers', '运动鞋', '#e57341']
].map(([id, name, color], index) => ({
  id,
  name,
  color,
  slot: index >> 1,
  base: id,
  info: ''
}));

export const presetBases = slots.map((_, slot) =>
  presets.filter(item => item.slot === slot).map(item => item.id)
);
