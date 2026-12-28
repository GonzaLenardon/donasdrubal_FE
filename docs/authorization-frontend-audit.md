# Auditoría funcional del frontend para implementación RBAC

Proyecto: Don Asdrúbal CRM. Fecha: 2026-12-22. Alcance: inspección estática del frontend existente, con contraste documental y consultas puntuales de código backend. No es una aprobación de la matriz ni una implementación de RBAC.

## 1. Resumen ejecutivo

El frontend usa sesión por cookie y un único nombre de rol guardado en localStorage. ProtectedRoute valida autenticación, sin autorización por rol o permiso. Las restricciones de Sidebar ocultan enlaces; no impiden entrar por URL. Muchas acciones comerciales y de mantenimiento de catálogos no comprueban roles ni siquiera en sus botones.

Hallazgos que deben resolverse antes de cerrar asignaciones:

- Ingeniero tiene botones de alta/edición de clientes y creación de compras; el alta de clientes ya es denegada por la ruta backend actual. Disponibilidad visual no equivale a operación exitosa.
- Ingeniero confirma/cancela remitos y elimina archivos desde controles sin condición de rol; esos permisos están pendientes en el diseño.
- DashboardUser exige consultar ingenieros para todos, aunque `usuarios.engineers.view` está en No para Ingeniero/Cliente. Notifications exige usuarios e ingenieros para todos. Son dependencias de carga, no solo opciones administrativas.
- Ingeniero puede leer ítems de listas, pero `listas_precios.items.view` está en No. También necesita depósitos para cargar remitos y proveedores/variantes/depósitos para compras.
- La reapertura de calibraciones, muestras y jornadas está limitada visualmente a Administrador, aunque el diseño permite Ingeniero con alcance.
- No existe portal propio del Cliente ni asociación autenticada `user -> cliente_id` en el frontend. Los IDs de cliente provienen de respuestas y URL. Las pantallas comunes quedan accesibles a Cliente, sujetas a respuestas backend.
- No hay administración de permisos o de roles como entidades; Users asigna un solo `role_id` al crear/editar usuarios. Superadmin no tiene tratamiento implementado en el frontend.
- El interceptor 401 usa `isLoginRequest`, variable no declarada; la variable declarada es `isLoginOrVerifyRequest`. Puede reemplazar el error HTTP por ReferenceError e impedir la redirección prevista. No se corrigió.

Inventario: 33 declaraciones Route activas (incluyen layout, índice y dos comodines), 30 patrones SPA explícitos distintos sin contar comodines ni duplicar `/`, 6 URLs adicionales de pestañas reconocidas por ClienteDetalle y 2 herramientas HTML enlazadas: **38 patrones funcionales de acceso**. El anexo B detalla los endpoints consumidos con método, servicio y consumidor; excluye funciones huérfanas, código comentado, recursos estáticos y APIs externas.

Fuentes de diseño disponibles: `../../donasdrubal_BE/docs/authorization-audit.md` y `../../donasdrubal_BE/docs/authorization-design.md`, especialmente sección 3.29. Sus observaciones sobre base de datos son antecedentes documentales, no consultas realizadas en esta auditoría.

### Criterios de lectura

- **Disponible (UI):** ruta/control y llamada enlazados en código activo. No certifica respuesta exitosa ni autorización backend.
- **No disponible (UI):** no existe flujo activo o una condición excluye el rol.
- **No verificable:** no puede establecerse la relación con datos propios, el funcionamiento en despliegue o la respuesta efectiva sin ejecución/datos. Se indican por separado los controles visibles.
- A = Administrador; I = Ingeniero; C = Cliente; T = cualquier sesión aceptada por `/auth/verify`, incluidos otros nombres de rol. T nunca significa acceso efectivo backend.
- Referencias `src/...:línea` relativas al frontend. En anexo B, los parámetros se normalizan a `:id`; el nombre exacto está en el servicio referido. No se cuentan valores concretos ni query strings como endpoints nuevos.

## 2. Arquitectura actual de autenticación

| Aspecto | Evidencia y comportamiento |
|---|---|
| Login | `Login.jsx:getlogin` (12), `api/users.js:login` (37): POST `/login`; persiste `{id,email,rol}` en `localStorage.user`, no el JWT recibido; navega a `/` para todos. No hay redirección por rol. |
| JWT/cookie | `api/axios.js:5`: `withCredentials:true`, timeout 30 s, JSON, base `VITE_API_URL` o `https://dapis.d-meter.com.ar`. No añade Bearer. Backend `src/controllers/users.js:login` firma JWT y cookie Token HttpOnly, SameSite=Lax, Secure en producción; el comentario que dice que HttpOnly permite leerla es incorrecto. |
| Entrada pública | `PublicRoute.jsx:5` busca `Token=` con document.cookie: no puede leer la cookie HttpOnly actual. Una sesión válida puede seguir viendo login. No verifica servidor. |
| Ruta protegida | `ProtectedRoute.jsx:6-24`: GET `/auth/verify` al montar; cualquier rechazo termina en login; no usa la respuesta para hidratar identidad, roles o permisos. Un 403 de verify también se interpreta como falta de sesión. |
| Contexto | `context/UserContext.jsx:7`: selección de cliente/máquina/pozo y pestaña. No es contexto de autenticación y no contiene usuario propio ni permisos. `main.jsx` monta el provider. |
| Identidad/rol | Componentes leen JSON de localStorage. Puede faltar o quedar desactualizado respecto a cookie/servidor; varios accesos a `user.id` no son opcionales. Backend devuelve `rol: roles[0]?.nombre`. No hay refresco de permisos efectivos ni unión de varios roles. |
| 401 | `api/axios.js:95-108`: referencia inválida a `isLoginRequest`; limpieza de localStorage/redirección pretendidas pueden no ejecutarse. No suponer manejo global correcto. |
| 403 | El interceptor rechaza sin tratamiento específico. `utils/handleApiError.js:18` traduce 403, pero se usa localmente; otros componentes solo registran errores o usan `message`/`mensaje`. No hay pantalla global de acceso denegado. |
| Logout | `Sidebar.jsx:213-233`, POST `/user/logout`; finally elimina user/token/Cliente de localStorage y navega a login incluso si falla API. El borrado de localStorage no prueba revocación de cookie. |
| Otros transportes | Fetch multipart con `credentials:include` en ModalCalibraciones:1031, ModalMuestrasPozos:158, ModalJornadas:135/161. No pasan por interceptor. Enlaces/iframe/img tampoco. `utils/tipoCambioUsd.js` usa proveedores externos de cotización. |

Comparaciones de nombres: `Sidebar.jsx:169` filtra `roles.includes(user?.rol)`; `Clientes:58`, `Maquinas:31`, `Pozos:37`, `Calibraciones:43`, `MuestrasPozos:61/682`, `JornadasTable:45`, `Prospectos:56`, `Remitos:145`, `Facturacion:98`, `ListasPrecios:38`, `ClientePrecios:33`, `InformeRemitosFaltantes:13` calculan Administrador. Listas móviles reciben `isAdmin`. `Notifications:199-218` usa `roles.some/find` para seleccionar destinatarios administradores, no para autorizar al usuario actual. Variantes históricas también comparan rol, pero no se atribuyen al flujo activo.

## 3. Inventario de rutas y accesos directos

Todas las filas privadas heredan **sesión solamente** de ProtectedRoute/App.jsx:52; no hay guard adicional por rol. La columna de roles describe frontend; las denegaciones backend siguen siendo posibles. Los endpoints completos, incluidos los auxiliares y métodos, están en sección 5 y anexo B. Layout añade siempre GET `/auth/verify` y consulta de alertas recibidas desde Sidebar.

| Ruta frontend | Componente | Módulo | Roles actuales UI | Restricción | Endpoints utilizados (familias) | Observaciones |
|---|---|---|---|---|---|---|
| `/login` | Login | Sesión | Público | PublicRoute/document.cookie | POST /login | Sign Up no crea cuenta. |
| `/registro-prospecto/:token` | RegistroProspecto | Captación | Público por token | Sin ProtectedRoute | GET/PUT /registro-prospecto/:token; ubicaciones | No registra usuario. |
| `/` | DashboardLayout + DashboardUser | Dashboard | T | Sesión | /dashboard/user/servicesToClients; /dashboard/services/totales; /user/ingenieros; /tipoclientes | No redirige Cliente a portal propio. |
| `/user` | Users | Usuarios | T; menú A | Sesión; menú oculto I/C | /user; /roles; /user/:id/notas | Formulario sin guard de rol; GET /roles backend solo A. |
| `/maquinas` | Maquinas | Máquinas | T | Sesión | /clientes/:id/maquinas | No menú general; falta cliente_id en esta ruta: flujo incompleto. |
| `/varios` | Varios | Placeholder | T | Sesión | Ninguno propio | Texto estático, sin funcionalidad de negocio. |
| `/clientes` | Clientes | CRM | T | Sesión | /clientes; /user/ingenieros; /tipoclientes; /stock/listas-precios; ubicaciones | Alta/edición sin guard; borrar A. |
| `/prospectos` | Prospectos | CRM | T; menú A/I | Sesión | /prospectos; /prospectos/:id; convertir; invitacion; ubicaciones | Convertir solo A en UI. |
| `/notificaciones` | Notifications | Alertas | T | Sesión | /alertas/to_user/:id; from_user; /alertas; /user; /user/ingenieros | No confundir con campañas. |
| `/herramientas` | Herramientas | Cálculo de dosis | T | Sesión | Ninguno | Cálculo local. |
| `/campañas` | Alertas | Campañas | T; menú A | Sesión | POST /alertaservicios | URL directa disponible sin guard de rol. |
| `/reportes/resumen` | ReporteSemanal | Informes | T; menú A | Sesión | POST /informes/resumen/rango; /clientes; /user/ingenieros | Sin guard en página. |
| `/reportes/crm` | InformeCrm | Informes | T; menú A | Sesión | POST /reportes-crm/informe; /clientes; /user/ingenieros | Imprimir y Excel locales. |
| `/reportes/remitos-faltantes` | InformeRemitosFaltantes + RemitosFaltantesPanel | Informes | T; menú A/I | Sesión | /stock/warehouses; /user/ingenieros solo A; seis /stock/remitos/faltantes* | No guard de rol; backend limita faltantes A/I. |
| `/clientes/:cliente_id/*` (base) | ClienteDetalle + ClienteDashboard | Cliente | T | Sesión | /clientes/:id; stats; analisis/calibraciones/jornadas-chart; upcoming-services; notas | ID de URL; no prueba propiedad. |
| `/clientes/:cliente_id/dashboard` | ClienteDetalle + ClienteDashboard | Dashboard | T | Sesión + resolución de pestaña | Igual a base | URL de pestaña reconocida; botón Dashboard vuelve a base. |
| `/clientes/:cliente_id/maquinas` | Maquinas | Máquinas | T | Sesión + pestaña | /clientes/:id/maquinas; /maquinas_tipos | CRUD; borrado A. |
| `/clientes/:cliente_id/pozos` | Pozos | Pozos | T | Sesión + pestaña | /clientes/:id/pozos; POST /informes/pozos | CRUD; borrado A. |
| `/clientes/:cliente_id/jornadas` | JornadasTable | Jornadas | T | Sesión + pestaña | /clientes/:id/jornadas; /jornadas/{close,open}/:id; upload | Borrado y reapertura A. |
| `/clientes/:cliente_id/precios` | ClientePrecios | Comercial | T | Sesión + pestaña | /stock/descuentos-cliente/lista; descuentos/masivo y mutaciones | Lectura todos; escrituras A. |
| `/clientes/:cliente_id/notas` | NotasClientes | Notas | T | Sesión + pestaña | /clientes/:id/notas y /:notaId | CRUD sin guard de rol. |
| `/clientes/:cliente_id/maquinas/:maquina_id/calibraciones` | Calibraciones | Servicios | T | Sesión + Route hijo | /clientes/:id/maquinas/:id/calibraciones; /calibraciones; close/open/upload/preview-pdf | Borrado/reapertura A. |
| `/clientes/:cliente_id/pozos/:pozos_id/muestras` | MuestrasPozos | Servicios | T | Sesión + Route hijo | /clientes/:id/pozos/:id/muestras_agua; /muestras_agua; close/open; /muestrasAgua/upload; /informes/muestra/:id | Borrado/reapertura A. |
| `/maquinasTipos` | MaquinasTipos | Catálogo técnico | T | Sesión | GET /maquinas_tipos; POST /maquina_tipo; PUT /maquina_tipo/:id | Crear/editar sin guard de rol. |
| `/stock/productos` | Productos + ModalProductos | Productos/variantes | T | Sesión | /stock/product-variants/full; rubros; subrubros; presentations; product-brands; alicuotas; products y variantes | Escrituras sin guard; ver limitación addVariant. |
| `/stock/presentaciones` | Presentaciones | Catálogo | T | Sesión | /stock/presentations | CRUD sin guard de rol. |
| `/stock/marcas` | Marcas | Catálogo | T | Sesión | /stock/product-brands | CRUD sin guard. |
| `/stock/rubros` | Rubros | Catálogo | T | Sesión | /stock/rubros | CRUD sin guard. |
| `/stock/subrubros` | Subrubros | Catálogo | T | Sesión | /stock/subrubros; /stock/rubros | CRUD sin guard. |
| `/stock/depositos` | Depositos | Catálogo | T | Sesión | /stock/warehouses | CRUD sin guard. |
| `/stock/proveedores` | Proveedores | Catálogo | T | Sesión | /stock/providers | CRUD sin guard. |
| `/stock/saldo` | Stock | Stock | T | Sesión | /stock/all; /stock/warehouses; /stock/product-variants/full | No consulta movimientos. |
| `/stock/compras` | Compras + ModalCompras | Compras | T | Sesión | /stock/purchases; /stock/providers; /stock/warehouses; /stock/product-variants/full | Consulta/alta; no edición/borrado de compras. |
| `/stock/remitos` | Remitos | Remitos | T | Sesión | /stock/remitos; warehouses; clientes; catálogo; archivos; faltantes; prefacturas/:id para A | Normales/internos; facturación A. |
| `/stock/facturacion` | Facturacion + ModalFactura | Facturas/prefacturas | T | Sesión | /stock/facturas; /stock/prefacturas; /clientes; remitos-disponibles/disponible/cotizar | Mutaciones comerciales A. Query cliente/fecha son filtros, no identidad. |
| `/stock/listas-precios` | ListasPrecios | Precios | T | Sesión | listas-precios e items; alicuotas; variantes en editor | Lectura todos; mutaciones A. |
| `/extra_tools/evaluador_comodato.html` | HTML independiente | Herramienta comercial | Sin guard React | Enlace externo Sidebar | Sin API CRM identificada | Persistencia local; publicación real no verificada. |
| `/extra_tools/cotizador.html` | HTML independiente | Cotización local | Sin guard React | Enlace externo Sidebar | Cotizaciones externas, sin API CRM identificada | No equivale a POST /stock/facturas/cotizar; publicación no verificada. |

