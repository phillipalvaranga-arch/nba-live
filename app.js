const API='https://site.web.api.espn.com/apis/site/v2/sports/basketball/nba',API2='https://site.api.espn.com/apis/site/v2/sports/basketball/nba',STD='https://site.web.api.espn.com/apis/v2/sports/basketball/nba/standings';
const TZ='America/Chicago',$=s=>document.querySelector(s),app=$('#app');let timer=null,rt=0;
const VERSION='nbalive-v13';
const FETCH_MS=7000;
function lsGet(k,d=''){try{const v=localStorage.getItem(k);return v==null?d:v}catch(e){return d}}
function lsSet(k,v){try{localStorage.setItem(k,v)}catch(e){}}
function eventId(e){return String(e?.id||e?.uid||'')}
function dedupeEvents(list){const out=[],seen=new Set();for(const e of list||[]){const id=eventId(e);if(id){if(seen.has(id))continue;seen.add(id)}out.push(e)}return out}
function favs(){try{const x=JSON.parse(lsGet('favs','[]')||'[]');if(!Array.isArray(x))return[];const out=[],seen=new Set();for(const raw of x){const id=String(raw).trim();if(!id||seen.has(id))continue;seen.add(id);out.push(id)}if(out.length!==x.length||out.some((v,i)=>String(x[i])!==v))lsSet('favs',JSON.stringify(out));return out}catch(e){return[]}}
const isFav=id=>favs().includes(String(id));
function togFav(id){id=String(id);let f=favs();f=f.includes(id)?f.filter(x=>x!==id):[...f,id];lsSet('favs',JSON.stringify(f));route()}
function altEspn(u){
  if(u.includes('site.web.api.espn.com'))return u.replace('site.web.api.espn.com','site.api.espn.com');
  if(u.includes('site.api.espn.com'))return u.replace('site.api.espn.com','site.web.api.espn.com');
  return'';
}
function timed(promise,ms){
  return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(Error('timeout')),ms);
    promise.then(v=>{clearTimeout(timer);resolve(v)},e=>{clearTimeout(timer);reject(e)});
  });
}
async function fetchJson(u,ms=FETCH_MS){
  const ctrl=typeof AbortController==='function'?new AbortController():null;
  const timer=setTimeout(()=>{try{ctrl&&ctrl.abort()}catch(e){}},ms);
  try{
    const r=await timed(fetch(u,ctrl?{signal:ctrl.signal,cache:'no-store'}:{cache:'no-store'}),ms);
    if(!r.ok)throw Error(String(r.status));
    return await timed(r.json(),ms);
  }catch(e){
    if(e&&(e.name==='AbortError'||e.message==='timeout'))throw Error('timeout');
    throw e;
  }finally{clearTimeout(timer)}
}
const j=async u=>{
  try{return await fetchJson(u)}
  catch(e){
    const alt=altEspn(u);
    if(!alt)throw e;
    try{return await fetchJson(alt)}
    catch(e2){throw Error(e2.message||e.message||'network')}
  }
};
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const ctDate=(d=new Date())=>new Intl.DateTimeFormat('en-CA',{timeZone:TZ}).format(d);
const ctTime=s=>new Date(s).toLocaleTimeString('en-US',{timeZone:TZ,hour:'numeric',minute:'2-digit'})+' CT';
function ymdShift(ymd,n){const x=new Date(String(ymd)+'T12:00:00Z');x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10)}
function eventCtYmd(e){const s=e?.date||e?.competitions?.[0]?.date;if(!s)return'';const t=new Date(s);return Number.isNaN(+t)?'':ctDate(t)}
function gamesOnDay(list,ymd){return dedupeEvents(list).filter(e=>{const d=eventCtYmd(e);return !d||d===ymd})}
const star=id=>`<button class="star ${isFav(id)?'on':''}" onclick="event.preventDefault();event.stopPropagation();togFav('${id}')" title="Favorite">★</button>`;
function status(c){const t=c.status.type;if(t.state==='in')return `<span class="live">${esc(t.shortDetail)}</span>`;if(t.state==='pre')return ctDay(c.date)+' · '+ctTime(c.date);return esc(t.shortDetail)}
function schedule(ms){clearTimeout(timer);timer=setTimeout(()=>{if(!document.hidden)route(true);else schedule(ms)},ms)}

const lastScore={};
const swishOn=()=>lsGet('nbaSwish','on')!=='off';
const teamColor=t=>'#'+(t.team.color||'ff6b1a');
const SWISH_SVG=`<svg class="swish-svg" viewBox="0 0 64 84" width="52" height="68" aria-hidden="true"><rect x="16" y="4" width="32" height="18" rx="1.2" fill="none" stroke="#e6edf3" stroke-width="1.6" opacity=".8"/><rect x="24" y="10" width="16" height="12" fill="none" stroke="#e6edf3" stroke-width="1.1" opacity=".6"/><ellipse class="rim-back" cx="32" cy="28" rx="15" ry="4.2" fill="#1a0a00" stroke="#c2410c" stroke-width="2.6"/><g class="swish-net"><path d="M18.5 29 L21 50 L24.5 30 L26.5 52 L32 29.5 L37.5 52 L39.5 30 L43 50 L45.5 29" fill="none" stroke="#e6edf3" stroke-width="1.1" stroke-linecap="round"/><path d="M19 34 H45 M21 40 H43 M23 46 H41" fill="none" stroke="#e6edf3" stroke-width=".95" opacity=".9"/></g><path class="rim-front" d="M17 28.2 A15 4.2 0 0 0 47 28.2" fill="none" stroke="#ff8a3d" stroke-width="2.8" stroke-linecap="round"/></svg>`;
function scoreDiffs(gid,competitors,live){
  const curr={}, color={};
  for(const t of competitors){const id=String(t.team.id);curr[id]=Number(t.score)||0;color[id]=teamColor(t)}
  const prev=lastScore[gid];
  lastScore[gid]=curr;
  if(!prev||!live)return[];
  const hits=[];
  for(const id of Object.keys(curr)){const d=curr[id]-(id in prev?prev[id]:curr[id]);if(d>0)hits.push({gid,tid:id,pts:d,color:color[id]})}
  return hits;
}
function playSwish(root,pts,color){
  if(!root)return;
  const col=color||'#ff6b1a';
  root.style.setProperty('--tc',col);
  const tid=root.dataset.tid;
  const score=root.querySelector('.s')||(tid?app.querySelector('.sc-n[data-tid="'+tid+'"]'):null);
  if(score){score.style.setProperty('--tc',col);score.classList.add('score-glow')}
  const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const plus=document.createElement('span');
  plus.className='swish-plus'+(reduce?' reduce':'');
  plus.textContent='+'+(pts||2);
  plus.setAttribute('aria-hidden','true');
  if(reduce){
    const host=score||root;
    host.appendChild(plus);
    requestAnimationFrame(()=>plus.classList.add('play'));
    setTimeout(()=>{plus.remove();score&&score.classList.remove('score-glow')},1600);
    return;
  }
  const layer=document.createElement('span');
  layer.className='swish-layer'+(root.classList.contains('row')?' compact':'');
  layer.setAttribute('aria-hidden','true');
  layer.innerHTML=SWISH_SVG+'<span class="swish-ball-el"></span>';
  layer.appendChild(plus);
  root.appendChild(layer);
  requestAnimationFrame(()=>requestAnimationFrame(()=>layer.classList.add('play')));
  setTimeout(()=>{layer.remove();score&&score.classList.remove('score-glow')},2000);
}
function runSwishes(hits,mode){
  if(!hits.length||!swishOn())return;
  requestAnimationFrame(()=>{
    for(const h of hits){
      const root=mode==='game'
        ?app.querySelector('.hero-team[data-tid="'+h.tid+'"]')
        :app.querySelector('.row[data-gid="'+h.gid+'"][data-tid="'+h.tid+'"]');
      playSwish(root,h.pts,h.color);
    }
  });
}
function setSwish(on){lsSet('nbaSwish',on?'on':'off')}
function testSwish(){
  const box=$('#swish-demo');if(!box)return;
  box.querySelectorAll('.swish-layer,.swish-plus').forEach(el=>el.remove());
  box.querySelectorAll('.score-glow').forEach(el=>el.classList.remove('score-glow'));
  box.querySelectorAll('.row[data-tid="demo-a"], .hero-team[data-tid="demo-a"]').forEach(el=>playSwish(el,3,'#002B5E'));
  box.querySelectorAll('.row[data-tid="demo-b"], .hero-team[data-tid="demo-b"]').forEach(el=>playSwish(el,2,'#552583'));
}
function settings(){
  const on=swishOn();
  const logo='icons/icon-192.png';
  app.innerHTML=`<h2>Settings</h2>
    <div class="card set-card"><label class="tog"><input type="checkbox" ${on?'checked':''} onchange="setSwish(this.checked)"> <span>Score animations</span></label>
    <p class="muted">When a live game’s score goes up, a basketball swishes through the hoop on that team’s side, the net ripples, and the points pop up. Turn this off if you would rather not see it. If your device asks to reduce motion, you will get a simple highlight instead.</p>
    <button type="button" id="test-swish" onclick="testSwish()">Test animation</button></div>
    <div id="swish-demo">
      <p class="muted">Preview</p>
      <div class="card" id="demo-card"><div class="st"><span class="live">LIVE Q4 2:14</span><span>Demo</span></div>
        <div class="row" data-tid="demo-a" style="--tc:#002B5E"><img src="${logo}" alt="" width="30" height="30"><span class="n">Away</span><span class="s">108</span></div>
        <div class="row" data-tid="demo-b" style="--tc:#552583"><img src="${logo}" alt="" width="30" height="30"><span class="n">Home</span><span class="s">110</span></div>
      </div>
      <div class="card demo-board"><div class="hero">
        <div class="hero-team" data-tid="demo-a" data-side="away" style="--tc:#002B5E"><img src="${logo}" alt=""><div><b>Away</b></div></div>
        <div class="hero-mid"><div class="sc"><span class="sc-n" data-tid="demo-a" style="--tc:#002B5E">108</span><span class="sc-dash"> – </span><span class="sc-n" data-tid="demo-b" style="--tc:#552583">110</span></div><div><span class="live">Q4 2:14</span></div></div>
        <div class="hero-team" data-tid="demo-b" data-side="home" style="--tc:#552583"><img src="${logo}" alt=""><div><b>Home</b></div></div>
      </div></div>
    </div>`;
}

