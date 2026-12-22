import {sprite} from './art.js'
import {icon} from './icons.js'
import {slots, presets} from './catalog.js'

type Item = {id: string, base: string, name: string, slot: number, color: string, info: string}
type Look = {hair: string, hairColor: string, skin: string, face: string, beard: boolean}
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
type Config = {url: string, model: string, online: boolean, separate: boolean, visionUrl: string, visionModel: string}
type State = {
  hp: number
  mp: number
  name: string
  gender: string
  photo: string
  method: string
  look: Look
  items: Item[]
  equipped: (string | null)[]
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
  error?: string
  notice?: string
  chat?: Chat
}
type StartMode = 'resume' | 'new' | 'import'

declare global {
  interface Window {
    pixelJournal?: {
      open(mode: StartMode): Promise<{ready: boolean, error?: string}>
      request(action?: object): Promise<ResponseData>
    }
  }
}

const desktop = window.pixelJournal
const isPanel = location.search === '?tools'
const updates = desktop ? null : new BroadcastChannel('pixel-journal')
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
    `<option value="${v}" ${v === value ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`

let state: State, rev = -1, busy = false, hasKey = false, hasVisionKey = false
let direction = 1, frame = 0, slot = 0, photo = '', toastTimer = 0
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
  modal.close()
  if (text) notify(text)
}

let inventory: Item[] = [], equipped: (Item | undefined)[] = []