Los dos Route `*` muestran NotFound y no se cuentan como operaciones. El comodín de ClienteDetalle acepta otros sufijos y cae en dashboard si no reconoce pestaña; no significa que existan funcionalidades adicionales. No existe ruta independiente para roles, permisos, prefacturas, descuentos o movimientos.

## 4. Inventario de operaciones por rol

### Administrador

Dispone de todos los controles sin restricción y de los condicionados por `isAdmin`: alta/edición de usuarios con rol único, consulta de notas de usuario, CRUD clientes/máquinas/pozos; alta/edición/cierre/carga de archivos de calibraciones, muestras y jornadas; reapertura y borrado de esos servicios; CRUD de notas y notificaciones; generar campañas; informes CRM/resumen/pozos/muestras y preview de calibraciones; exportaciones locales de dashboard y CRM. Componentes y endpoints: secciones 3, 5 y anexo B.

En comercial: CRUD de catálogos, productos e imágenes, edición/borrado de variantes, ranking/activo; consulta stock y alta de compras; remitos normales/internos, confirmación/cancelación, adjuntos; consulta y creación de facturas, actualización de datos y anulación; prefacturas con borrador/reserva/liberación/conversión; listas, ítems, alícuotas y descuentos individuales/masivos. Las reglas de estado limitan las acciones. No existe borrado de usuarios ni de facturas en UI, ni administración de permisos/roles como entidades. Agregar variante existente tiene una referencia sin importar (sección 10): no se certifica su funcionamiento.

### Ingeniero

Comparte controles de creación/edición operativa y consultas sin condiciones de rol: clientes (alta rechazada actualmente por backend), prospectos e invitaciones, máquinas, pozos, calibraciones/muestras/jornadas abiertas y su cierre/cargas, notas/alertas incluso eliminación; catálogos con escrituras sin guard, compras, stock, remitos normales/internos y confirmación/cancelación/adjuntos. No tiene botones de borrado de clientes/máquinas/pozos/servicios ni reapertura; tampoco facturación/prefacturas de escritura, mutaciones de listas o descuentos. Informes CRM y resumen se abren directamente pese a menú oculto. Matriz detallada en sección 6.

### Cliente

Hereda controles T de las pantallas comunes y también sus omisiones de guards. Esto no acredita que pueda operar sobre sus datos ni que el backend acepte escrituras. No se encontró dashboard de entrada, perfil ni selector de cuenta específicamente adaptados a Cliente. Las consultas propias y las restricciones de datos se analizan en sección 7. No debe transformarse esta exposición accidental en una asignación RBAC aprobada.

### Otros roles

No se encontró rama activa específica de Superadmin ni otro rol adicional. Un nombre desconocido pasa ProtectedRoute si verify acepta la sesión y ve opciones sin `roles`, pero falla todos los `isAdmin`. Las listas de roles/destinatarios provenientes de API no demuestran existencia de cuentas ni asignaciones reales. No se consultó la base de datos.

## 5. Dependencias entre funcionalidades y endpoints

Los códigos de permisos son los del catálogo 3.29; son requisitos propuestos, no permisos actualmente evaluados. Cada lectura de catálogos debe evaluarse además por alcance y minimización. En todas las pantallas privadas se añaden verify y alertas recibidas del layout.

| Funcionalidad | Rol UI | Endpoint principal | Endpoints auxiliares comprobados | Permisos necesarios del diseño | Consecuencia al restringir auxiliares |
|---|---|---|---|---|---|
| Clientes: listar/crear/editar | T; borrar A | GET/POST /clientes; PUT/DELETE /clientes/:id | GET /user/ingenieros; /tipoclientes; /stock/listas-precios; /paises; /paises/:id/provincias; /provincias/:id/ciudades | clientes.view/create/update/delete + usuarios.engineers.view + tipo_clientes.view + listas_precios.view; ubicaciones públicas | Cargas independientes: lista puede sobrevivir, pero responsables, precios o ubicación quedan incompletos y formulario puede no validar. |
| Prospectos | T; convertir A | GET/POST /prospectos; GET/PUT /prospectos/:id; POST /prospectos/:id/{convertir,invitacion} | Ubicaciones públicas; refresco GET /prospectos | prospectos.view/create/update/convert/invite (nombres exactos en anexo C; view cubre detalle) | Registro/edición de domicilio e invitación o refresco pueden fallar; conversión no implica permiso de alta pública. |
| Máquinas | T; borrar A | GET/POST /clientes/:id/maquinas; PUT /clientes/:id/maquinas/:id; DELETE /maquinas/:id | GET /clientes/:id por contenedor; GET /maquinas_tipos | maquinas.view/create/update/delete + clientes.view + maquinas_tipos.view | Sin tipos no puede completarse el editor; ruta general sin cliente_id no es sustituto. |
| Calibraciones | T; borrar/reabrir A | GET /clientes/:id/maquinas/:id/calibraciones; POST /calibraciones; PUT /calibraciones/:id; PUT /calibraciones/{close,open}/:id; DELETE /calibraciones | GET /clientes/:id; POST /calibraciones/upload; preview-pdf; recursos /uploads | calibraciones.view/create/update/close/open/delete/upload/pdf.view + clientes.view | Responsables vienen incluidos en respuesta de listado; negar lectura impide formulario/contexto. Guardado y upload son pasos separados; un 403 puede dejar datos guardados sin archivo. Cierre guarda antes y exige update/upload cuando corresponda. |
| Pozos | T; borrar A | GET/POST /clientes/:id/pozos; PUT /clientes/:id/pozos/:id; DELETE /pozos/:id | GET /clientes/:id; POST /informes/pozos con selección/conclusión | pozos.view/create/update/delete/report + clientes.view | Sin lista no hay selección de pozos para informe; PDF blob depende de endpoint de informe. |
| Muestras | T; borrar/reabrir A | GET /clientes/:id/pozos/:id/muestras_agua; POST/PUT /muestras_agua[/:id]; PUT /muestras_agua/{close,open}/:id; DELETE /muestras_agua | GET /clientes/:id; POST /muestrasAgua/upload; GET /informes/muestra/:id; /uploads | muestras.view/create/update/close/open/delete/upload/report + clientes.view | Respuesta incluye pozo/cliente/responsables; guardar y subir pueden quedar parcialmente completados; informe generado y archivo subido son flujos distintos. |
| Jornadas | T; borrar/reabrir A | GET/POST /clientes/:id/jornadas; PUT /clientes/:id/jornadas/:id; PUT /jornadas/{close,open}/:id; DELETE /jornadas/:id | GET /clientes/:id; POST /jornadas/upload; recursos /uploads | jornadas.view/create/update/close/open/delete/upload + clientes.view | Guardado/cierre y archivo requieren combinación; preview de informe subido requiere entrega del recurso. |
| Alertas/notificaciones | T | GET /alertas/{to_user,from_user}/:id; POST /alertas; PUT/DELETE /alertas/:id | GET /user; GET /user/ingenieros; Sidebar consulta recibidas | alertas.view/create/update/delete + usuarios.view + usuarios.engineers.view | Notifications.loadData usa Promise.all antes de asignar resultados: denegar usuarios/ingenieros impide incluso ver alertas propias. Marcar leída usa alertas.update. |
| Campañas | T por URL; menú A | POST /alertaservicios | Sin catálogo HTTP propio | alertas.generate | Ocultar menú no protege generación por URL. |
| Notas de cliente | T | GET/POST /clientes/:id/notas; PUT/DELETE /clientes/:id/notas/:id | GET /clientes/:id; usuario.id de localStorage | notas.view/create/update/delete + clientes.view | Contenedor puede quedar en spinner si no puede consultar cliente; negar delete rompe botón visible. |
| Notas de usuario | T por /user; menú A | GET /user/:id/notas | GET /user; /roles; PUT/DELETE /clientes/:id/notas/:id en Drawer | notas.view/update/delete + usuarios.view + roles.view | No es endpoint de perfil propio. Selecciona usuario de tabla; permiso administrativo puede impedir pantalla completa. |
| Productos/variantes | T | GET /stock/product-variants/full; POST/PUT/DELETE /stock/products[/:id]; PUT/DELETE variantes; ranking/activo; imagen | GET /stock/rubros; /stock/subrubros?rubro_id=...; /stock/presentations; /stock/product-brands; /stock/alicuotas; /stock/product-variants | variantes.view/update/delete/ranking.update/active.toggle + productos.create/update/delete/image.update/image.delete; rubros/subrubros/presentaciones/marcas/alicuotas.view | Productos lista variantes enriquecidas, no llama allProducts. Modal carga 4 catálogos con Promise.all; un 403 vacía selectores. Alta de variante existente no verificable por addVariant sin importar. |
| Compras | T | GET/POST /stock/purchases | GET /stock/providers; /stock/warehouses; /stock/product-variants/full | compras.view/create + proveedores.view + depositos.view + variantes.view | Compras.cargarDatos Promise.all: si falla uno, no asigna ninguna lista; se pierde también consulta de compras. No hay GET stock separado: cantidades/variantes se suministran por catálogos. |
| Remito normal | T | POST /stock/remitos | GET /stock/remitos; /stock/warehouses; /clientes; /stock/remitos/catalogo/:warehouseId; ingenieros solo A | remitos.view/create + depositos.view + clientes.view; usuarios.engineers.view para A | Carga inicial Promise.all; sin depósitos/clientes se pierde listado. Catálogo contiene producto/variante/presentación/stock: no inventar GET independientes de productos/marcas/precios. |
| Remito interno | T | POST /stock/remitos/internos | Mismas lecturas del padre; catálogo de depósito origen; depósitos origen/destino | remitos.create_internal/view + depositos.view + clientes.view por carga compartida | Incluso transferencia entre depósitos depende hoy de GET clientes por pantalla compartida. No usa listas de precios/descuentos/proveedores directamente. |
| Confirmar/cancelar remito | T según estado | PUT /stock/remitos/:id/{confirm,cancel} | Lecturas padre y GET /stock/remitos/:id + /archivos en detalle | remitos.confirm/cancel/view + remitos.files.view + depositos.view + clientes.view | Detalle hace Promise.all con archivos; negar archivos impide actualizar detalle aun con permiso de remito. Cancelación interna completada además sujeta a stock/regla backend. |
| Adjuntos remito | T en normal pendiente/revisión | POST /stock/remitos/:id/archivos; DELETE /stock/remitos/:id/archivos/:id | GET /stock/remitos/:id/archivos; imágenes/PDF vía path devuelto | remitos.files.view/create/delete + remitos.view | UploadRemitoPhoto tiene eliminar sin condición de rol. No llama uploadPhoto; la API legacy /photo no es requisito del flujo actual. |
| Faltantes de remitos | T UI; backend A/I | GET /stock/remitos/faltantes y variantes por depósito/ingeniero, agrupadas o no | GET /stock/warehouses; ingenieros solo A; lecturas compartidas si se abre dentro de Remitos | remitos.missing.view + depositos.view; usuarios.engineers.view para A | Se pierden filtros o pantalla al negar catálogo; exportación se arma localmente con datos recibidos. |
| Consulta facturas/prefacturas | T | GET /stock/facturas; GET /stock/prefacturas | GET /clientes; GET /stock/facturas/remitos-disponibles?cliente_id=... al seleccionar cliente | facturas.view + prefacturas.view + clientes.view + facturas.available.view | Carga conjunta Promise.all; permitir solo facturas no basta si se niegan prefacturas. Filtros cliente/fecha no garantizan alcance propio. Detalles de facturas están en listado; getFactura no se consume. |
| Facturar/cotizar | A para abrir editor | POST /stock/facturas; POST /stock/facturas/cotizar | GET /stock/facturas/remitos-disponibles; /stock/facturas/disponible; clientes del padre; tipo de cambio externo | facturas.create/quote/available.view + facturas.view + prefacturas.view + clientes.view | Sin disponibilidad/cotización no hay ítems/precios; catálogos/precios/descuentos pueden resolverse en backend sin GET adicionales desde formulario. Fallback de cambio manual. |
| Editar/anular factura | A | PUT /stock/facturas/:id/{datos,anular} | Lecturas compartidas de Facturacion y refresco | facturas.update_data/cancel + facturas.view + prefacturas.view + clientes.view | Operación puede completarse pero fallar refresco si se bloquea lectura auxiliar. |
| Prefacturas | A para gestionar | POST /stock/prefacturas; POST /stock/prefacturas/:id/{reservar,liberar,convertir} | Disponibilidad/cotizar/clientes/facturas; GET /stock/prefacturas/:id desde Remitos para convertir | prefacturas.create/reserve/release/convert/view + facturas.available.view/quote; facturas.create se debe decidir si conversión lo exige | Reserva/conversión no son solo create; compartir modal no autoriza automáticamente emisión. Bloqueo de GET detalle impide conversión desde Remitos. |
| Listas e ítems | T lectura; A escribe | GET/POST /stock/listas-precios; PUT/DELETE /:id; GET/POST /:id/items; PUT/DELETE /:id/items/:id | GET /stock/alicuotas; GET /stock/product-variants en editor de ítems | listas_precios.view/items.view y mutaciones; variantes.view + alicuotas.view | I puede elegir lista pero recibe 403 de items con matriz propuesta (No). Alícuotas se consultan en modal accesible a todos. |
| Descuentos/precios cliente | T lectura; A escribe | GET /stock/descuentos-cliente/lista?cliente_id=...; POST /stock/descuentos-cliente[/masivo]; PUT/DELETE /:id | GET /clientes/:id en contenedor | descuentos.client_list.view/create/update/delete/apply_mass + clientes.view | La lista enriquecida suministra descuentos/precios; GET /stock/descuentos-cliente no es llamado por esta pantalla. Sin lista no hay filas ni selección para descuentos. |
| Informe CRM | T URL; menú A | POST /reportes-crm/informe | GET /clientes y /user/ingenieros en Promise.all | informes.crm.generate + clientes.view + usuarios.engineers.view | Denegar ingenieros a I bloquea opciones aunque se apruebe generación; impresión/Excel son locales. |
| Informe resumen | T URL; menú A | POST /informes/resumen/rango | GET /clientes; /user/ingenieros, independientes | informes.resumen.generate + clientes.view + usuarios.engineers.view | Filtros pueden quedar vacíos; generar aún requiere permiso principal. No llama cron /informes/resumen ni envía por email desde este flujo. |
| Dashboard general | T | GET /dashboard/user/servicesToClients; /dashboard/services/totales | GET /user/ingenieros y /tipoclientes en el mismo Promise.all | dashboards.user.view + dashboards.totals.view + usuarios.engineers.view + tipo_clientes.view | Denegar ingenieros rompe carga completa para I; C tampoco tiene dashboards.user/totals en diseño. Excel local sin endpoint dedicado. |
| Dashboard cliente | T | GET /clientes/:id/stats, /analisis-chart, /calibraciones-chart, /jornadas-chart, /upcoming-services | GET /clientes/:id del contenedor; GET /clientes/:id/notas | dashboards.client.view + clientes.view + notas.view | Cargas individuales permiten degradación por panel; no hay llamada activa a machines-chart. Contenedor depende de cliente. |
| Administración usuarios | T URL; menú A | GET/POST/PUT /user | GET /roles; GET /user/:id/notas | usuarios.view/create/update + roles.view + usuarios.roles.assign para cambio de rol; notas.view | GET roles ya A en backend. Bloqueo impide seleccionar rol; actualización actual mezcla perfil y rol. No usar usuarios.update como permiso suficiente para asignar roles. |

