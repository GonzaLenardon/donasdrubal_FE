import { useState } from 'react';
import { Modal, Button, Form, Alert } from 'react-bootstrap';

const hoyISO = () => new Date().toISOString().slice(0, 10);

const round4 = (n) => Math.round(n * 10000) / 10000;

/**
 * Modal para agregar / editar el descuento particular de un producto
 * dentro de la pestaña Precios del cliente.
 *
 * Props:
 *  - fila:  fila de la lista de precios (product_id, producto, precio_lista,
 *           descuento_id/descuento_tipo/descuento_valor/descuento_desde/hasta)
 *  - onClose: cierra el modal
 *  - onSave(payload): promise; lanza error si falla (el modal lo muestra)
 */
const ModalDescuentoCliente = ({ fila, onClose, onSave }) => {
  const esEdicion = Boolean(fila?.descuento_id);
  const [form, setForm] = useState({
    discount_type: fila?.descuento_tipo || 'PERCENTAGE',
    discount_value:
      fila?.descuento_valor != null ? String(fila.descuento_valor) : '',
    valid_from: fila?.descuento_desde || hoyISO(),
    valid_to: fila?.descuento_hasta || '',
  });
  const [errors, setErrors] = useState({});
  const [apiError, setApiError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const precioLista = Number(fila?.precio_lista) || 0;
  const valor = Number(form.discount_value);
  const precioFinal =
    Number.isFinite(valor) && valor > 0
      ? form.discount_type === 'PERCENTAGE'
        ? round4(precioLista * (1 - Math.min(valor, 100) / 100))
        : round4(Math.max(precioLista - valor, 0))
      : null;

  const validate = () => {
    const newErrors = {};
    if (!Number.isFinite(valor) || valor <= 0) {
      newErrors.discount_value = 'El valor debe ser un número mayor a 0';
    } else if (form.discount_type === 'PERCENTAGE' && valor > 100) {
      newErrors.discount_value = 'El porcentaje no puede superar el 100%';
    }
    if (!form.valid_from) {
      newErrors.valid_from = 'La fecha desde es obligatoria';
    }
    if (form.valid_to && form.valid_from && form.valid_to < form.valid_from) {
      newErrors.valid_to = 'La fecha hasta no puede ser anterior a la fecha desde';
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;
    try {
      setIsSubmitting(true);
      setApiError('');
      await onSave({
        ...(esEdicion ? { id: fila.descuento_id } : {}),
        discount_type: form.discount_type,
        discount_value: valor,
        valid_from: form.valid_from,
        valid_to: form.valid_to || null,
      });
      onClose();
    } catch (err) {
      console.error('Error al guardar descuento:', err);
      setApiError(
        err.response?.data?.message || 'No se pudo guardar el descuento.',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal show onHide={onClose} centered>
      <Modal.Header closeButton>
        <Modal.Title>
          {esEdicion ? 'Editar Descuento' : 'Nuevo Descuento'}
          {fila?.producto ? ` — ${fila.producto}` : ''}
        </Modal.Title>
      </Modal.Header>
      <Form onSubmit={handleSubmit}>
        <Modal.Body>
          {apiError && (
            <Alert variant="danger" className="py-2" style={{ fontSize: 13 }}>
              <i className="bi bi-exclamation-circle me-1"></i>
              {apiError}
            </Alert>
          )}

          <Form.Group className="mb-3">
            <Form.Label>Tipo *</Form.Label>
            <Form.Select
              value={form.discount_type}
              onChange={(e) =>
                setForm({ ...form, discount_type: e.target.value })
              }
              disabled={isSubmitting}
            >
              <option value="PERCENTAGE">Porcentaje (%)</option>
              <option value="FIXED">Fijo por unidad base</option>
            </Form.Select>
          </Form.Group>

          <Form.Group className="mb-3">
            <Form.Label>
              Valor *{' '}
              <small className="text-muted">
                ({form.discount_type === 'PERCENTAGE' ? '%' : 'por u. base'})
              </small>
            </Form.Label>
            <Form.Control
              type="number"
              step="0.01"
              min="0.01"
              placeholder={form.discount_type === 'PERCENTAGE' ? '10' : '0.50'}
              value={form.discount_value}
              onChange={(e) => setForm({ ...form, discount_value: e.target.value })}
              isInvalid={!!errors.discount_value}
              disabled={isSubmitting}
            />
            <Form.Control.Feedback type="invalid">
              {errors.discount_value}
            </Form.Control.Feedback>
          </Form.Group>

          <div className="row g-2">
            <div className="col-6">
              <Form.Group className="mb-3">
                <Form.Label>Desde *</Form.Label>
                <Form.Control
                  type="date"
                  value={form.valid_from}
                  onChange={(e) => setForm({ ...form, valid_from: e.target.value })}
                  isInvalid={!!errors.valid_from}
                  disabled={isSubmitting}
                />
                <Form.Control.Feedback type="invalid">
                  {errors.valid_from}
                </Form.Control.Feedback>
              </Form.Group>
            </div>
            <div className="col-6">
              <Form.Group className="mb-3">
                <Form.Label>Hasta</Form.Label>
                <Form.Control
                  type="date"
                  value={form.valid_to}
                  onChange={(e) => setForm({ ...form, valid_to: e.target.value })}
                  isInvalid={!!errors.valid_to}
                  disabled={isSubmitting}
                />
                <Form.Control.Feedback type="invalid">
                  {errors.valid_to}
                </Form.Control.Feedback>
              </Form.Group>
            </div>
          </div>

          <Alert variant="info" className="mb-0" style={{ fontSize: 13 }}>
            Precio lista: <strong>{precioLista.toFixed(4)}</strong>
            {precioFinal != null && (
              <>
                {' '}
                → precio final: <strong>{precioFinal.toFixed(4)}</strong>
              </>
            )}
            . El precio se aplica a las cotizaciones futuras; lo ya facturado no
            cambia.
          </Alert>
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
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

export default ModalDescuentoCliente;
