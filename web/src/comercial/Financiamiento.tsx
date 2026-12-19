import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api, money, cents, centsOrNull, dia, hoySV, type Customer } from "./api";
import { useData, ErrorBox, Empty, Field, Header } from "./piezas";
import {
  CONCEPTO, CONCEPTOS_QUE_SE_ELIGEN, ESTADO_CREDITO, ESTADO_CUOTA, METODO_PAGO,
  desgloseDeCuota, estadoVisible, faltaDeCuota, planDePago, repartoSugerido,
  type Aplicacion, type Concepto, type Credito, type CreditoEnLista, type Cuota, type EstadoDeCuenta, type Pago,
} from "./financiamiento-api";

/**
 * Financiamiento: vender a plazos y cobrar cuota por cuota.
 *
 * Tres pantallas y nada mas, porque quien las usa no es contador: la lista de
 * quien debe, la libreta de un credito con su formulario de pago, y el estado
 * de cuenta que se imprime y se le entrega al cliente.
 *
 * La regla que gobierna todo: el sistema suma, no opina. Dice que una cuota
 * vencio y no esta pagada; no decide por su cuenta que el cliente es moroso,
 * porque en este negocio los acuerdos de palabra son la norma y una pantalla
 * que contradice al que cobra deja de usarse a la semana.
 */

/** Un monto en centavos, escrito para un campo de texto. */
const aTexto = (c: number) => (c / 100).toFixed(2);

const Chip = ({ estado }: { estado: Credito["estado"] }) => {
  const e = ESTADO_CREDITO[estado];
  return <span className={"c-chip " + e.clase}>{e.texto}</span>;
};

/** «3 cuotas vencidas», «1 cuota vencida», «—». */
const cuentaCuotas = (n: number) => (n === 0 ? "—" : n === 1 ? "1 cuota vencida" : n + " cuotas vencidas");

// --- 1. La lista: quien me debe -------------------------------------------

/**
 * La pantalla que se abre en la mañana.
 *
 * Ordena por lo que duele —primero el que mas debe hoy— y busca sin tildes ni
 * mayusculas, porque en las libretas viejas el mismo apellido aparece escrito
 * de tres formas y una clienta esta anotada con una tilde que no va.
 */
