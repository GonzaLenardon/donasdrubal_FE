import React, { useEffect, useRef, useState } from 'react';
import { Users } from 'lucide-react';
import {
  addCliente,
  allCliente,
  delCliente,
  upCliente,
} from '../api/clientes.js';
import Spinner from './Spinner.jsx';
import { useNavigate } from 'react-router-dom';
import { allIngenieros } from '../api/users.js';
import { allTipoClientes } from '../api/tipoClientes.js';
import { useCliente } from '../context/UserContext.jsx';
import { allListasPrecios } from '../api/listasPrecios.js';
import {
  addDescuentoCliente,
  allDescuentosCliente,
  delDescuentoCliente,
  upDescuentoCliente,
} from '../api/descuentosCliente.js';
import { allProducts } from '../api/productos.js';
import ModalEliminar from './ModalEliminar.jsx';
import ModalInformativo from './ModalInformativo.jsx';
import {
  allPaises,
  ciudadesPorProvincia,
  provinciasPorPais,
} from '../api/ubicaciones.js';
import { useIsMobile } from '../hooks/useIsMobile';
import '../css/page-header.css';

const Clientes = () => {
  const [clienteList, setClienteList] = useState([]);
  const [ingenieros, setIngenieros] = useState([]);
  const [tipoClientes, setTipoClientes] = useState([]);
  const [listasPrecios, setListasPrecios] = useState([]);
  const [paises, setPaises] = useState([]);
  const [provincias, setProvincias] = useState([]);
  const [ciudades, setCiudades] = useState([]);
  const [paisSeleccionado, setPaisSeleccionado] = useState('');
  const [provinciaSeleccionada, setProvinciaSeleccionada] = useState('');
  const [ciudadSeleccionada, setCiudadSeleccionada] = useState('');
  const [ubicacionesCargando, setUbicacionesCargando] = useState(false);
  const [errorUbicaciones, setErrorUbicaciones] = useState('');
  const ubicacionesRequest = useRef(0);
  const [ingenierosSeleccionados, setIngenierosSeleccionados] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [ingenieroPlrincipal, setIngenieroPlrincipal] = useState(null);
  const [errors, setErrors] = useState({});
  const [modal, setModal] = useState(false);
  const [modalValidacion, setModalValidacion] = useState(false);
  const [newCliente, SetNewCliente] = useState({});
  const [ubicacionInicial, setUbicacionInicial] = useState(null);
  const [loading, setLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [onlyView, setOnlyView] = useState(false);
  const [clienteAEliminar, setClienteAEliminar] = useState(null);
  const [showConfirmarDelete, setShowConfirmarDelete] = useState(false);
  const [showInformativo, setShowInformativo] = useState(false);
  /*  const [showNotas, setShowNotas] = useState(false); */
  const [msg, setMsg] = useState('');
  const [descuentos, setDescuentos] = useState([]);
  const [descuentoEditando, setDescuentoEditando] = useState(false);
  const [formDescuento, setFormDescuento] = useState({
    id: null,
    product_id: '',
    discount_type: 'PERCENTAGE',
    discount_value: '',
    valid_from: '',
    valid_to: '',
  });
  const [productosDescuento, setProductosDescuento] = useState([]);
  const [errorDescuento, setErrorDescuento] = useState('');
  const navigate = useNavigate();
  const { setSelectedCliente } = useCliente();
  const user = JSON.parse(localStorage.getItem('user'));
  const isAdmin = user?.rol === 'Administrador';

  const isMobile = useIsMobile();

  /* const user = JSON.parse(localStorage.getItem('user')); */

  useEffect(() => {
    const all = async () => {
      getAllCliente();
      getAllIngenieros();
      getAllTipoClientes();
      getPaises();
      getAllListasPrecios();
    };

    all();
    setSelectedCliente();
  }, [setSelectedCliente]);

  const getAllListasPrecios = async () => {
    try {
      const res = await allListasPrecios();
      setListasPrecios(res.data || []);
    } catch (error) {
      console.error('Error al cargar listas de precios:', error);
    }
  };

  // ---------------------------------------------------------------
  // Descuentos particulares de precios (cliente + producto)
  // ---------------------------------------------------------------
  const cargarDescuentos = async (clienteId) => {
    try {
      const res = await allDescuentosCliente(clienteId);
      setDescuentos(res.data?.descuentos || []);
    } catch (error) {
      console.error('Error al cargar descuentos del cliente:', error);
      setDescuentos([]);
    }
  };

  const cargarProductosDescuento = async () => {
    if (productosDescuento.length > 0) return;
    try {
      const res = await allProducts();
      setProductosDescuento(res.data || []);
    } catch (error) {
      console.error('Error al cargar productos:', error);
    }
  };

  const abrirEditorDescuento = (descuento = null) => {
    setErrorDescuento('');
    if (descuento) {
      setFormDescuento({
        id: descuento.id,
        product_id: String(descuento.product_id),
        discount_type: descuento.discount_type,
        discount_value: String(descuento.discount_value ?? ''),
        valid_from: descuento.valid_from || '',
        valid_to: descuento.valid_to || '',
      });
    } else {
      setFormDescuento({
        id: null,
        product_id: '',
        discount_type: 'PERCENTAGE',
        discount_value: '',
        valid_from: '',
        valid_to: '',
      });
    }
    setDescuentoEditando(true);
    cargarProductosDescuento();
  };

  const validarFormDescuento = () => {
    const productoId = Number(formDescuento.product_id);
    const valor = Number(formDescuento.discount_value);
    if (!Number.isSafeInteger(productoId) || productoId <= 0) {
      setErrorDescuento('Debe seleccionar el producto');
      return false;
    }
    if (!Number.isFinite(valor) || valor <= 0) {
      setErrorDescuento('El valor del descuento debe ser un número mayor a 0');
      return false;
    }
    if (formDescuento.discount_type === 'PERCENTAGE' && valor > 100) {
      setErrorDescuento('El descuento porcentual no puede superar el 100%');
      return false;
    }
    if (!formDescuento.valid_from) {
      setErrorDescuento('La fecha desde es obligatoria');
      return false;
    }
    if (
      formDescuento.valid_to &&
      formDescuento.valid_to < formDescuento.valid_from
    ) {
      setErrorDescuento('La fecha hasta no puede ser anterior a la fecha desde');
      return false;
    }
    return true;
  };

  const handleGuardarDescuento = async (e) => {
    e.preventDefault();
    if (!newCliente?.id || !validarFormDescuento()) return;
    try {
      setErrorDescuento('');
      if (formDescuento.id) {
        await upDescuentoCliente({
          id: formDescuento.id,
          discount_type: formDescuento.discount_type,
          discount_value: Number(formDescuento.discount_value),
          valid_from: formDescuento.valid_from,
          valid_to: formDescuento.valid_to || null,
        });
      } else {
        await addDescuentoCliente({
          cliente_id: newCliente.id,
          product_id: Number(formDescuento.product_id),
          discount_type: formDescuento.discount_type,
          discount_value: Number(formDescuento.discount_value),
          valid_from: formDescuento.valid_from,
          valid_to: formDescuento.valid_to || null,
        });
      }
      setDescuentoEditando(false);
      await cargarDescuentos(newCliente.id);
    } catch (error) {
      setErrorDescuento(
        error.response?.data?.message || 'No se pudo guardar el descuento.',
      );
    }
  };

  const handleDesactivarDescuento = async (descuento) => {
    try {
      setErrorDescuento('');
      await delDescuentoCliente(descuento.id);
      await cargarDescuentos(newCliente.id);
    } catch (error) {
      setErrorDescuento(
        error.response?.data?.message || 'No se pudo desactivar el descuento.',
      );
    }
  };

  const handleReactivarDescuento = async (descuento) => {
    try {
      setErrorDescuento('');
      await upDescuentoCliente({ id: descuento.id, is_active: true });
      await cargarDescuentos(newCliente.id);
    } catch (error) {
      setErrorDescuento(
        error.response?.data?.message || 'No se pudo reactivar el descuento.',
      );
    }
  };

  useEffect(() => {
    if (!modal || !ubicacionInicial || paises.length === 0) return;

    const requestId = ++ubicacionesRequest.current;
    const findByName = (items, name, property) =>
      items.find(
        (item) =>
          item[property]?.trim().toLocaleLowerCase() ===
          name?.trim().toLocaleLowerCase(),
      );

    const cargarUbicacionCliente = async () => {
      try {
        setUbicacionesCargando(true);
        setErrorUbicaciones('');
        const pais = findByName(paises, ubicacionInicial.pais, 'pais_nombre');
        if (!pais) {
          throw new Error(
            'No se encontró el país guardado para este cliente. Selecciona nuevamente su ubicación.',
          );
        }

        setPaisSeleccionado(String(pais.pais_id));
        const provinciasPais = await provinciasPorPais(pais.pais_id);
        if (requestId !== ubicacionesRequest.current) return;
        setProvincias(provinciasPais);

        const provincia = findByName(
          provinciasPais,
          ubicacionInicial.provincia,
          'nombre',
        );
        if (!provincia) return;

        setProvinciaSeleccionada(String(provincia.id));
        const ciudadesProvincia = await ciudadesPorProvincia(provincia.id);
        if (requestId !== ubicacionesRequest.current) return;
        setCiudades(ciudadesProvincia);

        const ciudad = findByName(
          ciudadesProvincia,
          ubicacionInicial.ciudad,
          'nombre',
        );
        if (ciudad) setCiudadSeleccionada(String(ciudad.id));
      } catch (error) {
        if (requestId === ubicacionesRequest.current) {
          console.error('Error al cargar la ubicación del cliente:', error);
          setErrorUbicaciones(
            error.response?.data?.message ??
              error.message ??
              'No se pudo cargar la ubicación del cliente.',
          );
        }
      } finally {
        if (requestId === ubicacionesRequest.current) {
          setUbicacionesCargando(false);
        }
      }
    };

    cargarUbicacionCliente();

    return () => {
      if (requestId === ubicacionesRequest.current) {
        ubicacionesRequest.current += 1;
      }
    };
  }, [modal, ubicacionInicial, paises]);

  const getPaises = async () => {
    try {
      setUbicacionesCargando(true);
      setErrorUbicaciones('');
      setPaises(await allPaises());
    } catch (error) {
      console.error('Error al obtener países:', error);
      setErrorUbicaciones(
        error.response?.data?.message ?? 'No se pudieron cargar los países.',
      );
    } finally {
      setUbicacionesCargando(false);
    }
  };

  const handlePaisChange = async (e) => {
    const paisId = e.target.value;
    const requestId = ++ubicacionesRequest.current;
    const pais = paises.find((item) => String(item.pais_id) === paisId);

    setPaisSeleccionado(paisId);
    setProvinciaSeleccionada('');
    setCiudadSeleccionada('');
    setProvincias([]);
    setCiudades([]);
    SetNewCliente((prev) => ({
      ...prev,
      pais: pais?.pais_nombre ?? '',
      provincia: '',
      ciudad: '',
    }));
    setErrors((prev) => ({ ...prev, pais: '', provincia: '', ciudad: '' }));
    setErrorUbicaciones('');
    if (!paisId) return;

    try {
      setUbicacionesCargando(true);
      const data = await provinciasPorPais(paisId);
      if (requestId === ubicacionesRequest.current) setProvincias(data);
    } catch (error) {
      if (requestId === ubicacionesRequest.current) {
        console.error('Error al obtener provincias:', error);
        setErrorUbicaciones(
          error.response?.data?.message ??
            'No se pudieron cargar las provincias.',
        );
      }
    } finally {
      if (requestId === ubicacionesRequest.current) {
        setUbicacionesCargando(false);
      }
    }
  };

  const handleProvinciaChange = async (e) => {
    const provinciaId = e.target.value;
    const requestId = ++ubicacionesRequest.current;
    const provincia = provincias.find(
      (item) => String(item.id) === provinciaId,
    );

    setProvinciaSeleccionada(provinciaId);
    setCiudadSeleccionada('');
    setCiudades([]);
    SetNewCliente((prev) => ({
      ...prev,
      provincia: provincia?.nombre ?? '',
      ciudad: '',
    }));
    setErrors((prev) => ({ ...prev, provincia: '', ciudad: '' }));
    setErrorUbicaciones('');
    if (!provinciaId) return;

    try {
      setUbicacionesCargando(true);
      const data = await ciudadesPorProvincia(provinciaId);
      if (requestId === ubicacionesRequest.current) setCiudades(data);
    } catch (error) {
      if (requestId === ubicacionesRequest.current) {
        console.error('Error al obtener ciudades:', error);
        setErrorUbicaciones(
          error.response?.data?.message ??
            'No se pudieron cargar las ciudades.',
        );
      }
    } finally {
      if (requestId === ubicacionesRequest.current) {
        setUbicacionesCargando(false);
      }
    }
  };

  const handleCiudadChange = (e) => {
    const ciudadId = e.target.value;
    const ciudad = ciudades.find((item) => String(item.id) === ciudadId);

    setCiudadSeleccionada(ciudadId);
    SetNewCliente((prev) => ({ ...prev, ciudad: ciudad?.nombre ?? '' }));
    setErrors((prev) => ({ ...prev, ciudad: '' }));
  };

  const getAllCliente = async () => {
    try {
      const resp = await allCliente();
      console.log('clientes', resp.data);
      setClienteList(resp.data);
    } catch (error) {
      console.error('Error al traer usuarios:', error.data);
    }
  };

  const getAllIngenieros = async () => {
    try {
      const resp = await allIngenieros();
      console.log('Ingeniero', resp.data);
      setIngenieros(resp.data);
    } catch (error) {
      console.error('Error al traer Ingenieros:', error.data);
    }
  };

  const getAllTipoClientes = async () => {
    try {
      const resp = await allTipoClientes();
      console.log('Ingeniero', resp.data);
      setTipoClientes(resp.data);
    } catch (error) {
      console.error('Error al traer Tipo Clientes:', error.data);
    }
  };

  const validateForm = () => {
    const newErrors = {};

    if (!newCliente.razon_social?.trim()) {
      newErrors.razon_social = 'La razón social es requerida';
    }

    if (!newCliente.direccion_fiscal?.trim()) {
      newErrors.direccion_fiscal = 'El domicilio fiscal es requerido';
    }

    if (!newCliente.cuil_cuit?.trim()) {
      newErrors.cuil_cuit = 'El CUIL/CUIT es requerido';
    } else if (!/^\d{2}-\d{8}-\d{1}$/.test(newCliente.cuil_cuit)) {
      newErrors.cuil_cuit = 'Formato inválido (XX-XXXXXXXX-X)';
    }

    if (!newCliente.iva_id) {
      newErrors.iva_id = 'Debe seleccionar una condición de IVA';
    }

    if (!newCliente.telefono?.trim()) {
      newErrors.telefono = 'El teléfono es requerido';
    }

    if (!newCliente.email?.trim()) {
      newErrors.email = 'El email es requerido';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newCliente.email)) {
      newErrors.email = 'Email inválido';
    }

    if (!ciudadSeleccionada) {
      newErrors.ciudad = 'La ciudad es requerida';
    }

    if (!provinciaSeleccionada) {
      newErrors.provincia = 'La provincia es requerida';
    }

    if (!paisSeleccionado) {
      newErrors.pais = 'El país es requerido';
    }

    if (!newCliente.estado) {
      newErrors.estado = 'Debe seleccionar un estado';
    }

    if (ingenierosSeleccionados.length === 0) {
      newErrors.ingenieros = 'Debe asignar al menos un ingeniero';
    }

    if (ingenierosSeleccionados.length > 1 && !ingenieroPlrincipal) {
      newErrors.ingeniero_principal = 'Debe seleccionar un ingeniero principal';
    }

    setErrors(newErrors);

    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async () => {
    if (!validateForm()) {
      setModalValidacion(true);
      return;
    }

    try {
      setIsSubmitting(true);
      setLoading(true);

      const dataToSend = {
        ...newCliente,
        ingenieros: ingenierosSeleccionados.map((userId) => ({
          user_id: parseInt(userId),
          es_principal:
            ingenierosSeleccionados.length === 1
              ? true
              : parseInt(userId) === parseInt(ingenieroPlrincipal),
        })),
      };

      delete dataToSend.ingeniero_id;

      console.log('📤 Datos a enviar:', dataToSend);

      let resp;
      if (newCliente?.id) {
        resp = await upCliente(dataToSend);
      } else {
        resp = await addCliente(dataToSend);
      }

      setMsg(resp.mensaje);
      getAllCliente();

      await new Promise((resolve) => setTimeout(resolve, 2000));
      modalClose();
    } catch (error) {
      setMsg(error.mensaje);
      setErrors({ submit: error.mensaje });
    } finally {
      setLoading(false);
      setIsSubmitting(false);
      setMsg('');
    }
  };

  const modalUpCliente = (cliente) => {
    console.log('cliente a editar', cliente);
    ubicacionesRequest.current += 1;
    SetNewCliente(cliente);
    setDescuentoEditando(false);
    setErrorDescuento('');
    if (cliente?.id) {
      cargarDescuentos(cliente.id);
    } else {
      setDescuentos([]);
    }
    setUbicacionInicial({
      pais: cliente.pais,
      provincia: cliente.provincia,
      ciudad: cliente.ciudad,
    });
    setPaisSeleccionado('');
    setProvinciaSeleccionada('');
    setCiudadSeleccionada('');
    setProvincias([]);
    setCiudades([]);
    setErrorUbicaciones('');

    if (cliente.ingenieros?.length > 0) {
      const ingenierosIds = cliente.ingenieros.map((ing) =>
        ing.user_id.toString(),
      );
      setIngenierosSeleccionados(ingenierosIds);

      const principal = cliente.ingenieros.find((ing) => ing.es_principal);
      if (principal) {
        setIngenieroPlrincipal(principal.user_id.toString());
      }
    } else {
      setIngenierosSeleccionados([]);
      setIngenieroPlrincipal(null);
    }

    setErrors({});
    setModal(true);
  };

  const handleCliente = (e) => {
    const { name, value } = e.target;
    console.log(name, value);
    SetNewCliente((prev) => ({ ...prev, [name]: value }));

    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: '' }));
    }
  };

  useEffect(() => {
    console.log('Nuevo Cliente', newCliente);
  }, [newCliente]);

  const handleIngenierosCheckbox = (ingenieroId) => {
    const idStr = ingenieroId.toString();

    if (ingenierosSeleccionados.includes(idStr)) {
      const nuevosSeleccionados = ingenierosSeleccionados.filter(
        (id) => id !== idStr,
      );
      setIngenierosSeleccionados(nuevosSeleccionados);

      if (ingenieroPlrincipal === idStr) {
        setIngenieroPlrincipal(
          nuevosSeleccionados.length === 1 ? nuevosSeleccionados[0] : null,
        );
      }
    } else {
      const nuevosSeleccionados = [...ingenierosSeleccionados, idStr];
      setIngenierosSeleccionados(nuevosSeleccionados);

      if (nuevosSeleccionados.length === 1) {
        setIngenieroPlrincipal(idStr);
      }
    }

    if (errors.ingenieros) {
      setErrors((prev) => ({ ...prev, ingenieros: '' }));
    }
  };

  const handleIngenioPrincipalRadio = (ingenieroId) => {
    setIngenieroPlrincipal(ingenieroId.toString());

    if (errors.ingeniero_principal) {
      setErrors((prev) => ({ ...prev, ingeniero_principal: '' }));
    }
  };

  const modalClose = () => {
    ubicacionesRequest.current += 1;
    setModal(false);
    SetNewCliente({});
    setUbicacionInicial(null);
    setPaisSeleccionado('');
    setProvinciaSeleccionada('');
    setCiudadSeleccionada('');
    setProvincias([]);
    setCiudades([]);
    setErrorUbicaciones('');
    setIngenierosSeleccionados([]);
    setIngenieroPlrincipal(null);
    setOnlyView(false);
    setErrors({});
    setDescuentos([]);
    setDescuentoEditando(false);
    setErrorDescuento('');
  };

  const handleVer = (cliente) => {
    console.log('Clientes', cliente);

    setSelectedCliente(cliente);
    navigate(`/clientes/${cliente.id}`);
  };

  const handleConfirmarBorrado = async () => {
    if (!clienteAEliminar?.id) return;

    try {
      setShowConfirmarDelete(false);
      setLoading(true);
      setMsg('Eliminando cliente ...');

      const resp = await delCliente(clienteAEliminar.id);

      setClienteAEliminar(null);
      setMsg(resp?.mensaje ?? 'Cliente eliminado correctamente');
      await getAllCliente();
      await new Promise((resolve) => setTimeout(resolve, 1500));
    } catch (error) {
      const status = error.response?.status;

      if (status === 409) {
        setShowInformativo(true);
        return;
      }

      if (status === 404) {
        alert('El cliente no existe');
        return;
      }

      alert(
        error.response?.data?.mensaje ??
          'Error inesperado al eliminar el cliente',
      );
    } finally {
      setLoading(false);
      setMsg('');
    }
  };

  const cantidadErrores = Object.keys(errors).length;

  const handleCuilCuit = (e) => {
    // Extraemos solo dígitos
    const soloDigitos = e.target.value.replace(/\D/g, '').slice(0, 11);

    // Formateamos progresivamente según longitud
    let formateado = soloDigitos;
    if (soloDigitos.length > 2 && soloDigitos.length <= 10) {
      formateado = `${soloDigitos.slice(0, 2)}-${soloDigitos.slice(2)}`;
    } else if (soloDigitos.length > 10) {
      formateado = `${soloDigitos.slice(0, 2)}-${soloDigitos.slice(2, 10)}-${soloDigitos.slice(10)}`;
    }

    SetNewCliente((prev) => ({ ...prev, cuil_cuit: formateado }));

    if (errors.cuil_cuit) {
      setErrors((prev) => ({ ...prev, cuil_cuit: '' }));
    }
  };

  const filteredClientes = clienteList.filter((cliente) => {
    const term = searchTerm.toLowerCase();

    return (
      cliente.razon_social?.toLowerCase().includes(term) ||
      cliente.cuil_cuit?.toLowerCase().includes(term) ||
      cliente.email?.toLowerCase().includes(term) ||
      cliente.telefono?.toLowerCase().includes(term) ||
      cliente.direccion_fiscal?.toLowerCase().includes(term) ||
      cliente.estado?.toLowerCase().includes(term) ||
      cliente.tipoCliente?.tipoClientes?.toLowerCase().includes(term)
    );
  });

  return (
    <>
      <div className="container_seccion">
        <div style={{ margin: '0 auto' }}>
          {/* HEADER */}
          <div className="header">
            <div>
              <h2 className="page-header__title">
                <Users size={22} className="page-header__icon" />
                Clientes
              </h2>
              <p className="page-header__subtitle">
                {clienteList.length} Clientes registrados
              </p>
            </div>

            <button
              className="btn-primary"
              onClick={() => {
                ubicacionesRequest.current += 1;
                SetNewCliente({});
                setUbicacionInicial(null);
                setPaisSeleccionado('');
                setProvinciaSeleccionada('');
                setCiudadSeleccionada('');
                setProvincias([]);
                setCiudades([]);
                setErrorUbicaciones('');
                setIngenierosSeleccionados([]);
                setIngenieroPlrincipal(null);
                setErrors({});
                setDescuentos([]);
                setDescuentoEditando(false);
                setErrorDescuento('');
                setModal(true);
              }}
            >
              <i className="bi bi-plus-lg"></i>

              {!isMobile && 'Nuevo Cliente'}
            </button>
          </div>

          {/* TABLA */}
          <div
            className="container-table rounded shadow-lg mb-2"
            style={{ background: '#1c4f1b36' }}
          >
            <div>
              <input
                type="text"
                className="form-control"
                placeholder="🔍 Buscar cliente..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
          </div>

          {/* TABLA */}
          <div className="container-table rounded shadow-lg">
            <table
              className="table mb-0"
              style={{
                background: 'rgba(206, 190, 110, 0.12)',
                position: 'sticky',
                top: 0,
                zIndex: 10,
              }}
            >
              <thead>
                <tr>
                  <th style={{ width: '20%' }}>
                    <i className="bi bi-person-badge me-1"></i>Nombre
                  </th>
                  <th style={{ width: '10%' }}>
                    <i className="bi bi-person-badge me-1"></i>Cuit
                  </th>

                  <th style={{ width: '15%' }}>
                    <i className="bi bi-envelope-at me-1"></i>Email
                  </th>

                  <th style={{ width: '10%' }}>
                    <i className="bi bi-telephone me-1"></i>Teléfono
                  </th>
                  <th>
                    <i className="bi bi-people me-1"></i>Ingenieros
                  </th>
                  <th style={{ width: '5%' }}>Tipo</th>
                  <th>Estado</th>
                  <th className="text-center">
                    <i className="bi bi-gear"></i> Acciones
                  </th>
                </tr>
              </thead>

              <tbody>
                {filteredClientes.map((cliente) => (
                  <tr
                    key={cliente.id}
                    onClick={(e) => {
                      e.stopPropagation();
                      modalUpCliente(cliente);
                      setOnlyView(true);
                    }}
                  >
                    <td className="td-truncate">
                      <span className="table-text">{cliente.razon_social}</span>
                    </td>

                    <td>
                      <span className="table-text">{cliente.cuil_cuit}</span>
                    </td>

                    {/* 
                    <td className="td-truncate">
                      <span className="table-text">
                        {cliente.direccion_fiscal}
                      </span>
                    </td>
 */}
                    <td className="td-truncate">
                      <span className="table-text">{cliente.email}</span>
                    </td>

                    <td>
                      <span className="table-text">{cliente.telefono}</span>
                    </td>

                    <td>
                      {cliente.ingenieros && cliente.ingenieros.length > 0 ? (
                        <div className="table-badges-container">
                          {cliente.ingenieros.map((ing) => (
                            <span
                              key={ing.user_id}
                              className={
                                ing.es_principal
                                  ? 'table-badge-principal'
                                  : 'table-badge-secondary'
                              }
                            >
                              {ing.es_principal && (
                                <i className="bi bi-star-fill"></i>
                              )}
                              {ing.nombre}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="table-text-muted">Sin asignar</span>
                      )}
                    </td>

                    <td className="text-center">
                      <span className="table-text">
                        {cliente.tipoCliente?.tipoClientes}
                      </span>
                    </td>

                    <td className="">
                      <span className="table-text">{cliente.estado}</span>
                    </td>

                    <td>
                      <div className="table-actions">
                        {/*  <button
                          className="table-btn table-btn-edit"
                          onClick={(e) => {
                            e.stopPropagation();
                            setShowNotas(cliente);
                          }}
                        >
                          {' '}
                          <i className="bi bi-sticky me-1"></i>
                        </button> */}

                        <button
                          className="table-btn table-btn-edit"
                          onClick={(e) => {
                            e.stopPropagation();
                            modalUpCliente(cliente);
                            setOnlyView(false);
                          }}
                        >
                          <i className="bi bi-pencil"></i>
                        </button>
                        <button
                          className="table-btn table-btn-view"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleVer(cliente);
                          }}
                        >
                          <i className="bi bi-eye"></i>
                        </button>
                        {isAdmin && (
                          <button
                            className="table-btn table-btn-delete"
                            onClick={(e) => {
                              e.stopPropagation();
                              setClienteAEliminar(cliente);
                              setShowConfirmarDelete(true);
                            }}
                          >
                            <i className="bi bi-trash3"></i>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* ============================================================ */}
      {/* MODAL PRINCIPAL - FORMULARIO */}
      {/* ============================================================ */}
      {modal && (
        <div className="modal-overlay">
          <div
            className="modal-container"
            onClick={(e) => e.stopPropagation()}
            style={{
              maxWidth: '1200px',
              width: '95%',
              maxHeight: '90vh',
              overflowY: 'auto',
            }}
          >
            {/* Header */}
            <div className="modal-header">
              <div className="d-flex align-items-center gap-3">
                <div className="modal-icon">
                  <i className="bi bi-person-circle"></i>
                </div>
                <div>
                  <h3 className="modal-title mb-1">
                    {newCliente?.id ? 'Editar Cliente' : 'Nuevo Cliente'}
                  </h3>
                  <p className="modal-subtitle mb-0">
                    {newCliente?.id
                      ? 'Modifica la información del cliente'
                      : 'Completa los datos del nuevo cliente'}
                  </p>
                </div>
              </div>
              <button className="modal-close-btn" onClick={modalClose}>
                <i className="bi bi-x-lg"></i>
              </button>
            </div>

            {/* Body */}
            <div className="modal-body" style={{ maxHeight: '70vh' }}>
              {errors.submit && (
                <div className="alert alert-danger d-flex align-items-center gap-2 mb-3">
                  <i className="bi bi-exclamation-triangle-fill"></i>
                  {errors.submit}
                </div>
              )}

              {/* Fila 1: Razón Social, Domicilio Fiscal, Dirección */}
              <div className="row g-3">
                <div className="col-md-4">
                  <div className="form-group">
                    <label htmlFor="razon_social" className="form-label">
                      <i className="bi bi-building me-2"></i>Razón Social *
                    </label>
                    <input
                      type="text"
                      id="razon_social"
                      name="razon_social"
                      className={`form-control ${errors.razon_social ? 'is-invalid' : ''}`}
                      placeholder="Ingrese razón social"
                      value={newCliente?.razon_social || ''}
                      onChange={handleCliente}
                      disabled={isSubmitting}
                    />
                    {errors.razon_social && (
                      <div className="invalid-feedback">
                        <i className="bi bi-exclamation-circle me-1"></i>
                        {errors.razon_social}
                      </div>
                    )}
                  </div>
                </div>

                <div className="col-md-4">
                  <div className="form-group">
                    <label htmlFor="direccion_fiscal" className="form-label">
                      <i className="bi bi-geo-alt-fill me-2"></i>Domicilio
                      Fiscal *
                    </label>
                    <input
                      type="text"
                      id="direccion_fiscal"
                      name="direccion_fiscal"
                      className={`form-control ${errors.direccion_fiscal ? 'is-invalid' : ''}`}
                      placeholder="Calle, número, código postal"
                      value={newCliente?.direccion_fiscal || ''}
                      onChange={handleCliente}
                      disabled={isSubmitting}
                    />
                    {errors.direccion_fiscal && (
                      <div className="invalid-feedback">
                        <i className="bi bi-exclamation-circle me-1"></i>
                        {errors.direccion_fiscal}
                      </div>
                    )}
                  </div>
                </div>

                <div className="col-md-4">
                  <div className="form-group">
                    <label htmlFor="direccion" className="form-label">
                      <i className="bi bi-signpost me-2"></i>Dirección
                    </label>
                    <input
                      type="text"
                      id="direccion"
                      name="direccion"
                      className="form-control"
                      placeholder="Dirección adicional"
                      value={newCliente?.direccion || ''}
                      onChange={handleCliente}
                      disabled={isSubmitting}
                    />
                  </div>
                </div>
              </div>

              {/* Fila 2: País, Provincia, Ciudad */}
              <div className="row g-3">
                <div className="col-md-4">
                  <div className="form-group">
                    <label htmlFor="pais" className="form-label">
                      <i className="bi bi-globe me-2"></i>País *
                    </label>
                    <select
                      id="pais"
                      name="pais"
                      className={`form-select ${errors.pais ? 'is-invalid' : ''}`}
                      value={paisSeleccionado}
                      onChange={handlePaisChange}
                      disabled={isSubmitting || ubicacionesCargando}
                    >
                      <option value="">
                        {ubicacionesCargando && paises.length === 0
                          ? 'Cargando países...'
                          : paises.length === 0
                            ? 'No hay países disponibles'
                            : 'Selecciona un país'}
                      </option>
                      {paises.map((pais) => (
                        <option key={pais.pais_id} value={pais.pais_id}>
                          {pais.pais_nombre}
                        </option>
                      ))}
                    </select>
                    {errors.pais && (
                      <div className="invalid-feedback">
                        <i className="bi bi-exclamation-circle me-1"></i>
                        {errors.pais}
                      </div>
                    )}
                  </div>
                </div>

                <div className="col-md-4">
                  <div className="form-group">
                    <label htmlFor="provincia" className="form-label">
                      <i className="bi bi-map me-2"></i>Provincia *
                    </label>
                    <select
                      id="provincia"
                      name="provincia"
                      className={`form-select ${errors.provincia ? 'is-invalid' : ''}`}
                      value={provinciaSeleccionada}
                      onChange={handleProvinciaChange}
                      disabled={
                        isSubmitting || ubicacionesCargando || !paisSeleccionado
                      }
                    >
                      <option value="">
                        {paisSeleccionado
                          ? 'Selecciona una provincia'
                          : 'Primero selecciona un país'}
                      </option>
                      {provincias.map((provincia) => (
                        <option key={provincia.id} value={provincia.id}>
                          {provincia.nombre}
                        </option>
                      ))}
                    </select>
                    {errors.provincia && (
                      <div className="invalid-feedback">
                        <i className="bi bi-exclamation-circle me-1"></i>
                        {errors.provincia}
                      </div>
                    )}
                  </div>
                </div>

                <div className="col-md-4">
                  <div className="form-group">
                    <label htmlFor="ciudad" className="form-label">
                      <i className="bi bi-building-fill-add me-2"></i>Ciudad *
                    </label>
                    <select
                      id="ciudad"
                      name="ciudad"
                      className={`form-select ${errors.ciudad ? 'is-invalid' : ''}`}
                      value={ciudadSeleccionada}
                      onChange={handleCiudadChange}
                      disabled={
                        isSubmitting ||
                        ubicacionesCargando ||
                        !provinciaSeleccionada
                      }
                    >
                      <option value="">
                        {provinciaSeleccionada
                          ? 'Selecciona una ciudad'
                          : 'Primero selecciona una provincia'}
                      </option>
                      {ciudades.map((ciudad) => (
                        <option key={ciudad.id} value={ciudad.id}>
                          {ciudad.nombre}
                        </option>
                      ))}
                    </select>
                    {errors.ciudad && (
                      <div className="invalid-feedback">
                        <i className="bi bi-exclamation-circle me-1"></i>
                        {errors.ciudad}
                      </div>
                    )}
                  </div>
                </div>
              </div>
              {errorUbicaciones && (
                <div className="alert alert-danger mt-3 mb-0" role="alert">
                  {errorUbicaciones}
                </div>
              )}

              {/* Fila 3: CUIL/CUIT, Condición IVA, Teléfono */}
              <div className="row g-3">
                <div className="col-md-4">
                  <div className="form-group">
                    <label htmlFor="cuil_cuit" className="form-label">
                      <i className="bi bi-card-text me-2"></i>CUIL / CUIT *
                    </label>

                    <input
                      type="text"
                      id="cuil_cuit"
                      name="cuil_cuit"
                      className={`form-control ${errors.cuil_cuit ? 'is-invalid' : ''}`}
                      placeholder="XX-XXXXXXXX-X"
                      value={newCliente?.cuil_cuit || ''}
                      onChange={handleCuilCuit} // 👈 handler dedicado en lugar de handleCliente
                      disabled={isSubmitting}
                      maxLength={13} // 11 dígitos + 2 guiones
                      inputMode="numeric" // teclado numérico en mobile
                    />

                    {errors.cuil_cuit && (
                      <div className="invalid-feedback">
                        <i className="bi bi-exclamation-circle me-1"></i>
                        {errors.cuil_cuit}
                      </div>
                    )}
                  </div>
                </div>

                <div className="col-md-4">
                  <div className="form-group">
                    <label htmlFor="iva_id" className="form-label">
                      <i className="bi bi-receipt me-2"></i>Condición IVA *
                    </label>
                    <select
                      id="iva_id"
                      name="iva_id"
                      className={`form-control ${errors.iva_id ? 'is-invalid' : ''}`}
                      value={newCliente?.iva_id || ''}
                      onChange={handleCliente}
                      disabled={isSubmitting}
                    >
                      <option value="">Seleccione...</option>
                      <option value="1">Responsable Inscripto</option>
                      <option value="2">Monotributo</option>
                      <option value="3">Exento</option>
                    </select>
                    {errors.iva_id && (
                      <div className="invalid-feedback">
                        <i className="bi bi-exclamation-circle me-1"></i>
                        {errors.iva_id}
                      </div>
                    )}
                  </div>
                </div>

                <div className="col-md-4">
                  <div className="form-group">
                    <label htmlFor="telefono" className="form-label">
                      <i className="bi bi-telephone-fill me-2"></i>Teléfono *
                    </label>
                    <input
                      type="text"
                      id="telefono"
                      name="telefono"
                      className={`form-control ${errors.telefono ? 'is-invalid' : ''}`}
                      placeholder="+54 9 11 XXXX-XXXX"
                      value={newCliente?.telefono || ''}
                      onChange={handleCliente}
                      disabled={isSubmitting}
                    />
                    {errors.telefono && (
                      <div className="invalid-feedback">
                        <i className="bi bi-exclamation-circle me-1"></i>
                        {errors.telefono}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Fila 4: Email, Estado, Tipo Cliente */}
              <div className="row g-3">
                <div className="col-md-4">
                  <div className="form-group">
                    <label htmlFor="email" className="form-label">
                      <i className="bi bi-envelope-fill me-2"></i>Email *
                    </label>
                    <input
                      type="email"
                      id="email"
                      name="email"
                      className={`form-control ${errors.email ? 'is-invalid' : ''}`}
                      placeholder="ejemplo@email.com"
                      value={newCliente?.email || ''}
                      onChange={handleCliente}
                      disabled={isSubmitting}
                    />
                    {errors.email && (
                      <div className="invalid-feedback">
                        <i className="bi bi-exclamation-circle me-1"></i>
                        {errors.email}
                      </div>
                    )}
                  </div>
                </div>

                <div className="col-md-2">
                  <div className="form-group">
                    <label htmlFor="estado" className="form-label">
                      <i className="bi bi-toggle-on me-2"></i>Estado *
                    </label>
                    <select
                      id="estado"
                      name="estado"
                      className={`form-control ${errors.estado ? 'is-invalid' : ''}`}
                      value={newCliente?.estado || ''}
                      onChange={handleCliente}
                      disabled={isSubmitting}
                    >
                      <option value="">Seleccione...</option>
                      <option value="Activo">Activo</option>
                      <option value="Inactivo">Inactivo</option>
                    </select>
                    {errors.estado && (
                      <div className="invalid-feedback">
                        <i className="bi bi-exclamation-circle me-1"></i>
                        {errors.estado}
                      </div>
                    )}
                  </div>
                </div>

                <div className="col-md-2">
                  <div className="form-group">
                    <label htmlFor="tipo_cliente_id" className="form-label">
                      <i className="bi bi-bookmark me-2"></i>Tipo Cliente
                    </label>
                    <select
                      id="tipo_cliente_id"
                      name="tipo_cliente_id"
                      className={`form-control ${errors.tipoClientes ? 'is-invalid' : ''}`}
                      value={newCliente?.tipo_cliente_id || ''}
                      onChange={handleCliente}
                      disabled={isSubmitting}
                    >
                      <option value="">Seleccione un tipo Cliente</option>
                      {tipoClientes.map((tipo) => (
                        <option key={tipo.id} value={tipo.id}>
                          {tipo.tipoClientes}
                        </option>
                      ))}
                    </select>
                    {errors.tipo_cliente_id && (
                      <div className="invalid-feedback">
                        <i className="bi bi-exclamation-circle me-1"></i>
                        {errors.tipo_cliente_id}
                      </div>
                    )}
                  </div>
                </div>

                <div className="col-md-2">
                  <div className="form-group">
                    <label htmlFor="comodato" className="form-label">
                      <i className="bi bi-box-seam me-2"></i>Comodato
                    </label>

                    <div
                      className="d-flex align-items-center gap-3 p-2 rounded"
                      style={{
                        background: 'rgba(255,255,255,0.05)',
                        border: '1px solid rgba(255,255,255,0.15)',
                        minHeight: '38px', // misma altura que los inputs
                      }}
                    >
                      <div className="form-check form-switch mb-0">
                        <input
                          className="form-check-input"
                          type="checkbox"
                          id="comodato"
                          role="switch"
                          checked={!!newCliente?.comodato}
                          onChange={(e) => {
                            SetNewCliente((prev) => ({
                              ...prev,
                              comodato: e.target.checked,
                            }));
                          }}
                          disabled={isSubmitting}
                          style={{
                            width: '2.5em',
                            height: '1.25em',
                            cursor: isSubmitting ? 'not-allowed' : 'pointer',
                          }}
                        />
                        <label
                          className="form-check-label ms-2"
                          htmlFor="comodato"
                          style={{
                            cursor: isSubmitting ? 'not-allowed' : 'pointer',
                            fontWeight: 500,
                          }}
                        >
                          {newCliente?.comodato ? (
                            <span className="text-success">
                              <i className="bi bi-check-circle-fill me-1"></i>Sí
                            </span>
                          ) : (
                            <span className="text-secondary">
                              <i className="bi bi-x-circle me-1"></i>No
                            </span>
                          )}
                        </label>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="col-md-2">
                  <div className="form-group">
                    <label htmlFor="litros_estimados" className="form-label">
                      <i className="bi bi-droplet-half me-2"></i>Litros
                      Estimados
                    </label>
                    <input
                      type="number"
                      id="litros_estimados"
                      name="litros_estimados"
                      className={`form-control ${errors.litros_estimados ? 'is-invalid' : ''}`}
                      placeholder="Cantidad litros estimados para la campaña"
                      value={newCliente?.litros_estimados || ''}
                      onChange={handleCliente}
                      disabled={isSubmitting}
                    />
                    {errors.email && (
                      <div className="invalid-feedback">
                        <i className="bi bi-exclamation-circle me-1"></i>
                        {errors.litros_estimados}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Fila 5: Lista de precios (para cotización de facturación) */}
              <div className="row g-3">
                <div className="col-md-4">
                  <div className="form-group">
                    <label htmlFor="price_list_id" className="form-label">
                      <i className="bi bi-currency-dollar me-2"></i>Lista de Precios
                    </label>
                    <select
                      id="price_list_id"
                      name="price_list_id"
                      className="form-control"
                      value={newCliente?.price_list_id || ''}
                      onChange={handleCliente}
                      disabled={isSubmitting}
                    >
                      <option value="">Sin lista (no se puede cotizar)</option>
                      {listasPrecios
                        .filter((l) => l.activo || String(l.id) === String(newCliente?.price_list_id))
                        .map((lista) => (
                          <option key={lista.id} value={lista.id}>
                            {lista.nombre} ({lista.moneda})
                          </option>
                        ))}
                    </select>
                    <small className="text-muted">
                      Necesaria para facturar/prefacturar con precios.
                    </small>
                  </div>
                </div>
              </div>

              {/* Fila: Descuentos particulares de precios (cliente + producto) */}
              <div className="row g-3">
                <div className="col-12">
                  <div className="form-group">
                    <label className="form-label">
                      <i className="bi bi-percent me-2"></i>Descuentos de Precios
                    </label>

                    {!newCliente?.id ? (
                      <small className="text-muted">
                        Guarde el cliente para cargar descuentos
                        particulares por producto.
                      </small>
                    ) : (
                      <>
                        <div className="table-responsive">
                          <table className="table table-sm table-hover mb-2 align-middle">
                            <thead>
                              <tr>
                                <th>Producto</th>
                                <th>Descuento</th>
                                <th>Vigencia</th>
                                <th className="text-center">Estado</th>
                                {isAdmin && !onlyView && (
                                  <th className="text-end">Acciones</th>
                                )}
                              </tr>
                            </thead>
                            <tbody>
                              {descuentos.length === 0 ? (
                                <tr>
                                  <td
                                    colSpan={isAdmin && !onlyView ? 5 : 4}
                                    className="text-center text-muted py-3"
                                  >
                                    Sin descuentos cargados.
                                  </td>
                                </tr>
                              ) : (
                                descuentos.map((d) => (
                                  <tr
                                    key={d.id}
                                    style={
                                      d.is_active
                                        ? undefined
                                        : { opacity: 0.55, fontStyle: 'italic' }
                                    }
                                  >
                                    <td>
                                      {d.producto?.nombre ??
                                        `Producto #${d.product_id}`}
                                    </td>
                                    <td>
                                      <span
                                        className="badge"
                                        style={{ background: '#EF9F27' }}
                                      >
                                        {d.discount_type === 'PERCENTAGE'
                                          ? `−${Number(d.discount_value)}%`
                                          : `−${Number(d.discount_value)} /u base`}
                                      </span>
                                    </td>
                                    <td>
                                      <small>
                                        {d.valid_from}
                                        {d.valid_to
                                          ? ` → ${d.valid_to}`
                                          : ' → sin vencimiento'}
                                      </small>
                                    </td>
                                    <td className="text-center">
                                      {d.is_active ? 'Activa' : 'Inactiva'}
                                    </td>
                                    {isAdmin && !onlyView && (
                                      <td className="text-end">
                                        <button
                                          type="button"
                                          className="btn btn-sm btn-outline-primary me-1"
                                          title="Editar"
                                          onClick={() =>
                                            abrirEditorDescuento(d)
                                          }
                                        >
                                          <i className="bi bi-pencil"></i>
                                        </button>
                                        {d.is_active ? (
                                          <button
                                            type="button"
                                            className="btn btn-sm btn-outline-danger"
                                            title="Desactivar"
                                            onClick={() =>
                                              handleDesactivarDescuento(d)
                                            }
                                          >
                                            Desactivar
                                          </button>
                                        ) : (
                                          <button
                                            type="button"
                                            className="btn btn-sm btn-outline-success"
                                            title="Reactivar"
                                            onClick={() =>
                                              handleReactivarDescuento(d)
                                            }
                                          >
                                            Reactivar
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

                        {isAdmin && !onlyView && !descuentoEditando && (
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-primary"
                            onClick={() => abrirEditorDescuento()}
                          >
                            <i className="bi bi-plus-lg me-1"></i>Nuevo
                            Descuento
                          </button>
                        )}

                        {errorDescuento && (
                          <div
                            className="alert alert-danger py-2 mt-2 mb-2"
                            style={{ fontSize: 13 }}
                          >
                            <i className="bi bi-exclamation-circle me-1"></i>
                            {errorDescuento}
                          </div>
                        )}

                        {isAdmin && !onlyView && descuentoEditando && (
                          <form
                            onSubmit={handleGuardarDescuento}
                            className="border rounded p-2 mt-2"
                          >
                            <div className="row g-2 align-items-end">
                              <div className="col-md-3">
                                <label
                                  htmlFor="desc-producto"
                                  className="form-label small mb-1"
                                >
                                  Producto *
                                </label>
                                <select
                                  id="desc-producto"
                                  className="form-control form-control-sm"
                                  value={formDescuento.product_id}
                                  onChange={(e) =>
                                    setFormDescuento({
                                      ...formDescuento,
                                      product_id: e.target.value,
                                    })
                                  }
                                  disabled={!!formDescuento.id}
                                >
                                  <option value="">Seleccionar...</option>
                                  {productosDescuento.map((p) => (
                                    <option key={p.id} value={p.id}>
                                      {p.nombre}
                                    </option>
                                  ))}
                                </select>
                              </div>
                              <div className="col-md-2">
                                <label
                                  htmlFor="desc-tipo"
                                  className="form-label small mb-1"
                                >
                                  Tipo *
                                </label>
                                <select
                                  id="desc-tipo"
                                  className="form-control form-control-sm"
                                  value={formDescuento.discount_type}
                                  onChange={(e) =>
                                    setFormDescuento({
                                      ...formDescuento,
                                      discount_type: e.target.value,
                                    })
                                  }
                                >
                                  <option value="PERCENTAGE">
                                    Porcentaje (%)
                                  </option>
                                  <option value="FIXED">
                                    Fijo por unidad base
                                  </option>
                                </select>
                              </div>
                              <div className="col-md-2">
                                <label
                                  htmlFor="desc-valor"
                                  className="form-label small mb-1"
                                >
                                  Valor *
                                </label>
                                <input
                                  id="desc-valor"
                                  type="number"
                                  className="form-control form-control-sm"
                                  step="0.01"
                                  min="0.01"
                                  placeholder={
                                    formDescuento.discount_type === 'PERCENTAGE'
                                      ? '10'
                                      : '0.50'
                                  }
                                  value={formDescuento.discount_value}
                                  onChange={(e) =>
                                    setFormDescuento({
                                      ...formDescuento,
                                      discount_value: e.target.value,
                                    })
                                  }
                                />
                              </div>
                              <div className="col-md-2">
                                <label
                                  htmlFor="desc-desde"
                                  className="form-label small mb-1"
                                >
                                  Desde *
                                </label>
                                <input
                                  id="desc-desde"
                                  type="date"
                                  className="form-control form-control-sm"
                                  value={formDescuento.valid_from}
                                  onChange={(e) =>
                                    setFormDescuento({
                                      ...formDescuento,
                                      valid_from: e.target.value,
                                    })
                                  }
                                />
                              </div>
                              <div className="col-md-2">
                                <label
                                  htmlFor="desc-hasta"
                                  className="form-label small mb-1"
                                >
                                  Hasta
                                </label>
                                <input
                                  id="desc-hasta"
                                  type="date"
                                  className="form-control form-control-sm"
                                  value={formDescuento.valid_to}
                                  onChange={(e) =>
                                    setFormDescuento({
                                      ...formDescuento,
                                      valid_to: e.target.value,
                                    })
                                  }
                                />
                              </div>
                              <div className="col-12 d-flex gap-2 mt-1">
                                <button
                                  type="submit"
                                  className="btn btn-sm btn-primary"
                                >
                                  Guardar
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-sm btn-secondary"
                                  onClick={() => {
                                    setDescuentoEditando(false);
                                    setErrorDescuento('');
                                  }}
                                >
                                  Cancelar
                                </button>
                              </div>
                            </div>
                          </form>
                        )}
                      </>
                    )}
                  </div>
                </div>
              </div>

              {/* ============================================================ */}
              {/* SECCIÓN INGENIEROS CON CHECKBOXES */}
              {/* ============================================================ */}
              <div className="row g-3">
                <div className="col-12">
                  <div className="form-group">
                    <label className="form-label">
                      <i className="bi bi-people-fill me-2"></i>
                      Ingeniero(s) Asignado(s) *
                    </label>

                    <div
                      className={`form-check-container ${errors.ingenieros ? 'border border-danger' : ''}`}
                    >
                      {ingenieros.map((ing) => {
                        const isSelected = ingenierosSeleccionados.includes(
                          ing.id.toString(),
                        );
                        const isPrincipal =
                          ingenieroPlrincipal === ing.id.toString();

                        return (
                          <div
                            key={ing.id}
                            className={`form-check-item ${isSelected ? 'selected' : ''}`}
                          >
                            {/* Checkbox + Nombre */}
                            <div className="d-flex align-items-center gap-2">
                              <input
                                type="checkbox"
                                id={`ing-${ing.id}`}
                                checked={isSelected}
                                onChange={() => {}}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleIngenierosCheckbox(ing.id);
                                }}
                              />
                              <label
                                htmlFor={`ing-${ing.id}`}
                                className="form-check-label"
                              >
                                {ing.nombre}
                              </label>
                              {isPrincipal && (
                                <span className="badge-primary">
                                  <i className="bi bi-star-fill me-1"></i>
                                  Principal
                                </span>
                              )}
                            </div>

                            {/* Radio para Principal */}
                            {isSelected &&
                              ingenierosSeleccionados.length > 1 && (
                                <div
                                  className="d-flex align-items-center gap-2"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <small className="text-muted">
                                    ¿Principal?
                                  </small>
                                  <input
                                    type="radio"
                                    name="ingeniero_principal"
                                    checked={isPrincipal}
                                    onChange={() =>
                                      handleIngenioPrincipalRadio(ing.id)
                                    }
                                  />
                                </div>
                              )}
                          </div>
                        );
                      })}
                    </div>

                    <small className="text-muted mt-2 d-block">
                      <i className="bi bi-info-circle me-1"></i>
                      Selecciona uno o más ingenieros. Si seleccionas varios,
                      marca cuál es el principal.
                    </small>

                    {errors.ingenieros && (
                      <div className="invalid-feedback d-block">
                        <i className="bi bi-exclamation-circle me-1"></i>
                        {errors.ingenieros}
                      </div>
                    )}

                    {errors.ingeniero_principal && (
                      <div className="invalid-feedback d-block">
                        <i className="bi bi-exclamation-circle me-1"></i>
                        {errors.ingeniero_principal}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Vista previa de ingenieros seleccionados */}
              {ingenierosSeleccionados.length > 0 && (
                <div className="alert alert-success">
                  <i className="bi bi-check-circle-fill fs-5 mt-1"></i>
                  <div className="flex-grow-1">
                    <strong className="d-block mb-2">
                      {ingenierosSeleccionados.length} Ingeniero
                      {ingenierosSeleccionados.length > 1 ? 's' : ''}{' '}
                      Seleccionado
                      {ingenierosSeleccionados.length > 1 ? 's' : ''}:
                    </strong>
                    <div className="d-flex flex-wrap gap-2">
                      {ingenierosSeleccionados.map((ingId) => {
                        const ing = ingenieros.find(
                          (i) => i.id.toString() === ingId,
                        );
                        const esPrincipal = ingId === ingenieroPlrincipal;
                        return ing ? (
                          <span
                            key={ing.id}
                            className={
                              esPrincipal ? 'badge-primary' : 'badge-secondary'
                            }
                          >
                            {esPrincipal && <i className="bi bi-star-fill"></i>}
                            {ing.nombre}
                            {esPrincipal && (
                              <small className="ms-1">(Principal)</small>
                            )}
                          </span>
                        ) : null;
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* Fila 5: Notas */}
              <div className="form-group">
                <label htmlFor="notas" className="form-label">
                  <i className="bi bi-journal-text me-2"></i>Notas
                </label>
                <textarea
                  id="notas"
                  name="notas"
                  className="form-control"
                  rows="2"
                  placeholder="Información adicional del cliente..."
                  value={newCliente?.notas || ''}
                  onChange={handleCliente}
                  disabled={isSubmitting}
                />
              </div>

              {/* Botones */}
              {!onlyView && (
                <div className="modal-footer">
                  <button
                    type="button"
                    className="btn-cancel"
                    onClick={modalClose}
                    disabled={isSubmitting}
                  >
                    <i className="bi bi-x-circle me-2"></i>
                    Cancelar
                  </button>
                  <button
                    type="button"
                    className="btn-save"
                    onClick={handleSubmit}
                    disabled={isSubmitting}
                  >
                    {isSubmitting ? (
                      <>
                        <span
                          className="spinner-border spinner-border-sm me-2"
                          role="status"
                          aria-hidden="true"
                        ></span>
                        Guardando...
                      </>
                    ) : (
                      <>
                        <i className="bi bi-check-circle me-2"></i>
                        {newCliente?.id ? 'Actualizar' : 'Crear Cliente'}
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* MODAL DE VALIDACIÓN */}
      {/* ============================================================ */}
      {modalValidacion && (
        <div className="modal-overlay" style={{ zIndex: 10000 }}>
          <div
            className="modal-container"
            onClick={(e) => e.stopPropagation()}
            style={{
              maxWidth: '500px',
              width: '90%',
              animation: 'shake 0.5s',
            }}
          >
            {/* Header */}
            <div
              className="modal-header"
              style={{
                background: 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)',
              }}
            >
              <div className="d-flex align-items-center gap-3">
                <div
                  className="modal-icon"
                  style={{
                    background: 'rgba(255, 255, 255, 0.2)',
                  }}
                >
                  <i className="bi bi-exclamation-triangle-fill"></i>
                </div>
                <div>
                  <h3 className="modal-title mb-1">Campos Incompletos</h3>
                  <p className="modal-subtitle mb-0">
                    Por favor, completa todos los campos requeridos
                  </p>
                </div>
              </div>
              <button
                className="modal-close-btn"
                onClick={() => setModalValidacion(false)}
              >
                <i className="bi bi-x-lg"></i>
              </button>
            </div>

            {/* Body */}
            <div className="modal-body">
              <div className="alert alert-danger mb-3">
                <div className="d-flex align-items-center gap-2 mb-3">
                  <i className="bi bi-exclamation-circle-fill fs-4"></i>
                  <div>
                    <strong>
                      Se encontraron {cantidadErrores} error
                      {cantidadErrores > 1 ? 'es' : ''}:
                    </strong>
                  </div>
                </div>

                <ul className="mb-0 ps-4">
                  {Object.entries(errors).map(([field, error]) => (
                    <li key={field} className="mb-1">
                      <strong>
                        {field === 'razon_social' && 'Razón Social'}
                        {field === 'direccion_fiscal' && 'Domicilio Fiscal'}
                        {field === 'cuil_cuit' && 'CUIL/CUIT'}
                        {field === 'iva_id' && 'Condición IVA'}
                        {field === 'telefono' && 'Teléfono'}
                        {field === 'email' && 'Email'}
                        {field === 'ciudad' && 'Ciudad'}
                        {field === 'provincia' && 'Provincia'}
                        {field === 'pais' && 'País'}
                        {field === 'estado' && 'Estado'}
                        {field === 'ingenieros' && 'Ingenieros'}
                        {field === 'ingeniero_principal' &&
                          'Ingeniero Principal'}
                      </strong>
                      : {error}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="text-center">
                <button
                  className="btn-save"
                  onClick={() => setModalValidacion(false)}
                  style={{
                    background:
                      'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
                  }}
                >
                  <i className="bi bi-arrow-left-circle me-2"></i>
                  Volver al Formulario
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/*    {showNotas && (
        <ModalNotas
          isOpen={true}
          onClose={() => setShowNotas(false)}
          clienteId={showNotas.id}
          userId={user.id}
        />
      )} */}

      {showConfirmarDelete && (
        <ModalEliminar
          handleEliminar={handleConfirmarBorrado}
          onCancelar={() => {
            setShowConfirmarDelete(false);
            setClienteAEliminar(null);
          }}
          servicio="cliente"
          detalle={clienteAEliminar?.razon_social}
          cantidad={1}
        />
      )}

      {showInformativo && (
        <ModalInformativo
          onClose={() => setShowInformativo(false)}
          tipo="el cliente"
          dependencias="máquinas, pozos o jornadas"
        />
      )}

      <Spinner loading={loading} msg={msg} />
    </>
  );
};

export default Clientes;
