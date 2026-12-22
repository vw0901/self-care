import {DatabaseSync} from 'node:sqlite';
import {mkdirSync} from 'node:fs';
import {dirname} from 'node:path';
import {randomUUID} from 'node:crypto';
import {initial, day, roll, assess, check, clean, offline, record, resolve} from './journal.js';
import {library,splitSheet,template} from './desktop/materials.js';
import {ask, generateImage, analyze, endpoint, interview, appearance} from './ai.js';
import {color, equipmentSlot, hasBase, legacyLook, readLook, validateOutfit} from './desktop/character.js';
import {presets} from './desktop/renderer/catalog.js';

const number = (n, max) => {
  check(Number.isSafeInteger(n) && n >= 0 && n <= max);
  return n;
};

function photo(t) {
  check(
    typeof t === 'string' && t.length < 1200000 &&
    (!t || /^data:image\/jpeg;base64,[a-z0-9+/=]+$/i.test(t)),
    '照片无效或过大'
  );
  return t;
}

function config(a, old, keys) {
  const cfg = {online: !!a.online, separate: !!a.separate, visionEnabled:!!a.visionEnabled,
    imageEnabled:!!a.imageEnabled,imageSeparate:!!a.imageSeparate};
  for (const [addr, model, secret] of [['url', 'model', 'text'], ['visionUrl', 'visionModel', 'vision'], ['imageUrl','imageModel','image']]) {
    cfg[addr] = clean(a[addr] ?? '', 500);
    cfg[model] = clean(a[model] ?? '', 100);
    if (cfg[addr]) endpoint(cfg[addr]);
    if (old[addr] !== cfg[addr]) keys[secret] = '';
    if (a[secret]) keys[secret] = clean(a[secret], 4096);
    if (a.clear) keys[secret] = '';
  }
  if (cfg.online) check(cfg.url && cfg.model, '请填写接口地址和模型名称');
  if (cfg.visionEnabled) check((cfg.separate ? cfg.visionUrl : cfg.url) && (cfg.visionModel || !cfg.separate && cfg.model),'请填写识图地址和模型');
  if (cfg.imageEnabled) check((cfg.imageSeparate ? cfg.imageUrl : cfg.url) && cfg.imageModel,'请填写生图地址和模型');
  return cfg;
}

