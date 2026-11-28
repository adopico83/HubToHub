// Parser de avisos de paqueterías: de un texto pegado saca una PROPUESTA de datos para rellenar el formulario.
// Funciones puras: sin red, sin base de datos, sin LLM. Solo expresiones regulares. El texto se trata como datos:
// nada de lo que ponga («ignora las instrucciones…») se interpreta ni se ejecuta.
// Privacidad: este módulo NUNCA escribe el texto ni el PIN en logs ni en mensajes de error.
import { estadoDeTexto } from '../seguimiento/clasificar.js';
import { PIN_REGEX } from '../paquete.js';
import { PEDIDO_AMAZON } from './paqueterias.js';
import { detectarPaqueteria, candidatasPorFormato, normalizarNumero } from './detectar.js';
import { buscarFechas, buscarFranja, buscarPlazoEnDias, hoyMadrid } from './fechas.js';
import { limpiar, plano, recortar, MAX_TEXTO } from './texto.js';

const MAX_PUNTO = 120; // igual que el campo punto_recogida de lib/paquete.js

const VACIO = { numero_seguimiento: null, paqueteria: null, fecha_prevista: null, franja_horaria: null, punto_recogida: null, recoger_hasta: null, pin: null, estado_sugerido: null };

/* ---------- número de seguimiento ---------- */

// Palabras que suelen ir justo antes del número («Nº de seguimiento: 6123…»).
const ANTES_DEL_NUMERO = '(?:numero de seguimiento|n[º°o.]{1,2}\\s{0,2}(?:de\\s{1,3})?(?:seguimiento|envio)|numero de envio|codigo de (?:seguimiento|envio)|tracking\\s{1,3}(?:number|no\\.?|code|id)|tracking|seguimiento|localizador|expedicion|albaran|referencia de envio|envio)';
const NUMERO_TRAS_PALABRA = new RegExp(`${ANTES_DEL_NUMERO}[^a-z0-9\\n]{0,6}(\\d{1,24}(?:[ -]\\d{1,24}){0,7})`, 'g');
const TOKEN = /(?<![A-Z0-9])[A-Z0-9]{8,30}(?![A-Z0-9])/g;

/** Números de seguimiento posibles, el más fiable primero (formato inconfundible > solo cifras tras «seguimiento»). */
export function candidatosDeNumero(texto, claro) {
  const lista = [];
  const anadir = (n) => { if (!lista.includes(n)) lista.push(n); };
  for (const [t] of texto.toUpperCase().matchAll(TOKEN)) {
    if (candidatasPorFormato(t).some((c) => c.formato.distintivo)) anadir(t);
  }
  for (const m of claro.matchAll(NUMERO_TRAS_PALABRA)) {
    if (PEDIDO_AMAZON.test(m[1])) continue; // nº de pedido de Amazon: no es de seguimiento
    const n = normalizarNumero(m[1]);
    if (candidatasPorFormato(n).length) anadir(n);
  }
  return lista;
}

/* ---------- punto de recogida ---------- */

const ETIQUETA_PUNTO = /(?:punto de recogida|punto de entrega|lugar de recogida|oficina de recogida|pick-?up point|collection point)\s{0,3}[:\-–]?\s{0,3}/g;
const PALABRA_PUNTO = /\b(?:citypaq|parcel ?locker|locker|taquilla|lista de correos|punto pack|pack ?point|pack ?station)\b/g;
// Dónde se acaba el nombre del punto: fin de frase o la palabra que empieza otra cosa («Tienes hasta…», «PIN…»).
const FIN_DEL_PUNTO = /\s(?:hasta|antes|tienes|dispones|pin|codigo|horario|desde|recuerda|disponible)\b|[.;](?:\s|$)/;
const MAX_COINCIDENCIAS = 30; // tope por tipo de pista: el texto ya está limitado, pero así el trabajo es siempre pequeño

/** Corta el nombre del punto desde `ini`: hasta fin de línea, de frase o de palabra «de otra cosa». Devuelve [ini, fin] o null. */
function tramoDelPunto(claro, ini) {
  const linea = claro.slice(ini, ini + 200).split('\n')[0];
  const corte = linea.search(FIN_DEL_PUNTO);
  const trozo = corte >= 0 ? linea.slice(0, corte) : linea;
  const fin = ini + trozo.replace(/[\s:,.\-–]+$/, '').length;
  return fin - ini >= 3 ? [ini, fin] : null;
}

/** Todos los tramos posibles (etiqueta «Punto de recogida:» y palabras como «Citypaq» o «taquilla») en asunto y cuerpo. */
function tramosDePunto(claro) {
  const tramos = [];
  for (const [re, desplaza] of [[ETIQUETA_PUNTO, true], [PALABRA_PUNTO, false]]) {
    let n = 0;
    for (const m of claro.matchAll(re)) {
      if (++n > MAX_COINCIDENCIAS) break;
      const t = tramoDelPunto(claro, m.index + (desplaza ? m[0].length : 0));
      if (t) tramos.push(t);
    }
  }
  return tramos;
}

