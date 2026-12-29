import {firebaseConfig,prova} from './config.js';
import {initializeApp} from './firebase-app.js';
import {initializeAuth,indexedDBLocalPersistence,browserLocalPersistence,connectAuthEmulator,onAuthStateChanged,signInWithEmailAndPassword,signOut} from './firebase-auth.js';
import {initializeFirestore,persistentLocalCache,persistentMultipleTabManager,connectFirestoreEmulator,collection,doc,query,where,onSnapshot,setDoc,deleteDoc,runTransaction} from './firebase-firestore.js';
import {LIVELLI,SEGNI,AVVISI,CHIUSURA,GRUPPI,campi,generali,controlla,riduce,uguali,leggi,valuta,livello,esito} from './soglie.js?v=2';

const $=i=>document.getElementById(i),DUR=60,GIORNI=60,ORE24=864e5;
const st={v:'wait',kind:'bp',span:1,off:0,end:0,edit:null,last:null};
let data=[],armed=null,tick,audio,lock,auth,db,stops=[],stopM,from=0,loading=true,pending=false;
// Soglie: S i valori in uso; SL da dove vengono ('attesa', 'no' non caricate, 'copia' salvate sul telefono, 'server').
let S=generali(),SL='attesa',errati=[],vecchie=null,scelta=null;const tocchi=new Set();
const day=(o=0)=>{const d=new Date();d.setHours(0,0,0,0);d.setDate(d.getDate()+o);return d};
const fd=(t,o)=>new Date(t).toLocaleDateString('it-IT',o),ft=t=>new Date(t).toLocaleTimeString('it-IT',{hour:'2-digit',minute:'2-digit'});
const val=m=>m.k=='bp'?m.a+'/'+m.b:m.a+'%';
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const chip=(lv,grigio)=>`<span class="lv ${grigio?'lx':'l'+lv}">${grigio&&!lv?'':SEGNI[lv]+' '}${LIVELLI[lv]}</span>`;
const nomi=e=>e.av.map(c=>AVVISI[c][1]).join('. ');
const litri=m=>Number(m.lpm)>0?' '+String(Number(m.lpm)).replace('.',',')+' l/min':'';
const ossi=m=>m.k!='ox'?'':m.o2=='con'?'con ossigeno'+litri(m):m.o2=='senza'?'senza ossigeno':'ossigeno non indicato';
const batt=m=>m.pr?'battito '+(+m.pr):'Battito non inserito: non valutato';
const quando=t=>(t>=+day()?'oggi':t>=+day(-1)?'ieri':fd(t,{day:'numeric',month:'short'}))+' alle '+ft(t);
function go(v){if(v!='ox'){clearInterval(tick);st.end=0;lock?.release().catch(()=>{});lock=null}st.v=v;$('nav').hidden=['wait','msg','login'].includes(v);for(const n of['wait','msg','login','set','home','bp','ox','of','ok','sum'])$('v-'+n).hidden=n!=v;
 document.querySelector('main').scrollTop=0;
 $('n-home').setAttribute('aria-current',v=='sum'?'false':'page');$('n-sum').setAttribute('aria-current',v=='sum'?'page':'false');
 if(v=='home')home();if(v=='set'){tocchi.clear();for(const g in GRUPPI)chiudi(g);impostazioni()}if(v=='ox')timer();if(v=='sum')sum();if(v=='ok')saved()}
