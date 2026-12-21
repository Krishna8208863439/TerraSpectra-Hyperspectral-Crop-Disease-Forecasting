<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>TerraSpectra</title>
<meta name="claude:search" content="TerraSpectra is a leaf-spectrum crop stress analyzer. A scrolling landing page has interactive boxes (a live spectrum simulator and a leakage lab), then a sign-in and a dashboard where you analyze a sample plant or your own 10-band spectrum with a demo model. Dark forest-green panels with a mint accent. Similar to a plant phenotyping or remote-sensing dashboard.">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,400;600;800&family=JetBrains+Mono:wght@500&display=swap" rel="stylesheet">
<style>
:root{--bg:#F2F6F0;--ink:#0D2418;--mut:#4A5F52;--line:#C9D8CB;--card:#FFFFFF;--pn:#0C2318;--pn2:#143524;--pi:#E4F3E9;--pm:#93B8A4;--ac:#5CF2B0;--warn:#F2C25C;--bad:#FF7B6B;--f:"Bricolage Grotesque",system-ui,sans-serif;--m:"JetBrains Mono",ui-monospace,monospace;box-sizing:border-box;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){--bg:#07130E;--ink:#E4F3E9;--mut:#93B8A4;--line:#1E3D2C;--card:#0E2217}}
:root[data-theme="dark"]{--bg:#07130E;--ink:#E4F3E9;--mut:#93B8A4;--line:#1E3D2C;--card:#0E2217}
html{scroll-padding-top:calc(env(safe-area-inset-top,0px) + 64px);scroll-behavior:smooth}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font:400 16px/1.55 var(--f)}
body::before{content:"";position:fixed;inset:0 0 auto;height:env(safe-area-inset-top,0px);background:var(--bg);z-index:30}
h1,h2,h3{line-height:1.08;margin:0 0 .5em;letter-spacing:-.02em}
h1{font-size:clamp(2.3rem,6vw,4.2rem);font-weight:800}h2{font-size:clamp(1.5rem,3.4vw,2.2rem);font-weight:800}h3{font-size:1.1rem;font-weight:600}
p{margin:0 0 1em;max-width:62ch}.mono,.num{font-family:var(--m)}
a{color:inherit}
button,input,select,textarea{font:inherit;color:inherit}
:focus-visible{outline:3px solid var(--ac);outline-offset:2px}
.bar{position:fixed;top:env(safe-area-inset-top,0px);left:0;height:3px;background:var(--ac);width:0;z-index:40}
.nav{position:sticky;top:env(safe-area-inset-top,0px);z-index:20;display:flex;align-items:center;gap:20px;padding:12px max(16px,4vw);background:color-mix(in srgb,var(--bg) 88%,transparent);backdrop-filter:blur(10px);border-bottom:1px solid var(--line)}
.logo{font-weight:800;font-size:1.15rem;margin-right:auto;cursor:pointer;background:none;border:0}
.nav .lk{background:none;border:0;cursor:pointer;color:var(--mut);padding:6px 4px}.nav .lk:hover{color:var(--ink)}
.btn{display:inline-block;background:var(--ac);color:#06281A;font-weight:600;border:0;border-radius:12px;padding:12px 20px;cursor:pointer;text-decoration:none;transition:transform .15s}
.btn:active{transform:scale(.97)}.btn.g{background:transparent;color:inherit;border:1.5px solid currentColor}.btn.sm{padding:8px 14px}
main{max-width:1120px;margin:0 auto;padding:20px max(16px,4vw) 60px;display:grid;gap:22px}
.box{border-radius:22px;padding:clamp(20px,4vw,38px);background:var(--card);border:1px solid var(--line)}
.pn{background:var(--pn);color:var(--pi);border-color:var(--pn2)}.pn .mut,.pn p{color:var(--pm)}.pn h1,.pn h2,.pn h3{color:var(--pi)}
.hero{border-radius:32px;display:grid;gap:28px;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));align-items:center}
.cta{display:flex;gap:12px;flex-wrap:wrap;margin-top:18px}
.mut{color:var(--mut)}.sm{font-size:.9rem}
.seg{display:inline-flex;background:var(--pn2);border-radius:12px;padding:3px;gap:2px;flex-wrap:wrap}
.seg button{background:none;border:0;border-radius:9px;padding:8px 14px;cursor:pointer;color:var(--pm)}.seg button[aria-pressed=true]{background:var(--ac);color:#06281A;font-weight:600}
.light .seg{background:var(--bg)}.light .seg button{color:var(--mut)}.light .seg button[aria-pressed=true]{background:var(--pn);color:var(--pi)}
input[type=range]{width:100%;accent-color:var(--ac)}
.stat{display:flex;gap:26px;flex-wrap:wrap;margin:10px 0}.stat b{display:block;font:500 1.7rem var(--m)}
svg{width:100%;height:auto;display:block}.gl{stroke:#1E4430}.ax{fill:#93B8A4;font:11px var(--m)}.hl{fill:#5CF2B0;opacity:.14}.dr{fill:#FF7B6B;opacity:.16}
.pbox{background:#0A1C13;border-radius:14px;padding:10px;color:var(--pi)}
.grid2{display:grid;gap:16px;grid-template-columns:repeat(auto-fit,minmax(300px,1fr))}
.dots{display:flex;flex-wrap:wrap;gap:6px;min-height:80px;padding:10px;border-radius:12px;background:#0A1C13}.dots i{width:14px;height:14px;border-radius:50%;display:block;transition:background .3s}
.meter{height:14px;border-radius:9px;background:#0A1C13;overflow:hidden;margin:8px 0}.meter span{display:block;height:100%;background:var(--ac);width:0;transition:width .9s cubic-bezier(.2,.8,.2,1)}
.step{border:1.5px solid var(--line);border-radius:16px;padding:18px;transition:border-color .3s,background .3s}.step.on{border-color:var(--ac);background:color-mix(in srgb,var(--ac) 10%,var(--card))}
.badge{display:inline-block;border:1px solid var(--ac);color:var(--ac);border-radius:99px;padding:4px 12px;font-size:.85rem}
label{display:block;font-weight:600;margin:12px 0 4px}
input,select,textarea{width:100%;background:var(--card);border:1.5px solid var(--line);border-radius:10px;padding:10px 12px}
.err{color:var(--bad);min-height:1.4em;margin:8px 0}
.auth{max-width:460px;margin:0 auto;width:100%}
.tabs{display:flex;gap:6px;flex-wrap:wrap}.tabs button{background:none;border:0;border-bottom:3px solid transparent;padding:8px 12px;cursor:pointer;color:var(--mut)}.tabs button[aria-selected=true]{color:var(--ink);border-color:var(--ac);font-weight:600}
.tl{display:inline-flex;align-items:center;gap:8px;font-weight:600}.tl i{width:14px;height:14px;border-radius:50%;display:block}
.row{display:flex;justify-content:space-between;gap:10px;padding:12px 0;border-bottom:1px solid var(--line);flex-wrap:wrap}
.vb{font-size:2rem;font-weight:800}
.demo{background:color-mix(in srgb,var(--warn) 22%,transparent);border:1px solid var(--warn);border-radius:10px;padding:8px 12px;font-size:.88rem}
@media (prefers-reduced-motion:reduce){*{transition:none!important;scroll-behavior:auto!important}}
</style>
</head>
<body>
<div class="bar" id="bar"></div>
<header class="nav" id="nav"></header>

<main id="v-home">
  <section class="box pn hero" id="top">
    <div>
      <h1>Plant stress analytics you can trust.</h1>
      <p>Leaf spectra in, honest answers out. Every result is validated so no plant is ever in both training and testing.</p>
      <div class="cta"><a class="btn" href="#app">Launch TerraSpectra</a><button class="btn g" data-go="lab">See why validation matters</button></div>
    </div>
    <div>
      <h3>Drag the stress level and watch the leaf’s light signature change</h3>
      <div class="seg" id="gseg"><button aria-pressed="false" data-g="0">Tolerant genotype</button><button aria-pressed="true" data-g="1">Sensitive genotype</button></div>
      <div class="pbox" id="hch" style="margin:10px 0"></div>
      <label for="sl" style="margin:0">Stress level: <span class="mono" id="slv">0</span>%</label>
      <input type="range" id="sl" min="0" max="100" value="0">
      <div class="stat"><div><b id="hn">0.79</b><span class="mut sm">NDVI</span></div><div><b id="hs" style="font-size:1.1rem;padding-top:8px">Healthy</b><span class="mut sm">Simulated state</span></div></div>
      <div class="mut sm" id="probe">Hover a band to read its reflectance. Illustrative simulation, not model output.</div>
    </div>
  </section>

  <section class="box pn" id="lab">
    <h2>The same model, two ways to test it</h2>
    <p>Scans of one plant look alike. If some land in training and others in testing, the model learns to recognise the plant instead of the stress.</p>
    <div class="seg" id="lseg"><button aria-pressed="true" data-m="naive">Naive random split</button><button aria-pressed="false" data-m="grouped">Plant-grouped split</button></div>
    <div class="grid2" style="margin-top:14px"><div><b>Training</b><div class="dots" id="dtr"></div></div><div><b>Validation</b><div class="dots" id="dva"></div></div></div>
    <div class="stat"><div><b id="lf">0.5758</b><span class="mut sm">Macro-F1</span></div><div><b id="lboth">0</b><span class="mut sm">plants on both sides</span></div></div>
    <div class="meter"><span id="lbar"></span></div>
    <p id="lnote" style="color:var(--warn)">+0.0881 inflated by leakage</p>
  </section>

  <section class="box" id="how">
    <h2>How it works</h2>
    <div class="grid2">
      <div class="step"><h3>Add spectra</h3><p class="mut">Pick a sample plant, paste ten band values, or upload a CSV.</p></div>
      <div class="step"><h3>Get a verdict with a trust card</h3><p class="mut">Healthy or water stress, plus how sure the model is and which wavelengths mattered.</p></div>
      <div class="step"><h3>See the forecast</h3><p class="mut">The next few scans, with a range, so you can plan checks.</p></div>
    </div>
  </section>

  <section class="box pn" id="fc">
    <h2>Forecast error, three scans ahead</h2>
    <p>Measured on the research dataset (79 plants, 2 genotypes, 31 dates).</p>
    <div>Persistence baseline <span class="mono">0.0688</span><div class="meter"><span data-w="100" style="background:var(--pm)"></span></div></div>
    <div>TerraSpectra Random Forest <span class="mono">0.0327</span><div class="meter"><span data-w="47.5"></span></div></div>
    <p>52.5% lower error; R² 0.9425 versus 0.7758. The demo model in this app uses simpler rules than the research model.</p>
  </section>

  <section class="box" id="hon">
    <h2>Honest about its limits</h2>
    <span class="badge" style="color:var(--ink);border-color:var(--ink)">Trained on drought stress in controlled conditions · 79 plants · 2 genotypes</span>
    <p style="margin-top:14px">TerraSpectra does not detect diseases, read drone or satellite images, guarantee results or give irrigation advice. It is decision support for plant-trial teams.</p>
  </section>

  <section class="box pn" style="text-align:center">
    <h2>Try it on a sample plant in under a minute.</h2>
    <a class="btn" href="#app">Launch TerraSpectra</a>
    <p class="sm" style="margin:18px auto 0">Prototype app: sign-in is stored only in your browser and the model is a demo.</p>
  </section>
</main>

<main id="v-signin" hidden><section class="box auth" id="authbox"></section></main>
<main id="v-app" hidden></main>

<script>
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const mem={};const LS={get(k){try{return JSON.parse(localStorage.getItem(k))}catch(e){return mem[k]??null}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){mem[k]=v}},del(k){try{localStorage.removeItem(k)}catch(e){delete mem[k]}}};
const RM=matchMedia('(prefers-reduced-motion:reduce)').matches;
const W=[365,450,530,570,650,680,730,800,900,970],H=[.04,.04,.12,.14,.06,.05,.32,.5,.51,.48],DV=[0,.01,.05,.07,.09,.09,-.06,-.12,-.12,-.12];
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const spec=(s,g)=>{s=clamp(s*(g?1.25:1),0,1);return H.map((h,i)=>+(h+s*DV[i]).toFixed(3))};
const ndvi=r=>(r[7]-r[4])/(r[7]+r[4]);
const esc=t=>String(t).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function tw(f,t,ms,fn){if(RM){fn(t);return}const s=performance.now();const k=x=>{const p=Math.min(1,(x-s)/ms);fn(f+(t-f)*(1-Math.pow(1-p,3)));if(p<1)requestAnimationFrame(k)};requestAnimationFrame(k)}
function chart(series,hl){const w=640,h=250,L=42,R=12,T=12,B=30,pw=w-L-R,ph=h-T-B,X=i=>L+(W[i]-365)/605*pw,Y=v=>T+ph-v/.7*ph;
let s=`<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Reflectance by wavelength in nanometres">`;
[0,.2,.4,.6].forEach(t=>s+=`<line x1="${L}" x2="${w-R}" y1="${Y(t)}" y2="${Y(t)}" class="gl"/><text x="${L-6}" y="${Y(t)+4}" class="ax" text-anchor="end">${t.toFixed(1)}</text>`);
W.forEach((n,i)=>s+=`<text x="${X(i)}" y="${h-10}" class="ax" text-anchor="middle">${n}</text>`);
s+=`<rect x="${X(0)-14}" y="${T}" width="28" height="${ph}" class="dr"/><text x="${X(0)+16}" y="${T+14}" class="ax" fill="#FF7B6B">365 nm dropped</text>`;
(hl||[]).forEach(i=>s+=`<rect x="${X(i)-14}" y="${T}" width="28" height="${ph}" class="hl"/>`);
series.forEach(se=>{s+=`<polyline points="${se.v.map((v,i)=>X(i)+','+Y(v)).join(' ')}" fill="none" stroke="${se.c}" stroke-width="2.5" ${se.d?'stroke-dasharray="6 5"':''}/>`;if(!se.d)se.v.forEach((v,i)=>s+=`<circle cx="${X(i)}" cy="${Y(v)}" r="3.5" fill="${se.c}"/>`)});
W.forEach((n,i)=>s+=`<rect data-i="${i}" x="${X(i)-16}" y="${T}" width="32" height="${ph}" fill="transparent"/>`);
return s+'</svg>'}
function fchart(hist,fc){const n=hist.length+fc.length,w=640,h=220,L=42,R=12,T=14,B=26,pw=w-L-R,ph=h-T-B,X=i=>L+i/(n-1)*pw,Y=v=>T+ph-(clamp(v,.2,.9)-.2)/.7*ph;
let s=`<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="NDVI history and forecast">`;
[.3,.5,.7,.9].forEach(t=>s+=`<line x1="${L}" x2="${w-R}" y1="${Y(t)}" y2="${Y(t)}" class="gl"/><text x="${L-6}" y="${Y(t)+4}" class="ax" text-anchor="end">${t}</text>`);
const hn=hist.length;s+=`<polygon fill="#5CF2B0" opacity=".16" points="${[[hn-1,hist[hn-1],hist[hn-1]],...fc.map((f,i)=>[hn+i,f.lo,f.hi])].map(p=>X(p[0])+','+Y(p[2])).join(' ')} ${[...fc.map((f,i)=>[hn+i,f.lo]),[hn-1,hist[hn-1]]].reverse().reverse().map(p=>X(p[0])+','+Y(p[1])).reverse().join(' ')}"/>`;
s+=`<polyline fill="none" stroke="#E4F3E9" stroke-width="2.5" points="${hist.map((v,i)=>X(i)+','+Y(v)).join(' ')}"/><polyline fill="none" stroke="#5CF2B0" stroke-width="2.5" stroke-dasharray="6 5" points="${[hist[hn-1],...fc.map(f=>f.v)].map((v,i)=>X(hn-1+i)+','+Y(v)).join(' ')}"/>`;
for(let i=0;i<n;i++)s+=`<text x="${X(i)}" y="${h-8}" class="ax" text-anchor="middle">${i<hn?'scan '+(i+1):'+'+(i-hn+1)}</text>`;
return s+'</svg>'}

/* nav + router */
function nav(){const u=session();$('#nav').innerHTML=`<button class="logo" data-r="home">🌿 TerraSpectra</button>`+(location.hash==='#home'||!location.hash?`<button class="lk" data-go="lab">Validation</button><button class="lk" data-go="how">How it works</button><button class="lk" data-go="hon">Limits</button>`:'')+(u?`<span class="mut sm">${esc(u.name)}</span>`:'')+`<a class="btn sm" href="#app">${u?'Dashboard':'Launch'}</a>`}
document.addEventListener('click',e=>{const t=e.target.closest('[data-go],[data-r]');if(!t)return;if(t.dataset.r){location.hash='#home';scrollTo(0,0)}else{if(!$('#v-home').hidden)document.getElementById(t.dataset.go).scrollIntoView({behavior:RM?'auto':'smooth'});else{location.hash='#home';setTimeout(()=>document.getElementById(t.dataset.go).scrollIntoView(),50)}}});
function route(){let v=(location.hash||'#home').slice(1);if(!['home','signin','app'].includes(v))v='home';if(v==='app'&&!session()){location.replace('#signin');return}
if(v==='signin'&&session()){location.replace('#app');return}
['home','signin','app'].forEach(x=>$('#v-'+x).hidden=x!==v);nav();scrollTo(0,0);if(v==='signin')authView();if(v==='app')appView()}
addEventListener('hashchange',route);
addEventListener('scroll',()=>{$('#bar').style.width=(scrollY/Math.max(1,document.documentElement.scrollHeight-innerHeight)*100)+'%'},{passive:true});

/* hero simulator */
let gen=1;const sl=$('#sl');
function hero(){const s=+sl.value/100,r=spec(s,gen),n=ndvi(r);$('#slv').textContent=sl.value;$('#hn').textContent=n.toFixed(2);$('#hs').textContent=n>.7?'Healthy':n>.55?'Early stress':'Stressed';
$('#hch').innerHTML=chart([{v:spec(0,gen),c:'#93B8A4',d:1},{v:r,c:'#5CF2B0'}],[4,7]);window.cur=r}
sl.oninput=hero;$$('#gseg button').forEach(b=>b.onclick=()=>{gen=+b.dataset.g;$$('#gseg button').forEach(x=>x.setAttribute('aria-pressed',x===b));hero()});
$('#hch').addEventListener('pointerover',e=>{const i=e.target.dataset&&e.target.dataset.i;if(i!=null)$('#probe').textContent=`${W[i]} nm: reflectance ${window.cur[i]} (illustrative)`});
hero();if(!RM)tw(0,55,2200,v=>{sl.value=Math.round(v);hero()});

/* leakage lab */
const PC=['#5CF2B0','#F2C25C','#FF7B6B','#7FB4FF','#C79BFF','#FF9AD5','#9BE36B','#6FE0E8'];let lscore=.5758;
function lab(m){const tr=[],va=[],side={};for(let p=0;p<8;p++)for(let k=0;k<4;k++){const v=m==='naive'?((p*4+k)*7+3)%10<3:p<2;(v?va:tr).push(p);(side[p]=side[p]||new Set()).add(v)}
const dot=p=>`<i style="background:${PC[p]}"></i>`;$('#dtr').innerHTML=tr.map(dot).join('');$('#dva').innerHTML=va.map(dot).join('');
$('#lboth').textContent=Object.values(side).filter(s=>s.size>1).length;const t=m==='naive'?.5758:.4877;tw(lscore,t,800,v=>{$('#lf').textContent=v.toFixed(4)});lscore=t;$('#lbar').style.width=t*100+'%';
$('#lnote').textContent=m==='naive'?'+0.0881 inflated by leakage':'Honest score: no plant crosses the split';$('#lnote').style.color=m==='naive'?'var(--warn)':'var(--ac)'}
$$('#lseg button').forEach(b=>b.onclick=()=>{$$('#lseg button').forEach(x=>x.setAttribute('aria-pressed',x===b));lab(b.dataset.m)});lab('naive');
const io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add('on');e.target.querySelectorAll('[data-w]').forEach(s=>s.style.width=s.dataset.w+'%')}else if(e.target.classList.contains('step'))e.target.classList.remove('on')}),{threshold:.6});
$$('.step,#fc').forEach(x=>io.observe(x));

