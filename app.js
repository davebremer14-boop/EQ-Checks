(function(){
'use strict';
const CFG=window.EQ_CONFIG, FORMS=window.EQ_FORMS;
const $=(s,e)=>(e||document).querySelector(s);
const view=$('#view'), titleEl=$('#title'), backBtn=$('#back');

// ---------- form definitions ----------
const CP_FORM={id:'CP',name:'Complaints',title:'Community Complaint',kind:'complaint',freqText:'As required (each complaint)'};
const ALL_FORMS=FORMS.concat([CP_FORM]);
const formById=id=>ALL_FORMS.find(f=>f.id===id);
const fcat=s=>{s=(s||'').toLowerCase();return s.includes('daily')?'Daily':s.includes('week')?'Weekly':(s.includes('month')||s.includes('montly'))?'Monthly':'On trigger';};

// ---------- tiny helpers ----------
function h(tag,attrs,...kids){const e=document.createElement(tag);for(const k in(attrs||{})){const v=attrs[k];if(k==='class')e.className=v;else if(k==='html')e.innerHTML=v;else if(k.startsWith('on'))e.addEventListener(k.slice(2),v);else if(v!==false&&v!=null)e.setAttribute(k,v===true?'':v);}
  kids.flat().forEach(c=>{if(c==null||c===false)return;e.append(c.nodeType?c:document.createTextNode(c));});return e;}
function toast(m,ms){const t=$('#toast');t.textContent=m;t.classList.add('show');clearTimeout(toast._t);toast._t=setTimeout(()=>t.classList.remove('show'),ms||2600);}
const pad=n=>String(n).padStart(2,'0');
const todayStr=()=>{const d=new Date();return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());};
const nowTime=()=>{const d=new Date();return pad(d.getHours())+':'+pad(d.getMinutes());};
const nowLocalDT=()=>todayStr()+'T'+nowTime();
const uid=()=>'r'+Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const fmtDate=s=>{if(!s)return'';const m=/^(\d{4})-(\d{2})-(\d{2})/.exec(s);return m?`${m[3]}/${m[2]}/${m[1]}`:s;};
const fmtDT=s=>{if(!s)return'';const [d,t]=s.split('T');return fmtDate(d)+(t?' '+t:'');};

// ---------- IndexedDB ----------
let _db;
function db(){return _db||(_db=new Promise((res,rej)=>{const q=indexedDB.open('eq-checks',1);q.onupgradeneeded=()=>q.result.createObjectStore('records',{keyPath:'id'});q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error);}));}
async function tx(mode,fn){const d=await db();return new Promise((res,rej)=>{const t=d.transaction('records',mode);const s=t.objectStore('records');const r=fn(s);t.oncomplete=()=>res(r&&r.result);t.onerror=()=>rej(t.error);});}
const putRec=r=>tx('readwrite',s=>s.put(r));
const getRec=id=>tx('readonly',s=>s.get(id));
const allRecs=async()=>(await tx('readonly',s=>s.getAll())||[]).sort((a,b)=>(b.updated||'').localeCompare(a.updated||''));
const delRec=id=>tx('readwrite',s=>s.delete(id));
const getPref=k=>localStorage.getItem('eq.'+k)||'';
const setPref=(k,v)=>localStorage.setItem('eq.'+k,v);