## 6. Inspección específica de Ingeniero

Todos los Disponible son de UI con sesión y datos válidos; las limitaciones backend conocidas se aclaran. El anexo B identifica método y función exactos.

| Operación solicitada | Estado UI | Evidencia, endpoint y límite |
|---|---|---|
| Crear clientes | Disponible | Clientes:591, handleSubmit:374-376; POST /clientes. Backend routes/index.js:221 exige A: operación no disponible efectivamente con I bajo esa ruta. |
| Editar clientes | Disponible | Clientes:749-758; PUT /clientes/:id; catálogos auxiliares sección 5. Alcance efectivo no probado. |
| Crear prospectos | Disponible | Prospectos:213-214; POST /prospectos; menú incluye I. |
| Consultar productos | Disponible | Productos:50; GET /stock/product-variants/full suministra productos. allProducts existe pero no se llama. |
| Consultar marcas | Disponible | Marcas y ModalProductos:68; GET /stock/product-brands. |
| Consultar presentaciones | Disponible | Presentaciones y ModalProductos; GET /stock/presentations. |
| Consultar variantes | Disponible | Productos/Stock/Compras: getFullVariants; /stock/product-variants/full. Editor: /stock/product-variants. |
| Consultar depósitos | Disponible | Depositos; Remitos:167-172; GET /stock/warehouses. |
| Consultar proveedores | Disponible | Proveedores; Compras:67; GET /stock/providers. |
| Consultar stock | Disponible | Stock:26; GET /stock/all; catálogo de remito devuelve existencias. |
| Consultar movimientos stock | No disponible | api/stock.js:14/19 define funciones, sin consumidor activo. Stock solo importa getAllStock. No pantalla/ruta de movimientos. |
| Consultar compras | Disponible | Compras:67; GET /stock/purchases. |
| Crear compras | Disponible | Compras:86/340; POST /stock/purchases; botón sin rol. |
| Crear remitos normales | Disponible | Remitos:1025; ModalRemitoCatalogo:117; POST /stock/remitos. |
| Crear remitos internos | Disponible | Remitos:1015; ModalRemitoInterno:175; POST /stock/remitos/internos. |
| Confirmar remitos | Disponible | Remitos:861-873, handleConfirmar:226; PUT /stock/remitos/:id/confirm; normal REVISION, sin isAdmin. |
| Cancelar remitos | Disponible | Remitos:875 y handleAnular:201; PUT /stock/remitos/:id/cancel. Pendiente/revisión; interno completado según regla de negocio. |
| Adjuntar archivos remitos | Disponible | Remitos:852, UploadRemitoPhoto:72; POST /stock/remitos/:id/archivos. Solo normal pendiente/revisión desde ese botón. |
| Eliminar archivos remitos | Disponible | UploadRemitoPhoto:53/150; DELETE /stock/remitos/:id/archivos/:id, sin rol. |
| Consultar facturas | Disponible | Facturacion:118; GET /stock/facturas; menú sin filtro de rol. Necesita prefacturas/clientes. |
| Cotizar productos vía facturación | No disponible | ModalFactura:289 llama POST /stock/facturas/cotizar, pero sus entradas activas están condicionadas por isAdmin en Facturacion:1322/1328 y Remitos:483/815. Cotizador HTML es flujo local distinto disponible sin este endpoint. |
| Crear facturas | No disponible | Facturacion:1322 y Remitos:483; POST /stock/facturas solo alcanzable desde entradas A. |
| Editar datos de facturas | No disponible | Facturacion:550/1100 condiciona a A; ModalDatosFactura -> PUT /stock/facturas/:id/datos. |
| Anular facturas | No disponible | Mismos controles A; PUT /stock/facturas/:id/anular. |
| Gestionar prefacturas | No disponible para mutaciones; consulta disponible | Facturacion:730/1223/1235/1328; reserve/release/convert/create con entradas A. GET /stock/prefacturas sí se ejecuta para I. |
| Consultar listas de precios | Disponible | ListasPrecios:57/75; GET listas-precios e items. La matriz niega items.view a I. |
| Consultar descuentos | Disponible | ClientePrecios:39; GET /stock/descuentos-cliente/lista incluye descuentos/precios; no utiliza allDescuentosCliente. |
| Generar informes CRM | Disponible por URL | InformeCrm:151 sin guard; POST /reportes-crm/informe; menú oculto y dependencia ingenieros denegada por diseño. |
| Generar informes resumen | Disponible por URL | ReporteSemanal:106 sin guard; POST /informes/resumen/rango; menú oculto; diseño No para I. |
| Eliminar alertas | Disponible | Notifications:501-514 y selección/eliminación:758/870; DELETE /alertas/:id sin guard por rol. |
| Eliminar notas | Disponible | NotasClientes:313-314 y NoteCard:53; DELETE /clientes/:id/notas/:id sin guard por rol. |

Adicionalmente: I crea/edita/cierra servicios abiertos y sube archivos; no ve reapertura ni eliminación de servicios cerrados. El diseño concede reapertura con alcance: una futura implementación que solo cambie backend no expondrá esos botones. No se afirma éxito real de altas, informes o eliminaciones sin ejecutar con cuenta I.

## 7. Inspección específica de Cliente

No se obtiene `cliente_id` del login ni de verify. Login guarda solo id de usuario/email/rol; UserContext guarda la selección actual. Clientes y DashboardUser reciben registros de API; al seleccionar navegan a `/clientes/${row.id}`. ClienteDetalle:29 toma `cliente_id` de useParams, consulta GET /clientes/:id y actualiza selectedCliente. Los hijos usan parámetros de URL/props y las respuestas. Facturacion toma `cliente` y `fecha` de query como filtros. **No se comprobó una asociación de cuenta propia en frontend.** El backend debe resolver y validar propiedad en cada operación; no basta el registro seleccionado.

El vínculo sí aparece en el alta backend tradicional: `src/controllers/clients.js:addClient:114-136` crea Users/UserRoles y guarda `nuevoCliente.user_id`. Esto no significa que el frontend lo consulte para resolver la cuenta propia. En `allClientes:245-290` el filtro por identidad observado es específico de Ingeniero; no se encontró una rama equivalente para Cliente en esa función. En `userDashboard.js:232-252`, roles distintos de A/I reciben 403. Son evidencias puntuales de incompatibilidad del portal común con C; no una validación exhaustiva de aislamiento de todos los controladores ni una prueba sobre datos reales.

| Operación solicitada | Estado | Evidencia y límite |
|---|---|---|
| Consultar sus propios datos | No verificable como propios | /clientes y GET /clientes/:id disponibles en UI común; no hay resolución autenticada de cliente propio. |
| Modificar su perfil | No disponible como perfil propio | No pantalla /perfil ni flujo me. Users permite edición administrativa por URL, sin garantía de alcance; no constituye perfil propio. |
| Consultar máquinas | Disponible UI; propiedad no verificable | Pestaña máquinas y GET /clientes/:id/maquinas; ID URL. También muestra crear/editar sin condición C. |
| Consultar calibraciones | Disponible UI; propiedad no verificable | Ruta anidada, GET /clientes/:id/maquinas/:id/calibraciones. |
| Visualizar PDF calibraciones | Disponible UI | Calibraciones:470/732 enlace directo/ventana; no condición de rol. Cookie y alcance pendientes de validar al privatizar. |
| Consultar pozos | Disponible UI; propiedad no verificable | Pestaña Pozos -> GET /clientes/:id/pozos. |
| Consultar muestras agua | Disponible UI; propiedad no verificable | Ruta muestras -> GET /clientes/:id/pozos/:id/muestras_agua. |
| Consultar jornadas | Disponible UI; propiedad no verificable | Pestaña Jornadas -> GET /clientes/:id/jornadas. |
| Consultar dashboards | Disponible UI; datos efectivos no verificables | `/` DashboardUser y detalle ClienteDashboard. Dashboard backend inspeccionado solo selecciona clientes para A/I; no hay portal C equivalente y el diseño niega dashboard usuario/totales a C. |
| Generar/descargar informes | Disponible UI; alcance no verificable | Preview calibración, muestras /informes/muestra/:id y pozos /informes/pozos; archivos /uploads. CRM/resumen también por URL sin guard, pero no figuran en menú C ni están autorizados en diseño. |
| Consultar alertas | Disponible UI | Notifications usa user.id de localStorage para recibidas/enviadas; Sidebar recibidas. Carga depende de GET usuarios/ingenieros. |
| Crear/modificar alertas | Disponible UI | Botón crear y editar Notifications, POST /alertas y PUT /alertas/:id; destinatarios A/I cargados por API. No certifica aceptación backend. |
| Consultar notas | Disponible UI; propiedad no verificable | Pestaña notas y dashboard -> GET /clientes/:id/notas. |
| Crear/modificar notas | Disponible UI | NotasClientes:271-274 -> POST/PUT por cliente URL; autor userId de localStorage. También muestra eliminar. |
| Consultar remitos | Disponible UI; alcance no verificable | Menú sin rol y GET /stock/remitos; backend puede rechazar endpoints auxiliares/faltantes. No portal propio ni filtro por identidad C en UI. |
| Consultar facturas | Disponible UI; propiedad no verificable | GET /stock/facturas, filtros comunes de cliente. |
| Consultar prefacturas | Disponible UI; propiedad no verificable | GET /stock/prefacturas en carga común. Mutaciones UI solo A. |
| Consultar descuentos propios | No verificable como propios | ClientePrecios disponible para el cliente de URL, GET /stock/descuentos-cliente/lista?cliente_id=...; escrituras A. |
| Consultar su lista de precios | No verificable como propia | Mismo endpoint enriquecido; listas generales también visibles. Ningún vínculo frontend demuestra propiedad. |

La disponibilidad UI de consultas generales no resuelve las decisiones Pendiente del catálogo para C. Tampoco permite aprobar CRUD operativo del Cliente, pese a que algunos botones comunes están expuestos.

## 8. Flujos especiales

### Creación de usuarios

Único consumidor activo importado de addUser: Users.jsx:127 -> POST /user, dentro de ruta con sesión. Formulario exige `role_id` (69) y lo envía junto a nombre/email/teléfono/password. No existe registro público funcional: Login muestra Sign Up pero cambia solo activeTab, conserva campos y botón getlogin; RegistroProspecto modifica prospecto mediante token, no crea cuenta.

**Flujo alternativo indirecto comprobado:** Clientes.jsx:376 -> POST /clientes -> backend `src/controllers/clients.js:addClient:114-136` crea una cuenta Users y una relación UserRoles, asigna rol Cliente y vincula `cliente.user_id`. No hay segundo POST /user desde frontend ni selector de rol para esa cuenta: lo resuelve el backend. Por eso conceder clientes.create también habilita ese efecto de provisión y requiere decisión explícita sobre su relación con usuarios.create; no se debe inventar una dependencia HTTP adicional. `src/controllers/prospectos.js:154-174` convierte cambiando tipo/estado e invalidando invitaciones; no crea Users en ese handler. No se verificaron envío de credenciales ni acceso posterior de la cuenta generada.

La API POST /user no impone por sí misma autenticación desde frontend; se envían cookies por configuración. Backend routes/index.js:139 registra POST /user antes del middleware y lo duplica en :193. Privatizarlo preserva el punto de entrada de Users con sesión, siempre que se concedan usuarios.create, roles.view y la capacidad de asignar rol definida por diseño. No convierte al registro de prospectos en registro de usuarios.

### Perfil propio

api/users.js:getUser define GET /user/:id sin consumidor activo. No hay consulta me, botón de perfil ni formulario propio. Users lista GET /user y actualiza PUT /user con id del registro elegido; toma `roles[0].id` (144-148) y permite seleccionar role_id (392-410). Por URL puede intentarse editar el propio registro como cualquier otro, pero no hay aislamiento ni exclusión del cambio de rol en UI. No se debe presentar ese editor como autoservicio ni conceder usuarios.roles.assign implícitamente con usuarios.update.

### Preview PDF y archivos

