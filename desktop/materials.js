import {randomUUID} from 'node:crypto';
import {check,clean} from '../journal.js';
import {features,presets,slots} from './renderer/catalog.js';

export function template(target,base) {
  if (typeof target==='string' && target.startsWith('look.')) {
    const part=target.slice(5);
    check(Object.hasOwn(features,part) && Object.hasOwn(features[part],base),'请选择人物部件');
    return features[part][base];
  }
  const item=presets.find(p=>p.slot===target && p.id===base);
  check(item,'请选择衣物款式');
  return item.name;
}

// A 3 × 2 sheet, five views from front through back. Keep the five
// transparent tiles as fixed-size RGB grids. Left views use the same mirror as the actor.
export function splitSheet(bitmap) {
  check(bitmap?.length===48*32*4,'图片尺寸错误');
  const tiles=[];
  for(let view=0;view<5;view++) {
    let tile='';
    for(let y=0;y<16;y++) for(let x=0;x<16;x++) {
      const offset=((y+Math.floor(view/3)*16)*48+x+view%3*16)*4;
      const [b,g,r,a]=bitmap.subarray(offset,offset+4);
      tile+=a<110 ? '......' : [r,g,b].map(v=>Math.min(255,Math.round(v*255/a)).toString(16).padStart(2,'0')).join('');
    }
    tiles.push(tile);
  }
  validateTiles(tiles);
  return tiles;
}

function validateTiles(tiles) {
  check(Array.isArray(tiles) && tiles.length===5,'缺少视角');
  for(const tile of tiles) {
    check(typeof tile==='string' && tile.length===1536 && /^(?:[a-f0-9]{6}|\.{6})+$/.test(tile));
    let count=0, left=16,right=0,top=16,bottom=0;
    for(let n=0;n<256;n++) if(tile[n*6]!=='.') {
      const x=n%16,y=n>>4;
      left=Math.min(left,x); right=Math.max(right,x);
      top=Math.min(top,y); bottom=Math.max(bottom,y);
      count++;
    }
    check(count>=6 && count<=196 && left>0 && top>0 && right<15 && bottom<15 &&
      Math.abs(left+right-15)<=4 && Math.abs(top+bottom-15)<=4,'视角缺失、背景不透明或部件偏离中心，请检查原图');
  }
}

function validate(m) {
  check(typeof m.id==='string' && /^[a-f0-9-]{36}$/.test(m.id) && typeof m.favorite==='boolean');
  check(clean(m.name,20) && typeof m.target==='string' && typeof m.base==='string');
  template(m.target,m.base);
  validateTiles(m.tiles);
}

export function readMaterials(db,s) {
  const rows=db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='materials'").get()
    ? db.prepare('SELECT id,content FROM materials').all() : [];
  const materials=new Map();
  for(const {id,content} of rows) {
    const m=JSON.parse(content);
    validate(m);
    check(id===m.id && !materials.has(id));
    materials.set(id,m);
  }
  for(const i of s.items) if (i.material!==undefined) {
    const m=materials.get(i.material);
    check(m && m.target===i.slot && m.base===i.base);
  }
  if(s.parts!==undefined) {
    check(s.parts && typeof s.parts==='object' && !Array.isArray(s.parts));
    for(const [key,id] of Object.entries(s.parts)) check(materials.get(id)?.target==='look.'+key);
  }
  return [...materials.values()];
}

export function library(db,seed=[]) {
  db.exec('CREATE TABLE IF NOT EXISTS materials(id TEXT PRIMARY KEY, content TEXT NOT NULL)');
  const insert=db.prepare('INSERT INTO materials VALUES(?,?)');
  for(const m of seed) insert.run(m.id,JSON.stringify(m));
  function get(id) {
    check(typeof id==='string');
    const row=db.prepare('SELECT content FROM materials WHERE id=?').get(id);
    check(row,'素材不存在');
    return JSON.parse(row.content);
  }
  function list() {
    return db.prepare("SELECT id, json_extract(content,'$.name') name, json_extract(content,'$.base') base, json_extract(content,'$.target') target, json_extract(content,'$.favorite') favorite FROM materials ORDER BY favorite DESC, rowid DESC").all();
  }
  function change(s,a) {
    if(a.type==='materialCreate') {
      const m={id:randomUUID(),target:a.target,base:a.base,name:clean(a.name,20),favorite:false,tiles:a.tiles};
      validate(m);
      insert.run(m.id,JSON.stringify(m));
      return {material:m};
    }
    const m=get(a.id);
    const linked=s.items.filter(i=>i.material===m.id);
    switch(a.type) {
      case 'materialAdd': {
        check(Object.hasOwn(slots,m.target) && !linked.length,'已在衣柜或非衣物');
        const base=presets.find(i=>i.id===m.base);
        s.items.push({...base,id:randomUUID(),name:m.name,material:m.id});
        break;
      }
      case 'materialApply': {
        check(m.target.startsWith('look.'));
        const part=m.target.slice(5);
        s.parts={...s.parts,[part]:m.id};
        s.look[part]=m.base;
        break;
      }
      case 'materialFavorite':
        m.favorite=!m.favorite;
        break;
      case 'materialReplace': {
        const source=get(a.source);
        check(a.confirm===true && source.id!==m.id && source.target===m.target && source.base===m.base);
        check(!s.items.some(i=>i.material===source.id) && !Object.values(s.parts??{}).includes(source.id),
          '新版已被使用，无法合并');
        m.tiles=source.tiles;
        m.favorite ||= source.favorite;
        db.prepare('DELETE FROM materials WHERE id=?').run(source.id);
        break;
      }
      case 'materialDelete': {
        check(a.confirm===true);
        for(const i of linked) {
          if(s.equipped[i.slot]===i.id) s.equipped[i.slot]=null;
          if(s.wear) delete s.wear[i.id];
        }
        for(const [key,id] of Object.entries(s.parts??{})) if(id===m.id) delete s.parts[key];
        s.items=s.items.filter(i=>i.material!==m.id);
        db.prepare('DELETE FROM materials WHERE id=?').run(m.id);
        return {};
      }
      default: check(false,'未知素材操作');
    }
    db.prepare('UPDATE materials SET content=? WHERE id=?').run(JSON.stringify(m),m.id);
    return {material:m};
  }
  return {change,get,list};
}
