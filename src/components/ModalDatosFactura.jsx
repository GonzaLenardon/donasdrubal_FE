import { useState } from 'react';
import { Modal, Button, Form, Row, Col } from 'react-bootstrap';
import { actualizarDatosFactura } from '../api/facturas';

/**
 * Edita los datos de comprobante de una factura existente:
 * número, CUIT, total externo (facturado en el sistema externo),
 * fecha y notas. `total_calculado` nunca se edita (lo calcula el sistema).
 * Cargar el número pasa la factura a EMITIDA; quitarlo vuelve a SIMULADA.
 */
const ModalDatosFactura = ({ factura, onClose, onSave }) => {
  const [form, setForm] = useState({
    numero: factura.numero || '',
    cuit_cliente: factura.cuit_cliente || '',
    total_externo:
      factura.total_externo != null ? String(factura.total_externo) : '',
    fecha: factura.fecha || '',
    notas: factura.notas || '',
  });
  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const validate = () => {
    const newErrors = {};
    if (form.numero && form.numero.trim().length > 20) {
      newErrors.numero = 'Máximo 20 caracteres';
    }
    if (form.cuit_cliente && form.cuit_cliente.trim().length > 20) {
      newErrors.cuit_cliente = 'Máximo 20 caracteres';
    }
    if (form.total_externo !== '') {
      const n = Number(form.total_externo);
      if (!Number.isFinite(n) || n < 0) {
        newErrors.total_externo = 'Importe inválido';
      }
    }
    if (!form.fecha) newErrors.fecha = 'La fecha es obligatoria';
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;
    try {
      setIsSubmitting(true);
      await actualizarDatosFactura(factura.id, {
        numero: form.numero.trim() || null,
        cuit_cliente: form.cuit_cliente.trim() || null,
        total_externo: form.total_externo === '' ? null : Number(form.total_externo),
        fecha: form.fecha,
        notas: form.notas.trim() || null,
      });
      onSave();
    } catch (error) {
      console.error('Error al actualizar datos de la factura:', error);
      window.alert(
        error.response?.data?.message || 'No se pudieron actualizar los datos',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal show onHide={onClose} centered size="lg">
      <Modal.Header closeButton>
        <Modal.Title>
          Editar datos — Factura {factura.numero || `#${factura.id}`}
        </Modal.Title>
      </Modal.Header>
      <Form onSubmit={handleSubmit}>
        <Modal.Body>
          <p className="text-muted small">
            El total calculado por el sistema es{' '}
            <strong>
              {factura.total_calculado != null
                ? Number(factura.total_calculado).toFixed(2)
                : '—'}
            </strong>{' '}
            y no se puede editar. Cargue el número de comprobante emitido en el
            sistema externo para marcar la factura como EMITIDA.
          </p>
          <Row className="mb-3">
            <Col md={4}>
              <Form.Label>N° Factura</Form.Label>
              <Form.Control
                type="text"
                maxLength={20}
                placeholder="Vacío = simulada"
                value={form.numero}
                onChange={(e) => setForm({ ...form, numero: e.target.value })}
                isInvalid={!!errors.numero}
              />
              <Form.Control.Feedback type="invalid">
                {errors.numero}
              </Form.Control.Feedback>
            </Col>
            <Col md={4}>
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
            <Col md={4}>
              <Form.Label>Total externo</Form.Label>
              <Form.Control
                type="number"
                step="0.01"
                min="0"
                placeholder="Facturado en el sistema externo"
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
          </Row>
          <Row className="mb-3">
            <Col md={4}>
              <Form.Label>Fecha *</Form.Label>
              <Form.Control
                type="date"
                value={form.fecha}
                onChange={(e) => setForm({ ...form, fecha: e.target.value })}
                isInvalid={!!errors.fecha}
              />
              <Form.Control.Feedback type="invalid">
                {errors.fecha}
              </Form.Control.Feedback>
            </Col>
            <Col md={8}>
              <Form.Label>Notas</Form.Label>
              <Form.Control
                type="text"
                placeholder="Opcional"
                value={form.notas}
                onChange={(e) => setForm({ ...form, notas: e.target.value })}
              />
            </Col>
          </Row>
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" variant="primary" disabled={isSubmitting}>
            {isSubmitting ? 'Guardando...' : 'Guardar cambios'}
          </Button>
        </Modal.Footer>
      </Form>
    </Modal>
  );
};

export default ModalDatosFactura;