function home(){const ora=Date.now();
 for(const k of['bp','ox']){const m=data.filter(x=>x.k==k).sort((a,b)=>b.t-a.t)[0];if(!m){$('last'+k).textContent=loading?'Carico…':'Nessuna misura recente';continue}
  const e=esito(m,S),v=ora-m.t>ORE24;$('last'+k).innerHTML=`${v?'Più di 24 ore fa':'Ultima'}: ${val(m)}, ${m.pr?batt(m)+', ':''}${k=='ox'?ossi(m)+', ':''}${quando(m.t)}${chip(e.lv,v&&!e.lv)}${esc(nomi(e))}${m.pr?'':(e.av.length?'. ':'')+batt(m)}`}
 const g=data.filter(m=>ora-m.t<=ORE24).map(m=>({m,e:esito(m,S)})).filter(x=>x.e.lv>=2).sort((x,y)=>y.e.lv-x.e.lv||y.m.t-x.m.t);
 $('ore').hidden=!g.length;$('ore').innerHTML=g.length?`<b>Nelle ultime 24 ore: ${g.length==1?'una misura da segnalare':g.length+' misure da segnalare'}</b>`+g.slice(0,3).map(({m,e})=>`<p>${val(m)}, ${m.k=='bp'?'pressione':'saturazione, '+ossi(m)}, ${quando(m.t)}${chip(e.lv)}${esc(nomi(e))}</p>`).join('')+(g.length>3?`<p>E altre ${g.length-3}: le trovi nel Riepilogo.</p>`:''):'';
 const a=avvisoSoglie();$('sg').hidden=!a&&!daRiportare().length;$('sgt').textContent=a||'Ci sono soglie salvate con la versione precedente dell’app. Per ora non sono usate: controllale nelle Impostazioni.';sync()}
const avvisoSoglie=()=>SL=='no'?'Le soglie non sono state caricate. Gli avvisi usano quelle generali.':errati.length?'Alcune soglie salvate non sono valide ('+errati.map(g=>GRUPPI[g].nome.toLowerCase()).join(', ')+'). Per queste l’app usa quelle generali.':'';
function sync(){$('sync').textContent=pending?'In attesa di internet. Le misure sono salve su questo telefono.':loading&&navigator.onLine?'Mi collego…':navigator.onLine?'✓ Misure condivise':'Senza internet. Puoi misurare lo stesso.'}
function clear(){for(const i of['sys','dia','bpm','opr','spo'])$(i).value='';$('e-bp').textContent=$('e-ox').textContent='';$('lpm').value='';$('o2c').checked=$('o2s').checked=false;ossigeno();st.edit=null}
function ossigeno(){$('lt').hidden=!$('o2c').checked}
$('o2c').onchange=$('o2s').onchange=ossigeno;
function beep(){try{for(const n of[0,.35,.7]){const o=audio.createOscillator(),g=audio.createGain();o.frequency.value=880;g.gain.value=.25;o.connect(g).connect(audio.destination);o.start(audio.currentTime+n);o.stop(audio.currentTime+n+.22)}}catch{}try{navigator.vibrate?.([300,150,300])}catch{}}
function timer(){clearInterval(tick);const f=()=>{const r=st.end?Math.max(0,(st.end-Date.now())/1000):DUR,s=Math.ceil(r);$('clock').textContent=Math.floor(s/60)+':'+String(s%60).padStart(2,'0');$('arc').setAttribute('stroke-dasharray',r/DUR*100+' 100');
 $('start').hidden=!!st.end;$('hint').textContent=st.end?'tieni ferma la mano':'un minuto';if(st.end&&r<=0){beep();go('of')}};f();if(st.end)tick=setInterval(f,200)}
$('start').onclick=()=>{try{audio??=new AudioContext();audio.resume()}catch{}st.end=Date.now()+DUR*1000;timer();wake()};
const wake=()=>navigator.wakeLock?.request('screen').then(l=>{if(st.end)lock=l;else l.release()}).catch(()=>{});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&st.end)wake()});
$('skip').onclick=()=>go('of');
const num=(i,lo,hi)=>{const s=$(i).value.trim(),n=+s;return /^\d+$/.test(s)&&n>=lo&&n<=hi?n:null};
const fail=e=>{$('msg').textContent='Il database ha rifiutato l’operazione ('+(e.code||e.message)+'). La misura potrebbe non essere stata salvata.';go('msg')};
// Il livello viene salvato con la misura. "gen" segna le misure fatte quando le soglie del database non erano disponibili.
function save(m){const o=st.edit,id=o?o.id:doc(collection(db,'misure')).id,x={...o,...m,t:o?o.t:Date.now()};for(const k of['id','lpm','gen'])if(!(k in m))delete x[k];
 x.av=valuta(x,S);x.lv=livello(x.av);if(SL=='no'||SL=='attesa')x.gen=true;
 setDoc(doc(db,'misure',id),x).catch(fail);data=[...data.filter(y=>y.id!=id),{...x,id}];clear();st.last=id;go('ok')}
