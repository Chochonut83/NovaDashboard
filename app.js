
/* Nova Peptide Research Dashboard — v5 (Firebase) */
'use strict';
const KIT=10;
const APP_SCHEMA=3;
const CAPS={red:'#c8202a',purple:'#7a3fc4',silver:'#a9b0b8',gold:'#d49a1c',teal:'#16968a',yellow:'#e6c619',blue:'#3a8fd6',green:'#2e9d3c',pink:'#d6458a',orange:'#e26a12',amber:'#c97b17'};
const S={photos:{},products:[],purchases:[],sales:[],adjustments:[],loans:[],counts:[],moves:[],locations:[],customers:[],webOrders:[],fx:null,tab:'purchases',salesQ:'',invQ:'',invF:'all',cntQ:'',invLoc:(()=>{try{return localStorage.getItem('nova-inv-loc')||'all'}catch(_){return 'all'}})(),cntLoc:(()=>{try{return localStorage.getItem('nova-cnt-loc')||'home'}catch(_){return 'home'}})(),rep:{g:(()=>{try{return localStorage.getItem('nova-rep-g')||'month'}catch(_){return 'month'}})(),sel:null},saveErr:false,cleared:false,schema:APP_SCHEMA};
const TABS=['purchases','sales','unpaid','inventory','tristan','count','financials'];
const PARTNER='Tristan',LABEL_RATE=1.25;

/* ---------- helpers ---------- */
const $=(s,r=document)=>r.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=v=>{const n=parseFloat(v);return Number.isFinite(n)?n:0};
const r2=n=>Math.round((n+Number.EPSILON)*100)/100;
const fmt2=n=>Math.abs(n||0).toLocaleString('en-CA',{minimumFractionDigits:2,maximumFractionDigits:2});
const money=n=>(r2(n)<0?'−':'')+'$'+fmt2(n);
const cad=n=>(r2(n)<0?'−':'')+'CA$'+fmt2(n);
const cadS=n=>{const a=Math.abs(r2(n));return a>=1000?(r2(n)<0?'−':'')+'CA$'+Math.round(a).toLocaleString('en-CA'):cad(n)};
const usd=n=>'US$'+fmt2(n);
const cur=(n,c)=>c==='USD'?usd(n):cad(n);
const pct=n=>Number.isFinite(n)?(Math.round(n*10)/10).toLocaleString('en-CA')+'%':'—';
const sum=(a,f)=>a.reduce((t,x)=>t+num(f(x)),0);
const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const fmtDate=s=>{if(!s)return'';const [y,m,d]=String(s).split('-').map(Number);if(!y)return s;return new Date(y,(m||1)-1,d||1).toLocaleDateString('en-CA',{month:'short',day:'numeric',year:'numeric'})};
const fmtMonth=s=>{const [y,m]=s.split('-').map(Number);return new Date(y,m-1,1).toLocaleDateString('en-CA',{month:'short',year:'2-digit'})};
const byDateDesc=(a,b)=>String(b.date||'').localeCompare(String(a.date||''))||num(b.createdAt)-num(a.createdAt);
const slug=s=>String(s).toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,40)||'item';
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
const initials=s=>String(s).trim().split(/\s+/).slice(0,2).map(w=>w[0]||'').join('').toUpperCase()||'?';
const prod=id=>S.products.find(p=>p.id===id);
/* v5.4: a built-in photo is found by item id, or else by name + strength (NOVA_PHOTO_NAMES in photos.js) for items added with "+ Item". */
const photoKey=p=>(String(p.name||'')+(p.strength||'')).toLowerCase().replace(/[^a-z0-9]/g,'').replace(/(mg|ml)$/,'');
const builtinPhoto=p=>{if(!p)return null;const B=window.NOVA_PHOTOS||{};return B[p.id]||B[(window.NOVA_PHOTO_NAMES||{})[photoKey(p)]]||null};
/* v5.10 (Conan, 2026-12-21): 1ML 30GA Syringes show the 0.5ML 31GA Syringes' photo until they get one of their own.
   The 0.5ML item is the one the price list links to (onlineLink), else the item whose name starts "0.5ML 31GA". Nothing is written. */
const lettersOf=x=>String(x||'').toLowerCase().replace(/[^a-z0-9]/g,'');
const photoBorrow=p=>{if(!/^1ml30ga/.test(lettersOf(p.name)))return null;
  let src=null;try{src=prod(onlineLink('05ml31gasyringes100'))}catch(e){}
  if(!src)src=S.products.find(q=>/^05ml31ga/.test(lettersOf(q.name)));
  return src&&src.id!==p.id?(S.photos[src.id]||builtinPhoto(src)):null};
const photoOf=p=>p?(S.photos[p.id]||builtinPhoto(p)||photoBorrow(p)):null;
const label=p=>p?(p.name+(p.strength?' '+p.strength:'')):'Unknown item';
/* Purchase discount % and credits (v4.4). Stored line costs stay as entered; the reduction is applied when reading.
   Purchases saved before v4.4 have neither field, so they read as 0 and nothing about them changes. */
const pItems=p=>num(p.itemsCAD)||sum(p.items||[],i=>i.lineCAD);
const pDiscPct=p=>Math.min(100,Math.max(0,num(p.discountPct)));
const pDisc=p=>pItems(p)*pDiscPct(p)/100;
const pCredits=p=>Array.isArray(p.credits)?p.credits:[];
const pCred=p=>sum(pCredits(p),c=>c.cad);
/* v5.5: purchase tax % (e.g. HST). Charged on the items after the discount, plus shipping. Credits come off after tax.
   The discount never touches shipping. Purchases saved before v5.5 have no taxPct, so they read as 0 and nothing about them changes. */
const pTaxPct=p=>Math.min(100,Math.max(0,num(p.taxPct)));
const pTax=p=>pTaxPct(p)?(pItems(p)-pDisc(p)+num(p.shippingCAD))*pTaxPct(p)/100:0;
const pNet=p=>num(p.totalCAD)-pDisc(p)-pCred(p)+pTax(p);
const lineLanded=(i,p)=>{const it=pItems(p),tx=pTaxPct(p)/100;return (num(i.landedCAD)-num(i.lineCAD)*pDiscPct(p)/100)*(1+tx)-(it?pCred(p)*num(i.lineCAD)/it:0)};
const lineName=i=>(!i.name||i.name==='Unknown item')&&prod(i.productId)?label(prod(i.productId)):(i.name||'Unknown item');
/* v4.5: received / paid per purchase line, and lines bought for Tristan.
   Lines saved before v4.5 have none of these fields: they read as fully received, paid, and Conan's own. Nothing is written. */
const isTri=i=>i&&i.for==='tristan';
const lineUnits=i=>num(i.units);
const recvU=i=>i.recvUnits===undefined||i.recvUnits===null?lineUnits(i):Math.min(lineUnits(i),Math.max(0,num(i.recvUnits)));
const linePaid=i=>i.paid===undefined?true:!!i.paid;
const lineDone=i=>recvU(i)>=lineUnits(i);
const pTriLines=p=>(p.items||[]).filter(isTri);
const pHasTri=p=>pTriLines(p).length>0;
const pAllIn=p=>(p.items||[]).every(lineDone);
/* Tristan's share of an order: his items at full price (no discount or credit) + shipping by his share of the items,
   + (v5.5) the order's tax % on those two. Labelling isn't taxed. */
function triInfo(p){
  const lines=pTriLines(p);if(!lines.length)return null;
  const all=pItems(p),items=sum(lines,i=>i.lineCAD),share=all?items/all:0,ship=num(p.shippingCAD)*share,taxPct=pTaxPct(p),tax=taxPct?(items+ship)*taxPct/100:0;
  const t=p.tri||{},hand=Array.isArray(t.handed)?t.handed:[];
  const labelled=sum(hand,h=>h.labelled),labelFee=sum(hand,h=>num(h.labelled)*num(h.rate??LABEL_RATE));
  const units=sum(lines,lineUnits),recv=sum(lines,recvU),handedUnits=sum(hand,h=>sum(Object.values(h.units||{}),v=>v));
  /* v5.6: he's charged per hand-over: the vials handed over that time × his cost each, their share of shipping and tax
     (by value) and that hand-over's labelling. Each hand-over has its own paid flag. A hand-over without `paid` reads as the
     order-level tri.paid (an order marked paid before v5.6 was paid in full, so later hand-overs on it are paid too). Nothing stored changes. */
  const cost={},cnt={};lines.forEach(i=>{cost[i.productId]=(cost[i.productId]||0)+num(i.lineCAD);cnt[i.productId]=(cnt[i.productId]||0)+lineUnits(i)});
  const each=pid=>cnt[pid]?cost[pid]/cnt[pid]:0,prepaid=!!t.paid;
  const hands=hand.map((h,hi)=>{const it=sum(Object.entries(h.units||{}),([pid,q])=>each(pid)*num(q)),sh=items?ship*it/items:0,tx=items?tax*it/items:0,fee=num(h.labelled)*num(h.rate??LABEL_RATE);
    const paid=h.paid===undefined||h.paid===null?prepaid:!!h.paid;
    return{hi,h,units:sum(Object.values(h.units||{}),v=>num(v)),items:it,ship:sh,tax:tx,fee,amount:it+sh+tx+fee,paid,paidDate:paid?(h.paidDate||t.paidDate||h.date||null):null}});
  const charged=sum(hands,x=>x.amount),paidAmt=sum(hands.filter(x=>x.paid),x=>x.amount),owed=charged-paidAmt;
  const left=prepaid?0:Math.max(0,items+ship+tax-sum(hands,x=>x.items+x.ship+x.tax));
  const allHanded=units>0&&handedUnits>=units,paid=prepaid||(allHanded&&hands.every(x=>x.paid));
  return{lines,items,share,ship,taxPct,tax,labelled,labelFee,total:items+ship+tax+labelFee,units,recv,handedUnits,hand,hands,each,charged,paidAmt,owed,left,prepaid,allHanded,
    paid,paidDate:paid?(t.paidDate||hands.reduce((d,x)=>x.paidDate&&x.paidDate>d?x.paidDate:d,'')||null):null,waiting:Math.max(0,recv-handedUnits)};
}
/* Tristan's received vials still on the shelf (not handed over yet), per product */
function triWaitingBy(){const m={};S.purchases.forEach(p=>{if(!pHasTri(p))return;const got={},gave={};
  pTriLines(p).forEach(i=>got[i.productId]=(got[i.productId]||0)+recvU(i));
  ((p.tri&&p.tri.handed)||[]).forEach(h=>Object.entries(h.units||{}).forEach(([k,v])=>gave[k]=(gave[k]||0)+num(v)));
  Object.keys(got).forEach(k=>{const w=got[k]-(gave[k]||0);if(w>0)m[k]=(m[k]||0)+w})});return m}
const pTriCost=p=>{const t=triInfo(p);return t?t.items+t.ship+t.tax:0};
const pTriTax=p=>{const t=triInfo(p);return t?t.tax:0};
/* Conan's own cost of an order: everything, less Tristan's items, his shipping share and (v5.5) his tax. Discounts and credits stay with Conan. */
const pNetC=p=>pNet(p)-pTriCost(p);
const pTaxC=p=>pTax(p)-pTriTax(p);
const lineLandedC=(i,p)=>{if(!pHasTri(p))return lineLanded(i,p);const own=pItems(p)-sum(pTriLines(p),x=>x.lineCAD),tc=pTaxPct(p)?pTaxC(p):0;return num(i.landedCAD)-(own?(pDisc(p)+pCred(p)-tc)*num(i.lineCAD)/own:0)};
/* Lending between Conan and Tristan: dir 'out' = Tristan borrows from Conan, 'in' = Conan borrows from Tristan.
   kind 'trade' = paid back with the same product, 'buy' = paid for at the price they agreed. */
const loanRet=l=>sum(l.returns||[],r=>r.qty);
const loanLeft=l=>l.kind==='buy'?0:Math.max(0,num(l.qty)-loanRet(l));
const loanAmt=l=>num(l.qty)*num(l.price);
/* v4.7: stock locations. 'home' is the main location: purchases always arrive there, and every record saved before v4.7
   (no `loc` field) reads as Home. Until Conan edits his locations, the list below is used in code and nothing is written. */
const MAIN_LOC='home';
const DEF_LOCS=[{id:'home',name:'Home',order:0},{id:'office',name:'Office',order:1}];
const locs=()=>[...((S.locations||[]).length?S.locations:DEF_LOCS)].sort((a,b)=>num(a.order)-num(b.order)||String(a.name).localeCompare(String(b.name)));
const locIds=()=>locs().map(l=>l.id);
const locOf=r=>r&&r.loc?r.loc:MAIN_LOC;
const locName=id=>{const l=locs().find(x=>x.id===(id||MAIN_LOC));return l?l.name:(id===MAIN_LOC?'Home':'Removed location')};
const multiLoc=()=>locs().length>1;
const okLoc=id=>locIds().includes(id);
const memLoc=(k,d=MAIN_LOC)=>{try{const v=localStorage.getItem(k);return v&&okLoc(v)?v:d}catch(_){return d}};
const keepLoc=(k,v)=>{try{localStorage.setItem(k,v)}catch(_){}};
const atL=(s,l)=>num(s.at[l]);
const freeL=(s,l)=>num(s.at[l])-num(s.pendAt[l]);
const locSeg=(act,cur,extra='')=>`<div class="seg locseg" role="group" aria-label="Location" style="display:grid;grid-template-columns:repeat(${Math.min(locs().length,3)},1fr)">${locs().map(l=>`<button data-act="${act}" data-v="${esc(l.id)}" ${extra} aria-pressed="${cur===l.id}">${esc(l.name)}</button>`).join('')}</div>`;
const capColor=p=>CAPS[p?.cap]||p?.cap||'var(--teal)';
const CAT_ORDER={peptide:0,bac:1,other:2};
const CAT_LABEL={peptide:'Peptide',bac:'BAC water',other:'Non-peptide item'};
const sortedProducts=()=>[...S.products].sort((a,b)=>(CAT_ORDER[a.category]??3)-(CAT_ORDER[b.category]??3)||a.name.localeCompare(b.name)||num(a.strength)-num(b.strength));
const unitWord=p=>p?.category==='bac'?'bottle':(p?.category==='other'?'unit':'vial');
const plural=(n,w)=>`${n} ${w}${n==1?'':'s'}`;
const ST=s=>s.status||'completed';
// Sales saved before paid/unpaid tracking have no `paid` field: treat a finished one as paid. Read-only default, nothing is written.
const isPaid=s=>s.paid===undefined?ST(s)==='completed':!!s.paid;
const REASONS={personal:'Personal use',damaged:'Damaged / lost',recount:'Recount / correction',returned:'Returned to stock',added:'Added stock'};
const itemsSummary=s=>(s.items||[]).map(i=>`${i.qty} × ${i.name}`).join(', ');

/* ---------- v5.0: batch (lot) numbers — peptides only ----------
   A batch is entered (or N/A) when stock is received, and kept on the record that moved the stock:
   purchase lines lots:[{code,units,date}]; finished sales, pulls and loans to Tristan lots:[{code,qty}].
   Stock already on the shelf can be tagged later: product.lots:[{code,tagged,note}]. product.lots also holds the
   internal batch notes — they are never printed on receipts or order confirmations.
   Stock with no batch is "untagged". Records saved before v5.0 have no lots and read as untagged; nothing is written on load. */
const NA_LOT='N/A';
const normLot=s=>String(s??'').trim().replace(/\s+/g,' ').toUpperCase();
const isNA=c=>normLot(c)===NA_LOT;
const isPep=pid=>{const p=prod(pid);return !!p&&(p.category||'peptide')==='peptide'};
const pLots=p=>Array.isArray(p?.lots)?p.lots:[];
const lotMeta=(pid,code)=>pLots(prod(pid)).find(x=>normLot(x.code)===normLot(code))||null;
const lotNote=(pid,code)=>isNA(code)?'':String(lotMeta(pid,code)?.note||'').trim();
const recLots=r=>Array.isArray(r?.lots)?r.lots.filter(l=>normLot(l.code)&&num(l.qty)>0):[];
const lotName=c=>c?(isNA(c)?'N/A (no batch #)':normLot(c)):'No batch #';
/* v5.6: optional expiry date per batch, kept with the batch's note in product.lots ({code, exp:'YYYY-MM-DD'}). No date = nothing shown. */
const EXP_SOON=60;
const lotExp=(pid,code)=>!code||isNA(code)?'':String(lotMeta(pid,code)?.exp||'');
const daysTo=d=>d?Math.round((Date.parse(d)-Date.parse(today()))/864e5):null;
const expPill=(pid,code)=>{const e=lotExp(pid,code);if(!e)return'';const n=daysTo(e);
  return n<0?` <span class="pill unpaid">Expired ${esc(fmtDate(e))}</span>`:n<=EXP_SOON?` <span class="pill open">Expires ${esc(fmtDate(e))}</span>`:` <span class="pill neu">Exp ${esc(fmtDate(e))}</span>`};
const lotMetaKeep=m=>!!(String(m.note||'').trim()||num(m.tagged)>0||m.exp);
/* sets (or clears) a batch's expiry on the product; the caller commits */
function setLotExp(p,code,exp){const c=normLot(code);if(!p||!c||isNA(c))return;if(!Array.isArray(p.lots))p.lots=[];let m=p.lots.find(x=>normLot(x.code)===c);
  if(!m){if(!exp){if(!p.lots.length)delete p.lots;return}p.lots.push(m={code:c})}
  if(exp)m.exp=exp;else delete m.exp;
  if(!lotMetaKeep(m))p.lots=p.lots.filter(x=>x!==m);if(!p.lots.length)delete p.lots}
/* batches in stock that are expired or expire within EXP_SOON days */
function expiringLots(st){const out=[];sortedProducts().forEach(p=>{if(!isPep(p.id)||!pLots(p).some(m=>m.exp))return;lotBook(p.id,st).lots.forEach(b=>{const e=lotExp(p.id,b.code);if(e&&daysTo(e)<=EXP_SOON)out.push({p,b,exp:e,days:daysTo(e)})})});
  return out.sort((a,b)=>a.exp.localeCompare(b.exp))}
/* "Lot A123" or "Lots A123 (2), B456 (1)". On receipts N/A is left out; notes never appear. */
function lotStr(lots,qty,{receipt=false}={}){
  const ls=(lots||[]).filter(l=>normLot(l.code)&&num(l.qty)>0&&!(receipt&&isNA(l.code)));if(!ls.length)return'';
  const counts=ls.length>1||sum(ls,l=>l.qty)<num(qty);
  return (ls.length>1?'Lots ':'Lot ')+ls.map(l=>(isNA(l.code)&&!receipt?'N/A':normLot(l.code))+(counts?` (${num(l.qty)})`:'')).join(', ');
}
/* Every batch of one product: received, used, and what's left. Anything that left stock without a batch
   (counts, old records) comes out of untagged stock first, then the oldest batches, so the batches never add up to more than is on hand. */
function lotBook(pid,st){
  // first = order for anything that left stock without a batch (tagged old stock counts as oldest); entered = the date the batch # was typed in
  const B=new Map(),g=(code,first,entered)=>{const k=normLot(code);let b=B.get(k);if(!b)B.set(k,b={code:k,inQ:0,outQ:0,sold:0,first:'9999-99-99',entered:''});if(first&&first<b.first)b.first=first;if(entered&&(!b.entered||entered<b.entered))b.entered=entered;return b};
  S.purchases.forEach(p=>(p.items||[]).forEach(i=>{if(isTri(i)||i.productId!==pid)return;(i.lots||[]).forEach(l=>{if(normLot(l.code)&&num(l.units)>0)g(l.code,l.date||p.date||'0000',l.date||p.date).inQ+=num(l.units)})}));
  pLots(prod(pid)).forEach(l=>{if(normLot(l.code)&&num(l.tagged)>0)g(l.code,'0000-00-00',l.taggedDate).inQ+=num(l.tagged)});
  S.adjustments.forEach(a=>{if(a.productId!==pid)return;const into=num(a.qty)>0;recLots(a).forEach(l=>{const b=g(l.code,into?a.date||'0000':null,into?a.date:null);if(into)b.inQ+=num(l.qty);else b.outQ+=num(l.qty)})});
  S.sales.forEach(s=>{if(ST(s)!=='completed')return;(s.items||[]).forEach(i=>{if(i.productId!==pid)return;recLots(i).forEach(l=>{const b=g(l.code);b.outQ+=num(l.qty);b.sold+=num(l.qty)})})});
  (S.loans||[]).forEach(l=>{if(l.dir!=='out'||l.productId!==pid)return;recLots(l).forEach(x=>g(x.code).outQ+=num(x.qty))});
  const onHand=Math.max(0,(st||stats()).get(pid).onHand);
  const all=[...B.values()].sort((a,b)=>a.first.localeCompare(b.first)||a.code.localeCompare(b.code));
  all.forEach(b=>b.qty=Math.max(0,b.inQ-b.outQ));
  let untagged=onHand-sum(all,b=>b.qty);
  if(untagged<0){let d=-untagged;for(const b of all){const t=Math.min(b.qty,d);b.qty-=t;d-=t;if(!d)break}untagged=0}
  all.sort((a,b)=>(a.entered||'0000').localeCompare(b.entered||'0000')||a.code.localeCompare(b.code));
  return{pid,all,lots:all.filter(b=>b.qty>0),untagged,onHand};
}
/* v5.1: the batches you can take from. With more than one, you choose — nothing is picked for you. */
const lotOpts=book=>[...(book.untagged>0?[{code:'',qty:book.untagged,entered:''}]:[]),...book.lots];
const enteredTxt=b=>b&&b.entered?'entered '+fmtDate(b.entered):'';
const optLabel=(o,pid)=>`${lotName(o.code)} · ${o.qty} in stock${o.entered?' · entered '+fmtDate(o.entered):''}${pid&&lotExp(pid,o.code)?' · exp '+fmtDate(lotExp(pid,o.code)):''}`;
/* Oldest first: untagged stock (on the shelf before batches were tracked), then batches by the date they arrived.
   used = what other lines of the same form already took, by code ('' = untagged). */
function allocLots(book,qty,used={}){
  const out=[];let left=Math.max(0,Math.round(num(qty)));
  const take=(code,have)=>{const t=Math.min(left,Math.max(0,have-(used[code]||0)));if(t>0){out.push({code,qty:t});used[code]=(used[code]||0)+t;left-=t}};
  take('',book.untagged);book.lots.forEach(b=>{if(left>0)take(b.code,b.qty)});
  return{alloc:out,short:left};
}
const lotHave=(book,code)=>code?(book.lots.find(b=>b.code===normLot(code))?.qty||0):book.untagged;
const keepLots=alloc=>alloc.filter(a=>a.code).map(a=>({code:normLot(a.code),qty:num(a.qty)}));
/* Internal note pop-up, one at a time, each dismissed with a tap */
let NOTEQ=[];
function lotPopup(list){if(!list.length)return;NOTEQ.push(...list);if(!$('#lotpop'))nextLotPop()}
function nextLotPop(){const old=$('#lotpop');if(old)old.remove();const n=NOTEQ.shift();if(!n)return;
  const el=document.createElement('div');el.id='lotpop';el.className='lotpop';el.setAttribute('role','alertdialog');el.setAttribute('aria-modal','true');el.setAttribute('aria-labelledby','lotpop-h');
  el.innerHTML=`<div class="lotpop-card"><div class="lotpop-h" id="lotpop-h">Note on this batch</div>
    <div class="lotpop-lot">${esc(label(prod(n.pid)))} · Lot ${esc(n.code)}</div><div class="lotpop-note">${esc(n.note)}</div>
    <div class="note">Internal only. Never printed on receipts.</div><button class="btn primary block" data-act="lotpop-x">Dismiss</button></div>`;
  document.body.appendChild(el);el.querySelector('button').focus()}
/* Groups that need a batch when stock arrives: one per kit, one per single vial. lines: [{ix,pid,mode,from,to,units}] */
function lotGroups(lines){const G=[];
  lines.forEach(l=>{if(l.tri||!(l.to>l.from)||!isPep(l.pid))return;
    if(l.mode==='kit'){const kits=Math.max(1,Math.ceil(l.units/KIT));for(let k=Math.floor(l.from/KIT);k*KIT<l.to;k++){const a=Math.max(l.from,k*KIT),b=Math.min(l.to,(k+1)*KIT);
      if(b>a)G.push({ix:l.ix,pid:l.pid,units:b-a,label:`Kit ${k+1} of ${kits}${b-a<KIT?` · ${plural(b-a,'vial')}`:' · 10 vials'}`,code:'',na:false})}}
    else{const n=Math.max(1,Math.round(l.units));for(let u=l.from;u<l.to;u++)G.push({ix:l.ix,pid:l.pid,units:1,label:`Vial ${u+1} of ${n}`,code:'',na:false})}});
  return G}
const lotOk=g=>g.na||!!normLot(g.code);
/* After a line's received count is saved: keep its batches (trimming the newest if fewer are received now) and add the new ones */
function setLineLots(it,from,base,gs){let lots=(Array.isArray(base)?base:[]).map(l=>({...l}));const to=recvU(it);
  if(to<from){let rm=from-to;for(let k=lots.length-1;k>=0&&rm>0;k--){const t=Math.min(rm,num(lots[k].units));lots[k].units=num(lots[k].units)-t;rm-=t}lots=lots.filter(l=>num(l.units)>0)}
  const d=today();gs.forEach(g=>{const c=g.na?NA_LOT:normLot(g.code),last=lots[lots.length-1];if(last&&normLot(last.code)===c&&last.date===d)last.units=num(last.units)+g.units;else lots.push({code:c,units:g.units,date:d})});
  if(lots.length)it.lots=lots;else delete it.lots}
/* Batch entry step shown when stock arrives (from Received & paid, or a purchase saved with items received) */
let BT=null;
function openBT(groups,done,back){BT={groups,done,back,exp:{}};renderBT()}
function renderBT(){const by=new Map();BT.groups.forEach((g,gi)=>{if(!by.has(g.ix))by.set(g.ix,[]);by.get(g.ix).push(gi)});
  body().innerHTML=`<div class="note"><b>Enter the batch (lot) number</b> on each kit or vial before it goes into your stock. If there’s no batch number, tap N/A.</div>
  ${[...by.entries()].map(([ix,gis])=>{const g0=BT.groups[gis[0]],p=prod(g0.pid),u=sum(gis,gi=>BT.groups[gi].units);
    return `<div class="lineform"><div class="top-row"><b style="flex:1">${esc(label(p))}</b><span class="note">${plural(u,'vial')} arriving</span></div>
    ${gis.map(gi=>{const g=BT.groups[gi];return `<div class="btrow"><label class="field" style="flex:1"><span>${esc(g.label)}</span>
      <input id="bt-${gi}" data-bt="${gi}" class="${lotOk(g)?'':'need'}" value="${esc(g.na?NA_LOT:g.code)}" ${g.na?'disabled':''} placeholder="Batch #" autocomplete="off" autocapitalize="characters" spellcheck="false"></label>
      <button class="btn sm natog" data-act="bt-na" data-g="${gi}" aria-pressed="${g.na}">N/A</button></div><div class="lothint" id="bt-h-${gi}">${btHint(g)}</div>`}).join('')}
    ${gis.length>1?`<button class="btn sm" data-act="bt-same" data-g="${gis[0]}">Use the first batch # for all ${gis.length}</button>`:''}
    <label class="field"><span>Expiry date (optional)</span><input type="date" id="bt-exp-${ix}" data-btx="${ix}" value="${esc(BT.exp[ix]||'')}"></label>
    <div class="note">Saved on the batch numbers above. Leave blank if there’s none or you’ll add it later from the batch.</div></div>`}).join('')}
  <div class="note" id="bt-left">${btLeft()}</div>
  <button class="btn primary block" data-act="bt-save" id="bt-save" ${BT.groups.every(lotOk)?'':'disabled'}>Confirm received</button>
  <button class="btn ghost block" data-act="bt-back">Back</button>`}
function btHint(g){if(g.na)return'';const c=normLot(g.code);if(!c)return'';const n=lotNote(g.pid,c);
  const ex=lotBook(g.pid).all.find(b=>b.code===c);
  return n?`<span class="pill lotnote">Note</span> ${esc(n)}`:(ex||lotMeta(g.pid,c)?`<span class="note">Adds to this existing batch${ex&&ex.entered?` (entered ${esc(fmtDate(ex.entered))})`:''}</span>`:'')}
function btLeft(){const n=BT.groups.filter(g=>!lotOk(g)).length;return n?`${plural(n,'field')} still need${n==1?'s':''} a batch # or N/A.`:'All batch numbers entered.'}
function btRefresh(gi){const g=BT.groups[gi],el=$('#bt-'+gi);if(el){el.classList.toggle('need',!lotOk(g))}const h=$('#bt-h-'+gi);if(h)h.innerHTML=btHint(g);
  const s=$('#bt-save');if(s)s.disabled=!BT.groups.every(lotOk);const l=$('#bt-left');if(l)l.textContent=btLeft()}

/* ---------- stock & money ---------- */
function stats(excludeSaleId){
  const m={};
  const blank=()=>({at:{},pendAt:{},bought:0,cost:0,sold:0,soldPaid:0,revPaid:0,adjIn:0,adjOut:0,personal:0,damaged:0,recount:0,pending:0,onOrder:0,orderCost:0,lentOut:0,borrowIn:0,triSold:0,triSoldPaid:0,triRev:0,triBought:0});
  const g=id=>m[id]||(m[id]=blank());
  // Only received units count as stock. Tristan's lines are never Conan's stock.
  S.purchases.forEach(p=>(p.items||[]).forEach(it=>{if(isTri(it))return;const s=g(it.productId),u=lineUnits(it),r=recvU(it),c=lineLandedC(it,p);
    if(r>=u){s.bought+=u;s.cost+=c}else{s.bought+=r;s.cost+=u?c*r/u:0;s.onOrder+=u-r;s.orderCost+=u?c*(u-r)/u:0}
    s.at[MAIN_LOC]=num(s.at[MAIN_LOC])+r}));
  const add=(s,l,q)=>{s.at[l]=num(s.at[l])+q};
  (S.loans||[]).forEach(l=>{const s=g(l.productId),q=num(l.qty),lc=locOf(l),sg=l.dir==='out'?-1:1;
    // v4.8: each trade return goes to (or comes from) the location chosen when it was logged; none chosen = the loan's location
    if(l.kind==='buy')add(s,lc,sg*q);else{const left=loanLeft(l);add(s,lc,sg*(left+loanRet(l)));(l.returns||[]).forEach(r=>add(s,r.loc||lc,-sg*num(r.qty)))}
    if(l.dir==='out'){if(l.kind==='buy'){s.sold+=q;s.triSold+=q;if(l.paid){s.soldPaid+=q;s.revPaid+=loanAmt(l);s.triSoldPaid+=q;s.triRev+=loanAmt(l)}}else s.lentOut+=loanLeft(l)}
    else{if(l.kind==='buy'){s.bought+=q;s.cost+=loanAmt(l);s.triBought+=q}else s.borrowIn+=loanLeft(l)}});
  S.sales.forEach(sa=>{const st=ST(sa);if(st==='cancelled')return;const f=1-num(sa.discountPct)/100;
    const lc=locOf(sa);
    (sa.items||[]).forEach(it=>{const s=g(it.productId),q=num(it.qty);
      if(st==='open'){if(sa.id!==excludeSaleId){s.pending+=q;s.pendAt[lc]=num(s.pendAt[lc])+q}}
      else{s.sold+=q;add(s,lc,-q);if(isPaid(sa)){s.soldPaid+=q;s.revPaid+=q*num(it.unitPrice)*f}}})});
  // v5.7: online orders waiting to be confirmed hold their stock at Home (the one being reviewed doesn't count against itself)
  (S.webOrders||[]).forEach(w=>{if(WST(w)!=='pending'||w.id===excludeSaleId||(SF&&SF.web===w.id))return;
    (w.items||[]).forEach(it=>{const pid=onlineLink(it.k);if(!pid)return;const s=g(pid),q=num(it.q);s.pending+=q;s.pendAt[MAIN_LOC]=num(s.pendAt[MAIN_LOC])+q})});
  S.adjustments.forEach(a=>{const s=g(a.productId),q=num(a.qty);add(s,locOf(a),q);if(q>=0)s.adjIn+=q;else{s.adjOut+=-q;s[a.reason==='personal'?'personal':a.reason==='damaged'?'damaged':'recount']+=-q}});
  (S.moves||[]).forEach(m=>(m.items||[]).forEach(it=>{const s=g(it.productId),q=num(it.qty);add(s,m.from||MAIN_LOC,-q);add(s,m.to||MAIN_LOC,q)}));
  const fin=s=>{s.avg=s.bought?s.cost/s.bought:0;s.onHand=s.bought+s.adjIn-s.adjOut-s.sold-s.lentOut+s.borrowIn;s.available=s.onHand-s.pending;return s};
  Object.values(m).forEach(fin);
  Object.defineProperty(m,'get',{value:id=>m[id]||fin(blank()),enumerable:false});
  return m;
}
const status=n=>n<0?['out',`Short ${-n}`]:n===0?['out','Out']:n<=3?['low','Low']:['ok','In stock'];
/* What a sale needs that isn't physically on hand. First come, first served: only stock on the shelf counts, other open orders don't hold it back. */
/* v4.7: a sale takes its stock from one location, so only what's on hand there counts. */
const saleLoc=(saleId,loc)=>loc||locOf(S.sales.find(x=>x.id===saleId));
function shortages(lines,saleId,loc){const st=stats(saleId),need={},lc=saleLoc(saleId,loc);lines.forEach(l=>{if(num(l.qty)>0)need[l.pid]=(need[l.pid]||0)+num(l.qty)});
  return Object.entries(need).map(([pid,q])=>{const oh=Math.max(0,atL(st.get(pid),lc));return{pid,need:q,onHand:oh,short:Math.max(0,q-oh)}}).filter(x=>x.short>0)}
const saleLines=s=>(s.items||[]).map(i=>({pid:i.productId,qty:i.qty}));
const shortText=list=>list.map(x=>`${x.short} × ${label(prod(x.pid))}`).join(', ');
/* Other open orders that would be left short if this sale took its stock now */
function knockOn(lines,saleId,loc){const st=stats(saleId),need={},lc=saleLoc(saleId,loc);lines.forEach(l=>{if(num(l.qty)>0)need[l.pid]=(need[l.pid]||0)+num(l.qty)});const out=[];
  const opens=S.sales.filter(s=>ST(s)==='open'&&s.id!==saleId&&locOf(s)===lc);
  opens.forEach(o=>{(o.items||[]).forEach(i=>{if(!need[i.productId])return;const left=atL(st.get(i.productId),lc)-need[i.productId];
    const others=sum(opens.flatMap(x=>x.items||[]).filter(y=>y.productId===i.productId),y=>y.qty);
    if(left<others&&!out.some(z=>z.cust===o.customer&&z.pid===i.productId))out.push({cust:o.customer,pid:i.productId,short:Math.min(num(i.qty),others-Math.max(0,left))})})});return out}

function finance(){
  const st=stats();
  const done=S.sales.filter(s=>ST(s)==='completed');
  const F={st,paid:done.filter(isPaid),unpaid:done.filter(s=>!isPaid(s)),open:S.sales.filter(s=>ST(s)==='open')};
  // Tristan: vials he bought from Conan's stock (agreed price, counted once paid), vials Conan bought from him, labelling fees (counted once his order is paid)
  const L=S.loans||[];F.triSales=L.filter(l=>l.dir==='out'&&l.kind==='buy'&&l.paid);F.triRev=sum(F.triSales,loanAmt);
  F.triBuys=L.filter(l=>l.dir==='in'&&l.kind==='buy');F.triBuy=sum(F.triBuys,loanAmt);
  F.tri=S.purchases.map(p=>({p,t:triInfo(p)})).filter(x=>x.t);
  // v5.6: labelling counts as income once that hand-over is paid
  F.labelHands=[];F.tri.forEach(({p,t})=>t.hands.forEach(x=>{if(x.paid&&x.fee)F.labelHands.push({p,t,x})}));
  F.labelIncome=sum(F.labelHands,o=>o.x.fee);F.labelUnits=sum(F.labelHands,o=>num(o.x.h.labelled));
  F.salesRev=sum(F.paid,s=>s.total);
  F.revenue=F.salesRev+F.triRev;F.grossSales=sum(F.paid,s=>s.subtotal)+F.triRev;F.discounts=sum(F.paid,s=>s.discount);
  F.owed=sum(F.unpaid,s=>s.total);F.openValue=sum(F.open,s=>s.total);
  F.expenses=sum(S.purchases,pNetC)+F.triBuy;F.shipping=sum(S.purchases,p=>num(p.shippingCAD)-(triInfo(p)?.ship||0));F.pDisc=sum(S.purchases,pDisc);F.pCred=sum(S.purchases,pCred);F.pTax=sum(S.purchases,p=>pTaxPct(p)?pTaxC(p):0);
  F.cat={peptide:0,bac:0,other:0};
  S.purchases.forEach(p=>(p.items||[]).forEach(i=>{if(isTri(i))return;const c=prod(i.productId)?.category||i.category||'peptide';F.cat[c]=(F.cat[c]||0)+num(i.lineCAD)}));
  F.usdOrders=S.purchases.filter(p=>(p.items||[]).some(i=>i.currency==='USD')||(p.shippingCurrency==='USD'&&num(p.shipping))).length;
  Object.assign(F,{cogs:0,unpaidCost:0,personalCost:0,damagedCost:0,recountCost:0,stockValue:0,addedValue:0,negUnits:0,
    personalUnits:0,damagedUnits:0,recountUnits:0,unitsOnHand:0,pendingUnits:0,soldPaidUnits:0,rows:[],
    onOrderUnits:0,onOrderCost:0,lentUnits:0,lentCost:0,borrowUnits:0,borrowCost:0,triCogs:0});
  const ids=new Set([...S.products.map(p=>p.id),...Object.keys(st)]);
  ids.forEach(id=>{const s=st.get(id),p=prod(id)||{id,name:'(deleted item)',strength:''};
    F.onOrderUnits+=s.onOrder;F.onOrderCost+=s.orderCost;F.lentUnits+=s.lentOut;F.lentCost+=s.lentOut*s.avg;F.borrowUnits+=s.borrowIn;F.borrowCost+=s.borrowIn*s.avg;F.triCogs+=s.triSoldPaid*s.avg;
    const cg=s.soldPaid*s.avg;F.cogs+=cg;F.unpaidCost+=(s.sold-s.soldPaid)*s.avg;F.soldPaidUnits+=s.soldPaid;
    F.personalCost+=s.personal*s.avg;F.damagedCost+=s.damaged*s.avg;F.recountCost+=s.recount*s.avg;
    F.personalUnits+=s.personal;F.damagedUnits+=s.damaged;F.recountUnits+=s.recount;
    F.stockValue+=Math.max(0,s.onHand)*s.avg;F.addedValue+=s.adjIn*s.avg;F.unitsOnHand+=Math.max(0,s.onHand);F.pendingUnits+=s.pending;
    if(s.onHand<0)F.negUnits+=-s.onHand;
    if(s.bought||s.sold||s.adjIn)F.rows.push({p,s,cogs:cg,profit:s.revPaid-cg})});
  F.lossCost=F.personalCost+F.damagedCost+F.recountCost;
  F.gross=F.revenue-F.cogs;F.net=F.gross+F.labelIncome-F.lossCost;
  F.markup=F.cogs?F.gross/F.cogs*100:NaN;F.margin=F.revenue?F.gross/F.revenue*100:NaN;F.netMargin=F.revenue?F.net/F.revenue*100:NaN;
  F.cash=F.revenue+F.labelIncome-F.expenses;
  // monthly: revenue in the month it was paid, expenses in the month bought, net = revenue − cost of those vials − stock used/lost that month
  const M={};const mo=k=>M[k]||(M[k]={r:0,e:0,c:0,l:0});
  F.paid.forEach(s=>{const k=String(s.paidDate||s.date||'').slice(0,7);if(k.length!==7)return;const x=mo(k);x.r+=num(s.total);
    (s.items||[]).forEach(i=>x.c+=num(i.qty)*st.get(i.productId).avg)});
  F.triSales.forEach(l=>{const k=String(l.paidDate||l.date||'').slice(0,7);if(k.length!==7)return;const x=mo(k);x.r+=loanAmt(l);x.c+=num(l.qty)*st.get(l.productId).avg});
  F.labelHands.forEach(({x})=>{const k=String(x.paidDate||'').slice(0,7);if(k.length===7)mo(k).r+=x.fee});
  F.triBuys.forEach(l=>{const k=String(l.date||'').slice(0,7);if(k.length===7)mo(k).e+=loanAmt(l)});
  S.purchases.forEach(p=>{const k=String(p.date||'').slice(0,7);if(k.length===7)mo(k).e+=pNetC(p)});
  S.adjustments.forEach(a=>{const q=num(a.qty);const k=String(a.date||'').slice(0,7);if(q<0&&k.length===7)mo(k).l+=-q*st.get(a.productId).avg});
  F.months=Object.keys(M).sort().reverse().map(k=>({k,...M[k],n:M[k].r-M[k].c-M[k].l}));
  F.rows.sort((a,b)=>b.s.revPaid-a.s.revPaid||b.s.bought-a.s.bought);
  return F;
}

/* ---------- toast & two-tap ---------- */
let toastT;
function toast(msg){let t=$('#toast');if(!t){t=document.createElement('div');t.id='toast';t.className='toast';t.setAttribute('role','status');document.body.appendChild(t)}t.textContent=msg;t.hidden=false;clearTimeout(toastT);toastT=setTimeout(()=>t.hidden=true,2600)}
function armed(btn,msg='Tap again to confirm'){if(btn.dataset.armed)return true;btn.dataset.armed='1';const old=btn.textContent;btn.textContent=msg;btn.classList.add('armed');setTimeout(()=>{if(btn.isConnected){delete btn.dataset.armed;btn.textContent=old;btn.classList.remove('armed')}},3500);return false}

/* ---------- header & nav ---------- */
function renderHeader(){
  const fx=S.fx;
  $('#fxrate').textContent=fx?('1 USD = '+num(fx.rate).toFixed(4)):'Set rate';
  $('#fxdate').textContent=fx?('CAD · '+fmtDate(fx.asOf)):'USD → CAD';
}
function renderBadges(){
  const open=S.sales.filter(s=>ST(s)==='open').length+webPending().length,unpaid=S.sales.filter(s=>ST(s)==='completed'&&!isPaid(s)).length;
  const set=(tab,n,cls)=>{const a=document.querySelector(`nav.tabs a[data-tab="${tab}"]`);let b=a.querySelector('.badge');if(!n){b&&b.remove();return}if(!b){b=document.createElement('span');a.appendChild(b)}b.className='badge '+cls;b.textContent=n>99?'99+':n};
  set('sales',open,'teal');set('unpaid',unpaid,'');
}

/* ---------- shared bits ---------- */
const kpiVal=v=>typeof v==='string'&&/^−?(CA)?\$\d{1,3}(,\d{3})+\.\d\d$/.test(v)?v.slice(0,-3):v;
const kpi=(l,v,cls='',sub='')=>`<div class="kpi ${cls}"><span>${l}</span><b title="${esc(v)}">${kpiVal(v)}</b>${sub?`<i>${sub}</i>`:''}</div>`;
const tile=(k,l,v,cls='',sub='')=>`<button class="kpi ${cls}" data-act="explain" data-k="${k}" aria-label="${esc(l)}: ${esc(v)}. Tap for how this is worked out"><span>${l}</span><b>${kpiVal(v)}</b>${sub?`<i>${sub}</i>`:''}</button>`;
const empty=(t,p)=>`<div class="empty"><b>${t}</b><p>${p}</p></div>`;
const chev=`<svg class="chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 6l6 6-6 6"/></svg>`;
const banner=()=>S.dbErr?`<div class="banner">${esc(S.dbErr)}</div>`:(!ready()?`<div class="note">Loading your records…</div>`:(writeErr?`<div class="banner">Some changes haven’t saved yet. Check your connection.</div>`:''));
/* v5.6: backup reminder. The date of the last backup is kept on this phone only (localStorage), never in the database. */
const BK_KEY='nova-last-backup';
const lastBackup=()=>{try{return localStorage.getItem(BK_KEY)||''}catch(_){return ''}};
const backupDays=()=>{const d=lastBackup();return d?Math.max(0,Math.round((Date.parse(today())-Date.parse(d))/864e5)):null};
const backupNag=()=>{if(!ready()||(!S.purchases.length&&!S.sales.length))return '';const days=backupDays();if(days!=null&&days<7)return '';
  return `<div class="nag"><span>${days==null?'No backup saved from this phone yet.':`Last backup ${plural(days,'day')} ago.`} A backup file keeps your records safe if anything goes wrong.</span><button class="btn sm teal" data-act="export">Back up now</button></div>`};
const salePill=s=>{const st=ST(s);if(st==='open')return'<span class="pill open">Open</span>';if(st==='cancelled')return'<span class="pill cancelled">Cancelled</span>';return isPaid(s)?'<span class="pill paid">Paid</span>':'<span class="pill unpaid">Unpaid</span>'};

/* ---------- Purchases ---------- */
function vPurchases(){
  const list=[...S.purchases].sort(byDateDesc);
  const total=sum(list,pNetC),units=sum(list,p=>sum((p.items||[]).filter(i=>!isTri(i)),recvU));
  const waitU=sum(list,p=>sum(p.items||[],i=>lineUnits(i)-recvU(i))),unpaid=sum(list,p=>sum((p.items||[]).filter(i=>!linePaid(i)),i=>i.lineCAD));
  return `${banner()}${backupNag()}
  <div class="head"><div><h1>Purchases</h1><p>USD converts to CAD at the rate saved on each order. Items go into stock once you mark them received.</p></div>
  <button class="btn primary" data-act="new-purchase">+ New purchase</button></div>
  <div class="kpis">${kpi('Spent (CAD)',cad(total),'hl')}${kpi('Orders',list.length)}${kpi('Units in',units)}</div>
  ${waitU||r2(unpaid)?`<div class="note">${waitU?`<b>${plural(waitU,'unit')}</b> still to arrive`:''}${waitU&&r2(unpaid)?' · ':''}${r2(unpaid)?`<b>${cad(unpaid)}</b> of items not paid to the supplier yet`:''}</div>`:''}
  <div class="list">${list.length?list.map(cardPurchase).join(''):empty('No purchases logged yet','Tap New purchase to log an order. Choose Kit for 10 vials or Single for one item.')}</div>`;
}
const recvPill=i=>{const u=lineUnits(i),r=recvU(i);return r>=u?'<span class="pill paid">Received</span>':r>0?`<span class="pill open">${r} of ${u} received</span>`:'<span class="pill unpaid">Not received</span>'};
const paidPill=i=>linePaid(i)?'<span class="pill paid">Paid</span>':'<span class="pill unpaid">Not paid</span>';
const triPill='<span class="pill tri">Tristan</span>';
function cardPurchase(p){
  const items=p.items||[],units=sum(items,i=>i.units),t=triInfo(p),all=pAllIn(p),allPaid=items.every(linePaid);
  const names=items.map(lineName).slice(0,3).join(', ')+(items.length>3?` +${items.length-3} more`:'');
  const left=sum(items,i=>lineUnits(i)-recvU(i));
  const status=(all?'':`<span class="pill open">${left} to arrive</span> `)+(allPaid?'':'<span class="pill unpaid">Not all paid</span> ')+(t?triPill:'');
  return `<details class="card"><summary>
    <div class="sum-main"><b>${esc(fmtDate(p.date))}${p.supplier?' · '+esc(p.supplier):''}</b><small>${esc(names)||'Shipping only'}</small>${status.trim()?`<small class="pills">${status}</small>`:''}</div>
    <div class="sum-amt">${cad(pNet(p))}<small>${units} units</small></div>${chev}</summary>
    <div class="detail"><div class="lines">
    ${items.map(i=>`<div class="line"><div>${esc(lineName(i))}<small>${i.mode==='kit'?`${i.qty} kit${i.qty==1?'':'s'} · ${i.units} vials`:`${i.qty} single${i.qty==1?'':'s'}`} @ ${cur(num(i.unitCost),i.currency)}${i.mode==='kit'?'/kit':''}</small><small class="pills">${isTri(i)?triPill+' ':''}${recvPill(i)} ${paidPill(i)}</small></div><div class="money">${cad(i.lineCAD)}<small style="text-align:right">${isTri(i)?'at full price':cad(lineLandedC(i,p)/(num(i.units)||1))+'/unit landed'}</small></div></div>`).join('')}
    ${num(p.shipping)?`<div class="line"><div>Shipping<small>${cur(num(p.shipping),p.shippingCurrency)}</small></div><div class="money">${cad(p.shippingCAD)}</div></div>`:''}
    ${pDiscPct(p)?`<div class="line"><div>Discount ${pct(pDiscPct(p))}<small>off the items, not shipping</small></div><div class="money credit">−${cad(pDisc(p))}</div></div>`:''}
    ${pTaxPct(p)?`<div class="line"><div>Tax ${pct(pTaxPct(p))}<small>on ${cad(pItems(p)-pDisc(p)+num(p.shippingCAD))} (items${pDiscPct(p)?' after discount':''} + shipping)</small></div><div class="money">+${cad(pTax(p))}</div></div>`:''}
    ${pCredits(p).map(c=>`<div class="line"><div>Credit${c.note?' · '+esc(c.note):''}<small>${cur(num(c.amount),c.currency)}</small></div><div class="money credit">−${cad(c.cad)}</div></div>`).join('')}
    ${pDiscPct(p)||pTaxPct(p)||pCredits(p).length?`<div class="line"><div><b>Order total</b></div><div class="money"><b>${cad(pNet(p))}</b></div></div>`:''}
    ${t?`<div class="line"><div>${PARTNER}’s share<small>items ${cad(t.items)} + ${pct(t.share*100)} of shipping ${cad(t.ship)}${t.tax?` + tax ${cad(t.tax)}`:''}${t.labelFee?` + labelling ${cad(t.labelFee)}`:''}</small></div><div class="money">${cad(t.total)}</div></div>
    <div class="line"><div><b>Your cost</b></div><div class="money"><b>${cad(pNetC(p))}</b></div></div>`:''}
    </div>
    <div class="sale-actions"><button class="btn teal sm" data-act="pr-open" data-id="${esc(p.id)}">${all&&allPaid?'Received / paid ✓':'Mark received / paid'}</button>
    <button class="btn sm" data-act="edit-purchase" data-id="${esc(p.id)}">Edit purchase</button>
    ${t?`<a class="btn sm" href="#tristan">${PARTNER}’s order →</a>`:''}</div>
    <div class="sub"><label>Date <input class="dateedit" type="date" data-editdate="purchases" data-id="${esc(p.id)}" value="${esc(p.date)}"></label></div>
    <div class="sub"><span>${items.some(i=>i.currency==='USD')||p.shippingCurrency==='USD'?`Rate 1 USD = ${num(p.fxRate).toFixed(4)} CAD`:'Paid in CAD'}${p.note?' · '+esc(p.note):''}</span>
    <span class="row"><button class="btn sm" data-act="pa-open" data-id="${esc(p.id)}">${pDiscPct(p)||pTaxPct(p)||pCredits(p).length?'Edit discount / tax / credit':'+ Discount / tax / credit'}</button>
    <button class="btn danger" data-act="del" data-col="purchases" data-id="${esc(p.id)}">Delete</button></span></div></div></details>`;
}
/* Mark received / paid, line by line (PR sheet) */
let PR=null;
function openRecv(id){const p=S.purchases.find(x=>x.id===id);if(!p)return;
  PR={id,date:p.date,lines:(p.items||[]).map(i=>({recv:String(recvU(i)),paid:linePaid(i)}))};openSheet('Received & paid',renderPR)}
function renderPR(){const p=S.purchases.find(x=>x.id===PR.id);if(!p)return closeSheet();const items=p.items||[];
  body().innerHTML=`<div class="note">${esc(fmtDate(p.date))}${p.supplier?' · '+esc(p.supplier):''} · Items only count in your stock once they’re received. Enter how many have arrived so far.</div>
  <div class="row"><button class="btn sm" data-act="pr-allin">Everything received</button><button class="btn sm" data-act="pr-allpaid">Everything paid</button></div>
  ${items.map((i,ix)=>{const l=PR.lines[ix],u=lineUnits(i);return `<div class="lineform">
    <div class="top-row"><b style="flex:1">${esc(lineName(i))}</b>${isTri(i)?triPill:''}</div>
    <div class="note">${i.mode==='kit'?`${i.qty} kit${i.qty==1?'':'s'} · `:''}${plural(u,unitWord(prod(i.productId)))} ordered · ${cad(i.lineCAD)}</div>
    <div class="opts" style="align-items:end">
      <div class="field" style="flex:1"><span>Received so far</span>${stepper(`<input id="pr-r-${ix}" data-prl="recv" data-i="${ix}" inputmode="numeric" value="${esc(l.recv)}" aria-label="Received so far">`,0,u)}</div>
      <button class="btn sm" data-act="pr-all1" data-i="${ix}">All ${u}</button><button class="btn sm ghost" data-act="pr-none1" data-i="${ix}">None</button></div>
    <div class="seg" role="group" aria-label="Paid to supplier">${[[true,'Paid'],[false,'Not paid']].map(([v,lb])=>`<button data-act="pr-paid" data-i="${ix}" data-v="${v}" aria-pressed="${l.paid===v}">${lb}</button>`).join('')}</div></div>`}).join('')}
  <button class="btn primary block" data-act="pr-save">Save</button>`}
function savePR(){const p=S.purchases.find(x=>x.id===PR.id);if(!p)return closeSheet();let bad=false;
  (p.items||[]).forEach((i,ix)=>{const l=PR.lines[ix],u=lineUnits(i);const r=Math.round(num(l.recv));if(r<0||r>u||!/^\s*\d+\s*$/.test(String(l.recv)))bad=true});
  if(bad)return toast('Received must be a whole number from 0 up to the amount ordered');
  // v5.0: peptides arriving now need a batch # (or N/A) before they go into stock
  const groups=lotGroups((p.items||[]).map((i,ix)=>({ix,pid:i.productId,mode:i.mode,from:recvU(i),to:Math.round(num(PR.lines[ix].recv)),units:lineUnits(i),tri:isTri(i)})));
  if(groups.length)return openBT(groups,gs=>applyPR(gs),renderPR);
  applyPR([])}
function applyPR(gs){const p=S.purchases.find(x=>x.id===PR.id);if(!p)return closeSheet();
  // write only what changed, so an untouched line stays exactly as it was saved
  (p.items||[]).forEach((i,ix)=>{const l=PR.lines[ix],r=Math.round(num(l.recv)),from=recvU(i);if(r!==from)i.recvUnits=r;if(l.paid!==linePaid(i))i.paid=l.paid;
    const mine=gs.filter(g=>g.ix===ix);if(mine.length||(r<from&&Array.isArray(i.lots)))setLineLots(i,from,i.lots,mine)});
  commit();closeSheet();toast(gs.length?'Received · batch numbers saved':'Purchase updated')}

/* ---------- Sales ---------- */
/* v5.6: customer price levels: a standing discount % and/or set prices per item, used to fill in new sales.
   Collection `customers` {id, name, discountPct?, prices?:{productId:price}, createdAt}, matched by name (case-insensitive).
   Saved only when Conan sets one up; existing sales are never changed. */
const custKey=n=>String(n||'').trim().toLowerCase();
/* v5.8: a customers record holds contact details (phone, email, note) and/or a price level. */
const custRec=n=>{const k=custKey(n);return k?(S.customers||[]).find(c=>custKey(c.name)===k)||null:null};
const hasLevel=c=>!!c&&(num(c.discountPct)>0||Object.keys(c.prices||{}).length>0);
const custLevel=n=>{const c=custRec(n);return hasLevel(c)?c:null};
const custSales=n=>{const k=custKey(n);return k?S.sales.filter(s=>custKey(s.customer)===k):[]};
const levelPrice=(n,pid)=>{const c=custLevel(n),v=c&&c.prices?c.prices[pid]:undefined;return v!=null&&v!==''&&num(v)>0?num(v):null};
const priceFor=(n,pid)=>{const lp=levelPrice(n,pid);if(lp!=null)return lp;const p=prod(pid);return p?num(p.price):0};
const levelTxt=c=>c?[num(c.discountPct)?`${pct(num(c.discountPct))} off`:'',Object.keys(c.prices||{}).length?plural(Object.keys(c.prices).length,'set price'):'',c.phone?'online ✓':''].filter(Boolean).join(' · '):'';
/* re-price a sale form for its customer: lines still at the catalog or a level price follow the customer; a typed price stays */
function sfApplyLevel(){if(!SF)return false;const k=custKey(SF.customer);if(k===SF.levelKey)return false;SF.levelKey=k;const c=custLevel(SF.customer);let ch=false;
  SF.lines.forEach(l=>{const p=prod(l.pid),cat=p?num(p.price):0;if(l.lvl||num(l.price)===cat){const np=priceFor(SF.customer,l.pid);if(num(l.price)!==np){l.price=String(np);ch=true}l.lvl=levelPrice(SF.customer,l.pid)!=null}});
  const d=c?num(c.discountPct):0;
  if(SF.discAuto||(!num(SF.discount)&&d)){const nd=String(d);if(nd!==String(num(SF.discount)))ch=true;SF.discount=nd;SF.discAuto=!!d}
  if(SF.pick){const np=priceFor(SF.customer,SF.pick),v=np?String(np):'';if(v!==SF.price){SF.price=v;ch=true}}
  return ch}
function customers(filter,withRecs){
  const map=new Map();
  S.sales.filter(filter).forEach(s=>{const n=String(s.customer||'Walk-in').trim()||'Walk-in',k=n.toLowerCase();if(!map.has(k))map.set(k,{name:n,sales:[]});map.get(k).sales.push(s)});
  // v5.8: customers added by hand (no sales yet) are listed too
  if(withRecs)(S.customers||[]).forEach(r=>{const k=custKey(r.name);if(!k)return;if(!map.has(k))map.set(k,{name:String(r.name).trim(),sales:[]});else map.get(k).name=String(r.name).trim()});
  const arr=[...map.values()];
  arr.forEach(c=>{c.sales.sort(byDateDesc);c.paid=sum(c.sales.filter(s=>ST(s)==='completed'&&isPaid(s)),s=>s.total);c.owed=sum(c.sales.filter(s=>ST(s)==='completed'&&!isPaid(s)),s=>s.total);c.last=c.sales[0]?.date||''});
  return arr.sort((a,b)=>String(b.last).localeCompare(String(a.last)));
}
function vSales(){
  const F=finance(),opens=[...F.open].sort(byDateDesc);
  return `${banner()}
  <div class="head"><div><h1>Sales</h1><p>Open orders hold stock until pickup. Finished sales stay unpaid until you mark them paid.</p></div>
  <button class="btn primary" data-act="new-sale">+ New sale</button></div>
  <div class="kpis">${kpi('Paid sales',cad(F.revenue),'hl')}${kpi('Owed to you',cad(F.owed))}${kpi('Open orders',opens.length)}</div>
  ${(web=>web.length?`<h2>Online orders · waiting for you to confirm</h2><div class="list">${web.map(cardWeb).join('')}</div>`:'')(webPending().sort((a,b)=>num(b.createdAt)-num(a.createdAt)))}
  <div class="sale-actions"><button class="btn sm ghost" data-act="shop-open">Online orders setup</button>${SHOPCFG_LOADED&&!SHOPCFG.mailUrl?'<span class="note">Email isn’t set up yet</span>':''}</div>
  ${opens.length?`<h2>Open orders · waiting for pickup</h2><div class="list">${opens.map(cardOpen).join('')}</div>`:''}
  ${pastWeb()}
  <div class="head"><h2>Customers</h2><button class="btn sm" data-act="cust-new">+ New customer</button></div>
  <div class="toolbar"><input class="search" id="salesQ" type="search" placeholder="Search name, phone or email" value="${esc(S.salesQ)}" aria-label="Search customers">
  <div class="chips">${[['all','All'],['completed','Finished'],['cancelled','Cancelled']].map(([k,l])=>`<button class="chip" data-act="salesF" data-v="${k}" aria-pressed="${salesF()===k}">${l}${k==='cancelled'?` (${S.sales.filter(s=>ST(s)==='cancelled').length})`:''}</button>`).join('')}</div></div>
  <div class="list" id="sales-list">${salesList()}</div>`;
}
function cardOpen(s){
  const units=sum(s.items||[],i=>i.qty);
  const sh=shortages(saleLines(s),s.id);
  return `<div class="order-wrap ${sh.length?'waiting':''}"><button class="order" data-act="edit-order" data-id="${esc(s.id)}"><div class="avatar">${esc(initials(s.customer))}</div>
    <div class="sum-main"><b>${esc(s.customer)}</b><small>${esc(fmtDate(s.date))} · ${esc(itemsSummary(s))}${multiLoc()?` · from ${esc(locName(locOf(s)))}`:''}</small>
    <small>${sh.length?`<span class="pill unpaid">Waiting on stock</span> short ${esc(shortText(sh))}`:'<span class="pill paid">Ready for pickup</span>'}</small></div>
    <div class="sum-amt">${cad(s.total)}<small>${plural(units,'item')}</small></div>${chev}</button>
    <div class="order-acts"><button class="btn sm" data-act="doc" data-kind="order" data-id="${esc(s.id)}">Order confirmation (JPEG)</button>${s.email?`<button class="btn sm" data-act="web-mail" data-id="${esc(s.id)}">${s.emailedAt?'Email confirmation again':'Email confirmation'}</button>`:''}</div></div>`;
}
function saleRow(s){
  const st=ST(s);
  let actions='';
  if(st==='completed'&&!isPaid(s))actions=`<button class="btn teal sm" data-act="pay" data-id="${esc(s.id)}">Mark as paid</button>`;
  else if(st==='completed')actions=`<span class="note">Paid ${esc(fmtDate(s.paidDate||s.date))}</span><button class="btn ghost sm" data-act="unpay" data-id="${esc(s.id)}">Mark unpaid</button>`;
  if(st==='completed')actions+=`<button class="btn sm" data-act="doc" data-kind="receipt" data-id="${esc(s.id)}">Receipt (JPEG)</button>`;
  return `<div class="sale"><div class="sale-h"><span>${esc(fmtDate(s.date))} ${salePill(s)}</span><span class="money">${cad(s.total)}</span></div>
    <div class="sale-items">${(s.items||[]).map(i=>`${i.qty} × ${esc(i.name)} @ ${cad(i.unitPrice)}${lotStr(i.lots,i.qty)?` · <span class="lottag">${esc(lotStr(i.lots,i.qty))}</span>`:''}`).join('<br>')}</div>
    <div class="sub"><span>${num(s.discountPct)?`${num(s.discountPct)}% off · saved ${cad(s.discount)}`:'No discount'}${multiLoc()&&ST(s)!=='cancelled'?` · from ${esc(locName(locOf(s)))}`:''}${s.note?' · '+esc(s.note):''}</span>
    <label>Date <input class="dateedit" type="date" data-editdate="sales" data-id="${esc(s.id)}" value="${esc(s.date)}"></label></div>
    <div class="sale-actions">${actions}<span style="flex:1"></span><button class="btn danger sm" data-act="del" data-col="sales" data-id="${esc(s.id)}">Delete</button></div></div>`;
}
/* v5.6: Sales list filter: everything, finished only, or cancelled only */
let SALES_F='all';const salesF=()=>SALES_F;
function salesList(){
  const q=S.salesQ.trim().toLowerCase(),F=salesF();
  const cs=customers(s=>F==='all'?ST(s)!=='open':ST(s)===F,F==='all').filter(c=>{if(!q)return true;const r=custRec(c.name);return c.name.toLowerCase().includes(q)||(r&&(String(r.email||'').toLowerCase().includes(q)||(q.replace(/\D/g,'').length>=3&&String(r.phone||'').replace(/\D/g,'').includes(q.replace(/\D/g,'')))))});
  if(!cs.length&&F==='cancelled')return empty('No cancelled orders','Orders you cancel show here.');
  if(!cs.length)return S.sales.some(s=>ST(s)!=='open')||(S.customers||[]).length?empty('No matching customers','Try another name.'):empty('No finished sales yet','Tap New sale. Save it as an open order until pickup, or finish it right away.');
  return cs.map(c=>{const lv=custLevel(c.name),r=custRec(c.name);return `<details class="card"><summary><div class="avatar">${esc(initials(c.name))}</div>
    <div class="sum-main"><b>${esc(c.name)}</b><small>${c.sales.length?`${plural(c.sales.length,'sale')} · last ${esc(fmtDate(c.last))}`:'No sales yet'}${c.owed?` · <span style="color:var(--bad);font-weight:700">owes ${cad(c.owed)}</span>`:''}</small>${lv?`<small class="pills"><span class="pill paid">Price level</span> ${esc(levelTxt(lv))}</small>`:''}</div>
    <div class="sum-amt">${c.sales.length?cad(c.paid+c.owed):''}</div>${chev}</summary>
    <div class="detail">${r&&(r.phone||r.email||r.note)?`<div class="note">${[r.phone?`<a href="tel:${esc(String(r.phone).replace(/[^\d+]/g,''))}">${esc(r.phone)}</a>`:'',r.email?`<a href="mailto:${esc(r.email)}">${esc(r.email)}</a>`:''].filter(Boolean).join(' · ')}${r.note?`<br>${esc(r.note)}`:''}</div>`:''}
    <div class="sale-actions"><button class="btn sm" data-act="cl-open" data-name="${esc(c.name)}">Edit customer${lv?'':' · price level'}</button><button class="btn sm ghost" data-act="sale-for" data-name="${esc(c.name)}">+ New sale</button></div>${c.sales.map(saleRow).join('')}</div></details>`}).join('');
}

/* v5.6: price level sheet for one customer */
let CL=null;
function openCL(name,isNew){if(!LOADED.has('customers'))return toast('Still loading — try again in a moment');
  const nm=String(name||'').trim(),c=isNew?null:custRec(nm);if(!isNew&&!nm)return toast('Enter the customer’s name first');
  CL={isNew:!!isNew,orig:isNew?'':(c?c.name:nm),name:c?c.name:nm,phone:c&&c.phone?String(c.phone):'',email:c&&c.email?String(c.email):'',note:c&&c.note?String(c.note):'',
    disc:c&&num(c.discountPct)?String(num(c.discountPct)):'',prices:Object.entries((c&&c.prices)||{}).map(([pid,v])=>({pid,price:String(v)})),pick:'',back:!!SF};
  openSheet(isNew?'New customer':'Customer · '+CL.name,renderCL)}
function renderCL(){const rec=CL.orig?custRec(CL.orig):null,ns=CL.orig?custSales(CL.orig).length:0;
  body().innerHTML=`${CL.isNew?'':`<div class="note">${ns?`${plural(ns,'sale')} under this name.`:'No sales yet.'}</div>`}
  <h2>Contact</h2>
  <label class="field"><span>Name</span><input id="cl-name" data-cl="name" value="${esc(CL.name)}" placeholder="Customer name" autocomplete="off"></label>
  ${ns?'<div class="note">Changing the name also changes it on their past sales (you’ll be asked to confirm).</div>':''}
  <div class="grid2"><label class="field"><span>Phone</span><input id="cl-phone" data-cl="phone" type="tel" inputmode="tel" value="${esc(CL.phone)}" placeholder="416-555-1234" autocomplete="off"></label>
  <label class="field"><span>Email</span><input id="cl-email" data-cl="email" type="email" inputmode="email" value="${esc(CL.email)}" placeholder="name@example.com" autocomplete="off"></label></div>
  <label class="field"><span>Notes (only you see these)</span><textarea class="inp" id="cl-note" data-cl="note" rows="2">${esc(CL.note)}</textarea></label>
  <h2>Price level</h2>
  <div class="note">Fills in new sales for this customer. Items without a set price use their normal price; you can still change any price or the discount on a sale. Sales already saved don’t change. Online orders get this pricing only when the customer types <b>this name and phone number</b>.</div>
  <label class="field"><span>Standing discount (%)</span><input id="cl-disc" data-cl="disc" inputmode="decimal" value="${esc(CL.disc)}" placeholder="0"></label>
  <h2>Set prices</h2>
  ${CL.prices.map((r,i)=>{const p=prod(r.pid);return `<div class="lineform"><div class="top-row"><b style="flex:1">${esc(label(p))}</b><button class="x" data-act="cl-rm" data-i="${i}" aria-label="Remove">×</button></div>
    <label class="field"><span>Price each (CAD) · normally ${cad(num(p?.price))}</span><input id="cl-p-${i}" data-clp="${i}" inputmode="decimal" value="${esc(r.price)}" placeholder="0.00"></label></div>`}).join('')||'<div class="note">No set prices yet.</div>'}
  <div class="lineform"><select class="inp" id="cl-pick" data-cl="pick" aria-label="Item">${productOptions(CL.pick)}</select><button class="btn" data-act="cl-add">+ Add a set price</button></div>
  <div class="note">With both, the set price is used and the discount comes off the sale total.</div>
  <button class="btn primary block" data-act="cl-save">${CL.isNew?'Add customer':'Save customer'}</button>
  ${hasLevel(rec)?'<button class="btn outline-red block" data-act="cl-del">Remove price level</button>':''}
  ${rec&&!ns?'<button class="btn danger block" data-act="cl-delc">Delete customer</button>':''}
  <button class="btn ghost block" data-act="cl-back">${CL.back?'Back to the sale':'Cancel'}</button>`}
/* mode: 'save' | 'level-off' (keep contact details) | 'delete' (only customers with no sales) */
function saveCL(mode,btn){
  const oldK=custKey(CL.orig),c=oldK?custRec(CL.orig):null,sales=oldK?custSales(CL.orig):[];
  if(mode==='delete'){if(sales.length)return toast('Customers with sales can’t be deleted');if(c)S.customers=S.customers.filter(x=>x!==c);commit();toast('Customer deleted');CL.newName=null;return clBack()}
  const name=String(CL.name||'').trim().replace(/\s+/g,' ');if(!name)return toast('Enter the customer’s name');
  const off=mode==='level-off',d=off?0:num(CL.disc);if(!off&&(d<0||d>100||!/^\s*\d*([.,]\d*)?\s*$/.test(CL.disc)))return toast('Discount must be between 0 and 100%');
  const ph=String(CL.phone||'').trim();if(ph&&normPhone(ph).length<7)return toast('Check the phone number');
  const em=String(CL.email||'').trim();if(em&&!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em))return toast('Check the email address');
  const note=String(CL.note||'').trim().slice(0,1000);
  const prices={};if(!off)for(const r of CL.prices){if(!r.pid)continue;if(!(num(r.price)>0))return toast(`Enter a price for ${label(prod(r.pid))}`);prices[r.pid]=r2(num(r.price))}
  const newK=custKey(name);
  if(newK!==oldK&&(custRec(name)||S.sales.some(s=>custKey(s.customer)===newK)))return toast(`There’s already a customer called ${name}`);
  const renamed=!!oldK&&name!==String(CL.orig).trim();
  if(renamed&&sales.length&&btn&&!armed(btn,`Tap again · also renames ${plural(sales.length,'sale')}`))return;
  const n=Object.keys(prices).length,keep=d>0||n>0||!!(ph||em||note)||!sales.length;
  if(!keep){if(c)S.customers=S.customers.filter(x=>x!==c)}
  else{const r=c||{id:uid(),createdAt:Date.now()};if(!c)S.customers.push(r);r.name=name;
    if(d>0)r.discountPct=r2(d);else delete r.discountPct;if(n)r.prices=prices;else delete r.prices;
    if(ph)r.phone=ph;else delete r.phone;if(em)r.email=em;else delete r.email;if(note)r.note=note;else delete r.note}
  if(renamed)sales.forEach(s=>s.customer=name);
  commit();toast(off?'Price level removed':CL.isNew?'Customer added':renamed&&sales.length?`Saved · renamed on ${plural(sales.length,'sale')}`:'Customer saved');
  CL.newName=name;clBack()}
function clBack(){const back=CL&&CL.back&&SF,oldK=CL?custKey(CL.orig):'',nn=CL?CL.newName:null;CL=null;
  if(back){if(nn&&oldK&&custKey(SF.customer)===oldK)SF.customer=nn;SF.levelKey=null;if(!SF.id)sfApplyLevel();else SF.levelKey=custKey(SF.customer);openSheet(SF.id?'Open order':'New sale',renderSF)}else closeSheet()}

/* ---------- Unpaid ---------- */
function vUnpaid(){
  const F=finance();const cs=customers(s=>ST(s)==='completed'&&!isPaid(s)).sort((a,b)=>b.owed-a.owed);
  return `${banner()}
  <div class="head"><div><h1>Unpaid</h1><p>Finished sales that haven’t been paid yet. Tap Mark as paid when the money comes in.</p></div></div>
  <div class="kpis">${kpi('Owed to you',cad(F.owed),'hl')}${kpi('Unpaid sales',F.unpaid.length)}${kpi('Customers',cs.length)}</div>
  <div class="list">${cs.length?cs.map(c=>`<div class="card"><div style="display:flex;gap:12px;align-items:center;padding:14px">
    <div class="avatar">${esc(initials(c.name))}</div><div class="sum-main"><b>${esc(c.name)}</b><small>${plural(c.sales.length,'unpaid sale')}</small></div>
    <div class="sum-amt" style="color:var(--bad)">${cad(c.owed)}</div></div>
    <div class="detail">${c.sales.map(saleRow).join('')}
    ${c.sales.length>1?`<div class="sale-actions"><button class="btn outline-red sm" data-act="pay-all" data-cust="${esc(c.name)}">Mark all ${c.sales.length} as paid</button></div>`:''}</div></div>`).join('')
    :empty('Nothing owed','Every finished sale has been paid. New sales show up here until you mark them paid.')}</div>`;
}

/* ---------- Inventory ---------- */
/* v4.7: which location the Inventory tab shows ('all' = every location added up) */
const invLoc=()=>S.invLoc!=='all'&&okLoc(S.invLoc)&&multiLoc()?S.invLoc:'all';
const invNums=(s,L)=>L==='all'?{on:s.onHand,pend:s.pending,av:s.available}:{on:atL(s,L),pend:num(s.pendAt[L]),av:freeL(s,L)};
function vInventory(){
  const F=finance(),L=invLoc();
  const lowN=sortedProducts().filter(p=>{const s=F.st.get(p.id);return s.bought+s.adjIn>0&&invNums(s,L).av<=3}).length;
  const unitsL=L==='all'?F.unitsOnHand:sum(sortedProducts(),p=>Math.max(0,atL(F.st.get(p.id),L))),pendL=L==='all'?F.pendingUnits:sum(sortedProducts(),p=>num(F.st.get(p.id).pendAt[L]));
  const valL=L==='all'?F.stockValue:sum(sortedProducts(),p=>{const s=F.st.get(p.id);return Math.max(0,atL(s,L))*s.avg});
  return `${banner()}
  <div class="head"><div><h1>Inventory</h1><p>Stock on hand. Items in open orders show as pending until pickup.${multiLoc()?' New purchases arrive at '+esc(locName(MAIN_LOC))+'.':''}</p></div>
  <div class="row"><button class="btn" data-act="add-item">+ Item</button>${multiLoc()?`<button class="btn" data-act="mv-open">Move stock</button>`:''}<button class="btn primary" data-act="adjust">Adjust stock</button></div></div>
  ${multiLoc()?`<div class="chips" role="group" aria-label="Location">${[['all','All locations'],...locs().map(l=>[l.id,l.name])].map(([k,l])=>`<button class="chip" data-act="inv-loc" data-v="${esc(k)}" aria-pressed="${L===k}">${esc(l)}</button>`).join('')}<button class="chip" data-act="loc-open" style="border-style:dashed">Edit locations</button></div>`
    :`<div class="chips"><button class="chip" data-act="loc-open" style="border-style:dashed">+ Add a location</button></div>`}
  <div class="kpis">${kpi(L==='all'?'Units on hand':`At ${esc(locName(L))}`,unitsL,'hl')}${kpi('Pending',pendL,'',pendL?'in open orders':'')}${kpi('Value at cost',cad(valL))}</div>
  <div class="toolbar"><input class="search" id="invQ" type="search" placeholder="Search items or batch #" value="${esc(S.invQ)}" aria-label="Search items or batch number">
  <div class="chips">${[['all','All'],['stock','In stock'],['low','Low / out'],['pending','Pending'],['short','Short / to order'],['reorder','Reorder'],['expiring','Expiring']].map(([k,l])=>`<button class="chip" data-act="invF" data-v="${k}" aria-pressed="${S.invF===k}">${l}</button>`).join('')}</div></div>
  <div class="inv" id="inv-list">${invList()}</div>
  ${lowN?`<div class="note">${plural(lowN,'item')} low or out of available stock${L==='all'?'':` at ${esc(locName(L))}`}.</div>`:''}
  ${(()=>{const n=expiringLots(F.st).length;return n?`<div class="note"><b>${n} ${n==1?'batch':'batches'}</b> in stock expired or expiring within ${EXP_SOON} days. Tap <b>Expiring</b> to see ${n==1?'it':'them'}.</div>`:''})()}
  ${moveLog()}
  ${adjLog()}`;
}
/* v5.6: reorder suggestions from the pace of the last 90 days of finished sales (and vials sold to Tristan).
   "Keep N weeks of stock" is a setting on this phone (localStorage); nothing is saved to the database. */
const RO_DAYS=90;
const roWeeks=()=>{try{const v=Math.round(num(localStorage.getItem('nova-ro-weeks')));return v>0?v:6}catch(_){return 6}};
const isoShift=(d,days)=>new Date(Date.parse(d)+days*864e5).toISOString().slice(0,10);
function reorderList(st){
  const t0=today(),since=isoShift(t0,-RO_DAYS),sold={};let first='';
  const take=(pid,q,d)=>{d=String(d||'');if(!d)return;if(!first||d<first)first=d;if(d>=since)sold[pid]=(sold[pid]||0)+q};
  S.sales.forEach(s=>{if(ST(s)!=='completed')return;(s.items||[]).forEach(i=>take(i.productId,num(i.qty),s.completedDate||s.date))});
  (S.loans||[]).forEach(l=>{if(l.dir==='out'&&l.kind==='buy')take(l.productId,num(l.qty),l.date)});
  const span=Math.min(RO_DAYS,Math.max(14,first?Math.round((Date.parse(t0)-Date.parse(first<since?since:first))/864e5):RO_DAYS)),W=roWeeks();
  const out=[];sortedProducts().forEach(p=>{const q=sold[p.id]||0;if(!q)return;const s=st.get(p.id),wk=q/span*7,av=s.onHand-s.pending,have=av+s.onOrder;
    const need=wk*W-have;if(need<=0)return;const kit=p.category==='peptide',n=kit?Math.ceil(need/KIT)*KIT:Math.ceil(need);
    out.push({p,q,wk,av,onOrder:s.onOrder,left:have/wk,n,kits:kit?n/KIT:0})});
  return{rows:out.sort((a,b)=>a.left-b.left),span,W}}
function reorderView(st){const R=reorderList(st);
  return `<div class="lineform"><div class="field"><span>Keep this many weeks of stock</span>${stepper(`<input id="ro-weeks" data-ro="weeks" inputmode="numeric" value="${R.W}" aria-label="Weeks of stock to keep">`,1,52)}</div>
    <div class="note">Based on what sold in the last ${plural(R.span,'day')}. Stock on order counts as stock you have. Peptides round up to whole kits.</div></div>
    <div id="ro-res">${reorderRows(R)}</div>`}
function reorderRows(R){if(!R.rows.length)return empty('Nothing to reorder','At your recent pace, everything is covered for '+plural(R.W,'week')+'.');
  return R.rows.map(r=>`<button class="item" data-act="product" data-id="${esc(r.p.id)}">${photoOf(r.p)?`<img class="thumb" src="${photoOf(r.p)}" alt="">`:`<span class="cap" style="background:${capColor(r.p)}"></span>`}
    <div class="sum-main"><b>${esc(label(r.p))}</b><small>${r.wk>=10?Math.round(r.wk):r.wk.toFixed(1)} a week · ${r.av} free${r.onOrder?` · ${r.onOrder} on order`:''} · ${r.left<=0?'<b style="color:var(--bad)">none left</b>':`about ${r.left<1?'under 1 week':plural(Math.floor(r.left),'week')} left`}</small></div>
    <div class="stock"><b>${r.kits?plural(r.kits,'kit'):r.n}</b><small>${r.kits?`${r.n} vials`:'to order'}</small></div></button>`).join('')}
function expiringView(st){const E=expiringLots(st);if(!E.length)return empty('Nothing expiring soon',`No batch in stock expires within ${EXP_SOON} days. Add expiry dates from a batch (tap it on the item) or when stock arrives.`);
  return `<div class="note">Batches in stock that are expired or expire within ${EXP_SOON} days. Sell these first.</div>`+E.map(({p,b,exp,days})=>`<button class="item" data-act="lot-open" data-pid="${esc(p.id)}" data-code="${esc(b.code)}"><span class="lotbadge">LOT</span>
    <div class="sum-main"><b>${esc(b.code)}${expPill(p.id,b.code)}</b><small>${esc(label(p))} · ${days<0?`expired ${plural(-days,'day')} ago`:days===0?'expires today':`${plural(days,'day')} left`}</small></div>
    <div class="stock"><b>${b.qty}</b><small>in stock</small></div></button>`).join('')}
function invList(){
  const st=stats(),q=S.invQ.trim().toLowerCase(),L=invLoc(),N=p=>invNums(st.get(p.id),L);
  if(S.invF==='reorder')return reorderView(st);
  if(S.invF==='expiring')return expiringView(st);
  let ps=sortedProducts().filter(p=>!q||label(p).toLowerCase().includes(q));
  if(S.invF==='stock')ps=ps.filter(p=>N(p).av>0);
  if(S.invF==='low')ps=ps.filter(p=>N(p).av<=3);
  if(S.invF==='pending')ps=ps.filter(p=>N(p).pend>0);
  if(S.invF==='short')ps=ps.filter(p=>N(p).av<0);
  // A single location lists only what's there (or set aside there); the rest are a tap away under All locations.
  let hid=0;if(L!=='all'){const n0=ps.length;ps=ps.filter(p=>{const n=N(p);return n.on!==0||n.pend>0});hid=n0-ps.length}
  const hidNote=hid?`<div class="note">${plural(hid,'item')} with none at ${esc(locName(L))} not listed. Tap All locations to see everything.</div>`:'';
  const lh=lotHits(q,st);
  if(!ps.length&&lh)return lh;
  if(!ps.length&&hid)return empty(`Nothing at ${esc(locName(L))} yet`,'Use Move stock to bring items here.');
  if(!ps.length)return S.products.length?empty('Nothing matches','Clear the search or filter.'):empty('No items yet','Add an item, or log a purchase and your stock appears here.');
  let last=null;
  return (lh||'')+ps.map(p=>{
    const s=st.get(p.id),n=N(p),[k,l]=status(n.av),never=s.bought+s.adjIn+s.borrowIn===0;
    const bkN=isPep(p.id)&&L==='all'?lotBook(p.id,st):null,nLots=bkN?bkN.lots.length:0,noteLots=bkN?bkN.lots.filter(b=>lotNote(p.id,b.code)).length:0;
    const split=multiLoc()&&L==='all'&&locs().some(x=>x.id!==MAIN_LOC&&atL(s,x.id))?locs().map(x=>`${esc(x.name)} ${atL(s,x.id)}`).join(' · '):'';
    const elsewhere=L!=='all'?locs().filter(x=>x.id!==L&&atL(s,x.id)).map(x=>`${atL(s,x.id)} at ${esc(x.name)}`).join(', '):'';
    let h='';if(p.category!==last){last=p.category;h=`<h2>${p.category==='peptide'?'Peptides':p.category==='bac'?'Bacteriostatic water':'Supplies & other'}</h2>`}
    return h+`<button class="item" data-act="product" data-id="${esc(p.id)}">${photoOf(p)?`<img class="thumb" src="${photoOf(p)}" alt="">`:`<span class="cap" style="background:${capColor(p)}"></span>`}
      <div class="sum-main"><b>${esc(p.name)} <span style="color:var(--muted);font-weight:500">${esc(p.strength||'')}</span></b>
      <small>${s.avg?`${cad(s.avg)} cost`:'No cost yet'} · ${num(p.price)?`sells ${cad(p.price)}`:'no sale price'}${s.personal&&L==='all'?` · ${s.personal} personal`:''}${s.onOrder&&(L==='all'||L===MAIN_LOC)?` · <b style="color:var(--warn)">${s.onOrder} on order</b>`:''}${s.lentOut&&L==='all'?` · ${s.lentOut} lent to ${PARTNER}`:''}${s.borrowIn&&L==='all'?` · ${s.borrowIn} borrowed from ${PARTNER}`:''}${nLots?` · ${nLots} batch${nLots==1?'':'es'}`:''}${noteLots?' <span class="pill lotnote">Batch note</span>':''}${split?`<br><b style="color:var(--fg);font-weight:600">${split}</b>`:''}${elsewhere?`<br>${elsewhere}`:''}</small></div>
      <div class="stock"><b>${n.on}</b>${never?(s.onOrder?'<span class="pill open">On order</span>':'<span class="pill neu">Not bought</span>'):`<span class="pill ${k}">${l}</span>`}${n.pend?`<span class="pend" style="${n.av<0?'color:var(--bad)':''}">${n.pend} pending · ${n.av<0?`short ${-n.av}`:`${n.av} free`}</span>`:''}</div></button>`}).join('')+hidNote;
}
/* v5.0: batch search — any batch # containing what's typed, with stock left and who received it */
function lotHits(q,st){const Q=normLot(q);if(Q.length<2)return'';const rows=[];
  sortedProducts().forEach(p=>{if(!isPep(p.id))return;const bk=lotBook(p.id,st);
    const codes=new Map(bk.all.map(b=>[b.code,b]));pLots(p).forEach(m=>{const c=normLot(m.code);if(c&&!codes.has(c))codes.set(c,{code:c,qty:0,sold:0})});
    codes.forEach(b=>{if(!isNA(b.code)&&b.code.includes(Q))rows.push({p,b})})});
  if(!rows.length)return'';
  // v5.6: names who received it right in the list (tap for dates, quantities and receipts)
  return `<h2>Batches matching “${esc(q.trim())}”</h2>`+rows.map(({p,b})=>{const cust=new Map();S.sales.forEach(s=>{if(ST(s)==='completed'&&(s.items||[]).some(i=>i.productId===p.id&&recLots(i).some(l=>normLot(l.code)===b.code))){const k=String(s.customer||'').trim();if(!cust.has(k.toLowerCase()))cust.set(k.toLowerCase(),k)}});
    if((S.loans||[]).some(l=>l.dir==='out'&&l.productId===p.id&&recLots(l).some(x=>normLot(x.code)===b.code)))cust.set('\u0000tri',PARTNER);
    const names=[...cust.values()],who=names.length?` · went to ${esc(names.slice(0,4).join(', '))}${names.length>4?` +${names.length-4} more`:''}`:' · not sold yet';
    return `<button class="item" data-act="lot-open" data-pid="${esc(p.id)}" data-code="${esc(b.code)}"><span class="lotbadge">LOT</span>
    <div class="sum-main"><b>${esc(b.code)}${lotNote(p.id,b.code)?' <span class="pill lotnote">Note</span>':''}${expPill(p.id,b.code)}</b><small>${esc(label(p))}${b.entered?` · entered ${esc(fmtDate(b.entered))}`:''}${b.sold?` · ${b.sold} sold`:''}${who}</small></div>
    <div class="stock"><b>${b.qty}</b><small>in stock</small></div></button>`}).join('')}
function moveLog(){
  const a=[...(S.moves||[])].sort(byDateDesc).slice(0,12);
  if(!a.length)return'';
  return `<h2>Recent stock moves</h2><div class="card"><div class="detail" style="border:0;background:var(--surface)"><div class="lines">${a.map(moveRow).join('')}</div></div></div>`;
}
const moveRow=m=>`<div class="line"><div>${esc(locName(m.from))} → ${esc(locName(m.to))}<small>${esc(fmtDate(m.date))} · ${(m.items||[]).map(i=>`${num(i.qty)} × ${esc(i.name||label(prod(i.productId)))}`).join(', ')}${m.note?' · '+esc(m.note):''}</small></div>
  <div class="row" style="flex-wrap:nowrap"><b class="money">${sum(m.items||[],i=>i.qty)}</b><button class="btn danger sm" data-act="del" data-col="moves" data-id="${esc(m.id)}">Undo</button></div></div>`;

/* ---------- v4.7: move stock between locations ---------- */
let MV=null;
function openMove(pid=''){if(!LOADED.has('moves')||!LOADED.has('locations'))return toast('Still loading — try again in a moment');
  const L=locIds(),from=okLoc(S.invLoc)?S.invLoc:MAIN_LOC,to=L.find(x=>x!==from)||MAIN_LOC;AF=null;
  MV={from,to,date:today(),note:'',pick:pid||'',qty:'1',lines:[]};openSheet('Move stock',renderMV)}
const mvNeed=(pid,skip=-1)=>sum(MV.lines.filter((l,i)=>l.pid===pid&&i!==skip),l=>l.qty);
function renderMV(){const st=stats(),pp=prod(MV.pick),s=pp?st.get(pp.id):null,have=s?atL(s,MV.from)-mvNeed(pp.id):0;
  body().innerHTML=`
  <div class="field"><span>From</span>${locSeg('mv-from',MV.from)}</div>
  <div class="field"><span>To</span>${locSeg('mv-to',MV.to)}</div>
  <h2>Items to move</h2>
  <div class="lineform">
    <div class="pick-row">${photoOf(pp)?`<img class="thumb" src="${photoOf(pp)}" alt="">`:''}<select class="inp" id="mv-pick" data-mv="pick" aria-label="Item">${mvOptions(st)}</select></div>
    <div class="grid2"><div class="field"><span>Qty (${unitWord(pp)}s)</span>${stepper(`<input id="mv-qty" data-mv="qty" inputmode="numeric" value="${esc(MV.qty)}" aria-label="Qty">`)}</div>
    <div class="field"><span>&nbsp;</span><button class="btn" data-act="mv-max" ${pp&&have>0?'':'disabled'}>All ${pp&&have>0?have:''}</button></div></div>
    ${pp?`<div class="${num(MV.qty)>have?'warn':'note'}">${Math.max(0,have)} at ${esc(locName(MV.from))}${MV.lines.some(l=>l.pid===pp.id)?' after the ones already added':''}${num(s.pendAt[MV.from])?` · ${num(s.pendAt[MV.from])} set aside there for open orders`:''}</div>`:''}
    <button class="btn teal" data-act="mv-add" ${MV.pick?'':'disabled'}>Add</button>
  </div>
  <div class="panel">${MV.lines.length?MV.lines.map((l,i)=>`<div class="cart-item"><div class="cart-head"><div class="cart-name">${photoOf(prod(l.pid))?`<img class="thumb sm" src="${photoOf(prod(l.pid))}" alt="">`:''}<div><b>${esc(label(prod(l.pid)))}</b><small>${atL(st.get(l.pid),MV.from)} at ${esc(locName(MV.from))}</small></div></div>
    <button class="x" data-act="mv-rm" data-i="${i}" aria-label="Remove">×</button></div>
    <div class="grid2 cart-ctrls"><div class="field"><span>Qty</span>${stepper(`<input class="inp" id="mv-lq-${i}" data-mvl="qty" data-i="${i}" inputmode="numeric" value="${esc(l.qty)}" aria-label="Quantity">`)}</div></div></div>`).join(''):`<div class="note">No items yet. Pick an item above and tap Add. You can move several at once.</div>`}</div>
  <div class="grid2"><label class="field"><span>Date</span><input type="date" id="mv-date" data-mv="date" value="${esc(MV.date)}"></label>
  <label class="field"><span>Note (optional)</span><input id="mv-note" data-mv="note" value="${esc(MV.note)}"></label></div>
  <div class="note">Moving stock doesn’t change any money figures. It only changes where the vials are.</div>
  <button class="btn primary block" data-act="mv-save">${MV.lines.length?`Move ${plural(sum(MV.lines,l=>l.qty),'item')} to ${esc(locName(MV.to))}`:'Move'}</button>`}
function mvOptions(st){const groups={peptide:'Peptides',bac:'BAC water',other:'Supplies & other'};let h=`<option value="">Choose an item…</option>`;
  for(const c of ['peptide','bac','other']){const ps=sortedProducts().filter(p=>(p.category||'peptide')===c);if(!ps.length)continue;
    h+=`<optgroup label="${groups[c]}">${ps.map(p=>`<option value="${esc(p.id)}" ${p.id===MV.pick?'selected':''}>${esc(label(p))} — ${Math.max(0,atL(st.get(p.id),MV.from)-mvNeed(p.id))} at ${esc(locName(MV.from))}</option>`).join('')}</optgroup>`}
  return h}
function saveMV(){if(!LOADED.has('moves'))return toast('Still loading — try again in a moment');
  if(MV.from===MV.to)return toast('Pick two different locations');
  const lines=MV.lines.filter(l=>num(l.qty)>0);if(!lines.length)return toast(MV.pick?'Tap Add to put the item on the list':'Add at least one item');
  if(lines.some(l=>Math.round(num(l.qty))!==num(l.qty)))return toast('Use whole numbers');
  const st=stats(),need={};lines.forEach(l=>need[l.pid]=(need[l.pid]||0)+num(l.qty));
  const over=Object.entries(need).filter(([pid,q])=>q>atL(st.get(pid),MV.from));
  if(over.length)return toast(`Not enough at ${locName(MV.from)}: ${over.map(([pid])=>`${label(prod(pid))} has ${Math.max(0,atL(st.get(pid),MV.from))}`).join(', ')}`);
  const items=Object.entries(need).map(([pid,q])=>({productId:pid,name:label(prod(pid)),qty:q}));
  S.moves.push({id:uid(),date:MV.date||today(),from:MV.from,to:MV.to,items,note:MV.note.trim(),createdAt:Date.now()});
  const n=sum(items,i=>i.qty),to=locName(MV.to);commit();closeSheet();toast(`Moved ${plural(n,'item')} to ${to}`)}

/* ---------- v4.7: add / rename / remove locations ---------- */
let LC=null;
/* The first time a location is edited, the built-in list (Home, Office) is saved, then the change. Never on load. */
const ownLocs=()=>{if(!(S.locations||[]).length)S.locations=clone(DEF_LOCS).map(l=>({...l,createdAt:Date.now()}));return S.locations};
const locUsed=id=>S.sales.some(x=>locOf(x)===id)||(S.loans||[]).some(x=>locOf(x)===id)||S.adjustments.some(x=>locOf(x)===id)||(S.counts||[]).some(x=>locOf(x)===id)||(S.moves||[]).some(m=>m.from===id||m.to===id);
function openLocs(){if(!LOADED.has('locations')||!LOADED.has('moves'))return toast('Still loading — try again in a moment');
  LC={names:Object.fromEntries(locs().map(l=>[l.id,l.name])),add:''};openSheet('Locations',renderLC)}
function renderLC(){const st=stats(),units=id=>sum(S.products,p=>atL(st.get(p.id),id));
  body().innerHTML=`<div class="note">Rename a location by typing over its name. New purchases always arrive at your main location; move them from there whenever you like.</div>
  <div class="panel"><div class="lines">${locs().map(l=>`<div class="line" style="align-items:center"><label class="field" style="flex:1;margin:0"><span>${l.id===MAIN_LOC?'Main location · purchases arrive here':`${units(l.id)} units here`}${l.id===MAIN_LOC?` · ${units(l.id)} units`:''}</span><input id="lc-${esc(l.id)}" data-lc="${esc(l.id)}" value="${esc(LC.names[l.id]??l.name)}"></label>
    ${l.id===MAIN_LOC?'':(locUsed(l.id)||units(l.id)?`<span class="note" style="max-width:90px;text-align:right">In use</span>`:`<button class="btn danger sm" data-act="lc-del" data-id="${esc(l.id)}">Remove</button>`)}</div>`).join('')}</div></div>
  <button class="btn primary block" data-act="lc-save">Save names</button>
  <h2>Add a location</h2>
  <div class="lineform"><label class="field"><span>Name</span><input id="lc-add" data-lcadd="1" value="${esc(LC.add)}" placeholder="e.g. Storage unit"></label>
  <button class="btn teal" data-act="lc-add">Add location</button></div>
  <div class="note">A location can be removed once nothing has ever been sold, lent, adjusted, counted or moved there.</div>`}
function saveLCNames(){const seen=new Set();
  for(const l of locs()){const n=String(LC.names[l.id]??l.name).trim();if(!n)return toast('A location needs a name');if(seen.has(n.toLowerCase()))return toast(`“${n}” is used twice`);seen.add(n.toLowerCase())}
  const changed=locs().filter(l=>String(LC.names[l.id]??l.name).trim()!==l.name);if(!changed.length)return toast('No changes');
  ownLocs().forEach(l=>{const n=String(LC.names[l.id]??l.name).trim();if(n!==l.name)l.name=n});commit();renderLC();toast('Locations saved')}
function addLC(){const n=String(LC.add).trim();if(!n)return toast('Type a name for the new location');
  if(locs().some(l=>l.name.trim().toLowerCase()===n.toLowerCase()))return toast(`You already have “${n}”`);
  const L=ownLocs();L.push({id:uid(),name:n,order:Math.max(0,...L.map(x=>num(x.order)))+1,createdAt:Date.now()});LC.add='';commit();renderLC();toast(`Added ${n}`)}
function delLC(id){if(id===MAIN_LOC||locUsed(id))return;const st=stats();if(S.products.some(p=>atL(st.get(p.id),id)))return toast('Move the stock out first');
  const nm=locName(id);S.locations=ownLocs().filter(l=>l.id!==id);delete LC.names[id];
  if(S.invLoc===id){S.invLoc='all';keepLoc('nova-inv-loc','all')}if(S.cntLoc===id){S.cntLoc=MAIN_LOC;keepLoc('nova-cnt-loc',MAIN_LOC)}
  commit();renderLC();toast(`Removed ${nm}`)}

function adjLog(){
  const a=[...S.adjustments].sort(byDateDesc).slice(0,12);
  if(!a.length)return'';
  return `<h2>Recent stock adjustments</h2><div class="card"><div class="detail" style="border:0;background:var(--surface)"><div class="lines">${a.map(adjRow).join('')}</div></div></div>`;
}
const adjRow=a=>`<div class="line"><div>${esc(a.name||label(prod(a.productId)))}<small>${esc(fmtDate(a.date))} · ${esc(REASONS[a.reason]||a.reason)}${multiLoc()?' · '+esc(locName(locOf(a))):''}${a.note?' · '+esc(a.note):''}</small></div>
  <div class="row" style="flex-wrap:nowrap"><b class="money" style="color:${num(a.qty)<0?'var(--bad)':'var(--good)'}">${num(a.qty)>0?'+':''}${num(a.qty)}</b><button class="btn danger sm" data-act="del" data-col="adjustments" data-id="${esc(a.id)}">Delete</button></div></div>`;

/* ---------- Tristan: his orders at cost, labelling, and lending both ways (v4.5) ---------- */
const DIR_LABEL={out:`${PARTNER} borrowed from me`,in:`I borrowed from ${PARTNER}`};
function triTotals(){
  const orders=S.purchases.map(p=>({p,t:triInfo(p)})).filter(x=>x.t);
  // v5.6: he owes only for what's been handed over and not paid; the rest is charged when it's handed over
  const handedOwed=sum(orders,x=>x.t.owed),notHanded=sum(orders,x=>x.t.left);
  const L=S.loans||[];
  const outBuyOwed=sum(L.filter(l=>l.dir==='out'&&l.kind==='buy'&&!l.paid),loanAmt),inBuyOwed=sum(L.filter(l=>l.dir==='in'&&l.kind==='buy'&&!l.paid),loanAmt);
  const vials=dir=>{const m={};L.filter(l=>l.dir===dir&&loanLeft(l)>0).forEach(l=>m[l.productId]=(m[l.productId]||0)+loanLeft(l));return m};
  return{orders,heOwes:handedOwed+outBuyOwed,notHanded,iOwe:inBuyOwed,heOwesV:vials('out'),iOweV:vials('in')};
}
function vTristan(){
  if(!LOADED.has('loans')&&!S.dbErr)return `${banner()}<div class="empty"><b>Loading…</b><p>Getting ${PARTNER}’s records.</p></div>`;
  const T=triTotals(),hv=Object.values(T.heOwesV).reduce((a,b)=>a+b,0),iv=Object.values(T.iOweV).reduce((a,b)=>a+b,0);
  const owedList=(m,empty1)=>{const e=Object.entries(m);return e.length?e.map(([pid,q])=>`<div class="line"><div>${esc(label(prod(pid)))}</div><b class="money">${q}</b></div>`).join(''):`<div class="note">${empty1}</div>`};
  const loans=loanGroups();
  return `${banner()}
  <div class="head"><div><h1>${PARTNER}</h1><p>His orders go through at cost and stay out of your stock and finances. Lending is tracked both ways.</p></div></div>
  <div class="kpis">${kpi(`${PARTNER} owes you`,cad(T.heOwes),'hl',T.notHanded?`+ ${cadS(T.notHanded)} not handed over yet`:'')}${kpi(`You owe ${PARTNER}`,cad(T.iOwe))}${kpi('Vials owed',`${hv} / ${iv}`,'',`he owes ${hv} · you owe ${iv}`)}</div>
  <div class="grid2"><button class="btn primary block" data-act="loan-new" data-dir="out">+ ${PARTNER} borrows from me</button><button class="btn block" data-act="loan-new" data-dir="in">+ I borrow from ${PARTNER}</button></div>
  <h2>Vials owed back (trades)</h2>
  <div class="grid2 tri-owed"><div class="panel"><b class="sub-h">${PARTNER} owes you</b><div class="lines">${owedList(T.heOwesV,'Nothing owed')}</div></div>
  <div class="panel"><b class="sub-h">You owe ${PARTNER}</b><div class="lines">${owedList(T.iOweV,'Nothing owed')}</div></div></div>
  <h2>His orders</h2>
  <div class="list">${T.orders.length?[...T.orders].sort((a,b)=>byDateDesc(a.p,b.p)).map(({p,t})=>cardTriOrder(p,t)).join(''):empty('No orders for '+PARTNER+' yet',`When you log a purchase, set any item to “For: ${PARTNER}”. It shows up here at cost.`)}</div>
  <h2>Lending</h2>
  <div class="list">${loans.length?loans.map(loanCard).join(''):empty('Nothing lent or borrowed yet','Use the buttons above when one of you borrows vials from the other.')}</div>`;
}
function cardTriOrder(p,t){
  const arrived=t.recv>=t.units,canHand=t.waiting>0;
  const money=r2(t.owed)?`<span class="pill unpaid">Owes ${cad(t.owed)}</span>`:t.hands.length||t.prepaid?'<span class="pill paid">Paid</span>':'<span class="pill neu">Nothing charged yet</span>';
  const st=(arrived?'':`<span class="pill open">${t.recv} of ${t.units} arrived</span> `)+(t.hand.length?(t.waiting?`<span class="pill open">${t.waiting} ready to hand over</span> `:(t.allHanded?'<span class="pill neu">All handed over</span> ':'')):(canHand?'<span class="pill open">Ready to hand over</span> ':''))+money;
  return `<details class="card"><summary><div class="avatar">${esc(initials(PARTNER))}</div>
    <div class="sum-main"><b>${esc(fmtDate(p.date))}${p.supplier?' · '+esc(p.supplier):''}</b><small>${esc(t.lines.map(lineName).join(', '))}</small><small class="pills">${st}</small></div>
    <div class="sum-amt">${cad(r2(t.owed)?t.owed:t.charged)}<small>${r2(t.owed)?'owed':t.hands.length?'charged':plural(t.units,'vial')}</small></div>${chev}</summary>
    <div class="detail"><div class="lines">
    ${t.lines.map(i=>`<div class="line"><div>${esc(lineName(i))}<small>${plural(lineUnits(i),unitWord(prod(i.productId)))} · ${cad(num(i.lineCAD)/(lineUnits(i)||1))} each</small><small class="pills">${recvPill(i)}</small></div><div class="money">${cad(i.lineCAD)}</div></div>`).join('')}
    <div class="line"><div>Shipping share<small>${pct(t.share*100)} of ${cad(p.shippingCAD)}</small></div><div class="money">${cad(t.ship)}</div></div>
    ${t.tax?`<div class="line"><div>Tax ${pct(t.taxPct)}<small>on his items + shipping share</small></div><div class="money">${cad(t.tax)}</div></div>`:''}
    <div class="line"><div>Order value<small>charged as it’s handed over</small></div><div class="money">${cad(t.items+t.ship+t.tax)}</div></div>
    ${t.hands.map(x=>`<div class="line"><div>Handed over ${esc(fmtDate(x.h.date))}<small>${plural(x.units,'vial')} ${cad(x.items+x.ship+x.tax)}${x.fee?` + ${num(x.h.labelled)} labelled × ${cad(num(x.h.rate??LABEL_RATE))}`:''}</small>
      <small class="pills">${x.paid?`<span class="pill paid">Paid${x.paidDate?' '+esc(fmtDate(x.paidDate)):''}</span>`:'<span class="pill unpaid">Unpaid</span>'}</small>
      <span class="row" style="margin-top:6px;gap:6px;flex-wrap:wrap"><button class="btn sm" data-act="tri-doc" data-id="${esc(p.id)}" data-h="${x.hi}">Receipt</button>
      ${x.paid?`<button class="btn ghost sm" data-act="tri-hunpay" data-id="${esc(p.id)}" data-h="${x.hi}">Mark unpaid</button>`:`<button class="btn teal sm" data-act="tri-hpay" data-id="${esc(p.id)}" data-h="${x.hi}">Mark paid</button>`}</span></div><div class="money">${cad(x.amount)}</div></div>`).join('')}
    ${t.hands.length?`<div class="line"><div><b>Charged so far</b><small>${cad(t.paidAmt)} paid</small></div><div class="money"><b>${cad(t.charged)}</b></div></div>`:''}
    ${r2(t.owed)?`<div class="line"><div><b>${PARTNER} owes</b></div><div class="money"><b>${cad(t.owed)}</b></div></div>`:''}
    ${r2(t.left)?`<div class="line"><div>Not handed over yet<small>${plural(Math.max(0,t.units-t.handedUnits),'vial')} · charged when handed over</small></div><div class="money">${cad(t.left)}</div></div>`:''}
    ${t.prepaid&&!t.allHanded?`<div class="note">This order was marked paid in full before hand-overs were charged one at a time, so the rest is already paid.</div>`:''}</div>
    <div class="sale-actions">${canHand?`<button class="btn teal sm" data-act="th-open" data-id="${esc(p.id)}">Hand over to ${PARTNER}</button>`:''}
    ${t.hands.filter(x=>!x.paid).length>1?`<button class="btn teal sm" data-act="tri-pay" data-id="${esc(p.id)}">Mark all hand-overs paid</button>`:''}
    ${t.hand.length?`<button class="btn danger sm" data-act="th-undo" data-id="${esc(p.id)}">Undo last hand-over</button>`:''}</div>
    ${!arrived?`<div class="note">${t.units-t.recv} still to arrive. Mark them received on the purchase (Purchases tab) when they come in.</div>`:''}</div></details>`;
}
/* v5.6: a lending entry with several items shows as one card with one receipt. Entries saved from v5.6 share a `grp` id; older ones
   are grouped when they were saved together (same direction, kind, date, note, location and paid flag, createdAt one apart). Nothing is written. */
function loanGroups(){
  const L=[...(S.loans||[])].sort((a,b)=>num(b.createdAt)-num(a.createdAt)),G=[],byGrp=new Map();
  const sig=l=>[l.dir,l.kind,l.date,l.note||'',locOf(l),l.kind==='buy'?!!l.paid:''].join('|');
  L.forEach(l=>{
    if(l.grp){let g=byGrp.get(l.grp);if(!g){byGrp.set(l.grp,g={grp:l.grp,items:[]});G.push(g)}g.items.push(l);return}
    const last=G[G.length-1],prev=last&&!last.grp&&last.items[last.items.length-1];
    if(prev&&sig(prev)===sig(l)&&num(prev.createdAt)-num(l.createdAt)===1){last.items.push(l);return}
    G.push({items:[l]})});
  G.forEach(g=>g.items.sort((a,b)=>num(b.createdAt)-num(a.createdAt)));
  return G.sort((a,b)=>byDateDesc(a.items[0],b.items[0]))}
const loanIds=g=>g.items.map(l=>l.id).join(',');
function loanCard(g){if(g.items.length===1)return loanRow(g.items[0]);
  const l0=g.items[0],buy=l0.kind==='buy',q=sum(g.items,l=>num(l.qty)),ids=loanIds(g),allPaid=g.items.every(l=>l.paid),anyPaid=g.items.some(l=>l.paid);
  const left=sum(g.items,loanLeft);
  const stat=buy?(allPaid?`<span class="pill paid">Paid${l0.paidDate?' '+esc(fmtDate(l0.paidDate)):''}</span>`:'<span class="pill unpaid">Unpaid</span>'):(left?`<span class="pill open">${left} owed back</span>`:'<span class="pill paid">All returned</span>');
  return `<div class="sale"><div class="sale-h"><span>${esc(fmtDate(l0.date))} · ${esc(DIR_LABEL[l0.dir]||'')} · ${plural(g.items.length,'item')}</span><span class="money">${buy?cad(sum(g.items,loanAmt)):plural(q,'vial')}</span></div>
    <div class="sale-items">${buy?'Bought at the agreed price':'Trade · give back the same'}${multiLoc()?` · ${l0.dir==='out'?'from':'into'} ${esc(locName(locOf(l0)))}`:''}${l0.note?`<br><small class="note">${esc(l0.note)}</small>`:''}</div>
    <div class="lines" style="margin:6px 0">${g.items.map(l=>{const p=prod(l.productId),lf=loanLeft(l),ret=loanRet(l);
      return `<div class="line"><div>${num(l.qty)} × ${esc(p?label(p):l.name||'Unknown item')}<small>${buy?`${cad(l.price)} each`:(lf?`${ret?`${ret} returned · `:''}${lf} owed back`:'all returned')}${(l.returns||[]).length&&multiLoc()?` · returned ${(l.returns||[]).map(r=>`${num(r.qty)} → ${esc(locName(r.loc||locOf(l)))}`).join(', ')}`:''}</small>
        <span class="row" style="margin-top:6px;gap:6px;flex-wrap:wrap">${!buy&&lf?`<button class="btn teal sm" data-act="ret-open" data-id="${esc(l.id)}">${l.dir==='out'?`${PARTNER} returned some`:'I returned some'}</button>`:''}<button class="btn sm" data-act="loan-edit" data-id="${esc(l.id)}">Edit</button><button class="btn danger sm" data-act="del" data-col="loans" data-id="${esc(l.id)}">Delete</button></span></div>
        <div class="money">${buy?cad(loanAmt(l)):num(l.qty)}</div></div>`}).join('')}</div>
    <div class="sale-actions">${stat}${buy?(allPaid?`<button class="btn ghost sm" data-act="loan-gunpay" data-ids="${esc(ids)}">Mark unpaid</button>`:`<button class="btn teal sm" data-act="loan-gpay" data-ids="${esc(ids)}">Mark ${anyPaid?'the rest ':''}paid</button>`):''}
    <span style="flex:1"></span><button class="btn sm" data-act="loan-doc" data-ids="${esc(ids)}">Receipt (JPEG)</button></div></div>`}
/* one JPEG for a lending entry (all its items) */
function loanDocModel(ids){const items=ids.map(id=>(S.loans||[]).find(x=>x.id===id)).filter(Boolean);if(!items.length)return null;
  const l0=items[0],buy=l0.kind==='buy',out=l0.dir==='out',q=sum(items,l=>num(l.qty)),ret=sum(items,loanRet),left=sum(items,loanLeft),tot=sum(items,loanAmt),paid=items.every(l=>l.paid);
  const rows=items.map(l=>({pid:l.productId,it:{productId:l.productId,name:l.name},qty:num(l.qty),each:buy?num(l.price):null,total:buy?loanAmt(l):null,sub:lotStr(recLots(l),l.qty,{receipt:true}),warn:buy?'':(loanLeft(l)?`${loanLeft(l)} still to give back`:'')}));
  return{title:buy?(out?'SALE RECEIPT':'PURCHASE RECORD'):(out?'LENDING RECORD':'BORROWING RECORD'),no:docNo(l0.id),noLabel:'Record #',date:l0.date,forLabel:buy?(out?'SOLD TO':'BOUGHT FROM'):(out?'LENT TO':'BORROWED FROM'),
    eachHead:buy?'PRICE EACH':'',rows,unitsTxt:plural(q,'vial'),why:buy?['At the price we agreed.']:['A trade: the same product','is given back.'],
    paid,paidDate:paid?l0.paidDate:null,statusTxt:buy?(paid?'':(out?'':'UNPAID')):(left?'TO BE RETURNED':'ALL RETURNED'),statusGood:!buy&&!left,
    lines:buy?[]:[['Vials',String(q)],['Returned so far',String(ret)],['Still to give back',String(left)]],showTotal:buy,total:tot,note:''}}
async function saveLoanDoc(ids,btn){const m=loanDocModel(ids);if(!m)return;if(btn)btn.disabled=true;
  try{const blob=await drawPartnerDoc(m);showDoc(blob,`Nova-${m.title.toLowerCase().replace(/\s+/g,'-')}-${slug(PARTNER)}-${m.date||today()}.jpg`,'tri')}catch(e){toast('Couldn’t make the image — try again')}finally{if(btn)btn.disabled=false}}
function loanRow(l){
  const p=prod(l.productId),q=num(l.qty),left=loanLeft(l),ret=loanRet(l);
  let stat='',acts='';
  if(l.kind==='buy'){stat=l.paid?`<span class="pill paid">Paid ${esc(fmtDate(l.paidDate))}</span>`:'<span class="pill unpaid">Unpaid</span>';
    acts=l.paid?`<button class="btn ghost sm" data-act="loan-unpay" data-id="${esc(l.id)}">Mark unpaid</button>`:`<button class="btn teal sm" data-act="loan-pay" data-id="${esc(l.id)}">Mark paid</button>`}
  else{stat=left?`<span class="pill open">${ret?`${ret} of ${q} returned · `:''}${left} owed back</span>`:'<span class="pill paid">All returned</span>';
    if(left)acts=`<button class="btn teal sm" data-act="ret-open" data-id="${esc(l.id)}">${l.dir==='out'?`${PARTNER} returned some`:`I returned some`}</button>`}
  return `<div class="sale"><div class="sale-h"><span>${esc(fmtDate(l.date))} · ${esc(DIR_LABEL[l.dir]||'')}</span><span class="money">${l.kind==='buy'?cad(loanAmt(l)):plural(q,'vial')}</span></div>
    <div class="sale-items">${q} × ${esc(p?label(p):l.name||'Unknown item')} · ${l.kind==='buy'?`bought at ${cad(l.price)} each`:'trade · give back the same'}${multiLoc()?` · ${l.dir==='out'?'from':'into'} ${esc(locName(locOf(l)))}`:''}${(l.returns||[]).length?`<br><small class="note">Returned: ${(l.returns||[]).map(r=>`${num(r.qty)} on ${esc(fmtDate(r.date))}${multiLoc()?` → ${esc(locName(r.loc||locOf(l)))}`:''}`).join(', ')}</small>`:''}${l.note?`<br><small class="note">${esc(l.note)}</small>`:''}</div>
    <div class="sale-actions">${stat}${acts}<span style="flex:1"></span><button class="btn sm" data-act="loan-doc" data-ids="${esc(l.id)}">Receipt</button><button class="btn sm" data-act="loan-edit" data-id="${esc(l.id)}">Edit</button><button class="btn danger sm" data-act="del" data-col="loans" data-id="${esc(l.id)}">Delete</button></div></div>`;
}
/* hand over to Tristan: asks how many vials are being labelled */
let TH=null;
function lastRate(){let r=LABEL_RATE,d='';S.purchases.forEach(p=>((p.tri&&p.tri.handed)||[]).forEach(h=>{if(String(h.date||'')>=d&&h.rate!=null){d=String(h.date||'');r=num(h.rate)}}));return r}
function triWaitingFor(p){const got={},gave={};pTriLines(p).forEach(i=>got[i.productId]=(got[i.productId]||0)+recvU(i));
  ((p.tri&&p.tri.handed)||[]).forEach(h=>Object.entries(h.units||{}).forEach(([k,v])=>gave[k]=(gave[k]||0)+num(v)));
  const ord={};pTriLines(p).forEach(i=>ord[i.productId]=(ord[i.productId]||0)+lineUnits(i));
  return Object.keys(ord).map(pid=>({pid,ordered:ord[pid],got:got[pid]||0,gave:gave[pid]||0,wait:Math.max(0,(got[pid]||0)-(gave[pid]||0))}))}
function openHand(id){const p=S.purchases.find(x=>x.id===id);if(!p)return;const w=triWaitingFor(p);
  TH={id,date:today(),units:Object.fromEntries(w.map(x=>[x.pid,String(x.wait)])),labelled:'',rate:String(lastRate()),step:'form'};openSheet(`Hand over to ${PARTNER}`,renderTH)}
/* v5.6: the sheet charges only the vials handed over now (+ their share of shipping and tax) and this hand-over's labelling */
function thCalc(){const p=S.purchases.find(x=>x.id===TH.id),t=p&&triInfo(p);if(!t)return{p,t};const units=sum(Object.values(TH.units),v=>Math.round(num(v)));
  const items=sum(Object.entries(TH.units),([pid,v])=>t.each(pid)*Math.max(0,Math.round(num(v)))),ship=t.items?t.ship*items/t.items:0,tax=t.items?t.tax*items/t.items:0;
  const fee=Math.round(num(TH.labelled))*num(TH.rate);return{p,t,units,items,ship,tax,fee,total:items+ship+tax+fee}}
function renderTH(){const c=thCalc();if(!c.p||!c.t)return closeSheet();const w=triWaitingFor(c.p);
  if(TH.step==='paid'){const t=triInfo(c.p),m=triDocModel(c.p,t.hand.length-1);body().innerHTML=`<div class="askpaid"><div class="ap-q">Handed over. Has <b>${PARTNER}</b> paid for these ${plural(m.units,'vial')}?</div>
    <div class="ap-amt">${cad(m.total)}</div>${r2(t.left)?`<div class="note" style="margin:-10px 0 14px">The other ${plural(Math.max(0,t.units-t.handedUnits),'vial')} are charged when you hand them over.</div>`:''}
    <button class="btn primary block" data-act="th-paid-yes">Yes, he’s paid</button>
    <button class="btn block" data-act="th-paid-no">Not yet</button></div>`;return}
  if(TH.step==='done'){const t=triInfo(c.p),hi=t.hand.length-1,m=triDocModel(c.p,hi);body().innerHTML=`<div class="okbox"><b>${PARTNER} · ${cad(m.total)} this hand-over</b><div>${plural(m.units,'vial')} handed over. ${t.hands[hi].paid?'This hand-over is marked <b>paid</b>.':`It shows in <b>${PARTNER} owes you</b> until you mark it paid.`}${r2(t.left)?` The rest is charged when you hand it over.`:''}</div></div>
    <button class="btn primary block" data-act="tri-doc" data-id="${esc(c.p.id)}" data-h="${hi}">Receipt for this hand-over (JPEG)</button>
    <button class="btn ghost block" data-act="close">Done</button>`;return}
  body().innerHTML=`<div class="note">${esc(fmtDate(c.p.date))}${c.p.supplier?' · '+esc(c.p.supplier):''} · His items at cost</div>
  <h2>What you’re handing over</h2>
  ${w.map(x=>`<div class="lineform"><b>${esc(label(prod(x.pid)))}</b><div class="note">${x.ordered} ordered · ${x.got} arrived · ${x.gave} handed over already</div>
    ${x.wait?`<div class="field"><span>Handing over now (up to ${x.wait})</span>${stepper(`<input id="th-u-${esc(x.pid)}" data-thu="${esc(x.pid)}" inputmode="numeric" value="${esc(TH.units[x.pid])}" aria-label="Handing over now">`,0,x.wait)}</div>`:`<div class="note">Nothing waiting to hand over.</div>`}</div>`).join('')}
  <h2>Labelling</h2>
  <div class="lineform"><div class="field"><span>How many vials are you labelling for him?</span>${stepper(`<input id="th-lab" data-th="labelled" inputmode="numeric" value="${esc(TH.labelled)}" placeholder="0" aria-label="Vials labelled">`,0)}</div>
  <div class="grid2"><label class="field"><span>Labelling per vial (CAD)</span><input id="th-rate" data-th="rate" inputmode="decimal" value="${esc(TH.rate)}"></label>
  <label class="field"><span>Date</span><input type="date" id="th-date" data-th="date" value="${esc(TH.date)}"></label></div>
  <div class="note">Labelling is counted as your income once ${PARTNER} pays for this hand-over.</div></div>
  <div class="totals" id="th-totals">${thTotals(c)}</div>
  <button class="btn primary block" data-act="th-save">Hand over</button>`}
function thTotals(c){return `<div class="line"><span>His vials handed over now · ${plural(c.units,'vial')} at cost</span><b class="money">${cad(c.items)}</b></div>
  <div class="line"><span>Their shipping share</span><b class="money">${cad(c.ship)}</b></div>
  ${c.t.tax?`<div class="line"><span>Their tax (${pct(c.t.taxPct)})</span><b class="money">${cad(c.tax)}</b></div>`:''}
  <div class="line"><span>Labelling now · ${Math.round(num(TH.labelled))} × ${cad(num(TH.rate))}</span><b class="money">${cad(c.fee)}</b></div>
  <div class="line grand"><span>${PARTNER} owes for this hand-over</span><span class="money">${cad(c.total)}</span></div>
  ${c.t.hands.length?`<div class="note">Earlier hand-overs: ${cad(c.t.charged)} charged · ${cad(c.t.paidAmt)} paid.</div>`:''}
  ${c.t.prepaid?`<div class="note">This order was already marked paid in full.</div>`:''}`}
function saveTH(){const c=thCalc();const w=Object.fromEntries(triWaitingFor(c.p).map(x=>[x.pid,x.wait]));
  const units={};for(const [pid,v] of Object.entries(TH.units)){if(!/^\s*\d*\s*$/.test(String(v)))return toast('Enter whole numbers of vials');const n=Math.round(num(v));if(n>(w[pid]||0))return toast(`Only ${w[pid]||0} × ${label(prod(pid))} waiting to hand over`);if(n>0)units[pid]=n}
  const n=sum(Object.values(units),v=>v);if(!n)return toast('Enter how many vials you’re handing over');
  if(!/^\s*\d*\s*$/.test(String(TH.labelled)))return toast('Labelling must be a whole number of vials');
  const lab=Math.round(num(TH.labelled));if(lab>n)return toast(`You can’t label more than the ${n} vials you’re handing over`);
  if(!(num(TH.rate)>=0))return toast('Enter the labelling price per vial');
  const p=c.p;p.tri=p.tri||{};p.tri.handed=[...(p.tri.handed||[]),{date:TH.date||today(),units,labelled:lab,rate:r2(num(TH.rate))}];
  commit();TH.step=p.tri.paid?'done':'paid';renderTH()}
/* v5.6: paid is set per hand-over (hi), or on every unpaid hand-over when hi is null. The order-level tri.paid isn't written any more. */
function setTriPaid(id,paid,hi){const p=S.purchases.find(x=>x.id===id);if(!p||!p.tri||!Array.isArray(p.tri.handed))return 0;const t=triInfo(p);let amt=0;
  t.hands.forEach(x=>{if(hi!=null&&x.hi!==hi)return;if(x.paid===paid)return;const h=p.tri.handed[x.hi];
    if(paid){h.paid=true;h.paidDate=today()}else{h.paid=false;delete h.paidDate}amt+=x.amount});
  commit();return amt}
/* lend / borrow. v4.9: a new entry can hold several items. Saving writes one loan record per item
   (same shape as before), so stock, money, returns, Excel and backups work exactly as they did. */
let LN=null,RT=null;
const lnBlank=()=>({pid:'',qty:'1',price:'',lot:''});
function openLoan(dir,id){const l=id?(S.loans||[]).find(x=>x.id===id):null;
  const lk=l?recLots(l):[],lot0=!l?'':lk.length>1?'__keep':lk.length?lk[0].code:'__u';
  LN=l?{id:l.id,dir:l.dir,lines:[{pid:l.productId,qty:String(num(l.qty)),price:l.price!=null?String(l.price):'',lot:lot0}],kind:l.kind,paid:!!l.paid,date:l.date,note:l.note||'',loc:locOf(l)}
    :{id:null,dir,lines:[lnBlank()],kind:'trade',paid:false,date:today(),note:'',loc:memLoc('nova-loan-loc')};
  openSheet(l?'Edit':(dir==='out'?`${PARTNER} borrows from me`:`I borrow from ${PARTNER}`),renderLN)}
/* v5.1: batches for a loan line, worked out as if the loan being edited weren't saved yet */
function lnBook(pid){const ex=LN.id?(S.loans||[]).find(x=>x.id===LN.id):null,ix=ex?S.loans.indexOf(ex):-1;if(ix>=0)S.loans.splice(ix,1);try{return lotBook(pid)}finally{if(ix>=0)S.loans.splice(ix,0,ex)}}
function lnLotField(l,i){if(LN.dir!=='out'||!isPep(l.pid))return'';const bk=lnBook(l.pid),o=lotOpts(bk).map(b=>[b.code||'__u',optLabel(b,l.pid)]);
  const ex=LN.id?(S.loans||[]).find(x=>x.id===LN.id):null;
  if(l.lot==='__keep'&&ex)o.unshift(['__keep','As saved: '+lotStr(ex.lots,ex.qty).replace(/^Lots? /,'')]);
  if(o.length===1&&!l.lot)l.lot=o[0][0];
  const opts=o.length>1?[['','Choose which batch…'],...o]:o.length?o:[['','None in stock']];if(!opts.some(x=>x[0]===l.lot))l.lot='';
  const n=l.lot&&l.lot!=='__u'&&l.lot!=='__keep'?lotNote(l.pid,l.lot):'';
  return `<label class="field"><span>Batch</span><select class="inp" id="ln-lot-${i}" data-lnl="lot" data-i="${i}">${opts.map(([v,t])=>`<option value="${esc(v)}" ${l.lot===v?'selected':''}>${esc(t)}</option>`).join('')}</select></label>
    ${n?`<div class="lothint"><span class="pill lotnote">Note</span> ${esc(n)}</div>`:''}`}
/* vials of this product on the other lines of the form */
const lnOthers=(pid,skip)=>sum(LN.lines.filter((x,j)=>x.pid===pid&&j!==skip),x=>num(x.qty));
function lnFree(st,pid){const s=st.get(pid);
  const own=LN.id?(S.loans||[]).find(x=>x.id===LN.id):null,ownOut=own&&own.dir==='out'&&own.productId===pid&&locOf(own)===LN.loc?(own.kind==='buy'?num(own.qty):loanLeft(own)):0;
  return (s?freeL(s,LN.loc):0)+ownOut}
function lnLine(l,i,st){const p=prod(l.pid),s=p?st.get(p.id):null,many=LN.lines.length>1;
  const free=p?lnFree(st,p.id)-lnOthers(p.id,i):0;
  return `<div class="lineform">
    ${many?`<div class="top-row"><b style="flex:1">Item ${i+1}</b><button class="x" data-act="ln-rm" data-i="${i}" aria-label="Remove item ${i+1}">×</button></div>`:''}
    <div class="pick-row">${photoOf(p)?`<img class="thumb" src="${photoOf(p)}" alt="">`:''}<select class="inp" id="ln-pid-${i}" data-lnl="pid" data-i="${i}" aria-label="Item">${productOptions(l.pid)}</select></div>
    ${p&&LN.dir==='out'?`<div class="${num(l.qty)>free?'warn':'note'}">${Math.max(0,free)} available ${multiLoc()?`at ${esc(locName(LN.loc))}`:'in your stock'}${lnOthers(p.id,i)?' after the other lines':''}${multiLoc()?(o=>o?`<br>${o}`:'')(locs().filter(x=>x.id!==LN.loc&&atL(s,x.id)>0).map(x=>`${esc(x.name)} has ${atL(s,x.id)}`).join(' · ')):''}</div>`:''}
    <div class="grid2"><div class="field"><span>Vials</span>${stepper(`<input id="ln-qty-${i}" data-lnl="qty" data-i="${i}" inputmode="numeric" value="${esc(l.qty)}" aria-label="Vials">`)}</div>
    ${LN.kind==='buy'?`<label class="field"><span>Price per vial (CAD)</span><input id="ln-price-${i}" data-lnl="price" data-i="${i}" inputmode="decimal" value="${esc(l.price)}" placeholder="0.00"></label>`:''}</div>
    ${p?lnLotField(l,i):''}</div>`}
function renderLN(){const st=stats(),n=LN.lines.filter(l=>l.pid).length;
  body().innerHTML=`
  <div class="seg" role="group" aria-label="Direction" style="display:grid">${[['out',`${PARTNER} borrows from me`],['in',`I borrow from ${PARTNER}`]].map(([v,lb])=>`<button data-act="ln-set" data-k="dir" data-v="${v}" aria-pressed="${LN.dir===v}">${lb}</button>`).join('')}</div>
  ${multiLoc()?`<h2>${LN.dir==='out'?'Vials come from':'Vials go to'}</h2>${locSeg('ln-loc',LN.loc)}`:''}
  <h2>How it’s settled</h2>
  <div class="seg" role="group" aria-label="Trade or purchase" style="display:grid">${[['trade','Trade · give back the same'],['buy','Purchase · agreed price']].map(([v,lb])=>`<button data-act="ln-set" data-k="kind" data-v="${v}" aria-pressed="${LN.kind===v}">${lb}</button>`).join('')}</div>
  <h2>${LN.id?'Item':'Items'}</h2>
  ${LN.lines.map((l,i)=>lnLine(l,i,st)).join('')}
  ${LN.id?'':`<button class="btn block" data-act="ln-add">+ Add another item</button>`}
  ${LN.kind==='buy'?`<div class="lineform"><div class="seg" role="group" aria-label="Paid">${[[true,'Paid'],[false,'Not paid yet']].map(([v,lb])=>`<button data-act="ln-paid" data-v="${v}" aria-pressed="${LN.paid===v}">${lb}</button>`).join('')}</div>
    <div class="totals" id="ln-totals">${lnTotals()}</div></div>`
  :`<div class="note">${LN.dir==='out'?`${PARTNER} will give you back the same number of the same product. Until then it shows as owed to you, and the vials are out of your stock.`:`You’ll give ${PARTNER} back the same number of the same product. Until then it shows as owed to him. The vials are in your stock meanwhile.`}</div>`}
  <div class="grid2"><label class="field"><span>Date</span><input type="date" id="ln-date" data-ln="date" value="${esc(LN.date)}"></label>
  <label class="field"><span>Note (optional)</span><input id="ln-note" data-ln="note" value="${esc(LN.note)}"></label></div>
  <button class="btn primary block" data-act="ln-save">${LN.id?'Save changes':n>1?`Save ${n} items`:'Save'}</button>`}
function lnTotals(){const ls=LN.lines.filter(l=>l.pid),tot=sum(ls,l=>num(l.qty)*num(l.price));
  if(LN.dir==='in')return `<div class="line grand"><span>You pay ${PARTNER}</span><span class="money">${cad(tot)}</span></div><div class="note">This price becomes your cost for these vials.</div>`;
  const st=stats(),cost=sum(ls,l=>num(l.qty)*st.get(l.pid).avg),pl=tot-cost,one=ls.length===1?ls[0]:null;
  return `<div class="line"><span>${PARTNER} pays you</span><b class="money">${cad(tot)}</b></div><div class="line"><span>Your cost${one?` (${num(one.qty)} × ${cad(st.get(one.pid).avg)})`:''}</span><b class="money">${cad(cost)}</b></div>
  <div class="line grand"><span>${pl>=0?'Profit':'Loss'}</span><span class="money" style="color:${r2(pl)<0?'var(--bad)':'var(--good)'}">${cad(pl)}</span></div><div class="note">Counted in your Financials once it’s marked paid.</div>`}
function saveLN(){if(!LOADED.has('loans'))return toast('Still loading — try again in a moment');
  const many=LN.lines.length>1,nm=i=>many?`Item ${i+1}: `:'';
  /* extra lines left on "Choose an item…" are skipped */
  const lines=LN.lines.map((l,i)=>({...l,i})).filter((l,_,a)=>l.pid||a.length===1);
  if(!lines.length||!lines[0].pid)return toast(many?'Choose at least one item':'Choose an item');
  for(const l of lines){const q=num(l.qty);if(!(q>0)||Math.round(q)!==q)return toast(nm(l.i)+'Enter a whole number of vials');
    if(LN.kind==='buy'&&!(num(l.price)>=0&&String(l.price).trim()!==''))return toast(nm(l.i)+'Enter the price you agreed')}
  const ex=LN.id?(S.loans||[]).find(x=>x.id===LN.id):null;
  if(ex&&ex.kind==='trade'&&LN.kind==='trade'&&num(lines[0].qty)<loanRet(ex))return toast(`${loanRet(ex)} have already been returned`);
  // v5.1: vials going to Tristan come from the batch you choose (no automatic pick when there's more than one)
  const lotOf={};if(LN.dir==='out'){const tot={};
    for(const l of lines){if(!isPep(l.pid))continue;const bk=lnBook(l.pid),o=lotOpts(bk);let v=l.lot||'';
      if(v==='__keep'&&ex&&ex.productId===l.pid&&num(ex.qty)===num(l.qty)){lotOf[l.i]=clone(ex.lots);continue}
      if(v===''||v==='__keep'){if(o.length>1){const el=$('#ln-lot-'+l.i);el&&el.focus();return toast(nm(l.i)+'Choose which batch')}v=o.length?(o[0].code||'__u'):'__u'}
      const code=v==='__u'?'':normLot(v),k=l.pid+'|'+code;tot[k]=(tot[k]||0)+num(l.qty);const have=lotHave(bk,code);
      if(tot[k]>have)return toast(nm(l.i)+`Only ${have} left in ${code?'batch '+code:'stock with no batch #'}${have?' — add another item line for the rest from a different batch':''}`);
      lotOf[l.i]=code?[{code,qty:num(l.qty)}]:[]}}
  const loc=okLoc(LN.loc)?LN.loc:MAIN_LOC,now=Date.now();keepLoc('nova-loan-loc',loc);
  const grp=!ex&&lines.length>1?String(now):(ex&&ex.grp)||null; // v5.6: items saved together share a group id
  lines.forEach((l,k)=>{
    const doc={id:ex?LN.id:uid(),dir:LN.dir,productId:l.pid,name:label(prod(l.pid)),qty:num(l.qty),kind:LN.kind,loc,date:LN.date||today(),note:LN.note.trim(),createdAt:ex?.createdAt||now-k};if(grp)doc.grp=grp;
    if(lotOf[l.i]&&lotOf[l.i].length)doc.lots=lotOf[l.i];
    if(LN.kind==='buy'){doc.price=r2(num(l.price));doc.paid=!!LN.paid;doc.paidDate=LN.paid?(ex&&ex.paid&&ex.paidDate?ex.paidDate:today()):null}
    else doc.returns=ex&&ex.returns?ex.returns:[];
    if(ex){Object.keys(ex).forEach(k=>delete ex[k]);Object.assign(ex,doc)}else S.loans.push(doc)});
  commit();closeSheet();toast(lines.length>1?`Saved ${lines.length} items`:'Saved')}
function openRet(id){const l=(S.loans||[]).find(x=>x.id===id);if(!l)return;RT={id,qty:String(loanLeft(l)),date:today(),loc:okLoc(locOf(l))?locOf(l):MAIN_LOC};
  openSheet(l.dir==='out'?`${PARTNER} returned vials`:`I returned vials`,renderRT)}
function renderRT(){const l=(S.loans||[]).find(x=>x.id===RT.id);if(!l)return closeSheet();const here=esc(locName(RT.loc));
  body().innerHTML=`<div class="note">${num(l.qty)} × ${esc(label(prod(l.productId)))} · ${loanLeft(l)} still owed back</div>
  ${multiLoc()?`<h2>${l.dir==='out'?'Where are you putting them?':'Where are you taking them from?'}</h2>${locSeg('rt-loc',RT.loc)}${l.dir==='in'?`<div class="note">${Math.max(0,atL(stats().get(l.productId),RT.loc))} at ${here}</div>`:''}`:''}
  <div class="grid2"><div class="field"><span>Vials returned</span>${stepper(`<input id="rt-qty" data-rt="qty" inputmode="numeric" value="${esc(RT.qty)}" aria-label="Vials returned">`,1,loanLeft(l))}</div>
  <label class="field"><span>Date</span><input type="date" id="rt-date" data-rt="date" value="${esc(RT.date)}"></label></div>
  <div class="note">${l.dir==='out'?`Returned vials go back into your stock${multiLoc()?` at ${here}`:''}.`:`Returned vials come out of your stock${multiLoc()?` at ${here}`:''}.`}</div>
  <button class="btn primary block" data-act="rt-save">Save</button>`}
function saveRT(){const l=(S.loans||[]).find(x=>x.id===RT.id);if(!l)return closeSheet();const q=num(RT.qty);
  if(!(q>0)||Math.round(q)!==q)return toast('Enter a whole number of vials');if(q>loanLeft(l))return toast(`Only ${loanLeft(l)} owed back`);
  if(l.dir==='in'&&multiLoc()&&q>atL(stats().get(l.productId),RT.loc))return toast(`Only ${Math.max(0,atL(stats().get(l.productId),RT.loc))} at ${locName(RT.loc)}`);
  const loc=okLoc(RT.loc)?RT.loc:MAIN_LOC;l.returns=[...(l.returns||[]),{date:RT.date||today(),qty:q,loc}];commit();closeSheet();
  toast((multiLoc()?`${q} ${l.dir==='out'?'into':'from'} ${locName(loc)} · `:'')+(loanLeft(l)?`${loanLeft(l)} still owed back`:'All returned'))}

/* ---------- Inventory check: count the shelf and compare (v4.5) ---------- */
let CT=null;
/* v4.7: counts are per location. Tristan's waiting vials arrive with the purchase, so they sit at Home (the main location). */
const cntLoc=()=>okLoc(S.cntLoc)?S.cntLoc:MAIN_LOC;
function shelf(pid,loc=MAIN_LOC,st=stats(),w=triWaitingBy()){const s=st.get(pid),yours=atL(s,loc),tri=loc===MAIN_LOC?(w[pid]||0):0;return{s,loc,yours,tri,expect:yours+tri}}
const lastCount=(pid,loc=MAIN_LOC)=>(S.counts||[]).filter(c=>c.productId===pid&&locOf(c)===loc).sort(byDateDesc)[0];
const diffTxt=d=>d===0?'<span class="pill paid">Match ✓</span>':d<0?`<span class="pill unpaid">${-d} short</span>`:`<span class="pill open">${d} over</span>`;
function vCount(){
  if((!LOADED.has('counts')||!LOADED.has('moves')||!LOADED.has('locations'))&&!S.dbErr)return `${banner()}<div class="empty"><b>Loading…</b><p>Getting your past counts.</p></div>`;
  const st=stats(),w=triWaitingBy(),q=S.cntQ.trim().toLowerCase(),L=cntLoc();
  const ps=sortedProducts().filter(p=>!q||label(p).toLowerCase().includes(q));
  const hist=[...(S.counts||[])].filter(c=>!multiLoc()||locOf(c)===L).sort(byDateDesc).slice(0,40);
  return `${banner()}
  <div class="head"><div><h1>Inventory check</h1><p>${multiLoc()?'Pick where you are, then an item. Count what’s on the shelf there and compare it with what the Dashboard says.':'Pick an item, count what’s on your shelf, and compare it with what the Dashboard says.'}</p></div></div>
  ${multiLoc()?`<div class="chips" role="group" aria-label="Location">${locs().map(l=>`<button class="chip" data-act="cnt-loc" data-v="${esc(l.id)}" aria-pressed="${L===l.id}">${esc(l.name)}</button>`).join('')}</div>`:''}
  <div class="toolbar"><input class="search" id="cntQ" type="search" placeholder="Search items" value="${esc(S.cntQ)}" aria-label="Search items"></div>
  <div class="inv" id="cnt-list">${cntList(ps,st,w)}</div>
  <h2>Past checks${multiLoc()?` · ${esc(locName(L))}`:''}</h2>
  ${hist.length?`<div class="card"><div class="detail" style="border:0;background:var(--surface)"><div class="lines">${hist.map(countRow).join('')}</div></div></div>`:`<div class="note">No counts yet. Each check is saved here with its date.</div>`}`;
}
function cntList(ps,st=stats(),w=triWaitingBy()){
  if(!ps.length)return empty('Nothing matches','Clear the search.');const L=cntLoc();
  return ps.map(p=>{const x=shelf(p.id,L,st,w),lc=lastCount(p.id,L);
    return `<button class="item" data-act="cnt-open" data-id="${esc(p.id)}">${photoOf(p)?`<img class="thumb" src="${photoOf(p)}" alt="">`:`<span class="cap" style="background:${capColor(p)}"></span>`}
      <div class="sum-main"><b>${esc(p.name)} <span style="color:var(--muted);font-weight:500">${esc(p.strength||'')}</span></b>
      <small>${lc?`Last counted ${esc(fmtDate(lc.date))} · ${num(lc.diff)===0?'matched':num(lc.diff)<0?`${-num(lc.diff)} short`:`${num(lc.diff)} over`}`:'Not counted yet'}</small></div>
      <div class="stock"><b>${x.expect}</b><span class="pend" style="color:var(--muted)">${multiLoc()?`at ${esc(locName(L))}`:'on the shelf'}${x.tri?` · ${x.tri} ${PARTNER}’s`:''}</span></div></button>`}).join('')}
const countRow=c=>`<div class="line"><div>${esc(c.name||label(prod(c.productId)))}<small>${esc(fmtDate(c.date))}${multiLoc()?' · '+esc(locName(locOf(c))):''} · counted ${num(c.counted)}, Dashboard said ${num(c.expected)}${num(c.triWaiting)?` (incl. ${num(c.triWaiting)} ${PARTNER}’s)`:''}${num(c.diff)?(c.updated?' · stock updated':' · stock left as is'):''}</small></div>
  <div class="row" style="flex-wrap:nowrap">${diffTxt(num(c.diff))}<button class="btn danger sm" data-act="del" data-col="counts" data-id="${esc(c.id)}">Delete</button></div></div>`;
function openCount(pid){if(!LOADED.has('moves'))return toast('Still loading — try again in a moment');AF=null;CT={pid,counted:'',date:today(),step:'count',loc:cntLoc()};openSheet('Count '+label(prod(pid)),renderCT)}
function renderCT(){const p=prod(CT.pid);if(!p)return closeSheet();const x=shelf(p.id,CT.loc),s=x.s,here=multiLoc()?` at ${esc(locName(CT.loc))}`:'';
  const n=num(CT.counted),has=String(CT.counted).trim()!=='',d=has?n-x.expect:0;
  if(CT.step==='ask'){const to=n-x.tri;body().innerHTML=`<div class="askpaid"><div class="ap-q">You counted <b>${n}</b>, the Dashboard says <b>${x.expect}</b> (${d<0?`${-d} short`:`${d} over`}).<br>Update your inventory?</div>
    <div class="ap-amt">${x.yours} → ${to}</div>
    <div class="note" style="text-align:center">Your stock of ${esc(label(p))}${here} goes from ${x.yours} to ${to}${x.tri?` (the other ${x.tri} on the shelf are ${PARTNER}’s)`:''}. It’s saved as a stock adjustment: Recount / correction.</div>
    ${to<0?`<div class="warn">That’s below zero: fewer on the shelf than ${PARTNER}’s ${x.tri} waiting vials.</div>`:''}
    <button class="btn primary block" data-act="ct-yes">Yes, update to ${to}</button>
    <button class="btn block" data-act="ct-no">No, keep it as it is</button>
    <button class="btn ghost block" data-act="ct-back">Back</button></div>`;return}
  const pend=num(s.pendAt[CT.loc]),others=multiLoc()?locs().filter(l=>l.id!==CT.loc&&atL(s,l.id)).map(l=>`${atL(s,l.id)} at ${esc(l.name)}`):[];
  body().innerHTML=`${multiLoc()?`<h2>Where are you counting?</h2>${locSeg('ct-loc',CT.loc)}`:''}
  ${photoOf(p)?`<img class="hero-vial" src="${photoOf(p)}" alt="${esc(label(p))} vial" style="max-width:180px">`:''}
  <h2>What the Dashboard says</h2>
  <div class="eq">${ln('',`Your stock${multiLoc()?here:' on hand'}`,String(x.yours))}${x.tri?ln('+',`${PARTNER}’s vials waiting to hand over`,String(x.tri)):''}${ln('=',`Expected on the shelf${here}`,String(x.expect),1)}</div>
  <div class="note">${pend?`${pend} of yours${here} are set aside for open orders (still on the shelf). `:''}${others.length?`Not counted here: ${others.join(', ')}. `:''}${s.lentOut?`${s.lentOut} lent to ${PARTNER} (not on the shelf). `:''}${s.borrowIn?`${s.borrowIn} borrowed from ${PARTNER} are included. `:''}${s.onOrder&&CT.loc===MAIN_LOC?`${s.onOrder} still on order (not arrived). `:''}</div>
  <h2>Your count</h2>
  <div class="lineform"><div class="grid2"><div class="field"><span>How many are on the shelf?</span>${stepper(`<input id="ct-n" data-ct="counted" inputmode="numeric" value="${esc(CT.counted)}" placeholder="0" aria-label="Counted on the shelf">`,0)}</div>
  <label class="field"><span>Date</span><input type="date" id="ct-date" data-ct="date" value="${esc(CT.date)}"></label></div>
  <div id="ct-diff">${ctDiff(x)}</div></div>
  <button class="btn primary block" data-act="ct-save">Save count</button>
  ${(S.counts||[]).some(c=>c.productId===p.id)?`<h2>Past checks</h2><div class="panel"><div class="lines">${(S.counts||[]).filter(c=>c.productId===p.id&&(!multiLoc()||locOf(c)===CT.loc)).sort(byDateDesc).slice(0,10).map(countRow).join('')}</div></div>`:''}`}
function ctDiff(x){const has=String(CT.counted).trim()!=='';if(!has)return '<div class="note">Type your count to compare.</div>';const d=num(CT.counted)-x.expect;
  return `<div class="row">${diffTxt(d)}<span class="note">${d===0?'Your count matches the Dashboard.':d<0?`${-d} fewer than the Dashboard says.`:`${d} more than the Dashboard says.`}</span></div>`}
function saveCT(update){if(!LOADED.has('counts'))return toast('Still loading — try again in a moment');
  const p=prod(CT.pid),x=shelf(CT.pid,CT.loc);const raw=String(CT.counted).trim();
  if(!/^\d+$/.test(raw))return toast('Enter the number you counted');
  const n=+raw,d=n-x.expect;
  if(d!==0&&update===undefined){CT.step='ask';return renderCT()}
  const rec={id:uid(),date:CT.date||today(),productId:p.id,name:label(p),loc:x.loc,counted:n,expected:x.expect,yours:x.yours,triWaiting:x.tri,diff:d,updated:!!(d&&update),createdAt:Date.now()};
  if(d&&update){const a={id:uid(),productId:p.id,name:label(p),qty:d,reason:'recount',loc:x.loc,date:rec.date,note:'Inventory count',createdAt:Date.now()};S.adjustments.push(a);rec.adjId=a.id}
  S.counts.push(rec);commit();closeSheet();toast(d===0?'Count saved · matches ✓':update?`Count saved · ${multiLoc()?locName(x.loc)+' ':''}stock updated to ${x.yours+d}`:'Count saved · stock left as is')}

/* ---------- Financials ---------- */
/* v5.6: profit by product, sortable (the choice is kept on this phone) */
const PROF_SORTS=[['profit','Profit'],['rev','Revenue'],['margin','Margin'],['unit','Per vial'],['sold','Sold']];
const profSort=()=>{try{const v=localStorage.getItem('nova-prof-sort');return PROF_SORTS.some(x=>x[0]===v)?v:'profit'}catch(_){return'profit'}};
function profRows(rows){const k=profSort(),f={profit:r=>r.profit,rev:r=>r.s.revPaid,margin:r=>r.s.revPaid?r.profit/r.s.revPaid:-Infinity,unit:r=>r.s.soldPaid?r.profit/r.s.soldPaid:-Infinity,sold:r=>r.s.soldPaid}[k];
  return [...rows].sort((a,b)=>f(b)-f(a)||label(a.p).localeCompare(label(b.p)))}
function vFinancials(){
  const F=finance();
  const sign=v=>r2(v)<0?'neg':'';
  const mx=Math.max(1,...F.months.slice(0,12).map(m=>Math.max(m.r,m.e)));
  return `${banner()}
  ${backupNag()}
  <div class="head"><div><h1>Financials</h1><p>Tap any figure to see how it’s worked out.</p></div><span class="cadtag">All amounts in CAD</span></div>
  <button class="netcard ${sign(F.net)}" data-act="explain" data-k="net"><span>Net profit</span><b>${cad(F.net)}</b>
    <i>${F.revenue?`${pct(F.netMargin)} of paid sales · `:''}paid sales − cost of vials sold${r2(F.labelIncome)?' + labelling':''} − stock used or lost</i></button>
  <div class="kpis k4">
    ${tile('revenue','Revenue',cad(F.revenue),'hl',F.discounts?`after ${cadS(F.discounts)} discounts`:'paid sales')}
    ${tile('cogs','Cost of goods sold',cad(F.cogs),'',`${plural(F.soldPaidUnits,'unit')} sold`)}
    ${tile('gross','Gross profit',cad(F.gross),sign(F.gross)?'neg':'','revenue − cost of goods')}
    ${tile('markup','Avg markup',pct(F.markup),'',`margin ${pct(F.margin)}`)}</div>
  <div class="kpis k4">
    ${tile('expenses','Expenses',cad(F.expenses),'',plural(S.purchases.length,'order'))}
    ${tile('cash','Cash position',cad(F.cash),sign(F.cash)?'neg':'','paid sales − expenses')}
    ${tile('owed','Owed to you',cad(F.owed),'',F.unpaid.length?plural(F.unpaid.length,'unpaid sale'):'all paid')}
    ${tile('stock','Stock at cost',cad(F.stockValue),'',plural(F.unitsOnHand,'unit'))}
  </div>
  <div class="kpis k4 two">
    ${tile('losses','Used or lost',cad(F.lossCost),'',plural(F.personalUnits+F.damagedUnits+F.recountUnits,'unit'))}
    ${tile('margin','Margin',pct(F.margin),'',`net ${pct(F.netMargin)}`)}
  </div>
  ${r2(F.triRev)||r2(F.labelIncome)||r2(F.triBuy)||F.tri.length?`<div class="kpis k4 two">
    ${tile('label','Labelling income',cad(F.labelIncome),'',`${plural(F.labelUnits,'vial')} for ${PARTNER}`)}
    ${tile('trisales',`Sold to ${PARTNER}`,cad(F.triRev),'',plural(sum(F.triSales,l=>l.qty),'vial')+' · in revenue')}
  </div>`:''}
  ${salesReport(F)}
  ${F.negUnits?`<div class="banner">${plural(F.negUnits,'unit')} more sold or pulled than bought. Check Inventory for items below zero.</div>`:''}
  <h2>Where the money went</h2>
  <div class="panel split"><div class="lines">
    <div class="line"><div>Peptides</div><div class="money">${cad(F.cat.peptide)}</div></div>
    <div class="line"><div>BAC water</div><div class="money">${cad(F.cat.bac)}</div></div>
    <div class="line"><div>Supplies & other</div><div class="money">${cad(F.cat.other)}</div></div>
    <div class="line"><div>Shipping${F.tri.length?`<small>your share</small>`:''}</div><div class="money">${cad(F.shipping)}</div></div>
    ${r2(F.triBuy)?`<div class="line"><div>Bought from ${PARTNER}</div><div class="money">${cad(F.triBuy)}</div></div>`:''}
    ${r2(F.pTax)?`<div class="line"><div>Tax on purchases${F.tri.length?`<small>your share</small>`:''}</div><div class="money">${cad(F.pTax)}</div></div>`:''}
    ${r2(F.pDisc+F.pCred)?`<div class="line"><div>Purchase discounts & credits</div><div class="money credit">−${cad(F.pDisc+F.pCred)}</div></div>`:''}
    <div class="line"><div><b>Total expenses</b></div><div class="money">${cad(F.expenses)}</div></div>
  </div></div>
  ${F.tri.length?`<div class="note">${PARTNER}’s items and his share of shipping${r2(F.pTax)?' and tax':''} aren’t in your expenses: he pays them back at cost.</div>`:''}
  <h2>By month</h2>
  ${F.months.length?`<button class="panel" data-act="explain" data-k="months" style="text-align:left;font:inherit;color:inherit;cursor:pointer;width:100%">
  <div class="legend" style="margin-bottom:10px;flex-wrap:wrap"><span><i style="background:var(--teal)"></i>Paid sales</span><span><i style="background:var(--navy);opacity:.55"></i>Purchases</span><span>Net profit below each month · tap for details</span></div>
  <div class="months">${F.months.slice(0,12).map(m=>`<div class="month"><span>${fmtMonth(m.k)}</span><div class="bars">
  <div class="bar"><i class="r" style="width:${m.r/mx*70}%"></i>${cad(m.r)}</div>
  <div class="bar"><i class="e" style="width:${m.e/mx*70}%"></i>${cad(m.e)}</div>
  <div class="net ${r2(m.n)<0?'neg':'pos'}">Net ${cad(m.n)}</div></div></div>`).join('')}</div></button>`:empty('No activity yet','Monthly figures appear once you log purchases or paid sales.')}
  <h2>Profit by product</h2>
  ${F.rows.length?`<div class="chips" role="group" aria-label="Sort by">${PROF_SORTS.map(([k,l])=>`<button class="chip" data-act="prof-sort" data-v="${k}" aria-pressed="${profSort()===k}">${l}</button>`).join('')}</div>
  <div class="tbl-wrap"><table><thead><tr><th>Item</th><th class="n">Sold (paid)</th><th class="n">Revenue</th><th class="n">Profit</th><th class="n">Profit / vial</th><th class="n">Margin</th><th class="n">Markup</th><th class="n">Avg cost</th><th class="n">Bought</th></tr></thead><tbody>
  ${profRows(F.rows).map(({p,s,cogs,profit})=>`<tr><td>${esc(label(p))}</td><td class="n">${s.soldPaid}</td><td class="n">${cad(s.revPaid)}</td><td class="n ${r2(profit)>=0?'pos':'neg'}">${cad(profit)}</td><td class="n">${s.soldPaid?cad(profit/s.soldPaid):'—'}</td><td class="n">${s.revPaid?pct(profit/s.revPaid*100):'—'}</td><td class="n">${cogs?pct(profit/cogs*100):'—'}</td><td class="n">${cad(s.avg)}</td><td class="n">${s.bought}</td></tr>`).join('')}
  </tbody></table></div><div class="note">Paid sales only. Cost is each vial’s average landed cost (shipping, tax, discounts and credits included). Margin = profit ÷ revenue; markup = profit ÷ cost.</div>`:empty('Nothing to compare yet','Per-product profit shows after your first purchase.')}
  <div class="foot">Research only · Not for human use</div>`;
}

/* ---------- Sales report: finished sales by day / week / month / year ---------- */
const cad0=n=>(Math.round(n)<0?'−':'')+'$'+Math.abs(Math.round(n)).toLocaleString('en-CA');
const ymd=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const pdate=s=>{const [y,m,d]=String(s).split('-').map(Number);return new Date(y,(m||1)-1,d||1)};
const REP={
  day:{n:14,key:s=>s.slice(0,10),step:(k,i)=>{const d=pdate(k);d.setDate(d.getDate()+i);return ymd(d)},
    ax:k=>String(pdate(k).getDate()),ax2:k=>pdate(k).toLocaleDateString('en-CA',{weekday:'narrow'}),
    long:k=>pdate(k).toLocaleDateString('en-CA',{weekday:'short',month:'short',day:'numeric',year:'numeric'}),short:k=>pdate(k).toLocaleDateString('en-CA',{weekday:'short',month:'short',day:'numeric'}),word:'day'},
  week:{n:12,key:s=>{const d=pdate(s);d.setDate(d.getDate()-((d.getDay()+6)%7));return ymd(d)},step:(k,i)=>{const d=pdate(k);d.setDate(d.getDate()+7*i);return ymd(d)},
    ax:k=>pdate(k).toLocaleDateString('en-CA',{month:'short',day:'numeric'}).replace(/\.$/,''),ax2:()=>'',
    long:k=>{const a=pdate(k),b=pdate(k);b.setDate(b.getDate()+6);const f=d=>d.toLocaleDateString('en-CA',{month:'short',day:'numeric'});return `Week of ${f(a)} – ${f(b)}, ${b.getFullYear()}`},short:k=>{const a=pdate(k),b=pdate(k);b.setDate(b.getDate()+6);const f=d=>d.toLocaleDateString('en-CA',{month:'short',day:'numeric'});return `${f(a)} – ${f(b)}`},word:'week'},
  month:{n:12,key:s=>s.slice(0,7),step:(k,i)=>{const [y,m]=k.split('-').map(Number);const d=new Date(y,m-1+i,1);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')},
    ax:k=>{const [y,m]=k.split('-').map(Number);return new Date(y,m-1,1).toLocaleDateString('en-CA',{month:'short'}).replace(/\.$/,'')},ax2:k=>k.endsWith('-01')?k.slice(0,4):'',
    long:k=>{const [y,m]=k.split('-').map(Number);return new Date(y,m-1,1).toLocaleDateString('en-CA',{month:'long',year:'numeric'})},short:k=>{const [y,m]=k.split('-').map(Number);return new Date(y,m-1,1).toLocaleDateString('en-CA',{month:'short',year:'numeric'})},word:'month'},
  year:{n:0,key:s=>s.slice(0,4),step:(k,i)=>String(+k+i),ax:k=>k,ax2:()=>'',long:k=>k,short:k=>k,word:'year'}
};
/* v5.6: the sales report can go by order date (the sale's date) or pickup date (the day it was finished). Kept on this phone. */
const repBy=()=>{try{return localStorage.getItem('nova-rep-by')==='pickup'?'pickup':'order'}catch(_){return'order'}};
const repDate=s=>String((repBy()==='pickup'?s.completedDate||s.date:s.date)||'');
function repData(F,g){
  const R=REP[g],st=F.st,now=R.key(today());
  const done=S.sales.filter(s=>ST(s)==='completed'&&/^\d{4}-\d\d-\d\d/.test(repDate(s)));
  const B=new Map();const bk=k=>B.get(k)||(B.set(k,{k,orders:0,units:0,sales:0,paid:0,cost:0,items:{}}),B.get(k));
  done.forEach(s=>{const x=bk(R.key(repDate(s)));x.orders++;x.sales+=num(s.total);if(isPaid(s))x.paid+=num(s.total);const f=1-num(s.discountPct)/100;
    (s.items||[]).forEach(i=>{const q=num(i.qty);x.units+=q;x.cost+=q*st.get(i.productId).avg;const it=x.items[i.productId]||(x.items[i.productId]={q:0,v:0});it.q+=q;it.v+=q*num(i.unitPrice)*f})});
  let keys;
  if(g==='year'){const ys=[...B.keys()].map(Number);const lo=Math.min(+now,...ys);keys=[];for(let y=lo;y<=+now;y++)keys.push(String(y));keys=keys.slice(-8)}
  else{keys=[];for(let i=R.n-1;i>=0;i--)keys.push(R.step(now,-i))}
  const rows=keys.map(k=>{const x=B.get(k)||{k,orders:0,units:0,sales:0,paid:0,cost:0,items:{}};return{...x,profit:x.sales-x.cost}});
  return{R,now,rows,B};
}
function salesReport(F){
  const g=S.rep.g,{R,now,rows}=repData(F,g);
  const sel=rows.find(r=>r.k===S.rep.sel)||rows[rows.length-1];
  const si=rows.indexOf(sel),prev=si>0?rows[si-1]:null;
  const chg=prev&&prev.sales?(sel.sales-prev.sales)/prev.sales*100:null;
  const mx=Math.max(1,...rows.map(r=>r.sales));
  // nice axis max
  const mag=Math.pow(10,Math.floor(Math.log10(mx))),top=[1,2,2.5,5,10].map(m=>m*mag).find(v=>v>=mx)||mx;
  const W=340,H=150,padL=40,padB=30,padT=8,cw=(W-padL-4)/rows.length,bw=Math.max(6,Math.min(26,cw*0.62));
  const y=v=>padT+(H-padB-padT)*(1-v/top);
  const grid=[0,top/2,top].map(v=>`<line x1="${padL}" x2="${W-2}" y1="${y(v)}" y2="${y(v)}" class="rg"/><text x="${padL-6}" y="${y(v)+3.5}" class="ry">${v>=1000?(v/1000).toLocaleString('en-CA')+'k':Math.round(v)}</text>`).join('');
  const bars=rows.map((r,i)=>{const cx=padL+cw*i+cw/2,h=Math.max(r.sales?2:0,(H-padB-padT)*r.sales/top),isS=r===sel;
    const showAx=g==='day'||g==='year'||rows.length<=8||i%2===(rows.length-1)%2;
    return `<g class="rb${isS?' on':''}" data-act="rep-pick" data-k="${r.k}" role="button" tabindex="0" aria-label="${esc(R.long(r.k))}: ${cad(r.sales)}">
      <rect class="hit" x="${padL+cw*i}" y="0" width="${cw}" height="${H}"/>
      ${h?`<path class="bar" d="M${cx-bw/2},${H-padB} V${H-padB-h+Math.min(4,h)} q0,-${Math.min(4,h)} ${Math.min(4,bw/2)},-${Math.min(4,h)} H${cx+bw/2-Math.min(4,bw/2)} q${Math.min(4,bw/2)},0 ${Math.min(4,bw/2)},${Math.min(4,h)} V${H-padB} Z"/>`:''}
      ${showAx?`<text x="${cx}" y="${H-padB+13}" class="rx">${esc(R.ax(r.k))}</text>`:''}${R.ax2(r.k)?`<text x="${cx}" y="${H-padB+25}" class="rx2">${esc(R.ax2(r.k))}</text>`:''}</g>`}).join('');
  const top5=Object.entries(sel.items).sort((a,b)=>b[1].v-a[1].v).slice(0,5);
  const isNow=sel.k===now;
  return `<h2>Sales report</h2>
  <div class="panel rep">
    <div class="seg rep-g" role="group" aria-label="Group sales by">${[['day','Day'],['week','Week'],['month','Month'],['year','Year']].map(([v,l])=>`<button data-act="rep-g" data-v="${v}" aria-pressed="${g===v}">${l}</button>`).join('')}</div>
    <div class="seg rep-g" role="group" aria-label="Count sales by" style="margin-top:6px">${[['order','Order date'],['pickup','Pickup date']].map(([v,l])=>`<button data-act="rep-by" data-v="${v}" aria-pressed="${repBy()===v}">${l}</button>`).join('')}</div>
    <div class="note" style="margin-top:4px">${repBy()==='pickup'?'Each sale counts on the day it was finished (picked up).':'Each sale counts on its order date.'}</div>
    <div class="rep-head"><span>${isNow?`This ${R.word} · `:''}${esc(R.long(sel.k))}</span>
      <b>${cad(sel.sales)}</b>
      <i>${plural(sel.orders,'sale')} · ${plural(sel.units,'vial')}${chg!=null?` · <em class="${chg>=0?'up':'down'}">${chg>=0?'▲':'▼'} ${pct(Math.abs(chg))}</em> vs previous ${R.word}`:prev&&!prev.sales&&sel.sales?` · up from ${cad(0)} the previous ${R.word}`:''}</i></div>
    <div class="rep-mini"><div><span>Gross profit</span><b class="${r2(sel.profit)<0?'neg':''}">${cad(sel.profit)}</b></div><div><span>Paid</span><b>${cad(sel.paid)}</b></div><div><span>Unpaid</span><b>${cad(sel.sales-sel.paid)}</b></div></div>
    <svg class="rep-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Sales by ${R.word}">${grid}${bars}</svg>
    <div class="note">Tap a bar to see that ${R.word}. Finished sales by sale date, after discounts, paid and unpaid. Open orders aren’t counted.</div>
    ${top5.length?`<div class="rep-top"><b>Top sellers ${isNow?`this ${R.word}`:'in this '+R.word}</b>${top5.map(([pid,v])=>`<div class="line"><div>${esc(label(prod(pid)))}<small>${plural(v.q,'vial')}</small></div><div class="money">${cad(v.v)}</div></div>`).join('')}</div>`:''}
  </div>
  ${(()=>{const shown=[...rows].reverse().filter(r=>r.orders);return shown.length?`<div class="tbl-wrap"><table class="rep-tbl"><thead><tr><th>${R.word[0].toUpperCase()+R.word.slice(1)}</th><th class="n">Sales</th><th class="n">Vials</th><th class="n">Total</th><th class="n">Profit</th></tr></thead><tbody>
  ${shown.map(r=>`<tr class="${r===sel?'sel':''}" data-act="rep-pick" data-k="${r.k}"><td>${esc(R.short(r.k))}</td><td class="n">${r.orders}</td><td class="n">${r.units}</td><td class="n">${cad0(r.sales)}</td><td class="n ${r2(r.profit)<0?'neg':'pos'}">${cad0(r.profit)}</td></tr>`).join('')}
  </tbody></table></div>`:`<div class="note">No finished sales in the ${rows.length} ${R.word}s shown.</div>`})()}`;
}

/* ---------- explanations ---------- */
const ln=(op,l,v,res)=>`<div class="ln${res?' res':''}"><span><span class="op">${op}</span>${l}</span><b>${v}</b></div>`;
const inex=(yes,no)=>`<div class="inex"><div class="yes"><b>Included</b><ul>${yes.map(x=>`<li>${x}</li>`).join('')}</ul></div><div class="no"><b>Not included</b><ul>${no.map(x=>`<li>${x}</li>`).join('')}</ul></div></div>`;
function topRows(rows,f,n=6){return rows.filter(r=>f(r)>0.004).sort((a,b)=>f(b)-f(a)).slice(0,n)}
function explain(k){
  const F=finance();
  const T={
    net:['Net profit',`Net profit = Paid sales − Cost of the vials sold − Cost of stock used or lost`,
      ln('','Revenue (paid sales, after discounts)',cad(F.revenue))+ln('−','Cost of goods sold',cad(F.cogs))+ln('=','Gross profit',cad(F.gross),1)+
      (r2(F.labelIncome)?ln('+',`Labelling for ${PARTNER} (paid hand-overs)`,cad(F.labelIncome)):'')+ln('−',`Personal use (${plural(F.personalUnits,'unit')})`,cad(F.personalCost))+ln('−',`Damaged / lost (${plural(F.damagedUnits,'unit')})`,cad(F.damagedCost))+ln('−',`Recount corrections (${plural(F.recountUnits,'unit')})`,cad(F.recountCost))+
      ln('=','Net profit',cad(F.net),1),
      inex(['Sales you’ve marked paid','The landed cost of every vial sold, shipping included','Stock pulled for personal use, damaged or lost, at its cost'],
        ['Unpaid sales (they’re in Owed to you)','Open orders that haven’t been picked up','Stock still on your shelf: it’s money spent, but not a loss']),
      `<div class="note">Net profit counts a vial’s cost only when it’s sold or used. Cash position shows the money in vs. money out.${F.revenue?` Net profit is ${pct(F.netMargin)} of paid sales.`:''}</div>`],
    revenue:['Revenue',`Revenue = Total of all paid sales, after discounts`,
      ln('','Paid sales before discounts',cad(F.grossSales-F.triRev))+ln('−','Discounts given',cad(F.discounts))+(r2(F.triRev)?ln('+',`Sold to ${PARTNER} at the agreed price (paid)`,cad(F.triRev)):'')+ln('=',`Revenue (${plural(F.paid.length,'paid sale')})`,cad(F.revenue),1),
      inex(['Finished sales marked paid','Discounts already taken off'],[`Unpaid sales: ${cad(F.owed)} owed`,`Open orders: ${cad(F.openValue)}`,'Cancelled orders']),
      topRows(F.rows,r=>r.s.revPaid).length?`<h2>Top items by revenue</h2><div class="eq">${topRows(F.rows,r=>r.s.revPaid).map(r=>ln('',`${esc(label(r.p))} · ${r.s.soldPaid} sold`,cad(r.s.revPaid))).join('')}</div>`:''],
    cogs:['Cost of goods sold',`Cost of goods sold = Units sold (paid) × that item’s average cost per unit`,
      topRows(F.rows,r=>r.cogs,40).map(r=>ln('+',`${esc(label(r.p))}: ${r.s.soldPaid} × ${cad(r.s.avg)}`,cad(r.cogs))).join('')+ln('=','Cost of goods sold',cad(F.cogs),1),
      inex(['Each item’s average landed cost: purchase price converted to CAD at the order’s rate, plus its share of shipping, less any purchase discount or credit','Only items in paid sales'],['Items in unpaid sales (their cost moves here once paid)','Personal use, damaged or lost stock (shown under Used or lost)']),
      `<div class="note">Average cost = everything you’ve paid for an item, shipping included ÷ the number of units bought.</div>`],
    gross:['Gross profit',`Gross profit = Revenue − Cost of goods sold`,
      ln('','Revenue (paid sales)',cad(F.revenue))+ln('−','Cost of goods sold',cad(F.cogs))+ln('=','Gross profit',cad(F.gross),1),
      inex(['Paid sales and the cost of what was sold in them'],['Stock used or lost (taken off in Net profit)','Unsold stock, unpaid sales and open orders']),''],
    markup:['Average markup',`Markup = Gross profit ÷ Cost of goods sold × 100`,
      ln('','Gross profit',cad(F.gross))+ln('÷','Cost of goods sold',cad(F.cogs))+ln('=','Markup',pct(F.markup),1),
      inex(['Paid sales only'],['Unpaid and open orders']),F.cogs?`<div class="note">For every CA$1.00 of stock cost you sell, you get back ${cad(F.revenue/F.cogs)}.</div>`:''],
    margin:['Margin',`Margin = Gross profit ÷ Revenue × 100`,
      ln('','Gross profit',cad(F.gross))+ln('÷','Revenue',cad(F.revenue))+ln('=','Gross margin',pct(F.margin),1)+ln('','Net margin (Net profit ÷ Revenue)',pct(F.netMargin)),
      inex(['Paid sales only'],['Unpaid and open orders']),`<div class="note">Margin is the share of each sale you keep after the vial’s cost. Markup compares profit to cost instead.</div>`],
    expenses:['Expenses',`Expenses = Every purchase order, in CAD, including shipping${r2(F.pTax)?' and tax':''}`,
      ln('','Peptides',cad(F.cat.peptide))+ln('+','BAC water',cad(F.cat.bac))+ln('+','Supplies & other',cad(F.cat.other))+ln('+',F.tri.length?'Shipping (your share)':'Shipping',cad(F.shipping))+(r2(F.triBuy)?ln('+',`Bought from ${PARTNER}`,cad(F.triBuy)):'')+(r2(F.pTax)?ln('+',F.tri.length?'Tax on purchases (your share)':'Tax on purchases',cad(F.pTax)):'')+(r2(F.pDisc)?ln('−','Purchase discounts',cad(F.pDisc)):'')+(r2(F.pCred)?ln('−','Supplier credits',cad(F.pCred)):'')+ln('=',`Expenses (${plural(S.purchases.length,'order')})`,cad(F.expenses),1),
      inex([`USD amounts converted at the rate saved on each order (${plural(F.usdOrders,'order')} in USD)`,'CAD purchases like BAC water as paid','Shipping',...(r2(F.pTax)?['Tax on purchases (on the items after the discount, plus shipping)']:[]),'Discounts and credits taken off (all of them stay with you)',...(F.triBuys.length?[`Vials bought from ${PARTNER} at the agreed price`]:[])],['Stock added by hand (it has no purchase cost)',...(F.tri.length?[`${PARTNER}’s items and his share of shipping${r2(F.pTax)?' and tax':''}`]:[])]),
      `<h2>Where that money is now</h2><div class="eq">${ln('','Sold and paid (cost of goods sold)',cad(F.cogs))+ln('+','Sold, waiting for payment',cad(F.unpaidCost))+ln('+','Used or lost',cad(F.lossCost))+ln('+','Still in stock',cad(F.stockValue))+
      (r2(F.onOrderCost)?ln('+','On order, not received yet',cad(F.onOrderCost)):'')+(r2(F.lentCost)?ln('+',`Lent to ${PARTNER}`,cad(F.lentCost)):'')+(r2(F.borrowCost)?ln('−',`Borrowed from ${PARTNER}, valued at average cost`,cad(F.borrowCost)):'')+
      (r2(F.addedValue)?ln('−','Stock added by hand, valued at average cost',cad(F.addedValue)):'')+ln('=','Accounted for',cad(F.cogs+F.unpaidCost+F.lossCost+F.stockValue+F.onOrderCost+F.lentCost-F.borrowCost-F.addedValue),1)}</div>
      ${Math.abs(r2(F.cogs+F.unpaidCost+F.lossCost+F.stockValue+F.onOrderCost+F.lentCost-F.borrowCost-F.addedValue-F.expenses))>0.01?`<div class="note">The small difference comes from items sold or pulled below zero stock.</div>`:''}`],
    cash:['Cash position',`Cash position = Money in from paid sales − Money spent on purchases`,
      ln('','Paid sales',cad(F.revenue))+(r2(F.labelIncome)?ln('+','Labelling income',cad(F.labelIncome)):'')+ln('−','All purchases, shipping included',cad(F.expenses))+ln('=','Cash position',cad(F.cash),1),
      inex(['Money actually received','Every purchase order'],[`Unpaid sales: ${cad(F.owed)}`,'Open orders']),
      `<div class="note">This isn’t profit. If it’s negative, the money is tied up in stock on your shelf (${cad(F.stockValue)} at cost) and unpaid sales (${cad(F.owed)}).</div>`],
    owed:['Owed to you',`Owed to you = Total of finished sales not yet marked paid`,
      customers(s=>ST(s)==='completed'&&!isPaid(s)).sort((a,b)=>b.owed-a.owed).map(c=>ln('+',`${esc(c.name)} · ${plural(c.sales.length,'sale')}`,cad(c.owed))).join('')+ln('=','Owed to you',cad(F.owed),1),
      inex(['Finished sales marked unpaid'],['Open orders (not finished yet)','Paid sales']),
      `<div class="note">These sales count in Revenue once they’re marked paid. The cost of the vials in them is ${cad(F.unpaidCost)}.</div>`],
    stock:['Stock at cost',`Stock at cost = Units on hand × each item’s average cost`,
      topRows(F.rows,r=>Math.max(0,r.s.onHand)*r.s.avg,40).map(r=>ln('+',`${esc(label(r.p))}: ${r.s.onHand} × ${cad(r.s.avg)}`,cad(Math.max(0,r.s.onHand)*r.s.avg))).join('')+ln('=','Stock at cost',cad(F.stockValue),1),
      inex(['Everything on your shelf, including items set aside for open orders','Shipping, as part of each unit’s cost'],['Items in finished sales','Anything below zero']),''],
    losses:['Used or lost',`Used or lost = Units pulled from stock × each item’s average cost`,
      ln('',`Personal use · ${plural(F.personalUnits,'unit')}`,cad(F.personalCost))+ln('+',`Damaged / lost · ${plural(F.damagedUnits,'unit')}`,cad(F.damagedCost))+ln('+',`Recount corrections down · ${plural(F.recountUnits,'unit')}`,cad(F.recountCost))+ln('=','Used or lost',cad(F.lossCost),1),
      inex(['Every “pull from stock” for personal use, damage, loss or a recount down'],['Stock added back in','Sales']),
      `<div class="note">This cost is taken off in Net profit.</div>`],
    label:['Labelling income',`Labelling income = Vials you labelled for ${PARTNER} × the price per vial, on orders he has paid for`,
      F.labelHands.map(({p,x})=>ln('+',`${esc(fmtDate(x.h.date||p.date))} hand-over · ${num(x.h.labelled)} vials`,cad(x.fee))).join('')+ln('=','Labelling income',cad(F.labelIncome),1),
      inex(['Labelling on orders marked paid'],['Labelling on orders he hasn’t paid yet','His items and shipping (they’re at cost)']),`<div class="note">It’s added to Net profit and Cash position.</div>`],
    trisales:[`Sold to ${PARTNER}`,`Sold to ${PARTNER} = Vials he bought from your stock × the price you agreed`,
      F.triSales.map(l=>ln('+',`${esc(fmtDate(l.date))} · ${num(l.qty)} × ${esc(label(prod(l.productId)))} @ ${cad(l.price)}`,cad(loanAmt(l)))).join('')+ln('=',`Sold to ${PARTNER}`,cad(F.triRev),1)+ln('−','Your cost of those vials',cad(F.triCogs))+ln('=','Profit / loss',cad(F.triRev-F.triCogs),1),
      inex(['Purchases from your stock marked paid','Counted in Revenue, with their cost in Cost of goods sold'],['Trades (they come back as the same product)','Unpaid ones']),''],
    months:['By month',`Each month: Paid sales (in the month they were paid) − cost of the vials in them − stock used or lost that month = Net profit`,
      F.months.slice(0,12).map(m=>`<div class="ln"><span><b>${fmtMonth(m.k)}</b><br><small class="note">Paid ${cad(m.r)} − cost ${cad(m.c)} − used/lost ${cad(m.l)} · purchases ${cad(m.e)}</small></span><b style="color:${r2(m.n)<0?'var(--bad)':'var(--good)'}">${cad(m.n)}</b></div>`).join(''),
      inex(['Sales by the date they were marked paid','Purchases by order date (shown for reference)'],['Unpaid sales and open orders']),
      `<div class="note">Purchases are shown beside each month so you can see spending, but they aren’t taken off Net profit. Only the vials actually sold or used are.</div>`]
  };
  const t=T[k];if(!t)return;
  openSheet(t[0],()=>{body().innerHTML=`<span class="cadtag">All amounts in CAD</span><div class="formula">${t[1]}</div><h2>With your numbers</h2><div class="eq">${t[2]}</div>${t[3]}${t[4]||''}`});
}

/* ---------- render & routing ---------- */
function render(){
  if(!ready()&&!S.dbErr){$('#view').innerHTML=`<div class="empty"><b>Loading your records…</b><p>Getting everything from your Nova database.</p></div>`;renderBadges();return}
  $('#view').innerHTML=({sales:vSales,unpaid:vUnpaid,inventory:vInventory,tristan:vTristan,count:vCount,financials:vFinancials}[S.tab]||vPurchases)();
  document.querySelectorAll('nav.tabs a').forEach(a=>a.setAttribute('aria-current',a.dataset.tab===S.tab?'page':'false'));
  renderBadges();
  if(!$('#sheet').hidden&&SHEET.refresh)SHEET.refresh();
}
function route(){const h=location.hash.slice(1);S.tab=TABS.includes(h)?h:'purchases';render();window.scrollTo(0,0)}

/* ---------- sheet ---------- */
const SHEET={refresh:null};
function openSheet(title,fn,opts={}){$('#sheet-title').textContent=title;SHEET.refresh=opts.liveRefresh?fn:null;$('#sheet').hidden=false;document.body.style.overflow='hidden';fn();$('#sheet').scrollTop=0}
function closeSheet(){$('#sheet').hidden=true;document.body.style.overflow='';SHEET.refresh=null;PF=null;PA=null;SF=null;AF=null;NI=null;IMP=null;RS=null;PR=null;BT=null;LT=null;TH=null;LN=null;RT=null;CT=null;MV=null;LC=null;CL=null;SH=null;WM=null}
const body=()=>$('#sheet-body');

function productOptions(sel,{withNew=false,sale=null}={}){
  const st=sale?stats(sale.id):null;
  const groups={peptide:'Peptides',bac:'BAC water',other:'Supplies & other'};
  let h=`<option value="">Choose an item…</option>`;
  for(const c of ['peptide','bac','other']){
    let ps=sortedProducts().filter(p=>(p.category||'peptide')===c);
    if(!ps.length)continue;
    h+=`<optgroup label="${groups[c]}">${ps.map(p=>`<option value="${esc(p.id)}" ${p.id===sel?'selected':''}>${esc(label(p))}${sale?(v=>v>0?` — ${v} available`:` — ${v<0?0:v} available (back-order)`)(freeL(st.get(p.id),sale.loc||MAIN_LOC)-sum(sale.lines.filter(l=>l.pid===p.id),l=>l.qty)):''}</option>`).join('')}</optgroup>`;
  }
  if(withNew)h+=`<option value="__new">+ Add a new item…</option>`;
  return h;
}

/* new item mini form */
let NI=null;
function newItemForm(){
  return `<div class="newitem"><b style="font-family:var(--f-display)">New item</b>
  <div class="grid2"><label class="field"><span>Name</span><input id="ni-name" value="${esc(NI.name)}" placeholder="e.g. BPC-157" data-ni="name"></label>
  <label class="field"><span>Strength / size</span><input id="ni-str" value="${esc(NI.strength)}" placeholder="e.g. 10mg" data-ni="strength"></label></div>
  <div class="grid2"><label class="field"><span>Type</span><select id="ni-cat" data-ni="category">
    <option value="peptide" ${NI.category==='peptide'?'selected':''}>Peptide (kits of 10)</option>
    <option value="bac" ${NI.category==='bac'?'selected':''}>BAC water</option>
    <option value="other" ${NI.category==='other'?'selected':''}>Non-peptide item</option></select></label>
  <label class="field"><span>Sale price (CAD)</span><input id="ni-price" inputmode="decimal" value="${esc(NI.price)}" placeholder="0.00" data-ni="price"></label></div>
  <div class="ni-photo">${NI.photo?`<img class="thumb" src="${NI.photo}" alt="New item photo">`:`<span class="thumb empty-photo"><span class="cap" style="background:var(--teal)"></span></span>`}
    <label class="btn" for="ni-photo-in">${NI.photo?'Change photo':'Add photo'}</label><input id="ni-photo-in" type="file" accept="image/*" hidden>
    ${NI.photo?`<button class="btn ghost sm" data-act="ni-photo-x">Remove</button>`:'<span class="note">Optional · from your gallery or camera</span>'}</div>
  <div class="row"><button class="btn teal" data-act="ni-save">Save item</button><button class="btn ghost" data-act="ni-cancel">Cancel</button></div></div>`;
}
function saveNewItem(){
  const name=NI.name.trim();if(!name){toast('Give the item a name');return null}
  const caps={peptide:'teal',bac:'pink',other:'silver'};
  const id=slug(name+'-'+NI.strength)+'-'+Math.random().toString(36).slice(2,6);
  S.products.push({id,name,strength:NI.strength.trim(),category:NI.category,price:r2(num(NI.price)),cap:caps[NI.category]||'teal',createdAt:Date.now()});
  if(NI.photo)S.photos[id]=NI.photo;
  commit();toast('Item added');return id;
}

/* ---------- purchase form ---------- */
let PF=null;
function newLine(pid=''){const p=prod(pid);const c=p?.category||'peptide';return{pid,mode:c==='peptide'?'kit':'single',cur:c==='bac'?'CAD':'USD',qty:'1',cost:'',for:'me',paid:true,recv:'0'}}
function calcPF(){
  const fx=num(PF.fx)||0;
  const lines=PF.lines.map(l=>{const q=num(l.qty),c=num(l.cost);const units=Math.round(q*(l.mode==='kit'?KIT:1)*1000)/1000;const cad=q*c*(l.cur==='USD'?fx:1);return{...l,units,cad}});
  const shipCAD=num(PF.ship)*(PF.shipCur==='USD'?fx:1),items=sum(lines,l=>l.cad);
  const d=adjPct(PF),tp=adjTax(PF),tx=tp/100,discCAD=items*d/100,credCAD=adjCred(PF,fx),taxCAD=tp?(items-discCAD+shipCAD)*tx:0,extra=shipCAD*(1+tx)-credCAD;
  const triItems=sum(lines.filter(l=>l.for==='tristan'&&l.pid),l=>l.cad),own=items-triItems,triShare=items?triItems/items:0,triShip=shipCAD*triShare,triTax=tp?(triItems+triShip)*tx:0;
  if(!triItems)lines.forEach(l=>l.landed=l.cad*(1-d/100)*(1+tx)+(items?extra*l.cad/items:(lines.length?extra/lines.length:0)));
  else lines.forEach(l=>{const sh=items?shipCAD*l.cad/items:0;l.landed=l.for==='tristan'?(l.cad+sh)*(1+tx):l.cad+sh-(own?(discCAD+credCAD-(taxCAD-triTax))*l.cad/own:0)});
  return{lines,shipCAD,items,d,tp,discCAD,credCAD,taxCAD,total:items+shipCAD-discCAD-credCAD+taxCAD,triItems,triShare,triShip,triTax,triTotal:triItems+triShip+triTax};
}
function openPurchase(id){PA=null;const p=id?S.purchases.find(x=>x.id===id):null;
  if(!p){PF={date:today(),supplier:'',fx:S.fx?String(S.fx.rate):'1.40',lines:[newLine()],ship:'',shipCur:'USD',note:'',disc:'',tax:lastTax('')||'',taxAuto:true,credits:[]};return openSheet('New purchase',renderPF)}
  PF={id:p.id,date:p.date||today(),supplier:p.supplier||'',fx:num(p.fxRate)>0?String(p.fxRate):(S.fx?String(S.fx.rate):'1.40'),
    lines:(p.items||[]).map(i=>({pid:i.productId,mode:i.mode==='kit'?'kit':'single',cur:i.currency==='CAD'?'CAD':'USD',qty:String(num(i.qty)),cost:String(num(i.unitCost)),for:isTri(i)?'tristan':'me',paid:linePaid(i),recv:String(recvU(i)),orig:i})),
    ship:num(p.shipping)?String(num(p.shipping)):'',shipCur:p.shippingCurrency==='CAD'?'CAD':'USD',note:p.note||'',
    disc:pDiscPct(p)?String(pDiscPct(p)):'',tax:pTaxPct(p)?String(pTaxPct(p)):'',credits:pCredits(p).map(c=>({amt:String(c.amount??c.cad),cur:c.currency||'CAD',note:c.note||''}))};
  if(!PF.lines.length)PF.lines=[newLine()];
  openSheet('Edit purchase',renderPF)}
/* discount + credits fields, shared by the purchase form (PF) and the edit sheet (PA) */
/* v5.6: a new purchase starts with the tax % of the latest order (or, once a supplier is typed, that supplier's latest order). Typing a tax % yourself stops it changing. */
function lastTax(supplier){const k=String(supplier||'').trim().toLowerCase();const ps=S.purchases.filter(p=>!k||String(p.supplier||'').trim().toLowerCase()===k);
  if(!ps.length)return null;const p=[...ps].sort((a,b)=>String(b.date).localeCompare(String(a.date))||num(b.createdAt)-num(a.createdAt))[0];return pTaxPct(p)?String(pTaxPct(p)):''}
const adjPct=o=>Math.min(100,Math.max(0,num(o.disc)));
const adjTax=o=>Math.min(100,Math.max(0,num(o.tax)));
const adjCred=(o,fx)=>sum(o.credits||[],c=>num(c.amt)*(c.cur==='USD'?num(fx):1));
const adjObj=()=>PA||PF;
function adjFields(o){return `<h2>Discount, tax & credits</h2><div class="lineform">
  <label class="field"><span>Discount on the items (%)</span><input id="adj-disc" data-adj="disc" inputmode="decimal" value="${esc(o.disc)}" placeholder="0"></label>
  <div class="note">Taken off the items only. Shipping is never discounted.</div>
  <label class="field"><span>Tax (%)</span><input id="adj-tax" data-adj="tax" inputmode="decimal" value="${esc(o.tax||'')}" placeholder="0"></label>
  <div class="note">Charged on the items after the discount, plus shipping (e.g. 13 for HST). Credits come off after tax. ${PARTNER} pays the same % on his items + his shipping share.</div>
  ${o===PF&&!PF.id&&PF.taxAuto?'<div class="note">The tax % is filled in from your last order, or this supplier’s last order once you type the supplier. Change it if this order is different.</div>':''}
  ${(o.credits||[]).map((c,i)=>`<div class="credit-row"><div class="opts" style="align-items:end">
    <label class="field" style="flex:1"><span>Credit amount</span><input id="adj-amt-${i}" data-adjc="amt" data-i="${i}" inputmode="decimal" value="${esc(c.amt)}" placeholder="0.00"></label>
    <div class="seg" role="group" aria-label="Credit currency">${['USD','CAD'].map(v=>`<button data-act="adj-ccur" data-i="${i}" data-v="${v}" aria-pressed="${c.cur===v}">${v}</button>`).join('')}</div>
    <button class="x" data-act="adj-crm" data-i="${i}" aria-label="Remove credit">×</button></div>
    <label class="field"><span>What’s the credit for?</span><input id="adj-note-${i}" data-adjc="note" data-i="${i}" value="${esc(c.note)}" placeholder="e.g. Refund for a damaged vial"></label></div>`).join('')}
  <button class="btn" data-act="adj-cadd">+ Add a credit</button>
  <div class="note">Discounts and credits lower what each vial cost you. They’re spread across the items by value, like shipping.</div></div>`}
function adjLines(c){return `${c.d?`<div class="line"><span>Discount ${pct(c.d)} (items only)</span><b class="money credit">−${cad(c.discCAD)}</b></div>`:''}${c.tp?`<div class="line"><span>Tax ${pct(c.tp)}</span><b class="money">+${cad(c.taxCAD)}</b></div>`:''}${r2(c.credCAD)?`<div class="line"><span>Credits</span><b class="money credit">−${cad(c.credCAD)}</b></div>`:''}`}
function adjSaveData(o,fx){
  const credits=(o.credits||[]).filter(c=>num(c.amt)>0).map(c=>({amount:r2(num(c.amt)),currency:c.cur,cad:r2(num(c.amt)*(c.cur==='USD'?num(fx):1)),note:String(c.note||'').trim()}));
  return{d:adjPct(o),t:adjTax(o),credits};
}
/* edit discount / credits on a saved purchase */
let PA=null;
function openPurchAdj(id){const p=S.purchases.find(x=>x.id===id);if(!p)return;PF=null;
  PA={id,disc:pDiscPct(p)?String(pDiscPct(p)):'',tax:pTaxPct(p)?String(pTaxPct(p)):'',credits:pCredits(p).map(c=>({amt:String(c.amount??c.cad),cur:c.currency||'CAD',note:c.note||''})),fx:num(p.fxRate)||num(S.fx?.rate)||1.4};
  if(!PA.credits.length&&!PA.disc)PA.credits=[];
  openSheet('Discount, tax & credits',renderPA)}
function calcPA(){const p=S.purchases.find(x=>x.id===PA.id);const items=pItems(p),ship=num(p.shippingCAD),d=adjPct(PA),tp=adjTax(PA),discCAD=items*d/100,credCAD=adjCred(PA,PA.fx),taxCAD=tp?(items-discCAD+ship)*tp/100:0;return{p,items,ship,d,tp,discCAD,credCAD,taxCAD,total:items+ship-discCAD-credCAD+taxCAD}}
function paTotals(c){return `<div class="line"><span>Items</span><b class="money">${cad(c.items)}</b></div><div class="line"><span>Shipping</span><b class="money">${cad(c.ship)}</b></div>${adjLines(c)}
  <div class="line grand"><span>Order total (CAD)</span><span class="money">${cad(c.total)}</span></div>${(PA.credits||[]).some(x=>x.cur==='USD')?`<div class="note">USD credits use this order’s rate, ${num(PA.fx).toFixed(4)}</div>`:''}`}
function renderPA(){const c=calcPA();if(!c.p){closeSheet();return}
  body().innerHTML=`<div class="note">${esc(fmtDate(c.p.date))}${c.p.supplier?' · '+esc(c.p.supplier):''} · ${plural((c.p.items||[]).length,'item')}</div>
  ${adjFields(PA)}<div class="totals" id="pa-totals">${paTotals(c)}</div>
  <button class="btn primary block" data-act="pa-save">Save</button>`}
function updatePA(){const el=$('#pa-totals');if(el)el.innerHTML=paTotals(calcPA())}
function savePA(){const p=S.purchases.find(x=>x.id===PA.id);if(!p)return closeSheet();
  if(num(PA.disc)>100||num(PA.disc)<0)return toast('Discount must be between 0 and 100%');
  if(num(PA.tax)>100||num(PA.tax)<0)return toast('Tax must be between 0 and 100%');
  const a=adjSaveData(PA,PA.fx);
  if(a.d)p.discountPct=a.d;else delete p.discountPct;
  if(a.t){if(a.t!==pTaxPct(p))p.taxPct=a.t}else delete p.taxPct;
  if(a.credits.length)p.credits=a.credits;else delete p.credits;
  commit();closeSheet();toast('Purchase updated');}
/* Qty box with − / + buttons (v5.2). The buttons change the box and fire its normal input event,
   so tapping and typing go through exactly the same code. Not wrapped in a <label>: a label would pass taps on its text to the − button. */
const stepper=(inp,min=1,max='',blank='')=>{const a=`data-act="step" data-min="${min}" data-max="${max}" data-blank="${blank}"`;
  return `<div class="stepper"><button type="button" class="stp" ${a} data-d="-1" aria-label="One less">−</button>${inp}<button type="button" class="stp" ${a} data-d="1" aria-label="One more">+</button></div>`};
function renderPF(){
  const c=calcPF(),usesUSD=PF.lines.some(l=>l.cur==='USD')||PF.shipCur==='USD';
  body().innerHTML=`
  <div class="grid2"><label class="field"><span>Date</span><input type="date" id="pf-date" data-pf="date" value="${esc(PF.date)}"></label>
  <label class="field"><span>Supplier (optional)</span><input id="pf-sup" data-pf="supplier" value="${esc(PF.supplier)}" placeholder="Supplier"></label></div>
  <label class="field"><span>Exchange rate for this order · 1 USD =</span><input id="pf-fx" data-pf="fx" inputmode="decimal" value="${esc(PF.fx)}"></label>
  <div class="note">${S.fx?`Your current rate ${num(S.fx.rate).toFixed(4)} (as of ${esc(fmtDate(S.fx.asOf))}) is filled in; tap ↻ at the top to refresh it. Change it if your card charged a different rate. It stays locked to this order.`:'Enter the USD → CAD rate for this order.'}</div>
  <h2>Items</h2>
  ${PF.lines.map((l,i)=>{const p=prod(l.pid),cl=c.lines[i];
    if(NI&&NI.line===i)return newItemForm();
    return `<div class="lineform">
    <div class="top-row"><select class="inp" id="pf-pid-${i}" data-pfl="pid" data-i="${i}" aria-label="Item">${productOptions(l.pid,{withNew:true})}</select>
    ${PF.lines.length>1?`<button class="x" data-act="pf-rm" data-i="${i}" aria-label="Remove line">×</button>`:''}</div>
    <div class="opts">
      <div class="seg" role="group" aria-label="Kit or single">${['kit','single'].map(v=>`<button data-act="pf-set" data-k="mode" data-v="${v}" data-i="${i}" aria-pressed="${l.mode===v}">${v==='kit'?'Kit (10)':'Single'}</button>`).join('')}</div>
      <div class="seg" role="group" aria-label="Currency">${['USD','CAD'].map(v=>`<button data-act="pf-set" data-k="cur" data-v="${v}" data-i="${i}" aria-pressed="${l.cur===v}">${v}</button>`).join('')}</div>
    </div>
    <div class="grid2"><div class="field"><span>Qty (${l.mode==='kit'?'kits':'units'})</span>${stepper(`<input id="pf-qty-${i}" data-pfl="qty" data-i="${i}" inputmode="decimal" value="${esc(l.qty)}" aria-label="Qty">`)}</div>
    <label class="field"><span>Cost per ${l.mode==='kit'?'kit':'unit'} (${l.cur})</span><input id="pf-cost-${i}" data-pfl="cost" data-i="${i}" inputmode="decimal" value="${esc(l.cost)}" placeholder="0.00"></label></div>
    <div class="calc" data-calc="${i}">${calcText(cl,p)}</div>
    <div class="opts" style="align-items:center"><span class="note" style="font-weight:700">For</span>
      <div class="seg" role="group" aria-label="Who this item is for">${[['me','Me'],['tristan',PARTNER]].map(([v,lb])=>`<button data-act="pf-set" data-k="for" data-v="${v}" data-i="${i}" aria-pressed="${(l.for||'me')===v}">${lb}</button>`).join('')}</div>
      <div class="seg" role="group" aria-label="Paid to supplier">${[[true,'Paid'],[false,'Not paid']].map(([v,lb])=>`<button data-act="pf-paid" data-v="${v}" data-i="${i}" aria-pressed="${l.paid!==false===v}">${lb}</button>`).join('')}</div></div>
    <div class="opts" style="align-items:end"><div class="field" style="flex:1"><span>Received so far (${cl.units?plural(cl.units,unitWord(p))+' ordered':'units'})</span>${stepper(`<input id="pf-recv-${i}" data-pfl="recv" data-i="${i}" inputmode="numeric" value="${esc(l.recv??'0')}" aria-label="Received so far">`,0)}</div>
      <button class="btn sm" data-act="pf-recvall" data-i="${i}">All arrived</button></div></div>`}).join('')}
  <button class="btn" data-act="pf-add">+ Add another item</button>
  <div class="note">Items only go into your stock once they’re received. ${PARTNER}’s items never go into your stock: he pays full price plus his share of shipping.</div>
  <h2>Shipping</h2>
  <div class="lineform"><div class="opts" style="align-items:end">
    <label class="field" style="flex:1"><span>Shipping cost</span><input id="pf-ship" data-pf="ship" inputmode="decimal" value="${esc(PF.ship)}" placeholder="0.00"></label>
    <div class="seg" role="group" aria-label="Shipping currency">${['USD','CAD'].map(v=>`<button data-act="pf-shipcur" data-v="${v}" aria-pressed="${PF.shipCur===v}">${v}</button>`).join('')}</div></div>
    <div class="note">Shipping is spread across the items by value, so each vial’s cost includes its share.</div></div>
  ${adjFields(PF)}
  <label class="field"><span>Note (optional)</span><input id="pf-note" data-pf="note" value="${esc(PF.note)}"></label>
  <div class="totals" id="pf-totals">${pfTotals(c,usesUSD)}</div>
  <button class="btn primary block" data-act="pf-save">${PF.id?'Save changes':'Save purchase'}</button>`;
}
function calcText(cl,p){return `<span>${cl.units?plural(cl.units,unitWord(p)):'—'}${cl.units&&cl.landed?` · ${cad(cl.landed/cl.units)}/${unitWord(p)} ${cl.for==='tristan'?`for ${PARTNER} with shipping`:'landed'}`:''}</span><b>${cad(cl.cad)}</b>`}
function pfTotals(c,usesUSD){return `<div class="line"><span>Items</span><b class="money">${cad(c.items)}</b></div>
  <div class="line"><span>Shipping</span><b class="money">${cad(c.shipCAD)}</b></div>${adjLines(c)}
  <div class="line grand"><span>Total (CAD)</span><span class="money">${cad(c.total)}</span></div>
  ${c.triItems?`<div class="line"><span>${PARTNER} pays · items ${cad(c.triItems)} + ${pct(c.triShare*100)} of shipping ${cad(c.triShip)}${c.triTax?` + tax ${cad(c.triTax)}`:''}</span><b class="money">${cad(c.triTotal)}</b></div>
  <div class="line"><span><b>Your cost</b></span><b class="money">${cad(c.total-c.triTotal)}</b></div>`:''}
  ${usesUSD?`<div class="note">USD converted at ${num(PF.fx).toFixed(4)}</div>`:''}`}
function updatePF(){const c=calcPF();c.lines.forEach((cl,i)=>{const el=document.querySelector(`[data-calc="${i}"]`);if(el)el.innerHTML=calcText(cl,prod(cl.pid))});$('#pf-totals').innerHTML=pfTotals(c,PF.lines.some(l=>l.cur==='USD')||PF.shipCur==='USD')}
function buildPurchase({date,supplier,note,fx,lines,ship,shipCur,look,adj}){
  // lines: [{pid,mode,cur,qty,cost,units?,lineCAD?,landedCAD?}]
  const L=lines.map(l=>{const q=num(l.qty),c=num(l.cost);const units=l.units!=null&&l.units!==''?num(l.units):Math.round(q*(l.mode==='kit'?KIT:1)*1000)/1000;
    const lineCAD=l.lineCAD!=null&&l.lineCAD!==''?num(l.lineCAD):q*c*(l.cur==='USD'?num(fx):1);return{...l,q,c,units,lineCAD}});
  const shipCAD=num(ship.cad!=null&&ship.cad!==''?ship.cad:num(ship.amt)*(shipCur==='USD'?num(fx):1));
  const items=sum(L,l=>l.lineCAD);
  return{date:date||today(),supplier:supplier||'',note:note||'',fxRate:num(fx),
    items:L.map(l=>{const p=(look&&look(l.pid))||prod(l.pid);const landed=l.landedCAD!=null&&l.landedCAD!==''?num(l.landedCAD):l.lineCAD+(items?shipCAD*l.lineCAD/items:(L.length?shipCAD/L.length:0));
      return{productId:l.pid,name:label(p),category:p?.category||'peptide',mode:l.mode,currency:l.cur,qty:l.q,unitCost:r2(l.c),units:l.units,lineCAD:r2(l.lineCAD),landedCAD:r2(landed),
        ...(l.for==='tristan'?{for:'tristan'}:{}),...(l.recv!=null&&l.recv!==''?{recvUnits:Math.min(l.units,Math.max(0,Math.round(num(l.recv))))}:{}),...(typeof l.paid==='boolean'?{paid:l.paid}:{})}}),
    shipping:r2(num(ship.amt)),shippingCurrency:shipCur,shippingCAD:r2(shipCAD),itemsCAD:r2(items),totalCAD:r2(items+shipCAD),...(adj&&adj.d?{discountPct:adj.d}:{}),...(adj&&adj.t?{taxPct:adj.t}:{}),...(adj&&adj.credits&&adj.credits.length?{credits:adj.credits}:{}),createdAt:Date.now()};
}
function savePF(gs){
  const c=calcPF(),lines=c.lines.filter(l=>l.pid&&num(l.qty)>0);
  if(!lines.length&&!c.shipCAD)return toast('Add at least one item');
  if(lines.some(l=>l.cost===''))return toast('Enter a cost for each item');
  if((lines.some(l=>l.cur==='USD')||(PF.shipCur==='USD'&&c.shipCAD)||PF.credits.some(x=>x.cur==='USD'&&num(x.amt)>0))&&!(num(PF.fx)>0))return toast('Enter the exchange rate');
  if(num(PF.disc)>100||num(PF.disc)<0)return toast('Discount must be between 0 and 100%');
  if(num(PF.tax)>100||num(PF.tax)<0)return toast('Tax must be between 0 and 100%');
  if(lines.some(l=>!/^\s*\d+\s*$/.test(String(l.recv??'0'))||num(l.recv)>l.units))return toast('Received must be a whole number, no more than the units ordered');
  // v5.0: peptides marked received here need a batch # (or N/A) too. from = what this line had received before this edit.
  const fromOf=l=>l.orig?recvU(l.orig):0;
  if(gs===undefined){const groups=lotGroups(lines.map((l,ix)=>({ix,pid:l.pid,mode:l.mode,from:fromOf(l),to:Math.round(num(l.recv)),units:l.units,tri:l.for==='tristan'})));
    if(groups.length)return openBT(groups,g=>savePF(g),renderPF);gs=[]}
  const lotPlan=lines.map((l,ix)=>({from:fromOf(l),base:l.orig&&Array.isArray(l.orig.lots)?clone(l.orig.lots):null,gs:gs.filter(g=>g.ix===ix)}));
  const putLots=items=>items.forEach((it,ix)=>{const pl=lotPlan[ix];if(!pl||isTri(it))return;if(pl.gs.length||pl.base)setLineLots(it,pl.from,pl.base,pl.gs)});
  const doc=buildPurchase({date:PF.date,supplier:PF.supplier.trim(),note:PF.note.trim(),fx:PF.fx,lines,ship:{amt:PF.ship},shipCur:PF.shipCur,adj:adjSaveData(PF,PF.fx)});
  if(!PF.id){putLots(doc.items);S.purchases.push({id:uid(),...doc});commit();toast(gs.length?'Purchase saved · batch numbers saved':'Purchase saved');closeSheet();return}
  const p=S.purchases.find(x=>x.id===PF.id);if(!p)return closeSheet();
  // Edit: if the money side (items, quantities, costs, currencies, shipping, rate) is unchanged, keep every stored figure exactly as it was
  // and only change what was edited. Otherwise the order is recalculated like a new one.
  const sigNew=canon({l:lines.map(l=>[l.pid,l.mode,l.cur,num(l.qty),r2(num(l.cost))]),s:[r2(num(PF.ship)),PF.shipCur],fx:lines.some(l=>l.cur==='USD')||(PF.shipCur==='USD'&&num(PF.ship))?num(PF.fx):null});
  const old=p.items||[];
  const sigOld=canon({l:old.map(i=>[i.productId,i.mode==='kit'?'kit':'single',i.currency==='CAD'?'CAD':'USD',num(i.qty),r2(num(i.unitCost))]),s:[r2(num(p.shipping)),p.shippingCurrency==='CAD'?'CAD':'USD'],fx:old.some(i=>i.currency!=='CAD')||(p.shippingCurrency!=='CAD'&&num(p.shipping))?num(p.fxRate):null});
  const same=sigNew===sigOld&&lines.length===old.length&&lines.every((l,ix)=>l.orig===old[ix]);
  if(same){
    lines.forEach((l,ix)=>{const it=old[ix];
      if(l.for==='tristan')it.for='tristan';else delete it.for;
      const r=Math.min(lineUnits(it),Math.max(0,Math.round(num(l.recv))));if(r!==recvU(it))it.recvUnits=r;
      if(l.paid!==linePaid(it))it.paid=l.paid});
  }else{p.items=doc.items;['shipping','shippingCurrency','shippingCAD','itemsCAD','totalCAD','fxRate'].forEach(k=>p[k]=doc[k])}
  putLots(p.items);
  p.date=doc.date;p.supplier=doc.supplier;p.note=doc.note;
  const a=adjSaveData(PF,same?p.fxRate:PF.fx);
  if(a.d){if(a.d!==pDiscPct(p))p.discountPct=a.d}else delete p.discountPct;
  if(a.t){if(a.t!==pTaxPct(p))p.taxPct=a.t}else delete p.taxPct;
  const credKey=cs=>canon((cs||[]).map(c=>[num(c.amount),c.currency||'CAD',String(c.note||'').trim()]));
  if(!a.credits.length)delete p.credits;else if(credKey(a.credits)!==credKey(pCredits(p))||!same)p.credits=a.credits;
  commit();toast('Purchase updated');closeSheet();
}

/* ---------- sale form ---------- */
let SF=null;
function openSale(id){
  const s=id?S.sales.find(x=>x.id===id):null;
  SF=s?{id:s.id,customer:s.customer,date:s.date,pick:'',qty:'1',price:'',lines:(s.items||[]).map(i=>({pid:i.productId,qty:String(i.qty),price:String(i.mm&&i.list!=null?i.list:i.unitPrice),lots:Array.isArray(i.lotPick)?i.lotPick.map(x=>({code:x.code,qty:String(x.qty)})):null})),discount:String(num(s.discountPct)),note:s.note||'',createdAt:s.createdAt,loc:locOf(s),mm:!!s.mm}
     :{id:null,customer:'',date:today(),pick:'',qty:'1',price:'',lines:[],discount:'0',note:'',loc:memLoc('nova-sale-loc')};
  SF.seen=new Set();SF.lotEdit=null;SF.levelKey=custKey(SF.customer);SF.discAuto=false;
  openSheet(s?(s.web?'Online order':'Open order'):'New sale',renderSF);
}
function sfLevelNote(){const c=custLevel(SF.customer);if(c)return `<span class="pill paid">Price level</span> ${esc(levelTxt(c))}${SF.id?' · applies to items you add':''} <button class="linkbtn" data-act="cl-open" data-name="${esc(c.name)}">Edit</button>`;
  return custKey(SF.customer)?`<button class="linkbtn" data-act="cl-open" data-name="${esc(SF.customer.trim())}">+ Set a price level for ${esc(SF.customer.trim())}</button>`:''}
function sfCalc(){const sub=sum(SF.lines,l=>num(l.qty)*sfUnit(l));const d=Math.min(100,Math.max(0,num(SF.discount)));const disc=sub*d/100;const reg=SF.mm?sum(SF.lines,l=>num(l.qty)*num(l.price)):sub;return{sub,d,disc,total:sub-disc,count:sum(SF.lines,l=>l.qty),reg,mm:reg-sub}}
function sfAvail(pid){return freeL(stats(SF.id).get(pid),SF.loc)-sum(SF.lines.filter(l=>l.pid===pid),l=>l.qty)}
function renderSF(){
  SF.koOk=false;
  const c=sfCalc(),pp=prod(SF.pick),left=pp?sfAvail(pp.id):0,st=stats(SF.id),plan=sfLotPlan();
  const names=[...new Set(S.sales.map(s=>String(s.customer||'').trim()).concat((S.customers||[]).map(c=>String(c.name||'').trim())).filter(Boolean))].sort();
  const anyStock=sortedProducts().some(p=>freeL(st.get(p.id),SF.loc)>0);
  const elsewhere=pid=>{const s=st.get(pid);return locs().filter(l=>l.id!==SF.loc&&atL(s,l.id)>0).map(l=>`${esc(l.name)} has ${atL(s,l.id)}`).join(' · ')};
  body().innerHTML=`
  ${SF.web?sfWebNote():''}${SF.id?`<div class="note"><span class="pill open">Open order</span> These items are set aside as pending. Finish the sale at pickup, or cancel to put them back in stock.${(s=>s&&s.email?`<br>Online order · ${esc(s.phone||'')} · ${esc(s.email)}`:'')(S.sales.find(x=>x.id===SF.id))}</div>`:''}
  <div class="grid2"><label class="field"><span>Customer</span><input id="sf-cust" data-sf="customer" list="custlist" value="${esc(SF.customer)}" placeholder="Customer name" autocomplete="off"></label>
  <label class="field"><span>Date</span><input type="date" id="sf-date" data-sf="date" value="${esc(SF.date)}"></label></div>
  <datalist id="custlist">${names.map(n=>`<option value="${esc(n)}">`).join('')}</datalist>
  <div class="note" id="sf-level">${sfLevelNote()}</div>
  ${multiLoc()?`<h2>Taking stock from</h2>${locSeg('sf-loc',SF.loc)}`:''}
  <h2>Add items</h2>
  <div class="lineform">
    <div class="pick-row">${photoOf(pp)?`<img class="thumb" src="${photoOf(pp)}" alt="">`:''}<select class="inp" id="sf-pick" data-sf="pick" aria-label="Item">${productOptions(SF.pick,{sale:SF})}</select></div>
    <div class="grid2"><div class="field"><span>Qty (${unitWord(pp)}s)</span>${stepper(`<input id="sf-qty" data-sf="qty" inputmode="numeric" value="${esc(SF.qty)}" aria-label="Qty">`)}</div>
    <label class="field"><span>Price each (CAD)</span><input id="sf-price" data-sf="price" inputmode="decimal" value="${esc(SF.price)}" placeholder="0.00"></label></div>
    ${pp?`<div class="${num(SF.qty)>left?'warn':'note'}">${Math.max(0,left)} available${multiLoc()?` at ${esc(locName(SF.loc))}`:''}${num(st.get(pp.id).pendAt[SF.loc])?` · ${num(st.get(pp.id).pendAt[SF.loc])} pending in other open orders`:''}${num(SF.qty)>left?` · you can still add it as a back-order`:''}${multiLoc()&&elsewhere(pp.id)?`<br>${elsewhere(pp.id)}`:''}</div>`:''}
    <button class="btn teal" data-act="sf-add" ${SF.pick?'':'disabled'}>Add to sale</button>
  </div>
  ${!anyStock&&!SF.lines.length?`<div class="note">Nothing is in stock right now. You can still start an open order — it can be finished once the stock comes in.</div>`:''}
  <h2>This sale</h2>
  <div class="panel">${SF.lines.length?SF.lines.map((l,i)=>`<div class="cart-item"><div class="cart-head"><div class="cart-name">${photoOf(prod(l.pid))?`<img class="thumb sm" src="${photoOf(prod(l.pid))}" alt="">`:''}<div><b>${esc(label(prod(l.pid)))}</b><small>${cad(num(l.qty)*sfUnit(l))}</small></div></div>
    <button class="x" data-act="sf-rm" data-i="${i}" aria-label="Remove">×</button></div>
    <div class="grid2 cart-ctrls"><div class="field"><span>Qty</span>${stepper(`<input class="inp" id="sf-lq-${i}" data-sfl="qty" data-i="${i}" inputmode="numeric" value="${esc(l.qty)}" aria-label="Quantity">`)}</div>
    <label class="field"><span>Price each</span><input class="inp" id="sf-lp-${i}" data-sfl="price" data-i="${i}" inputmode="decimal" value="${esc(l.price)}" aria-label="Price each"></label></div><div class="lotrow" id="sf-lot-${i}">${sfLotRow(i,plan[i])}</div></div>`).join(''):`<div class="note">No items yet. Pick from the list above — add as many as you like.</div>`}</div>
  <label class="field"><span>Discount % (type any amount)</span><input id="sf-disc" data-sf="discount" inputmode="decimal" value="${esc(SF.discount)}"></label>
  <div class="chips">${[[0,'No discount'],[20,'20% · 10-vial deal']].map(([v,l])=>`<button class="chip" data-act="sf-disc" data-v="${v}" aria-pressed="${num(SF.discount)===v}">${l}</button>`).join('')}</div>
  ${SF.web||SF.mm?sfMmChip():''}
  <label class="field"><span>Note (optional)</span><input id="sf-note" data-sf="note" value="${esc(SF.note)}"></label>
  <div class="totals" id="sf-totals">${sfTotals(c)}</div>
  ${(sh=>sh.length?`<div class="warnbox"><b>Can’t finish yet</b><div>Short ${esc(shortText(sh))}${multiLoc()?` at ${esc(locName(SF.loc))}`:''}. ${multiLoc()?'Move stock there or take it from another location, or save it as an open order.':'Save it as an open order, then finish it once you log a purchase or adjust stock.'}</div></div>`:'')(shortages(SF.lines,SF.id,SF.loc))}
  ${SF.web?`<button class="btn primary block" data-act="sf-open">Confirm order${(webOf(SF.web)||{}).email?' &amp; email the customer':''}</button>
  <button class="btn ghost block" data-act="close">Not now · keep it pending</button>
  <button class="btn outline-red block" data-act="web-decline" data-id="${esc(SF.web)}">Decline order</button>`:`<div class="note">When you tap Finish sale, you’ll be asked whether it’s been paid.</div>
  <div class="grid2"><button class="btn block" data-act="sf-open">${SF.id?'Save changes':'Save as open order'}</button>
  <button class="btn primary block" data-act="sf-finish">Finish sale</button></div>`}
  ${SF.id?`<button class="btn block" data-act="doc" data-kind="order" data-id="${esc(SF.id)}">Order confirmation (JPEG)</button><div class="note">The confirmation uses the order as last saved. Save changes first if you’ve edited it.</div>
  <button class="btn outline-red block" data-act="sf-cancel">Cancel order · put items back in stock</button>`:''}`;
  sfNotes(plan);
}
/* Which batch each peptide line takes (v5.1). With only one batch in stock it's used automatically;
   with more than one you choose — tap a batch for the whole line, or split it across batches. */
function sfLotPlan(){const books={},used={},plan=[];
  const bk=pid=>books[pid]||(books[pid]=lotBook(pid)),us=pid=>used[pid]||(used[pid]={});
  SF.lines.forEach((l,i)=>{if(!isPep(l.pid)||!Array.isArray(l.lots))return;const q=Math.max(0,Math.round(num(l.qty))),u=us(l.pid);
    const a=l.lots.map(x=>({code:normLot(x.code),qty:Math.max(0,Math.round(num(x.qty)))})).filter(x=>x.qty>0);a.forEach(x=>u[x.code]=(u[x.code]||0)+x.qty);
    plan[i]={manual:true,alloc:a,short:q-sum(a,x=>x.qty),book:bk(l.pid),opts:lotOpts(bk(l.pid))}});
  SF.lines.forEach((l,i)=>{if(!isPep(l.pid)||Array.isArray(l.lots))return;const b=bk(l.pid),u=us(l.pid),q=Math.max(0,Math.round(num(l.qty)));
    const left=lotOpts(b).filter(o=>o.qty-(u[o.code]||0)>0);
    if(left.length>1&&q>0){plan[i]={manual:false,need:true,alloc:[],short:q,book:b,opts:left};return}
    const r=allocLots(b,q,u);plan[i]={manual:false,alloc:r.alloc,short:r.short,book:b,opts:left}});
  return plan}
function sfLotRow(i,pl){if(!pl)return'';const l=SF.lines[i],q=Math.max(0,Math.round(num(l.qty)));
  const first=(()=>{let f=null;(pl.opts||[]).forEach(o=>{const e=lotExp(l.pid,o.code);if(e&&(!f||e<f.e))f={c:o.code,e}});return f&&f.c})();
  const optInfo=o=>`${o.qty} in stock${o.entered?' · entered '+esc(fmtDate(o.entered)):''}${lotExp(l.pid,o.code)?' · exp '+esc(fmtDate(lotExp(l.pid,o.code))):''}${o.code&&o.code===first&&(pl.opts||[]).length>1?' · <b>expires first</b>':''}`;
  const noteP=code=>code&&lotNote(l.pid,code)?' <span class="pill lotnote">Note</span>':'';
  if(SF.lotEdit===i){const opts=lotOpts(pl.book);pl.alloc.forEach(a=>{if(!opts.some(o=>o.code===a.code))opts.push({code:a.code,qty:0})});
    const val=c=>{const a=(l.lots||[]).find(x=>normLot(x.code)===c);return a?String(a.qty):''};
    return `<div class="lotedit"><div class="lotlab">Split across batches · ${plural(q,'vial')}</div>
      ${opts.map(o=>`<div class="opt"><span>${esc(lotName(o.code))}${noteP(o.code)}<small>${optInfo(o)}</small></span>
        ${stepper(`<input class="inp" data-sflot="${i}" data-code="${esc(o.code)}" inputmode="numeric" value="${esc(val(o.code))}" placeholder="0" aria-label="Vials from ${esc(lotName(o.code))}">`,0)}</div>`).join('')}
      <div class="note" id="sf-lotsum-${i}">${sfLotSum(i)}</div>
      <div class="row"><button class="btn sm primary" data-act="sf-lot-done" data-i="${i}">Done</button></div></div>`}
  if(pl.need)return `<div class="lotedit choose"><div class="lotlab">Which batch? · ${plural(q,'vial')}</div>
      ${pl.opts.map(o=>`<button class="lotpick" data-act="sf-lot-all" data-i="${i}" data-code="${esc(o.code)}"><span><b>${esc(lotName(o.code))}</b>${noteP(o.code)}<small>${optInfo(o)}</small></span><span class="go">${o.qty>=q?`Use for all ${q}`:`Only ${o.qty}`}</span></button>`).join('')}
      <button class="linkbtn" data-act="sf-lot-edit" data-i="${i}">Split across batches</button></div>`;
  const ent=c=>{const b=pl.book.all.find(x=>x.code===c);return b&&b.entered?` <small>entered ${esc(fmtDate(b.entered))}</small>`:''};
  const txt=pl.alloc.length?pl.alloc.map(a=>`${esc(a.code?(isNA(a.code)?'N/A':a.code):'No batch #')} × ${a.qty}${ent(a.code)}`).join(' · '):'—';
  const many=lotOpts(pl.book).length>1;
  return `<span class="lotlab">Batch</span><span class="lottxt">${txt}</span>${pl.alloc.some(a=>a.code&&lotNote(l.pid,a.code))?'<span class="pill lotnote">Note</span>':''}
    ${pl.manual&&pl.short!==0?`<span class="warn">${sum(pl.alloc,a=>a.qty)} of ${q} chosen</span>`:(!pl.manual&&pl.short>0?`<span class="note">${pl.short} not in stock yet</span>`:'')}
    ${many||pl.manual?`<button class="btn sm ghost" data-act="sf-lot-change" data-i="${i}">Change</button>`:''}`}
function sfLotSum(i){const l=SF.lines[i],q=Math.max(0,Math.round(num(l.qty))),n=sum(l.lots||[],x=>Math.max(0,Math.round(num(x.qty))));
  return n===q?`${n} of ${q} chosen ✓`:`<span class="warn">${n} of ${q} chosen</span>`}
function sfLotRefresh(){const plan=sfLotPlan();SF.lines.forEach((l,i)=>{if(SF.lotEdit===i){const el=$('#sf-lotsum-'+i);if(el)el.innerHTML=sfLotSum(i);return}const el=$('#sf-lot-'+i);if(el)el.innerHTML=sfLotRow(i,plan[i])});sfNotes(plan)}
/* Pop up each batch note once per sale, as soon as that batch is in the sale */
function sfNotes(plan){const out=[];(plan||[]).forEach((pl,i)=>{if(!pl)return;const pid=SF.lines[i].pid;pl.alloc.forEach(a=>{if(!a.code)return;const n=lotNote(pid,a.code),k=pid+'|'+a.code;if(n&&!SF.seen.has(k)){SF.seen.add(k);out.push({pid,code:a.code,note:n})}})});lotPopup(out)}
/* Problems that stop a sale being finished with these batches */
function sfLotErrors(plan){const errs=[],tot={};
  plan.forEach((pl,i)=>{if(!pl)return;const l=SF.lines[i],q=Math.max(0,Math.round(num(l.qty)));
    if(pl.need)errs.push(`${label(prod(l.pid))}: choose which batch you’re using.`);
    if(pl.manual&&sum(pl.alloc,a=>a.qty)!==q)errs.push(`${label(prod(l.pid))}: batches add up to ${sum(pl.alloc,a=>a.qty)} of ${q}. Tap Change to fix.`);
    pl.alloc.forEach(a=>{const k=l.pid+'|'+a.code;tot[k]=(tot[k]||0)+a.qty})});
  Object.entries(tot).forEach(([k,n])=>{const cut=k.indexOf('|'),pid=k.slice(0,cut),code=k.slice(cut+1);const have=lotHave(plan.find(p=>p&&p.book.pid===pid).book,code);if(n>have)errs.push(`${label(prod(pid))}: only ${have} left in ${code?'batch '+code:'stock with no batch #'}, ${n} chosen.`)});
  return errs}
function sfTotals(c){return `${c.mm>0.004?`<div class="line"><span>Regular price</span><b class="money">${cad(c.reg)}</b></div><div class="line"><span>Mix &amp; match · ${MM_PCT}% off ${plural(sfPepCount(),'peptide')}</span><b class="money">−${cad(c.mm)}</b></div>`:''}<div class="line"><span>Subtotal · ${plural(c.count,'item')}</span><b class="money">${cad(c.sub)}</b></div>
 ${c.d?`<div class="line"><span>Discount ${pct(c.d)}</span><b class="money">−${cad(c.disc)}</b></div>`:''}
 <div class="line grand"><span>Total (CAD)</span><span class="money">${cad(c.total)}</span></div>`}
function saveSF(mode,paidAns){
  if(!SF.customer.trim())return toast('Enter the customer’s name');
  const lines=SF.lines.filter(l=>num(l.qty)>0);
  if(!lines.length)return toast('Add at least one item');
  const finish=mode==='finish';
  if(finish){const sh=shortages(lines,SF.id,SF.loc);if(sh.length)return toast(`Can’t finish yet: short ${shortText(sh)}${multiLoc()?` at ${locName(SF.loc)}`:''}. ${multiLoc()?'Move stock there or choose another location.':'Log a purchase or adjust stock first.'}`);
    const ko=knockOn(lines,SF.id,SF.loc);if(ko.length&&!SF.koOk){SF.koOk=true;const b=document.querySelector('[data-act="sf-finish"]');if(b){b.textContent='Tap again to finish';b.classList.add('armed')}
      return toast(`Finishing this leaves ${ko.map(k=>`${k.cust}’s order short ${k.short} × ${label(prod(k.pid))}`).join('; ')}`)}
    const le=sfLotErrors(sfLotPlan());if(le.length)return toast(le[0]);
    if(paidAns===undefined)return askPaid();}
  const c=sfCalc(),plan=sfLotPlan();
  /* v5.0: a finished sale keeps the batches it took (untagged stock isn't listed). An open order only remembers batches you picked by hand. */
  const lotsOf=l=>{const pl=plan[SF.lines.indexOf(l)];if(!pl)return{};if(finish){const k=keepLots(pl.alloc);return k.length?{lots:k}:{}}
    return pl.manual?{lotPick:pl.alloc.map(a=>({code:a.code,qty:a.qty}))}:{}};
  const prev=SF.id?S.sales.find(x=>x.id===SF.id):null;
  const web=SF.web&&!prev?webOf(SF.web):null;
  if(SF.web&&!web)return toast('That online order isn’t here any more');
  if(web&&S.sales.some(x=>x.id===web.id))return toast('This order is already in your open orders');
  const doc={id:SF.id||(web?web.id:uid()),customer:SF.customer.trim(),date:SF.date||today(),note:SF.note.trim(),
    items:lines.map(l=>({productId:l.pid,name:label(prod(l.pid)),qty:num(l.qty),unitPrice:r2(sfUnit(l)),...(SF.mm&&isPep(l.pid)?{list:r2(num(l.price)),mm:true}:{}),...lotsOf(l)})),
    subtotal:r2(c.sub),discountPct:c.d,discount:r2(c.disc),total:r2(c.sub-c.disc),
    loc:okLoc(SF.loc)?SF.loc:MAIN_LOC,status:finish?'completed':'open',paid:finish&&paidAns===true,paidDate:finish&&paidAns===true?today():null,completedDate:finish?today():null,createdAt:prev?.createdAt||Date.now()};
  if(doc.items.some(i=>i.mm))doc.mm=true;else if(prev)delete prev.mm;
  if(web){doc.web=web.id;doc.phone=String(web.phone||'');doc.email=String(web.email||'');web.status='confirmed';web.saleId=doc.id;web.confirmedAt=Date.now()}
  if(prev)Object.assign(prev,doc);else S.sales.push(doc);
  if(!web)keepLoc('nova-sale-loc',doc.loc);
  if(web){commit();SF=null;if(doc.email)mailSheet(doc.id);else afterSave(doc,false);return}
  commit();afterSave(doc,finish);
}

function askPaid(){
  const c=sfCalc();
  body().innerHTML=`<div class="askpaid"><div class="ap-q">Has <b>${esc(SF.customer.trim())}</b> paid?</div>
    <div class="ap-amt">${cad(c.sub-c.disc)}</div>
    <button class="btn primary block" data-act="sf-paid-yes">Yes, it’s paid</button>
    <button class="btn block" data-act="sf-paid-no">No, add to Unpaid</button>
    <button class="btn ghost block" data-act="sf-paid-back">Back to the order</button></div>`;
}

/* ---------- product / adjust ---------- */
let AF=null;
function openAdjust(pid=''){LT=null;AF={pid,dir:'out',qty:'1',reason:'personal',date:today(),note:'',edit:null,loc:okLoc(S.invLoc)?S.invLoc:MAIN_LOC,lot:'',tag:{code:'',qty:'',note:''}};openSheet(pid?label(prod(pid)):'Adjust stock',renderAF,{liveRefresh:true})}
function renderAF(){
  const st=stats(),p=prod(AF.pid),s=p?st.get(p.id):null;
  if(p&&!AF.edit)AF.edit={name:p.name,strength:p.strength||'',price:String(p.price??''),category:p.category||'peptide'};
  const reasons=AF.dir==='out'?['personal','damaged','recount']:['returned','added','recount'];
  if(!reasons.includes(AF.reason))AF.reason=reasons[0];
  const hist=p?S.adjustments.filter(a=>a.productId===p.id).sort(byDateDesc):[];
  const holds=p?S.sales.filter(x=>ST(x)==='open'&&(x.items||[]).some(i=>i.productId===p.id)):[];
  body().innerHTML=`
  ${p?(photoOf(p)?`<img class="hero-vial" src="${photoOf(p)}" alt="${esc(label(p))} vial">`:`<div class="hero-vial empty-photo"><span class="cap" style="background:${capColor(p)}"></span><span>No photo yet</span></div>`):''}
  ${p?`<div class="kpis">${kpi('On hand',s.onHand,'hl')}${kpi('Pending',s.pending)}${kpi('Available',s.available)}</div>
  ${multiLoc()?`<div class="kpis${locs().length===2||locs().length===4?' k4':''}">${locs().map(l=>kpi(esc(l.name),atL(s,l.id),'',num(s.pendAt[l.id])?`${num(s.pendAt[l.id])} pending`:'')).join('')}</div>
  <button class="btn block" data-act="mv-open" data-id="${esc(p.id)}">Move between locations</button>`:''}
  <div class="kpis">${kpi('Avg cost',s.avg?cad(s.avg):'—')}${kpi('Sold',s.sold)}${kpi('Used / lost',s.personal+s.damaged+s.recount)}</div>
  ${s.onOrder||s.lentOut||s.borrowIn||(triWaitingBy()[p.id]||0)?`<div class="note">${[s.onOrder?`${s.onOrder} on order (not arrived yet)`:'',s.lentOut?`${s.lentOut} lent to ${PARTNER}`:'',s.borrowIn?`${s.borrowIn} borrowed from ${PARTNER} (included in on hand)`:'',triWaitingBy()[p.id]?`${triWaitingBy()[p.id]} of ${PARTNER}’s waiting to hand over (not yours, not counted)`:''].filter(Boolean).join(' · ')}</div>`:''}
  <button class="btn block" data-act="cnt-open" data-id="${esc(p.id)}">Count this item</button>
  ${holds.length?`<div class="note">Set aside for: ${holds.map(h=>`${esc(h.customer)} (${sum((h.items||[]).filter(i=>i.productId===p.id),i=>i.qty)})`).join(', ')}</div>`:''}
  ${isPep(p.id)?afBatches(p):''}`:
  `<label class="field"><span>Item</span><select id="af-pid" data-af="pid">${productOptions(AF.pid)}</select></label>`}
  <h2>${AF.dir==='out'?'Pull from stock':'Add to stock'}</h2>
  <div class="lineform">
    <div class="seg" role="group" aria-label="Direction">${[['out','Pull out'],['in','Add in']].map(([v,l])=>`<button data-act="af-dir" data-v="${v}" aria-pressed="${AF.dir===v}">${l}</button>`).join('')}</div>
    ${multiLoc()?`<div class="field"><span>${AF.dir==='out'?'Pull from':'Add to'}</span>${locSeg('af-loc',AF.loc)}</div>${p&&AF.dir==='out'?`<div class="note">${atL(s,AF.loc)} at ${esc(locName(AF.loc))}</div>`:''}`:''}
    <div class="grid2"><div class="field"><span>Qty (${unitWord(p)}s)</span>${stepper(`<input id="af-qty" data-af="qty" inputmode="numeric" value="${esc(AF.qty)}" aria-label="Qty">`)}</div>
    <label class="field"><span>Reason</span><select id="af-reason" data-af="reason">${reasons.map(r=>`<option value="${r}" ${AF.reason===r?'selected':''}>${REASONS[r]}</option>`).join('')}</select></label></div>
    ${AF.pid&&isPep(AF.pid)?afLotField(AF.pid):''}
    <div class="grid2"><label class="field"><span>Date</span><input type="date" id="af-date" data-af="date" value="${esc(AF.date)}"></label>
    <label class="field"><span>Note</span><input id="af-note" data-af="note" value="${esc(AF.note)}" placeholder="Optional"></label></div>
    ${AF.dir==='in'?`<div class="note">Added stock carries no cost. To record stock you paid for, log a purchase instead.</div>`:`<div class="note">Pulled stock is counted at its average cost under Used or lost in Financials.</div>`}
    <button class="btn teal" data-act="af-save" ${AF.pid?'':'disabled'}>${AF.dir==='out'?'Pull':'Add'} ${num(AF.qty)||''} ${unitWord(p)}${num(AF.qty)==1?'':'s'}</button>
  </div>
  ${p?`<h2>Item details</h2><div class="lineform">
    <div class="grid2"><label class="field"><span>Name</span><input id="pe-name" data-pe="name" value="${esc(AF.edit.name)}"></label>
    <label class="field"><span>Strength / size</span><input id="pe-str" data-pe="strength" value="${esc(AF.edit.strength)}"></label></div>
    <div class="grid2"><label class="field"><span>Sale price (CAD)</span><input id="pe-price" data-pe="price" inputmode="decimal" value="${esc(AF.edit.price)}"></label>
    <label class="field"><span>Type</span><select id="pe-cat" data-pe="category">${Object.entries(CAT_LABEL).map(([v,l])=>`<option value="${v}" ${AF.edit.category===v?'selected':''}>${l}</option>`).join('')}</select></label></div>
    <div class="row"><label class="btn" for="pe-photo">${photoOf(p)?'Change photo':'Add photo'}</label><input id="pe-photo" type="file" accept="image/*" hidden>
    ${S.photos[p.id]?`<button class="btn ghost" data-act="pe-photo-reset">${builtinPhoto(p)?'Use original photo':'Remove photo'}</button>`:''}</div>
    <div class="row" style="justify-content:space-between"><button class="btn" data-act="pe-save">Save details</button>
    ${s.bought+s.sold+s.adjIn+s.adjOut+s.pending+s.onOrder+s.lentOut+s.borrowIn===0&&!S.purchases.some(x=>(x.items||[]).some(i=>i.productId===p.id))&&!(S.loans||[]).some(x=>x.productId===p.id)?`<button class="btn danger" data-act="del" data-col="products" data-id="${esc(p.id)}">Delete item</button>`:''}</div></div>
    ${hist.length?`<h2>Adjustments</h2><div class="panel"><div class="lines">${hist.map(adjRow).join('')}</div></div>`:''}`:''}`;
}
function saveAF(){
  const q=Math.round(num(AF.qty));if(!AF.pid)return toast('Choose an item');if(q<=0)return toast('Enter a quantity');
  // v5.0: which batch the vials came out of (or went back into)
  let lots=null;if(isPep(AF.pid)){const bk=lotBook(AF.pid),L=AF.lot||'';
    if(AF.dir==='out'){if(L===''){if(lotOpts(bk).length>1){const el=$('#af-lot');el&&el.focus();return toast('Choose which batch the vials come from')}lots=keepLots(allocLots(bk,q).alloc)}else{const code=L==='__u'?'':L,have=lotHave(bk,code);if(q>have)return toast(`Only ${have} left in ${code?'batch '+code:'stock with no batch #'}`);lots=code?[{code,qty:q}]:[]}}
    else if(L)lots=[{code:normLot(L),qty:q}]}
  S.adjustments.push({id:uid(),productId:AF.pid,name:label(prod(AF.pid)),qty:AF.dir==='out'?-q:q,reason:AF.reason,loc:okLoc(AF.loc)?AF.loc:MAIN_LOC,date:AF.date||today(),note:AF.note.trim(),...(lots&&lots.length?{lots}:{}),createdAt:Date.now()});
  commit();toast(AF.dir==='out'?`Pulled ${q}`:`Added ${q}`);AF.qty='1';AF.note='';AF.lot='';renderAF();
}
/* v5.0: batches on the product sheet */
const lotWhen=b=>b.entered?'Entered '+fmtDate(b.entered):'';
function afBatches(p){const bk=lotBook(p.id),gone=bk.all.filter(b=>b.qty<=0&&!isNA(b.code));const T=AF.tag;
  return `<h2>Batches</h2><div class="panel"><div class="lines">
    ${bk.lots.map(b=>`<button class="line lotbtn" data-act="lot-open" data-pid="${esc(p.id)}" data-code="${esc(b.code)}"><div><b>${esc(lotName(b.code))}</b>${lotNote(p.id,b.code)?' <span class="pill lotnote">Note</span>':''}${expPill(p.id,b.code)}<small>${[lotWhen(b),b.sold?`${b.sold} sold`:''].filter(Boolean).join(' · ')}</small></div><b class="money">${b.qty} ›</b></button>`).join('')}
    ${bk.untagged?`<div class="line"><div>No batch # recorded<small>On the shelf from before batch tracking, or added without one</small></div><b class="money">${bk.untagged}</b></div>`:''}
    ${!bk.lots.length&&!bk.untagged?'<div class="note">None in stock.</div>':''}</div>
    ${gone.length?`<div class="note" style="margin-top:8px">Used up: ${gone.map(b=>`<button class="linkbtn" data-act="lot-open" data-pid="${esc(p.id)}" data-code="${esc(b.code)}">${esc(b.code)}</button>`).join(', ')}</div>`:''}</div>
  ${bk.untagged?`<div class="lineform"><b>Add batch numbers to stock you already have</b>
    <div class="note">${plural(bk.untagged,'vial')} ${bk.untagged==1?'has':'have'} no batch # yet. Tag as many as you know — the rest can stay without one.</div>
    <div class="grid2"><label class="field"><span>Batch #</span><input id="tg-code" data-tg="code" value="${esc(T.code)}" placeholder="Batch #" autocomplete="off" autocapitalize="characters" spellcheck="false"></label>
    <div class="field"><span>Vials (up to ${bk.untagged})</span>${stepper(`<input id="tg-qty" data-tg="qty" inputmode="numeric" value="${esc(T.qty)}" placeholder="${bk.untagged}" aria-label="Vials to tag">`,1,bk.untagged,bk.untagged)}</div></div>
    <label class="field"><span>Internal note (optional)</span><input id="tg-note" data-tg="note" value="${esc(T.note)}" placeholder="Only you see this"></label>
    <button class="btn teal" data-act="tg-save">Tag vials</button></div>`:''}`}
function afLotField(pid){const bk=lotBook(pid),L=AF.lot||'';let opts;
  if(AF.dir==='out'){const o=lotOpts(bk).map(b=>[b.code||'__u',optLabel(b,pid)]);
    // one batch in stock: it's the one. More than one: you choose, nothing is picked for you.
    opts=o.length>1?[['','Choose which batch…'],...o]:o.length?o:[['','None in stock']];if(o.length===1)AF.lot=o[0][0]}
  else opts=[['','No batch #'],...bk.all.filter(b=>!isNA(b.code)).map(b=>[b.code,b.code+(b.entered?' · entered '+fmtDate(b.entered):'')]),[NA_LOT,'N/A']];
  if(!opts.some(o=>o[0]===AF.lot))AF.lot='';
  const n=AF.lot&&AF.lot!=='__u'?lotNote(pid,AF.lot):'';
  return `<label class="field"><span>Batch</span><select id="af-lot" data-af="lot">${opts.map(([v,l])=>`<option value="${esc(v)}" ${AF.lot===v?'selected':''}>${esc(l)}</option>`).join('')}</select></label>
    ${n?`<div class="lothint"><span class="pill lotnote">Note</span> ${esc(n)}</div>`:''}`}
function saveTag(){const p=prod(AF.pid);if(!p)return;const T=AF.tag,code=normLot(T.code),bk=lotBook(p.id),q=Math.round(num(T.qty||bk.untagged));
  if(!code)return toast('Enter the batch #');if(isNA(code))return toast('Leave vials with no batch # untagged');
  if(!(q>0)||!/^\s*\d*\s*$/.test(String(T.qty)))return toast('Enter how many vials');if(q>bk.untagged)return toast(`Only ${bk.untagged} without a batch #`);
  if(!Array.isArray(p.lots))p.lots=[];let m=p.lots.find(x=>normLot(x.code)===code);
  if(!m)p.lots.push(m={code,tagged:0,taggedDate:today()});m.tagged=num(m.tagged)+q;if(T.note.trim())m.note=T.note.trim();
  AF.tag={code:'',qty:'',note:''};commit();toast(`Tagged ${plural(q,'vial')} as ${code}`);renderAF()}
/* v5.0: one batch — where it came from, who received it, and its internal note */
let LT=null;
function openLot(pid,code){AF=null;LT={pid,code:normLot(code),note:String(lotMeta(pid,code)?.note||''),exp:lotExp(pid,code)};openSheet('Batch '+lotName(LT.code),renderLT,{liveRefresh:true})}
function renderLT(){const p=prod(LT.pid);if(!p)return closeSheet();const C=LT.code,bk=lotBook(p.id),b=bk.all.find(x=>x.code===C)||{qty:0,inQ:0,sold:0},meta=lotMeta(p.id,C),mine=l=>normLot(l.code)===C;
  const ins=[];S.purchases.forEach(pu=>(pu.items||[]).forEach(i=>{if(isTri(i)||i.productId!==p.id)return;(i.lots||[]).filter(mine).forEach(l=>ins.push({date:l.date||pu.date,txt:`Received${pu.supplier?' from '+pu.supplier:''}<small>Order of ${esc(fmtDate(pu.date))} · ${i.mode==='kit'?'kit':'single'}</small>`,q:num(l.units)}))}));
  if(meta&&num(meta.tagged)>0)ins.push({date:meta.taggedDate||'',txt:'Tagged on stock you already had',q:num(meta.tagged),tag:true});
  S.adjustments.forEach(a=>{if(a.productId===p.id&&num(a.qty)>0)recLots(a).filter(mine).forEach(l=>ins.push({date:a.date,txt:esc(REASONS[a.reason]||a.reason),q:num(l.qty)}))});
  const sales=[];S.sales.forEach(s=>{if(ST(s)!=='completed')return;let q=0;(s.items||[]).forEach(i=>{if(i.productId===p.id)recLots(i).filter(mine).forEach(l=>q+=num(l.qty))});if(q)sales.push({s,q})});
  sales.sort((x,y)=>byDateDesc(x.s,y.s));
  const outs=[];S.adjustments.forEach(a=>{if(a.productId===p.id&&num(a.qty)<0)recLots(a).filter(mine).forEach(l=>outs.push({date:a.date,txt:esc(REASONS[a.reason]||a.reason),q:num(l.qty)}))});
  (S.loans||[]).forEach(l=>{if(l.dir==='out'&&l.productId===p.id)recLots(l).filter(mine).forEach(x=>outs.push({date:l.date,txt:l.kind==='buy'?`Sold to ${PARTNER}`:`Lent to ${PARTNER}`,q:num(x.qty)}))});
  const custN=new Set(sales.map(x=>String(x.s.customer||'').trim().toLowerCase())).size;
  const list=(rows,f)=>`<div class="panel"><div class="lines">${rows.map(f).join('')}</div></div>`;
  body().innerHTML=`
  <div class="pick-row">${photoOf(p)?`<img class="thumb" src="${photoOf(p)}" alt="">`:`<span class="cap" style="background:${capColor(p)}"></span>`}<div><b>${esc(label(p))}</b><div class="note">${isNA(C)?'Vials received with no batch number (N/A)':'Lot '+esc(C)}${b.entered?` · entered ${esc(fmtDate(b.entered))}`:''}${expPill(p.id,C)}</div></div></div>
  <div class="kpis">${kpi('In stock',b.qty,'hl')}${kpi('Received',b.inQ)}${kpi('Sold',b.sold,'',custN?plural(custN,'customer'):'')}</div>
  ${isNA(C)?'':`<h2>Expiry date</h2><div class="lineform"><div class="opts" style="align-items:end">
    <label class="field" style="flex:1"><span>Expires on (optional)</span><input type="date" id="lt-exp" data-lt="exp" value="${esc(LT.exp||'')}"></label>
    <button class="btn teal" data-act="lt-exp">Save date</button>${lotExp(p.id,C)?'<button class="btn ghost" data-act="lt-exp-clear">Clear</button>':''}</div>
    <div class="note">Inventory’s <b>Expiring</b> filter lists batches that expire within ${EXP_SOON} days, and sales show the date when you pick a batch.</div></div>`}
  ${isNA(C)?'':`<h2>Internal note</h2><div class="lineform">
    <textarea class="inp" id="lt-note" data-lt="note" rows="3" placeholder="e.g. Supplier flagged this batch">${esc(LT.note)}</textarea>
    <div class="note">Only you see this. It pops up whenever this batch is added to a sale. It’s never printed on receipts or order confirmations.</div>
    <div class="row"><button class="btn teal" data-act="lt-save">Save note</button>${meta&&String(meta.note||'').trim()?'<button class="btn ghost" data-act="lt-clear">Remove note</button>':''}</div></div>`}
  <h2>Customers who received it</h2>
  ${sales.length?list(sales,({s,q})=>`<div class="line"><div>${esc(s.customer)}<small>${esc(fmtDate(s.date))} · ${isPaid(s)?'paid':'unpaid'}</small></div><div class="row" style="flex-wrap:nowrap"><b class="money">${q}</b><button class="btn sm" data-act="doc" data-kind="receipt" data-id="${esc(s.id)}">Receipt</button></div></div>`):'<div class="note">Not sold to anyone yet.</div>'}
  ${outs.length?`<h2>Other stock out</h2>${list(outs,o=>`<div class="line"><div>${o.txt}<small>${esc(fmtDate(o.date))}</small></div><b class="money">${o.q}</b></div>`)}`:''}
  <h2>Where it came from</h2>
  ${ins.length?list(ins,o=>`<div class="line"><div>${o.txt}${o.date?`<small>Batch # entered ${esc(fmtDate(o.date))}</small>`:''}</div><div class="row" style="flex-wrap:nowrap"><b class="money">${o.q}</b>${o.tag?'<button class="btn danger sm" data-act="lt-untag">Untag</button>':''}</div></div>`):'<div class="note">Nothing received under this batch #.</div>'}
  <button class="btn block" data-act="product" data-id="${esc(p.id)}">← Back to ${esc(label(p))}</button>`}
function saveLotNote(clear){const p=prod(LT.pid);if(!p)return;const txt=clear?'':String(LT.note||'').trim();if(!Array.isArray(p.lots))p.lots=[];
  let m=p.lots.find(x=>normLot(x.code)===LT.code);
  if(!m){if(!txt)return toast('Type a note first');p.lots.push(m={code:LT.code})}
  if(txt)m.note=txt;else delete m.note;
  if(!lotMetaKeep(m))p.lots=p.lots.filter(x=>x!==m);if(!p.lots.length)delete p.lots;
  if(clear)LT.note='';commit();toast(txt?'Note saved':'Note removed');renderLT()}
function saveLotExp(clear){const p=prod(LT.pid);if(!p)return;const e=clear?'':String(LT.exp||'').trim();
  if(!clear&&!/^\d{4}-\d{2}-\d{2}$/.test(e))return toast('Choose a date first');
  setLotExp(p,LT.code,e);if(clear)LT.exp='';commit();toast(e?`Expiry saved · ${fmtDate(e)}`:'Expiry cleared');renderLT()}
function untagLot(){const p=prod(LT.pid);const m=p&&pLots(p).find(x=>normLot(x.code)===LT.code);if(!m)return;
  delete m.tagged;delete m.taggedDate;if(!lotMetaKeep(m))p.lots=p.lots.filter(x=>x!==m);if(!p.lots.length)delete p.lots;
  commit();toast('Untagged · those vials are back to no batch #');renderLT()}
function savePE(){
  const e=AF.edit,p=prod(AF.pid);if(!e.name.trim())return toast('Name can’t be empty');
  Object.assign(p,{name:e.name.trim(),strength:e.strength.trim(),price:r2(num(e.price)),category:e.category});commit();toast('Item updated');
}
function rerenderNI(){if(PF&&NI&&NI.line>=0)renderPF();else if(NI)renderAddItem()}
function renderAddItem(){body().innerHTML=newItemForm()+`<div class="note">Peptides are bought in kits of 10. BAC water and non-peptide items are bought as singles. All items are kept in stock for resale and can be pulled for personal use.</div>`}
function openAddItem(){NI={line:-1,name:'',strength:'',category:'peptide',price:'',photo:null};openSheet('Add an item',renderAddItem)}

/* ---------- rate, backup, Excel, clear ---------- */
function openFx(){
  const f={rate:S.fx?String(S.fx.rate):'',asOf:today()};
  openSheet('Rate & backup',()=>{body().innerHTML=`
  <h2>Exchange rate</h2>
  <div class="note">${S.fx?`Current rate ${num(S.fx.rate).toFixed(4)} CAD per USD, as of ${esc(fmtDate(S.fx.asOf))}${S.fx.source?` (${S.fx.source==='manual'?'set by you':esc(S.fx.source)})`:''}.`:'No rate saved yet.'} The rate only changes when you tap Refresh or save one below. New purchases start with this rate; past purchases keep the rate they were saved with.</div>
  <button class="btn block fx-ref" data-act="fx-refresh"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/></svg>Refresh rate (today’s USD → CAD)</button>
  <label class="field"><span>Or set it yourself · 1 USD = ? CAD</span><input id="fx-rate" inputmode="decimal" value="${esc(f.rate)}"></label>
  <label class="field"><span>As of</span><input id="fx-date" type="date" value="${esc(f.asOf)}"></label>
  <button class="btn primary block" data-act="fx-save">Save rate</button>
  <h2>Online orders</h2>
  <div class="backup"><div class="note">The calculator app’s Order tab: stock shown to customers, price levels, and order emails.</div><button class="btn" data-act="shop-open">Online orders setup</button></div>
  <h2>Excel</h2>
  <div class="backup">
  <div class="note">One workbook with sheets for purchases, sales, customers, inventory, stock adjustments, products and a financial summary. You can edit it and import it back.</div>
  <button class="btn" data-act="xlsx-export">Export to Excel (.xlsx)</button>
  <label class="btn" for="xlsxfile">Import from Excel…</label><input id="xlsxfile" type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden>
  </div>
  <h2>Backup</h2>
  <div class="backup">
  <div class="note">Your records are saved in your own Firebase database and kept on this phone for offline use. A backup file is still a good idea now and then, and it keeps photos you’ve added. Import a backup to restore it exactly.</div>
  <div class="note">${lastBackup()?`Last backup from this phone: <b>${esc(fmtDate(lastBackup()))}</b>.`:'No backup saved from this phone yet.'} You’ll get a reminder on Purchases and Financials after 7 days.</div>
  <button class="btn" data-act="export">Export backup (.json)</button>
  <label class="btn" for="importfile">Import backup…</label><input id="importfile" type="file" accept="application/json,.json" hidden>
  </div>
  <h2>Account</h2>
  <div class="backup"><div class="note">Signed in as <b>${esc(window.NovaCloud?.user()?.email||'')}</b>.</div>
  <button class="btn" data-act="signout">Sign out</button></div>
  <h2>Danger zone</h2>
  <div class="danger-zone"><b>Clear purchases &amp; sales</b><div class="note" style="color:var(--fg)">Erases every purchase, sale, stock adjustment, lending record, inventory count and stock move. Your products, prices and photos stay.</div>
  <button class="btn outline-red" data-act="clear-1">Clear purchases &amp; sales…</button></div>`});
}
function openClear(){
  openSheet('Clear purchases & sales',()=>{body().innerHTML=`
  <div class="warnbox"><b>This will permanently erase:</b><ul>
    <li>${plural(S.purchases.length,'purchase order')}</li>
    <li>${plural(S.sales.length,'sale')}, including open orders and customer history</li>
    <li>${plural(S.adjustments.length,'stock adjustment')}, including personal use</li>
    <li>${plural((S.loans||[]).length,'lending record')} with ${PARTNER} and ${plural((S.counts||[]).length,'inventory count')}</li><li>${plural((S.moves||[]).length,'stock move')} between locations</li>${(S.webOrders||[]).length?`<li>${plural(S.webOrders.length,'online order')}</li>`:''}</ul>
    <div>You’ll be back to <b>CA$0 revenue, CA$0 expenses and 0 inventory</b>. This can’t be undone.</div></div>
  <div class="okbox"><b>These stay:</b><ul><li>All ${S.products.length} products, with names, strengths and sale prices</li><li>All vial photos, including ones you added</li><li>Your exchange-rate setting</li><li>Your locations (${esc(locs().map(l=>l.name).join(', '))})</li></ul></div>
  <h2>Save a copy first</h2>
  <div class="grid2"><button class="btn" data-act="export">Export backup</button><button class="btn" data-act="xlsx-export">Export to Excel</button></div>
  <h2>Step 2 · Confirm</h2>
  <label class="field"><span>Type DELETE to confirm</span><input id="clear-confirm" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="DELETE"></label>
  <button class="btn red block" data-act="clear-2" id="clear-go" disabled>Erase purchases &amp; sales</button>
  <button class="btn ghost block" data-act="close">Cancel</button>`});
}
function doClear(){
  if(!COLS.every(c=>LOADED.has(c)))return toast('Still loading — try again in a moment');
  S.purchases=[];S.sales=[];S.adjustments=[];S.loans=[];S.counts=[];S.moves=[];S.webOrders=[];S.cleared=true;commit();closeSheet();toast('Purchases & sales cleared');
}

/* ---------- receipts & order confirmations (JPEG, made on the phone, read-only) ---------- */
const EMAIL='novapeptideresearchcanada@gmail.com';
const docNo=id=>{let h=5381;for(const ch of String(id))h=(Math.imul(h,33)^ch.charCodeAt(0))>>>0;return 'NPR-'+h.toString(36).toUpperCase().padStart(6,'0').slice(-6)};
const loadImg=src=>new Promise(r=>{if(!src)return r(null);const i=new Image();i.onload=()=>r(i);i.onerror=()=>r(null);i.src=src});
function spaced(g,t,x,y,sp){for(const ch of t){g.fillText(ch,x,y);x+=g.measureText(ch).width+sp}}
function fitText(g,t,w){t=String(t??'');if(g.measureText(t).width<=w)return t;while(t.length&&g.measureText(t+'…').width>w)t=t.slice(0,-1);return t+'…'}
function rrect(g,x,y,w,h,r){g.beginPath();g.moveTo(x+r,y);g.arcTo(x+w,y,x+w,y+h,r);g.arcTo(x+w,y+h,x,y+h,r);g.arcTo(x,y+h,x,y,r);g.arcTo(x,y,x+w,y,r);g.closePath()}
async function makeDoc(s,kind){
  const order=kind==='order';
  try{await Promise.all(['800 48px Montserrat','700 24px Montserrat','600 24px Montserrat','400 26px "Plus Jakarta Sans"','600 26px "Plus Jakarta Sans"','700 30px "Plus Jakarta Sans"'].map(f=>document.fonts.load(f)))}catch(e){}
  const items=s.items||[],W=1080,P=64,ROW=128;
  const short=order?Object.fromEntries(shortages(saleLines(s),s.id).map(x=>[x.pid,x.short])):{};
  const H=360+120+56+items.length*ROW+420+(s.note?120:0)+(s.mm?100:0)+60;
  const c=document.createElement('canvas');c.width=W;c.height=H;const g=c.getContext('2d');
  const NAVY='#1b2a6b',TEAL='#0f9fb0',INK='#12204a',MUTED='#5d6b86',LINE='#d9e4ec',SOFT='#eef5f9',GOOD='#1a8a5a',BAD='#c23a3a',WARN='#b06d00';
  const MF='Montserrat, Arial, sans-serif',BF='"Plus Jakarta Sans", Arial, sans-serif',font=(w,px,f=BF)=>g.font=`${w} ${px}px ${f}`;
  const band=(y,h)=>{const gr=g.createLinearGradient(0,0,W,0);gr.addColorStop(0,NAVY);gr.addColorStop(1,TEAL);g.fillStyle=gr;g.fillRect(0,y,W,h)};
  g.fillStyle='#fff';g.fillRect(0,0,W,H);band(0,16);
  // letterhead
  let y=56,lx=P;const hx=await loadImg(window.NOVA_HELIX);
  if(hx){const h=150,w=hx.width*h/hx.height;g.drawImage(hx,P,y,w,h);lx=P+w+22}
  g.textBaseline='alphabetic';g.textAlign='left';
  font(800,46,MF);g.fillStyle=NAVY;g.fillText('NOVA',lx,y+64);const nw=g.measureText('NOVA ').width;g.fillStyle=TEAL;g.fillText('PEPTIDE',lx+nw,y+64);
  font(600,20,MF);g.fillStyle=MUTED;spaced(g,'RESEARCH',lx+2,y+100,10);
  font(500,22);g.fillStyle=MUTED;g.fillText(EMAIL,lx,y+140);
  g.textAlign='right';font(800,order?30:38,MF);g.fillStyle=INK;g.fillText(order?'ORDER CONFIRMATION':'RECEIPT',W-P,y+40);
  font(600,22);g.fillStyle=MUTED;g.fillText((order?'Order #':'Receipt #')+docNo(s.id),W-P,y+78);g.fillText(fmtDate(s.date),W-P,y+110);
  g.textAlign='left';
  y=244;g.fillStyle=NAVY;g.fillRect(P,y,W-2*P,4);g.fillStyle=TEAL;g.fillRect(P,y+4,Math.round((W-2*P)*0.32),4);
  // customer + status
  y+=58;font(700,18,MF);g.fillStyle=MUTED;spaced(g,order?'ORDER FOR':'SOLD TO',P,y,3);
  font(700,34);g.fillStyle=INK;g.fillText(fitText(g,s.customer||'Customer',520),P,y+44);
  const st=order?['AWAITING PICKUP',WARN]:(isPaid(s)?[`PAID · ${fmtDate(s.paidDate||s.date)}`,GOOD]:['UNPAID · BALANCE DUE',BAD]);
  font(800,22,MF);const pw=g.measureText(st[0]).width+44;g.fillStyle=st[1]+'1f';rrect(g,W-P-pw,y-10,pw,52,26);g.fill();g.fillStyle=st[1];g.textAlign='right';g.fillText(st[0],W-P-22,y+24);g.textAlign='left';
  // table
  y+=92;g.fillStyle=SOFT;rrect(g,P,y,W-2*P,56,12);g.fill();
  font(700,18,MF);g.fillStyle=MUTED;const cQ=640,cP=820,cT=W-P-20;
  spaced(g,'ITEM',P+20,y+36,2);g.textAlign='center';g.fillText('QTY',cQ,y+36);g.textAlign='right';g.fillText('PRICE',cP,y+36);g.fillText('TOTAL',cT,y+36);g.textAlign='left';
  y+=56;
  for(const it of items){const p=prod(it.productId);const ph=await loadImg(photoOf(p));const px=P+14,py=y+16,ps=96;
    g.save();rrect(g,px,py,ps,ps,14);g.clip();g.fillStyle='#fff';g.fillRect(px,py,ps,ps);
    if(ph){const sd=Math.min(ph.width,ph.height);g.drawImage(ph,(ph.width-sd)/2,(ph.height-sd)/2,sd,sd,px,py,ps,ps)}else{g.fillStyle=SOFT;g.fillRect(px,py,ps,ps);g.fillStyle=CAPS[p?.cap]||TEAL;g.beginPath();g.arc(px+ps/2,py+ps/2,22,0,7);g.fill()}
    g.restore();g.strokeStyle=LINE;g.lineWidth=2;rrect(g,px,py,ps,ps,14);g.stroke();
    const tx=px+ps+22;font(700,28);g.fillStyle=INK;g.fillText(fitText(g,p?p.name:String(it.name||'').replace(/ [^ ]+$/,''),cQ-60-tx),tx,y+56);
    font(500,22);g.fillStyle=MUTED;g.fillText(fitText(g,p?(p.strength||''):'',cQ-60-tx),tx,y+90);
    if(short[it.productId]){font(700,20);g.fillStyle=WARN;const t=`On order · ${short[it.productId]} not in stock yet`;g.fillText(fitText(g,t,cQ-40-tx),tx,y+118)}
    // v5.0: batch numbers on receipts only (never on order confirmations, never N/A, never the internal notes)
    if(!order){const lt=lotStr(it.lots,it.qty,{receipt:true});if(lt){font(600,20);g.fillStyle=TEAL;g.fillText(fitText(g,lt,cQ-40-tx),tx,y+118)}}
    font(600,28);g.fillStyle=INK;g.textAlign='center';g.fillText(String(it.qty),cQ,y+66);g.textAlign='right';
    font(500,26);g.fillStyle=MUTED;g.fillText(cad(it.unitPrice),cP,y+66);font(700,28);g.fillStyle=INK;g.fillText(cad(num(it.qty)*num(it.unitPrice)),cT,y+66);g.textAlign='left';
    y+=ROW;g.fillStyle=LINE;g.fillRect(P,y-2,W-2*P,2);
  }
  // totals
  y+=36;const vials=sum(items,i=>i.qty),allPep=items.every(i=>(prod(i.productId)?.category||'peptide')==='peptide');
  font(600,24);g.fillStyle=MUTED;g.fillText(plural(vials,allPep?'vial':'item'),P,y+8);
  if(order){font(600,22);g.fillStyle=WARN;const msg=Object.keys(short).length?'Some items are on order. We’ll be in touch when they arrive.':'Ready for pickup.';
    const words=msg.split(' ');let ln2='',yy=y+48;for(const w of words){if(g.measureText(ln2+w).width>420){g.fillText(ln2.trim(),P,yy);yy+=30;ln2=''}ln2+=w+' '}g.fillText(ln2.trim(),P,yy)}
  const lx2=540,line=(l,v,opt={})=>{font(opt.vw||600,opt.px||26);const vw=g.measureText(v).width,room=W-P-20-vw-18-lx2;
    let px=opt.px||26;font(opt.w||500,px);while(g.measureText(l).width>room&&px>17){px--;font(opt.w||500,px)}
    g.fillStyle=opt.c||MUTED;g.fillText(l,lx2,y);g.textAlign='right';font(opt.vw||600,opt.px||26);g.fillStyle=opt.vc||INK;g.fillText(v,W-P-20,y);g.textAlign='left';y+=opt.gap||46};
  if(s.mm){const reg=sum(items,i=>num(i.qty)*num(i.mm&&i.list!=null?i.list:i.unitPrice)),mm=r2(reg-num(s.subtotal));if(mm>0.004){line('Regular price',cad(reg));line(`Mix & match · ${MM_PCT}% off peptides`,'−'+cad(mm),{vc:GOOD})}}
  line('Subtotal',cad(s.subtotal));
  if(num(s.discountPct))line(s.web?`Your discount ${pct(num(s.discountPct))}`:num(s.discountPct)===20?'Discount 20% · 10-vial deal':`Discount ${pct(num(s.discountPct))}`,'−'+cad(s.discount),{vc:GOOD});
  y+=6;g.fillStyle=INK;g.fillRect(lx2,y-26,W-P-20-lx2,3);y+=22;
  line('Total (CAD)',cad(s.total),{w:800,vw:800,px:34,c:INK,gap:52});
  if(!order&&!isPaid(s))line('Balance due',cad(s.total),{c:BAD,vc:BAD,vw:800});
  font(500,20);g.fillStyle=MUTED;g.fillText('All amounts in Canadian dollars (CAD)',lx2,y);y+=30;
  if(s.note){y+=20;font(700,18,MF);g.fillStyle=MUTED;spaced(g,'NOTE',P,y,3);font(500,24);g.fillStyle=INK;g.fillText(fitText(g,s.note,W-2*P),P,y+36);y+=60}
  // trim to the content, then add the footer
  const H2=Math.max(y+40,900)+200,c2=document.createElement('canvas');c2.width=W;c2.height=H2;const g2=c2.getContext('2d');
  g2.fillStyle='#fff';g2.fillRect(0,0,W,H2);g2.drawImage(c,0,0,W,Math.min(H,H2-200),0,0,W,Math.min(H,H2-200));
  return footer(g2,W,H2,P,order,{NAVY,TEAL,MUTED,LINE,MF,BF});
}
/* What one JPEG for Tristan covers. With a hand-over index: only the vials handed over that time, their share of
   shipping and that hand-over's labelling. Without one: his whole order. Read-only; nothing is saved. */
function triDocModel(p,hi){
  const t=triInfo(p);if(!t)return null;
  const rate0=t.hand.length?num(t.hand[t.hand.length-1].rate??LABEL_RATE):LABEL_RATE;
  if(hi==null||!t.hand[hi])return{t,hand:false,title:'ORDER SUMMARY',date:t.hand.length?t.hand[t.hand.length-1].date:p.date,
    rows:t.lines.map(it=>({pid:it.productId,name:null,it,qty:lineUnits(it),each:num(it.lineCAD)/(lineUnits(it)||1),total:num(it.lineCAD),sub:it.mode==='kit'?`${num(it.qty)} kit${num(it.qty)==1?'':'s'}`:'',warn:recvU(it)<lineUnits(it)?`${lineUnits(it)-recvU(it)} still to arrive`:''})),
    units:t.units,items:t.items,ship:t.ship,shipLabel:`Shipping · ${pct(t.share*100)} of ${cad(p.shippingCAD)}`,tax:t.tax,taxPct:t.taxPct,labelled:t.labelled,rate:rate0,fee:t.labelFee,total:t.total,note:'',paid:t.paid,paidDate:t.paidDate};
  const h=t.hand[hi],cost={},cnt={};
  t.lines.forEach(i=>{cost[i.productId]=(cost[i.productId]||0)+num(i.lineCAD);cnt[i.productId]=(cnt[i.productId]||0)+lineUnits(i)});
  const rows=Object.entries(h.units||{}).filter(([,q])=>num(q)>0).map(([pid,q])=>{const each=cnt[pid]?cost[pid]/cnt[pid]:0;return{pid,it:t.lines.find(i=>i.productId===pid),qty:num(q),each,total:each*num(q),sub:'',warn:''}});
  const x=t.hands[hi],items=x.items,ship=x.ship,tax=x.tax,labelled=num(h.labelled),rate=num(h.rate??LABEL_RATE),fee=x.fee;
  const upTo=sum(t.hand.slice(0,hi+1),y=>sum(Object.values(y.units||{}),v=>num(v))),rest=Math.max(0,t.units-upTo);
  // v5.6: only this hand-over is charged; the rest of the order is charged when it's handed over
  return{t,hand:true,title:'HAND-OVER RECEIPT',date:h.date||p.date,rows,units:sum(rows,r=>r.qty),items,ship,shipLabel:'Shipping share for these vials',tax,taxPct:t.taxPct,labelled,rate,fee,total:x.amount,
    paid:x.paid,paidDate:x.paidDate,note:`Part of order #${docNo(p.id)} · ${upTo} of ${t.units} vials handed over so far`+(rest&&!t.prepaid?`\nThe other ${rest} vials will be charged when they're handed over.`:'')};
}
/* Order summary / hand-over receipt for Tristan: his items at the cost paid, his share of shipping and the labelling */
async function makeTriDoc(p,hi){
  const m=triDocModel(p,hi);if(!m)throw 0;
  const lines=[['Products at cost',cad(m.items)],[m.shipLabel,cad(m.ship)],...(m.tax?[[`Tax · ${pct(m.taxPct)}`,cad(m.tax)]]:[]),...(!(m.hand&&!m.labelled)?[[`Labelling · ${m.labelled} vial${m.labelled==1?'':'s'} × ${cad(m.rate)}`,cad(m.fee)]]:[])];
  return drawPartnerDoc({...m,no:docNo(p.id),lines,unitsTxt:plural(m.units,'vial')+(m.hand?' handed over':''),
    why:m.hand?['Products at the price we paid.',`Shipping${m.tax?' and tax':''} split by the value`,'of these vials.']:['Products at the price we paid.','Shipping split by your share','of the order.']});
}
/* v5.6: draws a JPEG for Tristan from a model: hand-over receipts and lending receipts share it.
   m: {title,no,date,paid,paidDate,statusTxt?,forLabel?,eachHead?,rows:[{pid,it,qty,each,total,sub,warn}],unitsTxt,why:[],lines:[[label,value]],total,showTotal?,note} */
async function drawPartnerDoc(m){
  try{await Promise.all(['800 48px Montserrat','700 24px Montserrat','600 24px Montserrat','400 26px "Plus Jakarta Sans"','600 26px "Plus Jakarta Sans"','700 30px "Plus Jakarta Sans"'].map(f=>document.fonts.load(f)))}catch(e){}
  const items=m.rows,W=1080,P=64,ROW=128;
  const H=360+120+56+items.length*ROW+700+60;
  const c=document.createElement('canvas');c.width=W;c.height=H;const g=c.getContext('2d');
  const NAVY='#1b2a6b',TEAL='#0f9fb0',INK='#12204a',MUTED='#5d6b86',LINE='#d9e4ec',SOFT='#eef5f9',GOOD='#1a8a5a',BAD='#c23a3a',WARN='#b06d00';
  const MF='Montserrat, Arial, sans-serif',BF='"Plus Jakarta Sans", Arial, sans-serif',font=(w,px,f=BF)=>g.font=`${w} ${px}px ${f}`;
  const gr0=g.createLinearGradient(0,0,W,0);gr0.addColorStop(0,NAVY);gr0.addColorStop(1,TEAL);
  g.fillStyle='#fff';g.fillRect(0,0,W,H);g.fillStyle=gr0;g.fillRect(0,0,W,16);
  let y=56,lx=P;const hx=await loadImg(window.NOVA_HELIX);
  if(hx){const h=150,w=hx.width*h/hx.height;g.drawImage(hx,P,y,w,h);lx=P+w+22}
  g.textBaseline='alphabetic';g.textAlign='left';
  font(800,46,MF);g.fillStyle=NAVY;g.fillText('NOVA',lx,y+64);const nw=g.measureText('NOVA ').width;g.fillStyle=TEAL;g.fillText('PEPTIDE',lx+nw,y+64);
  font(600,20,MF);g.fillStyle=MUTED;spaced(g,'RESEARCH',lx+2,y+100,10);
  font(500,22);g.fillStyle=MUTED;g.fillText(EMAIL,lx,y+140);
  const hd=m.date;
  g.textAlign='right';font(800,34,MF);g.fillStyle=INK;g.fillText(m.title,W-P,y+40);
  font(600,22);g.fillStyle=MUTED;g.fillText((m.noLabel||'Order #')+m.no,W-P,y+78);g.fillText(fmtDate(hd),W-P,y+110);
  g.textAlign='left';
  y=244;g.fillStyle=NAVY;g.fillRect(P,y,W-2*P,4);g.fillStyle=TEAL;g.fillRect(P,y+4,Math.round((W-2*P)*0.32),4);
  y+=58;font(700,18,MF);g.fillStyle=MUTED;spaced(g,m.forLabel||'ORDER FOR',P,y,3);
  font(700,34);g.fillStyle=INK;g.fillText(PARTNER,P,y+44);
  const st=m.statusTxt?[m.statusTxt,m.statusGood?GOOD:WARN]:m.paid?[`PAID${m.paidDate?' · '+fmtDate(m.paidDate):''}`,GOOD]:['BALANCE DUE',BAD];
  font(800,22,MF);const pw=g.measureText(st[0]).width+44;g.fillStyle=st[1]+'1f';rrect(g,W-P-pw,y-10,pw,52,26);g.fill();g.fillStyle=st[1];g.textAlign='right';g.fillText(st[0],W-P-22,y+24);g.textAlign='left';
  y+=92;g.fillStyle=SOFT;rrect(g,P,y,W-2*P,56,12);g.fill();
  font(700,18,MF);g.fillStyle=MUTED;const cQ=640,cP=820,cT=W-P-20;
  spaced(g,'ITEM',P+20,y+36,2);g.textAlign='center';g.fillText('QTY',cQ,y+36);g.textAlign='right';g.fillText(m.eachHead??'COST EACH',cP,y+36);g.fillText(m.showTotal===false?'':'TOTAL',cT,y+36);g.textAlign='left';
  y+=56;
  for(const r of items){const it=r.it||{productId:r.pid};const pr=prod(r.pid);const ph=await loadImg(photoOf(pr));const px=P+14,py=y+16,ps=96;
    g.save();rrect(g,px,py,ps,ps,14);g.clip();g.fillStyle='#fff';g.fillRect(px,py,ps,ps);
    if(ph){const sd=Math.min(ph.width,ph.height);g.drawImage(ph,(ph.width-sd)/2,(ph.height-sd)/2,sd,sd,px,py,ps,ps)}else{g.fillStyle=SOFT;g.fillRect(px,py,ps,ps);g.fillStyle=CAPS[pr?.cap]||TEAL;g.beginPath();g.arc(px+ps/2,py+ps/2,22,0,7);g.fill()}
    g.restore();g.strokeStyle=LINE;g.lineWidth=2;rrect(g,px,py,ps,ps,14);g.stroke();
    const tx=px+ps+22;font(700,28);g.fillStyle=INK;g.fillText(fitText(g,pr?pr.name:lineName(it),cQ-60-tx),tx,y+56);
    font(500,22);g.fillStyle=MUTED;g.fillText(fitText(g,[pr?.strength,r.sub].filter(Boolean).join(' · '),cQ-60-tx),tx,y+90);
    if(r.warn){font(700,20);g.fillStyle=WARN;g.fillText(fitText(g,r.warn,cQ-40-tx),tx,y+118)}
    font(600,28);g.fillStyle=INK;g.textAlign='center';g.fillText(String(r.qty),cQ,y+66);g.textAlign='right';
    font(500,26);g.fillStyle=MUTED;g.fillText(r.each==null?'':cad(r.each),cP,y+66);font(700,28);g.fillStyle=INK;g.fillText(r.total==null?'':cad(r.total),cT,y+66);g.textAlign='left';
    y+=ROW;g.fillStyle=LINE;g.fillRect(P,y-2,W-2*P,2);
  }
  y+=36;font(600,24);g.fillStyle=MUTED;g.fillText(m.unitsTxt,P,y+8);
  font(500,20);g.fillStyle=MUTED;(m.why||[]).forEach((s,i)=>g.fillText(s,P,y+48+i*28));
  const lx2=500,line=(l,v,opt={})=>{font(opt.vw||600,opt.px||26);const vw=g.measureText(v).width,room=W-P-20-vw-18-lx2;
    let px=opt.px||26;font(opt.w||500,px);while(g.measureText(l).width>room&&px>16){px--;font(opt.w||500,px)}
    g.fillStyle=opt.c||MUTED;g.fillText(l,lx2,y);g.textAlign='right';font(opt.vw||600,opt.px||26);g.fillStyle=opt.vc||INK;g.fillText(v,W-P-20,y);g.textAlign='left';y+=opt.gap||46};
  (m.lines||[]).forEach(([l,v])=>line(l,v));
  if(m.showTotal!==false){y+=6;g.fillStyle=INK;g.fillRect(lx2,y-26,W-P-20-lx2,3);y+=22;
    line('Total (CAD)',cad(m.total),{w:800,vw:800,px:34,c:INK,gap:52});
    if(!m.paid&&!m.statusTxt)line('Balance due',cad(m.total),{c:BAD,vc:BAD,vw:800});
    font(500,20);g.fillStyle=MUTED;g.fillText('All amounts in Canadian dollars (CAD)',lx2,y);y+=30}
  if(m.note)String(m.note).split('\n').forEach(n=>{font(500,20);g.fillStyle=MUTED;g.fillText(fitText(g,n,W-2*P),P,y+10);y+=34});
  const H2=Math.max(y+40,900)+200,c2=document.createElement('canvas');c2.width=W;c2.height=H2;const g2=c2.getContext('2d');
  g2.fillStyle='#fff';g2.fillRect(0,0,W,H2);g2.drawImage(c,0,0,W,Math.min(H,H2-200),0,0,W,Math.min(H,H2-200));
  return footer(g2,W,H2,P,'tri',{NAVY,TEAL,MUTED,LINE,MF,BF});
}
async function saveTriDoc(id,btn,hi){const p=S.purchases.find(x=>x.id===id);if(!p)return;if(btn)btn.disabled=true;
  const h=hi!=null&&p.tri&&p.tri.handed?p.tri.handed[hi]:null;
  try{const blob=await makeTriDoc(p,h?hi:null);showDoc(blob,h?`Nova-handover-${slug(PARTNER)}-${h.date||today()}.jpg`:`Nova-order-summary-${slug(PARTNER)}-${p.date||today()}.jpg`,'tri')}catch(e){toast('Couldn’t make the image — try again')}finally{if(btn)btn.disabled=false}}
function footer(g,W,H,P,order,{NAVY,TEAL,MUTED,LINE,MF,BF}){
  const font=(w,px,f=BF)=>g.font=`${w} ${px}px ${f}`;
  let y=H-170;g.fillStyle=LINE;g.fillRect(P,y,W-2*P,2);
  g.textAlign='center';font(700,28);g.fillStyle=NAVY;g.fillText(order==='tri'?`Thanks, ${PARTNER}.`:order?'Thank you for your order.':'Thank you for your business.',W/2,y+54);
  font(500,22);g.fillStyle=MUTED;g.fillText(`Questions? ${EMAIL}`,W/2,y+92);
  font(600,18,MF);g.fillStyle=MUTED;g.fillText('FOR RESEARCH PURPOSES ONLY · NOT FOR HUMAN USE',W/2,y+128);g.textAlign='left';
  const gr=g.createLinearGradient(0,0,W,0);gr.addColorStop(0,NAVY);gr.addColorStop(1,TEAL);g.fillStyle=gr;g.fillRect(0,H-16,W,16);
  return new Promise(r=>g.canvas.toBlob(r,'image/jpeg',0.92));
}
async function saveDoc(id,kind,btn){
  const s=S.sales.find(x=>x.id===id);if(!s)return;
  if(btn){btn.disabled=true}
  try{const blob=await makeDoc(s,kind);const nm=`Nova-${kind==='order'?'order':'receipt'}-${slug(s.customer||'customer')}-${s.date||today()}.jpg`;showDoc(blob,nm,kind)}
  catch(e){toast('Couldn’t make the image — try again')}
  finally{if(btn)btn.disabled=false}
}
function afterSave(doc,finish){
  const s=S.sales.find(x=>x.id===doc.id)||doc;
  openSheet(finish?'Sale finished':'Order saved',()=>{body().innerHTML=`<div class="okbox"><b>${esc(s.customer)} · ${cad(s.total)}</b><div>${finish?(isPaid(s)?'Finished and marked <b>paid</b>.':'Finished and added to <b>Unpaid</b>. Tap Mark as paid there once they pay.'):'The items are set aside as pending until pickup.'}</div>
    ${!finish&&shortages(saleLines(s),s.id).length?`<div class="warn">Waiting on stock: short ${esc(shortText(shortages(saleLines(s),s.id)))}</div>`:''}</div>
    ${!finish&&s.email?`<button class="btn primary block" data-act="web-mail" data-id="${esc(s.id)}">Email the updated confirmation to ${esc(s.email)}</button>`:''}
    <button class="btn ${!finish&&s.email?'':'primary'} block" data-act="doc" data-kind="${finish?'receipt':'order'}" data-id="${esc(s.id)}">${finish?'Download receipt (JPEG)':'Order confirmation (JPEG)'}</button>
    <button class="btn ghost block" data-act="close">Done</button>`});
}

/* Restore a backup exactly as it was saved */
let RS=null;
const canonById=list=>{const m=new Map();(list||[]).forEach(r=>{if(r&&r.id!=null)m.set(String(r.id),canon({...r,id:String(r.id)}))});return m};
async function startRestore(file){
  try{const j=JSON.parse(await file.text());
    if(!Array.isArray(j.products)||!Array.isArray(j.purchases))throw 0;
    const bad=[];COLS.forEach(c=>(j[c]||[]).forEach(r=>{if(!okId(String(r?.id??'')))bad.push(`${c}: ${r?.id}`)}));
    RS={file:file.name,j,bad};openRestore();
  }catch(_){toast('That file isn’t a Nova Tracker backup')}
}
function openRestore(){
  const j=RS.j;
  openSheet('Restore backup',()=>{body().innerHTML=`<div class="note">${esc(RS.file)}${j.exportedAt?` · saved ${esc(fmtDate(String(j.exportedAt).slice(0,10)))}`:''}</div>
  <div class="okbox"><b>This backup has</b><ul><li>${plural(j.purchases.length,'purchase order')}</li><li>${plural((j.sales||[]).length,'sale')}</li><li>${plural((j.adjustments||[]).length,'stock adjustment')}</li>${(j.loans||[]).length?`<li>${plural(j.loans.length,'lending record')} with ${PARTNER}</li>`:''}${(j.counts||[]).length?`<li>${plural(j.counts.length,'inventory count')}</li>`:''}${(j.moves||[]).length?`<li>${plural(j.moves.length,'stock move')} between locations</li>`:''}<li>${plural(j.products.length,'product')}</li><li>${plural(Object.keys(j.photos||{}).length,'photo')} you added</li></ul></div>
  ${RS.bad.length?`<div class="warnbox"><b>${plural(RS.bad.length,'record')} can’t be stored and will be left out</b><ul class="problems">${RS.bad.slice(0,20).map(x=>`<li>${esc(x)}</li>`).join('')}</ul></div>`:''}
  <div class="warnbox"><b>Replace everything with this backup</b><div>Your purchases, sales, stock adjustments, products and added photos become exactly what’s in this file. Nothing in the file is changed or recalculated.</div>
  ${S.purchases.length+S.sales.length+S.adjustments.length?`<div>This replaces ${plural(S.purchases.length,'purchase')}, ${plural(S.sales.length,'sale')} and ${plural(S.adjustments.length,'adjustment')} already here.</div>`:''}</div>
  <button class="btn primary block" data-act="restore-go" id="restore-go">Restore this backup</button>
  <button class="btn ghost block" data-act="close">Cancel</button>`});
}
async function applyRestore(btn){
  const j=RS.j;if(!COLS.every(c=>LOADED.has(c)))return toast('Still loading — try again in a moment');btn.disabled=true;btn.textContent='Restoring…';
  const keep=r=>r&&okId(String(r.id??''));
  // A backup from before v4.7 has no locations: keep the ones set up here.
  if(!Array.isArray(j.locations))j.locations=clone(S.locations||[]);
  // v5.6: a backup from before v5.6 has no customer price levels: keep the ones set up here.
  if(!Array.isArray(j.customers))j.customers=clone(S.customers||[]);
  // v5.7: a backup from before v5.7 has no online orders: keep the ones here.
  if(!Array.isArray(j.webOrders))j.webOrders=clone(S.webOrders||[]);
  COLS.forEach(c=>S[c]=clone((j[c]||[]).filter(keep)).map(r=>(r.id=String(r.id),r)));
  S.photos={};Object.entries(j.photos||{}).forEach(([k,v])=>{if(okId(k)&&typeof v==='string')S.photos[k]=v});
  if(j.fx&&num(j.fx.rate)>0)S.fx=clone(j.fx);
  if(j.cleared)S.cleared=true;
  const ok=await commit();
  if(!ok){btn.disabled=false;btn.textContent='Try again';return}
  // verify: what's stored now is identical to the file
  const diffs=[];COLS.forEach(c=>{const want=canonById((j[c]||[]).filter(keep)),have=new Map([...SYNC[c]]);
    if(want.size!==have.size)diffs.push(`${c}: ${have.size} stored vs ${want.size} in file`);else for(const [id,v] of want)if(have.get(id)!==v){diffs.push(`${c}: ${id} differs`);break}});
  RS.result=diffs;openSheet('Restore backup',()=>{body().innerHTML=(diffs.length?`<div class="warnbox"><b>Restore finished, but check these</b><ul>${diffs.map(d=>`<li>${esc(d)}</li>`).join('')}</ul></div>`
    :`<div class="okbox"><b>Restored and checked</b><div>Every record now matches your backup exactly: ${plural(S.purchases.length,'purchase')}, ${plural(S.sales.length,'sale')}, ${plural(S.adjustments.length,'adjustment')}, ${plural(S.products.length,'product')}.</div></div>`)+`<button class="btn primary block" data-act="close">Done</button>`});
}

/* Excel export */
const STATUS_LABEL={open:'Open',completed:'Completed',cancelled:'Cancelled'};
function workbook(){
  const F=finance();
  const purchRows=[];
  [...S.purchases].sort((a,b)=>String(a.date).localeCompare(String(b.date))).forEach(p=>{const items=p.items?.length?p.items:[{}];items.forEach((i,ix)=>{const first=ix===0;
    purchRows.push([p.id,p.date,first?p.supplier||'':'',i.productId||'',lineName(i),CAT_LABEL[prod(i.productId)?.category||i.category]||'',i.mode==='kit'?'Kit':(i.mode?'Single':''),num(i.qty),num(i.units),num(i.unitCost),i.currency||'',num(p.fxRate),num(i.lineCAD),num(i.landedCAD),i.units?r2(num(i.landedCAD)/num(i.units)):'',
      first?num(p.shipping):'',first?p.shippingCurrency||'':'',first?num(p.shippingCAD):'',first?num(p.totalCAD):'',first?(pDiscPct(p)||''):'',first?(pDiscPct(p)?r2(pDisc(p)):''):'',first?(pTaxPct(p)||''):'',first?(pTaxPct(p)?r2(pTax(p)):''):'',first?(pCred(p)?r2(pCred(p)):''):'',first?pCredits(p).map(c=>`${num(c.amount)} ${c.currency||'CAD'} – ${c.note||''}`.trim()).join(' | '):'',first?r2(pNet(p)):'',first?p.note||'':'',
      i.productId?(isTri(i)?PARTNER:'Me'):'',i.productId?recvU(i):'',i.productId?(linePaid(i)?'Yes':'No'):'',
      ...(()=>{const t=first?triInfo(p):null;if(!t)return['','','','','',''];const h=t.hand;return[h.length?h[h.length-1].date:'',t.labelled||'',r2(t.labelFee)||'',r2(t.total),t.paid?'Yes':'No',t.paid?t.paidDate||'':'']})(),(i.lots||[]).map(l=>`${normLot(l.code)} × ${num(l.units)}`).join('; ')])})});
  const saleRows=[];
  [...S.sales].sort((a,b)=>String(a.date).localeCompare(String(b.date))).forEach(s=>(s.items||[]).forEach((i,ix)=>{const first=ix===0;
    saleRows.push([s.id,s.date,s.customer,STATUS_LABEL[ST(s)],ST(s)==='completed'?(isPaid(s)?'Yes':'No'):'',isPaid(s)?s.paidDate||s.date||'':'',i.productId,i.name,num(i.qty),num(i.unitPrice),r2(num(i.qty)*num(i.unitPrice)),first?num(s.discountPct):'',first?num(s.discount):'',first?num(s.total):'',first?s.note||'':'',first?locName(locOf(s)):'',recLots(i).map(l=>`${normLot(l.code)} × ${num(l.qty)}`).join('; ')])}));
  const cs=customers(()=>true);
  return [
    {name:'Summary',cols:[{h:'Figure (all amounts in CAD)',w:44},{h:'Value',w:18,t:'money'},{h:'How it’s worked out',w:70}],rows:[
      ['Exported',{v:today(),t:'date'},'Nova Peptide Tracker'],
      ['Revenue (paid sales)',r2(F.revenue),'Paid sales after discounts'],['Discounts given',r2(F.discounts),'On paid sales'],
      ['Cost of goods sold',r2(F.cogs),'Units in paid sales × average landed cost'],['Gross profit',r2(F.gross),'Revenue − cost of goods sold'],
      ['Used or lost',r2(F.lossCost),'Personal use, damaged/lost and recounts down, at average cost'],['NET PROFIT',r2(F.net),'Gross profit − used or lost'],
      ['Average markup',{v:Number.isFinite(F.markup)?F.markup/100:'',t:'pct'},'Gross profit ÷ cost of goods sold'],['Gross margin',{v:Number.isFinite(F.margin)?F.margin/100:'',t:'pct'},'Gross profit ÷ revenue'],
      ['Expenses (all purchases)',r2(F.expenses),`Every purchase order in CAD, shipping${r2(F.pTax)?' and tax':''} included`],['Cash position',r2(F.cash),'Paid sales − expenses'],
      ['Owed to you',r2(F.owed),'Finished sales not yet paid'],['Open orders',r2(F.openValue),'Not counted anywhere above'],['Stock at cost',r2(F.stockValue),'Units on hand × average cost'],
      [],['Month','','Paid sales / cost of goods / used or lost / NET / purchases'],
      ...F.months.map(m=>[fmtMonth(m.k),r2(m.n),`Paid ${cad(m.r)} · cost ${cad(m.c)} · used/lost ${cad(m.l)} · purchases ${cad(m.e)}`])]},
    {name:'Purchases',cols:[{h:'Order ID',w:16},{h:'Date',w:12,t:'date'},{h:'Supplier',w:16},{h:'Item ID',w:20},{h:'Item',w:28},{h:'Type',w:16},{h:'Kit or single',w:12},{h:'Qty',w:8,t:'num'},{h:'Units',w:8,t:'num'},{h:'Unit cost',w:11,t:'money'},{h:'Currency',w:9},{h:'Exchange rate',w:12,t:'rate'},{h:'Line cost CAD',w:13,t:'money'},{h:'Landed cost CAD',w:14,t:'money'},{h:'Landed per unit CAD',w:16,t:'money'},{h:'Shipping',w:10,t:'money'},{h:'Shipping currency',w:14},{h:'Shipping CAD',w:12,t:'money'},{h:'Items + shipping CAD',w:16,t:'money'},{h:'Discount %',w:10,t:'num'},{h:'Discount CAD',w:12,t:'money'},{h:'Tax %',w:8,t:'num'},{h:'Tax CAD',w:11,t:'money'},{h:'Credits CAD',w:12,t:'money'},{h:'Credit details',w:36},{h:'Order total CAD',w:14,t:'money'},{h:'Note',w:30},{h:'For',w:10},{h:'Received units',w:13,t:'num'},{h:'Paid to supplier',w:14},{h:'Tristan handed over',w:16,t:'date'},{h:'Vials labelled',w:13,t:'num'},{h:'Labelling CAD',w:13,t:'money'},{h:'Tristan owes CAD',w:15,t:'money'},{h:'Tristan paid',w:11},{h:'Tristan paid date',w:15,t:'date'},{h:'Batch #',w:22}],rows:purchRows},
    {name:'Sales',cols:[{h:'Order ID',w:16},{h:'Date',w:12,t:'date'},{h:'Customer',w:20},{h:'Status',w:11},{h:'Paid',w:7},{h:'Paid date',w:12,t:'date'},{h:'Item ID',w:20},{h:'Item',w:28},{h:'Qty',w:7,t:'num'},{h:'Price each CAD',w:13,t:'money'},{h:'Line subtotal CAD',w:15,t:'money'},{h:'Discount %',w:10,t:'num'},{h:'Discount CAD',w:12,t:'money'},{h:'Order total CAD',w:14,t:'money'},{h:'Note',w:30},{h:'From location',w:16},{h:'Batch #',w:22}],rows:saleRows},
    {name:'Customers',cols:[{h:'Customer',w:24},{h:'Finished sales',w:14,t:'int'},{h:'Paid CAD',w:14,t:'money'},{h:'Owed CAD',w:14,t:'money'},{h:'Open orders',w:12,t:'int'},{h:'Last sale',w:12,t:'date'}],
      rows:cs.map(c=>[c.name,c.sales.filter(s=>ST(s)==='completed').length,r2(c.paid),r2(c.owed),c.sales.filter(s=>ST(s)==='open').length,c.last])},
    {name:'Inventory',cols:[{h:'Item ID',w:20},{h:'Item',w:28},{h:'Type',w:16},{h:'On hand',w:9,t:'num'},{h:'Pending',w:9,t:'num'},{h:'Available',w:10,t:'num'},{h:'Avg cost CAD',w:13,t:'money'},{h:'Stock value CAD',w:15,t:'money'},{h:'Sale price CAD',w:14,t:'money'},{h:'On order',w:9,t:'num'},{h:'Lent to Tristan',w:14,t:'num'},{h:'Borrowed from Tristan',w:18,t:'num'},...locs().map(l=>({h:'At '+l.name,w:Math.max(10,l.name.length+5),t:'num'}))],
      rows:sortedProducts().map(p=>{const s=F.st.get(p.id);return[p.id,label(p),CAT_LABEL[p.category]||'',s.onHand,s.pending,s.available,r2(s.avg),r2(Math.max(0,s.onHand)*s.avg),num(p.price),s.onOrder,s.lentOut,s.borrowIn,...locs().map(l=>atL(s,l.id))]})},
    {name:'Stock adjustments',cols:[{h:'ID',w:16},{h:'Date',w:12,t:'date'},{h:'Item ID',w:20},{h:'Item',w:28},{h:'Qty (+ in / − out)',w:16,t:'num'},{h:'Reason',w:20},{h:'Note',w:30},{h:'Location',w:16}],
      rows:[...S.adjustments].sort((a,b)=>String(a.date).localeCompare(String(b.date))).map(a=>[a.id,a.date,a.productId,a.name||label(prod(a.productId)),num(a.qty),REASONS[a.reason]||a.reason,a.note||'',locName(locOf(a))])},
    {name:'Products',cols:[{h:'Item ID',w:20},{h:'Name',w:24},{h:'Strength',w:14},{h:'Type',w:16},{h:'Sale price CAD',w:14,t:'money'}],
      rows:sortedProducts().map(p=>[p.id,p.name,p.strength||'',CAT_LABEL[p.category]||'Peptide',num(p.price)])},
    {name:'Tristan lending',cols:[{h:'ID',w:16},{h:'Date',w:12,t:'date'},{h:'Direction',w:26},{h:'Item ID',w:20},{h:'Item',w:28},{h:'Qty',w:7,t:'num'},{h:'Type',w:10},{h:'Price each CAD',w:13,t:'money'},{h:'Total CAD',w:12,t:'money'},{h:'Returned',w:10,t:'num'},{h:'Last returned',w:13,t:'date'},{h:'Paid',w:7},{h:'Paid date',w:12,t:'date'},{h:'Note',w:30},{h:'Location',w:16},{h:'Returned where',w:22}],
      rows:[...(S.loans||[])].sort((a,b)=>String(a.date).localeCompare(String(b.date))).map(l=>{const rs=l.returns||[];return[l.id,l.date,DIR_LABEL[l.dir]||l.dir,l.productId,l.name||label(prod(l.productId)),num(l.qty),l.kind==='buy'?'Purchase':'Trade',l.kind==='buy'?num(l.price):'',l.kind==='buy'?r2(loanAmt(l)):'',l.kind==='buy'?'':loanRet(l),rs.length?rs[rs.length-1].date:'',l.kind==='buy'?(l.paid?'Yes':'No'):'',l.kind==='buy'&&l.paid?l.paidDate||'':'',l.note||'',locName(locOf(l)),l.kind==='buy'?'':(()=>{const m={};rs.forEach(r=>{const k=r.loc||locOf(l);m[k]=(m[k]||0)+num(r.qty)});return Object.entries(m).map(([k,q])=>`${q} × ${locName(k)}`).join('; ')})()]})},
    {name:'Inventory counts',cols:[{h:'ID',w:16},{h:'Date',w:12,t:'date'},{h:'Item ID',w:20},{h:'Item',w:28},{h:'Counted',w:9,t:'num'},{h:'Dashboard said',w:14,t:'num'},{h:'Tristan waiting',w:14,t:'num'},{h:'Difference',w:11,t:'num'},{h:'Stock updated',w:13},{h:'Location',w:16}],
      rows:[...(S.counts||[])].sort((a,b)=>String(a.date).localeCompare(String(b.date))).map(c=>[c.id,c.date,c.productId,c.name||label(prod(c.productId)),num(c.counted),num(c.expected),num(c.triWaiting),num(c.diff),c.updated?'Yes':'No',locName(locOf(c))])},
    {name:'Stock moves',cols:[{h:'ID',w:16},{h:'Date',w:12,t:'date'},{h:'From',w:16},{h:'To',w:16},{h:'Item ID',w:20},{h:'Item',w:28},{h:'Qty',w:7,t:'num'},{h:'Note',w:30}],
      rows:[...(S.moves||[])].sort((a,b)=>String(a.date).localeCompare(String(b.date))).flatMap(m=>(m.items||[]).map((i,ix)=>[m.id,m.date,locName(m.from),locName(m.to),i.productId,i.name||label(prod(i.productId)),num(i.qty),ix===0?m.note||'':'']))},
    {name:'Locations',cols:[{h:'Location ID',w:16},{h:'Name',w:24},{h:'Order',w:8,t:'num'},{h:'Main',w:8}],
      rows:locs().map(l=>[l.id,l.name,num(l.order),l.id===MAIN_LOC?'Yes':''])}
  ];
}
async function exportExcel(){let blob;try{blob=NovaXLSX.write(workbook())}catch(e){return toast('Couldn’t create the Excel file')}await saveBlob(blob,'nova-tracker-'+today()+'.xlsx')}

/* Excel import */
let IMP=null;
const normH=h=>String(h??'').toLowerCase().replace(/[’']/g,'').replace(/[^a-z0-9%+−-]+/g,' ').trim();
function sheetObjects(rows){
  if(!rows||!rows.length)return[];
  const head=(rows[0]||[]).map(normH);
  return rows.slice(1).map((r,i)=>{const o={_row:i+2};head.forEach((h,ci)=>{if(h)o[h]=r?.[ci]});return o}).filter(o=>Object.keys(o).some(k=>k!=='_row'&&o[k]!==null&&o[k]!==undefined&&o[k]!==''));
}
const pick=(o,...keys)=>{for(const k of keys){const v=o[normH(k)];if(v!==undefined&&v!==null&&v!=='')return v}return''};
function toISO(v){
  if(v===''||v==null)return null;
  if(typeof v==='number')return NovaXLSX.serialToISO(v);
  const s=String(v).trim();if(/^\d{4}-\d{2}-\d{2}/.test(s))return s.slice(0,10);
  const m=/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})$/.exec(s);if(m){let y=+m[3];if(y<100)y+=2000;return `${y}-${String(m[1]).padStart(2,'0')}-${String(m[2]).padStart(2,'0')}`}
  const d=new Date(s);return isNaN(d)?null:d.toISOString().slice(0,10);
}
const isNum=v=>v!==''&&v!=null&&Number.isFinite(Number(v));
const catFrom=v=>{const s=String(v||'').toLowerCase();return s.includes('bac')?'bac':(s.includes('non')||s.includes('suppl')||s.includes('other'))?'other':'peptide'};
function parseWorkbook(sheets){
  const find=n=>{const k=Object.keys(sheets).find(x=>x.toLowerCase().trim()===n.toLowerCase());return k?sheets[k]:null};
  const P=[],problems=[],out={products:[],purchases:[],sales:[],adjustments:[],loans:null,counts:null,moves:null,locations:null};
  const prob=(sheet,row,msg)=>problems.push({sheet,row,msg});
  // v4.7 locations: read the Locations sheet if there is one; location columns hold names. Blank = main location (Home), and is not stored.
  if(find('Locations')){const ls=[];sheetObjects(find('Locations')).forEach(o=>{const name=String(pick(o,'Name')).trim();if(!name)return;let id=String(pick(o,'Location ID')).trim();
    if(!okId(id))id=/^(y|yes)$/i.test(String(pick(o,'Main')).trim())?MAIN_LOC:uid();if(ls.some(x=>x.id===id))return;ls.push({id,name,order:isNum(pick(o,'Order'))?num(pick(o,'Order')):ls.length,createdAt:Date.now()})});
    if(ls.length&&!ls.some(x=>x.id===MAIN_LOC))ls.unshift({id:MAIN_LOC,name:'Home',order:-1,createdAt:Date.now()});if(ls.length)out.locations=ls}
  const locList=()=>out.locations||locs();
  const locFrom=(o,sheet,...cols)=>{const v=String(pick(o,...cols)).trim();if(!v)return MAIN_LOC;const hit=locList().find(l=>l.name.trim().toLowerCase()===v.toLowerCase()||l.id===v);
    if(hit)return hit.id;prob(sheet,o._row,`Unknown location “${v}” — counted at ${locList().find(l=>l.id===MAIN_LOC)?.name||'Home'}`);return MAIN_LOC};
  const withLoc=(r,l)=>{if(l&&l!==MAIN_LOC)r.loc=l;return r};
  const known=new Map(S.products.map(p=>[p.id,{...p}]));
  const byLabel=()=>{const m=new Map();known.forEach(p=>m.set(label(p).toLowerCase(),p.id));return m};
  // products
  sheetObjects(find('Products')).forEach(o=>{const name=String(pick(o,'Name')).trim();if(!name)return prob('Products',o._row,'No name');
    let id=String(pick(o,'Item ID')).trim();const strength=String(pick(o,'Strength')).trim();
    if(!id){id=byLabel().get((name+(strength?' '+strength:'')).toLowerCase())||slug(name+'-'+strength)}
    const ex=known.get(id)||{id,cap:{peptide:'teal',bac:'pink',other:'silver'}[catFrom(pick(o,'Type'))],createdAt:Date.now()};
    const p={...ex,name,strength,category:catFrom(pick(o,'Type')),price:r2(num(pick(o,'Sale price CAD','Sale price')))};known.set(id,p);out.products.push(p)});
  const resolve=(o,sheet)=>{let id=String(pick(o,'Item ID')).trim();if(id&&known.has(id))return id;const nm=String(pick(o,'Item')).trim().toLowerCase().replace(/ \(15% off\)$/,'');const hit=byLabel().get(nm);if(hit)return hit;prob(sheet,o._row,`Unknown item “${pick(o,'Item ID')||pick(o,'Item')}” — add it to the Products sheet`);return null};
  // purchases
  const pg=new Map();
  sheetObjects(find('Purchases')).forEach(o=>{const k=String(pick(o,'Order ID')).trim()||('row'+o._row);if(!pg.has(k))pg.set(k,[]);pg.get(k).push(o)});
  pg.forEach((rows,k)=>{const f=rows[0];const date=toISO(pick(f,'Date'));if(!date)return prob('Purchases',f._row,'Missing or unreadable date — order skipped');
    const fx=num(pick(f,'Exchange rate'))||num(S.fx?.rate)||1.4;let bad=false;const lines=[];
    rows.forEach(o=>{if(!pick(o,'Item ID')&&!pick(o,'Item'))return;const pid=resolve(o,'Purchases');if(!pid){bad=true;return}
      const qty=pick(o,'Qty');if(!isNum(qty)){bad=true;return prob('Purchases',o._row,'Qty isn’t a number')}
      const curr=String(pick(o,'Currency')||'USD').toUpperCase().includes('CAD')?'CAD':'USD';
      lines.push({pid,mode:String(pick(o,'Kit or single')).toLowerCase().startsWith('k')?'kit':'single',cur:curr,qty:num(qty),cost:num(pick(o,'Unit cost')),
        units:isNum(pick(o,'Units'))?num(pick(o,'Units')):null,lineCAD:isNum(pick(o,'Line cost CAD'))?num(pick(o,'Line cost CAD')):null,landedCAD:isNum(pick(o,'Landed cost CAD'))?num(pick(o,'Landed cost CAD')):null,
        for:/trist/i.test(String(pick(o,'For')))?'tristan':'me',recvX:isNum(pick(o,'Received units'))?num(pick(o,'Received units')):null,paid:/^(n|no|false|0)$/i.test(String(pick(o,'Paid to supplier')).trim())?false:undefined})});
    if(bad)return prob('Purchases',f._row,`Order ${k.startsWith('row')?'':k+' '}skipped because of the problem(s) above`);
    const shipCur=String(pick(f,'Shipping currency')||'USD').toUpperCase().includes('CAD')?'CAD':'USD';
    const credits=String(pick(f,'Credit details')||'').split('|').map(x=>x.trim()).filter(Boolean).map(x=>{const m=x.match(/^([\d.,]+)\s*(USD|CAD)?\s*[–-]?\s*(.*)$/i);if(!m)return null;const amt=num(String(m[1]).replace(/,/g,'')),cu=(m[2]||'CAD').toUpperCase();return{amt,cur:cu,note:m[3]||''}}).filter(c=>c&&c.amt>0);
    if(!credits.length&&isNum(pick(f,'Credits CAD'))&&num(pick(f,'Credits CAD'))>0)credits.push({amt:num(pick(f,'Credits CAD')),cur:'CAD',note:''});
    const doc=buildPurchase({adj:adjSaveData({disc:pick(f,'Discount %'),tax:pick(f,'Tax %'),credits},fx),look:id=>known.get(id),date,supplier:String(pick(f,'Supplier')),note:String(pick(f,'Note')),fx,lines,ship:{amt:pick(f,'Shipping'),cad:isNum(pick(f,'Shipping CAD'))?num(pick(f,'Shipping CAD')):null},shipCur});
    // only store received / paid when they differ from the default (fully received, paid)
    doc.items.forEach((it,ix)=>{const rx=lines[ix]&&lines[ix].recvX;if(rx!=null&&rx<num(it.units))it.recvUnits=Math.max(0,Math.round(rx))});
    const tl=doc.items.filter(isTri);
    if(tl.length&&(pick(f,'Tristan handed over')||/^(y|yes)$/i.test(String(pick(f,'Tristan paid')).trim()))){const hd=toISO(pick(f,'Tristan handed over'));const lab=Math.round(num(pick(f,'Vials labelled'))),fee=num(pick(f,'Labelling CAD'));
      const units={};tl.forEach(i=>{const r=recvU(i);if(r>0)units[i.productId]=(units[i.productId]||0)+r});
      doc.tri={handed:hd?[{date:hd,units,labelled:lab,rate:lab?r2(fee/lab):LABEL_RATE}]:[],paid:/^(y|yes)$/i.test(String(pick(f,'Tristan paid')).trim()),paidDate:toISO(pick(f,'Tristan paid date'))||null}}
    out.purchases.push({id:k.startsWith('row')?uid():k,...doc})});
  // sales
  const sg=new Map();
  sheetObjects(find('Sales')).forEach(o=>{const k=String(pick(o,'Order ID')).trim()||('row'+o._row);if(!sg.has(k))sg.set(k,[]);sg.get(k).push(o)});
  sg.forEach((rows,k)=>{const f=rows[0];const date=toISO(pick(f,'Date'));if(!date)return prob('Sales',f._row,'Missing or unreadable date — sale skipped');
    const customer=String(pick(f,'Customer')).trim();if(!customer)return prob('Sales',f._row,'No customer — sale skipped');
    let bad=false;const items=[];
    rows.forEach(o=>{const pid=resolve(o,'Sales');if(!pid){bad=true;return}const qty=pick(o,'Qty');if(!isNum(qty)){bad=true;return prob('Sales',o._row,'Qty isn’t a number')}
      items.push({productId:pid,name:label(known.get(pid)),qty:num(qty),unitPrice:r2(num(pick(o,'Price each CAD','Price each')))})});
    if(bad||!items.length)return prob('Sales',f._row,'Sale skipped because of the problem(s) above');
    const stx=String(pick(f,'Status')).toLowerCase(),status=stx.startsWith('o')?'open':stx.startsWith('c')&&stx.includes('anc')?'cancelled':'completed';
    const paid=status==='completed'&&/^(y|yes|true|paid|1)$/i.test(String(pick(f,'Paid')).trim());
    const sub=sum(items,i=>i.qty*i.unitPrice),d=Math.min(100,Math.max(0,num(pick(f,'Discount %')))),disc=sub*d/100;
    out.sales.push(withLoc({id:k.startsWith('row')?uid():k,customer,date,note:String(pick(f,'Note')),items,subtotal:r2(sub),discountPct:d,discount:r2(disc),total:r2(sub-disc),
      status,paid,paidDate:paid?(toISO(pick(f,'Paid date'))||date):null,completedDate:status==='completed'?date:null,createdAt:Date.now()},locFrom(f,'Sales','From location')))});
  // adjustments
  const RMAP=Object.fromEntries(Object.entries(REASONS).map(([k,v])=>[v.toLowerCase(),k]));
  sheetObjects(find('Stock adjustments')).forEach(o=>{const pid=resolve(o,'Stock adjustments');if(!pid)return;const date=toISO(pick(o,'Date'));if(!date)return prob('Stock adjustments',o._row,'Missing date');
    const q=pick(o,'Qty (+ in / − out)','Qty');if(!isNum(q)||!num(q))return prob('Stock adjustments',o._row,'Qty must be a number like 2 or -2');
    const rs=String(pick(o,'Reason')).toLowerCase().trim();const reason=RMAP[rs]||(REASONS[rs]?rs:(num(q)<0?(rs.includes('pers')?'personal':rs.includes('dam')||rs.includes('lost')?'damaged':'recount'):'added'));
    out.adjustments.push(withLoc({id:String(pick(o,'ID')).trim()||uid(),productId:pid,name:label(known.get(pid)),qty:num(q),reason,date,note:String(pick(o,'Note')),createdAt:Date.now()},locFrom(o,'Stock adjustments','Location')))});
  // Tristan lending and inventory counts (v4.5). Left alone if the workbook has no such sheet.
  if(find('Tristan lending')){out.loans=[];sheetObjects(find('Tristan lending')).forEach(o=>{const pid=resolve(o,'Tristan lending');if(!pid)return;const date=toISO(pick(o,'Date'));if(!date)return prob('Tristan lending',o._row,'Missing date');
    const q=num(pick(o,'Qty'));if(!(q>0))return prob('Tristan lending',o._row,'Qty must be above 0');const buy=/purch|buy/i.test(String(pick(o,'Type')));
    const l={id:String(pick(o,'ID')).trim()||uid(),dir:/borrowed from tristan|^i /i.test(String(pick(o,'Direction')))?'in':'out',productId:pid,name:label(known.get(pid)),qty:q,kind:buy?'buy':'trade',date,note:String(pick(o,'Note')),createdAt:Date.now()};
    if(buy){l.price=r2(num(pick(o,'Price each CAD')));l.paid=/^(y|yes)$/i.test(String(pick(o,'Paid')).trim());l.paidDate=l.paid?(toISO(pick(o,'Paid date'))||date):null}
    else{const r=Math.min(q,num(pick(o,'Returned'))),rd=toISO(pick(o,'Last returned'))||date,lc=locFrom(o,'Tristan lending','Location');
      const parts=String(pick(o,'Returned where')).split(';').map(x=>x.trim()).filter(Boolean).map(x=>{const m=x.match(/^(\d+)\s*×\s*(.+)$/);return m?{qty:+m[1],name:m[2].trim()}:null}).filter(Boolean);
      const sumP=parts.reduce((t,x)=>t+x.qty,0);
      if(parts.length&&sumP===r)l.returns=parts.map(x=>{const hit=locList().find(y=>y.name.trim().toLowerCase()===x.name.toLowerCase());const rr={date:rd,qty:x.qty};const id=hit?hit.id:lc;if(id!==lc)rr.loc=id;return rr});
      else l.returns=r>0?[{date:rd,qty:r}]:[]}
    out.loans.push(withLoc(l,locFrom(o,'Tristan lending','Location')))})}
  if(find('Inventory counts')){out.counts=[];sheetObjects(find('Inventory counts')).forEach(o=>{const pid=resolve(o,'Inventory counts');if(!pid)return;const date=toISO(pick(o,'Date'));if(!date)return prob('Inventory counts',o._row,'Missing date');
    out.counts.push(withLoc({id:String(pick(o,'ID')).trim()||uid(),date,productId:pid,name:label(known.get(pid)),counted:num(pick(o,'Counted')),expected:num(pick(o,'Dashboard said')),triWaiting:num(pick(o,'Tristan waiting')),diff:num(pick(o,'Difference')),updated:/^(y|yes)$/i.test(String(pick(o,'Stock updated')).trim()),createdAt:Date.now()},locFrom(o,'Inventory counts','Location')))})}
  if(find('Stock moves')){out.moves=[];const mg=new Map();sheetObjects(find('Stock moves')).forEach(o=>{const k=String(pick(o,'ID')).trim()||('row'+o._row);if(!mg.has(k))mg.set(k,[]);mg.get(k).push(o)});
    mg.forEach((rows,k)=>{const f=rows[0],date=toISO(pick(f,'Date'));if(!date)return prob('Stock moves',f._row,'Missing date');
      const from=locFrom(f,'Stock moves','From'),to=locFrom(f,'Stock moves','To');if(from===to)return prob('Stock moves',f._row,'From and To are the same — move skipped');
      const items=[];rows.forEach(o=>{const pid=resolve(o,'Stock moves');const q=num(pick(o,'Qty'));if(pid&&q>0)items.push({productId:pid,name:label(known.get(pid)),qty:q})});
      if(items.length)out.moves.push({id:k.startsWith('row')?uid():k,date,from,to,items,note:String(pick(f,'Note')),createdAt:Date.now()})})}
  if(!find('Purchases')&&!find('Sales')&&!find('Products'))problems.unshift({sheet:'—',row:'',msg:'This workbook doesn’t have Purchases, Sales or Products sheets. Export from the app first to see the layout.'});
  return{...out,problems};
}
async function startImportExcel(file){
  try{const sheets=await NovaXLSX.read(file);IMP={file:file.name,mode:'add',confirm:'',...parseWorkbook(sheets)};openImport()}
  catch(e){toast(e&&e.message?e.message:'Couldn’t read that file')}
}
function openImport(){
  openSheet('Import from Excel',()=>{const I=IMP;const nothing=!I.purchases.length&&!I.sales.length&&!I.adjustments.length&&!I.products.length;
  body().innerHTML=`<div class="note">${esc(I.file)}</div>
  <div class="okbox"><b>Found in the file</b><ul><li>${plural(I.purchases.length,'purchase order')}</li><li>${plural(I.sales.length,'sale')} (${I.sales.filter(s=>s.status==='open').length} open, ${I.sales.filter(s=>s.status==='completed'&&!isPaid(s)).length} unpaid)</li><li>${plural(I.adjustments.length,'stock adjustment')}</li>${I.loans?`<li>${plural(I.loans.length,'lending record')} with ${PARTNER}</li>`:''}${I.counts?`<li>${plural(I.counts.length,'inventory count')}</li>`:''}${I.moves?`<li>${plural(I.moves.length,'stock move')}</li>`:''}${I.locations?`<li>${plural(I.locations.length,'location')}</li>`:''}<li>${plural(I.products.length,'product')}</li></ul></div>
  ${I.problems.length?`<div class="warnbox"><b>${plural(I.problems.length,'problem')} found — those rows will be skipped</b><ul class="problems">${I.problems.slice(0,80).map(p=>`<li>${esc(p.sheet)}${p.row?` · row ${p.row}`:''}: ${esc(p.msg)}</li>`).join('')}</ul></div>`:''}
  <h2>How to import</h2>
  <label class="radio"><input type="radio" name="impmode" value="add" ${I.mode==='add'?'checked':''}><span><b>Add to what’s there</b><small>Keeps your current records and adds the ones from the file. Orders already in the app are skipped.</small></span></label>
  <label class="radio"><input type="radio" name="impmode" value="replace" ${I.mode==='replace'?'checked':''}><span><b>Replace everything</b><small>Your purchases, sales and adjustments become exactly what’s in this file. Anything not in the file is erased.</small></span></label>
  <div id="imp-rep" ${I.mode==='replace'?'':'hidden'}><div class="warnbox"><b>Replace erases what isn’t in the file.</b><div>${!I.purchases.length||!I.sales.length?`This file has ${plural(I.purchases.length,'purchase')} and ${plural(I.sales.length,'sale')}: replacing would leave you with only those. `:''}Export a backup first.</div></div>
  <label class="field"><span>Type REPLACE to confirm</span><input id="imp-confirm" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="REPLACE" value="${esc(I.confirm||'')}"></label></div>
  <div class="note">Products in the file update names and prices, and new ones are added. Photos aren’t changed. Inventory and financials are recalculated.</div>
  <button class="btn primary block" data-act="imp-go" ${nothing?'disabled':''}>Import</button>
  <button class="btn ghost block" data-act="close">Cancel</button>`});
}
function applyImport(){
  const I=IMP;if(!I)return;
  if(I.mode==='replace'&&String(I.confirm||'').trim().toUpperCase()!=='REPLACE')return toast('Type REPLACE to confirm, or choose “Add to what’s there”');
  I.products.forEach(p=>{const i=S.products.findIndex(x=>x.id===p.id);if(i>=0)S.products[i]={...S.products[i],...p};else S.products.push(p)});
  let added={p:0,s:0,a:0},skipped=0;
  if(I.mode==='replace'){S.purchases=I.purchases;S.sales=I.sales;S.adjustments=I.adjustments;if(I.loans&&LOADED.has('loans'))S.loans=I.loans;if(I.counts&&LOADED.has('counts'))S.counts=I.counts;if(I.moves&&LOADED.has('moves'))S.moves=I.moves;if(I.locations&&LOADED.has('locations'))S.locations=I.locations;added={p:I.purchases.length,s:I.sales.length,a:I.adjustments.length}}
  else{const has=(c,id)=>S[c].some(x=>x.id===id);
    I.purchases.forEach(x=>{if(has('purchases',x.id))skipped++;else{S.purchases.push(x);added.p++}});
    I.sales.forEach(x=>{if(has('sales',x.id))skipped++;else{S.sales.push(x);added.s++}});
    I.adjustments.forEach(x=>{if(has('adjustments',x.id))skipped++;else{S.adjustments.push(x);added.a++}});
    if(LOADED.has('loans'))(I.loans||[]).forEach(x=>{if(has('loans',x.id))skipped++;else S.loans.push(x)});
    if(LOADED.has('counts'))(I.counts||[]).forEach(x=>{if(has('counts',x.id))skipped++;else S.counts.push(x)});
    if(LOADED.has('locations')&&(I.locations||[]).some(x=>!locIds().includes(x.id))){const L=ownLocs();(I.locations||[]).forEach(x=>{if(!L.some(y=>y.id===x.id))L.push(x)})}
    if(LOADED.has('moves'))(I.moves||[]).forEach(x=>{if(has('moves',x.id))skipped++;else S.moves.push(x)})}
  commit();closeSheet();toast(`Imported ${added.p} purchases, ${added.s} sales, ${added.a} adjustments${skipped?` · ${skipped} already there`:''}`);
}

/* ---------- events ---------- */
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-act]');if(!b)return;
  const a=b.dataset.act,i=+b.dataset.i,find=id=>S.sales.find(x=>x.id===id);
  switch(a){
    case 'close':closeSheet();break;
    case 'explain':explain(b.dataset.k);break;
    case 'fx':openFx();break;
    case 'fx-refresh':refreshFx();break;
    case 'signout':if(window.NovaCloud)window.NovaCloud.signOut();break;
    case 'doc-share':shareDoc(b);break;
    case 'doc-dl':if(DOCF)saveBlob(DOCF.blob,DOCF.name);break;
    case 'fx-save':{const r=num($('#fx-rate').value);if(!(r>0))return toast('Enter a rate above 0');S.fx={rate:r,asOf:$('#fx-date').value||today(),source:'manual',fetchedAt:Date.now()};commit();toast('Rate saved');closeSheet();break}
    case 'export':exportBackup();break;
    case 'xlsx-export':exportExcel();break;
    case 'imp-go':applyImport();break;
    case 'restore-go':applyRestore(b);break;
    case 'doc':saveDoc(b.dataset.id,b.dataset.kind,b);break;
    case 'clear-1':openClear();break;
    case 'clear-2':if(($('#clear-confirm')?.value||'').trim().toUpperCase()==='DELETE')doClear();break;
    case 'new-purchase':openPurchase();break;
    case 'new-sale':openSale();break;
    case 'edit-order':openSale(b.dataset.id);break;
    case 'pay':{const s=find(b.dataset.id);if(s){s.paid=true;s.paidDate=today();commit();toast(`Marked paid · ${cad(s.total)}`)}break}
    case 'unpay':{if(!armed(b,'Tap again'))return;const s=find(b.dataset.id);if(s){s.paid=false;s.paidDate=null;commit();toast('Marked unpaid')}break}
    case 'pay-all':{if(!armed(b,'Tap again to mark all paid'))return;const n=b.dataset.cust.toLowerCase();let t=0;S.sales.forEach(s=>{if(ST(s)==='completed'&&!isPaid(s)&&String(s.customer||'').trim().toLowerCase()===n){s.paid=true;s.paidDate=today();t+=num(s.total)}});commit();toast(`Marked paid · ${cad(t)}`);break}
    case 'adjust':openAdjust();break;
    case 'add-item':openAddItem();break;
    case 'product':openAdjust(b.dataset.id);break;
    case 'inv-loc':S.invLoc=b.dataset.v;keepLoc('nova-inv-loc',S.invLoc);render();break;
    case 'mv-open':openMove(b.dataset.id||'');break;
    case 'mv-from':{const v=b.dataset.v;if(v===MV.to)MV.to=MV.from;MV.from=v;renderMV();break}
    case 'mv-to':{const v=b.dataset.v;if(v===MV.from)MV.from=MV.to;MV.to=v;renderMV();break}
    case 'mv-max':{const s=stats().get(MV.pick);MV.qty=String(Math.max(0,atL(s,MV.from)-mvNeed(MV.pick)));renderMV();break}
    case 'mv-add':{const q=num(MV.qty);if(!MV.pick)return;if(!(q>0)||Math.round(q)!==q)return toast('Enter a whole number');
      const have=atL(stats().get(MV.pick),MV.from)-mvNeed(MV.pick);if(q>have)return toast(have>0?`Only ${have} at ${locName(MV.from)}`:`None at ${locName(MV.from)}`);
      const ex=MV.lines.find(l=>l.pid===MV.pick);if(ex)ex.qty=String(num(ex.qty)+q);else MV.lines.push({pid:MV.pick,qty:String(q)});MV.pick='';MV.qty='1';renderMV();break}
    case 'mv-rm':MV.lines.splice(i,1);renderMV();break;
    case 'mv-save':saveMV();break;
    case 'loc-open':openLocs();break;
    case 'lc-save':saveLCNames();break;
    case 'lc-add':addLC();break;
    case 'lc-del':{if(!armed(b,'Tap again to remove'))return;delLC(b.dataset.id);break}
    case 'cl-open':openCL(b.dataset.name);break;
    case 'shop-open':openShop();break;
    case 'web-review':openWebReview(b.dataset.id);break;
    case 'web-decline':{const w=webOf(b.dataset.id);if(!w)return;if(!armed(b,'Tap again to decline'))return;w.status='declined';w.declinedAt=Date.now();commit();closeSheet();toast(`Declined · let ${w.name} know yourself (${w.phone||w.email})`);break}
    case 'web-undecline':{const w=webOf(b.dataset.id);if(!w)return;w.status='pending';delete w.declinedAt;commit();toast('Back in pending orders');break}
    case 'web-mail':mailSheet(b.dataset.id,'Email confirmation');break;
    case 'sf-mm':SF.mm=!SF.mm;renderSF();break;
    case 'sh-copy':{const t=$('#'+b.dataset.t);if(!t)return;(async()=>{try{await navigator.clipboard.writeText(t.value)}catch(_){t.select();document.execCommand('copy')}b.textContent='Copied ✓'})();break}
    case 'sh-script':(async()=>{if(!SHOPCFG.mailKey){const k=[...crypto.getRandomValues(new Uint8Array(24))].map(x=>x.toString(16).padStart(2,'0')).join('');if(!await saveShopCfg({mailKey:k}))return}SH.show='script';renderShop()})();break;
    case 'sh-url':(async()=>{const u=String(SH.url||'').trim();if(u&&!/^https:\/\/script\.google(usercontent)?\.com\/.+/.test(u))return toast('That doesn’t look like an Apps Script web app URL');if(!SHOPCFG.mailKey&&u)return toast('Get the email script first');if(await saveShopCfg({mailUrl:u})){SH.test='';toast(u?'Saved':'Email turned off');renderShop()}})();break;
    case 'sh-test':(async()=>{b.disabled=true;b.textContent='Sending…';try{const r=await fetch(SHOPCFG.mailUrl,{method:'POST',body:JSON.stringify({t:'test',key:SHOPCFG.mailKey})});const j=await r.json();SH.test=j.ok?`✓ Test email sent to ${j.to||'you'}. Check your inbox.`:`The script answered: ${j.error||'error'}`}catch(e){SH.test='Couldn’t reach the script. Check the URL, and that it’s deployed as a Web app with access for Anyone.'}if(SH)renderShop()})();break;
    case 'sh-pub':(async()=>{b.disabled=true;b.textContent='Publishing…';const ok=await publishShop(true);toast(ok?'Published · customers see it now':'Couldn’t publish yet — try again in a moment');if(SH)renderShop()})();break;
    case 'cl-add':{if(!CL||!CL.pick)return toast('Choose an item first');if(!CL.prices.some(r=>r.pid===CL.pick)){const p=prod(CL.pick);CL.prices.push({pid:CL.pick,price:p&&num(p.price)?String(p.price):''})}CL.pick='';renderCL();const el=$('#cl-p-'+(CL.prices.length-1));el&&el.focus();break}
    case 'cl-rm':CL.prices.splice(+b.dataset.i,1);renderCL();break;
    case 'cl-save':saveCL('save',b);break;
    case 'cl-del':{if(!armed(b,'Tap again to remove'))return;saveCL('level-off');break}
    case 'cl-delc':{if(!armed(b,'Tap again to delete'))return;saveCL('delete');break}
    case 'cust-new':openCL('',true);break;
    case 'sale-for':{const n=b.dataset.name;openSale();SF.customer=n;sfApplyLevel();renderSF();break}
    case 'cl-back':clBack();break;
    case 'prof-sort':try{localStorage.setItem('nova-prof-sort',b.dataset.v)}catch(_){}render();break;
    case 'invF':S.invF=b.dataset.v;document.querySelectorAll('[data-act="invF"]').forEach(c=>c.setAttribute('aria-pressed',c.dataset.v===S.invF));$('#inv-list').innerHTML=invList();break;
    case 'del':{if(!armed(b,'Tap again to delete'))return;const col=b.dataset.col,id=b.dataset.id;S[col]=S[col].filter(x=>x.id!==id);commit();toast('Deleted');if(col==='products')closeSheet();break}
    case 'pf-add':PF.lines.push(newLine());renderPF();break;
    case 'pf-rm':PF.lines.splice(i,1);renderPF();break;
    case 'pf-set':PF.lines[i][b.dataset.k]=b.dataset.v;renderPF();break;
    case 'pf-shipcur':PF.shipCur=b.dataset.v;renderPF();break;
    case 'pf-save':savePF();break;
    case 'pf-paid':PF.lines[i].paid=b.dataset.v==='true';renderPF();break;
    case 'step':{const inp=b.parentElement.querySelector('input');if(!inp)break;const ds=b.dataset,d=num(ds.d),mn=num(ds.min);
      let mx=ds.max!==''&&ds.max!=null?num(ds.max):Infinity;if(inp.dataset.pfl==='recv')mx=num(calcPF().lines[+inp.dataset.i]?.units);
      const empty=String(inp.value).trim()==='',cur=empty?(ds.blank!==''&&ds.blank!=null?num(ds.blank):0):num(inp.value);
      let v=Math.min(mx,Math.max(mn,Math.round((cur+d)*1000)/1000));if(d<0&&v>cur||d>0&&v<cur)v=cur;
      if(!empty&&v===cur)break;inp.value=String(v);inp.dispatchEvent(new Event('input',{bubbles:true}));break}
    case 'pf-recvall':{const cl=calcPF().lines[i];PF.lines[i].recv=String(cl.units||0);renderPF();break}
    case 'edit-purchase':openPurchase(b.dataset.id);break;
    case 'pr-open':openRecv(b.dataset.id);break;
    case 'pr-all1':{const p=S.purchases.find(x=>x.id===PR.id);PR.lines[i].recv=String(lineUnits(p.items[i]));renderPR();break}
    case 'pr-none1':PR.lines[i].recv='0';renderPR();break;
    case 'pr-allin':{const p=S.purchases.find(x=>x.id===PR.id);PR.lines.forEach((l,ix)=>l.recv=String(lineUnits(p.items[ix])));renderPR();break}
    case 'pr-allpaid':PR.lines.forEach(l=>l.paid=true);renderPR();break;
    case 'pr-paid':PR.lines[i].paid=b.dataset.v==='true';renderPR();break;
    case 'pr-save':savePR();break;
    case 'bt-na':{const g=BT&&BT.groups[+b.dataset.g];if(!g)return;g.na=!g.na;if(g.na)g.code='';const el=$('#bt-'+b.dataset.g);if(el){el.value=g.na?NA_LOT:'';el.disabled=g.na;if(!g.na)el.focus()}b.setAttribute('aria-pressed',g.na);btRefresh(+b.dataset.g);break}
    case 'bt-same':{if(!BT)return;const g0=BT.groups[+b.dataset.g];if(!lotOk(g0))return toast('Enter the first batch # (or N/A) first');BT.groups.forEach(g=>{if(g.ix===g0.ix){g.code=g0.code;g.na=g0.na}});renderBT();break}
    case 'bt-save':{if(!BT)return;const miss=BT.groups.findIndex(g=>!lotOk(g));if(miss>=0){const el=$('#bt-'+miss);el&&el.focus();return toast('Every kit or vial needs a batch # or N/A')}const gs=BT.groups.map(g=>({...g,code:g.na?NA_LOT:normLot(g.code)}));
      gs.forEach(g=>{const e=BT.exp[g.ix];if(e&&/^\d{4}-\d{2}-\d{2}$/.test(e)&&!g.na)setLotExp(prod(g.pid),g.code,e)});BT.done(gs);break}
    case 'bt-back':{if(!BT)return;const bk=BT.back;BT=null;bk();break}
    case 'lotpop-x':nextLotPop();break;
    case 'th-open':openHand(b.dataset.id);break;
    case 'th-save':saveTH();break;
    case 'th-paid-yes':{const p=S.purchases.find(x=>x.id===TH.id);setTriPaid(TH.id,true,p.tri.handed.length-1);TH.step='done';renderTH();break}
    case 'th-paid-no':TH.step='done';renderTH();break;
    case 'th-undo':{if(!armed(b,'Tap again to undo the hand-over'))return;const p=S.purchases.find(x=>x.id===b.dataset.id);if(p&&p.tri&&(p.tri.handed||[]).length){p.tri.handed=p.tri.handed.slice(0,-1);commit();toast('Last hand-over undone')}break}
    case 'tri-pay':{if(!armed(b,'Tap again to mark all paid'))return;const a=setTriPaid(b.dataset.id,true,null);toast(`Marked paid · ${cad(a)}`);break}
    case 'tri-hpay':{const a=setTriPaid(b.dataset.id,true,+b.dataset.h);toast(`Hand-over marked paid · ${cad(a)}`);break}
    case 'tri-hunpay':{if(!armed(b,'Tap again'))return;setTriPaid(b.dataset.id,false,+b.dataset.h);toast('Marked unpaid');break}
    case 'tri-doc':saveTriDoc(b.dataset.id,b,b.dataset.h!=null&&b.dataset.h!==''?+b.dataset.h:null);break;
    case 'loan-new':if(!LOADED.has('loans'))return toast('Still loading — try again in a moment');openLoan(b.dataset.dir);break;
    case 'loan-edit':openLoan(null,b.dataset.id);break;
    case 'ln-set':LN[b.dataset.k]=b.dataset.v;renderLN();break;
    case 'ln-paid':LN.paid=b.dataset.v==='true';renderLN();break;
    case 'rt-loc':RT.loc=b.dataset.v;renderRT();break;
    case 'ln-loc':LN.loc=b.dataset.v;keepLoc('nova-loan-loc',LN.loc);renderLN();break;
    case 'ln-save':saveLN();break;
    case 'ln-add':LN.lines.push(lnBlank());renderLN();{const el=$('#ln-pid-'+(LN.lines.length-1));if(el)el.focus()}break;
    case 'ln-rm':LN.lines.splice(i,1);if(!LN.lines.length)LN.lines.push(lnBlank());renderLN();break;
    case 'loan-doc':saveLoanDoc(String(b.dataset.ids||'').split(',').filter(Boolean),b);break;
    case 'loan-gpay':{const ids=String(b.dataset.ids).split(',');let a=0;(S.loans||[]).forEach(l=>{if(ids.includes(l.id)&&!l.paid){l.paid=true;l.paidDate=today();a+=loanAmt(l)}});commit();toast(`Marked paid · ${cad(a)}`);break}
    case 'loan-gunpay':{if(!armed(b,'Tap again'))return;const ids=String(b.dataset.ids).split(',');(S.loans||[]).forEach(l=>{if(ids.includes(l.id)&&l.paid){l.paid=false;l.paidDate=null}});commit();toast('Marked unpaid');break}
    case 'loan-pay':{const l=(S.loans||[]).find(x=>x.id===b.dataset.id);if(l){l.paid=true;l.paidDate=today();commit();toast(`Marked paid · ${cad(loanAmt(l))}`)}break}
    case 'loan-unpay':{if(!armed(b,'Tap again'))return;const l=(S.loans||[]).find(x=>x.id===b.dataset.id);if(l){l.paid=false;l.paidDate=null;commit();toast('Marked unpaid')}break}
    case 'ret-open':openRet(b.dataset.id);break;
    case 'rt-save':saveRT();break;
    case 'cnt-open':openCount(b.dataset.id);break;
    case 'ct-save':saveCT();break;
    case 'ct-yes':saveCT(true);break;
    case 'ct-no':saveCT(false);break;
    case 'ct-back':CT.step='count';renderCT();break;
    case 'ct-loc':CT.loc=b.dataset.v;S.cntLoc=CT.loc;keepLoc('nova-cnt-loc',CT.loc);render();renderCT();break;
    case 'cnt-loc':S.cntLoc=b.dataset.v;keepLoc('nova-cnt-loc',S.cntLoc);render();break;
    case 'pa-open':openPurchAdj(b.dataset.id);break;
    case 'pa-save':savePA();break;
    case 'adj-cadd':{const o=adjObj();if(o){o.credits.push({amt:'',cur:o===PF?(PF.lines.some(l=>l.cur==='USD')?'USD':'CAD'):'USD',note:''});PA?renderPA():renderPF();const el=$('#adj-amt-'+(o.credits.length-1));el&&el.focus()}break}
    case 'adj-crm':{const o=adjObj();if(o){o.credits.splice(i,1);PA?renderPA():renderPF()}break}
    case 'adj-ccur':{const o=adjObj();if(o){o.credits[i].cur=b.dataset.v;PA?renderPA():renderPF()}break}
    case 'salesF':SALES_F=b.dataset.v;document.querySelectorAll('[data-act="salesF"]').forEach(c=>c.setAttribute('aria-pressed',c.dataset.v===SALES_F));$('#sales-list').innerHTML=salesList();break;
    case 'rep-by':try{localStorage.setItem('nova-rep-by',b.dataset.v==='pickup'?'pickup':'order')}catch(_){}S.rep.sel=null;render();break;
    case 'rep-g':S.rep.g=b.dataset.v;S.rep.sel=null;try{localStorage.setItem('nova-rep-g',S.rep.g)}catch(_){}render();break;
    case 'rep-pick':S.rep.sel=b.dataset.k;render();break;
    case 'ni-photo-x':NI.photo=null;rerenderNI();break;
    case 'ni-cancel':if(PF&&NI.line>=0){PF.lines[NI.line].pid='';NI=null;renderPF()}else closeSheet();break;
    case 'ni-save':{const line=NI.line;const id=saveNewItem();if(!id)return;if(PF&&line>=0){PF.lines[line]=newLine(id);NI=null;renderPF()}else{NI=null;closeSheet();openAdjust(id)}break}
    case 'sf-add':{const q=num(SF.qty);if(!SF.pick)return;if(q<=0)return toast('Enter a quantity');const left=sfAvail(SF.pick);
      if(q>left)toast(left>0?`Only ${left} in stock — this order will be short ${q-left} until you restock`:`None in stock — ${q} on back-order until you restock`);
      const ex=SF.lines.find(l=>l.pid===SF.pick&&num(l.price)===num(SF.price));
      if(ex)ex.qty=String(num(ex.qty)+q);else SF.lines.push({pid:SF.pick,qty:String(q),price:SF.price||'0',lvl:levelPrice(SF.customer,SF.pick)!=null&&num(SF.price)===levelPrice(SF.customer,SF.pick)});
      SF.pick='';SF.qty='1';SF.price='';renderSF();break}
    case 'sf-rm':SF.lines.splice(i,1);SF.lotEdit=null;renderSF();break;
    case 'sf-lot-edit':{const l=SF.lines[i];if(!l)return;if(!Array.isArray(l.lots)){const pl=sfLotPlan()[i];l.lots=(pl?pl.alloc:[]).map(a=>({code:a.code,qty:String(a.qty)}))}SF.lotEdit=i;renderSF();break}
    case 'sf-lot-all':{const l=SF.lines[i];if(!l)return;l.lots=[{code:normLot(b.dataset.code),qty:String(Math.max(0,Math.round(num(l.qty))))}];SF.lotEdit=null;renderSF();break}
    case 'sf-lot-change':{const l=SF.lines[i];if(!l)return;l.lots=null;SF.lotEdit=null;if(lotOpts(lotBook(l.pid)).length<=1){SF.lotEdit=i;l.lots=[]}renderSF();break}
    case 'sf-lot-auto':{const l=SF.lines[i];if(l)l.lots=null;SF.lotEdit=null;renderSF();break}
    case 'sf-lot-done':SF.lotEdit=null;renderSF();break;
    case 'sf-loc':SF.loc=b.dataset.v;keepLoc('nova-sale-loc',SF.loc);renderSF();break;
    case 'sf-disc':SF.discount=b.dataset.v;SF.discAuto=false;renderSF();break;
    case 'sf-open':saveSF('open');break;
    case 'sf-finish':saveSF('finish');break;
    case 'sf-paid-yes':saveSF('finish',true);break;
    case 'sf-paid-no':saveSF('finish',false);break;
    case 'sf-paid-back':renderSF();break;
    case 'sf-cancel':{if(!armed(b,'Tap again to cancel this order'))return;const s=find(SF.id);if(s){s.status='cancelled';s.cancelledDate=today();commit();toast('Order cancelled · items back in stock');closeSheet()}break}
    case 'af-dir':AF.dir=b.dataset.v;AF.lot='';renderAF();break;
    case 'af-loc':AF.loc=b.dataset.v;renderAF();break;
    case 'af-save':saveAF();break;
    case 'pe-save':savePE();break;
    case 'lot-open':openLot(b.dataset.pid,b.dataset.code);break;
    case 'tg-save':saveTag();break;
    case 'lt-save':saveLotNote(false);break;
    case 'lt-exp':saveLotExp(false);break;
    case 'lt-exp-clear':saveLotExp(true);break;
    case 'lt-clear':{if(!armed(b,'Tap again to remove'))return;saveLotNote(true);break}
    case 'lt-untag':{if(!armed(b,'Tap again to untag'))return;untagLot();break}
    case 'pe-photo-reset':delete S.photos[AF.pid];commit();renderAF();toast('Photo updated');break;
  }
});
document.addEventListener('input',e=>{
  const t=e.target,d=t.dataset;
  if(t.id==='salesQ'){S.salesQ=t.value;$('#sales-list').innerHTML=salesList();return}
  if(t.id==='invQ'){S.invQ=t.value;$('#inv-list').innerHTML=invList();return}
  if(t.id==='cntQ'){S.cntQ=t.value;const q=t.value.trim().toLowerCase();$('#cnt-list').innerHTML=cntList(sortedProducts().filter(p=>!q||label(p).toLowerCase().includes(q)));return}
  if(CL&&d.cl){CL[d.cl]=t.value;return}
  if(SH&&d.sh){SH[d.sh]=t.value;return}
  if(CL&&d.clp!=null){const r=CL.prices[+d.clp];if(r)r.price=t.value;return}
  if(d.ro==='weeks'){const v=Math.round(num(t.value));if(v>0){try{localStorage.setItem('nova-ro-weeks',String(Math.min(52,v)))}catch(_){}const el=$('#ro-res');if(el)el.innerHTML=reorderRows(reorderList(stats()))}return}
  if(BT&&d.btx!=null){BT.exp[d.btx]=t.value;return}
  if(BT&&d.bt!=null){const g=BT.groups[+d.bt];if(g){g.code=t.value;btRefresh(+d.bt)}return}
  if(PR&&d.prl){PR.lines[+d.i][d.prl]=t.value;return}
  if(TH&&d.thu){TH.units[d.thu]=t.value;const el=$('#th-totals');if(el)el.innerHTML=thTotals(thCalc());return}
  if(TH&&d.th){TH[d.th]=t.value;const el=$('#th-totals');if(el)el.innerHTML=thTotals(thCalc());return}
  if(LN&&d.ln){LN[d.ln]=t.value;return}
  if(LN&&d.lnl&&d.lnl!=='pid'){LN.lines[+d.i][d.lnl]=t.value;const el=$('#ln-totals');if(el)el.innerHTML=lnTotals();return}
  if(RT&&d.rt){RT[d.rt]=t.value;return}
  if(MV&&d.mv&&d.mv!=='pick'){MV[d.mv]=t.value;return}
  if(MV&&d.mvl){MV.lines[+d.i][d.mvl]=t.value;const btn=document.querySelector('[data-act="mv-save"]');if(btn)btn.textContent=`Move ${plural(sum(MV.lines,l=>l.qty),'item')} to ${locName(MV.to)}`;return}
  if(LC&&d.lc){LC.names[d.lc]=t.value;return}
  if(LC&&d.lcadd){LC.add=t.value;return}
  if(CT&&d.ct){CT[d.ct]=t.value;if(d.ct==='counted'){const el=$('#ct-diff');if(el)el.innerHTML=ctDiff(shelf(CT.pid,CT.loc))}return}
  if(t.id==='clear-confirm'){$('#clear-go').disabled=t.value.trim().toUpperCase()!=='DELETE';return}
  if(d.ni&&NI){NI[d.ni]=t.value;return}
  if(d.adj==='tax'&&PF)PF.taxAuto=false;
  if(d.adj&&adjObj()){adjObj()[d.adj]=t.value;PA?updatePA():updatePF();return}
  if(d.adjc&&adjObj()){adjObj().credits[+d.i][d.adjc]=t.value;if(d.adjc==='amt')PA?updatePA():updatePF();return}
  if(PF&&d.pf==='supplier'&&PF.taxAuto&&!PF.id){const v=lastTax(t.value);if(v!==null&&v!==PF.tax){PF.tax=v;const el=$('#adj-tax');if(el)el.value=v;PF.supplier=t.value;updatePF();return}}
  if(PF&&d.pf){PF[d.pf]=t.value;if(['fx','ship'].includes(d.pf))updatePF();return}
  if(PF&&d.pfl&&d.pfl!=='pid'){PF.lines[+d.i][d.pfl]=t.value;updatePF();return}
  if(SF&&d.sf==='customer'){SF.customer=t.value;if(!SF.id&&sfApplyLevel()){const pos=t.value.length;renderSF();const el=$('#sf-cust');if(el){el.focus();try{el.setSelectionRange(pos,pos)}catch(_){}}}else{const n=$('#sf-level');if(n)n.innerHTML=sfLevelNote()}return}
  if(SF&&d.sf==='discount')SF.discAuto=false;
  if(SF&&d.sf&&d.sf!=='pick'){SF[d.sf]=t.value;if(d.sf==='discount'){$('#sf-totals').innerHTML=sfTotals(sfCalc());document.querySelectorAll('[data-act="sf-disc"]').forEach(c=>c.setAttribute('aria-pressed',num(c.dataset.v)===num(t.value)))}return}
  if(SF&&d.sflot!=null){const l=SF.lines[+d.sflot];if(!l)return;if(!Array.isArray(l.lots))l.lots=[];SF.lotEdit=+d.sflot;const c=normLot(d.code);let e=l.lots.find(x=>normLot(x.code)===c);if(!e)l.lots.push(e={code:c,qty:''});e.qty=t.value;sfLotRefresh();return}
  if(SF&&d.sfl){const sl=SF.lines[+d.i];sl[d.sfl]=t.value;if(d.sfl==='price')sl.lvl=false;if(d.sfl==='qty'){if(Array.isArray(sl.lots)&&sl.lots.filter(x=>num(x.qty)>0).length===1&&SF.lotEdit!==+d.i)sl.lots=[{code:sl.lots.find(x=>num(x.qty)>0).code,qty:t.value}];sfLotRefresh()}$('#sf-totals').innerHTML=sfTotals(sfCalc());const sm=t.closest('.cart-item')?.querySelector('.cart-name small');const l=SF.lines[+d.i];if(sm)sm.textContent=cad(num(l.qty)*sfUnit(l));return}
  if(AF&&d.af&&d.af!=='pid'&&d.af!=='reason'){AF[d.af]=t.value;if(d.af==='qty'){const btn=document.querySelector('[data-act="af-save"]');const p=prod(AF.pid);if(btn)btn.textContent=`${AF.dir==='out'?'Pull':'Add'} ${num(AF.qty)||''} ${unitWord(p)}${num(AF.qty)==1?'':'s'}`}return}
  if(AF&&d.pe){AF.edit[d.pe]=t.value;return}
  if(AF&&d.tg){AF.tag[d.tg]=t.value;return}
  if(LT&&d.lt){LT[d.lt]=t.value;return}
});
document.addEventListener('change',async e=>{
  const t=e.target,d=t.dataset;
  if(t.name==='impmode'&&IMP){IMP.mode=t.value;const r=$('#imp-rep');if(r)r.hidden=t.value!=='replace';return}
  if(t.id==='imp-confirm'&&IMP){IMP.confirm=t.value;return}
  if(PF&&d.pfl==='pid'){const i=+d.i;if(t.value==='__new'){NI={line:i,name:'',strength:'',category:'peptide',price:'',photo:null};renderPF();return}const o=PF.lines[i];PF.lines[i]=Object.assign(newLine(t.value),{qty:o.qty,cost:o.cost,for:o.for||'me',paid:o.paid!==false,recv:o.recv??'0'});renderPF();return}
  if(LN&&d.lnl==='pid'){LN.lines[+d.i].pid=t.value;LN.lines[+d.i].lot='';renderLN();return}
  if(LN&&d.lnl==='lot'){LN.lines[+d.i].lot=t.value;renderLN();return}
  if(MV&&d.mv==='pick'){MV.pick=t.value;MV.qty='1';renderMV();return}
  if(SH&&d.shlink){const links={...(SHOPCFG.links||{})};if(t.value)links[d.shlink]=t.value;else delete links[d.shlink];if(await saveShopCfg({links}))renderShop();return}
  if(SF&&d.sf==='pick'){SF.pick=t.value;const pr=t.value?priceFor(SF.customer,t.value):0;SF.price=pr?String(pr):'';renderSF();return}
  if(AF&&d.af==='pid'){AF.pid=t.value;AF.edit=null;AF.lot='';renderAF();return}
  if(AF&&d.af==='reason'){AF.reason=t.value;return}
  if(AF&&d.af==='lot'){AF.lot=t.value;renderAF();return}
  if(AF&&d.pe==='category'){AF.edit.category=t.value;return}
  if(d.ni==='category'&&NI){NI.category=t.value;return}
  if(d.editdate&&t.value){const o=S[d.editdate].find(x=>x.id===d.id);if(o){o.date=t.value;commit();toast('Date updated')}return}
  if(t.id==='ni-photo-in'&&t.files&&t.files[0]&&NI){try{NI.photo=await shrinkPhoto(t.files[0]);rerenderNI()}catch(_){toast('Couldn’t use that image — try a JPG or PNG')}return}
  if(t.id==='pe-photo'&&t.files&&t.files[0]&&AF){try{S.photos[AF.pid]=await shrinkPhoto(t.files[0]);commit();renderAF();toast('Photo saved')}catch(_){toast('Couldn’t use that image — try a JPG or PNG')}return}
  if(t.id==='xlsxfile'&&t.files&&t.files[0]){const f=t.files[0];t.value='';startImportExcel(f);return}
  if(t.id==='importfile'&&t.files&&t.files[0]){const f=t.files[0];t.value='';startRestore(f);return}
});
document.addEventListener('keydown',e=>{if(e.key!=='Escape')return;if($('#lotpop')){nextLotPop();return}if(!$('#sheet').hidden)closeSheet()});
window.addEventListener('hashchange',route);

/* ---------- v5.7: online orders from the calculator app ----------
   The calculator (novapeptidecalculator.netlify.app) has an Order tab built from its price list. It reads two public things:
   shop/stock (each price-list item In stock / Low / Out, no counts, plus the email script's address) and
   shopLevels/{code} (one customer's price level, found only by typing their exact name). Customers can add an order to
   webOrders but can't read anything there. Everything is published only after Conan saves something (never on load). */
/* Copy of the calculator's price list (PRICES in nova-calculator.html). Keep in step with it when items are added.
   id = the dashboard item it normally is; Online orders setup can link it to another item. */
const plKey=(n,s)=>String((n||'')+(s||'')).toLowerCase().replace(/[^a-z0-9]/g,'');
const ONLINE=[
  ['5-Amino-1MQ','50MG',0,''],['Cartalax','20MG',0,'cartalax-20'],['CJC-1295+Ipamorelin','5/5MG',0,'cjc-ipamorelin-10'],['DSIP','10MG',0,'dsip-10'],
  ['Epithalon','10MG',0,'epithalon-10'],['Glutathione','1500MG',0,'glutathione-1500'],['KLOW','80 MG',0,'klow-80'],['Melanotan II','10MG',0,'melanotan-ii-10'],
  ['Mots-C','10MG',0,'mots-c-10'],['NAD+','500MG',0,'nad-500'],['PT-141','10MG',0,'pt-141-10'],['Retatrutide','10MG',0,'retatrutide-10'],
  ['Retatrutide','20MG',0,'retatrutide-20'],['Retatrutide','40MG',0,'retatrutide-40'],['Selank','10MG',0,'selank-10'],['Semax','10MG',0,'semax-10'],
  ['SS-31','50MG',0,'ss-31-50'],['Tesamorelin','10MG',0,'tesamorelin-10'],['Tirzepatide','10MG',0,'tirzepatide-10'],
  ['0.5ML 31GA Syringes','100',1,''],['1ML 30GA Syringes','100',1,''],['Acetic Acid','10ML',1,'acetic-acid-10'],['Alcohol Prep Pads','200',1,''],['BAC Water','30ML',1,'bac-water-30'],['Sterile Water','10ML',1,'']
].map(([n,s,anc,id])=>({k:plKey(n,s),n,s,anc:!!anc,id}));
const MM_MIN=10,MM_PCT=20;
let SHOPCFG={links:{},mailUrl:'',mailKey:''},SHOPCFG_LOADED=false;
const PUB={stock:undefined,levels:null,at:0};
const nkey=x=>String(x||'').toLowerCase().replace(/[^a-z0-9]/g,'').replace(/(mg|ml)$/,'');
/* Which dashboard item a price-list item is: Conan's own link, else its usual id, else the one item with the same name + strength. */
function onlineLink(k){
  const m=(SHOPCFG.links||{})[k];if(m)return m==='-'?null:(prod(m)?m:null);
  const e=ONLINE.find(x=>x.k===k);if(e&&e.id&&prod(e.id))return e.id;
  const want=nkey(e?e.n+e.s:k),hits=S.products.filter(p=>nkey(p.name+(p.strength||''))===want);
  return hits.length===1?hits[0].id:null}
const onlineName=k=>{const e=ONLINE.find(x=>x.k===k);return e?`${e.n} ${e.s}`:k};
const WST=w=>w.status||'pending';
const webPending=()=>(S.webOrders||[]).filter(w=>WST(w)==='pending');
const webOf=id=>(S.webOrders||[]).find(w=>w.id===id);
const normName=n=>String(n||'').trim().toLowerCase().replace(/\s+/g,' ');
async function sha256hex(t){const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(t));return [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('')}
/* v5.7: a price level is published only with a phone number, under a code made from the name AND the phone, so knowing a name alone shows nothing. */
const normPhone=p=>String(p||'').replace(/\D/g,'').slice(-10);
const levelCode=(n,p)=>sha256hex('nova-level|'+normName(n)+'|'+normPhone(p));
/* In stock / Low (3 or fewer available) / Out, from what's available (on hand − open orders − pending online orders) */
function shopStock(){const st=stats(),out={};ONLINE.forEach(e=>{const pid=onlineLink(e.k);if(!pid)return;const a=st.get(pid).available;out[e.k]=a<=0?'out':a<=3?'low':'in'});return out}
/* Publish the public summary: only what changed, and only after Conan saved something (commit) or tapped Publish. */
let PUBLISHING=null;
async function publishShop(force){
  if(PUBLISHING){await PUBLISHING.catch(()=>{});}
  if(!DB||!ready()||!LOADED.has('customers')||!LOADED.has('webOrders')||!SHOPCFG_LOADED||PUB.stock===undefined||!PUB.levels)return false;
  PUBLISHING=(async()=>{
    const jobs=[];const body={v:1,st:shopStock(),mail:SHOPCFG.mailUrl||''};
    if(force||canon(body)!==PUB.stock){const b={...body,at:Date.now()};jobs.push(()=>DB.doc('shop/stock').set(b));PUB.stock=canon(body);PUB.at=b.at}
    const want=new Map();
    for(const c of S.customers||[]){const d=num(c.discountPct),p={};
      ONLINE.forEach(e=>{const pid=onlineLink(e.k),v=pid&&c.prices?c.prices[pid]:undefined;if(v!=null&&v!==''&&num(v)>0)p[e.k]=r2(num(v))});
      if(!(d>0)&&!Object.keys(p).length)continue;if(normPhone(c.phone).length<7)continue;const h=await levelCode(c.name,c.phone);if(!want.has(h))want.set(h,{d:r2(Math.min(100,Math.max(0,d))),p})}
    for(const [h,b] of want)if(PUB.levels.get(h)!==canon(b)){jobs.push(()=>DB.doc('shopLevels/'+h).set(b));PUB.levels.set(h,canon(b))}
    for(const h of [...PUB.levels.keys()])if(!want.has(h)){jobs.push(()=>DB.doc('shopLevels/'+h).delete());PUB.levels.delete(h)}
    if(jobs.length)await pool(jobs);return true})();
  try{return await PUBLISHING}catch(e){console.warn('publish',e);return false}finally{PUBLISHING=null}
}
async function saveShopCfg(patch){SHOPCFG={...SHOPCFG,...patch};
  try{await DB.doc('settings/shop').set(clone(SHOPCFG))}catch(e){toast('Couldn’t save — check your connection');return false}
  publishShop();return true}
/* What the order was priced at when the customer sent it */
const dealTxt=w=>w.deal==='mm'?`Mix &amp; match · ${MM_PCT}% off peptides`:w.deal==='level'?`Customer pricing${num(w.discountPct)?` · ${pct(num(w.discountPct))} off`:''}`:'Regular prices';
const webWhen=w=>{const d=new Date(num(w.createdAt)||Date.now());return fmtDate(ymd(d))+' · '+d.toLocaleTimeString('en-CA',{hour:'numeric',minute:'2-digit'})};
function cardWeb(w){
  const st=stats(w.id),L=(w.items||[]).map(it=>({...it,pid:onlineLink(it.k)}));
  const miss=L.filter(l=>!l.pid),short=L.filter(l=>l.pid&&st.get(l.pid).available<num(l.q));
  const lv=custLevel(w.name);
  return `<div class="card"><div class="sale"><div class="sale-h"><span><b>${esc(w.name)}</b> <span class="pill open">Pending</span></span><span class="money">${cad(w.total)}</span></div>
    <div class="note">Order #${esc(docNo(w.id))} · ${esc(webWhen(w))}<br><a href="tel:${esc(String(w.phone||'').replace(/[^\d+]/g,''))}">${esc(w.phone)}</a> · <a href="mailto:${esc(w.email)}">${esc(w.email)}</a></div>
    <div class="sale-items">${L.map(l=>`${num(l.q)} × ${esc(l.n)} ${esc(l.s)} @ ${cad(l.u)}${l.pid?'':' <span class="pill out">Not linked</span>'}`).join('<br>')}</div>
    <div class="sub"><span>${dealTxt(w)}${num(w.discount)?` · saved ${cad(w.discount)}`:''}${lv&&w.deal!=='level'?` · <span class="pill paid">Price level</span> ${esc(levelTxt(lv))}`:''}</span></div>
    ${miss.length?`<div class="warn">${esc(miss.map(l=>l.n+' '+l.s).join(', '))} ${miss.length>1?'aren’t':'isn’t'} linked to one of your items. Link ${miss.length>1?'them':'it'} in Online orders setup, or add the right item when you review.</div>`:''}
    ${short.length?`<div class="warn">Not enough available: ${esc(short.map(l=>`${label(prod(l.pid))} (${Math.max(0,st.get(l.pid).available)} available, ${num(l.q)} ordered)`).join(', '))}</div>`:(miss.length?'':'<div class="note">Everything is available ✓</div>')}
    <div class="sale-actions"><button class="btn primary sm" data-act="web-review" data-id="${esc(w.id)}">Review &amp; confirm</button><span style="flex:1"></span><button class="btn danger sm" data-act="web-decline" data-id="${esc(w.id)}">Decline</button></div></div></div>`}
function pastWeb(){const done=(S.webOrders||[]).filter(w=>WST(w)!=='pending').sort((a,b)=>num(b.createdAt)-num(a.createdAt)).slice(0,30);if(!done.length)return'';
  return `<details class="card"><summary><div class="sum-main"><b>Past online orders</b><small>${plural(done.length,'order')} · confirmed ones are in your open orders and customers</small></div>${chev}</summary>
    <div class="detail">${done.map(w=>`<div class="line"><div>${esc(w.name)} · ${esc(webWhen(w))}<small>${WST(w)==='confirmed'?`Confirmed${w.confirmedAt?' '+esc(fmtDate(ymd(new Date(w.confirmedAt)))):''}`:`Declined${w.declinedAt?' '+esc(fmtDate(ymd(new Date(w.declinedAt)))):''}`} · Order #${esc(docNo(w.id))}</small></div><b class="money">${cad(w.total)}</b>
      ${WST(w)==='declined'?`<button class="btn ghost sm" data-act="web-undecline" data-id="${esc(w.id)}">Back to pending</button>`:''}</div>`).join('')}</div></details>`}
/* Review an online order in the sale form: lines at the prices the customer was shown. */
function openWebReview(id){const w=webOf(id);if(!w||WST(w)!=='pending')return toast('That order isn’t pending any more');
  if(S.sales.some(s=>s.id===w.id))return toast('This order is already in your open orders');
  const lines=[],miss=[];
  (w.items||[]).forEach(it=>{const pid=onlineLink(it.k);if(!pid){miss.push(`${num(it.q)} × ${it.n} ${it.s}`);return}
    lines.push({pid,qty:String(num(it.q)),price:String(w.deal==='mm'?num(it.p):num(it.u)),lots:null})});
  SF={id:null,web:w.id,webMiss:miss,customer:String(w.name||'').trim(),date:today(),pick:'',qty:'1',price:'',lines,discount:String(w.deal==='level'?num(w.discountPct):0),note:'',loc:MAIN_LOC,mm:w.deal==='mm'};
  SF.seen=new Set();SF.lotEdit=null;SF.levelKey=custKey(SF.customer);SF.discAuto=false;
  openSheet('Online order',renderSF)}
function sfWebNote(){const w=webOf(SF.web);if(!w)return'';
  return `<div class="okbox"><b>Online order from ${esc(w.name)}</b><div>${esc(w.phone)} · ${esc(w.email)} · sent ${esc(webWhen(w))}<br>Priced as sent: ${dealTxt(w)} · ${cad(w.total)}</div>
    <div>Check the stock and change anything you need. <b>Confirm order</b> saves it as an open order (awaiting pickup) and emails ${esc(w.email)} the order confirmation${SHOPCFG.mailUrl?'':' <span class="warn">— email isn’t set up yet (Online orders setup)</span>'}.</div></div>
    ${SF.webMiss&&SF.webMiss.length?`<div class="warnbox"><b>Not added: ${esc(SF.webMiss.join(', '))}</b><div>${SF.webMiss.length>1?'These aren’t':'This isn’t'} linked to one of your items. Add the right item below.</div></div>`:''}`}
const sfMmChip=()=>`<div class="chips"><button class="chip" data-act="sf-mm" aria-pressed="${!!SF.mm}">Mix &amp; match · ${MM_PCT}% off peptides</button></div>
  ${SF.mm&&sfPepCount()<MM_MIN?`<div class="warn">Only ${sfPepCount()} peptides now — mix &amp; match is for ${MM_MIN} or more. Tap it to turn it off.</div>`:''}`;
const sfPepCount=()=>sum(SF.lines.filter(l=>isPep(l.pid)),l=>l.qty);
const sfUnit=l=>SF&&SF.mm&&isPep(l.pid)?r2(num(l.price)*(100-MM_PCT)/100):num(l.price);
/* What changed between what the customer sent and the confirmed order */
function webChanges(w,s){const out=[],orig=new Map(),now=new Map();
  (w.items||[]).forEach(it=>{const k=onlineLink(it.k)||('k:'+it.k),o=orig.get(k)||{name:`${it.n} ${it.s}`,q:0};o.q+=num(it.q);orig.set(k,o)});
  (s.items||[]).forEach(i=>{const o=now.get(i.productId)||{name:i.name,q:0};o.q+=num(i.qty);now.set(i.productId,o)});
  for(const [k,o] of orig){const n=now.get(k);if(!n)out.push(`${o.name}: removed (you ordered ${o.q})`);else if(n.q!==o.q)out.push(`${o.name}: ${o.q} → ${n.q}`)}
  for(const [k,n] of now)if(!orig.has(k))out.push(`${n.name}: added (${n.q})`);
  if(Math.abs(num(w.total)-num(s.total))>0.004)out.push(`Total: ${cad(w.total)} → ${cad(s.total)}`);
  return out}
const blobB64=b=>new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(String(r.result).split(',')[1]||'');r.onerror=rej;r.readAsDataURL(b)});
function confirmMail(s,ch){const reg=sum(s.items||[],i=>num(i.qty)*num(i.mm&&i.list!=null?i.list:i.unitPrice)),mm=r2(reg-num(s.subtotal));
  const short=Object.fromEntries(shortages(saleLines(s),s.id).map(x=>[x.pid,x.short]));
  const td='padding:6px 8px;border-bottom:1px solid #d9e4ec';
  const rows=(s.items||[]).map(i=>`<tr><td style="${td}">${esc(i.name)}${short[i.productId]?`<br><small style="color:#b06d00">${short[i.productId]} on order, not in stock yet</small>`:''}</td><td style="${td};text-align:center">${num(i.qty)}</td><td style="${td};text-align:right">${cad(i.unitPrice)}</td><td style="${td};text-align:right">${cad(num(i.qty)*num(i.unitPrice))}</td></tr>`).join('');
  const first=String(s.customer||'').trim().split(/\s+/)[0]||'there',no=docNo(s.id);
  const html=`<div style="font-family:Arial,sans-serif;color:#12204a;max-width:620px">
<p>Hi ${esc(first)},</p><p><b>Your order is confirmed and awaiting pickup.</b> Your order confirmation is attached.</p>
${ch.length?`<p style="margin:14px 0 6px"><b>We made a few changes to your order:</b></p><ul style="margin:0 0 14px">${ch.map(c=>`<li>${esc(c)}</li>`).join('')}</ul>`:''}
<p style="margin:14px 0 6px;color:#5d6b86">Order #${esc(no)}</p>
<table style="border-collapse:collapse;width:100%;font-size:14px"><tr style="background:#eef5f9"><th style="padding:6px 8px;text-align:left">Item</th><th style="padding:6px 8px">Qty</th><th style="padding:6px 8px;text-align:right">Price</th><th style="padding:6px 8px;text-align:right">Total</th></tr>${rows}</table>
${mm>0.004?`<p style="text-align:right;margin:10px 0 0;color:#1a8a5a">Includes mix &amp; match ${MM_PCT}% off peptides · you save ${cad(mm)}</p>`:''}
<p style="text-align:right;margin:10px 0 0">Subtotal ${cad(s.subtotal)}</p>
${num(s.discountPct)?`<p style="text-align:right;margin:4px 0 0;color:#1a8a5a">Your discount ${pct(num(s.discountPct))} −${cad(s.discount)}</p>`:''}
<p style="text-align:right;margin:6px 0 0;font-size:18px"><b>Total ${cad(s.total)} CAD</b></p>
<p style="margin:18px 0 0">Questions? Just reply to this email.</p>
<p style="margin:4px 0 0">Nova Peptide Research</p>
<p style="margin:18px 0 0;font-size:11px;color:#5d6b86;letter-spacing:.06em">FOR RESEARCH PURPOSES ONLY · NOT FOR HUMAN USE</p></div>`;
  const text=`Hi ${first},\n\nYour order is confirmed and awaiting pickup. Your order confirmation is attached.\n${ch.length?`\nWe made a few changes to your order:\n${ch.map(c=>'- '+c).join('\n')}\n`:''}\nOrder #${no}\n${(s.items||[]).map(i=>`${num(i.qty)} x ${i.name} @ ${cad(i.unitPrice)}`).join('\n')}\nTotal ${cad(s.total)} CAD\n\nQuestions? Just reply to this email.\nNova Peptide Research`;
  return{subject:`Your Nova order is confirmed · #${no}`,html,text}}
async function sendConfirm(id){const s=S.sales.find(x=>x.id===id);if(!s)return{ok:false,error:'Order not found'};
  if(!s.email)return{ok:false,error:'This order has no email address'};
  if(!SHOPCFG.mailUrl||!SHOPCFG.mailKey)return{ok:false,error:'Email isn’t set up yet. Open Sales › Online orders setup.'};
  const w=webOf(s.web),ch=w?webChanges(w,s):[];
  let img='';try{img=await blobB64(await makeDoc(s,'order'))}catch(_){}
  const m=confirmMail(s,ch);
  try{const r=await fetch(SHOPCFG.mailUrl,{method:'POST',body:JSON.stringify({t:'confirm',key:SHOPCFG.mailKey,to:s.email,subject:m.subject,html:m.html,text:m.text,img,file:`Nova-order-${docNo(s.id)}.jpg`})});
    const j=await r.json().catch(()=>({ok:false,error:'The email script didn’t answer properly. Check its web app address.'}));if(!j.ok)return{ok:false,error:j.error||'The email didn’t send'}}
  catch(e){return{ok:false,error:'Couldn’t reach the email script — check your connection'}}
  const s2=S.sales.find(x=>x.id===id);if(s2){s2.emailedAt=Date.now();commit()}return{ok:true,changes:ch}}
let WM=null;
async function mailSheet(id,title){WM={id,state:'sending'};const s=S.sales.find(x=>x.id===id);
  const draw=()=>{const s2=S.sales.find(x=>x.id===id)||s;body().innerHTML=`<div class="${WM.state==='fail'?'warnbox':'okbox'}"><b>${esc(s2.customer)} · ${cad(s2.total)}</b>
    <div>${WM.state==='sending'?`Sending the order confirmation to ${esc(s2.email)}…`:WM.state==='ok'?`Emailed to <b>${esc(s2.email)}</b> ✓${WM.ch&&WM.ch.length?`<br>Changes listed in the email: ${esc(WM.ch.join('; '))}`:'<br>No changes from what they ordered.'}`:`The email didn’t send: ${esc(WM.err)}`}</div>
    <div class="note">The order is saved as an open order (awaiting pickup) either way.</div></div>
    ${WM.state==='fail'?`<button class="btn primary block" data-act="web-mail" data-id="${esc(id)}">Try again</button>`:''}
    <button class="btn ${WM.state==='fail'?'':'primary'} block" data-act="doc" data-kind="order" data-id="${esc(id)}">Order confirmation (JPEG)</button>
    <button class="btn ghost block" data-act="close">Done</button>`};
  openSheet(title||'Order confirmed',draw);
  const r=await sendConfirm(id);if(!WM||WM.id!==id)return;WM.state=r.ok?'ok':'fail';WM.err=r.error;WM.ch=r.changes;if(!$('#sheet').hidden)draw()}
/* ---------- Online orders setup ---------- */
const DASH_URL=()=>location.origin+location.pathname.replace(/index\.html$/,'');
const rulesText=email=>`rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    // You (signed in with Google) can read and change everything.
    match /{document=**} {
      allow read, write: if request.auth != null
        && request.auth.token.email_verified == true
        && request.auth.token.email.lower() == "${String(email||'').toLowerCase()}";
    }
    // Calculator app: anyone can read the stock summary (In stock / Low / Out, no counts)…
    match /shop/stock { allow get: if true; }
    // …and look up one price level by its code (made from the exact name; the list can't be read).
    match /shopLevels/{code} { allow get: if true; }
    // Customers can send a new order, but can't read, change or delete any order.
    match /webOrders/{id} {
      allow create: if id.matches('^w[a-z0-9]{10,40}$')
        && request.resource.data.keys().hasOnly(['v','no','name','phone','email','items','deal','discountPct','subtotal','discount','total','status','createdAt'])
        && request.resource.data.status == 'pending'
        && request.resource.data.name is string && request.resource.data.name.size() > 0 && request.resource.data.name.size() <= 80
        && request.resource.data.phone is string && request.resource.data.phone.size() <= 30
        && request.resource.data.email is string && request.resource.data.email.size() <= 120
        && request.resource.data.email.matches('^[^@ ]+@[^@ ]+[.][^@ ]+$')
        && request.resource.data.items is list && request.resource.data.items.size() > 0 && request.resource.data.items.size() <= 40
        && request.resource.data.total is number && request.resource.data.total >= 0 && request.resource.data.total < 100000;
    }
  }
}`;
const scriptText=()=>GS_TEMPLATE.replace('__KEY__',SHOPCFG.mailKey||'').replace('__DASHBOARD__',DASH_URL());
let SH=null;
function openShop(){if(!SHOPCFG_LOADED||!ready())return toast('Still loading — try again in a moment');SH={url:SHOPCFG.mailUrl||'',show:null,test:''};openSheet('Online orders setup',renderShop)}
function renderShop(){if(!SH)return;const st=shopStock(),unl=ONLINE.filter(e=>!onlineLink(e.k));
  const pillOf=k=>st[k]==='in'?'<span class="pill ok">In stock</span>':st[k]==='low'?'<span class="pill low">Low stock</span>':st[k]==='out'?'<span class="pill out">Out of stock</span>':'<span class="pill neu">Not linked</span>';
  const opts=k=>{const cur=(SHOPCFG.links||{})[k]||'';const auto=cur?null:onlineLink(k);
    return `<option value="">${auto?`Auto: ${esc(label(prod(auto)))}`:'Auto: no match'}</option><option value="-" ${cur==='-'?'selected':''}>Not linked (no stock shown)</option>${sortedProducts().map(p=>`<option value="${esc(p.id)}" ${cur===p.id?'selected':''}>${esc(label(p))}</option>`).join('')}`};
  body().innerHTML=`<div class="note">Customers order from the calculator app’s <b>Order</b> tab. They see <b>In stock</b>, <b>Low stock</b> (3 or fewer available) or <b>Out of stock</b>, never the counts. Orders arrive in <b>Sales</b> as pending and hold their stock until you confirm or decline them.</div>
  <h2>1 · Firebase rules</h2>
  <div class="note">Do this once. In Firebase go to <b>Firestore Database → Rules</b>, replace everything with the rules below, and tap <b>Publish</b>. They keep your records private and only add what the Order tab needs.</div>
  <textarea class="inp" id="sh-rules" readonly rows="8" style="font:12px/1.4 ui-monospace,monospace;width:100%">${esc(rulesText(window.NovaCloud?.user()?.email||''))}</textarea>
  <button class="btn block" data-act="sh-copy" data-t="sh-rules">Copy rules</button>
  <h2>2 · Email</h2>
  <div class="note">${SHOPCFG.mailUrl&&SHOPCFG.mailKey?'<span class="pill paid">Set up</span> New orders are emailed to you, and Confirm order emails the customer.':'<span class="pill unpaid">Not set up</span> A small Google Apps Script in your Nova Gmail sends the emails, from your own address (free, about 100 a day).'}</div>
  ${SH.show==='script'?`<ol class="note" style="padding-left:18px;margin:0">
    <li>Signed in to your <b>Nova Gmail</b>, open <b>script.google.com</b> and tap <b>New project</b>.</li>
    <li>Delete what’s there, paste the script below, and save it (name it <b>Nova order emails</b>).</li>
    <li>Tap <b>Deploy → New deployment</b>, choose type <b>Web app</b>. Execute as: <b>Me</b>. Who has access: <b>Anyone</b>. Tap <b>Deploy</b>.</li>
    <li>Allow access when Google asks (if it says the app isn’t verified: <b>Advanced → Go to Nova order emails</b>). It’s your own script.</li>
    <li>Copy the <b>Web app URL</b> and paste it below, then tap Save and Send a test email.</li></ol>
    <textarea class="inp" id="sh-script" readonly rows="8" style="font:12px/1.4 ui-monospace,monospace;width:100%">${esc(scriptText())}</textarea>
    <button class="btn block" data-act="sh-copy" data-t="sh-script">Copy script</button>
    <div class="note">The script has a private key that matches this dashboard. Don’t share it. If you ever copy it again, update the script in Apps Script and deploy a new version.</div>`
  :`<button class="btn block" data-act="sh-script">${SHOPCFG.mailKey?'Show the email script':'Get the email script'}</button>`}
  <label class="field"><span>Web app URL (from Apps Script)</span><input class="inp" id="sh-url" data-sh="url" value="${esc(SH.url)}" placeholder="https://script.google.com/macros/s/…/exec" autocomplete="off" spellcheck="false"></label>
  <div class="grid2"><button class="btn primary" data-act="sh-url">Save</button><button class="btn" data-act="sh-test" ${SHOPCFG.mailUrl&&SHOPCFG.mailKey?'':'disabled'}>Send a test email</button></div>
  ${SH.test?`<div class="${SH.test.startsWith('✓')?'okbox':'warnbox'}">${esc(SH.test)}</div>`:''}
  <h2>3 · What customers see</h2>
  <div class="note">${PUB.at?`Last published ${esc(fmtDate(ymd(new Date(PUB.at))))} ${esc(new Date(PUB.at).toLocaleTimeString('en-CA',{hour:'numeric',minute:'2-digit'}))} · `:'Not published yet · '}Stock and price levels update by themselves whenever you save something here (opening the app never changes anything). Price levels come from <b>+ Price level</b> on each customer. Online, a customer gets theirs only when they type the same <b>name and phone number</b> (capitals, spaces and dashes don’t matter).</div>
  ${(n=>n?`<div class="warn">${plural(n,'price level')} ${n>1?'have':'has'} no phone number, so ${n>1?'they don’t':'it doesn’t'} apply to online orders. Add one with Edit price level on the customer.</div>`:'')((S.customers||[]).filter(c=>(num(c.discountPct)>0||Object.keys(c.prices||{}).length)&&normPhone(c.phone).length<7).length)}
  <button class="btn primary block" data-act="sh-pub">Publish stock &amp; price levels now</button>
  ${unl.length?`<div class="warn">${plural(unl.length,'price-list item')} ${unl.length>1?'aren’t':'isn’t'} linked to one of your items, so customers won’t see stock for ${unl.length>1?'them':'it'}. Pick the matching item below.</div>`:''}
  <div class="panel">${ONLINE.map(e=>`<div class="lineform"><div class="top-row"><b style="flex:1">${esc(e.n)} ${esc(e.s)}${e.anc?' <small class="note">ancillary</small>':''}</b>${pillOf(e.k)}</div>
    <select class="inp" data-shlink="${esc(e.k)}" aria-label="Dashboard item for ${esc(e.n)} ${esc(e.s)}">${opts(e.k)}</select></div>`).join('')}</div>
  <div class="note">Prices and the list itself come from the calculator’s price list. Mix &amp; match: ${MM_PCT}% off the peptides when an order has ${MM_MIN} or more (ancillaries don’t count); a customer with a price level gets whichever saves them more.</div>
  <button class="btn ghost block" data-act="close">Done</button>`}

/* The Google Apps Script Conan pastes into script.google.com (key and dashboard link are filled in when shown). */
const GS_TEMPLATE="// Nova Peptide Research · order emails\n// Sends Conan an email for each new online order from the calculator app,\n// and sends customers their \"order confirmed\" email from the Nova Dashboard.\n// It runs inside the Nova Gmail account, so every email comes from that address.\n// Set up from the Nova Dashboard: Sales › Online orders setup.\n\nconst KEY = '__KEY__';             // must match the Nova Dashboard (do not share)\nconst DASHBOARD = '__DASHBOARD__'; // link in the new-order email\n\nfunction doGet() {\n  return ContentService.createTextOutput('Nova order emails are running.');\n}\n\nfunction doPost(e) {\n  let out;\n  try {\n    const j = JSON.parse(e.postData.contents);\n    if (j.t === 'order') out = newOrder_(j.order);\n    else if (j.key !== KEY) out = { ok: false, error: 'The key does not match. Copy the script again from the Nova Dashboard.' };\n    else if (j.t === 'confirm') out = confirm_(j);\n    else if (j.t === 'test') out = test_();\n    else out = { ok: false, error: 'Unknown request' };\n  } catch (err) {\n    out = { ok: false, error: String((err && err.message) || err) };\n  }\n  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);\n}\n\nconst esc_ = s => String(s == null ? '' : s).replace(/[&<>\"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '\"': '&quot;', \"'\": '&#39;' }[c]));\nconst money_ = n => 'CA$' + (Math.round(Number(n || 0) * 100) / 100).toFixed(2);\nconst isEmail_ = s => typeof s === 'string' && s.length <= 120 && /^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$/.test(s);\nconst cut_ = (s, n) => String(s == null ? '' : s).slice(0, n);\nconst me_ = () => Session.getEffectiveUser().getEmail();\n\n// New order from the calculator app: email Conan only.\nfunction newOrder_(o) {\n  if (!o || typeof o !== 'object') throw new Error('No order');\n  const items = Array.isArray(o.items) ? o.items.slice(0, 40) : [];\n  if (!items.length) throw new Error('No items');\n  const cache = CacheService.getScriptCache(), n = Number(cache.get('orders') || 0);\n  if (n >= 30) throw new Error('Too many orders in the last hour');\n  cache.put('orders', String(n + 1), 3600);\n\n  const deal = o.deal === 'mm' ? 'Mix & match · 20% off peptides'\n    : o.deal === 'level' ? 'Customer pricing' + (Number(o.discountPct) ? ' · ' + Number(o.discountPct) + '% off' : '')\n    : '';\n  const rows = items.map(i => '<tr><td style=\"padding:6px 8px;border-bottom:1px solid #d9e4ec\">' + esc_(cut_(i.n, 60)) + ' ' + esc_(cut_(i.s, 30)) +\n    '</td><td style=\"padding:6px 8px;border-bottom:1px solid #d9e4ec;text-align:center\">' + Number(i.q || 0) +\n    '</td><td style=\"padding:6px 8px;border-bottom:1px solid #d9e4ec;text-align:right\">' + money_(i.u) +\n    '</td><td style=\"padding:6px 8px;border-bottom:1px solid #d9e4ec;text-align:right\">' + money_(Number(i.q || 0) * Number(i.u || 0)) + '</td></tr>').join('');\n  const name = cut_(o.name, 80), no = cut_(o.no, 20);\n  const html = '<div style=\"font-family:Arial,sans-serif;color:#12204a;max-width:620px\">' +\n    '<h2 style=\"margin:0 0 4px\">New online order ' + esc_(no) + '</h2>' +\n    '<p style=\"margin:0 0 14px;color:#5d6b86\">Pending in your Nova Dashboard until you confirm it.</p>' +\n    '<p style=\"margin:0 0 14px\"><b>' + esc_(name) + '</b><br>' + esc_(cut_(o.phone, 30)) + '<br>' + esc_(cut_(o.email, 120)) + '</p>' +\n    '<table style=\"border-collapse:collapse;width:100%;font-size:14px\"><tr style=\"background:#eef5f9\"><th style=\"padding:6px 8px;text-align:left\">Item</th><th style=\"padding:6px 8px\">Qty</th><th style=\"padding:6px 8px;text-align:right\">Price</th><th style=\"padding:6px 8px;text-align:right\">Total</th></tr>' + rows + '</table>' +\n    '<p style=\"text-align:right;margin:12px 0 0\">Subtotal ' + money_(o.subtotal) + '</p>' +\n    (Number(o.discount) ? '<p style=\"text-align:right;margin:4px 0 0\">Discount ' + Number(o.discountPct) + '% −' + money_(o.discount) + '</p>' : '') +\n    (deal ? '<p style=\"text-align:right;margin:4px 0 0;color:#1a8a5a\">' + esc_(deal) + '</p>' : '') +\n    '<p style=\"text-align:right;margin:6px 0 0;font-size:18px\"><b>Total ' + money_(o.total) + '</b></p>' +\n    (DASHBOARD ? '<p style=\"margin:18px 0 0\"><a href=\"' + esc_(DASHBOARD) + '#sales\">Open the Nova Dashboard to review and confirm it</a></p>' : '') +\n    '</div>';\n  const text = 'New online order ' + no + ' from ' + name + ' (' + cut_(o.phone, 30) + ', ' + cut_(o.email, 120) + ')\\n' +\n    items.map(i => Number(i.q || 0) + ' x ' + cut_(i.n, 60) + ' ' + cut_(i.s, 30) + ' @ ' + money_(i.u)).join('\\n') +\n    '\\nTotal ' + money_(o.total) + (deal ? ' (' + deal + ')' : '');\n  const opts = { htmlBody: html, name: 'Nova online orders' };\n  if (isEmail_(o.email)) opts.replyTo = o.email;\n  GmailApp.sendEmail(me_(), 'New online order ' + no + ' · ' + name + ' · ' + money_(o.total), text, opts);\n  return { ok: true };\n}\n\n// Order confirmed in the Nova Dashboard: email the customer, with the order confirmation attached.\nfunction confirm_(j) {\n  if (!isEmail_(j.to)) throw new Error('That email address doesn’t look right');\n  const opts = { htmlBody: cut_(j.html, 200000), name: 'Nova Peptide Research', replyTo: me_() };\n  if (j.img) opts.attachments = [Utilities.newBlob(Utilities.base64Decode(String(j.img)), 'image/jpeg', cut_(j.file || 'Nova-order.jpg', 80))];\n  GmailApp.sendEmail(j.to, cut_(j.subject, 200), cut_(j.text, 20000), opts);\n  return { ok: true };\n}\n\nfunction test_() {\n  GmailApp.sendEmail(me_(), 'Nova order emails are working', 'This test came from the Nova Dashboard. Online order emails are set up.', { name: 'Nova online orders' });\n  return { ok: true, to: me_() };\n}\n";

/* ---------- storage: your Firebase database (Firestore, via cloud.js) ----------
   Rules (Conan, 2026-10-29): opening the app never writes anything. Records are saved exactly as entered;
   a save writes only the records that changed. Nothing is migrated, topped up or "fixed" on load. */
const COLS=['products','purchases','sales','adjustments','loans','counts','moves','locations','customers','webOrders'];
/* The app is ready once the original four collections and photos are in. loans and counts (v4.5), moves and locations (v4.7) load alongside;
   a collection is only ever saved after it has loaded, so nothing can be overwritten by an empty list. */
const CORE=['products','purchases','sales','adjustments'];
let DB=null,DL=null;
const SYNC={products:new Map(),purchases:new Map(),sales:new Map(),adjustments:new Map(),loans:new Map(),counts:new Map(),moves:new Map(),locations:new Map(),customers:new Map(),webOrders:new Map(),photos:new Map(),fx:null,meta:null};
const LOADED=new Set();
const canon=v=>JSON.stringify(v,(k,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.keys(x).sort().reduce((o,kk)=>(o[kk]=x[kk],o),{}):x);
const clone=v=>JSON.parse(JSON.stringify(v));
const okId=id=>typeof id==='string'&&/^[A-Za-z0-9_\-.~:@+]{1,200}$/.test(id)&&id!=='.'&&id!=='..';
const ready=()=>CORE.every(c=>LOADED.has(c))&&LOADED.has('photos');
let writing=0,writeErr=false;
async function pool(jobs,onStep){let i=0,done=0;const N=Math.min(4,jobs.length);
  await Promise.all(Array.from({length:N},async()=>{while(i<jobs.length){const j=jobs[i++];let tries=0;
    for(;;){try{await j();break}catch(e){if((e?.code==='unavailable'||e?.code==='resource_exhausted'||e?.code==='resource-exhausted'||e?.code==='aborted')&&tries++<4){await new Promise(r=>setTimeout(r,400*tries+Math.random()*300));continue}throw e}}
    done++;onStep&&onStep(done,jobs.length)}}))}
/* Write only what differs from what's stored. Called after every action in the app — never on load. */
async function commit(){
  render();renderHeader();
  if(!DB){toast('Sign in to save changes');return false}
  if(!ready()){toast('Still loading your records — try again in a moment');return false}
  const jobs=[];
  for(const c of COLS){if(!LOADED.has(c))continue;const cur=new Map();
    for(const r of S[c]){if(!okId(r.id))r.id=uid();const j=canon(r);cur.set(r.id,j);if(SYNC[c].get(r.id)!==j){const body=clone(r);jobs.push(()=>DB.doc(c+'/'+r.id).set(body));SYNC[c].set(r.id,j)}}
    for(const id of [...SYNC[c].keys()])if(!cur.has(id)){jobs.push(()=>DB.doc(c+'/'+id).delete());SYNC[c].delete(id)}}
  const pc=new Map(Object.entries(S.photos));
  for(const [id,d] of pc)if(SYNC.photos.get(id)!==d&&okId(id)){jobs.push(()=>DB.doc('photos/'+id).set({data:d}));SYNC.photos.set(id,d)}
  for(const id of [...SYNC.photos.keys()])if(!pc.has(id)){jobs.push(()=>DB.doc('photos/'+id).delete());SYNC.photos.delete(id)}
  if(S.fx&&canon(S.fx)!==SYNC.fx){const b=clone(S.fx);jobs.push(()=>DB.doc('settings/fx').set(b));SYNC.fx=canon(S.fx)}
  const meta={cleared:!!S.cleared};if(canon(meta)!==SYNC.meta&&(S.cleared||SYNC.meta)){jobs.push(()=>DB.doc('settings/meta').set(meta));SYNC.meta=canon(meta)}
  if(!jobs.length)return true;
  writing++;const big=jobs.length>8;
  try{await pool(jobs,big?(d,n)=>showProgress(`Saving ${d} of ${n}…`):null);writeErr=false;if(big)showProgress('');publishShop();return true}
  catch(e){writeErr=true;showProgress('');toast(e?.code==='permission-denied'?'This account isn’t allowed to save — check your Firebase rules':(e?.code==='quota_exceeded'||e?.code==='resource-exhausted')?'Firebase daily limit reached — try again tomorrow':'Couldn’t save — check your connection. Your change will show again once it saves.');return false}
  finally{writing--;render()}
}
function showProgress(t){let el=$('#progress');if(!el){el=document.createElement('div');el.id='progress';el.className='toast';el.style.bottom='auto';el.style.top='calc(env(safe-area-inset-top,0px) + 70px)';document.body.appendChild(el)}el.textContent=t;el.hidden=!t}
function subscribe(){
  const onErr=c=>e=>{console.warn(c,e);if(e?.code==='permission-denied')S.dbErr='This Google account doesn’t have access to the Nova database yet.';else S.dbErr='Lost connection to your records. Reload the page.';render()};
  COLS.forEach(c=>DB.collection(c).onSnapshot(snap=>{
    S[c]=snap.docs.map(d=>{const o=clone(d.data());o.id=d.id;return o});
    SYNC[c]=new Map(S[c].map(r=>[r.id,canon(r)]));LOADED.add(c);render()},onErr(c)));
  DB.collection('photos').onSnapshot(snap=>{S.photos={};SYNC.photos=new Map();snap.docs.forEach(d=>{const v=d.data()?.data;if(typeof v==='string'){S.photos[d.id]=v;SYNC.photos.set(d.id,v)}});LOADED.add('photos');render()},onErr('photos'));
  DB.doc('settings/fx').onSnapshot(d=>{FX_STORED=d.exists?clone(d.data()):null;pickFx()},()=>{});
  // v5.7: online orders setup and what's published for the calculator (read only here; written only after a save)
  DB.doc('settings/shop').onSnapshot(d=>{const x=d.exists?clone(d.data()):{};SHOPCFG={links:x.links&&typeof x.links==='object'?x.links:{},mailUrl:String(x.mailUrl||''),mailKey:String(x.mailKey||'')};SHOPCFG_LOADED=true;if(S.tab==='sales')render()},()=>{});
  DB.doc('shop/stock').onSnapshot(d=>{const x=d.exists?d.data():null;PUB.stock=x?canon({v:x.v,st:x.st||{},mail:x.mail||''}):null;PUB.at=x?num(x.at):0},()=>{});
  DB.collection('shopLevels').onSnapshot(snap=>{PUB.levels=new Map(snap.docs.map(d=>[d.id,canon(d.data())]))},()=>{});
  DB.doc('settings/meta').onSnapshot(d=>{const m=d.exists?d.data():null;S.cleared=!!m?.cleared;SYNC.meta=m?canon({cleared:!!m.cleared}):null},()=>{});
}
/* v4.8: a new photo keeps the whole item (no square crop), the background is brightened to white, and the item is centred. */
function shrinkPhoto(file){return new Promise((res,rej)=>{const url=URL.createObjectURL(file);const im=new Image();
  im.onload=()=>{URL.revokeObjectURL(url);try{res(tidyPhoto(im))}catch(_){rej()}};
  im.onerror=()=>{URL.revokeObjectURL(url);rej()};im.src=url})}
function tidyPhoto(im){
  const S=480,M=Math.min(1,900/Math.max(im.width,im.height)),w=Math.max(1,Math.round(im.width*M)),h=Math.max(1,Math.round(im.height*M));
  const a=document.createElement('canvas');a.width=w;a.height=h;const g=a.getContext('2d',{willReadFrequently:true});g.drawImage(im,0,0,w,h);
  const d=g.getImageData(0,0,w,h),p=d.data,bw=Math.max(2,Math.round(w*.04));
  // background colour per row, from the left and right edges; dividing by it turns the backdrop white
  const L=[],R=[];for(let y=0;y<h;y++){const l=[0,0,0],r=[0,0,0];for(let x=0;x<bw;x++){const i=(y*w+x)*4,j=(y*w+w-1-x)*4;for(let c=0;c<3;c++){l[c]+=p[i+c];r[c]+=p[j+c]}}L.push(l.map(v=>v/bw));R.push(r.map(v=>v/bw))}
  const sm=A=>A.map((_,y)=>{const o=[0,0,0];let n=0;for(let k=Math.max(0,y-12);k<=Math.min(h-1,y+12);k++){for(let c=0;c<3;c++)o[c]+=A[k][c];n++}return o.map(v=>v/n)});
  const SL=sm(L),SR=sm(R);let x0=w,x1=-1,y0=h,y1=-1;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=(y*w+x)*4,t=x/(w-1);let diff=0;
    for(let c=0;c<3;c++){const b=Math.max(40,SL[y][c]*(1-t)+SR[y][c]*t),v=Math.min(255,p[i+c]*255/b);diff=Math.max(diff,255-v);p[i+c]=v}
    if(diff>38&&x>=bw&&x<w-bw){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y}}
  g.putImageData(d,0,0);
  if(x1<0){x0=0;y0=0;x1=w-1;y1=h-1}
  const pad=Math.round(Math.max(x1-x0,y1-y0)*.03);x0=Math.max(0,x0-pad);y0=Math.max(0,y0-pad);x1=Math.min(w-1,x1+pad);y1=Math.min(h-1,y1+pad);
  const cw=x1-x0+1,ch=y1-y0+1,k=Math.min(S*.9/cw,S*.9/ch);
  const c=document.createElement('canvas');c.width=c.height=S;const cg=c.getContext('2d');cg.fillStyle='#fff';cg.fillRect(0,0,S,S);cg.imageSmoothingQuality='high';
  cg.drawImage(a,x0,y0,cw,ch,(S-cw*k)/2,(S-ch*k)/2,cw*k,ch*k);return c.toDataURL('image/jpeg',0.86)}
let DOCF=null;
function showDoc(blob,name,kind){
  if(DOCF?.url)URL.revokeObjectURL(DOCF.url);DOCF={blob,name,url:URL.createObjectURL(blob)};
  const canShare=!!(navigator.canShare&&navigator.canShare({files:[new File([blob],name,{type:'image/jpeg'})]}));
  openSheet(kind==='order'?'Order confirmation':kind==='tri'?'Order summary':'Receipt',()=>{body().innerHTML=`<img src="${DOCF.url}" alt="${esc(name)}" style="width:100%;border-radius:12px;border:1px solid var(--line);margin-bottom:12px">
    ${canShare?`<button class="btn primary block" data-act="doc-share">Share (text, WhatsApp, email…)</button>`:''}
    <button class="btn ${canShare?'ghost':'primary'} block" data-act="doc-dl">Download JPEG</button>`});
}
async function shareDoc(b){if(!DOCF)return;b.disabled=true;
  try{await DL.share({filename:DOCF.name,data:DOCF.blob,type:'image/jpeg'})}catch(e){if(e?.code!=='declined')saveBlob(DOCF.blob,DOCF.name)}finally{b.disabled=false}}
window.novaSaveFailed=e=>{writeErr=true;render()};
async function saveBlob(blob,name){
  if(DL){try{await DL.save({filename:name,data:blob});toast('Saved '+name);return true}
    catch(e){if(e?.code==='declined')return false;if(e?.code!=='unavailable'&&e?.code!=='not_granted'){toast('Couldn’t save the file — try again');return false}}}
  showFile(blob,name);return false;
}
function showFile(blob,name){
  const url=URL.createObjectURL(blob);
  openSheet(name,()=>{body().innerHTML=/^image\//.test(blob.type)?`<div class="note">Press and hold the image to save or share it.</div><img src="${url}" alt="${esc(name)}" style="width:100%;border-radius:12px;border:1px solid var(--line)">`
    :`<div class="banner">Couldn’t download ${esc(name)} here. Try again from Chrome.</div>`});
}
function exportBackup(){
  try{localStorage.setItem(BK_KEY,today())}catch(_){}setTimeout(()=>{try{render()}catch(_){}},0);
  return saveBlob(new Blob([JSON.stringify({version:3,exportedAt:new Date().toISOString(),cleared:S.cleared,products:S.products,purchases:S.purchases,sales:S.sales,adjustments:S.adjustments,loans:S.loans,counts:S.counts,moves:S.moves,locations:S.locations,customers:S.customers,webOrders:S.webOrders,fx:S.fx,photos:S.photos},null,1)],{type:'application/json'}),'nova-dashboard-backup-'+today()+'.json');
}
let FX_STORED=null,FX_BUSY=false;
/* v5.9 (Conan, 2026-12-14): the rate is never fetched on its own. It is the saved rate (settings/fx); tapping ↻ fetches today's rate and saves it. */
function pickFx(){
  S.fx=FX_STORED||null;
  SYNC.fx=S.fx?canon(S.fx):null;renderHeader();
}
async function fetchFx(){
  const srcs=[['https://api.frankfurter.dev/v1/latest?base=USD&symbols=CAD',j=>[j.rates?.CAD,j.date],'Frankfurter (ECB)'],
    ['https://api.frankfurter.app/latest?from=USD&to=CAD',j=>[j.rates?.CAD,j.date],'Frankfurter (ECB)'],
    ['https://open.er-api.com/v6/latest/USD',j=>[j.rates?.CAD,new Date((j.time_last_update_unix||0)*1000).toISOString().slice(0,10)],'open.er-api.com']];
  for(const [u,f,src] of srcs){try{const r=await fetch(u,{cache:'no-store'});if(!r.ok)continue;const [rate,asOf]=f(await r.json());
    if(rate>0)return{rate:Math.round(rate*10000)/10000,asOf:asOf||today(),source:src,fetchedAt:Date.now()}}catch(_){}}
  return null;
}
async function refreshFx(){
  if(FX_BUSY)return;
  if(!DB)return toast('Sign in to save changes');
  if(!ready())return toast('Still loading your records — try again in a moment');
  FX_BUSY=true;const bs=[...document.querySelectorAll('[data-act="fx-refresh"]')];
  bs.forEach(b=>{b.classList.add('busy');b.disabled=true});
  let fx=null;try{fx=await fetchFx()}finally{FX_BUSY=false;document.querySelectorAll('[data-act="fx-refresh"]').forEach(b=>{b.classList.remove('busy');b.disabled=false})}
  if(!fx)return toast('Couldn’t get the rate. Check your connection, or set it yourself.');
  const was=S.fx?num(S.fx.rate):null;
  S.fx=fx;commit();
  toast(was===fx.rate?`Rate unchanged · 1 USD = ${fx.rate.toFixed(4)} CAD`:`Rate updated · 1 USD = ${fx.rate.toFixed(4)} CAD`);
  if($('#fx-rate'))openFx();
}
async function boot(){
  route();renderHeader();
  const c=await window.NovaCloudReady;
  DB=c.db;DL=c.downloads;
  subscribe();
}
boot();

