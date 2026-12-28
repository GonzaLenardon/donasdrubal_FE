import { useEffect, useMemo, useState } from 'react';
import { Form, Modal } from 'react-bootstrap';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Package,
  Plus,
  RotateCcw,
  Search,
  ShoppingCart,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { addRemito, getCatalogo } from '../api/remitos';
import { useIsMobile } from '../hooks/useIsMobile';
import { resolverUrlImagen } from '../utils/imageUrl';
import '../css/page-header.css';
import '../css/remitosCatalogo.css';

const normalizar = (str) =>
  (str ?? '')
    .toString()
    .normalize('NFD')
    .split('')
    .filter((c) => c.charCodeAt(0) < 0x0300 || c.charCodeAt(0) > 0x036f)
    .join('')
    .toLowerCase();

const esFavorito = (item) => Number(item.ranking) === 5;

const ModalRemitoCatalogo = ({ depositos, clientes, onClose, onSave }) => {
  const isMobile = useIsMobile();
  const [form, setForm] = useState({
    type: 'OFICIAL',
    origin_warehouse_id: '',
    destination_client_id: '',
    remito_number: '',
    notes: '',
  });
  const [catalogo, setCatalogo] = useState([]);
  const [carrito, setCarrito] = useState([]);
  const [loadingCatalogo, setLoadingCatalogo] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errors, setErrors] = useState({});
  const [busqueda, setBusqueda] = useState('');
  const [soloFavoritos, setSoloFavoritos] = useState(false);
  const [selAbierta, setSelAbierta] = useState(() => !isMobile);

  useEffect(() => {
    if (!form.origin_warehouse_id) {
      setCatalogo([]);
      return undefined;
    }

    let activo = true;
    const cargar = async () => {
      try {
        setLoadingCatalogo(true);
        const res = await getCatalogo(form.origin_warehouse_id);
        if (activo) setCatalogo(res.data || []);
      } catch (error) {
        console.error('Error al cargar catálogo:', error);
        if (activo) setCatalogo([]);
      } finally {
        if (activo) setLoadingCatalogo(false);
      }
    };

    cargar();
    return () => {
      activo = false;
    };
  }, [form.origin_warehouse_id]);

  const { favoritos, resto } = useMemo(() => {
    const q = normalizar(busqueda.trim());
    const coincide = (item) =>
      !q ||
      normalizar(
        `${item.product_name ?? ''} ${item.product_code ?? ''} ${item.presentation_name ?? ''}`,
      ).includes(q);
    const porRanking = (a, b) =>
      (Number(b.ranking) || 0) - (Number(a.ranking) || 0) ||
      String(a.product_name ?? '').localeCompare(
        String(b.product_name ?? ''),
        'es',
        { sensitivity: 'base' },
      );

    const filtrados = catalogo.filter(coincide);
    return {
      favoritos: filtrados.filter(esFavorito).sort(porRanking),
      resto: filtrados.filter((item) => !esFavorito(item)).sort(porRanking),
    };
  }, [catalogo, busqueda]);

  const restoVisible = soloFavoritos ? [] : resto;
  const totalResultados = favoritos.length + restoVisible.length;
  const hayFavoritos = useMemo(() => catalogo.some(esFavorito), [catalogo]);

  const carritoPorId = useMemo(
    () =>
      new Map(
        carrito.map((item, index) => [
          item.product_variant_id,
          { item, index },
        ]),
      ),
    [carrito],
  );

  const totalItems = useMemo(
    () =>
      carrito.reduce(
        (sum, item) =>
          sum +
          (Number(item.quantity_requested) || 0) *
            (Number(item.cantidad_base) || 0),
        0,
      ),
    [carrito],
  );

  const limpiarError = (key) =>
    setErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });

  const quitarErroresCantidad = () =>
    setErrors((prev) => {
      const next = {};
      let cambio = false;
      Object.keys(prev).forEach((key) => {
        if (/^item_\d+_qty$/.test(key)) {
          cambio = true;
          return;
        }
        next[key] = prev[key];
      });
      return cambio ? next : prev;
    });

  const agregarAlCarrito = (item) => {
    setCarrito((prev) => {
      if (prev.some((c) => c.product_variant_id === item.product_variant_id)) {
        return prev;
      }
      return [
        ...prev,
        {
          product_variant_id: item.product_variant_id,
          product_name: item.product_name,
          product_code: item.product_code,
          presentation_name: item.presentation_name,
          cantidad_base: item.cantidad_base,
          unidad_base: item.unidad_base,
          quantity_requested: 1,
          stock_en_presentacion: item.stock_en_presentacion,
        },
      ];
    });
    limpiarError('carrito');
  };

  const actualizarCantidad = (index, valor) => {
    setCarrito((prev) =>
      prev.map((item, i) =>
        i === index ? { ...item, quantity_requested: valor } : item,
      ),
    );
    limpiarError(`item_${index}_qty`);
  };

  const quitarDelCarrito = (index) => {
    setCarrito((prev) => prev.filter((_, i) => i !== index));
    quitarErroresCantidad();
  };

  const limpiarCarrito = () => {
    setCarrito([]);
    quitarErroresCantidad();
    limpiarError('carrito');
  };

  const limpiarBusqueda = () => {
    setBusqueda('');
    setSoloFavoritos(false);
  };

  const handleOriginChange = (value) => {
    setForm((prev) => ({ ...prev, origin_warehouse_id: value }));
    setCarrito([]);
    setBusqueda('');
    setSoloFavoritos(false);
    quitarErroresCantidad();
    limpiarError('carrito');
  };

  const handleRemitoNumberBlur = () => {
    setForm((prev) => {
      if (!prev.remito_number || !/^\d{1,8}$/.test(prev.remito_number)) {
        return prev;
      }
      return { ...prev, remito_number: prev.remito_number.padStart(8, '0') };
    });
  };

  const validate = () => {
    const newErrors = {};
    if (!form.origin_warehouse_id) {
      newErrors.origin_warehouse_id = 'Seleccione un depósito';
    }
    if (!form.destination_client_id) {
      newErrors.destination_client_id = 'Seleccione un cliente';
    }
    if (!form.remito_number) {
      newErrors.remito_number = 'Ingrese el número de remito';
    } else if (!/^\d{1,8}$/.test(form.remito_number)) {
      newErrors.remito_number = 'Solo números, máximo 8 dígitos';
    }
    if (carrito.length === 0) {
      newErrors.carrito = 'Seleccione al menos un producto';
    }
    carrito.forEach((item, i) => {
      const cantidad = Number(item.quantity_requested);
      if (!Number.isFinite(cantidad) || cantidad <= 0) {
        newErrors[`item_${i}_qty`] = 'Cantidad debe ser mayor a 0';
      } else if (cantidad > item.stock_en_presentacion) {
        newErrors[`item_${i}_qty`] = `Máximo: ${item.stock_en_presentacion.toFixed(2)}`;
      }
    });
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;
    try {
      setIsSubmitting(true);
      const user = JSON.parse(localStorage.getItem('user'));
      const items = carrito.map((item) => ({
        product_variant_id: item.product_variant_id,
        quantity_requested: Number(item.quantity_requested),
      }));
      await addRemito({
        ...form,
        origin_warehouse_id: parseInt(form.origin_warehouse_id),
        destination_client_id: parseInt(form.destination_client_id),
        remito_number: form.remito_number.padStart(8, '0'),
        created_by: user?.id,
        items,
      });
      onSave();
    } catch (error) {
      console.error('Error al crear remito:', error);
      alert(error.response?.data?.message || 'Error al crear remito');
    } finally {
      setIsSubmitting(false);
    }
  };

  const renderCatalogoBody = () => {
    if (!form.origin_warehouse_id) {
      return (
        <div className="rcat-empty">
          <Package size={30} aria-hidden="true" />
          <p>
            Seleccioná un depósito de origen para ver los productos con stock.
          </p>
        </div>
      );
    }

    if (loadingCatalogo) {
      return (
        <div className="rcat-empty">
          <span
            className="spinner-border spinner-border-sm"
            role="status"
            aria-hidden="true"
          />
          <p>Cargando catálogo…</p>
        </div>
      );
    }

    if (catalogo.length === 0) {
      return (
        <div className="rcat-empty">
          <Package size={30} aria-hidden="true" />
          <p>No hay productos con stock en este depósito.</p>
        </div>
      );
    }

    if (totalResultados === 0) {
      return (
        <div className="rcat-empty">
          <Search size={26} aria-hidden="true" />
          <p>
            {soloFavoritos
              ? 'No hay productos favoritos que coincidan con la búsqueda.'
              : `Sin resultados para “${busqueda.trim()}”.`}
          </p>
          <button
            type="button"
            className="lista-btn"
            onClick={limpiarBusqueda}
          >
            Limpiar búsqueda
          </button>
        </div>
      );
    }

    return (
      <>
        {favoritos.length > 0 && (
          <div className="rcat-group">
            <div className="rcat-group__label">
              <Star size={12} aria-hidden="true" />
              Favoritos
              <span className="rcat-group__count">{favoritos.length}</span>
            </div>
            <div className="rcat-grid">
              {favoritos.map((item) => (
                <CatalogoCard
                  key={item.product_variant_id}
                  item={item}
                  enCarrito={carritoPorId.get(item.product_variant_id)?.item}
                  onAgregar={agregarAlCarrito}
                  disabled={isSubmitting}
                />
              ))}
            </div>
          </div>
        )}

        {restoVisible.length > 0 && (
          <div className="rcat-group">
            <div className="rcat-group__label">
              Resto del catálogo
              <span className="rcat-group__count">{restoVisible.length}</span>
            </div>
            <div className="rcat-grid">
              {restoVisible.map((item) => (
                <CatalogoCard
                  key={item.product_variant_id}
                  item={item}
                  enCarrito={carritoPorId.get(item.product_variant_id)?.item}
                  onAgregar={agregarAlCarrito}
                  disabled={isSubmitting}
                />
              ))}
            </div>
          </div>
        )}
      </>
    );
  };

  return (
    <Modal
      show
      onHide={onClose}
      className="rcat rcat-modal-overlay lista-scope"
      backdropClassName="rcat-modal-backdrop"
      dialogClassName="rcat-modal-wide"
      backdrop={isSubmitting ? 'static' : true}
      keyboard={!isSubmitting}
    >
      <Form onSubmit={handleSubmit} className="rcat__form">
        <Modal.Header closeButton={!isSubmitting}>
          <div>
            <Modal.Title>Nuevo Remito</Modal.Title>
            <span className="modal-subtitle">
              Elegí productos del catálogo y ajustá las cantidades a la derecha.
            </span>
          </div>
        </Modal.Header>

        <Modal.Body className="rcat__body">
          <section
            className="lista-filtros rcat__datos"
            aria-label="Datos del remito"
          >
            <div className="lista-filtros__group">
              <label className="lista-filtros__label" htmlFor="rcat-tipo">
                Tipo *
              </label>
              <select
                id="rcat-tipo"
                className="lista-filtros__input"
                value={form.type}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, type: e.target.value }))
                }
                disabled={isSubmitting}
              >
                <option value="OFICIAL">Oficial</option>
                <option value="NO_OFICIAL">No Oficial</option>
              </select>
            </div>

            <div className="lista-filtros__group lista-filtros__group--grow">
              <label className="lista-filtros__label" htmlFor="rcat-origen">
                Depósito origen *
              </label>
              <select
                id="rcat-origen"
                className={`lista-filtros__input${
                  errors.origin_warehouse_id ? ' rcat-invalid' : ''
                }`}
                value={form.origin_warehouse_id}
                onChange={(e) => handleOriginChange(e.target.value)}
                disabled={isSubmitting}
              >
                <option value="">Seleccionar</option>
                {depositos.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.nombre} ({d.codigo})
                  </option>
                ))}
              </select>
              {errors.origin_warehouse_id && (
                <small className="rcat-field-error" role="alert">
                  {errors.origin_warehouse_id}
                </small>
              )}
            </div>

            <div className="lista-filtros__group lista-filtros__group--grow">
              <label className="lista-filtros__label" htmlFor="rcat-cliente">
                Cliente *
              </label>
              <select
                id="rcat-cliente"
                className={`lista-filtros__input${
                  errors.destination_client_id ? ' rcat-invalid' : ''
                }`}
                value={form.destination_client_id}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    destination_client_id: e.target.value,
                  }))
                }
                disabled={isSubmitting}
              >
                <option value="">Seleccionar</option>
                {clientes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.razon_social}
                  </option>
                ))}
              </select>
              {errors.destination_client_id && (
                <small className="rcat-field-error" role="alert">
                  {errors.destination_client_id}
                </small>
              )}
            </div>

            <div className="lista-filtros__group">
              <label className="lista-filtros__label" htmlFor="rcat-numero">
                Nro. Remito *
              </label>
              <input
                id="rcat-numero"
                type="text"
                inputMode="numeric"
                maxLength={8}
                placeholder="00000315"
                className={`lista-filtros__input lista-filtros__input--numero${
                  errors.remito_number ? ' rcat-invalid' : ''
                }`}
                value={form.remito_number}
                onChange={(e) => {
                  const val = e.target.value.replace(/\D/g, '').slice(0, 8);
                  setForm((prev) => ({ ...prev, remito_number: val }));
                }}
                onBlur={handleRemitoNumberBlur}
                disabled={isSubmitting}
              />
              {errors.remito_number && (
                <small className="rcat-field-error" role="alert">
                  {errors.remito_number}
                </small>
              )}
            </div>

            <div className="lista-filtros__group lista-filtros__group--grow">
              <label className="lista-filtros__label" htmlFor="rcat-notas">
                Notas
              </label>
              <input
                id="rcat-notas"
                type="text"
                placeholder="Opcional"
                className="lista-filtros__input"
                value={form.notes}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, notes: e.target.value }))
                }
                disabled={isSubmitting}
              />
            </div>
          </section>

          <div className="rcat__panes">
            <section
              className="rcat__panel rcat__panel--catalogo"
              aria-label="Catálogo de productos"
            >
              <header className="rcat__panel__head">
                <div className="rcat__panel__titlebar">
                  <h3 className="rcat__panel__title">
                    <Package size={15} aria-hidden="true" />
                    Catálogo
                    {form.origin_warehouse_id &&
                      !loadingCatalogo &&
                      catalogo.length > 0 && (
                        <span
                          className="rcat__count"
                          title="Productos visibles / total del depósito"
                        >
                          {totalResultados}/{catalogo.length}
                        </span>
                      )}
                  </h3>
                  {form.origin_warehouse_id &&
                    catalogo.length > 0 &&
                    hayFavoritos && (
                      <button
                        type="button"
                        className={`lista-pill${
                          soloFavoritos ? ' lista-pill--active' : ''
                        }`}
                        aria-pressed={soloFavoritos}
                        onClick={() => setSoloFavoritos((v) => !v)}
                        title="Ver solo los productos favoritos"
                      >
                        <Star size={12} aria-hidden="true" />
                        Solo favoritos
                      </button>
                    )}
                </div>
                {form.origin_warehouse_id && catalogo.length > 0 && (
                  <div className="lista-filtros__search rcat__search">
                    <Search size={14} aria-hidden="true" />
                    <input
                      type="text"
                      className="lista-filtros__input"
                      placeholder="Buscar por producto, código o presentación…"
                      aria-label="Buscar producto en el catálogo"
                      value={busqueda}
                      onChange={(e) => setBusqueda(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') e.preventDefault();
                      }}
                    />
                    {busqueda && (
                      <button
                        type="button"
                        className="rcat__search-clear"
                        onClick={() => setBusqueda('')}
                        aria-label="Limpiar búsqueda"
                        title="Limpiar búsqueda"
                      >
                        <X size={13} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                )}
              </header>

              <div className="rcat__panel__body">{renderCatalogoBody()}</div>
            </section>

            <aside
              className={`rcat__panel rcat__panel--seleccion${
                isMobile && !selAbierta ? ' rcat__panel--collapsed' : ''
              }`}
              aria-label="Registros del remito"
            >
              <header className="rcat__panel__head">
                <div className="rcat__panel__titlebar">
                  <h3 className="rcat__panel__title">
                    <ShoppingCart size={15} aria-hidden="true" />
                    Registros del remito
                    <span className="rcat__count">{carrito.length}</span>
                  </h3>
                  <div className="rcat__panel__tools">
                    {carrito.length > 0 && (
                      <button
                        type="button"
                        className="lista-pill"
                        onClick={limpiarCarrito}
                        disabled={isSubmitting}
                        title="Quitar todos los productos del remito"
                      >
                        <RotateCcw size={12} aria-hidden="true" />
                        Limpiar
                      </button>
                    )}
                    {isMobile && (
                      <button
                        type="button"
                        className="rcat__collapse"
                        onClick={() => setSelAbierta((v) => !v)}
                        aria-expanded={selAbierta}
                        aria-label={
                          selAbierta
                            ? 'Plegar registros del remito'
                            : 'Desplegar registros del remito'
                        }
                        title={selAbierta ? 'Plegar' : 'Desplegar'}
                      >
                        {selAbierta ? (
                          <ChevronUp size={16} aria-hidden="true" />
                        ) : (
                          <ChevronDown size={16} aria-hidden="true" />
                        )}
                      </button>
                    )}
                  </div>
                </div>
                {isMobile && !selAbierta && (
                  <span className="rcat__sel-summary">
                    {carrito.length === 0
                      ? 'Sin productos agregados'
                      : `${carrito.length} producto${
                          carrito.length !== 1 ? 's' : ''
                        } · ${totalItems.toFixed(2)} uds base`}
                  </span>
                )}
              </header>

              {(!isMobile || selAbierta) && (
                <>
                  <div className="rcat__panel__body rcat__panel__body--sel">
                    {carrito.length === 0 ? (
                      <div className="rcat-empty">
                        <ShoppingCart size={26} aria-hidden="true" />
                        <p>
                          Todavía no agregaste productos. Hacé clic en un
                          producto del catálogo para sumarlo al remito.
                        </p>
                      </div>
                    ) : (
                      carrito.map((item, i) => (
                        <RegistroItem
                          key={item.product_variant_id}
                          item={item}
                          index={i}
                          error={errors[`item_${i}_qty`]}
                          onCantidad={actualizarCantidad}
                          onQuitar={quitarDelCarrito}
                          disabled={isSubmitting}
                        />
                      ))
                    )}
                  </div>
                  <footer className="rcat__panel__foot">
                    <span className="rcat__total-label">
                      {carrito.length === 0
                        ? 'Sin productos'
                        : `${carrito.length} producto${
                            carrito.length !== 1 ? 's' : ''
                          }`}
                    </span>
                    <strong className="rcat__total-value">
                      {totalItems.toFixed(2)} uds base
                    </strong>
                  </footer>
                </>
              )}
            </aside>
          </div>
        </Modal.Body>

        <Modal.Footer className="rcat__footer">
          <div className="rcat__footer-info">
            {errors.carrito ? (
              <span className="rcat-field-error" role="alert">
                {errors.carrito}
              </span>
            ) : carrito.length > 0 ? (
              <>
                <strong>
                  {carrito.length} producto{carrito.length !== 1 ? 's' : ''}
                </strong>
                <span>· {totalItems.toFixed(2)} unidades base</span>
              </>
            ) : (
              <span>Agregá al menos un producto para crear el remito.</span>
            )}
          </div>
          <div className="rcat__footer-actions">
            <button
              type="button"
              className="lista-btn"
              onClick={onClose}
              disabled={isSubmitting}
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="lista-btn lista-btn--success"
              disabled={isSubmitting || carrito.length === 0}
            >
              {isSubmitting ? 'Creando…' : 'Crear Remito'}
            </button>
          </div>
        </Modal.Footer>
      </Form>
    </Modal>
  );
};

