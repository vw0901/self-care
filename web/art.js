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
export function sprite(canvas,degrees,frame,state,equipment){
  const {look,hp,mp}=state
  const [hat,glasses,shirt,pack,hand,shoe]=equipment
  const tired=hp<40, happy=mp>=65, sad=mp<40
  const blink=frame%32===3, bob=frame%(tired?22:14)<(tired?6:7)?1:0
  const colors={...palette,s:look.skin,d:shade(look.skin,-44),m:look.hairColor,h:shade(look.hairColor,-37),l:shade(look.hairColor,26),j:shade(look.hairColor,66)}
  const garment=shirt?.color||'#9b8790'
  Object.assign(colors,{a:garment,t:shade(garment,-75),u:shade(garment,46),g:shade(garment,-32)})
  if(pack)Object.assign(colors,{q:pack.color,f:shade(pack.color,-34),k:shade(pack.color,64),z:shade(pack.color,-81)})

  const stage=canvas.getContext("2d"),pic=art(),p=pic.getContext('2d')
  const side=degrees>180?360-degrees:degrees
  const back=side>=135,profile=side===90,diagonal=side===45||side===135
  const R=(k,x,y,w,h=1)=>{p.fillStyle=colors[k]||k;p.fillRect(28+x,7+y,w,h)}
  const stack=(k,x,y,rows)=>rows.forEach(([offset,w,h=1])=>{R(k,x+offset,y,w,h);y+=h})
  function bag(x,y,w){
   R('o',x+1,y-1,w-2,14);R('o',x,y,w,12)
   R('z',x+1,y,w-2,12);R('f',x+1,y+1,w-3,10)
   R('q',x+1,y,w-2,4);R('k',x+2,y,w-4)
   R('z',x+1,y+4,w-2);R('z',x+2,y+7,w-4,4)
   R('q',x+2,y+7,w-5,3);R('k',x+3,y+7,w-6)
   const a=x+Math.floor(w/2)-1
   R('z',a,y+3,2,4);R('k',a,y+4,2,2);if(pack.base==='pack')R('w',x+1,y+8,w-2,2)
  }
  function boot(x,y){
   const col=shoe?.color||'#64516b'
   R('p',x,y,5,7);R('b',x+1,y,3,3);R(shade(col,-42),x-1,y+4,6,3)
   R(col,x,y+5,profile?7:6,3);R('o',x-1,y+8,7)
   R(shade(col,35),x,y+4,5);R(shade(col,70),x+1,y+5,2)
   if(shoe?.base==='sneakers'){R('w',x,y+7,6);R('w',x+1,y+5,3)}
  }
  if(tired){boot(-8,31);boot(3,31);R('b',-7,33,14,3)}
  else {boot(diagonal?1:profile?-1:1,30);boot(profile?-4:-6,diagonal||profile?31:30)}
  p.translate(0,tired?5:bob)
  if(!back&&side&&pack)bag(profile?-11:-10,21,8)
  R('t',-6,19,12,13);R('g',-5,20,11,11);R('a',-3,21,8,9)
  const center=diagonal?2:0
  if(!back&&!profile){
   R('t',center,23,1,8);R('u',center+1,23,1,7)
   R('k',center,25,1);R('k',center,28,1)
   if(pack)for(const x of [center-5,5]){R('z',x,22,2,6);R('q',x,23,1,4);R('k',x,26,2,1)}
  }
  function sleeve(x){
   R('o',x,22,5,9);R('g',x,22,4,7);R('a',x,22,3,5);R('u',x,22,2)
   R('t',x,28,5,2);R('s',x+1,30,3,2);R('d',x+3,30,1,2)
  }
  if(!profile){sleeve(-9);sleeve(diagonal?4:5)}else{sleeve(-3);if(pack){R('z',-4,21,2,8);R('q',-3,22,1,6)}}
  if(shirt?.base==='sweater'){R('w',-5,26,10,2);R('g',-2,26,4,2)}
  if(hand){
   const x=profile?1:-11
   if(hand.base==='wand'){
    R('#7d4929',x,23,1,11);R(hand.color,x-2,21,5,3);R(hand.color,x,20,1,5);R('w',x,21,1)
   }else{
    R('o',x,27,7,8);R('w',x+1,28,5,6);R(hand.color,x+1,27,5,6);R('k',x+2,29,3)
   }
  }
  R('v',-7,18,14,5);R('r',-7,18,15,3);R('y',-5,19,12);R('r',-4,21,10)
  if(back&&pack)bag(diagonal?-5:-7,21,14)
  if(side!==180){
   R('v',-9,20,5,3);R('r',-12,21,5,3);R('v',-15,22,4,4);R('y',-12,21,4)
   R('r',-15,22,4,2);R('r',-16,24,2,2);R('y',-14,22,1,2)
  }
  p.translate(0,sad?1:0)
  if(look.hair==='long'){R('h',-10,10,back?20:6,13);R('m',-9,11,4,12);R('l',-9,12,1,8);if(!side)R('h',7,10,3,13)}
  if(look.hair==='curly'){for(let i=-11;i<10;i+=4)R('h',i,5+Math.abs(i)%3,4,7)}
  if(look.hair==='bald'){colors.h=shade(look.skin,-30);colors.m=look.skin;colors.l=look.skin;colors.j=shade(look.skin,20)}
  stack('h',0,1,[[-5,10],[-7,14],[-9,18,2],[-10,20,2],[-11,22,8],[-10,20,2],[-8,16,2],[-6,12]])
  if(look.hair!=='bald'){R('h',-5,0,4,2);R('h',-7,-1,3,1);R('h',-8,0,2);R('h',-11,5,3,1)}
  stack('m',0,2,[[-5,10],[-7,13],[-9,16,3],[-10,19,5],[-9,16,3],[-6,11,2]])
  stack('l',0,3,[[-5,8],[-7,10],[-8,8,2],[-9,5,2]])
  R('j',-7,5,4);R('j',-5,4,4);R('j',-2,5,2);R('l',5,5,2,3);R('l',-9,10,2,3)
  if(!back){
   let edge=profile?2:diagonal?-5:-8,end=side?10:8
   R('d',edge,9,end-edge,8);R('s',edge+1,11,end-edge-1,7)
   R('s',edge+2,17,end-edge-3,2);R('d',edge+2,19,end-edge-4)
   if(look.face==='long')R('s',edge+2,18,end-edge-4,3)
   if(look.face==='square')R('s',edge,17,end-edge,3)
   if(look.beard)R('h',edge+2,18,end-edge-3,2)
   R('h',edge-1,9,3,5);R('m',edge,9,1,4)
   R('d',edge-3,14,3,3);R('s',edge-3,14,2,2)
   for(let [x,w,h] of [[edge,4,3],[edge+3,3,2],[edge+6,3,1],[end-2,2,2]]){
    if(x<end){R('h',x,8,Math.min(w,end-x),h+1);R('m',x,8,Math.min(w,end-x),h)}
   }
   const eyes=profile?[7]:diagonal?[-1,7]:[-5,3]
   for(const x of eyes){
    if(!blink&&!sad){R('o',x,12,2,4);R('w',x,12,1,1);R('m',x,15,1)}else R('o',x,14,2)
    R('d',x-1,16,3)
   }
   const mouth=profile?9:diagonal?3:-1
   R('o',mouth,17,2)
   if(happy&&!profile){R('o',mouth-1,16,1);R('o',mouth+2,16,1)}
   if(sad){R('o',mouth-1,18,1);R('o',mouth+2,18,1)}
   if(glasses){
    for(const x of eyes){const col=glasses.color
     R(col,x-2,11,6);R(col,x-2,16,6);R(col,x-2,12,1,4);R(col,x+3,12,1,4)
     if(glasses.base==='shades'){R(col,x-2,12,6,4);R('w',x,12,2)}
    }
    R(glasses.color,eyes[0]-5,13,3);if(!profile)R(glasses.color,eyes[0]+4,13,2)
   }
   if(profile)R('s',10,15,1,1)
  }else{
   R('m',-7,12,14,3);R('l',-7,12,3,2);R('m',-6,15,4,2);R('m',4,14,3,3)
   if(diagonal){R('d',7,14,3,3);R('s',8,14,2,2);R('s',9,16,1,2)}
  }
  if(hat){
   const col=hat.color
   if(hat.base==='crown'){
     R(col,-8,0,16,5);for(let i=-8;i<=6;i+=7)R(col,i,-3,2,4)
     R('w',-7,2,14);R('r',-1,1,3,3)
   }else{
     R(col,-10,2,20,5);R(col,-7,0,14,3);R(col,-4,-1,8)
     R(shade(col,-44),-10,6,20,2);R(shade(col,49),-6,1,8)
     if(!back){R(col,side?1:-10,7,side?13:20);R('w',side?4:-1,3,3,2)}
   }
  }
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
  const data=p.getImageData(0,0,56,58).data
  stage.save();if(degrees>180){stage.translate(56,0);stage.scale(-1,1)}
  stage.fillStyle=colors.o
  for(let i=3;i<data.length;i+=4)if(data[i]){let x=(i>>2)%56,y=Math.floor(i/224);stage.fillRect(x-1,y,3,1);stage.fillRect(x,y-1,1,3)}
  stage.drawImage(pic,0,0);stage.restore()
  stage.restore()
 }