async function games(q){
  const tok=rt,date=q.get('d')||ctDate();app.innerHTML||='';
  const sbKey='sb:'+date;
  let d,stale=false;
  try{d=await j(`${API}/scoreboard?dates=${date.replace(/-/g,'')}`);try{lsSet(sbKey,JSON.stringify(d))}catch(e){}}
  catch(e){try{d=JSON.parse(lsGet(sbKey,'null'))}catch(_){d=null}if(!d||!Array.isArray(d.events))throw e;stale=true}
  if(tok!==rt)return;
  let ev=gamesOnDay(d.events||[],date).filter(e=>e?.competitions?.[0]?.competitors&&e?.status?.type);
  ev.sort((a,b)=>{const fa=a.competitions[0].competitors.some(x=>isFav(x.team.id)),fb=b.competitions[0].competitors.some(x=>isFav(x.team.id));return fb-fa});
  const live=ev.some(e=>e.status.type.state==='in');
  const favToday=new Set(ev.filter(e=>e.competitions[0].competitors.some(x=>isFav(x.team.id))).map(eventId));
  const gridEv=ev.filter(e=>!favToday.has(eventId(e)));
  app.innerHTML=`<div class="bar"><button onclick="location.hash='#/?d=${ymdShift(date,-1)}'">◀</button>
   <input type="date" value="${date}" onchange="location.hash='#/?d='+this.value"><button onclick="location.hash='#/?d=${ymdShift(date,1)}'">▶</button>
   <button onclick="location.hash='#/'">Today</button><span class="day">${ymdDay(date)}</span><span class="muted">${live?'<span class="live">LIVE</span> auto-refresh 15s':''} ${ev.length} game(s)${stale?' · showing last saved scores':''}</span></div>
   <div id="fn"></div><div class="grid">${gridEv.map(gameCard).join('')||(ev.length?'':'<p class="muted">No games on this date.</p>')}</div>`;
  favBlock(ev,date).then(h=>{if(tok!==rt)return;const x=$('#fn');if(x)x.innerHTML=h}).catch(()=>{if(tok!==rt)return;const x=$('#fn');if(x&&!x.innerHTML)x.innerHTML='<h2>★ Favorites</h2><p class="muted">Could not load the Favorites section. Check your connection and try again.</p>'});
  const hits=ev.flatMap(e=>scoreDiffs(e.id,e.competitions[0].competitors,e.status.type.state==='in'));
  runSwishes(hits,'list');
  if(live||ev.some(e=>e.status.type.state==='pre'&&new Date(e.date)-Date.now()<9e5))schedule(15000);
}
async function game(id,q){
  const d=await j(`${API}/summary?event=${id}`),h=d.header.competitions[0],cs=[...h.competitors].sort(a=>a.homeAway==='away'?-1:1),tab=q.get('t')||(h.status.type.state==='pre'?'players':'box');
  const st=h.status.type;
  let html=`<div class="bar"><button onclick="history.back()">← Back</button></div><div class="sbpin"><div class="card"><div class="hero">${cs.map((t,i)=>`<div class="hero-team" data-gid="${id}" data-tid="${t.team.id}" data-side="${t.homeAway}" style="--tc:${teamColor(t)}"><img src="${t.team.logos?.[0]?.href||t.team.logo}" alt=""><div>${star(t.team.id)}<b>${esc(t.team.displayName)}</b></div><div class="muted">${esc(t.record?.[0]?.displayValue||'')}</div></div>${i===0?`<div class="hero-mid"><div class="sc">${cs.map(x=>`<span class="sc-n" data-tid="${x.team.id}" style="--tc:${teamColor(x)}">${st.state==='pre'?'-':(x.score??'-')}</span>`).join('<span class="sc-dash"> – </span>')}</div><div>${st.state==='in'?`<span class="live">${esc(st.shortDetail)}</span>`:st.state==='pre'?ctTime(h.date):esc(st.detail)}</div><div class="muted">${ctDay(h.date)}</div></div>`:''}`).join('')}</div></div></div>`;
  const per=Math.max(4,...cs.map(t=>(t.linescores||[]).length));
  if(cs[0].linescores){html+=`<h2>Score by Quarter</h2><div class="tw"><table><tr><th>Team</th>${[...Array(per)].map((_,i)=>`<th>${i<4?'Q'+(i+1):'OT'+(i>4?i-3:'')}</th>`).join('')}<th>T</th></tr>${cs.map(t=>`<tr><td>${esc(t.team.abbreviation)}</td>${[...Array(per)].map((_,i)=>`<td>${t.linescores?.[i]?.displayValue??''}</td>`).join('')}<td><b>${t.score}</b></td></tr>`).join('')}</table></div>`}
  html+=`<div class="tabs">${[['players','Players'],['box','Box Score'],['plays','Play-by-Play'],['team','Team Stats']].map(([k,v])=>`<button class="${tab===k?'on':''}" onclick="location.hash='#/game/${id}?t=${k}'">${v}</button>`).join('')}</div>`;
  if(tab==='box'||tab==='players'){
    if(pfindFor!==String(id)){pfind='';pfindFor=String(id)}
    const sides=await gameSides(d,cs,st.state);
    html+=tab==='box'?boxHtml(sides,st.state):playersHtml(sides,h,st.state);
  }
  if(tab==='plays'){const pl=(d.plays||[]).slice().reverse();html+=pl.length?`<div class="card plays" style="padding:0">${pl.map(p=>`<div class="${p.scoringPlay?'sp':''}"><b>${esc(p.period?.displayValue?.replace(' Quarter','')||'')} ${esc(p.clock?.displayValue)}</b> · ${p.awayScore}-${p.homeScore} · ${esc(p.text)}</div>`).join('')}</div>`:'<p class="muted">No play-by-play yet.</p>'}
  if(tab==='team'){const T=d.boxscore.teams||[];if(T.length){const names=T[0].statistics.map(s=>s.label);html+=`<div class="tw"><table><tr><th>Stat</th>${T.map(t=>`<th>${esc(t.team.abbreviation)}</th>`).join('')}</tr>${names.map((n,i)=>`<tr><td>${esc(n)}</td>${T.map(t=>`<td>${esc(t.statistics[i]?.displayValue)}</td>`).join('')}</tr>`).join('')}</table></div>`}}
  app.innerHTML=html;
  if(document.getElementById('pfind'))filterPlayers(pfind);
  runSwishes(scoreDiffs(id,cs,st.state==='in'),'game');if(st.state==='in')schedule(15000);
}
async function standings(){
  const d=await j(STD),f=favs();const g=(e,n)=>e.stats.find(s=>s.name===n||s.type===n)?.displayValue??'';
  app.innerHTML=d.children.map(c=>{const en=[...c.standings.entries].sort((a,b)=>(+g(b,'winPercent')-+g(a,'winPercent'))||(+g(a,'gamesBehind')||0)-(+g(b,'gamesBehind')||0));
   return `<h2>${esc(c.name)}</h2><div class="tw"><table><tr><th>#  Team</th><th>W</th><th>L</th><th>PCT</th><th>GB</th><th>Home</th><th>Road</th><th>L10</th><th>Strk</th><th>Diff</th></tr>${en.map((e,i)=>`<tr ${isFav(e.team.id)?'class="top"':''}><td>${i+1}. <img src="${e.team.logos?.[0]?.href}" style="width:18px;vertical-align:middle"> <a style="color:inherit" href="#/team/${e.team.id}">${esc(e.team.shortDisplayName)}</a></td><td>${g(e,'wins')}</td><td>${g(e,'losses')}</td><td>${g(e,'winPercent')}</td><td>${g(e,'gamesBehind')}</td><td>${g(e,'Home')}</td><td>${g(e,'Road')}</td><td>${g(e,'Last Ten Games')}</td><td>${g(e,'streak')}</td><td>${g(e,'differential')}</td></tr>`).join('')}</table></div>`}).join('');
}
async function teams(){
  const d=await j(STD),f=favs();let t=d.children.flatMap(c=>c.standings.entries.map(e=>({...e.team,rec:e.stats.find(s=>s.name==='overall')?.displayValue||'',conf:c.abbreviation||c.name})));t.sort((a,b)=>(isFav(b.id)-isFav(a.id))||a.displayName.localeCompare(b.displayName));
  app.innerHTML=`<p class="muted">${t.length} teams · tap ★ to pin favorites</p><div class="grid">${t.map(x=>`<a class="card ${isFav(x.id)?'fav':''}" href="#/team/${x.id}"><div class="row"><img src="${x.logos?.[0]?.href}" alt="">${star(x.id)}<span class="n">${esc(x.displayName)}</span><span class="muted">${esc(x.rec)}</span></div></a>`).join('')}</div>`;
}
const V3='https://site.web.api.espn.com/apis/common/v3/sports/basketball/nba/athletes',V3B='https://site.api.espn.com/apis/common/v3/sports/basketball/nba/athletes';
const ctDay=s=>new Date(s).toLocaleDateString('en-US',{timeZone:TZ,weekday:'long',month:'short',day:'numeric'});
const ymdDay=d=>ctDay(d+'T17:00:00Z');
const D='—',ord=n=>n+(['th','st','nd','rd'][(n%100-20)%10]||['th','st','nd','rd'][n%100]||'th');
const rosters={},pst={};let navCount=0;
function goBack(fb){if(navCount>0)history.back();else location.hash=fb}
const SCOLS=[['GP','GP'],['MIN','MIN'],['PTS','PTS'],['REB','REB'],['AST','AST'],['STL','STL'],['BLK','BLK'],['FG%','FG%'],['3P%','3P%'],['FT%','FT%'],['TO','TOV']];
// Player season stats (ESPN common v3). 404 = no NBA stats (rookie). Never invent values.
function pstats(id){if(pst[id])return pst[id];
  const go=async b=>{const ctrl=typeof AbortController==='function'?new AbortController():null;const timer=setTimeout(()=>{try{ctrl&&ctrl.abort()}catch(e){}},FETCH_MS);try{const r=await timed(fetch(`${b}/${id}/stats`,ctrl?{signal:ctrl.signal}:{}),FETCH_MS);if(r.status===404)return{none:true};if(!r.ok)throw Error(r.status);return timed(r.json(),FETCH_MS)}catch(e){if(e&&(e.name==='AbortError'||e.message==='timeout'))throw Error('timeout');throw e}finally{clearTimeout(timer)}};
  return pst[id]=go(V3).catch(()=>go(V3B)).catch(e=>{delete pst[id];return{err:true}})}
