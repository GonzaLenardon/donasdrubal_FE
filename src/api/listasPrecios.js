import instance from './axios';

// ---------------------------------------------------------------
// Listas de precios y precios por variante
// ---------------------------------------------------------------

export const allListasPrecios = async () => {
  const res = await instance.get('/stock/listas-precios');
  return res;
};

export const addListaPrecios = async (lista) => {
  const res = await instance.post('/stock/listas-precios', lista);
  return res;
};

export const upListaPrecios = async (lista) => {
  const { id, ...datos } = lista;
  const res = await instance.put(`/stock/listas-precios/${id}`, datos);
  return res;
};

export const delListaPrecios = async (id) => {
  const res = await instance.delete(`/stock/listas-precios/${id}`);
  return res;
};

// ---------------------------------------------------------------
// Precios de una lista (price_list_items)
// ---------------------------------------------------------------

export const allPreciosLista = async (listaId) => {
  const res = await instance.get(`/stock/listas-precios/${listaId}/items`);
  return res;
};

export const addPrecioLista = async (listaId, precio) => {
  const res = await instance.post(`/stock/listas-precios/${listaId}/items`, precio);
  return res;
};

export const upPrecioLista = async (listaId, precio) => {
  const { id, ...datos } = precio;
  const res = await instance.put(`/stock/listas-precios/${listaId}/items/${id}`, datos);
  return res;
};

export const delPrecioLista = async (listaId, itemId) => {
  const res = await instance.delete(`/stock/listas-precios/${listaId}/items/${itemId}`);
  return res;
};
