import { useState, useEffect } from 'react';
import { Modal, Button, Form, Alert } from 'react-bootstrap';
import { Plus, Pencil } from 'lucide-react';
import {
  allAlicuotas,
  addAlicuota,
  upAlicuota,
  delAlicuota,
} from '../api/alicuotas';

const ModalAlicuotas = ({ isAdmin, onClose }) => {
  const [alicuotas, setAlicuotas] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editando, setEditando] = useState(null);
  const [form, setForm] = useState({ nombre: '', porcentaje: '', activo: true });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errors, setErrors] = useState({});

  useEffect(() => {
    cargarAlicuotas();
  }, []);

  const cargarAlicuotas = async () => {
    try {
      setLoading(true);
      const res = await allAlicuotas();
      setAlicuotas(res.data || []);
    } catch (error) {
      console.error('Error al cargar alícuotas:', error);
    } finally {
      setLoading(false);
    }
  };

  const abrirEditor = (alicuota = null) => {
    setErrors({});
    if (alicuota) {
      setForm({
        id: alicuota.id,
        nombre: alicuota.nombre || '',
        porcentaje: String(alicuota.porcentaje ?? ''),
        activo: alicuota.activo ?? true,
      });
    } else {
      setForm({ nombre: '', porcentaje: '', activo: true });
    }
    setEditando(alicuota ?? 'nueva');
  };

  const validate = () => {
    const newErrors = {};
    if (!form.nombre?.trim()) newErrors.nombre = 'El nombre es requerido';
    const pct = Number(form.porcentaje);
    if (!Number.isFinite(pct) || pct < 0 || pct > 100) {
      newErrors.porcentaje = 'Porcentaje entre 0 y 100';
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleGuardar = async (e) => {
    e.preventDefault();
    if (!validate()) return;
    try {
      setIsSubmitting(true);
      const datos = {
        nombre: form.nombre.trim(),
        porcentaje: Number(form.porcentaje),
        activo: form.activo,
      };
      if (form.id) {
        await upAlicuota({ id: form.id, ...datos });
      } else {
        await addAlicuota(datos);
      }
      setEditando(null);
      await cargarAlicuotas();
    } catch (error) {
      console.error('Error al guardar alícuota:', error);
      window.alert(
        error.response?.data?.message || 'No se pudo guardar la alícuota.',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDesactivar = async (alicuota) => {
    try {
      await delAlicuota(alicuota.id);
      await cargarAlicuotas();
    } catch (error) {
      console.error('Error al desactivar alícuota:', error);
      window.alert(
        error.response?.data?.message ||
          'No se pudo desactivar la alícuota.',
      );
    }
  };

  return (
    <Modal show onHide={onClose} centered size="lg">
      <Modal.Header closeButton>
        <Modal.Title>Alícuotas de Impuestos</Modal.Title>
      </Modal.Header>
      <Modal.Body>
        {loading ? (
          <p className="text-center text-muted py-4">Cargando...</p>
        ) : (
          <div className="table-responsive mb-3">
            <table className="table table-hover mb-0">
              <thead>
                <tr>
                  <th>Nombre</th>
                  <th>Porcentaje</th>
                  <th>Productos</th>
                  <th className="text-center">Estado</th>
                  {isAdmin && <th className="text-end">Acciones</th>}
                </tr>
              </thead>
              <tbody>
                {alicuotas.length === 0 ? (
                  <tr>
                    <td
                      colSpan={isAdmin ? 5 : 4}
                      className="text-center text-muted py-4"
                    >
                      Sin alícuotas registradas.
                    </td>
                  </tr>
                ) : (
                  alicuotas.map((alicuota) => (
                    <tr
                      key={alicuota.id}
                      style={
                        alicuota.activo
                          ? undefined
                          : { opacity: 0.55, fontStyle: 'italic' }
                      }
                    >
                      <td>{alicuota.nombre}</td>
                      <td>{Number(alicuota.porcentaje)}%</td>
                      <td>
                        <small className="text-muted">
                          {alicuota.productos_count} en uso
                        </small>
                      </td>
                      <td className="text-center">
                        {alicuota.activo ? 'Activa' : 'Desactivada'}
                      </td>
                      {isAdmin && (
                        <td className="text-end">
                          <button
                            className="btn btn-sm btn-outline-primary me-2"
                            onClick={() => abrirEditor(alicuota)}
                            title="Editar"
                          >
                            <Pencil size={14} />
                          </button>
                          {alicuota.activo && (
                            <button
                              className="btn btn-sm btn-outline-danger"
                              onClick={() => handleDesactivar(alicuota)}
                              title="Desactivar"
                            >
                              Desactivar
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
        )}

        {isAdmin && !editando && (
          <Button variant="outline-primary" onClick={() => abrirEditor()}>
            <Plus size={14} className="me-1" />
            Nueva Alícuota
          </Button>
        )}

        {isAdmin && editando && (
          <Form onSubmit={handleGuardar} className="border-top pt-3">
            <div className="row g-2 align-items-end">
              <Form.Group className="col-md-5">
                <Form.Label>Nombre *</Form.Label>
                <Form.Control
                  type="text"
                  placeholder="Ej: IVA 21%"
                  value={form.nombre}
                  onChange={(e) => setForm({ ...form, nombre: e.target.value })}
                  isInvalid={!!errors.nombre}
                />
                <Form.Control.Feedback type="invalid">
                  {errors.nombre}
                </Form.Control.Feedback>
              </Form.Group>
              <Form.Group className="col-md-3">
                <Form.Label>Porcentaje *</Form.Label>
                <Form.Control
                  type="number"
                  step="0.01"
                  min="0"
                  max="100"
                  placeholder="21"
                  value={form.porcentaje}
                  onChange={(e) =>
                    setForm({ ...form, porcentaje: e.target.value })
                  }
                  isInvalid={!!errors.porcentaje}
                />
                <Form.Control.Feedback type="invalid">
                  {errors.porcentaje}
                </Form.Control.Feedback>
              </Form.Group>
              <Form.Group className="col-md-2">
                <Form.Check
                  type="checkbox"
                  label="Activa"
                  checked={form.activo}
                  onChange={(e) =>
                    setForm({ ...form, activo: e.target.checked })
                  }
                />
              </Form.Group>
              <div className="col-md-2 d-flex gap-2">
                <Button type="submit" variant="primary" disabled={isSubmitting}>
                  {isSubmitting ? '...' : 'Guardar'}
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => setEditando(null)}
                  disabled={isSubmitting}
                >
                  Cancelar
                </Button>
              </div>
            </div>
          </Form>
        )}

        <Alert variant="info" className="mt-3 mb-0" style={{ fontSize: 13 }}>
          La alícuota se asigna a cada producto y se aplica sobre el precio neto
          al cotizar. Una alícuota en uso por productos no puede desactivarse.
        </Alert>
      </Modal.Body>
      <Modal.Footer>
        <Button variant="secondary" onClick={onClose}>
          Cerrar
        </Button>
      </Modal.Footer>
    </Modal>
  );
};

export default ModalAlicuotas;