Flujo activo de calibración: Calibraciones.jsx:468-473 usa window.open(URL, '_blank') en móvil; :731-739 usa enlace target=_blank en escritorio. URL base local al componente (`VITE_API_URL` o `https://apis.donasdrubal.com.ar`) difiere del fallback de Axios. No añade Authorization, no convierte a blob y no usa iframe para ese endpoint. El helper Axios calibracionesPreview y la alternativa blob están fuera del flujo activo (helper no consumido; handler comentado). CalibracionesActual contiene alternativa histórica sin ruta activa.

Privatizar preview puede funcionar con cookie enviada por el navegador si dominio, HTTPS y SameSite permiten navegación autenticada. HttpOnly no impide que el navegador envíe la cookie. No puede garantizarse que el fallback de este enlace comparta sesión con el backend Axios; debe validarse despliegue. Si exige Bearer exclusivamente, el enlace directo no podrá adjuntarlo. Requiere calibraciones.pdf.view y alcance, además de una respuesta útil al 401/403 en la pestaña independiente.

ModalImpresion.jsx:34 usa iframe para rutas de archivos que terminan en .pdf; para otras usa img y antepone VITE_API_URL. Otros informes de pozos/muestras/resumen usan respuestas blob y descarga/URL local. Recursos `/uploads/clientes/...`, imágenes de productos y paths de adjuntos de remitos no pasan por Axios; su entrega privada necesita política propia. No se contabilizan como endpoints REST parametrizados porque el servidor de archivos no se verificó exhaustivamente.

### Administración RBAC

No hay pantalla CRUD de roles ni permisos ni asignación permiso-rol. api/roles.js solo GET /roles para selector de Users. Users muestra primer rol y envía un único role_id al crear/editar. No usa endpoints /user/:id/roles ni /user/role ni /permissions ni /role_permissions. El uso de arrays roles en respuestas y en destinatarios no constituye soporte de múltiples roles efectivos. `rol` sigue siendo dependencia funcional de menús, botones y payload de sesión. Superadmin diseñado en backend no obtiene excepción visual: sería tratado como no Administrador.

## 9. Comparación con diseño backend (sección 3.29)

Se conserva literalmente el estado del catálogo como evidencia de diseño; ninguna fila de la matriz backend fue modificada. El anexo C incluye clasificación por permiso y consumidores activos para evitar confundir contratos propuestos con funcionalidad comprobada.

| Diferencia | Clasificación solicitada | Evidencia/impacto |
|---|---|---|
| CRUD y operación administrativa para A, remitos creación I con alcance | Compatible con el diseño | Coinciden capacidades principales; pendiente probar alcance y auxiliares. |
| Alta/edición clientes I, consultas comerciales/stock/catálogos I, CRM I, confirmar/cancelar y borrar adjuntos/alertas/notas I | Funcionalidad existente con permiso pendiente | UI presente; catálogo I Pendiente para esas operaciones. Alta clientes ya denegada por backend actual. No aprobar por mera exposición. |
| Compras I, mutaciones de catálogos I/C, resumen I | Funcionalidad existente con permiso no asignado | Catálogo compras I No, resumen I No; controles expuestos. Resolver intención funcional. |
| Dashboard/Clientes/CRM/Notifications requieren ingenieros I | Dependencia de un permiso auxiliar no asignado | usuarios.engineers.view I No; Notifications además usuarios.view I/C No. Fallo conjunto en Dashboard/Notifications/CRM. |
| Lectura de ítems de lista I | Dependencia de un permiso auxiliar no asignado | listas_precios.view I Sí pero items.view I No. Leer cabecera no permite tabla de precios. |
| Remitos/Compras/Stock I necesitan depósitos/proveedores/variantes | Dependencia de un permiso auxiliar no asignado o pendiente | depositos/proveedores I Pendiente; variantes I Sí; compras I No. No basta aprobar POST remito. |
| Reapertura calibraciones/muestras/jornadas I | Funcionalidad propuesta que no existe actualmente en el frontend para ese rol | Permiso I Alcance, botón solo A. La operación existe para A, no está ausente globalmente. |
| Usuarios.delete, CRUD roles/permisos, asignación permisos, auditoría, email/limpieza PDF | Funcionalidad propuesta que no existe actualmente en el frontend | Sin controles activos. No deducir existencia por servicios backend. |
| Consultas/acciones de C sobre datos propios | Requiere inspección adicional | UI común comprobada; propiedad, respuestas y contratos de cuenta propia sin verificar. Mantener Pendiente donde lo indica diseño. |
| Perfil propio y múltiples roles/Superadmin | Requiere inspección adicional | No existe perfil autoservicio; usuario con rol único y comparaciones A. Requiere diseño de transición y validación backend. |

El catálogo asocia calibraciones.pdf.view con preview-pdf, efectivamente usado; POST /informes/calibracion está en helper sin consumo activo y no se convierte en un permiso inventado. Las diferencias de paths o de permisos sin endpoint exacto se mantienen explícitas en anexo C.

## 10. Riesgos de regresión

1. Pantallas con Promise.all: DashboardUser, Notifications, Compras, Remitos y Facturacion pueden perder toda su carga por un auxiliar denegado. El detalle de remito necesita files.view incluso para consultar datos básicos.
2. Sesión y permisos desfasados: localStorage.rol no se refresca con verify y no representa unión de roles. Cambios en servidor no actualizan menú/botones. Superadmin seguiría sin controles A.
3. Cierre operativo: guarda primero y puede subir archivos antes de close. Permitir close sin update/upload produce errores o persistencia parcial. Crear y subir no es transacción única desde frontend.
4. Respuestas 403 pueden ser silenciosas o vaciar pantallas; verify redirige login. ReferenceError del interceptor 401 agrava diagnóstico. No atribuirlo a RBAC futuro.
5. Preview y recursos privados: navegación directa no pasa por interceptores, usa otra base por defecto y depende de cookies/despliegue. Algunos fetch y enlaces solo usan VITE_API_URL, sin fallback.
6. Consulta de usuario propio/cliente propio no está separada de administración o consulta por ID. La UI no prueba aislamiento; filtros y atributos uploaded_by/confirmed_by/usuario_id son entradas y requieren identidad derivada del servidor.
7. Cambiar únicamente menú conserva URLs y controles expuestos; cambiar únicamente backend deja botones fallidos y algunos permisos concedidos sin entrada visual (reaperturas I).
8. Variantes: ModalProductos.jsx:187 llama addVariant sin importarlo; api/productVariants.js tiene helper correspondiente pero no vínculo válido. Agregar variante a producto existente es **No verificable como flujo operativo** por este defecto. No se corrigió ni se contó como consumo válido de POST variantes.
9. /maquinas sin cliente_id puede producir consultas con undefined; MaquinasTipos también conserva navegación construida con estado local. No elevar rutas incompletas a funcionalidades exitosas.
10. Herramientas HTML no heredan ProtectedRoute; su disponibilidad en producción depende del empaquetado/hosting. El cotizador local no emite facturas del CRM.

## 11. Decisiones funcionales pendientes

- Confirmar si I debe crear/editar clientes y resolver diferencia entre botón de alta y backend que exige A.
- Aprobar o retirar controles comerciales de I: compras, modificación de catálogos, confirmar/cancelar remitos, eliminar adjuntos y consulta de stock. Distinguir lo accidental de lo requerido por negocio.
- Resolver acceso mínimo a selectores de usuarios/ingenieros: endpoint limitado para destinatarios/responsables o permiso auxiliar deliberado. Conceder usuarios.view completo solo para hacer funcionar notificaciones sería una ampliación que requiere decisión.
- Confirmar lectura de ítems de listas para I y precios/descuentos propios para C; no basta cabecera de lista.
- Confirmar informes CRM/resumen de I y cerrar diferencia menú/URL.
- Definir autoservicio del Cliente: vínculo de cuenta, alcance de cada entidad, facturas/prefacturas/remitos, alertas y notas. Acordar si se permiten escrituras operativas actualmente expuestas.
- Definir perfil propio y separación de cambio de datos/asignación de roles; decidir quién administra roles, soporte multirrol y visibilidad de Superadmin.
- Resolver el efecto de provisión de cuenta Cliente de POST /clientes y su consistencia con la conversión de prospectos, que no crea una cuenta en el handler inspeccionado. No asumir que user_id de un prospecto representa una cuenta Cliente propia.
- Confirmar que las reaperturas I previstas deben hacerse visibles; definir excepciones por estado sin confundirlas con permisos.
- Acordar contrato de cookies/base URL y recursos descargables al privatizar preview/uploads. La auditoría frontend no determina cómo se autentican cron externos.

## 12. Recomendaciones y límites

Implementar después de las aprobaciones: identidad y permisos efectivos suministrados por servidor; helpers de autorización comunes para rutas/menús/acciones; unión de roles sin depender de un nombre principal; respuestas 401/403 consistentes; carga desacoplada o capacidades mínimas para auxiliares; contratos explícitos para perfil propio y cliente propio; control de alcance en cada endpoint; tratamiento autenticado de archivos y preview. Conservar estados y reglas de negocio. Validar de extremo a extremo cada flujo con cuentas A/I/C, matriz aprobada y casos de auxiliares denegados, incluidas versiones móviles y navegación directa.

Validación realizada: lectura estática, búsqueda de rutas/importaciones/llamadas activas, contraste con ambos documentos backend y revisión puntual de rutas/login backend. Sin iniciar aplicaciones, instalar dependencias, ejecutar build/lint que pudiera generar archivos, autenticar usuarios, invocar APIs, generar informes reales ni consultar/modificar base de datos. No se verificaron cookies reales, hosting HTML, datos devueltos, permisos asignados en producción o aislamiento exhaustivo de controladores. Las referencias históricas no demuestran uso actual.

Solo se creó este documento `donasdrubal_FE/docs/authorization-frontend-audit.md`. No se modificó código fuente, backend, reglas de acceso, base de datos, dependencias, changelog ni documentos de diseño. La restricción del usuario de un único archivo prevalece sobre el workflow local de changelog.

## Anexo A. Archivos inspeccionados

Se inspeccionaron las instrucciones `AGENTS.md`, App/main, contexto, módulos API y componentes mediante lectura y búsqueda estática. El listado reproducible del anexo B identifica servicios y consumidores de cada endpoint; el listado de archivos al final distingue el barrido estático del análisis detallado descrito en las secciones anteriores. Los archivos históricos se revisaron para excluir falsas capacidades.

## Anexo B. Endpoints consumidos y referencias

**Recuento verificado: 164 endpoints REST distintos consumidos estáticamente**, por combinación método + patrón de path. Incluye verify, dos rutas dinámicas de alertas, seis variantes de faltantes y preview por navegación directa. Dos APIs externas de tipo de cambio de ModalFactura y recursos estáticos quedan fuera. Es inventario de llamadas alcanzables, no tráfico observado.

