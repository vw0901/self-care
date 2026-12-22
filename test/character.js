// Render a compact visual index from the same catalog and drawing code as the app.
export async function wardrobeSheet() {
  const {sprite}=await import('/art.js')
  const {presets,slots,ways,defaultLook}=await import('/catalog.js')
  const sheet=document.createElement('canvas')
  sheet.width=84+12*84
  sheet.height=14*111+8
  const ctx=sheet.getContext('2d')
  ctx.fillStyle='#ffedc0'
  ctx.fillRect(0,0,sheet.width,sheet.height)
  ctx.imageSmoothingEnabled=false
  ctx.textAlign='center'
  const canvas=document.createElement('canvas')
  canvas.width=56
  canvas.height=58
  const rows=Object.entries(slots).map(([slot,label])=>[label,presets.filter(i=>i.slot===slot)])
  rows.push(['切换穿法',[...ways.keys()].map(id=>presets.find(i=>i.id===id))])
  rows.forEach(([label,items],r)=>{
    const top=r*111+8
    ctx.font='bold 15px "Microsoft YaHei"'
    ctx.fillStyle='#285c58'
    ctx.fillText(label,40,top+50)
    ctx.font='13px "Microsoft YaHei"'
    items.forEach((item,i)=>{
      const way=label==='切换穿法'?1:0
      const gear={[item.slot]:{...item,way}}
      if(item.slot==='outer') gear.inner=presets.find(i=>i.id==='shirt')
      sprite(canvas,item.slot==='back'?135:0,8,{hp:70,mp:60,look:defaultLook},gear)
      const x=84+i*84
      ctx.drawImage(canvas,0,0,56,58,x,top,80,83)
      ctx.fillText(way?ways.get(item.id)[1]:item.name,x+40,top+100)
    })
  })
  return sheet.toDataURL().split(',')[1]
}

// Runs inside the real character window, using the same compiled modules as the app.
export async function checkCharacter({el, click}) {
  const {sprite, poseFor} = await import('/art.js')
  const {presets,looks,features,defaultLook,defaultEquipment,resolveOutfit} = await import('/catalog.js')
  const item = id => presets.find(p => p.id === id)
  const outfit = resolveOutfit({...defaultEquipment,hand:'book'},presets)
  const look = defaultLook
  const portrait = document.createElement('canvas')
  portrait.width = 56
  portrait.height = 58
  const wide = document.createElement('canvas')
  wide.width = 72
  wide.height = 58
  const pixels = (canvas, offset=0) =>
    canvas.getContext('2d').getImageData(offset, 0, 56, 58).data
  const same = (a,b) => a.every((v,i) => v === b[i])
  const draw = (degrees, hp, gear=outfit, parts={}, mp=55, frame=8, style=look) => {
    sprite(portrait, degrees, frame, {hp,mp,look:style}, gear, parts)
    return pixels(portrait)
  }

  const alternative = resolveOutfit({...defaultEquipment,hat:'cap',eyes:'shades',outer:null,inner:'sweater',back:'pack',hand:'wand',shoes:'sneakers'},presets)
  const margin = draw(180,39,{})
  const withoutBook = {...outfit}
  withoutBook.hand = null
  for (const hp of [40,39]) {
    for (let degrees=0; degrees<360; degrees+=45) {
      const pose = poseFor(degrees,8,hp,55)
      if (pose.seated !== (hp<40) || Math.max(...pose.limbs.map(l=>l.sole))!==49)
        throw Error('坐姿阈值或落脚点错误')
      const rendered = draw(degrees,hp)
      sprite(wide,degrees,8,{hp,mp:55,look},outfit)
      if (!same(rendered,pixels(wide,8))) throw Error('宽画布与头像画布的人物位置不一致')
      if (degrees===0 || degrees===180) {
        const empty = draw(degrees,hp,withoutBook)
        const changedAt = rendered.findIndex((v,i)=>v!==empty[i])
        const handX = Math.floor(changedAt/4)%56
        if (changedAt===-1 || (handX<28)!==(degrees===0)) throw Error('转身后手持物换手')
      }
      const changed = draw(degrees,hp,alternative)
      if (same(rendered,changed)) throw Error('换装后人物未更新')
      const long = draw(degrees,hp,alternative,{},35,0,{...look,rear:'long',beard:'chin'})
      const crown = draw(degrees,hp,{hat:item('crown'),eyes:item('glasses')},{},55,8,{...look,texture:'curly'})
      for (const data of [rendered,changed,long,crown]) {
        for (const y of [0,57]) {
          const start = y*56*4
          if (!same(data.subarray(start,start+56*4),margin.subarray(start,start+56*4)))
            throw Error('人物超出画布边界')
        }
      }
    }
  }

  // No two options in a category should produce identical pixels in every view.
  for (const [key, options] of Object.entries(features)) {
    const seen = new Map()
    for (const value of Object.keys(options)) {
      const style = {...look,[key]:value}
      const images = [0,45,90,180].map(degrees => {
        draw(degrees,70,{}, {},55,8,style)
        return portrait.toDataURL()
      }).join()
      if (seen.has(images)) throw Error(key+' 造型重复 '+value+' / '+seen.get(images))
      seen.set(images,value)
    }
  }
  for (const {name,look:style} of looks) {
    const render = (frame,mp,gear=outfit) => draw(0,70,gear,{},mp,frame,style)
    const still = render(2,55)
    for (const other of [render(3,55),render(2,39),render(2,65),render(2,55,{...outfit,eyes:item('glasses')}),
        draw(0,70,outfit,{},55,2,{...style,fringe:style.fringe==='none'?'sweep':'none'})]) {
      if (same(still,other)) throw Error(name+' 缺少表情、眨眼或换装反馈')
    }
    for (const hp of [39,40]) for(let angle=0;angle<360;angle+=45) {
      draw(angle,hp,alternative,{},55,8,style)
    }
  }
  const {ways} = await import('/catalog.js')
  const {icon} = await import('/icons.js')
  const silhouettes = new Set()
  for (const item of presets) {
    if (!/<(path|rect) /.test(icon(item.id))) throw Error(item.name+' 缺图标')
    for (const way of ways.has(item.id) ? [0,1] : [0]) {
      let visible = false, signature = ''
      for (const hp of [70,39]) for(let angle=0;angle<360;angle+=45) {
        const blank = draw(angle,hp,{})
        const pixels = draw(angle,hp,{[item.slot]:{...item,way,color:'#0099ff'}})
        if (!same(blank,pixels)) visible = true
        for(let i=0;i<pixels.length;i+=4) {
          const x=(i/4)%56,y=Math.floor(i/224)
          if ((!x || !y || x===55 || y===57) && !same(blank.subarray(i,i+4),pixels.subarray(i,i+4)))
            throw Error(item.name+' 超出画布 '+angle)
        }
        signature += portrait.toDataURL()
      }
      if (!visible || silhouettes.has(signature)) throw Error(item.name+' 缺图或只有换色 '+way)
      silhouettes.add(signature)
    }
  }
  const standing = draw(0,70)
  // Frames 2 and 3 share a breathing offset, only frame 3 blinks.
  if (same(draw(0,70,outfit,{},55,2),draw(0,70,outfit,{},55,3))) throw Error('眨眼未生效')
  if (same(standing,draw(0,70,outfit,{},55,0))) throw Error('呼吸未生效')
  for (const mp of [39,65]) {
    if (same(standing,draw(0,70,outfit,{},mp))) throw Error('心情未改变表情')
  }
  // Synthetic part masks use the built-in rendering path, without a model or network.
  const fringe = {front:[-5,4,['lllllmmmmm','lllmmmmmmm','mmmmmmmhhm','mmhmhhhh..']]}
  const jacket = {front:[-4,3,['aakw.wka','aaww.waa','gggggggg']]}
  for (const part of [{fringe},{jacket}]) {
    if (same(standing,draw(0,70,outfit,part))) throw Error('模拟部件未应用')
  }
  if (!same(standing,draw(0,70))) throw Error('部件预览污染下一帧')
  const textures = new Map([['ink',Array(5).fill('0088ee'.repeat(256))]])
  for (const hp of [39,70]) for(let angle=0;angle<360;angle+=45) {
    const gear={inner:item('shirt'),outer:item('jacket')}
    const base=draw(angle,hp,gear)
    sprite(portrait,angle,8,{hp,mp:55,look,textures},{...gear,outer:{...gear.outer,material:'ink'}})
    if(same(base,pixels(portrait)))throw Error('夹克素材缺少视角 '+angle)
    sprite(portrait,angle,8,{hp,mp:55,look,textures,parts:{fringe:'ink'}},gear)
    if(same(base,pixels(portrait))!==poseFor(angle,8,hp,55).back)throw Error('刘海遮挡异常 '+angle)
  }
  if (same(standing,draw(0,70,outfit,{scarf:false}))) throw Error('围巾层无法单独隐藏')

  for (const percent of [80,100,150]) {
    await click('[data-zoom="0"]')
    for (let i=0;i<Math.abs(percent-100)/10;i++) await click(percent<100?'[data-zoom="-10"]':'[data-zoom="10"]')
    const box = el('#actor').getBoundingClientRect()
    if (box.left<0 || box.right>innerWidth+1 || box.bottom>innerHeight+1)
      throw Error('缩放后人物画布被裁切 '+percent)
  }
  await click('[data-zoom="0"]')
}