$('f-bp').onsubmit=e=>{e.preventDefault();const a=num('sys',60,260),b=num('dia',30,160),p=$('bpm').value.trim()?num('bpm',30,220):0;
 const er=a==null?'Controlla la massima: di solito è tra 60 e 260.':b==null?'Controlla la minima: di solito è tra 30 e 160.':b>=a?'La minima deve essere più bassa della massima.':p==null?'Controlla il battito: di solito è tra 30 e 220.':'';
 $('e-bp').textContent=er;if(!er)save({k:'bp',a,b,pr:p})};
$('f-ox').onsubmit=e=>{e.preventDefault();const p=num('opr',30,220),a=num('spo',50,100),con=$('o2c').checked,l=$('lpm').value.trim().replace(',','.'),vecchia=st.edit&&!st.edit.o2;
 const er=p==null?'Controlla il battito: di solito è tra 30 e 220.':a==null?'Controlla l’ossigenazione: deve essere tra 50 e 100.':!con&&!$('o2s').checked&&!vecchia?'Scegli “Con ossigeno” o “Senza ossigeno”.':con&&l&&!(/^\d{1,2}(\.\d{1,2})?$/.test(l)&&+l>0&&+l<=60)?'Controlla i litri al minuto, per esempio 1,5. Puoi anche lasciarli vuoti.':'';
 $('e-ox').textContent=er;if(er)return;const m={k:'ox',a,pr:p};if(con)m.o2='con';else if($('o2s').checked)m.o2='senza';if(con&&l)m.lpm=+l;save(m)};
function saved(){const m=data.find(x=>x.id==st.last);if(!m)return go('home');const e=esito(m,S),g=['battito',m.k=='bp'?'pressione':'saturazione'].filter(g=>!S[g].medico&&(g!='battito'||m.pr));
 $('okt').textContent=(m.k=='bp'?'Pressione':'Saturazione')+', '+fd(m.t,{weekday:'long',day:'numeric',month:'long'})+' alle '+ft(m.t);$('okv').textContent=val(m);
 $('oks').innerHTML=chip(e.lv)+`<span class="sotto">${batt(m)}${m.k=='ox'?', '+ossi(m):''}</span>`;
 $('okn').innerHTML=e.av.map(c=>`<div class="note n${AVVISI[c][0]}"><b>${AVVISI[c][1]}</b><p>${AVVISI[c][2]}</p></div>`).join('')+`<p><b>${CHIUSURA}</b></p>`+(m.gen?'<p class="soft">Le soglie non erano caricate: valutata con quelle generali.</p>':g.length?'<p class="soft">Valutata con soglie generali, non confermate dal medico.</p>':'')}
