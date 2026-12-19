'use strict';
/* =====================================================================
   Don Sorbete ERP — todo se guarda en esta tablet (localStorage)
   ===================================================================== */

/* ---------- Utilidades ---------- */
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const CLAVE = 'donsorbete-pos-v1';           // misma clave que la v1: conserva los datos
const fmt = c => (c < 0 ? '-$' : '$') + (Math.abs(c)/100).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
const aCent = v => { const n = parseFloat(String(v).replace(/[^0-9.\-]/g,'')); return isNaN(n) ? 0 : Math.round(n*100); };
const dec = c => (c/100).toFixed(2);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2,7);
const diaKey = d => { const x = new Date(d); return x.getFullYear()+'-'+String(x.getMonth()+1).padStart(2,'0')+'-'+String(x.getDate()).padStart(2,'0'); };
const hoyKey = () => diaKey(new Date());
const hora = d => new Date(d).toLocaleTimeString('es-SV',{hour:'2-digit',minute:'2-digit'});
const fechaCorta = d => new Date(d).toLocaleDateString('es-SV',{day:'2-digit',month:'2-digit',year:'numeric'});
const fechaLarga = d => new Date(d).toLocaleString('es-SV',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'});
const pad = n => String(n).padStart(5,'0');
const ent = v => Math.floor(Number(v) || 0);
const METODOS = {efectivo:'Efectivo', tarjeta:'Tarjeta', transferencia:'Transferencia'};
const pct = (a,b) => b ? Math.round(a/b*100) : 0;

function toast(msg){ const t=$('#toast'); t.textContent=msg; t.classList.add('ver'); clearTimeout(toast.t); toast.t=setTimeout(()=>t.classList.remove('ver'),2600); }

/* Diálogo propio (reemplaza confirm/prompt del navegador) */
function dialogo({titulo='', mensaje='', ok='Aceptar', cancelar='Cancelar', peligro=false, campo=null}){
  return new Promise(res=>{
    const d=$('#dialogo');
    d.innerHTML = `<h3>${esc(titulo)}</h3>${mensaje?`<p>${mensaje}</p>`:''}
      ${campo?`<div class="campo"><input id="dlgCampo" type="${campo.tipo||'text'}" inputmode="${campo.modo||'text'}" placeholder="${esc(campo.placeholder||'')}" value="${esc(campo.valor||'')}"></div>`:''}
      <div class="botones">${cancelar?`<button class="btn sec" id="dlgNo">${esc(cancelar)}</button>`:''}<button class="btn ${peligro?'rojo':'pri'}" id="dlgSi">${esc(ok)}</button></div>`;
    $('#dialogoFondo').classList.add('abierto');
    const fin = v => { $('#dialogoFondo').classList.remove('abierto'); res(v); };
    if(campo) enfocar('#dlgCampo');
    $('#dlgSi').onclick = ()=>fin(campo ? $('#dlgCampo').value : true);
    if($('#dlgNo')) $('#dlgNo').onclick = ()=>fin(campo ? null : false);
  });
}
const enfocar = sel => setTimeout(()=>{ const e=$(sel); if(e) e.focus(); },60);
const confirmar = (titulo, mensaje, ok='Sí', peligro=false) => dialogo({titulo, mensaje, ok, cancelar:'No', peligro});

/* ---------- Datos ---------- */
const EJEMPLO = [
  ['Helados Río Soto','Galón de helado Río Soto'], ['Helados Río Soto','Paletas Río Soto (caja)'],
  ['Sorbetes','Sorbete 0.25'], ['Sorbetes','Sorbete 0.50'],
  ['24 Siete','Caja de sorbete 24 Siete'], ['24 Siete','Nieve 24 Siete'],
  ['Desechables','Vasos de durapax (paquete)'], ['Desechables','Cucharas (paquete)'],
];
const CONFIG_BASE = {negocio:'Don Sorbete', telefono:'', direccion:'El Salvador', pie:'¡Gracias por su compra!', ancho:58, sinStock:false,
  siguiente:1, siguienteCompra:1, ultimoRespaldo:null, cajaAbierta:null,
  nit:'', nrc:'', giro:'Venta al por mayor de helados y sorbetes', razonSocial:'',
  catGastos:['Luz','Agua','Internet / teléfono','Gasolina','Sueldos','Alquiler','Mantenimiento','Bolsas y empaque','Otros']};
function estadoInicial(){
  return {version:2, ejemplo:true,
    productos: EJEMPLO.map(([categoria,nombre])=>({id:uid(),nombre,categoria,precio:0,costo:0,stock:0,minimo:5})),
    ventas:[], movimientos:[], proveedores:[
      {id:uid(),nombre:'Helados Río Soto',telefono:'',contacto:'',nota:''},
      {id:uid(),nombre:'24 Siete',telefono:'',contacto:'',nota:''}],
    compras:[], gastos:[], cajas:[], config:{...CONFIG_BASE}};
}
function migrar(d){
  const base = estadoInicial();
  d.config = Object.assign({...CONFIG_BASE}, d.config||{});
  ['ventas','movimientos','compras','gastos','cajas'].forEach(k=>{ if(!Array.isArray(d[k])) d[k]=[]; });
  if(!Array.isArray(d.proveedores)) d.proveedores = base.proveedores;
  (d.productos||[]).forEach(p=>{ if(p.costo==null) p.costo=0; if(p.minimo==null) p.minimo=5; });
  d.version = 2;
  return d;
}
let D;
try { const raw = localStorage.getItem(CLAVE); D = raw ? migrar(JSON.parse(raw)) : estadoInicial(); } catch(e){ D = estadoInicial(); }
function guardar(){
  try { localStorage.setItem(CLAVE, JSON.stringify(D)); }
  catch(e){ dialogo({titulo:'No se pudo guardar', mensaje:'Descarga una copia de seguridad ahora desde Ajustes.', cancelar:null}); }
}
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(()=>{});

const prod = id => D.productos.find(p=>p.id===id);
const prov = id => D.proveedores.find(p=>p.id===id);
const categorias = () => [...new Set(D.productos.map(p=>p.categoria).filter(Boolean))].sort();
const estadoStock = p => p.stock<=0 ? 'agotado' : (p.stock<=p.minimo ? 'bajo' : 'ok');
const cajaActual = () => D.cajas.find(c=>c.id===D.config.cajaAbierta) || null;
const enRango = (fecha, r) => { const k = diaKey(fecha); return k>=r.desde && k<=r.hasta; };

/* ---------- Cálculos ---------- */
const costoVenta = v => v.items.reduce((s,it)=>s+(it.costo||0)*it.cant,0);
function resumen(r){
  const ventas = D.ventas.filter(v=>!v.anulada && enRango(v.fecha,r));
  const gastos = D.gastos.filter(g=>!g.anulado && enRango(g.fecha,r));
  const compras = D.compras.filter(c=>!c.anulada && enRango(c.fecha,r));
  const total = ventas.reduce((s,v)=>s+v.total,0);
  const costo = ventas.reduce((s,v)=>s+costoVenta(v),0);
  const tGastos = gastos.reduce((s,g)=>s+g.monto,0);
  const porMetodo = m => ventas.filter(v=>v.metodo===m).reduce((s,v)=>s+v.total,0);
  return {ventas, gastos, compras, total, costo, bruta: total-costo, tGastos, neta: total-costo-tGastos,
    tCompras: compras.reduce((s,c)=>s+c.total,0), efectivo:porMetodo('efectivo'), tarjeta:porMetodo('tarjeta'), transferencia:porMetodo('transferencia')};
}
function calcCaja(c){
  const ventasEf = D.ventas.filter(v=>!v.anulada && v.cajaId===c.id && v.metodo==='efectivo').reduce((s,v)=>s+v.total,0);
  const ventasOtras = D.ventas.filter(v=>!v.anulada && v.cajaId===c.id && v.metodo!=='efectivo').reduce((s,v)=>s+v.total,0);
  const compras = D.compras.filter(x=>!x.anulada && x.cajaId===c.id && x.pago==='caja').reduce((s,x)=>s+x.total,0);
  const gastos = D.gastos.filter(x=>!x.anulado && x.cajaId===c.id && x.pago==='caja').reduce((s,x)=>s+x.monto,0);
  const entradas = c.movs.filter(m=>m.tipo==='entrada').reduce((s,m)=>s+m.monto,0);
  const salidas = c.movs.filter(m=>m.tipo==='salida').reduce((s,m)=>s+m.monto,0);
  const esperado = c.fondo + ventasEf - compras - gastos + entradas - salidas;
  const nVentas = D.ventas.filter(v=>!v.anulada && v.cajaId===c.id).length;
  return {ventasEf, ventasOtras, compras, gastos, entradas, salidas, esperado, nVentas};
}

/* ---------- Selector de fechas reutilizable ---------- */
const rangos = {};
function calcRango(tipo){
  const hoy=new Date(); let d=new Date(hoy), h=new Date(hoy);
  if(tipo==='ayer'){ d.setDate(d.getDate()-1); h=new Date(d); }
  if(tipo==='semana') d.setDate(d.getDate()-6);
  if(tipo==='mes') d=new Date(hoy.getFullYear(),hoy.getMonth(),1);
  if(tipo==='mesant'){ d=new Date(hoy.getFullYear(),hoy.getMonth()-1,1); h=new Date(hoy.getFullYear(),hoy.getMonth(),0); }
  return {tipo, desde:diaKey(d), hasta:diaKey(h)};
}
function rangoHTML(id, def='hoy'){
  if(!rangos[id]) rangos[id]=calcRango(def);
  const r=rangos[id], op=[['hoy','Hoy'],['ayer','Ayer'],['semana','7 días'],['mes','Este mes'],['mesant','Mes pasado']];
  return `<div class="rango" data-rango-id="${id}">${op.map(([k,l])=>`<button class="chip ${r.tipo===k?'activo':''}" data-r="${k}">${l}</button>`).join('')}
    <input type="date" data-d="desde" value="${r.desde}"> <b>a</b> <input type="date" data-d="hasta" value="${r.hasta}"></div>`;
}
function ligarRango(id, cb){
  const el=$(`[data-rango-id="${id}"]`); if(!el) return;
  el.querySelectorAll('[data-r]').forEach(b=>b.onclick=()=>{ rangos[id]=calcRango(b.dataset.r); cb(); });
  el.querySelectorAll('[data-d]').forEach(i=>i.onchange=()=>{ rangos[id][i.dataset.d]=i.value; rangos[id].tipo='manual'; cb(); });
}

/* ---------- Navegación ---------- */
let vistaActual='inicio';
$$('.rail button[data-vista]').forEach(b=>b.onclick=()=>irA(b.dataset.vista));
const PINTAR = {inicio:pintarInicio, vender:pintarCatalogo, inventario:pintarInventario, compras:pintarCompras, gastos:pintarGastos, caja:pintarCaja, reportes:pintarReportes, ajustes:pintarAjustes};
function irA(v){
  vistaActual=v;
  $$('.rail button').forEach(b=>b.classList.toggle('activo',b.dataset.vista===v));
  $$('.vista').forEach(s=>s.classList.toggle('activa',s.id==='v-'+v));
  PINTAR[v](); pintarAlertas();
}
const refrescar = () => { PINTAR[vistaActual](); pintarAlertas(); };
function pintarAlertas(){
  const n = D.productos.filter(p=>estadoStock(p)!=='ok').length;
  const a=$('#alertaStock'); a.hidden=!n; a.textContent=n;
  const c=cajaActual(); $('#alertaCaja').hidden = !(c && diaKey(c.apertura)!==hoyKey());
}
const ICO = {
  venta:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.7 13.4a2 2 0 0 0 2 1.6h9.7a2 2 0 0 0 2-1.6L23 6H6"/></svg>',
  compra:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 4h13v12H1zM14 8h4l4 4v4h-8z"/><circle cx="5.5" cy="18.5" r="2"/><circle cx="18.5" cy="18.5" r="2"/></svg>',
  gasto:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 2h14v20l-3-2-2 2-2-2-2 2-2-2-3 2z"/><path d="M9 7h6M9 11h6M9 15h3"/></svg>',
  caja:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="6" width="20" height="14" rx="2"/><path d="M16 13h2M2 10h20M6 3h12"/></svg>',
};

/* =====================================================================
   INICIO
   ===================================================================== */
function pintarInicio(){
  const h=new Date().getHours(), saludo = h<12?'Buenos días':(h<19?'Buenas tardes':'Buenas noches');
  const r = resumen(calcRango('hoy')), rm = resumen(calcRango('mes'));
  const c = cajaActual(), cc = c && calcCaja(c);
  const bajos = D.productos.filter(p=>estadoStock(p)!=='ok').sort((a,b)=>a.stock-b.stock).slice(0,6);
  const ultimas = D.ventas.filter(v=>!v.anulada).slice(-6).reverse();
  $('#p-inicio').innerHTML = `
    <div class="pagina-cab"><div style="flex:1"><div class="saludo">${saludo} 👋</div><div class="subtitulo">${new Date().toLocaleDateString('es-SV',{weekday:'long',day:'numeric',month:'long'})}</div></div>
      <img src="${LOGO}" alt="Don Sorbete" style="height:64px"></div>
    ${D.ejemplo?`<div class="aviso">✏️ Empieza en <b>&nbsp;Inventario&nbsp;</b>: pon tus productos, precios de venta y costos. Luego registra tu primera <b>&nbsp;Compra&nbsp;</b> para cargar existencias.</div>`:''}
    ${c && diaKey(c.apertura)!==hoyKey()?`<div class="aviso alerta">⚠️ La caja sigue abierta desde el ${fechaCorta(c.apertura)}. Haz el corte en <b>&nbsp;Caja</b>.</div>`:''}
    <div class="acciones-rapidas">
      <button class="accion" data-ir="vender"><i class="i-rosa">${ICO.venta}</i><span>Nueva venta<small>Abrir punto de venta</small></span></button>
      <button class="accion" id="accCompra"><i class="i-naranja">${ICO.compra}</i><span>Registrar compra<small>Mercadería de proveedores</small></span></button>
      <button class="accion" id="accGasto"><i class="i-cafe">${ICO.gasto}</i><span>Registrar gasto<small>Luz, gasolina, sueldos…</small></span></button>
    </div>
    <div class="kpis">
      <div class="kpi dest"><div class="l">Ventas de hoy</div><div class="v">${fmt(r.total)}</div><div class="s">${r.ventas.length} ventas</div></div>
      <div class="kpi ${r.neta>=0?'verde':'rojo'}"><div class="l">Ganancia de hoy</div><div class="v">${fmt(r.neta)}</div><div class="s">después de costos y gastos</div></div>
      <div class="kpi"><div class="l">Ventas del mes</div><div class="v">${fmt(rm.total)}</div><div class="s">ganancia ${fmt(rm.neta)}</div></div>
      <div class="kpi"><div class="l">Caja</div><div class="v" style="font-size:24px">${c?fmt(cc.esperado):'Cerrada'}</div><div class="s">${c?'efectivo esperado':'<a href="#" data-ir="caja" style="color:var(--rosa)">Abrir caja</a>'}</div></div>
    </div>
    <div class="dos-col">
      <div class="tarjeta"><h3 style="margin-bottom:6px">Por agotarse</h3><div class="lista-simple">
        ${bajos.length?bajos.map(p=>`<div class="f"><span>${esc(p.nombre)}</span><span class="badge ${estadoStock(p)}">${p.stock}</span></div>`).join(''):'<div class="vacio">Todo con existencia 🎉</div>'}
      </div></div>
      <div class="tarjeta"><h3 style="margin-bottom:6px">Últimas ventas</h3><div class="lista-simple">
        ${ultimas.length?ultimas.map(v=>`<div class="f"><span>#${pad(v.num)} <small>· ${diaKey(v.fecha)===hoyKey()?hora(v.fecha):fechaCorta(v.fecha)} · ${METODOS[v.metodo]}</small></span><b>${fmt(v.total)}</b></div>`).join(''):'<div class="vacio">Aún no hay ventas.</div>'}
      </div></div>
    </div>`;
  $$('#p-inicio [data-ir]').forEach(b=>b.onclick=e=>{ e.preventDefault(); irA(b.dataset.ir); });
  $('#accCompra').onclick=()=>nuevaCompra();
  $('#accGasto').onclick=()=>nuevoGasto();
}

/* =====================================================================
   VENDER
   ===================================================================== */
let carrito=[], catSel='Todas';
$('#buscar').oninput = pintarGrid;
function pintarCatalogo(){
  const cats=['Todas',...categorias()];
  if(!cats.includes(catSel)) catSel='Todas';
  $('#chips').innerHTML = cats.map(c=>`<button class="chip ${c===catSel?'activo':''}" data-c="${esc(c)}">${esc(c)}</button>`).join('');
  $$('#chips .chip').forEach(b=>b.onclick=()=>{ catSel=b.dataset.c; pintarCatalogo(); });
  pintarGrid(); pintarCarrito();
}
function pintarGrid(){
  const q=$('#buscar').value.trim().toLowerCase();
  const lista=D.productos.filter(p=>(catSel==='Todas'||p.categoria===catSel) && (!q||(p.nombre+' '+p.categoria).toLowerCase().includes(q)))
    .sort((a,b)=>a.categoria.localeCompare(b.categoria)||a.nombre.localeCompare(b.nombre));
  if(!lista.length){ $('#grid').innerHTML=`<div class="vacio">${D.productos.length?'No hay productos que coincidan.':'Aún no tienes productos. Agrégalos en Inventario.'}</div>`; return; }
  $('#grid').innerHTML = lista.map(p=>{ const st=estadoStock(p), enc=carrito.find(i=>i.id===p.id);
    return `<button class="prod ${st==='agotado'?'agotado':''}" data-id="${p.id}">${enc?`<span class="encarrito">${enc.cant}</span>`:''}
      <span class="cat">${esc(p.categoria)}</span><span class="nom">${esc(p.nombre)}</span>
      <span class="pie"><span class="precio">${fmt(p.precio)}</span><span class="stock ${st==='ok'?'':st}">${st==='agotado'?'Agotado':p.stock+' disp.'}</span></span></button>`; }).join('');
  $$('#grid .prod').forEach(b=>b.onclick=()=>agregar(b.dataset.id,1));
}
function agregar(id,n){
  const p=prod(id); if(!p) return;
  let it=carrito.find(i=>i.id===id); const nueva=(it?it.cant:0)+n;
  if(n>0 && !D.config.sinStock && nueva>p.stock){ toast(p.stock<=0?`"${p.nombre}" está agotado`:`Solo hay ${p.stock} de "${p.nombre}"`); return; }
  if(!it){ it={id,cant:0}; carrito.push(it); }
  it.cant=nueva; if(it.cant<=0) carrito=carrito.filter(i=>i!==it);
  pintarGrid(); pintarCarrito();
}
function fijarCant(id,v){
  const p=prod(id); let n=Math.max(0,ent(v));
  if(!D.config.sinStock && n>p.stock){ n=Math.max(0,p.stock); toast(`Solo hay ${p.stock} de "${p.nombre}"`); }
  const it=carrito.find(i=>i.id===id); it.cant=n; if(!n) carrito=carrito.filter(i=>i!==it);
  pintarGrid(); pintarCarrito();
}
const totalCarrito = () => carrito.reduce((s,i)=>s+prod(i.id).precio*i.cant,0);
function pintarCarrito(){
  carrito=carrito.filter(i=>prod(i.id));
  $('#items').innerHTML = !carrito.length ? `<div class="vacio"><img src="${ICONO}" alt="">Toca un producto para agregarlo a la venta.</div>`
    : carrito.map(i=>{ const p=prod(i.id); return `<div class="item">
      <div><div class="n">${esc(p.nombre)}</div><div class="pu">${fmt(p.precio)} c/u</div></div><div class="sub">${fmt(p.precio*i.cant)}</div>
      <div class="cant"><button data-a="menos" data-id="${p.id}">−</button><input class="num" type="number" inputmode="numeric" min="0" value="${i.cant}" data-id="${p.id}"><button data-a="mas" data-id="${p.id}">+</button><button class="quitar" data-a="quitar" data-id="${p.id}">Quitar</button></div></div>`; }).join('');
  $$('#items button[data-a]').forEach(b=>b.onclick=()=>{ const id=b.dataset.id; b.dataset.a==='mas'?agregar(id,1):b.dataset.a==='menos'?agregar(id,-1):fijarCant(id,0); });
  $$('#items input.num').forEach(inp=>{ inp.onchange=()=>fijarCant(inp.dataset.id,inp.value); inp.onfocus=()=>inp.select(); });
  const n=carrito.reduce((s,i)=>s+i.cant,0);
  $('#nArticulos').textContent=n+(n===1?' artículo':' artículos');
  $('#total').textContent=fmt(totalCarrito());
  $('#cobrar').disabled=!carrito.length;
  $('#miniCaja').innerHTML = cajaActual() ? '' : `<div class="mini-caja">⚠️ Caja cerrada: el efectivo no entrará al corte. <button id="abrirDesdeVenta">Abrir caja</button></div>`;
  if($('#abrirDesdeVenta')) $('#abrirDesdeVenta').onclick=()=>abrirCaja();
}
$('#vaciar').onclick = async ()=>{ if(carrito.length && await confirmar('¿Vaciar la venta?','Se quitarán todos los productos de la venta actual.')){ carrito=[]; pintarGrid(); pintarCarrito(); } };

$('#cobrar').onclick = abrirCobro;
function abrirCobro(){
  const total=totalCarrito(); let metodo='efectivo';
  abrirModal(`
    <div class="modal-cab"><h2>Cobrar</h2><button class="cerrar" data-cerrar>×</button></div>
    <div class="modal-cuerpo">
      <div class="cobro-total"><small>TOTAL A PAGAR</small><div>${fmt(total)}</div></div>
      <div class="metodos">
        <button class="metodo activo" data-m="efectivo"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/></svg>Efectivo</button>
        <button class="metodo" data-m="tarjeta"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20M6 15h4"/></svg>Tarjeta</button>
        <button class="metodo" data-m="transferencia"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3l4 4-4 4M21 7H7M7 21l-4-4 4-4M3 17h14"/></svg>Transferencia</button>
      </div>
      <div id="zonaEfectivo">
        <div class="campo"><label>Recibido</label><input id="recibido" type="text" inputmode="decimal" placeholder="0.00"></div>
        <div class="rapidos" id="rapidos"></div>
        <div class="cambio" id="cambio"><span>Cambio</span><b>$0.00</b></div>
      </div>
      <div class="fila">
        <div class="campo"><label>Cliente (opcional)</label><input id="cliente" placeholder="Nombre o negocio"></div>
        <div class="campo"><label>WhatsApp (opcional)</label><input id="telCliente" inputmode="tel" placeholder="7000 0000"></div>
      </div>
      <details><summary style="font-weight:800;cursor:pointer;margin-bottom:10px">Datos fiscales del cliente (para factura)</summary>
        <div class="fila"><div class="campo"><label>NIT / DUI</label><input id="nitCliente" inputmode="numeric"></div><div class="campo"><label>NRC</label><input id="nrcCliente" inputmode="numeric"></div></div>
      </details>
    </div>
    <div class="modal-pie"><button class="btn sec" data-cerrar>Cancelar</button><button class="btn pri" id="confirmar">Confirmar venta</button></div>`);
  const sug=[...new Set([total,...[1,5,10,20,50,100].map(b=>Math.ceil(total/(b*100))*b*100)])].filter(v=>v>=total).slice(0,5);
  $('#rapidos').innerHTML=sug.map((v,i)=>`<button data-v="${v}">${i===0?'Exacto':fmt(v)}</button>`).join('');
  const calc=()=>{ const r=aCent($('#recibido').value), c=$('#cambio');
    if(!$('#recibido').value){ c.className='cambio'; c.innerHTML='<span>Cambio</span><b>$0.00</b>'; return; }
    if(r<total){ c.className='cambio falta'; c.innerHTML=`<span>Falta</span><b>${fmt(total-r)}</b>`; } else { c.className='cambio'; c.innerHTML=`<span>Cambio</span><b>${fmt(r-total)}</b>`; } };
  $$('#rapidos button').forEach(b=>b.onclick=()=>{ $('#recibido').value=dec(+b.dataset.v); calc(); });
  $('#recibido').oninput=calc;
  $$('.metodo').forEach(b=>b.onclick=()=>{ metodo=b.dataset.m; $$('.metodo').forEach(x=>x.classList.toggle('activo',x===b)); $('#zonaEfectivo').style.display=metodo==='efectivo'?'':'none'; });
  $('#confirmar').onclick=()=>{
    let recibido=total;
    if(metodo==='efectivo'){ recibido=$('#recibido').value?aCent($('#recibido').value):total; if(recibido<total){ toast('El monto recibido es menor que el total'); return; } }
    registrarVenta({metodo, recibido, cliente:$('#cliente').value.trim(), telefono:$('#telCliente').value.trim(), nit:$('#nitCliente').value.trim(), nrc:$('#nrcCliente').value.trim()});
  };
}
function registrarVenta(d){
  const total=totalCarrito();
  const venta={id:uid(), num:D.config.siguiente++, fecha:new Date().toISOString(),
    items:carrito.map(i=>{ const p=prod(i.id); return {id:p.id,nombre:p.nombre,precio:p.precio,costo:p.costo||0,cant:i.cant}; }),
    total, metodo:d.metodo, recibido:d.recibido, cambio:d.recibido-total, cliente:d.cliente, telefono:d.telefono, nit:d.nit, nrc:d.nrc,
    cajaId:D.config.cajaAbierta||null, anulada:false};
  venta.items.forEach(it=>{ prod(it.id).stock-=it.cant; });
  D.ventas.push(venta); guardar();
  carrito=[]; pintarCatalogo(); pintarAlertas();
  mostrarTicket(venta,true);
}
async function anularVenta(v){
  if(!await confirmar(`¿Anular ticket #${pad(v.num)}?`,`Venta de ${fmt(v.total)}. Los productos regresan al inventario.`,'Anular',true)) return false;
  v.anulada=true; v.items.forEach(it=>{ const p=prod(it.id); if(p) p.stock+=it.cant; });
  guardar(); toast('Venta anulada'); return true;
}

/* =====================================================================
   DOCUMENTOS IMPRIMIBLES (ticket y corte de caja)
   ===================================================================== */
let logoNegro=null;
(function(){ const img=new Image(); img.onload=()=>{ const c=document.createElement('canvas'); c.width=img.width; c.height=img.height; const x=c.getContext('2d'); x.drawImage(img,0,0); x.globalCompositeOperation='source-in'; x.fillStyle='#000'; x.fillRect(0,0,c.width,c.height); logoNegro=c; }; img.src=LOGO; })();

/* bloques: ['logo'] ['c',txt,tam,negrita] ['l',txt,tam,negrita] ['par',izq,der,tam,negrita] ['lin'] ['esp',px] */
function dibujarDoc(bloques){
  const W=D.config.ancho==80?576:384, M=14, cw=W-2*M, F='"Nunito", Arial, sans-serif';
  const c=document.createElement('canvas'), x=c.getContext('2d'), ops=[]; let y=10;
  const font=(s,b)=>`${b?800:600} ${s}px ${F}`;
  const wrap=(t,f,max)=>{ x.font=f; const out=[]; let line=''; String(t).split(' ').forEach(w=>{ const tt=line?line+' '+w:w; if(x.measureText(tt).width>max&&line){ out.push(line); line=w; } else line=tt; }); if(line) out.push(line); return out; };
  bloques.forEach(b=>{
    const [t]=b;
    if(t==='logo'){ if(logoNegro){ const lw=Math.min(cw*.62,260), lh=lw*logoNegro.height/logoNegro.width; ops.push({t,w:lw,h:lh,y}); y+=lh+10; } else { ops.push({t:'txt',l:D.config.negocio,f:font(30,true),al:'center',y:y+30}); y+=40; } }
    else if(t==='c'||t==='l'){ const [,txt,s=18,bo]=b; wrap(txt,font(s,bo),cw).forEach(l=>{ ops.push({t:'txt',l,f:font(s,bo),al:t==='c'?'center':'left',y:y+s}); y+=s+6; }); }
    else if(t==='par'){ const [,a,d,s=18,bo]=b; ops.push({t,a,b:d,f:font(s,bo),y:y+s}); y+=s+6; }
    else if(t==='lin'){ ops.push({t,y:y+6}); y+=16; }
    else if(t==='esp'){ y+=b[1]; }
  });
  y+=24; c.width=W; c.height=Math.ceil(y);
  x.fillStyle='#fff'; x.fillRect(0,0,W,c.height); x.fillStyle='#000'; x.strokeStyle='#000';
  ops.forEach(o=>{
    if(o.t==='logo') x.drawImage(logoNegro,(W-o.w)/2,o.y,o.w,o.h);
    else if(o.t==='txt'){ x.font=o.f; x.textAlign=o.al; x.fillText(o.l,o.al==='center'?W/2:M,o.y); }
    else if(o.t==='par'){ x.font=o.f; x.textAlign='left'; x.fillText(o.a,M,o.y); x.textAlign='right'; x.fillText(o.b,W-M,o.y); }
    else if(o.t==='lin'){ x.setLineDash([6,5]); x.lineWidth=2; x.beginPath(); x.moveTo(M,o.y); x.lineTo(W-M,o.y); x.stroke(); x.setLineDash([]); }
  });
  return c;
}
function encabezado(){
  const c=D.config, b=[['logo']];
  if(c.razonSocial) b.push(['c',c.razonSocial,16,true]);
  if(c.direccion) b.push(['c',c.direccion,16]);
  if(c.telefono) b.push(['c','Tel. '+c.telefono,16]);
  if(c.nit||c.nrc) b.push(['c',[c.nit&&'NIT '+c.nit, c.nrc&&'NRC '+c.nrc].filter(Boolean).join(' · '),15]);
  return b;
}
function bloquesTicket(v){
  const b=encabezado(); b.push(['lin'],['par','Ticket #'+pad(v.num),'',20,true],['l',fechaLarga(v.fecha),17]);
  if(v.cliente) b.push(['l','Cliente: '+v.cliente,17]);
  if(v.nit||v.nrc) b.push(['l',[v.nit&&'NIT/DUI: '+v.nit, v.nrc&&'NRC: '+v.nrc].filter(Boolean).join(' · '),16]);
  if(v.anulada) b.push(['c','*** VENTA ANULADA ***',22,true]);
  b.push(['lin']);
  v.items.forEach(it=>{ b.push(['l',it.nombre,18,true],['par',`  ${it.cant} x ${fmt(it.precio)}`,fmt(it.cant*it.precio),18]); });
  b.push(['lin'],['par','TOTAL',fmt(v.total),28,true],['esp',4],['par','Pago: '+METODOS[v.metodo],'',18]);
  if(v.metodo==='efectivo') b.push(['par','Recibido',fmt(v.recibido),18],['par','Cambio',fmt(v.cambio),18,true]);
  b.push(['lin']); if(D.config.pie) b.push(['c',D.config.pie,19,true]);
  b.push(['c','Comprobante interno, no es factura',13]);
  return b;
}
function textoTicket(v){
  const L=[`*${D.config.negocio}*`,`Ticket #${pad(v.num)} · ${fechaLarga(v.fecha)}`,''];
  v.items.forEach(it=>L.push(`${it.cant} x ${it.nombre} — ${fmt(it.cant*it.precio)}`));
  L.push('',`*TOTAL: ${fmt(v.total)}*`,`Pago: ${METODOS[v.metodo]}`);
  if(v.metodo==='efectivo') L.push(`Recibido: ${fmt(v.recibido)} · Cambio: ${fmt(v.cambio)}`);
  if(D.config.pie) L.push('',D.config.pie);
  return L.join('\n');
}
const telWa = t => { let d=String(t||'').replace(/\D/g,''); if(d.length===8) d='503'+d; return d; };
function descargar(href,nombre){ const a=document.createElement('a'); a.href=href; a.download=nombre; document.body.appendChild(a); a.click(); a.remove(); }
async function compartirImagen(canvas,nombre,titulo){
  const blob=await new Promise(r=>canvas.toBlob(r,'image/png')); const file=new File([blob],nombre,{type:'image/png'});
  if(navigator.canShare && navigator.canShare({files:[file]})){
    try{ await navigator.share({files:[file],title:titulo}); }catch(e){ if(e.name!=='AbortError') toast('No se pudo compartir'); }
  } else { descargar(canvas.toDataURL('image/png'),nombre); toast('Imagen guardada. Ábrela desde la app de tu impresora.'); }
}
const BTN_IMPRIMIR = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>`;
const BTN_WHATS = `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm5.3 14.1c-.2.6-1.3 1.2-1.8 1.3-.5 0-1 .2-3.3-.7-2.8-1.1-4.5-4-4.7-4.2-.1-.2-1.1-1.5-1.1-2.8s.7-2 1-2.3c.2-.3.5-.3.7-.3h.5c.2 0 .4 0 .6.5l.8 2c.1.2.1.3 0 .5l-.3.5-.4.4c-.1.1-.3.3-.1.6.2.3.8 1.3 1.7 2.1 1.2 1 2.1 1.3 2.4 1.5.3.1.5.1.6-.1l.9-1c.2-.3.4-.2.6-.1l1.9.9c.3.1.5.2.5.3.1.2.1.7-.1 1.3z"/></svg>`;

async function mostrarTicket(v,nueva){
  if(document.fonts&&document.fonts.ready) await document.fonts.ready;
  const canvas=dibujarDoc(bloquesTicket(v)), url=canvas.toDataURL('image/png'), nombre=`ticket-${pad(v.num)}.png`;
  abrirModal(`
    <div class="modal-cab"><h2>Ticket #${pad(v.num)}</h2><button class="cerrar" data-cerrar>×</button></div>
    <div class="modal-cuerpo"><div class="ticket-wrap">
      <div class="ticket-prev"><img src="${url}" alt="Ticket"></div>
      <div class="ticket-acc">
        ${nueva?`<div class="ok"><span>✓</span>Venta registrada</div>`:''}
        <button class="btn pri" id="tImprimir">${BTN_IMPRIMIR}Imprimir / Compartir</button>
        <button class="btn verde" id="tWhats">${BTN_WHATS}Enviar por WhatsApp</button>
        <button class="btn sec" id="tDescargar">Guardar imagen</button>
        <p class="ayuda">“Imprimir / Compartir” abre el menú de Android: elige la app de tu impresora o WhatsApp para mandar el ticket como imagen.</p>
        ${nueva?`<button class="btn cafe" data-cerrar style="margin-top:8px">Nueva venta</button>`:''}
      </div></div></div>`,true);
  $('#tImprimir').onclick=()=>compartirImagen(canvas,nombre,'Ticket '+pad(v.num));
  $('#tDescargar').onclick=()=>descargar(url,nombre);
  $('#tWhats').onclick=async()=>{
    let tel=telWa(v.telefono);
    if(!tel){ const t=await dialogo({titulo:'WhatsApp del cliente',mensaje:'Escribe el número (8 dígitos).',ok:'Enviar',campo:{tipo:'tel',modo:'tel',placeholder:'7000 0000'}}); if(t===null) return; tel=telWa(t); if(!tel) return; v.telefono=t; guardar(); }
    window.open(`https://wa.me/${tel}?text=${encodeURIComponent(textoTicket(v))}`,'_blank');
  };
}

/* ---------- Modal ---------- */
function abrirModal(html,ancho){ const m=$('#modal'); m.className='modal'+(ancho?' ancho':''); m.innerHTML=html; $('#modalFondo').classList.add('abierto'); $$('#modal [data-cerrar]').forEach(b=>b.onclick=cerrarModal); }
function cerrarModal(){ $('#modalFondo').classList.remove('abierto'); $('#modal').innerHTML=''; refrescar(); }

/* =====================================================================
   INVENTARIO
   ===================================================================== */
let filtroInv='todos', buscaInv='';
function pintarInventario(){
  const lista=D.productos.filter(p=>(filtroInv==='todos'||estadoStock(p)!=='ok') && (!buscaInv||(p.nombre+' '+p.categoria).toLowerCase().includes(buscaInv.toLowerCase())))
    .sort((a,b)=>a.categoria.localeCompare(b.categoria)||a.nombre.localeCompare(b.nombre));
  const valorCosto=D.productos.reduce((s,p)=>s+Math.max(0,p.stock)*(p.costo||0),0);
  const valorVenta=D.productos.reduce((s,p)=>s+Math.max(0,p.stock)*p.precio,0);
  const unidades=D.productos.reduce((s,p)=>s+Math.max(0,p.stock),0);
  $('#p-inventario').innerHTML=`
    <div class="pagina-cab"><h1>Inventario</h1>
      <div class="rango"><button class="chip ${filtroInv==='todos'?'activo':''}" data-f="todos">Todos</button><button class="chip ${filtroInv==='bajo'?'activo':''}" data-f="bajo">Por agotarse</button></div>
      <button class="btn sec chico" id="historialInv">Movimientos</button>
      <button class="btn pri chico" id="nuevoProd">+ Nuevo producto</button></div>
    ${D.ejemplo?`<div class="aviso">✏️ Estos productos son de ejemplo. Toca <b>&nbsp;Editar&nbsp;</b> para poner precio y costo reales, o bórralos y crea los tuyos.<button class="btn chico cafe" style="margin-left:auto" id="okEjemplo">Entendido</button></div>`:''}
    <div class="kpis">
      <div class="kpi"><div class="l">Productos</div><div class="v">${D.productos.length}</div><div class="s">${unidades} unidades en bodega</div></div>
      <div class="kpi"><div class="l">Inventario al costo</div><div class="v">${fmt(valorCosto)}</div><div class="s">lo que te costó</div></div>
      <div class="kpi"><div class="l">Inventario a precio de venta</div><div class="v">${fmt(valorVenta)}</div><div class="s">ganancia posible ${fmt(valorVenta-valorCosto)}</div></div>
    </div>
    <div class="buscar" style="margin-bottom:12px"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></svg><input id="buscaInv" type="search" placeholder="Buscar en inventario…" value="${esc(buscaInv)}"></div>
    <div class="tarjeta" style="padding:6px 10px"><table class="tabla">
      <thead><tr><th>Producto</th><th class="der">Costo</th><th class="der">Precio</th><th class="der">Margen</th><th class="der">Existencia</th><th></th></tr></thead>
      <tbody>${lista.length?lista.map(p=>{ const st=estadoStock(p), m=p.precio?pct(p.precio-(p.costo||0),p.precio):0; return `<tr>
        <td><div style="font-weight:800">${esc(p.nombre)}</div><small style="color:var(--cafe-claro);font-weight:700">${esc(p.categoria)}</small></td>
        <td class="der">${fmt(p.costo||0)}</td><td class="der">${fmt(p.precio)}</td>
        <td class="der"><span class="margen ${!p.costo?'':(m<10?'bajo':'ok')}">${p.costo?m+'%':'—'}</span></td>
        <td class="der"><span class="badge ${st}">${p.stock}</span></td>
        <td class="acc"><button class="btn naranja chico" data-comp="${p.id}">Comprar</button><button class="btn sec chico" data-ed="${p.id}">Editar</button></td></tr>`; }).join('')
        :`<tr><td colspan="6" class="vacio">${filtroInv==='bajo'?'Ningún producto por agotarse 🎉':'Sin productos.'}</td></tr>`}</tbody></table></div>`;
  $$('#p-inventario [data-f]').forEach(b=>b.onclick=()=>{ filtroInv=b.dataset.f; pintarInventario(); });
  const bi=$('#buscaInv'); bi.oninput=()=>{ buscaInv=bi.value; const pos=bi.selectionStart; pintarInventario(); const n=$('#buscaInv'); n.focus(); n.setSelectionRange(pos,pos); };
  $('#nuevoProd').onclick=()=>editarProducto(null);
  $('#historialInv').onclick=verMovimientos;
  if($('#okEjemplo')) $('#okEjemplo').onclick=()=>{ D.ejemplo=false; guardar(); pintarInventario(); };
  $$('[data-comp]').forEach(b=>b.onclick=()=>nuevaCompra(b.dataset.comp));
  $$('[data-ed]').forEach(b=>b.onclick=()=>editarProducto(b.dataset.ed));
}
function editarProducto(id){
  const p=id?prod(id):{nombre:'',categoria:catSel!=='Todas'?catSel:'',precio:0,costo:0,stock:0,minimo:5};
  abrirModal(`
    <div class="modal-cab"><h2>${id?'Editar producto':'Nuevo producto'}</h2><button class="cerrar" data-cerrar>×</button></div>
    <div class="modal-cuerpo">
      <div class="campo"><label>Nombre</label><input id="pNom" value="${esc(p.nombre)}" placeholder="Ej. Sorbete 0.50"></div>
      <div class="campo"><label>Categoría</label><input id="pCat" value="${esc(p.categoria)}" list="listaCats" placeholder="Ej. Helados Río Soto"><datalist id="listaCats">${categorias().map(c=>`<option value="${esc(c)}">`).join('')}</datalist></div>
      <div class="fila">
        <div class="campo"><label>Costo ($)</label><input id="pCos" type="text" inputmode="decimal" value="${dec(p.costo||0)}"><small>Lo que te cuesta a ti. Se actualiza solo con cada compra.</small></div>
        <div class="campo"><label>Precio de venta ($)</label><input id="pPre" type="text" inputmode="decimal" value="${dec(p.precio)}"><small id="pMargen">&nbsp;</small></div>
      </div>
      <div class="fila">
        <div class="campo"><label>Existencia</label><input id="pSto" type="number" inputmode="numeric" value="${p.stock}"><small>${id?'Cambiarla aquí queda como ajuste. Para mercadería nueva usa Compras.':'Lo que tienes ahora en bodega.'}</small></div>
        <div class="campo"><label>Avisar cuando queden</label><input id="pMin" type="number" inputmode="numeric" value="${p.minimo}"></div>
      </div>
    </div>
    <div class="modal-pie">${id?'<button class="btn peligro" id="pDel" style="margin-right:auto">Eliminar</button>':''}<button class="btn sec" data-cerrar>Cancelar</button><button class="btn pri" id="pOk">Guardar</button></div>`);
  const mg=()=>{ const c=aCent($('#pCos').value), pr=aCent($('#pPre').value); $('#pMargen').textContent = pr&&c ? `Ganas ${fmt(pr-c)} por unidad (${pct(pr-c,pr)}%)` : ' '; };
  $('#pCos').oninput=$('#pPre').oninput=mg; mg();
  if(!id) enfocar('#pNom');
  $('#pOk').onclick=()=>{
    const nombre=$('#pNom').value.trim(); if(!nombre){ toast('Escribe el nombre'); return; }
    const n={nombre,categoria:$('#pCat').value.trim()||'General',precio:aCent($('#pPre').value),costo:aCent($('#pCos').value),minimo:Math.max(0,ent($('#pMin').value)),stock:ent($('#pSto').value)};
    if(id){ if(n.stock!==p.stock) D.movimientos.push({fecha:new Date().toISOString(),id,nombre:n.nombre,cant:n.stock-p.stock,tipo:'ajuste',nota:'Ajuste manual'}); Object.assign(p,n); }
    else { const np={id:uid(),...n}; D.productos.push(np); if(n.stock) D.movimientos.push({fecha:new Date().toISOString(),id:np.id,nombre:n.nombre,cant:n.stock,tipo:'ajuste',nota:'Existencia inicial'}); }
    guardar(); cerrarModal(); toast('Producto guardado');
  };
  if(id) $('#pDel').onclick=async()=>{ if(await confirmar(`¿Eliminar "${p.nombre}"?`,'Las ventas y compras pasadas se conservan.','Eliminar',true)){ D.productos=D.productos.filter(x=>x.id!==id); guardar(); cerrarModal(); } };
}
function verMovimientos(){
  const movs=[];
  D.ventas.forEach(v=>v.items.forEach(it=>movs.push({fecha:v.fecha,nombre:it.nombre,cant:-it.cant,tipo:v.anulada?'Venta anulada':'Venta',ref:'#'+pad(v.num),anul:v.anulada})));
  D.compras.forEach(c=>c.items.forEach(it=>movs.push({fecha:c.fecha,nombre:it.nombre,cant:it.cant,tipo:c.anulada?'Compra anulada':'Compra',ref:c.proveedorNombre,anul:c.anulada})));
  D.movimientos.forEach(m=>movs.push({fecha:m.fecha,nombre:m.nombre||(prod(m.id)||{}).nombre||'—',cant:m.cant,tipo:m.tipo==='entrada'?'Entrada':'Ajuste',ref:m.nota||''}));
  movs.sort((a,b)=>b.fecha.localeCompare(a.fecha));
  abrirModal(`<div class="modal-cab"><h2>Movimientos de inventario</h2><button class="cerrar" data-cerrar>×</button></div>
    <div class="modal-cuerpo"><table class="tabla"><thead><tr><th>Fecha</th><th>Producto</th><th>Tipo</th><th class="der">Cant.</th></tr></thead><tbody>
    ${movs.length?movs.slice(0,300).map(m=>`<tr class="${m.anul?'anulada':''}"><td>${fechaLarga(m.fecha)}</td><td>${esc(m.nombre)}</td><td>${m.tipo} <small style="color:var(--cafe-claro)">${esc(m.ref)}</small></td><td class="der" style="font-weight:800;color:${m.cant<0?'var(--rojo)':'var(--verde)'}">${m.cant>0?'+':''}${m.cant}</td></tr>`).join(''):'<tr><td colspan="4" class="vacio">Sin movimientos.</td></tr>'}
    </tbody></table></div>`,true);
}

/* =====================================================================
   COMPRAS Y PROVEEDORES
   ===================================================================== */
let tabCompras='compras';
function pintarCompras(){
  const r=rangos.compras||(rangos.compras=calcRango('mes'));
  const lista=D.compras.filter(c=>enRango(c.fecha,r)).slice().reverse();
  const total=lista.filter(c=>!c.anulada).reduce((s,c)=>s+c.total,0);
  $('#p-compras').innerHTML=`
    <div class="pagina-cab"><h1>Compras</h1>
      <div class="pestanas"><button class="${tabCompras==='compras'?'activo':''}" data-t="compras">Compras</button><button class="${tabCompras==='prov'?'activo':''}" data-t="prov">Proveedores</button></div>
      ${tabCompras==='compras'?'<button class="btn pri chico" id="nuevaCompra">+ Nueva compra</button>':'<button class="btn pri chico" id="nuevoProv">+ Nuevo proveedor</button>'}</div>
    ${tabCompras==='compras'?`
      <div style="margin-bottom:14px">${rangoHTML('compras','mes')}</div>
      <div class="kpis"><div class="kpi dest"><div class="l">Total comprado</div><div class="v">${fmt(total)}</div><div class="s">${lista.filter(c=>!c.anulada).length} compras</div></div>
        ${D.proveedores.slice(0,3).map(pv=>`<div class="kpi"><div class="l">${esc(pv.nombre)}</div><div class="v">${fmt(lista.filter(c=>!c.anulada&&c.proveedorId===pv.id).reduce((s,c)=>s+c.total,0))}</div></div>`).join('')}</div>
      <div class="tarjeta" style="padding:6px 10px"><table class="tabla"><thead><tr><th>#</th><th>Fecha</th><th>Proveedor</th><th>Factura</th><th>Pago</th><th class="der">Total</th><th></th></tr></thead><tbody>
        ${lista.length?lista.map(c=>`<tr class="${c.anulada?'anulada':''}"><td>${pad(c.num)}</td><td>${fechaCorta(c.fecha)}</td><td style="font-weight:800">${esc(c.proveedorNombre)}</td><td>${esc(c.factura||'—')}</td><td>${c.pago==='caja'?'Caja':'Otro'}</td><td class="der">${fmt(c.total)}</td>
          <td class="acc"><button class="btn sec chico" data-verc="${c.id}">Ver</button>${c.anulada?'':`<button class="btn peligro chico" data-anuc="${c.id}">Anular</button>`}</td></tr>`).join(''):'<tr><td colspan="7" class="vacio">Sin compras en este periodo.</td></tr>'}
      </tbody></table></div>`
    :`<div class="tarjeta" style="padding:6px 10px"><table class="tabla"><thead><tr><th>Proveedor</th><th>Contacto</th><th>Teléfono</th><th class="der">Comprado (total)</th><th></th></tr></thead><tbody>
        ${D.proveedores.length?D.proveedores.map(pv=>`<tr><td style="font-weight:800">${esc(pv.nombre)}</td><td>${esc(pv.contacto||'—')}</td><td>${esc(pv.telefono||'—')}</td><td class="der">${fmt(D.compras.filter(c=>!c.anulada&&c.proveedorId===pv.id).reduce((s,c)=>s+c.total,0))}</td>
          <td class="acc">${pv.telefono?`<button class="btn verde chico" data-wap="${pv.id}">WhatsApp</button>`:''}<button class="btn sec chico" data-edp="${pv.id}">Editar</button></td></tr>`).join(''):'<tr><td colspan="5" class="vacio">Sin proveedores.</td></tr>'}
      </tbody></table></div>`}`;
  $$('#p-compras [data-t]').forEach(b=>b.onclick=()=>{ tabCompras=b.dataset.t; pintarCompras(); });
  ligarRango('compras',pintarCompras);
  if($('#nuevaCompra')) $('#nuevaCompra').onclick=()=>nuevaCompra();
  if($('#nuevoProv')) $('#nuevoProv').onclick=()=>editarProveedor(null);
  $$('[data-verc]').forEach(b=>b.onclick=()=>verCompra(D.compras.find(c=>c.id===b.dataset.verc)));
  $$('[data-anuc]').forEach(b=>b.onclick=()=>anularCompra(D.compras.find(c=>c.id===b.dataset.anuc)));
  $$('[data-edp]').forEach(b=>b.onclick=()=>editarProveedor(b.dataset.edp));
  $$('[data-wap]').forEach(b=>b.onclick=()=>window.open(`https://wa.me/${telWa(prov(b.dataset.wap).telefono)}`,'_blank'));
}
function editarProveedor(id, alGuardar){
  const p=id?prov(id):{nombre:'',contacto:'',telefono:'',nota:''};
  const html=`<div class="modal-cab"><h2>${id?'Editar proveedor':'Nuevo proveedor'}</h2><button class="cerrar" data-cerrar>×</button></div>
    <div class="modal-cuerpo">
      <div class="campo"><label>Nombre</label><input id="pvNom" value="${esc(p.nombre)}"></div>
      <div class="fila"><div class="campo"><label>Persona de contacto</label><input id="pvCon" value="${esc(p.contacto)}"></div><div class="campo"><label>Teléfono / WhatsApp</label><input id="pvTel" inputmode="tel" value="${esc(p.telefono)}"></div></div>
      <div class="campo"><label>Notas</label><textarea id="pvNota" placeholder="Días de pedido, condiciones…">${esc(p.nota)}</textarea></div>
    </div>
    <div class="modal-pie">${id?'<button class="btn peligro" id="pvDel" style="margin-right:auto">Eliminar</button>':''}<button class="btn sec" data-cerrar>Cancelar</button><button class="btn pri" id="pvOk">Guardar</button></div>`;
  abrirModal(html);
  $('#pvOk').onclick=()=>{
    const nombre=$('#pvNom').value.trim(); if(!nombre){ toast('Escribe el nombre'); return; }
    const n={nombre,contacto:$('#pvCon').value.trim(),telefono:$('#pvTel').value.trim(),nota:$('#pvNota').value.trim()};
    let pid=id; if(id) Object.assign(p,n); else { pid=uid(); D.proveedores.push({id:pid,...n}); }
    guardar(); toast('Proveedor guardado'); if(alGuardar) alGuardar(pid); else cerrarModal();
  };
  if(id) $('#pvDel').onclick=async()=>{ if(await confirmar(`¿Eliminar "${p.nombre}"?`,'Las compras pasadas se conservan.','Eliminar',true)){ D.proveedores=D.proveedores.filter(x=>x.id!==id); guardar(); cerrarModal(); } };
}
function nuevaCompra(prodId, estado){
  const st=estado||{proveedorId:(D.proveedores[0]||{}).id||'', factura:'', pagoCaja:false, lineas:prodId?[{id:prodId,cant:'',costo:dec(prod(prodId).costo||0)}]:[{id:'',cant:'',costo:''}]};
  const opciones=sel=>`<option value="">Elige producto…</option>`+categorias().map(c=>`<optgroup label="${esc(c)}">${D.productos.filter(p=>p.categoria===c).sort((a,b)=>a.nombre.localeCompare(b.nombre)).map(p=>`<option value="${p.id}" ${p.id===sel?'selected':''}>${esc(p.nombre)}</option>`).join('')}</optgroup>`).join('');
  const caja=cajaActual();
  abrirModal(`
    <div class="modal-cab"><h2>Nueva compra</h2><button class="cerrar" data-cerrar>×</button></div>
    <div class="modal-cuerpo">
      <div class="fila">
        <div class="campo"><label>Proveedor</label><select id="cProv">${D.proveedores.map(p=>`<option value="${p.id}" ${p.id===st.proveedorId?'selected':''}>${esc(p.nombre)}</option>`).join('')}<option value="__nuevo">+ Nuevo proveedor…</option></select></div>
        <div class="campo"><label>N.º de factura o nota (opcional)</label><input id="cFac" value="${esc(st.factura)}"></div>
      </div>
      <table class="lineas"><thead><tr><th style="width:46%">Producto</th><th>Cantidad</th><th>Costo c/u ($)</th><th class="der">Subtotal</th><th></th></tr></thead><tbody id="cLineas"></tbody></table>
      <button class="btn sec chico" id="cMas">+ Agregar producto</button>
      <div class="total-compra"><span>Total de la compra</span><b id="cTotal">$0.00</b></div>
      <label class="switch"><input type="checkbox" id="cCaja" ${st.pagoCaja&&caja?'checked':''} ${caja?'':'disabled'}> Pagué con efectivo de la caja ${caja?'':'<small style="color:var(--cafe-claro)">(la caja está cerrada)</small>'}</label>
    </div>
    <div class="modal-pie"><button class="btn sec" data-cerrar>Cancelar</button><button class="btn pri" id="cOk">Guardar compra</button></div>`,true);
  const leer=()=>{ st.proveedorId=$('#cProv').value; st.factura=$('#cFac').value; st.pagoCaja=$('#cCaja').checked; };
  const pintarLineas=()=>{
    $('#cLineas').innerHTML=st.lineas.map((l,i)=>`<tr>
      <td><select data-i="${i}" data-k="id">${opciones(l.id)}</select></td>
      <td><input data-i="${i}" data-k="cant" type="number" inputmode="numeric" min="1" value="${esc(l.cant)}" placeholder="0"></td>
      <td><input data-i="${i}" data-k="costo" type="text" inputmode="decimal" value="${esc(l.costo)}" placeholder="0.00"></td>
      <td class="der" style="font-weight:800" data-sub="${i}">${fmt(ent(l.cant)*aCent(l.costo))}</td>
      <td><button class="x" data-quita="${i}">×</button></td></tr>`).join('');
    $$('#cLineas [data-k]').forEach(el=>{
      el.oninput=el.onchange=()=>{ const l=st.lineas[+el.dataset.i]; l[el.dataset.k]=el.value;
        if(el.dataset.k==='id' && el.value){ const p=prod(el.value); if(!l.costo || aCent(l.costo)===0) { l.costo=dec(p.costo||0); pintarLineas(); return; } }
        $(`[data-sub="${el.dataset.i}"]`).textContent=fmt(ent(l.cant)*aCent(l.costo)); tot(); };
    });
    $$('#cLineas [data-quita]').forEach(b=>b.onclick=()=>{ st.lineas.splice(+b.dataset.quita,1); if(!st.lineas.length) st.lineas.push({id:'',cant:'',costo:''}); pintarLineas(); });
    tot();
  };
  const tot=()=>$('#cTotal').textContent=fmt(st.lineas.reduce((s,l)=>s+ent(l.cant)*aCent(l.costo),0));
  pintarLineas();
  $('#cMas').onclick=()=>{ st.lineas.push({id:'',cant:'',costo:''}); pintarLineas(); };
  $('#cProv').onchange=()=>{ if($('#cProv').value==='__nuevo'){ leer(); st.proveedorId=''; editarProveedor(null, pid=>{ st.proveedorId=pid; nuevaCompra(null,st); }); } };
  $('#cOk').onclick=()=>{
    leer();
    const lineas=st.lineas.filter(l=>l.id&&ent(l.cant)>0);
    if(!st.proveedorId){ toast('Elige el proveedor'); return; }
    if(!lineas.length){ toast('Agrega al menos un producto con cantidad'); return; }
    const pv=prov(st.proveedorId);
    const compra={id:uid(), num:D.config.siguienteCompra++, fecha:new Date().toISOString(), proveedorId:pv.id, proveedorNombre:pv.nombre, factura:st.factura.trim(),
      items:lineas.map(l=>({id:l.id,nombre:prod(l.id).nombre,cant:ent(l.cant),costo:aCent(l.costo)})), pago:st.pagoCaja&&cajaActual()?'caja':'otro', cajaId:D.config.cajaAbierta||null, anulada:false};
    compra.total=compra.items.reduce((s,i)=>s+i.cant*i.costo,0);
    compra.items.forEach(it=>{ const p=prod(it.id); const base=Math.max(0,p.stock);
      p.costo = base+it.cant>0 ? Math.round((base*(p.costo||0)+it.cant*it.costo)/(base+it.cant)) : it.costo;  // costo promedio
      p.stock += it.cant; });
    D.compras.push(compra); D.ejemplo=false; guardar(); cerrarModal(); toast(`Compra guardada: ${fmt(compra.total)}`);
  };
}
function verCompra(c){
  abrirModal(`<div class="modal-cab"><h2>Compra #${pad(c.num)}</h2><button class="cerrar" data-cerrar>×</button></div>
    <div class="modal-cuerpo">
      <p style="margin:0 0 12px;font-weight:700">${esc(c.proveedorNombre)} · ${fechaLarga(c.fecha)}${c.factura?' · Factura '+esc(c.factura):''} · Pago: ${c.pago==='caja'?'efectivo de caja':'otro'}${c.anulada?' · <b style="color:var(--rojo)">ANULADA</b>':''}</p>
      <table class="tabla"><thead><tr><th>Producto</th><th class="der">Cant.</th><th class="der">Costo c/u</th><th class="der">Subtotal</th></tr></thead><tbody>
      ${c.items.map(i=>`<tr><td>${esc(i.nombre)}</td><td class="der">${i.cant}</td><td class="der">${fmt(i.costo)}</td><td class="der">${fmt(i.cant*i.costo)}</td></tr>`).join('')}
      <tr><td colspan="3" class="der" style="font-weight:800">TOTAL</td><td class="der" style="font-weight:800">${fmt(c.total)}</td></tr></tbody></table></div>`);
}
async function anularCompra(c){
  if(!await confirmar(`¿Anular compra #${pad(c.num)}?`,`Se restarán del inventario los productos de esta compra (${fmt(c.total)}).`,'Anular',true)) return;
  c.anulada=true; c.items.forEach(it=>{ const p=prod(it.id); if(p) p.stock-=it.cant; }); guardar(); refrescar(); toast('Compra anulada');
}

/* =====================================================================
   GASTOS
   ===================================================================== */
function pintarGastos(){
  const r=rangos.gastos||(rangos.gastos=calcRango('mes'));
  const lista=D.gastos.filter(g=>enRango(g.fecha,r)).slice().reverse(), validos=lista.filter(g=>!g.anulado);
  const total=validos.reduce((s,g)=>s+g.monto,0);
  const porCat={}; validos.forEach(g=>porCat[g.categoria]=(porCat[g.categoria]||0)+g.monto);
  const cats=Object.entries(porCat).sort((a,b)=>b[1]-a[1]), max=cats[0]?cats[0][1]:1;
  $('#p-gastos').innerHTML=`
    <div class="pagina-cab"><h1>Gastos</h1>${rangoHTML('gastos','mes')}<button class="btn pri chico" id="nuevoGasto">+ Nuevo gasto</button></div>
    <div class="tres-col">
      <div class="tarjeta" style="padding:6px 10px"><table class="tabla"><thead><tr><th>Fecha</th><th>Concepto</th><th>Pago</th><th class="der">Monto</th><th></th></tr></thead><tbody>
        ${lista.length?lista.map(g=>`<tr class="${g.anulado?'anulada':''}"><td>${fechaCorta(g.fecha)}</td><td><div style="font-weight:800">${esc(g.categoria)}</div><small style="color:var(--cafe-claro);font-weight:700">${esc(g.descripcion||'')}</small></td><td>${g.pago==='caja'?'Caja':'Otro'}</td><td class="der">${fmt(g.monto)}</td>
          <td class="acc">${g.anulado?'':`<button class="btn peligro chico" data-anug="${g.id}">Anular</button>`}</td></tr>`).join(''):'<tr><td colspan="5" class="vacio">Sin gastos en este periodo.</td></tr>'}
      </tbody></table></div>
      <div><div class="kpi dest" style="margin-bottom:12px"><div class="l">Total de gastos</div><div class="v">${fmt(total)}</div><div class="s">${validos.length} gastos</div></div>
        <div class="tarjeta"><h3 style="font-size:20px;margin-bottom:6px">Por categoría</h3>
          ${cats.length?cats.map(([c,m])=>`<div class="top-fila"><div class="t"><span>${esc(c)}</span><span>${fmt(m)} <small>· ${pct(m,total)}%</small></span></div><div class="barra-top" style="width:${Math.max(4,m/max*100)}%;background:var(--naranja)"></div></div>`).join(''):'<div class="vacio">—</div>'}
        </div></div>
    </div>`;
  ligarRango('gastos',pintarGastos);
  $('#nuevoGasto').onclick=()=>nuevoGasto();
  $$('[data-anug]').forEach(b=>b.onclick=async()=>{ const g=D.gastos.find(x=>x.id===b.dataset.anug); if(await confirmar('¿Anular este gasto?',`${esc(g.categoria)} · ${fmt(g.monto)}`,'Anular',true)){ g.anulado=true; guardar(); refrescar(); } });
}
function nuevoGasto(){
  const caja=cajaActual();
  abrirModal(`<div class="modal-cab"><h2>Nuevo gasto</h2><button class="cerrar" data-cerrar>×</button></div>
    <div class="modal-cuerpo">
      <div class="campo"><label>Categoría</label><input id="gCat" list="catsG" placeholder="Ej. Gasolina"><datalist id="catsG">${D.config.catGastos.map(c=>`<option value="${esc(c)}">`).join('')}</datalist></div>
      <div class="rapidos">${D.config.catGastos.slice(0,8).map(c=>`<button data-gc="${esc(c)}">${esc(c)}</button>`).join('')}</div>
      <div class="fila"><div class="campo"><label>Monto ($)</label><input id="gMonto" type="text" inputmode="decimal" placeholder="0.00"></div><div class="campo"><label>Fecha</label><input id="gFecha" type="date" value="${hoyKey()}"></div></div>
      <div class="campo"><label>Descripción (opcional)</label><input id="gDesc" placeholder="Ej. Recibo de luz de noviembre"></div>
      <label class="switch"><input type="checkbox" id="gCaja" ${caja?'checked':'disabled'}> Pagué con efectivo de la caja ${caja?'':'<small style="color:var(--cafe-claro)">(la caja está cerrada)</small>'}</label>
    </div>
    <div class="modal-pie"><button class="btn sec" data-cerrar>Cancelar</button><button class="btn pri" id="gOk">Guardar gasto</button></div>`);
  $$('[data-gc]').forEach(b=>b.onclick=()=>{ $('#gCat').value=b.dataset.gc; $('#gMonto').focus(); });
  $('#gOk').onclick=()=>{
    const categoria=$('#gCat').value.trim(), monto=aCent($('#gMonto').value);
    if(!categoria){ toast('Elige la categoría'); return; } if(monto<=0){ toast('Escribe el monto'); return; }
    const f=$('#gFecha').value, ahora=new Date(), fecha = f===hoyKey() ? ahora.toISOString() : new Date(f+'T12:00:00').toISOString();
    const pagoCaja=$('#gCaja').checked && caja && f===hoyKey();
    D.gastos.push({id:uid(),fecha,categoria,descripcion:$('#gDesc').value.trim(),monto,pago:pagoCaja?'caja':'otro',cajaId:pagoCaja?caja.id:null,anulado:false});
    if(!D.config.catGastos.includes(categoria)) D.config.catGastos.push(categoria);
    guardar(); cerrarModal(); toast(`Gasto guardado: ${fmt(monto)}`);
  };
}

/* =====================================================================
   CAJA
   ===================================================================== */
function pintarCaja(){
  const c=cajaActual(), hist=D.cajas.filter(x=>x.cierre).slice().reverse().slice(0,60);
  let cuerpo;
  if(!c){
    cuerpo=`<div class="caja-estado cerrada">🔒 La caja está cerrada<button class="btn pri chico" id="abrirCaja">Abrir caja</button></div>`;
  } else {
    const k=calcCaja(c);
    cuerpo=`<div class="caja-estado abierta">🟢 Caja abierta desde ${fechaLarga(c.apertura)}<button class="btn cafe chico" id="cerrarCaja">Hacer corte y cerrar</button></div>
      <div class="dos-col">
        <div class="tarjeta"><h3>Efectivo en caja</h3><div class="desglose">
          <div class="f"><span>Fondo inicial</span><span>${fmt(c.fondo)}</span></div>
          <div class="f"><span>Ventas en efectivo</span><span class="mas">+ ${fmt(k.ventasEf)}</span></div>
          <div class="f"><span>Entradas de efectivo</span><span class="mas">+ ${fmt(k.entradas)}</span></div>
          <div class="f"><span>Compras pagadas de caja</span><span class="menos">− ${fmt(k.compras)}</span></div>
          <div class="f"><span>Gastos pagados de caja</span><span class="menos">− ${fmt(k.gastos)}</span></div>
          <div class="f"><span>Retiros de efectivo</span><span class="menos">− ${fmt(k.salidas)}</span></div>
          <div class="f total"><span>Debe haber en caja</span><span>${fmt(k.esperado)}</span></div></div></div>
        <div><div class="kpis" style="grid-template-columns:1fr 1fr">
            <div class="kpi"><div class="l">Ventas del turno</div><div class="v">${k.nVentas}</div></div>
            <div class="kpi"><div class="l">Tarjeta + transf.</div><div class="v">${fmt(k.ventasOtras)}</div><div class="s">no entra a caja</div></div></div>
          <div class="tarjeta"><h3>Movimientos de efectivo</h3>
            <div style="display:flex;gap:10px;margin-bottom:10px"><button class="btn sec chico" id="movEntrada">+ Entrada</button><button class="btn sec chico" id="movSalida">− Retiro</button></div>
            <div class="lista-simple">${c.movs.length?c.movs.slice().reverse().map(m=>`<div class="f"><span>${esc(m.motivo||(m.tipo==='entrada'?'Entrada':'Retiro'))} <small>· ${hora(m.fecha)}</small></span><b style="color:${m.tipo==='entrada'?'var(--verde)':'var(--rojo)'}">${m.tipo==='entrada'?'+':'−'} ${fmt(m.monto)}</b></div>`).join(''):'<div class="vacio" style="padding:14px">Sin movimientos. Usa “Retiro” si sacas dinero (ej. depósito al banco).</div>'}</div>
          </div></div>
      </div>`;
  }
  $('#p-caja').innerHTML=`<div class="pagina-cab"><h1>Caja</h1></div>${cuerpo}
    <div class="tarjeta" style="margin-top:16px;padding:6px 10px"><h3 style="padding:12px 10px 0;font-size:20px">Cortes anteriores</h3><table class="tabla"><thead><tr><th>Apertura</th><th>Cierre</th><th class="der">Esperado</th><th class="der">Contado</th><th class="der">Diferencia</th><th></th></tr></thead><tbody>
      ${hist.length?hist.map(x=>`<tr><td>${fechaLarga(x.apertura)}</td><td>${fechaLarga(x.cierre)}</td><td class="der">${fmt(x.esperado)}</td><td class="der">${fmt(x.contado)}</td><td class="der"><span class="badge ${x.diferencia===0?'ok':(x.diferencia>0?'bajo':'agotado')}">${x.diferencia>0?'+':''}${fmt(x.diferencia)}</span></td><td class="acc"><button class="btn sec chico" data-corte="${x.id}">Ver</button></td></tr>`).join(''):'<tr><td colspan="6" class="vacio">Aún no hay cortes.</td></tr>'}
    </tbody></table></div>`;
  if($('#abrirCaja')) $('#abrirCaja').onclick=()=>abrirCaja();
  if($('#cerrarCaja')) $('#cerrarCaja').onclick=cerrarCaja;
  if($('#movEntrada')) $('#movEntrada').onclick=()=>movCaja('entrada');
  if($('#movSalida')) $('#movSalida').onclick=()=>movCaja('salida');
  $$('[data-corte]').forEach(b=>b.onclick=()=>verCorte(D.cajas.find(x=>x.id===b.dataset.corte)));
}
async function abrirCaja(){
  const ult=D.cajas.filter(x=>x.cierre).slice(-1)[0];
  const v=await dialogo({titulo:'Abrir caja',mensaje:'¿Con cuánto efectivo empiezas (fondo para dar cambio)?',ok:'Abrir caja',campo:{modo:'decimal',placeholder:'0.00',valor:ult?dec(ult.contado):''}});
  if(v===null) return;
  const c={id:uid(),apertura:new Date().toISOString(),fondo:aCent(v),movs:[],cierre:null};
  D.cajas.push(c); D.config.cajaAbierta=c.id; guardar(); refrescar(); toast('Caja abierta');
}
async function movCaja(tipo){
  abrirModal(`<div class="modal-cab"><h2>${tipo==='entrada'?'Entrada de efectivo':'Retiro de efectivo'}</h2><button class="cerrar" data-cerrar>×</button></div>
    <div class="modal-cuerpo"><div class="campo"><label>Monto ($)</label><input id="mMonto" type="text" inputmode="decimal" placeholder="0.00"></div>
    <div class="campo"><label>Motivo</label><input id="mMot" placeholder="${tipo==='entrada'?'Ej. Cambio extra':'Ej. Depósito al banco'}"></div></div>
    <div class="modal-pie"><button class="btn sec" data-cerrar>Cancelar</button><button class="btn pri" id="mOk">Guardar</button></div>`);
  enfocar('#mMonto');
  $('#mOk').onclick=()=>{ const m=aCent($('#mMonto').value); if(m<=0){ toast('Escribe el monto'); return; }
    cajaActual().movs.push({fecha:new Date().toISOString(),tipo,monto:m,motivo:$('#mMot').value.trim()}); guardar(); cerrarModal(); };
}
function cerrarCaja(){
  const c=cajaActual(), k=calcCaja(c);
  abrirModal(`<div class="modal-cab"><h2>Corte de caja</h2><button class="cerrar" data-cerrar>×</button></div>
    <div class="modal-cuerpo">
      <div class="cobro-total"><small>DEBE HABER EN CAJA</small><div>${fmt(k.esperado)}</div></div>
      <div class="campo"><label>¿Cuánto efectivo contaste?</label><input id="kCont" type="text" inputmode="decimal" placeholder="0.00"></div>
      <div class="cambio" id="kDif"><span>Diferencia</span><b>—</b></div>
      <div class="campo"><label>Nota (opcional)</label><input id="kNota" placeholder="Ej. faltó cambio de $1"></div>
    </div>
    <div class="modal-pie"><button class="btn sec" data-cerrar>Cancelar</button><button class="btn cafe" id="kOk">Cerrar caja</button></div>`);
  enfocar('#kCont');
  $('#kCont').oninput=()=>{ const d=aCent($('#kCont').value)-k.esperado, el=$('#kDif');
    el.className='cambio'+(d<0?' falta':''); el.innerHTML=`<span>${d===0?'¡Cuadra exacto!':(d>0?'Sobra':'Falta')}</span><b>${fmt(Math.abs(d))}</b>`; };
  $('#kOk').onclick=()=>{
    if($('#kCont').value.trim()===''){ toast('Escribe el efectivo contado'); return; }
    const contado=aCent($('#kCont').value);
    Object.assign(c,{cierre:new Date().toISOString(),contado,esperado:k.esperado,diferencia:contado-k.esperado,nota:$('#kNota').value.trim(),resumen:k});
    D.config.cajaAbierta=null; guardar(); verCorte(c);
  };
}
async function verCorte(c){
  if(document.fonts&&document.fonts.ready) await document.fonts.ready;
  const k=c.resumen||calcCaja(c);
  const b=encabezado(); b.push(['lin'],['c','CORTE DE CAJA',22,true],['l','Apertura: '+fechaLarga(c.apertura),16],['l','Cierre: '+fechaLarga(c.cierre),16],['lin'],
    ['par','Fondo inicial',fmt(c.fondo),18],['par','Ventas efectivo','+'+fmt(k.ventasEf),18],['par','Entradas','+'+fmt(k.entradas),18],
    ['par','Compras de caja','-'+fmt(k.compras),18],['par','Gastos de caja','-'+fmt(k.gastos),18],['par','Retiros','-'+fmt(k.salidas),18],['lin'],
    ['par','ESPERADO',fmt(c.esperado),22,true],['par','CONTADO',fmt(c.contado),22,true],['par','DIFERENCIA',(c.diferencia>0?'+':'')+fmt(c.diferencia),22,true],['lin'],
    ['par','Ventas del turno',String(k.nVentas),17],['par','Tarjeta / transf.',fmt(k.ventasOtras),17]);
  if(c.nota) b.push(['l','Nota: '+c.nota,16]);
  const canvas=dibujarDoc(b), url=canvas.toDataURL('image/png');
  abrirModal(`<div class="modal-cab"><h2>Corte de caja</h2><button class="cerrar" data-cerrar>×</button></div>
    <div class="modal-cuerpo"><div class="ticket-wrap"><div class="ticket-prev"><img src="${url}" alt="Corte"></div>
      <div class="ticket-acc"><div class="ok"><span>✓</span>Caja cerrada</div>
        <button class="btn pri" id="kImp">${BTN_IMPRIMIR}Imprimir / Compartir</button>
        <button class="btn sec" id="kDesc">Guardar imagen</button>
        <button class="btn cafe" data-cerrar style="margin-top:8px">Listo</button></div></div></div>`,true);
  $('#kImp').onclick=()=>compartirImagen(canvas,`corte-${diaKey(c.cierre)}.png`,'Corte de caja');
  $('#kDesc').onclick=()=>descargar(url,`corte-${diaKey(c.cierre)}.png`);
}

/* =====================================================================
   REPORTES Y GANANCIAS
   ===================================================================== */
let tabRep='resumen';
function pintarReportes(){
  if(!rangos.rep) rangos.rep=calcRango('hoy');
  const r=rangos.rep, s=resumen(r), todas=D.ventas.filter(v=>enRango(v.fecha,r));
  const agg={};
  s.ventas.forEach(v=>v.items.forEach(it=>{ const a=agg[it.nombre]||(agg[it.nombre]={n:it.nombre,cant:0,monto:0,gan:0}); a.cant+=it.cant; a.monto+=it.cant*it.precio; a.gan+=it.cant*(it.precio-(it.costo||0)); }));
  const top=Object.values(agg).sort((a,b)=>b.cant-a.cant).slice(0,10), max=top[0]?top[0].cant:1;
  const sinCosto=D.productos.filter(p=>!p.costo).length;
  const corto = r.desde===r.hasta;
  $('#p-reportes').innerHTML=`
    <div class="pagina-cab"><h1>Reportes</h1>${rangoHTML('rep','hoy')}</div>
    ${sinCosto?`<div class="aviso alerta">⚠️ ${sinCosto} producto(s) no tienen costo; su ganancia aparece completa. Ponles costo en Inventario o regístralos con una Compra.</div>`:''}
    <div class="kpis">
      <div class="kpi dest"><div class="l">Ventas</div><div class="v">${fmt(s.total)}</div><div class="s">${s.ventas.length} ventas</div></div>
      <div class="kpi"><div class="l">Costo de lo vendido</div><div class="v">${fmt(s.costo)}</div></div>
      <div class="kpi ${s.bruta>=0?'verde':'rojo'}"><div class="l">Ganancia bruta</div><div class="v">${fmt(s.bruta)}</div><div class="s">margen ${pct(s.bruta,s.total)}%</div></div>
      <div class="kpi"><div class="l">Gastos</div><div class="v">${fmt(s.tGastos)}</div></div>
      <div class="kpi ${s.neta>=0?'verde':'rojo'}"><div class="l">Ganancia neta</div><div class="v">${fmt(s.neta)}</div><div class="s">lo que te queda</div></div>
    </div>
    <div class="kpis">
      <div class="kpi"><div class="l">Efectivo</div><div class="v">${fmt(s.efectivo)}</div></div>
      <div class="kpi"><div class="l">Tarjeta</div><div class="v">${fmt(s.tarjeta)}</div></div>
      <div class="kpi"><div class="l">Transferencia</div><div class="v">${fmt(s.transferencia)}</div></div>
      <div class="kpi"><div class="l">Compras a proveedores</div><div class="v">${fmt(s.tCompras)}</div><div class="s">${s.compras.length} compras</div></div>
    </div>
    <div class="dos-col">
      <div class="tarjeta"><h3>Productos más vendidos</h3>
        ${top.length?top.map((t,i)=>`<div class="top-fila"><div class="t"><span>${i+1}. ${esc(t.n)}</span><span>${t.cant} u <small>· ${fmt(t.monto)} · gana ${fmt(t.gan)}</small></span></div><div class="barra-top" style="width:${Math.max(4,t.cant/max*100)}%"></div></div>`).join(''):'<div class="vacio">Sin ventas en este periodo.</div>'}
      </div>
      <div class="tarjeta">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;gap:8px"><h3 style="margin:0">Ventas</h3><button class="btn sec chico" id="exportCsv">Exportar a Excel</button></div>
        <table class="tabla"><thead><tr><th>#</th><th>${corto?'Hora':'Fecha'}</th><th>Pago</th><th class="der">Total</th><th></th></tr></thead><tbody>
        ${todas.length?todas.slice().reverse().map(v=>`<tr class="${v.anulada?'anulada':''}"><td>${pad(v.num)}</td><td>${corto?hora(v.fecha):fechaLarga(v.fecha)}</td><td>${METODOS[v.metodo]}</td><td class="der">${fmt(v.total)}</td>
          <td class="acc"><button class="btn sec chico" data-ver="${v.id}">Ver</button>${v.anulada?'':`<button class="btn peligro chico" data-anu="${v.id}">Anular</button>`}</td></tr>`).join(''):'<tr><td colspan="5" class="vacio">Sin ventas en este periodo.</td></tr>'}
        </tbody></table></div>
    </div>`;
  ligarRango('rep',pintarReportes);
  $$('[data-ver]').forEach(b=>b.onclick=()=>mostrarTicket(D.ventas.find(v=>v.id===b.dataset.ver),false));
  $$('[data-anu]').forEach(b=>b.onclick=async()=>{ if(await anularVenta(D.ventas.find(v=>v.id===b.dataset.anu))) refrescar(); });
  $('#exportCsv').onclick=()=>{
    if(!todas.length){ toast('No hay ventas para exportar'); return; }
    const q=x=>'"'+String(x).replace(/"/g,'""')+'"';
    const filas=[['Ticket','Fecha','Hora','Producto','Cantidad','Precio','Costo','Subtotal','Ganancia','Pago','Cliente','NIT/DUI','NRC','Estado'].join(',')];
    todas.forEach(v=>v.items.forEach(it=>filas.push([pad(v.num),diaKey(v.fecha),hora(v.fecha),q(it.nombre),it.cant,dec(it.precio),dec(it.costo||0),dec(it.cant*it.precio),dec(it.cant*(it.precio-(it.costo||0))),METODOS[v.metodo],q(v.cliente||''),q(v.nit||''),q(v.nrc||''),v.anulada?'Anulada':'OK'].join(','))));
    const url=URL.createObjectURL(new Blob(['\ufeff'+filas.join('\r\n')],{type:'text/csv;charset=utf-8'}));
    descargar(url,`ventas_${r.desde}_a_${r.hasta}.csv`); setTimeout(()=>URL.revokeObjectURL(url),5000);
  };
}

/* =====================================================================
   AJUSTES
   ===================================================================== */
function pintarAjustes(){
  const c=D.config;
  $('#p-ajustes').innerHTML=`<div class="pagina-cab"><h1>Ajustes</h1></div>
    <div class="ajustes">
      <div>
        <div class="tarjeta" style="margin-bottom:16px"><h3>Negocio y ticket</h3>
          <div class="campo"><label>Nombre comercial</label><input id="cfNegocio" value="${esc(c.negocio)}"></div>
          <div class="fila"><div class="campo"><label>Teléfono</label><input id="cfTelefono" inputmode="tel" value="${esc(c.telefono)}"></div>
            <div class="campo"><label>Ancho del papel</label><select id="cfAncho"><option value="58" ${c.ancho==58?'selected':''}>58 mm</option><option value="80" ${c.ancho==80?'selected':''}>80 mm</option></select></div></div>
          <div class="campo"><label>Dirección</label><input id="cfDireccion" value="${esc(c.direccion)}"></div>
          <div class="campo"><label>Mensaje al pie del ticket</label><input id="cfPie" value="${esc(c.pie)}"></div>
        </div>
        <div class="tarjeta" style="margin-bottom:16px"><h3>Datos fiscales (para facturación electrónica)</h3>
          <p style="margin:-6px 0 14px;font-weight:600;color:var(--cafe-claro);line-height:1.4">Se guardan para cuando conectemos el sistema con Hacienda (DTE). Por ahora solo aparecen en el ticket.</p>
          <div class="campo"><label>Razón social</label><input id="cfRazon" value="${esc(c.razonSocial)}" placeholder="Nombre como aparece en Hacienda"></div>
          <div class="fila"><div class="campo"><label>NIT</label><input id="cfNit" inputmode="numeric" value="${esc(c.nit)}"></div><div class="campo"><label>NRC</label><input id="cfNrc" inputmode="numeric" value="${esc(c.nrc)}"></div></div>
          <div class="campo"><label>Giro / actividad económica</label><input id="cfGiro" value="${esc(c.giro)}"></div>
        </div>
        <button class="btn pri bloque" id="guardarCfg">Guardar ajustes</button>
      </div>
      <div>
        <div class="tarjeta" style="margin-bottom:16px"><h3>Ventas</h3><label class="switch"><input type="checkbox" id="cfSinStock" ${c.sinStock?'checked':''}> Permitir vender productos sin existencia</label></div>
        <div class="tarjeta" style="margin-bottom:16px"><h3>Respaldo</h3>
          <p style="margin:0 0 14px;font-weight:600;line-height:1.45">Todo se guarda solo en esta tablet. Haz una copia de seguridad cada semana y guárdala en Google Drive o mándala por WhatsApp.</p>
          <div class="acciones"><button class="btn cafe" id="respaldar">Descargar copia de seguridad</button><button class="btn sec" id="restaurar">Restaurar copia de seguridad</button></div>
          <p style="margin:12px 0 0;font-size:13px;color:var(--cafe-claro);font-weight:600">${c.ultimoRespaldo?'Última copia: '+fechaLarga(c.ultimoRespaldo):'Aún no has hecho ninguna copia de seguridad.'}</p></div>
        <div class="tarjeta"><h3>Zona de cuidado</h3><button class="btn peligro bloque" id="borrarTodo">Borrar todos los datos</button></div>
      </div>
    </div>`;
  $('#guardarCfg').onclick=()=>{ Object.assign(D.config,{negocio:$('#cfNegocio').value.trim()||'Don Sorbete',telefono:$('#cfTelefono').value.trim(),direccion:$('#cfDireccion').value.trim(),pie:$('#cfPie').value.trim(),ancho:Number($('#cfAncho').value),
      razonSocial:$('#cfRazon').value.trim(),nit:$('#cfNit').value.trim(),nrc:$('#cfNrc').value.trim(),giro:$('#cfGiro').value.trim()}); guardar(); toast('Ajustes guardados'); };
  $('#cfSinStock').onchange=e=>{ D.config.sinStock=e.target.checked; guardar(); };
  $('#respaldar').onclick=()=>{ D.config.ultimoRespaldo=new Date().toISOString(); guardar();
    const url=URL.createObjectURL(new Blob([JSON.stringify(D)],{type:'application/json'})); descargar(url,`respaldo-don-sorbete-${hoyKey()}.json`); setTimeout(()=>URL.revokeObjectURL(url),5000); pintarAjustes(); };
  $('#restaurar').onclick=()=>$('#archivoRespaldo').click();
  $('#borrarTodo').onclick=async()=>{
    if(!await confirmar('¿Borrar TODOS los datos?','Productos, ventas, compras, gastos y cortes. No se puede deshacer.','Continuar',true)) return;
    const t=await dialogo({titulo:'Confirma',mensaje:'Escribe BORRAR para confirmar.',ok:'Borrar todo',peligro:true,campo:{placeholder:'BORRAR'}});
    if(t!=='BORRAR') return; D=estadoInicial(); guardar(); carrito=[]; toast('Datos borrados'); irA('inicio');
  };
}
$('#archivoRespaldo').onchange=async e=>{
  const f=e.target.files[0]; e.target.value=''; if(!f) return;
  try{ const d=JSON.parse(await f.text()); if(!Array.isArray(d.productos)||!Array.isArray(d.ventas)) throw 0;
    if(!await confirmar('¿Restaurar esta copia?',`Tiene ${d.productos.length} productos y ${d.ventas.length} ventas. Se reemplazarán los datos actuales.`,'Restaurar',true)) return;
    D=migrar(d); guardar(); carrito=[]; toast('Copia restaurada'); refrescar();
  }catch(_){ toast('Ese archivo no es una copia de seguridad válida'); }
};

/* ---------- Inicio ---------- */
$('#modalFondo').addEventListener('click',e=>{ if(e.target.id==='modalFondo') cerrarModal(); });
irA('inicio');
if('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(()=>{});
