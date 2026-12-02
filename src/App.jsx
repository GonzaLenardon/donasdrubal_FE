import { BrowserRouter, Routes, Route } from 'react-router-dom';
import Users from './components/Users.jsx';
import Clientes from './components/Clientes.jsx';
import Maquinas from './components/Maquinas.jsx';

import ClienteDetalles from './components/ClienteDetalle.jsx';
import { Calibraciones } from './components/Calibraciones.jsx';
import { Varios } from './components/Varios.jsx';
import { Login } from './components/Login.jsx';
import PublicRoute from './components/PublicRoute.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import MaquinaTipo from './components/MaquinasTipos.jsx';
import DashboardLayout from './components/DashboardLayout.jsx';
/* import Dash from './components/Dash.jsx';
 */ import MuestrasPozos from './components/MuestrasPozos.jsx';
import Alertas from './components/Alertas.jsx';
import DashboardUser from './components/DashboardUser.jsx';
import Notifications from './components/Notifications.jsx';
import ReporteSemanal from './components/ReporteSemanal.jsx';
import Herramientas from './components/Herramientas.jsx';
import Productos from './components/Productos.jsx';
import Depositos from './components/Depositos.jsx';
import Proveedores from './components/Proveedores.jsx';
import Stock from './components/Stock.jsx';
import Compras from './components/Compras.jsx';
import Remitos from './components/Remitos.jsx';
import Facturacion from './components/Facturacion.jsx';
import ListasPrecios from './components/ListasPrecios.jsx';
import Presentaciones from './components/Presentaciones.jsx';
import Marcas from './components/Marcas.jsx';
import Rubros from './components/Rubros.jsx';
import Subrubros from './components/Subrubros.jsx';
import RegistroProspecto from './components/RegistroProspecto.jsx';
import Prospectos from './components/Prospectos.jsx';
import InformeCrm from './components/InformeCrm.jsx';
import InformeRemitosFaltantes from './components/InformeRemitosFaltantes.jsx';

function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* PUBLICAS */}
        <Route
          path="/login"
          element={
            <PublicRoute>
              <Login />
            </PublicRoute>
          }
        />
        <Route path="/registro-prospecto/:token" element={<RegistroProspecto />} />

        {/* PROTEGIDAS */}
        <Route
          path="/"
          element={
            <ProtectedRoute>
              <DashboardLayout />
            </ProtectedRoute>
          }
        >
          {/* Ruta por defecto */}
          {/*  <Route index element={<Dash />} /> */}

          <Route index element={<DashboardUser />} />

          {/* Secciones */}
          <Route path="user" element={<Users />} />
          <Route path="maquinas" element={<Maquinas />} />
          <Route path="varios" element={<Varios />} />
          <Route path="clientes" element={<Clientes />} />
          <Route path="prospectos" element={<Prospectos />} />
          <Route path="notificaciones" element={<Notifications />} />
          <Route path="herramientas" element={<Herramientas />} />
          <Route path="campañas" element={<Alertas />} />
          <Route path="/reportes/resumen" element={<ReporteSemanal />} />
          <Route path="reportes/crm" element={<InformeCrm />} />
          <Route
            path="reportes/remitos-faltantes"
            element={<InformeRemitosFaltantes />}
          />

          {/* Detalles */}

          <Route
            path="clientes/:cliente_id/*"
            element={<ClienteDetalles />}
          >
            <Route
              path="maquinas/:maquina_id/calibraciones"
              element={<Calibraciones />}
            />
            <Route
              path="pozos/:pozos_id/muestras"
              element={<MuestrasPozos />}
            />
          </Route>

          {/* Tipo de Maquinas */}
          <Route path="maquinasTipos" element={<MaquinaTipo />} />

          {/* Stock / Remitos */}
          <Route path="stock/productos" element={<Productos />} />
          <Route path="stock/presentaciones" element={<Presentaciones />} />
          <Route path="stock/marcas" element={<Marcas />} />
          <Route path="stock/rubros" element={<Rubros />} />
          <Route path="stock/subrubros" element={<Subrubros />} />
          <Route path="stock/depositos" element={<Depositos />} />
          <Route path="stock/proveedores" element={<Proveedores />} />
          <Route path="stock/saldo" element={<Stock />} />
          <Route path="stock/compras" element={<Compras />} />
          <Route path="stock/remitos" element={<Remitos />} />
          <Route path="stock/facturacion" element={<Facturacion />} />
          <Route path="stock/listas-precios" element={<ListasPrecios />} />

          {/* Página no encontrada (dentro del dashboard) */}
          <Route path="*" element={<NotFound />} />
        </Route>

        {/* No encontrada afuera */}
        <Route path="*" element={<NotFound />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;

// 🔥 Definimos el componente NotFound directamente aquí (opcional)
function NotFound() {
  return (
    <div style={{ padding: '2rem', textAlign: 'center' }}>
      <h2>404 - Página no encontrada</h2>
      <p>La página que estás buscando no existe.</p>
    </div>
  );
}