// ---------- photo + signature helpers ----------
function compressImage(file,max=1100,q=0.65){return new Promise((res,rej)=>{const fr=new FileReader();fr.onload=()=>{const im=new Image();im.onload=()=>{const sc=Math.min(1,max/Math.max(im.width,im.height));const c=document.createElement('canvas');c.width=Math.round(im.width*sc);c.height=Math.round(im.height*sc);c.getContext('2d').drawImage(im,0,0,c.width,c.height);res(c.toDataURL('image/jpeg',q));};im.onerror=rej;im.src=fr.result;};fr.onerror=rej;fr.readAsDataURL(file);});}
function sigPad(canvas,initial){const ratio=window.devicePixelRatio||1;let drawing=false,dirty=false,ctx;
  function size(){const w=canvas.clientWidth,hh=canvas.clientHeight;const keep=dirty||initial?canvas.toDataURL():null;canvas.width=w*ratio;canvas.height=hh*ratio;ctx=canvas.getContext('2d');ctx.scale(ratio,ratio);ctx.lineWidth=2.2;ctx.lineCap='round';ctx.strokeStyle='#111';if(keep){const im=new Image();im.onload=()=>ctx.drawImage(im,0,0,w,hh);im.src=keep;}}
  size();if(initial){const im=new Image();im.onload=()=>ctx.drawImage(im,0,0,canvas.clientWidth,canvas.clientHeight);im.src=initial;}
  const pos=e=>{const r=canvas.getBoundingClientRect();return{x:e.clientX-r.left,y:e.clientY-r.top};};
  canvas.addEventListener('pointerdown',e=>{drawing=true;dirty=true;canvas.setPointerCapture(e.pointerId);const p=pos(e);ctx.beginPath();ctx.moveTo(p.x,p.y);});
  canvas.addEventListener('pointermove',e=>{if(!drawing)return;const p=pos(e);ctx.lineTo(p.x,p.y);ctx.stroke();});
  ['pointerup','pointercancel'].forEach(ev=>canvas.addEventListener(ev,()=>{drawing=false;}));
  return{clear(){ctx.clearRect(0,0,canvas.width,canvas.height);dirty=false;initial=null;},data(){return(dirty||initial)?canvas.toDataURL('image/png'):'';}};}

// ---------- results / overall ----------
function visibleItems(form,filter){return form.items.filter(i=>filter==='All'||fcat(i.freq)===filter);}
function overall(form,rec){const its=visibleItems(form,rec.filter||'All');let fails=0,ans=0;its.forEach(i=>{const a=rec.answers[i.id];if(a&&a.r){ans++;if(a.r==='Fail')fails++;}});
  if(fails)return{label:'FAIL',fails,ans,total:its.length};if(ans<its.length)return{label:'INCOMPLETE',fails,ans,total:its.length};return{label:'PASS',fails,ans,total:its.length};}
function hoursToNotify(f){if(!f.received||!f.notified)return null;const h=(new Date(f.notified)-new Date(f.received))/36e5;return Math.round(h*10)/10;}
function complaintFlag(f){if(!f.received)return'';if(!f.notified)return'NOT NOTIFIED';const hrs=hoursToNotify(f);return hrs<=12?'OK':'LATE';}

// ---------- router ----------
const routes=[];
function route(re,fn){routes.push([re,fn]);}
function setHeader(t,back){titleEl.textContent=t;backBtn.hidden=!back;backBtn.onclick=()=>{location.hash=back===true?'#/':back;};}
async function render(){const hash=location.hash||'#/';window.scrollTo(0,0);for(const[re,fn]of routes){const m=re.exec(hash);if(m){view.innerHTML='';document.querySelectorAll('.bar').forEach(b=>b.remove());await fn(...m.slice(1));return;}}location.hash='#/';}
window.addEventListener('hashchange',render);

// ---------- home ----------
route(/^#\/$/,async()=>{
  setHeader('EQ Checks',false);
  const recs=await allRecs();const pending=recs.filter(r=>!r.isNew&&needsSync(r)).length;
  view.append(h('div',{class:'card'},h('b',null,CFG.PROJECT),h('div',{style:'font-size:13px;color:#555;margin-top:4px'},'Start a check sheet below. Everything saves on this device and syncs when online.')));
  view.append(h('h2',null,'New check'));
  ALL_FORMS.forEach(f=>{const n=f.kind==='complaint'?'Log a complaint - notify PTA within 12 hours':(f.items.length+' items - '+f.freqText);
    view.append(h('button',{class:'formcard',onclick:()=>location.hash='#/new/'+f.id},h('b',null,f.name),h('small',null,n)));});
  view.append(h('h2',null,'Records ('+recs.length+')'));
  const sync=h('div',{class:'card'},h('div',{id:'syncmsg',style:'font-size:14px;margin-bottom:8px'},syncText(pending)),h('div',{class:'rowbtns'},h('button',{class:'btn sm',onclick:()=>syncAll(true)},'Sync now'),h('button',{class:'btn sm sec2',onclick:()=>location.hash='#/records'},'All records')));
  view.append(sync);
  recs.slice(0,5).forEach(r=>view.append(recCard(r)));
});
function syncText(p){if(!anySync())return'Google Sheet sync not configured (offline-only). See README.';return p?p+' record(s) waiting to sync.':'All records synced.';}