function paint() {
  if (isPanel) return
  if (!state) {
    if (!$('welcome').hidden) {
      sprite($('traveler'), 45, frame,
        {look: {hair: 'short', hairColor: '#77452d', face: 'round', skin: '#ffc68d', beard: false}, hp: 70, mp: 70},
        [null, null, presets[4], presets[6], presets[8], presets[10]])
    }
    return
  }
  sprite(actor, direction * 45, frame, state, equipped)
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
  equipped = state.equipped.map(id => inventory.find(item => item.id === id))
  $('gear').innerHTML = equipped.map((it, i) => {
    const item = it || presets[i * 2]
    return `<button class="slot ${it ? '' : 'empty'}" data-act="slot" data-key="${i}" title="${esc(it?.name || '选择装备')}">${icon(item.base, item.color)}${slots[i]}</button>`
  }).join('')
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

async function webRequest(action?: object): Promise<ResponseData> {
  const response = await fetch('/api', action
    ? {method: 'POST', headers: {'Content-Type': 'application/json', 'X-Local-App': 'journal'}, body: JSON.stringify(action)}
    : {})
  return response.json()
}

async function request(type?: string, data: object = {}): Promise<ResponseData> {
  const action = type ? {type, rev, ...data} : undefined
  const result = desktop ? await desktop.request(action) : await webRequest(action)
  if (result.error) throw Error(result.error)
  const last = state
  state = result.state
  rev = result.rev
  hasKey = result.hasKey
  hasVisionKey = result.hasVisionKey
  paintGame(last)
  if (type && last && isPanel) updates?.postMessage('changed')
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
    <div class="line">${button('generate', '照片生成角色', '', 'mini')}${button('removePhoto', '移除照片', '', 'label')}</div>
    <div class="rule line"><b>可用金额</b><strong id="balance">¥ ${cash(state.money)}</strong></div>
    <div class="line">${field('余额（元）', 'money', cash(state.money), 'number', 'step="0.01" data-old="' + cash(state.money) + '"')}${field('每日空闲（小时）', 'hours', String(+(state.daily / 60).toFixed(3)), 'number', 'step="0.5" min="0" max="24"')}</div>
    <div class="line"><b>今日剩余</b><span id="available">${clock(state.left)}</span></div>
    ${button('saveProfile', '保存名片', '', 'primary')}
   </div>`
  preview()
  input('file').onchange = () => run(async () => {
    const file = input('file').files?.[0]
    if (!file) return
    if (file.size > 16 * 1024 * 1024) throw Error('请选择 16 MB 以内的照片')
    const image = await createImageBitmap(file)
    const canvas = document.createElement('canvas')
    const scale = Math.min(1, 640 / Math.max(image.width, image.height))
    canvas.width = Math.max(1, Math.round(image.width * scale))
    canvas.height = Math.max(1, Math.round(image.height * scale))
    canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height)
    image.close()
    photo = canvas.toDataURL('image/jpeg', .84)
    preview()
  })
  profile.scrollIntoView({block: 'nearest'})
}

function preview() {
  $('preview').innerHTML = photo
    ? `<img class="portrait" alt="个人照片" src="${photo}">`
    : '<canvas width="56" height="58" class="portrait" id="portrait"></canvas>'
  if (!photo) sprite($('portrait'), 45, 0, state, equipped)
}

function appearance() {
  const a = state.look
  show('调整外观', `<canvas class="avatar" id="avatar" width="56" height="58"></canvas>
 <div class="line">${choose('发型', 'hair', a.hair, [['short', '短发'], ['long', '长发'], ['curly', '卷发'], ['bald', '光头']])}
 ${choose('脸型', 'face', a.face, [['round', '圆脸'], ['long', '长脸'], ['square', '方脸']])}</div>
 <div class="line">${field('发色', 'hairColor', a.hairColor, 'color')}${field('肤色', 'skin', a.skin, 'color')}</div>
 ${toggle('胡须', 'beard', a.beard)}
 ${button('saveLook', '保存外观', '', 'primary')}`)
  const refresh = () => sprite($('avatar'), 45, 0, {...state, look: readLook()}, equipped)
  $('body').querySelectorAll('input,select').forEach(el => el.addEventListener('input', refresh))
  refresh()
}

const readLook = () => ({
  hair: val('hair'),
  face: val('face'),
  skin: val('skin'),
  hairColor: val('hairColor'),
  beard: checked('beard')
})

function wardrobe(i: number) {
  slot = i
  const current = equipped[i]
  show('装备库 · ' + slots[i], `<div class="picks">${slots.map((v, n) =>
    button('slot', v, String(n), n === i ? 'mini chosen' : 'plain')).join('')}</div>
 <div class="rule">当前装备　<b>${esc(current?.name || '未装备')}</b> <small>${esc(current?.info)}</small></div>
 <div class="picks">${inventory.filter(t => t.slot === i).map(t =>
   button('wear', icon(t.base, t.color) + esc(t.name), t.id, 'pick ' + (current?.id === t.id ? 'chosen' : ''))).join('')}</div>
 <div class="row">${button('wear', '卸下装备')}${button('custom', '＋ 自定义', '', 'primary')}</div>`)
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
 ${toggle('为照片识别单独配置接口', 'separate', a.separate)}
 <div class="stack rule" id="visionFields">${fields('vision', a.visionUrl, a.visionModel, hasVisionKey)}</div>
 <small>照片识别需要支持图片的模型。更换地址时请重新填写对应密钥。</small>
 ${toggle('清除已保存的临时密钥', 'clearKeys', false)}
 <div class="row">${button('test', '测试连接')}${button('store', '保存设置', '', 'primary')}</div>`)
  const adjust = () => {
    $('visionFields').hidden = !checked('separate')
  }
  input('separate').onchange = adjust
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

let popup: Window | null = null, activeGroup = ''

function markPanel(group: string) {
  activeGroup = group
  document.querySelectorAll<HTMLElement>('[data-panel]').forEach(b => {
    b.setAttribute('aria-pressed', String(b.dataset.panel === group))
  })
}

function togglePanel(group: string) {
  if (desktop) {
    window.dispatchEvent(new CustomEvent('panel', {detail: group}))
    return
  }
  if (popup && !popup.closed) {
    if (activeGroup === group) {
      popup.close()
      markPanel('')
    } else {
      popup.location.hash = group
      popup.focus()
      markPanel(group)
    }
    return
  }
  const {width, height, right, top} = document.querySelector('main')!.getBoundingClientRect()
  const child = window.open('/?tools#' + group, channelName,
    `popup,width=${Math.round(width)},height=${Math.round(height)},left=${Math.round(screenX + right + 4)},top=${Math.round(screenY + top + outerHeight - innerHeight)}`)
  if (!child) {
    notify('请允许本机页面打开功能窗口')
    return
  }
  popup = child
  markPanel(group)
  child.focus()
  const watch = window.setInterval(() => {
    if (!child.closed) return
    clearInterval(watch)
    if (popup === child) {
      popup = null
      markPanel('')
    }
  }, 300)
}

const groups = new Map([['role', '角色'], ['log', '日志'], ['settings', '设置']])

function showGroup(group: string) {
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
    case 'generate': {
      if (!photo) throw Error('请先选择本地照片')
      const cfg = state.settings
      const dest = cfg.separate ? cfg.visionUrl : cfg.url
      if (!dest || !(cfg.separate ? cfg.visionModel : cfg.model)) {
        askSetup()
        break
      }
      show('从照片生成角色',
        `<p>将压缩后的照片发送到 ${esc(new URL(dest).origin)}，识别外貌并更新本机名片照片和人物。</p>` +
        button('sendPhoto', '确认生成', '', 'primary'))
      break
    }
    case 'sendPhoto':
      await request('photo', {photo})
      finish('角色已生成，可继续调整外观')
      break
    case 'look':
      appearance()
      break
    case 'saveLook':
      await request('look', {look: readLook()})
      finish('外观已更新')
      break
    case 'slot':
    case 'wardrobe':
      wardrobe(+key || 0)
      break
    case 'wear':
      await request('equip', {slot, id: key || null})
      finish(key ? '已装备' : '已卸下')
      break
    case 'custom':
      custom()
      break
    case 'create':
      await request('equip', {
        slot,
        item: {name: val('itemName'), info: val('itemInfo'), base: val('base'), color: val('color')}
      })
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
      await request('test', config())
      notify('文字接口连接成功')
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

// The main window owns the scale. Give each browser tab its own popup and channel.
const channelName = desktop ? 'pixel-zoom' : isPanel ? window.name : 'pixel-tools-' + crypto.randomUUID()
const zoomChannel = new BroadcastChannel(channelName)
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
  window.addEventListener('journalchange', changed)
  window.addEventListener('panelactive', e => markPanel((e as CustomEvent<string>).detail))
  updates?.addEventListener('message', changed)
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

if (location.protocol === 'pixel:') {
  document.documentElement.classList.add('desktop')
}
if (isPanel) {
  $('world').remove()
  $('tools').hidden = false
  if (desktop) {
    window.addEventListener('panel', e => showGroup((e as CustomEvent<string>).detail))
  } else {
    const route = () => showGroup(location.hash.slice(1) || 'role')
    window.addEventListener('hashchange', route)
    route()
  }
} else if (location.protocol === 'pixel:') {
  $('world').remove()
  $('createSave').onclick = () => startDesktop('new')
  $('importSave').onclick = () => startDesktop('import')
  $('retryOpen').onclick = () => startDesktop('resume')
  void startDesktop('resume')
} else {
  document.documentElement.classList.add('meadow')
  $('windows').hidden = false
  const {landscape} = await import('./meadow.js')
  const scene = () => landscape($('world'))
  scene()
  window.addEventListener('resize', scene)
  void run(async () => {
    await request()
  })
}