function edit(id){const m=data.find(x=>x.id==id);if(!m)return go('home');clear();st.edit=m;if(m.k=='bp'){$('sys').value=m.a;$('dia').value=m.b;$('bpm').value=m.pr||''}else{$('opr').value=m.pr;$('spo').value=m.a;$('o2c').checked=m.o2=='con';$('o2s').checked=m.o2=='senza';$('lpm').value=m.lpm?String(m.lpm).replace('.',','):'';ossigeno()}go(m.k=='bp'?'bp':'of')}
$('oke').onclick=()=>edit(st.last);
$('okr').onclick=()=>{st.kind=data.find(x=>x.id==st.last)?.k||'bp';st.off=0;st.span=1;go('sum')};
const range=()=>st.span==1?[day(st.off),day(st.off+1)]:[day(st.off*7-6),day(st.off*7+1)];
function sum(){const bp=st.kind=='bp',[a,b]=range(),w=st.span==7;
 for(const k of['bp','ox']){$('k-'+k).setAttribute('aria-pressed',st.kind==k);$('k-'+k).className=st.kind==k?(k=='bp'?'p':'o'):''}
 $('s-1').setAttribute('aria-pressed',!w);$('s-7').setAttribute('aria-pressed',w);$('next').disabled=st.off>=0;
 const y=day(st.off*7);$('when').textContent=w?fd(a,{day:'numeric',month:'short'})+' – '+fd(y,{day:'numeric',month:'short'}):st.off==0?'Oggi':st.off==-1?'Ieri':fd(a,{weekday:'long',day:'numeric',month:'long'});
 const L=data.filter(m=>m.k==st.kind&&m.t>=+a&&m.t<+b).sort((x,y)=>x.t-y.t);
 if(+a<from)listen(+a-GIORNI*864e5);
 if(loading&&!L.length){$('body').innerHTML='<h2>Carico le misure…</h2>';return}
 if(!L.length){$('body').innerHTML='<h2>Nessuna misura in questo periodo</h2><p class="soft">Usa le frecce per cambiare data, oppure premi Misura per aggiungerne una.</p>';return}
 const av=(q,f)=>{const z=q.filter(m=>f(m));return z.length?Math.round(z.reduce((s,m)=>s+f(m),0)/z.length):0},E=new Map(L.map(m=>[m,esito(m,S)]));
 const media=(q,t)=>{const pr=av(q,m=>m.pr);return`<div class="avg ${bp?'p':'o'}">Media di ${q.length} ${q.length==1?'misura':'misure'}${t}<b>${val({k:st.kind,a:av(q,m=>m.a),b:av(q,m=>m.b||0)})}</b>${pr?'battito medio '+pr:''}</div>`};
 const by=[...L].sort((x,y)=>y.a-x.a||(y.b||0)-(x.b||0)),hi=by[0],lo=by.at(-1),good=L.filter(m=>!E.get(m).lv).sort((x,y)=>(Math.abs(x.a-120)+Math.abs(x.b-80))-(Math.abs(y.a-120)+Math.abs(y.b-80)))[0];
 const con=L.filter(m=>E.get(m).lv>0),worst=[...con].sort((x,y)=>E.get(y).lv-E.get(x).lv||y.t-x.t)[0];
 const det=m=>{const e=E.get(m);return chip(e.lv)+(e.av.length?`<span class="et">${esc(nomi(e))}</span>`:'')};
 const line=(n,m)=>`<div><dt>${n}</dt><dd>${val(m)}</dd><span class="soft">${w?esc(fd(m.t,{weekday:'long',day:'numeric'}))+', ':''}ore ${ft(m.t)}${bp?'':', '+ossi(m)}, ${batt(m)}</span>${det(m)}</div>`;
 const stato=g=>`${GRUPPI[g].nome}: ${S[g].medico?'soglie indicate dal medico':'soglie generali, non confermate dal medico'}.`;
 $('body').innerHTML=(bp?media(L,''):[['con',' con ossigeno'],['senza',' senza ossigeno'],['',' con ossigeno non indicato']].map(([o,t])=>{const q=L.filter(m=>(m.o2=='con'||m.o2=='senza'?m.o2:'')==o);return q.length?media(q,t):''}).join(''))
 +`<div class="conta"><b>${con.length} ${con.length==1?'misura':'misure'} su ${L.length} con avviso</b>${worst?`<dl>${line('Avviso più importante',worst)}</dl>`:''}</div>
 <dl>${line('La più alta',hi)}${line('La più bassa',lo)}${bp?(good?line('La migliore',good):'<div><dt>La migliore</dt><dd>–</dd><span class="soft">Nessuna misura nei limiti impostati in questo periodo.</span></div>'):''}</dl>
 <h2>Andamento</h2><p class="soft" id="tip">${bp?'Ogni barra va dalla minima alla massima.':'Ogni segno è una misura.'} Toccala per leggerla.</p><svg id="chart" role="img" aria-label="Andamento delle misure, elencate sotto"></svg>${bp?'':`<p class="soft leg">${[['con','con ossigeno'],['senza','senza ossigeno'],['','non indicato']].map(([o,t])=>`<span><svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">${segno(o,9,9)}</svg>${t}</span>`).join('')}</p>`}
 <h2>Tutte le misure</h2>${[...L].reverse().map((m,i,q)=>{const d=fd(m.t,{weekday:'long',day:'numeric',month:'long'}),h=w&&(!i||fd(q[i-1].t)!=fd(m.t)),n=E.get(m).nota;return(h?`<p class="soft" style="margin-top:14px">${esc(d)}</p>`:'')+`<div class="row"><span>${ft(m.t)}</span><span><b>${val(m)}</b>${det(m)}<span class="soft">${batt(m)}${bp?'':', '+ossi(m)}${n?'. '+n[0].toUpperCase()+n.slice(1):''}</span></span><span class="az"><button data-ed="${esc(m.id)}">Modifica</button><button data-del="${esc(m.id)}">${armed==m.id?'Confermi?':'Elimina'}</button></span></div>`}).join('')}
 <p class="soft" style="margin-top:16px">${bp?'“La migliore” è la misura nei limiti impostati più vicina a 120/80. ':''}${stato(bp?'pressione':'saturazione')} ${stato('battito')} Puoi cambiarle nelle Impostazioni, con i valori indicati dal medico.</p>`;draw(L,+a,+b)}
