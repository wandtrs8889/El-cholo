import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { getFirestore, doc, getDocFromServer, runTransaction, onSnapshot } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
const app=initializeApp({apiKey:"AIzaSyCcmDTcLdQQoeKCrBWD4ni6YokT1oTi8mA",authDomain:"cholo-chatarrera.firebaseapp.com",projectId:"cholo-chatarrera",storageBucket:"cholo-chatarrera.firebasestorage.app",messagingSenderId:"781051738373",appId:"1:781051738373:web:bee41d2f37a196238a1f6c"});
const auth=getAuth(app), cloud=getFirestore(app), ref=doc(cloud,'negocios','el-cholo');
const admin='yL70OgCrJoRo1HwDJcAecvSduCo1';
let revision=0, ready=false, busy=false, unsubscribe=null;
const status=t=>document.querySelector('#sync').textContent=t;
const localKey='elcholo-offline-'+admin;
let base=null, pending=false, syncing=false, conflict=false, receiptOpen=false;
function persist(){localStorage.setItem(localKey,JSON.stringify({db,base,revision,pending}));}
function indicator(){status(conflict?'Conflicto: descarga respaldo y revisa los datos':pending?'Cambios pendientes de sincronizar':navigator.onLine?'Datos guardados · verificando nube':'Sin internet · copia local');}
async function cloudSave(){
 if(!ready||auth.currentUser?.uid!==admin)throw Error('Sesión no disponible');
 const old=pending;pending=true;try{persist()}catch(e){pending=old;throw Error('No se pudo guardar en el dispositivo');}indicator();setTimeout(sync,0);
}
async function sync(){
 if(!ready||syncing||!navigator.onLine||auth.currentUser?.uid!==admin)return;
 syncing=true;const sent=structuredClone(db), original=structuredClone(base), expected=revision, wasPending=pending;
 try{
 const result=await runTransaction(cloud,async tx=>{
 const snap=await tx.get(ref);if(!snap.exists())throw Error('Documento no disponible');const v=snap.data();
 if(!wasPending)return v;
 if(JSON.stringify(v.data)===JSON.stringify(sent))return v;
 if(v.revision!==expected){const e=Error('CONFLICT');throw e;}
 const next={data:sent,revision:expected+1};tx.set(ref,next);return next;
 });
 if(!ready||auth.currentUser?.uid!==admin)return;
 const changed=JSON.stringify(db)!==JSON.stringify(sent);
 if(changed&&!wasPending&&result.revision!==expected){conflict=true;indicator();return;}
 if(!changed)db=result.data;
 base=result.data;revision=result.revision;pending=changed;conflict=false;persist();status(pending?'Cambios pendientes de sincronizar':'Sincronizado');
 if(!changed&&result.revision!==expected&&!receiptOpen&&!document.querySelector('#main form:focus-within'))render();
 }catch(e){conflict=e.message==='CONFLICT';indicator();}finally{syncing=false;}
}

