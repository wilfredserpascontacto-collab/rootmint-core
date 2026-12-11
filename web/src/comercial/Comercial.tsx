import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { NavLink, Link, Route, Routes, useNavigate, useParams, useLocation } from "react-router-dom";
import { api, llaveDeGuardado, olvidarLlave, money, date, number, statuses, cents, centsOrNull, type Customer, type Item, type Profile, type Quote, type Renglon, type Precio, type NotaPlata, type Factura, type PorFacturar, TIPO_FACTURA, numeroFactura, MOTIVO_INV, type Existencia, type MovimientoInv, type QueProducir, type Orden, ESTADO_ORDEN } from "./api";
import { useModulos } from "../acceso/modulos";
import { useData, ErrorBox, State, Empty, Badge, Header, Field, Modal } from "./piezas";
import { Instalaciones, FichaInstalacion } from "./Instalaciones";
import { GarantiasQueVencen } from "./Garantias";
import { CobrosFactura, EstadoCuentaCliente, PorCobrarPantalla } from "./Cobros";
import { Pedidos, PedidoNuevo, FichaPedido, PedidoDeCotizacion } from "./Pedidos";
import { Despachos, DespachoNuevo, FichaDespacho, Despachar } from "./Despachos";
import { Financiamientos, FinanciamientoNuevo, FichaFinanciamiento, EstadoCuentaFinanciamiento } from "./Financiamiento";
import "./comercial.css";

function Customers() {
 const {data,error,reload}=useData<Customer[]>("/customers"); const [search,setSearch]=useState("");const [filter,setFilter]=useState("all"); const [editing,setEditing]=useState<Partial<Customer>|null>(null); const [failure,setFailure]=useState("");const [busy,setBusy]=useState(false);
 const save=async(e:FormEvent<HTMLFormElement>)=>{e.preventDefault();if(busy)return;setBusy(true);setFailure("");const f=new FormData(e.currentTarget);const body=Object.fromEntries([...f].filter(([k,v])=>k!=="email"||v!==""));try{await api(editing?.id?"/customers/"+editing.id:"/customers",editing?.id?"PATCH":"POST",body);setEditing(null);reload()}catch(e){setFailure((e as Error).message)}finally{setBusy(false)}};
 const rows=data?.filter(c=>(filter==="all"||c.stage===filter)&&[c.name,c.email,c.phone,c.nit].some(v=>v?.toLowerCase().includes(search.toLowerCase())));
 return <><Header title="Clientes y prospectos" subtitle="Una relación, todo su historial." action={<button className="c-primary" onClick={()=>{setFailure("");setEditing({stage:"prospect",type:"company"})}}>+ Nuevo contacto</button>}/>
 <div className="c-toolbar"><input aria-label="Buscar clientes" placeholder="Buscar por nombre, teléfono o NIT…" value={search} onChange={e=>setSearch(e.target.value)}/><select aria-label="Tipo de relación" value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">Todos los contactos</option><option value="prospect">Prospectos</option><option value="customer">Clientes</option></select><span>{data?.length??0} registros</span></div>
 <State error={error}/>{!data&&!error?<p>Cargando contactos…</p>:<div className="c-card c-scroll"><table><thead><tr><th>Nombre / razón social</th><th>Relación</th><th>Contacto</th><th>Identificación</th><th></th></tr></thead><tbody>{rows?.map(c=><tr key={c.id}><td><Link to={c.id}><strong>{c.name}</strong></Link><small>{c.type==="company"?"Empresa":"Persona"}</small></td><td><Badge status={c.stage}/></td><td>{c.phone||"—"}<small>{c.email}</small></td><td>{c.nit||"—"}</td><td><button className="c-link" onClick={()=>{setFailure("");setEditing(c)}}>Editar</button></td></tr>)}</tbody></table>{!rows?.length&&<Empty title={search?"Sin coincidencias":"Empieza por una relación"}>Registra un prospecto o cliente para preparar su primera cotización.</Empty>}</div>}
 {editing&&<Modal title={editing.id?"Editar contacto":"Nuevo contacto"} close={()=>setEditing(null)}><form onSubmit={save}><div className="c-form-grid"><Field label="Nombre o razón social" wide><input name="name" defaultValue={editing.name} required autoFocus maxLength={160}/></Field><Field label="Relación"><select name="stage" defaultValue={editing.stage}><option value="prospect">Prospecto</option><option value="customer">Cliente</option></select></Field><Field label="Tipo"><select name="type" defaultValue={editing.type}><option value="company">Empresa</option><option value="person">Persona</option></select></Field>{[["phone","Teléfono"],["email","Correo electrónico"],["nit","NIT"],["nrc","NRC"]].map(([key,label])=><Field key={key} label={label!}><input name={key} type={key==="email"?"email":"text"} defaultValue={editing[key as keyof Customer] as string??""}/></Field>)}<Field label="Dirección" wide><input name="address" defaultValue={editing.address??""}/></Field><Field label="Notas de seguimiento" wide><textarea name="notes" defaultValue={editing.notes??""} rows={3}/></Field></div><ErrorBox message={failure}/><div className="c-actions"><button type="button" onClick={()=>setEditing(null)}>Cancelar</button><button className="c-primary" disabled={busy}>{busy?"Guardando…":"Guardar contacto"}</button></div></form></Modal>}
 </>;
}
/**
 * Una celda que se edita en el lugar, como en una hoja de cálculo.
 *
 * Esta es la forma de editar de todo el módulo, y por eso vive suelta: el
 * formato lo pone el sistema —dinero con dos decimales, días enteros, fechas—
 * y el contenido lo pone la persona. Se hace clic, se escribe, se sale del
 * campo y quedó guardado. No hay botón de «editar», no hay botón de «guardar»
 * y no hay ventana que se abra encima.
 *
 * Vacío significa vacío, no cero. Un límite de crédito en blanco es «todavía
 * no se ha hablado», que no es lo mismo que «no se le fía nada», y el sistema
 * avisa distinto en cada caso.
 */
function Celda({valor,formato="texto",vacio="—",onGuardar,ancho}:{valor:string|number|null|undefined;formato?:"texto"|"parrafo"|"dinero"|"entero"|"fecha";vacio?:string;onGuardar:(v:string)=>Promise<void>;ancho?:number}){
 const [editando,setEditando]=useState(false);
 const [texto,setTexto]=useState("");
 const [guardando,setGuardando]=useState(false);
 const [error,setError]=useState("");

 const crudo=()=>{
  if(valor===null||valor===undefined||valor==="")return "";
  if(formato==="dinero")return (Number(valor)/100).toFixed(2);
  if(formato==="fecha")return new Date(String(valor)).toISOString().slice(0,10);
  return String(valor);
 };
 const mostrado=()=>{
  if(valor===null||valor===undefined||valor==="")return null;
  if(formato==="dinero")return money(Number(valor));
  if(formato==="entero")return String(valor);
  if(formato==="fecha")return date(String(valor));
  return String(valor);
 };

 async function terminar(){
  if(guardando)return;
  setGuardando(true);setError("");
  try{ await onGuardar(texto.trim()); setEditando(false); }
  catch(e){ setError((e as Error).message); }
  finally{ setGuardando(false); }
 }

 if(!editando){
  const v=mostrado();
  return <button type="button" className={v?"c-celda":"c-celda vacia"} style={ancho?{minWidth:ancho}:undefined} onClick={()=>{setTexto(crudo());setError("");setEditando(true)}} title="Clic para editar">{v??vacio}</button>;
 }

 const comun={
  autoFocus:true,
  value:texto,
  disabled:guardando,
  onChange:(e:{target:{value:string}})=>setTexto(e.target.value),
  onBlur:terminar,
 };
 return <span className="c-celda-edit" style={ancho?{minWidth:ancho}:undefined}>
  {formato==="parrafo"
   ? <textarea {...comun} rows={3} onKeyDown={e=>{if(e.key==="Escape"){e.preventDefault();setEditando(false)}}}/>
   : <input {...comun} type={formato==="fecha"?"date":"text"} inputMode={formato==="dinero"||formato==="entero"?"decimal":undefined}
      onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();(e.target as HTMLInputElement).blur()}if(e.key==="Escape"){e.preventDefault();setEditando(false)}}}/>}
  {error&&<small className="c-celda-error">{error}</small>}
 </span>;
}

/**
 * La parte de plata del expediente: crédito, precios propios y notas.
 *
 * Lo que no está acá, a propósito, es el saldo. El saldo no se escribe: se
 * calcula sumando cargos y restando abonos, y ese módulo todavía no existe.
 * Poner una casilla para teclearlo sería el día que el número deje de
 * significar algo.
 */
