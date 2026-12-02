import { useState, useMemo } from 'react';
import { Modal, Button, Form, Row, Col } from 'react-bootstrap';
import { convertirPrefactura } from '../api/prefacturas';

const fechaHoy = () => {
  const d = new Date();
  const mes = String(d.getMonth() + 1).padStart(2, '0');
  const dia = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mes}-${dia}`;
};

/**
 * Convierte ítems RESERVADA de una prefactura en factura.
 * Selección parcial: por defecto todos los ítems reservados; el usuario
 * puede desmarcar los que no quiere convertir ahora (siguen RESERVADA).
 */
const ModalConvertirPrefactura = ({ prefactura, onClose, onSave }) => {
  const reservados = useMemo(
    () => (prefactura.items || []).filter((i) => i.estado === 'RESERVADA'),
    [prefactura],
  );

  const [seleccion, setSeleccion] = useState(() =>
    Object.fromEntries(reservados.map((i) => [i.id, true])),
  );
  const [form, setForm] = useState({
    fecha: prefactura.fecha || fechaHoy(),
    numero: '',
    cuit_cliente: prefactura.cliente?.cuil_cuit || '',
    total_externo: '',
    notas: '',
  });
  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const marcados = reservados.filter((i) => seleccion[i.id]);

  const totalSeleccionado = marcados.reduce(
    (acc, i) => acc + (Number(i.total) || 0),
    0,
  );

  const validate = () => {
    const newErrors = {};
    if (marcados.length === 0) {
      newErrors.items = 'Seleccione al menos un ítem para convertir';
    }
    if (!form.fecha) newErrors.fecha = 'La fecha es obligatoria';
    if (form.numero && form.numero.trim().length > 20) {
      newErrors.numero = 'Máximo 20 caracteres';
    }
    if (form.total_externo !== '') {
      const n = Number(form.total_externo);
      if (!Number.isFinite(n) || n < 0) {
        newErrors.total_externo = 'Importe inválido';
      }
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;
    try {
      setIsSubmitting(true);
      await convertirPrefactura(prefactura.id, {
        items: marcados.map((i) => i.id),
        fecha: form.fecha,
        numero: form.numero.trim() || null,
        cuit_cliente: form.cuit_cliente.trim() || null,
        total_externo: form.total_externo === '' ? null : Number(form.total_externo),
        notas: form.notas.trim() || null,
      });
      onSave();
    } catch (error) {
      console.error('Error al convertir prefactura:', error);
      window.alert(
        error.response?.data?.message || 'No se pudo convertir la prefactura',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  if (reservados.length === 0) {
    return (
      <Modal show onHide={onClose} centered>
        <Modal.Header closeButton>
          <Modal.Title>Convertir prefactura</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <p className="mb-0 text-muted">
            Esta prefactura no tiene ítems reservados para convertir.
          </p>
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={onClose}>
            Cerrar
          </Button>
        </Modal.Footer>
      </Modal>
    );
  }

  return (
    <Modal show onHide={onClose} centered size="lg">
      <Modal.Header closeButton>
        <Modal.Title>
          Convertir prefactura #{prefactura.id} a factura
        </Modal.Title>
      </Modal.Header>
      <Form onSubmit={handleSubmit}>
        <Modal.Body>
          <h6 className="mb-2">Ítems reservados</h6>
          <div className="table-responsive mb-3">
            <table className="table table-sm align-middle mb-0">
              <thead>
                <tr>
                  <th style={{ width: '36px' }}></th>
                  <th>Remito</th>
                  <th>Producto</th>
                  <th>Presentación</th>
                  <th className="text-end">Cantidad</th>
                  <th className="text-end">Total</th>
                </tr>
              </thead>
              <tbody>
                {reservados.map((item) => (
                  <tr
                    key={item.id}
                    className={seleccion[item.id] ? 'table-light' : ''}
                  >
                    <td>
                      <Form.Check
                        type="checkbox"
                        checked={Boolean(seleccion[item.id])}
                        onChange={() =>
                          setSeleccion((prev) => ({
                            ...prev,
                            [item.id]: !prev[item.id],
                          }))
                        }
                      />
                    </td>
                    <td>
                      <strong>
                        {item.itemRemito?.remito?.remito_number ||
                          `#${item.itemRemito?.remito_id}`}
                      </strong>
                    </td>
                    <td>{item.itemRemito?.variante?.producto?.nombre || '—'}</td>
                    <td>
                      {item.itemRemito?.variante?.presentacion?.nombre || '—'}
                    </td>
                    <td className="text-end">
                      {Number(item.cantidad_base || 0).toFixed(2)}
                    </td>
                    <td className="text-end">
                      {Number(item.total || 0).toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={4} className="text-end">
                    Seleccionado ({marcados.length}/{reservados.length})
                  </td>
                  <td className="text-end">
                    {marcados
                      .reduce((a, i) => a + (Number(i.cantidad_base) || 0), 0)
                      .toFixed(2)}
                  </td>
                  <td className="text-end">
                    <strong>{totalSeleccionado.toFixed(2)}</strong>
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
          {errors.items && (
            <div className="text-danger small mb-2">{errors.items}</div>
          )}

          <h6 className="mb-2">Datos del comprobante</h6>
          <Row className="mb-2">
            <Col md={3}>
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
            <Col md={3}>
              <Form.Label>N° Factura</Form.Label>
              <Form.Control
                type="text"
                maxLength={20}
                placeholder="Opcional"
                value={form.numero}
                onChange={(e) => setForm({ ...form, numero: e.target.value })}
                isInvalid={!!errors.numero}
              />
              <Form.Control.Feedback type="invalid">
                {errors.numero}
              </Form.Control.Feedback>
            </Col>
            <Col md={3}>
              <Form.Label>CUIT cliente</Form.Label>
              <Form.Control
                type="text"
                maxLength={20}
                placeholder="Opcional"
                value={form.cuit_cliente}
                onChange={(e) =>
                  setForm({ ...form, cuit_cliente: e.target.value })
                }
              />
            </Col>
            <Col md={3}>
              <Form.Label>Total externo</Form.Label>
              <Form.Control
                type="number"
                step="0.01"
                min="0"
                placeholder="Opcional"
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
          <Row>
            <Col md={12}>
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
            {isSubmitting
              ? 'Convirtiendo...'
              : `Convertir ${marcados.length} ítem${
                  marcados.length !== 1 ? 's' : ''
                }`}
          </Button>
        </Modal.Footer>
      </Form>
    </Modal>
  );
};

export default ModalConvertirPrefactura;