// ---------- records list ----------
route(/^#\/records$/,async()=>{
  setHeader('Records','#/');
  const recs=await allRecs();
  if(!recs.length)view.append(h('div',{class:'empty'},'No records yet.'));
  recs.forEach(r=>view.append(recCard(r)));
});
function recCard(r){
  const f=formById(r.formId);let badge,sub;
  if(r.formId==='CP'){const fl=complaintFlag(r.fields||{});badge=h('span',{class:'badge '+(fl==='OK'?'b-ok':'b-late')},fl||'-');sub=(r.fields.complaintNo||'')+' - '+(r.fields.nature||'');}
  else{const o=overall(f,r);badge=h('span',{class:'badge b-'+o.label},o.label+(o.fails?' ('+o.fails+')':''));sub=(r.data.area||'')+(r.data.inspector?' - '+r.data.inspector:'');}
  const when=r.formId==='CP'?fmtDT(r.fields.received):fmtDate(r.data.date)+' '+(r.data.time||'');
  return h('div',{class:'card'},h('div',{class:'rec'},h('div',{class:'info'},h('b',null,f.name),h('small',null,when),h('small',null,sub),
    h('div',{style:'margin-top:4px'},badge,h('span',{class:'badge '+(isSynced(r)?'b-sync':'b-pend')},isSynced(r)?'Synced':'Not synced'))),
    ),
    h('div',{class:'rowbtns'},
      h('button',{class:'btn sm',onclick:()=>location.hash='#/edit/'+r.id},'Open'),
      h('button',{class:'btn sm sec2',onclick:()=>exportPdf(r.id,false)},'PDF'),
      navigator.canShare?h('button',{class:'btn sm sec2',onclick:()=>exportPdf(r.id,true)},'Share'):null,
      h('button',{class:'btn sm red',onclick:async()=>{if(confirm('Delete this record from this device? (Rows already in the Google Sheet are not removed.)')){await delRec(r.id);render();}}},'Delete')));
}

