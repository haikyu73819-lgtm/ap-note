'use strict'
const DAY=86400000, iso=t=>new Date(t).toISOString().slice(0,10), today=()=>iso(Date.now()+9*3600000), add=(d,n)=>iso(Date.parse(d)+n*DAY), gap=(d,e)=>Math.round((Date.parse(e)-Date.parse(d))/DAY)
const uid=()=>crypto.randomUUID(), sum=a=>a.reduce((x,y)=>x+y,0), pct=(x,y)=>y?(100*x/y).toFixed(1)+'%':'データ不足'
const categories=['科目A過去問','科目B演習','復習','基礎学習','参考書','暗記','模擬試験','その他']
const fieldsB='情報セキュリティ 経営戦略 プログラミング システムアーキテクチャ ネットワーク データベース 組込みシステム開発 情報システム開発 プロジェクトマネジメント サービスマネジメント システム監査'.split(' ')
const ratings=['未評価','問題文の意味が分からない','選択肢の意味が分からない','解説を読めば理解できる','2択まで絞れた','なんとなく正解した','根拠まで説明できる']
const steps=['現状把握','基礎学習','知識の定着','試験対策']
function defaults(){return {start:'2026-12-24',winter:'2027-01-11',open:'2027-01-27',close:'2027-02-16',a:'2027-02-14',b:'2027-03-14',wH:50,aH:60,bH:50,total:160,aRate:75,bRate:70,pool:3280,unit:3,wrong:1,unsure:1,i1:3,i2:7,i3:14,i4:30,i5:60,theme:'自動',mode:'自動',choices:[]}}
function fresh(){return {version:2,cfg:defaults(),events:[],imports:[],notes:{},times:[],cards:[],books:[],papers:[],mocks:[],days:{},stages:{},timer:null,backup:''}}
function migrate(x){
 if(![1,2].includes(x?.version)||!x.cfg||!Array.isArray(x.events))throw Error('AP Note のバックアップを選んでください')
 const data={...fresh(),...x,version:2,cfg:{...defaults(),...x.cfg}}
 for(const [k,v] of Object.entries(fresh()))if(Array.isArray(v)&&(!Array.isArray(data[k])||data[k].some(r=>!r||typeof r!=='object')))throw Error('データ形式が不正です')
 for(const e of data.events)if(!safeURL(e.url)||!valid(e.date)||!['○','×','-'].includes(e.result))throw Error('履歴が不正です')
 const bad=()=>{throw Error('バックアップ内の値が不正です')}
 for(const k of ['days','notes','stages'])if(!data[k]||typeof data[k]!=='object'||Array.isArray(data[k]))bad()
 if(!Array.isArray(data.cfg.choices)||data.cfg.choices.some(f=>!fieldsB.includes(f)))bad()
 for(const key of ['backup'])if(data[key]&&!valid(data[key]))bad()
 for(const key of ['times','cards','books','papers','mocks','imports','events']){
  for(const r of data[key]){
   for(const k of ['date','due','finish','last'])if(r[k]&&!valid(r[k]))bad()
   for(const k of ['min','count','max','score','pages','from','to','current','round','stage','rating','number'])if(r[k]!=null&&!Number.isFinite(r[k]))bad()
   if(key==='times'&&(!valid(r.date)||!Number.isFinite(r.min)))bad()
   if(key==='events'&&(typeof r.qid!=='string'||r.qid!==r.url.split('/').slice(-2).join('/')))bad()
  }
 }
 for(const [date,day] of Object.entries(data.days)){
  if(!valid(date)||!day||day.cap!=null&&(!Number.isFinite(day.cap)||day.cap<0||day.cap>1440))bad()
  for(const t of [...day.done||[],...day.manual||[]])if(!Number.isFinite(t.min)||!Number.isFinite(t.count)||typeof t.key!=='string')bad()
 }
 for(const n of Object.values(data.notes))if(!n||n.finished&&!valid(n.finished))bad()
 if(data.timer&&(!Number.isFinite(data.timer.ms)||!Number.isFinite(data.timer.limit)||!Number.isFinite(data.timer.start)))bad()
 for(const [k,v] of Object.entries(defaults()))if(typeof v==='number'&&(!Number.isFinite(data.cfg[k])||data.cfg[k]<=0)||valid(v)&&!valid(data.cfg[k]))throw Error('設定が不正です')
 return data
}
function valid(d){return /^\d{4}-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&add(d,0)===d}
function safeURL(url){return /^https:\/\/www\.ap-siken\.com\/kakomon\/[a-z0-9_]+\/q\d+\.html$/.test(url)}
// RFC 4180-style quoting, doubled quotes, CRLF and embedded line breaks.
function csv(s){
 const out=[];let row=[],field='',quoted=false,end=false,bad=false
 s=s.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n')
 for(let i=0;i<=s.length;i++){
  const c=s[i]
  if(quoted&&c!==undefined){
   if(c!=='"')field+=c
   else if(s[i+1]==='"'){field+='"';i++}
   else {quoted=false;end=true}
  }else if(c===','||c==='\n'||c===undefined){
   row.push(field.trim());field='';end=false
   if(c!==','){if(row.some(Boolean)||bad||quoted)out.push(bad||quoted?[]:row);row=[];bad=false}
  }else if(c==='"'&&!field&&!end)quoted=true
  else{if(end||c==='"')bad=true;field+=c}
 }
 return out
}
async function parseFile(file){
 const bytes=await file.arrayBuffer()
 let s
 try{s=new TextDecoder('utf-8',{fatal:true}).decode(bytes)}catch{s=new TextDecoder('shift_jis',{fatal:true}).decode(bytes)}
 const rows=csv(s),errors=[],items=[],session=uid()
 if(rows.shift()?.join()!=='No.,正誤,分野名,大分類,中分類,出典,学習日')throw Error('見出しが一致しません')
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),n=>n.toString(16).padStart(2,'0')).join('')
 rows.forEach((r,i)=>{
  const [no,result,field,major,minor,src,day]=r
  const m=src?.match(/^=HYPERLINK\(\s*"([^"]+)"\s*,\s*"((平成|令和)(元|\d+)年(春期|秋期)\s*問(\d+))"\s*\)$/i)
  const date=day?.split(/[\/-]/).map(n=>n.padStart(2,'0')).join('-')
  if(r.length!==7||!/^\d+$/.test(no)||!['○','×','-'].includes(result)||!field||!major||!minor||!valid(date)||!m||!safeURL(m[1])||!m[1].endsWith('/q'+m[6]+'.html'))return errors.push(i+2)
  items.push({id:uid(),qid:m[1].split('/').slice(-2).join('/'),url:m[1],name:m[2],year:m[3]+m[4]+'年',season:m[5],number:+m[6],result,field,major,minor,date,session,file:file.name,rating:0})
 })
 return {hash,session,file:file.name,errors,items}
}
async function preview(files,data){
 const hashes=new Set(data.imports.map(i=>i.hash)),seen=new Set(data.events.map(e=>e.qid+e.date)),batch=[]
 for(const f of files)try{
  const p=await parseFile(f)
  p.duplicate=hashes.has(p.hash);hashes.add(p.hash)
  if(!p.duplicate)for(const e of p.items){e.check=seen.has(e.qid+e.date);seen.add(e.qid+e.date)}
  batch.push(p)
 }catch(err){batch.push({file:f.name,error:err.message,items:[],errors:[]})}
 return batch
}
function commit(batch,data,allowed){
 for(const p of batch){
  if(p.error||data.imports.some(i=>i.hash===p.hash))continue
  const rows=p.items.filter(e=>!e.check||allowed.has(e.id)),at=new Date().toISOString()
  if(!rows.length)continue
  data.imports.push({file:p.file,hash:p.hash,session:p.session,at,count:rows.length})
  for(const e of rows)data.events.push({...e,at})
 }
}
function group(rows,key){const map=new Map();for(const r of rows){const k=r[key];if(!map.has(k))map.set(k,[]);map.get(k).push(r)}return map}
function stats(rows){
 const n=rows.length,c=rows.filter(r=>r.result==='○').length,w=rows.filter(r=>r.result==='×').length,s=n-c-w
 return {n,c,w,s,acc:pct(c,c+w),all:pct(c,n),skip:pct(s,n)}
}
function derive(data,d){
 const cfg=data.cfg,qs=[],first=[],again=[],later=[]
 for(const [qid,history] of group(data.events,'qid')){
  history.sort((a,b)=>a.date.localeCompare(b.date))
  first.push(history[0]);again.push(...history.slice(1))
  let streak=0,last='',recovered=false,skipped=false
  for(const [i,e] of history.entries()){
   if(i&&history[i-1].result==='○'&&gap(history[i-1].date,e.date)>=7)later.push(e)
   if(e.result==='-')skipped=true
   if(e.result==='○'&&skipped)recovered=true
   if(e.result!=='○'){streak=0;last=''}
   else if(e.rating>0&&e.rating<6){streak=1;last=e.date}
   else if(last!==e.date){streak++;last=e.date}
  }
  const e=history.at(-1),note=data.notes[qid]||{},base=e.result==='-',ready=base&&note.base===e.id,wrong=e.result==='×',low=e.rating>0&&e.rating<6
  const level=base?'知識不足':wrong?'不正解':low?'自信なし':!e.rating?'正解・未評価':streak>=4?'定着済み':'理解して正解'
  let due=base?(ready?note.finished:''):add(e.date,wrong?cfg.wrong:low?cfg.unsure:cfg['i'+Math.min(5,streak)])
  const final=add(cfg.a,-1)
  if(!base&&e.date<final&&due>final)due=final
  qs.push({...e,history,note,streak,base,ready,level,due,skipped,recovered,wrong:stats(history).w})
 }
 qs.sort((a,b)=>a.due.localeCompare(b.due)||b.wrong-a.wrong)
 const areas=[...group(data.events,'minor')].map(([name,rows])=>{
  const s=stats(rows),r=stats(again.filter(e=>e.minor===name)),f=stats(first.filter(e=>e.minor===name))
  const step=f.n<3?0:s.s/s.n>=.25?1:f.c/f.n<cfg.aRate/100||r.n<3||r.c/r.n<.75?2:3
  return {name,...s,step:data.stages[name]??step,weak:1-(f.c/f.n*.65+s.c/s.n*.35)}
 }).sort((a,b)=>b.weak-a.weak||b.n-a.n)
 return {qs,first,again,later,areas,late:qs.filter(q=>!q.base&&q.due<d),due:qs.filter(q=>!q.base&&q.due===d),base:qs.filter(q=>q.base&&!q.ready),retry:qs.filter(q=>q.ready),cards:data.cards.filter(c=>c.due<=d)}
}
const minutes=(data,start,end=start)=>sum(data.times.filter(t=>t.date>=start&&t.date<=end).map(t=>t.min))
function plan(data,d,v){
 const c=data.cfg,day=data.days[d]||{},done=day.done||[],left=Math.max(0,Math.floor((day.cap??0)-Math.max(minutes(data,d),sum(done.map(t=>t.min)))))
 if(day.manual)return fit(day.manual,left)
 if(!left)return []
 const a=gap(d,c.a),b=gap(d,c.b),focus=c.mode==='科目B中心'||(c.mode==='自動'&&a<0),near=(focus?b:a)<=14
 const measured=data.times.filter(t=>t.count>0&&[categories[0],categories[2]].includes(t.cat))
 const unit=measured.length>=3?Math.max(1,Math.round(sum(measured.map(t=>t.min))/sum(measured.map(t=>t.count)))):c.unit
 const tasks=[],early=v.first.length<30,weak=v.areas.find(x=>x.weak>0),review=stats(v.again),first=stats(v.first)
 let rem=left
 function put(key,title,cat,reason,n,limit=Infinity,per=unit,reserve=0){
  if(done.some(t=>t.key===key)||!limit)return
  let min=Math.min(Math.round(n),rem-reserve,limit*per)
  if(min<1)return
  tasks.push({key,title,cat:categories[cat],reason,min,count:Math.min(limit,Math.max(1,Math.floor(min/per)))})
  rem-=min
 }
 const period=d<=c.winter?[c.start,c.winter,c.wH]:d<=c.a?[add(c.winter,1),c.a,c.aH]:[add(c.a,1),c.b,c.bH]
 const pace=(period[2]*60-minutes(data,period[0],d))/Math.max(1,gap(d,period[1])+1)
 const keep=left>=2?Math.max(1,Math.floor(left*(focus?.7:early?.25:pace>left?.35:.32))):0
 const budget=Math.ceil(left*(focus?.2:review.n&&review.c/review.n<.7?.5:early?.3:.4))
 put('late','期限超過の復習',2,'期限が古く、誤答の多い順に確認',budget,v.late.length,unit,keep)
 put('due','今日の復習',2,'記憶が薄れる前に解き直す',Math.max(unit,budget-(tasks[0]?.min||0)),v.due.length,unit,keep)
 const book=data.books.find(x=>x.due&&x.due<=d||!x.finish&&x.current<x.pages)
 put('base',(v.base[0]?.minor||'用語')+'の基礎',3,'スキップした用語を解説で確認',Math.ceil(left*(early?.35:.2)),v.base.filter(q=>q.minor===v.base[0]?.minor).length,10,keep)
 put('retry','基礎学習後の再挑戦',2,'学んだ内容を問題で確認',Math.ceil(left*.15),v.retry.length,unit,keep)
 if(book)put('book',book.title,4,'登録した範囲の続き・復習',15,1,15,keep)
 if(weak&&!focus)put('weak',weak.name+'の演習',0,steps[weak.step]+'・初見と全体の成績から選択',Math.ceil(left*(first.c/first.n<.6?.2:.12)),Infinity,unit,keep)
 const candidates=[fieldsB[0],...c.choices],score=f=>{const rows=data.papers.filter(p=>p.field===f);return rows.length?sum(rows.map(p=>p.score/p.max))/rows.length:-1}
 const paper=data.papers.find(p=>p.due&&p.due<=d),field=paper?.field||candidates.sort((x,y)=>score(x)-score(y))[0]
 const cardTime=v.cards.length?Math.min(v.cards.length,Math.floor(rem*.1)):0
 if(focus||paper||left>=60||a<=30)put('B','科目B・'+field,1,paper?'復習日を迎えた記述問題':score(field)<0?'未演習の候補分野':score(field)*100<c.bRate?'目標得点率未満の分野':'記述の時間配分を確認',focus?Math.ceil(rem*.8):Math.min(30,Math.floor(rem*.35)),Infinity,30,focus?0:Math.min(unit,rem))
 if(near&&!focus)put('mock','科目A 総復習・模試',6,'試験直前の時間配分を確認',Math.min(150,Math.round(left*.4)),80,2,Math.min(unit,rem))
 const missing=['テクノロジ系','マネジメント系','ストラテジ系'].find(f=>!v.first.some(e=>e.field===f))
 put('new','新規過去問',0,missing?missing+'の演習記録がありません':'初見問題で理解の幅を確認',Math.max(1,rem-cardTime))
 put('card','暗記カード',5,'期限を迎えた用語を確認',rem,v.cards.length,1)
 if(rem)put('extra'+done.length,focus?'科目B 追加演習':'初見問題の追加演習',focus?1:0,'残り時間を活用',rem,Infinity,focus?30:unit)
 return tasks
}
function fit(tasks,left){const out=[];for(const t of tasks){if(left<=0)break;let min=Math.min(left,t.min);out.push({...t,min,count:Math.ceil(t.count*min/t.min)});left-=min}return out}

