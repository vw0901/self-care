import test from 'node:test';
import assert from 'node:assert/strict';
import {initial,assess,offline,record,resolve,roll} from '../journal.js';

function log(s,text,id=String(s.logs.length)){
 const events=offline(s,text,id);
 record(s,{id,text,source:'local',events,editing:s.logs.some(l=>l.id===id)});
 return s.logs.find(l=>l.id===id);
}
function confirm(s,l,options={}){
 resolve(s,{id:l.id,ticket:l.ticket,money:true,minutes:true,...options});
}

test('问卷、跳过与独立变化',()=>{
 const s=initial();
 assert.deepEqual([s.hp,s.mp],[70,70]);
 assert.deepEqual(assess([20,40,80,100]),{hp:30,mp:90});
 assert.throws(()=>assess([20,40,0,100]));
 log(s,'爬山，和朋友聊天');
 assert.deepEqual([s.hp,s.mp],[58,86]);
});
test('未知、否定和计划不计分',()=>{
 const s=initial();
 for(const t of ['窗外的树很绿','没有跑步','打算明天去健身'])assert.equal(log(s,t).events.length,0);
 assert.equal(s.hp,70);
});
test('旧事换说法，午睡只算一次，再跑步单独生效',()=>{
 const s=initial();
 log(s,'早上跑了三公里');
 const l=log(s,'上午跑了3公里，中午午睡了半小时');
 assert.deepEqual(l.events.map(e=>e.state),['repeat','new']);
 assert.deepEqual([s.hp,s.mp,l.minutes],[70,79,30]);
 log(s,'晚上又跑了三公里');
 assert.equal(s.hp,64);
});
test('模糊重复只询问一项，确认不能重放',()=>{
 const s=initial();
 log(s,'上午跑了三公里');
 const l=log(s,'跑了三公里，还午睡了一会儿');
 assert.equal(s.hp,70);
 const action={event:l.events[0].id,another:true,ticket:l.ticket};
 confirm(s,l,action);
 assert.equal(s.hp,64);
 assert.throws(()=>confirm(s,l,action));
 assert.equal(s.hp,64);
});
test('资源分别确认，回顾不重复扣钱，修改补扣差额',()=>{
 const s=initial();s.money=120000;
 const l=log(s,'上午花了35元买咖啡，看了两小时工作资料');
 assert.deepEqual([s.money,s.left,l.money,l.minutes],[120000,240,-3500,120]);
 confirm(s,l,{minutes:false});
 assert.deepEqual([s.money,s.left],[116500,240]);
 const summary=log(s,'上午花了35元买咖啡');
 assert.equal(summary.money,0);
 const edit=log(s,'上午花了40元买咖啡，看了两小时工作资料',l.id);
 assert.equal(edit.money,-500);
 confirm(s,edit,{minutes:false});
 assert.equal(s.money,116000);
});
test('跨日仅重置空闲时间，补记只影响当前值',()=>{
 const s=initial();
 const earlier=log(s,'午睡了半小时，收入100元');
 confirm(s,earlier);
 const saved=structuredClone(earlier);
 assert.deepEqual([s.left,s.money],[210,10000]);
 roll(s,'2030-05-01');
 assert.deepEqual([s.left,s.money,s.hp,s.mp],[240,10000,76,74]);
 const l=log(s,'昨天打了两个小时羽毛球，花了50元场地费');
 confirm(s,l);
 assert.deepEqual([s.left,s.money,s.hp],[120,5000,70]);
 assert.deepEqual(earlier,saved);
});
test('状态不会越界，轻微改写不重新加分',()=>{
 const s=initial();s.hp=99;s.mp=99;
 const first=log(s,'午睡半小时');
 assert.equal(s.hp,100);
 log(s,'跑了3公里');
 log(s,'我午睡半小时',first.id);
 assert.equal(s.hp,94);
 s.hp=3;s.mp=1;log(s,'昨晚熬夜');
 assert.deepEqual([s.hp,s.mp],[0,0]);
});
test('不将工作时长、购买数量误当消费',()=>{
 const s=initial();
 assert.equal(log(s,'买了2杯咖啡，一共35元').money,-3500);
 assert.equal(log(s,'花了 3 小时看书').money,0);
});
test('明确的第二项支出不应被同类事件静默吞掉',()=>{
 const s=initial();
 const a=log(s,'上午买咖啡12元');confirm(s,a);
 const b=log(s,'上午买奶茶18元');
 assert.notEqual(b.events[0].state,'repeat');
});
