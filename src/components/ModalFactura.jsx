import { useState, useEffect, useRef, useMemo } from 'react';
import { Modal, Button, Form, Row, Col, Spinner, Alert } from 'react-bootstrap';
import {
  remitosDisponibles,
  disponibleItems,
  cotizarPorItem,
  addFactura,
} from '../api/facturas';
import {
  addPrefactura,
  reservarPrefactura,
  convertirPrefactura,
} from '../api/prefacturas';
import { obtenerTipoCambioUsd } from '../utils/tipoCambioUsd';

const fechaHoy = () => {
  const d = new Date();
  const mes = String(d.getMonth() + 1).padStart(2, '0');
  const dia = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mes}-${dia}`;
};

const formatoPesos = new Intl.NumberFormat('es-AR', {
  style: 'currency',
  currency: 'ARS',
  maximumFractionDigits: 2,
});

/**
 * Modal de facturación POR ÍTEM (unificado).
 *   modo='factura'     → crea factura (FACTURA con líneas / ANTICIPO sin líneas)
 *   modo='prefactura'  → crea prefactura (borrador o reserva directa) o,
 *                        con `prefacturaInicial` en BORRADOR, reserva ítems.
 *   modo='convertir'   → convierte ítems RESERVADA de `prefacturaInicial`
 *                        en factura (precios congelados, sin cotizar).
 * `remitosSeleccionados` (array de remitos) limita la carga de ítems a esos
 * remitos y los premarca con su saldo disponible.
 * CUIT y fecha se autocompletan desde el cliente / hoy.
 */
const ModalFactura = ({
  clientes,
  remitoInicial = null,
  remitosSeleccionados = null,
  clienteInicial = null,
  fechaInicial = null,
  modo = 'factura',
  prefacturaInicial = null,
  onClose,
  onSave,
}) => {
  const remitoInicialRef = useRef(remitoInicial);
  const remitosSeleccionadosRef = useRef(remitosSeleccionados);
  const esPrefactura = modo === 'prefactura';
  const esConvertir = modo === 'convertir';

  const clienteBaseId = String(
    prefacturaInicial?.cliente_id ||
      remitosSeleccionados?.[0]?.destination_client_id ||
      remitoInicial?.destination_client_id ||
      clienteInicial ||
      '',
  );

  const [form, setForm] = useState({
    cliente_id: clienteBaseId,
    tipo: 'FACTURA',
    // Decisión: fecha de hoy en factura/prefactura nueva y en conversión;
    // al agregar ítems a una prefactura existente se conserva su fecha.
    fecha:
      fechaInicial || (esConvertir ? null : prefacturaInicial?.fecha) || fechaHoy(),
    numero: '',
    cuit_cliente: esConvertir
      ? prefacturaInicial?.cliente?.cuil_cuit || ''
      : (clientes || []).find((c) => String(c.id) === clienteBaseId)
          ?.cuil_cuit || '',
    notas: '',
    importe: '',
    total_externo: '',
  });
  const [items, setItems] = useState([]);
  const [cargandoItems, setCargandoItems] = useState(false);
  // { [remito_item_id]: { marcado, cantidad } }
  const [seleccion, setSeleccion] = useState({});
  const [cotizacion, setCotizacion] = useState(null);
  const [cotizando, setCotizando] = useState(false);
  const [cotizacionError, setCotizacionError] = useState(null);
  const [tipoCambio, setTipoCambio] = useState(
    prefacturaInicial?.tipo_cambio != null
      ? String(Number(prefacturaInicial.tipo_cambio).toFixed(2))
      : '',
  );
  const [cargandoTipoCambio, setCargandoTipoCambio] = useState(false);
  const [fuenteTipoCambio, setFuenteTipoCambio] = useState('');
  const [errorTipoCambio, setErrorTipoCambio] = useState('');
  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Conversión: ítems RESERVADA de la prefactura (precios congelados).
  const reservados = useMemo(
    () => (prefacturaInicial?.items || []).filter((i) => i.estado === 'RESERVADA'),
    [prefacturaInicial],
  );
  const [selConvertir, setSelConvertir] = useState(() =>
    Object.fromEntries(
      (prefacturaInicial?.items || [])
        .filter((i) => i.estado === 'RESERVADA')
        .map((i) => [i.id, true]),
    ),
  );
  const marcadosReservados = reservados.filter((i) => selConvertir[i.id]);
  const totalReservado = marcadosReservados.reduce(
    (acc, i) => acc + (Number(i.total) || 0),
    0,
  );
  const monedaDocumento = esConvertir
    ? reservados[0]?.listaPrecio?.moneda || null
    : cotizacion?.moneda || null;
  const totalDocumento = esConvertir ? totalReservado : cotizacion?.total;
  const tipoCambioNumero = Number(Number(tipoCambio).toFixed(2));
  // Tasa guardada en la prefactura al momento de reservarla (solo conversión).
  const prefacturaId = prefacturaInicial?.id ?? null;
  const tipoCambioAcordado = esConvertir
    ? Number(prefacturaInicial?.tipo_cambio) || 0
    : 0;
  // Totales neto/IVA de los ítems reservados marcados.
  const netoReservado = marcadosReservados.reduce(
    (acc, i) => acc + (Number(i.neto) || 0),
    0,
  );
  const ivaReservado = marcadosReservados.reduce(
    (acc, i) => acc + (Number(i.iva) || 0),
    0,
  );

  useEffect(() => {
    if (monedaDocumento !== 'USD') return undefined;

    // Conversión: se respeta la tasa acordada en la prefactura (editable);
    // no se reemplaza por la cotización del día.
    if (tipoCambioAcordado > 0) {
      setTipoCambio(String(tipoCambioAcordado.toFixed(2)));
      setFuenteTipoCambio(`Tasa acordada en la prefactura #${prefacturaId}`);
      setCargandoTipoCambio(false);
      setErrorTipoCambio('');
      return undefined;
    }

    let cancelado = false;
    const cargarTipoCambio = async () => {
      setCargandoTipoCambio(true);
      setErrorTipoCambio('');
      setFuenteTipoCambio('');
      try {
        const cotizacionUsd = await obtenerTipoCambioUsd();
        if (cancelado) return;
        setTipoCambio(String(Number(cotizacionUsd.valor.toFixed(2))));
        setFuenteTipoCambio(cotizacionUsd.fuente);
      } catch (error) {
        if (cancelado) return;
        setErrorTipoCambio(
          error.message || 'No se pudo consultar el tipo de cambio.',
        );
      } finally {
        if (!cancelado) setCargandoTipoCambio(false);
      }
    };

    cargarTipoCambio();
    return () => {
      cancelado = true;
    };
  }, [monedaDocumento, tipoCambioAcordado, prefacturaId]);

  const esFactura = !esPrefactura && !esConvertir && form.tipo === 'FACTURA';
  const requiereItems = esPrefactura || esFactura || esConvertir;

  // ---------- autocompletado de CUIT al cambiar de cliente ----------
  const ultimoClienteRef = useRef(clienteBaseId);
  useEffect(() => {
    const actual = String(form.cliente_id || '');
    if (actual === ultimoClienteRef.current) return;
    ultimoClienteRef.current = actual;
    if (esConvertir) return;
    const cli = (clientes || []).find((c) => String(c.id) === actual);
    setForm((prev) => ({ ...prev, cuit_cliente: cli?.cuil_cuit || '' }));
  }, [form.cliente_id, clientes, esConvertir]);

  // ---------- carga de ítems disponibles del cliente ----------
  useEffect(() => {
    if (esConvertir) return undefined;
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
        const preseleccion = remitosSeleccionadosRef.current;
        let listaItems = [];

        if (preseleccion?.length) {
          // Selección múltiple desde Remitos: solo esos remitos.
          const resItems = await disponibleItems({
            remito_ids: preseleccion.map((r) => r.id),
          });
          if (cancelado) return;
          listaItems = resItems.data || [];
        } else {
          const resRemitos = await remitosDisponibles(form.cliente_id);
          if (cancelado) return;
          const ids = (resRemitos.data || []).map((r) => r.id);
          if (ids.length > 0) {
            const resItems = await disponibleItems({ remito_ids: ids });
            if (cancelado) return;
            listaItems = resItems.data || [];
          }
        }

        const inicial = remitoInicialRef.current;
        const premarcarTodo = Boolean(preseleccion?.length);
        const nuevaSeleccion = {};
        for (const item of listaItems) {
          const premarcado = premarcarTodo
            ? Number(item.disponible) > 0
            : Boolean(inicial && inicial.id === item.remito_id);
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
  }, [form.cliente_id, requiereItems, esConvertir]);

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
    if (esConvertir) return undefined; // precios congelados: sin cotizar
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
  }, [lineasMarcadas, form.cliente_id, form.fecha, requiereItems, esConvertir]);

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
    if (!esConvertir && !form.cliente_id) {
      newErrors.cliente_id = 'Seleccione un cliente';
    }
    if (!form.fecha) newErrors.fecha = 'Ingrese la fecha';
    if (form.numero && form.numero.trim().length > 20) {
      newErrors.numero = 'Máximo 20 caracteres';
    }
    if (form.cuit_cliente && form.cuit_cliente.trim().length > 20) {
      newErrors.cuit_cliente = 'Máximo 20 caracteres';
    }
    if (monedaDocumento === 'USD') {
      if (!Number.isFinite(tipoCambioNumero) || tipoCambioNumero <= 0) {
        newErrors.tipo_cambio = 'Ingrese un tipo de cambio mayor a cero';
      }
    }
    if (!esPrefactura && !esConvertir && form.tipo === 'ANTICIPO') {
      const importe = form.importe === '' ? null : Number(form.importe);
      if (importe != null && (!Number.isFinite(importe) || importe < 0)) {
        newErrors.importe = 'Importe inválido';
      }
    }

    if (esConvertir) {
      if (marcadosReservados.length === 0) {
        newErrors.items = 'Seleccione al menos un ítem para convertir';
      }
      if (form.total_externo !== '') {
        const n = Number(form.total_externo);
        if (!Number.isFinite(n) || n < 0) {
          newErrors.total_externo = 'Importe inválido';
        }
      }
    } else if (requiereItems) {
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

      if (esConvertir) {
        await convertirPrefactura(prefacturaInicial.id, {
          items: marcadosReservados.map((i) => i.id),
          fecha: form.fecha,
          numero: form.numero.trim() || null,
          cuit_cliente: form.cuit_cliente.trim() || null,
          total_externo:
            form.total_externo === '' ? null : Number(form.total_externo),
          tipo_cambio:
            monedaDocumento === 'USD' ? tipoCambioNumero : null,
          notas: form.notas.trim() || null,
        });
      } else if (esPrefactura) {
        const lineas = armarLineas();
        if (prefacturaInicial) {
          await reservarPrefactura(prefacturaInicial.id, {
            lineas,
            tipo_cambio:
              monedaDocumento === 'USD' ? tipoCambioNumero : null,
          });
        } else {
          await addPrefactura({
            cliente_id: clienteId,
            fecha: form.fecha,
            lineas,
            tipo_cambio:
              monedaDocumento === 'USD' ? tipoCambioNumero : null,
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
          tipo_cambio:
            monedaDocumento === 'USD' ? tipoCambioNumero : null,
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

  const titulo = esConvertir
    ? `Convertir prefactura #${prefacturaInicial?.id} a factura`
    : esPrefactura
      ? prefacturaInicial
        ? 'Agregar ítems a la prefactura'
        : 'Nueva Prefactura'
      : 'Nueva Factura';

  if (esConvertir && reservados.length === 0) {
    return (
      <Modal show onHide={onClose} centered>
        <Modal.Header closeButton>
          <Modal.Title>Convertir prefactura</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <p className="mb-0 text-muted">
            Esta prefactura no tiene ítems reservados para convertir.
          </p>
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={onClose}>
            Cerrar
          </Button>
        </Modal.Footer>
      </Modal>
    );
  }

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
                disabled={
                  Boolean(prefacturaInicial) ||
                  Boolean(remitosSeleccionados?.length)
                }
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

            {!esPrefactura && !esConvertir && (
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
                disabled={Boolean(prefacturaInicial) && !esConvertir}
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

            {esConvertir && (
              <Col md={2}>
                <Form.Label>Total externo</Form.Label>
                <Form.Control
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder="Opcional"
                  value={form.total_externo}
                  onChange={(e) =>
                    setForm({ ...form, total_externo: e.target.value })
                  }
                  isInvalid={!!errors.total_externo}
                />
                <Form.Control.Feedback type="invalid">
                  {errors.total_externo}
                </Form.Control.Feedback>
              </Col>
            )}

            {(!esPrefactura && form.tipo === 'FACTURA') || esConvertir ? (
              <Col md={2}>
                <Form.Label>Notas</Form.Label>
                <Form.Control
                  type="text"
                  placeholder="Opcional"
                  value={form.notas}
                  onChange={(e) => setForm({ ...form, notas: e.target.value })}
                />
              </Col>
            ) : null}
          </Row>

          {monedaDocumento === 'USD' && (
            <Alert variant={errorTipoCambio ? 'warning' : 'info'} className="py-2">
              <Row className="align-items-center g-3">
                <Col md={4}>
                  <Form.Label className="mb-1">
                    {esConvertir && tipoCambioAcordado > 0
                      ? 'Tipo de cambio acordado (ARS por USD) *'
                      : 'Tipo de cambio (ARS por USD) *'}
                  </Form.Label>
                  <Form.Control
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={tipoCambio}
                    disabled={cargandoTipoCambio}
                    onChange={(e) => setTipoCambio(e.target.value)}
                    isInvalid={!!errors.tipo_cambio}
                  />
                  <Form.Control.Feedback type="invalid">
                    {errors.tipo_cambio}
                  </Form.Control.Feedback>
                  <Form.Text>
                    {cargandoTipoCambio
                      ? 'Consultando DolarAPI y Bluelytics…'
                      : fuenteTipoCambio
                        ? esConvertir && tipoCambioAcordado <= 0
                          ? `${fuenteTipoCambio} · sin tasa guardada en la prefactura; se usa la cotización actual (editable).`
                          : `${fuenteTipoCambio}. Editable.`
                        : 'Puede ingresar la cotización manualmente.'}
                  </Form.Text>
                  {errorTipoCambio && (
                    <div className="small text-danger mt-1">
                      {errorTipoCambio}
                    </div>
                  )}
                </Col>
                <Col>
                  <div className="small text-muted">Equivalencia estimada</div>
                  {tipoCambioNumero > 0 && Number.isFinite(tipoCambioNumero) &&
                  Number(totalDocumento) >= 0 ? (
                    <strong>
                      USD {Number(totalDocumento).toFixed(2)} ×{' '}
                      {tipoCambioNumero.toFixed(2)} ={' '}
                      {formatoPesos.format(
                        Number(totalDocumento) * tipoCambioNumero,
                      )}
                    </strong>
                  ) : (
                    <span className="text-muted">
                      Complete el tipo de cambio para ver la conversión.
                    </span>
                  )}
                </Col>
              </Row>
            </Alert>
          )}

          {requiereItems && (
            <>
              <h6 className="mb-3">
                {esConvertir
                  ? 'Ítems reservados'
                  : esPrefactura && prefacturaInicial
                    ? 'Ítems a reservar'
                    : 'Ítems de remito a facturar'}
              </h6>

              {esConvertir && (
                <div className="table-responsive mb-3">
                  <table className="table table-sm align-middle mb-0">
                    <thead>
                      <tr>
                        <th style={{ width: '36px' }}></th>
                        <th>Remito</th>
                        <th>Producto</th>
                        <th>Presentación</th>
                        <th className="text-end">Cantidad</th>
                        <th className="text-end">
                          Total{monedaDocumento ? ` (${monedaDocumento})` : ''}
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {reservados.map((item) => (
                        <tr
                          key={item.id}
                          className={selConvertir[item.id] ? 'table-light' : ''}
                        >
                          <td>
                            <Form.Check
                              type="checkbox"
                              checked={Boolean(selConvertir[item.id])}
                              onChange={() =>
                                setSelConvertir((prev) => ({
                                  ...prev,
                                  [item.id]: !prev[item.id],
                                }))
                              }
                            />
                          </td>
                          <td>
                            <strong>
                              {item.itemRemito?.remito?.remito_number ||
                                `#${item.itemRemito?.remito_id}`}
                            </strong>
                          </td>
                          <td>{item.itemRemito?.variante?.producto?.nombre || '—'}</td>
                          <td>
                            {item.itemRemito?.variante?.presentacion?.nombre || '—'}
                          </td>
                          <td className="text-end">
                            {Number(item.cantidad_base || 0).toFixed(2)}
                          </td>
                          <td className="text-end">
                            {Number(item.total || 0).toFixed(2)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr>
                        <td colSpan={4} className="text-end">
                          Seleccionado ({marcadosReservados.length}/
                          {reservados.length})
                        </td>
                        <td className="text-end">
                          {marcadosReservados
                            .reduce(
                              (a, i) => a + (Number(i.cantidad_base) || 0),
                              0,
                            )
                            .toFixed(2)}
                        </td>
                        <td className="text-end">
                          <strong>{totalReservado.toFixed(2)}</strong>
                        </td>
                      </tr>
                      {marcadosReservados.length > 0 && (
                        <tr>
                          <td colSpan={4} className="text-end">
                            Totales
                          </td>
                          <td colSpan={2} className="text-end small">
                            Neto {netoReservado.toFixed(2)} · IVA{' '}
                            {ivaReservado.toFixed(2)}
                            {monedaDocumento ? ` (${monedaDocumento})` : ''}
                          </td>
                        </tr>
                      )}
                      {monedaDocumento === 'USD' && tipoCambioNumero > 0 && (
                        <tr>
                          <td colSpan={6} className="text-end small">
                            <strong>
                              1 USD = {formatoPesos.format(tipoCambioNumero)}
                            </strong>{' '}
                            · Total en pesos{' '}
                            <strong>
                              {formatoPesos.format(
                                totalReservado * tipoCambioNumero,
                              )}
                            </strong>
                          </td>
                        </tr>
                      )}
                    </tfoot>
                  </table>
                </div>
              )}

              {errors.items && (
                <div className="text-danger small mb-2">{errors.items}</div>
              )}

              {!esConvertir && !form.cliente_id && (
                <p className="text-muted text-center py-3">
                  Seleccione un cliente para ver sus ítems disponibles
                </p>
              )}

              {!esConvertir && form.cliente_id && cargandoItems && (
                <p className="text-muted text-center py-3">
                  <Spinner animation="border" size="sm" className="me-2" />
                  Cargando ítems disponibles...
                </p>
              )}

              {!esConvertir && form.cliente_id && !cargandoItems && items.length === 0 && (
                <p className="text-muted text-center py-3">
                  No hay ítems con saldo pendiente de este cliente. Podés
                  revisar los remitos pendientes en el panel de Facturación.
                </p>
              )}

              {!esConvertir && !cargandoItems && items.length > 0 && (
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
                                      {Number(linea.precio_lista).toFixed(2)}
                                    </s>
                                    <strong>
                                      {Number(linea.precio_neto).toFixed(2)}
                                    </strong>
                                  </>
                                ) : (
                                  Number(linea.precio_neto).toFixed(2)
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
                        {cotizacion.moneda === 'USD' && tipoCambioNumero > 0 && (
                          <tr>
                            <td colSpan={9} className="text-end small">
                              <strong>
                                1 USD = {formatoPesos.format(tipoCambioNumero)}
                              </strong>{' '}
                              · Total en pesos{' '}
                              <strong>
                                {formatoPesos.format(
                                  Number(cotizacion.total) * tipoCambioNumero,
                                )}
                              </strong>
                            </td>
                          </tr>
                        )}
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
            disabled={isSubmitting || cotizando || cargandoTipoCambio}
          >
            {isSubmitting
              ? esConvertir
                ? 'Convirtiendo...'
                : 'Guardando...'
              : esConvertir
                ? `Convertir ${marcadosReservados.length} ítem${
                    marcadosReservados.length !== 1 ? 's' : ''
                  }`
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
