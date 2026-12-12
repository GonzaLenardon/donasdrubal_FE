const DOLAR_API_URL = 'https://dolarapi.com/v1/dolares/oficial';
const BLUELYTICS_API_URL = 'https://api.bluelytics.com.ar/v2/latest';

const obtenerJson = async (url) => {
  const response = await fetch(url, { signal: AbortSignal.timeout(7000) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
};

const tipoCambioValido = (valor) => Number.isFinite(valor) && valor > 0;

export const obtenerTipoCambioUsd = async () => {
  try {
    const data = await obtenerJson(DOLAR_API_URL);
    const valor = Number(data?.venta);
    if (tipoCambioValido(valor)) {
      return {
        valor,
        fuente: 'DolarAPI oficial (venta)',
        actualizado: data.fechaActualizacion || null,
      };
    }
  } catch {
    // Si la API principal falla o devuelve un valor inválido, se intenta Bluelytics.
  }

  try {
    const data = await obtenerJson(BLUELYTICS_API_URL);
    const valor = Number(data?.oficial?.value_sell);
    if (tipoCambioValido(valor)) {
      return {
        valor,
        fuente: 'Bluelytics oficial (venta)',
        actualizado: data.last_update || null,
      };
    }
  } catch {
    // El componente permite continuar con una tasa histórica o ingresar una manual.
  }

  throw new Error('No se pudo consultar la cotización oficial del dólar.');
};
