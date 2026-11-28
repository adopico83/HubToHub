// TABLA ÚNICA de paqueterías: formatos de número de seguimiento, dominios de correo y palabras clave.
// ⚠️ A VALIDAR CON CORREOS REALES: los patrones salen de fuentes públicas NO oficiales (heurísticas).
// Si un aviso real no se reconoce, se corrige aquí y en ningún otro sitio.
//
// `distintivo: true`  → el formato es muy particular (letras + cifras) y casi nunca se confunde con otra paquetería.
// `distintivo: false` → solo cifras: choca con otras paqueterías y hace falta una pista más (texto o remitente).

export const PAQUETERIAS = [
  { id: 'correos', nombre: 'Correos',
    formatos: [{ re: /[A-Z]{2}\d{9}ES/, distintivo: true }, { re: /PQ[0-9A-Z]{20,22}/, distintivo: true }],
    dominios: ['correos.es'], palabras: /\b(?:correos(?!\s*express)|citypaq|lista de correos)\b/ },
  { id: 'correos_express', nombre: 'Correos Express',
    formatos: [{ re: /\d{16}/, distintivo: false }],
    dominios: ['correosexpress.com', 'correosexpress.es'], palabras: /\bcorreos\s*express\b/ },
  { id: 'seur', nombre: 'SEUR',
    formatos: [{ re: /\d{13,22}/, distintivo: false }],
    dominios: ['seur.com', 'seur.es'], palabras: /\bseur\b/ },
  { id: 'gls', nombre: 'GLS',
    formatos: [{ re: /\d{11}/, distintivo: false }],
    dominios: ['gls-spain.es', 'gls-group.eu', 'gls-group.com'], palabras: /\bgls\b/ },
  { id: 'mrw', nombre: 'MRW',
    formatos: [{ re: /\d{5}[A-Z]\d{6}/, distintivo: true }],
    dominios: ['mrw.es'], palabras: /\bmrw\b/ },
  { id: 'ctt', nombre: 'CTT',
    formatos: [{ re: /00\d{20}/, distintivo: false }], // 22 cifras: también encaja con SEUR
    dominios: ['ctt.pt', 'cttexpress.com'], palabras: /\bctt(?:\s*express)?\b/ },
  { id: 'inpost', nombre: 'InPost',
    formatos: [{ re: /[56]\d{23}/, distintivo: true }],
    dominios: ['inpost.es', 'inpost.eu', 'inpost.pl'], palabras: /\binpost\b/ },
  { id: 'amazon', nombre: 'Amazon Logistics',
    formatos: [{ re: /TB[ACM]\d{12}/, distintivo: true }],
    dominios: ['amazon.es', 'amazon.com', 'amazon.co.uk'], palabras: /\bamazon\b/ },
  { id: 'ups', nombre: 'UPS',
    formatos: [{ re: /1Z[0-9A-Z]{16}/, distintivo: true }],
    dominios: ['ups.com'], palabras: /\bups\b/ },
  { id: 'dhl', nombre: 'DHL',
    formatos: [{ re: /(?:JD|JJD)\d{10,20}/, distintivo: true }, { re: /\d{10}/, distintivo: false }],
    dominios: ['dhl.com', 'dhl.es', 'dhl.de'], palabras: /\bdhl\b/ },
];

// El nº de PEDIDO de Amazon (123-1234567-1234567) NO es un nº de seguimiento: se descarta siempre.
export const PEDIDO_AMAZON = /^\d{3}-\d{7}-\d{7}$/;
