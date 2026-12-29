// Valutazione delle misure: solo calcoli, senza schermate e senza database.
// Le soglie qui sotto sono generali. Quelle indicate dal medico stanno solo nel database.
export const LIVELLI=['Nei limiti impostati','Attenzione','Chiamare il medico in giornata','Chiamare subito il medico','112 se confermato'];
export const SEGNI=['✓','!','!','!!','!!'];
export const CHIUSURA='Se stai male chiama il medico o il 112, anche se i numeri sono nei limiti.';

const BATT='Resta seduto e ripeti subito. Se è confermato chiama subito il medico. Con svenimento, affanno o dolore al petto chiama il 112.',
 OGGI='Riposa 5 minuti e ripeti. Se resta così, chiama il medico in giornata.';
// codice: [livello, etichetta, consiglio]
export const AVVISI={
 pma:[3,'Pressione molto alta','Siediti, aspetta 5 minuti e ripeti la misura. Se resta così alta chiama subito il medico. Con dolore al petto, affanno, debolezza o difficoltà a parlare o a vedere chiama il 112.'],
 pga:[2,'Pressione alta, da segnalare oggi',OGGI],
 pal:[1,'Pressione alta','Riposa e ripeti più tardi. Se succede spesso, parlane con il medico.'],
 pmb:[4,'Pressione massima molto bassa','Sdraiati e ripeti subito. Se è confermata, o se stai male, chiama il 112.'],
 pba:[3,'Pressione massima bassa','Sdraiati e ripeti subito. Se è confermata chiama subito il medico. Con svenimento, confusione, affanno o dolore al petto chiama il 112.'],
 ppb:[1,'Pressione massima un po’ bassa','Alzati lentamente e ripeti tra poco. Se resta così o hai capogiri, chiama il medico.'],
 pmn:[1,'Pressione minima bassa','Ripeti la misura. Se succede spesso, parlane con il medico.'],
 bml:[3,'Battito molto lento',BATT],
 ble:[1,'Battito lento','Ripeti la misura. Se succede spesso o hai capogiri, parlane con il medico.'],
 bve:[2,'Battito veloce, da segnalare oggi',OGGI],
 bmv:[3,'Battito molto veloce',BATT],
 smb:[4,'Saturazione molto bassa','Controlla il sensore e ripeti subito. Se è confermata, o se hai affanno, labbra blu o confusione, chiama il 112.'],
 sba:[3,'Saturazione bassa','Scalda le mani, togli lo smalto, resta fermo e ripeti. Se resta bassa chiama subito il medico. Con affanno, labbra blu o confusione chiama il 112.'],
 spb:[1,'Saturazione un po’ bassa','Ripeti tra qualche minuto. Se resta così, parlane con il medico.'],
 smx:[1,'Saturazione sopra il limite indicato dal medico','Non cambiare da solo l’ossigeno: parlane con il medico.']};

// Campi: chiave, nome, valore generale, minimo e massimo accettati, verso (1: alzandola si avvisa meno, -1: abbassandola si avvisa meno).
export const GRUPPI={
 pressione:{nome:'Pressione',righe:[
  ['Molto alta, da',['ma','Massima',180,160,200,1],['mb','Minima',110,100,120,1]],
  ['Da segnalare oggi, da',['ga','Massima',160,140,180,1],['gb','Minima',100,90,110,1]],
  ['Alta, da',['aa','Massima',135,120,160,1],['ab','Minima',85,75,100,1]],
  ['Massima bassa',['pb','Un po’ bassa, sotto',100,90,110,-1],['ba','Bassa, sotto',90,80,100,-1]],
  ['Minima bassa',['mn','Sotto',60,40,70,-1]]]},
 battito:{nome:'Battito',righe:[
  ['Lento',['le','Lento, sotto',60,50,65,-1],['ml','Molto lento, sotto',50,40,55,-1]],
  ['Veloce',['ve','Veloce, da',110,90,130,1],['mv','Molto veloce, da',130,110,150,1]]]},
 saturazione:{nome:'Saturazione',righe:[
  ['Senza ossigeno',['sok','Nei limiti da',95,88,97,-1],['slo','Bassa fino a',92,85,94,-1],['svl','Molto bassa, sotto',88,85,90,-1]],
  ['Con ossigeno',['cok','Nei limiti da',95,88,97,-1],['clo','Bassa fino a',92,85,94,-1],['cvl','Molto bassa, sotto',88,85,90,-1],['max','Limite alto, facoltativo',null,90,99,1]]]}};
export const campi=g=>GRUPPI[g].righe.flatMap(r=>r.slice(1));
export const generali=()=>Object.fromEntries(Object.keys(GRUPPI).map(g=>[g,{...Object.fromEntries(campi(g).map(c=>[c[0],c[2]])),medico:null}]));