// Simboli diversi, non solo colori: rombo con ossigeno, cerchio senza, cerchio vuoto se non indicato.
const segno=(o,x,y)=>o=='con'?`<path d="M${x} ${y-8}l8 8-8 8-8-8z" fill="var(--om)" stroke="var(--bg)" stroke-width="1.5"/>`:`<circle cx="${x}" cy="${y}" r="${o=='senza'?6:5}" fill="${o=='senza'?'var(--om)':'var(--bg)'}" stroke="${o=='senza'?'var(--bg)':'var(--om)'}" stroke-width="${o=='senza'?1.5:2.5}"/>`;
function draw(L,t0,t1){const s=$('chart'),W=s.clientWidth||340,H=220,bp=st.kind=='bp',v=L.flatMap(m=>bp?[m.a,m.b]:[m.a]),lo=bp?Math.min(60,...v)-5:Math.min(90,...v)-1,hi=bp?Math.max(145,...v)+5:100.5,X=t=>42+(t-t0)/(t1-t0)*(W-56),Y=n=>10+(hi-n)/(hi-lo)*(H-42);
 const g=(bp?[60,80,100,120,140,160,180,200,220]:[60,70,80,85,90,95,100]).filter(n=>n>=lo&&n<=hi),c=bp?'var(--pm)':'var(--om)';
 const ax=st.span==1?[0,6,12,18].map(h=>[t0+h*36e5,h+':00']):[...Array(7)].map((_,i)=>{const d=new Date(t0);d.setDate(d.getDate()+i);return[+d+432e5,fd(d,{weekday:'short'})]});
 s.setAttribute('viewBox',`0 0 ${W} ${H}`);s.innerHTML=g.map(n=>`<path d="M38 ${Y(n)}H${W-4}" stroke="var(--line)"/><text x="32" y="${Y(n)+5}" text-anchor="end">${n}</text>`).join('')+ax.map(([t,l])=>`<text x="${X(t)}" y="${H-6}" text-anchor="${st.span==1&&t==t0?'start':'middle'}">${l}</text>`).join('')
 +L.map((m,i)=>`<g data-i="${i}" style="cursor:pointer"><rect x="${X(m.t)-9}" y="0" width="18" height="${H-28}" fill="transparent"/>${bp?`<path d="M${X(m.t)} ${Y(m.a)}V${Y(m.b)}" stroke="${c}" stroke-width="${st.span==1?8:5}" stroke-linecap="round"/>`:segno(m.o2=='con'||m.o2=='senza'?m.o2:'',X(m.t),Y(m.a))}</g>`).join('');
 const f=e=>{const q=e.target.closest('[data-i]');if(q){const m=L[q.dataset.i];$('tip').textContent=fd(m.t,{weekday:'long',day:'numeric'})+' alle '+ft(m.t)+': '+val(m)+', '+batt(m)+(bp?'':', '+ossi(m))+'. '+(nomi(esito(m,S))||LIVELLI[0])}};s.onclick=f;s.onpointerover=f}
