// Henter kampe, odds og resultater fra football-data.co.uk og skriver filerne i docs/data.
// Koeres af GitHub Actions. Lokalt: node scripts/update.mjs
import fs from 'node:fs';
import {createRequire} from 'node:module';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const ROOT=path.join(path.dirname(fileURLToPath(import.meta.url)),'..'),DIR=process.env.DATA_DIR||path.join(ROOT,'docs/data');
const SRC=process.env.SRC||'https://www.football-data.co.uk',NOW=process.env.NOW?new Date(process.env.NOW):new Date();
const E=createRequire(import.meta.url)('../docs/engine.js');
const LEAGUES=['E0','E1','E2','E3','SC0','B1','SP1','I1','D1','F1','N1','P1'];
const rd=f=>fs.readFileSync(path.join(DIR,f),'utf8'),wr=(f,s)=>fs.writeFileSync(path.join(DIR,f),s);
const warn=[],sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function get(url){let err;for(let i=0;i<3;i++){try{const r=await fetch(url,{headers:{'user-agent':'dagens-kupon (privat hobbyprojekt)'},signal:AbortSignal.timeout(30000)});
  if(r.status===404||r.status===300)return null;if(!r.ok)throw new Error('HTTP '+r.status);return{text:Buffer.from(await r.arrayBuffer()).toString('latin1').replace(/^(\xef\xbb\xbf|\ufeff)/,''),mod:r.headers.get('last-modified')}}catch(e){err=e;await sleep(2000*(i+1))}}throw new Error(url+': '+err.message)}
