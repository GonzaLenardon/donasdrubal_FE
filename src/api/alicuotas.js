import instance from './axios';

// ---------------------------------------------------------------
// Alícuotas de impuestos (tax_rates)
// ---------------------------------------------------------------

export const allAlicuotas = async () => {
  const res = await instance.get('/stock/alicuotas');
  return res;
};

export const addAlicuota = async (alicuota) => {
  const res = await instance.post('/stock/alicuotas', alicuota);
  return res;
};

export const upAlicuota = async (alicuota) => {
  const { id, ...datos } = alicuota;
  const res = await instance.put(`/stock/alicuotas/${id}`, datos);
  return res;
};

export const delAlicuota = async (id) => {
  const res = await instance.delete(`/stock/alicuotas/${id}`);
  return res;
};
