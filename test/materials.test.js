import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {splitSheet} from '../desktop/materials.js';
import {openJournal} from '../service.js';
import {createSave,openSave} from '../desktop/storage.js';

function sheet(color=0x815825ff) {
  const bytes=Buffer.alloc(48*32*4);
  for(let view=0;view<5;view++) for(let x=3;x<13;x++) for(let y=3;y<13;y++)
    bytes.writeUInt32BE(color,4*((Math.floor(view/3)*16+y)*48+view%3*16+x));
  return bytes;
}
function client(j) {
  return async(type,data={})=>{
    const {rev}=await j.request();
    return j.request({type,rev,...data});
  };
}
const jacket={target:'outer',base:'jacket',name:'春日夹克'};
const fringe={target:'look.fringe',base:'sweep',name:'刘海'};
test('素材与衣柜独立，重启导入保留穿法与收藏，替换和删除按引用提交',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'pixel-assets-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true,maxRetries:4}));
  const file=join(dir,'journal.sqlite'),copy=join(dir,'copy.sqlite');
  createSave(file);
  const j=openSave(file);
  const call=client(j);
  const tiles=splitSheet(sheet());
  const saved=await call('materialCreate',{...jacket,tiles});
  assert.equal(saved.state.items.length,0);
  const id=saved.material.id;
  await call('materialFavorite',{id});
  const added=await call('materialAdd',{id});
  const item=added.state.items[0];
  assert.notEqual(id,item.id);
  assert.equal(added.state.equipped.outer,'coat');
  await call('equip',{slot:'inner',id:'shirt'});
  await call('equip',{slot:'outer',id:item.id,way:1});
  const part=await call('materialCreate',{...fringe,tiles});
  await call('materialApply',{id:part.material.id});
  const next=await call('look',{look:{rear:'pony'}});
  assert.equal(next.state.parts.fringe,part.material.id);
  await assert.rejects(call('materialReplace',{id,source:part.material.id,confirm:true}));
  await assert.rejects(call('materialDelete',{id}));
  assert.deepEqual(await j.request(),{...next});
  const other=splitSheet(sheet(0xff4455ff));
  const version=await call('materialCreate',{...jacket,tiles:other});
  assert.deepEqual((await call('materialGet',{id})).material.tiles,tiles);
  const replaced=await call('materialReplace',{id,source:version.material.id,confirm:true});
  assert.equal(replaced.state.equipped.outer,item.id);
  assert.equal(replaced.state.items.length,1);
  j.close();
  const before=readFileSync(file);
  createSave(copy,file);
  assert.deepEqual(readFileSync(file),before);
  const imported=openSave(copy);
  const load=client(imported);
  const current=await load('materialGet',{id});
  assert.equal(current.material.favorite,true);
  assert.deepEqual(current.material.tiles,other);
  assert.equal(current.state.wear[item.id],1);
  const removed=await load('materialDelete',{id,confirm:true});
  assert.equal(removed.state.equipped.outer,null);
  assert.equal(removed.state.equipped.inner,'shirt');
  assert.equal(removed.state.items.length,0);
  imported.close();
  const restart=openSave(copy);
  assert.deepEqual((await restart.request()).state,removed.state);
  assert.equal((await client(restart)('materialList')).materials.length,1);
  restart.close();
});

test('五视图检查拒绝不透明、偏移与缺失视角',()=>{
  assert.throws(()=>splitSheet(sheet().fill(255)));
  assert.throws(()=>splitSheet(sheet().fill(0,0,48*16*4)));
  const off=sheet();
  off.writeUInt32BE(0xffffffff,0);
  assert.throws(()=>splitSheet(off));
});

test('四种输入、独立路由、超时及禁用不串用密钥或覆盖已成功素材',async t=>{
  const calls=[];
  let fail=false;
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    calls.push([url,options.headers.Authorization,options.body]);
    if(fail) throw new DOMException('timeout','TimeoutError');
    const png='89504e470d0a1a0a0000000d494844520000003000000020';
    return Response.json({data:[{b64_json:Buffer.from(png,'hex').toString('base64')}]});
  });
  const j=openJournal(':memory:',{decode:()=>sheet()});
  t.after(()=>j.close());
  const call=client(j);
  const config={imageEnabled:true,imageSeparate:true,imageUrl:'https://draw.invalid/v1',url:'https://text.invalid/v1',imageModel:'test'};
  await call('settings',{...config,image:'draw-key',text:'base-key'});
  const photo='data:image/jpeg;base64,AA==';
  const ref='data:image/png;base64,AA==';
  const task={...jacket,prompt:'星星图案',confirm:true,destination:config.imageUrl};
  await assert.rejects(call('generate',{...task,confirm:false}));
  await assert.rejects(call('generate',{...task,reference:photo,destination:config.url}),/重新确认/);
  assert.equal(calls.length,0);
  for(const mode of [{},{reference:photo,prompt:''},{reference:photo},{reference:ref}]) {
    const result=await call('generate',{...task,...mode});
    assert.equal(result.state.equipped.outer,'coat');
  }
  assert.deepEqual(calls.map(c=>c[0]),['generations','edits','edits','edits'].map(s=>'https://draw.invalid/v1/images/'+s));
  assert(calls.every(c=>c[1]==='Bearer draw-key'));
  assert.equal(calls[3][2].get('image').type,'image/png');
  fail=true;
  const before=await j.request();
  await assert.rejects(call('generate',task),/超时/);
  assert.deepEqual(await j.request(),before);
  assert.equal((await call('materialList')).materials.length,4);
  fail=false;
  await call('settings',{...config,imageUrl:'https://other.invalid/v1'});
  await call('generate',task);
  assert.equal(calls.at(-1)[1],undefined);
  await call('settings',{...config,imageSeparate:false});
  await call('generate',task);
  assert.equal(calls.at(-1)[1],'Bearer base-key');
  await call('settings',{...config,imageEnabled:false});
  await assert.rejects(call('generate',task),/启用/);
  assert.equal(calls.length,7);
});

test('生图完成时仅追加新素材，并发日志和装备均保留',async t=>{
  const j=openJournal(':memory:',{decode:()=>sheet()});
  t.after(()=>j.close());
  const call=client(j);
  const pending=Promise.withResolvers();
  t.mock.method(globalThis,'fetch',()=>pending.promise);
  const {rev}=await call('settings',{imageEnabled:true,imageModel:'demo',url:'https://example.invalid/v1'});
  const job=j.request({rev,type:'generate',...fringe,prompt:'星星',confirm:true});
  await call('log',{id:'demo',text:'午睡半小时'});
  const latest=await call('equip',{slot:'shoes',id:'flat'});
  const png=Buffer.from('89504e470d0a1a0a0000000d494844520000003000000020','hex');
  pending.resolve(Response.json({data:[{b64_json:png.toString('base64')}]}));
  const saved=await job;
  assert.deepEqual(saved.state,latest.state);
  assert.equal(saved.rev,latest.rev+1);
  assert.equal((await call('materialList')).materials[0].id,saved.material.id);
});
