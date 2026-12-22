import test from 'node:test';
import assert from 'node:assert/strict';
import {openJournal} from '../service.js';
import {presets,ways,slots,resolveOutfit} from '../desktop/renderer/catalog.js';

test('完整衣柜，单品及穿法具有稳定标识',()=>{
  assert.equal(new Set(presets.map(i=>i.id)).size,103);
  assert.deepEqual(Object.keys(slots).map(k=>presets.filter(i=>i.slot===k).length),[8,6,5,6,12,12,10,4,8,12,5,5,10]);
  assert.equal(ways.size,8);
  for(const [id,options] of ways) {
    assert(presets.some(p=>p.id===id));
    assert.equal(new Set(options).size,2);
  }
});

test('两件夹克分别记忆，整套校验出错时原样保留，帽饰只临时调整显示',async t=>{
  const j=openJournal();
  t.after(()=>j.close());
  const {state}=await j.request({type:'equip',slot:'outer',rev:0,way:1,
    item:{base:'jacket',color:'#123456',name:'黑色夹克',info:''}});
  const id=state.equipped.outer;
  const equipped={...state.equipped,outer:'jacket',inner:'shirt',eyes:'shades',hat:'cap'};
  const saved=await j.request({type:'outfit',rev:1,equipped,wear:{shades:1,jacket:0,cap:1}});
  assert.equal(saved.rev,2);
  assert.equal(saved.state.wear[id],1);
  assert.equal(saved.state.wear.jacket,0);
  assert.equal(resolveOutfit(equipped,presets,saved.state.wear).eyes.way,0);
  for(const bad of [{wear:{cap:2}},{wear:{coat:0}},{equipped:{...equipped,back:'cap'}},
    {equipped:{...equipped,hat:'crown',outer:'hoodie'},wear:{hoodie:1}}]) {
    await assert.rejects(j.request({type:'outfit',rev:2,equipped,...bad}),{status:400});
    assert.deepEqual(await j.request(),saved);
  }
  const next=await j.request({type:'equip',slot:'hat',id:null,rev:2});
  assert.equal(resolveOutfit(next.state.equipped,presets,next.state.wear).eyes.way,1);
});
