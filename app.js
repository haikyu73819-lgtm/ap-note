'use strict'
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)], main=$('main'),modal=$('dialog')
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')
const paths=['M3 10 12 3l9 7v11h-6v-7H9v7H3Z','M5 3h10l4 4v14H5z M9 10h6M9 14h6M9 18h4','M3 11a9 9 0 1 1 2 7M3 5v6h6M12 7v6l3 2','M4 20V12M12 20V4M20 20V8','M3 5h18v16H3zM7 3v4M17 3v4M3 10h18M8 15h1M14 15h1','M4 6h4m4 0h8M4 12h10m4 0h2M4 18h2m4 0h10M8 4v4M16 10v4M8 16v4','M7 4v16l13-8Z','M12 16V3m-5 5 5-5 5 5M4 15v6h16v-6']
const icon=i=>`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[i]}"/></svg>`
const btn=(a,label,id='',cl='')=>`<button type="button" data-a="${a}" data-id="${esc(id)}" class="${cl}">${label}</button>`
const section=(title,s)=>`<section>${title?'<h2>'+title+'</h2>':''}${s}</section>`, detail=(title,s)=>`<details><summary>${title}</summary>${s}</details>`
const row=(a,b)=>`<div class="row">${a}${b}</div>`,wrap=(...s)=>'<div class="wrap">'+s.join('')+'</div>',line=s=>'<div class="line">'+s+'</div>',sub=s=>'<p class="sub">'+s+'</p>',chip=s=>'<span class="chip">'+s+'</span>',metrics=(...a)=>'<div class="metrics">'+a.map(([k,v])=>`<div class="metric"><small>${k}</small><strong>${v}</strong></div>`).join('')+'</div>'
const input=(k,l,v='',type='text',attrs='')=>`<label>${l}<input name="${k}" type="${type}" value="${esc(v)}" ${attrs}></label>`
const num=(k,l,v,min=0,max=99999)=>input(k,l,v,'number',`required min="${min}" max="${max}"`)
const date=(k,l,v,req=false)=>input(k,l,v,'date',req?'required':'')
const area=(k,l,v='')=>`<label>${l}<textarea name="${k}">${esc(v)}</textarea></label>`
const select=(k,l,opts,v)=>`<label>${l} ▾<select name="${k}">${opts.map(x=>`<option ${x===v?'selected':''}>${esc(x)}</option>`).join('')}</select></label>`
const check=(k,l,on=false)=>`<label><input type="checkbox" name="${esc(k)}" ${on?'checked':''}> ${esc(l)}</label>`
const link=(url='https://www.ap-siken.com/apkakomon.php',label='過去問道場 ↗')=>`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${label}</a>`
const duration=m=>m>=60?Math.floor(m/60)+'時間'+(Math.floor(m%60)?Math.floor(m%60)+'分':''):m>0&&m<1?'1分未満':Math.floor(m)+'分'
const fmt=d=>d.slice(5).replace('-','/'),wd=d=>'日月火水木金土'[new Date(d).getUTCDay()],round=x=>Math.round(x*10)/10
const titles=['ホーム','学習記録','復習','分析','計画','設定','暗記カード','参考書','科目B','科目A 模擬試験']
let db,D,C,V,d=today(),page=0,filter=0,month=d.slice(0,7),tasks,saveForm,toastTimer,search='',favorite=false,off=0
function toast(msg){$('aside').textContent=msg;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('aside').textContent='',3200)}
function popup(title,html,fn,label='保存'){
 saveForm=fn
 modal.innerHTML=row('<h2>'+esc(title)+'</h2>',btn('close','閉じる','','plain'))+(fn?'<form>'+html+'<button class="primary">'+label+'</button></form>':html)
 if(!modal.open)modal.showModal();modal.scrollTop=0
}
modal.onsubmit=async ev=>{
 ev.preventDefault()
 const f=ev.target,o=Object.fromEntries(new FormData(f))
 for(const el of f.querySelectorAll('input[type=number]'))o[el.name]=+el.value
 try{if(await saveForm(o)===false)return;modal.close();await save();render()}catch(e){alert(e.message)}
}
function save(){
 return new Promise((resolve,reject)=>{
 const tx=db.transaction('state','readwrite');tx.objectStore('state').put(D,'main')
 tx.oncomplete=resolve;tx.onabort=()=>{alert('保存できません。空き容量を確認し、バックアップしてください。');reject(tx.error)}
 })
}
function go(p){page=+p;off=0;modal.close();render();scrollTo(0,0)}
function render(){
 d=today();C=D.cfg;V=derive(D,d);tasks=plan(D,d,V)
 document.documentElement.dataset.dark=C.theme==='ダーク'||C.theme==='自動'&&matchMedia('(prefers-color-scheme: dark)').matches
 $('nav').innerHTML=titles.slice(0,5).map((t,i)=>btn('go',icon(i)+t,i,page===i?'on':'')).join('')
 main.innerHTML=`<header>${page?wrap(page>=5?btn('go','‹ 戻る',page===5?0:1,'plain'):'','<h1>'+titles[page]+'</h1>'):wrap('<img class="logo" src="./180.png" alt="">','<h1>AP Note</h1>')}${page===0?btn('go',icon(5)+'設定',5,'plain'):D.timer?btn('go','<span data-clock></span>',1):chip('応用情報')}</header>`+[home,records,reviews,analysis,calendar,settings,cards,books,papers,mocks][page]()
 tick()
}
function countdown(){return wrap(...['a','b'].map(k=>chip('科目'+k.toUpperCase()+' '+(gap(d,C[k])<0?'予定日経過':gap(d,C[k])===0?'本日':'あと '+gap(d,C[k])+' 日'))))}
function graph(days,values,unit='分'){
 const max=Math.max(1,...values)
 return '<div class="week">'+days.map((x,i)=>`<div><small>${values[i]===null?'—':round(values[i])+unit}</small><div class="bar"><i style="height:${Math.max(2,values[i]/max*100)}%"></i></div><small>${x}</small></div>`).join('')+'</div>'
}
const seven=()=>Array.from({length:7},(_,i)=>add(d,i-6))
const weekGraph=()=>graph(seven().map(x=>fmt(x)),seven().map(x=>minutes(D,x)))
function rank(rows,skip=false){return rows.slice(0,skip?undefined:3).map((x,i)=>line(row(wrap(chip(i+1),esc(x.name)),sub(skip?x.s+'件・'+x.skip:'全体 '+x.all)))).join('')||sub('演習履歴が増えると表示されます。')}
function home(){
 const day=D.days[d]||{},cap=day.cap,spent=minutes(D,d),rate=cap?Math.floor(spent/cap*100):0
 return `<div class="row"><b>${+d.slice(5,7)}月${+d.slice(-2)}日（${wd(d)}）</b>${countdown()}</div><div class="columns"><div>`+
 section('',row('<b>今日の学習時間</b>',btn('day',cap==null?'時間を設定':cap?'可能 '+duration(cap)+' ›':'休養日 ›',d))+
 wrap(`<div class="ring" style="--val:${Math.min(rate,100)}%"><b>${cap?rate+'%':'—'}</b></div>`,`<div style="padding-left:10px"><div class="big"><b>${duration(spent)}</b></div>${sub('目標　'+(cap==null?'未設定':duration(cap)))}</div>`)+
 (D.timer?btn('go','計測画面へ <span data-clock></span>',1,'primary'):btn('start',icon(6)+'学習を開始',0,'primary'))+
 row(btn('import',icon(7)+'CSV取込','','plain'),btn('time','＋ 手動記録','','plain')))+
 section('復習と演習',metrics(['期限超過',V.late.length+'問'],['本日期限',V.due.length+'問'],['未解消スキップ',V.qs.filter(q=>q.base).length+'問'])+row(sub('新規目標　'+[...tasks,...day.done||[]].filter(t=>t.key==='new'||t.key.startsWith('extra')&&t.cat===categories[0]).reduce((a,t)=>a+t.count,0)+'問'),btn('filter','復習へ ›',0,'plain')))+
 '</div><div>'+section('',row('<h2>今日のメニュー</h2>',btn('editPlan','編集','','plain'))+
 (day.done||[]).map(t=>line('✓ '+esc(t.title)+' ・完了 '+btn('undoTask','戻す',t.key,'plain'))).join('')+
 (tasks.map((t,i)=>line(row(wrap(chip(i+1),'<b>'+esc(t.title)+'</b>'),'<em>'+t.min+'分</em>')+sub(esc(t.reason)+' ・ '+t.count+(t.cat==='暗記'?'枚':t.cat==='参考書'?'範囲':'問'))+wrap(btn('target','開く',i),btn('start','計測',i),btn('done','完了',i)))).join('')||
 sub(cap==null?'今日使える時間を設定すると、メニューを提案します。':!cap?'今日は休養日です。':'予定は完了です。'))+
 (cap==null?btn('day','勉強できる時間を選ぶ',d,'primary'):'')+(!D.events.length?sub('過去問道場のCSVを取り込むと、復習と基礎学習を自動で組み込みます。')+link():''))+
 '</div></div>'+section('直近7日間',weekGraph())+section('苦手分野 TOP 3',rank(V.areas.filter(a=>a.weak>0)))+
 ((!D.backup||gap(D.backup,d)>=7)&&(D.events.length||D.times.length)?btn('go','設定からバックアップを保存してください',5):'')
}
function setDay(x){
 const day=D.days[x]||{}
 popup(x+'（'+wd(x)+'）',sub('実績 '+duration(minutes(D,x))+' ・復習予定 '+scheduled(x)+'件')+wrap(...[0,15,30,60,120,180,240,300,360].map(n=>btn('cap',n?duration(n):'休養日',n)))+input('cap','可能時間・目標（分）　空欄で未設定',day.cap??'','number','min="0" max="1440"')+sub('保存すると完了分を残して再計画します。'),o=>{D.days[x]={...day,cap:$('[name=cap]').value===''?null:o.cap,manual:null}})
}
function editPlan(){
 const day=D.days[d]??={}
 if(!day.cap||day.cap<=Math.max(minutes(D,d),sum((day.done||[]).map(x=>x.min))))return setDay(d)
 popup('今日のメニュー',sub('残り時間に収まる範囲で上から採用します。')+tasks.map((t,i)=>line(row(esc(t.title),t.min+'分')+wrap(btn('task','変更',i),btn('up','↑',i),btn('down','↓',i),btn('removeTask','削除',i)))).join('')+wrap(btn('task','＋ 追加',-1),btn('regen','自動で再生成'),btn('day','時間変更',d)))
}
function finish(t,logged=false){
 if(!t)return
 const day=D.days[d]??={}
 if(!(day.done||[]).some(x=>x.key===t.key))(day.done??=[]).push({...t,logged})
 if(day.manual)day.manual=day.manual.filter(x=>x.key!==t.key)
}
function elapsed(){let t=D.timer;return t?t.ms+(t.start?Math.max(0,Date.now()-t.start):0):0}
function tick(){
 if(!D)return
 if(today()!==d&&!modal.open){month=today().slice(0,7);render();return}
 if(!D.timer)return
 const t=D.timer,s=Math.floor((t.limit?Math.max(0,t.limit*60000-elapsed()):elapsed())/1000)
 $$('[data-clock]').forEach(el=>el.textContent=t.limit&&!s?'時間です':[Math.floor(s/3600),Math.floor(s%3600/60),s%60].map(n=>String(n).padStart(2,'0')).join(':'))
}
function timerStart(t){
 if(D.timer)return go(1)
 popup('学習を開始',select('cat','内容',categories,t?.cat)+select('mode','計測方法',['ストップウォッチ','カウントダウン'])+num('limit','カウントダウン（分）',t?.min||25,1,1440)+sub(t?esc(t.title)+' として計測します。':''),o=>{D.timer={cat:o.cat,task:o.cat===t?.cat?t:null,date:d,start:Date.now(),ms:0,limit:o.mode==='ストップウォッチ'?0:o.limit};page=1;scrollTo(0,0)},'開始')
}
function timeForm(t={},timer=false){
 popup('学習時間',date('date','学習日',t.date||d,true)+select('cat','内容',categories,t.cat)+input('min','時間（分）',t.min??30,'number','required min="0.01" max="1440" step="any"')+num('count','演習数（任意）',t.count||0)+area('memo','メモ',t.memo)+(timer&&D.timer.task?check('done','メニューも完了にする',true):''),o=>{
 if(timer){if(o.done&&D.timer.date===d)finish(D.timer.task,true);D.timer=null}
 delete o.done;upsert('times',t,o)
 })
}
function upsert(k,t,o){if(t.id)Object.assign(t,o);else D[k].push({id:uid(),...o})}
function actions(k,t){return wrap(btn('edit','編集',k+':'+t.id),btn('delete','削除',k+':'+t.id,'danger'))}
function records(){
 const t=D.timer
 return section('学習タイマー',t?sub(esc(t.cat)+(t.limit?' ・ '+t.limit+'分のカウントダウン':' ・ ストップウォッチ'))+'<div class="timer" data-clock></div>'+wrap(btn('pause',t.start?'一時停止':'再開'),btn('stop','終了・記録'),btn('discard','破棄','','danger')):btn('start',icon(6)+'学習を開始',-1,'primary'))+
 tutorSummary()+section('記録を追加',wrap(btn('import','CSV取込'),btn('time','＋ 学習時間'),btn('go','科目A 模試',9),btn('go','科目B',8),btn('go','参考書',7),btn('go','暗記カード',6),link()))+
 detail('取り込み履歴（'+D.imports.length+'）',D.imports.slice().reverse().map(i=>line(esc(i.file)+sub(new Date(i.at).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo'})+' ・ '+i.count+'件')+wrap(btn('batch','正解の自己評価',i.session),btn('undoImport','取り消す',i.session,'danger')))).join('')||sub('未登録'))+
 section('時間の記録',sub('家庭教師の推定時間も含みます。CSVからの推定時間は含みません。')+D.times.slice().reverse().sort((a,b)=>b.date.localeCompare(a.date)).map(t=>line(row('<b>'+esc(t.cat)+'</b>',duration(t.min))+sub(esc(t.date)+' '+esc(t.memo))+(t.lesson?sub(esc(t.field)+' ・ '+t.right+'/'+t.questions+'問 ・ '+pct(t.right,t.questions)+(t.weak?' ／ '+esc(t.weak):'')):'')+(t.source?btn('go','元の記録を編集',t.cat===categories[1]?8:9):actions('times',t)))).join(''))
}
function showPreview(batch){
 popup('取り込み前の確認',batch.map(p=>section(esc(p.file),p.error?esc(p.error):p.duplicate?'登録済み・同一ファイルを除外':summaryStats(p.items)+sub('不正な行 '+(p.errors.join('、')||'なし'))+p.items.map(e=>e.check?check(e.id,e.name+' '+e.date+' '+e.result+' 同日再解答として追加'):sub(esc(e.name)+' '+e.result+' '+e.date)).join(''))).join('')+sub('同じ日の同じ問題はチェックした行だけ追加します。下の行・後のファイルを後の解答として扱います。'),async o=>{
 const before=D.imports.length
 commit(batch,D,new Set(Object.keys(o)));await save();render()
 const ids=D.imports.slice(before).map(i=>i.session)
 if(ids.length){batchRate(ids);return false}toast('追加対象がありません')
 },'選択内容を取り込む')
}
function summaryStats(rows){let s=stats(rows);return metrics(['正解',s.c],['不正解',s.w],['スキップ',s.s])}
function batchRate(ids){
 const rows=D.events.filter(e=>ids.includes(e.session)&&e.result==='○')
 popup('取り込み結果',summaryStats(D.events.filter(e=>ids.includes(e.session)))+sub('任意で、自信のなかった正解を選択してください。')+rows.map(e=>check(e.id,e.name+' ・ '+e.minor)).join('')+select('rate','選択した問題の評価',ratings,ratings[5]),o=>{rows.filter(e=>o[e.id]).forEach(e=>e.rating=ratings.indexOf(o.rate))},'完了')
}
const filters=['今日','期限超過','明日','今後7日','基礎学習','再挑戦','苦手','定着済み','すべて','未解消スキップ']
function reviews(){
 const groups=[V.due,V.late,V.qs.filter(q=>q.due===add(d,1)),V.qs.filter(q=>q.due>d&&q.due<=add(d,7)),V.base,V.retry,V.qs.filter(q=>q.wrong||q.level==='自信なし'),V.qs.filter(q=>q.level==='定着済み'),V.qs,V.qs.filter(q=>q.base)]
 const rows=groups[filter].filter(q=>[q.name,q.minor,q.field,q.major,q.note.tag,q.note.memo].join(' ').includes(search))
 return wrap(btn('go','暗記 '+V.cards.length+'枚',6),btn('go','科目B '+D.papers.filter(p=>p.due&&p.due<=d).length+'件',8),btn('go','参考書',7))+
 section('',wrap(...filters.map((f,i)=>btn('filter',f+' '+groups[i].length,i,filter===i?'active':'')))+input('search','問題名・分野・タグ・メモ',search,'search')+btn('search','検索')+sub('スキップした問題は、解説から知らない用語を調べて基礎学習を完了すると再挑戦に移ります。'))+
 rows.slice(off,off+30).map(q=>section('',row('<b>'+esc(q.name)+'</b>',chip(esc(q.level)))+sub(esc(q.minor)+' ・ 前回 '+q.result+'　'+q.date)+
 row('次回 '+(q.due||'基礎学習後'),btn('question','詳細・記録',q.qid))+
 sub('解答 '+q.history.length+'回 ／ 誤答 '+q.wrong+'回 ／ 連続正解 '+q.streak+'日')+sub(esc(q.note.memo))+
 wrap(link(q.url),q.base&&!q.ready?btn('base','基礎学習を完了',q.qid):btn('answer','結果を記録',q.qid))+bookMatch(q))).join('')+
 (!rows.length?section('対象の問題はありません',sub('別の分類を選ぶか、学習記録からCSVを取り込んでください。')):'')+wrap(off?btn('prev','前へ'):'',rows.length>off+30?btn('next','次へ'):'')
}
const bookMatch=q=>D.books.filter(b=>b.minor===q.minor||!b.minor&&(b.major===q.major||!b.major&&b.field===q.field)).map(b=>sub(esc(b.title+' '+b.chapter+' '+b.part)+' p.'+b.from+'–'+b.to)).join('')
function question(q){
 popup(q.name,sub(esc([q.field,q.major,q.minor].join(' › ')))+bookMatch(q)+wrap(link(q.url),btn('answer','結果を記録',q.qid),btn('makeCard','＋ カード',q.qid))+
 select('rating','前回の自己評価',ratings,ratings[q.rating])+select('tag','タグ',['なし','計算問題','暗記問題'],q.note.tag)+area('reason','分からなかった理由',q.note.reason)+area('memo','メモ',q.note.memo)+
 detail('全解答履歴 '+q.history.length+'件',q.history.map(e=>line(esc(e.date+' '+e.result+' '+ratings[e.rating])+sub(esc(e.file||'手動'))+btn('delete','この解答を削除','events:'+e.id,'danger'))).join('')),o=>{q.history.at(-1).rating=ratings.indexOf(o.rating);D.notes[q.qid]={...q.note,...o}})
}
function answer(q){
 popup(q.name,link(q.url)+select('result','今回の結果',['○ 正解','× 不正解','- スキップ'])+select('rating','自己評価（任意）',ratings)+area('memo','メモ',q.note.memo),o=>{
 const {qid,url,name,year,season,number,field,major,minor}=q
 D.events.push({qid,url,name,year,season,number,field,major,minor,id:uid(),at:new Date().toISOString(),date:today(),result:o.result[0],rating:ratings.indexOf(o.rating)})
 D.notes[q.qid]={...q.note,memo:o.memo};toast('結果を保存しました')
 })
}
function analysis(){
 const s=stats(D.events),r=stats(V.again),f=stats(V.first),l=stats(V.later),sk=V.qs.filter(q=>q.skipped),rec=sk.filter(q=>q.recovered).length
 const week=add(d,-((new Date(d).getUTCDay()+6)%7))
 return section('科目A ・ 全 '+s.n+' 件',summaryStats(D.events)+metrics(['解答正答率',s.acc],['全体正解率',s.all],['スキップ率',s.skip])+metrics(['初見正答率',f.acc],['復習正答率',r.acc],['再正解率',l.all])+
 sub('初見 '+f.n+'問（今日の新規 '+V.first.filter(e=>e.date===d).length+'問） ・ 復習 '+r.n+'件 ／ 目標 '+C.aRate+'%')+
 '<progress value="'+V.qs.length+'" max="'+C.pool+'"></progress>'+sub('演習済み '+V.qs.length+' / '+C.pool+'問 ・ 網羅率 '+pct(V.qs.length,C.pool))+
 detail('指標の読み方',sub('解答正答率は正解÷解答（○と×）。全体正解率とスキップ率は正解、スキップをそれぞれ全件で割ります。初見は記録上の初回、復習は2回目以降の解答正答率。再正解率は直前の正解から7日以上経った再出題のうち正解した割合です。網羅率は異なる問題数÷設定総数。未出題の内訳は推定しません。苦手順は初見全体正解率65%と全体正解率35%の加重平均が低い順。')))+
 section('直近7日間の解答正答率',graph(seven().map(fmt),seven().map(x=>{let a=stats(D.events.filter(e=>e.date===x));return a.c+a.w?100*a.c/(a.c+a.w):null}),'%'))+
 section('スキップからの回復',metrics(['正解に変化',rec+'問'],['解消率',pct(rec,sk.length)],['現在未解消',V.base.length+V.retry.length])+sub('一度でもスキップ後に正解した問題 ÷ スキップ経験のある問題。現在の状態は最新の解答を使用。')+detail('未理解分野ランキング',rank(V.areas.filter(x=>x.s).sort((a,b)=>b.s/b.n-a.s/a.n),true)))+
 section('苦手分野と学習段階',sub('初見3問未満は現状把握。以降はスキップ率と初見・復習成績から提案します。')+V.areas.map(x=>line(row(esc(x.name),btn('stage',esc(steps[x.step]),x.name))+sub('全体 '+x.all+' ・ スキップ '+x.s+'件 / '+x.n+'件'))).join(''))+
 [['field','分野'],['major','大分類'],['minor','中分類'],['year','年度']].map(([k,label])=>detail(label+'別の成績',[...group(D.events,k)].map(([key,rows])=>{let a=stats(rows);return line(esc(key)+sub('解答 '+a.acc+' ／ 全体 '+a.all+' ／ スキップ '+a.s+'件（'+a.skip+'）')+btn('drill','問題を表示',key))}).join(''))).join('')+
 detail('誤答の多い問題',V.qs.filter(q=>q.wrong).sort((a,b)=>b.wrong-a.wrong).slice(0,30).map(q=>btn('question',esc(q.name)+' '+q.wrong+'回',q.qid)).join(''))+
 detail('復習段階別',Array.from({length:6},(_,i)=>line(row(i+'日'+(i===5?'以上':'')+'連続正解',V.qs.filter(q=>Math.min(q.streak,5)===i).length+'問'))).join(''))+
 section('学習時間 ・ 累計 '+duration(sum(D.times.map(t=>t.min))),metrics(['今日',duration(minutes(D,d))],['今週',duration(minutes(D,week,d))],['今月',duration(minutes(D,d.slice(0,7)+'-01',d))])+weekGraph()+categories.map(k=>row(sub(k),duration(sum(D.times.filter(t=>t.cat===k).map(t=>t.min))))).join('')+wrap(btn('go','ヒートマップ',4),btn('go','科目B分析',8),btn('go','科目A模試',9)))
}
function scheduled(x){return V.qs.filter(q=>q.due===x).length+[...D.cards,...D.papers,...D.books].filter(t=>t.due===x).length}
function calendar(){
 const first=month+'-01',week=add(d,-((new Date(d).getUTCDay()+6)%7)),target=sum(Array.from({length:7},(_,i)=>D.days[add(week,i)]?.cap||0))
 let cells='<div></div>'.repeat(new Date(first).getUTCDay())
 for(let x=first;x.startsWith(month);x=add(x,1)){
 const m=minutes(D,x),cap=D.days[x]?.cap,n=scheduled(x)
 cells+=`<button data-a="day" data-id="${x}" class="${x===d?'now ':''}${m?'heat':''}" style="--heat:${Math.min(42,10+m/6)}%">${+x.slice(-2)}<small>${Math.round(m)}/${cap??'–'}</small><small>${cap===0?'休 ':''}${n?'復'+n:''}</small></button>`
 }
 return countdown()+section('',row(btn('month','‹',-1),'<b>'+month.replace('-','年')+'月</b>'+btn('month','›',1))+'<div class="cal"><small>日</small><small>月</small><small>火</small><small>水</small><small>木</small><small>金</small><small>土</small>'+cells+'</div>'+sub('実績 / 可能時間（分）　復＝復習件数　休＝休養日。濃いほど長時間。日付を押して変更。')+btn('month','今月',0))+
 section('目標への進み具合',sub('今週（月〜日） '+duration(minutes(D,week,add(week,6)))+' / '+duration(target)+' ・ '+pct(minutes(D,week,add(week,6)),target))+
 [['冬休み',C.start,C.winter,C.wH],['科目Aまで',add(C.winter,1),C.a,C.aH],['科目Bまで',add(C.a,1),C.b,C.bH],['総目標',C.start,C.b,C.total]].map(([k,x,y,h])=>{
 const actual=minutes(D,x,y),left=Math.max(0,h*60-actual),days=Math.max(0,gap(d>x?d:x,y)+1)
 const known=Object.entries(D.days).filter(([day,v])=>day>=x&&day>=d&&day<=y&&v.cap!=null)
 const free=days-known.length,need=Math.max(0,left-sum(known.map(([day,v])=>Math.max(0,v.cap-minutes(D,day)))))
 return line(row('<b>'+k+'</b>',duration(actual)+' / '+h+'時間')+`<progress max="${h*60}" value="${actual}"></progress>`+sub(x+' 〜 '+y+' ・ '+pct(actual,h*60))+sub('残り '+duration(left)+(days?' ／ 1日平均 '+Math.ceil(left/days)+'分':' ／ 期間終了'))+(need&&days?sub(free?'未設定日に平均 '+Math.ceil(need/free)+'分必要':'予定にあと '+duration(need)+'必要'):''))
 }).join(''))+section('試験予定（仮）',sub('申込 '+C.open+' 〜 '+C.close)+row('科目A '+C.a,'科目B '+C.b)+btn('go','目標・日程を変更',5))
}
function cards(){
 let rows=D.cards.filter(t=>(!favorite||t.star)&&[t.term,t.meaning,t.field].join(' ').includes(search)).sort((a,b)=>a.due.localeCompare(b.due))
 return section('本日の対象 '+V.cards.length+'枚',wrap(btn('makeCard','＋ カード'),btn('favorite',favorite?'すべて表示':'お気に入りのみ'))+input('search','用語・意味・分野',search,'search')+btn('search','検索'))+
 rows.map(t=>section('',row('<b>'+esc(t.term)+'</b>',btn('star',t.star?'★':'☆',t.id))+sub(esc(t.field)+' ・ '+t.due)+(t.qid?btn('question','関連問題',t.qid):'')+detail('裏面を見る',esc(t.meaning)+wrap(...['覚えていない','曖昧','覚えた'].map((x,i)=>btn('rate',x,t.id+':'+i))))+wrap(btn('today','今日に追加',t.id),actions('cards',t)))).join('')
}
function cardForm(t={},q){
 popup('暗記カード',input('term','用語',t.term,'text','required')+area('meaning','意味・説明',t.meaning)+input('field','分野',t.field||q?.minor)+date('due','復習日',t.due||d,true)+select('question','関連問題',['なし',...V.qs.map(x=>x.name)],q?.name||V.qs.find(x=>x.qid===t.qid)?.name),o=>{o.qid=V.qs.find(x=>x.name===o.question)?.qid;upsert('cards',t,o)})
}
function books(){
 return btn('book','＋ 参考書・目次を登録')+sub('参考書がなくても、復習の基礎学習リストから始められます。')+D.books.map(t=>section(esc(t.title),esc(t.chapter+' '+t.part)+' p.'+t.from+'–'+t.to+sub(esc(t.minor||t.major||t.field)+' ・ '+t.current+' / '+t.pages+'ページ　'+t.round+'周目')+sub('完了 '+(t.finish||'未完了')+' ／ 復習 '+(t.due||'未設定'))+sub(esc(t.memo))+actions('books',t))).join('')
}
function bookForm(t={}){
 popup('参考書・範囲の登録',input('title','書名',t.title,'text','required')+num('pages','総ページ',t.pages,1)+num('current','現在のページ',t.current||0)+input('chapter','章',t.chapter)+input('part','節',t.part)+num('from','開始ページ',t.from||1,1)+num('to','終了ページ',t.to||1,1)+['field','major','minor'].map((k,i)=>input(k,['分野','大分類','中分類'][i],t[k])).join('')+date('finish','完了日',t.finish)+input('level','理解度',t.level)+date('due','復習予定日',t.due)+num('round','周回数',t.round||1,1)+area('memo','メモ',t.memo)+(t.id?'':area('bulk','目次一括登録（任意）1行に 章,節,開始,終了,中分類。入力時は上の章・節・範囲を置き換えます。')),o=>{
 const rows=o.bulk?csv(o.bulk).map(([chapter,part,a,b,minor])=>({...o,chapter,part,from:+a,to:+b,minor} ) ):[o]
 if(!rows.length||rows.some(r=>!Number.isInteger(r.from)||!Number.isInteger(r.to)||r.from<1||r.to<r.from||r.to>r.pages||r.current>r.pages||r.minor===undefined))throw Error('目次とページ範囲を確認してください')
 rows.forEach(r=>{delete r.bulk;upsert('books',t,r)})
 })
}
function papers(){
 return section('選択候補 ・ 目標 '+C.bRate+'%',sub('情報セキュリティは必須。5問150分、1問の目安は30分です。')+btn('choose','選択分野を変更')+
 fieldsB.map((f,i)=>{
 const rows=D.papers.filter(t=>t.field===f).sort((a,b)=>a.date.localeCompare(b.date)),n=rows.length
 return line((!i?chip('必須'):C.choices.includes(f)?chip('候補'):'')+' '+f+sub(n?'平均 '+pct(sum(rows.map(t=>t.score/t.max)),n)+' ・ '+round(sum(rows.map(t=>t.min))/n)+'分 ／ 推移 '+rows.map(t=>pct(t.score,t.max)).join(' → '):'未演習'))
 }).join(''))+section('誤答の原因', [...group(D.papers.filter(t=>t.reason),'reason')].map(([k,v])=>line(esc(k)+' ・ '+v.length+'件')).join('')||sub('未登録'))+paperList('papers')
}
function mocks(){return section('80問・150分',sub('目標 '+C.aRate+'% ／ 1問あたり約113秒')+link())+paperList('mocks')}
function paperList(k){return btn('paper','＋ 演習結果を記録',k,'primary')+D[k].slice().reverse().map(t=>section(esc(t.year+' '+(t.field||'科目A')+' '+(t.number||'')),row('<strong>'+pct(t.score,t.max)+'</strong>',t.min+'分 ／ '+(k==='mocks'?150:30)+'分')+sub(t.date+' ・ '+(t.due?'復習 '+t.due:''))+sub(esc([t.miss,t.reason,t.point,t.memo].filter(Boolean).join(' ／ ')))+actions(k,t))).join('')}
function paperForm(k,t={}){
 const b=k==='papers'
 popup(b?'科目B 演習':'科目A 模試',date('date','学習日',t.date||d,true)+input('year','演習年度・期',t.year,'text','required')+(b?num('number','問題番号',t.number||1,1,11)+select('field','分野',fieldsB,t.field)+num('max','満点',t.max||20,1):'')+num('score',b?'自己採点':'正解数（80問中）',t.score??0)+num('min','解答時間（分）',t.min??(b?30:150),1,1440)+(b?area('miss','間違えた設問',t.miss)+area('reason','理由',t.reason)+area('point','解答のポイント',t.point)+date('due','復習日',t.due):'')+area('memo','メモ',t.memo)+check('log','学習時間にも反映（計測済みなら解除）',t.log??true),o=>{
 o.max=b?o.max:80;if(o.score>o.max)throw Error('満点を超えています')
 o.id=t.id||uid();o.log=!!o.log;upsert(k,t,o)
 D.times=D.times.filter(x=>x.source!==o.id)
 if(o.log)D.times.push({id:uid(),source:o.id,cat:categories[b?1:6],date:o.date,min:o.min,memo:o.year})
 })
}
const dates={start:'学習開始日',winter:'冬休み終了',open:'申込開始',close:'申込締切',a:'科目A（仮）',b:'科目B（仮）'}
const numbers={wH:'冬休み（時間）',aH:'冬休み後〜A（時間）',bH:'A終了後〜B（時間）',total:'総目標（時間）',aRate:'A目標（%）',bRate:'B目標（%）',pool:'問題総数',unit:'標準時間（分/問）',wrong:'不正解（日）',unsure:'自信なし（日）',i1:'初回正解（日）',i2:'2連続（日）',i3:'3連続（日）',i4:'4連続（日）',i5:'5連続以上（日）'}
function settings(){
 return section('学習設定',sub('配色　'+esc(C.theme)+' ／ 計画　'+esc(C.mode))+wrap(btn('config','日程・目標・配色'),btn('interval','復習間隔'),btn('reset','設定の初期化'))) +
 section('データ管理',sub('前回のバックアップ出力　'+(D.backup||'未実施'))+sub('データはこのブラウザ内だけに保存されます。週に一度、JSONをファイルに保存してください。')+wrap(btn('backup','JSONを保存'),btn('restore','JSONから復元'),btn('export','学習時間CSV'),btn('exportAnswers','解答履歴CSV')))+section('保存領域',sub('AP Note ・ 形式 v2 ／ '+(navigator.serviceWorker?.controller?'オフライン対応中':'初回はオンラインで再読み込みしてください'))+btn('wipe','全データを削除','','danger'))
}
function config(interval){
 popup(interval?'復習間隔':'日程・目標・配色',(interval?sub('変更すると既存の問題も再計算します。'):select('theme','配色',['自動','ライト','ダーク'],C.theme)+select('mode','学習計画',['自動','科目A中心','科目B中心'],C.mode)+Object.entries(dates).map(([k,l])=>date(k,l,C[k],true)).join(''))+Object.entries(numbers).slice(interval?8:0,interval?undefined:8).map(([k,l])=>num(k,l,C[k],1,k.endsWith('Rate')?100:99999)).join(''),o=>{
 if(!interval&&!(o.start<=o.winter&&o.winter<o.a&&o.a<o.b&&o.open<=o.close))throw Error('日付の順序を確認してください')
 Object.assign(C,o)
 })
}
function download(name,content,type){
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([content],{type}));a.download='AP-Note-'+d+'-'+name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000)
}
function exportCSV(answers){
 const rows=answers?[['学習日','問題名','分野','大分類','中分類','正誤','自己評価','URL'],...D.events.map(e=>[e.date,e.name,e.field,e.major,e.minor,e.result,ratings[e.rating],e.url])]:[['学習日','カテゴリ','分','問題数','メモ'],...D.times.map(t=>[t.date,t.cat,t.min,t.count,t.memo])]
 download(answers?'answers.csv':'time.csv','\uFEFF'+rows.map(row=>row.map(x=>{let s=String(x??'');if(/^\s*[=+@-]/.test(s)&&s!=='-')s="'"+s;return '"'+s.replaceAll('"','""')+'"'}).join(',')).join('\r\n'),'text/csv;charset=utf-8')
}
function pick(restore){
 const f=document.createElement('input');f.type='file';f.multiple=!restore;f.accept=restore?'.json,application/json':'.csv,text/csv'
 f.onchange=async()=>{try{
 if(!f.files.length)return
 if(!restore)return showPreview(await preview(f.files,D))
 const next=migrate(JSON.parse(await f.files[0].text()));derive(next,d)
 if(confirm('現在の全データを置き換えます。解答 '+next.events.length+'件、時間記録 '+next.times.length+'件を復元しますか？')){D=next;await save();go(0);toast('復元しました')}
 }catch(e){alert('読込失敗　'+e.message)}}
 f.click()
}
document.addEventListener('click',async ev=>{
 const button=ev.target.closest('button[data-a]');if(!button)return
 const {a,id}=button.dataset,i=+id,q=V.qs.find(q=>q.qid===id),t=tasks[i],day=D.days[d]??{},card=D.cards.find(x=>x.id===id),[k,key]=id.split(':'),item=Array.isArray(D[k])?D[k].find(x=>x.id===key):null
 const manual=()=>{D.days[d]=day;return day.manual=tasks.slice()}
 switch(a){
 case 'go':search='';favorite=false;return go(i)
 case 'close':return modal.close()
 case 'day':return setDay(id)
 case 'cap':$('[name=cap]').value=id;return
 case 'editPlan':return editPlan()
 case 'regen':day.manual=null;break
 case 'task':return popup('メニュー編集',input('title','内容',t?.title,'text','required')+select('cat','種類',categories,t?.cat)+num('min','時間（分）',t?.min||10,1,1440)+num('count','問題数・範囲数',t?.count||1,1),o=>{
 const rows=manual();rows.splice(i<0?0:i,i<0?0:1,{key:t?.key||uid(),reason:'手動で設定',...o})
 })
 case 'up':case 'down':case 'removeTask':{
 const rows=manual();rows.splice(i,1);if(a!=='removeTask')rows.splice(Math.max(0,i+(a==='up'?-1:1)),0,t)
 await save();render();return editPlan()}
 case 'done':return popup('メニュー完了',esc(t.title)+sub('計測済みなら時間の追加は不要です。')+check('log','予定の'+t.min+'分を実績に追加する'),o=>{
 if(o.log)D.times.push({id:uid(),cat:t.cat,date:d,min:t.min,memo:t.title})
 finish(t,!!o.log)
 },'完了')
 case 'undoTask':day.done=day.done.filter(x=>x.key!==id);day.manual=null;break
 case 'target':{
 const target={late:1,due:0,base:4,retry:5,weak:8}[t.key]
 if(target!=null){filter=target;search=t.key==='weak'?t.title.replace('の演習',''):'';return go(2)}
 if([1,4,5,6].includes(categories.indexOf(t.cat)))return go([0,8,0,0,7,6,9][categories.indexOf(t.cat)])
 return popup(t.title,sub(esc(t.reason))+link()+btn('start','計測を開始',i,'primary'))}
 case 'start':return timerStart(t)
 case 'pause':{const timer=D.timer;timer.ms=elapsed();timer.start=timer.start?0:Date.now();break}
 case 'stop':D.timer.ms=elapsed();D.timer.start=0;await save();render();return timeForm({cat:D.timer.cat,date:D.timer.date,min:Math.max(.01,Math.round(elapsed()/600)/100),memo:D.timer.task?.title},true)
 case 'discard':if(!confirm('計測を破棄しますか？'))return;D.timer=null;break
 case 'lessonGuide':{
 const guide='今後、授業終了時に毎回、採点・解説の最後に「AP Noteに登録」というMarkdownリンクを付けて。URLは '+new URL('.',location.href).href+'#ap=回数~推定分数~正解数~問題数~YYYY-MM-DD~授業名~分野~苦手項目。数字は半角整数、日付は日本時間の学習日。問題なしは0~0。推定時間は授業量に基づき、本文にも推定と明記。末尾3項目は短くし、空白と記号を避けて日本語で書く。苦手なしなら復習ポイントを書く。'
 try{await navigator.clipboard.writeText(guide);toast('家庭教師のチャットに貼り付けてください')}catch{popup('家庭教師への指示',area('guide','コピーして家庭教師のチャットへ',guide))}
 return}
 case 'lesson':return lessonForm()
 case 'lessonMin':modal.querySelector('[name=min]').value=i;return
 case 'pasteLesson':{const raw=prompt('授業リンクを貼り付けてください');if(raw)openTutor(raw);return}
 case 'time':return timeForm()
 case 'import':return pick(false)
 case 'batch':return batchRate([id])
 case 'undoImport':if(!confirm('このファイルの解答だけを取り消しますか？'))return;D.events=D.events.filter(e=>e.session!==id);D.imports=D.imports.filter(x=>x.session!==id);break
 case 'delete':if(!item||!confirm(item.lesson?'授業と関連する復習カードを削除しますか？':'この記録を削除しますか？'))return;if(item.lesson)D.cards=D.cards.filter(c=>c.lessonId!==key);D[k]=D[k].filter(x=>x.id!==key);D.times=D.times.filter(x=>x.source!==key);break
 case 'edit':return k==='times'?(item.lesson?lessonForm(item):timeForm(item)):k==='cards'?cardForm(item):k==='books'?bookForm(item):paperForm(k,item)
 case 'filter':filter=i;search='';return go(2)
 case 'drill':search=id;filter=8;return go(2)
 case 'search':search=$('[name=search]').value;off=0;return render()
 case 'prev':case 'next':off+=a==='next'?30:-30;render();return scrollTo(0,0)
 case 'question':if(!q)return alert('関連問題は削除されています');return question(q)
 case 'answer':return answer(q)
 case 'base':D.notes[id]={...q.note,base:q.id,finished:d};toast('再挑戦に追加しました');break
 case 'stage':return popup(id,select('stage','学習段階',['自動',...steps],steps[D.stages[id]]),o=>{if(o.stage==='自動')delete D.stages[id];else D.stages[id]=steps.indexOf(o.stage)})
 case 'month':month=i?add(month+(i>0?'-28':'-01'),i>0?5:-1).slice(0,7):d.slice(0,7);return render()
 case 'book':return bookForm()
 case 'makeCard':return cardForm({},q)
 case 'favorite':favorite=!favorite;return render()
 case 'star':card.star=!card.star;break
 case 'today':card.due=d;break
 case 'rate':{
 const c=D.cards.find(x=>x.id===k)
 if(c.lessonId&&+key===2&&c.offset<7){D.cards=D.cards.filter(x=>x!==c);D.times.find(t=>t.id===c.lessonId)?.completed?.push(c.offset);toast("復習完了");break}
 c.stage=+key===2?Math.min(5,(c.stage||0)+(c.last===d&&c.stage?0:1)):0;c.last=d;c.rating=+key;c.due=add(d,c.stage?C['i'+c.stage]:+key?C.unsure:C.wrong);toast('次回 '+c.due);break}
 case 'choose':return popup('科目B 選択候補',sub('情報セキュリティは常に含まれます。')+fieldsB.slice(1).map(x=>check(x,x,C.choices.includes(x))).join(''),o=>C.choices=Object.keys(o))
 case 'paper':return paperForm(id)
 case 'config':case 'interval':return config(a==='interval')
 case 'backup':D.backup=d;download('backup.json',JSON.stringify(D),'application/json');break
 case 'restore':return pick(true)
 case 'export':case 'exportAnswers':return exportCSV(a==='exportAnswers')
 case 'reset':if(!confirm('設定を初期値に戻しますか？'))return;D.cfg=defaults();D.stages={};break
 case 'wipe':if(!confirm('すべての学習データと設定を削除しますか？')||prompt('元に戻せません。「削除」と入力してください')!=='削除')return;D=fresh();page=0;break
 }
 modal.close();await save();render()
})
const req=indexedDB.open('ap-note:'+new URL('.',location.href).pathname,1)
req.onupgradeneeded=()=>req.result.createObjectStore('state')
req.onerror=()=>main.textContent='保存領域を開けません。ブラウザの設定を確認してください。'
req.onsuccess=()=>{
 db=req.result
 const read=db.transaction('state').objectStore('state').get('main')
 read.onsuccess=()=>{try{
 D=read.result?migrate(read.result):fresh();render();readTutor();window.addEventListener("hashchange",readTutor);setInterval(tick,1000)
 document.addEventListener('visibilitychange',tick)
 matchMedia('(prefers-color-scheme: dark)').onchange=render
 }catch(e){main.textContent='データを読み込めません　'+e.message}}
}
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>toast('オフライン準備に失敗しました'))


const tutorName='ChatGPT家庭教師'
function tutorSummary(){
 const rows=D.times.filter(t=>t.lesson)
 const total=key=>sum(rows.map(t=>t[key]))
 return section(tutorName,wrap(btn('lesson','＋ 授業を記録','','primary'),btn('pasteLesson','リンクを貼り付け'),btn('lessonGuide','家庭教師への指示をコピー'))+
 (rows.length?metrics(['授業',rows.length+'回'],['累計',duration(total('min'))],['正答率',pct(total('right'),total('questions'))]):sub('授業終了後のリンクから、時間や採点結果をまとめて入力できます。')))
}
function tutorLink(raw){
 const parts=raw.match(/#ap=([^\s)]+)/)?.[1]?.split('~')
 if(!parts||parts.length!==8)throw Error('授業リンクの形式を確認してください')
 const [lesson,min,right,questions,date,title,field,weak]=parts.map(decodeURIComponent)
 if(![lesson,min,right,questions].every(x=>/^\d{1,5}$/.test(x))||!+lesson||!+min||+min>1440||+right>+questions||!valid(date)||!title.trim())throw Error('回数・時間・得点・学習日を確認してください')
 return {lesson:+lesson,min:+min,right:+right,questions:+questions,date,title,field,weak,estimate:+min}
}
function openTutor(raw){
 try{
 const t=tutorLink(raw)
 go(1)
 const existing=D.times.find(x=>x.lesson===t.lesson)
 lessonForm(existing||t,!!existing)
 }catch(e){alert(e.message)}
}
function readTutor(){
 if(!location.hash.startsWith('#ap='))return
 const raw=location.hash
 history.replaceState(null,'',location.pathname+location.search)
 openTutor(raw)
}
function lessonForm(t={},duplicate=false){
 popup(duplicate?'登録済みの授業を編集':tutorName,
 (duplicate?sub('同じ回があるため、保存済みの内容を表示しています。'):'')+
 date('date','学習日',t.date||today(),true)+num('lesson','第何回',t.lesson,1)+
 input('title','授業名',t.title,'text','required')+input('field','分野',t.field)+
 num('min',t.estimate?'時間（AI推定 '+t.estimate+'分）':'時間（分）',t.min,1,1440)+
 wrap(...[10,15,20,25,30,45,60].map(n=>btn('lessonMin',n+'分',n)))+
 num('right','正解数',t.right??0)+num('questions','問題数（演習なしは0）',t.questions??0)+
 area('weak','苦手項目・復習メモ',t.weak)+sub('学習日の翌日・3日後・7日後に暗記カードを追加します。'),o=>{
 if(!o.title.trim()||!valid(o.date)||o.date>today()||o.right>o.questions)throw Error('授業名・学習日・正解数を確認してください')
 if(D.times.some(x=>x.lesson===o.lesson&&x.id!==t.id))throw Error('この回は登録済みです。時間の記録から編集できます。')
 const id=t.id||uid(),memo='第'+o.lesson+'回 '+o.title
 upsert('times',t.id?t:{},{...o,id,memo,cat:tutorName,estimate:t.estimate,completed:t.completed||[]})
 for(const n of [1,3,7]){
 if(t.completed?.includes(n))continue
 const card=D.cards.find(c=>c.lessonId===id&&c.offset===n)
 const body={term:memo+'（'+n+'日後）',meaning:o.weak||o.title,field:o.field}
 if(!card)D.cards.push({...body,id:uid(),lessonId:id,offset:n,due:add(o.date,n)})
 else Object.assign(card,body,card.last?{}:{due:add(o.date,n)})
 }
 })
}
