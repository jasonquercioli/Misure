import {firebaseConfig,prova} from './config.js';
import {initializeApp} from './firebase-app.js';
import {initializeAuth,indexedDBLocalPersistence,browserLocalPersistence,connectAuthEmulator,onAuthStateChanged,signInWithEmailAndPassword,signOut} from './firebase-auth.js';
import {initializeFirestore,persistentLocalCache,persistentMultipleTabManager,connectFirestoreEmulator,collection,doc,query,where,onSnapshot,setDoc,deleteDoc} from './firebase-firestore.js';

const $=i=>document.getElementById(i),DUR=90,GIORNI=60;
const st={v:'wait',kind:'bp',span:1,off:0,end:0,edit:null,last:null};
let data=[],armed=null,tick,audio,lock,auth,db,stops=[],stopM,from=0,loading=true,pending=false,T={ha:135,hb:85,la:90,lb:60,ok:95,low:92};
const day=(o=0)=>{const d=new Date();d.setHours(0,0,0,0);d.setDate(d.getDate()+o);return d};
const fd=(t,o)=>new Date(t).toLocaleDateString('it-IT',o),ft=t=>new Date(t).toLocaleTimeString('it-IT',{hour:'2-digit',minute:'2-digit'});
const val=m=>m.k=='bp'?m.a+'/'+m.b:m.a+'%';
function status(m){if(m.k=='bp'){if(m.a>=180||m.b>=120)return['Molto alta','bad'];if(m.a>=T.ha||m.b>=T.hb)return['Alta','bad'];if(m.a<T.la||m.b<T.lb)return['Bassa','bad'];return['Nella norma','ok']}
 return m.a>=T.ok?['Nella norma','ok']:m.a>T.low?['Un po’ bassa','bad']:['Bassa','bad']}
function advice(m){if(m.k=='bp'){if(m.a>=180||m.b>=120)return'Valore molto alto. Siediti, aspetta 5 minuti e ripeti la misura. Se resta così alto chiama subito un medico. Con dolore al petto, affanno, debolezza o difficoltà a parlare o a vedere chiama il 112.'}
 else if(m.a<=T.low)return'Valore basso. Scalda le mani, togli lo smalto, resta fermo e ripeti la misura. Se resta basso chiama subito il medico. Con affanno, labbra blu o confusione chiama il 112.';
 else if(m.a<T.ok)return'Valore un po’ sotto la norma. Ripeti la misura tra qualche minuto. Se resta così, parlane con il medico.';return''}
const icon=s=>(s[1]=='ok'?'✓ ':'! ')+s[0];
function go(v){if(v!='ox'){clearInterval(tick);st.end=0;lock?.release().catch(()=>{});lock=null}st.v=v;$('nav').hidden=['wait','msg','login'].includes(v);for(const n of['wait','msg','login','set','home','bp','ox','of','ok','sum'])$('v-'+n).hidden=n!=v;
 document.querySelector('main').scrollTop=0;
 $('n-home').setAttribute('aria-current',v=='sum'?'false':'page');$('n-sum').setAttribute('aria-current',v=='sum'?'page':'false');
 if(v=='home')home();if(v=='set')for(const k in T)$(k).value=T[k];if(v=='ox')timer();if(v=='sum')sum();if(v=='ok')saved()}
function home(){for(const k of['bp','ox']){const m=data.filter(x=>x.k==k).sort((a,b)=>b.t-a.t)[0];$('last'+k).textContent=m?'Ultima: '+val(m)+', '+(m.t>=+day()?'oggi':fd(m.t,{day:'numeric',month:'short'}))+' alle '+ft(m.t):loading?'Carico…':'Nessuna misura recente'}sync()}
function sync(){$('sync').textContent=pending?'In attesa di internet. Le misure sono salve su questo telefono.':loading&&navigator.onLine?'Mi collego…':navigator.onLine?'✓ Misure condivise':'Senza internet. Puoi misurare lo stesso.'}
function clear(){for(const i of['sys','dia','bpm','opr','spo'])$(i).value='';$('e-bp').textContent=$('e-ox').textContent='';st.edit=null}
function beep(){try{for(const n of[0,.35,.7]){const o=audio.createOscillator(),g=audio.createGain();o.frequency.value=880;g.gain.value=.25;o.connect(g).connect(audio.destination);o.start(audio.currentTime+n);o.stop(audio.currentTime+n+.22)}}catch{}try{navigator.vibrate?.([300,150,300])}catch{}}
function timer(){clearInterval(tick);const f=()=>{const r=st.end?Math.max(0,(st.end-Date.now())/1000):DUR,s=Math.ceil(r);$('clock').textContent=Math.floor(s/60)+':'+String(s%60).padStart(2,'0');$('arc').setAttribute('stroke-dasharray',r/DUR*100+' 100');
 $('start').hidden=!!st.end;$('hint').textContent=st.end?'tieni ferma la mano':'un minuto e mezzo';if(st.end&&r<=0){beep();go('of')}};f();if(st.end)tick=setInterval(f,200)}