| Endpoint | Archivo y línea | Función | Consumidores activos |
|---|---|---|---|
| `DELETE /alertas/:id` | `src/api/notificaciones.js:29` | deleteNotificacion | Notifications |
| `DELETE /calibraciones` | `src/api/calibraciones.js:36` | delCalibraciones | Calibraciones |
| `DELETE /clientes/:id` | `src/api/clientes.js:28` | delCliente | Clientes |
| `DELETE /clientes/:id/notas/:id` | `src/api/notas.js:25` | delNotas | DrawerNotasUsuario, ModalNotas, NotasClientes |
| `DELETE /jornadas/:id` | `src/api/jornadas.js:39` | delJornada | JornadasTable |
| `DELETE /maquinas/:id` | `src/api/maquinas.js:38` | delMaquina | Maquinas |
| `DELETE /muestras_agua` | `src/api/muestrasAgua.js:32` | delMuestras | MuestrasPozos |
| `DELETE /pozos/:id` | `src/api/pozos.js:30` | delPozo | Pozos |
| `DELETE /stock/alicuotas/:id` | `src/api/alicuotas.js:24` | delAlicuota | ModalAlicuotas |
| `DELETE /stock/descuentos-cliente/:id` | `src/api/descuentosCliente.js:26` | delDescuentoCliente | ClientePrecios |
| `DELETE /stock/listas-precios/:id` | `src/api/listasPrecios.js:24` | delListaPrecios | ListasPrecios |
| `DELETE /stock/listas-precios/:id/items/:id` | `src/api/listasPrecios.js:49` | delPrecioLista | ListasPrecios |
| `DELETE /stock/presentations/:id` | `src/api/productos.js:41` | delPresentation | Presentaciones |
| `DELETE /stock/product-brands/:id` | `src/api/productBrands.js:20` | delProductBrand | Marcas |
| `DELETE /stock/product-variants/:id` | `src/api/productVariants.js:25` | delVariant | ModalProductos |
| `DELETE /stock/products/:id` | `src/api/productos.js:20` | delProduct | Productos |
| `DELETE /stock/products/:id/image` | `src/api/productos.js:55` | deleteProductImage | ModalProductos |
| `DELETE /stock/providers/:id` | `src/api/proveedores.js:20` | delProvider | Proveedores |
| `DELETE /stock/remitos/:id/archivos/:id` | `src/api/remitos.js:83` | deleteArchivo | UploadRemitoPhoto |
| `DELETE /stock/rubros/:id` | `src/api/rubros.js:20` | delRubro | Rubros |
| `DELETE /stock/subrubros/:id` | `src/api/subrubros.js:21` | delSubrubro | Subrubros |
| `DELETE /stock/warehouses/:id` | `src/api/depositos.js:20` | delWarehouse | Depositos |
| `GET /alertas/from_user/:id` | `src/api/notificaciones.js:14` | getNotificacionesEnviadas | Notifications |
| `GET /alertas/to_user/:id` | `src/api/notificaciones.js:9` | getNotificacionesRecibidas | Sidebar, Notifications |
| `GET /auth/verify` | `src/components/ProtectedRoute.jsx:10` | ProtectedRoute | ProtectedRoute |
| `GET /calibraciones/:id/preview-pdf` | `src/components/Calibraciones.jsx:470` | window.open / enlace | Calibraciones, CalibracionesMobileList |
| `GET /clientes` | `src/api/clientes.js:15` | allCliente | Clientes, Facturacion, InformeCrm, Remitos, ReporteSemanal |
| `GET /clientes/:id` | `src/api/clientes.js:33` | getCliente | ClienteDetalle |
| `GET /clientes/:id/analisis-chart` | `src/api/clientes.js:51` | getClienteAnalisisChart | Clientedashboard |
| `GET /clientes/:id/calibraciones-chart` | `src/api/clientes.js:56` | getClienteCalibracionesChart | Clientedashboard |
| `GET /clientes/:id/jornadas` | `src/api/jornadas.js:5` | clienteJornadas | JornadasTable |
| `GET /clientes/:id/jornadas-chart` | `src/api/clientes.js:61` | getClienteJornadasChart | Clientedashboard |
| `GET /clientes/:id/maquinas` | `src/api/maquinas.js:5` | allMaquinas | Maquinas |
| `GET /clientes/:id/maquinas/:id/calibraciones` | `src/api/calibraciones.js:4` | calibracionesMaquina | Calibraciones |
| `GET /clientes/:id/notas` | `src/api/clientes.js:76` | getClienteNotas | Clientedashboard |
| `GET /clientes/:id/notas` | `src/api/notas.js:4` | notasCliente | ModalNotas, NotasClientes |
| `GET /clientes/:id/pozos` | `src/api/pozos.js:4` | clientePozos | Pozos |
| `GET /clientes/:id/pozos/:id/muestras_agua` | `src/api/muestrasAgua.js:4` | muestraAguaPozoCliente | MuestrasPozos |
| `GET /clientes/:id/stats` | `src/api/clientes.js:40` | getClienteStats | Clientedashboard |
| `GET /clientes/:id/upcoming-services` | `src/api/clientes.js:71` | getClienteUpcomingServices | Clientedashboard |
| `GET /dashboard/services/totales` | `src/api/dashUser.js:27` | totalServices | DashboardUser |
| `GET /dashboard/user/servicesToClients` | `src/api/dashUser.js:22` | allServicesToClients | DashboardUser |
| `GET /informes/muestra/:id` | `src/api/informes.js:79` | apiGenerarInformeMuestras | MuestrasPozos |
| `GET /maquinas_tipos` | `src/api/maquinas_tipos.js:5` | allMaquinaTipo | MaquinasTipos, ModalMaquinas |
| `GET /paises` | `src/api/ubicaciones.js:11` | allPaises | Clientes, Prospectos, RegistroProspecto |
| `GET /paises/:id/provincias` | `src/api/ubicaciones.js:16` | provinciasPorPais | Clientes, Prospectos, RegistroProspecto |
| `GET /prospectos` | `src/api/prospectos.js:4` | allProspectos | Prospectos |
| `GET /prospectos/:id` | `src/api/prospectos.js:9` | getProspecto | Prospectos |
| `GET /provincias/:id/ciudades` | `src/api/ubicaciones.js:21` | ciudadesPorProvincia | Clientes, Prospectos, RegistroProspecto |
| `GET /registro-prospecto/:id` | `src/api/registroProspecto.js:4` | getRegistroProspecto | RegistroProspecto |
| `GET /roles` | `src/api/roles.js:4` | allRoles | Users |
| `GET /stock/alicuotas` | `src/api/alicuotas.js:8` | allAlicuotas | ModalAlicuotas, ModalProductos |
| `GET /stock/all` | `src/api/stock.js:4` | getAllStock | Stock |
| `GET /stock/descuentos-cliente/lista` | `src/api/descuentosCliente.js:35` | getListaPreciosCliente | ClientePrecios |
| `GET /stock/facturas` | `src/api/facturas.js:4` | allFacturas | Facturacion |
| `GET /stock/facturas/disponible` | `src/api/facturas.js:33` | disponibleItems | ModalFactura |
| `GET /stock/facturas/remitos-disponibles` | `src/api/facturas.js:14` | remitosDisponibles | Facturacion, ModalFactura |
| `GET /stock/listas-precios` | `src/api/listasPrecios.js:8` | allListasPrecios | Clientes, ListasPrecios |
| `GET /stock/listas-precios/:id/items` | `src/api/listasPrecios.js:33` | allPreciosLista | ListasPrecios |
| `GET /stock/prefacturas` | `src/api/prefacturas.js:4` | allPrefacturas | Facturacion |
| `GET /stock/prefacturas/:id` | `src/api/prefacturas.js:9` | getPrefactura | Remitos |
| `GET /stock/presentations` | `src/api/productos.js:25` | allPresentations | ModalProductos, Presentaciones |
| `GET /stock/product-brands` | `src/api/productBrands.js:4` | allProductBrands | Marcas, ModalProductos |
| `GET /stock/product-variants` | `src/api/productVariants.js:4` | allVariants | ModalPrecioLista, ModalProductos |
| `GET /stock/product-variants/full` | `src/api/productVariants.js:9` | getFullVariants | Compras, Productos, Stock |
| `GET /stock/providers` | `src/api/proveedores.js:4` | allProviders | Compras, Proveedores |
| `GET /stock/purchases` | `src/api/compras.js:4` | allPurchases | Compras |
| `GET /stock/remitos` | `src/api/remitos.js:4` | allRemitos | Remitos |
| `GET /stock/remitos/:id` | `src/api/remitos.js:9` | getRemito | Remitos |
| `GET /stock/remitos/:id/archivos` | `src/api/remitos.js:69` | getArchivos | Remitos, UploadRemitoPhoto |
| `GET /stock/remitos/catalogo/:id` | `src/api/remitos.js:34` | getCatalogo | ModalRemitoCatalogo, ModalRemitoInterno |
| `GET /stock/remitos/faltantes` | `src/api/remitos.js:38` | getRemitosFaltantes | RemitosFaltantesPanel |
| `GET /stock/remitos/faltantes/agrupados` | `src/api/remitos.js:38` | getRemitosFaltantes | RemitosFaltantesPanel |
| `GET /stock/remitos/faltantes/deposito/:id` | `src/api/remitos.js:38` | getRemitosFaltantes | RemitosFaltantesPanel |
| `GET /stock/remitos/faltantes/deposito/:id/agrupados` | `src/api/remitos.js:38` | getRemitosFaltantes | RemitosFaltantesPanel |
| `GET /stock/remitos/faltantes/ingeniero/:id` | `src/api/remitos.js:38` | getRemitosFaltantes | RemitosFaltantesPanel |
| `GET /stock/remitos/faltantes/ingeniero/:id/agrupados` | `src/api/remitos.js:38` | getRemitosFaltantes | RemitosFaltantesPanel |
| `GET /stock/rubros` | `src/api/rubros.js:4` | allRubros | ModalProductos, Productos, Rubros, Subrubros |
| `GET /stock/subrubros` | `src/api/subrubros.js:5` | allSubrubros | ModalProductos, Subrubros |
| `GET /stock/warehouses` | `src/api/depositos.js:4` | allWarehouses | Compras, Depositos, InformeRemitosFaltantes, Remitos, Stock |
| `GET /tipoclientes` | `src/api/tipoClientes.js:4` | allTipoClientes | Clientes, DashboardUser |
| `GET /user` | `src/api/users.js:15` | allUsers | Notifications, Users |
| `GET /user/:id/notas` | `src/api/notas.js:9` | notasUsuario | Users |
| `GET /user/ingenieros` | `src/api/users.js:21` | allIngenieros | Clientes, DashboardUser, InformeCrm, InformeRemitosFaltantes, Notifications, Remitos, ReporteSemanal |
| `POST /alertas` | `src/api/notificaciones.js:19` | createNotificacion | Notifications |
| `POST /alertaservicios` | `src/api/alertas.js:5` | alertasNuevaCampaña | Alertas |
| `POST /calibraciones` | `src/api/calibraciones.js:12` | addCalibraciones | ModalCalibraciones |
| `POST /calibraciones/upload` | `src/components/ModalCalibraciones.jsx:1031` | uploadFiles | ModalCalibraciones |
| `POST /clientes` | `src/api/clientes.js:4` | addCliente | Clientes |
| `POST /clientes/:id/jornadas` | `src/api/jornadas.js:21` | addJornadas | ModalJornadas |
| `POST /clientes/:id/maquinas` | `src/api/maquinas.js:15` | addMaquinas | ModalMaquinas |
| `POST /clientes/:id/notas` | `src/api/notas.js:14` | addNota | ModalNotas, NotasClientes |
| `POST /clientes/:id/pozos` | `src/api/pozos.js:23` | addPozos | ModalPozos |
| `POST /informes/pozos` | `src/api/informes.js:67` | apiGenerarInformeMultiplePozos | Pozos |
| `POST /informes/resumen/rango` | `src/api/informes.js:99` | resumenSemanal | ReporteSemanal |
| `POST /jornadas/upload` | `src/components/ModalJornadas.jsx:135` | uploadFile | ModalJornadas |
| `POST /login` | `src/api/users.js:38` | login | Login |
| `POST /maquina_tipo` | `src/api/maquinas_tipos.js:12` | addMaquinaTipo | MaquinasTipos |
| `POST /muestrasAgua/upload` | `src/components/ModalMuestrasPozos.jsx:158` | uploadFile | ModalMuestrasPozos |
| `POST /muestras_agua` | `src/api/muestrasAgua.js:11` | addMuestraPozo | ModalMuestrasPozos |
| `POST /prospectos` | `src/api/prospectos.js:24` | addProspecto | Prospectos |
| `POST /prospectos/:id/convertir` | `src/api/prospectos.js:19` | convertirProspecto | Prospectos |
| `POST /prospectos/:id/invitacion` | `src/api/prospectos.js:29` | crearInvitacionProspecto | Prospectos |
| `POST /reportes-crm/informe` | `src/api/informeCrm.js:4` | generarInformeCrm | InformeCrm |
| `POST /stock/alicuotas` | `src/api/alicuotas.js:13` | addAlicuota | ModalAlicuotas |
| `POST /stock/descuentos-cliente` | `src/api/descuentosCliente.js:15` | addDescuentoCliente | ClientePrecios |
| `POST /stock/descuentos-cliente/masivo` | `src/api/descuentosCliente.js:43` | applyDescuentoMasivo | ClientePrecios |
| `POST /stock/facturas` | `src/api/facturas.js:48` | addFactura | ModalFactura |
| `POST /stock/facturas/cotizar` | `src/api/facturas.js:43` | cotizarPorItem | ModalFactura |
| `POST /stock/listas-precios` | `src/api/listasPrecios.js:13` | addListaPrecios | ListasPrecios |
| `POST /stock/listas-precios/:id/items` | `src/api/listasPrecios.js:38` | addPrecioLista | ListasPrecios |
| `POST /stock/prefacturas` | `src/api/prefacturas.js:19` | addPrefactura | ModalFactura |
| `POST /stock/prefacturas/:id/convertir` | `src/api/prefacturas.js:42` | convertirPrefactura | ModalFactura |
| `POST /stock/prefacturas/:id/liberar` | `src/api/prefacturas.js:31` | liberarPrefactura | Facturacion |
| `POST /stock/prefacturas/:id/reservar` | `src/api/prefacturas.js:25` | reservarPrefactura | ModalFactura |
| `POST /stock/presentations` | `src/api/productos.js:30` | addPresentation | Presentaciones |
| `POST /stock/product-brands` | `src/api/productBrands.js:9` | addProductBrand | Marcas |
| `POST /stock/products` | `src/api/productos.js:9` | addProduct | Productos |
| `POST /stock/providers` | `src/api/proveedores.js:9` | addProvider | Proveedores |
| `POST /stock/purchases` | `src/api/compras.js:9` | addPurchase | Compras |
| `POST /stock/remitos` | `src/api/remitos.js:14` | addRemito | ModalRemitoCatalogo |
| `POST /stock/remitos/:id/archivos` | `src/api/remitos.js:74` | uploadArchivos | UploadRemitoPhoto |
| `POST /stock/remitos/internos` | `src/api/remitos.js:19` | addRemitoInterno | ModalRemitoInterno |
| `POST /stock/rubros` | `src/api/rubros.js:9` | addRubro | Productos, Rubros |
| `POST /stock/subrubros` | `src/api/subrubros.js:10` | addSubrubro | Productos, Subrubros |
| `POST /stock/warehouses` | `src/api/depositos.js:9` | addWarehouse | Depositos |
| `POST /user` | `src/api/users.js:4` | addUser | Users |
| `POST /user/logout` | `src/api/users.js:43` | logout | Sidebar |
| `PUT /alertas/:id` | `src/api/notificaciones.js:24` | updateNotificacion | Notifications |
| `PUT /calibraciones/:id` | `src/api/calibraciones.js:19` | upCalibraciones | ModalCalibraciones |
| `PUT /calibraciones/close/:id` | `src/api/calibraciones.js:25` | closeCalibraciones | ModalCalibraciones |
| `PUT /calibraciones/open/:id` | `src/api/calibraciones.js:31` | openCalibraciones | Calibraciones |
| `PUT /clientes/:id` | `src/api/clientes.js:23` | upCliente | Clientes |
| `PUT /clientes/:id/jornadas/:id` | `src/api/jornadas.js:11` | upJornadas | ModalJornadas |
| `PUT /clientes/:id/maquinas/:id` | `src/api/maquinas.js:25` | updateMaquina | ModalMaquinas |
| `PUT /clientes/:id/notas/:id` | `src/api/notas.js:20` | upNota | DrawerNotasUsuario, ModalNotas, NotasClientes |
| `PUT /clientes/:id/pozos/:id` | `src/api/pozos.js:13` | upPozos | ModalPozos |
| `PUT /jornadas/close/:id` | `src/api/jornadas.js:29` | closeJornada | ModalJornadas |
| `PUT /jornadas/open/:id` | `src/api/jornadas.js:34` | openJornada | JornadasTable |
| `PUT /maquina_tipo/:id` | `src/api/maquinas_tipos.js:18` | updateMaquinaTipo | MaquinasTipos |
| `PUT /muestras_agua/:id` | `src/api/muestrasAgua.js:17` | upMuestraPozo | ModalMuestrasPozos |
| `PUT /muestras_agua/close/:id` | `src/api/muestrasAgua.js:22` | closeMuestra | ModalMuestrasPozos |
| `PUT /muestras_agua/open/:id` | `src/api/muestrasAgua.js:27` | openMuestra | MuestrasPozos |
| `PUT /prospectos/:id` | `src/api/prospectos.js:14` | upProspecto | Prospectos |
| `PUT /registro-prospecto/:id` | `src/api/registroProspecto.js:11` | upRegistroProspecto | RegistroProspecto |
| `PUT /stock/alicuotas/:id` | `src/api/alicuotas.js:19` | upAlicuota | ModalAlicuotas |
| `PUT /stock/descuentos-cliente/:id` | `src/api/descuentosCliente.js:21` | upDescuentoCliente | ClientePrecios |
| `PUT /stock/facturas/:id/anular` | `src/api/facturas.js:62` | anularFactura | Facturacion |
| `PUT /stock/facturas/:id/datos` | `src/api/facturas.js:57` | actualizarDatosFactura | ModalDatosFactura |
| `PUT /stock/listas-precios/:id` | `src/api/listasPrecios.js:19` | upListaPrecios | ListasPrecios |
| `PUT /stock/listas-precios/:id/items/:id` | `src/api/listasPrecios.js:44` | upPrecioLista | ListasPrecios |
| `PUT /stock/presentations/:id` | `src/api/productos.js:36` | upPresentation | Presentaciones |
| `PUT /stock/product-brands/:id` | `src/api/productBrands.js:15` | upProductBrand | Marcas |
| `PUT /stock/product-variants/:id` | `src/api/productVariants.js:20` | upVariant | ModalProductos |
| `PUT /stock/product-variants/:id/activo` | `src/api/productVariants.js:35` | toggleActivo | Productos |
| `PUT /stock/product-variants/:id/ranking` | `src/api/productVariants.js:30` | setRanking | Productos |
| `PUT /stock/products/:id` | `src/api/productos.js:15` | upProduct | Productos |
| `PUT /stock/products/:id/image` | `src/api/productos.js:46` | uploadProductImage | ModalProductos |
| `PUT /stock/providers/:id` | `src/api/proveedores.js:15` | upProvider | Proveedores |
| `PUT /stock/remitos/:id/cancel` | `src/api/remitos.js:24` | cancelRemito | Remitos |
| `PUT /stock/remitos/:id/confirm` | `src/api/remitos.js:29` | confirmRemito | Remitos |
| `PUT /stock/rubros/:id` | `src/api/rubros.js:15` | upRubro | Productos, Rubros |
| `PUT /stock/subrubros/:id` | `src/api/subrubros.js:16` | upSubrubro | Subrubros |
| `PUT /stock/warehouses/:id` | `src/api/depositos.js:15` | upWarehouse | Depositos |
| `PUT /user` | `src/api/users.js:27` | upUser | Users |

