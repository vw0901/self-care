// A low-resolution landscape, redrawn only when the viewport changes.
export function landscape(canvas){
  const scale=Math.max(2,Math.round(innerHeight/320))
  const W=canvas.width=Math.ceil(innerWidth/scale),H=canvas.height=Math.ceil(innerHeight/scale)
  const c=canvas.getContext('2d')
  let seed=42
  const rand=()=>((seed=seed*16807%2147483647)/2147483647)
  const r=(col,x,y,w,h=1)=>{c.fillStyle=col;c.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h))}
  function puff(col,x,y,rx,ry){
    for(let k=-Math.ceil(ry);k<=ry;k++){
      const b=Math.sqrt(Math.max(0,1-(k/ry)**2))*rx
      r(col,x-b,y+k,2*b)
    }
  }
  const sky=c.createLinearGradient(0,0,0,H*.59)
  sky.addColorStop(0,'#64bfed');sky.addColorStop(.62,'#abe4ec');sky.addColorStop(1,'#ffedbd')
  r(sky,0,0,W,H)
  function cloud(x,y,size){
    const lumps=Array.from({length:11},(_,i)=>[x+(i-5)*size*.69,y-rand()*size*.4,(1+rand()*.5)*size*(1.45-Math.abs(i-5)*.18)])
    for(let [col,off] of [['#aad7e4',3],['#e5f6ee',0],['#fff9de',-4]]){
      for(const [a,b,z] of lumps)puff(col,a,b+off,z*1.35,z)
    }
    r('#e3f6ea',x-4*size,y+size*.55,8*size,2)
    r('#fffae1',x-5*size,y+size,4*size,1)
  }
  cloud(.1*W,H*.22,H*.055);cloud(.94*W,H*.32,H*.065);cloud(.57*W,H*.14,H*.031)
  for(let i=0;i<12;i++)cloud(rand()*W,H*(.36+rand()*.16),3+rand()*6)
  for(const [x,y] of [[.18,.135],[.22,.115],[.73,.21],[.756,.225],[.78,.2]]){
    r('#52869a',W*x,H*y,2);r('#52869a',W*x+2,H*y+1,2);r('#52869a',W*x+4,H*y,2)
  }
  const ridge=(x,k)=>H*(.46+.063*k+.053*Math.sin(x*.036+k*1.6)+.029*Math.cos(x*.052-k*2)+.011*Math.cos(.15*x))
  for(let k=0;k<4;k++){
    const cols=['#93cccd','#73babe','#529fa3','#3a8687']
    for(let x=0;x<W;x++){
      const y=ridge(x,k)+rand()*2
      r(cols[k],x,y,1,H)
      if(k===0&&ridge(x,k)<H*.43)r('#cbe5d1',x,y,1,rand()*6)
      if(k>0&&rand()<.38){
        const n=2+rand()*k*3
        for(let j=0;j<n;j++)r(cols[k],x-j*.24,y-n+j,1+j*.48,2)
      }
    }
  }
  const plain=x=>H*(.695-.057*Math.sin(x*.018)+.023*Math.cos(.034*x))
  for(let x=0;x<W;x++){
    const y=plain(x)
    r('#9fbf56',x,y,1,H);r('#d0db69',x,y+3,1,10)
    r('#a4c851',x,y+11,1,10);r('#87b94f',x,y+18,1,H)
  }
  function pine(x,y,h){
    r('#725441',x-1,y-h*.56,3,h*.56)
    for(let j=0;j<3;j++)for(let k=0;k<h*.4;k++){
      const w=Math.round(k*.52)+j
      r('#255c5d',x-w,y-h+k+j*h*.24,2*w+1,2)
      r('#39876e',x-w,y-h+k+j*h*.24,w+rand()*3,1)
    }
  }
  for(let i=0;i<W/5;i++){let x=rand()*W;pine(x,plain(x)+3,6+rand()*20)}
  for(let y=Math.floor(.72*H);y<H;y++){
    const t=(y/H-.72)/.28,w=2+40*t*t,mid=W*(.82-.42*t)+Math.sin(t*7)*23
    r('#dcad60',mid-w,y,2*w);r('#f6d484',mid-w+1+rand()*3,y,2*w-4)
  }
  for(let i=0;i<W*1.5;i++){
    let x=rand()*W,y=plain(x)+rand()*.28*H
    r(['#cdd75d','#649f48','#a8ca4f','#e2da70'][i%4],x,y,rand()*5,1)
  }
  function cottage(x,y){
    c.save();c.translate(Math.floor(x),Math.floor(y))
    r('#80a54b',-22,-2,50,5);r('#564044',-17,-18,35,19)
    r('#f4c780',-16,-18,33,17);r('#ce8553',3,-18,14,17)
    r('#70403b',-13,-14,3,14);r('#70403b',-1,-14,3,14)
    r('#744035',-10,-10,7,10);r('#b76538',-9,-9,5,9);r('#fbe490',-6,-5,1)
    r('#623840',6,-12,8,8);r('#ffdc73',7,-11,6,6);r('#964f3e',9,-11,1,6);r('#964f3e',7,-9,6)
    r('#553945',7,-32,6,11);r('#c38064',8,-31,4,6);r('#664451',6,-33,8,2)
    for(let j=0;j<15;j++){
      r('#763544',-7-j,-30+j,15+j*2,3);r('#c45039',-6-j,-30+j,13+j*2)
      r(j%3?'#e86b3f':'#fd9654',-5+j,-30+j,12)
      r('#ffe2a0',-7-j,-27+j,2*j,1)
      r('#813f37',-7-j,-29+j,2,2);r('#813f37',-7+j,-29+j,2,2)
    }
    r('#803c33',-9,-20,5,5);r('#f39b49',-8,-19,3,3)
    for(let i=0;i<4;i++)puff('#f4f9ddbd',10+i*3,-37-i*4,i+2,i+1)
    c.restore()
  }
  if(W>350)cottage(W*.83,H*.735)
  for(let i=0;i<65;i++){
    let x=rand()*W,y=H*(.77+.2*rand())
    if(x<W*.12||x>W*.91)pine(x,y,(.12+rand()*.26)*H)
  }
  function leaves(x,y,n,colors){
    for(let j=0;j<24;j++){
      const a=x+(rand()-.5)*n*2,b=y+(rand()-.5)*n
      puff(colors[0],a,b,n*.4,n*.32)
      puff(colors[1],a,b-n*.13,n*.37,n*.24)
      puff(colors[2],a-2,b-n*.2,n*.26,n*.15)
    }
  }
  for(let side=0;side<2;side++){
    c.save()
    if(side){c.translate(W,0);c.scale(-1,1)}
    const x=side?3:10
    for(let y=0;y<H*.87;y++){
      const dx=Math.round(Math.sin(y*.035)*4)
      r('#443840',x+dx-16,y,24);r('#765044',x+dx-5,y,10);if(rand()<.5)r('#976245',x+dx+2,y,4)
      if(y<H*.27)r('#50373f',x+Math.min(58,H*.27)-y*.84,y,Math.max(6,y*.15))
    }
    const leaf=['#1e5553','#2c8060','#62a649']
    leaves(0,H*.19,30,leaf);leaves(25,8,29,leaf);leaves(52,-7,25,leaf);leaves(x+3,H*.40,11,leaf)
    leaves(20,H*.12,18,leaf);leaves(46,10,15,leaf)
    for(let i=0;i<38;i++){
      const dx=rand()*66,dy=rand()*Math.max(5,55-dx*.6)
      r(i%3?'#78ae48':'#a4c754',dx,dy,3,2)
    }
    c.restore()
  }
  for(let x=0;x<W;x++){
    const y=H*(.955-.155*Math.pow(Math.abs((x/W-.55)*1.8),2)+.022*Math.sin(x*.061));
    r('#619e44',x,y,1,H)
    if(rand()<.5)r('#5a9741',x,y-rand()*7,1,8)
  }
  for(let i=0;i<W/24;i++){
    let x=rand()*W
    leaves(x,H*(1.02-.12*Math.pow(2*x/W-1,2)),12+rand()*9,['#1b5c4b','#328456','#71ae49'])
  }
  for(let i=0;i<W*.54;i++){
    const x=rand()*W,y=(.95+rand()*.2-.18*Math.pow(2*x/W-1,2))*H
    r('#346b42',x,y,1,6);r('#98bd42',x-2,y+2,2,2)
    const col=['#fff5bc','#ffc248','#ff9776','#fcecb0'][i%4]
    r(col,x-2,y,5,1);r(col,x-1,y-1,3,3);r('#f19c38',x,y,1)
  }
}
