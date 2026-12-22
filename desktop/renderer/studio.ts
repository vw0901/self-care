import type {Controls,Preview,State} from './main.js'
import {slots,features,presets,resolveOutfit} from './catalog.js'
import {sprite} from './art.js'

type Slot = keyof typeof slots
type Feature = keyof typeof features
type Suggestion = {slot:Slot,base:string,color:string,reason:string}
export type Candidate = {look:Partial<State['look']>,clothing:Suggestion[],unmatched:number}
export type Material = {id:string,target:string,base:string,name:string,favorite:boolean,tiles:string[]}

function sample() {
  const c=document.createElement('canvas')
  c.width=c.height=128
  const pen=c.getContext('2d')!
  pen.fillStyle='#4bab85'
  pen.fillRect(16,16,96,96)
  return c.toDataURL('image/jpeg')
}

function sheet(m:Material) {
  const c=document.createElement('canvas')
  c.width=48
  c.height=32
  const ctx=c.getContext('2d')!
  m.tiles.forEach((tile,i)=>{
    for(let n=0;n<256;n++) {
      const color=tile.slice(n*6,n*6+6)
      if(color.startsWith('.')) continue
      ctx.fillStyle='#'+color
      ctx.fillRect(i%3*16+n%16,Math.floor(i/3)*16+(n>>4),1,1)
    }
  })
  return c.toDataURL()
}

