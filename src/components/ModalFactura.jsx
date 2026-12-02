import { useState, useEffect, useRef, useMemo } from 'react';
import { Modal, Button, Form, Row, Col, Spinner, Alert } from 'react-bootstrap';
import {
  remitosDisponibles,
  disponibleItems,
  cotizarPorItem,
  addFactura,
} from '../api/facturas';
import { addPrefactura, reservarPrefactura } from '../api/prefacturas';

const fechaHoy = () => {
  const d = new Date();
  const mes = String(d.getMonth() + 1).padStart(2, '0');
  const dia = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mes}-${dia}`;
};

/**
 * Modal de facturación POR ÍTEM.
 *   modo='factura'     → crea factura (FACTURA con líneas / ANTICIPO sin líneas)
 *   modo='prefactura'  → crea prefactura (borrador o reserva directa) o,
 *                        con `prefacturaInicial` en BORRADOR, reserva ítems.
 * Selección por ítem de remito con preview de cotización (precios + IVA).
 */
const ModalFactura = ({
  clientes,
  remitoInicial = null,
  clienteInicial = null,
  fechaInicial = null,
  modo = 'factura',
  prefacturaInicial = null,
  onClose,
  onSave,
}) => {
  const remitoInicialRef = useRef(remitoInicial);
  const esPrefactura = modo === 'prefactura';

  const [form, setForm] = useState({
    cliente_id: String(
      prefacturaInicial?.cliente_id ||
        remitoInicial?.destination_client_id ||
        clienteInicial ||
        '',
    ),
    tipo: 'FACTURA',
    fecha: fechaInicial || prefacturaInicial?.fecha || fechaHoy(),
    numero: '',
    cuit_cliente: '',
    notas: '',
    importe: '',
  });
  const [items, setItems] = useState([]);
  const [cargandoItems, setCargandoItems] = useState(false);
  // { [remito_item_id]: { marcado, cantidad } }
  const [seleccion, setSeleccion] = useState({});
  const [cotizacion, setCotizacion] = useState(null);
  const [cotizando, setCotizando] = useState(false);
  const [cotizacionError, setCotizacionError] = useState(null);
  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const esFactura = !esPrefactura && form.tipo === 'FACTURA';
  const requiereItems = esPrefactura || esFactura;

  // ---------- carga de ítems disponibles del cliente ----------
  useEffect(() => {
    if (!requiereItems || !form.cliente_id) {
      setItems([]);
      setSeleccion({});
      setCotizacion(null);
      setCotizacionError(null);
      return undefined;
    }

    let cancelado = false;
    const cargar = async () => {
      try {
        setCargandoItems(true);
        const resRemitos = await remitosDisponibles(form.cliente_id);
        if (cancelado) return;
        const listaRemitos = resRemitos.data || [];
        const ids = listaRemitos.map((r) => r.id);

        let listaItems = [];
        if (ids.length > 0) {
          const resItems = await disponibleItems({ remito_ids: ids });
          if (cancelado) return;
          listaItems = resItems.data || [];
        }

        const inicial = remitoInicialRef.current;
        const nuevaSeleccion = {};
        for (const item of listaItems) {
          const premarcado = Boolean(inicial && inicial.id === item.remito_id);
          nuevaSeleccion[item.id] = {
            marcado: premarcado,
            cantidad: premarcado ? Number(item.disponible) || 0 : '',
          };
        }
        setItems(listaItems);
        setSeleccion(nuevaSeleccion);
        setCotizacion(null);
        setCotizacionError(null);
      } catch (error) {
        console.error('Error al cargar ítems disponibles:', error);
        if (!cancelado) {
          setItems([]);
          setSeleccion({});
        }
      } finally {
        if (!cancelado) setCargandoItems(false);
      }
    };

    cargar();
    return () => {
      cancelado = true;
    };
  }, [form.cliente_id, requiereItems]);

  const lineasMarcadas = useMemo(
    () =>
      items
        .filter((item) => seleccion[item.id]?.marcado)
        .map((item) => ({
          item,
          cantidad: Number(seleccion[item.id]?.cantidad) || 0,
        })),
    [items, seleccion],
  );

  // ---------- preview de cotización (debounce) ----------
  useEffect(() => {
    if (!requiereItems || !form.cliente_id) return undefined;

    const lineas = lineasMarcadas
      .filter((l) => l.cantidad > 0)
      .map((l) => ({
        remito_item_id: l.item.id,
        cantidad_base: l.cantidad,
      }));

    if (lineas.length === 0) {
      setCotizacion(null);
      setCotizacionError(null);
      return undefined;
    }

    let cancelado = false;
    const timer = setTimeout(async () => {
      try {
        setCotizando(true);
        const res = await cotizarPorItem({
          cliente_id: Number(form.cliente_id),
          fecha: form.fecha,
          lineas,
        });
        if (cancelado) return;
        setCotizacion(res.data);
        setCotizacionError(null);
      } catch (error) {
        if (cancelado) return;
        setCotizacion(null);
        setCotizacionError({
          message:
            error.response?.data?.message || 'No se pudo cotizar el detalle',
          detalles: error.response?.data?.detalles || [],
        });
      } finally {
        if (!cancelado) setCotizando(false);
      }
    }, 400);

    return () => {
      cancelado = true;
      clearTimeout(timer);
    };
  }, [lineasMarcadas, form.cliente_id, form.fecha, requiereItems]);

  const toggleItem = (item) => {
    setSeleccion((prev) => ({
      ...prev,
      [item.id]: {
        marcado: !prev[item.id]?.marcado,
        cantidad: !prev[item.id]?.marcado ? Number(item.disponible) || 0 : '',
      },
    }));
  };

  const cambiarCantidad = (item, valor) => {
    setSeleccion((prev) => ({
      ...prev,
      [item.id]: {
        ...prev[item.id],
        marcado:
          valor !== '' && Number(valor) > 0 ? true : prev[item.id]?.marcado,
        cantidad: valor,
      },
    }));
  };

  const validate = () => {
    const newErrors = {};
    if (!form.cliente_id) newErrors.cliente_id = 'Seleccione un cliente';
    if (!form.fecha) newErrors.fecha = 'Ingrese la fecha';
    if (form.numero && form.numero.trim().length > 20) {
      newErrors.numero = 'Máximo 20 caracteres';
    }
    if (form.cuit_cliente && form.cuit_cliente.trim().length > 20) {
      newErrors.cuit_cliente = 'Máximo 20 caracteres';
    }
    if (!esPrefactura && form.tipo === 'ANTICIPO') {
      const importe = form.importe === '' ? null : Number(form.importe);
      if (importe != null && (!Number.isFinite(importe) || importe < 0)) {
        newErrors.importe = 'Importe inválido';
      }
    }

    if (requiereItems) {
      if (lineasMarcadas.length === 0) {
        newErrors.lineas = 'Seleccione al menos un ítem para facturar';
      }
      lineasMarcadas.forEach(({ item, cantidad }) => {
        const disponible = Number(item.disponible) || 0;
        if (!Number.isFinite(cantidad) || cantidad <= 0) {
          newErrors[`item_${item.id}`] = 'Cantidad debe ser mayor a 0';
        } else if (cantidad > disponible + 0.0001) {
          newErrors[`item_${item.id}`] = `Máximo: ${disponible.toFixed(2)}`;
        }
      });
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const armarLineas = () =>
    lineasMarcadas.map(({ item, cantidad }) => ({
      remito_item_id: item.id,
      cantidad_base: cantidad,
    }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;
    try {
      setIsSubmitting(true);
      const clienteId = Number(form.cliente_id);

      if (esPrefactura) {
        const lineas = armarLineas();
        if (prefacturaInicial) {
          await reservarPrefactura(prefacturaInicial.id, { lineas });
        } else {
          await addPrefactura({
            cliente_id: clienteId,
            fecha: form.fecha,
            lineas,
          });
        }
      } else if (form.tipo === 'ANTICIPO') {
        await addFactura({
          cliente_id: clienteId,
          tipo: 'ANTICIPO',
          fecha: form.fecha,
          numero: form.numero.trim() || null,
          // Vacío → se omite para que el backend use el CUIT del cliente.
          ...(form.cuit_cliente.trim()
            ? { cuit_cliente: form.cuit_cliente.trim() }
            : {}),
          notas: form.notas.trim() || null,
          total_externo: form.importe === '' ? null : Number(form.importe),
        });
      } else {
        await addFactura({
          cliente_id: clienteId,
          tipo: 'FACTURA',
          fecha: form.fecha,
          numero: form.numero.trim() || null,
          ...(form.cuit_cliente.trim()
            ? { cuit_cliente: form.cuit_cliente.trim() }
            : {}),
          notas: form.notas.trim() || null,
          lineas: armarLineas(),
        });
      }
      onSave();
    } catch (error) {
      console.error('Error al guardar:', error);
      const data = error.response?.data;
      window.alert(
        data?.message ||
          'No se pudo guardar. Revise los datos e intente de nuevo.',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCrearBorrador = async () => {
    const newErrors = {};
    if (!form.cliente_id) newErrors.cliente_id = 'Seleccione un cliente';
    if (!form.fecha) newErrors.fecha = 'Ingrese la fecha';
    setErrors(newErrors);
    if (Object.keys(newErrors).length > 0) return;
    try {
      setIsSubmitting(true);
      await addPrefactura({
        cliente_id: Number(form.cliente_id),
        fecha: form.fecha,
      });
      onSave();
    } catch (error) {
      console.error('Error al crear borrador:', error);
      window.alert(
        error.response?.data?.message || 'No se pudo crear el borrador',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const titulo = esPrefactura
    ? prefacturaInicial
      ? 'Agregar ítems a la prefactura'
      : 'Nueva Prefactura'
    : 'Nueva Factura';

  return (
    <Modal show onHide={onClose} centered size="xl">
      <Modal.Header closeButton>
        <Modal.Title>{titulo}</Modal.Title>
      </Modal.Header>
      <Form onSubmit={handleSubmit}>
        <Modal.Body>
          <Row className="mb-3">
            <Col md={4}>
              <Form.Label>Cliente *</Form.Label>
              <Form.Select
                value={form.cliente_id}
                disabled={Boolean(prefacturaInicial)}
                onChange={(e) =>
                  setForm({ ...form, cliente_id: e.target.value })
                }
                isInvalid={!!errors.cliente_id}
              >
                <option value="">Seleccionar</option>
                {clientes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.razon_social}
                  </option>
                ))}
              </Form.Select>
              <Form.Control.Feedback type="invalid">
                {errors.cliente_id}
              </Form.Control.Feedback>
            </Col>

            {!esPrefactura && (
              <Col md={2}>
                <Form.Label>Tipo *</Form.Label>
                <Form.Select
                  value={form.tipo}
                  onChange={(e) => setForm({ ...form, tipo: e.target.value })}
                >
                  <option value="FACTURA">Factura</option>
                  <option value="ANTICIPO">Anticipo</option>
                </Form.Select>
              </Col>
            )}

            <Col md={esPrefactura ? 3 : 2}>
              <Form.Label>Fecha *</Form.Label>
              <Form.Control
                type="date"
                value={form.fecha}
                disabled={Boolean(prefacturaInicial)}
                onChange={(e) => setForm({ ...form, fecha: e.target.value })}
                isInvalid={!!errors.fecha}
              />
              <Form.Control.Feedback type="invalid">
                {errors.fecha}
              </Form.Control.Feedback>
            </Col>

            {!esPrefactura && form.tipo === 'FACTURA' && (
              <>
                <Col md={2}>
                  <Form.Label>N° Factura</Form.Label>
                  <Form.Control
                    type="text"
                    maxLength={20}
                    placeholder="Opcional"
                    value={form.numero}
                    onChange={(e) =>
                      setForm({ ...form, numero: e.target.value })
                    }
                    isInvalid={!!errors.numero}
                  />
                  <Form.Control.Feedback type="invalid">
                    {errors.numero}
                  </Form.Control.Feedback>
                </Col>
                <Col md={2}>
                  <Form.Label>CUIT cliente</Form.Label>
                  <Form.Control
                    type="text"
                    maxLength={20}
                    placeholder="Opcional"
                    value={form.cuit_cliente}
                    onChange={(e) =>
                      setForm({ ...form, cuit_cliente: e.target.value })
                    }
                    isInvalid={!!errors.cuit_cliente}
                  />
                  <Form.Control.Feedback type="invalid">
                    {errors.cuit_cliente}
                  </Form.Control.Feedback>
                </Col>
              </>
            )}

            {!esPrefactura && form.tipo === 'ANTICIPO' && (
              <Col md={3}>
                <Form.Label>Importe</Form.Label>
                <Form.Control
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder="Opcional"
                  value={form.importe}
                  onChange={(e) =>
                    setForm({ ...form, importe: e.target.value })
                  }
                  isInvalid={!!errors.importe}
                />
                <Form.Control.Feedback type="invalid">
                  {errors.importe}
                </Form.Control.Feedback>
              </Col>
            )}

            {!esPrefactura && form.tipo === 'FACTURA' && (
              <Col md={2}>
                <Form.Label>Notas</Form.Label>
                <Form.Control
                  type="text"
                  placeholder="Opcional"
                  value={form.notas}
                  onChange={(e) => setForm({ ...form, notas: e.target.value })}
                />
              </Col>
            )}
          </Row>

          {requiereItems && (
            <>
              <h6 className="mb-3">
                {esPrefactura && prefacturaInicial
                  ? 'Ítems a reservar'
                  : 'Ítems de remito a facturar'}
              </h6>

              {!form.cliente_id && (
                <p className="text-muted text-center py-3">
                  Seleccione un cliente para ver sus ítems disponibles
                </p>
              )}

              {form.cliente_id && cargandoItems && (
                <p className="text-muted text-center py-3">
                  <Spinner animation="border" size="sm" className="me-2" />
                  Cargando ítems disponibles...
                </p>
              )}

              {form.cliente_id && !cargandoItems && items.length === 0 && (
                <p className="text-muted text-center py-3">
                  No hay ítems con saldo pendiente de este cliente. Podés
                  revisar los remitos pendientes en el panel de Facturación.
                </p>
              )}

              {!cargandoItems && items.length > 0 && (
                <div className="table-responsive">
                  <table className="table table-sm table-hover align-middle">
                    <thead>
                      <tr>
                        <th style={{ width: '36px' }}></th>
                        <th>Remito</th>
                        <th>Producto</th>
                        <th>Presentación</th>
                        <th className="text-end">Despachado</th>
                        <th className="text-end">Facturado</th>
                        <th className="text-end">Reservado</th>
                        {/* <th className="text-end">Legado</th> */}
                        <th className="text-end">Disponible</th>
                        <th style={{ width: '120px' }}>A facturar</th>
                      </tr>
                    </thead>
                    <tbody>
                      {items.map((item) => {
                        const sel = seleccion[item.id] || {};
                        const sinSaldo = Number(item.disponible) <= 0;
                        return (
                          <tr
                            key={item.id}
                            className={sel.marcado ? 'table-light' : ''}
                          >
                            <td>
                              <Form.Check
                                type="checkbox"
                                checked={Boolean(sel.marcado)}
                                disabled={sinSaldo}
                                onChange={() => toggleItem(item)}
                              />
                            </td>
                            <td>
                              <strong>{item.remito_number}</strong>
                            </td>
                            <td>{item.producto_nombre || '—'}</td>
                            <td>{item.presentacion_nombre || '—'}</td>
                            <td className="text-end">
                              {Number(item.despachado || 0).toFixed(2)}
                            </td>
                            <td className="text-end">
                              {Number(item.facturado || 0).toFixed(2)}
                            </td>
                            <td className="text-end">
                              {Number(item.reservado || 0).toFixed(2)}
                            </td>
                            {/*   <td className="text-end">
                              {Number(item.legado || 0).toFixed(2)}
                            </td> */}
                            <td className="text-end">
                              <strong className={sinSaldo ? 'text-muted' : ''}>
                                {Number(item.disponible || 0).toFixed(2)}
                              </strong>
                            </td>
                            <td>
                              <Form.Control
                                type="number"
                                size="sm"
                                step="0.01"
                                min="0.01"
                                max={item.disponible}
                                disabled={!sel.marcado}
                                value={sel.cantidad ?? ''}
                                onChange={(e) =>
                                  cambiarCantidad(
                                    item,
                                    e.target.value === ''
                                      ? ''
                                      : parseFloat(e.target.value),
                                  )
                                }
                                isInvalid={!!errors[`item_${item.id}`]}
                              />
                              {errors[`item_${item.id}`] && (
                                <div className="invalid-feedback d-block">
                                  {errors[`item_${item.id}`]}
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              {errors.lineas && (
                <div className="text-danger mt-2">{errors.lineas}</div>
              )}

              {cotizando && (
                <div className="text-muted small mt-2">
                  <Spinner animation="border" size="sm" className="me-2" />
                  Cotizando...
                </div>
              )}

              {cotizacionError && (
                <Alert variant="warning" className="py-2 small mt-2 mb-0">
                  <strong>{cotizacionError.message}</strong>
                  {cotizacionError.detalles?.length > 0 && (
                    <ul className="mb-0 mt-1">
                      {cotizacionError.detalles.map((d, idx) => (
                        <li key={idx}>{d.message}</li>
                      ))}
                    </ul>
                  )}
                </Alert>
              )}

              {cotizacion && (
                <div className="mt-3">
                  <h6 className="mb-2">Preview de cotización</h6>
                  <div className="table-responsive">
                    <table className="table table-sm align-middle mb-0">
                      <thead>
                        <tr>
                          <th>Remito</th>
                          <th>Descripción</th>
                          <th className="text-end">Cantidad</th>
                          <th className="text-end">Precio neto</th>
                          <th className="text-end">Descuento</th>
                          <th className="text-end">IVA %</th>
                          <th className="text-end">Neto</th>
                          <th className="text-end">IVA</th>
                          <th className="text-end">Total</th>
                        </tr>
                      </thead>
                      <tbody>
                        {cotizacion.lineas.map((linea) => {
                          const conDescuento =
                            linea.descuento_tipo &&
                            Number(linea.precio_lista) !==
                              Number(linea.precio_neto);
                          return (
                            <tr key={linea.remitoItemId}>
                              <td>{linea.remitoNumber || '—'}</td>
                              <td>{linea.descripcion || '—'}</td>
                              <td className="text-end">
                                {Number(linea.cantidadBase).toFixed(2)}
                              </td>
                              <td className="text-end">
                                {conDescuento ? (
                                  <>
                                    <s className="text-muted me-1">
                                      {Number(linea.precio_lista).toFixed(4)}
                                    </s>
                                    <strong>
                                      {Number(linea.precio_neto).toFixed(4)}
                                    </strong>
                                  </>
                                ) : (
                                  Number(linea.precio_neto).toFixed(4)
                                )}
                              </td>
                              <td className="text-end">
                                {linea.descuento_tipo === 'PERCENTAGE' ? (
                                  <span
                                    className="badge"
                                    style={{ background: '#EF9F27' }}
                                  >
                                    −{Number(linea.descuento_valor)}%
                                  </span>
                                ) : linea.descuento_tipo === 'FIXED' ? (
                                  <span
                                    className="badge"
                                    style={{ background: '#EF9F27' }}
                                  >
                                    −{Number(linea.descuento_valor)}
                                  </span>
                                ) : (
                                  '—'
                                )}
                              </td>
                              <td className="text-end">
                                {Number(linea.porcentaje_iva).toFixed(2)}%
                              </td>
                              <td className="text-end">
                                {Number(linea.neto).toFixed(2)}
                              </td>
                              <td className="text-end">
                                {Number(linea.iva).toFixed(2)}
                              </td>
                              <td className="text-end">
                                <strong>{Number(linea.total).toFixed(2)}</strong>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                      <tfoot>
                        <tr>
                          <td colSpan={6} className="text-end">
                            Totales ({cotizacion.moneda})
                          </td>
                          <td className="text-end">
                            {Number(cotizacion.total_neto).toFixed(2)}
                          </td>
                          <td className="text-end">
                            {Number(cotizacion.total_iva).toFixed(2)}
                          </td>
                          <td className="text-end">
                            <strong>
                              {Number(cotizacion.total).toFixed(2)}
                            </strong>
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </div>
              )}
            </>
          )}

          {!requiereItems && (
            <p className="text-muted mb-0">
              Un anticipo no tiene remitos asociados: solo registra el importe
              recibido del cliente.
            </p>
          )}
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          {esPrefactura && !prefacturaInicial && (
            <Button
              type="button"
              variant="outline-secondary"
              disabled={isSubmitting}
              onClick={handleCrearBorrador}
            >
              Guardar borrador
            </Button>
          )}
          <Button
            type="submit"
            variant="primary"
            disabled={isSubmitting || cotizando}
          >
            {isSubmitting
              ? 'Guardando...'
              : esPrefactura
                ? prefacturaInicial
                  ? 'Reservar ítems'
                  : 'Crear y reservar'
                : 'Crear Factura'}
          </Button>
        </Modal.Footer>
      </Form>
    </Modal>
  );
};

export default ModalFactura;
