import {motifs} from './catalog.js'
const palette={o:'#2e2134',h:'#492b36',m:'#744035',l:'#a55b38',j:'#e8954b',s:'#ffce8f',d:'#db815b',w:'#fff2c6',r:'#e94739',v:'#992b36',y:'#ff9040',g:'#227268',a:'#48ad8b',u:'#96d48a',t:'#194953',b:'#3c4661',p:'#202d48',f:'#ba632d',q:'#e5943b',k:'#ffce5a',z:'#673535'}
 const art=(w=56,h=58)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c}
 const bg=art(),land=bg.getContext('2d')
 function scene(){
  let n=573
  const rand=()=>((n=n*16807%2147483647)/2147483647)
  const rect=(col,x,y,w,h)=>{land.fillStyle=col;land.fillRect(x,y,w,h)}
  ;['#74bbb9','#86c9bf','#a2d9c6','#cce7c6','#fae5b0'].forEach((c,i)=>rect(c,0,i*8,56,10))
  for(const [x,y,w] of [[-1,11,13],[39,6,17],[45,17,17],[4,21,11]]){
   rect('#e7f0cc',x,y,w,2);rect('#fff5d9',x+3,y-2,w-6,3);rect('#fff5d9',x+5,y-3,4,2)
  }
  for(let x=0;x<56;x++){
   let u=Math.round(28+5*Math.sin(x*.22-2)+3*Math.cos(x*.5))
   rect('#85c1a7',x,u,1,58-u)
   u=Math.round(32+5*Math.sin(x*.16+4)+2*Math.cos(x*.37))
   rect('#559e90',x,u,1,58-u)
  }
  for(let i=0;i<26;i++){
   const x=Math.floor(rand()*56),y=Math.floor(rand()*8)+30,c=i<16?'#367f79':'#245763'
   for(let k=0;k<5;k++)rect(c,x-k,y+2*k,2*k+1,8)
  }
  rect('#245763',0,43,56,15)
  for(let i=0;i<45;i++)rect('#38746f',Math.floor(rand()*56),43+Math.floor(rand()*15),1+Math.floor(rand()*6),1)
  for(let i=0;i<7;i++){
   let w=[12,18,21,23,21,18,12][i]
   rect('#203c50',28-w,47+i*2,2*w,2)
   rect('#865637',28-w,45+i*2,2*w,2)
   rect('#558748',28-w,43+i*2,2*w,2)
   rect('#9cc96a',28-w,41+i*2,2*w,2)
   rect('#c5dc77',28-w,40+i*2,2*w,2)
  }
  for(let i=0;i<125;i++){
   const x=Math.floor(rand()*42)-21,y=Math.floor(rand()*13)-6
   if(x*x/450+y*y/39<1)rect(i%3?'#a7ce62':'#e3e585',x+28,y+47,2,1)
  }
  for(const [x,y] of [[9,45],[12,47],[40,50],[44,46],[17,51],[37,42],[15,42]]){
   rect('#568847',x,y,1,2);rect('#689441',x-1,y+1,3,1);rect('#fff0bd',x-1,y-1,3,1);rect('#ff9e3a',x,y-1,1,1)
  }
  rect('#699345',16,46,24,3);rect('#527445',19,45,18,5);rect('#426149',21,46,14,3)
 }
 scene()

function shade(color,n) {
 const rgb=parseInt(color.slice(1),16)
 return 'rgb('+[16,8,0].map(i=>Math.min(255,Math.max(0,(rgb>>i&255)+n))).join(',')+')'
}
// Pose coordinates are relative to the vertical centre line (x=28).
// Draw five views, then reflect the finished figure. The held item stays
// with the character's right hand, which changes depth on the far side.
export function poseFor(degrees, frame, hp, mp) {
  const mirror = degrees > 180
  const angle = mirror ? 360 - degrees : degrees
  const view = angle / 45
  const back = angle >= 135, profile = angle === 90, seated = hp < 40
  const breath = frame % (seated ? 22 : 14) < (seated ? 6 : 7) ? 1 : 0
  const waist = seated ? 43 : 33
  const shoulder = waist - 11 + breath
  const head = shoulder - 17 + (mp < 40 ? 1 : 0)
  const center = [0, 2, 4, 2, 0][view]
  const spread = [7, 6, 1, 6, 7][view]
  const reach = seated ? [0, 3, 6, 3, 0][view] : 0
  const limbs = [-1, 1].map(sign => {
    const near = sign < 0
    const depth = profile ? 2 : center ? 1 : 0
    const x = sign * spread
    const hip = sign * (profile ? 1 : 3)
    const foot = hip + reach * 2 + (profile ? 0 : sign * (seated ? 2 : 1))
    return {
      near, x, hip, foot,
      sole: near ? 49 : 49 - depth,
      grip: x + reach + (profile ? 2 : 0),
      hand: shoulder + (seated ? 8 : 10) - (near ? 0 : depth),
      holds: near ? mirror === back : mirror !== back
    }
  })
  return {view, mirror, back, profile, seated, waist, shoulder, head,
    eye: head + 9, center, limbs}
}

