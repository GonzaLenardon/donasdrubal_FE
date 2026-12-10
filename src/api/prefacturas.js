import instance from './axios';

export const allPrefacturas = async () => {
  const res = await instance.get('/stock/prefacturas');
  return res;
};

export const getPrefactura = async (id) => {
  const res = await instance.get(`/stock/prefacturas/${id}`);
  return res;
};

/**
 * Body: { cliente_id, fecha, lineas?: [{remito_item_id, cantidad_base}], tipo_cambio?, reservar?: boolean }
 * - con lineas (sin reservar:false) → reserva directa (RESERVADA)
 * - sin lineas → BORRADOR (sin ítems)
 */
export const addPrefactura = async (data) => {
  const res = await instance.post('/stock/prefacturas', data);
  return res;
};

/** Body: { lineas: [{remito_item_id, cantidad_base}], tipo_cambio? } — BORRADOR → RESERVADA. */
export const reservarPrefactura = async (id, data) => {
  const res = await instance.post(`/stock/prefacturas/${id}/reservar`, data);
  return res;
};

/** Libera los ítems RESERVADA (vuelven al disponible). */
export const liberarPrefactura = async (id) => {
  const res = await instance.post(`/stock/prefacturas/${id}/liberar`);
  return res;
};

/**
 * Convierte ítems RESERVADA en factura (total o parcial).
 * Body: { items?: [prefactura_item_id], fecha?, numero?, cuit_cliente?,
 *         total_externo?, tipo_cambio?, notas? }
 * Devuelve { factura, prefactura }.
 */
export const convertirPrefactura = async (id, data) => {
  const res = await instance.post(`/stock/prefacturas/${id}/convertir`, data);
  return res;
};