/* auth (prototype) */
const hash=s=>{let h=5381;for(const c of s)h=(h*33^c.charCodeAt(0))>>>0;return h};
const users=()=>LS.get('tsx_users')||{},session=()=>{const e=LS.get('tsx_sess');return e?users()[e]:null};
let amode='in';
function authView(){$('#authbox').innerHTML=`<h2>${amode==='in'?'Sign in':'Create your account'}</h2><p class="mut sm">Prototype sign-in: details are stored only in this browser and are not secure.</p>
${amode==='up'?`<label for="n">Full name</label><input id="n" autocomplete="name">`:''}<label for="e">Email</label><input id="e" type="email" autocomplete="email"><label for="p">Password (8+ characters)</label><input id="p" type="password" autocomplete="${amode==='in'?'current-password':'new-password'}">
${amode==='up'?`<label for="o">Organization</label><input id="o"><label for="r">Role</label><select id="r"><option>Researcher</option><option>Breeder</option><option>Lab technician</option><option>Grower</option><option>Student</option><option>Other</option></select><label style="font-weight:400;display:flex;gap:8px"><input type="checkbox" id="c" style="width:auto;margin-top:5px"> I agree my uploaded data may be processed to produce results.</label>`:''}
<div class="err" id="err" role="alert"></div><button class="btn" id="go">${amode==='in'?'Sign in':'Create account and continue'}</button> <button class="btn g" id="sw" style="color:var(--ink)">${amode==='in'?'Create an account':'I have an account'}</button>`;
$('#sw').onclick=()=>{amode=amode==='in'?'up':'in';authView()};
$('#go').onclick=()=>{const e=$('#e').value.trim().toLowerCase(),p=$('#p').value,U=users(),er=$('#err');
if(!/^\S+@\S+\.\S+$/.test(e))return er.textContent='Enter a valid email address, like name@lab.org.';if(p.length<8)return er.textContent='Use a password with at least 8 characters.';
if(amode==='in'){if(!U[e])return er.textContent='No account found for this email. Choose Create an account.';if(U[e].pw!==hash(p))return er.textContent='That password does not match. Try again.'}
else{const n=$('#n').value.trim();if(!n)return er.textContent='Enter your full name.';if(U[e])return er.textContent='This email already has an account. Choose I have an account.';if(!$('#c').checked)return er.textContent='Tick the data-processing agreement to continue.';
U[e]={email:e,name:n,org:$('#o').value.trim(),role:$('#r').value,pw:hash(p)};LS.set('tsx_users',U)}
LS.set('tsx_sess',e);location.hash='#app'}}

