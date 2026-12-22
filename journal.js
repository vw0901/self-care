import {randomUUID} from 'node:crypto';
import {defaultEquipment, defaultLook} from './desktop/renderer/catalog.js';

export function check(ok, message = '输入内容有误') {
  if (!ok) throw Object.assign(new Error(message), {status: 400});
}

export function clean(s, max = 200) {
  check(typeof s === 'string' && s.trim().length <= max);
  return s.trim();
}

export const clamp = (n, max = 100) => Math.min(max, Math.max(0, n));

export function day(date = new Date(), offset = 0) {
  const d = new Date(date);
  d.setDate(d.getDate() + offset);
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0')
  ].join('-');
}

export function initial() {
  return {
    formatVersion: 2,
    name: '小满',
    gender: '未设置',
    photo: '',
    hp: 70,
    mp: 70,
    method: '',
    baseEvents: [],
    money: 0,
    daily: 240,
    left: 240,
    date: day(),
    look: {...defaultLook},
    equipped: {...defaultEquipment},
    items: [],
    logs: [],
    settings: {url: '', model: '', separate: false, visionUrl: '', visionModel: '', online: false,
      visionEnabled:false, imageEnabled:false, imageSeparate:false, imageUrl:'', imageModel:''}
  };
}

export function roll(s, today = day()) {
  if (s.date !== today) {
    s.date = today;
    s.left = s.daily;
  }
}

export function assess(answers) {
  check(Array.isArray(answers) && answers.length === 4 && answers.every(x => [20, 40, 60, 80, 100].includes(x)));
  return {hp: (answers[0] + answers[1]) / 2, mp: (answers[2] + answers[3]) / 2};
}

const rules = [
  [/失眠|没睡好|睡不好|熬夜|通宵|睡眠不足|只睡/, '熬夜', -12, -7],
  [/午睡|小睡|午休|睡了个午觉|眯了/, '午睡', 6, 4],
  [/睡觉|休息|睡得|睡了|早睡|补觉|睡饱|睡醒/, '睡眠', 10, 6],
  [/感冒|生病|发烧|头疼|头痛|不舒服|受伤|[腿膝腰胃].{0,2}[痛疼]/, '不适', -10, -4],
  [/跑步|晨跑|夜跑|跑了|慢跑|长跑/, '跑步', -6, 5],
  [/爬山|徒步|登山/, '爬山', -12, 8],
  [/运动|健身|锻炼|骑行|游泳|羽毛球|篮球|足球|网球|乒乓球|打球|瑜伽/, '运动', -6, 4],
  [/散步|遛狗|走路/, '散步', -2, 5],
  [/加班|工作|上班|开会|学习|复习|考试/, '工作学习', -4, -8],
  [/早餐|早饭/, '早餐', 5, 2],
  [/午餐|午饭/, '午饭', 6, 2],
  [/晚餐|晚饭/, '晚饭', 6, 2],
  [/吃饭|吃了|吃东西|美食/, '进食', 5, 3],
  [/喝水|喝了水/, '喝水', 2, 1],
  [/压力|不开心|焦虑|难过|生气|心烦|沮丧|吵架|低落|烦躁|崩溃|伤心/, '心情低落', 0, -10],
  [/很累|疲惫|累死|好累|累得/, '疲惫', -6, -3],
  [/朋友|聊天|聚会|约会/, '社交', 0, 8],
  [/游戏|娱乐|电影|音乐|看书|阅读|追剧|放松|开心|高兴|快乐/, '放松', 0, 7],
  [/咖啡|奶茶/, '饮品', 0, 3]
];

const unitPlaces = {十: 1, 百: 2, 千: 3, 万: 4};
const digits = s => s.replace(/[零一二三四五六七八九]/g, c => '零一二三四五六七八九'.indexOf(c));