$('start').onclick=()=>{try{audio??=new AudioContext();audio.resume()}catch{}st.end=Date.now()+DUR*1000;timer();wake()};
const wake=()=>navigator.wakeLock?.request('screen').then(l=>{if(st.end)lock=l;else l.release()}).catch(()=>{});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&st.end)wake()});
$('skip').onclick=()=>go('of');
const num=(i,lo,hi)=>{const s=$(i).value.trim(),n=+s;return /^\d+$/.test(s)&&n>=lo&&n<=hi?n:null};
const fail=e=>{$('msg').textContent='Il database ha rifiutato l’operazione ('+(e.code||e.message)+'). La misura potrebbe non essere stata salvata.';go('msg')};
function save(m){const o=st.edit,id=o?o.id:doc(collection(db,'misure')).id,t=o?o.t:Date.now();setDoc(doc(db,'misure',id),{...m,t}).catch(fail);
 data=[...data.filter(x=>x.id!=id),{...m,t,id}];clear();st.last=id;go('ok')}
$('f-bp').onsubmit=e=>{e.preventDefault();const a=num('sys',60,260),b=num('dia',30,160),p=$('bpm').value.trim()?num('bpm',30,220):0;
 const er=a==null?'Controlla la massima: di solito è tra 60 e 260.':b==null?'Controlla la minima: di solito è tra 30 e 160.':b>=a?'La minima deve essere più bassa della massima.':p==null?'Controlla il battito: di solito è tra 30 e 220.':'';
 $('e-bp').textContent=er;if(!er)save({k:'bp',a,b,pr:p})};
