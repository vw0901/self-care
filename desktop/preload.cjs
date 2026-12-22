const {contextBridge,ipcRenderer}=require('electron');

contextBridge.exposeInMainWorld('pixelJournal',{
  open:mode=>ipcRenderer.invoke('journal:open',mode),
  request:action=>ipcRenderer.invoke('journal:request',action)
});

// Window controls stay in the isolated world, outside the journal API.
if(location.search==='?tools'){
  ipcRenderer.on('window:panel',(_event,group)=>{
    window.dispatchEvent(new CustomEvent('panel',{detail:group}));
  });
}else{
  ipcRenderer.on('window:active',(_event,group)=>{
    window.dispatchEvent(new CustomEvent('panelactive',{detail:group}));
  });
  ipcRenderer.on('journal:changed',()=>window.dispatchEvent(new Event('journalchange')));
  window.addEventListener('panel',async event=>{
    const result=await ipcRenderer.invoke('window:panel',event.detail);
    if(result?.error)window.dispatchEvent(new Event('panelerror'));
  });
}
