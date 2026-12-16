import { useState, useRef, useEffect } from 'react';
import { Modal, Button, Form } from 'react-bootstrap';
import { createPortal } from 'react-dom';

const normalizar = (value) =>
  String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

const VariantSearch = ({
  variantes,
  value,
  onSelect,
  isInvalid,
  errorText,
}) => {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [highlightIndex, setHighlightIndex] = useState(-1);
  const [resultsPosition, setResultsPosition] = useState(null);
  const wrapperRef = useRef(null);
  const inputRef = useRef(null);
  const resultsRef = useRef(null);

  const selectedVariant = variantes.find((v) => v.id === value);
  const normalizedQuery = normalizar(query.trim());

  const filtered = normalizedQuery
    ? variantes.filter((v) => {
        const searchFields = [
          v.producto?.nombre,
          v.producto?.codigo,
          v.producto?.brand?.nombre,
          v.producto?.rubro?.nombre,
          v.producto?.subrubro?.nombre,
          v.codigo,
          v.presentacion?.nombre,
        ];
        return searchFields.some((field) =>
          normalizar(field).includes(normalizedQuery),
        );
      })
    : [];

  useEffect(() => {
    if (!open) return undefined;

    const updateResultsPosition = () => {
      const input = inputRef.current;
      if (!input) return;

      const rect = input.getBoundingClientRect();
      const viewportPadding = 8;
      const gap = 4;
      const availableAbove = Math.max(0, rect.top - viewportPadding);
      const availableBelow = Math.max(
        0,
        window.innerHeight - rect.bottom - viewportPadding,
      );
      const openAbove = availableBelow < 180 && availableAbove > availableBelow;
      const availableSpace = openAbove ? availableAbove : availableBelow;
      const maxHeight = Math.max(1, Math.min(320, availableSpace - gap));
      const width = Math.min(rect.width, window.innerWidth - viewportPadding * 2);
      const left = Math.min(
        Math.max(rect.left, viewportPadding),
        window.innerWidth - width - viewportPadding,
      );

      setResultsPosition({
        top: openAbove ? rect.top - maxHeight - gap : rect.bottom + gap,
        left,
        width,
        maxHeight,
        openAbove,
      });
    };

    updateResultsPosition();
    document.addEventListener('scroll', updateResultsPosition, true);
    window.addEventListener('resize', updateResultsPosition);
    window.visualViewport?.addEventListener('resize', updateResultsPosition);

    return () => {
      document.removeEventListener('scroll', updateResultsPosition, true);
      window.removeEventListener('resize', updateResultsPosition);
      window.visualViewport?.removeEventListener('resize', updateResultsPosition);
    };
  }, [open, query, filtered.length]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      const clickedInsideInput =
        wrapperRef.current && wrapperRef.current.contains(e.target);
      const clickedInsideResults =
        resultsRef.current && resultsRef.current.contains(e.target);
      if (!clickedInsideInput && !clickedInsideResults) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    const highlightedItem = resultsRef.current?.querySelector(
      '.cmp-search-item.selected',
    );
    highlightedItem?.scrollIntoView({ block: 'nearest' });
  }, [highlightIndex]);

  const handleKeyDown = (e) => {
    if (!open) return;
    if (e.key === 'Escape') {
      setOpen(false);
      setHighlightIndex(-1);
      return;
    }
    if (filtered.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightIndex((prev) => (prev < filtered.length - 1 ? prev + 1 : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightIndex((prev) => (prev > 0 ? prev - 1 : filtered.length - 1));
    } else if (e.key === 'Enter' && highlightIndex >= 0) {
      e.preventDefault();
      onSelect(filtered[highlightIndex].id);
      setQuery('');
      setOpen(false);
      setHighlightIndex(-1);
    }
  };

  const getLabel = (v) => `${v.producto?.nombre || ''} - ${v.presentacion?.nombre || ''}`;
  const showResults = open && (filtered.length > 0 || query.trim());

  const renderResults = () => {
    if (!showResults || !resultsPosition) return null;

    return createPortal(
      <div
        ref={resultsRef}
        className={`cmp-search-results ${
          resultsPosition.openAbove ? 'cmp-search-results--above' : ''
        }`}
        style={{
          top: resultsPosition.top,
          left: resultsPosition.left,
          width: resultsPosition.width,
          maxHeight: resultsPosition.maxHeight,
        }}
      >
        {filtered.length > 0 ? (
          filtered.map((v, idx) => (
            <div
              key={v.id}
              className={`cmp-search-item ${idx === highlightIndex ? 'selected' : ''}`}
              onClick={() => {
                onSelect(v.id);
                setQuery('');
                setOpen(false);
                setHighlightIndex(-1);
              }}
            >
              {getLabel(v)}
            </div>
          ))
        ) : (
          <div className="cmp-search-no-results">Sin resultados</div>
        )}
      </div>,
      document.body,
    );
  };

  return (
    <div className="cmp-search-wrapper" ref={wrapperRef}>
      <Form.Control
        ref={inputRef}
        size="sm"
        className="cmp-compact-input"
        placeholder="Buscar producto..."
        value={selectedVariant ? getLabel(selectedVariant) : query}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
          setHighlightIndex(-1);
        }}
        onFocus={() => {
          if (selectedVariant) {
            setQuery(getLabel(selectedVariant));
            onSelect('');
          }
          setOpen(true);
          setTimeout(() => inputRef.current?.select(), 0);
        }}
        onKeyDown={handleKeyDown}
        isInvalid={isInvalid}
      />
      {isInvalid && (
        <div className="invalid-feedback" style={{ display: 'block', fontSize: 11 }}>
          {errorText}
        </div>
      )}
      {renderResults()}
    </div>
  );
};