function candidate(attrs) {
  const look={};
  if (attrs.hair) {
    const {fringe,sides,rear,texture}=legacyLook({...attrs,skin:'#000000',hairColor:'#000000',face:'round'});
    Object.assign(look,{fringe,sides,rear,texture});
  }
  if (typeof attrs.beard==='boolean') look.beard=attrs.beard?'chin':'none';
  for(const key of ['hairColor','skin','face']) if(attrs[key]) look[key]=attrs[key];
  readLook(look);
  const clothing=[];
  let unmatched=0;
  const add=(base,reason,hex)=>{
    const item=presets.find(i=>i.id===base);
    if(!item) { unmatched++; return; }
    if(clothing.some(i=>i.slot===item.slot)) return;
    clothing.push({base,slot:item.slot,reason:typeof reason==='string'?reason.slice(0,120):item.name,
      color:typeof hex==='string' && /^#[a-f0-9]{6}$/i.test(hex) ? hex : item.color});
  };
  if(Array.isArray(attrs.clothing)) for(const i of attrs.clothing.slice(0,20)) add(i?.base,i?.reason,i?.color);
  if(attrs.glasses===true) add('glasses','照片中可见眼镜');
  if(attrs.hat===true) add('cap','照片中可见帽子');
  check(Object.keys(look).length || clothing.length || unmatched,'未识别到可用的特征');
  return {look,clothing,unmatched};
}

function applyLook(s,look) {
  const next=look?.hair!==undefined ? legacyLook(look,s.look) : readLook(look,s.look);
  for(const key of Object.keys(s.parts??{})) if(s.look[key]!==next[key]) delete s.parts[key];
  s.look=next;
}

async function action(s, a, keys, decode, assets) {
  const call = (...args) => ask(s.settings, keys, ...args);
  switch (a.type) {
    case 'profile':
      s.name = clean(a.name, 18);
      check(s.name, '请填写名字');
      s.gender = clean(a.gender, 16);
      s.photo = photo(a.photo);
      s.money = number(Math.abs(a.money), 1e11) * Math.sign(a.money);
      if (s.daily !== a.daily) s.left = Math.max(0, a.daily - (s.daily - s.left));
      s.daily = number(a.daily, 1440);
      break;
    case 'settings':
      s.settings = config(a, s.settings, keys);
      break;
    case 'test': {
      const temp = {...keys};
      const cfg = config(a, s.settings, temp);
      if(a.capability==='image' || a.capability==='edit') {
        check(a.capability!=='edit' || a.reference);
        const bytes=await generateImage(cfg,temp,'蓝色夹克',a.capability==='edit'?a.reference:null);
        decode(bytes);
        return {test:true};
      }
      if(a.capability==='vision') {
        check(cfg.visionEnabled,'请启用照片识别');
        const answer=await ask(cfg,temp,'检查图片是否可见，可见时返回 {"ok":true}',[
          {type:'text',text:'连接测试'},{type:'image_url',image_url:{url:photo(a.reference)}}],true);
        check(answer.ok,'图片测试未通过');
        return {test:true};
      }
      const result = await ask(cfg, temp, '返回 {"ok":true}', '连接测试');
      check(result.ok, '服务未返回预期结果');
      return {test: true};
    }
    case 'look':
      applyLook(s,a.look);
      if (a.resetParts) {
        check(Array.isArray(a.resetParts));
        for(const key of a.resetParts) if (s.parts && Object.hasOwn(s.look,key)) delete s.parts[key];
      }
      break;
    case 'photo': {
      check(s.settings.visionEnabled,'请先开启照片识别');
      check(a.photo && a.confirm===true,'请先确认照片发送目标');
      const attrs=await appearance(photo(a.photo),call,presets.map(i=>i.id+'='+i.name).join(','));
      return {candidate:candidate(attrs)};
    }
    case 'applyPhoto': {
      applyLook(s,a.look);
      if (s.parts) for(const key of Object.keys(a.look)) delete s.parts[key];
      check(Array.isArray(a.clothing) && a.clothing.length<=13);
      for(const choice of a.clothing) {
        const base=presets.find(i=>i.id===choice.base);
        check(base,'找不到对应款式');
        if(choice.id) {
          const item=[...presets,...s.items].find(i=>i.id===choice.id);
          check(item && item.slot===base.slot && item.base===base.id);
          s.equipped[base.slot]=item.id;
        } else {
          const item={...base,id:randomUUID(),color:color(choice.color),info:clean(choice.reason,120)};
          if (choice.material) {
            const source=assets.get(choice.material);
            check(source.base===base.id && source.target===base.slot);
            item.material=source.id;
          }
          s.items.push(item);
          s.equipped[base.slot]=item.id;
        }
      }
      validateOutfit(s.equipped,s.wear??{},[...presets,...s.items]);
      break;
    }
    case 'outfit': {
      check(a.wear===undefined || a.wear && typeof a.wear==='object' && !Array.isArray(a.wear),'穿法无效');
      const memory = {...s.wear,...a.wear};
      validateOutfit(a.equipped, memory, [...presets,...s.items]);
      s.equipped = a.equipped;
      s.wear = memory;
      break;
    }
    case 'equip': {
      const custom = s.items.find(item => item.id === a.id);
      const slot = equipmentSlot(a.slot, a.item ? a.item.base : custom ? custom.base : a.id);
      // The old body control could wear only one of the two layers.
      if (a.slot === 2) s.equipped.inner = s.equipped.outer = null;
      if (a.item) {
        const name = clean(a.item.name, 20);
        check(name && hasBase(slot,a.item.base), '请选择外观并命名');
        const item = {
          slot,
          id: randomUUID(),
          base: a.item.base,
          name,
          info: clean(a.item.info, 120),
          color: color(a.item.color)
        };
        s.items.push(item);
        s.equipped[slot] = item.id;
      } else {
        check(a.id === null || hasBase(slot,a.id) || custom?.slot === slot);
        s.equipped[slot] = a.id;
      }
      if (a.way !== undefined) {
        check(s.equipped[slot]);
        s.wear = {...s.wear,[s.equipped[slot]]:a.way};
      }
      validateOutfit(s.equipped, s.wear ?? {}, [...presets,...s.items]);
      break;
    }
    case 'chat':
      return {chat: await interview(a.messages, !!a.finish, call)};
    case 'init': {
      check(!s.method, '已完成初始设定');
      if (a.method === '问卷') {
        Object.assign(s, assess(a.answers));
      } else if (a.method === '对话') {
        s.hp = number(a.hp, 100);
        s.mp = number(a.mp, 100);
        check(Array.isArray(a.events));
        s.baseEvents = a.events.slice(0, 10).map(text => ({
          id: randomUUID(),
          summary: clean(text, 160),
          date: s.date,
          kind: '初始评估'
        }));
      } else {
        check(a.method === '跳过');
      }
      s.method = a.method;
      break;
    }
    case 'log': {
      const text = clean(a.text, 1200);
      check(text, '请输入一段经历');
      const id = clean(a.id, 60);
      check(/^[\w-]{1,60}$/.test(id));
      const prev = s.logs.find(l => l.id === id);
      if (prev && !a.editing) return {repeat: true};
      check(!a.editing || prev, '找不到原记录');
      if (prev && text === prev.text && prev.source !== 'pending') return {repeat: true};
      const source = s.settings.online && !a.offline ? 'ai' : 'local';
      // Interpret relative dates at entry time, but apply changes to today's resources.
      const at = prev?.at ?? Date.now();
      const context = {...s, date: day(at)};
      let events;
      try {
        events = source === 'ai' ? await analyze(context, text, id, call) : offline(context, text, id);
      } catch (err) {
        if (!prev) record(s, {id, at, text, source: 'pending', events: []});
        else if (prev.text !== text) throw err;
        return {notice: err.status ? err.message : '分析失败，请重试'};
      }
      if (!s.method) s.method = '跳过';
      record(s, {id, at, text, source, events, editing: !!prev});
      break;
    }
    case 'resolve':
      resolve(s, a);
      break;
    default:
      check(false, '未知请求');
  }
}

function conflict() {
  throw Object.assign(new Error('其他窗口已更新存档，请刷新后重试'), {status: 409});
}

export function openJournal(path = ':memory:', {create = true, seed, materials, decode} = {}) {
  if (create && path !== ':memory:') mkdirSync(dirname(path), {recursive: true});
  const db = new DatabaseSync(path);
  try {
    if (create) {
      db.exec('CREATE TABLE IF NOT EXISTS save (id INTEGER PRIMARY KEY,rev INTEGER NOT NULL,content TEXT NOT NULL)');
      db.prepare('INSERT OR IGNORE INTO save VALUES(1,0,?)').run(JSON.stringify(seed ?? initial()));
    }
    const assets=library(db,materials);
    const read = db.prepare('SELECT rev,content FROM save WHERE id=1');
    const update = db.prepare('UPDATE save SET rev=rev+1,content=? WHERE id=1 AND rev=?');
    let keys = {text: '', vision: '', image:''};
    async function request(a) {
      let {rev, content} = read.get();
      let state = JSON.parse(content);
      let newDay = state.date !== day();
      if (a && a.rev !== rev) conflict();
      const hydrate=()=>{
        if(state.formatVersion===2) state.settings={...initial().settings,...state.settings};
        roll(state);
      };
      hydrate();
      let temp = {...keys};
      let result={};
      let write=null;
      if(a?.type==='materialList') result={materials:assets.list()};
      else if(a?.type==='materialGet') result={material:assets.get(a.id)};
      else if(a?.type==='generate') {
        check(a.confirm===true,'请确认生成和图片发送目标');
        if(a.reference) check(a.destination===(state.settings.imageSeparate?state.settings.imageUrl:state.settings.url),
          '生图地址已更改，请重新确认发送目标');
        const name=clean(a.name,20), prompt=clean(a.prompt,600);
        check(name && (prompt || a.reference),'请提供描述或参考图片');
        const label=template(a.target,a.base);
        const bytes=await generateImage(state.settings,temp,label+'，'+prompt,a.reference);
        let tiles;
        try { tiles=splitSheet(decode(bytes)); }
        catch (error) {
          result={rejected:bytes.toString('base64'),notice:error.status?error.message:'无法解析素材图'};
        }
        // A completed request may only append a new candidate to the latest snapshot.
        ({rev,content}=read.get());
        state=JSON.parse(content);
        newDay=state.date!==day();
        hydrate();
        temp={...keys};
        if(tiles) write={type:'materialCreate',name,tiles,target:a.target,base:a.base};
      } else if (a?.type.startsWith('material')) write=a;
      else if(a) {
        result=await action(state,a,temp,decode,assets) ?? {};
        if(!result.test && !result.chat && !result.repeat && !result.candidate) write=a;
      }
      if(newDay || write) {
        db.exec('BEGIN IMMEDIATE');
        try {
          if(write?.type.startsWith('material')) result=assets.change(state,write);
          if (!update.run(JSON.stringify(state), rev).changes) conflict();
          db.exec('COMMIT');
        } catch (error) {
          db.exec('ROLLBACK');
          throw error;
        }
        rev++;
        keys = temp;
      } else if(read.get().rev!==rev) conflict();
      return {state, rev, ...result, hasKey: !!keys.text, hasVisionKey: !!keys.vision, hasImageKey:!!keys.image};
    }
    return {request, close: () => db.close()};
  } catch (error) {
    db.close();
    throw error;
  }
}

export function publicError(error) {
  return {error: error.status ? error.message : '操作失败，请稍后重试', status:error.status};
}
