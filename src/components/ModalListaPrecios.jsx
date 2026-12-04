import { useState, useEffect } from 'react';
import { Modal, Button, Form, Alert } from 'react-bootstrap';

const ModalListaPrecios = ({ lista, onClose, onSave }) => {
  const [form, setForm] = useState({
    nombre: '',
    moneda: 'USD',
    activo: true,
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errors, setErrors] = useState({});

  useEffect(() => {
    if (lista) {
      setForm({
        id: lista.id,
        nombre: lista.nombre || '',
        moneda: lista.moneda || 'USD',
        activo: lista.activo ?? true,
      });
    }
  }, [lista]);

  const validate = () => {
    const newErrors = {};
    if (!form.nombre?.trim()) newErrors.nombre = 'El nombre es requerido';
    if (!/^[A-Za-z]{3}$/.test(form.moneda?.trim() || '')) {
      newErrors.moneda = 'Código de moneda de 3 letras (ej. USD)';
    }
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
        nombre: form.nombre.trim(),
        moneda: form.moneda.trim().toUpperCase(),
      });
    } catch (error) {
      console.error('Error al guardar lista:', error);
    } finally {
      setIsSubmitting(false);
    }
  };

  const tienePrecios = Boolean(lista?.id) && (lista?.precios_count ?? 0) > 0;

  return (
    <Modal show onHide={onClose} centered>
      <Modal.Header closeButton>
        <Modal.Title>
          {lista?.id ? 'Editar Lista de Precios' : 'Nueva Lista de Precios'}
        </Modal.Title>
      </Modal.Header>
      <Form onSubmit={handleSubmit}>
        <Modal.Body>
          <Form.Group className="mb-3">
            <Form.Label>Nombre *</Form.Label>
            <Form.Control
              type="text"
              placeholder="Ej: General USD, Mayoristas USD..."
              value={form.nombre}
              onChange={(e) => setForm({ ...form, nombre: e.target.value })}
              isInvalid={!!errors.nombre}
            />
            <Form.Control.Feedback type="invalid">
              {errors.nombre}
            </Form.Control.Feedback>
          </Form.Group>

          <Form.Group className="mb-3">
            <Form.Label>Moneda *</Form.Label>
            <Form.Control
              type="text"
              maxLength={3}
              placeholder="USD"
              value={form.moneda}
              onChange={(e) =>
                setForm({ ...form, moneda: e.target.value.toUpperCase() })
              }
              isInvalid={!!errors.moneda}
              disabled={tienePrecios}
            />
            <Form.Control.Feedback type="invalid">
              {errors.moneda}
            </Form.Control.Feedback>
            {tienePrecios && (
              <Form.Text className="text-muted">
                No se puede cambiar la moneda de una lista con precios
                cargados. Cree una lista nueva.
              </Form.Text>
            )}
          </Form.Group>

          {lista?.id && (
            <Form.Group className="mb-2">
              <Form.Check
                type="checkbox"
                label="Activa"
                checked={form.activo}
                onChange={(e) => setForm({ ...form, activo: e.target.checked })}
              />
            </Form.Group>
          )}

          <Alert variant="info" className="mb-0" style={{ fontSize: 13 }}>
            Los precios se cargan <strong>netos por unidad base</strong> (litro,
            kg). El IVA se agrega al cotizar según la alícuota del producto.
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

export default ModalListaPrecios;