$('body').onclick=e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.ed)return edit(b.dataset.ed);const id=b.dataset.del;if(armed==id){deleteDoc(doc(db,'misure',id)).catch(fail);data=data.filter(m=>m.id!=id);armed=null;sum()}else{for(const q of document.querySelectorAll('[data-del]'))q.textContent='Elimina';armed=id;b.textContent='Confermi?'}};
for(const k of['bp','ox'])$('k-'+k).onclick=()=>{st.kind=k;armed=null;sum()};
for(const n of[1,7])$('s-'+n).onclick=()=>{st.span=n;st.off=0;armed=null;sum()};
$('prev').onclick=()=>{st.off--;armed=null;sum()};$('next').onclick=()=>{st.off++;armed=null;sum()};
for(const b of document.querySelectorAll('[data-go]'))b.onclick=()=>{clear();armed=null;go(b.dataset.go)};
let ow=innerWidth;addEventListener('resize',()=>{if(innerWidth!=ow){ow=innerWidth;if(st.v=='sum')sum()}});

// ---- Impostazioni: un modulo per gruppo, ognuno si salva da solo ----
$('gruppi').innerHTML=Object.entries(GRUPPI).map(([g,x])=>`<form class="gr" id="g-${g}" novalidate><h2>${x.nome}</h2><p class="stato" id="st-${g}"></p>
${x.righe.map(r=>`<h3>${r[0]}</h3><div class="two">${r.slice(1).map(([k,n,,lo,hi])=>`<label>${n}<small>tra ${lo} e ${hi}</small><input id="q-${k}" inputmode="numeric" maxlength="3" autocomplete="off"${k=='max'?' placeholder="spento"':''}></label>`).join('')}</div>`).join('')}
<h3>Se le ha indicate il medico</h3><div class="two"><label>Specialità<small>non scrivere il nome</small><input class="txt" id="sp-${g}" maxlength="40" autocomplete="off"></label><label>Data<small>dell’indicazione</small><input class="txt" id="dt-${g}" type="date"></label></div>
<div class="note" id="dom-${g}" hidden><b>Così l’app avviserà meno. Lo ha indicato il medico?</b><div class="seg"><button type="button" id="si-${g}">Sì</button><button type="button" id="no-${g}">No</button></div></div>
<p class="err" id="e-${g}" role="alert"></p><p class="fatto" id="f-${g}" role="status"></p><button class="big go" id="b-${g}">Salva ${x.nome.toLowerCase()}</button></form>`).join('');
const dataIt=d=>{const [a,m,g]=d.split('-');return fd(new Date(+a,m-1,+g),{day:'numeric',month:'long',year:'numeric'})},conf={};
function chiudi(g){conf[g]=false;$('dom-'+g).hidden=true;$('e-'+g).textContent=$('f-'+g).textContent='';$('sp-'+g).value=$('dt-'+g).value=''}
// Riempie i campi con le soglie in uso, senza toccare quelli che la persona sta modificando.
function impostazioni(){const ok=SL=='server'&&navigator.onLine;
 $('av-set').textContent=SL=='attesa'?'Carico le soglie…':avvisoSoglie()+(ok?'':' Per salvare serve internet: puoi solo guardarle.');$('av-set').hidden=ok&&!errati.length;
 for(const g in GRUPPI){for(const [k] of campi(g))if(!tocchi.has(k))$('q-'+k).value=S[g][k]??'';
  const m=S[g].medico;$('st-'+g).textContent=m?`Indicata dal medico (${m.specialita}, ${dataIt(m.data)})`:'Soglia generale, non confermata dal medico';$('b-'+g).disabled=!ok}
 const r=daRiportare();$('vec').hidden=!r.length;$('vecl').innerHTML=r.map(x=>`<li>${x.t}: <b>${+x.v}</b> (adesso ${x.ora})</li>`).join('')}