function numbers(t) {
  // Normalize grouped numbers before commas are used to separate events.
  const text = t.replaceAll('两', '二')
    .replace(/(?<![\d.])\d{1,3}(?:,\d{3})+(?!\d)/g, m => m.replaceAll(',', ''))
    .replace(/(?<=[\d零一二三四五六七八九])[ \t]+(?=[十百千万])/g, '')
    .replace(/[\d零一二三四五六七八九]+点[\d零一二三四五六七八九]+(?=[十百千万]?\s*(?:元|块|个?小时))/g,
      m => digits(m).replace('点', '.'));
  return text.replace(
    /(?<![\d.])[\d零一二三四五六七八九十百千万]+(?=\s*个?半?(小时|分钟?|块|元|公里|千米|次|点))/g,
    m => {
      const value = digits(m);
      if (/^\d+$/.test(value)) return value;
      let total = 0, part = '';
      for (const c of value) {
        if (!unitPlaces[c]) {
          part += c;
          continue;
        }
        // 万 scales the whole preceding group, including its tens and hundreds.
        const unit = 10 ** unitPlaces[c];
        if (c === '万') total = (total + Number(part || (total ? 0 : 1))) * unit;
        else total += Number(part || 1) * unit;
        part = '';
      }
      return String(total + Number(part));
    }
  );
}

function resources(t) {
  const amount = t.match(/(?<![\d.])(\d+(?:\.\d+)?)\s*([十百千万]?)(?:块|元)/) ||
    t.match(/(?:[¥￥]|(?:花费?|消费|支出|收入|支付|付款|赚|收到|付|工资|红包)了?)\s*(\d+(?:\.\d+)?)([十百千万]?)(?![\d.]|\s*[个小时分公里米十百千万杯份本件次天周])/);
  // Shift the decimal point before conversion to avoid rounding or dropping fractional cents.
  const cents = amount ? Number(amount[1] + 'e' + (2 + (unitPlaces[amount[2]] ?? 0))) : 0;
  const money = Number.isSafeInteger(cents) && cents > 0 && cents <= 1e11
    ? (/收入|赚|收到|工资|进账|退款|奖金/.test(t) ? cents : -cents) : 0;
  const hours = t.match(/(\d+(?:\.\d+)?)\s*个?(半)?小时/);
  const minutes = Math.round(
    (hours ? Number(hours[1]) * 60 + (hours[2] ? 30 : 0) : /半个?小时/.test(t) ? 30 : 0) +
    Number(t.match(/(\d+)\s*分钟/)?.[1] || 0)
  );
  return {money, minutes: minutes <= 1440 ? minutes : 0};
}

const partOf = t => t.match(/凌晨|清晨|早上|上午|中午|下午|傍晚|晚上|昨晚|早晨|早饭|晨跑|夜跑/)?.[0]
  ?.replace(/早上|早晨|清晨|晨跑|早饭/, '上午')
  .replace(/昨晚|夜跑/, '晚上') || '';

const simplify = t => numbers(t).replace(/今天|昨天|昨日|早上|上午|中午|下午|晚上|刚才|刚刚|又|我|了|还|[的是呀啊\s。，！]/g, '');

export function history(s, exclude) {
  const rows = [...s.baseEvents];
  for (const l of s.logs) {
    if (l.id === exclude) continue;
    for (const e of l.events) {
      if (e.state === 'new') rows.push({id: e.id, date: e.date, part: e.part, summary: e.summary, kind: e.kind});
    }
  }
  return rows;
}

