const {contextBridge,ipcRenderer}=require('electron');

contextBridge.exposeInMainWorld('pixelJournal',{
  open:mode=>ipcRenderer.invoke('journal:open',mode),
  request:action=>ipcRenderer.invoke('journal:request',action)
});

// Window controls stay in the isolated world, outside the journal API.
if(location.search==='?tools'){
  const showLock=locked=>{
    const button=document.getElementById('panelLock');
    button.hidden=false;
    button.setAttribute('aria-pressed',String(locked));
    button.title=locked?'已锁定，点击解锁后可自由拖动':'已解锁，点击锁定并跟随人物窗';
  };
  window.addEventListener('DOMContentLoaded',()=>{
    document.getElementById('panelLock').addEventListener('click',async()=>{
      const result=await ipcRenderer.invoke('window:lock');
      if(!result.error)showLock(result.locked);
    });
  });
  let session,seq=0;
  window.addEventListener('preview',e=>{
    ipcRenderer.invoke('window:preview',{session,seq:++seq,preview:e.detail});
  });
  ipcRenderer.on('window:panel',(_event,group,locked,id)=>{
    session=id;
    showLock(locked);
    window.dispatchEvent(new CustomEvent('panel',{detail:group}));
  });
}else{
  ipcRenderer.on('window:preview',(_event,detail)=>{
    window.dispatchEvent(new CustomEvent('preview',{detail}));
  });
  ipcRenderer.on('window:active',(_event,group)=>{
    window.dispatchEvent(new CustomEvent('panelactive',{detail:group}));
  });
  ipcRenderer.on('journal:changed',()=>window.dispatchEvent(new Event('journalchange')));
  window.addEventListener('panel',async event=>{
    const result=await ipcRenderer.invoke('window:panel',event.detail);
    if(result?.error)window.dispatchEvent(new Event('panelerror'));
  });
}