// Soglie salvate con la versione 1: si mostrano solo se diverse da quelle iniziali e non ancora riportate.
const MAPPA=[['ha',135,'Pressione alta, massima da','pressione',['aa']],['hb',85,'Pressione alta, minima da','pressione',['ab']],['la',90,'Pressione bassa, massima sotto','pressione',['ba']],['lb',60,'Pressione bassa, minima sotto','pressione',['mn']],['ok',95,'Saturazione nei limiti da','saturazione',['sok','cok']],['low',92,'Saturazione bassa fino a','saturazione',['slo','clo']]];
function daRiportare(){if(SL!='server'||scelta||!vecchie)return[];return MAPPA.filter(([k,z,,g,n])=>Number.isInteger(vecchie[k])&&vecchie[k]!=z&&n.some(q=>S[g][q]!=vecchie[k])).map(([k,,t,g,n])=>({t,v:vecchie[k],ora:S[g][n[0]],n}))}
$('vecsi').onclick=()=>{for(const x of daRiportare())for(const k of x.n){$('q-'+k).value=x.v;tocchi.add(k)}$('vece').textContent='Valori copiati nei campi qui sotto. Controllali e premi Salva in ogni gruppo.'};
$('vecno').onclick=async()=>{try{await runTransaction(db,async t=>{await t.get(V2());t.set(V2(),{vecchie:'ignorate'},{merge:true})});scelta='ignorate';impostazioni()}catch{$('vece').textContent='Non riesco a salvare la scelta. Controlla internet e riprova.'}};
const V2=()=>doc(db,'impostazioni','soglie_v2');
async function salva(g){const er=t=>{$('e-'+g).textContent=t},n={};er('');$('f-'+g).textContent='';
 if(SL!='server'||!navigator.onLine)return er('Le soglie non sono state caricate: per salvare serve internet.');
 for(const [k] of campi(g)){const s=$('q-'+k).value.trim();n[k]=k=='max'&&!s?null:/^\d+$/.test(s)?+s:NaN}
 const x=controlla(g,n);if(x)return er(x);
 const spec=$('sp-'+g).value.trim(),data=$('dt-'+g).value,base=S[g],meno=riduce(g,base,n),d=new Date(),oggi=[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
 if(!spec!=!data)return er('Servono sia la specialità sia la data.');
 if(data&&(data>oggi||data<'2000-01-01'))return er('Controlla la data: non può essere nel futuro.');
 if(!spec&&campi(g).every(([k])=>n[k]===base[k]))return er('Non hai cambiato nessuna soglia.');
 if(meno&&!conf[g]){$('dom-'+g).hidden=false;$('dom-'+g).scrollIntoView({block:'center'});return}
 if(!spec&&(meno||n.max!=null&&n.max!==base.max)){er('Scrivi la specialità del medico e la data, poi premi Salva.');$('sp-'+g).focus();return}
 const nuovo={...n,medico:spec?{specialita:spec,data}:null};$('b-'+g).disabled=true;
 try{await runTransaction(db,async t=>{const q=await t.get(V2());if(!uguali(g,leggi(q.data()).S[g],base))throw{code:'cambiate'};t.set(V2(),{[g]:nuovo},{merge:true})});
  S={...S,[g]:nuovo};errati=errati.filter(y=>y!=g);for(const [k] of campi(g))tocchi.delete(k);chiudi(g);$('f-'+g).textContent='✓ Soglie salvate'}
 catch(e){er(e.code=='cambiate'?'Le soglie sono appena cambiate dall’altro telefono. Controllale e premi di nuovo Salva.':e.code=='permission-denied'?'Il database ha rifiutato il salvataggio.':'Non salvato: controlla internet e riprova.');conf[g]=false;$('dom-'+g).hidden=true}
 impostazioni()}
for(const g in GRUPPI){$('g-'+g).onsubmit=e=>{e.preventDefault();salva(g)};
 $('si-'+g).onclick=()=>{conf[g]=true;$('dom-'+g).hidden=true;salva(g)};
 $('no-'+g).onclick=()=>{for(const [k] of campi(g))tocchi.delete(k);chiudi(g);impostazioni()};
 for(const [k] of campi(g))$('q-'+k).oninput=()=>{tocchi.add(k);conf[g]=false;$('dom-'+g).hidden=true;$('f-'+g).textContent=''}}
function aggiorna(){if(st.v=='sum')sum();if(st.v=='home')home();if(st.v=='set')impostazioni()}
// Soglie in tempo reale. Il segno in memoria distingue "mai salvate" da "non caricate" quando manca internet.
function ascolta(){const visto={get(){try{return localStorage.getItem('soglie-viste')}catch{}},set(){try{localStorage.setItem('soglie-viste','1')}catch{}}};let f2,f1;SL='attesa';
 f2=onSnapshot(V2(),{includeMetadataChanges:true},d=>{const c=d.metadata.fromCache;if(!c)visto.set();
  if(!d.exists()&&c&&!visto.get())SL='no';else{SL=c?'copia':'server';({S,errati}=leggi(d.data()));scelta=d.data()?.vecchie||null}aggiorna()},()=>{SL='no';S=generali();errati=[];aggiorna()});
 f1=onSnapshot(doc(db,'impostazioni','soglie'),d=>{vecchie=d.exists()?d.data():null;aggiorna()},()=>{});
 return()=>{f2();f1();S=generali();SL='attesa';errati=[];vecchie=scelta=null}}

// Lettura in tempo reale: solo gli ultimi mesi, di piu' se si torna indietro (cosi' si resta nel piano gratuito).
function listen(da){from=da;loading=true;stopM?.();let first=true;
 stopM=onSnapshot(query(collection(db,'misure'),where('t','>=',da)),{includeMetadataChanges:true},s=>{pending=s.metadata.hasPendingWrites;
  const ch=first||s.docChanges().length>0||loading;first=false;loading=s.empty&&s.metadata.fromCache&&navigator.onLine;
  data=s.docs.map(d=>({...d.data(),id:d.id}));if(ch){if(st.v=='sum')sum();if(st.v=='home')home()}else if(st.v=='home')sync()},denied)}
function denied(e){$('msg').textContent=e.code=='permission-denied'?'Questo account non ha il permesso di leggere le misure. Controlla le regole di sicurezza in Firebase.':'Errore del database: '+(e.code||e.message);go('msg')}
function quit(){stopM?.();stopM=null;stops.forEach(f=>f());stops=[];data=[];armed=null}
async function logout(){if(pending){$('e-out').textContent='Ci sono misure non ancora inviate. Collega il telefono a internet e riprova.';return}quit();await signOut(auth)}
$('out').onclick=logout;$('msgout').onclick=logout;
$('f-in').onsubmit=async e=>{e.preventDefault();$('e-in').textContent='';$('enter').disabled=true;
 try{await signInWithEmailAndPassword(auth,$('email').value.trim(),$('pass').value);$('pass').value=''}
 catch(x){$('e-in').textContent=({'auth/network-request-failed':'Manca internet. Collega il telefono e riprova.','auth/too-many-requests':'Troppi tentativi. Aspetta qualche minuto e riprova.'})[x.code]||(/credential|password|user-not|invalid-email/.test(x.code)?'Email o password sbagliata.':'Accesso non riuscito ('+x.code+').')}
 $('enter').disabled=false};
for(const n of['online','offline'])addEventListener(n,()=>{if(st.v=='home')sync();if(st.v=='set')impostazioni()});
// Con l'app lasciata aperta, "ultime 24 ore" deve restare vero.
setInterval(()=>{if(st.v=='home')home()},60000);document.addEventListener('visibilitychange',()=>{if(!document.hidden&&st.v=='home')home()});

if(!firebaseConfig){$('msg').textContent='Manca il collegamento al database Firebase, da inserire nel file config.js.';$('msgout').hidden=true;go('msg')}
else{const app=initializeApp(firebaseConfig);auth=initializeAuth(app,{persistence:[indexedDBLocalPersistence,browserLocalPersistence]});
 db=initializeFirestore(app,{localCache:persistentLocalCache({tabManager:persistentMultipleTabManager()})});
 if(prova){connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:true});connectFirestoreEmulator(db,'127.0.0.1',8080)}
 onAuthStateChanged(auth,u=>{quit();if(!u)return go('login');listen(+day(-GIORNI));
  stops.push(ascolta());go('home')})}
if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
