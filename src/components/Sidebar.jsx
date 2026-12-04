import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useState, useEffect } from 'react';
import { logout } from '../api/users';
import { useCliente } from '../context/UserContext';
import Spinner from './Spinner';
import { getNotificacionesRecibidas } from '../api/notificaciones';

const PENDING_NOTIFICATION_STATES = [
  'PENDIENTE',
  'ACTIVA',
  'ALERTADO',
  'EN PROCESO',
];

const toArray = (value) => {
  if (Array.isArray(value)) return value;
  if (Array.isArray(value?.data)) return value.data;
  if (Array.isArray(value?.payload)) return value.payload;
  if (Array.isArray(value?.rows)) return value.rows;
  return [];
};

const Sidebar = ({ isMobileOpen, closeSidebar }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [openConfig, setOpenConfig] = useState(null);
  const [showCliente, setShowCliente] = useState(false);
  const [msg, setMsg] = useState('');
  const [loading, setLoading] = useState(false);
  const [pendingNotifications, setPendingNotifications] = useState(0);
  const { selectedCliente } = useCliente();

  const user = JSON.parse(localStorage.getItem('user'));

  /* ===================== MENÚ CON ROLES ===================== */

  const basicSelectores = [
    { title: 'Clientes', path: '/clientes', icon: 'bi-person-fill' },
    {
      title: 'Prospectos',
      path: '/prospectos',
      icon: 'bi-person-plus-fill',
      roles: ['Administrador', 'Ingeniero'],
    },
    {
      title: 'Notificaciones',
      path: '/notificaciones',
      icon: 'bi-bell-fill',
    },
    {
      title: 'Stock',
      icon: 'bi-box-seam-fill',
      children: [
        { title: 'Productos', path: '/stock/productos', icon: 'bi-tag-fill' },
        {
          title: 'Presentaciones',
          path: '/stock/presentaciones',
          icon: 'bi-rulers',
        },
        { title: 'Marcas', path: '/stock/marcas', icon: 'bi-award-fill' },
        { title: 'Rubros', path: '/stock/rubros', icon: 'bi-bookmark-fill' },
        {
          title: 'Subrubros',
          path: '/stock/subrubros',
          icon: 'bi-bookmarks-fill',
        },
        { title: 'Depósitos', path: '/stock/depositos', icon: 'bi-building' },
        { title: 'Proveedores', path: '/stock/proveedores', icon: 'bi-truck' },
        { title: 'Saldos', path: '/stock/saldo', icon: 'bi-clipboard-data' },
        {
          title: 'Listas de Precios',
          path: '/stock/listas-precios',
          icon: 'bi-currency-dollar',
        },
      ],
    },
    {
      title: 'Operaciones',
      icon: 'bi-cart-fill',
      children: [
        { title: 'Compras', path: '/stock/compras', icon: 'bi-bag-plus-fill' },
        {
          title: 'Remitos',
          path: '/stock/remitos',
          icon: 'bi-file-earmark-text-fill',
        },
        {
          title: 'Facturación',
          path: '/stock/facturacion',
          icon: 'bi-receipt',
        },
      ],
    },
    {
      title: 'Herramientas',
      icon: 'bi-wrench',
      children: [
        {
          title: 'Calcular dosis',
          path: '/herramientas',
          icon: 'bi-calculator',
        },
        {
          title: 'Evaluador comodato',
          path: '/extra_tools/evaluador_comodato.html',
          icon: 'bi-clipboard-check',
          external: true,
        },
        {
          title: 'Cotizador',
          path: '/extra_tools/cotizador.html',
          icon: 'bi-currency-dollar',
          external: true,
        },
      ],
    },
    {
      title: 'Informes',
      icon: 'bi-file-earmark-text-fill',
      children: [
        {
          title: 'Informe Resumen',
          path: '/reportes/resumen',
          icon: 'bi-file-earmark-bar-graph-fill',
          roles: ['Administrador'], // 🔐 Solo admin
        },
        {
          title: 'Informe CRM',
          path: '/reportes/crm',
          icon: 'bi-file-earmark-spreadsheet-fill',
          roles: ['Administrador'], // 🔐 Solo admin
        },
        {
          title: 'Faltantes de Remitos',
          path: '/reportes/remitos-faltantes',
          icon: 'bi-file-earmark-richtext-fill',
          roles: ['Administrador', 'Ingeniero'],
        },
      ],
    },
    {
      title: 'Configuración',
      icon: 'bi-gear-fill',
      children: [
        {
          title: 'Usuarios',
          path: '/user',
          icon: 'bi-person-fill',
          roles: ['Administrador'], // 🔐 Solo admin
        },
        {
          title: 'Tipos Máquinas',
          path: '/maquinasTipos',
          icon: 'bi-layers-fill',
        },
        {
          title: 'Campañas',
          path: '/campañas',
          icon: 'bi bi-flower1',
          roles: ['Administrador'], // 🔐 Solo admin
        },
      ],
    },
  ];

  /* ===================== FUNCIÓN DE ACCESO ===================== */

  const hasAccess = (item) => {
    if (!item.roles) return true;
    return item.roles.includes(user?.rol);
  };

  useEffect(() => {
    let isMounted = true;

    const loadPendingNotifications = async () => {
      if (!user?.id) {
        setPendingNotifications(0);
        return;
      }

      try {
        const resp = await getNotificacionesRecibidas(user.id);
        const pendingCount = toArray(resp).filter((item) =>
          PENDING_NOTIFICATION_STATES.includes(item.estado),
        ).length;

        if (isMounted) {
          setPendingNotifications(pendingCount);
        }
      } catch (error) {
        console.error('Error al cargar pendientes de notificaciones', error);
      }
    };

    loadPendingNotifications();
    window.addEventListener('notificaciones:updated', loadPendingNotifications);

    return () => {
      isMounted = false;
      window.removeEventListener(
        'notificaciones:updated',
        loadPendingNotifications,
      );
    };
  }, [user?.id]);

  const handleLogoutClick = () => {
    setShowLogoutModal(true);
  };

  const handleConfirmLogout = async () => {
    setIsLoggingOut(true);
    setShowLogoutModal(false);

    try {
      setLoading(true);
      await logout();
      setMsg('Cerrando Sesión');
      await new Promise((r) => setTimeout(r, 3000));
    } catch (error) {
      console.error('Error al cerrar sesión:', error);
    } finally {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      localStorage.removeItem('Cliente');
      setLoading(false);
      setMsg('');
      navigate('/login');
    }
  };

  const handleCancelLogout = () => {
    setShowLogoutModal(false);
  };

  return (
    <>
      <aside className={`sidebar ${isMobileOpen ? 'sidebar-mobile-open' : ''}`}>
        {/* Header */}

        <div className="abc">
          <div className="sidebar-header">
            <Link to="/" className="sidebar-link" onClick={closeSidebar}>
              <span className="material-symbols-outlined sidebar-logo">
                Don Asdrúbal
              </span>
            </Link>
            <h2>AgroServicios</h2>
          </div>

          {/* Cliente */}
          {selectedCliente && (
            <div
              className={`sidebar-cliente ${!showCliente ? 'collapsed' : ''}`}
            >
              <p
                className="btn-sidebar"
                onClick={() => setShowCliente(!showCliente)}
              >
                {showCliente ? (
                  <i className="bi bi-chevron-double-up"></i>
                ) : (
                  <i className="bi bi-chevron-double-down"></i>
                )}
              </p>

              {/*   <div
                className={`sidebar-avatar-cliente ${
                  !showCliente ? 'collapsed' : ''
                }`}
                style={{
                  backgroundImage:
                    'url("https://lh3.googleusercontent.com/aida-public/AB6AXuDvJRZmA9x_QrC6m3FzsZPI_7ZMm5m8qSwHOhkvJuuyLB-30FaOQYY-mD5kQD35W_c06GThpQNqwxsI3_dDzCUJJqonce3itp432LphqDtLM1ThWn02UkXDOQUSv27AwFspClWTQAf1l4xfUgRE05jy2V7Kg30MpGtd_prZwS2DUSJyNcVglxWifzdJDApieDTCtaDLYoqxpTHnmkUHIcODhMdAj63L1bQwswMq3MoVsntT9TmhngfgABweUXxY_EkIu9UUeEbayVM")',
                }}
              /> */}

              <div className="cliente-info">
                <p className="cliente">{selectedCliente.razon_social}</p>

                {showCliente && (
                  <>
                    <p className="telefono">{selectedCliente.telefono}</p>
                    <p className="domicilio">
                      {selectedCliente.direccion || ''}{' '}
                      {selectedCliente.ciudad || ''}
                    </p>
                    <p className="cuit">CUIT: {selectedCliente.cuil_cuit}</p>
                  </>
                )}
              </div>
            </div>
          )}

          {/* ================= MENÚ ================= */}
          <div className="sidebar-menu-container">
            <ul className="sidebar-menu">
              {basicSelectores.map((item, index) => {
                if (!hasAccess(item)) return null;

                if (item.children) {
                  const filteredChildren = item.children.filter(hasAccess);
                  if (!filteredChildren.length) return null;

                  const isOpen = openConfig === item.title;

                  return (
                    <li
                      key={index}
                      className={`sidebar-menu-group ${isOpen ? 'is-open' : ''}`}
                    >
                      <button
                        className={`sidebar-link sidebar-link-parent ${isOpen ? 'is-expanded' : ''}`}
                        onClick={() =>
                          setOpenConfig(isOpen ? null : item.title)
                        }
                      >
                        <i className={`bi ${item.icon} sidebar-icon`} />
                        {item.title}
                        <i
                          className={`bi bi-chevron-${
                            isOpen ? 'down' : 'right'
                          } sidebar-arrow`}
                        />
                      </button>

                      {isOpen && (
                        <ul className="sidebar-submenu">
                          {filteredChildren.map((child, i) => (
                            <li key={i}>
                              {child.external ? (
                                <a
                                  href={child.path}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="sidebar-link sidebar-sublink"
                                  onClick={closeSidebar}
                                >
                                  <i
                                    className={`bi ${child.icon} sidebar-icon`}
                                  />
                                  {child.title}
                                </a>
                              ) : (
                                <Link
                                  to={child.path}
                                  className={`sidebar-link sidebar-sublink ${
                                    location.pathname === child.path ||
                                    location.pathname.startsWith(
                                      `${child.path}/`,
                                    )
                                      ? 'is-active'
                                      : ''
                                  }`}
                                  onClick={closeSidebar}
                                >
                                  <i
                                    className={`bi ${child.icon} sidebar-icon`}
                                  />
                                  {child.title}
                                </Link>
                              )}
                            </li>
                          ))}
                        </ul>
                      )}
                    </li>
                  );
                }

                return (
                  <li key={index}>
                    <Link
                      to={item.path}
                      className="sidebar-link"
                      onClick={closeSidebar}
                    >
                      <i className={`bi ${item.icon} sidebar-icon`} />
                      <span className="sidebar-link-label">{item.title}</span>
                      {item.title === 'Notificaciones' &&
                        pendingNotifications > 0 && (
                          <span
                            className="sidebar-notification-badge"
                            title={`${pendingNotifications} notificaciones pendientes`}
                          >
                            {pendingNotifications > 99
                              ? '99+'
                              : pendingNotifications}
                          </span>
                        )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>

          <div className="sidebar-user">
            <div className="sidebar-avatar" />
            <div className="d-flex flex-column">
              <span className="sidebar-username">{user?.email}</span>
              <span className="sidebar-role">{user?.rol}</span>
            </div>
          </div>

          <div className="sidebar-bottom">
            <ul className="sidebar-menu">
              <li>
                <button
                  className="sidebar-link sidebar-logout-link"
                  onClick={handleLogoutClick}
                  type="button"
                >
                  <i className="bi bi-box-arrow-right sidebar-icon" />
                  <span>Cerrar Sesión</span>
                </button>
              </li>
            </ul>
          </div>
          <div className="sidebar-version">V.1.0.2</div>
        </div>
      </aside>

      {showLogoutModal && (
        <div className="modal-overlay-logout" onClick={handleCancelLogout}>
          <div
            className="modal-card-logout"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-icon-logout">
              <svg width="48" height="48" viewBox="0 0 24 24" fill="none">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2.5"
                  d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"
                />
              </svg>
            </div>

            <h3 className="modal-title-logout">¿Cerrar sesión?</h3>
            <p className="modal-text-logout">
              Estás a punto de cerrar tu sesión
            </p>

            <div className="modal-buttons-logout">
              <button
                className="btn-logout-cancel"
                onClick={handleCancelLogout}
                disabled={isLoggingOut}
              >
                Cancelar
              </button>
              <button
                className="btn-logout-confirm"
                onClick={handleConfirmLogout}
                disabled={isLoggingOut}
              >
                {isLoggingOut ? 'Cerrando...' : 'Cerrar sesión'}
              </button>
            </div>
          </div>
        </div>
      )}

      <Spinner msg={msg} loading={loading} />
    </>
  );
};

export default Sidebar;
