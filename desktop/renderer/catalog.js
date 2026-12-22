// Shared by the desktop main process and the renderer. IDs, never list positions, are saved.
export const slots = {
  hat:'帽饰', eyes:'眼部', mask:'面饰', neck:'颈饰', inner:'内搭', outer:'外套', bottom:'下装',
  belt:'腰饰', back:'背饰', hand:'手持物', wrist:'手饰', socks:'袜子', shoes:'鞋子'
};

export const presets = [
  ['cap', 'hat', '棒球帽', '#e85a3d'],
  ['crown', 'hat', '王冠', '#f5b532'],
  ['glasses', 'eyes', '圆眼镜', '#49364b'],
  ['shades', 'eyes', '墨镜', '#292444'],
  ['coat', 'outer', '旅行外套', '#49aa87'],
  ['sweater', 'inner', '条纹衫', '#697ec8'],
  ['bag', 'back', '双肩包', '#e79b41'],
  ['pack', 'back', '挎包', '#a56342'],
  ['book', 'hand', '手账本', '#587dc7'],
  ['wand', 'hand', '星星棒', '#b35d99'],
  ['boots', 'shoes', '旅行靴', '#9c5743'],
  ['sneakers', 'shoes', '运动鞋', '#e57341'],
  ['scarf', 'neck', '红围巾', '#e94739'],
  ['jeans', 'bottom', '牛仔裤', '#3c4661'],
  ['beret','hat','贝雷帽','#a94452'], ['beanie','hat','毛线帽','#4682ae'],
  ['square','eyes','方框眼镜','#6c4642'],
  ['mask','mask','口罩','#86c9d5'], ['patch','mask','创可贴','#ecad78'],
  ['chain','neck','项链','#e9ac39'], ['tie','neck','领带','#3e6294'],
  ['shirt','inner','衬衫','#fff7dd'], ['tee','inner','T 恤','#71bdac'], ['knit','inner','毛衣','#dc894c'],
  ['jacket','outer','夹克','#42986e'], ['hoodie','outer','连帽衫','#8b7fc6'], ['trench','outer','风衣','#ca9457'],
  ['slacks','bottom','休闲裤','#a4876a'], ['shorts','bottom','短裤','#597ca7'], ['skirt','bottom','百褶裙','#ad5171'],
  ['belt','belt','腰带','#885137'], ['pouch','belt','腰包','#c07648'],
  ['cape','back','披风','#a33d52'], ['coffee','hand','咖啡杯','#af6743'], ['umbrella','hand','雨伞','#597bce'],
  ['glove','wrist','手套','#97654d'], ['watch','wrist','手表','#406072'],
  ['socks','socks','短袜','#fff5cf'], ['stocking','socks','长袜','#693e56'], ['loafer','shoes','皮鞋','#583033'],
  ['straw','hat','草帽','#e8b957'], ['cat','hat','猫耳发箍','#b37365'],
  ['topHat','hat','礼帽','#443454'], ['bow','hat','蝴蝶结','#df5272'],
  ['monocle','eyes','单片镜','#bc8b36'], ['goggles','eyes','风镜','#41677d'], ['eyePatch','eyes','眼罩','#332c48'],
  ['starPatch','mask','星形贴','#efac23'], ['respirator','mask','防尘面罩','#537480'], ['veil','mask','面纱','#ca94c6'],
  ['bowtie','neck','领结','#cf4658'], ['bell','neck','铃铛','#f5be37'], ['kerchief','neck','方巾','#637bad'],
  ['polo','inner','翻领衫','#5ab091'], ['vest','inner','背心','#f7c77e'], ['plaid','inner','格子衫','#c65c4c'],
  ['sailor','inner','水手衫','#c4d7f3'], ['jersey','inner','球衣','#3c917b'], ['heartTee','inner','爱心衫','#e9959a'],
  ['turtle','inner','高领衫','#934f60'], ['henley','inner','亨利衫','#8aabb6'],
  ['denim','outer','牛仔夹克','#4b7eb7'], ['suit','outer','西装','#42496e'], ['rain','outer','雨衣','#ffb32b'],
  ['puffer','outer','羽绒服','#c46151'], ['robe','outer','浴袍','#76b8b9'], ['pilot','outer','飞行夹克','#885839'],
  ['cardigan','outer','开衫','#ae808e'], ['poncho','outer','斗篷衫','#bd7452'],
  ['cargo','bottom','工装裤','#6c7950'], ['flare','bottom','喇叭裤','#645594'], ['jogger','bottom','运动裤','#334969'],
  ['maxi','bottom','长裙','#8d4893'], ['overalls','bottom','背带裤','#6384b7'], ['culottes','bottom','阔腿裤','#b67458'],
  ['sash','belt','束腰','#974850'], ['keyring','belt','钥匙链','#b08233'],
  ['wings','back','羽翼','#e3e1fb'], ['quiver','back','箭筒','#946549'], ['satchel','back','邮差包','#bc6943'],
  ['guitar','back','吉他','#cb7d32'], ['roll','back','睡袋卷','#5c9a93'],
  ['flower','hand','向日葵','#ffc647'], ['lamp','hand','提灯','#e48a30'], ['brush','hand','画笔','#7b462c'],
  ['flag','hand','小旗','#e95843'], ['sword','hand','木剑','#bd8049'], ['balloon','hand','气球','#e25988'],
  ['cone','hand','冰淇淋','#eb9aab'], ['camera','hand','相机','#526476'],
  ['bangle','wrist','手镯','#e5ad43'], ['band','wrist','护腕','#567cb2'], ['lace','wrist','蕾丝袖口','#efd8cd'],
  ['stripeSock','socks','条纹袜','#5989b1'], ['kneeSock','socks','及膝袜','#993f5e'], ['frill','socks','花边袜','#ffe2bd'],
  ['sandal','shoes','凉鞋','#d09446'], ['rainBoot','shoes','雨靴','#edb323'], ['highTop','shoes','高帮鞋','#bf4b43'],
  ['furBoot','shoes','雪地靴','#b77b4e'], ['flat','shoes','芭蕾鞋','#e59096'], ['clog','shoes','木屐','#9c6647'],
  ['oxford','shoes','牛津鞋','#784332']
].map(([id, slot, name, color]) => ({id, slot, name, color, base:id, info:''}));