export function Financiamientos() {
  const [texto, setTexto] = useState("");
  const [busca, setBusca] = useState("");
  const [estado, setEstado] = useState("todos");
  const [cerrados, setCerrados] = useState(false);

  // Se espera a que la persona deje de teclear: una consulta por letra
  // convierte el buscador en un parpadeo.
  useEffect(() => {
    const t = setTimeout(() => setBusca(texto.trim()), 300);
    return () => clearTimeout(t);
  }, [texto]);

  const ruta =
    "/financiamientos?estado=" + encodeURIComponent(estado) +
    (busca ? "&q=" + encodeURIComponent(busca) : "") +
    (cerrados ? "&incluirCerrados=true" : "");
  const d = useData<CreditoEnLista[]>(ruta);
  const filas = d.data;

  const totales = useMemo(() => {
    const l = filas ?? [];
    return {
      debeHoy: l.reduce((t, c) => t + c.debeHoyCents, 0),
      vencido: l.reduce((t, c) => t + c.vencidoCents, 0),
      enMora: l.filter((c) => c.estado === "mora").length,
      /**
       * El tamaño de la cartera: todo lo que falta por cobrar.
       *
       * Sin esto la cabecera decia «debe hoy $0.00, en mora 0» sobre una
       * cartera de decenas de miles, y se leia como que no hay nada que
       * cobrar. Al dia no es lo mismo que saldado.
       */
      porCobrar: l.reduce((t, c) => t + (c.faltaTotalCents ?? 0), 0),
      sinTotal: l.filter((c) => c.faltaTotalCents === null).length,
    };
  }, [filas]);

  return (
    <>
      <Header
        title="Financiamiento"
        subtitle="Los créditos a plazos: cuánto falta por cobrar, quién va atrasado y desde cuándo."
        action={<Link className="c-primary" to="nuevo">+ Nuevo crédito</Link>}
      />

      <div className="c-resumen">
        <div>
          <span>Por cobrar en total</span><strong>{money(totales.porCobrar)}</strong>
          <small>
            {(filas?.length ?? 0) === 1 ? "1 crédito vigente" : `${filas?.length ?? 0} créditos vigentes`}
            {totales.sinTotal > 0 && `, ${totales.sinTotal} sin calendario`}
          </small>
        </div>
        <div className={totales.debeHoy > 0 ? "c-debe" : "c-ok"}>
          <span>Vencido a hoy</span><strong>{money(totales.debeHoy)}</strong>
          <small>
            {totales.debeHoy > 0
              ? `De eso, ${money(totales.vencido)} son cuotas`
              : "Nadie va atrasado. Lo demás aún no vence."}
          </small>
        </div>
        <div className={totales.enMora > 0 ? "c-venc" : "c-ok"}>
          <span>Créditos en mora</span><strong>{totales.enMora}</strong>
        </div>
      </div>

      <div className="c-toolbar">
        <input
          aria-label="Buscar crédito"
          placeholder="Buscar por cliente, teléfono o qué se vendió…"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
        />
        <select aria-label="Estado del crédito" value={estado} onChange={(e) => setEstado(e.target.value)}>
          <option value="todos">Todos</option>
          <option value="mora">En mora</option>
          <option value="con-acuerdo">Al día con acuerdo</option>
          <option value="al-dia">Al día</option>
          <option value="sin-fechas">Falta ponerle fechas</option>
        </select>
        <label className="c-check" style={{ margin: 0 }}>
          <input type="checkbox" checked={cerrados} onChange={(e) => setCerrados(e.target.checked)} />
          Ver también los liquidados
        </label>
        <span>{filas ? filas.length + (filas.length === 1 ? " crédito" : " créditos") : "…"}</span>
      </div>

      <ErrorBox message={d.error} />

      <section className="c-card">
        {!filas ? (
          <div className="c-pad"><p>Cargando…</p></div>
        ) : filas.length === 0 ? (
          <Empty title={busca ? "Sin coincidencias" : "Todavía no hay créditos"}>
            {busca
              ? "Probá con el apellido solo, o con lo que se vendió."
              : "Cuando le vendás algo a plazos a un cliente, el crédito aparece acá con su calendario de cuotas."}
          </Empty>
        ) : (
          <div className="c-scroll">
            <table>
              <thead>
                <tr>
                  <th>Cliente</th><th>Qué se vendió</th><th>Estado</th>
                  <th className="c-num">Debe hoy</th><th className="c-num">Entregado</th>
                  <th className="c-num">Le falta</th><th></th>
                </tr>
              </thead>
              <tbody>
                {filas.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <Link to={c.id}><strong>{c.customer.name}</strong></Link>
                      {c.cuotasVencidas > 0 && <small className="c-rojo">{cuentaCuotas(c.cuotasVencidas)}</small>}
                    </td>
                    <td>{c.label}{c.description && <small>{c.description}</small>}</td>
                    <td>
                      <Chip estado={c.estado} />
                      {c.favorCents > 0 && <small>{money(c.favorCents)} a su favor</small>}
                    </td>
                    <td className={"c-num" + (c.debeHoyCents > 0 ? " c-rojo" : "")}>
                      {c.debeHoyCents > 0 ? <strong>{money(c.debeHoyCents)}</strong> : "—"}
                      {c.moraPendienteCents > 0 && <small>incluye {money(c.moraPendienteCents)} de mora</small>}
                    </td>
                    <td className="c-num">{money(c.pagadoCents)}</td>
                    <td className="c-num">
                      {c.faltaTotalCents === null
                        ? <small>Sin calendario</small>
                        : money(c.faltaTotalCents)}
                    </td>
                    <td><Link className="c-link" to={c.id}>Abrir →</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}

// --- 2. Un crédito nuevo ---------------------------------------------------

/**
 * Lo unico obligatorio es el cliente y un nombre.
 *
 * Es a proposito, y es la diferencia con el sistema que esto reemplaza: casi
 * nunca se tiene el contrato completo el dia que hay que empezar a anotar
 * pagos. Lo que falte se agrega despues; mientras tanto, el sistema dice que
 * falta en vez de inventar un numero.
 */
export function FinanciamientoNuevo() {
  const navigate = useNavigate();
  const clientes = useData<Customer[]>("/customers");
  const [busy, setBusy] = useState(false);
  const [falla, setFalla] = useState("");

  async function guardar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setFalla("");
    const f = new FormData(e.currentTarget);
    const t = (k: string) => String(f.get(k) ?? "").trim();
    const plata = (k: string) => { const v = t(k); return v === "" ? null : cents(v); };
    const entero = (k: string) => { const v = t(k); return v === "" ? null : Number(v); };
    /** La tasa se escribe en %, se guarda en milésimas: 10% = 100. */
    const tasa = (k: string) => { const v = t(k); return v === "" ? null : Math.round(Number(v) * 10); };
    try {
      const body = {
        customerId: t("customerId"),
        label: t("label"),
        description: t("description") || null,
        priceCents: plata("priceCents"),
        downPaymentCents: plata("downPaymentCents"),
        downPaymentAt: t("downPaymentAt") || null,
        installmentCents: plata("installmentCents"),
        insuranceCents: plata("insuranceCents"),
        lateFeeCents: plata("lateFeeCents"),
        periodicity: t("periodicity") || "mensual",
        termCount: entero("termCount"),
        annualRateMilli: tasa("annualRatePct"),
        rateMode: t("rateMode") || "saldos",
        creditorName: t("creditorName") || null,
        notes: t("notes") || null,
      };
      if (!body.customerId) throw new Error("Decí de qué cliente es este crédito.");
      if (!body.label) throw new Error("Ponele un nombre, aunque sea «Camión» o «Préstamo».");
      const c = await api<Credito>("/financiamientos", "POST", body);
      navigate("/comercial/financiamientos/" + c.id);
    } catch (err) { setFalla((err as Error).message); setBusy(false); }
  }

  return (
    <form onSubmit={guardar}>
      <Link className="c-back" to="/comercial/financiamientos">← Financiamiento</Link>
      <Header title="Nuevo crédito" subtitle="Solo el cliente y el nombre son obligatorios. Lo demás se puede llenar después." />
      <section className="c-card c-pad">
        <h2>De quién es</h2>
        <div className="c-form-grid">
          <Field label="Cliente" wide>
            <select name="customerId" required defaultValue="">
              <option value="">Elegí un cliente</option>
              {clientes.data?.filter((c) => c.active).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
          <Field label="Nombre del crédito" wide>
            <input name="label" required maxLength={200} placeholder="Ej. Camión FAW 2025" autoFocus />
          </Field>
          <Field label="Descripción" wide>
            <input name="description" maxLength={2000} placeholder="Placa, chasis, color, lo que sirva para reconocerlo" />
          </Field>
          <Field label="A nombre de quién está el contrato">
            <input name="creditorName" maxLength={200} placeholder="Si no es a nombre de la empresa" />
          </Field>
        </div>

        <h2 style={{ marginTop: 26 }}>Los números, si se tienen</h2>
        <p className="c-ficha-nota">
          Lo que quede en blanco queda en blanco. El sistema no rellena: si falta el precio, dice
          «falta el precio» en vez de calcular un total que no es.
        </p>
        <div className="c-form-grid">
          <Field label="Precio de venta (USD)"><input name="priceCents" inputMode="decimal" placeholder="42000.00" /></Field>
          <Field label="Prima (USD)"><input name="downPaymentCents" inputMode="decimal" placeholder="10000.00" /></Field>
          <Field label="Fecha de la prima"><input name="downPaymentAt" type="date" /></Field>
          <Field label="Cuota (USD)" ayuda="Como va en el contrato, con el seguro ya incluido.">
            <input name="installmentCents" inputMode="decimal" placeholder="1506.26" />
          </Field>
          <Field label="De esa cuota, cuánto es seguro (USD)" ayuda="Solo para saber. No se cobra aparte: ya va dentro de la cuota. Si no lo sabés, dejalo vacío.">
            <input name="insuranceCents" inputMode="decimal" placeholder="140.00" />
          </Field>
          <Field label="Mora por cuota atrasada (USD)"><input name="lateFeeCents" inputMode="decimal" placeholder="50.00" /></Field>
          <Field label="Cada cuánto paga">
            <select name="periodicity" defaultValue="mensual">
              <option value="mensual">Cada mes</option>
              <option value="trimestral">Cada tres meses</option>
            </select>
          </Field>
          <Field label="Cuántas cuotas son" ayuda="El plazo del contrato. En un crédito trimestral de un año son 4, no 12.">
            <input name="termCount" inputMode="numeric" placeholder="38" />
          </Field>
          <Field label="Interés anual (%)" ayuda="Escribí 0 si no lleva interés: el precio se reparte en partes iguales.">
            <input name="annualRatePct" inputMode="decimal" placeholder="10" />
          </Field>
          <Field label="Cómo se cobra el interés" ayuda="Sobre saldos es la cuota fija de siempre. Plano reparte el interés parejo.">
            <select name="rateMode" defaultValue="saldos">
              <option value="saldos">Sobre saldos</option>
              <option value="plano">Plano</option>
            </select>
          </Field>
          <Field label="Notas" wide>
            <textarea name="notes" rows={3} maxLength={4000} placeholder="Penalización por pago anticipado, reserva de dominio, notario, lo que haga falta recordar" />
          </Field>
        </div>
        <ErrorBox message={falla} />
        <div className="c-actions">
          <Link className="c-secondary" to="/comercial/financiamientos">Cancelar</Link>
          <button className="c-primary" disabled={busy}>{busy ? "Guardando…" : "Crear el crédito"}</button>
        </div>
      </section>
    </form>
  );
}

// --- 3. La ficha: la libreta de un crédito --------------------------------

/**
 * Anotar un pago.
 *
 * Entra UN monto —lo que el cliente entrego de verdad, el que aparece en el
 * comprobante del banco— y el sistema propone como repartirlo. La propuesta se
 * puede corregir entera: el reparto lo decide quien cobra, no el programa.
 *
 * Lo que no se puede es inventar plata. El reparto tiene que sumar exactamente
 * lo que entro; lo que sobra queda a favor del cliente, que es dinero suyo y
 * algun dia hay que devolverselo o aplicarselo.
 */
function AnotarPago({
  credito, alGuardar, corrigiendo, dejarDeCorregir,
}: {
  credito: Credito;
  alGuardar: () => void;
  /** Cuando viene un pago, el formulario lo corrige en vez de anotar uno nuevo. */
  corrigiendo?: Pago | null;
  dejarDeCorregir?: () => void;
}) {
  const [monto, setMonto] = useState("");
  const [cuando, setCuando] = useState(hoySV());
  const [metodo, setMetodo] = useState("transferencia");
  const [referencia, setReferencia] = useState("");
  const [nota, setNota] = useState("");
  const [mora, setMora] = useState("");
  const [reparto, setReparto] = useState<Aplicacion[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [falla, setFalla] = useState("");

  /** Al entrar a corregir, el formulario se carga con lo que se anotó aquel día. */
  useEffect(() => {
    if (!corrigiendo) return;
    setMonto((corrigiendo.amountCents / 100).toFixed(2));
    setCuando(corrigiendo.paidOn);
    setMetodo(corrigiendo.method ?? "transferencia");
    setReferencia(corrigiendo.reference ?? "");
    setNota(corrigiendo.notes ?? "");
    setMora("");
    setReparto(corrigiendo.aplicaciones);
    setFalla("");
  }, [corrigiendo]);

  const montoCents = centsOrNull(monto);
  const moraCents = centsOrNull(mora) ?? 0;
  /** Sin calendario no hay a qué aplicar el pago: cae entero a saldo a favor. */
  const sinCalendario = credito.cuotas.length === 0;
  // Mientras nadie toque el reparto, lo propone el sistema. En cuanto alguien
  // lo corrige, manda la persona y el sistema deja de reescribirlo.
  const filas = reparto ?? (montoCents && montoCents > 0 ? repartoSugerido(credito, montoCents, moraCents) : []);
  const repartido = filas.reduce((t, a) => t + a.amountCents, 0);
  const sinAsignar = (montoCents ?? 0) - repartido;

  const cambiar = (i: number, cambio: Partial<Aplicacion>) =>
    setReparto(filas.map((f, j) => (j === i ? { ...f, ...cambio } : f)));
  const quitar = (i: number) => setReparto(filas.filter((_, j) => j !== i));
  const agregar = () => setReparto([...filas, { concept: "cuota", amountCents: Math.max(0, sinAsignar), installmentId: null }]);

  /** Sacar del saldo a favor es una aplicación negativa: se vacía la bolsa. */
  const usarFavor = () =>
    setReparto([...filas, { concept: "favor", amountCents: -credito.favorCents, installmentId: null }]);

  /**
   * Aplicar a las cuotas el saldo a favor que ya está guardado.
   *
   * Es un recibo de cero: no entra plata nueva, solo se mueve la que ya era
   * del cliente desde la bolsa de «a favor» hacia sus cuotas. Hacía falta
   * porque el dinero que caía a favor —por ejemplo, un pago anotado antes de
   * que existiera el calendario— no volvía nunca solo, y el crédito se quedaba
   * diciendo que no había abonado nada.
   */
  async function aplicarFavor() {
    if (busy || credito.favorCents <= 0) return;
    const destino = repartoSugerido(credito, credito.favorCents).filter((a) => a.concept !== "favor");
    const aplicado = destino.reduce((t, a) => t + a.amountCents, 0);
    if (aplicado <= 0) {
      setFalla("No hay ninguna cuota a la que aplicarlo. Generá el calendario primero.");
      return;
    }
    if (!confirm(`¿Aplicar ${money(aplicado)} del saldo a favor a las cuotas?`)) return;
    setBusy(true); setFalla("");
    try {
      await api("/financiamientos/" + credito.id + "/recibos", "POST", {
        paidOn: hoySV(),
        amountCents: 0,
        method: "otro",
        notes: "Se aplicó a las cuotas el saldo que el cliente tenía a favor.",
        aplicaciones: [{ concept: "favor", amountCents: -aplicado, installmentId: null }, ...destino],
      });
      setReparto(null);
      alGuardar();
    } catch (err) { setFalla((err as Error).message); } finally { setBusy(false); }
  }

  async function guardar(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setFalla("");
    try {
      const total = cents(monto);
      if (total <= 0) throw new Error("Escribí cuánto entregó el cliente.");
      if (filas.length === 0) throw new Error("Decí a qué se aplica el pago.");

      /**
       * Los renglones en cero se tiran antes de mirar nada más.
       *
       * Aparecen solos: se agrega un renglón para teclear el monto y todavía
       * dice 0.00. No suman, no restan, y guardados serían una línea en el
       * estado de cuenta diciendo que a una cuota se le abonaron cero dólares.
       * Tampoco tiene sentido pedirle al usuario que elija la cuota de un
       * renglón que no mueve plata.
       */
      const utiles = filas.filter((a) => a.amountCents !== 0);
      if (utiles.length === 0) throw new Error("Todos los renglones están en cero. Decí a qué se aplica el pago.");

      const huerfana = utiles.find((a) => (a.concept === "cuota" || a.concept === "mora") && !a.installmentId);
      if (huerfana) {
        throw new Error(
          "Hay " + money(huerfana.amountCents) + " puestos en «" + CONCEPTO[huerfana.concept] +
          "» sin decir a qué cuota. Elegí la cuota, o dejalo a favor del cliente si todavía no se sabe.",
        );
      }
      if (repartido !== total) {
        throw new Error(
          sinAsignar > 0
            ? "Quedan " + money(sinAsignar) + " sin asignar. Mandalos a una cuota, a la mora, a capital, o dejalos a favor del cliente."
            : "Se repartieron " + money(-sinAsignar) + " de más de lo que el cliente entregó.",
        );
      }
      /**
       * Si se declaró mora que la cuota no tenía anotada, se le anota ahora.
       *
       * Sin esto quedaría cobrada una mora que el sistema nunca generó, y el
       * estado de cuenta diría «mora pendiente: $0.00» junto a un recargo de
       * $50 cobrado. Dos números verdaderos que juntos no se explican.
       */
      for (const f of utiles) {
        if (f.concept !== "mora" || !f.installmentId) continue;
        const c = credito.cuotas.find((x) => x.id === f.installmentId);
        if (!c) continue;
        const yaGenerada = c.lateFeeCents ?? 0;
        const cobrada = c.moraPagadaCents + f.amountCents;
        if (cobrada > yaGenerada) {
          await api("/cuotas/" + c.id, "PATCH", { lateFeeCents: cobrada });
        }
      }

      const cuerpo = {
        paidOn: cuando,
        amountCents: total,
        method: metodo,
        reference: referencia.trim() || null,
        notes: nota.trim() || null,
        aplicaciones: utiles.map((a) => ({
          concept: a.concept,
          amountCents: a.amountCents,
          installmentId: a.installmentId ?? null,
        })),
      };
      if (corrigiendo) await api("/recibos/" + corrigiendo.id, "PATCH", cuerpo);
      else await api("/financiamientos/" + credito.id + "/recibos", "POST", cuerpo);
      setMonto(""); setMora(""); setReferencia(""); setNota(""); setReparto(null); setCuando(hoySV());
      dejarDeCorregir?.();
      alGuardar();
    } catch (err) { setFalla((err as Error).message); } finally { setBusy(false); }
  }

  const etiquetaCuota = (id: string | null | undefined) => {
    if (!id) return "Sin cuota";
    const c = credito.cuotas.find((x) => x.id === id);
    return c ? "Cuota " + c.number + (c.dueDate ? " · " + dia(c.dueDate) : "") : "Sin cuota";
  };

  return (
    <section className="c-card c-pad c-cobros" aria-label="Anotar un pago">
      <div className="c-section-head">
        <h2>{corrigiendo ? "Corregir el pago" : "Anotar un pago"}</h2>
        {credito.favorCents > 0 && <span>{money(credito.favorCents)} a favor del cliente</span>}
      </div>

      {sinCalendario && (
        <div className="c-aviso">
          Este crédito todavía no tiene calendario, así que el pago no se le puede aplicar a ninguna
          cuota: va a quedar entero como saldo a favor del cliente. Armá el calendario primero —abajo,
          en «Las cuotas»— y después anotá el pago.
        </div>
      )}

      {credito.favorCents > 0 && credito.cuotas.length > 0 && (
        <div className="c-aviso">
          El cliente tiene {money(credito.favorCents)} a favor sin aplicar. Es dinero suyo que no está
          bajando la deuda. Para repartirlo renglón por renglón está la sección <strong>Saldo a favor</strong>,
          más abajo.
          <button type="button" className="c-link" disabled={busy} onClick={aplicarFavor} style={{ marginLeft: 10 }}>
            Aplicarlo a las cuotas
          </button>
        </div>
      )}

      <form className="c-cobro-form" onSubmit={guardar}>
        <Field label="Cuánto entregó (USD)">
          <input inputMode="decimal" value={monto} onChange={(e) => { setMonto(e.target.value); setReparto(null); }} placeholder="0.00" required />
        </Field>
        <Field label="Fecha del pago">
          <input type="date" value={cuando} max={hoySV()} onChange={(e) => setCuando(e.target.value)} required />
        </Field>
        <Field label="Cómo pagó">
          <select value={metodo} onChange={(e) => setMetodo(e.target.value)}>
            {Object.entries(METODO_PAGO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </Field>
        <Field label="De eso, cuánto es mora" ayuda="Si llegó tarde y está pagando el recargo. Dejalo vacío si no.">
          <input
            inputMode="decimal"
            value={mora}
            onChange={(e) => { setMora(e.target.value); setReparto(null); }}
            placeholder="0.00"
          />
        </Field>
        <Field label="Referencia">
          <input value={referencia} onChange={(e) => setReferencia(e.target.value)} placeholder="N° de transferencia o cheque" maxLength={120} />
        </Field>
        <div className="wide2">
          <Field label="Nota">
            <input value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Opcional" maxLength={1000} />
          </Field>
        </div>

        {montoCents !== null && montoCents > 0 && (
          <div className="c-reparto">
            <div className="c-section-head">
              <h3>A qué se aplica</h3>
              <span>
                {reparto === null
                  ? "Propuesto por el sistema: de la cuota más vieja a la más nueva."
                  : "Lo estás repartiendo a mano."}
              </span>
            </div>

            <ul className="c-reparto-filas">
              {filas.map((f, i) => (
                <li key={i}>
                  <select
                    aria-label="Concepto"
                    value={f.concept}
                    onChange={(e) => cambiar(i, { concept: e.target.value as Concepto })}
                  >
                    {CONCEPTOS_QUE_SE_ELIGEN.map((k) => <option key={k} value={k}>{CONCEPTO[k]}</option>)}
                  </select>
                  <select
                    aria-label="Cuota"
                    value={f.installmentId ?? ""}
                    onChange={(e) => cambiar(i, { installmentId: e.target.value || null })}
                  >
                    {/*
                      «Sin cuota» solo tiene sentido para capital y favor. Una
                      cuota o una mora sin decir cuál es plata que no le baja
                      la deuda a nadie: pasó, y esos $316 no estaban en ningún
                      lado.
                    */}
                    <option value="">
                      {f.concept === "cuota" || f.concept === "mora" ? "— elegí la cuota —" : "Sin cuota"}
                    </option>
                    {credito.cuotas.map((c) => (
                      <option key={c.id} value={c.id}>{etiquetaCuota(c.id)}</option>
                    ))}
                  </select>
                  <input
                    aria-label="Monto"
                    inputMode="decimal"
                    className="c-num"
                    value={aTexto(f.amountCents)}
                    onChange={(e) => {
                      const v = centsOrNull(e.target.value);
                      // El negativo es legítimo y es como se SACA del saldo a
                      // favor, así que se escribe tal cual se teclea.
                      const signo = e.target.value.trim().startsWith("-") ? -1 : 1;
                      if (v !== null) cambiar(i, { amountCents: signo * v });
                    }}
                  />
                  <button type="button" className="c-link" onClick={() => quitar(i)}>Quitar</button>
                </li>
              ))}
            </ul>

            <div className="c-reparto-pie">
              <span className={sinAsignar === 0 ? "c-success" : "c-rojo"}>
                {sinAsignar === 0
                  ? "Cuadra: " + money(repartido)
                  : sinAsignar > 0
                    ? "Faltan " + money(sinAsignar) + " por asignar"
                    : "Sobran " + money(-sinAsignar)}
              </span>
              <button type="button" className="c-link" onClick={agregar}>+ Agregar renglón</button>
              {sinAsignar > 0 && (
                <button type="button" className="c-link" onClick={() => setReparto([...filas, { concept: "favor", amountCents: sinAsignar, installmentId: null }])}>
                  Dejar {money(sinAsignar)} a favor del cliente
                </button>
              )}
              {credito.favorCents > 0 && (
                <button type="button" className="c-link" onClick={usarFavor}>
                  Usar los {money(credito.favorCents)} que tiene a favor
                </button>
              )}
              {reparto !== null && (
                <button type="button" className="c-link" onClick={() => setReparto(null)}>Volver a la propuesta</button>
              )}
            </div>
          </div>
        )}

        <div className="c-fila-botones">
          <button className="c-primary" disabled={busy || !monto.trim()}>
            {busy ? "Guardando…" : corrigiendo ? "Guardar la corrección" : "Anotar el pago"}
          </button>
          {corrigiendo && (
            <button type="button" className="c-link" onClick={() => { dejarDeCorregir?.(); setMonto(""); setMora(""); setReferencia(""); setNota(""); setReparto(null); setCuando(hoySV()); setFalla(""); }}>
              Cancelar
            </button>
          )}
          {credito.debeHoyCents > 0 && (
            <button type="button" disabled={busy} onClick={() => { setMonto(aTexto(credito.debeHoyCents)); setReparto(null); }}>
              Pagó todo lo que debe hoy ({money(credito.debeHoyCents)})
            </button>
          )}
        </div>
      </form>
      <ErrorBox message={falla} />
    </section>
  );
}

/** La libreta: una fila por cuota, corregible, porque la vida real no respeta el calendario. */
function Libreta({ credito, recargar }: { credito: Credito; recargar: () => void }) {
  const [editando, setEditando] = useState<Cuota | null>(null);
  const [cuantas, setCuantas] = useState("12");
  const [desde, setDesde] = useState("");
  const [seleccion, setSeleccion] = useState<Set<string>>(new Set());
  const [montoBloque, setMontoBloque] = useState("");
  const [moraBloque, setMoraBloque] = useState("");
  const [busy, setBusy] = useState(false);
  const [falla, setFalla] = useState("");
  /**
   * Si alguna cuota trae desglose de seguro cargado. Cuando ninguna lo trae, la
   * columna no se dibuja: una columna de guiones no informa nada.
   */
  const haySeguro = credito.cuotas.some((c) => (c.insuranceCents ?? 0) > 0);

  /** Si el calendario todavía no existe, la fecha de arranque es obligatoria. */
  const primeraVez = credito.cuotas.length === 0 || !credito.cuotas.some((c) => c.dueDate);

  async function generar() {
    if (busy) return;
    setBusy(true); setFalla("");
    try {
      const n = Number(cuantas);
      if (!Number.isInteger(n) || n < 1) throw new Error("Decí cuántas cuotas agregar.");
      if (primeraVez && !desde) {
        throw new Error(
          "Poné la fecha de la primera cuota, la que dice el contrato. De ahí salen el día de pago y las demás fechas.",
        );
      }
      await api("/financiamientos/" + credito.id + "/cuotas", "POST", {
        cantidad: n,
        ...(desde ? { desde } : {}),
      });
      setDesde("");
      recargar();
    } catch (err) { setFalla((err as Error).message); } finally { setBusy(false); }
  }

  /** Quitar una cuota suelta. El servidor no deja si ya tiene pagos encima. */
  async function quitarCuota(c: Cuota) {
    if (busy) return;
    if (!confirm(`¿Quitar la cuota ${c.number} del calendario?`)) return;
    setBusy(true); setFalla("");
    try {
      await api("/cuotas/" + c.id, "DELETE");
      recargar();
    } catch (err) { setFalla((err as Error).message); } finally { setBusy(false); }
  }

  /**
   * Marcar cuotas para tocarlas en bloque.
   *
   * Nace de un caso real: se generaron 108 cuotas de una y había que volver
   * atrás. De una en una son 108 clics, y eso termina en un calendario que
   * nadie arregla. Antes esto era un «quitar las últimas N», que no sirve
   * cuando lo que hay que arreglar está en el medio.
   */
  const marcada = (id: string) => seleccion.has(id);
  const marcar = (id: string) => {
    const n = new Set(seleccion);
    n.has(id) ? n.delete(id) : n.add(id);
    setSeleccion(n);
  };
  const marcarTodas = () =>
    setSeleccion(seleccion.size === credito.cuotas.length ? new Set() : new Set(credito.cuotas.map((c) => c.id)));

  const elegidas = [...seleccion];
  const nSel = elegidas.length;

  /** Quitar las seleccionadas. Las que ya tienen plata encima se saltan. */
  async function quitarSeleccion() {
    if (busy || !nSel) return;
    if (!confirm(`¿Quitar ${nSel === 1 ? "esa cuota" : "esas " + nSel + " cuotas"} del calendario?`)) return;
    await enBloque("/financiamientos/" + credito.id + "/cuotas/quitar", { ids: elegidas }, "quitadas");
  }

  /** Cambiarles el estado, la mora o el monto a todas las seleccionadas. */
  async function cambiarSeleccion(cambios: Record<string, unknown>, pregunta?: string) {
    if (busy || !nSel) return;
    if (pregunta && !confirm(pregunta)) return;
    await enBloque("/financiamientos/" + credito.id + "/cuotas/cambiar", { ids: elegidas, ...cambios }, "cambiadas");
  }

  /** Para los montos que se escriben a mano en la barra: si estan mal escritos, se avisa. */
  function cambiarMonto(campo: "lateFeeCents" | "expectedCents", texto: string) {
    let valor: number;
    try { valor = cents(texto); } catch { setFalla("Ese monto no se entiende. Escribilo asi: 50.00"); return; }
    void cambiarSeleccion({ [campo]: valor });
  }

  async function enBloque(ruta: string, cuerpo: Record<string, unknown>, verbo: "quitadas" | "cambiadas") {
    setBusy(true); setFalla("");
    try {
      const r = await api<Record<string, number>>(ruta, "POST", cuerpo);
      const hechas = r[verbo] ?? 0;
      if ((r.conservadas ?? 0) > 0) {
        setFalla(
          `Se ${verbo === "quitadas" ? "quitaron" : "cambiaron"} ${hechas}. Las otras ${r.conservadas} ya tienen pagos aplicados y no se tocaron.`,
        );
      }
      setSeleccion(new Set());
      setMontoBloque(""); setMoraBloque("");
      recargar();
    } catch (err) { setFalla((err as Error).message); } finally { setBusy(false); }
  }

  async function guardarCuota(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy || !editando) return;
    setBusy(true); setFalla("");
    const f = new FormData(e.currentTarget);
    const t = (k: string) => String(f.get(k) ?? "").trim();
    const plata = (k: string) => { const v = t(k); return v === "" ? null : cents(v); };
    const entero = (k: string) => { const v = t(k); return v === "" ? null : Number(v); };
    /** La tasa se escribe en %, se guarda en milésimas: 10% = 100. */
    const tasa = (k: string) => { const v = t(k); return v === "" ? null : Math.round(Number(v) * 10); };
    try {
      await api("/cuotas/" + editando.id, "PATCH", {
        dueDate: t("dueDate") || null,
        expectedCents: plata("expectedCents"),
        insuranceCents: plata("insuranceCents"),
        lateFeeCents: plata("lateFeeCents"),
        status: t("status"),
        note: t("note") || null,
      });
      setEditando(null);
      recargar();
    } catch (err) { setFalla((err as Error).message); } finally { setBusy(false); }
  }

  return (
    <section className="c-card c-pad" aria-label="Las cuotas">
      <div className="c-section-head">
        <h2>Las cuotas</h2>
        <span>{credito.cuotas.length === 1 ? "1 cuota" : credito.cuotas.length + " cuotas"}</span>
      </div>

      {credito.cuotas.length === 0 ? (
        <Empty title="Todavía no hay calendario">
          Nadie va a teclear setenta fechas a mano. Decí cuántas cuotas son y desde cuándo, y el sistema
          las arma siguiendo la periodicidad del crédito. Después cada fila se corrige sola si hace falta.
        </Empty>
      ) : (
        <>
        {nSel > 0 && (
          <div className="c-barra-seleccion">
            <strong>{nSel === 1 ? "1 cuota marcada" : nSel + " cuotas marcadas"}</strong>
            <button type="button" className="c-link" onClick={() => setSeleccion(new Set())}>Desmarcar</button>
            <span className="c-sep" />
            <button type="button" disabled={busy} onClick={() => cambiarSeleccion({ status: "condonada" }, `¿Condonar ${nSel === 1 ? "esa cuota" : "esas " + nSel + " cuotas"}? Dejan de contar como deuda.`)}>Condonar</button>
            <button type="button" disabled={busy} onClick={() => cambiarSeleccion({ status: "diferida" })}>Diferir</button>
            <button type="button" disabled={busy} onClick={() => cambiarSeleccion({ status: "pendiente" })}>Volver a pendiente</button>
            <span className="c-sep" />
            <label>Mora
              <input inputMode="decimal" value={moraBloque} placeholder="50.00" onChange={(e) => setMoraBloque(e.target.value)} />
            </label>
            <button type="button" disabled={busy || !moraBloque.trim()} onClick={() => cambiarMonto("lateFeeCents", moraBloque)}>Ponerla</button>
            <span className="c-sep" />
            <label>Cuota
              <input inputMode="decimal" value={montoBloque} placeholder="316.00" onChange={(e) => setMontoBloque(e.target.value)} />
            </label>
            <button type="button" disabled={busy || !montoBloque.trim()} onClick={() => cambiarMonto("expectedCents", montoBloque)}>Cambiarla</button>
            <span className="c-sep" />
            <button type="button" className="c-peligro" disabled={busy} onClick={quitarSeleccion}>Quitar</button>
          </div>
        )}
        <div className="c-scroll">
          <table>
            <thead>
              <tr>
                <th style={{ width: 34 }}>
                  <input
                    type="checkbox"
                    aria-label="Marcar todas"
                    checked={nSel > 0 && nSel === credito.cuotas.length}
                    ref={(el) => { if (el) el.indeterminate = nSel > 0 && nSel < credito.cuotas.length; }}
                    onChange={marcarTodas}
                  />
                </th>
                <th>N°</th><th>Vence</th>
                <th className="c-num">Cuota</th>
                {haySeguro && <th className="c-num">De eso, seguro</th>}
                {haySeguro && <th className="c-num">Sin seguro</th>}
                <th className="c-num">Mora</th>
                <th className="c-num">Pagado</th><th className="c-num">Falta</th>
                <th>Estado</th><th></th>
              </tr>
            </thead>
            <tbody>
              {credito.cuotas.map((c) => {
                const falta = faltaDeCuota(c);
                const desglose = desgloseDeCuota(c);
                return (
                  <tr key={c.id} style={c.status === "condonada" ? { opacity: .55 } : undefined}>
                    <td>
                      <input
                        type="checkbox"
                        aria-label={"Marcar la cuota " + c.number}
                        checked={marcada(c.id)}
                        onChange={() => marcar(c.id)}
                      />
                    </td>
                    <td className="c-nw"><strong>{c.number}</strong></td>
                    <td className="c-nw">
                      {c.dueDate ? dia(c.dueDate) : <small>Sin fecha</small>}
                      {c.vencida && <small className="c-rojo">Vencida</small>}
                    </td>
                    <td className="c-num">{c.expectedCents === null ? <small>—</small> : <strong>{money(c.expectedCents)}</strong>}</td>
                    {haySeguro && <td className="c-num c-suave">{desglose ? money(desglose.seguro) : "—"}</td>}
                    {haySeguro && <td className="c-num c-suave">{desglose ? money(desglose.sinSeguro) : "—"}</td>}
                    <td className="c-num">{c.lateFeeCents ? money(c.lateFeeCents) : "—"}</td>
                    <td className="c-num">{money(c.pagadoCents + c.moraPagadaCents)}</td>
                    <td className={"c-num" + (falta.total > 0 && c.vencida ? " c-rojo" : "")}>
                      {falta.total > 0 ? <strong>{money(falta.total)}</strong> : "—"}
                    </td>
                    <td>
                      {(() => { const e = estadoVisible(c, falta.total); return <span className={"c-chip " + (c.vencida ? "no" : e.clase)}>{c.vencida ? "Vencida" : e.texto}</span>; })()}
                      {c.note && <small>{c.note}</small>}
                    </td>
                    <td className="c-nw">
                      <button type="button" className="c-link" onClick={() => { setFalla(""); setEditando(c); }}>Corregir</button>
                      {c.pagadoCents + c.moraPagadaCents === 0 && (
                        <button type="button" className="c-link c-rojo" onClick={() => quitarCuota(c)}>Quitar</button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        </>
      )}

      <div className="c-cobro-form" style={{ gridTemplateColumns: "repeat(3, 1fr)" }}>
        <Field label="Agregar cuántas cuotas">
          <input inputMode="numeric" value={cuantas} onChange={(e) => setCuantas(e.target.value)} />
        </Field>
        <Field
          label={primeraVez ? "Fecha de la primera cuota *" : "Desde qué fecha"}
          ayuda={primeraVez ? "La que dice el contrato. De ahí sale el día de pago." : undefined}
        >
          <input type="date" value={desde} onChange={(e) => setDesde(e.target.value)} required={primeraVez} />
        </Field>
        <div className="c-fila-botones" style={{ gridColumn: "auto" }}>
          <button type="button" disabled={busy} onClick={generar}>{busy ? "Agregando…" : "Agregar al calendario"}</button>
        </div>
        {!primeraVez && (
          <p style={{ gridColumn: "1/-1", marginTop: 0 }}>
            Si dejás la fecha en blanco, las nuevas siguen a la última que ya existe.
          </p>
        )}
      </div>

      {credito.cuotas.length > 0 && (
        <div className="c-cobro-form" style={{ gridTemplateColumns: "repeat(3, 1fr)" }}>
          <p style={{ gridColumn: "1/-1", marginTop: 0 }}>
            Marcá las cuotas que querés tocar y usá la barra que aparece arriba de la tabla. Una cuota
            que ya tiene pagos aplicados no se quita ni se le cambia el monto: primero hay que anular
            el pago.
          </p>
        </div>
      )}
      <ErrorBox message={falla} />

      {editando && (
        <div className="c-overlay">
          <section className="c-modal" role="dialog" aria-modal="true" aria-label={"Cuota " + editando.number}>
            <div className="c-modal-head">
              <h2>Cuota {editando.number}</h2>
              <button type="button" onClick={() => setEditando(null)} aria-label="Cerrar">×</button>
            </div>
            <form onSubmit={guardarCuota}>
              <div className="c-form-grid">
                <Field label="Vence"><input name="dueDate" type="date" defaultValue={editando.dueDate ?? ""} /></Field>
                {/*
                  «Pagada» no está en esta lista a propósito, y antes sí estaba.
                  Era un botón desconectado: se elegía, se guardaba, y la cuota
                  seguía apareciendo Vencida y sumando a lo que el cliente debe.

                  Si una cuota está pagada o no, lo dice la plata, no un campo:
                  una fila cubierta aparece Pagada sola. Lo que un campo sí
                  puede decir es lo que el sistema no tiene forma de saber: que
                  se le dio plazo al cliente, o que se le perdonó.
                */}
                <Field
                  label="Estado"
                  ayuda={
                    estadoVisible(editando, faltaDeCuota(editando).total, hoySV()).texto === "Pagada"
                      ? "Ahora mismo figura Pagada, porque está cubierta."
                      : "«Pagada» aparece sola cuando se cubre con pagos."
                  }
                >
                  <select name="status" defaultValue={editando.status === "pagada" ? "pendiente" : editando.status}>
                    <option value="pendiente">Pendiente</option>
                    <option value="diferida">{ESTADO_CUOTA.diferida}</option>
                    <option value="condonada">{ESTADO_CUOTA.condonada}</option>
                  </select>
                </Field>
                <Field label="Cuota (USD)"><input name="expectedCents" inputMode="decimal" defaultValue={editando.expectedCents === null ? "" : aTexto(editando.expectedCents)} /></Field>
                <Field label="Seguro (USD)"><input name="insuranceCents" inputMode="decimal" defaultValue={editando.insuranceCents === null ? "" : aTexto(editando.insuranceCents)} /></Field>
                <Field label="Mora cobrada en esta cuota (USD)" wide>
                  <input name="lateFeeCents" inputMode="decimal" defaultValue={editando.lateFeeCents === null ? "" : aTexto(editando.lateFeeCents)} />
                </Field>
                <Field label="Nota interna" wide>
                  <textarea name="note" rows={2} maxLength={1000} defaultValue={editando.note ?? ""} placeholder="No se imprime en el estado de cuenta del cliente" />
                </Field>
              </div>
              <p className="c-ficha-nota">
                Una cuota pasa a <strong>Pagada</strong> sola, cuando los pagos la cubren. No se marca a
                mano: si se pudiera, el sistema diría que está pagada y a la vez que no entró la plata,
                y esas dos cosas no pueden ser ciertas al mismo tiempo. Para dar por saldada una cuota
                sin cobrarla está «Condonada».
                <br /><br />
                «Diferida por acuerdo» es para cuando se le dijo al cliente que se la esperaban: deja de
                contar como mora aunque su fecha ya pasó, y se informa aparte. La mora se escribe acá, no
                se calcula sola: la decide quien cobra.
              </p>
              <ErrorBox message={falla} />
              <div className="c-actions">
                <button type="button" onClick={() => setEditando(null)}>Cancelar</button>
                <button className="c-primary" disabled={busy}>{busy ? "Guardando…" : "Guardar la cuota"}</button>
              </div>
            </form>
          </section>
        </div>
      )}
    </section>
  );
}

/**
 * Corregir el credito.
 *
 * Es la otra mitad de la promesa del modulo. Si se puede empezar sin el
 * contrato completo, tiene que poderse completar despues sin pedirle nada a
 * nadie: el dia que aparece el papel, alguien escribe el precio y el total
 * deja de decir «falta el precio».
 */
function CorregirCredito({ credito, cerrar, alGuardar }: { credito: Credito; cerrar: () => void; alGuardar: () => void }) {
  const [busy, setBusy] = useState(false);
  const [falla, setFalla] = useState("");

  async function guardar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setFalla("");
    const f = new FormData(e.currentTarget);
    const t = (k: string) => String(f.get(k) ?? "").trim();
    const plata = (k: string) => { const v = t(k); return v === "" ? null : cents(v); };
    const entero = (k: string) => { const v = t(k); return v === "" ? null : Number(v); };
    /** La tasa se escribe en %, se guarda en milésimas: 10% = 100. */
    const tasa = (k: string) => { const v = t(k); return v === "" ? null : Math.round(Number(v) * 10); };
    try {
      await api("/financiamientos/" + credito.id, "PATCH", {
        label: t("label"),
        description: t("description") || null,
        priceCents: plata("priceCents"),
        downPaymentCents: plata("downPaymentCents"),
        downPaymentAt: t("downPaymentAt") || null,
        installmentCents: plata("installmentCents"),
        insuranceCents: plata("insuranceCents"),
        lateFeeCents: plata("lateFeeCents"),
        periodicity: t("periodicity"),
        termCount: entero("termCount"),
        annualRateMilli: tasa("annualRatePct"),
        rateMode: t("rateMode") || "saldos",
        creditorName: t("creditorName") || null,
        status: t("status"),
        notes: t("notes") || null,
      });
      alGuardar();
      cerrar();
    } catch (err) { setFalla((err as Error).message); setBusy(false); }
  }

  const v = (c: number | null) => (c === null ? "" : aTexto(c));

  return (
    <div className="c-overlay">
      <section className="c-modal" role="dialog" aria-modal="true" aria-label="Corregir el crédito">
        <div className="c-modal-head">
          <h2>Corregir el crédito</h2>
          <button type="button" onClick={cerrar} aria-label="Cerrar">×</button>
        </div>
        <form onSubmit={guardar}>
          <div className="c-form-grid">
            <Field label="Nombre del crédito" wide><input name="label" required maxLength={200} defaultValue={credito.label} /></Field>
            <Field label="Descripción" wide><input name="description" maxLength={2000} defaultValue={credito.description ?? ""} /></Field>
            <Field label="Precio de venta (USD)"><input name="priceCents" inputMode="decimal" defaultValue={v(credito.priceCents)} placeholder="Sin cargar" /></Field>
            <Field label="Prima (USD)"><input name="downPaymentCents" inputMode="decimal" defaultValue={v(credito.downPaymentCents)} /></Field>
            <Field label="Fecha de la prima"><input name="downPaymentAt" type="date" defaultValue={credito.downPaymentAt ?? ""} /></Field>
            <Field label="Cuota (USD)" ayuda="Como va en el contrato, con el seguro ya incluido.">
              <input name="installmentCents" inputMode="decimal" defaultValue={v(credito.installmentCents)} />
            </Field>
            <Field label="De esa cuota, cuánto es seguro (USD)" ayuda="Solo para saber. No se cobra aparte.">
              <input name="insuranceCents" inputMode="decimal" defaultValue={v(credito.insuranceCents)} />
            </Field>
            <Field label="Mora por cuota atrasada (USD)"><input name="lateFeeCents" inputMode="decimal" defaultValue={v(credito.lateFeeCents)} /></Field>
            <Field label="Cada cuánto paga">
              <select name="periodicity" defaultValue={credito.periodicity}>
                <option value="mensual">Cada mes</option>
                <option value="trimestral">Cada tres meses</option>
              </select>
            </Field>
            <Field label="Cuántas cuotas son" ayuda="El plazo del contrato.">
              <input name="termCount" inputMode="numeric" defaultValue={credito.termCount ?? ""} placeholder="38" />
            </Field>
            <Field label="Interés anual (%)" ayuda="0 si no lleva interés.">
              <input name="annualRatePct" inputMode="decimal" defaultValue={credito.annualRateMilli === null ? "" : credito.annualRateMilli / 10} placeholder="10" />
            </Field>
            <Field label="Cómo se cobra el interés">
              <select name="rateMode" defaultValue={credito.rateMode}>
                <option value="saldos">Sobre saldos</option>
                <option value="plano">Plano</option>
              </select>
            </Field>
            <Field label="A nombre de quién está el contrato"><input name="creditorName" maxLength={200} defaultValue={credito.creditorName ?? ""} /></Field>
            <Field label="Estado del crédito">
              <select name="status" defaultValue={credito.status}>
                <option value="vigente">Vigente</option>
                <option value="liquidado">Liquidado</option>
                <option value="anulado">Anulado</option>
              </select>
            </Field>
            <Field label="Notas" wide><textarea name="notes" rows={3} maxLength={4000} defaultValue={credito.notes ?? ""} /></Field>
          </div>
          <p className="c-ficha-nota">
            Cambiar la cuota acá no reescribe las cuotas que ya están en el calendario: esas se corrigen
            una por una, abajo. Es a propósito, porque las que ya se cobraron se cobraron por lo que decían.
          </p>
          <ErrorBox message={falla} />
          <div className="c-actions">
            <button type="button" onClick={cerrar}>Cancelar</button>
            <button className="c-primary" disabled={busy}>{busy ? "Guardando…" : "Guardar"}</button>
          </div>
        </form>
      </section>
    </div>
  );
}

/** La ficha completa de un crédito: lo que debe, la libreta y el formulario de pago. */
/**
 * Los pagos anotados, con un botón para corregir el que salió mal.
 *
 * Antes no existía esta lista: se anotaba un pago y desaparecía dentro de los
 * totales. No había dónde volver a verlo y, por lo tanto, tampoco dónde
 * arreglarlo si el monto se había tecleado mal.
 *
 * Corregir cambia el número, sin más. Esto es una libreta de pagos, no un
 * emisor de comprobantes: si te equivocaste, lo arreglás, igual que en la hoja
 * de Excel de donde salen estos datos.
 */
/**
 * La amortizacion: a donde se va cada cuota.
 *
 * Es la pregunta que el cliente hace cuando ve que lleva un año pagando y la
 * deuda casi no baja. La respuesta esta aca: de las primeras cuotas, la mayor
 * parte son intereses. No es un truco, es como funciona un credito sobre
 * saldos, y verlo escrito evita la conversacion desagradable.
 *
 * Al lado de cuando vencia va cuando pago de verdad, porque son dos cosas
 * distintas y la libreta las tenia separadas.
 */
function Amortizacion({ credito, pagos }: { credito: Credito; pagos: Pago[] | undefined }) {
  const [todas, setTodas] = useState(false);

  /** Cuando se pago cada cuota, y con cuantos pagos. Una puede juntar varios. */
  const pagosDeCuota = useMemo(() => {
    const m = new Map<number, string[]>();
    for (const p of pagos ?? []) {
      for (const a of p.aplicaciones) {
        if (a.concept !== "cuota" || !a.installmentId) continue;
        const n = credito.cuotas.find((c) => c.id === a.installmentId)?.number;
        if (n === undefined) continue;
        m.set(n, [...(m.get(n) ?? []), p.paidOn]);
      }
    }
    for (const [n, fechas] of m) m.set(n, fechas.sort());
    return m;
  }, [pagos, credito.cuotas]);

  if (!credito.amortizacion.length) {
    return (
      <section className="c-card c-pad">
        <div className="c-section-head"><h2>La amortización</h2></div>
        <Empty title="Todavía no se puede calcular">
          Para repartir cada cuota entre intereses y capital hacen falta el precio, la prima,
          el plazo y la tasa. Lo que falte se agrega en <strong>Corregir el crédito</strong>.
        </Empty>
      </section>
    );
  }

  const pagadas = credito.cuotasPagadas;
  const hasta = todas ? credito.amortizacion.length : Math.min(credito.amortizacion.length, pagadas + 6);
  const filas = credito.amortizacion.slice(0, hasta);
  const totalInteres = credito.amortizacion.reduce((t, f) => t + f.interesCents, 0);

  return (
    <section className="c-card c-pad">
      <div className="c-section-head">
        <h2>La amortización</h2>
        <small>{money(totalInteres)} de intereses en todo el plazo</small>
      </div>

      <p className="c-nota-amort">
        Así reparte el contrato cada cuota. Es el reparto <strong>pactado</strong>: el sistema no
        cobra interés por día de atraso, cobra la mora. Por eso una cuota pagada tarde aparece
        acá con el mismo interés que si hubiera pagado puntual.
      </p>

      <div className="c-scroll">
        <table>
          <thead>
            <tr>
              <th>N°</th><th>Vence</th><th>Pagó el</th>
              <th className="c-num">Cuota</th>
              <th className="c-num">Interés</th>
              <th className="c-num">Capital</th>
              <th className="c-num">Queda debiendo</th>
            </tr>
          </thead>
          <tbody>
            {filas.map((f) => {
              const cuota = credito.cuotas.find((c) => c.number === f.numero);
              const fechas = pagosDeCuota.get(f.numero) ?? [];
              const laCuota = f.interesCents + f.capitalCents;
              return (
                <tr key={f.numero} className={fechas.length ? "" : "c-porvenir"}>
                  <td className="c-nw"><strong>{f.numero}</strong></td>
                  <td className="c-nw">{cuota?.dueDate ? dia(cuota.dueDate) : <small>—</small>}</td>
                  <td className="c-nw">
                    {fechas.length === 0 ? <small>—</small> : dia(fechas[fechas.length - 1]!)}
                    {fechas.length > 1 && <small>en {fechas.length} pagos</small>}
                  </td>
                  <td className="c-num">{money(laCuota)}</td>
                  <td className="c-num c-suave">{money(f.interesCents)}</td>
                  <td className="c-num"><strong>{money(f.capitalCents)}</strong></td>
                  <td className="c-num">{money(f.saldoCents)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {hasta < credito.amortizacion.length && (
        <button type="button" className="c-link" onClick={() => setTodas(true)}>
          Ver las {credito.amortizacion.length} cuotas →
        </button>
      )}
      {todas && credito.amortizacion.length > 12 && (
        <button type="button" className="c-link" onClick={() => setTodas(false)}>
          Mostrar solo las de cerca
        </button>
      )}

      <p className="c-nota-amort">
        La cuota del seguro no aparece acá: el seguro no es parte del financiamiento, va
        aparte dentro de lo que se cobra.
      </p>
    </section>
  );
}

/**
 * El saldo a favor, y qué hacer con él.
 *
 * Antes esto era un botón de todo o nada: «aplicar el saldo a las cuotas», y
 * el sistema decidía a cuáles. Pero la plata a favor es del cliente y casi
 * siempre hay una conversación detrás —«esos $500 déjelos para la mora de
 * marzo, el resto abónelo al capital»—, y esa conversación no cabe en un
 * botón.
 *
 * Acá se reparte a mano, renglón por renglón, igual que un pago. La
 * diferencia es que no entra plata nueva: se mueve la que ya era del cliente.
 * Por eso el recibo que se guarda es de cero, con un renglón negativo que
 * vacía la bolsa y los renglones positivos que dicen a dónde fue.
 */
function SaldoAFavor({
  credito, recargar,
}: {
  credito: Credito;
  recargar: () => void;
}) {
  const disponible = credito.favorCents;

  /** La cuota más vieja que todavía deba algo: el destino que casi siempre es. */
  const primeraQueDebe = useMemo(
    () => [...credito.cuotas].sort((a, b) => a.number - b.number).find((c) => (c.faltanteCents ?? 0) > 0),
    [credito.cuotas],
  );

  const filaInicial = (): Aplicacion[] => [{
    concept: "cuota",
    installmentId: primeraQueDebe?.id ?? null,
    amountCents: Math.min(disponible, primeraQueDebe?.faltanteCents ?? disponible),
  }];

  const [filas, setFilas] = useState<Aplicacion[]>(filaInicial);
  const [nota, setNota] = useState("");
  const [busy, setBusy] = useState(false);
  const [falla, setFalla] = useState("");

  if (disponible <= 0) return null;

  const usado = filas.reduce((t, f) => t + f.amountCents, 0);
  const resto = disponible - usado;

  const cambiar = (i: number, cambio: Partial<Aplicacion>) =>
    setFilas(filas.map((f, j) => (j === i ? { ...f, ...cambio } : f)));
  const quitar = (i: number) => setFilas(filas.filter((_, j) => j !== i));
  const agregar = () =>
    setFilas([...filas, { concept: "cuota", installmentId: null, amountCents: Math.max(0, resto) }]);

  /** Repartirlo todo solo, de la cuota más vieja a la más nueva. */
  const repartirSolo = () =>
    setFilas(repartoSugerido(credito, disponible).filter((a) => a.concept !== "favor"));

  const etiquetaCuota = (c: Credito["cuotas"][number]) =>
    "Cuota " + c.number + (c.dueDate ? " · " + dia(c.dueDate) : "") +
    ((c.faltanteCents ?? 0) > 0 ? " · debe " + money(c.faltanteCents ?? 0) : " · pagada");

  const sinDestino = filas.some(
    (f) => (f.concept === "cuota" || f.concept === "mora") && !f.installmentId,
  );
  const problema =
    usado <= 0 ? "Decí cuánto del saldo vas a usar."
    : resto < 0 ? "Estás usando " + money(-resto) + " más de lo que tiene a favor."
    : sinDestino ? "Hay un renglón de cuota o mora sin decir a cuál."
    : "";

  async function aplicar() {
    if (busy || problema) return;
    if (!confirm(`¿Usar ${money(usado)} del saldo a favor?`)) return;
    setBusy(true); setFalla("");
    try {
      await api("/financiamientos/" + credito.id + "/recibos", "POST", {
        paidOn: hoySV(),
        amountCents: 0,
        method: "otro",
        notes: nota.trim() || "Se usó el saldo que el cliente tenía a favor.",
        aplicaciones: [
          { concept: "favor", amountCents: -usado, installmentId: null },
          ...filas,
        ],
      });
      setFilas(filaInicial());
      setNota("");
      recargar();
    } catch (err) { setFalla((err as Error).message); } finally { setBusy(false); }
  }

  return (
    <section className="c-card c-pad c-favor" aria-label="Saldo a favor del cliente">
      <div className="c-section-head">
        <h2>Saldo a favor</h2>
        <span>Dinero del cliente que todavía no bajó ninguna deuda</span>
      </div>

      <div className="c-favor-cifras">
        <div>
          <small>Tiene a favor</small>
          <strong>{money(disponible)}</strong>
        </div>
        <div>
          <small>Vas a usar</small>
          <strong className={usado > disponible ? "c-rojo" : undefined}>{money(usado)}</strong>
        </div>
        <div>
          <small>Le quedaría</small>
          <strong className={resto < 0 ? "c-rojo" : undefined}>{money(Math.max(0, resto))}</strong>
        </div>
      </div>

      <ErrorBox message={falla} />

      <ul className="c-reparto-filas">
        {filas.map((f, i) => (
          <li key={i}>
            <select
              aria-label="En qué usarlo"
              value={f.concept}
              onChange={(e) => cambiar(i, { concept: e.target.value as Concepto })}
            >
              <option value="cuota">Abonar a una cuota</option>
              <option value="mora">Pagar la mora de una cuota</option>
              <option value="capital">Abonar al capital</option>
            </select>
            <select
              aria-label="Cuál cuota"
              value={f.installmentId ?? ""}
              onChange={(e) => cambiar(i, { installmentId: e.target.value || null })}
            >
              <option value="">
                {f.concept === "capital" ? "Sin cuota, al crédito entero" : "— elegí la cuota —"}
              </option>
              {credito.cuotas.map((c) => (
                <option key={c.id} value={c.id}>{etiquetaCuota(c)}</option>
              ))}
            </select>
            <input
              aria-label="Cuánto"
              inputMode="decimal"
              className="c-num"
              value={(f.amountCents / 100).toFixed(2)}
              onChange={(e) => {
                const v = centsOrNull(e.target.value);
                if (v !== null) cambiar(i, { amountCents: v });
              }}
            />
            {filas.length > 1 && (
              <button type="button" className="c-link" onClick={() => quitar(i)}>Quitar</button>
            )}
          </li>
        ))}
      </ul>

      <div className="c-reparto-pie">
        <span className={problema ? "c-rojo" : "c-success"}>
          {problema || "Cuadra: " + money(usado)}
        </span>
        <button type="button" className="c-link" onClick={agregar}>+ Agregar renglón</button>
        <button type="button" className="c-link" onClick={repartirSolo}>
          Repartirlo todo en las cuotas más viejas
        </button>
      </div>

      <div className="c-favor-pie">
        <Field label="Nota">
          <input
            value={nota}
            onChange={(e) => setNota(e.target.value)}
            placeholder="Por qué se usó así. Opcional."
            maxLength={1000}
          />
        </Field>
        <button className="c-primary" disabled={busy || !!problema} onClick={aplicar}>
          {busy ? "Aplicando…" : "Usar " + money(usado)}
        </button>
      </div>
    </section>
  );
}

function LosPagos({
  pagos, credito, corrigiendo, alCorregir, recargar,
}: {
  pagos: Pago[] | undefined;
  credito: Credito;
  corrigiendo: Pago | null;
  alCorregir: (p: Pago) => void;
  recargar: () => void;
}) {
  /**
   * Marcar varios pagos para borrarlos de un golpe.
   *
   * Anular y borrar no son lo mismo. Se anula el cheque que rebotó, y ahí el
   * motivo importa porque el cliente va a preguntar. Se borra el dato que
   * nunca debió existir —el monto mal tecleado, el pago cargado dos veces, la
   * fila que entró torcida en una importación—, y pedir un motivo para eso es
   * hacer escribir «me equivoqué» al lado de un pago que nunca pasó.
   *
   * De a uno no alcanza: cuando una carga sale mal hay que rehacerla entera, y
   * mientras se borra de a uno el estado de cuenta va pasando por saldos que
   * nunca existieron.
   */
  const [seleccion, setSeleccion] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [falla, setFalla] = useState("");

  const lista = pagos ?? [];
  const marcado = (id: string) => seleccion.has(id);
  const marcar = (id: string) => {
    const n = new Set(seleccion);
    n.has(id) ? n.delete(id) : n.add(id);
    setSeleccion(n);
  };
  const marcarTodos = () =>
    setSeleccion(seleccion.size === lista.length ? new Set() : new Set(lista.map((p) => p.id)));

  const elegidos = [...seleccion];
  const nSel = elegidos.length;
  const montoSel = lista.filter((p) => seleccion.has(p.id)).reduce((t, p) => t + p.amountCents, 0);

  async function borrarSeleccion() {
    if (busy || !nSel) return;
    const cuanto = money(montoSel);
    if (!confirm(
      `¿Borrar ${nSel === 1 ? "ese pago" : "esos " + nSel + " pagos"}, por ${cuanto} en total?\n\n` +
      `Las cuotas que cubrían vuelven a quedar debiendo. Esto no es anular: no queda nada en el ` +
      `estado de cuenta del cliente.`,
    )) return;

    setBusy(true); setFalla("");
    try {
      const r = await api<{ borrados: number; ajenos: number }>(
        "/financiamientos/" + credito.id + "/recibos/quitar", "POST", { ids: elegidos },
      );
      if (r.ajenos > 0) setFalla(`Se borraron ${r.borrados}. Los otros ${r.ajenos} no eran de este crédito.`);
      setSeleccion(new Set());
      recargar();
    } catch (err) { setFalla((err as Error).message); } finally { setBusy(false); }
  }

  const aQue = (p: Pago) => {
    const partes: string[] = [];
    const cuotas = p.aplicaciones
      .filter((a) => a.concept === "cuota" && a.installmentId)
      .map((a) => credito.cuotas.find((c) => c.id === a.installmentId)?.number)
      .filter((n): n is number => n !== undefined)
      .sort((a, b) => a - b);
    if (cuotas.length === 1) partes.push("cuota " + cuotas[0]);
    else if (cuotas.length > 1) partes.push("cuotas " + cuotas.join(", "));
    const mora = p.aplicaciones.filter((a) => a.concept === "mora").reduce((t, a) => t + a.amountCents, 0);
    if (mora > 0) partes.push(money(mora) + " de mora");
    const capital = p.aplicaciones.filter((a) => a.concept === "capital").reduce((t, a) => t + a.amountCents, 0);
    if (capital > 0) partes.push(money(capital) + " a capital");
    const favor = p.aplicaciones.filter((a) => a.concept === "favor").reduce((t, a) => t + a.amountCents, 0);
    if (favor > 0) partes.push(money(favor) + " a favor");
    return partes.length ? partes.join(" · ") : "—";
  };

  return (
    <section className="c-card c-pad" aria-label="Los pagos">
      <div className="c-section-head">
        <h2>Los pagos</h2>
        <span>{pagos === undefined ? "" : pagos.length === 1 ? "1 pago" : pagos.length + " pagos"}</span>
      </div>

      {pagos === undefined ? (
        <p>Cargando los pagos…</p>
      ) : pagos.length === 0 ? (
        <Empty title="Todavía no hay pagos">
          Cuando anotés el primero aparece acá, y desde este mismo renglón lo podés corregir si el
          monto salió mal.
        </Empty>
      ) : (
        <>
        <ErrorBox message={falla} />
        {nSel > 0 && (
          <div className="c-barra-seleccion">
            <strong>{nSel === 1 ? "1 pago marcado" : nSel + " pagos marcados"}</strong>
            <span>{money(montoSel)}</span>
            <button type="button" className="c-link" onClick={() => setSeleccion(new Set())}>Desmarcar</button>
            <span className="c-sep" />
            <button type="button" className="c-peligro" disabled={busy} onClick={borrarSeleccion}>
              {busy ? "Borrando…" : "Borrar"}
            </button>
          </div>
        )}
        <div className="c-scroll">
          <table>
            <thead>
              <tr>
                <th style={{ width: 34 }}>
                  <input
                    type="checkbox"
                    aria-label="Marcar todos los pagos"
                    checked={lista.length > 0 && seleccion.size === lista.length}
                    onChange={marcarTodos}
                  />
                </th>
                <th>Cuándo</th>
                <th className="c-num">Cuánto</th>
                <th>Cómo pagó</th>
                <th>A qué se aplicó</th>
                <th>Nota</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {pagos.map((p) => (
                <tr key={p.id} style={corrigiendo?.id === p.id ? { background: "#fbf4ef" } : undefined}>
                  <td>
                    <input
                      type="checkbox"
                      aria-label={"Marcar el pago del " + dia(p.paidOn)}
                      checked={marcado(p.id)}
                      onChange={() => marcar(p.id)}
                    />
                  </td>
                  <td className="c-nw">{dia(p.paidOn)}</td>
                  <td className="c-num"><strong>{money(p.amountCents)}</strong></td>
                  <td className="c-nw">{p.method ? METODO_PAGO[p.method] : "—"}{p.reference && <small>{p.reference}</small>}</td>
                  <td>{aQue(p)}</td>
                  <td>{p.notes || <small>—</small>}</td>
                  <td className="c-nw">
                    <button type="button" className="c-link" onClick={() => alCorregir(p)}>
                      {corrigiendo?.id === p.id ? "Corrigiendo…" : "Corregir"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        </>
      )}
    </section>
  );
}

export function FichaFinanciamiento() {
  const { id } = useParams();
  const d = useData<Credito>("/financiamientos/" + id);
  const pagos = useData<Pago[]>("/financiamientos/" + id + "/pagos");
  const [corrigiendo, setCorrigiendo] = useState(false);
  const [pagoACorregir, setPagoACorregir] = useState<Pago | null>(null);
  const c = d.data;

  /** Cualquier cambio toca las dos listas: el crédito y sus pagos. */
  const recargarTodo = () => { d.reload(); pagos.reload(); };

  return (
    <>
      <Link className="c-back" to="/comercial/financiamientos">← Financiamiento</Link>
      <ErrorBox message={d.error} />
      {!c ? (!d.error && <p>Cargando el crédito…</p>) : (
        <>
          <Header
            title={c.label}
            subtitle={c.description || "Crédito a plazos"}
            action={<Link className="c-primary" to="estado-cuenta">Estado de cuenta →</Link>}
          />

          <div className="c-statusbar">
            <Chip estado={c.estado} />
            <button type="button" className="c-link" onClick={() => setCorrigiendo(true)}>Corregir el crédito</button>
            <Link className="c-link" to={"/comercial/clientes/" + c.customerId}>Ver el expediente del cliente →</Link>
            {c.creditorName && <span>Contrato a nombre de {c.creditorName}</span>}
            {(() => {
              /**
               * El día de pago y el vencimiento final salen del calendario, no
               * de un campo que alguien teclea. Así no pueden contradecirlo:
               * si el contrato dice «30 de cada mes», eso ya está en la fecha
               * de la primera cuota, y repetirlo a mano solo abre la puerta a
               * que un día digan cosas distintas.
               */
              const plan = planDePago(c);
              if (!plan) return null;
              return (
                <>
                  <span>Paga {plan.diaTexto}</span>
                  {plan.ultima && <span>Última cuota: {dia(plan.ultima)}</span>}
                </>
              );
            })()}
          </div>

          {c.cuotasSinFecha > 0 && (
            <div className="c-aviso">
              {c.cuotasSinFecha === 1
                ? "Hay 1 cuota sin fecha. "
                : `Hay ${c.cuotasSinFecha} cuotas sin fecha. `}
              Mientras no la tengan no vencen nunca, no suman a lo que el cliente debe hoy y no se
              le puede avisar que le toca pagar. Quitalas y volvé a generarlas poniendo la fecha de
              la primera cuota.
            </div>
          )}

          <div className="c-resumen">
            <div>
              <span>Abonado al crédito</span>
              <strong>{money(c.abonadoAlCapitalCents)}</strong>
              <small>
                {c.seguroPagadoCents > 0
                  ? `Entregó ${money(c.pagadoCents)}, pero ${money(c.seguroPagadoCents)} eran de seguro.`
                  : "Sin contar seguro ni mora."}
              </small>
            </div>
            <div className={c.debeHoyCents > 0 ? "c-debe" : "c-ok"}>
              <span>Debe hoy</span>
              <strong>{c.debeHoyCents > 0 ? money(c.debeHoyCents) : "Nada"}</strong>
            </div>
            <div>
              <span>Le falta en total</span>
              <strong>{c.faltaTotalCents === null ? "—" : money(c.faltaTotalCents)}</strong>
              <small>
                {c.faltaTotalCents === null
                  ? "Todavía no hay calendario que sumar."
                  : "Las cuotas que faltan, con sus intereses. Liquidar hoy sale menos."}
              </small>
            </div>
            <div>
              <span>Si liquida hoy</span>
              <strong>{c.saldoCapitalCents === null ? "—" : money(c.saldoCapitalCents)}</strong>
              <small>
                {c.saldoCapitalCents === null
                  ? "Falta precio, plazo o interés."
                  : "Capital. Sin los intereses que no va a usar."}
              </small>
            </div>
            <div>
              <span>Cuotas</span>
              <strong>
                {c.plazoDelContrato === null ? c.cuotasPagadas : `${c.cuotasPagadas} de ${c.plazoDelContrato}`}
              </strong>
              <small>{c.cuotasQueFaltan === null ? "Falta el plazo del contrato." : `Faltan ${c.cuotasQueFaltan}.`}</small>
            </div>
          </div>

          <ul className="c-avisos" role="status">
            {/*
              La cuota calculada contra la escrita. Si no coinciden, una de las
              dos está mal, y vale más saberlo ahora que cuando el cliente
              reclame. Se tolera un dólar de redondeo: los contratos redondean
              a su manera y no vale la pena discutir centavos.
            */}
            {c.cuotaCalculadaCents !== null && c.installmentCents !== null &&
              Math.abs(c.cuotaCalculadaCents - (c.installmentCents - (c.insuranceCents ?? 0))) > 100 && (
              <li>
                La parte de financiamiento de la cuota es{" "}
                <strong>{money(c.installmentCents - (c.insuranceCents ?? 0))}</strong>
                {(c.insuranceCents ?? 0) > 0 && <> (los {money(c.installmentCents)} menos {money(c.insuranceCents!)} de seguro)</>},
                pero con este capital, este plazo y este interés debería ser{" "}
                <strong>{money(c.cuotaCalculadaCents)}</strong>.
                {c.rateMode === "saldos"
                  ? " Si el contrato cobra el interés plano en vez de sobre saldos, cambialo en «Corregir el crédito»: son dos números muy distintos."
                  : " Revisá si el contrato es sobre saldos en vez de plano."}
              </li>
            )}
            {c.faltaTotalCents === null && (
              <li>
                No se puede decir cuánto le falta en total: el calendario todavía no cubre el
                contrato entero. {c.plazoDelContrato === null
                  ? "Falta el plazo — cuántas cuotas son."
                  : `Hay ${c.cuotas.length} cuotas armadas de las ${c.plazoDelContrato} del contrato.`}{" "}
                Completálo más abajo y el número aparece solo. Mientras tanto sí se pueden
                anotar pagos: para eso está.
              </li>
            )}
            {c.diferidoCents > 0 && (
              <li>{money(c.diferidoCents)} en cuotas diferidas por acuerdo. No cuentan como mora, pero siguen debiéndose.</li>
            )}
            {c.favorCents > 0 && (
              <li>El cliente tiene {money(c.favorCents)} a su favor. Es dinero suyo: se le aplica a la próxima cuota o se le devuelve.</li>
            )}
            {c.moraPendienteCents > 0 && (
              <li>{money(c.moraPendienteCents)} de mora sin pagar.</li>
            )}
            {c.capitalAbonadoCents > 0 && (
              <li>{money(c.capitalAbonadoCents)} abonados a capital. Acortan el crédito, pero no adelantan cuotas: las fechas siguen igual.</li>
            )}
          </ul>

          {corrigiendo && <CorregirCredito credito={c} cerrar={() => setCorrigiendo(false)} alGuardar={d.reload} />}

          <AnotarPago
            credito={c}
            alGuardar={recargarTodo}
            corrigiendo={pagoACorregir}
            dejarDeCorregir={() => setPagoACorregir(null)}
          />

          <LosPagos
            pagos={pagos.data}
            credito={c}
            corrigiendo={pagoACorregir}
            alCorregir={(p) => { setPagoACorregir(p); window.scrollTo({ top: 0, behavior: "smooth" }); }}
            recargar={recargarTodo}
          />
          <div style={{ height: 24 }} />
          <SaldoAFavor credito={c} recargar={recargarTodo} />
          <div style={{ height: 24 }} />
          <Libreta credito={c} recargar={recargarTodo} />
          <div style={{ height: 24 }} />
          <Amortizacion credito={c} pagos={pagos.data} />
        </>
      )}
    </>
  );
}

// --- 4. El estado de cuenta: el papel que se le entrega al cliente --------

/**
 * Lo que el cliente pregunta: cuanto llevo pagado y cuanto me falta.
 *
 * No lleva las notas internas de las cuotas. En la libreta una fila puede decir
 * «a verificar» o «mora cancelada con abono»; eso es para quien cobra. Un papel
 * que ve el cliente con apuntes internos tarde o temprano dice algo que no
 * debia.
 */
export function EstadoCuentaFinanciamiento() {
  const { id } = useParams();
  const d = useData<EstadoDeCuenta>("/financiamientos/" + id + "/estado-cuenta");
  const x = d.data;

  return (
    <>
      <div className="c-no-print">
        <Link className="c-back" to={"/comercial/financiamientos/" + id}>← Volver al crédito</Link>
        <Header
          title="Estado de cuenta"
          subtitle="Para imprimir o guardar en PDF y entregárselo al cliente."
          action={<button className="c-primary" onClick={() => window.print()}>Imprimir / guardar PDF</button>}
        />
        <ErrorBox message={d.error} />
      </div>

      {x && (
        <article className="c-paper">
          <div className="c-paper-top">
            <div>
              <h2>{x.cliente?.name ?? "Cliente"}</h2>
              <p>{x.credito.label}</p>
              {x.credito.description && <p>{x.credito.description}</p>}
              {x.cliente?.phone && <p>{x.cliente.phone}</p>}
            </div>
            <div className="c-paper-number">
              <span>ESTADO DE CUENTA</span>
              <p>Al {dia(x.corte)}</p>
              {x.credito.diaDePago !== null && (
                <p>
                  Paga{" "}
                  {x.credito.periodicity === "trimestral"
                    ? `el ${x.credito.diaDePago}, cada tres meses`
                    : `${x.credito.diaDePago} de cada mes`}
                </p>
              )}
              {x.credito.installmentCents !== null && <p>Cuota de {money(x.credito.installmentCents)}</p>}
            </div>
          </div>

          <div className="c-paper-client">
            <div>
              <h3>Lo que ha entregado</h3>
              <p style={{ fontSize: 24, color: "#24332d" }}><strong>{money(x.entregadoCents)}</strong></p>
              <p>{x.cuotasPagadas === 1 ? "1 cuota cubierta" : x.cuotasPagadas + " cuotas cubiertas"}</p>
{/*
                * El desglose no es adorno. Quien entrego $2,271.52 y lee
                * «abonados al credito: $2,271.52» no tiene como saber que
                * $340.00 se fueron a la aseguradora, y quien lea
                * «$1,931.52» sin explicacion viene a reclamar los $340 que
                * faltan. Las dos cifras juntas contestan la pregunta antes
                * de que se haga.
                *
                * El contrato desglosa la cuota asi, de modo que la hoja del
                * cliente tambien. La cuota se COBRA como un solo numero; eso
                * no cambia.
                */}
              <p style={{ fontSize: 13 }}>
                {x.seguroPagadoCents > 0 ? (
                  <>
                    De eso, {money(x.abonadoAlCapitalCents)} al financiamiento y{" "}
                    {money(x.seguroPagadoCents)} de seguro
                  </>
                ) : (
                  <>De eso, {money(x.llevaPagadoCents)} abonados al crédito</>
                )}
                {x.favorCents > 0 && <>. Quedan {money(x.favorCents)} a su favor</>}.
              </p>
            </div>
            <div>
              <h3>Lo que le falta</h3>
              {x.sinCalendario ? (
                <p style={{ fontSize: 15 }}>
                  No podemos darle este dato todavía porque falta registrar el calendario de cuotas.
                  Preferimos decírselo a darle un número equivocado.
                </p>
              ) : (
                <p style={{ fontSize: 24, color: "#24332d" }}><strong>{money(x.leFaltaPagarCents ?? 0)}</strong></p>
              )}
            </div>
          </div>

          {(x.vencidoCents > 0 || x.moraPendienteCents > 0 || x.diferidoCents > 0 || x.favorCents > 0) && (
            <div className="c-paper-terms">
              <h3>Situación a la fecha</h3>
              {x.vencidoCents > 0 && <p>Cuotas vencidas sin pagar: {money(x.vencidoCents)}</p>}
              {x.moraPendienteCents > 0 && <p>Mora pendiente: {money(x.moraPendienteCents)}</p>}
              {x.diferidoCents > 0 && <p>Cuotas diferidas por acuerdo: {money(x.diferidoCents)}</p>}
              {x.favorCents > 0 && <p>Saldo a su favor: {money(x.favorCents)}</p>}
            </div>
          )}

          <table className="c-paper-lines" style={{ marginTop: 28 }}>
            <thead>
              <tr><th>N°</th><th>Vence</th><th style={{ textAlign: "right" }}>Cuota</th><th style={{ textAlign: "right" }}>Pagado</th><th>Estado</th></tr>
            </thead>
            <tbody>
              {x.cuotas.map((c) => (
                <tr key={c.number}>
                  <td>{c.number}</td>
                  <td>{c.dueDate ? dia(c.dueDate) : "—"}</td>
                  <td className="c-num">{c.expectedCents === null ? "—" : money(c.expectedCents)}</td>
                  <td className="c-num">{money(c.pagadoCents)}</td>
                  <td>{estadoVisible(c, Math.max(0, (c.expectedCents ?? 0) - c.pagadoCents), x.corte).texto}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <footer>
            Documento informativo generado el {dia(x.corte)}. Si algún dato no coincide con sus comprobantes,
            avísenos y lo revisamos.
          </footer>
        </article>
      )}
    </>
  );
}
