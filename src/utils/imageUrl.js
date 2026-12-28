const API_URL = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');

export const resolverUrlImagen = (valor) => {
  if (!valor) return null;

  const texto = String(valor).trim();
  if (!texto) return null;

  if (
    /^(https?:)?\/\//i.test(texto) ||
    texto.startsWith('data:') ||
    texto.startsWith('blob:')
  ) {
    return texto;
  }

  const ruta = texto.startsWith('/') ? texto : `/${texto}`;
  return `${API_URL}${ruta}`;
};