export const ways = new Map([
  ['jacket',['敞开','扣上']], ['cap',['正戴','反戴']], ['hoodie',['放下兜帽','戴上兜帽']],
  ['shirt',['放下衣袖','卷袖']], ['jeans',['放下裤脚','卷裤脚']], ['scarf',['垂下','围紧']],
  ['shades',['戴在眼前','推至头顶']], ['mask',['遮住口鼻','拉至下巴']]
]);

// A high crown cannot fit inside a raised hood. Brims fit under it.
export function collision(gear) {
  const {hat,outer} = gear;
  return hat?.base === 'crown' && outer?.base === 'hoodie' && outer.way === 1;
}

export const defaultEquipment = {
  hat:null, eyes:null, mask:null, neck:'scarf', inner:null, outer:'coat', bottom:'jeans',
  belt:null, back:'bag', hand:null, wrist:null, socks:null, shoes:'boots'
};

// Small motifs shared by inventory thumbnails and the actor's clothing.
// a = garment colour, g = shadow, w = cream, k = gold, o = ink.
export const motifs = {
  straw:'...aaaaa.../..aakaaaa../..ggggggg../aaaaaaaaaaa',
  cat:'a.......a/aa.....aa/awa...awa/aaaaaaaaa/a.......a',
  topHat:'.aaaaaaa./.awaaaaa./.awaaaaa./.aaaaaaa./.kkkkkkk./aaaaaaaaa',
  bow:'aa.....aa/awaa.aaaw/aaaakaaaa/agaa.aaag/a..a.a..a',
  monocle:'.aaa./aw..a/a...a/.aaa./....a/....k',
  goggles:'aaaaaaaaaaa/awwwaaawwwa/awgaa.agawa/.aaa...aaa.',
  eyePatch:'a.......a/.a.....a./..aaaaa../..aaaaa../...aaa...',
  starPatch:'..k../kkkkk/.aka./.a.a.',
  respirator:'..aaa../ggaaagg/gwgwgwg/.ggggg./..aaa..',
  veil:'aaaaaaaaa/aggaggaga/.aaagaaa./..awaaa../...aaa...',
  bowtie:'aa...aa/aaakaaa/aa...aa',
  bell:'..k../.aaa./.awa./aaaaa/..g..',
  kerchief:'aaaaaaaaa/.wwwwwww./..aaaaa../...aaa.../....a....',
  polo:'ww...ww/.ww.ww./..wgw../...k.../...g...',
  vest:'w.....w/w.....w/.w...w./..www../..ggg..',
  plaid:'.g..g..g/wwwwwwww/.g..g..g/.g..g..g/wwwwwwww/.g..g..g',
  sailor:'ww.....ww/.ww...ww./..ww.ww../...wkw.../...g.g.../..gg.gg..',
  jersey:'wwwwww/gggggg/..www./....w./...w../..w.../..w...',
  heartTee:'.ww.ww./wwwwwww/wwwwwww/.wwwww./..www../...w...',
  turtle:'gggggggg/gagagaga/gggggggg/wwwwwwww',
  henley:'gg...gg/.ggggg./...w.../...k.../...w.../...k...',
  denim:'ggggggggg/....w..../www.w.www/gkg.w.gkg/ggg.w.ggg/....w..../....k....',
  suit:'ggww.wwgg/.ggwkwgg./..ggkgg../...gkg.../....k..../....g..../....k....',
  rain:'kkkkkkkkk/..w.g.w../....g..../....g..../.gg.g.gg./.ww.g.ww./....g..../wwwwwwwww',
  puffer:'wwwwwwwww/ggggggggg/....w..../ggggggggg/....w..../ggggggggg/....w..../ggggggggg',
  robe:'w.......w/.w.....w./..w...w../...w.w.../....w..../...w...../ggggggggg/.....gg..',
  pilot:'www...www/.ww...ww./..w...w../....g..../k.k.g...w/...kg..../ggggggggg',
  cardigan:'gwwwwwwwg/.gwwwwwg./..gwwwg../...gwg.../....k..../....g..../....k....',
  poncho:'k.......k/.k.....k./..k...k../...kwk.../....k..../ggggggggg/w.w.w.w.w',
  cargo:'gggg/akka/aaaa/gggg',
  flare:'..a../.aaa./aaaaa/ggggg',
  jogger:'ww/gg/ww/ww/ww/ww/ww',
  maxi:'aaaaaaaaa/ggagaggag/aaaaaaaaa/wwwwwwwww',
  overalls:'g.....g/kgggggk/.aaaaa./.gwwwg./.ggggg.',
  culottes:'aaaaaa/aggaag/aggaag/aggaag/gggggg',
  sash:'aaaaaaa/gggkggg/aaaakaa/...a.a./..a...a',
  keyring:'.kk./k..k/.kk./..k./..kk/..k./..kk',
  wings:'a.........a/waa.....aaw/awaa...aawa/.awaa.aawa./..awaaawa../...awawa...',
  quiver:'k.k.k/.a.a./ggggg/awaaa/awaaa/aaaaa/.ggg.',
  satchel:'.wwwwwww./aaaaaaaaa/aggggggga/aaaakaaaa/aaagkgaaa/aaaaaaaaa/ggggggggg',
  guitar:'....a/....a/...a./.aaa./aaoaa/aaoga/.aaa.',
  roll:'.ggggggg./awaaawaag/awaaawaga/awaaawaag/.ggggggg.',
  flower:'.aaa./aagaa/agoga/aagaa/.aaa./..g../.gg../..g..',
  lamp:'..gg../.g..g./aaaaaa/.gwwg./.gwkg./.gwwg./aaaaaa',
  brush:'...o./..ogo/..gg./..k../.aa../.a.../a....',
  flag:'gaaaaa/gaawaa/gaaaaa/g...../g...../g...../g.....',
  sword:'..k../..a../..a../..a../..a../ggggg/..g../..k..',
  balloon:'.aaa./awaaa/awaaa/aaaaa/.aaa./..a../..w../..w../..w..',
  cone:'.aaa./awaaa/aaaaa/kkkkk/.gkg./..k..',
  camera:'.kk..../aaaaaaa/aaoggaa/aagwgaa/aaoggaa/ggggggg',
  bangle:'kkkk/agga',band:'aaaa/wwww/aaaa/gggg',lace:'awaw/wwww/w..w',
  stripeSock:'aaaa/wwww/aaaa/wwww/aaaa',kneeSock:'wwww/aaaa/gggg/aaaa/aaaa/aaaa',
  frill:'w..w/wwww/aaaa',
  sandal:'agagag/gggggg',rainBoot:'kkkk/aaaa/awaa/awaa/aaaa/aaag',
  highTop:'awaa/aawa/awaa/awww/gggg',furBoot:'wwwwww/.aaaa./.awaa./.aaaa.',
  flat:'.w..w./..ww../agaaga',clog:'wwwwww/aaaaaa/.g..g.',
  oxford:'.w.w../..w.../.w.w../aaaaaa'
};