export function offline(s, text, exclude) {
  const prior = history(s, exclude);
  const events = [];
  let date = s.date;
  let part = '';
  const parts = numbers(text)
    .split(/[。；;，,！!\n]+|(?:然后|之后|接着|并且)|(?=又(?:去|跑|买|吃|喝)|下午|中午|晚上|上午)/)
    .filter(t => t.trim());
  for (let t of parts) {
    t = t.trim();
    if (/昨天|昨日|昨晚/.test(t)) date = day(s.date + 'T12:00:00', -1);
    if (/今天|今日|刚才|刚刚/.test(t)) {
      date = s.date;
      part = '';
    }
    part = partOf(t) || part;
    if (/没(?:有)?(?:去|再)?(跑|运动|买|花|吃|工作|加班)|计划|准备去|打算|明天/.test(t)) continue;
    const {money, minutes} = resources(t);
    const rule = rules.find(([re]) => re.test(t));
    if (!rule && !money && !minutes) continue;
    const [, kind, hp, mp] = rule || [null, '资源', 0, 0];
    const matching = prior.filter(e => e.date === date && (
      (e.kind === kind && kind !== '资源') ||
      simplify(e.summary) === simplify(t) ||
      (kind === '运动' && ['跑步', '爬山'].includes(e.kind))
    ));
    const prev = matching.findLast(e => !part || !e.part || e.part === part);
    const again = /又|再次|第二次|第2次|另外一次/.test(t);
    const review = /回顾|总结|一共|总共|之前|刚说过|提过/.test(t) || (/次/.test(t) && matching.length);
    let state = 'new';
    if (!again && review && matching.length) {
      state = 'repeat';
    } else if (!again && prev) {
      const same = simplify(prev.summary) === simplify(t);
      const previous = resources(prev.summary);
      const sameActivity = kind === '运动' && ['跑步', '爬山'].includes(prev.kind);
      const sameCost = previous.money === money && previous.minutes === minutes;
      state = part && prev.part === part && sameCost && (same || sameActivity) ? 'repeat' : 'ask';
    }
    const e = {
      summary: t.slice(0, 160),
      date,
      part,
      kind,
      hp,
      mp,
      money,
      minutes,
      state,
      match: prev?.summary || matching.at(-1)?.summary || ''
    };
    events.push(e);
    if (state === 'new') prior.push(e);
  }
  return events;
}

function apply(s, e, old = {}) {
  for (const stat of ['hp', 'mp']) {
    const before = s[stat];
    const base = old[stat] || 0;
    const raw = 'requested_' + stat;
    e[raw] = e[stat];
    const last = old[raw] ?? base;
    s[stat] = clamp(before + (e[stat] === last ? 0 : e[stat] - base));
    e[stat] = s[stat] - before + base;
  }
}

export function record(s, {text, id, source, events, editing = false, at = Date.now()}) {
  const old = s.logs.find(l => l.id === id);
  check(editing ? !!old : !old, '记录已保存，请刷新');
  if (old && old.text === text && old.source !== 'pending') return;
  const log = {
    id,
    text,
    source,
    at: old?.at ?? at,
    events: [],
    hp: 0,
    mp: 0,
    paid: old?.paid || 0,
    spent: old?.spent || 0
  };
  for (const e of events) {
    e.id = randomUUID();
    log.events.push(e);
    if (e.state === 'new') {
      log.hp += e.hp;
      log.mp += e.mp;
    }
  }
  // Apply just the revision difference, including the original clipping at the bounds.
  apply(s, log, old);
  if (old) s.logs[s.logs.indexOf(old)] = log;
  else s.logs.push(log);
  pending(log);
}

function pending(l) {
  const live = l.events.filter(e => e.state === 'new');
  l.money = live.reduce((n, e) => n + e.money, 0) - l.paid;
  l.minutes = live.reduce((n, e) => n + e.minutes, 0) - l.spent;
  l.ticket = randomUUID();
}

export function resolve(s, a) {
  const l = s.logs.find(l => l.id === a.id);
  check(l && l.ticket === a.ticket, '该记录已更新，请刷新');
  if (a.event) {
    const e = l.events.find(e => e.id === a.event);
    check(e?.state === 'ask', '这件事已处理');
    e.state = a.another ? 'new' : 'repeat';
    if (a.another) {
      const delta = {hp: e.hp, mp: e.mp};
      apply(s, delta);
      l.hp += delta.hp;
      l.mp += delta.mp;
      l.requested_hp += e.hp;
      l.requested_mp += e.mp;
    }
    pending(l);
  } else {
    check((l.money || l.minutes) && !l.events.some(e => e.state === 'ask'), '请先确认是否重复');
    if (a.money) {
      s.money += l.money;
      l.paid += l.money;
    }
    if (a.minutes) {
      s.left = clamp(s.left - l.minutes, s.daily);
      l.spent += l.minutes;
    }
    l.money = 0;
    l.minutes = 0;
    l.ticket = randomUUID();
  }
}
