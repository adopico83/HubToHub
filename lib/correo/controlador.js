// POST /api/correo/analizar. Solo ANALIZA en memoria: no escribe en la base de datos, no guarda el texto y no usa red.
import { leerJson, responder } from '../respuesta.js';
import { extraerDatos } from './extraer.js';

const LIMITES = { asunto: 300, remitente: 200 };

/** Valida el cuerpo. Devuelve { aviso, errores }; `aviso` solo si no hay errores. */
function validarCuerpo(body) {
  const errores = {};
  if (typeof body.texto !== 'string' || !body.texto.trim()) errores.texto = 'Pega el texto del aviso.';
  for (const [campo, max] of Object.entries(LIMITES)) {
    const v = body[campo];
    if (v === undefined || v === null) continue;
    if (typeof v !== 'string') errores[campo] = 'Debe ser texto.';
    else if (v.length > max) errores[campo] = `Máximo ${max} caracteres.`;
  }
  return { aviso: { texto: body.texto, asunto: body.asunto ?? '', remitente: body.remitente ?? '' }, errores };
}

export async function analizar(req, res) {
  const body = await leerJson(req);
  if (!body || Array.isArray(body)) return responder(res, 400, 'El cuerpo debe ser un objeto JSON');
  const { aviso, errores } = validarCuerpo(body);
  if (Object.keys(errores).length) return responder(res, 422, 'Datos no válidos', errores);
  responder(res, 200, 'Propuesta lista: revísala antes de guardar', extraerDatos(aviso));
}
