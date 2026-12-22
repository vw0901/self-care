import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {once} from 'node:events';
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import electron from 'electron';
import {checkAppearance,checkCharacter,wardrobeSheet} from './character.js';

// This file is a test entry point only. Both launches use the same disposable profile.
if(!process.versions.electron){
  const dir=mkdtempSync(join(tmpdir(),'pixel-window-'));
  try{
    for(const phase of ['create','resume']){
      const result=spawnSync(electron,[import.meta.filename,'--user-data-dir='+dir,phase],{
        encoding:'utf8',timeout:45000
      });
      if(result.error)throw result.error;
      assert.equal(result.status,0,result.stderr);
      assert.match(result.stdout,new RegExp('OK '+phase),result.stderr);
    }
    console.log('桌面测试通过，覆盖双窗锁定、缩放、日志和试穿草稿、捏人、103 款衣物、8 种穿法、并发保存、离线建档、初评、消费确认、重启、照片分部位应用、模拟生图及 AI 故障重试。');
  }finally{rmSync(dir,{recursive:true,force:true,maxRetries:5})}
}else{
  const {app,session,BrowserWindow,screen}=electron;
  const phase=process.argv.at(-1);
  assert(['create','resume'].includes(phase));
  assert(process.argv.includes('--user-data-dir='+app.getPath('userData')));
  const calls=[];
  globalThis.fetch=async(url,options)=>{
    if(url.endsWith('/images/edits')){
      calls.push({url,model:options.body.get('model')});
      throw Error('模拟图片编辑服务不可用');
    }
    if(url.endsWith('/images/generations')){
      const {model,prompt}=JSON.parse(options.body);
      assert.equal(model,'drawing');
      const color=prompt.includes('绿色星星')?0x33cc77ff:0x8855ddff;
      const bitmap=Buffer.alloc(48*32*4);
      for(let n=0;n<5;n++)for(let y=4;y<12;y++)for(let x=4;x<12;x++){
        const offset=(48*((n>2?16:0)+y)+n%3*16+x)*4;
        bitmap.writeUInt32BE(color,offset);
      }
      const image=electron.nativeImage.createFromBitmap(bitmap,{width:48,height:32});
      calls.push({url,model:'drawing'});
      return Response.json({data:[{b64_json:image.toPNG().toString('base64')}]});
    }
    const {model,messages}=JSON.parse(options.body);
    calls.push({url,model});
    if(model!=='vision')throw Error('模拟文字服务不可用');
    assert.match(messages.at(-1).content[1].image_url.url,/^data:image\/jpeg;base64,/);
    const content=JSON.stringify({hair:'short',face:'round',skin:'#ffcc99',hairColor:'#443322',clothing:[{base:'jacket'}]});
    return Response.json({choices:[{message:{content}}]});
  };
  app.once('ready',()=>session.defaultSession.enableNetworkEmulation({offline:true}));
  app.once('browser-window-created',(_event,window)=>{
    const page=window.webContents;
    page.once('did-finish-load',async()=>{
      try{
        assert.equal(page.getURL(),'pixel://journal/index.html');
        if(!window.isVisible())await once(window,'show');
        const run=(win,fn)=>win.webContents.executeJavaScript('('+inWindow.toString()+')('+fn.toString()+','+JSON.stringify(phase)+')');
        assert(window.isResizable()&&window.isMaximizable());
        await run(window,home);
        const original=window.getBounds();
        const choose=async(group,initial=false)=>{
          if(!initial)await page.executeJavaScript(`document.querySelector('[data-panel=${group}]').click()`);
          const end=Date.now()+8000;
          while(Date.now()<end){
            const side=BrowserWindow.getAllWindows().find(w=>w!==window);
            // The active tab and panel content arrive in different renderer processes.
            if(side?.isVisible() &&
                await side.webContents.executeJavaScript(`!document.getElementById('${group}').hidden`) &&
                await page.executeJavaScript(`document.querySelector('nav [aria-pressed=true]')?.dataset.panel`)===group){
              assert.deepEqual(window.getBounds(),original,'切换功能不应移动或缩放人物窗');
              assert.equal(BrowserWindow.getAllWindows().length,2);
              return side;
            }
            await new Promise(resolve=>setTimeout(resolve,50));
          }
          throw Error('功能窗口和人物窗高亮未同步到 '+group);
        };
        const side=await choose('role',phase==='create');
        const capture=async(w,name)=>{
          if(process.env.PIXEL_CAPTURE!=='1'||phase!=='create')return;
          await w.webContents.executeJavaScript('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))');
          writeFileSync(join(import.meta.dirname,'..','docs',name+'.png'),(await w.webContents.capturePage()).toPNG());
        };
        assert.deepEqual(side.getSize(),window.getSize(),'功能窗初始尺寸应与人物窗一致');
        assert.equal(side.webContents.getURL(),'pixel://journal/index.html?tools');
        assert(!side.isMaximizable()&&!side.isMinimizable());
        await run(side,async({el,wait})=>{
          const lock=el('#panelLock');
          if(!lock||lock.hidden||lock.ariaPressed!=='true')throw Error('功能窗应默认上锁');
          if(el('#bar button:not(#panelLock)')||navigator.windowControlsOverlay.visible)throw Error('功能窗只应显示锁按钮');
          if(innerWidth-lock.getBoundingClientRect().right>16||getComputedStyle(lock).appRegion!=='no-drag')throw Error('锁按钮应在右上角且可点击');
          await wait(()=>getComputedStyle(el('#tools')).zoom==='1.1','功能窗未继承人物窗缩放');
          window.dispatchEvent(new KeyboardEvent('keydown',{key:'-',ctrlKey:true}));
        });
        await run(window,async({el,wait})=>{
          await wait(()=>el('#zoom [data-zoom="0"]').textContent==='100%','功能窗快捷键未同步到人物窗');
        });
        await run(side,async({el,wait})=>{
          await wait(()=>getComputedStyle(el('#tools')).zoom==='1','还原缩放未同步');
        });
        if(phase==='create')await run(window,checkCharacter);
        else await run(side,checkAppearance);
        if(phase==='create' && process.env.PIXEL_CAPTURE==='1'){
          const png=await page.executeJavaScript('('+wardrobeSheet+')()');
          writeFileSync(join(import.meta.dirname,'..','docs','wardrobe-sheet.png'),Buffer.from(png,'base64'));
        }
        const area=screen.getDisplayMatching(original).workArea;
        if(original.x+original.width+side.getSize()[0]+10<=area.x+area.width){
          assert(side.getBounds().x>=original.x+original.width,'功能窗口应在人物右侧');
        }
        await run(side,role);
        await run(window,async({el,wait})=>{
          await wait(()=>el('#name').textContent==='旅人','名片没有同步到人物窗');
          if(el('#direction').textContent!=='右侧'||el('#modal').open)throw Error('人物展示被更改');
        });
        if(phase==='create'){
          await run(side,async({el,click,wait})=>{
            await click('#profileToggle');
            await wait(()=>el('#toast').hidden,'名片保存提示未消失');
          });
          await capture(side,'wardrobe');
          await run(side,async({el,click})=>{
            await click('#profileToggle');
            await click('[data-act=fit]');
            const previous=window.confirm;
            let warned=false;
            window.confirm=message=>{warned=message.includes('王冠');return false};
            try {
              await click('[data-key=crown]');
              el('#slotSelect').value='outer';
              el('#slotSelect').dispatchEvent(new Event('change'));
              await click('[data-key=hoodie]');
              await click('[data-act=way][data-key="1"]');
              if(!warned||!el('.chosen[data-act=way][data-key="0"]'))throw Error('取消冲突没有保持穿法');
              await click('[data-act=cancelFit]');
              await click('[data-act=fit]');
            } finally { window.confirm=previous; }
            for(const [k,id] of [['shoes','sneakers'],['inner','shirt'],['outer','jacket']]){
              el('#slotSelect').value=k;
              el('#slotSelect').dispatchEvent(new Event('change'));
              await click('[data-act=wear][data-key='+id+']');
            }
          });
          await run(window,async({el,click,wait})=>{
            await wait(()=>!el('#trying').hidden,'未显示试穿');
            await click('[data-act=prev]');
            await click('[data-act=prev]');
            if(el('#direction').textContent!=='正面')throw Error('试穿时无法转身');
          });
          await capture(window,'trying');
          await capture(side,'fitting');
          await run(side,async({el,click})=>{
            await click('[data-act=way][data-key="1"]');
            if(!el('.chosen[data-act=way][data-key="1"]'))throw Error('切换穿法无效');
          });
          const hidden=once(side,'hide');
          side.close();
          await hidden;
          await run(window,async({el,wait})=>await wait(()=>el('#trying').hidden,'收起后预览残留'));
          await choose('role');
          await run(side,async({el,click})=>{
            await click('[data-act=fit]');
            if(!el('.chosen[data-act=way][data-key="1"]'))throw Error('收起后穿法草稿丢失');
          });
          await choose('log');
          await run(window,async({el,wait})=>await wait(()=>el('#trying').hidden,'切换后预览残留'));
          await choose('role');
          await run(side,async({el,click,wait})=>{
            await click('#gear [data-key=outer]');
            await click('[data-key=trench]');
            await wait(()=>!el('#modal').open,'快捷换装失败');
            await click('[data-act=fit]');
            if(!el('.chosen[data-key=trench]'))throw Error('快捷选择未覆盖旧草稿');
            el('#slotSelect').value='shoes';
            el('#slotSelect').dispatchEvent(new Event('change'));
            if(!el('.chosen[data-key=sneakers]'))throw Error('其他部位草稿丢失');
            await click('[data-act=cancelFit]');
            if(!el('#gear [title=旅行靴]')||!el('#gear [title=风衣]'))throw Error('取消未回到快捷搭配');
            await click('[data-act=fit]');
            await click('[data-key=sneakers]');
            const {rev}=await window.pixelJournal.request();
            await window.pixelJournal.request({type:'equip',slot:'inner',id:'shirt',rev});
            await click('[data-act=saveFit]');
            await wait(()=>el('#toast').textContent.includes('内搭'),'并发冲突未提示');
            await click('[data-act=saveFit]');
            await wait(()=>!el('#modal').open&&el('#gear [title=衬衫]')&&el('#gear [title=运动鞋]'),'整套保存失败');
          });
        }
        assert.equal(await choose('log'),side);
        await run(side,async({el,wait})=>{
          await wait(()=>document.activeElement===el('#message'),'日志未聚焦');
          el('#message').value='未提交的草稿';
        });
        await run(window,async({el,click,wait})=>{
          await click('[data-zoom="-10"]');
          await wait(()=>el('#zoom [data-zoom="0"]').textContent==='90%','缩小无效');
        });
        await run(side,async({el,wait})=>{
          await wait(()=>getComputedStyle(el('#tools')).zoom==='0.9','功能窗没有同步缩小');
        });
        await run(window,async({el,click,wait})=>{
          await click('[data-panel=log]');
          await wait(()=>!el('nav [aria-pressed=true]'),'再点日志应关闭功能窗');
          await click('[data-zoom="0"]');
        });
        assert(!side.isVisible()&&window.isVisible());
        assert.equal(await choose('role'),side);
        assert.equal(await choose('log'),side);
        await run(side,async({el,wait})=>{
          await wait(()=>getComputedStyle(el('#tools')).zoom==='1','重新打开时未同步缩放');
        });
        await run(side,log);
        await run(side,async({el,click,wait})=>{
          await click('#history');
          await wait(()=>el('#modal').open&&el('#body').textContent.includes('花了35元买咖啡'),'历史记录打不开');
          await click('#modal [data-act=close]');
        });
        assert.deepEqual(calls,[]);
        if(phase==='resume'){
          await choose('settings');
          await run(side,configure);
          await choose('role');
          await run(side,preparePhoto);
          assert.deepEqual(calls,[],'确认之前不得发送照片');
          await run(side,confirmPhoto);
          // From the side the arm and backpack strap can cover the open jacket.
          await run(window,async({el,click,wait})=>{
            await wait(()=>el('#trying').hidden,'应用照片后预览未结束');
            await click('[data-act=prev]');
            await click('[data-act=prev]');
            await wait(()=>el('#direction').textContent==='正面','检查夹克前未能转到正面');
          });
          await run(side,async({el,click,wait})=>{
            await click('[data-act=library]');
            await click('#newMaterial');
            el('#template').value='jacket';
            el('#materialName').value='紫色夹克';
            el('#prompt').value='紫色星星';
            await click('#render');
            await wait(()=>el('#sample'),'未能生成五视图夹克');
            await click('#right');
            await click('#pose');
            await click('#star');
            await wait(()=>el('#star').textContent==='取消收藏','收藏失败');
            await click('#add');
            await wait(()=>!el('#modal').open,'未加入衣柜');
            if(!el('#gear [title=风衣]'))throw Error('入柜改变了当前穿搭');
            const {state}=await window.pixelJournal.request();
            const jacket=state.items.find(i=>i.name==='紫色夹克');
            await click('#gear [data-key=outer]');
            await click('[data-act=wear][data-key="'+jacket.id+'"]');
            await wait(()=>!el('#modal').open&&el('#gear [title=紫色夹克]'),'未穿上素材夹克');
          });
          await run(window,async({el,wait,actorHasColor})=>{
            await wait(()=>el('#trying').hidden&&actorHasColor(0xdd5588),'人物窗未显示首次穿上的紫色夹克');
          });
          await run(side,async({el,click,wait})=>{
            await click('[data-act=library]');
            await click('#newMaterial');
            el('#template').value='jacket';
            el('#materialName').value='绿色夹克';
            el('#prompt').value='绿色星星';
            await click('#render');
            await wait(()=>el('#sample'),'未能预览第二件夹克');
            await click('#star');
            await wait(()=>el('#star').textContent==='取消收藏','第二件夹克收藏失败');
          });
          await run(window,async({el,wait,actorHasColor})=>{
            await wait(()=>!el('#trying').hidden&&actorHasColor(0x77cc33),'人物窗未显示预览中的绿色夹克');
          });
          await run(side,async({click})=>await click('#modal [data-act=close]'));
          await run(window,async({el,wait,actorHasColor})=>{
            await wait(()=>el('#trying').hidden&&actorHasColor(0xdd5588),'退出收藏预览后未恢复紫色夹克素材');
          });
          await choose('log');
          await run(side,retry);
          assert.deepEqual(calls,[
            {url:'https://vision.invalid/v1/chat/completions',model:'vision'},
            {url:'https://text.invalid/v1/images/edits',model:'drawing'},
            {url:'https://text.invalid/v1/images/generations',model:'drawing'},
            {url:'https://text.invalid/v1/images/generations',model:'drawing'},
            {url:'https://text.invalid/v1/chat/completions',model:'text'}
          ]);
        }
        const hiddenAgain=once(side,'hide');
        side.close();
        await hiddenAgain;
        await run(window,async({el,wait})=>{
          await wait(()=>!el('nav [aria-pressed=true]'),'系统关闭功能窗后应取消高亮');
        });
        window.setSize(380,400);
        await run(window,async({el,wait})=>{
          await wait(()=>innerWidth<=380,'人物窗口不能拖小');
          if(el('#zoom').getBoundingClientRect().right>navigator.windowControlsOverlay.getTitlebarAreaRect().width)throw Error('窄窗口下缩放按钮被挡住');
        });
        await docking(window,side,area);
        window.once('closed',()=>console.log('OK '+phase));
        window.close();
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
  function actorHasColor(rgb){
    const canvas=el('#actor');
    const pixels=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
    for(let i=0;i<pixels.length;i+=4){
      if((pixels[i]<<16|pixels[i+1]<<8|pixels[i+2])===rgb)return true;
    }
    return false;
  }
  await test({el,click,wait,phase,actorHasColor});
}

async function docking(window,side,area){
  const [width]=window.getSize();
  window.setPosition(area.x+area.width-width,area.y);
  const pos=window.getPosition();
  await window.webContents.executeJavaScript("document.querySelector('[data-panel=log]').click()");
  for(let i=0;i<80&&!side.isVisible();i++)await new Promise(resolve=>setTimeout(resolve,50));
  assert(side.isVisible());
  assert.deepEqual(window.getPosition(),pos);
  const box=side.getBounds();
  assert(box.x>=area.x&&box.x+box.width<=area.x+area.width+1);
  assert.deepEqual(side.getSize(),window.getSize(),'重新打开时应采用人物窗的新尺寸');
  if(area.height>=box.height*2+4)assert(box.y>=area.y+box.height,'右侧空间不足时应优先吸附在下方');
  else if(pos[0]-area.x>=box.width+4)assert(box.x+box.width<=pos[0]);

  const toggleLock=async locked=>{
    side.focus();
    await side.webContents.executeJavaScript(`(${inWindow})(async({wait})=>{
      await wait(()=>document.hasFocus()&&innerWidth===${side.getContentSize()[0]},'等待功能窗聚焦并完成布局');
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    })`);
    const point=await side.webContents.executeJavaScript(`(()=>{
      const rect=document.getElementById('panelLock').getBoundingClientRect();
      return {x:Math.round(rect.x+rect.width/2),y:Math.round(rect.y+rect.height/2)};
    })()`);
    side.webContents.sendInputEvent({type:'mouseMove',...point});
    for(const type of ['mouseDown','mouseUp']){
      side.webContents.sendInputEvent({type,...point,button:'left',clickCount:1});
    }
    await side.webContents.executeJavaScript(`(${inWindow})(async({el,wait})=>{
      await wait(()=>el('#panelLock').ariaPressed==='${locked}','未能切换锁状态到 ${locked}');
      if(getComputedStyle(el('#bar')).appRegion!=='${locked?'no-drag':'drag'}')throw Error('标题栏拖动区域未同步');
    })`);
    assert.equal(side.isMovable(),!locked);
    assert.equal(side.isResizable(),!locked);
  };
  assert(!side.isMovable()&&!side.isResizable(),'锁定后不能单独移动或调整大小');
  // Electron's programmatic moves omit the native drag start/end events.
  const drag=(x,y)=>{
    assert(side.isMovable());
    side.emit('will-move');
    side.setPosition(x,y);
    side.emit('moved');
  };
  window.setBounds({x:area.x+10,y:area.y+10,width:360,height:340});
  const aligned=async edge=>{
    for(let i=0;i<60;i++){
      const a=window.getBounds(),b=side.getBounds();
      const dx=edge==='right'?a.width+4:0,dy=edge==='bottom'?a.height+4:0;
      if(Math.abs(b.x-a.x-dx)<=1&&Math.abs(b.y-a.y-dy)<=1&&a.width===b.width&&a.height===b.height)return;
      await new Promise(resolve=>setTimeout(resolve,30));
    }
    assert.fail('未能对齐 '+edge+' '+JSON.stringify([window.getBounds(),side.getBounds()]));
  };
  await aligned('right');
  await window.webContents.executeJavaScript(`(${inWindow})(async({el,wait})=>{
    await wait(()=>innerWidth<=360&&innerHeight<=340,'未到最小尺寸');
    if(el('.hero').scrollHeight>el('.hero').clientHeight)throw Error('最小窗口不应截断人物卡');
  })`);
  window.setSize(380,360);
  await aligned('right');
  if(area.height>=740){
    await toggleLock(false);
    drag(area.x+14,area.y+380);
    await aligned('bottom');
    await toggleLock(true);
    window.setPosition(area.x+22,area.y+2);
    await aligned('bottom');
  }
  const a=window.getBounds();
  await toggleLock(false);
  drag(a.x+a.width+14,a.y+10);
  await aligned('right');
  await toggleLock(true);
  await aligned('right');
  await toggleLock(false);
  const detached=side.getBounds();
  window.setPosition(area.x+30,area.y+15);
  assert.deepEqual(side.getBounds(),detached,'解锁后即使还在边缘也不应跟随');
  drag(a.x+105,a.y+65);
  side.setSize(360,340);
  const free=side.getBounds();
  window.setPosition(area.x+5,area.y+5);
  await window.webContents.executeJavaScript("document.querySelector('[data-panel=settings]').click()");
  await side.webContents.executeJavaScript(`(${inWindow})(async({el,wait})=>{
    await wait(()=>!el('#settings').hidden,'设置未打开');
    if(el('#panelLock').ariaPressed!=='false')throw Error('切换菜单应保留解锁状态');
  })`);
  assert.deepEqual(side.getBounds(),free,'解锁时切换菜单应保留位置和尺寸');
  await toggleLock(true);
  await aligned('right');
  if(area.height>=740){
    await toggleLock(false);
    drag(area.x+12,area.y+360+13);
    await toggleLock(true);
    await aligned('bottom');
    const hidden=once(side,'hide');
    side.close();
    await hidden;
    await window.webContents.executeJavaScript("document.querySelector('[data-panel=role]').click()");
    for(let i=0;i<80&&!side.isVisible();i++)await new Promise(resolve=>setTimeout(resolve,50));
    assert(side.isVisible());
    await aligned('bottom');
  }
}

async function configure({el,click,wait}){
  await click('#online');
  await click('#visionEnabled');
  await click('#imageEnabled');
  el('#imageModel').value='drawing';
  await click('#separate');
  for(const type of ['text','vision']){
    el('#'+type+'Url').value='https://'+type+'.invalid/v1';
    el('#'+type+'Model').value=type;
  }
  await click('[data-act=store]');
  await wait(()=>!el('#modal').open&&el('#mode').textContent==='AI 模式','未能保存模型设置');
}

async function preparePhoto({el,click,wait}){
  await click('[data-act=reference]');
  const data=new DataTransfer();
  const blob=await new Promise(resolve=>el('#actor').toBlob(resolve));
  data.items.add(new File([blob],'pixel.png',{type:'image/png'}));
  el('#referenceFile').files=data.files;
  if(!el('#body').textContent.includes('https://vision.invalid'))throw Error('确认框缺少照片发送目标');
  await click('#modal [data-act=close]');
  await wait(()=>!el('#modal').open,'无法取消照片发送');
}

async function confirmPhoto({el,click,wait}){
  await click('[data-act=reference]');
  const data=new DataTransfer();
  const blob=await new Promise(resolve=>el('#actor').toBlob(resolve));
  data.items.add(new File([blob],'pixel.png',{type:'image/png'}));
  el('#referenceFile').files=data.files;
  const before=await window.pixelJournal.request();
  await click('#sendPhoto');
  await wait(()=>el('#applyPhoto'),'未收到照片识别结果');
  if((await window.pixelJournal.request()).rev!==before.rev)throw Error('识别改写了角色');
  await click('#use-skin');
  el('#method0').value='generate';
  el('#method0').dispatchEvent(new Event('change'));
  const previous=window.confirm;
  window.confirm=message=>message.includes('https://text.invalid/v1')&&message.includes('夹克');
  try {
    await click('#generateList');
    await wait(()=>el('#result0').textContent.includes('可再次确认生成'),'未保留生图失败信息');
  } finally { window.confirm=previous; }
  await click('#applyPhoto');
  await wait(()=>!el('#modal').open||el('#toast').textContent.includes('跳过'),'生图失败后缺少处理提示');
  if(!el('#modal').open||(await window.pixelJournal.request()).rev!==before.rev)throw Error('生图失败后静默丢弃了选中的衣物');
  el('#method0').value='skip';
  await click('#applyPhoto');
  await wait(()=>!el('#modal').open,'照片生成角色失败');
  const {state}=await window.pixelJournal.request();
  if(state.equipped.outer!==before.state.equipped.outer||state.photo!==before.state.photo||
      state.look.skin!==before.state.look.skin||state.look.hairColor!=='#443322')throw Error('未按部位应用');
}

async function retry({el,click,wait}){
  el('#message').value='午睡半小时';
  el('#entry').requestSubmit();
  await wait(()=>el('[data-act=local]'),'缺少离线处理选项');
  if(!el('#recent').textContent.includes('午睡半小时'))throw Error('AI 失败丢失原文');
  await click('[data-act=local]');
  await wait(()=>el('[data-act=confirm]'),'离线分析后缺少确认');
  if(!el('#recent').textContent.includes('30 分钟'))throw Error('离线重试未能解析时间');
}

async function home({phase,el,wait,click}){
  if(typeof window.require!=='undefined'||typeof window.process!=='undefined'||!window.pixelJournal)throw Error('窗口隔离失败');
  if(Object.keys(window.pixelJournal).sort().join(',')!=='open,request')throw Error('页面只应访问存档接口');
  if(performance.getEntriesByType('resource').some(r=>!r.name.startsWith('pixel://journal/')))throw Error('窗口未使用应用内资源');
  if(phase==='create'){
    await wait(()=>!el('#welcome').hidden,'缺少首次选择');
    await click('#createSave');
  }
  await wait(()=>!el('#windows').hidden,'人物未显示');
  if(document.querySelector('body > canvas')||el('#tools').getClientRects().length||el('#modal').open)throw Error('人物窗应只显示人物和侧栏');
  if(!navigator.windowControlsOverlay.visible)throw Error('未启用系统窗口按钮');
  const width=el('#actor').getBoundingClientRect().width;
  await click('[data-zoom="-10"]');
  if(el('#actor').getBoundingClientRect().width>=width)throw Error('缩小无效');
  window.dispatchEvent(new KeyboardEvent('keydown',{key:'0',ctrlKey:true}));
  if(el('#actor').getBoundingClientRect().width!==width)throw Error('缩放未复原');
  await click('[data-zoom="10"]');
  if(el('#actor').getBoundingClientRect().width<=width)throw Error('放大无效');
  await click('[data-act=next]');
}

async function role({phase,el,wait,click}){
  if(!el('#windows').hidden)throw Error('功能窗不应重复显示人物');
  if(phase==='create'){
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
  await click('#profileToggle');
  await wait(()=>el('#money'),'个人名片未打开');
  await click('#profile [data-act=profile]');
  await click('#profileToggle');
  if(phase==='create'){
    await click('#gear [data-key="hat"]');
    await click('[data-act=wear][data-key=cap]');
    await wait(()=>!el('#modal').open&&el('#gear [title=棒球帽]'),'装备后角色未刷新');
    await click('#gear [title=棒球帽]');
    if(!el('[data-key=cap].chosen'))throw Error('装备库未同步已穿戴的物品');
    await click('#modal [data-act=close]');
    el('#nickname').value='旅人';
    el('#money').value='500';
    await click('[data-act=saveProfile]');
    await wait(()=>el('#balance').textContent.includes('500.00'),'余额设置失败');
  }else if(!el('#gear [title=棒球帽]'))throw Error('重启后未恢复装备');
}

async function log({el,phase,click,wait}){
  if(el('#message').value!=='未提交的草稿')throw Error('日志草稿丢失');
  if(phase==='create'){
    el('#message').value='花了35元买咖啡，看了两小时工作资料';
    el('#entry').requestSubmit();
    await wait(()=>el('[data-act=confirm]'),'缺少消费确认');
    const confirm=el('[data-act=confirm]').getBoundingClientRect();
    if(confirm.bottom>el('#recent').getBoundingClientRect().bottom+1||el('#entry').getBoundingClientRect().bottom>innerHeight)throw Error('确认区或输入框被截断');
    if(!el('#balance').textContent.includes('500.00'))throw Error('提前扣款');
    const time='#recent input[id^=maint]';
    await click(time);
    window.dispatchEvent(new Event('focus'));
    await new Promise(resolve=>setTimeout(resolve,250));
    if(el(time).checked)throw Error('重新获得焦点时误选了已取消的时间扣除');
    await click('[data-act=confirm]');
  }
  await wait(()=>el('#balance').textContent.includes('465.00')&&!el('#recent .prompt'),'核对余额失败');
  if(!el('#available').textContent.startsWith('4 小时'))throw Error('误扣空闲时间');
  if(el('#mode').textContent!=='离线模式')throw Error('默认设置错误');
}