function seasonRows(js){const avg=(js?.categories||[]).find(c=>c.name==='averages');if(!avg)return null;const by={};
  for(const s of avg.statistics||[]){const y=s.season?.year;if(!y)continue;const tot=/total/i.test(s.teamSlug||'')||/total/i.test(s.displayName||'');(by[y]||=[]).push({...s,tot})}
  const rows=Object.keys(by).map(Number).sort((a,b)=>a-b).map(y=>{const g=by[y],t=g.find(x=>x.tot);const pick=t||g[g.length-1];return{year:y,label:pick.season.displayName,teams:g.filter(x=>!x.tot).map(x=>x.teamSlug),v:Object.fromEntries(avg.labels.map((l,i)=>[l,pick.stats[i]]))}});
  return{labels:avg.labels,rows,career:avg.totals?Object.fromEntries(avg.labels.map((l,i)=>[l,avg.totals[i]])):null}}
function pickSeason(js,cur){if(!js||js.err)return{err:true};if(js.none)return{none:true};const sr=seasonRows(js);if(!sr||!sr.rows.length)return{none:true};
  const r=sr.rows.find(x=>x.year===cur)||sr.rows[sr.rows.length-1];return{...r,cur:r.year===cur,last:r.year===cur-1}}
const sv=(p,k)=>{const x=p?.v?.[k];return x==null||x===''?D:esc(x)};
const stag=(p,curLbl)=>p.err?'<span class="tag">stats unavailable</span>':p.none?'<span class="tag">no NBA stats yet</span>':p.cur?`<span class="tag cur">${esc(p.label)}</span>`:`<span class="tag old">${esc(p.label)}${p.last?' (last season)':' (last played)'}</span>`;
const expTxt=a=>a.experience?.years==null?D:a.experience.years===0?'Rookie':ord(a.experience.years)+' season';
const fromTxt=a=>{const c=a.college?.name,n=a.birthPlace?.country;return [c,n&&n!=='USA'?n:''].filter(Boolean).join(' · ')||D};
const HS='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect width="40" height="40" fill="#2a313c"/><circle cx="20" cy="15" r="7" fill="#8b949e"/><path d="M6 38c2-9 8-13 14-13s12 4 14 13z" fill="#8b949e"/></svg>');
async function team(id){
  const tok=rt;const [r,s]=await Promise.all([j(`${API}/teams/${id}/roster`),j(`${API}/teams/${id}/schedule`).catch(()=>({events:[]}))]);
  const raw=s.team||r.team||{};const tm={...raw,logos:raw.logos||(raw.logo?[{href:raw.logo}]:[]),record:raw.record||{items:[{summary:raw.recordSummary||''}]}};
  rosters[id]=r;const cur=r.season?.year||0,curLbl=r.season?.displayName||'this season';const nx=(s.events||[]).find(e=>{const st=e.competitions?.[0]?.status?.type?.state;return st==='in'||st==='pre'});
  const view=lsGet('rview','cards')||'cards',sort=lsGet('rsort','jersey')||'jersey';
  app.innerHTML=`<div class="bar"><button onclick="history.back()">← Back</button></div><div class="card"><div class="row"><img src="${tm.logos?.[0]?.href}" style="width:64px;height:64px">${star(id)}<span class="n" style="font-size:22px">${esc(tm.displayName)}</span><span>${esc(tm.record?.items?.[0]?.summary||'')} <span class="muted">${esc(tm.standingSummary||'')}</span></span></div>${nx?`<div class="muted">Next: ${esc(nx.shortName)} · ${ctDay(nx.date)} · ${ctTime(nx.date)} · <a href="#/game/${nx.id}?t=players">👥 Who's playing</a></div>`:''}</div>
  <h2>Roster <small class="muted">${(r.athletes||[]).length} players</small></h2>
  <div class="bar"><div class="seg"><button class="${view==='cards'?'on':''}" onclick="lsSet('rview','cards');route(true)">Cards</button><button class="${view==='table'?'on':''}" onclick="lsSet('rview','table');route(true)">Stats table</button></div>
  <label class="muted">Sort <select onchange="lsSet('rsort',this.value);route(true)">${[['jersey','Jersey #'],['name','Name'],['PTS','Points'],['REB','Rebounds'],['AST','Assists'],['MIN','Minutes']].map(([k,v])=>`<option value="${k}" ${sort===k?'selected':''}>${v}</option>`).join('')}</select></label></div>
  <div id="snote" class="note muted">Loading player stats…</div><div id="roster"></div>
  <h2>Schedule</h2><div class="tw"><table><tr><th>Date (CT)</th><th>Matchup</th><th>Result / Time</th></tr>${dedupeEvents(s.events||[]).map(e=>{const c=e.competitions[0],me=c.competitors.find(x=>x.id==id),fin=c.status.type.completed;return `<tr><td>${ctDay(e.date)}</td><td><a style="color:inherit" href="#/game/${e.id}">${esc(e.shortName)}</a></td><td>${fin?`${me?.winner?'W':'L'} ${c.competitors.map(x=>x.score?.displayValue).join('-')}`:ctTime(e.date)}</td></tr>`}).join('')}</table></div>`;
  const ath=r.athletes||[];const draw=st=>{
    const P=a=>st?.[a.id]||{};const num=(a,k)=>{const x=parseFloat(P(a).v?.[k]);return isNaN(x)?-1:x};
    const L=[...ath].sort(sort==='name'?(a,b)=>a.lastName.localeCompare(b.lastName):sort==='jersey'?(a,b)=>(parseInt(a.jersey)||999)-(parseInt(b.jersey)||999):(a,b)=>num(b,sort)-num(a,sort));
    const inj=a=>a.injuries?.length?` <span class="inj" title="Injury status">${esc(a.injuries[0].status||'INJ')}</span>`:'';
    const href=a=>`#/player/${a.id}?team=${id}`,img=a=>`<img class="hs" src="${a.headshot?.href||HS}" alt="" loading="lazy" onerror="this.onerror=null;this.src='${HS}'">`;
    if(view==='table')return `<div class="tw"><table class="rt"><tr><th>Player</th><th>#</th><th>Pos</th><th>Ht</th><th>Wt</th><th>Age</th>${SCOLS.map(c=>`<th>${c[1]}</th>`).join('')}<th>Season</th></tr>${L.map(a=>{const p=P(a);return `<tr onclick="location.hash='${href(a)}'"><td><a href="${href(a)}">${img(a)} ${esc(a.shortName||a.displayName)}</a>${inj(a)}</td><td>${esc(a.jersey||D)}</td><td>${esc(a.position?.abbreviation||D)}</td><td>${esc(a.displayHeight||D)}</td><td>${esc((a.displayWeight||D).replace(' lbs',''))}</td><td>${a.age??D}</td>${SCOLS.map(c=>`<td>${st?sv(p,c[0]):'…'}</td>`).join('')}<td>${st?(p.label?esc(p.label):D):'…'}</td></tr>`}).join('')}</table></div>`;
    return `<div class="pgrid">${L.map(a=>{const p=P(a);return `<a class="pcard" href="${href(a)}">${img(a)}<div class="pi"><div class="pn">${esc(a.displayName)}${inj(a)}</div>
     <div class="pm"><b class="jn">#${esc(a.jersey||D)}</b> · ${esc(a.position?.abbreviation||D)} · ${esc(a.displayHeight||D)} · ${esc(a.displayWeight||D)} · Age ${a.age??D}</div>
     <div class="pm">${esc(fromTxt(a))} · ${expTxt(a)}</div>
     <div class="chips">${[['PTS','PTS'],['REB','REB'],['AST','AST'],['FG%','FG%'],['MIN','MIN']].map(([k,l])=>`<span><b>${st?sv(p,k):'…'}</b><i>${l}</i></span>`).join('')}</div>
     <div class="pm">${st?stag(p,curLbl):''}</div></div></a>`}).join('')}</div>`};
  $('#roster').innerHTML=draw(null);
  const st={};await Promise.all(ath.map(a=>pstats(a.id).then(x=>{st[a.id]=pickSeason(x,cur)})));
  if(tok!==rt)return;$('#roster').innerHTML=draw(st);
  const vals=Object.values(st),nc=vals.filter(p=>p.cur).length,ne=vals.filter(p=>p.err).length;
  $('#snote').innerHTML=nc?`Per-game averages, ${esc(curLbl)} regular season. Players with no ${esc(curLbl)} games yet show their latest season (labeled).`:`The ${esc(curLbl)} regular season has no stats yet, so these are <b>last season's</b> per-game averages (labeled on each player). Tap a player for full details.`+(ne?` <span class="live">${ne} player(s) couldn't load — pull to refresh.</span>`:'');
}
async function player(id,q){
  const tid=q.get('team');const tok=rt;
  const [d,js,ro]=await Promise.all([j(`${V3}/${id}`).catch(()=>j(`${V3B}/${id}`)),pstats(id),tid?(rosters[tid]?Promise.resolve(rosters[tid]):j(`${API}/teams/${tid}/roster`).catch(()=>null)):null]);
  if(tok!==rt)return;const a=d.athlete||{},ra=(ro?.athletes||[]).find(x=>x.id==id)||{};const cur=d.season?.year||ro?.season?.year||0,curLbl=d.season?.displayName||ro?.season?.displayName||'';
  const tm=a.team||{};const fb=`#/team/${tid||tm.id||''}`;const p=pickSeason(js,cur),sr=js&&!js.none&&!js.err?seasonRows(js):null;
  const dob=ra.dateOfBirth?new Date(ra.dateOfBirth).toLocaleDateString('en-US',{timeZone:'UTC',month:'short',day:'numeric',year:'numeric'}):(()=>{const m=(a.displayDOB||'').split('/');return m.length===3?new Date(Date.UTC(+m[2],m[1]-1,+m[0])).toLocaleDateString('en-US',{timeZone:'UTC',month:'short',day:'numeric',year:'numeric'}):D})();
  const bp=ra.birthPlace?[ra.birthPlace.city,ra.birthPlace.state,ra.birthPlace.country].filter(Boolean).join(', '):a.displayBirthPlace;
  const info=[['Jersey',a.displayJersey||(ra.jersey?'#'+ra.jersey:'')],['Position',a.position?.displayName||ra.position?.displayName],['Height',a.displayHeight||ra.displayHeight],['Weight',a.displayWeight||ra.displayWeight],['Age',a.age||ra.age],['Born',dob],['Birthplace',bp],['College',a.college?.name||ra.college?.name],['Country',ra.birthPlace?.country],['Experience',a.displayExperience||(ra.experience?expTxt(ra):'')],['Draft',a.displayDraft],['Status',(ra.injuries?.[0]?.status)||a.status?.name]];
  const tAb=s=>js?.teams?.[s]?.abbreviation||'';
  const ttl=p.err?'Stats unavailable right now':p.none?'No NBA regular-season stats yet':p.cur?`${esc(p.label)} Regular Season (per game)`:`${esc(p.label)} Regular Season (per game) — ${p.last?`last season (no ${esc(curLbl)} stats yet)`:'most recent season played'}`;
  app.innerHTML=`<div class="bar"><button onclick="goBack('${fb}')">← Back</button>${tm.id?`<a class="btn" href="#/team/${tm.id}">${esc(tm.abbreviation||'Team')} roster</a>`:''}</div>
  <div class="card phero"><img class="hsl" src="${a.headshot?.href||ra.headshot?.href||HS}" alt="" onerror="this.onerror=null;this.src='${HS}'"><div><div class="pnl">${esc(a.displayName||ra.displayName)}</div>
   <div class="muted">${esc(a.displayJersey||'')} · ${esc(a.position?.displayName||'')}${tm.displayName?` · <a style="color:inherit" href="#/team/${tm.id}">${esc(tm.displayName)}</a>`:''}</div>${ra.injuries?.length?`<div class="inj" style="display:inline-block;margin-top:6px">${esc(ra.injuries[0].status)}</div>`:''}</div></div>
  <h2>Player Info</h2><div class="info">${info.map(([k,v])=>`<div><i>${k}</i><b>${esc(v||D)}</b></div>`).join('')}</div>
  <h2>${ttl}</h2><div class="tiles">${SCOLS.map(([k,l])=>`<div><b>${p.v?sv(p,k):D}</b><i>${l}</i></div>`).join('')}</div>
  ${sr?`<h2>Career by Season</h2><div class="tw"><table><tr><th>Season</th><th>Team</th>${SCOLS.map(c=>`<th>${c[1]}</th>`).join('')}</tr>${[...sr.rows].reverse().map(r=>`<tr><td>${esc(r.label)}</td><td>${esc(r.teams.map(tAb).filter(Boolean).join('/')||D)}</td>${SCOLS.map(c=>`<td>${sv(r,c[0])}</td>`).join('')}</tr>`).join('')}${sr.career?`<tr class="top"><td>Career</td><td></td>${SCOLS.map(c=>`<td>${sv({v:sr.career},c[0])}</td>`).join('')}</tr>`:''}</table></div>`:''}
  <p class="muted" style="font-size:12px">Regular-season per-game averages from ESPN. “${D}” = not available.</p>`;
}

