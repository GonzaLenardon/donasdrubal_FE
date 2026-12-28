import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FileText,
  ClipboardList,
  Image as ImageIcon,
  Camera,
  Check,
  X,
  Info,
  User,
  Calendar,
  Clock,
  Search,
  AlertTriangle,
  ArrowLeftRight,
  Receipt,
} from 'lucide-react';
import {
  allRemitos,
  cancelRemito,
  confirmRemito,
  getRemito,
  getArchivos,
} from '../api/remitos';
import { allWarehouses } from '../api/depositos';
import { disponibleItems } from '../api/facturas';
import { allCliente } from '../api/clientes';
import { getPrefactura } from '../api/prefacturas';
import { allIngenieros } from '../api/users';
import Spinner from './Spinner';
import ModalRemitoCatalogo from './ModalRemitoCatalogo';
import ModalRemitoInterno from './ModalRemitoInterno';
import ModalFactura from './ModalFactura';
import UploadRemitoPhoto from './UploadRemitoPhoto';
import RemitosFaltantesPanel from './RemitosFaltantesPanel';
import { useIsMobile } from '../hooks/useIsMobile';
import '../css/page-header.css';

const STATUS_COLORS = {
  PENDIENTE: '#EF9F27',
  REVISION: '#3b82f6',
  COMPLETADO: '#146c43',
  ANULADO: '#dc3545',
};

const FACTURACION_COLORS = {
  NO_FACTURADO: '#6c757d',
  PARCIAL: '#EF9F27',
  FACTURADO: '#146c43',
};

const FACTURACION_LABELS = {
  NO_FACTURADO: 'Sin facturar',
  PARCIAL: 'Parcial',
  FACTURADO: 'Facturado',
};

const FILTROS_ESTADO = [
  { value: '', label: 'Todos', dot: null },
  { value: 'PENDIENTE', label: 'Pendiente', dot: '#EF9F27' },
  { value: 'REVISION', label: 'Revisión', dot: '#3b82f6' },
  { value: 'COMPLETADO', label: 'Completado', dot: '#5DCAA5' },
  { value: 'ANULADO', label: 'Anulado', dot: '#F09595' },
];

const FILTROS_FACTURACION = [
  { value: '', label: 'Todos', dot: null },
  {
    value: 'NO_FACTURADO',
    label: 'Sin facturar',
    dot: FACTURACION_COLORS.NO_FACTURADO,
  },
  { value: 'PARCIAL', label: 'Parcial', dot: FACTURACION_COLORS.PARCIAL },
  {
    value: 'FACTURADO',
    label: 'Facturado',
    dot: FACTURACION_COLORS.FACTURADO,
  },
  { value: 'RESERVADO', label: 'Reservado', dot: '#EF9F27' },
];

const normalizar = (str) =>
  (str ?? '')
    .toString()
    .normalize('NFD')
    .split('')
    .filter((c) => c.charCodeAt(0) < 0x0300 || c.charCodeAt(0) > 0x036f)
    .join('')
    .toLowerCase();

const coincideFiltroFacturacion = (remito, filtros) => {
  if (filtros.length === 0) return true;
  if (remito.destination_warehouse_id) return false;

  const estadoFact = remito.estado_facturacion || 'NO_FACTURADO';
  return filtros.some((filtro) =>
    filtro === 'RESERVADO'
      ? (remito.prefacturas_reserva || []).length > 0
      : estadoFact === filtro,
  );
};

const getFechaRemito = (remito) => remito.issued_at || remito.createdAt;

