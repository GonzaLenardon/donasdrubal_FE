import { React, useEffect, useState } from 'react';
import ModalPozos from './ModalPozos';
import { clientePozos, delPozo } from '../api/pozos'; // ← asegurate de exportar deletePozos
import { useNavigate } from 'react-router-dom';
import { useCliente } from '../context/UserContext';
import { apiGenerarInformeMultiplePozos } from '../api/informes';
import generarPDF from '../utils/generarPdf';
import ModalEliminar from './ModalEliminar';
import ModalInformativo from './ModalInformativo';
import Spinner from './Spinner';
import { Modal } from 'bootstrap';
import { useIsMobile } from '../hooks/useIsMobile';

const Pozos = ({ cliente_id }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [pozos, setPozos] = useState([]);
  const [onlyView, setOnlyView] = useState(false);
  const [pozoId, setPozoId] = useState([]);
  const [conclusion, setConclusion] = useState('');
  const [showConclusion, setShowConclusion] = useState(false);
  const [errorConclusion, setErrorConclusion] = useState('');
  const [generando, setGenerando] = useState(false);
  const [msg, setMsg] = useState(false);
  const [loading, setLoading] = useState(false);
  const [showInformativo, setShowInformativo] = useState(false);
  const isMobile = useIsMobile();

  // ── Borrado ───────────────────────────────────────────────────────────────
  const [pozoAEliminar, setPozoAEliminar] = useState(null);
  const [showConfirmarDelete, setShowConfirmarDelete] = useState(false);
  /*  const [showModalBloqueo, setShowModalBloqueo] = useState(false); */

  const navigate = useNavigate();
  const { setSelectedPozo, selectedPozo } = useCliente();

  const user = JSON.parse(localStorage.getItem('user'));
  const isAdmin = user?.rol === 'Administrador';

  useEffect(() => {
    getPozos();
  }, []);

  const getPozos = async () => {
    try {
      const res = await clientePozos(cliente_id);
      setPozos(res.data);
    } catch (error) {
      console.error('Error al traer pozos:', error);
    }
  };

  // ── Informe múltiple ──────────────────────────────────────────────────────

  const handleToggleInforme = (e, pozoIdNum) => {
    e.stopPropagation();
    setPozoId((prev) =>
      prev.includes(pozoIdNum)
        ? prev.filter((i) => i !== pozoIdNum)
        : [...prev, pozoIdNum],
    );
  };

  const todosSeleccionados = pozos.length > 0 && pozos.every((pozo) => pozoId.includes(pozo.id));

  const handleToggleTodosInforme = (e) => {
    e.stopPropagation();
    setPozoId(todosSeleccionados ? [] : pozos.map((pozo) => pozo.id));
  };

  const handleAbrirModalConclusion = () => {
    setConclusion('');
    setErrorConclusion('');
    setShowConclusion(true);
  };

  const handleCerrarModalConclusion = () => {
    if (generando) return;
    setShowConclusion(false);
    setConclusion('');
    setErrorConclusion('');
  };

  const handleConclusion = (e) => {
    setConclusion(e.target.value);
    if (errorConclusion) setErrorConclusion('');
  };

  const generarInformeMultiplesPozos = async () => {
    if (!conclusion.trim()) {
      setErrorConclusion('La conclusión es requerida para generar el informe');
      return;
    }
    try {
      setGenerando(true);
      const blob = await apiGenerarInformeMultiplePozos(
        cliente_id,
        pozoId,
        conclusion.trim(),
      );
      if (blob.type !== 'application/pdf') {
        console.error('El servidor no devolvió un PDF válido');
        return;
      }
      const filename = `informe_${cliente_id}_pozos_${pozoId.join('_')}.pdf`;
      generarPDF(blob, filename, 'download');
      handleCerrarModalConclusion();
      setPozoId([]);
    } catch (error) {
      console.error('Error al generar informe múltiple:', error);
      setErrorConclusion(
        'Ocurrió un error al generar el informe. Intentá nuevamente.',
      );
    } finally {
      setGenerando(false);
    }
  };

  // ── Borrado ───────────────────────────────────────────────────────────────

  /**
   * Al clickear el ícono de basura en una card:
   * - Si el pozo tiene muestras asociadas → muestra ModalInformativo (bloqueo)
   * - Si no tiene muestras               → muestra ModalEliminar (confirmación)
   *
   * Nota: si tu API devuelve el conteo de muestras dentro del objeto pozo
   * (ej: pozo.muestrasAgua o pozo.cantidad_muestras), usá eso directamente.
   * Si no viene en el objeto, reemplazá por un fetch puntual acá.
   */

  const handleConfirmarBorrado = async () => {
    try {
      setShowConfirmarDelete(false);
      await delPozo(pozoAEliminar.id);

      setPozoAEliminar(null);

      setLoading(true);

      setMsg('Eliminando Pozo ...');
      await new Promise((resolve) => setTimeout(resolve, 2000));
      setMsg('Pozo eliminado exitosamente');
      await new Promise((resolve) => setTimeout(resolve, 1500));
      setMsg('');
      await getPozos();
    } catch (error) {
      const status = error.response?.status;
      console.log('LLLLLegggogo aca ');

      if (status === 409) {
        setShowInformativo(true);
        return;
      }

      if (status === 404) {
        alert('El pozo no existe');
        return;
      }

      alert('Error inesperado');
    } finally {
      setLoading(false);
    }
  };

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <>
      <div className="pozos-wrapper">
        <div style={{ margin: '0 auto' }}>
          {/* ── Header ── */}
          <div className="d-flex justify-content-between align-items-center mb-4">
            <div>
              <h2 className="notas-header__title mb-0">Gestión de Pozos</h2>
              <p className="notas-header__subtitle mb-0">
                {pozos.length} pozos registrados
              </p>
            </div>
            <button
              className="pozo-btn-nuevo d-flex align-items-center gap-2"
              onClick={(e) => {
                e.stopPropagation();
                setSelectedPozo({ cliente_id });
                setIsOpen(true);
              }}
            >
              <i className="bi bi-plus-lg" style={{ fontSize: '13px' }}></i>
              {!isMobile ? 'Nuevo Pozo' : ''}
            </button>
          </div>

          {/* ── Barra de selección informe ── */}
          {pozoId.length > 0 && (
            <div className="pozos-selection-bar mb-4">
              <div className="d-flex align-items-center gap-3">
                <div className="pozos-selection-icon">
                  <i className="bi bi-ui-checks"></i>
                </div>
                <div>
                  <span className="pozos-selection-count">{pozoId.length}</span>
                  <span className="pozos-selection-label">
                    {' '}
                    pozo{pozoId.length > 1 ? 's' : ''} seleccionado
                    {pozoId.length > 1 ? 's' : ''}
                  </span>
                </div>
              </div>
              <div className="d-flex gap-2">
                <button
                  className="pozos-btn-limpiar"
                  onClick={() => setPozoId([])}
                >
                  <i className="bi bi-x-lg me-1"></i>Limpiar
                </button>
                <button
                  className="pozos-btn-informe"
                  onClick={handleAbrirModalConclusion}
                >
                  <i className="bi bi-file-earmark-pdf-fill me-2"></i>Generar
                  Informe
                </button>
              </div>
            </div>
          )}

          {pozos.length > 0 && (
            <div className="d-flex justify-content-end mb-3">
              <label
                className="pcard-chk-label"
                onClick={(e) => e.stopPropagation()}
              >
                <input
                  type="checkbox"
                  className="pcard-chk-input"
                  checked={todosSeleccionados}
                  onChange={handleToggleTodosInforme}
                  aria-label="Seleccionar todos los pozos para generar informe"
                />
                <span className="pcard-chk-box">
                  <i className="bi bi-check pcard-chk-icon"></i>
                </span>
                <span className="pcard-chk-text">Seleccionar todos para informe</span>
              </label>
            </div>
          )}

          {/* Listado: tabla en escritorio y filas compactas en móvil */}
          {isMobile ? (
            <div className="container-table rounded shadow-lg">
              {pozos.length === 0 ? (
                <p className="text-center py-4 mb-0">No hay pozos registrados</p>
              ) : (
                <div className="pozos-mobile-list">
                  {pozos.map((pozo) => {
                    const isSelected = pozoId.includes(pozo.id);
                    const estado = pozo?.muestrasAgua?.[0]?.estado || 'Sin muestras';
                    return (
                      <div className="pozos-mobile-row" key={pozo.id}>
                        <div className="d-flex align-items-start gap-2">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={(e) => handleToggleInforme(e, pozo.id)}
                            onClick={(e) => e.stopPropagation()}
                            aria-label={`Incluir ${pozo.nombre} en el informe`}
                          />
                          <button
                            type="button"
                            className="pozos-mobile-name"
                            onClick={() => {
                              setSelectedPozo(pozo);
                              setIsOpen(true);
                              setOnlyView(true);
                            }}
                          >
                            <strong>{pozo.nombre}</strong>
                            <small>#{pozo.id} · {pozo.establecimiento || '-'}</small>
                          </button>
                          <span className="table-badge-secondary">{estado}</span>
                        </div>
                        <div className="d-flex justify-content-end gap-2 mt-2">
                          <button className="table-btn table-btn-view" onClick={() => {
                            setSelectedPozo(pozo);
                            navigate(`/clientes/${cliente_id}/pozos/${pozo.id}/muestras`);
                          }}><i className="bi bi-eye me-1"></i>Ver</button>
                          <button className="table-btn table-btn-edit" onClick={() => {
                            setSelectedPozo(pozo);
                            setOnlyView(false);
                            setIsOpen(true);
                          }}><i className="bi bi-pencil me-1"></i>Editar</button>
                          {isAdmin && <button className="table-btn table-btn-delete" onClick={() => {
                            setPozoAEliminar(pozo);
                            setShowConfirmarDelete(true);
                          }} aria-label={`Eliminar ${pozo.nombre}`}><i className="bi bi-trash3"></i></button>}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <div className="container-table rounded shadow-lg">
              <div className="table-wrapper">
                {pozos.length === 0 ? (
                  <p className="text-center py-5 mb-0">No hay pozos registrados</p>
                ) : (
                  <table className="table mb-0">
                    <thead style={{ position: 'sticky', top: 0, zIndex: 10 }}>
                      <tr>
                        <th><i className="bi bi-droplet-half"></i>Pozo</th>
                        <th><i className="bi bi-building"></i>Establecimiento</th>
                        <th><i className="bi bi-geo-alt-fill"></i>Coordenadas</th>
                        <th><i className="bi bi-flag-fill"></i>Estado</th>
                        <th className="text-center"><i className="bi bi-file-earmark-pdf"></i>Informe</th>
                        <th className="text-center"><i className="bi bi-gear"></i>Acciones</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pozos.map((pozo) => {
                        const estado = pozo?.muestrasAgua?.[0]?.estado || 'Sin muestras';
                        return (
                          <tr key={pozo.id} onClick={() => {
                            setSelectedPozo(pozo);
                            setIsOpen(true);
                            setOnlyView(true);
                          }}>
                            <td><span className="table-text fw-semibold">{pozo.nombre}</span><br /><small>#{pozo.id}</small></td>
                            <td><span className="table-text">{pozo.establecimiento || '-'}</span></td>
                            <td><span className="table-text">{pozo.latitud}, {pozo.longitud}</span></td>
                            <td><span className="table-badge-secondary">{estado}</span></td>
                            <td className="text-center">
                              <input type="checkbox" checked={pozoId.includes(pozo.id)} onClick={(e) => e.stopPropagation()} onChange={(e) => handleToggleInforme(e, pozo.id)} aria-label={`Incluir ${pozo.nombre} en el informe`} />
                            </td>
                            <td><div className="table-actions">
                              <button className="table-btn table-btn-view" onClick={(e) => {
                                e.stopPropagation();
                                setSelectedPozo(pozo);
                                navigate(`/clientes/${cliente_id}/pozos/${pozo.id}/muestras`);
                              }} title="Ver muestras"><i className="bi bi-eye"></i></button>
                              <button className="table-btn table-btn-edit" onClick={(e) => {
                                e.stopPropagation();
                                setSelectedPozo(pozo);
                                setOnlyView(false);
                                setIsOpen(true);
                              }} title="Editar pozo"><i className="bi bi-pencil"></i></button>
                              {isAdmin && <button className="table-btn table-btn-delete" onClick={(e) => {
                                e.stopPropagation();
                                setPozoAEliminar(pozo);
                                setShowConfirmarDelete(true);
                              }} title="Eliminar pozo"><i className="bi bi-trash3"></i></button>}
                            </div></td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ── Modal Pozo ── */}
      {selectedPozo && (
        <ModalPozos
          pozo={selectedPozo}
          isOpen={isOpen}
          onClose={() => setIsOpen(false)}
          onSaved={getPozos}
          onlyView={onlyView}
        />
      )}

      {/* ── Modal Conclusión ── */}
      {showConclusion && (
        <div className="modal-overlay" onClick={handleCerrarModalConclusion}>
          <div className="modal-container" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div className="d-flex align-items-center gap-3">
                <div className="modal-icon">
                  <i className="bi bi-file-earmark-text-fill"></i>
                </div>
                <div>
                  <h3 className="modal-title mb-1">Conclusión del Informe</h3>
                  <p className="modal-subtitle mb-0">
                    Para las últimas muestras de los pozos seleccionados
                  </p>
                </div>
              </div>
              <button
                className="modal-close-btn"
                onClick={handleCerrarModalConclusion}
                disabled={generando}
              >
                <i className="bi bi-x-lg"></i>
              </button>
            </div>

            <div className="p-3 m-2">
              <div className="d-flex align-items-center gap-2 mb-2">
                <i
                  className="bi bi-check-circle-fill"
                  style={{ color: '#22c55e', fontSize: '13px' }}
                ></i>
                <span className="modal-conclusion-resumen-titulo">
                  {pozoId.length} pozo{pozoId.length > 1 ? 's' : ''} incluido
                  {pozoId.length > 1 ? 's' : ''}
                </span>
              </div>
              <div className="d-flex flex-wrap gap-2">
                {pozoId.map((id) => {
                  const pozo = pozos.find((p) => p.id === id);
                  return (
                    <span key={id} className="modal-conclusion-pozo-chip">
                      <i className="bi bi-droplet-fill me-1"></i>
                      {pozo?.nombre ?? `Pozo #${id}`}
                    </span>
                  );
                })}
              </div>
            </div>

            <div className="modal-body-conclusion-pozos">
              <label htmlFor="conclusion" className="modal-conclusion-label">
                Conclusión final <span style={{ color: '#ef4444' }}>*</span>
              </label>
              <textarea
                id="conclusion"
                name="conclusion"
                className={`modal-conclusion-textarea${errorConclusion ? ' modal-conclusion-textarea--error' : ''}`}
                placeholder="Describí las conclusiones del análisis de calidad del agua para los pozos seleccionados..."
                value={conclusion}
                onChange={handleConclusion}
                disabled={generando}
              />
              {errorConclusion ? (
                <div className="modal-conclusion-error">
                  <i className="bi bi-exclamation-triangle-fill"></i>
                  {errorConclusion}
                </div>
              ) : (
                <small className="modal-conclusion-hint">
                  <i className="bi bi-info-circle me-1"></i>
                  Este texto se incluirá como conclusión final en el informe
                  PDF.
                </small>
              )}
            </div>

            <div className="modal-footer">
              <button
                type="button"
                className="btn btn-cancel"
                onClick={handleCerrarModalConclusion}
                disabled={generando}
              >
                <i className="bi bi-x-circle me-1"></i>Cancelar
              </button>
              <button
                type="button"
                className="btn btn-save"
                onClick={generarInformeMultiplesPozos}
                disabled={generando}
              >
                {generando ? (
                  <>
                    <span
                      className="spinner-border spinner-border-sm me-2"
                      role="status"
                      aria-hidden="true"
                    />
                    Generando...
                  </>
                ) : (
                  <>
                    <i className="bi bi-file-earmark-pdf-fill me-1"></i>
                    Generar Informe
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Modal confirmación borrado ── */}
      {showConfirmarDelete && (
        <ModalEliminar
          handleEliminar={handleConfirmarBorrado}
          onCancelar={() => setShowConfirmarDelete(false)}
          servicio="pozo"
          /*  detalle={`${pozoAEliminar.nombre} — ${pozoAEliminar.establecimiento}`} */
          cantidad={1}
        />
      )}

      {/* ── Modal bloqueo por muestras asociadas ── */}

      {showInformativo && (
        <ModalInformativo
          onClose={() => setShowInformativo(false)}
          tipo="Pozos"
          dependencias="muestras de agua"
        />
      )}
      <Spinner loading={loading} msg={msg} />
    </>
  );
};

export default Pozos;
