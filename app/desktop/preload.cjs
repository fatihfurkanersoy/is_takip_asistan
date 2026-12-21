const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('asistan',{
 load:()=>ipcRenderer.sendSync('records:load'),
 save:data=>ipcRenderer.sendSync('records:save',data),
 backup:()=>ipcRenderer.invoke('records:backup'),
 restore:()=>ipcRenderer.invoke('records:restore'),
 showFolder:()=>ipcRenderer.send('records:folder'),
 quit:()=>ipcRenderer.send('app:quit')
});