// A part has one anchor-relative pixel mask per view. Dots leave the
// previous layer visible. Palette keys are resolved only at draw time.
const fringe = {
  front: [-8, 3, [
    'llljjllllmmmmm..',
    'lljllllmmmmmmmm.',
    'llllmmmmmmhhmmmm',
    'lmmmmmhhhm..hhmm',
    'mmmmhh.hm....hhm',
    'mmhh...h......hm',
    'mh.............h',
  ]],
  diagonal: [-7, 3, [
    'lljjjllllmmmmm.',
    'ljjllllmmmmmmmm',
    'llllmmmmmmmhhmm',
    'llmmmmmhhhh..hm',
    'mmmmhhh.......h',
    'mmhh...........',
    'mh.............',
  ]],
  side: [-3, 3, ['lllllmmmmm.', 'lllmmmmmmmm', 'mmmmmmmmhmm', 'mmmmhhhh.hm', 'mmmh......h', 'mmh........']]
}
const jacket = {
  front: [-5, 1, ['aaauwwuaaa', 'aaugwwguaa', 'aakgwwgkaa', 'aaugwwguaa', 'aaugwwguaa',
    'aakgwwgkaa', 'gaugwwguag', 'ggugwwgugg', 'gggggggggg']],
  diagonal: [-4, 1, ['aaaaauwwua', 'aaaaugwwgu', 'aaaakgwwgk', 'aaaaugwwgu', 'aaaaugwwgu',
    'aaaakgwwgk', 'ggaaugwwgu', 'gggaugwwgg', 'gggggggggg']],
  side: [1, 1, ['aau', 'aau', 'aak', 'aau', 'aau', 'aak', 'gau', 'ggg', 'ggg']],
  rearDiagonal: [-5, 1, ['uuuuuuuaga', 'aaaaaaaaga', 'aaaaaaaaga', 'aaaaaaaaga', 'aaaaaaaaga',
    'aaaaaaaaga', 'aaaaaggaga', 'gggggggggg', 'gggggggggg']],
  rear: [-5, 1, ['uuuuuuuuuu', 'aaaaaaaaaa', 'aaaaaaaaaa', 'aaaaaaaaaa', 'aaaaaaaaaa',
    'gaaaaaaaag', 'gggaaaaggg', 'gggggggggg', 'gggggggggg']]
}
const views = ['front', 'diagonal', 'side', 'rearDiagonal', 'rear']
const pic = art()
const ink = pic.getContext('2d', {willReadFrequently:true})

