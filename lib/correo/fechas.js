// Fechas y horas de los avisos, en castellano y algo de inglés. Todo en zona Europe/Madrid y respecto a un `ahora`
// que se pasa desde fuera (así los tests no dependen del día en que se ejecutan). Trabaja sobre texto ya «plano»
// (minúsculas y sin acentos). Las fechas se devuelven como 'AAAA-MM-DD'.

const MESES = { enero: 1, febrero: 2, marzo: 3, abril: 4, mayo: 5, junio: 6, julio: 7, agosto: 8, septiembre: 9, setiembre: 9, octubre: 10, noviembre: 11, diciembre: 12,
  january: 1, february: 2, march: 3, april: 4, may: 5, june: 6, july: 7, august: 8, september: 9, october: 10, november: 11, december: 12 };
const DIAS = { domingo: 0, lunes: 1, martes: 2, miercoles: 3, jueves: 4, viernes: 5, sabado: 6, sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6 };
const R_MES = Object.keys(MESES).join('|');
const R_DIA = Object.keys(DIAS).join('|');

const iso = (a, m, d) => `${a}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const aUtc = (f) => new Date(f + 'T00:00:00Z');

/** Día de hoy en Madrid como 'AAAA-MM-DD'. */
export const hoyMadrid = (ahora = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit' }).format(ahora);

export function sumarDias(fecha, n) {
  const d = aUtc(fecha);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** 'AAAA-MM-DD' si el día existe de verdad (no el 31 de febrero), o null. */
function valida(a, m, d) {
  const f = iso(a, m, d);
  return m >= 1 && m <= 12 && d >= 1 && d <= 31 && aUtc(f).toISOString().slice(0, 10) === f ? f : null;
}

/** Sin año escrito, se toma el más cercano a hoy: si ya pasó hace más de un mes, es del año que viene. */
function conAnio(m, d, hoy) {
  const a = Number(hoy.slice(0, 4));
  const f = valida(a, m, d);
  if (f && f >= sumarDias(hoy, -31)) return f;
  return valida(a + 1, m, d);
}

const anio4 = (a) => (a.length === 2 ? 2000 + Number(a) : Number(a));

/** Próxima fecha (hoy incluido) que cae en ese día de la semana. */
function proximoDia(diaSemana, hoy) {
  const dif = (diaSemana - aUtc(hoy).getUTCDay() + 7) % 7;
  return sumarDias(hoy, dif);
}

// Cada «buscador» devuelve { fecha, ini, fin } o null a partir de un resultado de regex. Se aplican por orden y lo
// que ya se ha leído se tapa con espacios para que no se lea dos veces (p. ej. «martes 3 de diciembre»).
const BUSCADORES = [
  { // martes 3 de diciembre (de 2026)
    re: new RegExp(`(?:\\b(?:${R_DIA})\\s{0,3},?\\s{0,3})?(?:\\bel\\s{1,3})?\\b(\\d{1,2})(?:\\s{1,3}de)?\\s{1,3}(${R_MES})\\b(?:\\s{0,3}(?:de|,)?\\s{0,3}(\\d{4}))?`, 'g'),
    fecha: (m, hoy) => (m[3] ? valida(Number(m[3]), MESES[m[2]], Number(m[1])) : conAnio(MESES[m[2]], Number(m[1]), hoy)),
  },
  { // December 3, 2026
    re: new RegExp(`\\b(${R_MES})\\s{1,3}(\\d{1,2})(?:st|nd|rd|th)?\\b(?:,?\\s{0,3}(\\d{4}))?`, 'g'),
    fecha: (m, hoy) => (m[3] ? valida(Number(m[3]), MESES[m[1]], Number(m[2])) : conAnio(MESES[m[1]], Number(m[2]), hoy)),
  },
  { // 2026-12-03
    re: /(?<![\d/-])(\d{4})-(\d{2})-(\d{2})(?![\d/-])/g,
    fecha: (m) => valida(Number(m[1]), Number(m[2]), Number(m[3])),
  },
  { // 03/12/2026, 3-12-26, 3/12
    re: /(?<![\d/-])(\d{1,2})([/-])(\d{1,2})(?:\2(\d{4}|\d{2}))?(?![\d/-]\d)(?!\d)/g,
    fecha: (m, hoy) => (m[4] ? valida(anio4(m[4]), Number(m[3]), Number(m[1])) : m[2] === '/' ? conAnio(Number(m[3]), Number(m[1]), hoy) : null),
  },
  { // hoy, mañana, pasado mañana (pero no «por la mañana»)
    re: /\b(pasado manana|manana|hoy|today|tomorrow)\b(?<!\b(?:la|esta|de la) manana)/g,
    fecha: (m, hoy) => sumarDias(hoy, { 'pasado manana': 2, manana: 1, tomorrow: 1 }[m[1]] ?? 0),
  },
  { // el martes, el próximo martes (pero no «de lunes a viernes»)
    re: new RegExp(`(?<!\\bde\\s)\\b(${R_DIA})\\b(?!\\s{0,3}(?:a|al|y|-|a la|hasta)\\s{0,3}(?:${R_DIA})\\b)`, 'g'),
    fecha: (m, hoy) => proximoDia(DIAS[m[1]], hoy),
  },
];

/** Todas las fechas del texto, en orden de aparición: [{ fecha, ini, fin }]. */
export function buscarFechas(claro, hoy) {
  let resto = claro;
  const halladas = [];
  for (const { re, fecha } of BUSCADORES) {
    for (const m of resto.matchAll(re)) {
      const f = fecha(m, hoy);
      if (!f) continue;
      halladas.push({ fecha: f, ini: m.index, fin: m.index + m[0].length });
      resto = resto.slice(0, m.index) + ' '.repeat(m[0].length) + resto.slice(m.index + m[0].length);
    }
  }
  return halladas.sort((a, b) => a.ini - b.ini);
}

const hora = (h, m = '00') => (Number(h) <= 23 && Number(m) <= 59 ? `${String(h).padStart(2, '0')}:${m}` : null);

/** Franja horaria: «entre las 10:00 y las 14:00», «de 10 a 14 h», «between 10:00 and 14:00» → '10:00-14:00' o null. */
export function buscarFranja(claro) {
  const m = claro.match(/\b(?:entre las?|between|de las?|de)\s{1,3}(\d{1,2})(?::(\d{2}))?\s{0,3}(?:h|hs|hrs|horas)?\s{1,3}(?:y las?|y|a las?|a|and|to|-)\s{1,3}(\d{1,2})(?::(\d{2}))?\b/);
  if (!m || (!m[2] && !m[4] && !/entre|between|\bh\b|horas/.test(m[0]))) return null; // «de 3 a 5» sin horas ni «entre» no es una franja
  const [a, b] = [hora(m[1], m[2]), hora(m[3], m[4])];
  return a && b ? `${a}-${b}` : null;
}

/** «Tienes 5 días para recogerlo» → fecha límite (hoy + 5). Devuelve { fecha, habiles } o null. Solo cuenta si habla de recoger. */
export function buscarPlazoEnDias(claro, hoy) {
  const FORMAS = [
    /\b(\d{1,2})\s{1,3}dias(?:\s{1,3}(naturales|habiles|laborables))?\s{1,3}(?:de plazo\s{1,3})?para\s{1,3}(?:poder\s{1,3})?(?:recog|retir)/,
    /\b(?:dispones|tienes|cuentas con|dispone)\s{1,3}(?:de\s{1,3})?(\d{1,2})\s{1,3}dias(?:\s{1,3}(naturales|habiles|laborables))?\b(?=[^\n]{0,40}(?:recog|retir))/,
    /\b(\d{1,2})\s{1,3}days\s{1,3}to\s{1,3}(?:collect|pick)/,
    /\bwithin\s{1,3}(\d{1,2})\s{1,3}days\b(?=[^\n]{0,40}(?:collect|pick))/,
  ];
  for (const re of FORMAS) {
    const m = claro.match(re);
    const dias = m ? Number(m[1]) : 0;
    if (dias >= 1 && dias <= 60) return { fecha: sumarDias(hoy, dias), habiles: /habiles|laborables/.test(m[2] ?? '') };
  }
  return null;
}
