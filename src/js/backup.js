/**
 * Formato del archivo de respaldo: armar el sobre, nombrar el archivo y validar
 * lo que se importa. No toca localStorage ni la vista (eso es de store.js y de
 * views/respaldo.js).
 *
 * Sobre: { formato, version, exportado, origen, datos } — `datos` es el estado
 * tal como lo guarda store.js. Al importar también se acepta un seed.json
 * suelto (las 6 claves sin sobre), para cargar una extracción nueva del Excel.
 */
export const FORMAT = 'liquidaciones_esap.respaldo';
export const VERSION = 1;

const KEYS = ['meta', 'pasos', 'alertas', 'contratos', 'avances', 'bitacora'];

/** Fecha local con desfase horario (ej. 2026-11-23T14:30:00-05:00). */
function localIso(d) {
  const pad = (n) => String(Math.abs(n)).padStart(2, '0');
  const off = -d.getTimezoneOffset();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
    + `${off >= 0 ? '+' : '-'}${pad(Math.trunc(off / 60))}:${pad(off % 60)}`;
}

export function buildBackup(data, source, now = new Date()) {
  return { formato: FORMAT, version: VERSION, exportado: localIso(now), origen: source, datos: data };
}

export function backupFileName(now = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `liquidaciones_esap_respaldo_${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
    + `_${pad(now.getHours())}${pad(now.getMinutes())}.json`;
}

export const serialize = (backup) => JSON.stringify(backup, null, 2);

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

const ORIGINS = ['observacion', 'nota', 'app'];

/** Ids de pasos o alertas: enteros positivos sin repetir. */
function validIds(rows) {
  const ids = rows.map((r) => (isObject(r) ? r.id : null));
  return ids.every((id) => Number.isSafeInteger(id) && id > 0) && new Set(ids).size === ids.length;
}

/** Fecha vacía o real en formato AAAA-MM-DD (2026-02-30 no lo es). */
function validDate(v) {
  if (v === null || v === undefined || v === '') return true;
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

/** Lista de problemas del estado (vacía = válido). */
export function validateData(d) {
  if (!isObject(d)) return ['el contenido no es un objeto JSON'];
  const missing = KEYS.filter((k) => !(k in d));
  if (missing.length) return [`faltan claves: ${missing.join(', ')}`];
  const errors = [];
  if (!isObject(d.meta)) errors.push('"meta" debe ser un objeto');
  KEYS.slice(1).forEach((k) => { if (!Array.isArray(d[k])) errors.push(`"${k}" debe ser una lista`); });
  if (errors.length) return errors;

  const ids = new Set();
  d.contratos.forEach((c, i) => {
    if (!isObject(c) || typeof c.id !== 'string' || !c.id) errors.push(`el contrato ${i + 1} no tiene id`);
    else ids.add(c.id);
  });
  if (!d.pasos.length) errors.push('no hay pasos definidos');
  const orphanAvances = d.avances.filter((a) => !isObject(a) || !ids.has(a.contrato)).length;
  const orphanLog = d.bitacora.filter((b) => !isObject(b) || !ids.has(b.contrato)).length;
  if (orphanAvances) errors.push(`${orphanAvances} avances apuntan a contratos que no existen`);
  if (orphanLog) errors.push(`${orphanLog} entradas de bitácora apuntan a contratos que no existen`);
  if (errors.length) return errors; // lo que sigue supone filas bien formadas

  // Valores que la ficha usa como identificador, fecha u origen
  if (!validIds(d.pasos)) errors.push('los ids de los pasos deben ser enteros positivos sin repetir');
  if (!validIds(d.alertas)) errors.push('los ids de las alertas deben ser enteros positivos sin repetir');
  if (errors.length) return errors;
  const items = { paso: new Set(d.pasos.map((p) => p.id)), alerta: new Set(d.alertas.map((a) => a.id)) };
  const badAvances = d.avances.filter((a) => !(Object.hasOwn(items, a.tipo) && items[a.tipo].has(a.item))).length;
  const badDates = d.contratos.filter((c) => !validDate(c.perdida_competencia) || !validDate(c.plazo_cierre)).length;
  const badLogDates = d.bitacora.filter((b) => !validDate(b.fecha)).length;
  const badOrigins = d.bitacora.filter((b) => !ORIGINS.includes(b.origen)).length;
  if (badAvances) errors.push(`${badAvances} avances apuntan a un paso o una alerta que no existe`);
  if (badDates) errors.push(`${badDates} contratos tienen una fecha inválida (se espera AAAA-MM-DD)`);
  if (badLogDates) errors.push(`${badLogDates} entradas de bitácora tienen una fecha inválida (se espera AAAA-MM-DD)`);
  if (badOrigins) errors.push(`${badOrigins} entradas de bitácora tienen un origen desconocido`);
  return errors;
}

/**
 * Lee el texto de un archivo y devuelve { datos, tipo: 'respaldo' | 'semilla',
 * exportado }. Lanza Error con un mensaje legible si el archivo no sirve.
 */
export function parseBackup(text) {
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error('El archivo no es un JSON válido.');
  }
  let datos;
  let tipo;
  if (isObject(json) && 'formato' in json) {
    if (json.formato !== FORMAT) throw new Error('El archivo no es un respaldo de Liquidaciones ESAP.');
    if (json.version !== VERSION) throw new Error(`Versión de respaldo no compatible (${json.version}).`);
    datos = json.datos;
    tipo = 'respaldo';
  } else {
    datos = json;
    tipo = 'semilla';
  }
  const errors = validateData(datos);
  if (errors.length) throw new Error(`El archivo no tiene el formato esperado: ${errors.slice(0, 3).join('; ')}.`);
  return { datos, tipo, exportado: tipo === 'respaldo' ? json.exportado || null : null };
}

/** Cifras para el resumen y la confirmación. */
export function summarize(d) {
  return {
    contratos: d.contratos.length,
    conSeguimiento: d.contratos.filter((c) => c.tiene_tarjeta).length,
    bitacora: d.bitacora.length,
    bitacoraApp: d.bitacora.filter((b) => b.origen === 'app').length,
  };
}