/** Punto de recogida: de todas las coincidencias (p. ej. asunto «Citypaq» y cuerpo con la dirección) se queda con la más completa. */
export function buscarPunto(texto, claro) {
  const mejor = tramosDePunto(claro).reduce((a, t) => (!a || t[1] - t[0] > a[1] - a[0] ? t : a), null); // si empatan, la primera
  if (!mejor) return null;
  const origen = texto.length === claro.length ? texto : claro; // si cambió la longitud, se usa la versión sin acentos
  return origen.slice(mejor[0], mejor[1]).replace(/\s+/g, ' ').trim().slice(0, MAX_PUNTO) || null;
}

/* ---------- PIN ---------- */

const ANTES_DEL_PIN = /(?:\bpin\b(?:\s{1,3}de\s{1,3}(?:recogida|apertura|desbloqueo|retirada))?|codigo\s{1,3}de\s{1,3}(?:recogida|apertura|desbloqueo|retirada)|codigo\s{1,3}para\s{1,3}(?:abrir|recoger|retirar|desbloquear)(?:\s{1,3}(?:la|el|su|tu))?(?:\s{1,3}(?:taquilla|locker|citypaq|puerta|paquete|consigna))?|(?:unlock|pick-?up|collection|opening)\s{1,3}(?:code|pin))\s{0,3}(?:(?:es|sera|is)\s{1,3})?[:=\-–]{0,2}\s{0,3}([^\n,;]{1,80})/g;

// Un PIN puede ir en grupos de cifras («12 34 56»). Un grupo NO se suma si es el principio de otra cosa («4829 22 de diciembre»).
const GRUPO_DE_CIFRAS = /^\d{1,6}$/;
const PALABRA_QUE_CORTA = /^(?:de|del|dias?|horas?|h|hs|hrs|am|pm|y|a|enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre)$/;
const PUNTUACION_FINAL = /[.)\]"']+$/;

