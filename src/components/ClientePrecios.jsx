import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  getListaPreciosCliente,
  applyDescuentoMasivo,
  addDescuentoCliente,
  upDescuentoCliente,
  delDescuentoCliente,
} from '../api/descuentosCliente.js';
import ModalDescuentoCliente from './ModalDescuentoCliente.jsx';

const hoyISO = () => new Date().toISOString().slice(0, 10);

const ClientePrecios = ({ cliente_id }) => {
  const [cargando, setCargando] = useState(true);
  const [cliente, setCliente] = useState(null);
  const [lista, setLista] = useState(null);
  const [filas, setFilas] = useState([]);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState(null);

  const [marcaFiltro, setMarcaFiltro] = useState('');
  const [rubroFiltro, setRubroFiltro] = useState('');
  const [subrubroFiltro, setSubrubroFiltro] = useState('');
  const [busqueda, setBusqueda] = useState('');

  const [seleccion, setSeleccion] = useState(() => new Set());
  const [porcentaje, setPorcentaje] = useState('');
  const [aplicando, setAplicando] = useState(false);

  const [modalFila, setModalFila] = useState(null);

  const user = JSON.parse(localStorage.getItem('user'));
  const isAdmin = user?.rol === 'Administrador';

  const cargar = useCallback(async () => {
    try {
      setCargando(true);
      setError('');
      const res = await getListaPreciosCliente(cliente_id);
      setCliente(res.data?.cliente ?? null);
      setLista(res.data?.lista ?? null);
      setFilas(res.data?.filas ?? []);
    } catch (e) {
      console.error('Error al cargar la lista de precios:', e);
      setError(e.response?.data?.message || 'No se pudo cargar la lista de precios.');
      setLista(null);
      setFilas([]);
    } finally {
      setCargando(false);
    }
  }, [cliente_id]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  // Feedback auto-ocultable (sin divs grandes arriba de la tabla)
  useEffect(() => {
    if (!feedback) return undefined;
    const t = setTimeout(() => setFeedback(null), 4000);
    return () => clearTimeout(t);
  }, [feedback]);

  const opciones = useMemo(() => {
    const distintos = (campo) =>
      [...new Set(filas.map((f) => f[campo]).filter(Boolean))].sort((a, b) =>
        a.localeCompare(b, 'es'),
      );
    return {
      marcas: distintos('marca'),
      rubros: distintos('rubro'),
      subrubros: distintos('subrubro'),
    };
  }, [filas]);

  const filtradas = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return filas.filter((f) => {
      if (marcaFiltro && f.marca !== marcaFiltro) return false;
      if (rubroFiltro && f.rubro !== rubroFiltro) return false;
      if (subrubroFiltro && f.subrubro !== subrubroFiltro) return false;
      if (
        q &&
        !f.producto?.toLowerCase().includes(q) &&
        !f.codigo?.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [filas, marcaFiltro, rubroFiltro, subrubroFiltro, busqueda]);

  // Al cambiar los filtros, la selección se acota a las filas visibles
  useEffect(() => {
    setSeleccion((prev) => {
      if (prev.size === 0) return prev;
      const visibles = new Set(
        filtradas.map((f) => f.product_id).filter(Boolean),
      );
      const next = new Set([...prev].filter((id) => visibles.has(id)));
      return next.size === prev.size ? prev : next;
    });
  }, [filtradas]);

  const idsFiltrados = useMemo(
    () => [...new Set(filtradas.map((f) => f.product_id).filter(Boolean))],
    [filtradas],
  );
  const todosSeleccionados =
    idsFiltrados.length > 0 && idsFiltrados.every((id) => seleccion.has(id));

  const toggleUno = (productId) => {
    setSeleccion((prev) => {
      const next = new Set(prev);
      if (next.has(productId)) next.delete(productId);
      else next.add(productId);
      return next;
    });
  };

  const toggleTodos = () => {
    setSeleccion((prev) => {
      const next = new Set(prev);
      if (todosSeleccionados) {
        idsFiltrados.forEach((id) => next.delete(id));
      } else {
        idsFiltrados.forEach((id) => next.add(id));
      }
      return next;
    });
  };

  const objetivos = seleccion.size > 0 ? [...seleccion] : idsFiltrados;
  const aplicarA = seleccion.size > 0 ? 'seleccionados' : 'filtrados';

  const handleAplicar = async () => {
    const valor = Number(porcentaje);
    if (!Number.isFinite(valor) || valor <= 0 || valor > 100) {
      setError('Ingresá un porcentaje entre 0 y 100.');
      return;
    }
    if (objetivos.length === 0) {
      setError('No hay productos para aplicar el descuento.');
      return;
    }
    const ok = window.confirm(
      `¿Aplicar ${valor}% de descuento a ${objetivos.length} producto(s) ${aplicarA}?\n` +
        'Si ya tienen descuento vigente, se cerrará y reemplazará desde hoy.',
    );
    if (!ok) return;

    try {
      setAplicando(true);
      setError('');
      const res = await applyDescuentoMasivo({
        cliente_id: Number(cliente_id),
        product_ids: objetivos,
        discount_value: valor,
        valid_from: hoyISO(),
      });
      setFeedback({ text: res.data?.message || 'Descuento aplicado' });
      setSeleccion(new Set());
      await cargar();
    } catch (e) {
      console.error('Error al aplicar el descuento masivo:', e);
      setError(e.response?.data?.message || 'No se pudo aplicar el descuento.');
    } finally {
      setAplicando(false);
    }
  };

  const handleGuardarDescuento = async (payload) => {
    try {
      setError('');
      if (payload.id) {
        await upDescuentoCliente(payload);
        setFeedback({ text: 'Descuento actualizado' });
      } else {
        await addDescuentoCliente({
          cliente_id: Number(cliente_id),
          product_id: Number(modalFila.product_id),
          ...payload,
        });
        setFeedback({ text: 'Descuento agregado' });
      }
      await cargar();
    } catch (e) {
      console.error('Error al guardar descuento:', e);
      throw e;
    }
  };

  const handleDesactivar = async (f) => {
    const ok = window.confirm(
      `¿Desactivar el descuento vigente de "${f.producto}"?`,
    );
    if (!ok) return;
    try {
      setError('');
      await delDescuentoCliente(f.descuento_id);
      setFeedback({ text: 'Descuento desactivado' });
      await cargar();
    } catch (e) {
      console.error('Error al desactivar descuento:', e);
      setError(e.response?.data?.message || 'No se pudo desactivar el descuento.');
    }
  };

  const renderDescuento = (f) => {
    if (!f.descuento_tipo) return <span className="text-muted">—</span>;
    if (f.descuento_tipo === 'PERCENTAGE') {
      return (
        <span className="table-badge-secondary" style={{ background: '#EF9F27' }}>
          −{Number(f.descuento_valor)}%
        </span>
      );
    }
    return (
      <span className="table-badge-secondary" style={{ background: '#EF9F27' }}>
        −{Number(f.descuento_valor)} /u base
      </span>
    );
  };

  const renderPrecioFinal = (f) => {
    const listaPrecio = Number(f.precio_lista);
    const final = Number(f.precio_final);
    if (f.descuento_tipo && listaPrecio !== final) {
      return (
        <>
          <s className="text-muted me-1">{listaPrecio.toFixed(4)}</s>
          <strong>{final.toFixed(4)}</strong>
        </>
      );
    }
    return <strong>{final.toFixed(4)}</strong>;
  };

  return (
    <div className="pozos-wrapper">
      <div className="d-flex justify-content-between align-items-center mb-4">
        <div>
          <h2 className="notas-header__title mb-0">Lista de Precios</h2>
          <p className="notas-header__subtitle mb-0">
            {lista
              ? `Precios vigentes en "${lista.nombre}" (${lista.moneda})${cliente ? ` — ${cliente.razon_social}` : ''}`
              : 'Precios y descuentos particulares del cliente'}
          </p>
        </div>
        {lista && (
          <span className="table-badge-secondary">
            {lista.activo ? 'Lista activa' : 'Lista inactiva'}
          </span>
        )}
      </div>

      {error && (
        <div className="alert alert-danger py-2" role="alert">
          <i className="bi bi-exclamation-circle me-1"></i>
          {error}
        </div>
      )}

      {cargando && (
        <div className="container-table rounded shadow-lg">
          <p className="text-center py-5 mb-0">Cargando lista de precios…</p>
        </div>
      )}

      {!cargando && !lista && (
        <div className="container-table rounded shadow-lg">
          <p className="text-center py-5 mb-0">
            Este cliente no tiene una lista de precios asignada. Asignala desde
            la pestaña de edición del cliente.
          </p>
        </div>
      )}

      {!cargando && lista && (
        <>
          {/* ── Filtros: buscador 50% + selects 50% ── */}
          <div className="row g-2 mb-3 align-items-end precios-filtros">
            <div className="col-12 col-md-6">
              <label className="form-label small mb-1" htmlFor="precios-busqueda">
                Buscar producto
              </label>
              <input
                id="precios-busqueda"
                type="text"
                className="form-control"
                placeholder="🔍 Nombre o código"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
              />
            </div>
            <div className="col-6 col-md-2">
              <label className="form-label small mb-1" htmlFor="precios-marca">
                Marca
              </label>
              <select
                id="precios-marca"
                className="form-select"
                value={marcaFiltro}
                onChange={(e) => setMarcaFiltro(e.target.value)}
              >
                <option value="">Todas</option>
                {opciones.marcas.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
            <div className="col-6 col-md-2">
              <label className="form-label small mb-1" htmlFor="precios-rubro">
                Rubro
              </label>
              <select
                id="precios-rubro"
                className="form-select"
                value={rubroFiltro}
                onChange={(e) => setRubroFiltro(e.target.value)}
              >
                <option value="">Todos</option>
                {opciones.rubros.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
            <div className="col-6 col-md-2">
              <label className="form-label small mb-1" htmlFor="precios-subrubro">
                Subrubro
              </label>
              <select
                id="precios-subrubro"
                className="form-select"
                value={subrubroFiltro}
                onChange={(e) => setSubrubroFiltro(e.target.value)}
              >
                <option value="">Todos</option>
                {opciones.subrubros.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* ── Toolbar de acciones (solo Admin): informa + aplica ── */}
          {isAdmin && (
            <div className="d-flex justify-content-between align-items-center gap-3 flex-wrap mb-3 precios-filtros">
              <small className="precios-info">
                <strong>{filtradas.length}</strong> de {filas.length} productos
                {seleccion.size > 0 ? (
                  <>
                    {' '}
                    · <strong>{seleccion.size}</strong> seleccionados — se
                    aplicará a los <strong>seleccionados</strong>
                  </>
                ) : (
                  <> — se aplicará a los <strong>filtrados</strong></>
                )}
              </small>
              <div className="d-flex align-items-center gap-2 flex-wrap">
                <label className="form-label mb-0 small" htmlFor="precios-porcentaje">
                  % a aplicar
                </label>
                <input
                  id="precios-porcentaje"
                  type="number"
                  min="0.01"
                  max="100"
                  step="0.01"
                  className="form-control form-control-sm"
                  style={{ width: 100 }}
                  placeholder="10"
                  value={porcentaje}
                  onChange={(e) => {
                    setPorcentaje(e.target.value);
                    if (error) setError('');
                  }}
                />
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={aplicando || objetivos.length === 0}
                  onClick={handleAplicar}
                >
                  <i className="bi bi-percent-fill me-1"></i>
                  {aplicando
                    ? 'Aplicando…'
                    : `Aplicar % a ${objetivos.length} producto(s)`}
                </button>
                {seleccion.size > 0 && (
                  <button
                    type="button"
                    className="btn btn-outline-secondary btn-sm"
                    onClick={() => setSeleccion(new Set())}
                  >
                    <i className="bi bi-x-lg me-1"></i>Limpiar
                  </button>
                )}
                {feedback && (
                  <small className="precios-feedback ms-1" role="status">
                    <i className="bi bi-check-circle me-1"></i>
                    {feedback.text}
                  </small>
                )}
              </div>
            </div>
          )}

          {/* ── Tabla ── */}
          <div className="container-table rounded shadow-lg">
            <div className="table-wrapper">
              {filtradas.length === 0 ? (
                <p className="text-center py-5 mb-0">
                  {filas.length === 0
                    ? 'Esta lista no tiene precios vigentes para hoy.'
                    : 'No hay productos para los filtros seleccionados.'}
                </p>
              ) : (
                <table className="table mb-0">
                  <thead style={{ position: 'sticky', top: 0, zIndex: 10 }}>
                    <tr>
                      {isAdmin && (
                        <th className="text-center" style={{ width: 40 }}>
                          <input
                            type="checkbox"
                            checked={todosSeleccionados}
                            onChange={toggleTodos}
                            aria-label="Seleccionar todos los productos filtrados"
                          />
                        </th>
                      )}
                      <th>
                        <i className="bi bi-box-seam"></i> Producto
                      </th>
                      <th>
                        <i className="bi bi-bookmark"></i> Marca
                      </th>
                      <th>
                        <i className="bi bi-folder"></i> Rubro
                      </th>
                      <th>
                        <i className="bi bi-folder2-open"></i> Subrubro
                      </th>
                      <th>
                        <i className="bi bi-boxes"></i> Presentación
                      </th>
                      <th className="text-end">
                        <i className="bi bi-cash-coin"></i> Precio lista
                      </th>
                      <th className="text-center">
                        <i className="bi bi-percent"></i> Descuento
                      </th>
                      <th className="text-end">
                        <i className="bi bi-tag"></i> Precio final
                      </th>
                      {isAdmin && (
                        <th className="text-center">
                          <i className="bi bi-gear"></i> Acciones
                        </th>
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {filtradas.map((f) => (
                      <tr key={f.price_list_item_id}>
                        {isAdmin && (
                          <td className="text-center">
                            <input
                              type="checkbox"
                              checked={seleccion.has(f.product_id)}
                              onChange={() => toggleUno(f.product_id)}
                              aria-label={`Seleccionar ${f.producto}`}
                            />
                          </td>
                        )}
                        <td>
                          <span className="table-text fw-semibold">
                            {f.producto}
                          </span>
                          <br />
                          <small className="text-muted">{f.codigo}</small>
                        </td>
                        <td>
                          <span className="table-text">{f.marca || '—'}</span>
                        </td>
                        <td>
                          <span className="table-text">{f.rubro || '—'}</span>
                        </td>
                        <td>
                          <span className="table-text">{f.subrubro || '—'}</span>
                        </td>
                        <td>
                          <span className="table-text">
                            {f.presentacion || '—'}
                          </span>
                        </td>
                        <td className="text-end">
                          <span className="table-text">
                            {Number(f.precio_lista).toFixed(4)}
                          </span>
                        </td>
                        <td className="text-center">{renderDescuento(f)}</td>
                        <td className="text-end">
                          <span className="table-text">
                            {renderPrecioFinal(f)}
                          </span>
                        </td>
                        {isAdmin && (
                          <td className="text-center">
                            <div className="table-actions justify-content-center">
                              {f.descuento_id ? (
                                <>
                                  <button
                                    className="table-btn table-btn-edit"
                                    title="Editar descuento"
                                    onClick={() => setModalFila(f)}
                                  >
                                    <i className="bi bi-pencil"></i>
                                  </button>
                                  <button
                                    className="table-btn table-btn-delete"
                                    title="Desactivar descuento"
                                    onClick={() => handleDesactivar(f)}
                                  >
                                    <i className="bi bi-x-circle"></i>
                                  </button>
                                </>
                              ) : (
                                <button
                                  className="table-btn table-btn-view"
                                  title="Agregar descuento"
                                  onClick={() => setModalFila(f)}
                                >
                                  <i className="bi bi-plus-lg"></i>
                                </button>
                              )}
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </>
      )}

      {modalFila && (
        <ModalDescuentoCliente
          fila={modalFila}
          onClose={() => setModalFila(null)}
          onSave={handleGuardarDescuento}
        />
      )}
    </div>
  );
};

export default ClientePrecios;
