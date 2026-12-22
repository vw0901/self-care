import {studio, type Candidate, type Material} from './studio.js'
import {sprite} from './art.js'
import {icon} from './icons.js'
import {slots, presets, features, looks, defaultLook, defaultEquipment, resolveOutfit, ways, collision} from './catalog.js'

export type Item = {material?:string, id: string, base: string, name: string, slot: string, color: string, info: string}
type Look = typeof defaultLook
type Slot = keyof typeof slots
const slotKeys = Object.keys(slots) as Slot[]
type Fact = {id: string, summary: string, match: string, state: string}
type Log = {
  id: string
  text: string
  source: string
  at: number
  events: Fact[]
  hp: number
  mp: number
  money: number
  minutes: number
  paid: number
  spent: number
  ticket: string
}
type Config = {visionEnabled:boolean, imageEnabled:boolean, imageSeparate:boolean, imageUrl:string, imageModel:string, url: string, model: string, online: boolean, separate: boolean, visionUrl: string, visionModel: string}
export type State = {
  parts?: Record<string,string>
  hp: number
  mp: number
  name: string
  gender: string
  photo: string
  method: string
  look: Look
  items: Item[]
  equipped: Record<Slot, string | null>
  wear?: Record<string,number>
  logs: Log[]
  settings: Config
  money: number
  daily: number
  left: number
  date: string
}
type Chat = {hp?: number, mp?: number, reply: string, events?: string[]}
type ResponseData = {
  state: State
  rev: number
  hasKey: boolean
  hasVisionKey: boolean
  hasImageKey: boolean
  material?: Material
  materials?: Material[]
  rejected?: string
  candidate?: Candidate
  status?: number
  error?: string
  notice?: string
  chat?: Chat
}
type StartMode = 'resume' | 'new' | 'import'

declare global {
  interface Window {
    pixelJournal: {
      open(mode: StartMode): Promise<{ready: boolean, error?: string}>
      request(action?: object): Promise<ResponseData>
    }
  }
}

const desktop = window.pixelJournal
const isPanel = location.search === '?tools'
const directions = ['正面', '右前', '右侧', '右后', '背面', '左后', '左侧', '左前']

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const input = (id: string) => $<HTMLInputElement>(id)
const val = (id: string) => input(id).value.trim()
const checked = (id: string) => input(id).checked
const esc = (s: unknown) => String(s ?? '')
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;')
  .replaceAll("'", '&#39;')
const signed = (n: number) => n > 0 ? '+' + n : String(n)
const clock = (n: number) => Math.floor(n / 60) + ' 小时 ' + n % 60 + ' 分'
const cash = (n: number) => (n / 100).toFixed(2)
const button = (act: string, label: string, key = '', cls = 'plain') =>
  `<button type="button" data-act="${act}" data-key="${esc(key)}" class="${cls}">${label}</button>`
const field = (label: string, id: string, value = '', type = 'text', more = '') =>
  `<label>${label}<input type="${type}" id="${id}" value="${esc(value)}" ${more}></label>`
const toggle = (label: string, id: string, on: boolean) =>
  `<label><input type="checkbox" id="${id}" ${on ? 'checked' : ''}>${label}</label>`
