// Fodboldmodel: dynamisk Poisson (score-drevet) med Dixon-Coles-justering.
(function(g){
const TIER={E0:0,E1:1,E2:2,E3:3,EC:4,SC0:0,SC1:1,SP1:0,SP2:1,I1:0,I2:1,D1:0,D2:1,F1:0,F2:1,B1:0,N1:0,P1:0};
const P={k:.045,boost:6,w:.45,kmu:.004,gap:.22,shrink:.93,rho:-.06};
function season(d){const y=+d.slice(0,4);return +d.slice(5,7)>=7?y:y-1}
function create(p){return {p:{...P,...p},T:{},L:{}}}
function lg(S,div){return S.L[div]||(S.L[div]={mu:.12,ha:.24,conv:.3,n:0})}
function tm(S,div,t){let x=S.T[t];const tier=TIER[div]||0;
 if(!x)x=S.T[t]={a:-.08,d:-.08,n:0,ns:0,tier,se:0,div};
 if(x.tier!==tier){const s=(x.tier-tier)*S.p.gap*-1;x.a+=s;x.d+=s;x.tier=tier;x.ns=0}
 x.div=div;return x}
function roll(S,x,se){if(x.se!==se){if(x.se){x.a*=S.p.shrink;x.d*=S.p.shrink}x.ns=0;x.se=se}}
function lam(S,div,h,a){const l=lg(S,div),H=tm(S,div,h),A=tm(S,div,a);
 return [Math.exp(l.mu+l.ha+H.a-A.d),Math.exp(l.mu+A.a-H.d)].map(v=>Math.min(5,Math.max(.15,v)))}
function update(S,m){const se=season(m.d),l=lg(S,m.div),H=tm(S,m.div,m.h),A=tm(S,m.div,m.a);roll(S,H,se);roll(S,A,se);
 const [lh,la]=lam(S,m.div,m.h,m.a),w=m.hst>=0&&m.ast>=0?S.p.w:1;
 const eh=w*m.hg+(1-w)*(m.hst||0)*l.conv,ea=w*m.ag+(1-w)*(m.ast||0)*l.conv;
 const k=x=>S.p.k*(1+S.p.boost/(x.n+4)),dh=eh-lh,da=ea-la;
 const kh=k(H),ka=k(A);H.a+=kh*dh;A.d-=ka*dh;A.a+=ka*da;H.d-=kh*da;
 H.n++;A.n++;H.ns++;A.ns++;
 const q=S.p.kmu*(1+100/(l.n+20));l.mu+=q*((dh+da)/2);l.ha+=q*(dh-da)/2;
 if(w<1&&m.hst+m.ast>0)l.conv+=.002*((m.hg+m.ag)-l.conv*(m.hst+m.ast))/9;l.n++}
function grid(lh,la,rho){const N=10,ph=[Math.exp(-lh)],pa=[Math.exp(-la)];for(let i=1;i<=N;i++){ph[i]=ph[i-1]*lh/i;pa[i]=pa[i-1]*la/i}
 const G=[];let s=0;for(let i=0;i<=N;i++){G[i]=[];for(let j=0;j<=N;j++){let v=ph[i]*pa[j];
 if(i<2&&j<2)v*=i==0&&j==0?1-lh*la*rho:i==0?1+lh*rho:j==0?1+la*rho:1-rho;G[i][j]=v;s+=v}}
 for(const r of G)for(let j=0;j<r.length;j++)r[j]/=s;return G}
function markets(G){let H=0,D=0,A=0,o=0,b=0;G.forEach((r,i)=>r.forEach((v,j)=>{if(i>j)H+=v;else if(i==j)D+=v;else A+=v;if(i+j>2)o+=v;if(i&&j)b+=v}));return {H,D,A,O:o,U:1-o,B:b}}
// Fjern bookmakerens margin (potensmetoden)
function devig(o){let lo=.5,hi=3;for(let i=0;i<40;i++){const k=(lo+hi)/2;o.reduce((s,x)=>s+Math.pow(1/x,k),0)>1?lo=k:hi=k}const k=(lo+hi)/2,q=o.map(x=>Math.pow(1/x,k)),s=q.reduce((a,b)=>a+b);return q.map(x=>x/s)}
function pool(m,k,a,b){const q=m.map((x,i)=>Math.pow(x,a)*Math.pow(k[i],b)),s=q.reduce((x,y)=>x+y);return q.map(x=>x/s)}
// Alle spil paa en kamp med chance og vaerdi. ev er det forsigtigste af to skoen (gennemsnit og bet365)
function cands(f){const ok=o=>Array.isArray(o)&&o.length>1&&o.every(x=>x>1);if(!ok(f.av)||!ok(f.mx))return [];
 const pa=devig(f.av),pb=ok(f.b)?devig(f.b):null,q=ok(f.aou)&&ok(f.mou)?devig(f.aou):null;
 return ['H','D','A','O','U'].map((k,i)=>{const o=i<3?f.mx[i]:f.mou?.[i-3],p=i<3?pa[i]:q?.[i-3];if(!o||!p)return null;const p2=i<3&&pb?pb[i]:null;
  return{k,o,p,p2,ev:Math.min(p*o-1,p2?p2*o-1:9),av:i<3?f.av[i]:f.aou[i-3],b:i<3?f.b?.[i]:null}}).filter(Boolean)}
const won=(k,hg,ag)=>({H:hg>ag,D:hg===ag,A:hg<ag,O:hg+ag>2,U:hg+ag<3}[k]);
const E={cands,won,P,TIER,create,lam,update,grid,markets,devig,pool,season,tm,lg,roll};
if(typeof module!=='undefined')module.exports=E;else g.Engine=E;
})(typeof window!=='undefined'?window:globalThis);