const ModalCompras = ({
  proveedores,
  depositos,
  variantes,
  onClose,
  onSave,
}) => {
  const [form, setForm] = useState({
    provider_id: '',
    warehouse_id: '',
    purchase_date: new Date().toISOString().split('T')[0],
    notes: '',
    items: [],
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errors, setErrors] = useState({});

  const addItem = () => {
    setForm({
      ...form,
      items: [
        ...form.items,
        {
          product_variant_id: '',
          quantity: '',
          lotes: [{ lot_number: '', quantity: '', expiration_date: '' }],
          destinos: [{ warehouse_id: form.warehouse_id || '', quantity: '' }],
        },
      ],
    });
  };

  const removeItem = (index) => {
    setForm({ ...form, items: form.items.filter((_, i) => i !== index) });
  };

  const updateItem = (index, field, value) => {
    const newItems = [...form.items];
    newItems[index] = { ...newItems[index], [field]: value };
    if (field === 'quantity') {
      if (newItems[index].lotes.length > 0) {
        newItems[index].lotes[0].quantity = value;
      }
      if (newItems[index].destinos.length === 1) {
        newItems[index].destinos[0].quantity = value;
      }
    }
    setForm({ ...form, items: newItems });
  };

  const updateLote = (itemIndex, loteIndex, field, value) => {
    const newItems = [...form.items];
    newItems[itemIndex].lotes[loteIndex] = {
      ...newItems[itemIndex].lotes[loteIndex],
      [field]: value,
    };
    setForm({ ...form, items: newItems });
  };

  const addDestino = (itemIndex) => {
    const newItems = [...form.items];
    newItems[itemIndex].destinos = [
      ...newItems[itemIndex].destinos,
      { warehouse_id: '', quantity: '' },
    ];
    setForm({ ...form, items: newItems });
  };

  const removeDestino = (itemIndex, destinoIndex) => {
    const newItems = [...form.items];
    newItems[itemIndex].destinos = newItems[itemIndex].destinos.filter(
      (_, i) => i !== destinoIndex,
    );
    setForm({ ...form, items: newItems });
  };

  const updateDestino = (itemIndex, destinoIndex, field, value) => {
    const newItems = [...form.items];
    newItems[itemIndex].destinos[destinoIndex] = {
      ...newItems[itemIndex].destinos[destinoIndex],
      [field]: value,
    };
    setForm({ ...form, items: newItems });
  };

  const getDistribuido = (item) =>
    item.destinos.reduce((sum, d) => sum + (parseFloat(d.quantity) || 0), 0);

  const getConversion = (item) => {
    const variant = variantes.find((v) => v.id === parseInt(item.product_variant_id));
    if (!variant?.presentacion?.cantidad_base) return null;
    const qty = parseFloat(item.quantity) || 0;
    const unidad = variant.presentacion.unidadBase?.nombre || '';
    return `= ${(qty * parseFloat(variant.presentacion.cantidad_base)).toFixed(2)} ${unidad}`;
  };

  const getVariantName = (id) => {
    const v = variantes.find((v) => v.id === parseInt(id));
    if (!v) return '';
    return `${v.producto?.nombre || ''} - ${v.presentacion?.nombre || ''}`;
  };

  const validate = () => {
    const newErrors = {};
    if (!form.provider_id) newErrors.provider_id = 'Seleccione un proveedor';
    if (!form.purchase_date) newErrors.purchase_date = 'La fecha es requerida';
    if (form.items.length === 0) newErrors.items = 'Agregue al menos un ítem';
    form.items.forEach((item, i) => {
      if (!item.product_variant_id)
        newErrors[`item_${i}_product`] = 'Seleccione un producto';
      if (!item.quantity || parseFloat(item.quantity) <= 0)
        newErrors[`item_${i}_quantity`] = 'Cantidad inválida';
      const lote = item.lotes[0];
      if (!lote?.lot_number)
        newErrors[`item_${i}_lote_number`] = 'Nro de lote requerido';
      if (item.destinos.length === 0) {
        newErrors[`item_${i}_destinos`] = 'Agregue al menos un destino';
      } else {
        const distribuido = getDistribuido(item);
        const total = parseFloat(item.quantity) || 0;
        if (Math.abs(distribuido - total) > 0.01) {
          newErrors[`item_${i}_destinos`] =
            `La suma de destinos (${distribuido}) debe igual la cantidad (${total})`;
        }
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
      await onSave({
        ...form,
        provider_id: parseInt(form.provider_id),
        warehouse_id: form.warehouse_id ? parseInt(form.warehouse_id) : null,
        items: form.items.map((item) => ({
          ...item,
          product_variant_id: parseInt(item.product_variant_id),
          quantity: parseFloat(item.quantity),
          lotes: item.lotes
            .filter((l) => l.lot_number)
            .map((l) => ({ ...l, quantity: parseFloat(item.quantity) })),
          destinos: item.destinos.map((d) => ({
            warehouse_id: parseInt(d.warehouse_id),
            quantity: parseFloat(d.quantity),
          })),
        })),
      });
    } catch (error) {
      console.error('Error al guardar:', error);
    } finally {
      setIsSubmitting(false);
    }
  };

  const variantesActivas = variantes.filter((v) => v.activo && v.producto?.activo);

  return (
    <Modal
      show
      onHide={onClose}
      centered
      scrollable
      size="xl"
      className="cmp-modal-overlay"
      backdropClassName="cmp-modal-backdrop"
      dialogClassName="cmp-modal-wide"
    >
      <Modal.Header closeButton className="cmp-modal-header">
        <Modal.Title>
          <i className="bi bi-bag-plus me-2"></i>Nueva Compra
        </Modal.Title>
      </Modal.Header>
      <Form onSubmit={handleSubmit}>
        <Modal.Body className="cmp-modal-body">
          <div className="cmp-section cmp-section-header">
            <div className="cmp-section-title">
              <i className="bi bi-file-earmark-text"></i>
              Datos de la compra
            </div>
            <div className="cmp-header-grid">
              <div>
                <label className="cmp-label">Proveedor *</label>
                <Form.Select
                  size="sm"
                  className="cmp-compact-select"
                  value={form.provider_id}
                  onChange={(e) => setForm({ ...form, provider_id: e.target.value })}
                  isInvalid={!!errors.provider_id}
                >
                  <option value="">Seleccionar</option>
                  {proveedores.map((p) => (
                    <option key={p.id} value={p.id}>{p.nombre}</option>
                  ))}
                </Form.Select>
                <Form.Control.Feedback type="invalid">{errors.provider_id}</Form.Control.Feedback>
              </div>
              <div>
                <label className="cmp-label">Fecha *</label>
                <Form.Control
                  size="sm"
                  className="cmp-compact-input"
                  type="date"
                  value={form.purchase_date}
                  onChange={(e) => setForm({ ...form, purchase_date: e.target.value })}
                  isInvalid={!!errors.purchase_date}
                />
                <Form.Control.Feedback type="invalid">{errors.purchase_date}</Form.Control.Feedback>
              </div>
              <div>
                <label className="cmp-label">Depósito default</label>
                <Form.Select
                  size="sm"
                  className="cmp-compact-select"
                  value={form.warehouse_id}
                  onChange={(e) => setForm({ ...form, warehouse_id: e.target.value })}
                >
                  <option value="">Seleccionar</option>
                  {depositos.map((d) => (
                    <option key={d.id} value={d.id}>{d.nombre} ({d.codigo})</option>
                  ))}
                </Form.Select>
              </div>
              <div>
                <label className="cmp-label">Notas</label>
                <Form.Control
                  size="sm"
                  className="cmp-compact-input"
                  type="text"
                  placeholder="Observaciones..."
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                />
              </div>
            </div>
          </div>

          <div className="cmp-section cmp-section-items">
            <div className="cmp-section-title">
              <i className="bi bi-box-seam"></i>
              Ítems de compra
              {form.items.length > 0 && (
                <span className="cmp-badge-count">{form.items.length}</span>
              )}
              <Button variant="success" size="sm" className="ms-auto" onClick={addItem}>
                <i className="bi bi-plus-lg me-1"></i>Agregar
              </Button>
            </div>

            {errors.items && (
              <div className="text-danger mb-2" style={{ fontSize: 12 }}>{errors.items}</div>
            )}

            {form.items.length === 0 ? (
              <div className="cmp-empty-state">
                <i className="bi bi-inbox"></i>
                <p>Sin ítems cargados</p>
                <small>Hacé clic en "Agregar" para cargar productos</small>
              </div>
            ) : (
              <>
                <div className="cmp-items-table-header">
                  <span className="cmp-col-num">#</span>
                  <span className="cmp-col-producto">Producto - Presentación</span>
                  <span className="cmp-col-lote">Lote</span>
                  <span className="cmp-col-cantidad">Cantidad</span>
                  <span className="cmp-col-vencimiento">Vencimiento</span>
                  <span className="cmp-col-accion"></span>
                </div>

                {form.items.map((item, i) => {
                  const conversion = getConversion(item);
                  return (
                    <div key={i} className="cmp-items-row">
                      <span className="cmp-col-num">
                        <span className="cmp-row-num">{i + 1}</span>
                      </span>
                      <span className="cmp-col-producto">
                        <VariantSearch
                          variantes={variantesActivas}
                          value={parseInt(item.product_variant_id) || ''}
                          onSelect={(id) => updateItem(i, 'product_variant_id', id)}
                          isInvalid={!!errors[`item_${i}_product`]}
                          errorText={errors[`item_${i}_product`]}
                        />
                      </span>
                      <span className="cmp-col-lote">
                        <Form.Control
                          size="sm"
                          className="cmp-compact-input"
                          type="text"
                          placeholder="LP-001"
                          value={item.lotes[0]?.lot_number || ''}
                          onChange={(e) => updateLote(i, 0, 'lot_number', e.target.value)}
                          isInvalid={!!errors[`item_${i}_lote_number`]}
                        />
                      </span>
                      <span className="cmp-col-cantidad">
                        <Form.Control
                          size="sm"
                          className="cmp-compact-input"
                          type="number"
                          step="0.01"
                          placeholder="0"
                          value={item.quantity}
                          onChange={(e) => updateItem(i, 'quantity', e.target.value)}
                          isInvalid={!!errors[`item_${i}_quantity`]}
                        />
                        {conversion && <small className="cmp-conversion">{conversion}</small>}
                      </span>
                      <span className="cmp-col-vencimiento">
                        <Form.Control
                          size="sm"
                          className="cmp-compact-input"
                          type="date"
                          value={item.lotes[0]?.expiration_date || ''}
                          onChange={(e) => updateLote(i, 0, 'expiration_date', e.target.value)}
                        />
                      </span>
                      <span className="cmp-col-accion">
                        <Button variant="outline-danger" size="sm" onClick={() => removeItem(i)}>
                          <i className="bi bi-trash"></i>
                        </Button>
                      </span>
                    </div>
                  );
                })}
              </>
            )}
          </div>

          {form.items.some((item) => item.product_variant_id && item.quantity) && (
            <div className="cmp-section cmp-section-destinos">
              <div className="cmp-section-title">
                <i className="bi bi-geo-alt"></i>
                Destinos de entrega
              </div>

              {form.items.map((item, i) => {
                const distribuido = getDistribuido(item);
                const total = parseFloat(item.quantity) || 0;
                const distOk = Math.abs(distribuido - total) < 0.01;
                const variantName = getVariantName(item.product_variant_id);

                if (!item.product_variant_id || !item.quantity) return null;

                return (
                  <div key={i} className="cmp-destino-group">
                    <div className="cmp-destino-group-header">
                      <span className="cmp-destino-item-num">{i + 1}</span>
                      <span className="cmp-destino-item-name">
                        {variantName}
                      </span>
                      <span className={`cmp-destino-status ${distOk ? 'cmp-destino-ok' : 'cmp-destino-pend'}`}>
                        {distOk ? (
                          <><i className="bi bi-check-circle-fill"></i> OK</>
                        ) : (
                          <><i className="bi bi-exclamation-triangle"></i> {distribuido}/{total}</>
                        )}
                      </span>
                      <Button
                        variant="outline-success"
                        size="sm"
                        className="ms-auto"
                        onClick={() => addDestino(i)}
                      >
                        <i className="bi bi-plus-lg"></i>
                      </Button>
                    </div>

                    {errors[`item_${i}_destinos`] && (
                      <div className="text-danger mb-1" style={{ fontSize: 11 }}>
                        {errors[`item_${i}_destinos`]}
                      </div>
                    )}

                    {item.destinos.map((dest, j) => (
                      <div key={j} className="cmp-destino-row">
                        <Form.Select
                          size="sm"
                          className="cmp-compact-select"
                          value={dest.warehouse_id}
                          onChange={(e) => updateDestino(i, j, 'warehouse_id', e.target.value)}
                        >
                          <option value="">Depósito</option>
                          {depositos.map((d) => (
                            <option key={d.id} value={d.id}>{d.nombre}</option>
                          ))}
                        </Form.Select>
                        <Form.Control
                          size="sm"
                          className="cmp-compact-input"
                          type="number"
                          step="0.01"
                          placeholder="Cant."
                          value={dest.quantity}
                          onChange={(e) => updateDestino(i, j, 'quantity', e.target.value)}
                        />
                        {item.destinos.length > 1 && (
                          <Button
                            variant="outline-danger"
                            size="sm"
                            onClick={() => removeDestino(i, j)}
                          >
                            <i className="bi bi-x"></i>
                          </Button>
                        )}
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>
          )}
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button type="submit" variant="primary" disabled={isSubmitting}>
            {isSubmitting ? 'Guardando...' : 'Guardar Compra'}
          </Button>
        </Modal.Footer>
      </Form>
    </Modal>
  );
};

export default ModalCompras;