export function resolveOutfit(ids, inventory, memory = {}) {
  const gear = Object.fromEntries(Object.keys(slots).map(slot => {
    const item = inventory.find(i => i.slot === slot && i.id === ids[slot]);
    return [slot, item && {...item, way: Object.hasOwn(memory,item.id) ? memory[item.id] : 0}];
  }));
  if (gear.eyes?.base === 'shades' && gear.eyes.way &&
      (gear.hat || (gear.outer?.base === 'hoodie' && gear.outer.way))) {
    gear.eyes.way = 0;
    gear.eyes.adjusted = true;
  }
  return gear;
}

export const features = {
  fringe: {none:'无前发', sweep:'斜刘海', blunt:'齐刘海', parted:'中分', wispy:'空气刘海', crest:'上扬', locks:'碎刘海', arch:'弧形', curl:'卷刘海', short:'短刘海'},
  sides: {none:'无侧发', short:'短鬓角', long:'长鬓角', tapered:'渐尖', waves:'波浪', tufts:'翘发'},
  rear: {none:'无后发', crop:'短发', bob:'波波头', long:'长直发', pony:'高马尾', low:'低马尾', twins:'双马尾', bun:'丸子头', braid:'单辫', fluffy:'蓬松短发', shoulder:'及肩发', braids:'双辫'},
  texture: {straight:'直发', wave:'微卷', curly:'卷发'},
  face: {round:'圆脸', long:'长脸', square:'方脸', oval:'鹅蛋脸', heart:'心形脸'},
  ears: {small:'小耳', round:'圆耳', point:'尖耳', wide:'招风耳'},
  brows: {flat:'平眉', thin:'细眉', bold:'浓眉', arch:'弯眉', up:'上挑眉', down:'八字眉', short:'短眉', split:'断眉'},
  eyes: {bright:'明亮眼', almond:'杏眼', round:'圆眼', narrow:'细长眼', dot:'豆豆眼', up:'上挑眼', down:'下垂眼', star:'星光眼', soft:'柔和眼', wide:'大眼'},
  nose: {none:'无鼻线', dot:'点鼻', bridge:'直鼻', button:'圆鼻'},
  mouth: {small:'小嘴', line:'一字嘴', bow:'弓形嘴', open:'张嘴', pout:'抿嘴', wide:'宽嘴'},
  beard: {none:'无胡须', chin:'下巴胡', goatee:'山羊胡', moustache:'八字胡', stubble:'胡茬', full:'络腮胡'},
  detail: {none:'无特征', freckles:'雀斑', mole:'泪痣', blush:'腮红', scar:'小伤疤', bandage:'创可贴', star:'星星贴', dots:'小彩点', whiskers:'猫须', dimple:'酒窝'}
};