/* demo model */
const SP=[['P01',0,[0,.05,.1,.15,.2]],['P02',1,[0,.1,.25,.4,.55]],['P03',0,[.05,.1,.2,.3,.45]],['P04',1,[0,.02,.05,.08,.1]],['P05',1,[.1,.3,.5,.7,.85]],['P06',0,[0,0,.1,.3,.6]]];
function analyze(r,hist){const n=ndvi(r),p=1/(1+Math.exp((n-.62)*12));
const d=Math.min(...[spec(0,0),spec(1,0),spec(1,1)].map(x=>Math.sqrt(x.reduce((a,v,i)=>a+(v-r[i])**2,0)/10))),bad=r.some(v=>v<0||v>1);
const conf=bad||d>.08?'ood':Math.abs(p-.5)<.15?'uncertain':'confident';
const top=[...Array(9).keys()].map(i=>i+1).sort((a,b)=>Math.abs(r[b]-H[b])-Math.abs(r[a]-H[a])).slice(0,3);
let fc=null;if(hist&&hist.length>=3){const k=hist.slice(-3),sl=(k[2]-k[0])/2;fc=[1,2,3].map(j=>{const v=clamp(k[2]+sl*(1-Math.pow(.6,j))/.4,.2,.9),w=.03+.012*j;return{v,lo:v-w,hi:v+w}})}
return{label:p>=.5?'Water stress':'Healthy',p,conf,top,ndvi:n,fc}}
function parse(t){let v=(t.match(/-?\d*\.?\d+(?:e-?\d+)?/gi)||[]).map(Number);if(v.length===0)throw'No numbers found. Paste ten comma-separated reflectance values, one per band (365–970 nm).';
if(v.length>10&&!/[a-z]/i.test(t.split('\n')[0]||''))v=v.slice(0,10);if(v.length!==10)throw`Found ${v.length} values but need 10, one per band: ${W.join(', ')} nm. Remove extra columns or add the missing bands.`;
if(v.some(x=>x>1.5))v=v.map(x=>x/100);return v.map(x=>+x.toFixed(3))}