$('f-ox').onsubmit=e=>{e.preventDefault();const p=num('opr',30,220),a=num('spo',50,100);const er=p==null?'Controlla il battito: di solito è tra 30 e 220.':a==null?'Controlla l’ossigenazione: deve essere tra 50 e 100.':'';$('e-ox').textContent=er;if(!er)save({k:'ox',a,pr:p})};
function saved(){const m=data.find(x=>x.id==st.last);if(!m)return go('home');const s=status(m);$('okt').textContent=(m.k=='bp'?'Pressione':'Saturazione')+', '+fd(m.t,{weekday:'long',day:'numeric',month:'long'})+' alle '+ft(m.t);$('okv').textContent=val(m);$('oks').innerHTML=`<span class="st ${s[1]}">${icon(s)}</span>${m.pr?', battito '+(+m.pr):''}`;const n=advice(m);$('okn').textContent=n;$('okn').hidden=!n}
function edit(id){const m=data.find(x=>x.id==id);if(!m)return go('home');clear();st.edit=m;if(m.k=='bp'){$('sys').value=m.a;$('dia').value=m.b;$('bpm').value=m.pr||''}else{$('opr').value=m.pr;$('spo').value=m.a}go(m.k=='bp'?'bp':'of')}
$('oke').onclick=()=>edit(st.last);
$('okr').onclick=()=>{st.kind=data.find(x=>x.id==st.last)?.k||'bp';st.off=0;st.span=1;go('sum')};
const range=()=>st.span==1?[day(st.off),day(st.off+1)]:[day(st.off*7-6),day(st.off*7+1)];
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
function sum(){const bp=st.kind=='bp',[a,b]=range(),w=st.span==7;
 for(const k of['bp','ox']){$('k-'+k).setAttribute('aria-pressed',st.kind==k);$('k-'+k).className=st.kind==k?(k=='bp'?'p':'o'):''}
 $('s-1').setAttribute('aria-pressed',!w);$('s-7').setAttribute('aria-pressed',w);$('next').disabled=st.off>=0;
 const y=day(st.off*7);$('when').textContent=w?fd(a,{day:'numeric',month:'short'})+' – '+fd(y,{day:'numeric',month:'short'}):st.off==0?'Oggi':st.off==-1?'Ieri':fd(a,{weekday:'long',day:'numeric',month:'long'});
 const L=data.filter(m=>m.k==st.kind&&m.t>=+a&&m.t<+b).sort((x,y)=>x.t-y.t);
 if(+a<from)listen(+a-GIORNI*864e5);
 if(loading&&!L.length){$('body').innerHTML='<h2>Carico le misure…</h2>';return}
 if(!L.length){$('body').innerHTML='<h2>Nessuna misura in questo periodo</h2><p class="soft">Usa le frecce per cambiare data, oppure premi Misura per aggiungerne una.</p>';return}
 const av=(q,f)=>{const z=q.filter(m=>f(m));return z.length?Math.round(z.reduce((s,m)=>s+f(m),0)/z.length):0},A={k:st.kind,a:av(L,m=>m.a),b:av(L,m=>m.b||0)},pr=av(L,m=>m.pr);
 const by=[...L].sort((x,y)=>y.a-x.a||(y.b||0)-(x.b||0)),hi=by[0],lo=by.at(-1),good=L.filter(m=>status(m)[1]=='ok').sort((x,y)=>(Math.abs(x.a-120)+Math.abs(x.b-80))-(Math.abs(y.a-120)+Math.abs(y.b-80)))[0];
 const line=(n,m)=>{const s=status(m);return`<div><dt>${n}</dt><dd>${val(m)}</dd><span class="soft">${w?esc(fd(m.t,{weekday:'long',day:'numeric'}))+', ':''}ore ${ft(m.t)}. <span class="${s[1]}">${icon(s)}</span></span></div>`};
 $('body').innerHTML=`<div class="avg ${bp?'p':'o'}">Media di ${L.length} ${L.length==1?'misura':'misure'}<b>${val(A)}</b>${status(A)[0]}${pr?', battito medio '+pr:''}</div>
 <dl>${line('La più alta',hi)}${line('La più bassa',lo)}${bp?(good?line('La migliore',good):'<div><dt>La migliore</dt><dd>–</dd><span class="soft">Nessuna misura nella norma in questo periodo.</span></div>'):''}</dl>
 <h2>Andamento</h2><p class="soft" id="tip">${bp?'Ogni barra va dalla minima alla massima.':'Ogni punto è una misura.'} Toccala per leggerla.</p><svg id="chart" role="img" aria-label="Andamento delle misure, elencate sotto"></svg>
 <h2>Tutte le misure</h2>${[...L].reverse().map((m,i,q)=>{const s=status(m),d=fd(m.t,{weekday:'long',day:'numeric',month:'long'}),h=w&&(!i||fd(q[i-1].t)!=fd(m.t));return(h?`<p class="soft" style="margin-top:14px">${esc(d)}</p>`:'')+`<div class="row"><span>${ft(m.t)}</span><span><b>${val(m)}</b><span class="st ${s[1]}">${icon(s)}</span>${m.pr?` <span class="soft">battito ${+m.pr}</span>`:''}</span><span><button data-ed="${esc(m.id)}">Modifica</button> <button data-del="${esc(m.id)}">${armed==m.id?'Confermi?':'Elimina'}</button></span></div>`}).join('')}
 <p class="soft" style="margin-top:16px">${bp?'“Alta” parte da '+(+T.ha)+'/'+(+T.hb)+'. “Migliore” è la misura nella norma più vicina a 120/80.':'Nella norma da '+(+T.ok)+'% in su.'} Puoi cambiare le soglie nelle Impostazioni, con i valori indicati dal medico.</p>`;draw(L,+a,+b)}