const choose = (label: string, id: string, value: string, options: string[][]) =>
  `<label>${label}<select id="${id}">${options.map(([v, t]) =>
    `<option value="${esc(v)}" ${v === value ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`

let state: State, rev = -1, busy = false, hasKey = false, hasVisionKey = false, hasImageKey = false
let direction = 1, frame = 0, slot: Slot = 'hat', photo = '', toastTimer = 0
let messages: {bot: boolean, text: string}[] = [], rating: Chat | undefined
const modal = $<HTMLDialogElement>('modal')
const actor = $<HTMLCanvasElement>('actor')
const profile = $('profile')
const toast = $('toast')

function notify(text: string) {
  ;(modal.open ? modal : document.body).append(toast)
  toast.textContent = text
  toast.hidden = false
  clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => {
    toast.hidden = true
  }, 3600)
}

function show(title: string, body: string) {
  $('title').textContent = title
  $('body').innerHTML = '<div class="stack">' + body + '</div>'
  if (!modal.open) modal.show()
  $('tools').scrollTop = 0
}

function finish(text = '') {
  if (isPanel) sendPreview(null)
  fitting = false
  modal.close()
  if (text) notify(text)
}

const textures = new Map<string,string[]>()
async function loadTextures(ids: (string|undefined)[]) {
  await Promise.all([...new Set(ids)].map(async id => {
    if(!id || textures.has(id)) return
    const result = await desktop.request({type:'materialGet',id,rev})
    if(result.material) textures.set(id,result.material.tiles)
  }))
}
let inventory: Item[] = [], equipped: Record<string, Item | undefined> = {}

function paint() {
  if (isPanel) return
  if (!state) {
    if (!$('welcome').hidden) {
      sprite($('traveler'), 45, frame,
        {look: defaultLook, hp: 70, mp: 70},
        resolveOutfit({...defaultEquipment, hand:'book'}, presets))
    }
    return
  }
  $('trying').hidden = !previewState
  const shown = {...state, look:previewState?.look ?? state.look, parts:previewState?.parts ?? state.parts, textures}
  const items = previewState?.items ? inventory.concat(previewState.items) : inventory
  sprite(actor, direction * 45, frame, shown, previewState ?
    resolveOutfit(previewState.equipped,items,previewState.wear) : equipped)
  $('direction').textContent = directions[direction]
}

function paintGame(previous?: State) {
  $('name').textContent = state.name
  $('mode').textContent = state.settings.online ? 'AI 模式' : '离线模式'
  $('setup').textContent = state.method ? '状态详情' : '初始评估'
  for (const stat of ['hp', 'mp'] as const) {
    $(stat).style.width = state[stat] + '%'
    $(stat + 'Num').textContent = String(state[stat])
  }
  $('mood').textContent = (state.hp < 40 ? '疲惫' : state.hp >= 80 ? '活力' : '平稳') +
    ' · ' + (state.mp < 40 ? '低落' : state.mp >= 65 ? '愉快' : '平静')
  // Resolve gear once per state update, not on every animation frame.
  inventory = [...presets, ...state.items]
  equipped = resolveOutfit(state.equipped, inventory, state.wear)
  const sections: Record<string,Slot[]> = {
    头面:['hat','eyes','mask','neck'], 服装:['inner','outer','bottom','belt'], 配饰:['back','hand','wrist','socks','shoes']
  }
  $('gear').innerHTML = Object.entries(sections).map(([label,keys]) =>
    '<section aria-label="'+label+'">'+keys.map(k => {
    const it = equipped[k]
    const item = it || presets.find(p => p.slot === k)
    const title = it?.name || (item ? '选择装备' : '暂时没有可用物品')
    return `<button class="slot ${it ? '' : 'empty'}" data-act="slot" data-key="${k}" title="${esc(title)}" ${item ? '' : 'disabled'}>${icon(item?.base ?? k, item?.color)}${slots[k]}<span>${esc(it?.name || '空位')}</span></button>`
  }).join('')+'</section>').join('')
  paint()
  if (!profile.hidden && !photo) preview()
  const logs = state.logs
  const count = logs.filter(outstanding).length
  $('history').textContent = '历史记录' + (count ? ' · ' + count + ' 待处理' : '')
  // A refresh on focus must not reset the user's pending checkbox choices.
  const latest = logs.at(-1)
  if (!previous || latest?.ticket !== previous.logs.at(-1)?.ticket) {
    $('recent').innerHTML = latest ? eventHTML(latest) : ''
    revealPrompt()
  }
  if (!profile.hidden) {
    $('balance').textContent = '¥ ' + cash(state.money)
    $('available').textContent = clock(state.left)
    if (input('money').dataset.old === val('money')) {
      input('money').dataset.old = input('money').value = cash(state.money)
    }
  }
}

async function request(type?: string, data: object = {}): Promise<ResponseData> {
  const action = type ? {type, rev, ...data} : undefined
  const result = await desktop.request(action)
  if (result.error) throw Object.assign(Error(result.error),{status:result.status})
  const last = state, lastRev = rev
  state = result.state
  rev = result.rev
  hasKey = result.hasKey
  hasVisionKey = result.hasVisionKey
  hasImageKey = result.hasImageKey
  if (last && result.rev!==lastRev) textures.clear()
  const shownIds = Object.values(previewState?.equipped??state.equipped)
  await loadTextures([...Object.values(previewState?.parts??state.parts??{}),
    ...state.items.filter(i=>shownIds.includes(i.id)).map(i=>i.material),
    ...(previewState?.items??[]).map(i=>i.material)])
  paintGame(last)
  if (last && !isPanel && (last.hp !== state.hp || last.mp !== state.mp)) {
    const delta = document.createElement('div')
    delta.className = 'delta'
    delta.textContent = (['hp', 'mp'] as const)
      .filter(k => state[k] !== last[k])
      .map(k => k.toUpperCase() + ' ' + signed(state[k] - last[k]))
      .join('　')
    $('stage').append(delta)
    window.setTimeout(() => delta.remove(), 2100)
  }
  if (result.notice) notify(result.notice)
  return result
}

let pendingGroup = '', refresh = false

async function run(fn: () => Promise<void>) {
  if (busy) return
  busy = true
  const timer = setTimeout(() => notify('正在处理…'), 600)
  try {
    await fn()
  } catch (e) {
    notify(e instanceof Error ? e.message : '操作失败')
  } finally {
    busy = false
    clearTimeout(timer)
    if (toast.textContent === '正在处理…') toast.hidden = true
    if (pendingGroup) showGroup(pendingGroup)
    else if (refresh) sync()
  }
}

function openProfile(open: boolean) {
  profile.hidden = !open
  $('profileToggle').setAttribute('aria-expanded', String(open))
  if (!open) return
  photo = state.photo
  profile.innerHTML = `<div class="line"><b>个人名片</b>${button('profile', '收起', '', 'label')}</div>
   <div class="pad">
    <div class="line"><div id="preview"></div><div class="grow">${field('昵称', 'nickname', state.name, 'text', 'maxlength="18"')}</div></div>
    <label class="gender">性别<input id="gender" value="${esc(state.gender)}" maxlength="16"></label>
    <label>本地照片<input id="file" type="file" accept="image/png,image/jpeg,image/webp"></label>
    <div class="line">${button('removePhoto', '移除名片照片', '', 'label')}</div>
    <div class="rule line"><b>可用金额</b><strong id="balance">¥ ${cash(state.money)}</strong></div>
    <div class="line">${field('余额（元）', 'money', cash(state.money), 'number', 'step="0.01" data-old="' + cash(state.money) + '"')}${field('每日空闲（小时）', 'hours', String(+(state.daily / 60).toFixed(3)), 'number', 'step="0.5" min="0" max="24"')}</div>
    <div class="line"><b>今日剩余</b><span id="available">${clock(state.left)}</span></div>
    ${button('saveProfile', '保存名片', '', 'primary')}
   </div>`
  preview()
  input('file').onchange = () => run(async () => {
    const file = input('file').files?.[0]
    if (!file) return
    photo = await compress(file)
    preview()
  })
  profile.scrollIntoView({block: 'nearest'})
}

async function compress(file:File) {
  if (file.size > 16 * 1024 * 1024) throw Error('请选择 16 MB 以内的照片')
  const image = await createImageBitmap(file)
  const canvas = document.createElement('canvas')
  const scale = Math.min(1, 640 / Math.max(image.width, image.height))
  canvas.width = Math.max(1, Math.round(image.width * scale))
  canvas.height = Math.max(1, Math.round(image.height * scale))
  canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height)
  image.close()
  return canvas.toDataURL('image/jpeg', .84)
}

function preview() {
  $('preview').innerHTML = photo
    ? `<img class="portrait" alt="个人照片" src="${photo}">`
    : '<canvas width="56" height="58" class="portrait" id="portrait"></canvas>'
  if (!photo) sprite($('portrait'), 45, 0, {...state,textures}, equipped)
}

const groupsOfFeatures = {
  hair: ['头发', 'fringe', 'sides', 'rear', 'texture'],
  shape: ['轮廓', 'face', 'ears', 'hairColor', 'skin'],
  face: ['五官', 'brows', 'eyes', 'nose', 'mouth'],
  detail: ['细节', 'beard', 'detail']
} as const
const labels = {
  fringe:'前发', sides:'侧发', rear:'后发', texture:'发质', face:'脸型', ears:'耳型',
  hairColor:'发色', skin:'肤色', brows:'眉形', eyes:'眼型', nose:'鼻型', mouth:'嘴型', beard:'胡须', detail:'面部特征'
}

function appearance() {
  let draft = {...state.look}
  const resetParts = new Set<string>()
  let angle = 1
  show('调整外观', `<div class="makeover">
    <canvas class="avatar" id="avatar" width="56" height="58" aria-label="试用造型"></canvas>
    <div class="stack">${choose('整套预设','preset','',[['','当前外观'], ...looks.map(p => [p.id,p.name])])}
      <div class="rotate"><button id="turnLeft" aria-label="向左预览">◀</button><small id="angle"></small><button id="turnRight" aria-label="向右预览">▶</button></div>
    </div></div>
    <div class="tabs" role="group" aria-label="外观分类">${Object.entries(groupsOfFeatures).map(([key,[name]]) =>
      `<button class="mini" data-tab="${key}">${name}</button>`).join('')}</div>
    <div id="features"></div>
    <div class="row"><button id="resetLook" class="plain">还原</button><button id="saveLook" class="primary">保存外观</button></div>`)
  const draw = () => {
    const parts = Object.fromEntries(Object.entries(state.parts??{}).filter(([k])=>!resetParts.has(k)))
    sprite($('avatar'), angle * 45, 0, {...state, look:draft,textures,parts}, equipped)
    $('angle').textContent = directions[angle]
  }
  const tabs = $('body').querySelectorAll<HTMLButtonElement>('[data-tab]')
  const fields = $('features')
  let tab: keyof typeof groupsOfFeatures = 'hair'
  const selectTab = (key: typeof tab) => {
    tab = key
    tabs.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.tab === tab)))
    const [, ...keys] = groupsOfFeatures[tab]
    fields.innerHTML = keys.map(k => k === 'hairColor' || k === 'skin'
      ? field(labels[k], k, draft[k], 'color')
      : choose(labels[k], k, state.parts?.[k] && !resetParts.has(k) ? 'material' : draft[k],
        [...(state.parts?.[k] ? [['material','已应用素材']] : []), ...Object.entries(features[k])])).join('')
  }
  const menu = $<HTMLSelectElement>('preset')
  const apply = (id: string) => {
    draft = {...(looks.find(p => p.id === id)?.look ?? state.look)}
    resetParts.clear()
    if(id) Object.keys(state.parts??{}).forEach(k=>resetParts.add(k))
    menu.value = id
    menu.options[0].text = '当前外观'
    selectTab(tab)
    draw()
  }
  menu.onchange = () => apply(menu.value)
  fields.oninput = e => {
    const target = e.target as HTMLInputElement
    const key = target.id as keyof Look
    if(target.value==='material') {
      resetParts.delete(key)
      draft[key] = state.look[key]
    } else {
      if(state.parts?.[key]) resetParts.add(key)
      draft[key] = target.value
    }
    menu.value = ''
    menu.options[0].text = '自定义'
    draw()
  }
  tabs.forEach(b => b.onclick = () => selectTab(b.dataset.tab as keyof typeof groupsOfFeatures))
  $('saveLook').onclick = () => run(async () => {
    await request('look', {look: draft,resetParts:[...resetParts]})
    finish('外观已更新')
  })
  $('resetLook').onclick = () => apply('')
  $('turnLeft').onclick = () => { angle = (angle + 7) % 8; draw() }
  $('turnRight').onclick = () => { angle = (angle + 1) % 8; draw() }
  selectTab(tab)
  draw()
}

type Outfit = State['equipped']
type Changes = {ids: Partial<Outfit>, wear: Record<string,number>}
export type Preview = {items?:Item[],parts?:Record<string,string>,equipped: Outfit, wear: Record<string,number>, look?: Look}
let draft: Changes | undefined, fitting = false
let previewState: Preview | null = null

function sendPreview(value: Preview | null) {
  window.dispatchEvent(new CustomEvent('preview', {detail:value}))
}

function forgetSlots(keys: Slot[]) {
  if (!draft) return
  for (const k of keys) delete draft.ids[k]
  for (const id of Object.keys(draft.wear)) {
    const item = inventory.find(i => i.id === id)
    if (!item || keys.includes(item.slot as Slot)) delete draft.wear[id]
  }
}

function changedSlots(before: State, after: State) {
  return slotKeys.filter(k => before.equipped[k] !== after.equipped[k] ||
    inventory.some(i => i.slot===k && before.wear?.[i.id] !== after.wear?.[i.id]))
}

function currentOutfit(trial: boolean): Preview {
  return {equipped:{...state.equipped,...(trial && draft?.ids)}, wear:{...state.wear,...(trial && draft?.wear)}}
}

function wardrobe(i: Slot, trial = false) {
  slot = i
  fitting = trial
  if (trial) draft ??= {ids:{},wear:{}}
  const outfit = currentOutfit(trial)
  const gear = resolveOutfit(outfit.equipped, inventory, outfit.wear)
  const current = gear[i]
  const options = ways.get(current?.base)
  if (trial) sendPreview(outfit)
  show((trial ? '试衣间' : '装备库') + ' · ' + slots[i],
    '<div class="row compact">' +
    choose('切换部位','slotSelect',i,slotKeys.map(k => [k,slots[k]])) +
    button('wear','卸下') + (trial ? '' : button('custom','＋ 自定义')) + '</div>' +
    '<div class="line"><b>' + esc(current?.name || '未装备') + '</b><small>' + esc(current?.info) + '</small></div>' +
    (options ? '<div class="row">' + options.map((name:string,index:number) =>
      button('way',name,String(index),(outfit.wear[current.id] ?? 0)===index ? 'plain chosen' : 'plain')).join('')+'</div>' : '') +
    (gear.eyes?.adjusted ? '<small>帽饰挡住了墨镜，暂时戴在眼前。摘帽后恢复。</small>' : '') +
    '<div class="picks">' + inventory.filter(t => t.slot === i).map(t =>
      button('wear',icon(t.base,t.color)+esc(t.name),t.id,'pick '+(current?.id===t.id?'chosen':''))).join('') + '</div>' +
    (trial ? '<div class="row commit">' + button('cancelFit','取消') + button('saveFit','保存穿搭','','primary') + '</div>' : ''))
  input('slotSelect').onchange = () => wardrobe(val('slotSelect') as Slot,trial)
}

async function dress(id: string|null, way?: number) {
  const outfit = currentOutfit(fitting)
  outfit.equipped[slot] = id
  if (id && way !== undefined) outfit.wear[id] = way
  const gear = resolveOutfit(outfit.equipped,inventory,outfit.wear)
  const changes = [slot]
  if (collision(gear)) {
    const other = slot==='hat' ? 'outer' : 'hat'
    if (!confirm('王冠与戴起的兜帽无法同时穿戴。卸下「'+gear[other].name+'」并保留「'+gear[slot].name+'」？取消将维持原搭配。')) return
    outfit.equipped[other] = null
    changes.push(other)
  }
  if (fitting && draft) {
    for (const k of changes) draft.ids[k] = outfit.equipped[k]
    if (id && way !== undefined) draft.wear[id] = way
    wardrobe(slot,true)
  } else {
    if (changes.length>1) await request('outfit',outfit)
    else await request('equip',{slot,id,way})
    forgetSlots(changes)
    finish(way!==undefined ? '穿法已保存' : id ? '已装备' : '已卸下')
  }
}

async function saveFit() {
  const before = state
  try {
    await request('outfit',currentOutfit(true))
    draft = undefined
    finish('穿搭已保存')
  } catch (error) {
    if ((error as {status?:number}).status !== 409) throw error
    await request()
    const changed = changedSlots(before,state)
    wardrobe(slot,true)
    notify('存档已更新，请复核后再保存' + (changed.length?' · '+changed.map(k=>slots[k]).join('、'):''))
  }
}

function custom() {
  const choices = presets.filter(t => t.slot === slot)
  show('自定义 · ' + slots[slot],
    field('物品名称', 'itemName', '', 'text', 'maxlength="20" placeholder="给物品取个名字"') +
    field('物品描述', 'itemInfo', '', 'text', 'maxlength="120"') +
    choose('像素外观', 'base', choices[0].id, choices.map(x => [x.id, x.name])) +
    field('物品颜色', 'color', choices[0].color, 'color') +
    '<div class="row">' + button('slot', '返回', String(slot)) + button('create', '保存并装备', '', 'primary') + '</div>')
}

function status() {
  if (state.method) {
    show('角色状态', `<strong>HP　${state.hp} / 100　　MP　${state.mp} / 100</strong><p>身体状况影响姿势，精神状况影响表情。两项随日志变化，跨天保留。</p><p class="note">初始化方式　${state.method === '跳过' ? '默认 70 点' : state.method}</p><small>角色数值用于记录生活感受。</small>`)
    return
  }
  show('初始状态设定', `<p>选择你的起点。直接写下第一条日志也可以从 HP 70、MP 70 开始。</p>
 ${button('quiz', '快速问卷 · 4 题', '', 'primary')}

 ${button('chat', 'AI 对话评估')}

 ${button('skip', '跳过，均从 70 开始')}`)
}

function quiz() {
  show('快速问卷',
    '<small>按此刻的感受选择，从 1（很差）到 5（很好）。</small>' +
    ['体力如何？', '身体感觉舒适吗？', '心情怎么样？', '能集中注意力吗？'].map((text, i) =>
      `<div>${text}<div class="rating">${[1, 2, 3, 4, 5].map(k =>
        `<label><input type="radio" name="q${i}" value="${k * 20}"><span>${k}</span></label>`).join('')}</div></div>`
    ).join('') +
    button('score', '计算初始状态', '', 'primary'))
}

function chatView() {
  show('AI 对话评估',
    `<div class="chat" id="talk"><p>向导　最近身体感觉怎样？有什么影响心情的事吗？</p>${messages.map(m =>
      `<p><b>${m.bot ? '向导' : '我'}</b>　${esc(m.text)}</p>`).join('')}</div>` +
    (rating?.hp != null
      ? `<strong>HP ${rating.hp}　MP ${rating.mp}</strong>` + button('acceptChat', '使用评估结果', '', 'primary')
      : `<textarea id="speech" maxlength="600" placeholder="说说最近的感受…"></textarea><div class="row">${button('sendChat', '继续聊聊')}${button('endChat', '结束并评估', '', 'primary')}</div>`))
  $('talk').scrollTop = $('talk').scrollHeight
}

function settings() {
  const a = state.settings
  const fields = (prefix: string, addr: string, model: string, has: boolean) =>
    field('API 地址', prefix + 'Url', addr, 'url', 'placeholder="https://api.openai.com/v1"') +
    field('模型名称', prefix + 'Model', model) +
    field('API 密钥（本机接口可留空）', prefix + 'Key', '', 'password',
      'autocomplete="off" placeholder="' + (has ? '已设置，留空保留原密钥' : '仅在服务运行期间保留') + '"')
  show('AI 接口设置', `<p class="note">离线时使用本地规则。启用 AI 后，日志内容和相关事件摘要将发送到所选服务。</p>
 ${toggle('启用 AI 日志分析与对话', 'online', a.online)}
 <small>兼容 OpenAI Chat Completions，使用 HTTPS 或本机 HTTP 地址。</small>
 ${fields('text', a.url, a.model, hasKey)}
 ${toggle('启用照片识别','visionEnabled',a.visionEnabled)}
 ${toggle('为照片识别单独配置接口', 'separate', a.separate)}
 <div class="stack rule" id="visionFields">${fields('vision', a.visionUrl, a.visionModel, hasVisionKey)}</div>
 ${toggle('启用图片生成与编辑','imageEnabled',a.imageEnabled)}
 ${toggle('为生图单独配置接口','imageSeparate',a.imageSeparate)}
 <div class="stack rule">${fields('image',a.imageUrl,a.imageModel,hasImageKey)}</div>
 <small>共用时只需填写各自的模型。更换地址请重填密钥。图片测试会发起一次真实请求，可能收费。</small>
 <div class="row compact">${button('test','测试识图','vision')}${button('test','测试生图','image')}${button('test','测试编辑','edit')}</div>
 ${toggle('清除已保存的临时密钥', 'clearKeys', false)}
 <div class="row">${button('test', '测试文字')}${button('store', '保存设置', '', 'primary')}</div>`)
  const adjust = () => {
    for(const [prefix,key] of [['vision','separate'],['image','imageSeparate']]) {
      for(const part of ['Url','Key']) input(prefix+part).parentElement!.hidden = !checked(key)
    }
  }
  input('separate').onchange = input('imageSeparate').onchange = adjust
  for (const prefix of ['text','vision','image']) {
    input(prefix+'Url').oninput = () => {
      input(prefix+'Key').value = ''
      input(prefix+'Key').placeholder = '地址变更后请重新填写密钥'
    }
  }
  adjust()
}

function config() {
  return {
    url: val('textUrl'),
    model: val('textModel'),
    text: val('textKey'),
    online: checked('online'),
    separate: checked('separate'),
    visionUrl: val('visionUrl'),
    visionModel: val('visionModel'),
    vision: val('visionKey'),
    visionEnabled: checked('visionEnabled'),
    imageEnabled: checked('imageEnabled'),
    imageSeparate: checked('imageSeparate'),
    imageUrl:val('imageUrl'),imageModel:val('imageModel'),image:val('imageKey'),
    clear: checked('clearKeys')
  }
}

const outstanding = (l: Log) => l.source === 'pending' || l.events.some(e => e.state === 'ask') || !!(l.money || l.minutes)

function eventHTML(l: Log, where = 'main') {
  const asks = l.events.filter(e => e.state === 'ask')
  const when = new Date(l.at).toLocaleString('zh-CN', {
    month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false
  })
  const source = l.source === 'ai' ? 'AI' : l.source === 'pending' ? '待分析' : '离线'
  let action = ''
  if (l.source === 'pending') {
    action = '<div class="row">' + button('retry', '重新分析', l.id) + button('local', '离线处理', l.id) + '</div>'
  } else if (asks.length) {
    action = asks.map(e => `<div class="prompt">「${esc(e.summary)}」和${e.match ? '「' + esc(e.match) + '」' : '之前的记录'}是同一件事吗？
 <div class="row">${button('same', '同一件', e.id)}${button('another', '又发生了', e.id, 'primary')}</div></div>`).join('')
  } else if (l.money || l.minutes) {
    action = `<div class="prompt">
 ${l.money ? toggle('金额 ' + (l.money > 0 ? '+' : '') + cash(l.money) + ' 元', where + 'm' + l.id, true) : ''}
 ${l.minutes ? toggle('今日空闲时间 ' + signed(-l.minutes) + ' 分钟', where + 't' + l.id, true) : ''}
 <div class="row">${button('ignore', '忽略')}${button('confirm', '确认变动', '', 'primary')}</div></div>`
  }
  const note = l.source === 'pending'
    ? ''
    : !l.events.length ? '未识别到明确变化' : l.events.some(e => e.state === 'repeat') ? '已跳过重复事件' : ''
  return `<article class="event" data-log="${l.id}"><div class="line"><span>${when} · ${source}</span>${button('edit', '修改', l.id, '')}</div><p>${esc(l.text)}</p>
 <div class="changes">${l.source === 'pending' ? '' : `HP ${signed(l.hp)}　<b>MP ${signed(l.mp)}</b>`} <small>${note} ${l.paid ? cash(l.paid) + '元' : ''} ${l.spent ? l.spent + '分钟' : ''}</small></div>${action}</article>`
}

function historyView() {
  const list = state.logs.slice().reverse().sort((a, b) => Number(outstanding(b)) - Number(outstanding(a)))
  show('历史记录', list.map(l => eventHTML(l, 'history')).join('') || '<p>还没有记录。写下今天的第一件事吧。</p>')
}

function askSetup() {
  show('连接 AI', '<p>请先配置可用的接口和模型。离线时仍可使用问卷、预设人物和手动调整外观。</p>' +
    button('settings', '打开接口设置', '', 'primary'))
}

function revealPrompt() {
  if ($('log').hidden) return
  const recent = $('recent')
  recent.scrollTop = recent.querySelector<HTMLElement>('.prompt')?.offsetTop ?? 0
}

function markPanel(group: string) {
  document.querySelectorAll<HTMLElement>('[data-panel]').forEach(b => {
    b.setAttribute('aria-pressed', String(b.dataset.panel === group))
  })
}

function togglePanel(group: string) {
  window.dispatchEvent(new CustomEvent('panel', {detail: group}))
}

const groups = new Map([['role', '角色'], ['log', '日志'], ['settings', '设置']])

function showGroup(group: string) {
  if (!group) {
    if (modal.open && !$('role').hidden && (fitting || $('sample') || $('applyPhoto'))) finish()
    return
  }
  const page = group === 'init' ? 'role' : group
  if (!groups.has(page)) return
  if (busy) {
    pendingGroup = group
    return
  }
  pendingGroup = ''
  void run(async () => {
    if (!state) await request()
    if (!$(page).hidden && group !== 'init') return
    if (modal.open) finish()
    for (const id of groups.keys()) $(id).hidden = id !== page
    $('caption').textContent = groups.get(page)!
    document.title = groups.get(page) + ' · 像素小记'
    $('tools').scrollTop = 0
    if (group === 'init') status()
    if (group === 'settings') settings()
    if (group === 'log') {
      revealPrompt()
      input('message').focus({preventScroll: true})
    }
  })
}

async function act(b: HTMLButtonElement) {
  const key = b.dataset.key || ''
  switch (b.dataset.act) {
    case 'close':
      finish()
      break
    case 'prev':
    case 'next':
      direction = (direction + (b.dataset.act === 'prev' ? 7 : 1)) % 8
      paint()
      break
    case 'profile':
      openProfile(profile.hidden)
      break
    case 'removePhoto':
      photo = ''
      input('file').value = ''
      preview()
      break
    case 'saveProfile':
      if (!val('money') || !val('hours')) throw Error('请填写可用金额和每日时长')
      await request('profile', {
        name: val('nickname'),
        gender: val('gender'),
        money: Math.round(+val('money') * 100),
        daily: Math.round(+val('hours') * 60),
        photo
      })
      openProfile(true)
      notify('名片已保存')
      break
    case 'library':
      await workshop.list()
      break
    case 'reference':
      if (!state.settings.visionEnabled) askSetup()
      else workshop.reference()
      break
    case 'look':
      appearance()
      break
    case 'slot':
    case 'wardrobe':
      wardrobe((key || 'hat') as Slot)
      break
    case 'fit':
      wardrobe(slot,true)
      break
    case 'saveFit':
      await saveFit()
      break
    case 'cancelFit':
      draft = undefined
      finish('已取消试穿')
      break
    case 'way':
      await dress(currentOutfit(fitting).equipped[slot],Number(key))
      break
    case 'wear':
      await dress(key || null)
      break
    case 'custom':
      custom()
      break
    case 'create':
      await request('equip', {
        slot,
        item: {name: val('itemName'), info: val('itemInfo'), base: val('base'), color: val('color')}
      })
      forgetSlots([slot])
      finish('已加入装备库并穿戴')
      break
    case 'init':
      status()
      break
    case 'skip':
      await request('init', {method: '跳过'})
      finish()
      break
    case 'quiz':
      quiz()
      break
    case 'score': {
      const answers = [...modal.querySelectorAll<HTMLInputElement>('input:checked')].map(el => +el.value)
      if (answers.length !== 4) throw Error('请完成全部四道题')
      await request('init', {method: '问卷', answers})
      finish('初始状态已更新')
      break
    }
    case 'chat':
      if (!state.settings.online) {
        askSetup()
        break
      }
      messages = []
      rating = undefined
      chatView()
      break
    case 'sendChat':
    case 'endChat': {
      const last = val('speech')
      if (!last && (b.dataset.act === 'sendChat' || !messages.length)) throw Error('先说说你的感受吧')
      const next = last ? [...messages, {text: last, bot: false}] : messages
      const res = await request('chat', {messages: next, finish: b.dataset.act === 'endChat' || next.length >= 17})
      rating = res.chat!
      messages = [...next, {bot: true, text: rating.reply}]
      if (modal.open) chatView()
      break
    }
    case 'acceptChat':
      await request('init', {method: '对话', ...rating})
      messages = []
      rating = undefined
      finish('初始状态已更新')
      break
    case 'settings':
      settings()
      break
    case 'test':
      if (key==='image' || key==='edit') {
        if(!confirm('将向 '+(checked('imageSeparate')?val('imageUrl'):val('textUrl'))+' 发送一次图片测试，可能收费。继续？')) break
      }
      await request('test', {...config(),capability:key,reference:key ? workshop.sample() : undefined})
      notify('接口测试通过')
      break
    case 'store':
      await request('settings', config())
      finish('设置已保存')
      break
    case 'history':
      historyView()
      break
    case 'edit': {
      const l = state.logs.find(x => x.id === key)!
      show('修改经历',
        `<textarea id="revision" maxlength="1200" rows="5">${esc(l.text)}</textarea><small>差额只影响当前状态。金额和用时仍需确认。</small>` +
        button('update', '保存修改', key, 'primary'))
      break
    }
    case 'retry':
    case 'local':
    case 'update': {
      const l = state.logs.find(x => x.id === key)!
      const text = b.dataset.act === 'update' ? val('revision') : l.text
      await request('log', {id: key, text, editing: true, offline: b.dataset.act === 'local'})
      if (modal.open) historyView()
      break
    }
    case 'same':
    case 'another':
    case 'confirm':
    case 'ignore': {
      const element = b.closest<HTMLElement>('article')!
      const l = state.logs.find(x => x.id === element.dataset.log)!
      const confirm = b.dataset.act === 'confirm'
      const selected = (id: string) => !!element.querySelector('input[id$="' + id + l.id + '"]:checked')
      await request('resolve', {
        id: l.id,
        ticket: l.ticket,
        event: key,
        another: b.dataset.act === 'another',
        money: confirm && selected('m'),
        minutes: confirm && selected('t')
      })
      if (modal.open) historyView()
      break
    }
  }
}

const controls = {show,finish,request,run,notify,compress,esc,choose,field,toggle,button,val,checked,input,labels,sendPreview,
  state:()=>state,inventory:()=>inventory,trial:()=>draft && currentOutfit(true),textures,
  remove:(id:string)=>{
    if(!draft) return
    for(const k of slotKeys) if(draft.ids[k]===id) delete draft.ids[k]
    delete draft.wear[id]
  },forgetSlots}
export type Controls = typeof controls
const workshop = studio(controls)

document.querySelectorAll<HTMLElement>('[data-icon]').forEach(i => {
  i.innerHTML = icon(i.dataset.icon!)
})
document.addEventListener('click', e => {
  const b = (e.target as Element).closest<HTMLButtonElement>('button')
  if (!b) return
  if (b.dataset.zoom) zoom(Number(b.dataset.zoom))
  else if (b.dataset.panel && state) togglePanel(b.dataset.panel)
  else if (b.dataset.act && state) void run(() => act(b))
})

const zoomChannel = new BroadcastChannel('pixel-zoom')
let scale = 100

function applyScale(value: number) {
  scale = value
  document.documentElement.style.setProperty('--scale', String(scale / 100))
}

function zoom(step: number) {
  if (isPanel) {
    zoomChannel.postMessage(step)
    return
  }
  applyScale(step ? Math.max(80, Math.min(150, scale + step)) : 100)
  document.querySelector('[data-zoom="0"]')!.textContent = scale + '%'
  zoomChannel.postMessage(scale)
}

if (isPanel) {
  $('zoom').remove()
  zoomChannel.onmessage = ({data}) => applyScale(data)
  zoomChannel.postMessage('ready')
} else {
  $('zoom').hidden = false
  zoomChannel.onmessage = ({data}) => {
    if (data === 'ready') zoomChannel.postMessage(scale)
    else if ([-10, 0, 10].includes(data)) zoom(data)
  }
}

window.addEventListener('keydown', e => {
  if (e.key === 'Escape' && modal.open && !busy) finish()
  if (!e.ctrlKey || e.altKey || !['+', '=', '-', '0'].includes(e.key)) return
  e.preventDefault()
  zoom(e.key === '0' ? 0 : e.key === '-' ? -10 : 10)
})
modal.addEventListener('cancel', e => {
  if (busy) e.preventDefault()
})
$('entry').addEventListener('submit', e => {
  e.preventDefault()
  void run(async () => {
    const text = val('message')
    if (!text) throw Error('先写下刚刚发生的事吧')
    const el = input('message')
    const submit = $('entry').querySelector('button')!
    const id = crypto.randomUUID()
    submit.disabled = true
    el.readOnly = true
    try {
      await request('log', {text, id})
      el.value = ''
      $('entry').scrollIntoView({block: 'nearest'})
    } finally {
      submit.disabled = false
      el.readOnly = false
    }
  })
})
input('message').addEventListener('keydown', e => {
  if (e.key === 'Enter' && !e.isComposing && !e.shiftKey) {
    e.preventDefault()
    $<HTMLFormElement>('entry').requestSubmit()
  }
})

let dragStart: number[] | null = null
actor.onpointerdown = e => {
  dragStart = [e.clientX, direction]
  actor.setPointerCapture(e.pointerId)
}
actor.onpointermove = e => {
  if (!dragStart) return
  direction = ((dragStart[1] + Math.round((e.clientX - dragStart[0]) / 38)) % 8 + 8) % 8
  paint()
}
actor.onlostpointercapture = () => {
  dragStart = null
}

if (!isPanel) {
  setInterval(() => {
    if (!document.hidden && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      frame++
      paint()
    }
  }, 120)
}

function sync() {
  if (!busy && state && !modal.open && !document.hidden) {
    refresh = false
    void run(async () => {
      await request()
    })
  }
}

modal.addEventListener('close', () => {
  if (!modal.open) $('body').replaceChildren()
})
document.addEventListener('visibilitychange', sync)
window.addEventListener('focus', sync)
if (!isPanel) {
  const changed = () => {
    refresh = true
    sync()
  }
  window.addEventListener('preview',e => {
    previewState = (e as CustomEvent<Preview|null>).detail
    if(previewState) {
      const ids=Object.values(previewState.equipped)
      void loadTextures([...Object.values(previewState.parts??{}),...inventory.filter(i=>ids.includes(i.id)).map(i=>i.material),
        ...(previewState.items??[]).map(i=>i.material)]).then(paint)
    }
    paint()
  })
  window.addEventListener('journalchange', changed)
  window.addEventListener('panelactive', e => markPanel((e as CustomEvent<string>).detail))
  window.addEventListener('panelerror', () => notify('无法打开功能窗口，请重试'))
}
setInterval(sync, 60000)

async function startDesktop(mode: StartMode) {
  if (busy) return
  busy = true
  const buttons = $('welcome').querySelectorAll<HTMLButtonElement>('.choices button')
  buttons.forEach(b => {
    b.disabled = true
  })
  $('saveError').hidden = true
  let retry = mode === 'resume'
  try {
    if (!desktop) throw Error('应用未能加载，请重新启动或检查安装文件。')
    const opened = await desktop.open(mode)
    if (opened.error) throw Error(opened.error)
    if (opened.ready) {
      retry = true
      await request()
      $('welcome').hidden = true
      $('windows').hidden = false
      if (mode === 'new') togglePanel('init')
      else if (mode === 'import') notify('存档已导入，AI 设置已清空')
      return
    }
    retry = false
  } catch (e) {
    $('saveError').textContent = e instanceof Error ? e.message : '无法打开存档，请重试。'
    $('saveError').hidden = false
  } finally {
    busy = false
    buttons.forEach(b => {
      b.disabled = false
    })
  }
  $('createSave').hidden = $('importSave').hidden = $('saveHint').hidden = retry
  $('retryOpen').hidden = !retry
  $('welcome').hidden = false
  paint()
}

if (isPanel) {
  $('tools').hidden = false
  window.addEventListener('panel', e => showGroup((e as CustomEvent<string>).detail))
} else {
  $('createSave').onclick = () => startDesktop('new')
  $('importSave').onclick = () => startDesktop('import')
  $('retryOpen').onclick = () => startDesktop('resume')
  void startDesktop('resume')
}