function FichaFinanciera({cliente,recargarCliente}:{cliente:Customer;recargarCliente:()=>void}){
 const precios=useData<Precio[]>("/customer-prices?customerId="+cliente.id);
 const notas=useData<NotaPlata[]>("/customer-notes?customerId="+cliente.id);
 const items=useData<Item[]>("/catalog-items");
 const [nota,setNota]=useState("");
 const [falla,setFalla]=useState("");

 // Vacío borra el dato en vez de guardar un cero: son cosas distintas.
 const guardarCliente=(campo:string,transformar:(v:string)=>number|null)=>async(v:string)=>{
  await api("/customers/"+cliente.id,"PATCH",{[campo]:v===""?null:transformar(v)});
  recargarCliente();
 };
 const enteroDe=(v:string)=>{const n=Number(v.replace(/[^\d-]/g,""));if(!Number.isFinite(n)||n<0)throw new Error("Escribí un número de días, por ejemplo 30");return Math.round(n)};

 async function agregarNota(){
  const cuerpo=nota.trim(); if(!cuerpo)return;
  setFalla("");
  try{ await api("/customer-notes","POST",{customerId:cliente.id,body:cuerpo}); setNota(""); notas.reload(); }
  catch(e){ setFalla((e as Error).message) }
 }
 async function agregarPrecio(){
  setFalla("");
  try{ await api("/customer-prices","POST",{customerId:cliente.id,description:"Concepto nuevo",unitPriceCents:0}); precios.reload(); }
  catch(e){ setFalla((e as Error).message) }
 }

 return <section className="c-card c-pad c-ficha">
  <div className="c-section-head"><h2>Condiciones y plata</h2><span>Clic en cualquier dato para cambiarlo</span></div>

  <div className="c-credito">
   <div><span className="c-eyebrow">LÍMITE DE CRÉDITO</span>
    <Celda valor={cliente.creditLimitCents} formato="dinero" vacio="Sin definir" ancho={120} onGuardar={guardarCliente("creditLimitCents",v=>cents(v))}/>
    <small>En blanco es «no se ha hablado». Cero es «no se le fía».</small></div>
   <div><span className="c-eyebrow">PLAZO DE PAGO</span>
    <Celda valor={cliente.creditTermDays} formato="entero" vacio="Sin definir" ancho={80} onGuardar={guardarCliente("creditTermDays",enteroDe)}/>
    <small>Días. El que sea: 15, 30, 45.</small></div>
  </div>

  <h3>Precios propios de este cliente</h3>
  <p className="c-ficha-nota">Estos ganan sobre el catálogo al cotizar, y la cotización avisa de dónde salió el precio. Lo que se teclee a mano manda sobre los dos.</p>
  <div className="c-scroll"><table><thead><tr><th>Producto del catálogo</th><th>Concepto</th><th className="c-num">Precio</th><th>Nota</th><th></th></tr></thead><tbody>
   {precios.data?.map(pr=><tr key={pr.id}>
    <td><select value={pr.catalogItemId??""} onChange={async e=>{const it=items.data?.find(v=>v.id===e.target.value);const cambio:Record<string,unknown>={catalogItemId:e.target.value||null};if(it&&pr.description==="Concepto nuevo")cambio.description=it.name;await api("/customer-prices/"+pr.id,"PATCH",cambio);precios.reload()}}><option value="">— suelto, no del catálogo —</option>{items.data?.map(it=><option key={it.id} value={it.id}>{it.code} · {it.name}</option>)}</select></td>
    <td><Celda valor={pr.description} onGuardar={async v=>{if(!v)throw new Error("El concepto no puede quedar vacío.");await api("/customer-prices/"+pr.id,"PATCH",{description:v});precios.reload()}}/></td>
    <td className="c-num"><Celda valor={pr.unitPriceCents} formato="dinero" ancho={90} onGuardar={async v=>{await api("/customer-prices/"+pr.id,"PATCH",{unitPriceCents:cents(v)});precios.reload()}}/></td>
    <td><Celda valor={pr.notes} vacio="Agregar nota" onGuardar={async v=>{await api("/customer-prices/"+pr.id,"PATCH",{notes:v||null});precios.reload()}}/></td>
    <td><button className="c-link" onClick={async()=>{await api("/customer-prices/"+pr.id,"DELETE");precios.reload()}}>Quitar</button></td>
   </tr>)}
  </tbody></table>
  {precios.data?.length===0&&<p className="c-ficha-nota">Todavía no hay precios acordados con este cliente.</p>}</div>
  <button className="c-secondary" onClick={agregarPrecio}>+ Agregar precio acordado</button>

  <h3>Notas de plata</h3>
  <div className="c-nota-nueva">
   <textarea rows={2} value={nota} onChange={e=>setNota(e.target.value)} placeholder="Ej. Pidió prórroga hasta fin de mes. Paga siempre en efectivo."/>
   <button className="c-secondary" onClick={agregarNota} disabled={!nota.trim()}>Anotar</button>
  </div>
  <ErrorBox message={falla||precios.error||notas.error}/>
  <ul className="c-libreta">
   {notas.data?.map(n=><li key={n.id}>
    <Celda valor={n.notedOn} formato="fecha" ancho={110} onGuardar={async v=>{await api("/customer-notes/"+n.id,"PATCH",{notedOn:v});notas.reload()}}/>
    <Celda valor={n.body} formato="parrafo" onGuardar={async v=>{if(!v)throw new Error("La nota no puede quedar vacía.");await api("/customer-notes/"+n.id,"PATCH",{body:v});notas.reload()}}/>
    <button className="c-link" onClick={async()=>{await api("/customer-notes/"+n.id,"DELETE");notas.reload()}}>Quitar</button>
   </li>)}
  </ul>
  {notas.data?.length===0&&<p className="c-ficha-nota">Sin notas todavía. Acá va lo que no cabe en un número.</p>}
 </section>;
}

function CustomerDetail(){
 const {id}=useParams();const c=useData<Customer>("/customers/"+id);const q=useData<Quote[]>("/quotes?customerId="+id);
 return <><Link className="c-back" to="/comercial/clientes">← Clientes y prospectos</Link><Header title={c.data?.name??"Expediente"} subtitle="Información de contacto, condiciones de pago e historial." action={<Link className="c-primary" to={"/comercial/cotizaciones/nueva?cliente="+id}>+ Preparar cotización</Link>}/><ErrorBox message={c.error||q.error}/>{c.data&&<div className="c-detail-grid"><aside className="c-card c-pad"><Badge status={c.data.stage}/><h3>Datos del contacto</h3><p>{c.data.phone||"Sin teléfono"}</p><p>{c.data.email||"Sin correo"}</p><p>{c.data.address||"Sin dirección"}</p><hr/><p>NIT: {c.data.nit||"—"}</p><p>NRC: {c.data.nrc||"—"}</p><h3>Seguimiento</h3><p className="c-pre">{c.data.notes||"Sin notas registradas."}</p></aside><div className="c-expediente"><FichaFinanciera cliente={c.data} recargarCliente={c.reload}/><EstadoCuentaCliente clienteId={c.data.id}/><section className="c-card c-pad"><h2>Cotizaciones</h2><QuoteTable quotes={q.data??[]} customers={c.data?[c.data]:[]}/>{q.data?.length===0&&<Empty title="Historial por comenzar">Las cotizaciones de este contacto aparecerán aquí.</Empty>}</section></div></div>}</>;
}
function Catalog(){
 const {data,error,reload}=useData<Item[]>("/catalog-items");const [search,setSearch]=useState("");
 // Los tipos de bloque de producción, para poder decir cuál es cuál.
 const {tiene}=useModulos();const planta=tiene("bloques");
 const inv=useData<Existencia[]>(planta?"/inventario":"");const [editing,setEditing]=useState<Partial<Item>|null>(null);const [failure,setFailure]=useState("");const [busy,setBusy]=useState(false);
 async function save(e:FormEvent<HTMLFormElement>){e.preventDefault();if(busy)return;setBusy(true);setFailure("");const f=new FormData(e.currentTarget);try{const body={...Object.fromEntries(f),unitPriceCents:cents(String(f.get("price")))};delete (body as Record<string,unknown>).price;const tipoBloque=String(f.get("blockTypeId")??"");delete (body as Record<string,unknown>).blockTypeId;
 const guardado=await api<Item>(editing?.id?"/catalog-items/"+editing.id:"/catalog-items",editing?.id?"PATCH":"POST",body);
 // El enlace va aparte porque toca producción, no el catálogo: si falla, el
 // producto igual se guardó y el error dice exactamente qué quedó pendiente.
 if(planta&&tipoBloque!==(editing?.blockTypeId??"")) await api("/catalog-items/"+guardado.id+"/tipo-bloque","PATCH",{blockTypeId:tipoBloque||null});
 setEditing(null);reload();inv.reload()}catch(e){setFailure((e as Error).message)}finally{setBusy(false)}}
 return <><Header title="Productos y servicios" subtitle="Los precios de partida para tus cotizaciones." action={<button className="c-primary" onClick={()=>{setFailure("");setEditing({type:"product",unit:"unidad"})}}>+ Agregar al catálogo</button>}/><div className="c-toolbar"><input aria-label="Buscar productos" placeholder="Buscar por código o descripción…" value={search} onChange={e=>setSearch(e.target.value)}/><span>{data?.length??0} productos y servicios</span></div><ErrorBox message={error}/><div className="c-card c-scroll"><table><thead><tr><th>Código</th><th>Producto o servicio</th><th>Unidad</th>{planta&&<th>Se fabrica como</th>}<th className="c-num">Precio unitario</th><th></th></tr></thead><tbody>{data?.filter(i=>(i.name+" "+i.code).toLowerCase().includes(search.toLowerCase())).map(i=><tr key={i.id}><td>{i.code}</td><td><strong>{i.name}</strong><small>{i.category|| (i.type==="product"?"Producto":"Servicio")}</small></td><td>{i.unit}</td>{planta&&<td>{inv.data?.find(x=>x.catalogItemId===i.id)?.name??<span className="c-ficha-nota">{i.type==="product"?"sin enlazar":"—"}</span>}</td>}<td className="c-num">{money(i.unitPriceCents)}</td><td><button className="c-link" onClick={()=>{setFailure("");setEditing(i)}}>Editar</button></td></tr>)}</tbody></table>{data?.length===0&&<Empty title="Tu catálogo empieza aquí">Agrega los productos, servicios y otros conceptos que cotizas.</Empty>}</div>
 {editing&&<Modal title={editing.id?"Editar producto":"Agregar al catálogo"} close={()=>setEditing(null)}><form onSubmit={save}><div className="c-form-grid"><Field label="Código"><input name="code" defaultValue={editing.code} required autoFocus/></Field><Field label="Tipo"><select name="type" defaultValue={editing.type}><option value="product">Producto</option><option value="service">Servicio</option></select></Field><Field label="Nombre" wide><input name="name" defaultValue={editing.name} required/></Field><Field label="Unidad"><input name="unit" defaultValue={editing.unit} required/></Field><Field label="Precio unitario antes de impuestos (USD)"><input name="price" type="number" min="0" max="1000000" step="0.01" required defaultValue={((editing.unitPriceCents??0)/100).toFixed(2)}/></Field><Field label="Categoría" wide><input name="category" defaultValue={editing.category??""}/></Field>
{planta&&<Field label="¿Qué bloque es, en producción?" wide><select name="blockTypeId" defaultValue={editing.blockTypeId??""}>
 <option value="">No es un bloque que se fabrique acá</option>
 {inv.data?.map(t=><option key={t.blockTypeId} value={t.blockTypeId} disabled={Boolean(t.catalogItemId)&&t.catalogItemId!==editing.id}>{t.name}{t.catalogItemId&&t.catalogItemId!==editing.id?" · ya enlazado":""}</option>)}
</select></Field>}</div>
{planta&&<p className="c-ficha-nota">Enlazarlo es lo que permite que una cotización sepa si lo que el cliente pide ya está en el patio. La mano de obra, el flete y todo lo que no se fabrica se dejan sin enlazar.</p>}<ErrorBox message={failure}/><div className="c-actions"><button type="button" onClick={()=>setEditing(null)}>Cancelar</button><button className="c-primary" disabled={busy}>{busy?"Guardando…":"Guardar producto"}</button></div></form></Modal>}</>;
}
function QuoteTable({quotes,customers}:{quotes:Quote[];customers:Customer[]}){
 return <div className="c-scroll"><table><thead><tr><th>Cotización / cliente</th><th>Fecha</th><th>Estado</th><th className="c-num">Total</th><th></th></tr></thead><tbody>{[...quotes].sort((a,b)=>b.number-a.number).map(q=><tr key={q.id}><td><Link to={"/comercial/cotizaciones/"+q.id}><strong>{number(q.number)}</strong></Link><small>{q.customerSnapshot?.name??customers.find(c=>c.id===q.customerId)?.name??"Cliente"}</small></td><td>{date(q.issueDate)}</td><td><Badge status={q.status}/></td><td className="c-num"><strong>{money(q.totalCents)}</strong></td><td><Link className="c-link" to={"/comercial/cotizaciones/"+q.id}>Ver →</Link></td></tr>)}</tbody></table></div>
}
function Quotes(){
 const q=useData<Quote[]>("/quotes");const c=useData<Customer[]>("/customers");const [filter,setFilter]=useState("all"); const [search,setSearch]=useState("");
 const rows=q.data?.filter(q=>(filter==="all"||q.status===filter)&&(number(q.number)+" "+(q.customerSnapshot?.name??c.data?.find(c=>c.id===q.customerId)?.name??"")).toLowerCase().includes(search.toLowerCase()))??[];
 return <><Header title="Cotizaciones" subtitle="Prepara propuestas claras y da seguimiento a cada oportunidad." action={<Link className="c-primary" to="nueva">+ Nueva cotización</Link>}/><div className="c-toolbar"><input aria-label="Buscar cotizaciones" placeholder="Buscar cotización o cliente…" value={search} onChange={e=>setSearch(e.target.value)}/><select aria-label="Estado de cotización" value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">Todos los estados</option>{Object.entries(statuses).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></div><ErrorBox message={q.error||c.error}/><section className="c-card"><QuoteTable quotes={rows} customers={c.data??[]}/>{q.data&&!rows.length&&<Empty title="Todo comienza con una buena propuesta">Crea una cotización con tu cliente, productos y condiciones.</Empty>}</section></>;
}
/**
 * Preparar una cotización nueva, o corregir una que ya existe.
 *
 * Es la misma pantalla para las dos cosas a propósito. Antes solo sabía crear,
 * y corregir un precio mal tecleado obligaba a archivar la cotización entera y
 * volver a escribir las doce partidas. Un borrador que no se puede corregir no
 * es un borrador.
 *
 * El precio de cada renglón vive como texto mientras se edita, no como número.
 * Antes se convertía en cada tecla y el error se descartaba en silencio: quien
 * escribía tres decimales veía el campo congelarse sin explicación. Ahora lo
 * que se escribe se conserva tal cual y el aviso aparece debajo del renglón.
 */