const CatalogoCard = ({ item, enCarrito, onAgregar, disabled }) => {
  const [imagenFallida, setImagenFallida] = useState(false);
  const favorito = esFavorito(item);
  const agregado = Boolean(enCarrito);
  const stock = Number(item.stock_en_presentacion) || 0;
  const cantidadBase = Number(item.cantidad_base) || 0;
  const imagenSrc = resolverUrlImagen(item.product_image);
  const mostrarImagen = Boolean(imagenSrc) && !imagenFallida;

  return (
    <button
      type="button"
      className={`rcat-card${favorito ? ' rcat-card--fav' : ''}${
        agregado ? ' rcat-card--selected' : ''
      }`}
      disabled={agregado || disabled}
      onClick={() => onAgregar(item)}
      title={
        agregado
          ? 'Ya está en el remito: ajustá la cantidad en el panel derecho'
          : `Agregar ${item.product_name}`
      }
    >
      <span className="rcat-card__thumb">
        {mostrarImagen ? (
          <img
            src={imagenSrc}
            alt=""
            loading="lazy"
            onError={() => setImagenFallida(true)}
          />
        ) : (
          <Package size={20} aria-hidden="true" />
        )}
      </span>

      <span className="rcat-card__body">
        <span className="rcat-card__name" title={item.product_name}>
          {item.product_name}
        </span>
        <span className="rcat-card__meta">
          {item.product_code}
          {item.presentation_name ? ` · ${item.presentation_name}` : ''}
        </span>
        <span className="rcat-card__stock">
          Stock {stock.toFixed(2)} {item.unidad_base || ''}
          {cantidadBase > 0 && (
            <span className="rcat-card__equiv">
              {' '}
              · 1 {item.presentation_name || 'pres.'} = {cantidadBase}{' '}
              {item.unidad_base || ''}
            </span>
          )}
        </span>
      </span>

      <span className="rcat-card__side">
        {favorito && (
          <Star size={13} className="rcat-card__star" aria-hidden="true" />
        )}
        {agregado ? (
          <span className="rcat-card__flag">
            <Check size={12} aria-hidden="true" />
            {Number(enCarrito.quantity_requested).toFixed(2)}
          </span>
        ) : (
          <span className="rcat-card__add">
            <Plus size={12} aria-hidden="true" />
            Agregar
          </span>
        )}
      </span>
    </button>
  );
};

