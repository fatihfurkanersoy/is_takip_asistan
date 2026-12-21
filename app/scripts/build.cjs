// Package only the runtime and the app files. Keep user data outside the build.
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const runtime=path.dirname(require('electron'));
if(process.platform!=='win32')throw Error('Windows paketi için derlemeyi Windows üzerinde çalıştır.');
const out=path.join(root,'dist','Asistan');
fs.mkdirSync(out,{recursive:true});
for(const name of fs.readdirSync(runtime)){
 const source=path.join(runtime,name);
 fs.cpSync(source,path.join(out,name==='electron.exe'?'Asistan.exe':name),{recursive:true,filter:file=>path.basename(file)!=='default_app.asar'});
}
const target=path.join(out,'resources','app');
fs.mkdirSync(target,{recursive:true});
for(const name of ['desktop','ui','package.json'])fs.cpSync(path.join(root,name),path.join(target,name),{recursive:true});
console.log(path.join(out,'Asistan.exe'));
