import { useState, useEffect, useRef, useMemo } from 'react';
import { Modal, Form, Spinner } from 'react-bootstrap';
import {
  ChevronDown,
  ChevronUp,
  FileText,
  Package,
  Receipt,
} from 'lucide-react';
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
import { useIsMobile } from '../hooks/useIsMobile';
import '../css/page-header.css';
import '../css/facturaModal.css';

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

const formatoNumero = new Intl.NumberFormat('es-AR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const formatearImporte = (valor, moneda) =>
  moneda === 'USD'
    ? `USD ${formatoNumero.format(Number(valor) || 0)}`
    : formatoPesos.format(Number(valor) || 0);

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
  const isMobile = useIsMobile();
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
  const [datosAbiertos, setDatosAbiertos] = useState(() => !isMobile);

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

  // Ítems agrupados por remito (origen visible en cada grupo).
  const gruposItems = useMemo(() => {
    const grupos = new Map();
    items.forEach((item) => {
      const key = item.remito_id ?? 'sin-remito';
      if (!grupos.has(key)) {
        grupos.set(key, {
          remitoId: key,
          remitoNumber: item.remito_number,
          items: [],
        });
      }
      grupos.get(key).items.push(item);
    });
    return [...grupos.values()];
  }, [items]);

  const gruposReservados = useMemo(() => {
    const grupos = new Map();
    reservados.forEach((item) => {
      const remito = item.itemRemito?.remito;
      const key = remito?.id ?? item.itemRemito?.remito_id ?? 'sin-remito';
      if (!grupos.has(key)) {
        grupos.set(key, {
          remitoId: key,
          remitoNumber: remito?.remito_number || null,
          items: [],
        });
      }
      grupos.get(key).items.push(item);
    });
    return [...grupos.values()];
  }, [reservados]);

  const cotizacionPorItem = useMemo(
    () => new Map((cotizacion?.lineas || []).map((l) => [l.remitoItemId, l])),
    [cotizacion],
  );

  const totales = (() => {
    if (esConvertir) {
      return marcadosReservados.length > 0
        ? {
            moneda: monedaDocumento,
            neto: netoReservado,
            iva: ivaReservado,
            total: totalReservado,
          }
        : null;
    }
    if (!cotizacion || lineasMarcadas.length === 0) return null;
    return {
      moneda: cotizacion.moneda,
      neto: Number(cotizacion.total_neto) || 0,
      iva: Number(cotizacion.total_iva) || 0,
      total: Number(cotizacion.total) || 0,
    };
  })();

  const titulo = esConvertir
    ? `Convertir prefactura #${prefacturaInicial?.id} a factura`
    : esPrefactura
      ? prefacturaInicial
        ? 'Agregar ítems a la prefactura'
        : 'Nueva Prefactura'
      : form.tipo === 'ANTICIPO'
        ? 'Nuevo Anticipo'
        : 'Nueva Factura';

  const subtitulo = esConvertir
    ? 'Precios congelados de la prefactura. Marcá los ítems a convertir.'
    : esPrefactura
      ? prefacturaInicial
        ? 'Agregá ítems reservados a la prefactura.'
        : 'Reservá cantidades de los remitos sin emitir factura.'
      : form.tipo === 'ANTICIPO'
        ? 'Registrá el importe recibido del cliente.'
        : remitosSeleccionados?.length
          ? 'Elegí ítems y cantidades de los remitos seleccionados.'
          : 'Elegí ítems y cantidades de los remitos pendientes del cliente.';

  const tituloItems = esConvertir
    ? 'Ítems reservados'
    : esPrefactura
      ? prefacturaInicial
        ? 'Ítems a reservar'
        : 'Ítems de la prefactura'
      : 'Ítems a facturar';

  const nombreClienteSeleccionado =
    (clientes || []).find((c) => String(c.id) === String(form.cliente_id))
      ?.razon_social || '';

  const itemsMarcadosCantidad = esConvertir
    ? marcadosReservados.length
    : lineasMarcadas.length;
  const itemsTotalesCantidad = esConvertir ? reservados.length : items.length;

  const resumenFooter = esConvertir
    ? marcadosReservados.length === 0
      ? 'Seleccioná al menos un ítem reservado.'
      : `${marcadosReservados.length} de ${reservados.length} ítems reservados`
    : !requiereItems
      ? 'El anticipo no tiene remitos asociados: solo registra el importe.'
      : lineasMarcadas.length === 0
        ? 'Seleccioná al menos un ítem.'
        : `${lineasMarcadas.length} ítem${lineasMarcadas.length !== 1 ? 's' : ''} marcado${lineasMarcadas.length !== 1 ? 's' : ''}`;

  const shellProps = {
    show: true,
    onHide: onClose,
    className: 'fct fct-modal-overlay lista-scope',
    backdropClassName: 'fct-modal-backdrop',
    dialogClassName: 'fct-modal-wide',
    backdrop: isSubmitting ? 'static' : true,
    keyboard: !isSubmitting,
  };

  if (esConvertir && reservados.length === 0) {
    return (
      <Modal {...shellProps}>
        <Modal.Header closeButton>
          <Modal.Title>Convertir prefactura</Modal.Title>
        </Modal.Header>
        <Modal.Body className="fct__body">
          <div className="fct-empty">
            <Receipt size={28} aria-hidden="true" />
            <p>Esta prefactura no tiene ítems reservados para convertir.</p>
          </div>
        </Modal.Body>
        <Modal.Footer className="fct__footer">
          <div className="fct__footer-info" />
          <div className="fct__footer-actions">
            <button type="button" className="lista-btn" onClick={onClose}>
              Cerrar
            </button>
          </div>
        </Modal.Footer>
      </Modal>
    );
  }

  const renderTablaConvertir = () => (
    <div className="fct-table-wrap">
      <table className="fct-table">
        <thead>
          <tr>
            <th className="fct-col-check" aria-label="Seleccionar" />
            <th>Producto</th>
            <th className="fct-col-num">Cantidad</th>
            <th className="fct-col-num">Total</th>
          </tr>
        </thead>
        {gruposReservados.map((grupo) => (
          <tbody key={grupo.remitoId}>
            <tr className="fct-group__row">
              <td colSpan={4}>
                <div className="fct-group__head">
                  <span className="fct-group__num">
                    <FileText size={13} aria-hidden="true" />
                    Remito {grupo.remitoNumber || `#${grupo.remitoId}`}
                  </span>
                  <span className="fct-group__meta">
                    {grupo.items.length} ítem
                    {grupo.items.length !== 1 ? 's' : ''}
                  </span>
                </div>
              </td>
            </tr>
            {grupo.items.map((item) => {
              const marcado = Boolean(selConvertir[item.id]);
              return (
                <tr
                  key={item.id}
                  className={`fct-row ${marcado ? 'fct-row--sel' : ''}`}
                >
                  <td className="fct-col-check">
                    <input
                      type="checkbox"
                      className="fct-check"
                      checked={marcado}
                      onChange={() =>
                        setSelConvertir((prev) => ({
                          ...prev,
                          [item.id]: !prev[item.id],
                        }))
                      }
                      aria-label={`Convertir ${
                        item.itemRemito?.variante?.producto?.nombre || 'ítem'
                      }`}
                    />
                  </td>
                  <td>
                    <div className="fct-prod">
                      <span className="fct-prod__name">
                        {item.itemRemito?.variante?.producto?.nombre || '—'}
                      </span>
                      <span className="fct-prod__meta">
                        {item.itemRemito?.variante?.presentacion?.nombre ||
                          'Sin presentación'}
                      </span>
                    </div>
                  </td>
                  <td className="fct-col-num">
                    {Number(item.cantidad_base || 0).toFixed(2)}
                  </td>
                  <td className="fct-col-num">
                    <strong>{Number(item.total || 0).toFixed(2)}</strong>
                  </td>
                </tr>
              );
            })}
          </tbody>
        ))}
      </table>
    </div>
  );

  const renderTablaItems = () => (
    <div className="fct-table-wrap">
      <table className="fct-table">
        <thead>
          <tr>
            <th className="fct-col-check" aria-label="Seleccionar" />
            <th>Producto</th>
            <th className="fct-col-num">Disponible</th>
            <th className="fct-col-qty">A facturar</th>
            <th className="fct-col-num">Precio neto</th>
            <th className="fct-col-num">Total</th>
          </tr>
        </thead>
        {gruposItems.map((grupo) => {
          const disponibleGrupo = grupo.items.reduce(
            (acc, i) => acc + (Number(i.disponible) || 0),
            0,
          );
          return (
            <tbody key={grupo.remitoId}>
              <tr className="fct-group__row">
                <td colSpan={6}>
                  <div className="fct-group__head">
                    <span className="fct-group__num">
                      <FileText size={13} aria-hidden="true" />
                      Remito {grupo.remitoNumber || `#${grupo.remitoId}`}
                    </span>
                    <span className="fct-group__meta">
                      {grupo.items.length} ítem
                      {grupo.items.length !== 1 ? 's' : ''} ·{' '}
                      {disponibleGrupo.toFixed(2)} uds disponibles
                    </span>
                    {disponibleGrupo <= 0 && (
                      <span className="fct-flag fct-flag--warn">
                        Reservado en prefactura
                      </span>
                    )}
                  </div>
                </td>
              </tr>
              {grupo.items.map((item) => {
                const sel = seleccion[item.id] || {};
                const sinSaldo = Number(item.disponible) <= 0;
                const linea = sel.marcado
                  ? cotizacionPorItem.get(item.id)
                  : null;
                const conDescuento =
                  linea &&
                  linea.descuento_tipo &&
                  Number(linea.precio_lista) !== Number(linea.precio_neto);
                const errorItem = errors[`item_${item.id}`];
                return (
                  <tr
                    key={item.id}
                    className={`fct-row ${
                      sel.marcado ? 'fct-row--sel' : ''
                    } ${sinSaldo ? 'fct-row--agotado' : ''}`}
                  >
                    <td className="fct-col-check">
                      <input
                        type="checkbox"
                        className="fct-check"
                        checked={Boolean(sel.marcado)}
                        disabled={sinSaldo}
                        onChange={() => toggleItem(item)}
                        aria-label={`Seleccionar ${
                          item.producto_nombre || 'ítem'
                        }`}
                      />
                    </td>
                    <td>
                      <div className="fct-prod">
                        <span className="fct-prod__name">
                          {item.producto_nombre || '—'}
                        </span>
                        <span className="fct-prod__meta">
                          {item.presentacion_nombre || 'Sin presentación'}
                          {sinSaldo && (
                            <span className="fct-flag fct-flag--warn">
                              Agotado
                            </span>
                          )}
                        </span>
                      </div>
                    </td>
                    <td className="fct-col-num">
                      <div
                        className="fct-balance"
                        title={`Despachado ${Number(
                          item.despachado || 0,
                        ).toFixed(2)} · Facturado ${Number(
                          item.facturado || 0,
                        ).toFixed(2)} · Reservado ${Number(
                          item.reservado || 0,
                        ).toFixed(2)}`}
                      >
                        <span
                          className={`fct-balance__main${
                            sinSaldo ? ' fct-balance__main--zero' : ''
                          }`}
                        >
                          {Number(item.disponible || 0).toFixed(2)}
                        </span>
                        <span className="fct-balance__sub">
                          Desp. {Number(item.despachado || 0).toFixed(2)} · Fact.{' '}
                          {Number(item.facturado || 0).toFixed(2)}
                          {Number(item.reservado || 0) > 0 &&
                            ` · Res. ${Number(item.reservado).toFixed(2)}`}
                        </span>
                      </div>
                    </td>
                    <td className="fct-col-qty">
                      <div className="fct-qty-wrap">
                        <input
                          type="number"
                          className={`fct-qty${
                            errorItem ? ' fct-qty--invalid' : ''
                          }`}
                          inputMode="decimal"
                          step="0.01"
                          min="0.01"
                          max={item.disponible}
                          disabled={!sel.marcado || sinSaldo}
                          value={sel.cantidad ?? ''}
                          onChange={(e) =>
                            cambiarCantidad(item, e.target.value)
                          }
                          aria-label={`Cantidad a facturar de ${
                            item.producto_nombre || 'ítem'
                          }`}
                          aria-invalid={Boolean(errorItem)}
                        />
                        {errorItem && (
                          <span className="fct-field-error" role="alert">
                            {errorItem}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="fct-col-num">
                      {linea ? (
                        <div className="fct-price">
                          <span className="fct-price__value">
                            {conDescuento && (
                              <s className="fct-price__list">
                                {Number(linea.precio_lista).toFixed(2)}
                              </s>
                            )}
                            <strong>
                              {Number(linea.precio_neto).toFixed(2)}
                            </strong>
                            {conDescuento && (
                              <span className="fct-flag fct-flag--disc">
                                {linea.descuento_tipo === 'PERCENTAGE'
                                  ? `−${Number(linea.descuento_valor)}%`
                                  : `−${Number(linea.descuento_valor)}`}
                              </span>
                            )}
                          </span>
                          <span className="fct-price__iva">
                            IVA {Number(linea.porcentaje_iva || 0).toFixed(2)}%
                          </span>
                        </div>
                      ) : (
                        <span className="fct-dash">—</span>
                      )}
                    </td>
                    <td className="fct-col-num">
                      {linea ? (
                        <strong>{Number(linea.total).toFixed(2)}</strong>
                      ) : (
                        <span className="fct-dash">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          );
        })}
      </table>
    </div>
  );

  const panelItems = (
    <section
      className="fct__panel fct__panel--items"
      aria-label={tituloItems}
    >
      <header className="fct__panel__head">
        <div className="fct__panel__titlebar">
          <h3 className="fct__panel__title">
            <Package size={15} aria-hidden="true" />
            {tituloItems}
            {itemsTotalesCantidad > 0 && (
              <span className="fct-count" title="Ítems marcados / total">
                {itemsMarcadosCantidad}/{itemsTotalesCantidad}
              </span>
            )}
          </h3>
        </div>
      </header>

      <div className="fct__panel__body">
        {esConvertir ? (
          renderTablaConvertir()
        ) : !form.cliente_id ? (
          <div className="fct-empty">
            <Package size={26} aria-hidden="true" />
            <p>Seleccioná un cliente para ver los ítems disponibles.</p>
          </div>
        ) : cargandoItems ? (
          <div className="fct-empty">
            <Spinner animation="border" size="sm" aria-hidden="true" />
            <p>Cargando ítems disponibles…</p>
          </div>
        ) : items.length === 0 ? (
          <div className="fct-empty">
            <Package size={26} aria-hidden="true" />
            <p>
              No hay ítems con saldo pendiente de este cliente. Podés revisar
              los remitos pendientes en el panel de Facturación.
            </p>
          </div>
        ) : (
          renderTablaItems()
        )}
      </div>

      {(errors.lineas || errors.items || cotizacionError) && (
        <div className="fct-notice">
          {errors.lineas && (
            <p className="fct-alert fct-alert--error" role="alert">
              {errors.lineas}
            </p>
          )}
          {errors.items && (
            <p className="fct-alert fct-alert--error" role="alert">
              {errors.items}
            </p>
          )}
          {cotizacionError && (
            <div className="fct-alert fct-alert--warn" role="alert">
              <strong>{cotizacionError.message}</strong>
              {cotizacionError.detalles?.length > 0 && (
                <ul>
                  {cotizacionError.detalles.map((d, idx) => (
                    <li key={idx}>{d.message}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      )}

      <footer className="fct-totales">
        {totales ? (
          <>
            <div className="fct-totales__row">
              <span>Neto</span>
              <span>{formatearImporte(totales.neto, totales.moneda)}</span>
            </div>
            <div className="fct-totales__row">
              <span>IVA</span>
              <span>{formatearImporte(totales.iva, totales.moneda)}</span>
            </div>
            <div className="fct-totales__row fct-totales__row--total">
              <span>Total</span>
              <strong>
                {formatearImporte(totales.total, totales.moneda)}
              </strong>
            </div>
            {cotizando && (
              <span className="fct-totales__status" role="status">
                <Spinner animation="border" size="sm" aria-hidden="true" />
                Actualizando cotización…
              </span>
            )}
            {totales.moneda === 'USD' && tipoCambioNumero > 0 && (
              <div className="fct-totales__usd">
                1 USD = {formatoPesos.format(tipoCambioNumero)} · Total en pesos{' '}
                <strong>
                  {formatoPesos.format(totales.total * tipoCambioNumero)}
                </strong>
              </div>
            )}
          </>
        ) : (
          <p className="fct-totales__hint">
            {esConvertir
              ? 'Marcá al menos un ítem reservado para ver los totales.'
              : cotizando
                ? 'Calculando precios…'
                : 'Marcá ítems y cantidades para ver los totales.'}
          </p>
        )}
      </footer>
    </section>
  );

  const campoFecha = (
    <CampoFct id="fct-fecha" label="Fecha" required error={errors.fecha}>
      <input
        id="fct-fecha"
        type="date"
        className={`fct-input${errors.fecha ? ' fct-input--invalid' : ''}`}
        value={form.fecha || ''}
        disabled={Boolean(prefacturaInicial) && !esConvertir}
        onChange={(e) => setForm({ ...form, fecha: e.target.value })}
        aria-invalid={Boolean(errors.fecha)}
      />
    </CampoFct>
  );

  const panelDatos = (
    <aside
      className="fct__panel fct__panel--datos"
      aria-label="Datos de la operación"
    >
      <header className="fct__panel__head">
        <div className="fct__panel__titlebar">
          <h3 className="fct__panel__title">
            <FileText size={15} aria-hidden="true" />
            Datos de la operación
          </h3>
          {isMobile && (
            <button
              type="button"
              className="fct__collapse"
              onClick={() => setDatosAbiertos((v) => !v)}
              aria-expanded={datosAbiertos}
              aria-label={
                datosAbiertos
                  ? 'Plegar datos de la operación'
                  : 'Desplegar datos de la operación'
              }
              title={datosAbiertos ? 'Plegar' : 'Desplegar'}
            >
              {datosAbiertos ? (
                <ChevronUp size={16} aria-hidden="true" />
              ) : (
                <ChevronDown size={16} aria-hidden="true" />
              )}
            </button>
          )}
        </div>
        {isMobile && !datosAbiertos && (
          <span className="fct__panel__summary">
            {nombreClienteSeleccionado || 'Sin cliente'} ·{' '}
            {form.fecha || 'Sin fecha'}
          </span>
        )}
      </header>

      {(!isMobile || datosAbiertos) && (
        <div className="fct__panel__body">
          <CampoFct
            id="fct-cliente"
            label="Cliente"
            required
            error={errors.cliente_id}
          >
            <select
              id="fct-cliente"
              className={`fct-input${
                errors.cliente_id ? ' fct-input--invalid' : ''
              }`}
              value={form.cliente_id}
              disabled={
                Boolean(prefacturaInicial) ||
                Boolean(remitosSeleccionados?.length)
              }
              onChange={(e) =>
                setForm({ ...form, cliente_id: e.target.value })
              }
              aria-invalid={Boolean(errors.cliente_id)}
            >
              <option value="">Seleccionar</option>
              {clientes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.razon_social}
                </option>
              ))}
            </select>
          </CampoFct>

          <div
            className={
              !esPrefactura && !esConvertir ? 'fct-grid-2' : undefined
            }
          >
            {!esPrefactura && !esConvertir && (
              <CampoFct id="fct-tipo" label="Tipo" required>
                <select
                  id="fct-tipo"
                  className="fct-input"
                  value={form.tipo}
                  onChange={(e) => setForm({ ...form, tipo: e.target.value })}
                >
                  <option value="FACTURA">Factura</option>
                  <option value="ANTICIPO">Anticipo</option>
                </select>
              </CampoFct>
            )}
            {campoFecha}
          </div>

          {!esPrefactura && !esConvertir && form.tipo === 'FACTURA' && (
            <div className="fct-grid-2">
              <CampoFct
                id="fct-numero"
                label="N° Factura"
                error={errors.numero}
              >
                <input
                  id="fct-numero"
                  type="text"
                  maxLength={20}
                  placeholder="Opcional"
                  className={`fct-input${
                    errors.numero ? ' fct-input--invalid' : ''
                  }`}
                  value={form.numero}
                  onChange={(e) =>
                    setForm({ ...form, numero: e.target.value })
                  }
                  aria-invalid={Boolean(errors.numero)}
                />
              </CampoFct>
              <CampoFct
                id="fct-cuit"
                label="CUIT cliente"
                error={errors.cuit_cliente}
              >
                <input
                  id="fct-cuit"
                  type="text"
                  maxLength={20}
                  placeholder="Opcional"
                  className={`fct-input${
                    errors.cuit_cliente ? ' fct-input--invalid' : ''
                  }`}
                  value={form.cuit_cliente}
                  onChange={(e) =>
                    setForm({ ...form, cuit_cliente: e.target.value })
                  }
                  aria-invalid={Boolean(errors.cuit_cliente)}
                />
              </CampoFct>
            </div>
          )}

          {!esPrefactura && !esConvertir && form.tipo === 'ANTICIPO' && (
            <CampoFct
              id="fct-importe"
              label="Importe"
              error={errors.importe}
            >
              <input
                id="fct-importe"
                type="number"
                step="0.01"
                min="0"
                placeholder="Opcional"
                className={`fct-input${
                  errors.importe ? ' fct-input--invalid' : ''
                }`}
                value={form.importe}
                onChange={(e) =>
                  setForm({ ...form, importe: e.target.value })
                }
                aria-invalid={Boolean(errors.importe)}
              />
            </CampoFct>
          )}

          {esConvertir && (
            <CampoFct
              id="fct-total-externo"
              label="Total externo"
              error={errors.total_externo}
            >
              <input
                id="fct-total-externo"
                type="number"
                step="0.01"
                min="0"
                placeholder="Opcional"
                className={`fct-input${
                  errors.total_externo ? ' fct-input--invalid' : ''
                }`}
                value={form.total_externo}
                onChange={(e) =>
                  setForm({ ...form, total_externo: e.target.value })
                }
                aria-invalid={Boolean(errors.total_externo)}
              />
            </CampoFct>
          )}

          {(esConvertir || (!esPrefactura && form.tipo === 'FACTURA')) && (
            <CampoFct id="fct-notas" label="Notas">
              <input
                id="fct-notas"
                type="text"
                placeholder="Opcional"
                className="fct-input"
                value={form.notas}
                onChange={(e) =>
                  setForm({ ...form, notas: e.target.value })
                }
              />
            </CampoFct>
          )}

          {monedaDocumento === 'USD' && (
            <div className="fct-usd">
              <CampoFct
                id="tipo-cambio-usd"
                label={
                  esConvertir && tipoCambioAcordado > 0
                    ? 'Tipo de cambio acordado USD'
                    : 'Tipo de cambio USD'
                }
                required
                error={errors.tipo_cambio}
              >
                <input
                  id="tipo-cambio-usd"
                  type="number"
                  min="0.01"
                  step="0.01"
                  className={`fct-input fct-input--tasa${
                    errors.tipo_cambio ? ' fct-input--invalid' : ''
                  }`}
                  value={tipoCambio}
                  disabled={cargandoTipoCambio}
                  onChange={(e) => setTipoCambio(e.target.value)}
                  aria-invalid={Boolean(errors.tipo_cambio)}
                />
              </CampoFct>
              <p className="fct-help">
                {cargandoTipoCambio
                  ? 'Consultando DolarAPI y Bluelytics…'
                  : fuenteTipoCambio
                    ? esConvertir && tipoCambioAcordado <= 0
                      ? `${fuenteTipoCambio} · sin tasa guardada en la prefactura; se usa la cotización actual.`
                      : fuenteTipoCambio
                    : 'Puede ingresar la cotización manualmente.'}
              </p>
              {errorTipoCambio && (
                <p className="fct-field-error" role="alert">
                  {errorTipoCambio}
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </aside>
  );

  return (
    <Modal {...shellProps}>
      <Form onSubmit={handleSubmit} className="fct__form">
        <Modal.Header closeButton={!isSubmitting}>
          <div>
            <Modal.Title>{titulo}</Modal.Title>
            <span className="modal-subtitle">{subtitulo}</span>
          </div>
        </Modal.Header>

        <Modal.Body className="fct__body">
          {requiereItems ? (
            <div className="fct__panes">
              {panelItems}
              {panelDatos}
            </div>
          ) : (
            <div className="fct__panes fct__panes--single">{panelDatos}</div>
          )}
        </Modal.Body>

        <Modal.Footer className="fct__footer">
          <div className="fct__footer-info">
            <strong>{resumenFooter}</strong>
            {totales && (
              <span>
                {' '}
                · {formatearImporte(totales.total, totales.moneda)}
              </span>
            )}
          </div>
          <div className="fct__footer-actions">
            <button
              type="button"
              className="lista-btn"
              onClick={onClose}
              disabled={isSubmitting}
            >
              Cancelar
            </button>
            {esPrefactura && !prefacturaInicial && (
              <button
                type="button"
                className="lista-btn"
                disabled={isSubmitting}
                onClick={handleCrearBorrador}
              >
                Guardar borrador
              </button>
            )}
            <button
              type="submit"
              className={`lista-btn ${
                esPrefactura ? 'lista-btn--success' : 'lista-btn--primary'
              }`}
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
            </button>
          </div>
        </Modal.Footer>
      </Form>
    </Modal>
  );
};

const CampoFct = ({ id, label, required = false, error, children }) => (
  <div className="fct-field">
    <label className="fct-field__label" htmlFor={id}>
      {label}
      {required && <span aria-hidden="true"> *</span>}
    </label>
    {children}
    {error && (
      <span className="fct-field-error" role="alert">
        {error}
      </span>
    )}
  </div>
);

export default ModalFactura;