/* dashboard */
let tab='an',src='sample',last=null;
function appView(){const u=session(),hs=LS.get('tsx_h_'+u.email)||[];
$('#v-app').innerHTML=`<div class="box pn" style="display:flex;gap:16px;flex-wrap:wrap;align-items:center"><div style="margin-right:auto"><h2 style="margin:0">Welcome, ${esc(u.name.split(' ')[0])}</h2><span class="mut sm">${esc(u.role)}${u.org?' · '+esc(u.org):''}</span></div><div class="stat" style="margin:0"><div><b>${hs.length}</b><span class="sm">analyses run</span></div><div><b style="font-size:1.1rem;padding-top:6px">${hs[0]?esc(hs[0].label):'None yet'}</b><span class="sm">last verdict</span></div></div><button class="btn g sm" id="so">Sign out</button></div>
<div class="tabs" role="tablist">${[['an','Analyzer'],['hi','History'],['pr','Profile']].map(t=>`<button role="tab" aria-selected="${tab===t[0]}" data-t="${t[0]}">${t[1]}</button>`).join('')}</div><div id="tb"></div>`;
$('#so').onclick=()=>{LS.del('tsx_sess');location.hash='#home'};$$('[data-t]').forEach(b=>b.onclick=()=>{tab=b.dataset.t;appView()});({an,hi,pr})[tab](u)}
function an(u){$('#tb').innerHTML=`<div class="demo" style="margin-bottom:14px">Demo model: simple spectral-index rules, not the trained TerraSpectra model. Results are for trying the workflow.</div><div class="grid2"><div class="box"><h3>1. Add data</h3><div class="seg light" id="sg">${[['sample','Sample plant'],['paste','Paste spectrum'],['csv','Upload CSV']].map(s=>`<button aria-pressed="${src===s[0]}" data-s="${s[0]}">${s[1]}</button>`).join('')}</div><div id="in"></div><div class="err" id="ae" role="alert"></div><button class="btn" id="run">Run analysis</button></div><div class="box pn" id="res"><h3>2. Result</h3><p>Pick a sample plant and choose Run analysis. Your verdict, confidence and forecast appear here.</p></div></div>`;
$$('#sg button').forEach(b=>b.onclick=()=>{src=b.dataset.s;an(u)});
$('#in').innerHTML=src==='sample'?`<label for="sp">Plant</label><select id="sp">${SP.map(p=>`<option value="${p[0]}">${p[0]} (${p[1]?'sensitive':'tolerant'} genotype)</option>`).join('')}</select><label for="sd">Scan date</label><select id="sd">${[1,2,3,4,5].map(i=>`<option value="${i-1}" ${i==5?'selected':''}>Scan ${i}</option>`).join('')}</select>`:src==='paste'?`<label for="pt">Ten reflectance values (365–970 nm), as 0–1 or 0–100%</label><textarea id="pt" rows="3" placeholder="0.04, 0.04, 0.12, 0.14, 0.06, 0.05, 0.32, 0.5, 0.51, 0.48"></textarea>`:`<label for="cf">CSV with one row of ten band values (a plant ID column is fine)</label><input type="file" id="cf" accept=".csv,text/csv,text/plain">`;
$('#run').onclick=async()=>{const er=$('#ae');er.textContent='';try{let r,h=null,source;
if(src==='sample'){const p=SP.find(x=>x[0]===$('#sp').value),d=+$('#sd').value;r=spec(p[2][d],p[1]);h=p[2].slice(0,d+1).map(s=>ndvi(spec(s,p[1])));source=`${p[0]} scan ${d+1}`}
else if(src==='paste'){r=parse($('#pt').value);source='Pasted spectrum'}
else{const f=$('#cf').files[0];if(!f)throw'Choose a CSV file first.';const t=await f.text(),rows=t.split(/\r?\n/).filter(x=>/\d/.test(x));if(!rows.length)throw'The file has no numeric rows.';r=parse(rows[rows.length>1&&/[a-z]/i.test(rows[0])?1:0]);source=f.name}
const a=analyze(r,h);last={r,a,h};const k=LS.get('tsx_h_'+u.email)||[];k.unshift({t:new Date().toLocaleString(),src:source,label:a.label,p:a.p,conf:a.conf});LS.set('tsx_h_'+u.email,k.slice(0,50));result(a,r,h);appViewKeep()}catch(e){er.textContent=String(e)}}}
function appViewKeep(){const hs=LS.get('tsx_h_'+session().email)||[];const b=$$('#v-app .stat b');if(b[0])b[0].textContent=hs.length;if(b[1])b[1].textContent=hs[0].label}
function result(a,r,h){const C={confident:['var(--ac)','Confident'],uncertain:['var(--warn)','Uncertain'],ood:['var(--bad)','Outside what the model knows']}[a.conf];
$('#res').innerHTML=`<h3>2. Result</h3><div class="vb">${a.label}</div><div class="tl"><i style="background:${C[0]}"></i>${C[1]}</div><div class="stat"><div><b>${(a.p*100).toFixed(0)}%</b><span class="sm">stress probability</span></div><div><b>${a.ndvi.toFixed(2)}</b><span class="sm">NDVI</span></div></div>
<p class="sm">${a.conf==='ood'?'This spectrum looks unlike the reference leaves. Check the values or sensor before trusting the verdict.':a.conf==='uncertain'?'The score sits near the boundary. Repeat the scan or compare earlier dates.':'The score is clear of the boundary.'}</p>
<h3>Why: bands that moved most (highlighted)</h3><div class="pbox">${chart([{v:H,c:'#93B8A4',d:1},{v:r,c:'#5CF2B0'}],a.top)}</div><p class="sm">Most influential: ${a.top.map(i=>W[i]+' nm').join(', ')}. Dashed line is a healthy reference leaf.</p>
<h3>Forecast (next 3 scans)</h3>${a.fc?`<div class="pbox">${fchart(h,a.fc)}</div><p class="sm">Demo forecast from the recent NDVI trend, with a widening range.</p>`:'<p class="sm">Forecasts need at least three scans of the same plant. Use a sample plant from scan 3 onward.</p>'}<p class="sm">Saved to History.</p>`}
function hi(u){const k=LS.get('tsx_h_'+u.email)||[];$('#tb').innerHTML=`<div class="box"><h3>History</h3>${k.length?k.map((x,i)=>`<div class="row"><span>${esc(x.t)} · ${esc(x.src)}</span><span><b>${esc(x.label)}</b> <span class="mono">${(x.p*100).toFixed(0)}%</span> · ${x.conf==='ood'?'outside model':esc(x.conf)} <button class="btn g sm" style="color:var(--ink)" data-d="${i}">Delete</button></span></div>`).join(''):'<p class="mut">No analyses yet. Run one in the Analyzer and it will appear here.</p>'}</div>`;
$$('[data-d]').forEach(b=>b.onclick=()=>{k.splice(+b.dataset.d,1);LS.set('tsx_h_'+u.email,k);appView()})}
function pr(u){$('#tb').innerHTML=`<div class="box auth" style="margin:0"><h3>Profile</h3><label for="pn">Full name</label><input id="pn" value="${esc(u.name)}"><label for="po">Organization</label><input id="po" value="${esc(u.org)}"><label for="pq">Role</label><select id="pq">${['Researcher','Breeder','Lab technician','Grower','Student','Other'].map(x=>`<option ${x===u.role?'selected':''}>${x}</option>`).join('')}</select><div class="err" id="pe" role="alert"></div><button class="btn" id="ps">Save changes</button> <button class="btn g" id="pd" style="color:var(--ink)">Delete account</button></div>`;
$('#ps').onclick=()=>{const U=users();U[u.email]={...u,name:$('#pn').value.trim()||u.name,org:$('#po').value.trim(),role:$('#pq').value};LS.set('tsx_users',U);$('#pe').style.color='var(--ac)';$('#pe').textContent='Changes saved.';nav()};
$('#pd').onclick=()=>{if($('#pd').dataset.c){const U=users();delete U[u.email];LS.set('tsx_users',U);LS.del('tsx_h_'+u.email);LS.del('tsx_sess');location.hash='#home'}else{$('#pd').dataset.c=1;$('#pd').textContent='Click again to permanently delete';$('#pe').style.color='var(--bad)';$('#pe').textContent='This removes your account and history from this browser.'}}}
route();
</script>
</body>
</html>
