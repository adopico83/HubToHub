import { manejador } from '../../lib/manejador.js';
import { analizar } from '../../lib/correo/controlador.js';

// POST /api/correo/analizar: analiza el texto de un aviso y devuelve una propuesta. No guarda nada.
export default manejador({ POST: analizar });