function parse(t){const l=t.split(/\r?\n/).filter(x=>x.replace(/,/g,'').trim()),h=l[0].split(',').map(x=>x.trim());return l.slice(1).map(x=>{const c=x.split(',');return Object.fromEntries(h.map((k,i)=>[k,(c[i]??'').trim()]))})}
const iso=s=>{const m=/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/.exec(s||'');return m?`${m[3].length===2?'20'+m[3]:m[3]}-${m[2].padStart(2,'0')}-${m[1].padStart(2,'0')}`:null};
const num=x=>x===''||x==null||isNaN(+x)?null:+x,okName=t=>t&&t.length<60&&!/[<>"|]/.test(t);
const row=m=>[m.div,m.d,m.h,m.a,m.hg,m.ag,m.hst??'',m.ast??''].join(',');
const unrow=l=>{const c=l.split(',');return{div:c[0],d:c[1],h:c[2],a:c[3],hg:+c[4],ag:+c[5],hst:c[6]===''||c[6]==null?null:+c[6],ast:c[7]===''||c[7]==null?null:+c[7]}};
const HEAD='div,date,home,away,hg,ag,hst,ast\n',byDate=(a,b)=>a.d<b.d?-1:a.d>b.d?1:0;
// britisk tid -> UTC
export function kick(d,t){const[h,m]=t.split(':').map(Number),[y,mo,da]=d.split('-').map(Number),u=Date.UTC(y,mo-1,da,h,m),ls=x=>{const e=new Date(Date.UTC(y,x+1,0));return Date.UTC(y,x,e.getUTCDate()-e.getUTCDay(),1)};return u-(u>=ls(2)&&u<ls(9)?36e5:0)}
const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Copenhagen'}).format(NOW);

let base=JSON.parse(rd('base.json')),season=rd('season.csv').trim().split('\n').slice(1).filter(Boolean).map(unrow);
const code=y=>String(y).slice(2)+String(y+1).slice(2);

// 1. Saesonskifte: naar en ny saesonfil er i gang, gemmes den gamle saeson i historikken og modellens tilstand
async function fetchSeason(y){const all=[],got=new Set();for(const div of LEAGUES){try{const r=await get(`${SRC}/mmz4281/${code(y)}/${div}.csv`);if(!r){warn.push(div+' '+code(y)+' findes ikke');continue}
  const L=[];for(const x of parse(r.text)){const d=iso(x.Date),hg=num(x.FTHG),ag=num(x.FTAG);if(x.Div!==div||!d||hg==null||ag==null||!okName(x.HomeTeam)||!okName(x.AwayTeam)||E.season(d)!==y)continue;L.push({div,d,h:x.HomeTeam,a:x.AwayTeam,hg,ag,hst:num(x.HST),ast:num(x.AST)})}
  const old=season.filter(m=>m.div===div&&E.season(m.d)===y).length;if(L.length<old*.9){warn.push(`${div}: kun ${L.length} kampe mod ${old} foer, beholder de gamle`);continue}got.add(div);all.push(...L)}catch(e){warn.push(e.message)}await sleep(400)}return{all,got}}
const cur=E.season(today);
if(cur>base.season){const n=await fetchSeason(cur);if(n.all.length){const S=E.create(base.p);for(const t in base.T){const[a,d,k,ns,tier,se,div]=base.T[t];S.T[t]={a,d,n:k,ns,tier,se,div}}for(const k in base.L){const[mu,ha,conv,c]=base.L[k];S.L[k]={mu,ha,conv,n:c}}
  season.sort(byDate);for(const m of season)E.update(S,{...m,hst:m.hst??NaN,ast:m.ast??NaN});
  const r=v=>+v.toFixed(4),T={},L={};for(const t in S.T){const x=S.T[t];if(x.se>=cur-3)T[t]=[r(x.a),r(x.d),x.n,x.ns,x.tier,x.se,x.div]}for(const k in S.L){const l=S.L[k];L[k]=[r(l.mu),r(l.ha),r(l.conv),l.n]}
  const hl=rd('hist.csv').trim().split('\n'),names=hl[0].slice(1).split('|'),ix=new Map(names.map((t,i)=>[t,i])),id=t=>{if(!ix.has(t)){ix.set(t,names.length);names.push(t)}return ix.get(t)};
  const min=String(cur-5).slice(2)+'0701',rows=hl.slice(2).filter(l=>l.split(',')[1]>=min);for(const m of season)rows.push([m.div,m.d.slice(2).replace(/-/g,''),id(m.h),id(m.a),m.hg,m.ag,m.hst??'',m.ast??''].join(','));
  wr('hist.csv','#'+names.join('|')+'\n'+HEAD+rows.join('\n'));base={season:cur,p:base.p,L,T};wr('base.json',JSON.stringify(base));season=n.all;console.log('Ny saeson:',cur)}}
else{const n=await fetchSeason(base.season);season=[...season.filter(m=>!n.got.has(m.div)),...n.all]}
season.sort(byDate);wr('season.csv',HEAD+season.map(row).join('\n'));

// 2. Kampprogram og odds
const store=JSON.parse(rd('days.json')),days=store.days;let fatal=null;
try{const r=await get(`${SRC}/fixtures.csv`);if(!r)throw new Error('fixtures.csv findes ikke');
 const mod=r.mod?new Date(r.mod):NOW,p=Object.fromEntries(new Intl.DateTimeFormat('da-DK',{timeZone:'Europe/Copenhagen',day:'numeric',month:'long',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(mod).map(x=>[x.type,x.value]));
 const odds=`${p.day}. ${p.month} kl. ${p.hour}.${p.minute}`;let n=0,rows=parse(r.text);if(rows.length&&!('AvgH' in rows[0]&&'MaxH' in rows[0]))throw new Error('fixtures.csv har faaet nye kolonner');
 for(const x of rows){const d=iso(x.Date);if(!LEAGUES.includes(x.Div)||!d||d<today||!/^\d{1,2}:\d\d$/.test(x.Time)||!okName(x.HomeTeam)||!okName(x.AwayTeam))continue;
  const g=(...k)=>{const v=k.map(q=>num(x[q]));return v.every(z=>z>1)?v:[]},f={div:x.Div,t:x.Time.padStart(5,'0'),h:x.HomeTeam,a:x.AwayTeam,b:g('B365H','B365D','B365A'),mx:g('MaxH','MaxD','MaxA'),av:g('AvgH','AvgD','AvgA'),mou:g('Max>2.5','Max<2.5'),aou:g('Avg>2.5','Avg<2.5')};
  if(!f.av.length||!f.mx.length||kick(d,f.t)<=NOW)continue;const same=y=>y.div===f.div&&y.h===f.h&&y.a===f.a;
  for(const o in days)if(o!==d&&o>=today)days[o].fixtures=days[o].fixtures.filter(y=>!same(y)); // flyttet kamp
  const D=days[d]??={date:d,src:'football-data.co.uk',fixtures:[],news:{}},i=D.fixtures.findIndex(same);if(i<0)D.fixtures.push(f);else D.fixtures[i]=f;D.odds=odds;n++}
 store.updated=mod.toISOString();console.log('Kommende kampe med odds:',n)}catch(e){fatal=e}

// 3. Facit: appens egne spil (vaerdi paa mindst 0, odds 1,20-6,00) afgoeres én gang og bliver staaende
const facit=JSON.parse(rd('facit.json')),key=x=>[x.d,x.div,x.h,x.a,x.k].join('|'),seen=new Set(facit.map(key)),res=new Map(season.map(m=>[m.div+'|'+m.h+'|'+m.a,m]));
for(const d of Object.keys(days))for(const f of days[d].fixtures){const m=res.get(f.div+'|'+f.h+'|'+f.a);if(!m||Math.abs(new Date(m.d)-new Date(d))>3*864e5)continue;
 for(const c of E.cands(f))if(c.ev>=0&&c.o>=1.2&&c.o<=6){const y={d,div:f.div,h:f.h,a:f.a,k:c.k,o:c.o,hg:m.hg,ag:m.ag,w:E.won(c.k,m.hg,m.ag)};if(!seen.has(key(y))){seen.add(key(y));facit.push(y)}}}
wr('facit.json','['+facit.sort((a,b)=>byDate(a,b)).map(x=>JSON.stringify(x)).join(',\n')+']');
const cut=new Date(NOW-30*864e5).toISOString().slice(0,10);for(const d of Object.keys(days))if(d<cut||!days[d].fixtures.length)delete days[d];
store.checked=NOW.toISOString();wr('days.json',JSON.stringify(store));
console.log(`Resultater: ${season.length}. Afgjorte spil: ${facit.length}.`);for(const w of warn)console.log('::warning::'+w);
if(fatal){console.log('::error::'+fatal.message);process.exitCode=1}
