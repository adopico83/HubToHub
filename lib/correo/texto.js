// Utilidades de texto del parser. Funciones puras. Todas las expresiones regulares usan repeticiones con tope
// y sin repeticiones anidadas, para que no puedan «atascarse» (ReDoS) con textos raros.

export const MAX_TEXTO = 20_000;

const SIN_ACENTO = { á: 'a', à: 'a', ä: 'a', â: 'a', é: 'e', è: 'e', ë: 'e', ê: 'e', í: 'i', ì: 'i', ï: 'i', î: 'i', ó: 'o', ò: 'o', ö: 'o', ô: 'o', ú: 'u', ù: 'u', ü: 'u', û: 'u', ñ: 'n' };

// Control (menos \n y \t) y caracteres invisibles: espacio de ancho cero, marcas de dirección, separadores de línea y BOM.
const CONTROL_E_INVISIBLES = new RegExp('[\\u0000-\\u0008\\u000B\\u000C\\u000E-\\u001F\\u007F\\u200B-\\u200F\\u2028\\u2029\\u2060\\uFEFF]', 'g');

/** Quita caracteres de control e invisibles (menos salto de línea y tabulador). */
export const limpiar = (t) => String(t ?? '').normalize('NFC').replace(CONTROL_E_INVISIBLES, ' ');

/** Minúsculas y sin acentos (ñ → n). Mantiene la longitud para poder cortar el texto original con las mismas posiciones. */
export const plano = (t) => t.toLowerCase().replace(/[áàäâéèëêíìïîóòöôúùüûñ]/g, (c) => SIN_ACENTO[c]);

/** Recorta a MAX_TEXTO. Devuelve { texto, recortado }. */
export function recortar(t) {
  const s = String(t ?? '');
  return s.length > MAX_TEXTO ? { texto: s.slice(0, MAX_TEXTO), recortado: true } : { texto: s, recortado: false };
}

/** Dominio de un remitente («Correos <avisos@correos.es>» → «correos.es»), o null. */
export function dominioDe(remitente) {
  const m = String(remitente ?? '').slice(0, 300).toLowerCase().match(/@([a-z0-9][a-z0-9.-]{0,100})/);
  return m ? m[1].replace(/[.>]+$/, '') : null;
}

/** ¿El dominio es `base` o un subdominio suyo? («avisos.correos.es» sí; «micorreos.es» no). */
export const esDominio = (dominio, base) => Boolean(dominio) && (dominio === base || dominio.endsWith('.' + base));