// Full game roster: ESPN team roster + this game's box score + injury report.
// Before tip-off the box score has no players, so the whole roster is shown.
// During and after, nobody with 0 minutes, a DNP, or an inactive tag is dropped.
const ctStamp=s=>s?new Date(s).toLocaleString('en-US',{timeZone:TZ,month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})+' CT':'';
let pfind='',pfindFor='';
const PGROUPS={starters:'Starters',bench:'Bench',waiting:'Yet to play',dnp:'Did not play',inactive:'Inactive',available:'On the roster',questionable:'Questionable',out:'Out'};
function stMap(s){
  const raw=String(s||'').trim(),l=raw.toLowerCase();
  if(!l)return['Listed','q'];
  if(l==='out'||l.startsWith('out ')||l.includes('out for'))return['Out','out'];
  if(l.includes('suspen'))return['Suspended','out'];
  if(l.includes('inactive'))return['Inactive','out'];
  if(l.includes('doubt'))return['Doubtful','q'];
  if(l.includes('prob'))return['Probable','ok'];
  if(l.includes('day'))return['Day-to-day','q'];
  if(l.includes('quest')||l.includes('gtd'))return['Questionable','q'];
  return[raw,'q'];
}
function prettyReason(raw){
  const s=String(raw||'').trim();
  if(!s)return'';
  const k=s.toUpperCase().replace(/’/g,"'");
  if(k==="COACH'S DECISION"||k==="DNP - COACH'S DECISION"||k==="DNP — COACH'S DECISION")return"Coach's Decision";
  if(s!==s.toUpperCase())return s;
  return s.toLowerCase().split(/(\s+|[-\/])/).map(w=>{
    if(!/[a-z]/.test(w))return w;
    if(w==='dnp')return'DNP';
    return w.charAt(0).toUpperCase()+w.slice(1);
  }).join('');
}
function isCoach(reason){
  const s=String(reason||'').trim().toLowerCase().replace(/[’']/g,'').replace(/\s+/g,' ');
  return !s||s==='coachs decision'||s==='dnp'||s==='dnp - coachs decision'||s==='dnp — coachs decision';
}
function prettyDate(s){
  const m=/^(\d{4})-(\d{2})-(\d{2})/.exec(String(s||''));
  if(!m)return s||'';
  return new Date(Date.UTC(+m[1],+m[2]-1,+m[3])).toLocaleDateString('en-US',{timeZone:'UTC',month:'short',day:'numeric'});
}
function cleanBit(s){s=String(s||'').trim();if(!s||/^(not specified|none|n\/a|na|undisclosed)$/i.test(s))return'';return s}
function injDetail(i){
  if(!i)return'';
  const d=i.details||{};
  const type=cleanBit(d.type),detail=cleanBit(d.detail),side=cleanBit(d.side);
  const why=[type,detail&&detail!==type?detail:'',side].filter(Boolean).join(' · ');
  const ret=d.returnDate?`est. return ${prettyDate(d.returnDate)}`:'';
  return[why,ret].filter(Boolean).join(' · ');
}
function hasLine(a){return !a?.didNotPlay&&Array.isArray(a?.stats)&&a.stats.length>0}
function onCourt(p,state){return state==='in'&&!!(p?.box&&p.box.active&&!p.box.didNotPlay)}
function classifyBox(a,state){
  if(hasLine(a))return a.starter?{group:'starters',label:'Starter',cls:'ok'}:{group:'bench',label:'Bench',cls:'ok'};
  if(!isCoach(a.reason)){const r=prettyReason(a.reason);return{group:'dnp',label:r?`DNP — ${r}`:'DNP',cls:'dnp'}}
  if(state==='post')return{group:'dnp',label:a.reason?`DNP — ${prettyReason(a.reason)}`:'DNP',cls:'dnp'};
  if(a.starter)return{group:'starters',label:'Yet to play',cls:'wait'};
  return{group:'waiting',label:'Yet to play',cls:'wait'};
}
function byJersey(a,b){
  const na=parseInt(a.jersey,10),nb=parseInt(b.jersey,10),aBad=Number.isNaN(na),bBad=Number.isNaN(nb);
  if(aBad&&bBad)return a.name.localeCompare(b.name);
  if(aBad)return 1;if(bBad)return -1;
  return na-nb||a.name.localeCompare(b.name);
}
function fromRoster(a){
  return{id:String(a.id||''),name:a.displayName||a.fullName||a.shortName||'Player',short:a.shortName||a.displayName||'',jersey:a.jersey?String(a.jersey):'',pos:a.position?.abbreviation||'',headshot:a.headshot?.href||'',rookie:a.experience?.years===0,rosterStatus:a.status&&typeof a.status==='object'?a.status:null,injury:null,box:null,stats:null,group:'',label:'',cls:'',note:''};
}
function fillPerson(p,a){
  if(!a)return;
  if(!p.name||p.name==='Player')p.name=a.displayName||a.fullName||a.shortName||p.name;
  if(!p.short)p.short=a.shortName||'';
  if(!p.jersey&&a.jersey)p.jersey=String(a.jersey);
  if(!p.pos)p.pos=a.position?.abbreviation||'';
  if(!p.headshot)p.headshot=a.headshot?.href||'';
}
async function loadRoster(id){
  id=String(id);
  if(rosters[id]?.athletes)return rosters[id];
  try{const r=await j(`${API}/teams/${id}/roster`);if(r&&Array.isArray(r.athletes))rosters[id]=r;return r}catch(e){return null}
}
function preLabel(p){
  if(p.injury){const [text,cls]=stMap(p.injury.status);if(cls==='out')return{group:'out',text,cls:'out'};if(cls==='q')return{group:'questionable',text,cls:'q'};return{group:'available',text,cls:'ok'}}
  const rs=p.rosterStatus;
  if(rs&&rs.type&&rs.type!=='active')return{group:'out',text:rs.name||'Inactive',cls:'out'};
  return{group:'available',text:'On roster',cls:'roster'};
}
function inactiveLabel(p){
  if(p.injury){const [text,cls]=stMap(p.injury.status);if(cls==='out')return{text,cls:'out'};return{text:'Inactive — '+text,cls:'ina'}}
  const rs=p.rosterStatus;
  if(rs&&rs.type&&rs.type!=='active')return{text:rs.name||'Inactive',cls:'ina'};
  return{text:'Inactive',cls:'ina'};
}
function playerNote(p){
  const d=injDetail(p.injury);
  let note='';
  if(['dnp','inactive','out','questionable'].includes(p.group))note=d;
  else if(p.injury){const [text]=stMap(p.injury.status);note=[text,d].filter(Boolean).join(' · ')}
  if(note&&(p.label||'').toLowerCase().includes(note.toLowerCase()))note='';
  if(p.box?.ejected)note=note?note+' · Ejected':'Ejected';
  return note;
}
function teamSide(d,c,roster,state){
  const tid=String(c.team.id),by=new Map();
  for(const a of roster?.athletes||[]){
    if(!a?.id)continue;
    const p=fromRoster(a),raw=(a.injuries||[])[0];
    if(raw)p.injury={status:raw.status,date:raw.date,details:raw.details||{},athlete:a};
    by.set(p.id,p);
  }
  const summaryInj=(d.injuries||[]).find(x=>String(x.team?.id)===tid)?.injuries||[];
  for(const i of summaryInj){
    const a=i.athlete||{},id=String(a.id||'');
    if(!id)continue;
    const p=by.get(id)||fromRoster(a);
    p.rookie=by.get(id)?p.rookie:false;
    p.injury=i;fillPerson(p,a);by.set(id,p);
  }
  const stat=(d.boxscore?.players||[]).find(x=>String(x.team?.id)===tid)?.statistics?.[0]||null;
  const boxAth=stat?.athletes||[],boxIds=new Set();
  for(const a of boxAth){
    const person=a.athlete||{},id=String(person.id||'');
    if(!id)continue;
    boxIds.add(id);
    const p=by.get(id)||fromRoster(person);
    if(!by.has(id))p.rookie=false;
    fillPerson(p,person);
    const cls=classifyBox(a,state);
    p.box=a;p.group=cls.group;p.label=cls.label;p.cls=cls.cls;p.stats=hasLine(a)?a.stats:null;
    by.set(id,p);
  }
  const rows=[];
  if(boxAth.length){
    for(const a of boxAth){const p=by.get(String(a.athlete?.id||''));if(p)rows.push(p)}
    const complete=state==='post'||boxAth.some(a=>a.didNotPlay);
    for(const p of [...by.values()].filter(p=>!boxIds.has(p.id)).sort(byJersey)){
      const kind=p.injury?stMap(p.injury.status)[1]:'';
      const rosterOut=p.rosterStatus&&p.rosterStatus.type&&p.rosterStatus.type!=='active';
      if(complete||kind==='out'||rosterOut){const lab=inactiveLabel(p);p.group='inactive';p.label=lab.text;p.cls=lab.cls}
      else if(kind==='q'){const [text]=stMap(p.injury.status);p.group='waiting';p.label=text;p.cls='q'}
      else{p.group='waiting';p.label='On roster';p.cls='roster'}
      p.stats=null;rows.push(p);
    }
  }else{
    for(const p of [...by.values()].sort(byJersey)){const lab=preLabel(p);p.group=lab.group;p.label=lab.text;p.cls=lab.cls;p.stats=null;rows.push(p)}
  }
  for(const p of rows)p.note=playerNote(p);
  return{team:c.team,rows,stat,haveBox:boxAth.length>0};
}
async function gameSides(d,cs,state){
  const rosterMap={};
  await Promise.all(cs.map(async t=>{const id=String(t.team.id);rosterMap[id]=await loadRoster(id)}));
  return cs.map(t=>teamSide(d,t,rosterMap[String(t.team.id)],state));
}
function groupOrder(side){return side.haveBox?['starters','bench','waiting','dnp','inactive']:['available','questionable','out']}
function findKey(p){return`${p.name} ${p.short} ${p.jersey} ${p.pos}`.toLowerCase()}
function minText(stats,labels){const i=(labels||[]).indexOf('MIN');if(i<0||!stats||stats[i]==null||stats[i]==='')return'';return`${stats[i]} MIN`}
function listBadge(p){if(p.group==='dnp')return'DNP';if((p.label||'').startsWith('Inactive — '))return'Inactive';return p.label}
function listNote(p){
  const extra=[];
  if(p.group==='dnp'){const r=prettyReason(p.box&&p.box.reason);if(r)extra.push(r)}
  else if((p.label||'').startsWith('Inactive — '))extra.push(p.label.slice('Inactive — '.length));
  if(p.note)extra.push(p.note);
  const out=[];
  for(const b of extra){
    if(!b)continue;
    const low=b.toLowerCase();
    if(out.some(x=>x.toLowerCase()===low||x.toLowerCase().includes(low)))continue;
    for(let i=out.length-1;i>=0;i--)if(low.includes(out[i].toLowerCase()))out.splice(i,1);
    out.push(b);
  }
  return out.join(' · ');
}
function teamLogo(t){return t?.logos?.[0]?.href||t?.logo||''}
function rosterNote(haveBox,state){
  if(!haveBox)return'Full roster from ESPN, plus the injury report. Lineups are not posted yet, so every player is listed, including bench players and rookies. Injury tags show when ESPN has them.';
  if(state==='post')return'Official ESPN box score, including DNP and players with 0 minutes. Anyone on the roster who is not in that box score is listed as Inactive, with injury status when ESPN has it.';
  return'Live ESPN box score, including players with 0 minutes and anyone yet to check in. Orange names and stats are on the court right now. Players left off the box score are marked Inactive once DNP lines are posted; until then they stay listed as on the roster. Out tags come from the injury report.';
}
function searchBar(){return`<div class="bar"><input id="pfind" type="search" autocomplete="off" enterkeyhint="search" aria-label="Find a player" placeholder="Find a player or jersey #" value="${esc(pfind)}" oninput="filterPlayers(this.value)"></div>`}
function teamPlayersCard(side,state){
  const t=side.team||{},logo=teamLogo(t),labels=side.stat?.labels||[];
  let html=`<div class="card tcard"><div class="row ttop">${logo?`<img src="${esc(logo)}" alt="">`:''}<b class="n">${esc(t.displayName||'Team')}</b><span class="muted tcount" data-n="${side.rows.length}">${side.rows.length} player${side.rows.length===1?'':'s'}</span></div>`;
  if(!side.rows.length)return html+'<p class="muted">Roster not available right now.</p></div>';
  for(const g of groupOrder(side)){
    const rs=side.rows.filter(r=>r.group===g);
    if(!rs.length)continue;
    html+=`<div class="pgrp">${PGROUPS[g]} <span data-n="${rs.length}">${rs.length}</span></div>`;
    for(const p of rs){
      const bits=[];
      if(p.pos)bits.push(p.pos);
      if(p.rookie)bits.push('Rookie');
      const mn=minText(p.stats,labels);if(mn)bits.push(mn);
      if(state==='in'&&p.box&&p.stats&&!p.box.didNotPlay)bits.push(p.box.active?'On court':'On bench');
      const meta=bits.join(' · '),note=listNote(p),badge=listBadge(p),court=onCourt(p,state);
      html+=`<div class="pl${court?' oncourt':''}" data-find="${esc(findKey(p))}"><span class="jn">${p.jersey?'#'+esc(p.jersey):esc(D)}</span><img class="hs sm" src="${esc(p.headshot||HS)}" alt="" loading="lazy" onerror="this.onerror=null;this.src='${HS}'"><div class="who"><a class="${court?'oncourt':''}" href="#/player/${esc(p.id)}?team=${esc(t.id)}">${esc(p.name)}</a>${meta?`<small class="muted">${esc(meta)}</small>`:''}${note?`<small class="muted dline">${esc(note)}</small>`:''}</div><span class="lb ${esc(p.cls)}" title="${esc(p.label)}">${esc(badge)}</span></div>`;
    }
  }
  return html+'</div>';
}
function playersHtml(sides,h,state){
  const haveBox=sides.some(s=>s.haveBox);
  const when=esc(`${ctDay(h.date)} · ${ctTime(h.date)}`);
  const kind=haveBox?(state==='in'?'Live box score':'Final box score'):'Full roster';
  let html=`<h2>👥 Players for this game <small class="muted">${kind} · ${when}</small></h2>${state==='in'&&haveBox?'<p class="muted oncourt-note">Orange names and stats are on the court right now.</p>':''}${searchBar()}<div id="plb">`;
  html+=sides.length?sides.map(s=>teamPlayersCard(s,state)).join(''):'<p class="muted">Player info not available right now.</p>';
  html+=`<p id="pnomatch" class="muted hide">No players match that search.</p><p class="psrc muted">${esc(rosterNote(haveBox,state))} As of ${esc(ctStamp(new Date()))}.</p></div>`;
  return html;
}
function boxTable(side,state){
  const t=side.team||{},s=side.stat,labels=s?.labels||[],logo=teamLogo(t);
  const head=`<h2>${logo?`<img src="${esc(logo)}" alt="" style="width:22px;height:22px;vertical-align:middle"> `:''}${esc(t.displayName||'')}</h2>`;
  if(!labels.length)return`<div class="tblock">${head}<p class="muted">Stats are not in yet for this team.</p>${teamPlayersCard(side,state||'')}</div>`;
  const pi=labels.indexOf('PTS');
  const pts=side.rows.filter(r=>r.stats?.length&&pi>=0).map(r=>+r.stats[pi]||0);
  const top=[...pts].sort((a,b)=>b-a).slice(0,3).filter(x=>x>0);
  let html=`<div class="tblock">${head}<div class="tw"><table><tr><th>Player</th>${labels.map(l=>`<th>${esc(l)}</th>`).join('')}</tr>`;
  for(const g of groupOrder(side)){
    const rs=side.rows.filter(r=>r.group===g);
    if(!rs.length)continue;
    html+=`<tr class="sec"><td colspan="${labels.length+1}">${PGROUPS[g]} <span class="muted" data-n="${rs.length}">${rs.length}</span></td></tr>`;
    for(const p of rs){
      const hot=state!=='in'&&pi>=0&&p.stats?.length&&top.includes(+p.stats[pi]);
      const court=onCourt(p,state);
      const who=`<a class="${court?'oncourt':''}"${court?'':` style="color:${state==='in'?'var(--fg)':'inherit'}"`} href="#/player/${esc(p.id)}?team=${esc(t.id)}">${esc(p.name)}</a> <small class="muted">${esc([p.pos,p.jersey?'#'+p.jersey:'',p.rookie?'Rookie':''].filter(Boolean).join(' · '))}</small>`;
      const find=esc(findKey(p));
      const cls=[hot?'top':'',court?'oncourt':''].filter(Boolean).join(' ');
      if(p.stats?.length)html+=`<tr class="${cls}" data-find="${find}"><td>${who}</td>${p.stats.map(x=>`<td>${esc(x)}</td>`).join('')}</tr>`;
      else html+=`<tr class="${cls}" data-find="${find}"><td>${who}</td><td colspan="${labels.length}" class="muted" style="text-align:left">${esc(p.label)}${p.note?` · ${esc(p.note)}`:''}</td></tr>`;
    }
  }
  if(s.totals?.length)html+=`<tr class="tot"><td><b>TOTAL</b></td>${s.totals.map(x=>`<td><b>${esc(x)}</b></td>`).join('')}</tr>`;
  return html+'</table></div></div>';
}
function boxHtml(sides,state){
  const haveBox=sides.some(s=>s.haveBox);
  let html=searchBar()+'<div id="boxb">';
  if(!haveBox){
    html+='<p class="muted">Per-player stats appear at tip-off. Everyone on both rosters is listed below.</p>';
    html+=sides.length?sides.map(s=>teamPlayersCard(s,state)).join(''):'<p class="muted">Player info not available right now.</p>';
  }else{
    if(state==='in')html+='<p class="muted oncourt-note">Orange names and stats are on the court right now.</p>';
    html+=sides.map(s=>boxTable(s,state)).join('');
    html+=`<p class="psrc muted">${esc(rosterNote(true,state))} As of ${esc(ctStamp(new Date()))}.</p>`;
  }
  html+='<p id="pnomatch" class="muted hide">No players match that search.</p></div>';
  return html;
}
function filterPlayers(q){
  pfind=q||'';
  const root=document.getElementById('plb')||document.getElementById('boxb');
  const n=pfind.trim().toLowerCase().replace(/^#/,'');
  if(!root)return;
  const rows=[...root.querySelectorAll('.pl, tr[data-find]')];
  rows.forEach(el=>el.classList.toggle('hide',!!n&&!(el.dataset.find||'').toLowerCase().includes(n)));
  root.querySelectorAll('.pgrp').forEach(g=>{
    let el=g.nextElementSibling,vis=0;
    while(el&&!el.classList.contains('pgrp')){if(el.classList.contains('pl')&&!el.classList.contains('hide'))vis++;el=el.nextElementSibling}
    g.classList.toggle('hide',!!n&&!vis);
    const span=g.querySelector('span');
    if(span){if(!span.dataset.n)span.dataset.n=span.textContent.trim();span.textContent=n?String(vis):span.dataset.n}
  });
  root.querySelectorAll('tr.sec').forEach(g=>{
    let el=g.nextElementSibling,vis=0;
    while(el&&!el.classList.contains('sec')){if(el.hasAttribute('data-find')&&!el.classList.contains('hide'))vis++;el=el.nextElementSibling}
    g.classList.toggle('hide',!!n&&!vis);
    const span=g.querySelector('.muted');
    if(span){if(!span.dataset.n)span.dataset.n=span.textContent.trim();span.textContent=n?String(vis):span.dataset.n}
  });
  root.querySelectorAll('.tcount').forEach(el=>{
    const card=el.closest('.tcard');
    const vis=card?[...card.querySelectorAll('.pl')].filter(p=>!p.classList.contains('hide')).length:0;
    const show=n?vis:(el.dataset.n||vis);
    el.textContent=`${show} player${String(show)==='1'?'':'s'}`;
  });
  root.querySelectorAll('tr.tot').forEach(tr=>tr.classList.toggle('hide',!!n));
  root.querySelectorAll('.tcard, .tblock').forEach(card=>{
    const any=[...card.querySelectorAll('.pl, tr[data-find]')].some(el=>!el.classList.contains('hide'));
    card.classList.toggle('hide',!!n&&!any);
  });
  const nom=document.getElementById('pnomatch');
  if(nom)nom.classList.toggle('hide',!n||rows.some(el=>!el.classList.contains('hide')));
}
function gameCard(e){const c=e?.competitions?.[0];if(!c||!c.competitors||!c.status?.type)return'';const cs=[...c.competitors].sort((a,b)=>a.homeAway==='away'?-1:1),fin=c.status.type.completed,fav=cs.some(x=>isFav(x.team.id));
  return `<a class="card ${fav?'fav':''}" href="#/game/${e.id}${c.status.type.state==='pre'?'?t=players':''}"><div class="st"><span>${status(c)}</span><span>${esc(c.broadcasts?.[0]?.names?.join(', ')||'')}</span></div>
    ${cs.map(t=>`<div class="row ${fin&&!t.winner?'lose':''}" data-gid="${e.id}" data-tid="${t.team.id}" style="--tc:${teamColor(t)}"><img src="${t.team.logo||t.team.logos?.[0]?.href||''}" alt="" loading="lazy">${star(t.team.id)}<span class="n">${esc(t.team.shortDisplayName||t.team.displayName)} <small class="muted">${esc(t.records?.[0]?.summary||(typeof t.record==='string'?t.record:''))}</small></span><span class="s">${c.status.type.state==='pre'?'':(t.score?.displayValue??t.score??'')}</span></div>`).join('')}
    ${c.status.type.state!=='pre'?cs.map(t=>{const l=(t.leaders||[]).find(x=>x.name==='points')?.leaders?.[0];return l?`<div class="leader">${esc(t.team.abbreviation)}: ${esc(l.athlete.shortName)} ${l.displayValue} PTS</div>`:''}).join(''):''}</a>`}

/* Favorites section: only games from the selected Central Time day. */
async function favBlock(dayEvents,date){
  const f=favs();
  if(!f.length)return `<h2>★ Favorites</h2><p class="muted">No favorite teams yet. Tap the ★ next to a team on the Games or Teams page to pin them here. Their games and scores will show in this section.</p>`;
  const onDay=gamesOnDay(dayEvents||[],date).filter(e=>e?.competitions?.[0]?.competitors?.some(x=>isFav(x.team.id)));
  let html=`<h2>★ Favorites</h2><p class="muted">Pinned teams · tap ★ to add or remove</p>`;
  if(onDay.length)html+=`<div class="grid">${onDay.map(gameCard).join('')}</div>`;
  else html+=`<p class="muted">None of your favorite teams are scheduled on this date.</p>`;
  return html}


async function route(refresh){
  clearTimeout(timer);rt++;const tok=rt,[p,qs]=location.hash.slice(1).split('?'),q=new URLSearchParams(qs||''),seg=(p||'/').split('/').filter(Boolean);
  document.querySelectorAll('nav a').forEach(a=>a.classList.toggle('on',a.dataset.t===(seg[0]==='standings'?'standings':seg[0]==='settings'?'settings':seg[0]?.startsWith('team')||seg[0]==='player'?'teams':'games')));
  if(!refresh){app.innerHTML='<p class="muted">Loading…</p>';scrollTo(0,0)}
  try{if(!seg.length)await games(q);else if(seg[0]==='game')await game(seg[1],q);else if(seg[0]==='standings')await standings();else if(seg[0]==='teams')await teams();else if(seg[0]==='team')await team(seg[1]);else if(seg[0]==='player')await player(seg[1],q);else if(seg[0]==='settings')settings()}
  catch(e){if(tok!==rt)return;const stillLoading=!app||/Loading/.test(app.textContent||'')||!app.querySelector('.bar,.card,h2,button');if(!refresh||stillLoading)app.innerHTML=`<p class="muted">Couldn't load data (${esc(e.message||'network')}). Check your connection.</p><button onclick="route()">Retry</button>`;schedule(20000)}
}
addEventListener('hashchange',()=>{navCount++;route()});
let visTimer=null;
function refreshIfVisible(){if(document.hidden)return;clearTimeout(visTimer);visTimer=setTimeout(()=>{if(!document.hidden)route(true)},300)}
document.addEventListener('visibilitychange',refreshIfVisible);
addEventListener('pageshow',e=>{if(e.persisted)refreshIfVisible()});
(function(){const h=document.querySelector('header');if(!h)return;const set=()=>document.documentElement.style.setProperty('--header-h',h.getBoundingClientRect().height+'px');set();addEventListener('resize',set);if(window.ResizeObserver)new ResizeObserver(set).observe(h)})();
try{route()}catch(e){if(app)app.innerHTML=`<p class="muted">Couldn't start the app (${esc(e.message||'error')}).</p><button onclick="location.reload()">Retry</button>`}
setTimeout(()=>{if(app&&(app.textContent||'').trim()==='Loading…'){app.innerHTML='<p class="muted">The app is taking too long to load. Check your connection.</p><button onclick="route()">Retry</button>'}},20000);
const verEl=document.getElementById('appver');if(verEl)verEl.textContent='App version v13';
let swReg=null;
function showUpdateBanner(){
  if($('#updBar'))return;
  const b=document.createElement('button');b.type='button';b.id='updBar';b.className='upd-bar';
  b.textContent='Update available — tap to refresh';
  b.addEventListener('click',()=>{b.textContent='Updating…';try{if(swReg&&swReg.waiting)swReg.waiting.postMessage({type:'SKIP_WAITING'})}catch(e){}setTimeout(()=>location.reload(),300)});
  document.body.appendChild(b);
}
function askSwVersion(sw){return new Promise(res=>{if(!sw)return res(null);const ch=new MessageChannel(),t=setTimeout(()=>res(null),2000);ch.port1.onmessage=e=>{clearTimeout(t);res(e.data&&e.data.version)};try{sw.postMessage({type:'VERSION'},[ch.port2])}catch(e){clearTimeout(t);res(null)}})}
if('serviceWorker'in navigator){
  navigator.serviceWorker.register('sw.js',{updateViaCache:'none'}).then(reg=>{
    swReg=reg;
    const watch=w=>{if(w)w.addEventListener('statechange',()=>{if(w.state==='installed'&&navigator.serviceWorker.controller)showUpdateBanner()})};
    if(reg.waiting&&navigator.serviceWorker.controller)showUpdateBanner();
    reg.addEventListener('updatefound',()=>watch(reg.installing));
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)reg.update().catch(()=>{})});
  }).catch(()=>{});
  navigator.serviceWorker.addEventListener('controllerchange',()=>{askSwVersion(navigator.serviceWorker.controller).then(v=>{if(v&&v!==VERSION)showUpdateBanner()})});
  askSwVersion(navigator.serviceWorker.controller).then(v=>{if(v&&v!==VERSION)showUpdateBanner()});
}
