import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  CalendarDays,
  Download,
  FileBarChart2,
  FileSpreadsheet,
  Printer,
  RotateCcw,
  Users,
  UserRoundCog,
} from 'lucide-react';
import { utils, writeFile } from 'xlsx';
import { allCliente } from '../api/clientes.js';
import { generarInformeCrm } from '../api/informeCrm.js';
import { allIngenieros } from '../api/users.js';
import '../css/informeCrm.css';

const SERVICIOS = [
  { value: 'jornada', label: 'Jornadas' },
  { value: 'muestra_agua', label: 'Muestras de agua' },
  { value: 'calibracion', label: 'Calibraciones' },
];

const TIPOS_CLIENTE = [
  { value: 'a', label: 'Tipo A' },
  { value: 'b', label: 'Tipo B' },
  { value: 'c', label: 'Tipo C' },
];

const ESTADOS = [
  { value: 'pendiente', label: 'Pendiente' },
  { value: 'en proceso', label: 'En proceso' },
  { value: 'cerrado', label: 'Cerrado' },
];

const NOMBRE_SERVICIO = Object.fromEntries(
  SERVICIOS.map(({ value, label }) => [value, label]),
);

const NOMBRE_ESTADO = Object.fromEntries(
  ESTADOS.map(({ value, label }) => [value.toUpperCase(), label]),
);

const NOMBRE_TIPO_CLIENTE = Object.fromEntries(
  TIPOS_CLIENTE.map(({ value, label }) => [value, label]),
);

const CLASE_ESTADO = {
  PENDIENTE: 'informe-crm__status--pending',
  'EN PROCESO': 'informe-crm__status--in-progress',
  CERRADO: 'informe-crm__status--closed',
  VENCIDO: 'informe-crm__status--in-progress',
};

const mostrarEstado = (estado) => {
  if (!estado) return 'Sin estado';
  const codigo = String(estado).trim().toUpperCase();
  return NOMBRE_ESTADO[codigo] ?? codigo;
};

const mostrarTipoCliente = (tipo) => {
  if (!tipo) return 'Sin tipo';
  const codigo = String(tipo).trim().toLowerCase();
  return NOMBRE_TIPO_CLIENTE[codigo] ?? String(tipo);
};

const leerLista = (response) =>
  Array.isArray(response?.data) ? response.data : [];