const $=s=>document.querySelector(s), esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let db;try{db=JSON.parse(localStorage.getItem('elcholo-v1'))||null}catch{} db=db||{materials:[],people:[],moves:[],expenses:[],payments:[],rate:1};
const save=cloudSave, id=()=>crypto.randomUUID?.()||Date.now()+'-'+Math.random(), money=n=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(n), date=()=>new Date().toLocaleString('es'), sum=(a,f)=>a.reduce((s,x)=>s+f(x),0), stock=m=>sum(db.moves.filter(x=>x.material===m),x=>x.net*(x.type==='Compra'?1:-1)), balance=x=>Math.max(0,x.total-x.paid-sum(db.payments.filter(p=>p.move===x.id),p=>p.amount));
const field=(name,label,type='text',extra='')=>`<label>${label}<input name="${name}" type="${type}" required ${extra}></label>`, select=(name,label,options)=>`<label>${label}<select name="${name}" required>${options.map(([v,t])=>`<option value="${esc(v)}">${esc(t)}</option>`).join('')}</select></label>`, num=(n,l,min=0)=>field(n,l,'number',`min="${min}" step="0.01"`), form=(body,button)=>`<form>${body}<button>${button}</button></form>`, list=(a,f)=>a.length?a.map(x=>`<article>${f(x)}</article>`).join(''):'<p>Sin registros.</p>';
const personName=x=>x.personName||db.people.find(p=>p.id===x.person)?.name||'Sin identificar';
const tabs=['Inicio','Compra','Venta','Materiales','Contactos','Gastos','Deudas','Historial','Ajustes'];let page='Inicio';$('#nav').innerHTML=tabs.map(t=>`<button data-tab="${t}">${t}</button>`).join('');$('#nav').onclick=e=>{if(ready&&!busy&&e.target.dataset.tab){page=e.target.dataset.tab;render()}};
function render(){receiptOpen=false;let html='', handler=null;const m=$('#main');if(page==='Inicio'){let buys=sum(db.moves.filter(x=>x.type==='Compra'),x=>x.total),sales=sum(db.moves.filter(x=>x.type==='Venta'),x=>x.total),expenses=sum(db.expenses,x=>x.amount);html=`<h2>Resumen</h2><div class="metrics">${[['Compras',money(buys)],['Ventas',money(sales)],['Gastos',money(expenses)],['Inventario (kg)',sum(db.materials,x=>stock(x.id)).toFixed(2)],['Por cobrar',money(sum(db.moves.filter(x=>x.type==='Venta'),balance))],['Por pagar',money(sum(db.moves.filter(x=>x.type==='Compra'),balance))]].map(([k,v])=>`<article><small>${k}</small><strong>${v}</strong></article>`).join('')}</div><p>Flujo neto registrado: ${money(sum(db.moves,x=>(x.type==='Venta'?1:-1)*(x.total-balance(x)))-expenses)}. No equivale a utilidad contable.</p>`}
if(page==='Materiales'){html='<h2>Materiales</h2>'+form(field('name','Nombre')+num('price','Precio de referencia USD/kg'),'Agregar')+list(db.materials,x=>`<b>${esc(x.name)}</b><p>${money(x.price)}/kg · ${stock(x.id).toFixed(2)} kg</p>`);handler=d=>{db.materials.push({id:id(),name:d.name,price:+d.price})}}
if(page==='Contactos'){html='<h2>Clientes y proveedores</h2>'+form(field('name','Nombre')+select('type','Tipo',[['Cliente','Cliente'],['Proveedor','Proveedor'],['Ambos','Ambos']])+field('phone','Teléfono','tel').replace(' required',''),'Guardar')+list(db.people,x=>`<b>${esc(x.name)}</b><p>${esc(x.type)} · ${esc(x.phone)}</p>`);handler=d=>db.people.push({...d,id:id()})}
if(['Compra','Venta'].includes(page)){html=`<h2>${page}</h2>`;if(!db.materials.length)html+='<p>Primero registra un material.</p>';else{html+=form(select('material','Material',db.materials.map(x=>[x.id,x.name]))+select('person','Contacto (opcional)',[['','Sin identificar / escribir nombre'],...db.people.map(x=>[x.id,x.name])]).replace(' required','')+field('personName','Nombre para el comprobante (opcional)').replace(' required','')+num('gross','Peso bruto kg',0.01)+num('tare','Tara kg')+select('currency','Moneda',[['USD','USD'],['VES','Bolívares']])+num('price','Precio por kg en moneda elegida')+select('paymentMode','Forma de pago',[['full','Pago completo (sin deuda)'],['partial','Pago parcial (con deuda)'],['credit','A crédito (sin pago inicial)']])+`<div id="partialPayment" hidden>${num('paid','Abono inicial en moneda elegida')}</div>`+'<p id="calc"></p>','Registrar');handler=d=>{let net=+d.gross-+d.tare,rate=d.currency==='VES'?db.rate:1,total=net*+d.price/rate,paid=d.paymentMode==='full'?total:d.paymentMode==='credit'?0:+d.paid/rate;if(net<=0||paid>total+0.000001)throw Error('Revisa peso y pago');if(page==='Venta'&&net>stock(d.material)+0.000001)throw Error('Inventario insuficiente');db.moves.push({id:id(),type:page,material:d.material,person:d.person,personName:d.personName.trim()||db.people.find(p=>p.id===d.person)?.name||'',materialName:db.materials.find(m=>m.id===d.material)?.name||'',net,gross:+d.gross,tare:+d.tare,total,paid,rate,currency:d.currency,price:+d.price,date:date()})}}}
if(page==='Gastos'){html='<h2>Gastos</h2>'+form(field('name','Concepto')+num('amount','Monto USD',0.01),'Registrar')+list(db.expenses,x=>`<b>${esc(x.name)}</b><p>${money(x.amount)} · ${esc(x.date)}</p>`);handler=d=>db.expenses.push({id:id(),name:d.name,amount:+d.amount,date:date()})}
if(page==='Deudas'){let a=db.moves.filter(x=>balance(x)>0.000001);html='<h2>Deudas y abonos</h2>'+list(a,x=>`<b>${x.type==='Compra'?'Por pagar':'Por cobrar'} · ${esc(personName(x))}</b><p>${money(balance(x))}</p>`);if(a.length){html+=form(select('move','Operación',a.map(x=>[x.id,`${x.type} ${personName(x)} ${money(balance(x))}`]))+num('amount','Abono USD',0.01),'Registrar abono');handler=d=>{if(+d.amount>balance(db.moves.find(x=>x.id===d.move)))throw Error('El abono supera la deuda');db.payments.push({move:d.move,amount:+d.amount,date:date()})}}}
if(page==='Historial'){html='<h2>Operaciones y comprobantes</h2>'+list([...db.moves].reverse(),x=>`<b>${esc(x.type)} · ${esc(x.date)}</b><p>${esc(personName(x))} · ${esc(db.materials.find(p=>p.id===x.material)?.name)}</p><p>Bruto ${x.gross} kg · Tara ${x.tare} kg · Neto ${x.net.toFixed(2)} kg</p><p>Total ${money(x.total)} · Pendiente ${money(balance(x))}</p><button data-receipt="${x.id}">Comprobante</button>`)}
if(page==='Ajustes'){html='<h2>Ajustes</h2><p>Tipo de cambio actual: '+db.rate+' VES/USD</p>'+form(num('rate','Bolívares por dólar',0.01),'Actualizar tasa')+'<section style="font-size:12px;opacity:.85"><small>Copias de seguridad</small><div><button style="font-size:12px;padding:5px 8px;width:auto" id="export">↓ Respaldo</button> <button style="font-size:12px;padding:5px 8px;width:auto" id="restore">↑ Restaurar</button><input hidden id="import" type="file" accept=".json,application/json"></div></section>';handler=d=>db.rate=+d.rate}
m.innerHTML=html;let f=m.querySelector('form');if(f&&handler){f.onsubmit=async e=>{e.preventDefault();if(busy||!ready)return;const previous=structuredClone(db);try{handler(Object.fromEntries(new FormData(f)));await save();if(['Compra','Venta'].includes(page)){showReceipt(db.moves.at(-1));}else render()}catch(err){db=previous;alert(err.message);render()}};if($('#calc')){const update=()=>{let partial=f.elements.paymentMode.value==='partial';$('#partialPayment').hidden=!partial;f.elements.paid.disabled=!partial;f.elements.paid.required=partial;let d=Object.fromEntries(new FormData(f));$('#calc').textContent=`Neto: ${(+d.gross-+d.tare).toFixed(2)} kg · Total: ${((+d.gross-+d.tare)*+d.price).toFixed(2)} ${d.currency}`};f.oninput=update;update()}}
if($('#export'))$('#export').onclick=()=>{let u=URL.createObjectURL(new Blob([JSON.stringify(db,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=u;a.download='el-cholo-respaldo.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)};
if($('#restore'))$('#restore').onclick=()=>$('#import').click();
if($('#import'))$('#import').onchange=async e=>{try{let d=JSON.parse(await e.target.files[0].text());if(!['materials','people','moves','expenses','payments'].every(k=>Array.isArray(d[k]))||!Number.isFinite(d.rate)||d.rate<=0)throw Error();if(confirm('¿Reemplazar todos los datos?')){if(busy||!ready)return;const previous=db;db=d;try{await save()}catch(e){db=previous;throw e}render()}}catch{alert('Respaldo inválido')}};
m.querySelectorAll('[data-receipt]').forEach(b=>b.onclick=()=>showReceipt(db.moves.find(x=>x.id===b.dataset.receipt)))}
function showReceipt(x){receiptOpen=true;
 const material=x.materialName||db.materials.find(m=>m.id===x.material)?.name||'Material';
 const currency=x.currency||'USD', fmt=n=>`${Number(n).toFixed(2)} ${currency}`, rate=x.rate||1;
 const lines=['EL CHOLO — Chatarrera','Comprobante interno de '+x.type,'N.º '+x.id,'Fecha: '+x.date,'Nombre: '+personName(x),'Material: '+material,'Peso bruto: '+x.gross+' kg','Tara: '+x.tare+' kg','Peso neto: '+x.net.toFixed(2)+' kg','Precio/kg: '+fmt(x.price),'Total: '+fmt(x.total*rate),'Pagado: '+fmt((x.total-balance(x))*rate),'Pendiente: '+fmt(balance(x)*rate)];
 if(currency==='VES')lines.push('Tasa original: '+rate+' VES/USD');
 const message=lines.join('\n');
 $('#main').innerHTML='<h2>Comprobante</h2><article>'+lines.map(l=>'<p>'+esc(l)+'</p>').join('')+'</article><button id="whatsapp">Compartir PDF por WhatsApp</button> <button id="pdf">Descargar PDF</button> <button id="print">Imprimir / PDF</button> <button id="back">Volver</button>';
 const file=receiptPDF(lines,x.id);
 const download=()=>{const u=URL.createObjectURL(file),a=document.createElement('a');a.href=u;a.download=file.name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),30000)};
 $('#pdf').onclick=download;
 $('#whatsapp').onclick=async()=>{try{if(navigator.canShare?.({files:[file]})){await navigator.share({files:[file],title:'Comprobante EL CHOLO'});return}}catch(e){if(e.name==='AbortError')return}download();alert('PDF preparado. Abre WhatsApp y adjunta el archivo desde Descargas. Si no se descargó, usa Chrome.');};
 $('#print').onclick=()=>window.print();$('#back').onclick=()=>{page='Historial';render()};
}

const login=$('#login'), shell=$('#workspace');
login.onsubmit=async e=>{e.preventDefault();const b=login.querySelector('button');b.disabled=true;try{await signInWithEmailAndPassword(auth,login.email.value,login.password.value);login.reset();}catch{status('No se pudo iniciar sesión. Revisa tus datos y conexión.');}finally{b.disabled=false;}};
$('#logout').onclick=async()=>{if(pending||syncing){alert('Espera a sincronizar los cambios antes de cerrar sesión.');return;}ready=false;localStorage.removeItem(localKey);await signOut(auth);};
onAuthStateChanged(auth,async user=>{
 ready=false;shell.hidden=true;login.hidden=false;
 if(!user){status('Inicia sesión');return;}
 if(user.uid!==admin){await signOut(auth);status('Cuenta no autorizada');return;}
 login.hidden=true;
 try{const saved=JSON.parse(localStorage.getItem(localKey)||'null');if(saved){({db,base,revision,pending}=saved);ready=true;shell.hidden=false;page='Inicio';render();indicator();sync();return;}
 status('Primera conexión: descargando datos…');const snap=await getDocFromServer(ref);if(!snap.exists())throw Error('Documento no disponible');if(auth.currentUser?.uid!==admin)return;db=snap.data().data;base=structuredClone(db);revision=snap.data().revision;pending=false;persist();ready=true;shell.hidden=false;page='Inicio';render();status('Sincronizado');
 }catch(e){status('Se requiere internet para la primera conexión');login.hidden=false;}
});
window.addEventListener('online',sync);window.addEventListener('offline',indicator);setInterval(sync,15000);
if('serviceWorker' in navigator&&location.protocol==='https:')navigator.serviceWorker.register('sw.js').catch(console.warn);

function receiptPDF(lines,ref){
 const encode=t=>Array.from(String(t),c=>{const n=c.charCodeAt(0);return (n<=255?n:c==='—'?151:c==='–'?150:63).toString(16).padStart(2,'0')}).join('');
 const wrap=t=>{let a=[],v='';for(const w of String(t).split(/\s+/)){for(let i=0;i<w.length;i+=65){const q=w.slice(i,i+65);if(v.length+q.length+1>65){a.push(v);v=''}v+=(v?' ':'')+q}}if(v)a.push(v);return a};
 const rows=lines.slice(2).flatMap(wrap);let pages=[];for(let i=0;i<rows.length;i+=30)pages.push(rows.slice(i,i+30));
 const objs=['<< /Type /Catalog /Pages 2 0 R >>','', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'];let kids=[];
 pages.forEach((r,i)=>{let page=objs.length+1,stream=page+1;kids.push(page+' 0 R');let c='0.06 0.22 0.16 rg 0 680 420 100 re f\n';const text=(t,x,y,size,bold=false,color='0.1 0.16 0.13')=>{c+=`${color} rg BT /F${bold?2:1} ${size} Tf 1 0 0 1 ${x} ${y} Tm <${encode(t)}> Tj ET\n`};text('EL CHOLO',28,742,25,true,'1 1 1');text(lines[1],28,710,14,false,'1 1 1');let y=650;r.forEach(t=>{text(t,28,y,10,/^(Total|Pagado|Pendiente):/.test(t));y-=19});text('Comprobante interno - '+(i+1)+'/'+pages.length,28,25,9);objs.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 420 780] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${stream} 0 R >>`,`<< /Length ${c.length} >>\nstream\n${c}endstream`)});
 objs[1]=`<< /Type /Pages /Kids [${kids.join(' ')}] /Count ${kids.length} >>`;let pdf='%PDF-1.4\n',offsets=[0];objs.forEach((o,i)=>{offsets.push(pdf.length);pdf+=`${i+1} 0 obj\n${o}\nendobj\n`});let start=pdf.length;pdf+=`xref\n0 ${offsets.length}\n0000000000 65535 f \n`+offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF`;return new File([pdf],'El-Cholo-'+String(ref).replace(/[^a-zA-Z0-9-]/g,'').slice(0,40)+'.pdf',{type:'application/pdf'});
}
