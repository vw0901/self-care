const {contextBridge,ipcRenderer}=require('electron');

contextBridge.exposeInMainWorld('pixelJournal',{
  open:mode=>ipcRenderer.invoke('journal:open',mode),
  request:action=>ipcRenderer.invoke('journal:request',action)
});

// Window controls stay in the isolated world, outside the journal API.
window.addEventListener('DOMContentLoaded',()=>{
  const main=document.querySelector('main');
  document.getElementById('minimize').onclick=()=>ipcRenderer.invoke('window:minimize');
  document.getElementById('closeWindow').onclick=()=>ipcRenderer.invoke('window:close');

  function fit(){
    if(!main.querySelector(':scope > :not([hidden])'))return;
    const {width,height}=main.getBoundingClientRect();
    void ipcRenderer.invoke('window:fit',{width:Math.ceil(width),height:Math.ceil(height)});
  }
  function workArea(){
    // Allow room for the side panel and a log with a confirmation prompt.
    const scale=Math.min(1,screen.availWidth/730,screen.availHeight/750);
    document.body.style.zoom=String(scale);
    main.style.setProperty('--work-height',Math.floor(screen.availHeight/scale)+'px');
    fit();
  }
  workArea();
  screen.addEventListener('change',workArea);
  new ResizeObserver(fit).observe(main,{box:'border-box'});
});