export function studio(ui:Controls) {
  const {state,show,finish,esc,choose,field,toggle,val,checked,input,labels,sendPreview,request,run,inventory,notify}=ui
  const button=(id:string,label:string,primary=false)=>
    '<button id="'+id+'" class="'+(primary?'primary':'plain')+'">'+label+'</button>'
  const on=(id:string,fn:()=>Promise<void>|void)=>{
    input(id).onclick=()=>run(async()=>{await fn()})
  }
  const upload='<label>参考图<input type="file" id="referenceFile" accept="image/png,image/jpeg,image/webp"></label>'
  const targetName=(key:string)=>key.startsWith('look.') ? labels[key.slice(5) as Feature] : slots[key as Slot]
  const baseItem=(base:string)=>presets.find(p=>p.id===base)!
  const imageHost=()=>state().settings.imageSeparate ? state().settings.imageUrl : state().settings.url

  async function list() {
    sendPreview(null)
    const {materials=[]}=await request('materialList')
    show('素材库',button('newMaterial','＋ 生成素材',true)+
      '<small>收藏的素材排在前面。加入衣柜后，可在试衣间搭配。</small>'+
      (materials.map((m,i)=>button('asset'+i,(m.favorite?'★ ':'')+targetName(m.target)+' · '+esc(m.name))).join('') ||
      '<p>还没有素材。关闭生图时仍可在装备库自定义衣物。</p>'))
    on('newMaterial',()=>generate())
    materials.forEach((m,i)=>on('asset'+i,async()=>{
      const {material}=await request('materialGet',{id:m.id})
      detail(material!)
    }))
  }

  function links(m:Material) {
    const items=state().items.filter(i=>i.material===m.id)
    const worn=items.some(i=>state().equipped[i.slot as Slot]===i.id) || Object.values(state().parts??{}).includes(m.id)
    const trial=items.some(i=>ui.trial()?.equipped[i.slot as Slot]===i.id)
    return {items,message:'关联衣柜单品「'+(items.map(i=>i.name).join('、')||'无')+'」 · '+
      (worn?'当前已应用':'当前未应用')+' · '+(trial?'试穿中':'草稿未使用')}
  }

  function detail(m:Material,original?:Material) {
    const {items,message}=links(m)
    const feature=m.target.startsWith('look.')
    const key=m.target.slice(5) as Feature
    const view:Preview={look:{...state().look},equipped:{...state().equipped},wear:{...state().wear},parts:{...state().parts}}
    if(feature) {
      view.look![key]=m.base
      view.parts![key]=m.id
    } else {
      const item={...baseItem(m.base),name:m.name,material:m.id,id:m.id}
      view.items=[item]
      view.equipped[m.target as Slot]=item.id
    }
    ui.textures.set(m.id,m.tiles)
    sendPreview(view)
    const apply=feature?'应用部件':items.length?'已在衣柜':'加入衣柜'
    show(targetName(m.target)+' · '+m.name,
      '<div class="makeover"><canvas class="avatar" id="sample" width="56" height="58"></canvas><div class="stack">'+
      '<div class="row">'+button('left','◀')+button('right','▶')+'</div>'+button('pose','站姿 / 坐姿')+'</div></div>'+
      '<small>'+esc(message)+'</small><div class="row">'+button('star',m.favorite?'取消收藏':'收藏')+button('add',apply,true)+'</div>'+
      (original?'<small>已另存为新素材，原版不变。</small>'+button('replace','用新版替换「'+esc(original.name)+'」'):'')+
      '<div class="row">'+button('again','修改 / 重新生成')+button('delete','删除')+'</div>'+button('all','返回素材库'))
    let angle=0, hp=state().hp
    const draw=()=>sprite(input('sample'),angle,8,{...state(),...view,hp,textures:ui.textures},
      resolveOutfit(view.equipped,inventory().concat(view.items??[]),view.wear))
    draw()
    on('left',()=>{angle=(angle+315)%360; draw()})
    on('right',()=>{angle=(angle+45)%360; draw()})
    on('pose',()=>{hp=hp<40?70:30; draw()})
    on('star',async()=>detail((await request('materialFavorite',{id:m.id})).material!,original))
    on('again',()=>generate(m))
    input('add').disabled=!!items.length
    on('add',async()=>{
      await request(feature?'materialApply':'materialAdd',{id:m.id})
      finish(feature?'已应用部件':'已加入衣柜，当前穿搭不变')
    })
    on('all',list)
    if(original) on('replace',async()=>{
      if(!confirm('替换「'+original.name+'」？'+links(original).message+'。新版会合并到原条目，所有引用同步更新。')) return
      detail((await request('materialReplace',{id:original.id,source:m.id,confirm:true})).material!)
    })
    on('delete',async()=>{
      if(!confirm('删除「'+m.name+'」？'+message+'。关联单品会移除，已穿戴的会卸下。')) return
      await request('materialDelete',{id:m.id,confirm:true})
      items.forEach(i=>ui.remove(i.id))
      await list()
    })
  }

  function generate(original?:Material) {
    if(!state().settings.imageEnabled) throw Error('请在设置中启用图片生成与编辑')
    const targets=[...Object.keys(slots),...Object.keys(features).map(k=>'look.'+k)]
    show(original?'修改素材':'生成素材',choose('部位','target',original?.target??'outer',targets.map(k=>[k,targetName(k)]))+
      '<div id="templates"></div>'+field('素材名称','materialName',original?.name??'','text','maxlength="20"')+
      (original?'<small>使用原素材的五视图修改，默认另存。</small>':upload)+
      '<label>描述或修改要求<textarea id="prompt" maxlength="600" placeholder="例如绿色短夹克，左胸有星星刺绣"></textarea></label>'+
      '<small>生成服务 '+esc(imageHost())+' · 每次生成可能收费</small>'+button('render','确认生成并另存',true)+button('all','返回素材库'))
    const templates=()=>{
      const target=val('target')
      const options=target.startsWith('look.') ? Object.entries(features[target.slice(5) as Feature]) :
        presets.filter(i=>i.slot===target).map(i=>[i.id,i.name])
      input('templates').innerHTML=choose('适配款式','template',original?.base??'',options)
      input('template').disabled=!!original
    }
    input('target').disabled=!!original
    input('target').onchange=templates
    templates()
    on('all',list)
    on('render',async()=>{
      const file=input('referenceFile')?.files?.[0]
      const reference=original?sheet(original):file?await ui.compress(file):undefined
      if(reference && !confirm('将参考图发送到 '+imageHost()+' 进行编辑，继续？')) return
      const result=await request('generate',{target:val('target'),base:val('template'),name:val('materialName'),
        reference,prompt:val('prompt'),confirm:true,destination:imageHost()})
      if(result.material) detail(result.material,original)
      else {
        show('素材未通过检查','<p>'+esc(result.notice)+'</p><img style="max-width:100%" alt="未入库的原图" src="data:image/png;base64,'+
          result.rejected+'">'+button('again','重新编辑'))
        on('again',()=>generate(original))
      }
    })
  }

  function reference() {
    const cfg=state().settings
    show('照片识别',upload+'<small>仅将压缩后的照片发送到 '+esc(cfg.separate?cfg.visionUrl:cfg.url)+
      ' 识别可见特征。不会更改名片或自动生图。</small>'+button('sendPhoto','确认发送并识别',true))
    on('sendPhoto',async()=>{
      const file=input('referenceFile').files?.[0]
      if(!file) throw Error('请选择参考照片')
      const photo=await ui.compress(file)
      const {candidate}=await request('photo',{photo,confirm:true})
      review(candidate!,photo)
    })
  }

  function review(candidate:Candidate,photo:string) {
    type Key=keyof State['look']
    const fields=Object.keys(candidate.look) as Key[]
    const display=(k:Key,v:string)=>k==='skin'||k==='hairColor'?v:(features[k] as Record<string,string>)[v]
    const rows=candidate.clothing.map(c=>{
      const exact=inventory().find(i=>i.base===c.base && i.color.toLowerCase()===c.color.toLowerCase())
      return {c,match:exact??baseItem(c.base),mode:exact?'match':'template',error:'',material:undefined as Material|undefined}
    })
    const enabled=state().settings.imageEnabled
    const name=(id:string|null)=>inventory().find(i=>i.id===id)?.name||'空位'
    show('选择要应用的部位','<small>当前 → 建议 · 取消勾选即可保留原样</small>'+
      (candidate.unmatched?'<small>'+candidate.unmatched+' 件未匹配到模板，保留原穿搭。</small>':'')+
      fields.map(k=>toggle(labels[k]+' · '+esc(display(k,state().look[k]))+' → '+esc(display(k,candidate.look[k]!)),'use-'+k,true)).join('')+
      rows.map(({c,match,mode},i)=>'<div class="rule stack">'+toggle(slots[c.slot]+' · '+esc(name(state().equipped[c.slot]))+
        ' → '+baseItem(c.base).name+' '+esc(c.color),'include'+i,true)+'<small>'+esc(c.reason)+'</small>'+
        choose('处理方式','method'+i,mode,[
          ['match','匹配已有装备 · '+match.name],['template','使用模板'],
          ...(enabled?[['generate','AI 生成新素材']]:[]),['skip','跳过']])+
        '<small id="result'+i+'"></small></div>').join('')+
      (enabled && rows.length?button('generateList','确认生成所选素材'):'')+
      button('applyPhoto','应用所选部位',true))
    function selected() {
      const look:Candidate['look']={}
      for(const k of fields) if(checked('use-'+k)) look[k]=candidate.look[k]
      const clothing:(Suggestion & {id?:string})[]=[]
      const view:Preview={equipped:{...state().equipped},wear:{...state().wear},look:{...state().look,...look},parts:{...state().parts},items:[]}
      for(const k of Object.keys(look)) delete view.parts![k]
      rows.forEach(({c,match,material,error},i)=>{
        input('result'+i).textContent=''
        if(!checked('include'+i)) return
        const mode=val('method'+i)
        if(mode==='skip') return
        if(mode==='generate' && !material) {
          input('result'+i).textContent=error || '等待确认生成'
          return
        }
        input('result'+i).textContent=mode==='generate'?'已另存到素材库，确认应用后加入衣柜':''
        const item=mode==='match'?match:undefined
        const id=item?.id??'preview-'+i
        if(!item) view.items!.push({...baseItem(c.base),color:c.color,id,material:mode==='generate'?material?.id:undefined})
        view.equipped[c.slot]=id
        clothing.push({...c,id:item?.id,...(mode==='generate'?{material:material?.id}:{})})
      })
      sendPreview(view)
      return {look,clothing}
    }
    input('body').querySelectorAll('input,select').forEach(node=>node.addEventListener('change',selected))
    selected()
    const pending=()=>rows.filter((row,i)=>checked('include'+i) && val('method'+i)==='generate' && !row.material)
    if(enabled && rows.length) on('generateList',async()=>{
      const todo=pending()
      if(!todo.length) throw Error('请选择需要生成或重试的衣物')
      const destination=imageHost()
      if(!confirm('将参考照片发送给 '+destination+'，分别生成 '+todo.map(r=>baseItem(r.c.base).name).join('、')+'，可能收费。确认？')) return
      for(const row of todo) {
        const {c}=row
        try {
          const result=await request('generate',{target:c.slot,base:c.base,name:baseItem(c.base).name,reference:photo,
            prompt:c.reason+' '+c.color,confirm:true,destination})
          if(!result.material) throw Error(result.notice)
          row.material=result.material
        } catch(error) {
          row.error=(error as Error).message+'。可再次确认生成、改用装备或模板、跳过。'
        }
        selected()
      }
      notify('已完成本次处理，请核对各部位')
    })
    on('applyPhoto',async()=>{
      const missing=pending()
      if(missing.length) throw Error(missing.map(r=>baseItem(r.c.base).name).join('、')+'尚未生成，请先生成、改用其他方式或跳过')
      const payload=selected()
      if(!payload.clothing.length && !Object.keys(payload.look).length) throw Error('请先选择部位')
      await request('applyPhoto',payload)
      ui.forgetSlots(payload.clothing.map(c=>c.slot))
      finish('已更新勾选的部位，名片不变')
    })
  }
  return {list,reference,sample}
}