// Restituisce il testo dell'errore, oppure '' se le soglie del gruppo sono accettabili.
export function controlla(g,n){
 for(const r of GRUPPI[g].righe)for(const [k,nome,,lo,hi] of r.slice(1)){if(k=='max'&&n[k]===null)continue;
  if(!Number.isInteger(n[k])||n[k]<lo||n[k]>hi)return`${r[0].replace(/, da$/,'')} – ${nome}: scrivi un numero da ${lo} a ${hi}.`}
 if(g=='pressione'){
  if(!(n.ma>n.ga&&n.ga>n.aa))return'Massima: “molto alta” deve essere sopra “da segnalare oggi”, che deve essere sopra “alta”.';
  if(!(n.mb>n.gb&&n.gb>n.ab))return'Minima: “molto alta” deve essere sopra “da segnalare oggi”, che deve essere sopra “alta”.';
  if(!(n.ba<n.pb))return'Massima: “bassa” deve essere sotto “un po’ bassa”.'}
 if(g=='battito'){if(!(n.ml<n.le))return'“Molto lento” deve essere sotto “lento”.';if(!(n.mv>n.ve))return'“Molto veloce” deve essere sopra “veloce”.'}
 if(g=='saturazione'){for(const [x,t] of[['s','Senza ossigeno'],['c','Con ossigeno']]){
   if(!(n[x+'lo']<n[x+'ok']))return t+': “bassa fino a” deve essere sotto “nei limiti da”.';
   if(n[x+'vl']>n[x+'lo']+1)return t+': “molto bassa, sotto” può essere al massimo '+(n[x+'lo']+1)+'.'}
  if(n.max!==null&&n.max<n.cok)return'Il limite alto non può essere sotto “nei limiti da” con ossigeno.'}
 return''}
// Vero se con le soglie nuove almeno un avviso scatta piu' tardi o non scatta piu'.
export const riduce=(g,old,n)=>campi(g).some(([k,,,,,v])=>old[k]!==n[k]&&(n[k]===null||old[k]!==null&&(n[k]-old[k])*v>0));
export const uguali=(g,a,b)=>campi(g).every(([k])=>a[k]===b[k])&&(a.medico?.specialita||'')==(b.medico?.specialita||'')&&(a.medico?.data||'')==(b.medico?.data||'');

// Legge il documento del database. Un gruppo mancante o non valido usa le soglie generali.
export function leggi(d){const S=generali(),errati=[];
 for(const g in GRUPPI){const x=d?.[g];if(!x)continue;const n={...S[g]};for(const [k] of campi(g))if(k in x)n[k]=x[k];
  const m=x.medico;n.medico=m&&typeof m.specialita=='string'&&m.specialita&&/^\d{4}-\d\d-\d\d$/.test(m.data)?{specialita:m.specialita,data:m.data}:null;
  if(controlla(g,n))errati.push(g);else S[g]=n}
 return{S,errati}}

export const livello=av=>av.reduce((x,c)=>Math.max(x,AVVISI[c][0]),0);
const sat=(a,n,x)=>a<n[x+'vl']?'smb':a<=n[x+'lo']?'sba':a<n[x+'ok']?'spb':null;
// Codici degli avvisi di una misura, dal piu' grave. Pressione alta e bassa sono valutate separatamente.
export function valuta(m,S){const r=[],p=S.pressione,b=S.battito,s=S.saturazione;
 if(m.k=='bp'){
  r.push(m.a>=p.ma||m.b>=p.mb?'pma':m.a>=p.ga||m.b>=p.gb?'pga':m.a>=p.aa||m.b>=p.ab?'pal':null);
  r.push(m.a<80?'pmb':m.a<p.ba?'pba':m.a<p.pb?'ppb':null);
  if(m.b<p.mn)r.push('pmn')
 }else if(m.o2=='con'){r.push(sat(m.a,s,'c'));if(s.max!==null&&m.a>s.max)r.push('smx')}
 else if(m.o2=='senza')r.push(sat(m.a,s,'s'));
 else{const c=sat(m.a,s,'c'),z=sat(m.a,s,'s'),l=x=>x?AVVISI[x][0]:0;r.push(l(c)>=l(z)?c:z)}
 if(m.pr)r.push(m.pr<b.ml?'bml':m.pr<b.le?'ble':m.pr>=b.mv?'bmv':m.pr>=b.ve?'bve':null);
 return r.filter(Boolean).sort((x,y)=>AVVISI[y][0]-AVVISI[x][0])}
// Esito da mostrare: quello salvato con la misura, oppure calcolato adesso per le misure vecchie.
export function esito(m,S){
 if(Array.isArray(m.av)&&Number.isInteger(m.lv)&&m.lv>=0&&m.lv<=4){const av=m.av.filter(c=>Object.hasOwn(AVVISI,c));return{lv:Math.max(m.lv,livello(av)),av,nota:m.gen?'valutata con le soglie generali':''}}
 const av=valuta(m,S);return{lv:livello(av),av,nota:'valutata con le soglie attuali'}}