const InformeCrm = () => {
  const [fechaInicio, setFechaInicio] = useState('');
  const [fechaFin, setFechaFin] = useState('');
  const [clienteId, setClienteId] = useState('');
  const [ingenieroId, setIngenieroId] = useState('');
  const [servicios, setServicios] = useState(SERVICIOS.map(({ value }) => value));
  const [tiposCliente, setTiposCliente] = useState([]);
  const [estados, setEstados] = useState([]);
  const [clientes, setClientes] = useState([]);
  const [ingenieros, setIngenieros] = useState([]);
  const [busquedaCliente, setBusquedaCliente] = useState('');
  const [busquedaIngeniero, setBusquedaIngeniero] = useState('');
  const [informe, setInforme] = useState(null);
  const [cargandoOpciones, setCargandoOpciones] = useState(true);
  const [generando, setGenerando] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let activo = true;

    const cargarOpciones = async () => {
      setCargandoOpciones(true);
      try {
        const [clientesResponse, ingenierosResponse] = await Promise.all([
          allCliente(),
          allIngenieros(),
        ]);
        if (!activo) return;
        setClientes(leerLista(clientesResponse));
        setIngenieros(leerLista(ingenierosResponse));
      } catch (loadError) {
        console.error('Error al cargar filtros del informe CRM:', loadError);
        if (activo) {
          setError(
            loadError.response?.data?.error ??
              'No se pudieron cargar los clientes y los ingenieros.',
          );
        }
      } finally {
        if (activo) setCargandoOpciones(false);
      }
    };

    cargarOpciones();
    return () => {
      activo = false;
    };
  }, []);

  const rangoValido =
    Boolean(fechaInicio && fechaFin) && fechaInicio <= fechaFin;
  const filtroServiciosValido = servicios.length > 0;
  const permitirGenerar =
    rangoValido && filtroServiciosValido && !generando && !cargandoOpciones;

  const resumenServicios = useMemo(
    () =>
      SERVICIOS.filter(({ value }) =>
        Object.hasOwn(informe?.indicadores?.porServicio ?? {}, value),
      ),
    [informe],
  );

  const clientesFiltrados = useMemo(() => {
    const busqueda = busquedaCliente.trim().toLocaleLowerCase('es-AR');
    return busqueda ? clientes.filter((cliente) =>
      (cliente.razon_social || `Cliente ${cliente.id}`).toLocaleLowerCase('es-AR').includes(busqueda),
    ) : clientes;
  }, [busquedaCliente, clientes]);

  const ingenierosFiltrados = useMemo(() => {
    const busqueda = busquedaIngeniero.trim().toLocaleLowerCase('es-AR');
    return busqueda ? ingenieros.filter((ingeniero) =>
      (ingeniero.nombre || `Ingeniero ${ingeniero.id}`).toLocaleLowerCase('es-AR').includes(busqueda),
    ) : ingenieros;
  }, [busquedaIngeniero, ingenieros]);

  const aplicarRangoRapido = (tipo) => {
    const hoy = new Date();
    const hasta = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
    let desde = new Date(hasta);
    if (tipo === '7dias') desde.setDate(desde.getDate() - 6);
    if (tipo === 'mes') desde = new Date(hasta.getFullYear(), hasta.getMonth(), 1);
    if (tipo === 'trimestre') desde = new Date(hasta.getFullYear(), Math.floor(hasta.getMonth() / 3) * 3, 1);
    const aIso = (fecha) => `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}-${String(fecha.getDate()).padStart(2, '0')}`;
    setFechaInicio(aIso(desde));
    setFechaFin(aIso(hasta));
    setInforme(null);
  };

  const limpiarFiltros = () => {
    setFechaInicio('');
    setFechaFin('');
    setClienteId('');
    setIngenieroId('');
    setServicios(SERVICIOS.map(({ value }) => value));
    setTiposCliente([]);
    setEstados([]);
    setInforme(null);
    setError('');
  };

  const alternarValor = (value, setValores) => {
    setValores((actuales) =>
      actuales.includes(value)
        ? actuales.filter((actual) => actual !== value)
        : [...actuales, value],
    );
    setInforme(null);
  };

  const handleGenerar = async (event) => {
    event.preventDefault();
    if (!rangoValido || !filtroServiciosValido) {
      setError(
        !rangoValido
          ? 'Seleccioná un rango de fechas válido.'
          : 'Seleccioná al menos un servicio.',
      );
      return;
    }

    const filtros = {
      fechaInicio,
      fechaFin,
      servicios,
      ...(clienteId ? { clienteId: Number(clienteId) } : {}),
      ...(ingenieroId ? { ingenieroId: Number(ingenieroId) } : {}),
      ...(tiposCliente.length ? { tiposCliente } : {}),
      ...(estados.length ? { estados } : {}),
    };

    setGenerando(true);
    setError('');
    try {
      setInforme(await generarInformeCrm(filtros));
    } catch (requestError) {
      console.error('Error al generar la previsualización CRM:', requestError);
      setInforme(null);
      setError(
        requestError.response?.data?.error ??
          'No se pudo generar el informe. Intentá nuevamente.',
      );
    } finally {
      setGenerando(false);
    }
  };

  const exportarExcel = () => {
    if (!informe) return;

    const libro = utils.book_new();
    const filtros = [
      { Filtro: 'Período', Valor: `${fechaInicio} al ${fechaFin}` },
      {
        Filtro: 'Cliente',
        Valor: informe.filtros.cliente || 'Todos',
      },
      {
        Filtro: 'Ingeniero',
        Valor: informe.filtros.ingeniero || 'Todos',
      },
      {
        Filtro: 'Servicios',
        Valor: informe.filtros.servicios
          .map((servicio) => NOMBRE_SERVICIO[servicio])
          .join(', '),
      },
      {
        Filtro: 'Tipos de cliente',
        Valor: informe.filtros.tiposCliente?.join(', ') || 'Todos',
      },
      {
        Filtro: 'Estados',
        Valor: informe.filtros.estados?.map((estado) => mostrarEstado(estado)).join(', ') || 'Todos',
      },
    ];
    const indicadores = [
      {
        Indicador: 'Clientes con actividad',
        Total: informe.indicadores.clientesActivos,
      },
      {
        Indicador: 'Ingenieros con actividad',
        Total: informe.indicadores.ingenierosActivos,
      },
      {
        Indicador: 'Total de actividades',
        Total: informe.indicadores.totalActividades,
      },
      ...resumenServicios.map(({ value, label }) => ({
        Indicador: label,
        Total: informe.indicadores.porServicio[value],
      })),
    ];
    const hojaResumen = utils.aoa_to_sheet([
      ['Informe configurable del CRM'],
      ['Filtros'],
      ['Filtro', 'Valor'],
      ...filtros.map(({ Filtro, Valor }) => [Filtro, Valor]),
      [],
      ['Indicadores'],
      ['Indicador', 'Total'],
      ...indicadores.map(({ Indicador, Total }) => [Indicador, Total]),
    ]);
    const hojaDetalle = utils.json_to_sheet(
      informe.detalle.map((fila) => ({
        Cliente: fila.cliente,
        'Tipo de cliente': mostrarTipoCliente(fila.tipoCliente),
        Ingeniero: fila.ingeniero,
        Servicio: NOMBRE_SERVICIO[fila.servicio] ?? fila.servicio,
        Estado: mostrarEstado(fila.estado),
        Fecha: fila.fecha,
        'ID de actividad': fila.id,
      })),
      {
        header: [
          'Cliente',
          'Tipo de cliente',
          'Ingeniero',
          'Servicio',
          'Estado',
          'Fecha',
          'ID de actividad',
        ],
      },
    );

    utils.book_append_sheet(libro, hojaResumen, 'Resumen');
    utils.book_append_sheet(libro, hojaDetalle, 'Actividades');
    writeFile(libro, `informe-crm-${fechaInicio}-${fechaFin}.xlsx`);
  };

  return (
    <main className="informe-crm">
      <header className="informe-crm__header">
        <div className="informe-crm__heading">
          <span className="informe-crm__eyebrow">GESTIÓN · CRM</span>
          <h1>
            <FileBarChart2 aria-hidden="true" />
            Informe de actividad
          </h1>
          <p>Filtrá, revisá y exportá la actividad del equipo y sus clientes.</p>
        </div>
        {informe && (
          <div className="informe-crm__header-actions">
            <button
              type="button"
              className="informe-crm__button informe-crm__button--quiet"
              onClick={() => window.print()}
            >
              <Printer size={17} />
              Guardar como PDF
            </button>
            <button
              type="button"
              className="informe-crm__button informe-crm__button--primary"
              onClick={exportarExcel}
            >
              <FileSpreadsheet size={17} />
              Exportar Excel
            </button>
          </div>
        )}
      </header>

      <form className="informe-crm__filters" onSubmit={handleGenerar}>
        <div className="informe-crm__section-heading">
          <div>
            <span className="informe-crm__section-kicker">01 / CRITERIOS</span>
            <h2>Defini tu consulta</h2>
          </div>
          <button
            type="button"
            className="informe-crm__text-button"
            onClick={limpiarFiltros}
          >
            <RotateCcw size={15} />
            Restablecer
          </button>
        </div>

        <div className="informe-crm__filter-row informe-crm__filter-row--dates">
          <section className="informe-crm__filter-group informe-crm__filter-group--required" aria-label="Rango de fechas obligatorio">
            <h3>Período <b>*</b></h3>
            <div className="informe-crm__date-fields">
              <label className="informe-crm__field">
                <span><CalendarDays size={15} /> Desde <b>*</b></span>
                <input type="date" lang="es-AR" required max={fechaFin || undefined} value={fechaInicio} onChange={(event) => { setFechaInicio(event.target.value); setInforme(null); }} />
              </label>
              <label className="informe-crm__field">
                <span><CalendarDays size={15} /> Hasta <b>*</b></span>
                <input type="date" lang="es-AR" required min={fechaInicio || undefined} value={fechaFin} onChange={(event) => { setFechaFin(event.target.value); setInforme(null); }} />
              </label>
            </div>
          </section>
          <section className="informe-crm__filter-group informe-crm__quick-ranges" aria-label="Rangos rápidos">
            <h3>Accesos rápidos</h3>
            <div className="informe-crm__quick-range-list">
              <button type="button" onClick={() => aplicarRangoRapido('7dias')}>Últimos 7 días</button>
              <button type="button" onClick={() => aplicarRangoRapido('mes')}>Este mes</button>
              <button type="button" onClick={() => aplicarRangoRapido('trimestre')}>Este trimestre</button>
            </div>
          </section>
        </div>

        <div className="informe-crm__filter-row informe-crm__filter-row--entities">
          <div className="informe-crm__field">
            <label htmlFor="informe-crm-cliente"><Users size={15} /> Cliente</label>
            {clientes.length > 8 && <input className="informe-crm__search" type="search" placeholder="Buscar cliente…" value={busquedaCliente} onChange={(event) => setBusquedaCliente(event.target.value)} />}
            <select id="informe-crm-cliente" value={clienteId} disabled={cargandoOpciones} onChange={(event) => { setClienteId(event.target.value); setInforme(null); }}>
              <option value="">Todos los clientes</option>
              {clientesFiltrados.map((cliente) => <option key={cliente.id} value={cliente.id}>{cliente.razon_social || `Cliente ${cliente.id}`}</option>)}
            </select>
          </div>
          <div className="informe-crm__field">
            <label htmlFor="informe-crm-ingeniero"><UserRoundCog size={15} /> Ingeniero</label>
            {ingenieros.length > 8 && <input className="informe-crm__search" type="search" placeholder="Buscar ingeniero…" value={busquedaIngeniero} onChange={(event) => setBusquedaIngeniero(event.target.value)} />}
            <select id="informe-crm-ingeniero" value={ingenieroId} disabled={cargandoOpciones} onChange={(event) => { setIngenieroId(event.target.value); setInforme(null); }}>
              <option value="">Todos los ingenieros</option>
              {ingenierosFiltrados.map((ingeniero) => <option key={ingeniero.id} value={ingeniero.id}>{ingeniero.nombre || `Ingeniero ${ingeniero.id}`}</option>)}
            </select>
          </div>
        </div>

        <div className="informe-crm__filter-row informe-crm__filter-row--choices">
          <fieldset className="informe-crm__choices">
            <legend>Servicios incluidos <small>Elegí al menos uno</small></legend>
            <div className="informe-crm__choice-list">
              {SERVICIOS.map(({ value, label }) => <label className="informe-crm__choice" key={value}><input type="checkbox" checked={servicios.includes(value)} onChange={() => alternarValor(value, setServicios)} /><span>{label}</span></label>)}
            </div>
          </fieldset>
          <fieldset className="informe-crm__choices">
            <legend>Tipos de cliente <small>Sin selección incluye todos</small></legend>
            <div className="informe-crm__choice-list">
              {TIPOS_CLIENTE.map(({ value, label }) => <label className="informe-crm__choice" key={value}><input type="checkbox" checked={tiposCliente.includes(value)} onChange={() => alternarValor(value, setTiposCliente)} /><span>{label}</span></label>)}
            </div>
          </fieldset>
        </div>

        <div className="informe-crm__filter-row informe-crm__filter-row--final">
          <fieldset className="informe-crm__choices">
            <legend>Estados <small>Sin selección incluye todos</small></legend>
            <div className="informe-crm__choice-list">
              {ESTADOS.map(({ value, label }) => <label className="informe-crm__choice" key={value}><input type="checkbox" checked={estados.includes(value)} onChange={() => alternarValor(value, setEstados)} /><span>{label}</span></label>)}
            </div>
          </fieldset>
          <div className="informe-crm__filter-actions">
            <span>* El rango de fechas es obligatorio.</span>
            <button type="submit" className="informe-crm__button informe-crm__button--primary" disabled={!permitirGenerar}>
              {generando ? <><span className="informe-crm__spinner" aria-hidden="true" /> Consultando…</> : <><Activity size={17} /> Consultar</>}
            </button>
          </div>
        </div>
        {!filtroServiciosValido && (
          <div className="informe-crm__validation" role="status">
            Seleccioná al menos un servicio para generar el informe.
          </div>
        )}
        {error && (
          <div className="informe-crm__error" role="alert">
            {error}
          </div>
        )}
      </form>

      {informe ? (
        <section className="informe-crm__preview" aria-live="polite">
          <div className="informe-crm__section-heading informe-crm__preview-heading">
            <div>
              <span className="informe-crm__section-kicker">02 / VISTA PREVIA</span>
              <h2>Resultado del informe</h2>
              <p>
                {informe.filtros.fechaInicio} — {informe.filtros.fechaFin}
                {informe.filtros.cliente
                  ? ` · ${informe.filtros.cliente}`
                  : ' · Todos los clientes'}
              </p>
            </div>
            <span className="informe-crm__result-count">
              {informe.indicadores.totalActividades} actividades
            </span>
          </div>

          <div className="informe-crm__printable">
            <div className="informe-crm__print-title">
              <span>DON ASDRÚBAL · CRM</span>
              <h2>Informe de actividad</h2>
              <p>
                Período: {informe.filtros.fechaInicio} al{' '}
                {informe.filtros.fechaFin}
              </p>
            </div>

            <div className="informe-crm__summary-grid">
              <article className="informe-crm__metric">
                <span>Clientes activos</span>
                <strong>{informe.indicadores.clientesActivos}</strong>
              </article>
              <article className="informe-crm__metric">
                <span>Ingenieros activos</span>
                <strong>{informe.indicadores.ingenierosActivos}</strong>
              </article>
              <article className="informe-crm__metric informe-crm__metric--total">
                <span>Actividades registradas</span>
                <strong>{informe.indicadores.totalActividades}</strong>
              </article>
              {resumenServicios.map(({ value, label }) => (
                <article className="informe-crm__metric" key={value}>
                  <span>{label}</span>
                  <strong>{informe.indicadores.porServicio[value]}</strong>
                </article>
              ))}
            </div>

            <div className="informe-crm__table-block">
              <div className="informe-crm__table-heading">
                <div>
                  <span className="informe-crm__section-kicker">
                    DETALLE OPERATIVO
                  </span>
                  <h3>Actividad por cliente</h3>
                </div>
                <span>{informe.detalle.length} registros</span>
              </div>
              <div className="informe-crm__table-wrap">
                <table className="informe-crm__table">
                  <thead>
                    <tr>
                      <th>Cliente</th>
                      <th>Tipo de cliente</th>
                      <th>Ingeniero</th>
                      <th>Servicio</th>
                      <th>Estado</th>
                      <th>Fecha</th>
                      <th>ID</th>
                    </tr>
                  </thead>
                  <tbody>
                    {informe.detalle.map((fila, index) => (
                      <tr key={`${fila.servicio}-${fila.id}-${index}`}>
                        <td>{fila.cliente}</td>
                        <td>{mostrarTipoCliente(fila.tipoCliente)}</td>
                        <td>{fila.ingeniero}</td>
                        <td>
                          <span className="informe-crm__service">
                            {NOMBRE_SERVICIO[fila.servicio] ?? fila.servicio}
                          </span>
                        </td>
                        <td>
                          <span
                            className={`informe-crm__status ${CLASE_ESTADO[String(fila.estado ?? '').trim().toUpperCase()] ?? ''}`}
                          >
                            {mostrarEstado(fila.estado)}
                          </span>
                        </td>
                        <td>{fila.fecha}</td>
                        <td className="informe-crm__id">{fila.id}</td>
                      </tr>
                    ))}
                    {informe.sinResultados && (
                      <tr>
                        <td colSpan="7" className="informe-crm__empty">
                          No se encontraron actividades para los filtros
                          seleccionados.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </section>
      ) : (
        !error && (
          <div className="informe-crm__empty-state">
            <span className="informe-crm__empty-icon">
              <Download size={22} />
            </span>
            <strong>Tu informe aparecerá aquí</strong>
            <p>Elegí un período y generá una vista previa antes de exportar.</p>
          </div>
        )
      )}
    </main>
  );
};

export default InformeCrm;
