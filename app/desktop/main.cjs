const {app,BrowserWindow,ipcMain,Menu,Tray,Notification,dialog,nativeImage,powerMonitor,shell}=require('electron');
const fs=require('node:fs'),path=require('node:path');
const {pathToFileURL}=require('node:url');
const {openStore,replace}=require('./storage.cjs');
const {reminders,validate}=require('../ui/model.js');
const ui=path.join(__dirname,'../ui');
const entry=path.join(ui,'index.html');
let win,tray,shutdown=false;
function reveal(){
 if(win.isMinimized())win.restore();
 win.show();win.focus();
}
function wire(store){
 function trusted(e){return e.sender===win.webContents&&e.senderFrame===win.webContents.mainFrame&&e.senderFrame.url===pathToFileURL(entry).href}
 ipcMain.on('records:load',e=>{e.returnValue=trusted(e)?store.read():null});
 ipcMain.on('records:save',(e,value)=>{
  if(!trusted(e)){e.returnValue=false;return}
  try{store.save(value);e.returnValue=true}catch(error){console.error(error);e.returnValue=false}
 });
 ipcMain.on('records:folder',e=>{if(trusted(e))shell.showItemInFolder(fs.existsSync(store.file)?store.file:path.dirname(store.file))});
 ipcMain.on('app:quit',e=>{if(trusted(e))app.quit()});
 ipcMain.handle('records:backup',async e=>{
  if(!trusted(e))return;
  const target=await dialog.showSaveDialog(win,{title:'Asistan yedeğini kaydet',defaultPath:'asistan-yedek-'+new Date().toISOString().slice(0,10)+'.json',filters:[{name:'JSON',extensions:['json']}]});
  if(target.canceled)return null;
  if([store.file,store.backup].some(x=>x.toLowerCase()===target.filePath.toLowerCase()))throw Error('Farklı dosya seçin');
  replace(target.filePath,JSON.stringify(store.read(),null,2));
  return true;
 });
 ipcMain.handle('records:restore',async e=>{
  if(!trusted(e))return;
  const choice=await dialog.showOpenDialog(win,{title:'Asistan yedeğini seç',properties:['openFile'],filters:[{name:'JSON',extensions:['json']}]});
  if(choice.canceled)return null;
  const candidate=validate(JSON.parse(fs.readFileSync(choice.filePaths[0],'utf8')));
  const result=await dialog.showMessageBox(win,{type:'warning',buttons:['Vazgeç','Yedeği yükle'],defaultId:0,cancelId:0,message:'Mevcut kayıtların yerine yedek yüklensin mi?',detail:`${candidate.projects.length} proje, ${candidate.tasks.length} iş ve ${candidate.meet.length} toplantı. Önceki kayıtlar bir sonraki değişikliğe kadar korunur.`});
  if(result.response!==1)return null;
  store.save(candidate);
  return candidate;
 });
}
function schedule(store,folder){
 const file=path.join(folder,'bildirimler.json');
 let sent=new Map();
 try{if(fs.existsSync(file))sent=new Map(JSON.parse(fs.readFileSync(file,'utf8')))}catch(error){console.error(error)}
 function poll(){
  const now=Date.now();
  const due=reminders(store.read(),now,sent);
  for(const {key,m,minutes,start} of due){
   const title=`${minutes} dk sonra · ${store.read().projects[m.p].name}`;
   if(process.platform==='win32'&&tray)tray.displayBalloon({title,content:m.t,iconType:'info',respectQuietTime:true});
   else if(Notification.isSupported()){
    const alert=new Notification({title,body:m.t});alert.on('click',reveal);alert.show();
   }else continue;
   sent.set(key,start);
  }
  if(due.length){
   for(const [key,at] of sent)if(at<now-86400000)sent.delete(key);
   try{replace(file,JSON.stringify([...sent]))}catch(error){console.error(error)}
  }
 }
 setInterval(poll,5000).unref();
 powerMonitor.on('resume',poll);poll();
}
async function start({testing=false,folder=app.getPath('userData')}={}){
 const store=openStore(folder);
 const image=nativeImage.createFromPath(path.join(ui,'mark.png'));
 win=new BrowserWindow({title:'Asistan',width:1240,height:925,minWidth:600,minHeight:580,show:false,backgroundColor:'#0c1015',autoHideMenuBar:true,icon:image,webPreferences:{contextIsolation:true,nodeIntegration:false,sandbox:true,preload:path.join(__dirname,'preload.cjs')}});
 win.setMenu(null);
 win.webContents.setWindowOpenHandler(()=>({action:'deny'}));
 win.webContents.on('will-navigate',e=>e.preventDefault());
 win.webContents.session.setPermissionRequestHandler((_w,_p,reply)=>reply(false));
 wire(store);
 if(!testing){
  try{
   tray=new Tray(image.resize({width:24,height:24}));
   tray.setToolTip('Asistan · Toplantı hatırlatmaları açık');
   tray.setContextMenu(Menu.buildFromTemplate([{label:'Asistan’ı aç',click:reveal},{label:'Çıkış',click:()=>app.quit()}]));
   tray.on('click',reveal);tray.on('balloon-click',reveal);
  }catch(error){console.error(error)}
  win.on('close',event=>{if(!shutdown&&tray){event.preventDefault();win.hide()}});
  app.on('before-quit',()=>{shutdown=true});
  app.on('activate',reveal);
  schedule(store,folder);
 }
 await win.loadFile(entry);
 if(!testing)reveal();
 return win;
}
module.exports={start};
if(require.main===module){
 app.setName('Asistan');
 app.setAppUserModelId('Asistan.Plan');
 app.setPath('userData',path.join(app.getPath('appData'),'Asistan'));
 if(!app.requestSingleInstanceLock())app.quit();
 else{
  app.on('second-instance',()=>{if(win)reveal()});
  app.whenReady().then(()=>start()).catch(err=>{
   dialog.showErrorBox('Asistan açılamadı','Kayıtların üzerine yazılmadı. Veri klasörünü ve varsa asistan.onceki.json dosyasını kontrol et.\\n'+app.getPath('userData')+'\\n'+err.message);
   app.quit()
  });
 }
}