// ---------- new / edit ----------
route(/^#\/new\/(\w+)$/,async id=>{const f=formById(id);const rec=f.kind==='complaint'?newComplaint():newCheck(f);await editor(rec);});
route(/^#\/edit\/(\w+)$/,async id=>{const rec=await getRec(id);if(!rec){location.hash='#/';return;}await editor(rec);});

function newCheck(f){return{id:uid(),formId:f.id,created:new Date().toISOString(),filter:'All',data:{date:todayStr(),time:nowTime(),inspector:getPref('inspector'),area:getPref('area'),weather:'',works:''},answers:{},signature:'',reviewedBy:'',synced:false,isNew:true};}
async function newComplaint(){const n=(await allRecs()).filter(r=>r.formId==='CP').length+1;return{id:uid(),formId:'CP',created:new Date().toISOString(),data:{},fields:{complaintNo:'CMP-'+String(n).padStart(3,'0'),received:nowLocalDT(),receivedBy:getPref('inspector'),location:getPref('area'),status:'Open'},photos:[],synced:false,isNew:true};}

async function editor(rec){rec=await rec;const f=formById(rec.formId);
  setHeader(f.name,'#/');
  if(f.kind==='complaint')return complaintEditor(rec,f);
  return checkEditor(rec,f);}

function checkEditor(rec,f){
  const sigHolder={};
  const save=async(complete)=>{
    rec.signature=sigHolder.pad?sigHolder.pad.data():rec.signature;
    const o=overall(f,rec);
    if(complete){
      const errs=[];if(!rec.data.inspector)errs.push('Inspector name is required');
      if(o.ans<o.total)errs.push((o.total-o.ans)+' item(s) not answered');
      const nc=visibleItems(f,rec.filter).filter(i=>{const a=rec.answers[i.id];return a&&a.r==='Fail'&&!(a.c||'').trim();}).length;
      if(nc)errs.push(nc+' failed item(s) need a comment');
      if(errs.length){toast(errs.join(' | '));markMissing();return;}
    }
    rec.updated=new Date().toISOString();rec.synced=false;rec.pdfSynced=false;delete rec.isNew;
    setPref('inspector',rec.data.inspector||'');setPref('area',rec.data.area||'');
    await putRec(rec);toast(complete?'Saved - '+o.label:'Draft saved');
    location.hash='#/';setTimeout(()=>syncAll(false),300);
  };
  let overallEl,itemsEl;
  function markMissing(){document.querySelectorAll('.item').forEach(n=>n.classList.remove('missing'));}
  const inp=(label,key,type,opts)=>{const w=h('div',null,h('label',null,label));let c;
    if(opts){c=h('select',null,h('option',{value:''},'Select...'),opts.map(o=>h('option',{value:o},o)));}
    else c=h(type==='textarea'?'textarea':'input',{type:type==='textarea'?null:type});
    c.value=rec.data[key]||'';c.addEventListener('input',()=>{rec.data[key]=c.value;});w.append(c);return w;};
  view.append(h('div',{class:'card'},h('b',{style:'color:#1F3864'},f.title||f.name),h('div',{style:'font-size:13px;color:#555;margin-top:3px'},'Frequency: '+f.freqText),
    h('div',{class:'grid'},inp('Date','date','date'),inp('Time','time','time')),
    inp('Inspector','inspector','text'),inp('Work area / location','area','text'),inp('Weather','weather','text'),inp('Works active today?','works',null,['Yes','No'])));
  if(f.note)view.append(h('div',{class:'note'},h('b',null,'Note: '),f.note));
  // frequency filter
  const cats=['All','Daily','Weekly','Monthly','On trigger'].filter(c=>c==='All'||f.items.some(i=>fcat(i.freq)===c));
  const chips=h('div',{class:'chips'});
  const drawChips=()=>{chips.innerHTML='';cats.forEach(c=>chips.append(h('button',{class:'chip'+(rec.filter===c?' sel':''),onclick:()=>{rec.filter=c;drawChips();drawItems();}},c)));};
  view.append(h('label',null,'Show items'),chips);
  itemsEl=h('div');view.append(itemsEl);
  overallEl=h('div',{class:'overall'});view.append(overallEl);
  function refreshOverall(){const o=overall(f,rec);overallEl.className='overall '+o.label;overallEl.textContent='Overall: '+o.label+' ('+o.ans+'/'+o.total+' answered'+(o.fails?', '+o.fails+' failed':'')+')';}
  function drawItems(){itemsEl.innerHTML='';let last=null;
    visibleItems(f,rec.filter).forEach(it=>{
      if(it.section!==last){itemsEl.append(h('div',{class:'sec'},it.section));last=it.section;}
      const a=rec.answers[it.id]||(rec.answers[it.id]={r:'',c:'',photos:[]});
      const card=h('div',{class:'item'+(a.r==='Fail'?' fail':'')});
      const seg=h('div',{class:'seg'});
      ['Pass','Fail','N/A'].forEach(v=>seg.append(h('button',{'data-v':v,class:a.r===v?'sel':'',onclick:()=>{a.r=a.r===v?'':v;draw();refreshOverall();}},v)));
      const act=h('div',{class:'action'},h('b',null,'If Fail: '),it.fail);
      const cm=h('div',{class:'cmt'+(a.r==='Fail'&&!(a.c||'').trim()?' need':'')});
      const ta=h('textarea',{placeholder:a.r==='Fail'?'Comment required for a fail...':'Comment (optional)'});ta.value=a.c||'';
      ta.addEventListener('input',()=>{a.c=ta.value;cm.classList.toggle('need',a.r==='Fail'&&!ta.value.trim());});cm.append(ta);
      const ph=h('div',{class:'photos'});
      const file=h('input',{type:'file',accept:'image/*',capture:'environment',hidden:true,multiple:true});
      file.addEventListener('change',async()=>{for(const fl of file.files){try{a.photos.push(await compressImage(fl));}catch(e){toast('Photo failed');}}drawPh();});
      function drawPh(){ph.innerHTML='';ph.append(h('button',{class:'btn sm sec2',onclick:()=>file.click()},'Photo'+(a.photos.length?' ('+a.photos.length+')':'')));
        a.photos.forEach((p,i)=>{const im=h('img',{src:p});im.onclick=()=>{if(confirm('Remove this photo?')){a.photos.splice(i,1);drawPh();}};ph.append(im);});}
      drawPh();
      function draw(){card.className='item'+(a.r==='Fail'?' fail':'');seg.querySelectorAll('button').forEach(b=>b.classList.toggle('sel',b.dataset.v===a.r));
        act.style.display=a.r==='Fail'?'block':'none';cm.classList.toggle('need',a.r==='Fail'&&!(a.c||'').trim());ta.placeholder=a.r==='Fail'?'Comment required for a fail...':'Comment (optional)';}
      card.append(h('div',{class:'meta'},h('span',{class:'tag'},it.id),h('span',{class:'tag'},fcat(it.freq)+(it.freq&&it.freq!==fcat(it.freq)?' - '+it.freq:''))),h('div',{class:'q'},it.text),seg,act,cm,ph,file);
      act.style.display=a.r==='Fail'?'block':'none';
      itemsEl.append(card);});
    refreshOverall();}
  drawChips();drawItems();
  // sign-off
  view.append(h('h2',null,'Sign-off'));
  const c=h('canvas',{class:'sig'});const so=h('div',{class:'card'},h('label',null,'Inspector signature'),c,h('div',{class:'rowbtns'},h('button',{class:'btn sm sec2',onclick:()=>sigHolder.pad.clear()},'Clear signature')));
  const rv=h('input',{type:'text',placeholder:'Reviewed by (Environmental Rep) - optional'});rv.value=rec.reviewedBy||'';rv.addEventListener('input',()=>rec.reviewedBy=rv.value);
  so.append(h('label',null,'Reviewed by'),rv);view.append(so);
  setTimeout(()=>{sigHolder.pad=sigPad(c,rec.signature);},0);
  view.append(h('div',{class:'bar'},h('button',{class:'btn sec2',onclick:()=>save(false)},'Save draft'),h('button',{class:'btn',onclick:()=>save(true)},'Save & complete')));
}

function complaintEditor(rec,f){
  const F=rec.fields;
  const fld=(label,key,type,opts)=>{const w=h('div',null,h('label',null,label));let c;
    if(opts)c=h('select',null,opts.map(o=>h('option',{value:o},o)));else c=h(type==='textarea'?'textarea':'input',{type:type==='textarea'?null:type});
    c.value=F[key]||'';c.addEventListener('input',()=>{F[key]=c.value;calc();});w.append(c);return w;};
  const flag=h('div',{class:'overall'});
  function calc(){const fl=complaintFlag(F);const hrs=hoursToNotify(F);flag.className='overall '+(fl==='OK'?'PASS':fl==='LATE'?'FAIL':'INCOMPLETE');
    flag.textContent=!F.received?'Enter date/time received':fl==='NOT NOTIFIED'?'Not yet notified to PTA PM - due within 12 h of receipt':'Notified after '+hrs+' h - '+fl+' (limit 12 h)';}
  view.append(h('div',{class:'card'},h('b',{style:'color:#1F3864'},'Community complaint'),h('div',{style:'font-size:13px;color:#555;margin:3px 0 6px'},'Notify the PTA Project Manager as soon as practicable, within 12 hours of receipt. Investigate, mitigate and close out.'),
    fld('Complaint no.','complaintNo','text'),fld('Date/time received','received','datetime-local'),fld('Received by','receivedBy','text'),fld('Complainant name','complainant','text'),fld('Contact details','contact','text'),fld('Location / work area','location','text'),
    fld('Nature of complaint (noise, dust, access, etc.)','nature','textarea'),fld('Date/time notified to PTA Project Manager','notified','datetime-local'),flag,
    fld('Investigation / findings','findings','textarea'),fld('Mitigation / action taken','mitigation','textarea'),fld('Date closed','closed','date'),fld('Status','status',null,['Open','Under investigation','Closed'])));
  calc();
  const ph=h('div',{class:'photos'});const file=h('input',{type:'file',accept:'image/*',capture:'environment',hidden:true,multiple:true});
  file.addEventListener('change',async()=>{for(const fl of file.files){try{rec.photos.push(await compressImage(fl));}catch(e){}}drawPh();});
  function drawPh(){ph.innerHTML='';ph.append(h('button',{class:'btn sm sec2',onclick:()=>file.click()},'Photo'+(rec.photos.length?' ('+rec.photos.length+')':'')));rec.photos.forEach((p,i)=>{const im=h('img',{src:p});im.onclick=()=>{if(confirm('Remove this photo?')){rec.photos.splice(i,1);drawPh();}};ph.append(im);});}
  drawPh();view.append(h('div',{class:'card'},ph,file));
  view.append(h('div',{class:'bar'},h('button',{class:'btn',onclick:async()=>{
    if(!F.received){toast('Date/time received is required');return;}
    rec.updated=new Date().toISOString();rec.synced=false;rec.pdfSynced=false;delete rec.isNew;setPref('inspector',F.receivedBy||getPref('inspector'));
    await putRec(rec);toast('Complaint saved');location.hash='#/';setTimeout(()=>syncAll(false),300);}},'Save complaint')));
}

// ---------- PDF ----------
function pdfFileName(r){const f=formById(r.formId);const d=r.formId==='CP'?(r.fields.received||'').slice(0,10):r.data.date;const who=(r.formId==='CP'?r.fields.complaintNo:r.data.inspector)||'';return ('MC0507_'+f.id+'_'+d+'_'+who).replace(/[^A-Za-z0-9._-]+/g,'_')+'.pdf';}
function buildPdf(r){
  const {jsPDF}=window.jspdf;const doc=new jsPDF({unit:'mm',format:'a4'});const f=formById(r.formId);
  const W=210,M=14,CW=W-2*M;let y=0;
  const navy=[31,56,100];
  function header(){doc.setFillColor(...navy);doc.rect(0,0,W,20,'F');doc.setTextColor(255);doc.setFont('helvetica','bold');doc.setFontSize(13);doc.text(f.sheetTitle||('Community Complaint'),M,9);doc.setFont('helvetica','normal');doc.setFontSize(8.5);doc.text(CFG.PROJECT,M,15);doc.setTextColor(0);y=27;}
  function need(h2){if(y+h2>285){doc.addPage();header();}}
  function lines(t,w,size){doc.setFontSize(size);return doc.splitTextToSize(String(t||''),w);}
  function kv(k,v){need(7);doc.setFont('helvetica','bold');doc.setFontSize(9.5);doc.text(k,M,y);doc.setFont('helvetica','normal');const ls=lines(v,CW-48,9.5);doc.text(ls.length?ls:['-'],M+48,y);y+=Math.max(1,ls.length)*4.6+1.2;}
  header();
  if(r.formId==='CP'){
    const F=r.fields;const fl=complaintFlag(F);const hrs=hoursToNotify(F);
    kv('Complaint no.',F.complaintNo);kv('Date/time received',fmtDT(F.received));kv('Received by',F.receivedBy);kv('Complainant',F.complainant);kv('Contact',F.contact);kv('Location / work area',F.location);kv('Nature of complaint',F.nature);
    kv('Notified to PTA PM',fmtDT(F.notified));kv('Hours to notify',hrs==null?'-':hrs+' h');kv('12-hour check',fl||'-');kv('Investigation / findings',F.findings);kv('Mitigation / action',F.mitigation);kv('Date closed',fmtDate(F.closed));kv('Status',F.status);
    if(r.photos&&r.photos.length){y+=3;photosBlock(r.photos);}
  }else{
    const o=overall(f,r);const D=r.data;
    kv('Date',fmtDate(D.date));kv('Time',D.time);kv('Inspector',D.inspector);kv('Work area / location',D.area);kv('Weather',D.weather);kv('Works active today',D.works);
    if(r.filter&&r.filter!=='All')kv('Items shown',r.filter);
    need(12);y+=2;doc.setFont('helvetica','bold');doc.setFontSize(11);const col=o.label==='PASS'?[46,125,50]:o.label==='FAIL'?[198,40,40]:[138,109,0];doc.setTextColor(...col);
    doc.text('Overall result: '+o.label+'  ('+o.ans+'/'+o.total+' answered'+(o.fails?', '+o.fails+' failed':'')+')',M,y);doc.setTextColor(0);y+=7;
    // table header
    const cw=[16,CW-16-18-0,18];const colX=[M,M+16,M+CW-18];
    function th(){doc.setFillColor(217,225,242);doc.rect(M,y-4,CW,6,'F');doc.setFont('helvetica','bold');doc.setFontSize(8.5);doc.text('ID',colX[0]+1,y);doc.text('Check item / comment',colX[1]+1,y);doc.text('Result',colX[2]+1,y);y+=5;}
    th();let last=null;const photoList=[];
    visibleItems(f,r.filter||'All').forEach(it=>{
      const a=r.answers[it.id]||{r:'',c:'',photos:[]};
      const q=lines(it.text,cw[1]-2,8.8);const c=a.c?lines('Comment: '+a.c,cw[1]-2,8.3):[];
      const act=(a.r==='Fail')?lines('Action: '+it.fail,cw[1]-2,8.3):[];
      const hh=q.length*4+c.length*3.7+act.length*3.7+3;
      if(it.section!==last){need(14+hh);doc.setFont('helvetica','bold');doc.setFontSize(9);doc.setTextColor(...navy);doc.text(it.section,M,y+1);doc.setTextColor(0);y+=5;last=it.section;}
      if(y+hh>285){doc.addPage();header();th();}
      doc.setDrawColor(210);doc.line(M,y-3,M+CW,y-3);
      doc.setFont('helvetica','bold');doc.setFontSize(8.3);doc.text(it.id,colX[0]+1,y);
      doc.setFont('helvetica','normal');doc.setFontSize(8.8);doc.text(q,colX[1]+1,y);
      const rc=a.r==='Pass'?[46,125,50]:a.r==='Fail'?[198,40,40]:a.r==='N/A'?[117,117,117]:[150,150,150];
      doc.setFont('helvetica','bold');doc.setTextColor(...rc);doc.text(a.r||'(blank)',colX[2]+1,y);doc.setTextColor(0);
      let yy=y+q.length*4;
      if(c.length){doc.setFont('helvetica','italic');doc.setFontSize(8.3);doc.text(c,colX[1]+1,yy);yy+=c.length*3.7;}
      if(act.length){doc.setFont('helvetica','normal');doc.setTextColor(198,40,40);doc.setFontSize(8.3);doc.text(act,colX[1]+1,yy);doc.setTextColor(0);yy+=act.length*3.7;}
      if(a.photos&&a.photos.length){a.photos.forEach((p,i)=>photoList.push({p,cap:it.id+' - '+(i+1)}));}
      y=yy+3;});
    need(30);y+=3;doc.setFont('helvetica','bold');doc.setFontSize(10);doc.text('Sign-off',M,y);y+=5;
    kv('Inspector',D.inspector);kv('Reviewed by',r.reviewedBy);
    if(r.signature){need(26);try{doc.addImage(r.signature,'PNG',M+48,y-2,50,20);}catch(e){}y+=22;}
    if(photoList.length)photosBlock(photoList.map(x=>x.p),photoList.map(x=>x.cap));
  }
  function photosBlock(ps,caps){doc.addPage();header();doc.setFont('helvetica','bold');doc.setFontSize(11);doc.text('Photos',M,y);y+=6;
    const w=(CW-6)/2,hgt=w*0.75;let col=0;ps.forEach((p,i)=>{if(y+hgt+8>285){doc.addPage();header();col=0;}
      const x=M+col*(w+6);try{doc.addImage(p,'JPEG',x,y,w,hgt);}catch(e){}doc.setFont('helvetica','normal');doc.setFontSize(8);doc.text(caps?caps[i]:'Photo '+(i+1),x,y+hgt+4);
      if(col===1){y+=hgt+9;col=0;}else col=1;});}
  const n=doc.getNumberOfPages();for(let i=1;i<=n;i++){doc.setPage(i);doc.setFont('helvetica','normal');doc.setFontSize(8);doc.setTextColor(120);doc.text('Page '+i+' of '+n+'  |  Generated '+fmtDT(nowLocalDT())+'  |  Record '+r.id,M,292);doc.setTextColor(0);}
  return doc;
}
async function exportPdf(id,share){
  const r=await getRec(id);if(!r)return;const doc=buildPdf(r);const name=pdfFileName(r);
  if(share&&navigator.canShare){const blob=doc.output('blob');const file=new File([blob],name,{type:'application/pdf'});
    if(navigator.canShare({files:[file]})){try{await navigator.share({files:[file],title:name});return;}catch(e){if(e.name==='AbortError')return;}}}
  doc.save(name);toast('PDF saved');
}

// ---------- sync to Google Sheet (Apps Script) ----------
let syncing=false;
function slim(r){const c=JSON.parse(JSON.stringify(r));delete c.signature;delete c.isNew;
  if(c.answers){for(const k in c.answers){c.answers[k].photoCount=(c.answers[k].photos||[]).length;delete c.answers[k].photos;}}
  if(c.photos){c.photoCount=c.photos.length;delete c.photos;}
  const f=formById(r.formId);
  if(r.formId!=='CP'){c.formName=f.name;c.sheetTitle=f.sheetTitle;c.overall=overall(f,r);c.itemDefs=visibleItems(f,r.filter||'All').map(i=>({id:i.id,section:i.section,text:i.text,freq:i.freq}));c.hasSignature=!!r.signature;}
  else{c.formName=f.name;c.hours=hoursToNotify(r.fields);c.flag=complaintFlag(r.fields);}
  c.pdfName=pdfFileName(r);return c;}
function anySync(){return!!(CFG.SCRIPT_URL||CFG.PDF_SCRIPT_URL);}
function needsSync(r){return!!((CFG.SCRIPT_URL&&!r.synced)||(CFG.PDF_SCRIPT_URL&&!r.pdfSynced));}
function isSynced(r){return anySync()&&!needsSync(r);}
async function postJson(url,body){
  const res=await fetch(url,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify(body)});
  const j=await res.json();if(!j.ok)throw new Error(j.error||'rejected');return j;}
async function syncAll(manual){
  if(syncing)return;if(!anySync()){if(manual)toast('Sync not configured - see README');return;}
  if(!navigator.onLine){if(manual)toast('Offline - will sync when back online');return;}
  const recs=(await allRecs()).filter(r=>!r.isNew&&needsSync(r));if(!recs.length){if(manual)toast('Nothing to sync');return;}
  syncing=true;let ok=0,fail=0,lastErr='';
  for(const r of recs){try{
      if(CFG.SCRIPT_URL&&!r.synced){
        const body={token:CFG.TOKEN,record:slim(r)};
        if(CFG.UPLOAD_PDF_TO_DRIVE&&!CFG.PDF_SCRIPT_URL){body.pdf=buildPdf(r).output('datauristring').split(',')[1];}
        await postJson(CFG.SCRIPT_URL,body);
        r.synced=true;r.syncedAt=new Date().toISOString();await putRec(r);}
      if(CFG.PDF_SCRIPT_URL&&!r.pdfSynced){
        await postJson(CFG.PDF_SCRIPT_URL,{token:CFG.PDF_TOKEN,name:pdfFileName(r),form:formById(r.formId).name,pdf:buildPdf(r).output('datauristring').split(',')[1]});
        r.pdfSynced=true;r.pdfSyncedAt=new Date().toISOString();await putRec(r);}
      ok++;
    }catch(e){fail++;lastErr=String(e&&e.message||e);console.warn('sync failed',e);}}
  syncing=false;
  if(ok||fail)toast(ok+' synced'+(fail?', '+fail+' failed (will retry): '+lastErr.slice(0,160):''),fail?8000:0);
  if(/^#\/?$/.test(location.hash)||location.hash==='#/records')render();
}
window.addEventListener('online',()=>{updNet();syncAll(false);});window.addEventListener('offline',updNet);
function updNet(){$('#netdot').classList.toggle('on',navigator.onLine);}
updNet();

// ---------- splash ----------
(function(){const sp=$('#splash');if(!sp)return;const close=()=>{sp.classList.add('hide');setTimeout(()=>sp.remove(),600);sessionStorage.setItem('eq.splash','1');};
  if(sessionStorage.getItem('eq.splash')){sp.remove();return;}sp.addEventListener('click',close);setTimeout(close,2800);})();

// ---------- boot ----------
if('serviceWorker'in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}));
render().then(()=>syncAll(false));
window.__eq={buildPdf,overall,fcat,slim};
})();