function drawCharacter(pose, look, equipment, frame, mp, parts, textures, applied) {
  const {back, profile, seated, center, waist, shoulder, head, eye, limbs, view} = pose
  const {hat, eyes:glasses, inner, outer, back:pack, hand, shoes:shoe, neck, bottom} = equipment
  const top = outer || inner
  const {belt, wrist, socks, mask:cover} = equipment
  const hood = outer?.base==='hoodie' && outer.way
  const bare = ['shorts','skirt'].includes(bottom?.base)
  const jeans = parts.jeans || bottom?.color || '#615572'
  const sad = mp < 40, blink = frame % 32 === 3
  const hair = look.rear==='none' ? look.skin : look.hairColor
  const fabric = top?.color || '#9b8790'
  const colors = {...palette,
    s:look.skin, d:shade(look.skin,-40), m:hair, h:shade(hair,-40),
    l:shade(hair,29), j:shade(hair,62), a:fabric, t:shade(fabric,-72),
    u:shade(fabric,43), g:shade(fabric,-34), w:parts.shirt || palette.w,
    b:jeans, i:shade(jeans,27),
    r:neck?.color || palette.r, v:neck ? shade(neck.color,-65) : palette.v,
    y:neck ? shade(neck.color,64) : palette.y}
  ink.clearRect(0,0,56,58)
  function rect(key, x, y, width, height=1) {
    ink.fillStyle = colors[key] || key
    ink.fillRect(28+x,y,width,height)
  }
  // Resample only the nontransparent bounds into this view's anchor box.
  // Drawing at the layer site keeps foreground limbs, brims and straps above it.
  function tile(id,x,y,w,h) {
    const source=textures?.get(id)?.[view]
    if (!source) return
    let l=15,r=0,t=15,b=0
    for(let n=0;n<256;n++) if(source[n*6]!=='.') {
      l=Math.min(l,n%16); r=Math.max(r,n%16)
      t=Math.min(t,n>>4); b=Math.max(b,n>>4)
    }
    for(let dy=0;dy<h;dy++) for(let dx=0;dx<w;dx++) {
      const sx=l+Math.floor((dx+.5)*(r-l+1)/w)
      const sy=t+Math.floor((dy+.5)*(b-t+1)/h)
      const start=6*(sx+sy*16)
      const color=source.slice(start,start+6)
      if(color[0]!=='.') rect('#'+color,x+dx,y+dy,1)
    }
  }
  function mask(part, y) {
    const layer = part[views[view]]
    if (!layer) return
    const [left, top, rows] = layer
    rows.forEach((row, dy) => {
      for (let dx=0; dx<row.length; dx++) {
        if (row[dx] !== '.') rect(row[dx],left+dx,y+top+dy,1)
      }
    })
  }

  function motif(item,x,y,alignBottom=false) {
    const pattern=motifs[item?.base]
    if(!pattern) return false
    const rows=pattern.split('/')
    const local={a:item.color,g:shade(item.color,-56)}
    rows.forEach((row,j)=>{
      for(let i=0;i<row.length;i++) if(row[i]!=='.')
        rect(local[row[i]] || row[i],x+i-(row.length>>1),y+j-(alignBottom?rows.length:0),1)
    })
    return true
  }

  function boot(x, sole) {
    const col = shoe?.color || '#64516b'
    const toe = back ? 0 : profile ? 2 : center ? 1 : 0
    const left = x-3+toe
    const height = shoe?.base==='boots' ? 5 : 3
    const cuff = sole-height
    rect('o',x-3,cuff-1,6,height+1)
    rect(shade(col,-38),x-2,cuff,5,height)
    rect(col,x-2,cuff,4,height-1)
    rect(shade(col,30),x-2,cuff,3)
    if (shoe?.base==='loafer') rect('k',x-1,cuff,2)
    rect('o',left,sole-2,6,3)
    rect(col,left,sole-2,6,2)
    rect(shade(col,49),left+1,sole-2,3)
    rect(shade(col,-40),left,sole-1,6)
    if (shoe?.base === 'sneakers') {
      rect('w',left,sole-1,6)
      rect('w',x,sole-3,2)
    }
    motif(shoe,left+3,sole,true)
    tile(shoe?.material,left,cuff,6,height)
  }
  function leg({hip, foot, sole}) {
    if (seated) {
      // Thigh projects forward, with the knee raised above the hip.
      const y = sole-9
      const start = Math.min(hip,foot)-2, width = Math.abs(foot-hip)+5
      rect('p',start-1,y,width+2,6)
      rect('b',start,y,width,4)
      rect('i',start+1,y,width-2)
      rect('p',foot-3,y+2,6,5)
      rect('b',foot-2,y+1,4,5)
      rect('i',foot-2,y+1,3)
    } else {
      rect('p',hip-3,waist,6,6)
      rect('p',foot-3,waist+5,6,7)
      rect('b',hip-2,waist+2,4,5)
      rect('b',foot-2,waist+6,4,5)
      rect('i',hip-2,waist+3,1,3)
      rect('p',foot,waist+7,2)
      rect('i',foot-2,waist+9,3)
    }
    if (bare || socks || bottom?.way) {
      const start = sole-(seated ? 7 : 9)
      if (bare) rect('s',foot-2,start,4,6)
      if (socks) {
        const h = socks.base==='stocking' ? 8 : 6
        rect(socks.color,foot-2,sole-h,4,h-2)
        rect(shade(socks.color,-34),foot-2,sole-h,4)
      }
      if (bottom?.way) {
        rect('i',foot-3,start,6,2)
        rect(shade(jeans,70),foot-3,start,6)
      }
    }
    if (bottom?.base==='slacks') rect('i',hip,waist+2,1,seated?1:5)
    motif(socks,foot,sole-9)
    if (!['maxi','overalls'].includes(bottom?.base)) motif(bottom,foot,sole-10)
    tile(socks?.material,foot-2,sole-8,4,4)
    tile(bottom?.material,hip-2,seated?sole-9:waist+1,4,seated||bare?4:8)
    boot(foot,sole)
  }
  function backpack() {
    const x = [-6,-11,-11,-9,-6][view], y = shoulder
    const w = profile ? 7 : 12
    const col = pack.color, dark = shade(col,-76), edge = shade(col,-34)
    if (motifs[pack.base]) {
      if(pack.base==='wings') {
        for(const dx of [-9,9]) motif(pack,x+(w>>1)+dx,y)
      } else {
        const cx=x+(w>>1)
        rect(dark,cx-3,y,6,10)
        motif(pack,cx,y+(pack.base==='quiver'?-2:2))
      }
      return
    }
    if (pack.base==='cape') {
      for (let n=0;n<(seated?14:19);n++) {
        const drift = Math.floor(n/4)
        rect(dark,x-drift,y+n,w+drift*2)
        rect(col,x-drift+1,y+n,w+drift*2-2)
        rect(edge,x+2,y+n,2)
        if (n%6===4) rect('k',x-drift+1,y+n,1)
      }
      return
    }
    if (pack.base==='pack') {
      rect(dark,x-1,y+6,9,8)
      rect(col,x,y+6,7,6)
      rect('k',x+2,y+9,3)
      return
    }
    rect('o',x+1,y-1,w-2,13)
    rect('o',x,y,w,11)
    rect(dark,x+1,y,w-2,11)
    rect(edge,x+1,y,w-3,10)
    rect(col,x+1,y,w-2,4)
    rect(shade(col,55),x+2,y,w-4)
    rect(dark,x+1,y+4,w-2)
    rect('o',x+(w>>1)-1,y+3,2,3)
    rect('k',x+(w>>1)-1,y+4,2)
    rect(col,x+1,y+7,w-3,3)
    rect(pack.base==='pack'?'w':'k',x+1,y+7,w-3)
  }
  function torso() {
    const half = profile ? 4 : 6
    rect('t',-half,shoulder-1,half*2,waist-shoulder+2)
    rect('g',-half+1,shoulder,half*2-2,9)
    if (top?.base==='coat' || parts.jacket) {
      const white = colors.w
      colors.w = parts.shirt || inner?.color || white
      mask(parts.jacket || jacket,shoulder)
      colors.w = white
      if (inner && !back && !profile) {
        for (const n of [3,6]) rect('w',center ? 1 : -1,shoulder+n,2)
      }
    } else if (outer) {
      const x = profile ? 3 : center
      const open = outer.base==='jacket' && !outer.way
      rect('a',1-half,shoulder,half*2-2,9)
      if (outer.base==='trench') {
        rect('g',-half-1,shoulder+8,half*2+2,seated?3:6)
        rect('a',-half,shoulder+8,half*2,seated?2:5)
      }
      if (!back) {
        rect('g',x-1,shoulder,2,10)
        if (open) {
          rect(inner?.color || palette.w,x-2,shoulder,4,10)
          if (inner?.base==='sweater') for(const n of [3,6]) rect('w',x-2,shoulder+n,4)
          for(const dx of [-3,2]) rect('u',x+dx,shoulder+1,1,8)
        } else if (outer.base==='hoodie') {
          for (const dx of [-2,2]) rect('w',x+dx,shoulder,1,5)
          rect('g',x-3,shoulder+6,6,3)
        } else {
          for(const n of [2,5,8]) rect('k',x-1,shoulder+n,1)
        }
      } else if (outer.base==='hoodie' && !hood) {
        rect('g',-4,shoulder,8,4)
        rect('u',-2,shoulder+4,4)
      }
    } else {
      rect('a',-half+1,shoulder,half*2-2,8)
      if (top?.base==='sweater') {
        for (const n of [3,6]) rect('w',-half+1,shoulder+n,half*2-2)
      } else if (top?.base==='shirt' && !back) {
        rect('g',center-1,shoulder,1,9)
        for (const n of [2,5,8]) rect('t',center-1,shoulder+n,1)
        for (const dx of [-3,1]) rect('u',center+dx,shoulder,2,3)
      } else if (top?.base==='knit') {
        for (let x=1-half;x<half-1;x+=3) rect('u',x,shoulder+2,1,6)
      } else if (top?.base==='tee' && !back) {
        stamp('.w./www/.w.',center-2,shoulder+3)
      }
    }
    if(top?.base==='poncho'||top?.base==='puffer') rect('a',-half-1,shoulder+4,2*half+2,6)
    if(!back) motif(top,profile?1:center,shoulder+1)
    const width=2*half-2
    if (!outer) tile(inner?.material,1-half,shoulder,width,9)
    else if (outer.base==='jacket' && !outer.way && !back) {
      tile(inner?.material,center-2,shoulder,4,9)
      tile(outer.material,1-half,shoulder,profile?4:3,9)
      if(!profile) tile(outer.material,center+2,shoulder,3,9)
    } else tile(outer.material,1-half,shoulder,width,9)
    if (belt) {
      const y = waist-(seated?5:2)
      rect(belt.color,-half,y,2*half,2)
      if (!back) {
        if (belt.base==='pouch') rect(shade(belt.color,-42),center-4,y,7,4)
        rect('k',center-2,y,3,2)
      }
      motif(belt,center,y)
      tile(belt.material,-half,y,2*half,3)
    }
    if (pack && !back) {
      if (pack.base==='cape') {
        rect(pack.color,-half,shoulder,half*2,2)
        rect('k',center-1,shoulder+1,2,2)
        return
      }
      if (pack.base==='pack') {
        for(let n=0;n<10;n++) rect(pack.color,4-n,shoulder+n,2)
        return
      }
      const straps = profile ? [-3] : center ? [-4,4] : [-5,3]
      for (const x of straps) {
        rect(shade(pack.color,-78),x,shoulder,2,8)
        rect(pack.color,x,shoulder,1,6)
        rect('k',x,shoulder+6,2)
      }
    }
  }
  function arm({x,grip,hand:y,near}) {
    const fabricY = shoulder + (near ? 0 : 1)
    rect('o',x-1,fabricY,3,2)
    rect('o',x-2,fabricY+1,5,y-fabricY-1)
    rect('g',x-2,fabricY+1,4,y-fabricY-2)
    rect('a',x-2,fabricY+1,3,4)
    rect('u',x-2,fabricY+1,2)
    const start = Math.min(x,grip)-2
    rect('t',start,y-4,Math.abs(x-grip)+5,4)
    rect('g',start,y-4,Math.abs(x-grip)+4,2)
    rect('a',grip-2,y-4,3,2)
    if (!outer && (inner?.way || inner?.base==='tee')) {
      rect('d',start,y-4,Math.abs(x-grip)+5,4)
      rect('s',start,y-4,Math.abs(x-grip)+4,3)
      rect(inner.way?'u':'g',x-2,y-5,5)
    }
  }
  function palm({grip,hand:y,holds,near}) {
    if (holds && hand) {
      const edge = near ? -1 : 1
      const itemX = grip + (profile ? 2 : edge*2)
      if (motifs[hand.base]) {
        motif(hand,itemX,y+1,true)
      } else if (hand.base==='wand') {
        rect('#7d4929',itemX,y-7,2,11)
        rect(hand.color,itemX-3,y-7,8,3)
        rect(hand.color,itemX-1,y-9,4,7)
        rect('w',itemX,y-7,2,2)
      } else if (hand.base==='coffee') {
        rect(hand.color,itemX-2,y-4,5,6)
        rect('w',itemX-3,y-5,7,2)
        rect('k',itemX,y-2,2,2)
      } else if (hand.base==='umbrella') {
        rect('o',itemX,y-11,1,15)
        for (let i=0;i<8;i++) rect(i%2?hand.color:shade(hand.color,22),itemX-(i>>1),y-10+i,1+2*(i>>1))
        rect('k',itemX-2,y-5,5)
      } else {
        rect('o',itemX-3,y-4,7,9)
        rect(hand.color,itemX-2,y-3,5,7)
        rect('w',itemX-2,y+3,5)
        rect('k',itemX-1,y-2,3)
      }
    }
    if(holds) tile(hand?.material,grip+(profile?2:near?-2:2)-3,y-6,6,8)
    rect('d',grip-2,y-1,4,3)
    rect('s',grip-1,y-1,3,2)
    if (wrist) {
      rect(wrist.color,grip-2,y-3,4,2)
      if (wrist.base==='glove') {
        rect(wrist.color,grip-2,y-1,4,3)
        rect(shade(wrist.color,46),grip-2,y-2,4)
      } else rect('k',grip-1,y-3,2,2)
      motif(wrist,grip,y-4)
      tile(wrist.material,grip-2,y-3,4,3)
    }
  }
  function scarf() {
    const y = shoulder-2
    if (neck && neck.base!=='scarf') {
      if(!back && motif(neck,center,y+2)) return
      if (back) rect('r',-4,y+1,8)
      else if (neck.base==='tie') {
        rect('v',center-1,y+2,2,8)
        rect('r',center-2,y+2,4,3)
      } else {
        for (let n=0;n<4;n++) for (const sign of [-1,1]) rect('r',center+sign*(4-n),y+n+2,1)
        rect('k',center-1,y+6,3,2)
      }
      return
    }
    if (view !== 4 && !neck?.way) {
      rect('v',-11,y+1,7,3)
      rect('r',-11,y+1,6,2)
      rect('v',-15,y+2,5,3)
      rect('r',-15,y+2,5,2)
      rect('y',-14,y+2,3)
      rect('r',-14,y+4,2)
    }
    rect('v',-6,y,12,4)
    rect('r',-6,y,12,3)
    rect('y',-5,y,8)
    rect('v',-6,y+2,3)
    rect('r',-5,y+3,4)
  }
  function rearHair() {
    // Layer tied hair behind the head, offset towards the nape when turning.
    const style = look.rear
    const shift = profile ? -9 : center ? -5 : 0
    const locks = (x,y,w,h,braid=false) => {
      for (let n=0; n<h; n++) {
        const dx = (braid ? (n>>1)%2 : look.texture==='straight' ? 0 : Math.round(Math.sin(n*.65)))
        const left = x + dx + (n===h-1 ? 1 : 0)
        const width = n===h-1 ? w-2 : w
        rect('h', left, head+y+n, width)
        if (n<h-1 && (!braid || n%3)) rect('m',left+1,head+y+n,w-2)
        if (n%6<3) rect('l',left+1,head+y+n,1)
      }
    }
    if (style==='bun') {
      locks(shift-4,hat ? 2 : -2,8,7)
      rect('j',shift-2,head+(hat ? 3 : -1),4)
    } else if (style==='pony' || style==='low' || style==='braid') {
      const high = style==='pony'
      const x = shift + (center ? -3 : 0)
      const y = high ? 3 : 11
      locks(x-3,y,high ? 7 : 5,high ? 16 : 13,style==='braid')
      rect('k',x-3,head+y+1,5)
    } else if (style==='twins' || style==='braids') {
      for (const x of profile ? [-11] : [-10,6]) locks(x,style==='twins'?5:10,5,15,style==='braids')
    } else if (style==='fluffy') {
      for (const x of [-10,-6,1,5]) locks(x,4,5,10)
    } else if (['bob','long','shoulder'].includes(style)) {
      const length = {bob:10,long:18,shoulder:14}[style]
      locks(profile ? -10 : -9,7,back ? 18 : 5,length)
      if (!profile && !back) locks(5,7,4,length)
    }
  }
  function hairBase() {
    rearHair()
    rect('h',-5,head+1,10,15)
    rect('h',-7,head+2,14,13)
    rect('h',-8,head+4,16,10)
    rect('m',-5,head+1,10,12)
    rect('m',-7,head+3,14,10)
    rect('m',-8,head+6,16,5)
    rect('l',-5,head+2,7)
    rect('l',-6,head+3,5,2)
    rect('j',-5,head+3,3)
    rect('l',-7,head+5,2,4)
    if (look.rear==='none') {
      Object.assign(colors,{m:look.hairColor,h:shade(look.hairColor,-40),l:shade(look.hairColor,29),j:shade(look.hairColor,62)})
      return
    }
    if (!hat) {
      rect('h',-4,head-1,3,2)
      rect('m',-3,head,4,2)
      rect('m',-5,head,1)
    }
    if (look.texture==='wave') {
      for (const x of [-8,-3,3]) {
        rect('l',x,head+4,4)
        rect('m',x+2,head+5,3)
        rect('h',x-1,head+6,2)
      }
    }
    if (look.texture==='curly') {
      for (const x of [-9,-5,-1,3,6]) {
        const y = head + (Math.abs(x)>5 ? 4 : 1)
        rect('h',x,y,4,4)
        rect('m',x,y,3,3)
        rect('l',x,y,2)
        rect('j',x+1,y,1)
      }
    }
    if (back) {
      rect('h',-7,head+12,14,3)
      rect('m',-5,head+11,3,3)
      rect('m',1,head+12,4,2)
      rect('l',4,head+7,2,3)
      if (look.rear==='long') rect('m',-5,head+15,11,6)
    }
  }
  function frontHair(left,end) {
    const {fringe:style, sides} = look
    if (parts.fringe || style==='sweep') mask(parts.fringe || fringe,head)
    else if (style!=='none') {
      const edge = {
        blunt:[8], parted:[8,8,7,7,6,5,4,4,5,6,7,7,8,8],
        wispy:[8,7,5,7,8,6,5], crest:[6,6,5,4,3,4,5],
        locks:[8,7,6,8,7,5], arch:[8,8,7,7,6,6,6,6,6,6,7,7,8,8],
        curl:[7,8,8,7], short:[6]
      }[style]
      for (let x=left;x<end;x++) {
        const h = edge[(x-left+(profile?6:0))%edge.length]
        rect('m',x,head+3,1,h-3)
        rect('h',x,head+h,1)
        if ((x+8)%4<2) rect('l',x,head+4,1)
      }
      if (style==='crest' && !hat) {
        rect('m',0,head-1,5,3)
        rect('l',3,head-2,3,2)
      }
    }
    if (sides==='none') return
    const length = {short:5,long:12,tapered:8,waves:10,tufts:6}[sides]
    for (const sign of center ? [-1] : [-1,1]) {
      const x = sign===1 ? end-1 : left-1
      for (let n=0;n<length;n++) {
        const dx = sides==='waves' ? Math.round(Math.sin(n)) : sides==='tufts' && n>3 ? sign*2 : 0
        rect('h',x+dx,head+7+n,2)
        if (n<length-2) rect('m',x+dx,head+7+n,sides==='tapered' && n<3 ? 3 : 1)
      }
    }
  }
  function ear(x) {
    const w = look.ears==='wide' ? 4 : 3
    const h = look.ears==='small' ? 3 : 4
    rect('d',x-w+1,eye+1,w,h)
    rect('s',x-w+1,eye+1,w-1,h-1)
    if (look.ears==='point') rect('s',x-3,eye,2,2)
    if (look.ears==='round') rect('d',x-1,eye+2,1)
  }
  function stamp(pattern,x,y,flip=false) {
    pattern.split('/').forEach((row,dy)=>{
      for(let i=0;i<row.length;i++) {
        if (row[i]!=='.') rect(row[i],x+(flip ? row.length-1-i : i),y+dy,1)
      }
    })
  }
  function drawEye(x,flip) {
    const brow = {flat:'hhh',thin:'mmm',bold:'hhh/hhh',arch:'.hh/h..',up:'h../.hh',
      down:'..h/hh.',short:'hh',split:'h.h'}
    stamp(brow[look.brows],x-1,eye-2,flip)
    if (blink || sad) rect('o',x,eye+2,2)
    else {
      const shapes = {
        bright:'wo/oo/oo/mo',almond:'.oo/owo/.oo',round:'.o./owo/ooo/.o.',
        narrow:'.../ooo/.mo',dot:'.../.o./.o.',up:'o../owo/.oo',
        down:'..o/owo/oo.',star:'owo/wow/owo/.o.',soft:'.../.oo/o.m',wide:'ooo/wwo/ooo/omo'
      }
      const shape = shapes[look.eyes]
      stamp(shape,x-(look.eyes==='bright'?0:1),eye,flip)
    }
    rect('d',x-1,eye+4,3)
  }
  function expression(x,left,end,chin) {
    const nose = {none:'.',dot:'d',bridge:'d/d',button:'dd/.d'}
    stamp(nose[look.nose],x,eye+2)
    const lips = {small:'oo',line:'ooo',bow:'o.o/.o.',open:'ooo/oro',pout:'rr',wide:'oooo'}
    const mouth = lips[look.mouth]
    const w = mouth.split('/')[0].length
    const start = x-Math.floor(w/2)
    if (look.beard==='full' || look.beard==='chin') {
      rect(look.hairColor,left,chin-1,end-left,2)
      if (look.beard==='full') {
        rect('h',left,chin-4,2,4)
        rect('h',end-2,chin-4,2,4)
      }
    } else if (look.beard==='goatee') stamp('mmm/.h.',x-1,chin)
    else if (look.beard==='moustache') stamp('.mm.mm./mh...hm',x-3,eye+4)
    else if (look.beard==='stubble') stamp('h.h.h.h/.m.m.m.',x-3,chin-1)
    stamp(mouth,start,eye+5)
    if (mp>=65 || sad) {
      rect('o',start-1,eye+(sad?6:4),1)
      if (!profile) rect('o',start+w,eye+(sad?6:4),1)
    }
    const marks = {none:'.',freckles:'z.z/.z.',mole:'h',blush:'yy',scar:'..z/.z./z..',
      bandage:'www/wyw',star:'.k./kkk/.k.',dots:'rk',whiskers:'hh/.../hh',dimple:'d/.d'}
    stamp(marks[look.detail],profile ? 2 : center ? -4 : -6,eye+4)
  }
  function face() {
    if (back) {
      if (center) ear(8)
      return
    }
    const left = profile ? 1 : center ? -5 : -7
    const end = center ? 8 : 7
    const inset = {round:2,long:2,square:0,oval:1,heart:3}[look.face]
    const chin = head+(['long','oval'].includes(look.face) ? 17 : 16)
    rect('d',left,head+5,end-left,10)
    rect('s',left+1,head+7,end-left-1,8)
    const jaw = Math.min(inset,profile ? 1 : 3)
    rect('d',left+jaw,head+15,end-left-2*jaw,chin-head-14)
    rect('s',left+jaw,head+15,end-left-2*jaw,chin-head-15)
    if (profile) rect('s',8,eye+2,1,2)
    ear(left)
    if (!center) ear(end+1)
    frontHair(left,end)
    tile(applied?.fringe,left,head+3,end-left,6)
    tile(applied?.sides,left-1,head+6,3,8)
    if (!center) tile(applied?.sides,end-2,head+6,3,8)
    tile(applied?.ears,left-3,eye,3,4)
    tile(applied?.face,left,head+6,end-left,10)
    const eyes = profile ? [5] : center ? [-2,5] : [-5,3]
    eyes.forEach((x,i)=>drawEye(x,i===1))
    for (const x of eyes) {
      tile(applied?.brows,x-1,eye-2,3,2)
      if (!blink && !sad) tile(applied?.eyes,x-1,eye,3,4)
    }
    expression(profile ? 6 : center ? 2 : 0,left+jaw,end-jaw,chin)
    const mid=profile?6:center
    tile(applied?.nose,mid,eye+2,2,2)
    tile(applied?.beard,left+jaw,eye+5,end-left-2*jaw,4)
    tile(applied?.mouth,mid-1,eye+5,3,2)
    tile(applied?.detail,left+1,eye+4,3,3)
    if (cover) {
      const y = eye+(cover.way?7:4)
      if (motifs[cover.base]) {
        motif(cover,cover.base==='starPatch'?left+2:mid,y)
      } else if (cover.base==='patch') {
        rect(cover.color,left+1,y,5,2)
        rect('w',left+3,y,1,2)
      } else {
        rect(shade(cover.color,-38),left,y,end-left,4)
        rect(cover.color,left+1,y,end-left-1,3)
        rect('w',left+2,y+1,end-left-3)
      }
    }
    tile(cover?.material,left,eye+(cover?.way?7:4),end-left,4)
    if (glasses) {
      const col = glasses.color
      if(motif(glasses,glasses.base==='monocle'?eyes[0]:mid,eye)) {
        tile(glasses.material,left,eye-1,end-left,6)
        return
      }
      if (glasses.way) {
        rect(col,left,head+4,end-left,2)
        for(const x of eyes) {
          rect(col,x-2,head+2,6,4)
          rect('w',x-1,head+2,2)
        }
        tile(glasses.material,left,head+2,end-left,4)
        return
      }
      rect(col,left-1,eye+1,eyes[0]-left,1)
      if (!profile) rect(col,eyes[0]+3,eye+1,eyes[1]-eyes[0]-4)
      for (const x of eyes) {
        if (glasses.base==='square') {
          rect(col,x-2,eye-1,6)
          rect(col,x-2,eye+4,6)
        }
        rect(col,x-1,eye-1,4)
        rect(col,x-1,eye+4,4)
        rect(col,x-2,eye,1,4)
        rect(col,x+3,eye,1,4)
        if (glasses.base==='shades') {
          rect(col,x-1,eye,4,4)
          rect('w',x-1,eye,2)
        }
      }
      tile(glasses.material,left,eye-1,end-left,6)
    }
  }
  function headwear() {
    const col = hat.color
    if (motifs[hat.base]) {
      if(hat.base==='straw') rect(col,-12,head+4,24,2)
      else if(hat.base==='topHat') rect(col,-9,head+3,18,2)
      else rect(col,-7,head+1,14)
      motif(hat,hat.base==='bow'?-5:0,head+(hat.base==='straw'?0:-2))
      return
    }
    if (hat.base==='crown') {
      rect(col,-7,head,14,4)
      for (const x of [-7,-1,5]) rect(col,x,head-2,2,3)
      rect('w',-7,head+2,14)
      rect('r',-1,head+1,3,2)
    } else if (hat.base==='beret') {
      rect(col,-10,head+1,18,4)
      rect(col,-7,head-1,12,3)
      rect(shade(col,-39),-8,head+5,16,2)
      rect('k',-6,head+2,3,2)
    } else if (hat.base==='beanie') {
      rect(col,-7,head,14,6)
      rect(col,-2,head-3,4,4)
      rect(shade(col,48),-9,head+4,18,3)
      for(let x=-8;x<9;x+=3) rect(col,x,head+5,1,2)
    } else {
      rect(col,-8,head+2,16,4)
      rect(col,-6,head,12,5)
      rect(col,-3,head-1,6)
      rect(shade(col,36),-5,head+1,5)
      rect(shade(col,-46),-8,head+5,16,2)
      if (back === !!hat.way) {
        rect(col,center ? (back?-13:0) : -9,head+6,center ? 13 : 18,2)
        rect('w',center*2-1,head+2,3,2)
      } else {
        if (center) rect(col,back?5:-13,head+6,8,2)
        rect('h',-3-center,head+4,6,2)
        rect('k',-1-center,head+6,2)
      }
    }
  }

  const [near, far] = limbs
  function drawPack() {
    backpack()
    tile(pack.material,[-6,-11,-11,-9,-6][view],shoulder,profile?7:12,11)
  }
  if (pack && !back) drawPack()
  const hiddenArm = profile || view===3
  if (hiddenArm) {
    arm(far)
    palm(far)
  }
  if (!seated || back) {
    leg(far)
    leg(near)
  }
  torso()
  if (seated && !back) {
    leg(far)
    leg(near)
  }
  if (bottom?.base==='overalls') motif(bottom,center,waist-5)
  if (bottom?.base==='maxi') {
    rect('b',-7,waist,14,seated?4:11)
    motif(bottom,0,waist+(seated?1:7))
  }
  if (bottom?.base==='skirt') {
    const y = seated ? waist-3 : waist
    for (let n=0;n<(seated?4:7);n++) {
      const half = (profile?4:6)+(n>>1)
      rect('b',-half,y+n,2*half)
      for(let x=-half;x<half;x+=3) rect('i',x,y+n,1)
    }
  }
  if (!hiddenArm) arm(far)
  arm(near)
  if (parts.scarf ?? neck) scarf()
  tile(neck?.material,-5,shoulder,10,4)
  if (!hiddenArm) palm(far)
  palm(near)
  if (pack && back) drawPack()
  hairBase()
  tile(applied?.rear,-8,head,16,16)
  tile(applied?.texture,-7,head,14,6)
  face()
  if (hat) headwear()
  tile(hat?.material,-8,head-1,16,7)
  if (hood) {
    rect('g',-9,head,18,5)
    rect('a',-7,head-2,14,6)
    rect('u',-5,head-1,7)
    rect('a',-10,head+3,4,15)
    if (!center || back) rect('a',6,head+3,4,15)
    if (back) rect('a',-8,head+3,16,15)
    if (hat?.base==='cap' && !hat.way && !back) rect(hat.color,center?0:-8,head+6,center?13:16,2)
  }
}

