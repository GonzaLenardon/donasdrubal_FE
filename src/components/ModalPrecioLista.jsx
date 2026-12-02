import { useState, useEffect, useMemo } from 'react';
import { Modal, Button, Form, Alert } from 'react-bootstrap';
import { allVariants } from '../api/productVariants';

const hoy = () => new Date().toISOString().slice(0, 10);

const ModalPrecioLista = ({ lista, precio, onClose, onSave }) => {
  const [variantes, setVariantes] = useState([]);
  const [busqueda, setBusqueda] = useState('');
  const [form, setForm] = useState({
    product_variant_id: '',
    precio_neto: '',
    valid_from: hoy(),
    valid_to: '',
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errors, setErrors] = useState({});

  useEffect(() => {
    const cargar = async () => {
      try {
        const res = await allVariants();
        const data = (res.data || []).filter(
          (v) => v.activo && v.producto?.activo,
        );
        setVariantes(data);
      } catch (error) {
        console.error('Error al cargar variantes:', error);
      }
    };
    cargar();
  }, []);

  useEffect(() => {
    if (precio) {
      setForm({
        id: precio.id,
        product_variant_id: precio.product_variant_id || '',
        precio_neto:
          precio.precio_neto != null ? String(precio.precio_neto) : '',
        valid_from: precio.valid_from || '',
        valid_to: precio.valid_to || '',
      });
    }
  }, [precio]);

  const labelVariante = (v) =>
    `${v.producto?.nombre || '?'} — ${v.presentacion?.nombre || 'sin presentación'}${
      v.codigo ? ` (${v.codigo})` : ''
    }`;

  const variantesFiltradas = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    if (!q) return variantes;
    return variantes.filter((v) =>
      labelVariante(v).toLowerCase().includes(q),
    );
  }, [variantes, busqueda]);

  const validate = () => {
    const newErrors = {};
    if (!precio?.id && !form.product_variant_id) {
      newErrors.product_variant_id = 'Seleccione el producto/presentación';
    }
    const precioNum = Number(form.precio_neto);
    if (!Number.isFinite(precioNum) || precioNum <= 0) {
      newErrors.precio_neto = 'Ingrese un precio mayor a 0';
    }
    if (!form.valid_from) {
      newErrors.valid_from = 'La fecha desde es obligatoria';
    }
    if (form.valid_to && form.valid_from && form.valid_to < form.valid_from) {
      newErrors.valid_to = 'No puede ser anterior a la fecha desde';
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;
    try {
      setIsSubmitting(true);
      const data = {
        ...form,
        product_variant_id: Number(form.product_variant_id),
        precio_neto: Number(form.precio_neto),
        valid_to: form.valid_to || null,
      };
      if (precio?.id) {
        delete data.product_variant_id; // la variante no se cambia al editar
      }
      await onSave(data);
    } catch (error) {
      console.error('Error al guardar precio:', error);
    } finally {
      setIsSubmitting(false);
    }
  };

  const esEdicion = Boolean(precio?.id);

  return (
    <Modal show onHide={onClose} centered>
      <Modal.Header closeButton>
        <Modal.Title>
          {esEdicion ? 'Editar Precio' : 'Nuevo Precio'} — {lista?.nombre} (
          {lista?.moneda})
        </Modal.Title>
      </Modal.Header>
      <Form onSubmit={handleSubmit}>
        <Modal.Body>
          <Form.Group className="mb-3">
            <Form.Label>Producto / Presentación *</Form.Label>
            {!esEdicion && (
              <Form.Control
                type="text"
                placeholder="Buscar producto..."
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                className="mb-2"
              />
            )}
            <Form.Select
              value={form.product_variant_id}
              onChange={(e) =>
                setForm({ ...form, product_variant_id: e.target.value })
              }
              isInvalid={!!errors.product_variant_id}
              disabled={esEdicion}
            >
              {esEdicion ? (
                <option value={form.product_variant_id}>
                  {labelVariante(precio?.variante || {})}
                </option>
              ) : (
                <>
                  <option value="">Seleccione...</option>
                  {variantesFiltradas.map((v) => (
                    <option key={v.id} value={v.id}>
                      {labelVariante(v)}
                    </option>
                  ))}
                </>
              )}
            </Form.Select>
            <Form.Control.Feedback type="invalid">
              {errors.product_variant_id}
            </Form.Control.Feedback>
          </Form.Group>

          <Form.Group className="mb-3">
            <Form.Label>
              Precio neto por unidad base ({lista?.moneda}) *
            </Form.Label>
            <Form.Control
              type="number"
              step="0.0001"
              min="0.0001"
              placeholder="Ej: 0.1234"
              value={form.precio_neto}
              onChange={(e) => setForm({ ...form, precio_neto: e.target.value })}
              isInvalid={!!errors.precio_neto}
            />
            <Form.Control.Feedback type="invalid">
              {errors.precio_neto}
            </Form.Control.Feedback>
            <Form.Text className="text-muted">
              Es el precio de 1 litro/kg (unidad base), sin IVA.
            </Form.Text>
          </Form.Group>

          <div className="row">
            <Form.Group className="col-md-6 mb-3">
              <Form.Label>Vigente desde *</Form.Label>
              <Form.Control
                type="date"
                value={form.valid_from}
                onChange={(e) => setForm({ ...form, valid_from: e.target.value })}
                isInvalid={!!errors.valid_from}
              />
              <Form.Control.Feedback type="invalid">
                {errors.valid_from}
              </Form.Control.Feedback>
            </Form.Group>
            <Form.Group className="col-md-6 mb-3">
              <Form.Label>Vigente hasta</Form.Label>
              <Form.Control
                type="date"
                value={form.valid_to}
                onChange={(e) => setForm({ ...form, valid_to: e.target.value })}
                isInvalid={!!errors.valid_to}
              />
              <Form.Control.Feedback type="invalid">
                {errors.valid_to}
              </Form.Control.Feedback>
              <Form.Text className="text-muted">
                Vacío = sin vencimiento.
              </Form.Text>
            </Form.Group>
          </div>

          <Alert variant="warning" className="mb-0" style={{ fontSize: 13 }}>
            No puede haber dos precios activos que se solapen para el mismo
            producto/presentación en esta lista.
          </Alert>
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" variant="primary" disabled={isSubmitting}>
            {isSubmitting ? 'Guardando...' : 'Guardar'}
          </Button>
        </Modal.Footer>
      </Form>
    </Modal>
  );
};

export default ModalPrecioLista;