### Servicios definidos sin consumo activo comprobado

No se contabilizan como funcionalidad accesible solo por estar exportados. Preview sí está contabilizado por enlace directo, aunque su helper esté huérfano.

| Endpoint definido | Servicio | Estado |
|---|---|---|
| `GET /calibraciones/:id/preview-pdf` | `src/api/informes.js:27` (calibracionesPreview) | Sin consumidor activo válido del helper |
| `GET /clientes/:id/machines-chart` | `src/api/clientes.js:66` (getClienteMachinesChart) | Sin consumidor activo válido del helper |
| `GET /maquina/:id` | `src/api/maquinas.js:33` (getMaquina) | Sin consumidor activo válido del helper |
| `GET /maquina_tipo/:id` | `src/api/maquinas_tipos.js:23` (getMaquina) | Sin consumidor activo válido del helper |
| `GET /stock/descuentos-cliente` | `src/api/descuentosCliente.js:8` (allDescuentosCliente) | Sin consumidor activo válido del helper |
| `GET /stock/facturas/:id` | `src/api/facturas.js:9` (getFactura) | Sin consumidor activo válido del helper |
| `GET /stock/movements` | `src/api/stock.js:14` (getStockMovements) | Sin consumidor activo válido del helper |
| `GET /stock/movements/warehouse/:id` | `src/api/stock.js:19` (getMovementsByWarehouse) | Sin consumidor activo válido del helper |
| `GET /stock/products` | `src/api/productos.js:4` (allProducts) | Sin consumidor activo válido del helper |
| `GET /stock/warehouse/:id` | `src/api/stock.js:9` (getStockByWarehouse) | Sin consumidor activo válido del helper |
| `GET /user/:id` | `src/api/users.js:33` (getUser) | Sin consumidor activo válido del helper |
| `POST /informes/calibracion` | `src/api/informes.js:40` (calibracionInforme) | Sin consumidor activo válido del helper |
| `POST /stock/product-variants` | `src/api/productVariants.js:14` (addVariant) | Handler existente usa símbolo sin importar; funcionamiento no verificable |
| `PUT /stock/remitos/:id/photo` | `src/api/remitos.js:60` (uploadPhoto) | Sin consumidor activo válido del helper |

Además, los POST dashboard/user/services, dashboard/user/machines y dashboard/user/all pertenecen a helpers para Dash histórico sin ruta activa; no se atribuyen a DashboardUser actual. Los mocks de clientes, componentes de backup y versiones anteriores no crean rutas ni consumos actuales. No hay UI de movimientos aunque sus dos helpers existan.

## Anexo C. Contraste exhaustivo del catálogo normalizado 3.29

Se transcriben los **162 permisos** y estados I/C del catálogo disponible, sin alterarlos. A conserva el estado de su documento de referencia (en su mayoría Sí; los pendientes administrativos se explican en sección 8). Las clasificaciones se refieren al flujo UI observado, no aprueban asignaciones. Un consumidor puede ser un auxiliar; no significa que todos sus controles ejecuten ese permiso. Para C, toda afirmación sobre datos propios permanece bajo «Requiere inspección adicional» de sección 7.

