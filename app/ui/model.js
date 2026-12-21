// Civil days count from Monday 1970-01-05. Wall clock times stay local across DST.
const AsistanModel = (() => {
const DAY=86400000, epoch=Date.UTC(1970,0,5);
const date=d=>new Date(epoch+d*DAY);
const iso=d=>date(d).toISOString().slice(0,10);
const localDay=(now=new Date())=>(Date.UTC(now.getFullYear(),now.getMonth(),now.getDate())-epoch)/DAY;
function parseDay(s){
 const n=(Date.parse(s)-epoch)/DAY;
 if(!Number.isInteger(n)||iso(n)!==s)throw Error("Geçersiz tarih");
 return n;
}
const firstDay=d=>Math.floor(d/7)*7;
function startTime(m){
 const d=date(m.day);
 return new Date(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate(),Math.floor(m.at/60),m.at%60).getTime();
}
function reminders(data,now,sent){
 return data.meet.flatMap(m=>{
 const start=startTime(m),left=start-now,key=[m.id,m.day,m.at].join('/');
 return left>0&&left<=600000&&!sent.has(key)?[{m,key,start,minutes:Math.ceil(left/60000)}]:[];
 });
}
const colors=['#6de9c0','#f6c477','#b99afe','#84baff','#ff9984','#ed9ac4'];
const symbols=['chip','battery','radio','wave','layers','sun'];
function empty(){return {version:1,projects:[],tasks:[],meet:[],focus:null};}
function validate(data){
 const num=Number.isSafeInteger;
 const label=(v,limit=200)=>typeof v==='string'&&v.trim()&&v.length<=limit;
 const isDay=d=>num(d)&&d>=-26000&&d<85000;
 const ids=new Set();
 function check(ok){if(!ok)throw Error("Geçersiz Asistan yedeği");}
 check(data?.version===1&&Array.isArray(data.projects)&&Array.isArray(data.tasks)&&Array.isArray(data.meet));
 for(const p of data.projects){
  check(label(p.name,60)&&colors.includes(p.c)&&symbols.includes(p.icon)&&typeof p.last==='string'&&num(p.updated));
 }
 for(const item of [...data.tasks,...data.meet]){
  check(num(item.id)&&item.id>0&&!ids.has(item.id)&&label(item.t)&&num(item.p)&&item.p>=0&&item.p<data.projects.length);
  ids.add(item.id);
 }
 for(const t of data.tasks){
  check(isDay(t.week)&&t.week===firstDay(t.week)&&(t.day==null||(isDay(t.day)&&firstDay(t.day)===t.week)));
  check(t.due==null||isDay(t.due));
  check(typeof t.done==='boolean'&&typeof t.wait==='boolean'&&num(t.created)&&typeof t.section==='string');
  check(typeof t.memo==='string'&&Array.isArray(t.steps));
  for(const g of t.steps)check(label(g.title)&&Array.isArray(g.items)&&g.items.every(item=>label(item.t)&&typeof item.done==='boolean'));
 }
 for(const m of data.meet)check(isDay(m.day)&&num(m.at)&&m.at>=0&&m.at<1440&&num(m.duration)&&m.duration>0&&m.duration<=1440);
 check(data.focus===null||data.tasks.some(t=>t.id===data.focus&&!t.wait&&!t.done));
 return data;
}
function clearDay(data,d){
 for(const t of data.tasks)if(!t.done&&!t.wait&&t.day===d)t.day=null;
}
function group(title,items=[]){return {title,items:items.map(t=>({t,done:false}))}}
function splitWeek(data,d){
 const week=data.tasks.filter(t=>!t.wait&&t.week===firstDay(d));
 const open=week.filter(t=>!t.done);
 return {open,list:open.filter(t=>t.day===d),pool:open.filter(t=>t.day!==d),finished:week.filter(t=>t.done)};
}
function nextId(data){
 return [...data.tasks,...data.meet].reduce((n,t)=>Math.max(n,t.id+1),Date.now());
}
return {iso,date,localDay,firstDay,parseDay,startTime,empty,validate,clearDay,splitWeek,reminders,nextId,colors,symbols,group}
})();
if(typeof module!=='undefined')module.exports=AsistanModel;
