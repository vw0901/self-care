import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import electron from 'electron';

// This file is a test entry point only. Both launches use the same disposable profile.
if(!process.versions.electron){
  const dir=mkdtempSync(join(tmpdir(),'pixel-window-'));
  try{
    for(const phase of ['create','resume']){
      const result=spawnSync(electron,[import.meta.filename,'--user-data-dir='+dir,phase],{
        encoding:'utf8',windowsHide:true,timeout:45000
      });
      if(result.error)throw result.error;
      assert.equal(result.status,0,result.stderr);
      assert.match(result.stdout,new RegExp('OK '+phase),result.stderr);
    }
    console.log('桌面测试通过：紧凑窗口、日志和名片伸缩、离线建档、初始评估、消费确认、重启恢复、照片发送确认和 AI 故障重试。');
  }finally{rmSync(dir,{recursive:true,force:true,maxRetries:5})}
}else{
  const {app,session}=electron;
  const phase=process.argv.at(-1);
  assert(['create','resume'].includes(phase));
  assert(process.argv.includes('--user-data-dir='+app.getPath('userData')));
  const calls=[];
  globalThis.fetch=async(url,options)=>{
    const {model,messages}=JSON.parse(options.body);
    calls.push({url,model});
    if(model!=='vision')throw Error('模拟文字服务不可用');
    assert.match(messages.at(-1).content[1].image_url.url,/^data:image\/jpeg;base64,/);
    const content=JSON.stringify({hair:'short',face:'round',skin:'#ffcc99',hairColor:'#443322'});
    return Response.json({choices:[{message:{content}}]});
  };
  app.once('ready',()=>session.defaultSession.enableNetworkEmulation({offline:true}));
  app.once('browser-window-created',(_event,window)=>{
    const page=window.webContents;
    page.once('did-finish-load',async()=>{
      try{
        assert.equal(page.getURL(),'pixel://journal/index.html');
        const run=fn=>page.executeJavaScript('('+inWindow.toString()+')('+fn.toString()+','+JSON.stringify(phase)+')');
        await run(exercise);
        assert.deepEqual(window.getBounds(),window.getContentBounds(),'系统边框占用了卡片以外的空间');
        assert.equal(window.isResizable(),false);
        assert.deepEqual(calls,[]);
        if(phase==='resume'){
          await run(preparePhoto);
          assert.deepEqual(calls,[],'确认之前不得发送照片');
          await run(confirmAndRetry);
          assert.deepEqual(calls,[
            {url:'https://vision.invalid/v1/chat/completions',model:'vision'},
            {url:'https://text.invalid/v1/chat/completions',model:'text'}
          ]);
        }
        window.once('closed',()=>console.log('OK '+phase));
        await page.executeJavaScript("document.getElementById('closeWindow').click()");
      }catch(error){
        console.error(error);
        app.exit(1);
      }
    });
  });
  await import('../desktop/main.js');
}

// Run against the real DOM and sandboxed preload. No test hooks in the application.
async function inWindow(test,phase){
  const el=selector=>document.querySelector(selector);
  const wait=async(predicate,why)=>{
    const end=Date.now()+8000;
    while(!predicate()){
      if(Date.now()>end)throw Error(why);
      await new Promise(resolve=>setTimeout(resolve,40));
    }
  };
  async function click(selector){
    await wait(()=>el(selector)&&!el(selector).disabled,'找不到可用控件 '+selector);
    el(selector).click();
    // Let the click handler finish before simulating another user interaction.
    await new Promise(resolve=>setTimeout(resolve,0));
  }
  async function fitted(first,last,width=436){
    const rect=selector=>el(selector).getBoundingClientRect();
    const zoom=Number(getComputedStyle(document.body).zoom);
    // Windows rounds fractional DPI sizes to whole physical pixels.
    const fits=(actual,expected)=>Math.abs(actual-Math.ceil(expected))<=(devicePixelRatio%1?1:0);
    await wait(()=>rect(first).left===0&&rect(first).top===0&&fits(innerWidth,width*zoom)
      &&fits(innerWidth,rect(last).right)&&fits(innerHeight,rect(last).bottom+7*zoom),
      '窗口未贴合卡片 '+first+' / '+last);
  }
  await test({el,click,wait,phase,fitted});
}

async function preparePhoto({el,click,wait}){
  await click('#settings');
  await click('#online');
  await click('#separate');
  for(const type of ['text','vision']){
    el('#'+type+'Url').value='https://'+type+'.invalid/v1';
    el('#'+type+'Model').value=type;
  }
  await click('[data-act=store]');
  await wait(()=>!el('#modal').open&&el('#mode').textContent==='AI 模式','未能保存模型设置');
  const data=new DataTransfer();
  const blob=await new Promise(resolve=>el('#actor').toBlob(resolve));
  data.items.add(new File([blob],'pixel.png',{type:'image/png'}));
  el('#file').files=data.files;
  el('#file').dispatchEvent(new Event('change'));
  await wait(()=>el('#preview img'),'未能预览测试图片');
  await click('[data-act=generate]');
  if(!el('#body').textContent.includes('https://vision.invalid'))throw Error('确认框缺少照片发送目标');
  await click('#modal [data-act=close]');
  await wait(()=>!el('#modal').open,'无法取消照片发送');
}

