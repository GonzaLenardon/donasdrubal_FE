import { useState, useEffect, useMemo } from 'react';
import { BadgeDollarSign, Plus, Percent, Pencil, Trash2 } from 'lucide-react';
import {
  allListasPrecios,
  addListaPrecios,
  upListaPrecios,
  delListaPrecios,
  allPreciosLista,
  addPrecioLista,
  upPrecioLista,
  delPrecioLista,
} from '../api/listasPrecios';
import Spinner from './Spinner';
import ModalListaPrecios from './ModalListaPrecios';
import ModalPrecioLista from './ModalPrecioLista';
import ModalAlicuotas from './ModalAlicuotas';
import ModalEliminar from './ModalEliminar';
import { useIsMobile } from '../hooks/useIsMobile';
import '../css/page-header.css';

const ACTIVE_COLOR = '#146c43';
const INACTIVE_COLOR = '#6c757d';

const ListasPrecios = () => {
  const [listas, setListas] = useState([]);
  const [listaSeleccionadaId, setListaSeleccionadaId] = useState(null);
  const [precios, setPrecios] = useState([]);
  const [preciosCargando, setPreciosCargando] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [modalLista, setModalLista] = useState(null);
  const [modalPrecio, setModalPrecio] = useState(null);
  const [modalAlicuotasOpen, setModalAlicuotasOpen] = useState(false);
  const [elementoAEliminar, setElementoAEliminar] = useState(null);

  const isMobile = useIsMobile();
  const isAdmin =
    JSON.parse(localStorage.getItem('user'))?.rol === 'Administrador';

  useEffect(() => {
    getListas();
  }, []);

  useEffect(() => {
    if (listaSeleccionadaId) {
      getPrecios(listaSeleccionadaId);
    } else {
      setPrecios([]);
    }
  }, [listaSeleccionadaId]);

  const getListas = async () => {
    try {
      setLoading(true);
      setError('');
      const res = await allListasPrecios();
      const data = res.data || [];
      setListas(data);
      setListaSeleccionadaId((prev) => {
        if (prev && data.some((l) => l.id === prev)) return prev;
        return data[0]?.id ?? null;
      });
    } catch (err) {
      console.error('Error al cargar listas de precios:', err);
      setError('No se pudieron cargar las listas de precios.');
    } finally {
      setLoading(false);
    }
  };

  const getPrecios = async (listaId) => {
    try {
      setPreciosCargando(true);
      const res = await allPreciosLista(listaId);
      setPrecios(res.data?.items || []);
    } catch (err) {
      console.error('Error al cargar precios:', err);
      setPrecios([]);
    } finally {
      setPreciosCargando(false);
    }
  };

  const listaSeleccionada = useMemo(
    () => listas.find((l) => l.id === listaSeleccionadaId) ?? null,
    [listas, listaSeleccionadaId],
  );

  const handleGuardarLista = async (lista) => {
    try {
      if (lista.id) {
        await upListaPrecios(lista);
      } else {
        const res = await addListaPrecios(lista);
        setListaSeleccionadaId(res.data?.id ?? listaSeleccionadaId);
      }
      setModalLista(null);
      await getListas();
    } catch (err) {
      console.error('Error al guardar lista:', err);
      window.alert(
        err.response?.data?.message || 'No se pudo guardar la lista.',
      );
      throw err;
    }
  };

  const handleGuardarPrecio = async (precio) => {
    if (!listaSeleccionada) return;
    try {
      if (precio.id) {
        await upPrecioLista(listaSeleccionada.id, precio);
      } else {
        await addPrecioLista(listaSeleccionada.id, precio);
      }
      setModalPrecio(null);
      await Promise.all([
        getPrecios(listaSeleccionada.id),
        getListas(),
      ]);
    } catch (err) {
      console.error('Error al guardar precio:', err);
      window.alert(
        err.response?.data?.message || 'No se pudo guardar el precio.',
      );
      throw err;
    }
  };

  const handleToggleLista = async (lista) => {
    try {
      await upListaPrecios({ ...lista, activo: !lista.activo });
      await getListas();
    } catch (err) {
      console.error('Error al cambiar estado de lista:', err);
      window.alert(
        err.response?.data?.message || 'No se pudo cambiar el estado.',
      );
    }
  };

  const handleTogglePrecio = async (precio) => {
    if (!listaSeleccionada) return;
    try {
      await upPrecioLista(listaSeleccionada.id, {
        id: precio.id,
        activo: !precio.activo,
      });
      await Promise.all([
        getPrecios(listaSeleccionada.id),
        getListas(),
      ]);
    } catch (err) {
      console.error('Error al cambiar estado de precio:', err);
      window.alert(
        err.response?.data?.message || 'No se pudo cambiar el estado.',
      );
    }
  };

  const confirmarEliminar = async () => {
    if (!elementoAEliminar) return;
    try {
      if (elementoAEliminar.tipo === 'lista') {
        await delListaPrecios(elementoAEliminar.dato.id);
        await getListas();
      } else {
        await delPrecioLista(
          listaSeleccionada.id,
          elementoAEliminar.dato.id,
        );
        await Promise.all([
          getPrecios(listaSeleccionada.id),
          getListas(),
        ]);
      }
    } catch (err) {
      console.error('Error al desactivar:', err);
      window.alert(
        err.response?.data?.message || 'No se pudo desactivar.',
      );
    } finally {
      setElementoAEliminar(null);
    }
  };

  const formatPrecio = (valor, moneda) => {
    if (valor == null || valor === '') return '—';
    const n = Number(valor);
    if (!Number.isFinite(n)) return '—';
    return `${n.toFixed(4)} ${moneda || ''}`.trim();
  };

  const formatVigencia = (desde, hasta) => {
    const d = desde ? new Date(desde).toLocaleDateString('es-AR') : '—';
    const h = hasta ? new Date(hasta).toLocaleDateString('es-AR') : 'sin vencimiento';
    return `${d} → ${h}`;
  };

  const renderBadgeEstado = (activo) => (
    <span
      className="lista-badge"
      style={{ backgroundColor: activo ? ACTIVE_COLOR : INACTIVE_COLOR }}
    >
      {activo ? 'ACTIVA' : 'DESACTIVADA'}
    </span>
  );

  if (loading) return <Spinner />;

  return (
    <div className="lista py-4">
      <div className="d-flex justify-content-between align-items-center mb-4 flex-wrap gap-2">
        <div>
          <h2 className="page-header__title">
            <BadgeDollarSign size={22} className="page-header__icon" />
            Listas de Precios
          </h2>
          <p className="page-header__subtitle">
            {listas.length} lista{listas.length !== 1 ? 's' : ''} de{' '}
            precios · precios netos por unidad base
          </p>
        </div>
        <div className="d-flex gap-2">
          <button
            className="btn btn-outline-secondary d-flex align-items-center gap-2"
            onClick={() => setModalAlicuotasOpen(true)}
          >
            <Percent size={16} />
            {!isMobile && 'Alícuotas de IVA'}
          </button>
          {isAdmin && (
            <button
              className="btn btn-primary d-flex align-items-center gap-2"
              onClick={() => setModalLista({})}
            >
              <Plus size={16} />
              {!isMobile && 'Nueva Lista'}
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="alert alert-danger" role="alert">
          {error}
        </div>
      )}

      <div className="d-flex gap-3 align-items-start flex-wrap">
        {/* Columna izquierda: listas */}
        <div className="lista-surface" style={{ minWidth: 280, flex: '0 0 300px' }}>
          <div className="lista-surface__header">
            <h3 className="lista-surface__title">Listas</h3>
          </div>
          {listas.length === 0 ? (
            <div className="lista-vacio p-3 text-muted">
              Sin listas de precios registradas.
            </div>
          ) : (
            <div className="list-group list-group-flush">
              {listas.map((lista) => (
                <button
                  key={lista.id}
                  type="button"
                  className={`list-group-item list-group-item-action d-flex justify-content-between align-items-center ${
                    lista.id === listaSeleccionadaId ? 'active' : ''
                  }`}
                  onClick={() => setListaSeleccionadaId(lista.id)}
                  style={{ cursor: 'pointer' }}
                >
                  <span>
                    {lista.nombre}
                    <small className={lista.id === listaSeleccionadaId ? 'ms-2' : 'text-muted ms-2'}>
                      {lista.moneda} · {lista.precios_count} precio
                      {lista.precios_count !== 1 ? 's' : ''} ·{' '}
                      {lista.clientes_count} cliente
                      {lista.clientes_count !== 1 ? 's' : ''}
                    </small>
                    {!lista.activo && (
                      <small
                        className={
                          lista.id === listaSeleccionadaId
                            ? 'ms-2 fst-italic'
                            : 'text-muted ms-2 fst-italic'
                        }
                      >
                        (desactivada)
                      </small>
                    )}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Columna derecha: precios de la lista seleccionada */}
        <div className="lista-surface flex-grow-1" style={{ minWidth: 320 }}>
          <div className="lista-surface__header d-flex justify-content-between align-items-center">
            <h3 className="lista-surface__title">
              {listaSeleccionada
                ? `Precios — ${listaSeleccionada.nombre} (${listaSeleccionada.moneda})`
                : 'Precios'}
            </h3>
            {isAdmin && listaSeleccionada && (
              <div className="d-flex gap-2">
                <button
                  className="btn btn-sm btn-outline-primary"
                  onClick={() => setModalLista(listaSeleccionada)}
                  title="Editar lista"
                >
                  <Pencil size={14} />
                </button>
                <button
                  className="btn btn-sm btn-primary d-flex align-items-center gap-1"
                  onClick={() => setModalPrecio({})}
                >
                  <Plus size={14} />
                  {!isMobile && 'Nuevo Precio'}
                </button>
              </div>
            )}
          </div>

          {!listaSeleccionada ? (
            <div className="lista-vacio p-4 text-center text-muted">
              Seleccione una lista para ver sus precios.
            </div>
          ) : preciosCargando ? (
            <div className="p-4 text-center">
              <Spinner />
            </div>
          ) : (
            <div className="table-responsive">
              <table className="table table-hover mb-0">
                <thead>
                  <tr>
                    <th>Producto</th>
                    <th>Presentación</th>
                    <th>Precio (unidad base)</th>
                    <th>Vigencia</th>
                    <th className="text-center">Estado</th>
                    {isAdmin && (
                      <th className="text-end">Acciones</th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {precios.length === 0 ? (
                    <tr>
                      <td
                        colSpan={isAdmin ? 6 : 5}
                        className="text-center text-muted py-4"
                      >
                        Sin precios cargados en esta lista.
                      </td>
                    </tr>
                  ) : (
                    precios.map((precio) => (
                      <tr
                        key={precio.id}
                        style={
                          precio.activo
                            ? undefined
                            : { opacity: 0.55, fontStyle: 'italic' }
                        }
                      >
                        <td>
                          {precio.variante?.producto?.nombre || '—'}
                          {precio.variante?.codigo && (
                            <small className="text-muted ms-1">
                              ({precio.variante.codigo})
                            </small>
                          )}
                        </td>
                        <td>
                          {precio.variante?.presentacion?.nombre || '—'}
                          {precio.variante?.presentacion?.cantidad_base != null && (
                            <small className="text-muted ms-1">
                              ({Number(precio.variante.presentacion.cantidad_base)}{' '}
                              u. base)
                            </small>
                          )}
                        </td>
                        <td>
                          {formatPrecio(
                            precio.precio_neto,
                            listaSeleccionada.moneda,
                          )}
                        </td>
                        <td>
                          <small>
                            {formatVigencia(precio.valid_from, precio.valid_to)}
                          </small>
                        </td>
                        <td className="text-center">
                          {isAdmin ? (
                            <div className="form-check form-switch d-flex justify-content-center mb-0">
                              <input
                                className="form-check-input"
                                type="checkbox"
                                checked={!!precio.activo}
                                onChange={() => handleTogglePrecio(precio)}
                                title="Activar/desactivar este precio"
                              />
                            </div>
                          ) : (
                            renderBadgeEstado(precio.activo)
                          )}
                        </td>
                        {isAdmin && (
                          <td className="text-end">
                            <button
                              className="btn btn-sm btn-outline-primary me-2"
                              onClick={() => setModalPrecio(precio)}
                              title="Editar"
                            >
                              <Pencil size={14} />
                            </button>
                            {precio.activo && (
                              <button
                                className="btn btn-sm btn-outline-danger"
                                onClick={() =>
                                  setElementoAEliminar({
                                    tipo: 'precio',
                                    dato: precio,
                                  })
                                }
                                title="Desactivar"
                              >
                                <Trash2 size={14} />
                              </button>
                            )}
                          </td>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Selector de estado de la lista seleccionada + eliminar lista */}
      {isAdmin && listaSeleccionada && (
        <div className="d-flex gap-3 align-items-center mt-3 flex-wrap">
          <div className="form-check form-switch mb-0">
            <input
              className="form-check-input"
              type="checkbox"
              id="listaActivaSwitch"
              checked={!!listaSeleccionada.activo}
              onChange={() => handleToggleLista(listaSeleccionada)}
            />
            <label className="form-check-label" htmlFor="listaActivaSwitch">
              Lista {listaSeleccionada.activo ? 'activa' : 'desactivada'}
            </label>
          </div>
          {listaSeleccionada.activo && (
            <button
              className="btn btn-sm btn-outline-danger d-flex align-items-center gap-1"
              onClick={() =>
                setElementoAEliminar({
                  tipo: 'lista',
                  dato: listaSeleccionada,
                })
              }
            >
              <Trash2 size={14} />
              Desactivar lista
            </button>
          )}
        </div>
      )}

      {modalLista && (
        <ModalListaPrecios
          lista={modalLista.id ? modalLista : null}
          onClose={() => setModalLista(null)}
          onSave={handleGuardarLista}
        />
      )}

      {modalPrecio && listaSeleccionada && (
        <ModalPrecioLista
          lista={listaSeleccionada}
          precio={modalPrecio.id ? modalPrecio : null}
          onClose={() => setModalPrecio(null)}
          onSave={handleGuardarPrecio}
        />
      )}

      {modalAlicuotasOpen && (
        <ModalAlicuotas
          isAdmin={isAdmin}
          onClose={() => setModalAlicuotasOpen(false)}
        />
      )}

      {elementoAEliminar && (
        <ModalEliminar
          onConfirm={confirmarEliminar}
          onCancel={() => setElementoAEliminar(null)}
          nombre={
            elementoAEliminar.tipo === 'lista'
              ? elementoAEliminar.dato.nombre
              : `precio #${elementoAEliminar.dato.id} (${
                  elementoAEliminar.dato.variante?.producto?.nombre || '—'
                })`
          }
        />
      )}
    </div>
  );
};

export default ListasPrecios;
