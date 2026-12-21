const fs=require('node:fs');
const path=require('node:path');
const {validate,empty}=require('../ui/model.js');

function replace(file,content){
 const temp=file+'.tmp';
 fs.writeFileSync(temp,content,{encoding:'utf8',flush:true,mode:0o600});
 fs.renameSync(temp,file);
}
function openStore(folder){
 fs.mkdirSync(folder,{recursive:true});
 const file=path.join(folder,'asistan.json'),backup=path.join(folder,'asistan.onceki.json');
 const parse=f=>validate(JSON.parse(fs.readFileSync(f,'utf8')));
 const initial=fs.existsSync(file)?parse(file):fs.existsSync(backup)?parse(backup):empty();
 let current=initial;
 function save(data){
  validate(data);
  const json=JSON.stringify(data,null,2);
  if(json===JSON.stringify(current,null,2))return;
  if(fs.existsSync(file))replace(backup,JSON.stringify(current,null,2));
  replace(file,json);
  current=data;
 }
 return {file,backup,save,read:()=>current};
}
module.exports={openStore,replace};