export function sprite(canvas,degrees,frame,state,equipment,parts={}) {
  const {look,hp,mp}=state
  const happy=mp>=65, sad=mp<40, blink=frame%32===3
  const pose=poseFor(degrees,frame,hp,mp)
  drawCharacter(pose,look,equipment,frame,mp,parts,state.textures,state.parts)
  const stage=canvas.getContext('2d')
  stage.save()
  if(canvas.width===72){
   // Extend only the landscape for the wide home card. Portraits stay square.
   stage.save()
   stage.translate(72,0);stage.scale(-1,1)
   stage.drawImage(bg,0,0,8,58,64,0,8,58)
   stage.drawImage(bg,48,0,8,58,0,0,8,58)
   stage.restore()
   stage.translate(8,0)
  }
  stage.drawImage(bg,0,0)
  if(happy&&!blink){
   stage.fillStyle='#fff9bc'
   for(const [x,y] of [[6,17],[47,11],[42,29]]){
    const n=frame%15<7?1:0;stage.fillRect(x-n,y,1+2*n,1);stage.fillRect(x,y-n,1,1+2*n)
   }
  }
  if(sad){stage.fillStyle='#5ca5e0';stage.fillRect(42,16,2,4);stage.fillRect(41,18,4,2)}
  const data=ink.getImageData(0,0,56,58).data
  stage.save();if(pose.mirror){stage.translate(56,0);stage.scale(-1,1)}
  stage.fillStyle=palette.o
  for(let i=3;i<data.length;i+=4)if(data[i]){let x=(i>>2)%56,y=Math.floor(i/224);stage.fillRect(x-1,y,3,1);stage.fillRect(x,y-1,1,3)}
  stage.drawImage(pic,0,0);stage.restore()
  stage.restore()
 }