const fechaHoy = () => {
  const d = new Date();
  const mes = String(d.getMonth() + 1).padStart(2, '0');
  const dia = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mes}-${dia}`;
};

const Remitos = () => {
  const navigate = useNavigate();
  const [remitos, setRemitos] = useState([]);
  const [depositos, setDepositos] = useState([]);
  const [clientes, setClientes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isOpen, setIsOpen] = useState(false);
  const [isInternalOpen, setIsInternalOpen] = useState(false);
  const [subirFotoRemito, setSubirFotoRemito] = useState(null);
  const [filtroEstado, setFiltroEstado] = useState('');
  const [inputProducto, setInputProducto] = useState('');
  const [busquedaProducto, setBusquedaProducto] = useState('');
  const [busquedaNumero, setBusquedaNumero] = useState('');
  const [filtroCliente, setFiltroCliente] = useState('');
  const [filtroTipo, setFiltroTipo] = useState('');
  const [filtroDeposito, setFiltroDeposito] = useState('');
  const [filtroDesde, setFiltroDesde] = useState('');
  const [filtroHasta, setFiltroHasta] = useState('');
  const [filtroIngeniero, setFiltroIngeniero] = useState('');
  const [filtrosFacturacion, setFiltrosFacturacion] = useState([]);
  const [facturaModalRemito, setFacturaModalRemito] = useState(null);
  const [prefacturaConvertir, setPrefacturaConvertir] = useState(null);
  const [cargandoConvertir, setCargandoConvertir] = useState(null);
  const [seleccionRemitos, setSeleccionRemitos] = useState([]);
  const [accionSeleccion, setAccionSeleccion] = useState(null);
  const [disponiblesPorRemito, setDisponiblesPorRemito] = useState({});
  const [errorDisponibles, setErrorDisponibles] = useState(false);
  const [ingenieros, setIngenieros] = useState([]);
  const [selectedRemitoId, setSelectedRemitoId] = useState(null);
  const [remitoDetalle, setRemitoDetalle] = useState(null);
  const [loadingDetalle, setLoadingDetalle] = useState(false);
  const [archivos, setArchivos] = useState([]);
  const [selectedArchivoIdx, setSelectedArchivoIdx] = useState(0);
  const [vista, setVista] = useState('listado');
  const isMobile = useIsMobile();
  const isAdmin = JSON.parse(localStorage.getItem('user'))?.rol === 'Administrador';

  useEffect(() => {
    cargarDatos();
  }, []);

  useEffect(() => {
    if (selectedRemitoId) {
      cargarDetalleRemito(selectedRemitoId);
    } else {
      setRemitoDetalle(null);
    }
  }, [selectedRemitoId]);

  useEffect(() => {
    const timer = setTimeout(() => setBusquedaProducto(inputProducto), 300);
    return () => clearTimeout(timer);
  }, [inputProducto]);

  const cargarDatos = async () => {
    try {
      setLoading(true);
      const [remitosRes, depositosRes, clientesRes, ingenierosRes] =
        await Promise.all([
          allRemitos(),
          allWarehouses(),
          allCliente(),
          isAdmin ? allIngenieros() : Promise.resolve(null),
        ]);
      setRemitos(remitosRes.data);
      setDepositos(depositosRes.data);
      setClientes(clientesRes.data);
      setIngenieros(ingenierosRes?.data ?? []);
    } catch (error) {
      console.error('Error al cargar datos:', error);
    } finally {
      setLoading(false);
    }
  };

  const cargarDetalleRemito = async (id) => {
    try {
      setLoadingDetalle(true);
      const [res, resArchivos] = await Promise.all([
        getRemito(id),
        getArchivos(id),
      ]);
      setRemitoDetalle(res.data);
      setArchivos(resArchivos.data || []);
      setSelectedArchivoIdx(0);
    } catch (error) {
      console.error('Error al cargar detalle:', error);
    } finally {
      setLoadingDetalle(false);
    }
  };

  const handleSelectRemito = (remito) => {
    setSelectedRemitoId(remito.id);
  };

  const handleAnular = async (id) => {
    const remito = remitos.find((item) => item.id === id);
    const confirmMessage = remito?.destination_warehouse_id
      ? `¿Está seguro de anular la transferencia entre ${getNombreDeposito(remito.origin_warehouse_id)} y ${getNombreDeposito(remito.destination_warehouse_id)}? El stock volverá al origen solo si continúa disponible en el destino.`
      : '¿Está seguro de anular este remito? Se revertirá el stock.';
    if (
      !window.confirm(confirmMessage)
    )
      return;
    try {
      await cancelRemito(id);
      await cargarDatos();
      if (selectedRemitoId === id) {
        setSelectedRemitoId(null);
      }
    } catch (error) {
      console.error('Error al anular:', error);
      window.alert(error.response?.data?.message || 'No se pudo anular el remito.');
    }
  };

  const handleConfirmar = async (id) => {
    try {
      const user = JSON.parse(localStorage.getItem('user'));
      await confirmRemito(id, user?.id);
      await cargarDatos();
      if (selectedRemitoId === id) {
        cargarDetalleRemito(id);
      }
    } catch (error) {
      console.error('Error al confirmar:', error);
    }
  };

  const abrirConvertirPrefactura = async (prefacturaId) => {
    if (cargandoConvertir !== null) return;
    setCargandoConvertir(prefacturaId);
    try {
      const res = await getPrefactura(prefacturaId);
      setPrefacturaConvertir(res.data);
    } catch (error) {
      console.error('Error al cargar la prefactura:', error);
      window.alert(
        error.response?.data?.message || 'No se pudo cargar la prefactura.',
      );
    } finally {
      setCargandoConvertir(null);
    }
  };

  const getNombreDeposito = (id) => {
    const d = depositos.find((dep) => dep.id === id);
    return d ? `${d.nombre} (${d.codigo})` : `Depósito #${id}`;
  };

  const getNombreCliente = (id) => {
    const c = clientes.find((cl) => cl.id === id);
    return c ? c.razon_social : `Cliente #${id}`;
  };

  const getDestinoRemito = (remito) =>
    remito.destination_warehouse_id
      ? getNombreDeposito(remito.destination_warehouse_id)
      : getNombreCliente(remito.destination_client_id);

  const formatDate = (dateStr) => {
    if (!dateStr) return '—';
    return new Date(dateStr).toLocaleDateString('es-AR');
  };

  const formatDateTime = (dateStr) => {
    if (!dateStr) return '—';
    return new Date(dateStr).toLocaleString('es-AR');
  };

  const hayFiltros = Boolean(
    inputProducto ||
      busquedaNumero ||
      filtroCliente ||
    filtroTipo ||
      filtroDeposito ||
      filtroDesde ||
      filtroHasta ||
      filtroIngeniero ||
      filtroEstado ||
      filtrosFacturacion.length > 0,
  );

  const limpiarFiltros = () => {
    setInputProducto('');
    setBusquedaProducto('');
    setBusquedaNumero('');
    setFiltroCliente('');
    setFiltroTipo('');
    setFiltroDeposito('');
    setFiltroDesde('');
    setFiltroHasta('');
    setFiltroIngeniero('');
    setFiltroEstado('');
    setFiltrosFacturacion([]);
  };

  const remitosBase = useMemo(() => {
    const queryProducto = normalizar(busquedaProducto.trim());
    const queryNumero = normalizar(busquedaNumero.trim());

    return remitos.filter((remito) => {
      if (filtroCliente && remito.destination_client_id !== Number(filtroCliente))
        return false;
      if (
        filtroDeposito &&
        remito.origin_warehouse_id !== Number(filtroDeposito) &&
        remito.destination_warehouse_id !== Number(filtroDeposito)
      )
        return false;

      if (queryNumero && !normalizar(remito.remito_number).includes(queryNumero))
        return false;

      if (queryProducto) {
        const coincideProducto = (remito.items || []).some(
          (item) =>
            normalizar(item.variante?.producto?.nombre).includes(queryProducto) ||
            normalizar(item.variante?.codigo).includes(queryProducto) ||
            normalizar(item.variante?.presentacion?.nombre).includes(queryProducto),
        );
        if (!coincideProducto) return false;
      }

      if (filtroDesde || filtroHasta) {
        const fecha = new Date(getFechaRemito(remito));
        if (filtroDesde && fecha < new Date(`${filtroDesde}T00:00:00`))
          return false;
        if (filtroHasta && fecha > new Date(`${filtroHasta}T23:59:59`))
          return false;
      }

      if (filtroIngeniero) {
        const ingId = Number(filtroIngeniero);
        const cliente = clientes.find(
          (c) => c.id === remito.destination_client_id,
        );
        const asignado = cliente?.ingenieros?.some(
          (ing) => ing.user_id === ingId,
        );
        if (!asignado && remito.creadoPor?.id !== ingId) return false;
      }

      return true;
    });
  }, [
    remitos,
    clientes,
    busquedaProducto,
    busquedaNumero,
    filtroCliente,
    filtroDeposito,
    filtroDesde,
    filtroHasta,
    filtroIngeniero,
  ]);

  const remitosPorTipo = filtroTipo
    ? remitosBase.filter((remito) =>
        filtroTipo === 'internos'
          ? Boolean(remito.destination_warehouse_id)
          : !remito.destination_warehouse_id,
      )
    : remitosBase;

  const remitosPorFacturacion = remitosPorTipo.filter((remito) =>
    coincideFiltroFacturacion(remito, filtrosFacturacion),
  );

  const remitosFiltrados = filtroEstado
    ? remitosPorFacturacion.filter((r) => r.status === filtroEstado)
    : remitosPorFacturacion;

  const contarPorEstado = (estado) =>
    estado
      ? remitosPorFacturacion.filter((r) => r.status === estado).length
      : remitosPorFacturacion.length;

  const contarPorFacturacion = (estado) => {
    if (!estado) return remitosPorTipo.length;

    return remitosPorTipo.filter((remito) => {
      if (remito.destination_warehouse_id) return false;
      if (estado === 'RESERVADO') {
        return (remito.prefacturas_reserva || []).length > 0;
      }
      return (remito.estado_facturacion || 'NO_FACTURADO') === estado;
    }).length;
  };

  const toggleFiltroFacturacion = (estado) => {
    if (!estado) {
      setFiltrosFacturacion([]);
      return;
    }

    setFiltrosFacturacion((prev) =>
      prev.includes(estado)
        ? prev.filter((value) => value !== estado)
        : [...prev, estado],
    );
  };

  const contarPorTipo = (tipo) =>
    tipo
      ? remitosBase.filter((remito) =>
          coincideFiltroFacturacion(remito, filtrosFacturacion) &&
          (tipo === 'internos'
            ? Boolean(remito.destination_warehouse_id)
            : !remito.destination_warehouse_id),
        ).length
      : remitosBase.filter((remito) =>
          coincideFiltroFacturacion(remito, filtrosFacturacion),
        ).length;

  useEffect(() => {
    if (
      selectedRemitoId &&
      !remitosFiltrados.some((r) => r.id === selectedRemitoId)
    ) {
      setSelectedRemitoId(null);
    }
  }, [remitosFiltrados, selectedRemitoId]);

  // La selección múltiple se acota a las filas visibles.
  useEffect(() => {
    setSeleccionRemitos((prev) => {
      if (prev.length === 0) return prev;
      const visibles = new Set(remitosFiltrados.map((r) => r.id));
      const nueva = prev.filter((id) => visibles.has(id));
      return nueva.length === prev.length ? prev : nueva;
    });
  }, [remitosFiltrados]);

  const remitoSeleccionado = remitos.find((r) => r.id === selectedRemitoId);

  const totalItems = (remitoDetalle?.items || []).reduce(
    (acc, item) => acc + parseFloat(item.quantity_dispatched || 0),
    0,
  );

  const renderBadgeFacturacion = (estadoFact, extraClass = '') => {
    const estado = estadoFact || 'NO_FACTURADO';
    return (
      <span
        className={`lista-badge ${extraClass}`}
        style={{
          backgroundColor: FACTURACION_COLORS[estado] || '#6c757d',
        }}
        title="Estado de facturación"
      >
        {FACTURACION_LABELS[estado] || estado}
      </span>
    );
  };

  const renderBadgeReserva = (remito) => {
    const reservas = remito?.prefacturas_reserva || [];
    if (reservas.length === 0) return null;
    const ids = reservas.map((p) => `#${p.prefactura_id}`).join(', ');
    const cant = Number(remito.reservado_facturacion || 0).toFixed(2);
    return (
      <span
        className="lista-badge"
        style={{ backgroundColor: '#EF9F27' }}
        title={`Reservado en prefactura ${ids} (${cant} u. base)`}
      >
        Reservado
      </span>
    );
  };

  const puedeFacturarRemito = (remito) =>
    isAdmin &&
    !remito.destination_warehouse_id &&
    remito.status === 'COMPLETADO' &&
    Number(remito.saldo_facturacion ?? 0) > 0;

  // Disponibilidad real por ítem (descuenta reservas de prefacturas) para los
  // remitos candidatos seleccionados o abiertos en el detalle.
  const claveConsultaDisponible = (() => {
    const ids = new Set(seleccionRemitos);
    if (selectedRemitoId) ids.add(selectedRemitoId);
    return [...ids]
      .filter((id) => remitos.some((r) => r.id === id && puedeFacturarRemito(r)))
      .sort((a, b) => a - b)
      .join(',');
  })();

  useEffect(() => {
    const ids = claveConsultaDisponible
      ? claveConsultaDisponible.split(',').map(Number)
      : [];
    if (ids.length === 0) {
      setDisponiblesPorRemito({});
      setErrorDisponibles(false);
      return undefined;
    }
    let activo = true;
    const consultar = async () => {
      try {
        const res = await disponibleItems({ remito_ids: ids });
        if (!activo) return;
        const mapa = {};
        (res.data || []).forEach((item) => {
          const id = item.remito_id;
          if (!mapa[id]) mapa[id] = { disponible: 0, items: 0 };
          mapa[id].disponible += Number(item.disponible) || 0;
          mapa[id].items += 1;
        });
        setDisponiblesPorRemito(mapa);
        setErrorDisponibles(false);
      } catch (error) {
        if (!activo) return;
        console.error('Error al consultar disponibilidad por ítem:', error);
        setDisponiblesPorRemito({});
        setErrorDisponibles(true);
      }
    };
    consultar();
    return () => {
      activo = false;
    };
  }, [claveConsultaDisponible]);

  const datoDisponibleRemito = (remito) =>
    remito ? disponiblesPorRemito[remito.id] : undefined;

  // Fail-open: sin dato (cargando o error de red) no se bloquea la acción.
  const sinDisponibleRemito = (remito) => {
    const dato = datoDisponibleRemito(remito);
    return Boolean(dato) && dato.disponible <= 0;
  };

  const motivoSinDisponible = (remito) => {
    if (!sinDisponibleRemito(remito)) return undefined;
    const reservas = remito?.prefacturas_reserva || [];
    if (reservas.length > 0) {
      const reservasIds = reservas
        .map((p) => `#${p.prefactura_id}`)
        .join(', ');
      return `Sin cantidades disponibles: reservado en prefactura ${reservasIds}`;
    }
    return 'Sin cantidades disponibles para facturar';
  };

  // ---------- selección múltiple para facturación / prefactura ----------
  const remitosSeleccionados = remitos.filter((r) =>
    seleccionRemitos.includes(r.id),
  );
  const clienteSeleccion =
    remitosSeleccionados[0]?.destination_client_id ?? null;
  const elegiblesVisibles = remitosFiltrados.filter(puedeFacturarRemito);
  const clienteActivo =
    clienteSeleccion ?? elegiblesVisibles[0]?.destination_client_id ?? null;
  const elegiblesActivos = elegiblesVisibles.filter(
    (r) => clienteActivo == null || r.destination_client_id === clienteActivo,
  );
  const todosActivosMarcados =
    elegiblesActivos.length > 0 &&
    elegiblesActivos.every((r) => seleccionRemitos.includes(r.id));

  const seleccionConDisponible = remitosSeleccionados.filter(
    (r) => !sinDisponibleRemito(r),
  ).length;
  const seleccionBloqueada =
    remitosSeleccionados.length > 0 && seleccionConDisponible === 0;

  // Mezcla bloqueada: con una selección activa solo se pueden elegir remitos
  // del mismo cliente.
  const puedeSeleccionarRemito = (remito) =>
    puedeFacturarRemito(remito) &&
    (clienteSeleccion == null ||
      remito.destination_client_id === clienteSeleccion);

  const toggleSeleccionRemito = (remito) => {
    setSeleccionRemitos((prev) =>
      prev.includes(remito.id)
        ? prev.filter((id) => id !== remito.id)
        : [...prev, remito.id],
    );
  };

  const toggleTodosSeleccion = () => {
    setSeleccionRemitos((prev) => {
      const ids = elegiblesActivos.map((r) => r.id);
      const marcados = ids.filter((id) => prev.includes(id));
      if (ids.length > 0 && marcados.length === ids.length) {
        return prev.filter((id) => !ids.includes(id));
      }
      const resto = prev.filter(
        (id) => !elegiblesVisibles.some((r) => r.id === id),
      );
      return [...resto, ...ids];
    });
  };

  const abrirAccionSeleccion = (modo) => {
    const elegidos = remitos.filter((r) => seleccionRemitos.includes(r.id));
    if (elegidos.length === 0) return;
    setAccionSeleccion({ modo, remitos: elegidos });
  };

  const renderAccionesFila = (remito, vertical = false) => {
    const esInterno = Boolean(remito.destination_warehouse_id);
    const puedeOperar = remito.status === 'PENDIENTE' || remito.status === 'REVISION';
    const puedeAnularTransferencia = esInterno && remito.status === 'COMPLETADO';
    const puedeFacturar = puedeFacturarRemito(remito);
    if (!puedeOperar && !puedeAnularTransferencia && !puedeFacturar) {
      return null;
    }
    return (
      <div
        className={`lista-acciones ${vertical ? 'lista-acciones--col' : ''}`}
      >
        {puedeFacturar && (
          <button
            className="lista-btn lista-btn--icon lista-btn--primary"
            title={motivoSinDisponible(remito) || 'Facturar remito'}
            disabled={sinDisponibleRemito(remito)}
            onClick={(e) => {
              e.stopPropagation();
              setFacturaModalRemito(remito);
            }}
          >
            <Receipt size={14} />
          </button>
        )}
        {!esInterno && remito.status === 'PENDIENTE' && (
          <button
            className="lista-btn lista-btn--icon lista-btn--primary"
            title="Subir archivo del remito firmado"
            onClick={(e) => {
              e.stopPropagation();
              setSubirFotoRemito(remito);
            }}
          >
            <Camera size={14} />
          </button>
        )}
        {!esInterno && remito.status === 'REVISION' && (
          <button
            className="lista-btn lista-btn--icon lista-btn--success"
            title="Confirmar remito"
            onClick={(e) => {
              e.stopPropagation();
              handleConfirmar(remito.id);
            }}
          >
            <Check size={14} />
          </button>
        )}
        <button
          className="lista-btn lista-btn--icon lista-btn--danger"
          title="Anular"
          onClick={(e) => {
            e.stopPropagation();
            handleAnular(remito.id);
          }}
        >
          <X size={14} />
        </button>
      </div>
    );
  };

  const renderAccionesFacturacionDetalle = () => {
    const remito = remitoSeleccionado;
    if (!remito || !isAdmin || remito.destination_warehouse_id) return null;
    const reservas = remito.prefacturas_reserva ?? [];
    const facturarPosible = puedeFacturarRemito(remito);
    const bloqueado = sinDisponibleRemito(remito);

    return (
      <div className="lista-box__facturacion">
        {reservas.map((reserva) => (
          <button
            key={`convertir-${reserva.prefactura_id}`}
            className="lista-btn"
            disabled={cargandoConvertir !== null}
            title="Convertir la prefactura reservada a factura"
            onClick={() => abrirConvertirPrefactura(reserva.prefactura_id)}
          >
            <Receipt size={14} />
            {cargandoConvertir === reserva.prefactura_id
              ? 'Cargando…'
              : `Convertir prefactura #${reserva.prefactura_id}`}
          </button>
        ))}
        {facturarPosible && (
          <button
            className="lista-btn lista-btn--primary"
            disabled={bloqueado}
            title={motivoSinDisponible(remito) || 'Facturar este remito'}
            onClick={() => setFacturaModalRemito(remito)}
          >
            <Receipt size={14} /> Facturar
          </button>
        )}
        <button
          className="lista-btn"
          title="Abrir la facturación de este cliente"
          onClick={() =>
            navigate(
              `/stock/facturacion?cliente=${remito.destination_client_id}&fecha=${fechaHoy()}`,
            )
          }
        >
          <Receipt size={14} /> Ir a Facturación
        </button>
      </div>
    );
  };

  const renderRemitoDatos = () => (
    <div className="lista-box__body">
      <dl className="lista-kv">
        <dt>Tipo</dt>
        <dd>
          <span
            className={`lista-badge ${
              remitoSeleccionado.type === 'OFICIAL'
                ? 'lista-badge--oficial'
                : 'lista-badge--no-oficial'
            }`}
          >
            {remitoSeleccionado.type === 'OFICIAL' ? 'Oficial' : 'No Oficial'}
          </span>
        </dd>
        {remitoSeleccionado.destination_warehouse_id ? (
          <>
            <dt>Traslado</dt>
            <dd>
              {getNombreDeposito(remitoSeleccionado.origin_warehouse_id)}
              {' → '}
              {getNombreDeposito(remitoSeleccionado.destination_warehouse_id)}
              <span className="lista-badge lista-badge--neutral ms-2">Interno</span>
            </dd>
          </>
        ) : (
          <>
            <dt>Cliente</dt>
            <dd>{getNombreCliente(remitoSeleccionado.destination_client_id)}</dd>
            <dt>Depósito</dt>
            <dd>{getNombreDeposito(remitoSeleccionado.origin_warehouse_id)}</dd>
          </>
        )}
        <dt>{remitoSeleccionado.destination_warehouse_id ? 'Fecha del traslado' : 'Creación'}</dt>
        <dd>
          {remitoSeleccionado.destination_warehouse_id
            ? formatDate(getFechaRemito(remitoSeleccionado))
            : formatDateTime(remitoSeleccionado.createdAt)}
        </dd>
      </dl>

      {remitoSeleccionado.notes && (
        <div className="lista-note lista-note--warning">
          <Info size={14} />
          <span>{remitoSeleccionado.notes}</span>
        </div>
      )}

      {remitoSeleccionado.destination_warehouse_id && (
        <div className="lista-note lista-note--ok">
          <ArrowLeftRight size={14} />
          <span>
            Transferencia aplicada entre {getNombreDeposito(remitoSeleccionado.origin_warehouse_id)}
            {' y '}{getNombreDeposito(remitoSeleccionado.destination_warehouse_id)}.
            La anulación revierte ambos movimientos si hay stock disponible en destino.
          </span>
        </div>
      )}

      <table className="lista-items">
        <thead>
          <tr>
            <th>Artículo</th>
            <th className="text-end">Cantidad</th>
          </tr>
        </thead>
        <tbody>
          {remitoDetalle?.items?.length > 0 ? (
            remitoDetalle.items.map((item) => (
              <tr key={item.id}>
                <td>
                  <span className="lista-items__nombre">
                    {item.variante?.producto?.nombre || `Variante #${item.product_variant_id}`}
                  </span>
                  {item.variante?.presentacion && (
                    <span className="lista-badge lista-badge--neutral ms-2">
                      {item.variante.presentacion.nombre}
                    </span>
                  )}
                  {item.lotes?.length > 0 && (
                    <div className="lista-items__lotes">
                      {item.lotes
                        .map(
                          (loteItem) =>
                            `Lote ${
                              loteItem.lote?.lot_number ||
                              `#${loteItem.product_lot_id}`
                            }: ${parseFloat(loteItem.quantity_dispatched).toFixed(2)}`,
                        )
                        .join(' · ')}
                    </div>
                  )}
                </td>
                <td className="text-end lista-items__cantidad">
                  {parseFloat(item.quantity_dispatched || 0).toFixed(2)} ud
                </td>
              </tr>
            ))
          ) : (
            <tr>
              <td colSpan={2} className="lista-vacio">
                Sin ítems
              </td>
            </tr>
          )}
        </tbody>
        {remitoDetalle?.items?.length > 0 && (
          <tfoot>
            <tr>
              <td>Total</td>
              <td className="text-end">{totalItems.toFixed(2)} ud</td>
            </tr>
          </tfoot>
        )}
      </table>

      {!remitoSeleccionado.destination_warehouse_id && (
        <div
          className={`lista-note ${
            remitoSeleccionado.estado_facturacion === 'FACTURADO'
              ? 'lista-note--ok'
              : remitoSeleccionado.estado_facturacion === 'PARCIAL'
                ? 'lista-note--warning'
                : ''
          }`}
        >
          <Receipt size={14} />
          <span>
            Facturación: {Number(remitoSeleccionado.facturado ?? 0).toFixed(2)}{' '}
            de {Number(remitoSeleccionado.total_remitido ?? 0).toFixed(2)} (
            {renderBadgeFacturacion(remitoSeleccionado.estado_facturacion)})
            {renderBadgeReserva(remitoSeleccionado) && (
              <>
                {' · '}
                {renderBadgeReserva(remitoSeleccionado)}
                <small className="text-muted ms-1">
                  {Number(remitoSeleccionado.reservado_facturacion ?? 0).toFixed(2)}{' '}
                  u. base reservadas
                </small>
              </>
            )}
          </span>
        </div>
      )}

      {errorDisponibles && puedeFacturarRemito(remitoSeleccionado) && (
        <div className="lista-note lista-note--warning">
          <Info size={14} />
          <span>
            No se pudo verificar la disponibilidad por ítem. El servidor
            validará las cantidades al guardar.
          </span>
        </div>
      )}

      {(remitoDetalle?.facturaciones || []).length > 0 && (
        <table className="lista-items">
          <thead>
            <tr>
              <th>Factura</th>
              <th>Fecha</th>
              <th className="text-end">Cantidad facturada</th>
            </tr>
          </thead>
          <tbody>
            {remitoDetalle.facturaciones.map((fact) => (
              <tr key={fact.id}>
                <td>
                  {fact.factura?.numero || `#${fact.factura_id}`}
                  <span className="lista-badge lista-badge--neutral ms-2">
                    {fact.factura?.tipo === 'ANTICIPO'
                      ? 'Anticipo'
                      : 'Factura'}
                  </span>
                </td>
                <td>{formatDate(fact.factura?.fecha)}</td>
                <td className="text-end lista-items__cantidad">
                  {parseFloat(fact.cantidad_facturada || 0).toFixed(2)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {(remitoSeleccionado.confirmed_at ||
        remitoSeleccionado.confirmadoPor) && (
        <div className="lista-note lista-note--ok">
          <Check size={14} />
          <span>
            Confirmado el {formatDateTime(remitoSeleccionado.confirmed_at)}
            {remitoSeleccionado.confirmadoPor &&
              ` por ${remitoSeleccionado.confirmadoPor.nombre || remitoSeleccionado.confirmadoPor.email}`}
          </span>
        </div>
      )}

      {(remitoSeleccionado.cancelled_at || remitoSeleccionado.canceladoPor) && (
        <div className="lista-note lista-note--danger">
          <X size={14} />
          <span>
            Anulado el {formatDateTime(remitoSeleccionado.cancelled_at)}
            {remitoSeleccionado.canceladoPor &&
              ` por ${remitoSeleccionado.canceladoPor.nombre || remitoSeleccionado.canceladoPor.email}`}
          </span>
        </div>
      )}

      {remitoSeleccionado.status === 'PENDIENTE' && (
        <div className="lista-note">
          <Info size={14} />
          <span>Falta subir el remito firmado.</span>
        </div>
      )}

      {remitoSeleccionado.status === 'REVISION' && (
        <div className="lista-note">
          <Info size={14} />
          <span>Archivo(s) cargado(s), falta confirmar.</span>
        </div>
      )}

      <div className="lista-box__acciones">
        {(!remitoSeleccionado.destination_warehouse_id &&
          (remitoSeleccionado.status === 'PENDIENTE' || remitoSeleccionado.status === 'REVISION')) && (
          <button
            className="lista-btn lista-btn--primary"
            onClick={() => setSubirFotoRemito(remitoSeleccionado)}
          >
            <Camera size={14} /> {archivos.length > 0 ? 'Agregar archivo' : 'Subir archivo'}
          </button>
        )}
        {!remitoSeleccionado.destination_warehouse_id &&
          remitoSeleccionado.status === 'REVISION' && (
          <button
            className="lista-btn lista-btn--success"
            onClick={() => handleConfirmar(remitoSeleccionado.id)}
          >
            <Check size={14} /> Confirmar
          </button>
        )}
        {(remitoSeleccionado.status === 'PENDIENTE' ||
          remitoSeleccionado.status === 'REVISION' ||
          (remitoSeleccionado.destination_warehouse_id &&
            remitoSeleccionado.status === 'COMPLETADO')) && (
          <button
            className="lista-btn lista-btn--danger"
            onClick={() => handleAnular(remitoSeleccionado.id)}
          >
            <X size={14} /> Anular
          </button>
        )}
      </div>
    </div>
  );

  const renderRemitoImagen = () => {
    if (archivos.length === 0) {
      return (
        <div className="lista-visor__empty">
          <ImageIcon size={44} />
          <p>Sin archivos adjuntos</p>
          {(remitoSeleccionado?.status === 'PENDIENTE' || remitoSeleccionado?.status === 'REVISION') && (
            <button
              className="lista-btn lista-btn--primary"
              onClick={() => setSubirFotoRemito(remitoSeleccionado)}
            >
              <Camera size={14} /> Subir archivo
            </button>
          )}
        </div>
      );
    }

    const imagenes = archivos.filter((a) => a.mime_type?.startsWith('image/'));
    const pdfs = archivos.filter((a) => a.mime_type === 'application/pdf');
    const imagenSeleccionada = imagenes[selectedArchivoIdx] || imagenes[0];
    const urlImagen = imagenSeleccionada
      ? `${import.meta.env.VITE_API_URL}${imagenSeleccionada.path}`
      : null;

    return (
      <div className="lista-visor__content">
        {/* Imagen principal */}
        {imagenSeleccionada ? (
          <div className="lista-visor__principal">
            {imagenes.length > 1 && (
              <select
                className="lista-visor__select"
                value={selectedArchivoIdx}
                onChange={(e) => setSelectedArchivoIdx(parseInt(e.target.value))}
              >
                {imagenes.map((img, idx) => (
                  <option key={img.id} value={idx}>
                    {img.original_name}
                  </option>
                ))}
              </select>
            )}
            <img
              src={urlImagen}
              alt={imagenSeleccionada.original_name}
              className="lista-visor__img"
              onClick={() => window.open(urlImagen, '_blank')}
              onError={(e) => {
                e.target.style.display = 'none';
                e.target.nextSibling.style.display = 'flex';
              }}
            />
            <div className="lista-visor__empty" style={{ display: 'none' }}>
              <ImageIcon size={44} />
              <p>No se pudo cargar la imagen</p>
            </div>
            <div className="lista-visor__footer">
              <small className="text-muted">{imagenSeleccionada.original_name}</small>
              <small className="text-muted">{formatDateTime(imagenSeleccionada.uploaded_at)}</small>
            </div>
          </div>
        ) : (
          <div className="lista-visor__principal lista-visor__empty">
            <ImageIcon size={44} />
            <p>Sin imágenes</p>
          </div>
        )}

        {/* PDFs debajo */}
        {pdfs.length > 0 && (
          <div className="lista-visor__pdfs">
            {pdfs.map((pdf) => {
              const url = `${import.meta.env.VITE_API_URL}${pdf.path}`;
              return (
                <div
                  key={pdf.id}
                  className="lista-visor__pdf-card"
                  onClick={() => window.open(url, '_blank')}
                >
                  <i className="bi bi-file-earmark-pdf text-danger"></i>
                  <div className="lista-visor__pdf-info">
                    <small className="d-block text-truncate">{pdf.original_name}</small>
                    <small className="text-muted">{formatDateTime(pdf.uploaded_at)}</small>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  if (loading) return <Spinner />;

  return (
    <div className="lista py-4">
      <div className="d-flex justify-content-between align-items-center mb-3">
        <div>
          <h2 className="page-header__title">
            <FileText size={22} className="page-header__icon" />
            Remitos
          </h2>
          <p className="page-header__subtitle">
            {vista === 'faltantes'
              ? 'Control de saltos en la numeración por depósito'
              : hayFiltros
                ? `${remitosFiltrados.length} de ${remitos.length} remitos`
                : `${remitos.length} remitos registrados`}
          </p>
        </div>

        {vista === 'listado' && (
          <div className="d-flex flex-wrap justify-content-end gap-2">
            {isAdmin && filtroCliente && (
              <button
                className="btn-primary"
                onClick={() =>
                  navigate(
                    `/stock/facturacion?cliente=${filtroCliente}&fecha=${fechaHoy()}`,
                  )
                }
                title={`Facturar los remitos de ${getNombreCliente(
                  Number(filtroCliente),
                )}`}
                aria-label="Ir a la facturación del cliente"
              >
                <Receipt size={16} className={isMobile ? '' : 'me-2'} />
                {!isMobile && 'Facturar remitos'}
              </button>
            )}
            <button
              className="btn-primary"
              onClick={() => setIsInternalOpen(true)}
              title="Transferir productos entre depósitos"
              aria-label="Transferir productos entre depósitos"
            >
              <ArrowLeftRight size={16} className={isMobile ? '' : 'me-2'} />
              {!isMobile && 'Transferir entre depósitos'}
            </button>
            <button className="btn-primary" onClick={() => setIsOpen(true)}>
              <i className="bi bi-plus-lg"></i>
              {!isMobile && 'Nuevo Remito'}
            </button>
          </div>
        )}
      </div>

      <div className="lista-pills mb-3">
        <button
          className={`lista-pill ${
            vista === 'listado' ? 'lista-pill--active' : ''
          }`}
          onClick={() => setVista('listado')}
        >
          <ClipboardList size={13} />
          Listado ({remitos.length})
        </button>
        <button
          className={`lista-pill ${
            vista === 'faltantes' ? 'lista-pill--active' : ''
          }`}
          onClick={() => setVista('faltantes')}
        >
          <AlertTriangle size={13} />
          Faltantes de numeración
        </button>
      </div>

      {vista === 'faltantes' && (
        <RemitosFaltantesPanel
          depositos={depositos}
          ingenieros={ingenieros}
        />
      )}

      <div
        className={`lista-surface ${vista === 'faltantes' ? 'd-none' : ''}`}
      >
        <div className="lista-surface__header">
          <h3 className="lista-surface__title">
            <ClipboardList size={16} />
            Registros
          </h3>
          <div className="lista-pills">
            {[
              { value: '', label: 'Todos' },
              { value: 'clientes', label: 'Clientes' },
              { value: 'internos', label: 'Internos' },
            ].map((filtro) => (
              <button
                key={filtro.value || 'todos'}
                className={`lista-pill ${
                  filtroTipo === filtro.value ? 'lista-pill--active' : ''
                }`}
                onClick={() => setFiltroTipo(filtro.value)}
              >
                {filtro.label} ({contarPorTipo(filtro.value)})
              </button>
            ))}
          </div>
          <div className="lista-pills">
            {FILTROS_ESTADO.map((filtro) => (
              <button
                key={filtro.value}
                className={`lista-pill ${
                  filtroEstado === filtro.value ? 'lista-pill--active' : ''
                }`}
                onClick={() => setFiltroEstado(filtro.value)}
              >
                {filtro.dot && (
                  <span
                    className="lista-pill__dot"
                    style={{ backgroundColor: filtro.dot }}
                  />
                )}
                {filtro.label} ({contarPorEstado(filtro.value)})
              </button>
            ))}
          </div>
          <div className="lista-pills">
            {FILTROS_FACTURACION.map((filtro) => (
              <button
                key={filtro.value || 'todos'}
                className={`lista-pill ${
                  (!filtro.value && filtrosFacturacion.length === 0) ||
                  filtrosFacturacion.includes(filtro.value)
                    ? 'lista-pill--active'
                    : ''
                }`}
                onClick={() => toggleFiltroFacturacion(filtro.value)}
                aria-pressed={
                  (!filtro.value && filtrosFacturacion.length === 0) ||
                  filtrosFacturacion.includes(filtro.value)
                }
              >
                {filtro.dot && (
                  <span
                    className="lista-pill__dot"
                    style={{ backgroundColor: filtro.dot }}
                  />
                )}
                {filtro.label} ({contarPorFacturacion(filtro.value)})
              </button>
            ))}
          </div>
        </div>

        <div className="lista-filtros">
          <div className="lista-filtros__group lista-filtros__group--grow">
            <label className="lista-filtros__label">Producto</label>
            <div className="lista-filtros__search">
              <Search size={14} />
              <input
                type="text"
                className="lista-filtros__input"
                placeholder="Buscar por producto..."
                value={inputProducto}
                onChange={(e) => setInputProducto(e.target.value)}
              />
            </div>
          </div>

          <div className="lista-filtros__group">
            <label className="lista-filtros__label">N° Remito</label>
            <input
              type="text"
              className="lista-filtros__input lista-filtros__input--numero"
              placeholder="00000001"
              value={busquedaNumero}
              onChange={(e) => setBusquedaNumero(e.target.value)}
            />
          </div>

          <div className="lista-filtros__group">
            <label className="lista-filtros__label">Cliente</label>
            <select
              className="lista-filtros__input"
              value={filtroCliente}
              onChange={(e) => setFiltroCliente(e.target.value)}
            >
              <option value="">Todos</option>
              {clientes.map((cliente) => (
                <option key={cliente.id} value={cliente.id}>
                  {cliente.razon_social}
                </option>
              ))}
            </select>
          </div>

          <div className="lista-filtros__group">
            <label className="lista-filtros__label">Depósito</label>
            <select
              className="lista-filtros__input"
              value={filtroDeposito}
              onChange={(e) => setFiltroDeposito(e.target.value)}
            >
              <option value="">Todos</option>
              {depositos.map((deposito) => (
                <option key={deposito.id} value={deposito.id}>
                  {deposito.nombre} ({deposito.codigo})
                </option>
              ))}
            </select>
          </div>

          <div className="lista-filtros__group">
            <label className="lista-filtros__label">Desde</label>
            <input
              type="date"
              className="lista-filtros__input lista-filtros__input--fecha"
              value={filtroDesde}
              onChange={(e) => setFiltroDesde(e.target.value)}
            />
          </div>

          <div className="lista-filtros__group">
            <label className="lista-filtros__label">Hasta</label>
            <input
              type="date"
              className="lista-filtros__input lista-filtros__input--fecha"
              value={filtroHasta}
              onChange={(e) => setFiltroHasta(e.target.value)}
            />
          </div>

          {isAdmin && (
            <div className="lista-filtros__group">
              <label className="lista-filtros__label">
                Ingeniero / Empleado
              </label>
              <select
                className="lista-filtros__input"
                value={filtroIngeniero}
                onChange={(e) => setFiltroIngeniero(e.target.value)}
              >
                <option value="">Todos</option>
                {ingenieros.map((ingeniero) => (
                  <option key={ingeniero.id} value={ingeniero.id}>
                    {ingeniero.nombre}
                  </option>
                ))}
              </select>
            </div>
          )}

          <button
            className="lista-filtros__limpiar"
            onClick={limpiarFiltros}
            disabled={!hayFiltros}
          >
            Limpiar filtros
          </button>
        </div>

        {seleccionRemitos.length > 0 && (
          <div className="lista-seleccion">
            <div className="lista-seleccion__info">
              <span className="lista-seleccion__count">
                {seleccionRemitos.length} remito
                {seleccionRemitos.length !== 1 ? 's' : ''} seleccionado
                {seleccionRemitos.length !== 1 ? 's' : ''}
              </span>
              <span className="lista-seleccion__cliente">
                Cliente: {getNombreCliente(clienteSeleccion)}
              </span>
              {seleccionBloqueada ? (
                <span className="lista-seleccion__aviso">
                  Sin cantidades disponibles: reservadas en prefacturas
                </span>
              ) : seleccionConDisponible < remitosSeleccionados.length ? (
                <span className="lista-seleccion__aviso">
                  {remitosSeleccionados.length - seleccionConDisponible} sin
                  cantidades disponibles
                </span>
              ) : null}
            </div>
            <div className="lista-seleccion__acciones">
              <button
                className="lista-btn lista-btn--primary"
                disabled={seleccionBloqueada}
                title={
                  seleccionBloqueada
                    ? 'Los remitos seleccionados están reservados en prefacturas'
                    : 'Facturar los remitos seleccionados'
                }
                onClick={() => abrirAccionSeleccion('factura')}
              >
                <Receipt size={14} />
                Facturar ({seleccionRemitos.length})
              </button>
              <button
                className="lista-btn lista-btn--success"
                disabled={seleccionBloqueada}
                title={
                  seleccionBloqueada
                    ? 'Los remitos seleccionados están reservados en prefacturas'
                    : 'Crear una prefactura con los remitos seleccionados'
                }
                onClick={() => abrirAccionSeleccion('prefactura')}
              >
                <ClipboardList size={14} />
                Crear prefactura ({seleccionRemitos.length})
              </button>
              <button
                className="lista-btn lista-btn--danger"
                onClick={() => setSeleccionRemitos([])}
              >
                <X size={14} />
                Limpiar
              </button>
            </div>
          </div>
        )}

        {isMobile ? (
          <div className="lista-scroll">
            <div className="d-flex flex-column gap-2">
              {remitosFiltrados.length === 0 ? (
                <p className="lista-vacio">
                  {hayFiltros
                    ? 'Sin resultados para los filtros aplicados'
                    : 'Sin remitos registrados'}
                </p>
              ) : (
                remitosFiltrados.map((remito) => (
                  <div
                    key={remito.id}
                    className={`lista-card ${
                      selectedRemitoId === remito.id
                        ? 'lista-card--selected'
                        : ''
                    }`}
                    style={{ '--lista-status': STATUS_COLORS[remito.status] }}
                    onClick={() => handleSelectRemito(remito)}
                  >
                    <div className="d-flex justify-content-between align-items-start">
                      <div className="flex-grow-1">
                        <div className="d-flex align-items-center gap-2 mb-1">
                          {isAdmin && (
                            <input
                              type="checkbox"
                              checked={seleccionRemitos.includes(remito.id)}
                              disabled={!puedeSeleccionarRemito(remito)}
                              onClick={(e) => e.stopPropagation()}
                              onChange={() => toggleSeleccionRemito(remito)}
                              aria-label={`Seleccionar remito ${remito.remito_number}`}
                            />
                          )}
                          <h6 className="lista-card__numero">
                            {remito.remito_number}
                          </h6>
                          <span
                            className={`lista-badge lista-badge--${remito.status.toLowerCase()}`}
                            style={{
                              backgroundColor: STATUS_COLORS[remito.status],
                            }}
                          >
                            {remito.status}
                          </span>
                          {!remito.destination_warehouse_id &&
                            renderBadgeFacturacion(remito.estado_facturacion)}
                          {!remito.destination_warehouse_id &&
                            renderBadgeReserva(remito)}
                        </div>
                        <small className="lista-card__dato">
                          {remito.destination_warehouse_id
                            ? 'Interno · No Oficial'
                            : remito.type === 'OFICIAL'
                              ? 'Oficial'
                              : 'No Oficial'}
                          {' · '}{getNombreDeposito(remito.origin_warehouse_id)}
                        </small>
                        <small className="lista-card__dato">
                          {remito.destination_warehouse_id ? (
                            <ArrowLeftRight size={12} />
                          ) : (
                            <User size={12} />
                          )}
                          {remito.destination_warehouse_id
                            ? `Destino: ${getDestinoRemito(remito)}`
                            : getDestinoRemito(remito)}
                        </small>
                        <small className="lista-card__dato">
                          <Calendar size={12} />
                          {formatDate(getFechaRemito(remito))}
                        </small>
                      </div>
                      {renderAccionesFila(remito, true)}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        ) : (
          <div className="lista-box">
            <div className="lista-scroll">
              <table className="lista-table">
                <thead>
                  <tr>
                    {isAdmin && (
                      <th style={{ width: '36px' }}>
                        {elegiblesActivos.length > 0 && (
                          <input
                            type="checkbox"
                            checked={todosActivosMarcados}
                            onChange={toggleTodosSeleccion}
                            title="Seleccionar los remitos elegibles visibles del cliente"
                            aria-label="Seleccionar todos"
                          />
                        )}
                      </th>
                    )}
                    <th>Número</th>
                    <th>Tipo</th>
                    <th>Depósito Origen</th>
                    <th>Destino</th>
                    <th>Fecha</th>
                    <th>Estado</th>
                    <th>Facturación</th>
                    <th className="text-end">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {remitosFiltrados.length === 0 ? (
                    <tr>
                      <td colSpan={isAdmin ? 9 : 8} className="lista-vacio">
                        {hayFiltros
                          ? 'Sin resultados para los filtros aplicados'
                          : 'Sin remitos registrados'}
                      </td>
                    </tr>
                  ) : (
                    remitosFiltrados.map((remito) => (
                      <tr
                        key={remito.id}
                        className={`lista-table__row ${
                          selectedRemitoId === remito.id
                            ? 'lista-table__row--selected'
                            : ''
                        }`}
                        style={{
                          '--lista-status': STATUS_COLORS[remito.status],
                        }}
                        onClick={() => handleSelectRemito(remito)}
                      >
                        {isAdmin && (
                          <td onClick={(e) => e.stopPropagation()}>
                            <input
                              type="checkbox"
                              checked={seleccionRemitos.includes(remito.id)}
                              disabled={!puedeSeleccionarRemito(remito)}
                              onChange={() => toggleSeleccionRemito(remito)}
                              aria-label={`Seleccionar remito ${remito.remito_number}`}
                            />
                          </td>
                        )}
                        <td className="lista-table__numero">
                          {remito.remito_number}
                        </td>
                        <td>
                          <span
                            className={`lista-badge ${
                              remito.type === 'OFICIAL'
                                ? 'lista-badge--oficial'
                                : 'lista-badge--no-oficial'
                            }`}
                          >
                            {remito.type === 'OFICIAL'
                              ? 'Oficial'
                              : 'No Oficial'}
                          </span>
                        </td>
                        <td>{getNombreDeposito(remito.origin_warehouse_id)}</td>
                        <td>
                          {remito.destination_warehouse_id && (
                            <span className="lista-badge lista-badge--neutral me-2">Interno</span>
                          )}
                          {getDestinoRemito(remito)}
                        </td>
                        <td>{formatDate(getFechaRemito(remito))}</td>
                        <td>
                          <span
                            className={`lista-badge lista-badge--${remito.status.toLowerCase()}`}
                            style={{
                              backgroundColor: STATUS_COLORS[remito.status],
                            }}
                          >
                            {remito.status}
                          </span>
                        </td>
                        <td>
                          {remito.destination_warehouse_id ? (
                            <span className="text-muted">—</span>
                          ) : (
                            <>
                              {renderBadgeFacturacion(remito.estado_facturacion)}
                              {renderBadgeReserva(remito)}
                            </>
                          )}
                        </td>
                        <td className="text-end">
                          {renderAccionesFila(remito)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {selectedRemitoId && remitoSeleccionado ? (
          <div className="row g-2 lista-detalle">
            <div className="col-12 col-md-7">
              <div className="lista-box lista-box--fill">
                <div className="lista-box__header">
                  <div className="lista-box__heading">
                    <h4 className="lista-box__title">
                      <FileText size={16} />
                      Remito digital {remitoSeleccionado.remito_number}
                    </h4>
                    <div className="lista-box__badges">
                      <span
                        className={`lista-badge lista-badge--pill lista-badge--${remitoSeleccionado.status.toLowerCase()}`}
                        style={{
                          backgroundColor:
                            STATUS_COLORS[remitoSeleccionado.status],
                        }}
                      >
                        {remitoSeleccionado.status}
                      </span>
                      {!remitoSeleccionado.destination_warehouse_id &&
                        renderBadgeFacturacion(
                          remitoSeleccionado.estado_facturacion,
                          'lista-badge--pill',
                        )}
                      {!remitoSeleccionado.destination_warehouse_id &&
                        renderBadgeReserva(remitoSeleccionado)}
                    </div>
                  </div>
                  <div className="lista-box__header-actions">
                    {renderAccionesFacturacionDetalle()}
                    <button
                      className="lista-cerrar"
                      title="Cerrar detalle"
                      onClick={() => setSelectedRemitoId(null)}
                    >
                      <X size={14} />
                    </button>
                  </div>
                </div>
                {loadingDetalle ? (
                  <div className="lista-box__body justify-content-center align-items-center">
                    <Spinner />
                  </div>
                ) : remitoDetalle ? (
                  renderRemitoDatos()
                ) : (
                  <div className="lista-box__body">
                    <p className="lista-vacio">
                      No se pudo cargar el detalle
                    </p>
                  </div>
                )}
              </div>
            </div>

            <div className="col-12 col-md-5">
              <div className="lista-box lista-box--fill">
                <div className="lista-box__header">
                  <h4 className="lista-box__title">
                    <ImageIcon size={16} />
                    Archivos
                  </h4>
                  <span className="lista-box__meta">
                    {archivos.length} archivo{archivos.length !== 1 ? 's' : ''}
                  </span>
                </div>
                <div className="lista-visor">{renderRemitoImagen()}</div>
                {archivos.length > 0 && (
                  <div className="lista-box__footer">
                    <Clock size={12} />
                    Último archivo: {formatDateTime(archivos[0]?.uploaded_at)}
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="lista-box lista-placeholder">
            Seleccioná un remito para ver su detalle y la foto firmada.
          </div>
        )}
      </div>

      {isOpen && (
        <ModalRemitoCatalogo
          depositos={depositos}
          clientes={clientes}
          onClose={() => setIsOpen(false)}
          onSave={async () => {
            setIsOpen(false);
            await cargarDatos();
          }}
        />
      )}

      {isInternalOpen && (
        <ModalRemitoInterno
          depositos={depositos}
          onClose={() => setIsInternalOpen(false)}
          onSave={async (remito) => {
            setIsInternalOpen(false);
            await cargarDatos();
            if (remito?.id) setSelectedRemitoId(remito.id);
          }}
        />
      )}

      {facturaModalRemito && (
        <ModalFactura
          clientes={clientes}
          modo="factura"
          remitosSeleccionados={[facturaModalRemito]}
          clienteInicial={facturaModalRemito.destination_client_id}
          onClose={() => setFacturaModalRemito(null)}
          onSave={async () => {
            setFacturaModalRemito(null);
            await cargarDatos();
            if (selectedRemitoId) {
              cargarDetalleRemito(selectedRemitoId);
            }
          }}
        />
      )}

      {accionSeleccion && (
        <ModalFactura
          clientes={clientes}
          modo={accionSeleccion.modo}
          remitosSeleccionados={accionSeleccion.remitos}
          clienteInicial={
            accionSeleccion.remitos[0]?.destination_client_id ?? null
          }
          onClose={() => setAccionSeleccion(null)}
          onSave={async () => {
            setAccionSeleccion(null);
            setSeleccionRemitos([]);
            await cargarDatos();
            if (selectedRemitoId) {
              cargarDetalleRemito(selectedRemitoId);
            }
          }}
        />
      )}

      {prefacturaConvertir && (
        <ModalFactura
          modo="convertir"
          clientes={clientes}
          prefacturaInicial={prefacturaConvertir}
          onClose={() => setPrefacturaConvertir(null)}
          onSave={async () => {
            setPrefacturaConvertir(null);
            await cargarDatos();
            if (selectedRemitoId) {
              cargarDetalleRemito(selectedRemitoId);
            }
          }}
        />
      )}

      {subirFotoRemito && (
        <UploadRemitoPhoto
          remito={subirFotoRemito}
          onClose={() => setSubirFotoRemito(null)}
          onSuccess={() => {
            setSubirFotoRemito(null);
            cargarDatos();
            if (selectedRemitoId) {
              cargarDetalleRemito(selectedRemitoId);
            }
          }}
        />
      )}
    </div>
  );
};

export default Remitos;