const RegistroItem = ({ item, index, error, onCantidad, onQuitar, disabled }) => {
  const stock = Number(item.stock_en_presentacion) || 0;
  const cantidad = Number(item.quantity_requested) || 0;
  const cantidadBase = Number(item.cantidad_base) || 0;
  const totalBase = cantidad * cantidadBase;
  const inputId = `rcat-qty-${item.product_variant_id}`;

  return (
    <div className={`rcat-sel${error ? ' rcat-sel--error' : ''}`}>
      <div className="rcat-sel__head">
        <div className="rcat-sel__info">
          <strong className="rcat-sel__name">{item.product_name}</strong>
          <span className="rcat-sel__meta">
            {item.product_code}
            {item.presentation_name ? ` · ${item.presentation_name}` : ''}
          </span>
        </div>
        <button
          type="button"
          className="rcat-sel__remove"
          title={`Quitar ${item.product_name}`}
          aria-label={`Quitar ${item.product_name}`}
          onClick={() => onQuitar(index)}
          disabled={disabled}
        >
          <Trash2 size={14} aria-hidden="true" />
        </button>
      </div>

      <div className="rcat-sel__qtyrow">
        <label className="rcat-sel__qtylabel" htmlFor={inputId}>
          Cantidad
        </label>
        <input
          id={inputId}
          type="number"
          className={`rcat-qty${error ? ' rcat-qty--invalid' : ''}`}
          step="0.01"
          min="0"
          max={stock}
          value={item.quantity_requested}
          onChange={(e) => onCantidad(index, e.target.value)}
          disabled={disabled}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${inputId}-error` : undefined}
        />
        <span className="rcat-sel__hint">
          máx {stock.toFixed(2)}
          {cantidadBase > 0 &&
            ` · = ${totalBase.toFixed(2)} ${item.unidad_base || ''}`}
        </span>
      </div>

      {error && (
        <small id={`${inputId}-error`} className="rcat-field-error" role="alert">
          {error}
        </small>
      )}
    </div>
  );
};

export default ModalRemitoCatalogo;
