// Decide de qué paquetería es un número de seguimiento. Hay tres pistas: el formato del número, las palabras
// del texto y el dominio del remitente. Si hay duda devuelve { paqueteria: null, confianza: 'baja' }: NUNCA adivina.
import { PAQUETERIAS, PEDIDO_AMAZON } from './paqueterias.js';
import { plano, dominioDe, esDominio } from './texto.js';

const PUNTOS = { formatoDistintivo: 3, formatoCifras: 1, dominio: 3, palabra: 2 };
const SIN_DECISION = { paqueteria: null, confianza: 'baja' };

/** Número sin espacios ni guiones y en mayúsculas (se escribe «1Z 999 AA1…» o «6123-4567…»). */
export const normalizarNumero = (n) => String(n ?? '').slice(0, 60).toUpperCase().replace(/[\s-]/g, '');

// Las expresiones se «anclan» una sola vez (el número tiene que ser EXACTAMENTE ese formato, no contenerlo).
const ANCLADAS = PAQUETERIAS.map((p) => ({ p, formatos: p.formatos.map((f) => ({ ...f, anclado: new RegExp(`^(?:${f.re.source})$`) })) }));

/** Formato que cumple el número en una paquetería: el mejor encontrado o null. */
function formatoQueCumple(formatos, numero) {
  const cumplidos = formatos.filter((f) => f.anclado.test(numero));
  return cumplidos.find((f) => f.distintivo) ?? cumplidos[0] ?? null;
}

/** Paqueterías cuyo formato encaja con el número (sin mirar nada más). */
export function candidatasPorFormato(numero) {
  const n = normalizarNumero(numero);
  if (!n) return [];
  return ANCLADAS.map(({ p, formatos }) => ({ p, formato: formatoQueCumple(formatos, n) })).filter((c) => c.formato);
}

/** Paquetería a la que pertenece el dominio del remitente, o null. */
export const paqueteriaPorDominio = (dominio) => PAQUETERIAS.find((p) => p.dominios.some((d) => esDominio(dominio, d))) ?? null;

/**
 * @param {string} numero número de seguimiento
 * @param {{remitente?: string, texto?: string}} pistas
 * @returns {{paqueteria: string|null, confianza: 'alta'|'media'|'baja'}}
 */
export function detectarPaqueteria(numero, { remitente, texto } = {}) {
  if (PEDIDO_AMAZON.test(String(numero ?? '').trim())) return SIN_DECISION; // es un pedido, no un envío
  const candidatas = candidatasPorFormato(numero);
  if (!candidatas.length) return SIN_DECISION;

  const dominio = dominioDe(remitente);
  const delDominio = paqueteriaPorDominio(dominio);
  if (delDominio && !candidatas.some((c) => c.p.id === delDominio.id)) return SIN_DECISION; // el remitente contradice al formato

  const claro = plano(String(texto ?? '').slice(0, 20_000));
  const puntuadas = candidatas.map(({ p, formato }) => ({
    p,
    puntos: (formato.distintivo ? PUNTOS.formatoDistintivo : PUNTOS.formatoCifras)
      + (delDominio?.id === p.id ? PUNTOS.dominio : 0)
      + (p.palabras.test(claro) ? PUNTOS.palabra : 0),
  })).sort((a, b) => b.puntos - a.puntos);

  const [mejor, segunda] = puntuadas;
  const ventaja = mejor.puntos - (segunda?.puntos ?? 0);
  if (mejor.puntos < 3 || ventaja < 2) return SIN_DECISION; // sin pistas suficientes o empate
  return { paqueteria: mejor.p.nombre, confianza: mejor.puntos >= 5 ? 'alta' : 'media' };
}