export async function checkAppearance({el,click,wait}) {
  await click('#profileToggle')
  await wait(()=>el('#portrait'),'默认名片缺少像素头像')
  const original = el('#portrait').toDataURL()
  await click('#profileToggle')
  await click('[data-act=look]')
  await wait(()=>el('#avatar'),'未打开外观预览')
  if (el('#avatar').toDataURL()!==original) throw Error('外观预览和名片造型不一致')
  const choose = (id,value,event='input') => {
    el('#'+id).value = value
    el('#'+id).dispatchEvent(new Event(event,{bubbles:true}))
  }
  if (innerHeight>=420 && el('#saveLook').getBoundingClientRect().bottom>innerHeight)
    throw Error('默认小窗应能直接保存外观')
  if (el('#preset').options.length!==13) throw Error('整套预设不全')
  choose('preset','breeze','change')
  const preset = el('#avatar').toDataURL()
  if (preset===original || el('#rear').value!=='pony') throw Error('预设未更新')
  choose('fringe','none')
  if (el('#avatar').toDataURL()===preset || el('#rear').value!=='pony') throw Error('局部换发未保留后发')
  await click('[data-tab=face]')
  if (el('#eyes').value!=='almond') throw Error('局部换发改变眼型')
  await click('#turnRight')
  if (el('#angle').textContent!=='右侧') throw Error('无法单独旋转预览')
  await click('#modal [data-act=close]')
  await wait(()=>!el('#modal').open,'无法取消外观调整')
  await click('[data-act=look]')
  if (el('#avatar').toDataURL()!==original) throw Error('取消后预览污染外观')
  choose('preset','breeze','change')
  choose('fringe','none')
  await click('[data-tab=detail]')
  choose('detail','freckles')
  await click('#saveLook')
  await wait(()=>!el('#modal').open,'未保存外观')
  const {state} = await window.pixelJournal.request()
  if (state.look.fringe!=='none' || state.look.rear!=='pony' || state.look.detail!=='freckles' ||
      state.equipped.hat!=='cap') throw Error('保存后部件或装备有误')
}