async function confirmAndRetry({el,click,wait}){
  await click('[data-act=generate]');
  await click('[data-act=sendPhoto]');
  await wait(()=>!el('#modal').open,'照片生成角色失败');
  el('#message').value='午睡半小时';
  el('#entry').requestSubmit();
  await wait(()=>el('[data-act=local]'),'缺少离线处理选项');
  if(!el('#recent').textContent.includes('午睡半小时'))throw Error('AI 失败丢失原文');
  await click('[data-act=local]');
  await wait(()=>el('[data-act=confirm]'),'离线分析后缺少确认');
  if(!el('#recent').textContent.includes('30 分钟'))throw Error('离线重试未能解析时间');
}

async function exercise({phase,el,wait,click,fitted}){
  if(typeof window.require!=='undefined'||typeof window.process!=='undefined'||!window.pixelJournal)throw Error('窗口隔离失败');
  if(Object.keys(window.pixelJournal).sort().join(',')!=='open,request')throw Error('页面只应访问存档接口');
  if(performance.getEntriesByType('resource').some(r=>r.name.endsWith('/meadow.js')))throw Error('桌面窗口加载了网页背景');
  if(phase==='create'){
    await wait(()=>!el('#welcome').hidden,'缺少首次选择');
    await fitted('#welcome','#welcome');
    await click('#createSave');
    await wait(()=>el('[data-act=quiz]'),'缺少初始评估');
    await click('[data-act=quiz]');
    await wait(()=>el('[data-act=score]'),'问卷未打开');
    for(const question of document.querySelectorAll('.rating'))question.querySelector('input[value="80"]').click();
    await click('[data-act=score]');
    await wait(()=>!el('#modal').open&&el('#hpNum').textContent==='80','初始数值错误');
  }else{
    await wait(()=>el('#recent').textContent.includes('花了35元买咖啡'),'没有恢复上次日志');
    if(!el('#welcome').hidden||el('#recent .prompt'))throw Error('重复建档或重复确认');
  }
  if(el('#world')?.getClientRects().length||!el('#writer').hidden||el('#logToggle').ariaExpanded!=='false')throw Error('桌面启动时应只显示卡片和折叠的日志');
  await fitted('.hero','.journal');
  const folded=innerHeight;
  const origin=[screenX,screenY];
  await click('#fold');
  await fitted('.hero','.journal');
  if(el('#writer').hidden||el('#logToggle').ariaExpanded!=='true'||innerHeight<=folded||document.activeElement!==el('#message'))throw Error('日志展开失败');
  await click('#logToggle');
  await fitted('.hero','.journal');
  if(!el('#writer').hidden||folded!==innerHeight)throw Error('日志收起后窗口未复原 '+folded+' → '+innerHeight);
  if(Math.abs(screenX-origin[0])>1||Math.abs(screenY-origin[1])>1)throw Error('日志收起后窗口移位');
  await click('#fold');
  await click('#profileToggle');
  await wait(()=>el('#money'),'个人名片未打开');
  await fitted('.hero','.journal',730);
  await click('#profile [data-act=profile]');
  await fitted('.hero','.journal');
  await click('#profileToggle');
  await fitted('.hero','.journal',730);
  if(phase==='create'){
    await click('#left [data-key="0"]');
    await click('[data-act=wear][data-key=cap]');
    await wait(()=>!el('#modal').open&&el('#left [title=棒球帽]'),'装备后角色未刷新');
    await click('#left [title=棒球帽]');
    if(!el('[data-key=cap].chosen'))throw Error('装备库未同步已穿戴的物品');
    await click('#modal [data-act=close]');
    el('#money').value='500';
    await click('[data-act=saveProfile]');
    await wait(()=>el('#balance').textContent.includes('500.00'),'余额设置失败');
    el('#message').value='花了35元买咖啡，看了两小时工作资料';
    el('#entry').requestSubmit();
    await wait(()=>el('[data-act=confirm]'),'缺少消费确认');
    await fitted('.hero','.journal',730);
    const confirm=el('[data-act=confirm]').getBoundingClientRect();
    if(confirm.bottom>el('#recent').getBoundingClientRect().bottom+1||el('#entry').getBoundingClientRect().bottom>innerHeight)throw Error('确认区或输入框被截断');
    if(!el('#balance').textContent.includes('500.00'))throw Error('提前扣款');
    const time='#recent input[id^=maint]';
    await click(time);
    window.dispatchEvent(new Event('focus'));
    await new Promise(resolve=>setTimeout(resolve,250));
    if(el(time).checked)throw Error('重新获得焦点时误选了已取消的时间扣除');
    await click('[data-act=confirm]');
  }else if(!el('#left [title=棒球帽]'))throw Error('重启后未恢复装备');
  await wait(()=>el('#balance').textContent.includes('465.00')&&!el('#recent .prompt'),'核对余额失败');
  if(!el('#available').textContent.startsWith('4 小时'))throw Error('误扣空闲时间');
  if(el('#mode').textContent!=='离线模式')throw Error('默认设置错误');
}