| Permiso exacto | I diseño | C diseño | Consumidores de endpoints asociados | Clasificación / diferencia |
|---|---|---|---|---|
| `usuarios.view` | No | No | Notifications, Users | Dependencia de un permiso auxiliar no asignado a I/C (No); también hay uso administrativo. C: controles comunes expuestos con permiso no asignado. |
| `usuarios.view_detail` | No | Pendiente | Sin consumidor activo | Funcionalidad propuesta que no existe actualmente en el frontend (sin flujo activo comprobado). |
| `usuarios.create` | No | No | Users | Funcionalidad existente con permiso no asignado para I (UI sin guard o URL directa). C: controles comunes expuestos con permiso no asignado. |
| `usuarios.update` | No | Pendiente | Users | Funcionalidad existente con permiso no asignado para I (UI sin guard o URL directa). |
| `usuarios.delete` | No | No | Sin consumidor activo | Funcionalidad propuesta que no existe actualmente en el frontend (sin flujo activo comprobado). |
| `usuarios.engineers.view` | No | No | Clientes, DashboardUser, InformeCrm, InformeRemitosFaltantes, Notifications, Remitos, ReporteSemanal | Dependencia de un permiso auxiliar no asignado a I/C (No); también hay uso administrativo. C: controles comunes expuestos con permiso no asignado. |
| `usuarios.roles.view` | No | No | Sin consumidor activo | Funcionalidad propuesta que no existe actualmente en el frontend (sin flujo activo comprobado). |
| `usuarios.roles.assign` | No | No | Users | Funcionalidad existente con permiso pendiente para A: role_id en POST/PUT /user, sin endpoint dedicado. C: controles comunes expuestos con permiso no asignado. |
| `roles.view` | No | No | Users | Funcionalidad existente con permiso no asignado para I (UI sin guard o URL directa). C: controles comunes expuestos con permiso no asignado. |
| `roles.create` | No | No | Sin consumidor activo | Funcionalidad propuesta que no existe actualmente en el frontend (sin flujo activo comprobado). |
| `roles.update` | No | No | Sin consumidor activo | Funcionalidad propuesta que no existe actualmente en el frontend (sin flujo activo comprobado). |
| `roles.delete` | No | No | Sin consumidor activo | Funcionalidad propuesta que no existe actualmente en el frontend (sin flujo activo comprobado). |
| `permissions.view` | No | No | Sin consumidor activo | Funcionalidad propuesta que no existe actualmente en el frontend (sin flujo activo comprobado). |
| `permissions.create` | No | No | Sin consumidor activo | Funcionalidad propuesta que no existe actualmente en el frontend (sin flujo activo comprobado). |
| `permissions.update` | No | No | Sin consumidor activo | Funcionalidad propuesta que no existe actualmente en el frontend (sin flujo activo comprobado). |
| `permissions.delete` | No | No | Sin consumidor activo | Funcionalidad propuesta que no existe actualmente en el frontend (sin flujo activo comprobado). |
| `role_permissions.view` | No | No | Sin consumidor activo | Funcionalidad propuesta que no existe actualmente en el frontend (sin flujo activo comprobado). |
| `role_permissions.assign` | No | No | Sin consumidor activo | Funcionalidad propuesta que no existe actualmente en el frontend (sin flujo activo comprobado). |
| `role_permissions.revoke` | No | No | Sin consumidor activo | Funcionalidad propuesta que no existe actualmente en el frontend (sin flujo activo comprobado). |
| `clientes.view` | Alcance | Pendiente | ClienteDetalle, Clientes, Facturacion, InformeCrm, Remitos, ReporteSemanal | Compatible con el diseño para A/I, sujeto a alcance y auxiliares; C requiere inspección adicional. |
| `clientes.create` | Pendiente | No | Clientes | Funcionalidad existente con permiso pendiente para I. C: controles comunes expuestos con permiso no asignado. |
| `clientes.update` | Pendiente | No | Clientes | Funcionalidad existente con permiso pendiente para I. C: controles comunes expuestos con permiso no asignado. |
| `clientes.delete` | No | No | Clientes | Compatible con el diseño para A; si I figura Pendiente, no tiene entrada UI de escritura actual. |
| `prospectos.view` | Alcance | No | Prospectos | Compatible con el diseño para A/I, sujeto a alcance y auxiliares; C requiere inspección adicional. C: controles comunes expuestos con permiso no asignado. |
| `prospectos.create` | Alcance | No | Prospectos | Compatible con el diseño para A/I, sujeto a alcance y auxiliares; C requiere inspección adicional. C: controles comunes expuestos con permiso no asignado. |
| `prospectos.update` | Alcance | No | Prospectos | Compatible con el diseño para A/I, sujeto a alcance y auxiliares; C requiere inspección adicional. C: controles comunes expuestos con permiso no asignado. |
| `prospectos.convert` | No | No | Prospectos | Compatible con el diseño para A; si I figura Pendiente, no tiene entrada UI de escritura actual. |
| `prospectos.invite` | Alcance | No | Prospectos | Compatible con el diseño para A/I, sujeto a alcance y auxiliares; C requiere inspección adicional. C: controles comunes expuestos con permiso no asignado. |
| `maquinas.view` | Alcance | Pendiente | Maquinas | Compatible con el diseño para A/I, sujeto a alcance y auxiliares; C requiere inspección adicional. |
| `maquinas.create` | Alcance | No | ModalMaquinas | Compatible con el diseño para A/I, sujeto a alcance y auxiliares; C requiere inspección adicional. C: controles comunes expuestos con permiso no asignado. |
| `maquinas.update` | Alcance | No | ModalMaquinas | Compatible con el diseño para A/I, sujeto a alcance y auxiliares; C requiere inspección adicional. C: controles comunes expuestos con permiso no asignado. |
| `maquinas.delete` | No | No | Maquinas | Compatible con el diseño para A; si I figura Pendiente, no tiene entrada UI de escritura actual. |
| `maquinas_tipos.view` | Sí | Sí | MaquinasTipos, ModalMaquinas | Compatible con el diseño para A/I, sujeto a alcance y auxiliares; C requiere inspección adicional. |
| `maquinas_tipos.create` | No | No | MaquinasTipos | Funcionalidad existente con permiso no asignado para I (UI sin guard o URL directa). C: controles comunes expuestos con permiso no asignado. |
| `maquinas_tipos.update` | No | No | MaquinasTipos | Funcionalidad existente con permiso no asignado para I (UI sin guard o URL directa). C: controles comunes expuestos con permiso no asignado. |
| `maquinas_tipos.delete` | No | No | Sin consumidor activo | Funcionalidad propuesta que no existe actualmente en el frontend (sin flujo activo comprobado). |
| `calibraciones.view` | Alcance | Pendiente | Calibraciones | Compatible con el diseño para A/I, sujeto a alcance y auxiliares; C requiere inspección adicional. |
| `calibraciones.create` | Alcance | No | ModalCalibraciones | Compatible con el diseño para A/I, sujeto a alcance y auxiliares; C requiere inspección adicional. C: controles comunes expuestos con permiso no asignado. |
| `calibraciones.update` | Alcance | No | ModalCalibraciones | Compatible con el diseño para A/I, sujeto a alcance y auxiliares; C requiere inspección adicional. C: controles comunes expuestos con permiso no asignado. |
| `calibraciones.close` | Alcance | No | ModalCalibraciones | Compatible con el diseño para A/I, sujeto a alcance y auxiliares; C requiere inspección adicional. C: controles comunes expuestos con permiso no asignado. |
| `calibraciones.open` | Alcance | No | Calibraciones | Funcionalidad propuesta que no existe actualmente en el frontend para I; sí para A. |
| `calibraciones.delete` | No | No | Calibraciones | Compatible con el diseño para A; si I figura Pendiente, no tiene entrada UI de escritura actual. |
| `calibraciones.upload` | Alcance | No | ModalCalibraciones | Compatible con el diseño para A/I, sujeto a alcance y auxiliares; C requiere inspección adicional. C: controles comunes expuestos con permiso no asignado. |
| `calibraciones.pdf.view` | Alcance | Pendiente | Calibraciones, CalibracionesMobileList | Compatible con el diseño para A/I, sujeto a alcance y auxiliares; C requiere inspección adicional. |
| `calibraciones.pdf.email` | Alcance | No | Sin consumidor activo | Funcionalidad propuesta que no existe actualmente en el frontend (sin flujo activo comprobado). |
| `calibraciones.pdf.cleanup` | No | No | Sin consumidor activo | Funcionalidad propuesta que no existe actualmente en el frontend (sin flujo activo comprobado). |
| `pozos.view` | Alcance | Pendiente | Pozos | Compatible con el diseño para A/I, sujeto a alcance y auxiliares; C requiere inspección adicional. |
| `pozos.create` | Alcance | No | ModalPozos | Compatible con el diseño para A/I, sujeto a alcance y auxiliares; C requiere inspección adicional. C: controles comunes expuestos con permiso no asignado. |
| `pozos.update` | Alcance | No | ModalPozos | Compatible con el diseño para A/I, sujeto a alcance y auxiliares; C requiere inspección adicional. C: controles comunes expuestos con permiso no asignado. |
| `pozos.delete` | No | No | Pozos | Compatible con el diseño para A; si I figura Pendiente, no tiene entrada UI de escritura actual. |
| `pozos.report` | Alcance | Pendiente | Pozos | Compatible con el diseño para A/I, sujeto a alcance y auxiliares; C requiere inspección adicional. |
| `muestras.view` | Alcance | Pendiente | MuestrasPozos | Compatible con el diseño para A/I, sujeto a alcance y auxiliares; C requiere inspección adicional. |
| `muestras.create` | Alcance | No | ModalMuestrasPozos | Compatible con el diseño para A/I, sujeto a alcance y auxiliares; C requiere inspección adicional. C: controles comunes expuestos con permiso no asignado. |
| `muestras.update` | Alcance | No | ModalMuestrasPozos | Compatible con el diseño para A/I, sujeto a alcance y auxiliares; C requiere inspección adicional. C: controles comunes expuestos con permiso no asignado. |
| `muestras.close` | Alcance | No | ModalMuestrasPozos | Compatible con el diseño para A/I, sujeto a alcance y auxiliares; C requiere inspección adicional. C: controles comunes expuestos con permiso no asignado. |
| `muestras.open` | Alcance | No | MuestrasPozos | Funcionalidad propuesta que no existe actualmente en el frontend para I; sí para A. |
| `muestras.delete` | No | No | MuestrasPozos | Compatible con el diseño para A; si I figura Pendiente, no tiene entrada UI de escritura actual. |
| `muestras.upload` | Alcance | No | ModalMuestrasPozos | Compatible con el diseño para A/I, sujeto a alcance y auxiliares; C requiere inspección adicional. C: controles comunes expuestos con permiso no asignado. |
| `muestras.report` | Alcance | Pendiente | MuestrasPozos | Compatible con el diseño para A/I, sujeto a alcance y auxiliares; C requiere inspección adicional. |
| `jornadas.view` | Alcance | Pendiente | JornadasTable | Compatible con el diseño para A/I, sujeto a alcance y auxiliares; C requiere inspección adicional. |
| `jornadas.create` | Alcance | No | ModalJornadas | Compatible con el diseño para A/I, sujeto a alcance y auxiliares; C requiere inspección adicional. C: controles comunes expuestos con permiso no asignado. |
| `jornadas.update` | Alcance | No | ModalJornadas | Compatible con el diseño para A/I, sujeto a alcance y auxiliares; C requiere inspección adicional. C: controles comunes expuestos con permiso no asignado. |
| `jornadas.close` | Alcance | No | ModalJornadas | Compatible con el diseño para A/I, sujeto a alcance y auxiliares; C requiere inspección adicional. C: controles comunes expuestos con permiso no asignado. |
| `jornadas.open` | Alcance | No | JornadasTable | Funcionalidad propuesta que no existe actualmente en el frontend para I; sí para A. |
| `jornadas.delete` | No | No | JornadasTable | Compatible con el diseño para A; si I figura Pendiente, no tiene entrada UI de escritura actual. |
| `jornadas.upload` | Alcance | No | ModalJornadas | Compatible con el diseño para A/I, sujeto a alcance y auxiliares; C requiere inspección adicional. C: controles comunes expuestos con permiso no asignado. |
| `alertas.view` | Alcance | Pendiente | Notifications, Sidebar | Compatible con el diseño para A/I, sujeto a alcance y auxiliares; C requiere inspección adicional. |
| `alertas.create` | Alcance | Pendiente | Notifications | Compatible con el diseño para A/I, sujeto a alcance y auxiliares; C requiere inspección adicional. |
| `alertas.update` | Alcance | Pendiente | Notifications | Compatible con el diseño para A/I, sujeto a alcance y auxiliares; C requiere inspección adicional. |
| `alertas.delete` | Pendiente | Pendiente | Notifications | Funcionalidad existente con permiso pendiente para I. |
| `alertas.generate` | Alcance | Pendiente | Alertas | Compatible con el diseño para A/I, sujeto a alcance y auxiliares; C requiere inspección adicional. |
| `notas.view` | Alcance | Pendiente | Clientedashboard, ModalNotas, NotasClientes, Users | Compatible con el diseño para A/I, sujeto a alcance y auxiliares; C requiere inspección adicional. |
| `notas.create` | Alcance | Pendiente | ModalNotas, NotasClientes | Compatible con el diseño para A/I, sujeto a alcance y auxiliares; C requiere inspección adicional. |
| `notas.update` | Alcance | Pendiente | DrawerNotasUsuario, ModalNotas, NotasClientes | Compatible con el diseño para A/I, sujeto a alcance y auxiliares; C requiere inspección adicional. |
| `notas.delete` | Pendiente | Pendiente | DrawerNotasUsuario, ModalNotas, NotasClientes | Funcionalidad existente con permiso pendiente para I. |
| `informes.resumen.generate` | No | No | ReporteSemanal | Funcionalidad existente con permiso no asignado para I (UI sin guard o URL directa). C: controles comunes expuestos con permiso no asignado. |
| `informes.crm.generate` | Pendiente | No | InformeCrm | Funcionalidad existente con permiso pendiente para I. C: controles comunes expuestos con permiso no asignado. |
| `dashboards.client.view` | Alcance | Pendiente | Clientedashboard | Compatible con el diseño para A/I, sujeto a alcance y auxiliares; C requiere inspección adicional. |
| `dashboards.user.view` | Alcance | No | DashboardUser | Compatible con el diseño para A/I, sujeto a alcance y auxiliares; C requiere inspección adicional. C: controles comunes expuestos con permiso no asignado. |
| `dashboards.totals.view` | Alcance | No | DashboardUser | Compatible con el diseño para A/I, sujeto a alcance y auxiliares; C requiere inspección adicional. C: controles comunes expuestos con permiso no asignado. |
| `productos.view` | Pendiente | No | Sin consumidor activo | Funcionalidad propuesta que no existe actualmente en el frontend (sin flujo activo comprobado). |
| `productos.create` | No | No | Productos | Funcionalidad existente con permiso no asignado para I (UI sin guard o URL directa). C: controles comunes expuestos con permiso no asignado. |
| `productos.update` | No | No | Productos | Funcionalidad existente con permiso no asignado para I (UI sin guard o URL directa). C: controles comunes expuestos con permiso no asignado. |
| `productos.delete` | No | No | Productos | Funcionalidad existente con permiso no asignado para I (UI sin guard o URL directa). C: controles comunes expuestos con permiso no asignado. |
| `productos.image.update` | No | No | ModalProductos | Funcionalidad existente con permiso no asignado para I (UI sin guard o URL directa). C: controles comunes expuestos con permiso no asignado. |
| `productos.image.delete` | No | No | ModalProductos | Funcionalidad existente con permiso no asignado para I (UI sin guard o URL directa). C: controles comunes expuestos con permiso no asignado. |
| `marcas.view` | Pendiente | No | Marcas, ModalProductos | Funcionalidad existente con permiso pendiente para I. C: controles comunes expuestos con permiso no asignado. |
| `marcas.create` | No | No | Marcas | Funcionalidad existente con permiso no asignado para I (UI sin guard o URL directa). C: controles comunes expuestos con permiso no asignado. |
| `marcas.update` | No | No | Marcas | Funcionalidad existente con permiso no asignado para I (UI sin guard o URL directa). C: controles comunes expuestos con permiso no asignado. |
| `marcas.delete` | No | No | Marcas | Funcionalidad existente con permiso no asignado para I (UI sin guard o URL directa). C: controles comunes expuestos con permiso no asignado. |
| `presentaciones.view` | Pendiente | No | ModalProductos, Presentaciones | Funcionalidad existente con permiso pendiente para I. C: controles comunes expuestos con permiso no asignado. |
| `presentaciones.create` | No | No | Presentaciones | Funcionalidad existente con permiso no asignado para I (UI sin guard o URL directa). C: controles comunes expuestos con permiso no asignado. |
| `presentaciones.update` | No | No | Presentaciones | Funcionalidad existente con permiso no asignado para I (UI sin guard o URL directa). C: controles comunes expuestos con permiso no asignado. |
| `presentaciones.delete` | No | No | Presentaciones | Funcionalidad existente con permiso no asignado para I (UI sin guard o URL directa). C: controles comunes expuestos con permiso no asignado. |
| `depositos.view` | Pendiente | No | Compras, Depositos, InformeRemitosFaltantes, Remitos, Stock | Funcionalidad existente con permiso pendiente para I. C: controles comunes expuestos con permiso no asignado. |
| `depositos.create` | No | No | Depositos | Funcionalidad existente con permiso no asignado para I (UI sin guard o URL directa). C: controles comunes expuestos con permiso no asignado. |
| `depositos.update` | No | No | Depositos | Funcionalidad existente con permiso no asignado para I (UI sin guard o URL directa). C: controles comunes expuestos con permiso no asignado. |
| `depositos.delete` | No | No | Depositos | Funcionalidad existente con permiso no asignado para I (UI sin guard o URL directa). C: controles comunes expuestos con permiso no asignado. |
| `proveedores.view` | Pendiente | No | Compras, Proveedores | Funcionalidad existente con permiso pendiente para I. C: controles comunes expuestos con permiso no asignado. |
| `proveedores.create` | No | No | Proveedores | Funcionalidad existente con permiso no asignado para I (UI sin guard o URL directa). C: controles comunes expuestos con permiso no asignado. |
| `proveedores.update` | No | No | Proveedores | Funcionalidad existente con permiso no asignado para I (UI sin guard o URL directa). C: controles comunes expuestos con permiso no asignado. |
| `proveedores.delete` | No | No | Proveedores | Funcionalidad existente con permiso no asignado para I (UI sin guard o URL directa). C: controles comunes expuestos con permiso no asignado. |
| `compras.view` | No | No | Compras | Funcionalidad existente con permiso no asignado para I (UI sin guard o URL directa). C: controles comunes expuestos con permiso no asignado. |
| `compras.create` | No | No | Compras | Funcionalidad existente con permiso no asignado para I (UI sin guard o URL directa). C: controles comunes expuestos con permiso no asignado. |
| `remitos.view` | Alcance | No | ModalRemitoCatalogo, ModalRemitoInterno, Remitos | Compatible con el diseño para A/I, sujeto a alcance y auxiliares; C requiere inspección adicional. C: controles comunes expuestos con permiso no asignado. |
| `remitos.create` | Alcance | No | ModalRemitoCatalogo | Compatible con el diseño para A/I, sujeto a alcance y auxiliares; C requiere inspección adicional. C: controles comunes expuestos con permiso no asignado. |
| `remitos.create_internal` | Alcance | No | ModalRemitoInterno | Compatible con el diseño para A/I, sujeto a alcance y auxiliares; C requiere inspección adicional. C: controles comunes expuestos con permiso no asignado. |
| `remitos.confirm` | Pendiente | No | Remitos | Funcionalidad existente con permiso pendiente para I. C: controles comunes expuestos con permiso no asignado. |
| `remitos.cancel` | Pendiente | No | Remitos | Funcionalidad existente con permiso pendiente para I. C: controles comunes expuestos con permiso no asignado. |
| `remitos.photo.update` | Alcance | No | Sin consumidor activo | Funcionalidad propuesta que no existe actualmente en el frontend (sin flujo activo comprobado). |
| `remitos.files.view` | Alcance | No | Remitos, UploadRemitoPhoto | Compatible con el diseño para A/I, sujeto a alcance y auxiliares; C requiere inspección adicional. C: controles comunes expuestos con permiso no asignado. |
| `remitos.files.create` | Alcance | No | UploadRemitoPhoto | Compatible con el diseño para A/I, sujeto a alcance y auxiliares; C requiere inspección adicional. C: controles comunes expuestos con permiso no asignado. |
| `remitos.files.delete` | Pendiente | No | UploadRemitoPhoto | Funcionalidad existente con permiso pendiente para I. C: controles comunes expuestos con permiso no asignado. |
| `remitos.missing.view` | Alcance | No | RemitosFaltantesPanel | Compatible con el diseño para A/I, sujeto a alcance y auxiliares; C requiere inspección adicional. C: controles comunes expuestos con permiso no asignado. |
| `facturas.view` | Pendiente | Pendiente | Facturacion | Funcionalidad existente con permiso pendiente para I. |
| `facturas.available.view` | Pendiente | Pendiente | Facturacion, ModalFactura | Funcionalidad existente con permiso pendiente para I. |
| `facturas.quote` | Pendiente | Pendiente | ModalFactura | Compatible con el diseño para A; si I figura Pendiente, no tiene entrada UI de escritura actual. |
| `facturas.create` | Pendiente | No | ModalFactura | Compatible con el diseño para A; si I figura Pendiente, no tiene entrada UI de escritura actual. |
| `facturas.update_data` | Pendiente | No | ModalDatosFactura | Compatible con el diseño para A; si I figura Pendiente, no tiene entrada UI de escritura actual. |
| `facturas.cancel` | Pendiente | No | Facturacion | Compatible con el diseño para A; si I figura Pendiente, no tiene entrada UI de escritura actual. |
| `prefacturas.view` | Pendiente | Pendiente | Facturacion, Remitos | Funcionalidad existente con permiso pendiente para I. |
| `prefacturas.create` | Pendiente | No | ModalFactura | Compatible con el diseño para A; si I figura Pendiente, no tiene entrada UI de escritura actual. |
| `prefacturas.reserve` | Pendiente | No | ModalFactura | Compatible con el diseño para A; si I figura Pendiente, no tiene entrada UI de escritura actual. |
| `prefacturas.release` | Pendiente | No | Facturacion | Compatible con el diseño para A; si I figura Pendiente, no tiene entrada UI de escritura actual. |
| `prefacturas.convert` | Pendiente | No | ModalFactura | Compatible con el diseño para A; si I figura Pendiente, no tiene entrada UI de escritura actual. |
| `listas_precios.view` | Sí | Pendiente | Clientes, ListasPrecios | Compatible con el diseño para A/I, sujeto a alcance y auxiliares; C requiere inspección adicional. |
| `listas_precios.create` | No | No | ListasPrecios | Compatible con el diseño para A; si I figura Pendiente, no tiene entrada UI de escritura actual. |
| `listas_precios.update` | No | No | ListasPrecios | Compatible con el diseño para A; si I figura Pendiente, no tiene entrada UI de escritura actual. |
| `listas_precios.delete` | No | No | ListasPrecios | Compatible con el diseño para A; si I figura Pendiente, no tiene entrada UI de escritura actual. |
| `listas_precios.items.view` | No | No | ListasPrecios | Dependencia de un permiso auxiliar no asignado a I/C (No); también hay uso administrativo. C: controles comunes expuestos con permiso no asignado. |
| `listas_precios.items.create` | No | No | ListasPrecios | Compatible con el diseño para A; si I figura Pendiente, no tiene entrada UI de escritura actual. |
| `listas_precios.items.update` | No | No | ListasPrecios | Compatible con el diseño para A; si I figura Pendiente, no tiene entrada UI de escritura actual. |
| `listas_precios.items.delete` | No | No | ListasPrecios | Compatible con el diseño para A; si I figura Pendiente, no tiene entrada UI de escritura actual. |
| `descuentos.view` | Sí | Pendiente | Sin consumidor activo | Funcionalidad propuesta que no existe actualmente en el frontend (sin flujo activo comprobado). |
| `descuentos.client_list.view` | Sí | Pendiente | ClientePrecios | Compatible con el diseño para A/I, sujeto a alcance y auxiliares; C requiere inspección adicional. |
| `descuentos.create` | No | No | ClientePrecios | Compatible con el diseño para A; si I figura Pendiente, no tiene entrada UI de escritura actual. |
| `descuentos.update` | No | No | ClientePrecios | Compatible con el diseño para A; si I figura Pendiente, no tiene entrada UI de escritura actual. |
| `descuentos.delete` | No | No | ClientePrecios | Compatible con el diseño para A; si I figura Pendiente, no tiene entrada UI de escritura actual. |
| `descuentos.apply_mass` | No | No | ClientePrecios | Compatible con el diseño para A; si I figura Pendiente, no tiene entrada UI de escritura actual. |
| `alicuotas.view` | Sí | No | ModalAlicuotas, ModalProductos | Compatible con el diseño para A/I, sujeto a alcance y auxiliares; C requiere inspección adicional. C: controles comunes expuestos con permiso no asignado. |
| `alicuotas.create` | No | No | ModalAlicuotas | Compatible con el diseño para A; si I figura Pendiente, no tiene entrada UI de escritura actual. |
| `alicuotas.update` | No | No | ModalAlicuotas | Compatible con el diseño para A; si I figura Pendiente, no tiene entrada UI de escritura actual. |
| `alicuotas.delete` | No | No | ModalAlicuotas | Compatible con el diseño para A; si I figura Pendiente, no tiene entrada UI de escritura actual. |
| `rubros.view` | Sí | No | ModalProductos, Productos, Rubros, Subrubros | Compatible con el diseño para A/I, sujeto a alcance y auxiliares; C requiere inspección adicional. C: controles comunes expuestos con permiso no asignado. |
| `rubros.create` | No | No | Productos, Rubros | Funcionalidad existente con permiso no asignado para I (UI sin guard o URL directa). C: controles comunes expuestos con permiso no asignado. |
| `rubros.update` | No | No | Productos, Rubros | Funcionalidad existente con permiso no asignado para I (UI sin guard o URL directa). C: controles comunes expuestos con permiso no asignado. |
| `rubros.delete` | No | No | Rubros | Funcionalidad existente con permiso no asignado para I (UI sin guard o URL directa). C: controles comunes expuestos con permiso no asignado. |
| `subrubros.view` | Sí | No | ModalProductos, Subrubros | Compatible con el diseño para A/I, sujeto a alcance y auxiliares; C requiere inspección adicional. C: controles comunes expuestos con permiso no asignado. |
| `subrubros.create` | No | No | Productos, Subrubros | Funcionalidad existente con permiso no asignado para I (UI sin guard o URL directa). C: controles comunes expuestos con permiso no asignado. |
| `subrubros.update` | No | No | Subrubros | Funcionalidad existente con permiso no asignado para I (UI sin guard o URL directa). C: controles comunes expuestos con permiso no asignado. |
| `subrubros.delete` | No | No | Subrubros | Funcionalidad existente con permiso no asignado para I (UI sin guard o URL directa). C: controles comunes expuestos con permiso no asignado. |
| `variantes.view` | Sí | No | Compras, ModalPrecioLista, ModalProductos, Productos, Stock | Compatible con el diseño para A/I, sujeto a alcance y auxiliares; C requiere inspección adicional. C: controles comunes expuestos con permiso no asignado. |
| `variantes.create` | No | No | Sin consumidor activo | Requiere inspección adicional: addVariant sin importar en ModalProductos; no contar como consumo válido. |
| `variantes.update` | No | No | ModalProductos | Funcionalidad existente con permiso no asignado para I (UI sin guard o URL directa). C: controles comunes expuestos con permiso no asignado. |
| `variantes.delete` | No | No | ModalProductos | Funcionalidad existente con permiso no asignado para I (UI sin guard o URL directa). C: controles comunes expuestos con permiso no asignado. |
| `variantes.ranking.update` | No | No | Productos | Funcionalidad existente con permiso no asignado para I (UI sin guard o URL directa). C: controles comunes expuestos con permiso no asignado. |
| `variantes.active.toggle` | No | No | Productos | Funcionalidad existente con permiso no asignado para I (UI sin guard o URL directa). C: controles comunes expuestos con permiso no asignado. |
| `stock.view` | Pendiente | No | Stock | Funcionalidad existente con permiso pendiente para I. C: controles comunes expuestos con permiso no asignado. |
| `stock.movements.view` | Pendiente | No | Sin consumidor activo | Funcionalidad propuesta que no existe actualmente en el frontend (sin flujo activo comprobado). |
| `audit.view` | No | No | Sin consumidor activo | Funcionalidad propuesta que no existe actualmente en el frontend (sin flujo activo comprobado). |
| `tipo_clientes.view` | Sí | Sí | Clientes, DashboardUser | Compatible con el diseño para A/I, sujeto a alcance y auxiliares; C requiere inspección adicional. |
| `tipo_servicios.create` | No | No | Sin consumidor activo | Funcionalidad propuesta que no existe actualmente en el frontend (sin flujo activo comprobado). |

