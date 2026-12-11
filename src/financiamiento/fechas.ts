/**
 * Las fechas de un calendario de cuotas.
 *
 * Vive aparte porque hay dos cosas que arman calendarios —la pantalla de
 * financiamiento y el script de importacion— y un calendario armado de dos
 * maneras distintas es un cliente al que se le cobra en dos dias distintos.
 */

/**
 * La fecha que cae `meses` despues de `base`, en el dia `ancla`.
 *
 * El ancla importa y es la razon de que esto no encadene una fecha con la
 * siguiente. Un credito que se paga «29 de cada mes» no tiene 29 de febrero:
 * esa cuota cae el 28. Pero si la siguiente se calculara sumandole un mes al
 * 28, marzo caeria el 28, y abril tambien, y el calendario entero quedaria
 * corrido un dia para siempre. Con el ancla, febrero cae el 28 y marzo vuelve
 * al 29, que es lo que dice el contrato.
 */
export function enElPeriodo(base: string, meses: number, ancla: number): string {
  const [a, m] = base.split("-").map(Number);
  const indice = a! * 12 + (m! - 1) + meses;
  const anio = Math.floor(indice / 12);
  const mes = (indice % 12) + 1;
  const ultimo = new Date(Date.UTC(anio, mes, 0)).getUTCDate();
  return `${anio}-${String(mes).padStart(2, "0")}-${String(Math.min(ancla, ultimo)).padStart(2, "0")}`;
}

/** El dia del mes que manda el contrato, leido de una fecha. */
export function diaDe(fecha: string): number {
  return Number(fecha.slice(8, 10));
}