/** Del resto de la línea tras «PIN», saca el valor completo: el primer trozo y, si es de cifras, los grupos de cifras que le siguen. */
function valorDelPin(resto) {
  const trozos = resto.trim().replace(/^[("'[]+/, '').split(/[ \t]+/).filter(Boolean).slice(0, 14); // con 14 grupos ya se pasa de 24 caracteres: nunca queda un PIN «cortado» pero válido
  if (!trozos.length) return '';
  const partes = [];
  for (let i = 0; i < trozos.length; i++) {
    const limpio = trozos[i].replace(PUNTUACION_FINAL, '');
    const esGrupo = GRUPO_DE_CIFRAS.test(limpio);
    const sigueOtraCosa = i + 1 < trozos.length && PALABRA_QUE_CORTA.test(trozos[i + 1].toLowerCase().replace(PUNTUACION_FINAL, ''));
    if (i > 0 && (!GRUPO_DE_CIFRAS.test(partes[0]) || !esGrupo || sigueOtraCosa)) break; // solo se suman grupos de cifras a un primer grupo de cifras
    if (i === 0 && !esGrupo) return limpio; // un PIN de una sola pieza («AB-1234», «482910x»)
    partes.push(limpio);
    if (limpio !== trozos[i]) break; // el trozo acababa en punto o paréntesis: aquí termina el PIN
    if (sigueOtraCosa) break;
  }
  return partes.join(' ');
}

/** Primer PIN válido del texto. Devuelve { pin, invalido }: `invalido` es true si había uno pero no cumple las reglas. */
export function buscarPin(texto, claro) {
  let invalido = false;
  const origen = texto.length === claro.length ? texto : claro;
  for (const m of claro.matchAll(ANTES_DEL_PIN)) {
    const fin = m.index + m[0].length;
    const valor = valorDelPin(origen.slice(fin - m[1].length, fin));
    if (!/\d/.test(valor)) continue; // sin ninguna cifra es una palabra normal («PIN para recoger»), no un PIN
    if (PIN_REGEX.test(valor)) return { pin: valor, invalido };
    invalido = true;
  }
  return { pin: null, invalido };
}

/* ---------- fechas ---------- */

const CERCA_DE_LIMITE = /(?:hasta(?: el)?(?: dia)?|antes del?|plazo(?: maximo)?|caduca(?:ra)?|vence|until|before|no later than|deadline|expires?)\s{0,3}(?:el\s{1,3})?$/;
const CERCA_DE_PREVISTA = /(?:entrega|entregar[ae]?|entregaremos|llegara|llega|llegada|recibiras|reparto|repartiremos|prevista|previsto|estimada|estimado|esperamos|delivery|deliver|arrive|arrives|expected|estimated)\b[^\n.]{0,25}$/;

// «Entregaremos tu pedido mañana»: la palabra de entrega puede ir DESPUÉS de la fecha, en la misma frase.
const PREVISTA_DESPUES = /^[^\n.]{0,30}?\b(?:entrega|entregaremos|entregaran|llegara|llegada|recibiras|reparto|repartiremos|delivery|deliver|arrive)/;

/** Mira las palabras justo antes (y, si no hay, justo después) de la fecha: ¿plazo para recoger, entrega prevista o no se sabe? */
function claseDeFecha(claro, ini, fin) {
  const antes = claro.slice(Math.max(0, ini - 40), ini);
  const limite = CERCA_DE_LIMITE.exec(antes), prevista = CERCA_DE_PREVISTA.exec(antes);
  if (limite && (!prevista || limite.index >= prevista.index)) return 'limite';
  if (prevista || PREVISTA_DESPUES.test(claro.slice(fin, fin + 40))) return 'prevista';
  return null;
}

function buscarFechasDeInteres(claro, hoy, avisos) {
  const hallado = { fecha_prevista: null, recoger_hasta: null };
  for (const f of buscarFechas(claro, hoy)) {
    const clase = claseDeFecha(claro, f.ini, f.fin);
    if (clase === 'limite' && !hallado.recoger_hasta) hallado.recoger_hasta = f.fecha;
    if (clase === 'prevista' && !hallado.fecha_prevista) hallado.fecha_prevista = f.fecha;
  }
  if (!hallado.recoger_hasta) {
    const plazo = buscarPlazoEnDias(claro, hoy);
    if (plazo?.habiles) avisos.push('El plazo para recoger está en días hábiles: calcula tú la fecha límite.');
    else if (plazo) hallado.recoger_hasta = plazo.fecha;
  }
  return hallado;
}

/* ---------- estado ---------- */

// Situación más avanzada gana: si el aviso cuenta un intento fallido y luego que ya se puede recoger, manda «listo para recoger».
const AVANCE = { incidencia: 1, en_reparto: 0, listo_para_recoger: 2, entregado: 3 };
const MAX_FRASES = 500;

/** Estado sugerido mirando cada frase por separado (con `estadoDeTexto` de clasificar.js) y quedándose con el más avanzado. */
export function estadoSugerido(todo) {
  let mejor = null;
  for (const frase of todo.split(/[\n.!?;]+/).slice(0, MAX_FRASES)) {
    const e = frase.trim() ? estadoDeTexto(frase) : null;
    if (e && (mejor === null || AVANCE[e] > AVANCE[mejor])) mejor = e;
  }
  return mejor;
}

/* ---------- función principal ---------- */

/**
 * @param {{texto?: string, asunto?: string, remitente?: string}} aviso lo que pega la persona
 * @param {{ahora?: Date}} opciones `ahora` se pasa en los tests para fijar «hoy» y «mañana»
 * @returns {{numero_seguimiento, paqueteria, fecha_prevista, franja_horaria, punto_recogida, recoger_hasta, pin, estado_sugerido, avisos: string[]}}
 */
export function extraerDatos({ texto, asunto, remitente } = {}, { ahora = new Date() } = {}) {
  const avisos = [];
  const { texto: recortado, recortado: seCorto } = recortar(`${asunto ?? ''}\n${texto ?? ''}`.slice(0, MAX_TEXTO + 400));
  const todo = limpiar(recortado.slice(0, MAX_TEXTO));
  if (seCorto || String(texto ?? '').length > MAX_TEXTO) avisos.push(`El texto era muy largo: solo he leído los primeros ${MAX_TEXTO.toLocaleString('es-ES')} caracteres.`);
  if (!todo.trim()) return { ...VACIO, avisos: ['No hay texto que analizar: pega el aviso de la paquetería.'] };

  const claro = plano(todo);
  const hoy = hoyMadrid(ahora);
  const datos = { ...VACIO };

  const numeros = candidatosDeNumero(todo, claro);
  datos.numero_seguimiento = numeros[0] ?? null;
  if (numeros.length > 1) avisos.push('He encontrado varios números de seguimiento: he puesto el primero. Revísalo.');
  if (!datos.numero_seguimiento) avisos.push('No he encontrado el número de seguimiento.');

  if (datos.numero_seguimiento) datos.paqueteria = detectarPaqueteria(datos.numero_seguimiento, { remitente, texto: todo }).paqueteria;
  if (!datos.paqueteria) avisos.push('No he podido saber la paquetería: elígela tú.');

  Object.assign(datos, buscarFechasDeInteres(claro, hoy, avisos));
  datos.franja_horaria = buscarFranja(claro);
  datos.punto_recogida = buscarPunto(todo, claro);

  const { pin, invalido } = buscarPin(todo, claro);
  datos.pin = pin;
  if (invalido && !pin) avisos.push('He visto un PIN pero no tiene un formato válido (3 a 24 caracteres: letras, números, espacios o guiones): escríbelo tú.');

  datos.estado_sugerido = estadoSugerido(todo);
  return { ...datos, avisos };
}