### Endpoints consumidos sin asociación exacta de método/path en 3.29

El catálogo contiene algunas asociaciones por familia, no por path exhaustivo. Esta lista no implica crear permisos nuevos automáticamente.

- `GET /auth/verify`: Ciclo de sesión; definir contrato autenticado independiente de permisos de negocio.
- `GET /paises`: Flujo público; no corresponde permiso RBAC de usuario.
- `GET /paises/:id/provincias`: Flujo público; no corresponde permiso RBAC de usuario.
- `GET /provincias/:id/ciudades`: Flujo público; no corresponde permiso RBAC de usuario.
- `GET /registro-prospecto/:id`: Flujo público; no corresponde permiso RBAC de usuario.
- `POST /login`: Flujo público; no corresponde permiso RBAC de usuario.
- `POST /user/logout`: Ciclo de sesión; definir contrato autenticado independiente de permisos de negocio.
- `PUT /registro-prospecto/:id`: Flujo público; no corresponde permiso RBAC de usuario.

## Anexo D. Registro de archivos del barrido estático

Se leyeron y buscaron 134 archivos JS/JSX de src, incluidos históricos para distinguirlos del grafo activo. 121 archivos tienen vínculo de importación desde main.jsx; tener importación no demuestra renderizado de todas las ramas. La auditoría detallada se concentra en rutas, formularios, handlers y transportes citados; no es una revisión de todas las reglas de negocio ni de estilo.

- `src/App.jsx`
- `src/api/alertas.js`
- `src/api/alicuotas.js`
- `src/api/axios.js`
- `src/api/calibraciones.js`
- `src/api/clientes.js`
- `src/api/clientes_moks.js`
- `src/api/clientes_moks_errorgranular.js`
- `src/api/compras.js`
- `src/api/dashUser.js`
- `src/api/depositos.js`
- `src/api/descuentosCliente.js`
- `src/api/facturas.js`
- `src/api/informeCrm.js`
- `src/api/informes.js`
- `src/api/jornadas.js`
- `src/api/listasPrecios.js`
- `src/api/maquinas.js`
- `src/api/maquinas_tipos.js`
- `src/api/muestrasAgua.js`
- `src/api/notas.js`
- `src/api/notificaciones.js`
- `src/api/pozos.js`
- `src/api/prefacturas.js`
- `src/api/productBrands.js`
- `src/api/productVariants.js`
- `src/api/productos.js`
- `src/api/prospectos.js`
- `src/api/proveedores.js`
- `src/api/registroProspecto.js`
- `src/api/remitos.js`
- `src/api/roles.js`
- `src/api/rubros.js`
- `src/api/stock.js`
- `src/api/subrubros.js`
- `src/api/tipoClientes.js`
- `src/api/ubicaciones.js`
- `src/api/users.js`
- `src/components/Alertas.jsx`
- `src/components/Borrar_UserDetalles.jsx`
- `src/components/Calibraciones.jsx`
- `src/components/CalibracionesActual.jsx`
- `src/components/CalibracionesMobileList.jsx`
- `src/components/ChartsRow.jsx`
- `src/components/ClienteDetalle.jsx`
- `src/components/ClientePrecios.jsx`
- `src/components/Clientedashboard-one-row-charts.jsx`
- `src/components/Clientedashboard.jsx`
- `src/components/Clientes.jsx`
- `src/components/ClientesMobileList.jsx`
- `src/components/Compras.jsx`
- `src/components/Dash.jsx`
- `src/components/Dashboard.jsx`
- `src/components/DashboardLayout.jsx`
- `src/components/DashboardUser.jsx`
- `src/components/Depositos.jsx`
- `src/components/DrawerNotasUsuario.jsx`
- `src/components/EstadoServicio.jsx`
- `src/components/Facturacion.jsx`
- `src/components/Herramientas.jsx`
- `src/components/InformeCrm.jsx`
- `src/components/InformeRemitosFaltantes.jsx`
- `src/components/JornadasCards_old.jsx`
- `src/components/JornadasMobileList.jsx`
- `src/components/JornadasTable.jsx`
- `src/components/ListasPrecios.jsx`
- `src/components/Login.jsx`
- `src/components/Maquinas.jsx`
- `src/components/MaquinasMobileList.jsx`
- `src/components/MaquinasTipos.jsx`
- `src/components/Marcas.jsx`
- `src/components/Modal.jsx`
- `src/components/ModalAlicuotas.jsx`
- `src/components/ModalCalibraciones.jsx`
- `src/components/ModalCompras.jsx`
- `src/components/ModalDatosFactura.jsx`
- `src/components/ModalDepositos.jsx`
- `src/components/ModalDescuentoCliente.jsx`
- `src/components/ModalDetalleCalibracion.jsx`
- `src/components/ModalEliminar.jsx`
- `src/components/ModalFactura.jsx`
- `src/components/ModalFinalizarServicios.jsx`
- `src/components/ModalImpresion.jsx`
- `src/components/ModalInformativo.jsx`
- `src/components/ModalJornadas.jsx`
- `src/components/ModalListaPrecios.jsx`
- `src/components/ModalMaquinas.jsx`
- `src/components/ModalMarcas.jsx`
- `src/components/ModalMuestrasPozos.jsx`
- `src/components/ModalNotas.jsx`
- `src/components/ModalNotasUsuario.jsx`
- `src/components/ModalPozos.jsx`
- `src/components/ModalPrecioLista.jsx`
- `src/components/ModalPresentaciones.jsx`
- `src/components/ModalProductos.jsx`
- `src/components/ModalProveedores.jsx`
- `src/components/ModalRemitoCatalogo.jsx`
- `src/components/ModalRemitoInterno.jsx`
- `src/components/ModalRubros.jsx`
- `src/components/ModalSubrubros.jsx`
- `src/components/MuestrasMobileList.jsx`
- `src/components/MuestrasPozos.jsx`
- `src/components/NotasClientes.jsx`
- `src/components/Notifications.jsx`
- `src/components/Pozos.jsx`
- `src/components/Presentaciones.jsx`
- `src/components/Productos.jsx`
- `src/components/Prospectos.jsx`
- `src/components/ProtectedRoute.jsx`
- `src/components/Proveedores.jsx`
- `src/components/PublicRoute.jsx`
- `src/components/RegistroProspecto.jsx`
- `src/components/Remitos.jsx`
- `src/components/RemitosFaltantesPanel.jsx`
- `src/components/ReporteSemanal.jsx`
- `src/components/Rubros.jsx`
- `src/components/ServiceRow.jsx`
- `src/components/Sidebar.jsx`
- `src/components/Spinner.jsx`
- `src/components/StatsRow.jsx`
- `src/components/Stock.jsx`
- `src/components/Subrubros.jsx`
- `src/components/UploadRemitoPhoto.jsx`
- `src/components/Users.jsx`
- `src/components/Varios.jsx`
- `src/context/UserContext.jsx`
- `src/hooks/useIsMobile.js`
- `src/main.jsx`
- `src/utils/colors.js`
- `src/utils/formatFecha.js`
- `src/utils/generarPdf.js`
- `src/utils/handleApiError.js`
- `src/utils/statusMap.js`
- `src/utils/tipoCambioUsd.js`

Fuentes adicionales inspeccionadas: `AGENTS.md`; `extra_tools/cotizador.html`; `extra_tools/evaluador_comodato.html`; backend `docs/authorization-audit.md`, `docs/authorization-design.md`, `src/routes/index.js`, `src/controllers/users.js` y revisión puntual de `src/controllers/clients.js`, `src/controllers/userDashboard.js`, `src/controllers/prospectos.js`. No se reproduce contenido de entorno ni credenciales.