function QuoteEditor(){
 const {id}=useParams();
 const corrigiendo=Boolean(id);
 const existente=useData<Quote>(id?"/quotes/"+id:"");
 const customers=useData<Customer[]>("/customers");const items=useData<Item[]>("/catalog-items");const profile=useData<Profile>("/business-profile");
 const navigate=useNavigate();
 const [renglones,setRenglones]=useState<Renglon[]>([{description:"",quantity:1,precio:"0.00"}]);
 const [tax,setTax]=useState(13);
 // El cliente es estado, no `defaultValue`: la lista de clientes llega después
 // del primer dibujado, y un `defaultValue` que apunta a una opción que todavía
 // no existe deja el select en blanco. El formulario entonces no se enviaba y
 // no explicaba por qué — el navegador bloquea en silencio un campo requerido
 // que está vacío.
 const [clienteId,setClienteId]=useState(()=>new URLSearchParams(location.hash.split("?")[1]).get("cliente")??"");
 const [failure,setFailure]=useState("");const [busy,setBusy]=useState(false);const [sembrado,setSembrado]=useState(false);

 // La cotización existente siembra el formulario una sola vez; después manda
 // lo que la persona esté escribiendo.
 useEffect(()=>{
  const q=existente.data; if(!q||sembrado) return;
  setRenglones((q.lines??[]).map(l=>({catalogItemId:l.catalogItemId??undefined,description:l.description,quantity:l.quantity,precio:(l.unitPriceCents/100).toFixed(2),tocado:true})));
  setTax((q.taxRateMilli??0)/1000);
  setClienteId(q.customerId);
  setSembrado(true);
 },[existente.data,sembrado]);

 // Los precios que este cliente tiene acordados. Se aplican al elegir del
 // catálogo y se dicen en voz alta, para que el total en vivo sea el de verdad
 // y no una cifra que cambia recién al guardar.
 const acuerdos=useData<Precio[]>(clienteId?"/customer-prices?customerId="+clienteId:"");
 const acuerdoDe=(catalogItemId?:string)=>acuerdos.data?.find(a=>a.catalogItemId===catalogItemId);
 // Los acuerdos del cliente llegan por la red, así que pueden aparecer después
 // de que la persona ya eligió el producto. Cuando lleguen, corrigen los
 // renglones que nadie escribió a mano — sin esto, elegir cliente y producto
 // demasiado rápido dejaba el precio del catálogo sin decir una palabra.
 useEffect(()=>{
  if(!acuerdos.data) return;
  setRenglones(old=>old.map(r=>{
   if(r.tocado||!r.catalogItemId) return r;
   const ac=acuerdos.data!.find(a=>a.catalogItemId===r.catalogItemId);
   return ac?{...r,precio:(ac.unitPriceCents/100).toFixed(2)}:r;
  }));
 },[acuerdos.data]);
 const precios=renglones.map(r=>centsOrNull(r.precio));
 const subtotal=renglones.reduce((s,r,i)=>s+r.quantity*(precios[i]??0),0);
 const taxCents=Math.round(subtotal*tax/100);
 function change(i:number,patch:Partial<Renglon>){setRenglones(old=>old.map((r,j)=>j===i?{...r,...patch}:r))}

 async function save(e:FormEvent<HTMLFormElement>){
  e.preventDefault(); if(busy) return; setFailure("");
  // El aviso dice cuál partida, no «alguna»: con doce renglones, «revisá las
  // partidas» manda a buscar a ciegas.
  const malas=renglones.map((r,i)=>({n:i+1,ok:Boolean(r.description.trim())&&Number.isFinite(r.quantity)&&r.quantity>0&&precios[i]!==null})).filter(x=>!x.ok);
  if(malas.length){setFailure(`Revisá ${malas.length===1?"la partida":"las partidas"} ${malas.map(m=>m.n).join(", ")}: falta la descripción, la cantidad o el precio está mal escrito.`);return}
  setBusy(true);
  const f=new FormData(e.currentTarget);
  const lines=renglones.map((r,i)=>({catalogItemId:r.catalogItemId,description:r.description,quantity:r.quantity,unitPriceCents:precios[i] as number}));
  try{
   const cuerpo={...Object.fromEntries(f),validityDays:Number(f.get("validityDays")),taxRatePercent:tax,lines};
   const alcance="cotizacion-nueva";
   const q=corrigiendo
    ? await api<Quote>("/quotes/"+id,"PATCH",cuerpo)
    : await api<Quote>("/quotes","POST",cuerpo,llaveDeGuardado(alcance));
   if(!corrigiendo) olvidarLlave(alcance);
   navigate("/comercial/cotizaciones/"+q.id,{state:{avisos:q.avisos??[]}});
  }catch(e){setFailure((e as Error).message)}finally{setBusy(false)}
 }

 const q=existente.data;
 if(corrigiendo&&!q) return <><ErrorBox message={existente.error}/>{!existente.error&&<p>Cargando la cotización…</p>}</>;

 return <><Link className="c-back" to={q?"/comercial/cotizaciones/"+q.id:"/comercial/cotizaciones"}>← {q?"Volver a la cotización":"Cotizaciones"}</Link>
 <Header title={q?"Corregir "+number(q.number):"Nueva cotización"} subtitle={q?"Lo que cambies reemplaza a lo anterior. Queda registrado quién y cuándo.":"Precios y datos quedarán guardados con esta propuesta."}/>
 {q&&q.status!=="draft"&&<div className="c-aviso" role="status">Esta cotización ya está «{statuses[q.status]}». Se puede corregir igual, pero si el cliente ya recibió la anterior conviene volvérsela a enviar.</div>}
 <ErrorBox message={customers.error||items.error||profile.error}/>
 <form onSubmit={save} className="c-editor"><div><section className="c-card c-pad"><h2>01 · Cliente y proyecto</h2><div className="c-form-grid"><Field label="Cliente o prospecto" wide><select name="customerId" required value={clienteId} onChange={e=>setClienteId(e.target.value)}><option value="">Selecciona un contacto</option>{customers.data?.filter(c=>c.active||c.id===q?.customerId).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></Field><Field label="Nombre del proyecto" wide><input name="description" defaultValue={q?.description??""} placeholder="Ej. Suministro de ladrillos · Residencial Las Palmas"/></Field><Field label="Lugar de entrega" wide><input name="workLocation" defaultValue={q?.workLocation??""} placeholder="Dirección de la obra o punto de retiro"/></Field><Field label="Vigencia (días)"><input name="validityDays" type="number" defaultValue={q?.validityDays??15} min={1} max={365} required/></Field></div>{customers.data?.length===0&&<p>Primero <Link to="/comercial/clientes">registra un contacto</Link>.</p>}{q&&q.status!=="draft"&&<p style={{fontSize:13}}>El cliente no se puede cambiar en una cotización que ya salió. Si está equivocado, archivala y creá una nueva.</p>}</section>

 <section className="c-card c-pad"><div className="c-section-head"><h2>02 · Productos y servicios</h2><span>{renglones.length} partidas</span></div>{renglones.map((r,i)=><div className="c-line-editor" key={i}><div className="c-line-top"><strong>Partida {i+1}</strong><button type="button" className="c-link" disabled={renglones.length===1} onClick={()=>setRenglones(renglones.filter((_,j)=>j!==i))}>Quitar</button></div><Field label="Seleccionar del catálogo"><select aria-label={"Producto partida "+(i+1)} value={r.catalogItemId??""} onChange={e=>{const it=items.data?.find(v=>v.id===e.target.value);const ac=it?acuerdoDe(it.id):undefined;change(i,it?{catalogItemId:it.id,description:it.name+" · "+it.unit,precio:((ac?.unitPriceCents??it.unitPriceCents)/100).toFixed(2),tocado:false}:{catalogItemId:undefined,tocado:false})}}><option value="">Concepto personalizado</option>{items.data?.filter(v=>v.active).map(it=><option key={it.id} value={it.id}>{it.code} · {it.name}</option>)}</select></Field><div className="c-form-grid"><Field label="Descripción" wide><input aria-label={"Descripción partida "+(i+1)} value={r.description} onChange={e=>change(i,{description:e.target.value})} required/></Field><Field label="Cantidad (unidades enteras)"><input aria-label={"Cantidad partida "+(i+1)} type="number" min={1} max={1000000} step={1} value={r.quantity} onChange={e=>change(i,{quantity:Number(e.target.value)})} required/></Field><Field label="Precio unitario (USD)"><input aria-label={"Precio partida "+(i+1)} type="text" inputMode="decimal" value={r.precio} onChange={e=>change(i,{precio:e.target.value,tocado:true})} required/></Field></div>{precios[i]===null&&r.precio.trim()!==""&&<p className="c-error" style={{margin:"0 0 10px"}}>No se entiende «{r.precio}» como precio. Escribí solo el número, por ejemplo 0.65</p>}{(()=>{const ac=acuerdoDe(r.catalogItemId);const cat=items.data?.find(v=>v.id===r.catalogItemId);return ac&&cat&&ac.unitPriceCents!==cat.unitPriceCents?<p className="c-ficha-nota" style={{margin:"0 0 10px"}}>Precio acordado con este cliente: {money(ac.unitPriceCents)} · catálogo {money(cat.unitPriceCents)}</p>:null})()}<div className="c-line-total">{money(r.quantity*(precios[i]??0))}</div></div>)}<button type="button" className="c-secondary" onClick={()=>setRenglones([...renglones,{description:"",quantity:1,precio:"0.00"}])}>+ Agregar partida</button></section>

 <section className="c-card c-pad"><h2>03 · Condiciones</h2><Field label="Condiciones de pago y entrega">{(profile.data||q)&&<textarea name="terms" rows={4} defaultValue={q?(q.terms??""):profile.data?.terms} placeholder="Forma de pago, entrega, transporte y exclusiones…"/>}</Field><Field label="Observaciones de la propuesta"><textarea name="notes" rows={2} defaultValue={q?.notes??""}/></Field></section></div>

 <aside><div className="c-card c-pad c-summary"><span className="c-eyebrow">RESUMEN DE PROPUESTA</span><h2>Importe de la cotización</h2><dl><div><dt>Subtotal</dt><dd>{money(subtotal)}</dd></div></dl><Field label="Impuesto (%)"><input type="number" min={0} max={100} step=".01" value={tax} onChange={e=>setTax(Number(e.target.value))} required/></Field><dl><div><dt>Impuesto</dt><dd>{money(taxCents)}</dd></div><div className="c-grand"><dt>Total</dt><dd>{money(subtotal+taxCents)}</dd></div></dl><ErrorBox message={failure}/><button className="c-primary" disabled={busy||!customers.data?.length}>{busy?"Guardando…":corrigiendo?"Guardar cambios":"Guardar cotización"}</button><p>{corrigiendo?"Reemplaza lo que había. La cotización conserva su número.":"Se guardará como borrador. Luego podrás revisar e imprimir la propuesta."}</p><small>Documento comercial. No es un DTE.</small></div></aside></form></>;
}
/**
 * Todos los estados a los que se puede mover una cotización.
 *
 * Se ofrecen siempre todos menos el actual, no solo «el siguiente». Quien se
 * equivocó de botón tiene que ver, en la misma barra y sin buscar, cómo
 * deshacerlo. Un estado que solo se puede corregir llamando al programador
 * no está corregido.
 */
const ACCIONES:Record<string,string>={draft:"Volver a borrador",sent:"Marcar como emitida",accepted:"Registrar aceptación",rejected:"Registrar rechazo",expired:"Marcar vencida"};
/** El curso natural va primero; las correcciones existen pero no encabezan. */
const CURSO_NATURAL:Record<string,string[]>={draft:["sent"],sent:["accepted","rejected","expired"],accepted:[],rejected:[],expired:[]};
function QuoteDetail(){
 const {id}=useParams();const q=useData<Quote>("/quotes/"+id);const navigate=useNavigate();
 const recienGuardado=(useLocation().state as {avisos?:string[]}|null)?.avisos??[];
 const [failure,setFailure]=useState("");const [busy,setBusy]=useState(false);const [avisos,setAvisos]=useState<string[]>(recienGuardado);const [confirmando,setConfirmando]=useState(false);
 // Lo que falta facturar, renglón por renglón. Una obra se entrega por partes.
 const pf=useData<{lines:PorFacturar[]}>("/quotes/"+id+"/por-facturar");
 // Lo que pidieron en la reunión: que la cotización sepa si ya está fabricado.
 const planta=useModulos().tiene("bloques");
 const qp=useData<{lines:QueProducir[];avisos:string[]}>(planta?"/quotes/"+id+"/que-producir":"");
 // Y si ya se le mandó fabricar a la planta, con qué orden y cómo va.
 const od=useData<Orden[]>(planta?"/ordenes?estado=todas&quoteId="+id:"");
 const [avisosOrden,setAvisosOrden]=useState<string[]>([]);
 const ordenViva=(od.data??[]).find(o=>o.status==="pendiente"||o.status==="en_proceso")??null;
 const hayQueProducir=(qp.data?.lines??[]).some(l=>(l.hayQueProducir??0)>0);
 /**
  * Pasar la cotización a producción.
  *
  * El servidor decide qué entra en la orden: descuenta lo que ya hay en el
  * patio y lo que otras órdenes abiertas prometieron. Esta pantalla no repite
  * esa cuenta, porque dos lugares que calculan lo mismo terminan calculándolo
  * distinto.
  */
 async function pasarAProduccion(){
  if(busy)return;setBusy(true);setFailure("");setAvisosOrden([]);
  try{const o=await api<Orden>("/ordenes/desde-cotizacion","POST",{quoteId:id});setAvisosOrden(o.avisos??[]);od.reload();qp.reload()}
  catch(e){setFailure((e as Error).message)}
  finally{setBusy(false)}
 }
 const falta=(pf.data?.lines??[]).filter(l=>l.pendiente>0);
 const algoFacturado=(pf.data?.lines??[]).some(l=>l.facturado>0);
 async function facturar(){
  if(busy)return;setBusy(true);setFailure("");
  const alcance="factura-cotizacion-"+id;
  try{const f=await api<Factura>("/invoices","POST",{quoteId:id},llaveDeGuardado(alcance));olvidarLlave(alcance);navigate("/comercial/facturas/"+f.id,{state:{avisos:f.avisos}})}
  catch(e){setFailure((e as Error).message);setBusy(false)}
 }
 async function status(value:string){if(busy)return;setBusy(true);setFailure("");try{const r=await api<Quote&{avisos?:string[]}>("/quotes/"+id+"/status","PATCH",{status:value});setAvisos(r.avisos??[]);q.reload()}catch(e){setFailure((e as Error).message)}finally{setBusy(false)}}
 // Sin setBusy(false) al salir bien: la pantalla ya se fue.
 async function archivar(){if(busy)return;setBusy(true);setFailure("");try{await api("/quotes/"+id,"DELETE");navigate("/comercial/cotizaciones")}catch(e){setFailure((e as Error).message);setBusy(false);setConfirmando(false)}}
 const quote=q.data;if(!quote)return <><ErrorBox message={q.error}/>{!q.error&&<p>Cargando cotización…</p>}</>;
 const naturales=CURSO_NATURAL[quote.status]??[];
 const opciones=[...naturales,...Object.keys(ACCIONES).filter(k=>k!==quote.status&&!naturales.includes(k))];
 const customer=quote.customerSnapshot;const business=quote.businessSnapshot;
 const expires=new Date(quote.issueDate);expires.setUTCDate(expires.getUTCDate()+quote.validityDays);
 return <><div className="c-no-print"><Link className="c-back" to="/comercial/cotizaciones">← Cotizaciones</Link><Header title={number(quote.number)} subtitle={quote.description||"Propuesta comercial"} action={<button className="c-primary" onClick={()=>window.print()}>Imprimir / guardar PDF</button>}/><div className="c-statusbar"><Badge status={quote.status}/><Link className="c-primary" to={"/comercial/cotizaciones/"+quote.id+"/editar"}>Corregir</Link>{opciones.map(k=><button key={k} className={naturales.length===1&&naturales[0]===k?"c-primary":""} disabled={busy} onClick={()=>status(k)}>{ACCIONES[k]}</button>)}{confirmando?<span className="c-confirmar">¿Archivar {number(quote.number)}?<button disabled={busy} onClick={archivar}>Sí, archivar</button><button disabled={busy} onClick={()=>setConfirmando(false)}>No</button></span>:<button disabled={busy} onClick={()=>setConfirmando(true)}>Archivar</button>}{falta.length>0&&<button className={quote.status==="accepted"?"c-primary":""} disabled={busy} onClick={facturar}>{algoFacturado?"Facturar lo que falta":"Facturar"}</button>}<span>El envío al cliente se realiza fuera del sistema.</span></div>
 <PedidoDeCotizacion quoteId={id!}/>
 {qp.data&&qp.data.lines.some(l=>l.esProducible||l.sinEnlazar)&&<section className="c-card c-pad" style={{marginTop:12}}>
  <h3>Para poder entregar esto</h3>
  <div className="c-scroll"><table><thead><tr><th>Producto</th><th className="c-num">Pedido</th><th className="c-num">En el patio</th><th className="c-num">Hay que producir</th></tr></thead>
  <tbody>{qp.data.lines.filter(l=>l.esProducible).map(l=><tr key={l.quoteLineId}>
   <td>{l.description}</td><td className="c-num">{l.pedido.toLocaleString("es-SV")}</td>
   <td className="c-num">{(l.enExistencia??0).toLocaleString("es-SV")}</td>
   <td className="c-num"><strong>{l.hayQueProducir===0?"—":(l.hayQueProducir??0).toLocaleString("es-SV")}</strong></td>
  </tr>)}</tbody></table></div>
  {qp.data.avisos.length>0&&<ul className="c-avisos" role="status" style={{marginTop:10}}>{qp.data.avisos.map((a,i)=><li key={i}>{a}</li>)}</ul>}
  {avisosOrden.length>0&&<ul className="c-avisos" role="status" style={{marginTop:10}}>{avisosOrden.map((a,i)=><li key={i}>{a}</li>)}</ul>}
  {/* Las órdenes que ya salieron de esta cotización, con su avance. */}
  {(od.data??[]).map(o=><p key={o.id} className="c-ficha-nota" style={{marginTop:10}}>
   <Link to={"/ordenes/"+o.id}><strong>Orden N° {o.number}</strong></Link> · {ESTADO_ORDEN[o.status]} · {o.producido} de {o.pedido} bloques fabricados{o.falta>0&&o.status!=="anulada"?`, faltan ${o.falta}`:""}.
  </p>)}
  <div className="c-statusbar" style={{marginTop:10}}>
   {!ordenViva&&hayQueProducir&&<button className="c-primary" disabled={busy} onClick={pasarAProduccion}>Pasar a producción</button>}
   {ordenViva&&<Link className="c-link" to={"/ordenes/"+ordenViva.id}>Ver la orden en la planta →</Link>}
   <Link className="c-link" to="/comercial/inventario">Ver el patio</Link>
  </div>
  <p className="c-ficha-nota">
   {ordenViva
    ?"La planta ya tiene la orden. Lo que se produzca contra ella entra al patio y descuenta lo que falta, sin que nadie lo escriba."
    :hayQueProducir
     ?"«Pasar a producción» le manda a la planta lo que falta fabricar —no lo que se vendió—, ya descontado lo que hay en el patio."
     :"No hace falta mandar nada a fabricar: lo que pide esta cotización ya está en el patio."}
  </p>
 </section>}
 {pf.data&&<p className="c-ficha-nota">{falta.length===0?"Esta cotización ya está facturada por completo.":algoFacturado?`Falta facturar: ${falta.map(l=>`${l.pendiente} de ${l.description}`).join(", ")}.`:"Todavía no se ha facturado nada de esta cotización."}</p>}{avisos.length>0&&<ul className="c-avisos" role="status">{avisos.map((a,i)=><li key={i}>{a}</li>)}</ul>}<ErrorBox message={failure}/></div>
 <article className="c-paper"><div className="c-paper-top"><div><span className="c-paper-mark">▥</span><h2>{business?.name??"Empresa · documento anterior"}</h2><p>{business?.address}</p><p>{[business?.phone,business?.email].filter(Boolean).join(" · ")}</p>{business?.nit&&<p>NIT {business.nit}</p>}</div><div className="c-paper-number"><span>COTIZACIÓN</span><h2>{number(quote.number)}</h2><p>Emisión: {date(quote.issueDate)}</p><p>Válida hasta: {date(expires.toISOString())}</p><Badge status={quote.status}/></div></div>
 <div className="c-paper-client"><div><span className="c-eyebrow">PREPARADA PARA</span><h3>{customer?.name??"Cliente · documento anterior sin copia histórica"}</h3><p>{customer?.address}</p><p>{[customer?.phone,customer?.email].filter(Boolean).join(" · ")}</p>{customer?.nit&&<p>NIT: {customer.nit}</p>}</div><div><span className="c-eyebrow">PROYECTO / ENTREGA</span><h3>{quote.description||"Suministro de productos y servicios"}</h3><p>{quote.workLocation||"Por acordar"}</p></div></div>
 <table className="c-paper-lines"><thead><tr><th>Descripción</th><th className="c-num">Cantidad</th><th className="c-num">Precio unitario</th><th className="c-num">Importe</th></tr></thead><tbody>{quote.lines?.map((l,i)=><tr key={i}><td>{l.description}</td><td className="c-num">{l.quantity}</td><td className="c-num">{money(l.unitPriceCents)}</td><td className="c-num">{money(l.subtotalCents??l.quantity*l.unitPriceCents)}</td></tr>)}</tbody></table>
 <div className="c-paper-totals"><dl><div><dt>Subtotal</dt><dd>{money(quote.subtotalCents)}</dd></div><div><dt>Impuestos</dt><dd>{money(quote.taxCents)}</dd></div><div className="c-grand"><dt>Total USD</dt><dd>{money(quote.totalCents)}</dd></div></dl></div>
 <div className="c-paper-terms"><h3>Condiciones comerciales</h3><p className="c-pre">{quote.terms||"Condiciones por acordar con el cliente."}</p>{quote.notes&&<><h3>Observaciones</h3><p className="c-pre">{quote.notes}</p></>}</div><footer>Gracias por considerar nuestra propuesta. · Documento comercial, no constituye comprobante fiscal.</footer></article></>;
}

/**
 * Las facturas.
 *
 * Hay dos documentos y no se diferencian solo en el nombre: al crédito fiscal
 * se le desglosa el IVA aparte y va para quien presenta su NRC; al consumidor
 * final se le muestra el IVA ya incluido en el precio. El total que paga el
 * cliente es el mismo en los dos; lo que cambia es cómo se imprime. Por eso
 * acá abajo el papel se arma distinto según el tipo, pero los números que
 * viajan son siempre los mismos.
 */
function FacturaBadge({f}:{f:Factura}){
 return <span className={"c-badge "+(f.status==="annulled"?"rejected":"accepted")}>{f.status==="annulled"?"Anulada":TIPO_FACTURA[f.kind]}</span>
}

function Facturas(){
 const f=useData<Factura[]>("/invoices");const c=useData<Customer[]>("/customers");const [search,setSearch]=useState("");const [tipo,setTipo]=useState("all");
 const rows=f.data?.filter(x=>(tipo==="all"||x.kind===tipo)&&(numeroFactura(x.kind,x.number)+" "+(x.customerSnapshot?.name??c.data?.find(y=>y.id===x.customerId)?.name??"")).toLowerCase().includes(search.toLowerCase()))??[];
 return <><Header title="Facturas" subtitle="Lo que se cobró, a quién y cuándo. Una factura emitida no se corrige: se anula y se hace otra." action={<Link className="c-primary" to="nueva">+ Nueva factura</Link>}/>
 <div className="c-toolbar"><input aria-label="Buscar facturas" placeholder="Buscar número o cliente…" value={search} onChange={e=>setSearch(e.target.value)}/><select aria-label="Tipo de documento" value={tipo} onChange={e=>setTipo(e.target.value)}><option value="all">Los dos tipos</option><option value="ccf">Crédito fiscal</option><option value="final">Consumidor final</option></select></div>
 <ErrorBox message={f.error||c.error}/>
 <section className="c-card c-pad"><div className="c-scroll"><table><thead><tr><th>Factura / cliente</th><th>Fecha</th><th>Tipo</th><th className="c-num">Total</th><th className="c-num">Saldo</th><th></th></tr></thead><tbody>{rows.map(x=><tr key={x.id} style={x.status==="annulled"?{opacity:.55}:undefined}><td><Link to={"/comercial/facturas/"+x.id}><strong>{numeroFactura(x.kind,x.number)}</strong></Link><small>{x.customerSnapshot?.name??c.data?.find(y=>y.id===x.customerId)?.name??"Cliente"}</small></td><td>{date(x.issueDate)}</td><td><FacturaBadge f={x}/></td><td className="c-num"><strong>{money(x.totalCents)}</strong></td><td className="c-num">{x.status==="annulled"||x.saldoCents===undefined?"—":x.saldoCents<=0?<span className="c-badge accepted">Pagada</span>:<strong>{money(x.saldoCents)}</strong>}</td><td><Link className="c-link" to={"/comercial/facturas/"+x.id}>Ver →</Link></td></tr>)}</tbody></table></div>
 {f.data&&!rows.length&&<Empty title="Todavía no hay facturas">Una factura nace de una cotización aceptada, o suelta cuando alguien llega y compra sin cotizar.</Empty>}</section></>;
}

/** Una factura suelta: alguien llegó, compró, y no hubo cotización de por medio. */
function FacturaNueva(){
 const navigate=useNavigate();const c=useData<Customer[]>("/customers");const items=useData<Item[]>("/catalog-items");
 const [clienteId,setClienteId]=useState("");const [kind,setKind]=useState<""|"ccf"|"final">("");
 const [renglones,setRenglones]=useState<Renglon[]>([{description:"",quantity:1,precio:""}]);
 const [failure,setFailure]=useState("");const [busy,setBusy]=useState(false);
 // Por defecto se lo lleva: en una bloquera el caso comun es que llegan, pagan
 // y cargan. Destildarlo deja los bloques en el patio, apartados para este
 // cliente, hasta que salga el camion y alguien firme el despacho.
 const [seLoLleva,setSeLoLleva]=useState(true);
 const cliente=c.data?.find(x=>x.id===clienteId);
 // El tipo se propone según el NRC, como hace el servidor. Si quien factura
 // elige otro, el servidor avisa y lo deja pasar.
 const sugerido=cliente?(cliente.nrc&&cliente.nrc.trim()?"ccf":"final"):"";
 const tipoElegido=kind||sugerido;
 const subtotal=renglones.reduce((n,r)=>n+(centsOrNull(r.precio)??0)*r.quantity,0);
 const iva=Math.round(subtotal*0.13);
 function set(i:number,cambio:Partial<Renglon>){setRenglones(rs=>rs.map((r,j)=>j===i?{...r,...cambio}:r))}
 async function emitir(e:FormEvent){
  e.preventDefault();if(busy)return;
  const lines=renglones.filter(r=>r.description.trim()&&r.quantity>0).map(r=>({catalogItemId:r.catalogItemId,description:r.description.trim(),quantity:r.quantity,unitPriceCents:cents(r.precio)}));
  if(!lines.length){setFailure("Agregá al menos un renglón con descripción, cantidad y precio.");return}
  setBusy(true);setFailure("");
  const alcance="factura-suelta";
  try{const f=await api<Factura>("/invoices","POST",{customerId:clienteId,kind:tipoElegido||undefined,despacharAhora:seLoLleva,lines},llaveDeGuardado(alcance));olvidarLlave(alcance);navigate("/comercial/facturas/"+f.id,{state:{avisos:f.avisos}})}
  catch(err){setFailure((err as Error).message);setBusy(false)}
 }
 return <form onSubmit={emitir}><Link className="c-back" to="/comercial/facturas">← Facturas</Link>
 <Header title="Nueva factura" subtitle="Para una venta que no pasó por cotización. Una vez emitida no se corrige: se anula y se hace otra."/>
 <ErrorBox message={failure||c.error||items.error}/>
 <section className="c-card c-pad"><div className="c-form-grid">
  <Field label="Cliente"><select required value={clienteId} onChange={e=>{setClienteId(e.target.value);setKind("")}}><option value="">Elegí un cliente…</option>{c.data?.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></Field>
  <Field label="Tipo de documento"><select value={tipoElegido} onChange={e=>setKind(e.target.value as "ccf"|"final")} disabled={!clienteId}><option value="ccf">Crédito fiscal</option><option value="final">Consumidor final</option></select></Field>
 </div>
 {cliente&&<p className="c-ficha-nota">{sugerido==="ccf"?`${cliente.name} tiene NRC, así que le corresponde crédito fiscal para poder descontarse el IVA.`:`${cliente.name} no tiene NRC cargado, así que le corresponde consumidor final.`}</p>}
 <label className="c-check"><input type="checkbox" checked={seLoLleva} onChange={e=>setSeLoLleva(e.target.checked)}/> <span>Se lo lleva ahora</span></label>
 <p className="c-ficha-nota">{seLoLleva
  ?"Los bloques salen del patio en este momento y queda su despacho."
  :"Los bloques se quedan en el patio, apartados para este cliente, hasta que salga el camión. Cuando salga, se hace el despacho desde esta factura y ahí firma quien recibe."}</p>
 </section>
 <section className="c-card c-pad"><h3>Qué se le cobra</h3>
 {renglones.map((r,i)=><div key={i} className="c-line-editor"><div className="c-form-grid">
   <Field label="Producto o servicio"><select value={r.catalogItemId??""} onChange={e=>{const it=items.data?.find(x=>x.id===e.target.value);set(i,{catalogItemId:e.target.value||undefined,description:it?it.name:r.description,precio:it?(it.unitPriceCents/100).toFixed(2):r.precio})}}><option value="">Escribirlo a mano…</option>{items.data?.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></Field>
   <Field label="Descripción"><input required value={r.description} onChange={e=>set(i,{description:e.target.value})}/></Field>
   <Field label="Cantidad"><input type="number" min={1} required value={r.quantity} onChange={e=>set(i,{quantity:Math.max(1,Number(e.target.value)||1)})}/></Field>
   <Field label="Precio unitario"><input required inputMode="decimal" value={r.precio} onChange={e=>set(i,{precio:e.target.value})} placeholder="0.45"/></Field>
  </div>
  {r.precio&&centsOrNull(r.precio)===null&&<p className="c-error" style={{margin:"0 0 10px"}}>No se entiende «{r.precio}» como monto. Escribí solo el número, por ejemplo 0.45</p>}
  {renglones.length>1&&<button type="button" className="c-link" onClick={()=>setRenglones(rs=>rs.filter((_,j)=>j!==i))}>Quitar este renglón</button>}
 </div>)}
 <button type="button" className="c-secondary" onClick={()=>setRenglones(rs=>[...rs,{description:"",quantity:1,precio:""}])}>+ Otro renglón</button>
 <div className="c-paper-totals"><dl><div><dt>Subtotal</dt><dd>{money(subtotal)}</dd></div><div><dt>IVA 13%</dt><dd>{money(iva)}</dd></div><div className="c-grand"><dt>Total USD</dt><dd>{money(subtotal+iva)}</dd></div></dl></div>
 </section>
 <div className="c-statusbar"><button className="c-primary" disabled={busy||!clienteId}>{busy?"Emitiendo…":"Emitir la factura"}</button><span>Al emitirla se le asigna número y ya no se puede corregir.</span></div>
 </form>;
}

function FacturaDetail(){
 const {id}=useParams();const f=useData<Factura>("/invoices/"+id);
 const recienEmitida=(useLocation().state as {avisos?:string[]}|null)?.avisos??[];
 const [avisos,setAvisos]=useState<string[]>(recienEmitida);const [failure,setFailure]=useState("");const [busy,setBusy]=useState(false);
 const [anulando,setAnulando]=useState(false);const [motivo,setMotivo]=useState("");
 async function anular(){
  if(busy)return;setBusy(true);setFailure("");
  try{const r=await api<Factura>("/invoices/"+id+"/anular","POST",{reason:motivo});setAvisos(r.avisos??[]);setAnulando(false);setMotivo("");f.reload()}
  catch(e){setFailure((e as Error).message)}finally{setBusy(false)}
 }
 const factura=f.data;if(!factura)return <><ErrorBox message={f.error}/>{!f.error&&<p>Cargando factura…</p>}</>;
 const cliente=factura.customerSnapshot;const empresa=factura.businessSnapshot;
 const esCCF=factura.kind==="ccf";
 // En el consumidor final el precio que se imprime lleva el IVA adentro. No es
 // otro precio: es el mismo total, repartido de otra manera sobre el papel.
 const conIva=(c:number)=>Math.round(c*(1+factura.taxRateMilli/100000));
 return <><div className="c-no-print"><Link className="c-back" to="/comercial/facturas">← Facturas</Link>
 <Header title={numeroFactura(factura.kind,factura.number)} subtitle={esCCF?"Comprobante de crédito fiscal":"Factura de consumidor final"} action={<button className="c-primary" onClick={()=>window.print()}>Imprimir / guardar PDF</button>}/>
 <div className="c-statusbar"><FacturaBadge f={factura}/>
  {factura.quoteId&&<Link className="c-link" to={"/comercial/cotizaciones/"+factura.quoteId}>Ver la cotización</Link>}
  {factura.status==="issued"&&(anulando
   ?<span className="c-confirmar"><input aria-label="Motivo de la anulación" placeholder="¿Por qué se anula?" value={motivo} onChange={e=>setMotivo(e.target.value)}/><button disabled={busy||motivo.trim().length<3} onClick={anular}>Anular</button><button disabled={busy} onClick={()=>{setAnulando(false);setMotivo("")}}>No</button></span>
   :<button disabled={busy} onClick={()=>setAnulando(true)}>Anular</button>)}
  {factura.status==="issued"&&<Despachar facturaId={factura.id}/>}
  <span>Una factura emitida no se corrige. Si está mal, se anula y se hace otra.</span></div>
 {factura.status==="annulled"&&<div className="c-error" role="alert"><strong>Anulada.</strong> {factura.annulReason} · El número {numeroFactura(factura.kind,factura.number)} no se reusa.</div>}
 {avisos.length>0&&<ul className="c-avisos" role="status">{avisos.map((a,i)=><li key={i}>{a}</li>)}</ul>}
 <ErrorBox message={failure}/>
 {factura.status==="issued"&&<CobrosFactura factura={factura}/>}</div>

 <article className="c-paper"><div className="c-paper-top"><div><span className="c-paper-mark">▥</span><h2>{empresa?.name??"Empresa"}</h2><p>{empresa?.address}</p><p>{[empresa?.phone,empresa?.email].filter(Boolean).join(" · ")}</p>{empresa?.nit&&<p>NIT {empresa.nit}</p>}{esCCF&&empresa?.nrc&&<p>NRC {empresa.nrc}</p>}</div>
 <div className="c-paper-number"><span>{esCCF?"COMPROBANTE DE CRÉDITO FISCAL":"FACTURA"}</span><h2>{numeroFactura(factura.kind,factura.number)}</h2><p>Emisión: {date(factura.issueDate)}</p><FacturaBadge f={factura}/></div></div>
 <div className="c-paper-client"><div><span className="c-eyebrow">CLIENTE</span><h3>{cliente?.name??"Cliente"}</h3><p>{cliente?.address}</p><p>{[cliente?.phone,cliente?.email].filter(Boolean).join(" · ")}</p>{cliente?.nit&&<p>NIT: {cliente.nit}</p>}{esCCF&&cliente?.nrc&&<p>NRC: {cliente.nrc}</p>}</div></div>
 <table className="c-paper-lines"><thead><tr><th>Descripción</th><th className="c-num">Cantidad</th><th className="c-num">Precio unitario</th><th className="c-num">Importe</th></tr></thead>
 <tbody>{factura.lines?.map((l,i)=><tr key={i}><td>{l.description}</td><td className="c-num">{l.quantity}</td><td className="c-num">{money(esCCF?l.unitPriceCents:conIva(l.unitPriceCents))}</td><td className="c-num">{money(esCCF?(l.subtotalCents??l.quantity*l.unitPriceCents):conIva(l.subtotalCents??l.quantity*l.unitPriceCents))}</td></tr>)}</tbody></table>
 <div className="c-paper-totals"><dl>
  {esCCF
   ?<><div><dt>Subtotal</dt><dd>{money(factura.subtotalCents)}</dd></div><div><dt>IVA {(factura.taxRateMilli/1000).toFixed(0)}%</dt><dd>{money(factura.taxCents)}</dd></div></>
   :<div><dt>Suma (IVA incluido)</dt><dd>{money(factura.totalCents)}</dd></div>}
  <div className="c-grand"><dt>Total USD</dt><dd>{money(factura.totalCents)}</dd></div></dl></div>
 {factura.notes&&<div className="c-paper-terms"><h3>Observaciones</h3><p className="c-pre">{factura.notes}</p></div>}
 <footer>{esCCF?"Los precios no incluyen IVA; se desglosa arriba.":"Los precios mostrados incluyen IVA."}</footer></article></>;
}


/**
 * El patio: cuántos bloques hay de cada tipo.
 *
 * El número no está guardado en ningún lado — es la suma de las entradas y
 * salidas. Por eso cada fila se puede abrir y ver de dónde salió cada bloque.
 * Un número que no se puede explicar es un número al que nadie le cree.
 */
function Inventario(){
 const inv=useData<Existencia[]>("/inventario");
 const [abierto,setAbierto]=useState<string|null>(null);
 const [ajustando,setAjustando]=useState<Existencia|null>(null);
 const [failure,setFailure]=useState("");const [avisos,setAvisos]=useState<string[]>([]);
 const filas=inv.data??[];
 const sinEnlazar=filas.filter(f=>!f.catalogItemId);
 return <><Header title="Inventario" subtitle="Lo que hay en el patio. «Por despachar» ya está vendido aunque se siga viendo: se lo lleva el camión, no se vuelve a vender."/>
 <ErrorBox message={failure||inv.error}/>
 {avisos.length>0&&<ul className="c-avisos" role="status">{avisos.map((a,i)=><li key={i}>{a}</li>)}</ul>}
 {sinEnlazar.length>0&&<div className="c-aviso" role="status">Hay {sinEnlazar.length} {sinEnlazar.length===1?"tipo de bloque":"tipos de bloque"} que no {sinEnlazar.length===1?"corresponde":"corresponden"} a ningún producto del catálogo. Mientras no estén enlazados, una cotización no puede saber si lo que pide ya está fabricado. Se enlazan desde <Link to="/comercial/productos">Productos</Link>.</div>}
 <section className="c-card"><div className="c-scroll"><table><thead><tr><th>Tipo de bloque</th><th>Se vende como</th><th className="c-num">Lotes</th><th className="c-num">En el patio</th><th className="c-num">Apartado</th><th className="c-num">Por despachar</th><th className="c-num">Disponible</th><th></th></tr></thead>
 <tbody>{filas.map(f=><tr key={f.blockTypeId}><td><strong>{f.name}</strong><small>{f.code}</small></td>
  <td>{f.catalogItemName??<span className="c-ficha-nota">sin enlazar</span>}</td>
  <td className="c-num">{f.lotes}{f.ultimoLote&&<small style={{display:"block"}}>último: {date(f.ultimoLote)}</small>}</td>
  <td className="c-num"><strong style={f.existencia<0?{color:"var(--peligro, #e5484d)"}:undefined}>{f.existencia.toLocaleString("es-SV")}</strong></td>
  <td className="c-num">{(f.reservado??0)>0?<>{(f.reservado??0).toLocaleString("es-SV")}<small style={{display:"block"}}>{(f.pedidosConReserva??[]).map(n=>"PED-"+String(n).padStart(5,"0")).join(", ")}</small></>:"—"}</td>
  <td className="c-num">{(f.porDespachar??0)>0?<>{(f.porDespachar??0).toLocaleString("es-SV")}<small style={{display:"block"}}>facturados, esperando camión</small></>:"—"}</td>
  <td className="c-num"><strong style={(f.disponible??f.existencia)<0?{color:"var(--peligro, #e5484d)"}:undefined}>{(f.disponible??f.existencia).toLocaleString("es-SV")}</strong></td>
  <td style={{whiteSpace:"nowrap"}}>
   <button className="c-link" onClick={()=>setAbierto(abierto===f.blockTypeId?null:f.blockTypeId)}>{abierto===f.blockTypeId?"Cerrar":"De dónde sale"}</button>
   {" · "}<button className="c-link" onClick={()=>{setAjustando(f);setAbierto(null)}}>Ajustar</button>
  </td></tr>)}</tbody></table></div>
 {inv.data&&!filas.length&&<Empty title="Todavía no hay tipos de bloque">El inventario se llena solo a medida que se producen lotes.</Empty>}</section>
 {abierto&&<Movimientos blockTypeId={abierto}/>}
 {ajustando&&<Ajuste tipo={ajustando} onListo={(av)=>{setAvisos(av);setAjustando(null);inv.reload()}} onError={setFailure} onCancelar={()=>setAjustando(null)}/>}
 </>;
}

function Movimientos({blockTypeId}:{blockTypeId:string}){
 const m=useData<MovimientoInv[]>("/inventario/"+blockTypeId+"/movimientos");
 return <section className="c-card c-pad"><h3>De dónde sale el número</h3><ErrorBox message={m.error}/>
 <div className="c-scroll"><table><thead><tr><th>Fecha</th><th>Motivo</th><th>Detalle</th><th className="c-num">Cantidad</th></tr></thead>
 <tbody>{m.data?.map(x=><tr key={x.id}><td>{date(x.notedAt)}</td><td>{MOTIVO_INV[x.reason]??x.reason}</td><td>{x.note??"—"}</td>
  <td className="c-num"><strong>{x.quantity>0?"+":""}{x.quantity.toLocaleString("es-SV")}</strong></td></tr>)}</tbody></table></div>
 {m.data&&!m.data.length&&<p className="c-ficha-nota">Todavía no hay movimientos de este bloque.</p>}</section>;
}

function Ajuste({tipo,onListo,onError,onCancelar}:{tipo:Existencia;onListo:(avisos:string[])=>void;onError:(e:string)=>void;onCancelar:()=>void}){
 const [conteo,setConteo]=useState("");const [note,setNote]=useState("");const [busy,setBusy]=useState(false);
 const contado=conteo.trim()===""?null:Number(conteo);
 // Se pide lo que HAY, no la diferencia: nadie cuenta un patio en "menos 97".
 const diferencia=contado===null||!Number.isFinite(contado)?null:contado-tipo.existencia;
 async function guardar(e:FormEvent){
  e.preventDefault();if(busy||diferencia===null||diferencia===0)return;
  setBusy(true);onError("");
  try{const r=await api<{avisos?:string[]}>("/inventario/ajuste","POST",{blockTypeId:tipo.blockTypeId,quantity:diferencia,reason:"ajuste",note:note.trim()});onListo(r.avisos??[])}
  catch(err){onError((err as Error).message);setBusy(false)}
 }
 return <form className="c-card c-pad" onSubmit={guardar}><h3>Ajustar «{tipo.name}»</h3>
 <p className="c-ficha-nota">El sistema tiene <strong>{tipo.existencia.toLocaleString("es-SV")}</strong>. Escribí cuántos contaste de verdad en el patio.</p>
 <div className="c-form-grid">
  <Field label="Cuántos hay"><input className="c-num" inputMode="numeric" value={conteo} onChange={e=>setConteo(e.target.value)} required autoFocus/></Field>
  <Field label="Por qué se ajusta" wide><input value={note} onChange={e=>setNote(e.target.value)} placeholder="Conteo físico del patio" required minLength={3}/></Field>
 </div>
 {diferencia!==null&&diferencia!==0&&<p className="c-ficha-nota">Se va a anotar un movimiento de <strong>{diferencia>0?"+":""}{diferencia}</strong>.</p>}
 {diferencia===0&&<p className="c-ficha-nota">Ese es el número que el sistema ya tiene: no hay nada que ajustar.</p>}
 <div className="c-actions"><button className="c-primary" disabled={busy||diferencia===null||diferencia===0}>{busy?"Guardando…":"Guardar el conteo"}</button><button type="button" onClick={onCancelar}>Cancelar</button></div>
 </form>;
}

function Settings({onSaved}:{onSaved:()=>void}) {
 const p=useData<Profile>("/business-profile");const [failure,setFailure]=useState("");const [saved,setSaved]=useState(false);const [busy,setBusy]=useState(false);
 async function save(e:FormEvent<HTMLFormElement>){e.preventDefault();setBusy(true);setSaved(false);try{await api("/business-profile","PUT",Object.fromEntries(new FormData(e.currentTarget)));setSaved(true);setFailure("");onSaved()}catch(e){setFailure((e as Error).message)}finally{setBusy(false)}}
 return <><Header title="Mi empresa" subtitle="La información que aparecerá en tus nuevas cotizaciones."/><ErrorBox message={p.error}/>{p.data&&<form className="c-card c-pad c-settings" onSubmit={save}><div className="c-form-grid"><Field label="Nombre comercial / razón social" wide><input required name="name" defaultValue={p.data.name}/></Field>{[["phone","Teléfono"],["email","Correo electrónico"],["nit","NIT"],["nrc","NRC"],["address","Dirección"]].map(([k,l])=><Field key={k} label={l!}><input name={k} type={k==="email"?"email":"text"} defaultValue={p.data?.[k as keyof Profile]??""}/></Field>)}<Field label="Condiciones predeterminadas" wide><textarea name="terms" rows={5} defaultValue={p.data.terms}/></Field></div><ErrorBox message={failure}/>{saved&&<p role="status" className="c-success">Configuración guardada. Las cotizaciones anteriores conservan sus datos.</p>}<div className="c-actions"><button className="c-primary" disabled={busy}>{busy?"Guardando…":"Guardar configuración"}</button></div></form>}</>;
}
function Dashboard(){
 const c=useData<Customer[]>("/customers");const q=useData<Quote[]>("/quotes");const items=useData<Item[]>("/catalog-items");
 // Lo que hay para entregar hoy. Va acá porque la pregunta «¿tenemos con qué
 // cumplir esto?» se hace al cotizar, no al bajar a la planta.
 const planta=useModulos().tiene("bloques");
 const inv=useData<Existencia[]>(planta?"/inventario":"");
 const disponible=(inv.data??[]).reduce((n,x)=>n+Math.max(0,x.existencia),0);
 const lotes=(inv.data??[]).reduce((n,x)=>n+x.lotes,0);
 const pending=q.data?.filter(q=>q.status==="sent")??[];
 return <><Header title="Tu actividad comercial" subtitle="De la primera conversación a una propuesta concreta." action={<Link className="c-primary" to="/comercial/cotizaciones/nueva">+ Nueva cotización</Link>}/><ErrorBox message={c.error||q.error||items.error}/><div className="c-stats">{[["Prospectos",c.data?String(c.data.filter(c=>c.stage==="prospect").length):"—","Relaciones por desarrollar"],["Clientes",c.data?String(c.data.filter(c=>c.stage==="customer").length):"—","Contactos registrados"],["Cotizaciones emitidas",q.data?String(pending.length):"—","Pendientes de decisión"],["Valor propuesto",q.data?money(pending.reduce((s,q)=>s+q.totalCents,0)):"—","Cotizaciones enviadas, aún sin respuesta"],...(planta?[["Producto disponible",inv.data?disponible.toLocaleString("es-SV"):"—",inv.data?`En el patio, de ${lotes} ${lotes===1?"lote":"lotes"} producidos`:"Bloques listos para entregar"]]:[])].map(([title,val,desc])=><section className="c-stat" key={title}><span>{title}</span><strong>{val}</strong><small>{desc}</small></section>)}</div>
 <div className="c-home-grid"><section className="c-card"><div className="c-pad c-section-head"><h2>Últimas cotizaciones</h2><Link to="/comercial/cotizaciones">Ver todas →</Link></div><QuoteTable quotes={[...(q.data??[])].sort((a,b)=>b.number-a.number).slice(0,5)} customers={c.data??[]}/>{q.data?.length===0&&<Empty title="Prepara tu primera cotización">Registra un contacto, agrega productos y crea una propuesta lista para presentar.</Empty>}</section><aside className="c-card c-pad"><span className="c-eyebrow">PRIMEROS PASOS</span><h2>Deja tu negocio listo</h2>{[["01","Configura tu empresa","Datos y condiciones comerciales","/comercial/empresa"],["02","Registra tus contactos","Prospectos y clientes en un lugar","/comercial/clientes"],["03","Prepara tu catálogo","Productos y servicios para cotizar","/comercial/productos"]].map(([n,t,s,l])=><Link className="c-step" key={n} to={l!}><span>{n}</span><div><strong>{t}</strong><small>{s}</small></div><b>↗</b></Link>)}{planta&&<div className="c-note">Producción, inventario y facturación ya están conectados: lo que se fabrica entra al patio solo, y una cotización sabe si lo que pide ya está hecho. Los cobros y los saldos de cada cliente ya están en «Por cobrar». Los DTE quedan para el final.</div>}</aside></div></>;
}
export default function Comercial({quien}:{quien?:ReactNode}){
 const p=useData<Profile>("/business-profile");const {tiene,marca,subtitulo,persona}=useModulos();const planta=tiene("bloques");const servicio=tiene("servicio");const financiamiento=tiene("financiamiento");
 return <div id="commercial"><aside className="c-sidebar"><Link className={"c-logo"+(marca.length>18?" larga":"")} to="/comercial"><span>▥</span> {marca.toUpperCase()}<small>ÁREA COMERCIAL</small></Link><div className="c-company"><span>{(p.data?.name??"M").slice(0,1).toUpperCase()}</span><div><strong>{p.data?.name??"Mi empresa"}</strong><small>Emite las cotizaciones</small></div></div><div className="c-nav-label">COMERCIAL</div><nav>{[["","◫","Resumen"],["clientes","◎","Clientes y prospectos"],["cotizaciones","▤","Cotizaciones"],["pedidos","▢","Pedidos"],["facturas","▣","Facturas"],...(planta?[["despachos","⇥","Despachos"]]:[]),["cobros","◔","Facturas por cobrar"],...(financiamiento?[["financiamientos","◱","Financiamiento"]]:[]),...(planta?[["inventario","▧","Inventario"]]:[]),["productos","▦","Productos y servicios"]].map(([path,icon,label])=><NavLink key={path} to={"/comercial"+(path?"/"+path:"")} end={path===""}><span>{icon}</span>{label}</NavLink>)}</nav>{servicio&&<><div className="c-nav-label">SERVICIO</div><nav><NavLink to="/comercial/instalaciones"><span>⌂</span>Instalaciones</NavLink><NavLink to="/comercial/garantias"><span>◈</span>Garantías</NavLink></nav></>}<div className="c-nav-label">ADMINISTRACIÓN</div><nav><NavLink to="/comercial/empresa"><span>⚙</span>Mi empresa</NavLink>{planta?<Link to="/lotes"><span>↗</span>Abrir producción</Link>:persona?.role==="owner"&&<Link to="/cuentas"><span>☺</span>Cuentas</Link>}</nav><div className="c-sidebar-bottom"><span className="c-dot"/>Versión de desarrollo<small>Usar únicamente datos de prueba.</small></div></aside><div className="c-workspace"><div className="c-topbar"><span>{marca} <b>/</b> Área comercial</span><span className="c-environment">{/^(localhost|127\.0\.0\.1)$/.test(location.hostname)?"DESARROLLO LOCAL":"VERSIÓN DE PRUEBA"}</span>{quien}</div><main><Routes><Route index element={<Dashboard/>}/><Route path="clientes" element={<Customers/>}/><Route path="clientes/:id" element={<CustomerDetail/>}/><Route path="productos" element={<Catalog/>}/><Route path="cotizaciones" element={<Quotes/>}/><Route path="cotizaciones/nueva" element={<QuoteEditor/>}/><Route path="cotizaciones/:id/editar" element={<QuoteEditor/>}/><Route path="cotizaciones/:id" element={<QuoteDetail/>}/><Route path="facturas" element={<Facturas/>}/><Route path="facturas/nueva" element={<FacturaNueva/>}/><Route path="facturas/:id" element={<FacturaDetail/>}/><Route path="cobros" element={<PorCobrarPantalla/>}/>{financiamiento&&<><Route path="financiamientos" element={<Financiamientos/>}/><Route path="financiamientos/nuevo" element={<FinanciamientoNuevo/>}/><Route path="financiamientos/:id" element={<FichaFinanciamiento/>}/><Route path="financiamientos/:id/estado-cuenta" element={<EstadoCuentaFinanciamiento/>}/></>}<Route path="pedidos" element={<Pedidos/>}/><Route path="pedidos/nuevo" element={<PedidoNuevo/>}/><Route path="pedidos/:id" element={<FichaPedido/>}/><Route path="despachos" element={<Despachos/>}/><Route path="despachos/nuevo" element={<DespachoNuevo/>}/><Route path="despachos/:id" element={<FichaDespacho/>}/>{planta&&<Route path="inventario" element={<Inventario/>}/>}{servicio&&<><Route path="instalaciones" element={<Instalaciones/>}/><Route path="instalaciones/:id" element={<FichaInstalacion/>}/><Route path="garantias" element={<GarantiasQueVencen/>}/></>}<Route path="empresa" element={<Settings onSaved={p.reload}/>}/><Route path="*" element={<Empty title="Página no encontrada"><Link to="/comercial">Volver al resumen</Link></Empty>}/></Routes></main><footer className="c-workspace-footer"><span>{marca.toUpperCase()}{subtitulo?" · "+subtitulo.toUpperCase():""}</span><span className="c-credito-proveedor">Tecnología de RootMint</span><span>USD · El Salvador</span></footer></div></div>
}

