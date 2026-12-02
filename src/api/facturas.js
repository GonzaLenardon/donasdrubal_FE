import instance from './axios';

export const allFacturas = async () => {
  const res = await instance.get('/stock/facturas');
  return res;
};

export const getFactura = async (id) => {
  const res = await instance.get(`/stock/facturas/${id}`);
  return res;
};

export const remitosDisponibles = async (clienteId, incluirNoFacturables = false) => {
  const res = await instance.get('/stock/facturas/remitos-disponibles', {
    params: {
      cliente_id: clienteId,
      ...(incluirNoFacturables ? { incluir_no_facturables: 1 } : {}),
    },
  });
  return res;
};

/**
 * Saldos por ÍTEM: { remito_ids: [1,2] } o { remito_item_ids: [5,6] }.
 * Devuelve por fila: id, remito_id, remito_number, remito_status,
 * producto_nombre, presentacion_nombre + saldos
 * (despachado, facturado, reservado, legado, disponible, estado).
 */
export const disponibleItems = async ({ remito_ids, remito_item_ids } = {}) => {
  const params = {};
  if (remito_ids?.length) params.remito_ids = remito_ids.join(',');
  if (remito_item_ids?.length) params.remito_item_ids = remito_item_ids.join(',');
  const res = await instance.get('/stock/facturas/disponible', { params });
  return res;
};

/**
 * Cotización PREVIA sin escritura: precios vigentes + IVA + disponible.
 * Body: { cliente_id, fecha, lineas: [{remito_item_id, cantidad_base}] }
 * Devuelve { moneda, lineas[], total_neto, total_iva, total }.
 */
export const cotizarPorItem = async (data) => {
  const res = await instance.post('/stock/facturas/cotizar', data);
  return res;
};

export const addFactura = async (factura) => {
  const res = await instance.post('/stock/facturas', factura);
  return res;
};

/**
 * Edita datos de comprobante externo: { numero?, cuit_cliente?,
 * total_externo?, fecha?, notas? }. total_calculado no es editable.
 */
export const actualizarDatosFactura = async (id, data) => {
  const res = await instance.put(`/stock/facturas/${id}/datos`, data);
  return res;
};

export const anularFactura = async (id) => {
  const res = await instance.put(`/stock/facturas/${id}/anular`);
  return res;
};