export const looks = [
  ['traveler','旅人','#814333','#ffc08a','sweep','short','crop','straight','round','small','flat','bright','none','small','none','none'],
  ['breeze','清风','#353451','#ffd4a1','wispy','tapered','pony','straight','oval','round','thin','almond','dot','bow','none','blush'],
  ['maple','枫叶','#a74026','#e9aa78','curl','waves','fluffy','curly','heart','wide','arch','round','button','open','none','freckles'],
  ['night','星夜','#574481','#f2c2a7','parted','long','long','wave','long','point','up','star','bridge','line','none','star'],
  ['pine','青松','#2d423b','#bb805b','crest','short','crop','straight','square','small','bold','narrow','bridge','wide','chin','scar'],
  ['wheat','麦穗','#be7c35','#fed19c','short','tufts','braids','wave','round','round','short','dot','dot','small','none','dots'],
  ['ink','墨竹','#272634','#e8ad87','none','none','bun','straight','oval','small','split','up','bridge','pout','goatee','mole'],
  ['lake','晴湖','#386080','#ffc783','blunt','long','bob','straight','heart','point','down','wide','none','bow','none','whiskers'],
  ['sand','暖沙','#683829','#965e48','none','none','none','straight','square','wide','flat','soft','button','line','full','none'],
  ['plum','红梅','#8e3e50','#ffceaf','arch','waves','twins','wave','round','round','arch','down','dot','open','none','dimple'],
  ['fog','晨雾','#88869a','#d99973','locks','tapered','low','straight','long','small','bold','almond','dot','wide','moustache','bandage'],
  ['cedar','雪杉','#654332','#cd9060','sweep','tufts','shoulder','curly','oval','wide','thin','bright','button','pout','stubble','freckles']
].map(([id,name,hairColor,skin,fringe,sides,rear,texture,face,ears,brows,eyes,nose,mouth,beard,detail]) =>
  ({id,name,look:{hairColor,skin,fringe,sides,rear,texture,face,ears,brows,eyes,nose,mouth,beard,detail}}));

export const defaultLook = looks.find(entry => entry.id === 'traveler').look;