function draw(L,t0,t1){const s=$('chart'),W=s.clientWidth||340,H=220,bp=st.kind=='bp',v=L.flatMap(m=>bp?[m.a,m.b]:[m.a]),lo=bp?Math.min(60,...v)-5:Math.min(90,...v)-1,hi=bp?Math.max(145,...v)+5:100.5,X=t=>42+(t-t0)/(t1-t0)*(W-56),Y=n=>10+(hi-n)/(hi-lo)*(H-42);
 const g=(bp?[60,80,100,120,140,160,180,200,220]:[60,70,80,85,90,95,100]).filter(n=>n>=lo&&n<=hi),c=bp?'var(--pm)':'var(--om)';
 const ax=st.span==1?[0,6,12,18].map(h=>[t0+h*36e5,h+':00']):[...Array(7)].map((_,i)=>{const d=new Date(t0);d.setDate(d.getDate()+i);return[+d+432e5,fd(d,{weekday:'short'})]});
 s.setAttribute('viewBox',`0 0 ${W} ${H}`);s.innerHTML=g.map(n=>`<path d="M38 ${Y(n)}H${W-4}" stroke="var(--line)"/><text x="32" y="${Y(n)+5}" text-anchor="end">${n}</text>`).join('')+ax.map(([t,l])=>`<text x="${X(t)}" y="${H-6}" text-anchor="${st.span==1&&t==t0?'start':'middle'}">${l}</text>`).join('')
 +(bp?'':`<path d="M${L.map(m=>X(m.t)+' '+Y(m.a)).join('L')}" fill="none" stroke="${c}" stroke-width="2"/>`)
 +L.map((m,i)=>`<g data-i="${i}" style="cursor:pointer"><rect x="${X(m.t)-9}" y="0" width="18" height="${H-28}" fill="transparent"/>${bp?`<path d="M${X(m.t)} ${Y(m.a)}V${Y(m.b)}" stroke="${c}" stroke-width="${st.span==1?8:5}" stroke-linecap="round"/>`:`<circle cx="${X(m.t)}" cy="${Y(m.a)}" r="6" fill="${c}" stroke="var(--bg)" stroke-width="2"/>`}</g>`).join('');
 const f=e=>{const q=e.target.closest('[data-i]');if(q){const m=L[q.dataset.i];$('tip').textContent=fd(m.t,{weekday:'long',day:'numeric'})+' alle '+ft(m.t)+': '+val(m)+(m.pr?', battito '+m.pr:'')}};s.onclick=f;s.onpointerover=f}
$('body').onclick=e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.ed)return edit(b.dataset.ed);const id=b.dataset.del;if(armed==id){deleteDoc(doc(db,'misure',id)).catch(fail);data=data.filter(m=>m.id!=id);armed=null;sum()}else{for(const q of document.querySelectorAll('[data-del]'))q.textContent='Elimina';armed=id;b.textContent='Confermi?'}};
for(const k of['bp','ox'])$('k-'+k).onclick=()=>{st.kind=k;armed=null;sum()};
for(const n of[1,7])$('s-'+n).onclick=()=>{st.span=n;st.off=0;armed=null;sum()};
$('prev').onclick=()=>{st.off--;armed=null;sum()};$('next').onclick=()=>{st.off++;armed=null;sum()};
for(const b of document.querySelectorAll('[data-go]'))b.onclick=()=>{clear();armed=null;go(b.dataset.go)};
let ow=innerWidth;addEventListener('resize',()=>{if(innerWidth!=ow){ow=innerWidth;if(st.v=='sum')sum()}});

$('f-set').onsubmit=e=>{e.preventDefault();const n={ha:num('ha',100,180),hb:num('hb',60,120),la:num('la',60,130),lb:num('lb',30,90),ok:num('ok',80,99),low:num('low',70,98)};
 const er=Object.values(n).includes(null)?'Controlla i numeri: uno manca o non è possibile.':n.la>=n.ha||n.lb>=n.hb?'Le soglie della pressione bassa devono essere sotto quelle della pressione alta.':n.low>=n.ok?'“Bassa fino a” deve essere sotto “Nella norma da”.':'';
 $('e-set').textContent=er;if(!er){T=n;setDoc(doc(db,'impostazioni','soglie'),n).catch(fail);go('home')}};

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
for(const n of['online','offline'])addEventListener(n,()=>{if(st.v=='home')sync()});

if(!firebaseConfig){$('msg').textContent='Manca il collegamento al database Firebase, da inserire nel file config.js.';$('msgout').hidden=true;go('msg')}
else{const app=initializeApp(firebaseConfig);auth=initializeAuth(app,{persistence:[indexedDBLocalPersistence,browserLocalPersistence]});
 db=initializeFirestore(app,{localCache:persistentLocalCache({tabManager:persistentMultipleTabManager()})});
 if(prova){connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:true});connectFirestoreEmulator(db,'127.0.0.1',8080)}
 onAuthStateChanged(auth,u=>{quit();if(!u)return go('login');listen(+day(-GIORNI));
  stops.push(onSnapshot(doc(db,'impostazioni','soglie'),d=>{if(d.exists())T={...T,...d.data()};if(st.v=='sum')sum()},()=>{}));go('home')})}
if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
