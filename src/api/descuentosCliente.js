import instance from './axios';

// ---------------------------------------------------------------
// Descuentos particulares por cliente (cliente + producto)
// ---------------------------------------------------------------

export const allDescuentosCliente = async (clienteId) => {
  const res = await instance.get('/stock/descuentos-cliente', {
    params: { cliente_id: clienteId },
  });
  return res;
};

export const addDescuentoCliente = async (descuento) => {
  const res = await instance.post('/stock/descuentos-cliente', descuento);
  return res;
};

export const upDescuentoCliente = async (descuento) => {
  const { id, ...datos } = descuento;
  const res = await instance.put(`/stock/descuentos-cliente/${id}`, datos);
  return res;
};

export const delDescuentoCliente = async (id) => {
  const res = await instance.delete(`/stock/descuentos-cliente/${id}`);
  return res;
};

// ---------------------------------------------------------------
// Lista de precios del cliente (vista pestaña Precios)
// ---------------------------------------------------------------

export const getListaPreciosCliente = async (clienteId, fecha = null) => {
  const res = await instance.get('/stock/descuentos-cliente/lista', {
    params: fecha ? { cliente_id: clienteId, fecha } : { cliente_id: clienteId },
  });
  return res;
};

// Aplicación masiva de % (historial por cierre) sobre los productos indicados
export const applyDescuentoMasivo = async (payload) => {
  const res = await instance.post('/stock/descuentos-cliente/masivo', payload);
  return res;
};
