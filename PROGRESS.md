# SegundaSmart AI Partner — Project State

## Última actualización

28 de diciembre de 2026. Rama `claude/cool-planck-quf8to`, sin fusionar ni desplegar.

## Iteración actual

15 completadas. Detalle en [docs/LOOP_LOG.md](docs/LOOP_LOG.md).

## Fase activa

P1 cerrada en local. P2 y P4 parciales.

## Objetivo actual

Dejar el recorrido de consulta, respuesta, recordatorio, venta y resultado listo para probarse con un canal autorizado.

## Estado general

| Nivel de evidencia | Qué abarca |
|---|---|
| Probado en local | Todo lo de «Tareas completadas», con SQLite y datos sintéticos |
| Probado con simuladores | WhatsApp y OpenAI, con HTTP simulado |
| Validado con servicios reales | Nada de esta rama |
| En producción | Nada de esta rama |

## Última tarea verificada

DEMO-001.

## Tareas completadas

| ID | Estado | Resultado |
|---|---|---|
| WA-001, CRM-001 | VERIFIED | Un mensaje del catálogo registra cliente y oportunidad |
| AI-001 | VERIFIED | Respuesta sugerida, editable y recomprobada al enviar |
| ROI-001 | VERIFIED | Ventas asistidas con margen y origen |
| WA-003, UI-001 | VERIFIED | Bajas escritas y «Por responder» |
| AI-002, AI-003 | VERIFIED | IA opcional por tienda, con límite y medición comunes |
| SEC-001, SEC-006 | VERIFIED | Dependencias corregidas y límite de intentos de acceso |
| AUT-001, WA-004 | VERIFIED | Recordatorio automático y orden de recepción |
| COB-001, REA-001 | VERIFIED | «Por cobrar» y «Tienes lo que buscan» |
| WA-002 | VERIFIED | Caducidad configurable de referencias de fotos |
| ROI-002 | VERIFIED | Costos mensuales junto al margen asistido |
| AUT-002 | VERIFIED | Horario y espera de recordatorios por tienda |
| SEC-002 | VERIFIED | vitest 5, sin vulnerabilidades críticas |
| LAND-001 | VERIFIED | Página `/conoce` con calculadora |
| DEMO-001 | VERIFIED | Respuesta sugerida en la demo |

## Tareas en progreso

Ninguna.

## Tareas pendientes

| ID | Prioridad | Estado | Tarea |
|---|---|---|---|
| RES-001 | P2 | TODO | Vencimiento de apartados. Requiere que el propietario defina plazo y qué pasa con los abonos |
| WA-005 | P2 | TODO | Decidir si quien pidió la baja y vuelve a escribir debe aparecer en «Por responder» |
| ANA-001 | P2 | TODO | Analista de resultados de la fase 3 |
| SEC-003 a SEC-005 | P2 | TODO | Versiones mayores de zod, @vercel/blob y Next |
| DEMO-002 | P4 | TODO | Volumen de datos de la hoja de ruta en la demo |

## Tareas bloqueadas

BLK-001 a BLK-007 en [docs/BLOCKERS.md](docs/BLOCKERS.md).

## Pruebas ejecutadas

Lint, tipos y compilación correctos. 538 pruebas en 55 archivos. Doce recorridos en Chromium a 360 y 390 px con 183 comprobaciones, contra `next start`. Los recorridos son guiones temporales de la sesión y no están en el repositorio.

## Errores pendientes

- Si el canal no comparte el teléfono, una baja escrita no se puede asociar a una ficha.
- Quien pidió la baja y vuelve a preguntar no aparece en «Por responder» ni se le puede contestar hasta registrar un permiso nuevo.
- `npm audit` conserva avisos que exigen versiones mayores.

## Decisiones técnicas

[docs/DECISIONES.md](docs/DECISIONES.md), puntos 6 a 10.

## Archivos modificados

`git diff --stat origin/main`. Siete migraciones nuevas, de `20261228020000` a `20261228080000`, todas aditivas. Se ensayó la actualización de una base creada con las migraciones de `main` y con datos: filas intactas, integridad correcta y segunda ejecución sin cambios. Al compilar, `scripts/deploy-reservations.mjs` aplica las que falten en la base configurada. Respaldar antes de fusionar. El acceso depende de la tabla `Attempt`: una vista previa conectada a una base sin migrar no permite entrar.

## Próxima tarea ejecutable

SEC-003: evaluar `zod` 4 en una copia. Lo de mayor valor es BLK-001, que depende del propietario.

## Criterios de aceptación pendientes

Todas las pruebas pasan sin cambiar expectativas. Los mensajes de error en español no cambian. Si `@vercel/blob` exige otra versión, no quedan dos copias vulnerables.

# Registro de avance

### 22 de diciembre de 2026 · Fase 0

- **Tarea y estado.** F0-01 y F0-02 verificadas localmente. F0-03 y F0-04 parciales. Copia limpia de main en 2ee7509, sin cambios previos. Se conserva el calendario de referencia del 23 de diciembre.
- **Cambio observable para el vendedor.** Al repetir el alta de una pieza sin paca, tres solicitudes con la misma clave recuperan una sola pieza y queda una foto. Hoy, el reporte mensual, los movimientos y la demo usan hora de Hermosillo. Una venta y cobro de $350 MXN con costo de $200 a las 23:30 del 31 de diciembre quedan en diciembre con $150 de margen y cero en enero.
- **Archivos modificados.** En `src/app/api/productos/`, route.ts y las pruebas route y request-key. En `src/lib/`, report-day.ts, demo.ts y las pruebas demo y monthly-report. Páginas de inicio privado, reporte, pacas y demo, formularios de demo y ReservationPanel. También package.json, vitest.config.ts, README.md, SegundaSmart_AI_Partner_Codex.md, TASKS.md y este registro.
- **Comandos ejecutados y resultados.** Linux, Node 24.22.3, npm 11.19.1, lockfile v3. En copia nueva sin archivos de credenciales, con las variables locales de CI y VERCEL=0, ejecutar en orden `npm ci --no-audit --no-fund`, `npm run db:generate`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`. Se instalaron 438 paquetes sin nuevas dependencias. El último ciclo pasó completo con 348 pruebas en 35 archivos. `git diff --check` limpio.
- **Antes del cambio.** Lint, tipos y compilación pasaron. El primer reset de Prisma falló sin prisma/test.db. Tras crear el archivo vacío pasaron 346 de 347 pruebas. El alta concurrente excedió 5 segundos en dos corridas. La nueva prueba del 1 de enero a las 06:30 UTC devolvió cero ventas en diciembre. Después, `node_modules/.bin/vitest run src/app/api/productos/{route,request-key}.test.ts src/lib/{monthly-report,demo}.test.ts` pasó 76 de 76 sin ampliar tiempos. La suite completa se repitió desde cero sin test.db.
- **Pruebas simuladas, reales y pendientes.** Datos ficticios, SQLite y Prisma reales, proveedores externos desactivados. Chromium sin interfaz, 360 × 800, zona del navegador UTC, dos sesiones contra la compilación local con base independiente. Alta por API desde navegador, misma clave en A y B, respuestas 201/200/200 en cada una. B recibió 409 al intentar vender la pieza de A. Dos ventas simultáneas en A devolvieron 201/409. Se verificaron en pantalla el total y margen en Hoy, la zona del reporte y la demo, el retiro del catálogo A y la permanencia en B. Sin desbordamiento horizontal en las vistas comprobadas. La primera ejecución leyó antes de que apareciera el panel. La repetición esperó el contenido y pasó. Pendientes Android físico, captura con cámara, HTTPS externo y conexión intermitente.
- **Riesgos, bloqueos y recuperación.** Prisma crea la pieza y su clave en una escritura anidada atómica. Para pacas se conserva la transacción que consulta capacidad. Sin cambios de esquema. El corte horario es global y puede reagrupar ventas históricas cercanas a medianoche sin cambiar sus instantes. Para revertir, recuperar la versión anterior del código y volver a compilar. Se ensayó sqlite3.backup sobre la base móvil sintética y restauración en otro archivo, con 4 negocios (incluido el intento inicial), 3 piezas, 3 claves y 1 venta. Integridad y claves foráneas correctas. Las fotos originales existían en disco. Falta ensayar restaurarlas por separado. Sin despliegue, commit ni canal real.
- **Tiempo empleado y estimación restante.** Aproximadamente 7 minutos de sesión automatizada. El presupuesto original de fase es de 12 horas. Reservar la próxima sesión de 2 horas para F0-03.
- **Próxima tarea concreta y criterio de aceptación.** F0-03. Cargar Ventas, desconectar, confirmar, cerrar y volver a abrir. Al reconectar, verificar una venta, un comprobante, cero pendientes y ninguna operación visible desde otra cuenta. Repetir en Android físico cuando esté disponible.

### 22 de diciembre de 2026 · Fase 0 · Segunda sesión

- **Tarea y estado.** F0-03 parcial. Copia limpia de main en f3a4561, que integra 92a007a. Se conservan las instrucciones, el calendario y el mapa de flujos de TASKS.md.
- **Cambio observable para el vendedor.** Si la respuesta de la caja trae un comprobante incorrecto, la venta queda pendiente. «Reintentar ahora» recupera el comprobante sin repetir la venta. Antes, cualquier id con valor autorizaba borrar el pendiente. Dos de tres casos nuevos fallaron antes de corregirlo.
- **Archivos modificados.** En src/lib, sale-outbox.ts, sale-outbox.test.ts, sale-receipt.ts y sales.ts. También src/app/api/ventas/route.test.ts, README.md, TASKS.md y este registro.
- **Comandos y resultados.** Node 24.22.3 y npm 11.19.1. Variables de CI locales, VERCEL=0. Pasaron `npm ci --no-audit --no-fund`, `npm run db:generate` y `npm test` inicial (348/348). Tras corregir, `node_modules/.bin/vitest run src/lib/sale-outbox.test.ts src/app/api/ventas/route.test.ts` pasó 22/22. Pasaron `npm run lint`, `npm run typecheck`, `npm test` (351/351 en 36 archivos), `npm run build` y `git diff --check`. Sin dependencias ni migraciones nuevas.
- **Pruebas simuladas, reales y pendientes.** Chromium 156 a 360 × 800, America/Hermosillo, perfil temporal persistente, Next local y SQLite independiente con diez migraciones. Datos sintéticos y red simulada. En A confirmar en efectivo sin red una chamarra de $350 MXN con costo de $200. Ver un pendiente y cero ventas. Cerrar pestaña y navegador. Reabrir el perfil en B y comprobar que su pieza sigue disponible y no hay aviso ni envío de A. Regresar a A, dejar pasar el POST y sustituir solo el id de respuesta por sync_ y 64 ceros. El pendiente sobrevive. Al reintentar, dos respuestas del servidor comparten ID, queda una venta por $350 y cero pendientes. Dos recorridos completos aprobados sin desbordamiento. Se corrigieron el campo defects del formulario de prueba y un selector ambiguo. Al cerrar con la pestaña abierta ya había una venta al comprobar B. Para aislar el cambio de cuenta se cerró primero la pestaña de A. Falta verificar la restauración automática de pestañas y Android físico.
- **Riesgos y recuperación.** Se conserva el ID anterior, comprobado contra la implementación de Node. Requiere contexto seguro o localhost. Ante una respuesta incierta conservar los datos del navegador y reintentar con la misma cuenta. Para revertir el código, restaurar la versión previa y recompilar sin tocar la base. Con las escrituras detenidas, se usó sqlite3.backup y se copió public/uploads a una carpeta aparte. Se restauraron ambos en otro directorio. Se compararon las filas de 10 negocios, 9 piezas, 9 claves y 4 ventas de todos los ensayos. Integridad y claves foráneas correctas. Las 9 imágenes coincidieron byte por byte y pudieron abrirse. Sin servicios externos de negocio ni despliegue.
- **Tiempo y estimación restante.** Unos 5 minutos de ejecución automatizada. Reservar 2 horas de la fase para los siguientes ensayos. El tiempo automático no mide el esfuerzo de validación en tienda.
- **Conflicto comprobado.** Con $350 pendientes sin red, un segundo cliente HTTP con la misma sesión vendió la pieza por $320 mediante transferencia. Al reconectar y recargar, el aviso persistió hasta pulsar «Entendido». Se conservó una sola venta por $320 y ninguna venta en B.
- **Próxima tarea y aceptación.** F0-03. Reabrir con restauración automática de pestañas y registrar el orden de los envíos al cambiar de cuenta. Solo A debe poder confirmar su pendiente, una vez. B no debe ver la operación. Repetir con Android físico y HTTPS en un entorno de prueba autorizado.

### 22 de diciembre de 2026 · Fase 0 · Tercera sesión

- **Tarea y estado.** F0-03 parcial. Se comprobó que main en f3a4561 conservaba los ocho archivos del parche anterior con `git apply --reverse --check`. Se mantuvieron los cambios locales.
- **Cambio observable.** Una pestaña de A con una venta pendiente seguía mostrando la referencia al reconectar con sesión B aun después del rechazo 403. Se reprodujo antes del cambio. Ahora los rechazos 401 y 403 ocultan el contenido de la página, detienen los reintentos de esa bandeja y actualizan la sesión. La venta permanece en IndexedDB. Si la vista no cambia, hay un botón para actualizarla.
- **Archivos modificados en esta sesión.** src/components/SaleSync.tsx, src/lib/sale-outbox.test.ts, src/app/api/negocios/route.test.ts, README.md, TASKS.md y PROGRESS.md.
- **Comandos y resultados.** Con las variables de CI locales y VERCEL=0, Vitest de bandeja y ventas 24/24, negocios 13/13. Pasaron `npm test` (354 en 36 archivos), `npm run lint`, `npm run typecheck`, `npm run build` y `git diff --check`. La prueba integrada usa sesiones de SQLite con cookies simuladas. Una sucursal distinta, otra cuenta y una sesión ausente dejaron cero ventas. Volver a la original y repetir devolvió un único comprobante.
- **Pruebas de navegador.** Next local y SQLite independiente con datos ficticios. Captura en Chromium 156 con emulación 360 × 800 y red desconectada al confirmar. Al reabrir con `--restore-last-session`, se consultaron las entradas de red de /api/ventas, IndexedDB y SQLite. A recibió un 201 por $350 en efectivo y cero pendientes. La recarga no envió nada. Al restaurar con B hubo cero envíos, una pieza de B disponible y un pendiente de A sin mostrar. Volver a A produjo un 201. En pestaña abierta con cambio de sesión se observó 403, vista de B y cero ventas hasta volver a A. Sin cookie se observó 401, inicio de sesión y pendiente intacto. El README incluye los pasos manuales.
- **Origen del catálogo.** Con APP_URL=https://localhost:3443 y certificado temporal de prueba se comparó el PNG del QR con el generado por la misma biblioteca para la URL HTTPS esperada. Se verificaron el enlace canónico, la imagen pública JPEG de 1080 × 1080 y el retiro de la ficha y foto (410 en foto) al vender. Falta escanear con cámara física y dominio externo.
- **Riesgos y recuperación.** Varios arranques controlados por Playwright mostraron pestañas vacías aunque el perfil guardó la URL. Se repitieron los tres escenarios iniciando Chromium directamente y conectando la automatización después. La corrección actúa al recibir el rechazo del servidor. Una pestaña sin red puede conservar información previamente cargada. Cerrar las pestañas al compartir el dispositivo. No borrar datos del sitio con ventas pendientes. Para revertir el cambio de interfaz basta restaurar SaleSync.tsx y recompilar. Sin migraciones, publicación ni servicios de pago.
- **Tiempo y estimación restante.** Unos 6 minutos de ejecución automatizada. Reservar una sesión de 2 horas para la siguiente verificación local. Siguen pendientes Android físico, dominio HTTPS externo y restauración en Turso y Blob de prueba.
- **Próxima tarea y aceptación.** Mientras falte acceso físico, ampliar F0-02 con dos altas simultáneas para la última posición de una paca. Debe quedar una pieza, un costo asignado y una foto. El reintento ganador debe recuperar la pieza y el otro intento informar que la paca está llena.

### 23 de diciembre de 2026 · Fase 0 · Último lugar de una paca

- **F0-02.** En main 7c29ada, dos solicitudes idénticas podían recibir 201 y 409. El segundo envío veía la paca llena después de consultar la clave y antes de crear la pieza. Ahora vuelve a consultar la clave del negocio al detectar el conflicto y comprueba los datos y la foto. Si coinciden, devuelve la pieza original. Un alta distinta sigue recibiendo el aviso de paca completa.
- **Archivos.** En src/app/api/productos, route.ts y request-key.test.ts. También README.md, TASKS.md y PROGRESS.md.
- **Pruebas.** Linux, Node 24.22.3, npm ci y npm run db:generate. Antes del arreglo, npm test -- src/app/api/productos/request-key.test.ts falló en 1 de 9 casos. Después pasaron npm run lint, npm run typecheck y npm test (356 pruebas en 36 archivos). SQLite real, sesión y fotos simuladas. Una barrera obliga a ambas altas a superar la primera consulta. Se repiten los dos envíos y se comprueban las respuestas, una pieza en posición cero con costo de $123.45 MXN, su clave y una foto restante.
- **Flujo móvil.** Pasó npm run build. Chromium a 360 × 800 con dos formularios abiertos antes de guardar, datos ficticios y SQLite independiente. La primera pestaña obtuvo 201. La segunda mostró el aviso al guardar y reintentar (409 en ambos casos), conservó el nombre y no tuvo desbordamiento horizontal. Se verificó la posición cero, el costo de $123.45 y una única foto en disco.
- **Riesgos y recuperación.** Sin migraciones ni despliegue. Se puede revertir route.ts y recompilar. La eliminación de fotos en Blob sigue pendiente de prueba remota.
- **Tiempo y siguiente tarea.** Aproximadamente cinco minutos. Reservar dos horas para probar la recuperación de contraseña en móvil con dos sesiones y comprobar que ambas se revocan, que la contraseña anterior falla y que la nueva permite entrar. F0-03 sigue pendiente en Android físico, HTTPS externo y almacenamiento remoto.

### 23 de diciembre de 2026 · Fase 0 · Recuperación de contraseña

- **F0-02 y F0-03.** Sobre main 73aac69, al abrir el enlace en la misma pestaña seguía visible el aviso de correo enviado. La página ahora detecta los cambios del fragmento de la dirección y abre un formulario limpio, incluso al volver a abrir un enlace usado.
- **Archivos.** src/app/(auth)/recuperar/page.tsx, src/app/api/auth/recuperar/route.test.ts, DEMO.md, TASKS.md y PROGRESS.md.
- **Verificación local.** npm run lint, npm run typecheck, npm test (356 pruebas en 36 archivos), npm run build y git diff --check. La prueba de API conserva dos sesiones tras un enlace alterado y verifica cero tras el cambio.
- **Prueba móvil.** Chromium a 360 × 800 con tres perfiles, SQLite aislado y entrega de Resend simulada. Antes faltaba el campo de contraseña. Después, el enlace abrió la captura y desapareció de la dirección al guardar. Se esperó la redirección a /login tras recargar ambos paneles porque la primera comprobación leía la URL demasiado pronto. Contraseña anterior 401, nueva 200, enlace usado 400 y campo de correo vacío al pedir otro. Sin desbordamiento horizontal en los estados probados.
- **Límites y recuperación.** No se enviaron correos reales. Pendientes Android físico y entrega real. Sin migraciones. Para revertir la interfaz, restaurar la página anterior y recompilar.
- **Tiempo y próxima tarea.** Aproximadamente cuatro minutos. Reservar dos horas para F0-04. Revisar /demo y la cobertura de CI, documentar recursos y requisitos de Meta con fuentes oficiales, sin abrir cuentas.

### 24 de diciembre de 2026 · Fase 0 · F0-04

- Sobre main c633c15 se revisaron las cuatro piezas de ejemplo, sus fotos y el flujo de CI existente. DEMO.md recoge el ejercicio móvil y los requisitos de Meta. Se actualizaron TASKS.md y la hoja de ruta.
- En /demo, Inicio muestra el cobrado neto del día y su detalle por pieza. Antes había que revisar ventas individuales. src/lib/demo.ts suma movimientos por fecha de Hermosillo, incluidos apartados. src/app/demo/page.tsx y demo.css presentan el desglose y el acceso a cobros pendientes.
- Verificación local con Node 24.22.3 y SQLite desechable. Pasaron npm run lint, npm run typecheck, npm test (358 pruebas en 36 archivos), npm run build y git diff --check. Dos pruebas nuevas en src/lib/demo.test.ts cubren el corte del día, neto negativo, anticipos, devoluciones y liquidación.
- Chromium móvil a 360 y 390 × 800. En #021 se registró una transferencia ficticia de $100.25, se recargó, se ocultaron los datos y se reinició la tienda. Sin desbordamiento horizontal. Sin migraciones ni nuevas dependencias. Para revertir el cambio funcional basta restaurar los cuatro archivos de src de esta entrega y recompilar.
- Sin ejecución remota de Actions, cuentas externas, mensajes ni despliegue. Sigue pendiente F0-03 en Android físico, HTTPS externo y almacenamiento remoto. Próximo paso local independiente de credenciales, revisar el modelo de clientes y oportunidades de F1-01.

### 24 de diciembre de 2026 · Fase 1 · Interesados en /demo

- Prototipo local parcial de F1-01 a F1-04 sobre c633c15 y la entrega de cobrado neto. src/lib/demo-leads.ts y demo.ts agrupan por teléfono mexicano y pieza dentro de la tienda de ejemplo. src/app/demo/Interested.tsx, page.tsx y demo.css permiten registrar, buscar, revisar y vender con atribución explícita. Guía en DEMO.md.
- Pasaron npm run lint, npm run typecheck, npm test (361 pruebas en 37 archivos), npm run build y git diff --check. demo-leads.test.ts comprueba separación entre dos tiendas en memoria, números equivalentes, historial, exclusión de contactos del catálogo y atribución de la venta.
- Chromium a 360 y 390 × 800. Dos personas ficticias, tres oportunidades, recarga, búsqueda, segundo contacto, venta de #024, una oportunidad pendiente y reinicio con cero clientes. Sin desbordamiento en los estados comprobados.
- Sin migraciones, servicios externos ni publicación. Revertir el parche incremental devuelve el código a la entrega de cobrado neto. Reiniciar la demo elimina también sus datos locales. Para continuar, diseñar la persistencia aislada por negocio y las pruebas de autorización antes de admitir datos reales. F0-03 sigue pendiente en dispositivos y servicios externos.

### 27 de diciembre de 2026 · Auditoría AI Partner

- Punto de partida limpio 485c6e9. Hallazgos y cobertura en docs/AUDITORIA.md. Diseño y secuencia en docs/ARQUITECTURA.md, docs/DECISIONES.md y docs/ROADMAP.md.
- Primer incremento elegido según TASKS y el prototipo de interesados. Persistir clientes e historial de oportunidades aislados en el servidor. No activar envíos ni cobros.

### 27 de diciembre de 2026 · Primer incremento persistente

- F1-01 a F1-04 parciales. /app/clientes permite alta manual, historial, búsqueda local, filtros, estado, pérdida y vinculación explícita con una venta existente. Al vender o apartar se bloquea el contacto según disponibilidad sin inferir al comprador. La asociación con apartados todavía es por pieza. El teléfono normalizado no cruza tiendas.
- /app/resultados y el indicador de /app y Clientes cuentan ventas vinculadas sin sumar dos veces el ingreso. Los importes son previos a reembolsos. Falta integrar ajustes e intervenciones antes de estimar retorno comercial.
- Cambios en esquema y migración 20261227000000_crm, ejecutor local y de Turso, lib/crm, crm-input, phone, results, monthly-report, rutas, componentes, pruebas y documentación. No hay dependencias nuevas. Reversión mediante versión anterior de la aplicación conservando tablas aditivas y respaldo.
- Riesgos pendientes. Listados completos en memoria para el primer piloto, sin paginación. El vínculo de venta requiere confirmación y no incluye corrección posterior en interfaz. Faltan consentimiento, roles, retención, límites y controles del canal. El piloto con datos reales queda pendiente. Próxima tarea propuesta, consentimiento por propósito con revocación auditable que impida programar o enviar seguimientos.
- Verificación final local. npm run lint, npm run typecheck, Vitest 369/369 en 39 archivos, npm run build con VERCEL=0 y git diff --cached --check. Se utilizó la secuencia sin reset del README. Los 42 casos de migración incluyen actualización aditiva y reintento con un cliente y ventas existentes.
- Playwright en Chromium emulado a 360 × 800 contra Next compilado y SQLite independiente. Registro y producto sintéticos por API, consulta manual en pantalla, recarga, búsqueda, seguimiento, apertura de caja, venta por API y confirmación visual del comprador. Una operación de $350.25 MXN con costo $200 dejó $150.25 de margen y $350.25 vinculados, con tres eventos, filtro Hoy y mes anterior vacío. Sin desbordamiento en los puntos revisados. La primera espera de ocho segundos venció tras registrar la consulta. Dos recorridos posteriores con espera ampliada pasaron, el último incluyó Resultados. Sin Android físico, proveedores externos, publicación ni modificaciones en producción.

### 27 de diciembre de 2026 · Fase 1 y F2-04 parcial · Permisos

- Base verificada en main, 5fdae3c (PR 41). El entorno estaba vacío. Se recuperaron el commit y los 226 archivos mediante GitHub, con comprobación de identificadores y árbol. El documento maestro disponible es SegundaSmart_AI_Partner_Codex.md. Se confirmó el CRM manual anterior y el vínculo de venta. El estado Seguimiento pendiente se aceptaba sin permiso.
- En /app/clientes se registran autorizaciones y bajas independientes de Seguimiento y Promociones. La baja de seguimiento retira los pendientes de todas las piezas de ese cliente y negocio. Una autorización posterior no recupera tareas canceladas. Los permisos se pueden cambiar incluso con una pieza vendida. No se activa mensajería, agenda ni cambios económicos.
- Cambios en prisma/schema.prisma, migración 20261227010000_consent, scripts/database-migration.mjs, src/lib/crm y crm-input, Clients.tsx, pruebas de clientes y migración, README, TASKS, arquitectura y hoja de ruta. Sin dependencias adicionales.
- Pruebas de API con SQLite y datos sintéticos para separar propósitos y negocios, bajas iniciales, claves repetidas, decisiones obsoletas y pendientes heredados. Ensayo de actualización con cliente y ventas, reintento en ambos ejecutores y comprobación de claves externas. Antes de migrar datos reales respaldar base y fotos y verificar recuentos en copia según README. Si se revierte la aplicación, conservar la tabla y suspender seguimientos porque el código anterior desconoce las bajas.
- Corrección de interfaz en src/app/api/clientes/route.ts y Clients.tsx. Se reprodujo un guardado HTTP 200 con lista vacía o permiso desactualizado hasta recargar. Se descartaron dos soluciones intermitentes basadas en navegación. La respuesta sin caché devuelve la oportunidad del alta o edición y, para permisos, las oportunidades del cliente de la sesión en esa tienda. El vínculo de venta recarga el total del servidor. Prueba de regresión de la respuesta al retirar dos pendientes.
- Playwright con Chromium a 360 × 800 y Next compilado, dos recorridos finales consecutivos con datos sintéticos. Registro y producto por API, primera consulta visible sin recarga manual, opción deshabilitada comprobada mediante la propiedad nativa y :disabled, autorización, seguimiento, baja inmediata, recarga con dos decisiones y sin desbordamiento. La primera prueba usó una sesión de API que recibió 401 por HTTP local. Se usó la sesión normal de Chromium en localhost sin modificar las cookies de la aplicación.
- Riesgos pendientes. El historial completo se carga en memoria. La declaración manual no verifica por sí sola que una plantilla o canal sea elegible. Sin pruebas en Android físico, HTTPS externo, Turso, Blob ni proveedores de mensajes. Mantener el piloto real desactivado.
- Tiempo aproximado de sesión de 16 minutos. Próximo incremento estimado de una sesión de dos horas, F1-04, vincular un apartado vigente por confirmación explícita. Con dos interesados en la misma pieza solo el elegido debe quedar asociado. Rechazar identificadores ajenos y apartados cancelados o reemplazados sin cambiar saldos ni deducir identidad por nombre.
- Verificación final con Node 24.22.3. npm ci, prisma generate, prisma migrate deploy sobre test.db nueva, migrador local repetido en dev.db, VERCEL=0 npm run build, npm run lint, npm run typecheck, Vitest 373/373 en 39 archivos, git diff --check y git apply --check en la base original. SQLite integrity_check correcto y foreign_key_check vacío. Sin commits, publicación ni cambios en producción.

### 27 de diciembre de 2026 · Fase 1 · F1-04

- Base limpia main b10b27f, PR 42. El maestro disponible es SegundaSmart_AI_Partner_Codex.md. Confirmados permisos por finalidad, bajas y vínculo de venta. En la base, Clientes consultaba únicamente productId del apartado y los dos casos nuevos de vinculación recibieron 422.
- El vendedor confirma el apartado vigente en Contacto e historial. Solo el interesado elegido figura como vinculado. Se conserva el evento después de cancelar o liquidar. La atribución de venta sigue siendo explícita. También se reprodujo que un seguimiento pendiente reaparecía al cancelar. Ahora se retira al apartar, cancelar o vender en la misma transacción y se respetan las demás piezas.
- Archivos de esquema y migración 20261227020000_reservation_link, scripts/database-migration.mjs, rutas de clientes y apartados, Clients.tsx, crm, crm-input, follow-ups, sales, pruebas de clientes y migraciones. Guía en README, TASKS, maestro, arquitectura y hoja de ruta.
- SQLite local con datos sintéticos y sesión simulada en Vitest. Dos confirmaciones concurrentes dieron 200 y 409, un vínculo y un evento. Se probaron reintento, otra tienda, otra pieza, cancelación y reemplazo. Con $100 iniciales, $50.25 de abono y $200 finales quedó una venta por $350.25 sin atribución automática. Ensayo de migración con apartado y venta existentes, reintento y comprobación de claves externas.
- Antes de migrar datos reales, respaldar base y fotos, comparar recuentos y saldos en copia según README. Para revertir conservar tabla e índice y revisar pendientes. Falta corrección manual de un vínculo erróneo. Sin Android físico, HTTPS externo, Turso, Blob, envíos, commits ni despliegue.
- Verificación final con Node 24.22.3. Pasaron npm ci, npm run db:generate, npm test (378/378 en 39 archivos), npm run lint, npm run typecheck, VERCEL=0 npm run build y git diff --check. Tras crear el archivo dev.db vacío, prisma migrate deploy aplicó 13 migraciones. SQLite integrity_check correcto y foreign_key_check vacío en ambas bases.
- Chromium con Playwright a 360 × 800, Next compilado y SQLite independiente. Tras acotar el selector al título del historial, se comprobó la casilla obligatoria, el rechazo de una versión anterior a un abono, dos homónimos con teléfonos distintos, la confirmación visible sin recarga, persistencia al recargar, $150.25 abonados sin cambios y cancelación sin vínculo activo. Sin desbordamiento horizontal en las vistas comprobadas.
- Unos seis minutos de ejecución automatizada. Próxima sesión estimada de dos horas para F1-01 y F1-03, agenda interna de seguimiento por oportunidad con fecha de Hermosillo. Probar dos piezas del mismo contacto, aislamiento entre tiendas, permiso vigente y retirada al recibir la baja o al apartar, vender o cerrar. Mantener los envíos desactivados.

### 27 de diciembre de 2026 · Fase 1 · Agenda interna (F1-01 parcial, F1-03)

- **Punto de partida.** main 666e789, PR 43, copia limpia. El maestro disponible es SegundaSmart_AI_Partner_Codex.md. No existe SEGUNDASMART_AI_PARTNER.md. Se repitieron 378 pruebas y se confirmó en el código F1-04 como última tarea verificada. Seguimiento pendiente no tenía fecha.
- **Cambio observable.** Cada seguimiento exige una fecha de Hermosillo entre hoy y 12 meses. Clientes muestra Agenda con Vencidos, Hoy, Próximos y Sin fecha, y Atender abre la ficha aunque un filtro la oculte. El Resumen avisa de los que vencen hoy o antes. La baja del permiso retira todas las fechas del cliente. Apartar, cancelar, vender o cerrar retira solo la de esa pieza.
- **Defecto corregido.** La ficha mostraba la última modificación en lugar del último contacto, y esa hora cambiaba al apartar o vender. Ahora se toma del historial sin contar vínculos de caja.
- **Archivos.** prisma/schema.prisma, migración 20261227030000_follow_up, scripts/database-migration.mjs. En src/lib, agenda, crm, crm-input, follow-ups, report-day y sales. Rutas de clientes y apartados, Clients.tsx, clientes.css, páginas de Clientes y Resumen, pruebas y documentación. Sin dependencias nuevas.
- **Comandos y resultados.** Node 22.24.0 y npm 10.9.9. Pasaron npm ci, npm run db:generate, npm run lint, npm run typecheck, npm test (389/389 en 40 archivos), VERCEL=0 npm run build y git diff --check. El migrador local aplicado dos veces sobre una base vacía no cambió nada la segunda vez.
- **Pruebas de API con SQLite.** Dos piezas del mismo contacto con fechas propias, reintentos, dos programaciones simultáneas (200 y 409, un evento), otra tienda, fechas ausentes, imposibles, pasadas o a más de un año y retiro por baja, apartado, venta y cierre. La migración conserva pendientes y ventas sin inventar fechas.
- **Prueba móvil.** Chromium emulado a 360 × 800 contra Next compilado y SQLite independiente, dos recorridos consecutivos con datos sintéticos, sin errores de consola ni desbordamiento. El vencimiento se simuló cambiando la fecha en la base. Un intento anterior falló porque seguía activo el servidor de la compilación previa y otro porque el guion consultaba un negocio anterior. Se corrigieron el arranque y el guion, no la aplicación.
- **Límites y recuperación.** La agenda no envía mensajes ni notificaciones. Una pantalla abierta al cambiar el día necesita recargarse para reagrupar. Las piezas de la prueba móvil se insertaron en la base sin pasar por el alta con foto. Sin Android físico, HTTPS externo, Turso ni Blob. Para revertir, conservar la tabla y revisar los pendientes. El build de producción en Vercel crea la tabla en Turso, por lo que conviene respaldar antes de integrar en main.
- **Próxima tarea y aceptación.** F1-01, preferencias del cliente (qué busca y presupuesto máximo). Deben quedar aisladas por tienda, sin duplicarse al reintentar y sin otorgar permiso de contacto.

### 27 de diciembre de 2026 · Fase 1 · Preferencias (F1-01 parcial)

- **Cambio observable.** Qué busca, en cada ficha de Clientes, guarda categoría, detalle y presupuesto máximo, y enlaza piezas disponibles que coinciden. Una categoría repetida se reemplaza. Se puede quitar. No otorga permisos ni envía avisos.
- **Archivos.** prisma/schema.prisma, migración 20261227040000_customer_interest, scripts/database-migration.mjs, src/lib/interests, crm y crm-input, ruta y pantalla de clientes, pruebas y documentación. Sin dependencias nuevas.
- **Comandos y resultados.** Node 22.24.0. Pasaron npm run lint, npm run typecheck, npm test (394/394 en 41 archivos), VERCEL=0 npm run build y git diff --check. Una prueba nueva detectó que se aceptaban categorías formadas solo por símbolos. Ahora se exige una letra.
- **Pruebas.** API con SQLite para envíos simultáneos, reemplazo, presupuesto exacto e inválido, límite de 10, otra tienda, falta de sesión y retiro repetido. Migración sobre clientes y ventas existentes en ambos ejecutores.
- **Prueba móvil.** Chromium emulado a 360 × 800 con Next compilado y SQLite independiente, dos recorridos completos junto con la agenda, sin errores de consola ni desbordamiento.
- **Límites.** Las coincidencias se calculan con las piezas cargadas al abrir la página. Las categorías son texto libre y dos nombres distintos no se relacionan. Sin Android físico, HTTPS externo, Turso ni Blob.
- **Próxima tarea y aceptación.** Con F1-01 pendiente solo de conversaciones, seguir con F2-01. Verificar la documentación oficial vigente de Meta, definir la interfaz de mensajería y un adaptador simulado con Conversation y Message. Reproducir tres veces el mismo evento debe dejar un solo mensaje, aislado por tienda, con los envíos reales desactivados.

### 27 de diciembre de 2026 · Fase 2 · F2-01 parcial

- **Alcance.** Interfaz de mensajería, adaptador simulado y persistencia de conversaciones y mensajes. Sin cambios visibles para el vendedor, sin webhook y sin envíos reales.
- **Archivos.** src/lib/messaging, prisma/schema.prisma, migración 20261227050000_messaging, scripts/database-migration.mjs, pruebas y documentación. Sin dependencias nuevas.
- **Decisiones.** La persona se identifica con un ID opaco porque Meta puede omitir el teléfono. La baja de Seguimiento bloquea también las respuestas manuales, criterio conservador por revisar con el propietario.
- **Comandos y resultados.** Node 22.24.0. Pasaron npm run lint, npm run typecheck, npm test (403/403 en 42 archivos), VERCEL=0 npm run build y git diff --check. Las pruebas de mensajería se repitieron cinco veces sin fallos.
- **Pruebas.** Evento repetido tres veces a la vez, mismo ID en dos tiendas, canal desconocido, persona sin teléfono, desorden, reloj adelantado, envíos apagados, ventana vencida, baja, doble envío, proveedor caído y rechazo. Migración sobre datos existentes en ambos ejecutores.
- **Bloqueo.** developers.facebook.com no es accesible desde este entorno. Solo se consultaron resúmenes de búsqueda de ese dominio (reintentos hasta siete días con posibles duplicados, firma HMAC-SHA256 en X-Hub-Signature-256, teléfono omitible). Leer las páginas completas antes de escribir el adaptador real.
- **Límites.** Los mensajes pendientes o inciertos no se concilian todavía. Sin estados de entrega. Sin flujo móvil porque no hay pantalla.
- **Próxima tarea y aceptación.** F2-02 con la documentación accesible, webhook con verificación de firma sobre los bytes originales. Una firma inválida no debe modificar nada. Si continúa el bloqueo, avanzar con la bandeja de F2-03 sobre los datos guardados.

### 27 de diciembre de 2026 · Fase 2 · F2-03 parcial

- **Cambio observable.** /app/mensajes muestra conversaciones con «Por responder», historial, respuesta manual y resultado de cada envío. Si no se puede responder explica el motivo. Sin canal conectado dirige a Clientes. El acceso solo aparece cuando la tienda tiene un canal, y hoy no hay forma de crear uno desde la aplicación.
- **Defectos corregidos.** La baja de un cliente registrado después de escribir no se consultaba hasta su siguiente mensaje. Clientes tocaba los bordes de la pantalla por faltar la clase page-content.
- **Archivos.** src/app/app/mensajes, src/app/api/mensajes, src/lib/messaging (inbox, input e index), página y lista de Clientes, y documentación. Sin migraciones ni dependencias nuevas.
- **Comandos y resultados.** Node 22.24.0. Pasaron npm run lint, npm run typecheck, npm test (408/408 en 43 archivos), VERCEL=0 npm run build y git diff --check.
- **Prueba móvil.** Chromium emulado a 360 × 800, SQLite independiente y datos sintéticos insertados en la base. En modo desarrollo con el simulador se perdió a propósito la respuesta HTTP y al reintentar quedó un solo mensaje. Con la compilación de producción el simulador quedó bloqueado y sin formulario. Sin desbordamiento y con margen lateral.
- **Límites.** Los mensajes nuevos se ven al pulsar Actualizar. Sin fotos, estados de entrega ni control del agente. Un envío sin confirmar no se concilia. Sin Android físico.
- **Próxima tarea y aceptación.** F2-02, con developers.facebook.com accesible. Una firma inválida no modifica nada y un evento repetido deja un mensaje.

### 27 de diciembre de 2026 · Fase 2 · F2-02

- **Cambio observable.** Ninguno hasta conectar un número. La bandeja ya puede mostrar Enviado, Entregado, Leído o No se entregó.
- **Implementación.** /api/webhooks/whatsapp, src/lib/messaging (whatsapp y events, más adapter, inbox, index y simulated), migración 20261227060000_delivery_status, .env.example, pruebas y documentación. Sin dependencias nuevas. Documentación de Meta leída tras autorizar el propietario el dominio.
- **Comandos y resultados.** Node 22.24.0. Pasaron npm run lint, npm run typecheck, npm test (418/418 en 44 archivos), VERCEL=0 npm run build y git diff --check. Los 10 casos del webhook se repitieron cuatro veces.
- **Pruebas.** Firma ausente, ajena, alterada o sin secreto con cero cambios. Tres entregas simultáneas con un mensaje. Dos tiendas en un lote, número desconocido, persona sin teléfono, elementos ilegibles, límite de 3 MB, estados en desorden, cambio de número que conserva la baja y error real de SQLite a mitad del lote con reintento sin duplicados. Una prueba inicial falló por espiar el cliente de Prisma y se sustituyó por el error real.
- **Prueba por HTTP.** Contra la compilación de producción, con firmas de OpenSSL y datos sintéticos, dos recorridos con Chromium emulado a 360 × 800. Sin variables configuradas responde 503.
- **Límites.** Sin eventos reales de Meta. Los mensajes a un número sin registrar se descartan. Un lote de 1000 elementos no se midió contra Turso, si excede el tiempo Meta reintenta y continúa. Las fotos se guardan como contenido que no es texto. Grupos no contemplados.
- **Próxima tarea y aceptación.** Alta del número por tienda, con envíos apagados, sin permitir que dos negocios registren el mismo. Después el envío por Cloud API en una cuenta de prueba autorizada.

### 27 de diciembre de 2026 · Fase 2 · Alta del número de WhatsApp

- **Cambio observable.** Con el servidor configurado, Clientes ofrece Mensajes y desde ahí se asocia el número de la tienda. Sin configurar, la pantalla lo explica y no muestra formulario.
- **Implementación.** src/lib/messaging/channel.ts, input.ts, /api/mensajes/canal, /app/mensajes/canal y accesos desde Mensajes y Clientes. Variable nueva WHATSAPP_LINK_CODE. Sin migración ni dependencias.
- **Decisión.** El registro es abierto, por lo que un código que solo conoce quien administra el servidor evita reclamar el número de otra tienda. Es suficiente para un piloto. Para altas sin intervención habría que usar el registro oficial de Meta.
- **Comandos y resultados.** Pasaron npm run lint, npm run typecheck, npm test (424/424 en 45 archivos), VERCEL=0 npm run build y git diff --check.
- **Navegador.** Compilación de producción, Chromium emulado a 360 × 800 y datos sintéticos. Teléfono en lugar del identificador, código incorrecto, respuesta perdida y reintento, quitar y volver a asociar, número ocupado por otra tienda, mensaje firmado visible solo en la tienda correcta, y servidor sin configurar.
- **Fallo encontrado.** router.refresh() no aplicaba la respuesta en 4 de 12 altas, sin error. Dentro de una transición falló 14 de 30. Se sustituyó por recarga completa, con 10 de 10 altas correctas y después 12 recorridos seguidos. «Actualizar mensajes», que usa el mismo mecanismo, pasó 15 de 15. Otras pantallas que usan router.refresh() no se midieron.
- **Límites.** Sin cuenta real de Meta. No hay límite de intentos del código, por eso se exige que sea largo y aleatorio. Un número con conversaciones no se puede quitar desde la pantalla.
- **Próxima tarea y aceptación.** Recibir desde el número de prueba de Meta en un entorno autorizado. Después el envío por Cloud API.

### 27 de diciembre de 2026 · Fase 2 · Envío de respuestas por WhatsApp

- **Cambio observable.** Con permiso del servidor y los envíos activados por la tienda, la bandeja contesta por WhatsApp. Sin ambos sigue solo recibiendo.
- **Implementación.** whatsappAdapter, conciliación en events.ts, interruptor en /app/mensajes/canal, motivo de rechazo y aviso de respuestas sin confirmar. Variable nueva WHATSAPP_ACCESS_TOKEN. Sin migración ni dependencias.
- **Comandos y resultados.** Pasaron npm run lint, npm run typecheck, npm test (440/440 en 46 archivos), VERCEL=0 npm run build y git diff --check.
- **Pruebas.** Contrato exacto de la solicitud, clave repetida a la vez, destinatario por ID o teléfono, seis códigos de rechazo, cinco resultados inciertos sin reenvío y confirmados por el webhook, aviso anterior a la respuesta, otra tienda y registros sin datos privados.
- **Navegador.** Compilación de producción, Chromium emulado a 360 × 800 y Meta sustituido dentro del servidor. No salió ningún mensaje a la red.
- **Fallo corregido.** Con router.refresh() la respuesta enviada no apareció en 9 de 19 casos y el vendedor podía repetirla. Con recarga completa apareció en 20 de 20.
- **Límites.** Sin cuenta real de Meta. Solo texto. Un único permiso para todos los números del servidor. Quien pidió la baja sigue bloqueado aunque escriba, pendiente de decisión del propietario. Otras pantallas con router.refresh() no se midieron.
- **Próxima tarea y aceptación.** Recibir y contestar con el número de prueba de Meta en un entorno autorizado, y medir las pantallas restantes con router.refresh().

### 27 de diciembre de 2026 · Pantallas que no se actualizaban al guardar

- **Cambio observable.** Cambiar de negocio, completar un costo, registrar una venta y actualizar mensajes muestran siempre los datos guardados. Los datos ya se guardaban bien, fallaba solo la pantalla.
- **Causa.** La respuesta de router.refresh() quedaba preparada y sin aplicar. Se confirmó inspeccionando React. Repetir la actualización o navegar a la misma dirección no la desbloqueaba, un render de esa zona sí. Next 15.5.31, probado en una copia, no lo corrige.
- **Implementación.** Recarga completa en BusinessForm, CostCompletion y RefreshMessages, que pide confirmación si hay una respuesta escrita. SaleSync detecta la llegada de datos con renderedAt y ofrece recargar si no llegan. Sin migración ni dependencias.
- **Medición.** Compilación de producción, Chromium emulado a 360 × 800 y datos sintéticos. Negocios pasó de 3 de 10 a 15 de 15, costo de 6 de 10 a 15 de 15 y ventas de 8 de 10 a 30 de 30. Actualizar mensajes terminó en 40 de 40. Con red retrasada el aviso apareció y funcionó en 3 de 3. Registro, sesión, alta y edición de piezas no fallaron en 35 repeticiones cada uno y no se cambiaron.
- **Comandos y resultados.** Pasaron npm run lint, npm run typecheck, npm test (440/440 en 46 archivos), VERCEL=0 npm run build y git diff --check.
- **Límites.** Sin Android físico. Las mediciones son un guion local, no una prueba automática del repositorio.

### 27 de diciembre de 2026 · Clientes en el menú y agenda en Resumen

- **Cambio observable.** Clientes tiene acceso propio en el menú inferior y lateral, activo también en Mensajes. Resumen muestra siempre la agenda, con los tres seguimientos más urgentes o un estado vacío con enlace a Clientes. Sustituye al aviso que solo aparecía con pendientes. Cada seguimiento abre la ficha de su cliente.
- **Implementación.** AgendaSummary, nextFollowUps y countFollowUps, limitados al negocio y a piezas disponibles. Sin migración ni dependencias.
- **Comandos y resultados.** Pasaron npm run lint, npm run typecheck, npm test (440/440 en 46 archivos), VERCEL=0 npm run build y git diff --check. Dos pruebas existentes cubren ahora orden, límite, otra tienda, baja, apartado, venta y cierre en la agenda del Resumen.
- **Navegador.** Compilación de producción y Chromium emulado con datos sintéticos. Los seis accesos caben sin desbordar a 320, 360, 390 y 430 px. Escritorio revisado a 1280 px. Sin errores de consola.
- **Fallo conocido.** Un toque en el menú a veces no navega por el mismo defecto de Next 15.5. Ocurrió en 3 de 160 toques y el segundo funcionó. Ya sucedía antes de este cambio, con 5 de 72 en la copia anterior con Next 15.5.31. La agenda usa enlaces nativos y respondió en 64 de 64.
- **Límites.** Sin Android físico.
- **Próxima tarea y aceptación.** Corregir el toque sin respuesta del menú sin recargar formularios a medias ni perder ventas pendientes.

### 27 de diciembre de 2026 · Toques del menú sin respuesta

- **Cambio observable.** Los accesos del menú abren al primer toque.
- **Causa.** La respuesta llegaba en milisegundos, pero React dejaba la navegación suspendida sin aviso para retomarla. Se comprobó leyendo sus tareas pendientes en los casos atascados.
- **Implementación.** NavigationWake en el layout raíz despierta la navegación tras cada interacción. Cubre todas las páginas. Sin migración ni dependencias.
- **Medición.** Compilación de producción y Chromium emulado a 360 × 800, con y sin CPU frenada cuatro veces. Pasó de 17 fallos en 180 toques a 0 en 320, sin recargas completas. La prueba es más exigente que la anterior, que dio 3 en 160.
- **Regresión.** El texto y el foco de un formulario se conservan. Una respuesta retrasada 6 segundos abre con una sola solicitud. Atrás funcionó en 10 de 10. Registro, sesión, negocio, alta, edición, costo y venta, 10 de 10 cada uno.
- **Comandos y resultados.** Pasaron npm run lint, npm run typecheck, npm test (440/440 en 46 archivos), VERCEL=0 npm run build y git diff --check.
- **Límites.** Sin Android físico. Las mediciones son un guion local, no una prueba automática del repositorio. Una respuesta que tarde más de 15 segundos puede necesitar otro toque.

### 27 de diciembre de 2026 · F1-02 y F2-04 (28 de diciembre UTC)

- Base limpia de main 1721db7. El último cambio verificado fue la corrección del menú (c32c139). NavigationWake sigue montado en el layout. El maestro disponible es SegundaSmart_AI_Partner_Codex.md. TASKS.md y el código coincidían en que el CRM solo normalizaba teléfonos de México.
- F1-02. Clientes acepta teléfonos internacionales con + y conserva los diez dígitos para México. Se guarda un número por tienda, sin mezclar oportunidades. WhatsApp conserva el ID externo y reconoce el código de país sin + y el prefijo móvil mexicano anterior. La demo conserva su alcance mexicano.
- F2-04 parcial. Antes, una consulta internacional devolvía 422 y el webhook dejaba teléfono y cliente vacíos. Al cambiar de número, si el destino pertenecía a otra ficha con baja, el simulador aceptaba la respuesta. La bandeja y el envío ahora bloquean los conflictos de identidad hasta su revisión. Sin fusión automática de fichas.
- Cambios en src/lib/customer-phone.ts, crm-input.ts, messaging/{adapter,index,whatsapp}.ts, Clients.tsx, pruebas de clientes, webhook y mensajería, manifiesto, lockfile, README, maestro, TASKS y docs/{ARQUITECTURA,ROADMAP}. libphonenumber-js/min 1.13.19 aporta los datos por país sin mantener reglas propias para cada uno.
- SQLite y datos sintéticos. Reintento con dos formatos, dos piezas, dos tiendas, entradas inválidas, baja internacional, conflicto en la misma tienda y ausencia de bloqueo por una ficha ajena. En la primera ejecución dos casos concurrentes previos excedieron cinco segundos. Con TOKIO_WORKER_THREADS=8 pasaron 33/33 en Clientes y webhook sin modificar los límites.
- Sin migración ni despliegue. Sin cuenta de Meta, mensajes externos ni Android físico. No se reconstruyen teléfonos omitidos en conversaciones anteriores. Para volver a la versión anterior, desactivar envíos antes de revertir el código y reinstalar con npm ci, pues esa versión puede ignorar bajas internacionales.
- Verificación final con Node 24.22.3. npm ci inicial, npm run db:generate, npm run lint, npm run typecheck, npm test (444/444 en 46 archivos), VERCEL=0 npm run build y git diff --check. La prueba adicional del conflicto fallaba antes de corregir replyBlock y pasó después.
- Chromium 156 con Playwright y Next compilado, SQLite independiente con 17 migraciones. A 360 y 390 × 800 se rechazó un prefijo inválido, se registraron dos piezas con formatos distintos de un mismo número de Estados Unidos o Reino Unido y se verificaron recarga, búsqueda, historial y bloqueo sin formulario de respuesta. Sin desbordamiento. El guion temporal necesitó centrar el resumen y comprobar el detalle abierto.
- Sesión de unos siete minutos. Próxima tarea local F2-03, recepción de fotos con proveedor simulado. Reservar dos horas para verificar una imagen por mensaje repetido, acceso exclusivo del negocio y conservación del historial cuando la descarga falle. Pendiente el ensayo autorizado con Meta.

### 27 de diciembre de 2026 · F2-03 · Fotos entrantes (28 de diciembre UTC)

- **Punto de partida.** main limpio en 9050a51 integra 6f1a703. Comprobados el normalizador internacional de F1-02, el bloqueo de fichas en conflicto de F2-04 y la bandeja con estados y respuesta manual. La guía disponible es SegundaSmart_AI_Partner_Codex.md. La prueba nueva del webhook devolvió body nulo en vez del pie de foto antes de la corrección.
- **Cambio observable.** F2-03 parcial. La bandeja indica «Foto», permite abrir una copia privada y conserva texto e historial cuando falla la descarga. Tres entregas simultáneas del simulador generan un mensaje con foto y una descarga. El webhook firmado conserva el pie de foto. Sin descarga real de Meta ni envío de imágenes.
- **Archivos.** prisma/schema.prisma y migración 20261228000000_message_photo, scripts/database-migration.mjs, src/lib/database-migration.test.ts y src/lib/messaging/{adapter,events,inbox,index,photo,simulated,whatsapp}.ts. Ruta privada y pruebas de mensajes y webhook en src/app/api. Lista, detalle, MessagePhoto y estilos en src/app/app/mensajes. README, TASKS, docs/ARQUITECTURA y docs/ROADMAP.
- **Ensayo de migración.** SQLite sintético con negocio, canal, conversación y mensaje. Se respaldó con sqlite3.backup y se ejecutó dos veces scripts/migrate-database.mjs sobre la copia. Solo la primera cambió el esquema. Todas las filas previas coincidieron, MessagePhoto quedó vacía, integrity_check correcto y foreign_key_check vacío. Se probaron el segundo ejecutor, unicidad, límite de bytes y borrado en cascada. Al revertir código conservar la tabla. Proteger las copias de seguridad.
- **Móvil.** Next compilado, SQLite independiente con imágenes sintéticas y Chromium 156 con Playwright a 360 y 390 × 800. Se abrió el historial desde «Foto · En azul», se comprobó la imagen de 1280 px, el aviso de foto no disponible, el mensaje anterior, la ampliación y la ausencia de desbordamiento horizontal. B sin conversación recibió 404 para la imagen de A. El guion temporal pasó a consultar la respuesta HTTP con la sesión del navegador porque la navegación directa a un 404 vacío generaba error de Chromium.
- **Riesgos y siguiente paso.** Si el proceso se interrumpe tras guardar el mensaje, la foto queda sin descargar. No se conserva el ID del medio para reintentar. Siguiente incremento local F2-03, recuperación con proveedor simulado. Conservar la referencia privada y probar dos reintentos simultáneos tras una falla transitoria, una sola descarga de recuperación y cero acceso desde otra tienda. Reservar dos horas. Sin prueba física Android, Turso remoto, credenciales de Meta, despliegue ni commit.
- **Verificación y tiempo.** Unos ocho minutos de sesión. Node 24.22.3, npm ci --no-audit --no-fund, npm run db:generate y entorno local de CI con TOKIO_WORKER_THREADS=8. Mensajería 50/50. VERCEL=0 npm run build correcto. En paralelo con la compilación, npm test dio 446/447 por tiempo en el PNG de producto de 4096 × 4096. Sin cambiar el límite, npm test por separado pasó 447/447 en 46 archivos, incluido el PNG en 1.75 s. Pasaron npm run lint, npm run typecheck y git diff --check.

### 27 de diciembre de 2026 · F2-03 · Recuperación de fotos (28 de diciembre UTC)

- **Punto de partida.** main limpio en bab7272 integra 2c14736. La guía maestra disponible es SegundaSmart_AI_Partner_Codex.md. Confirmada la última entrega de F2-03 en el esquema, la bandeja y las pruebas. El código conservaba el texto y la imagen disponible, pero descartaba la referencia y salía al detectar duplicados. La primera prueba nueva registró una sola llamada al proveedor en total tras una caída y dos reentregas. Se esperaban dos, la fallida y la de recuperación.
- **Cambio observable.** F2-03 parcial. Tras una reentrega del simulador, «Actualizar mensajes» permite ver la foto junto al texto original una sola vez. La referencia queda fuera del historial. Dos reentregas en paralelo recuperan una imagen usando el ID inicial. Otra tienda y otro proveedor no pueden reclamarla. Un intento interrumpido se puede retomar tras 60 segundos y un resultado tardío no sustituye al ganador.
- **Segundo incremento.** Después de pasar 449 pruebas, cinco reentregas de un archivo inválido causaron cinco descargas. Ahora se elimina la referencia al primer rechazo de los bytes o al tercer fallo del proveedor. El mensaje se conserva. Estos límites son decisiones locales para el simulador. Sin nuevas entregas, un pendiente puede permanecer indefinidamente. No hay tarea programada ni recuperación retroactiva.
- **Archivos.** prisma/schema.prisma, migración 20261228010000_pending_photo, scripts/database-migration.mjs, src/lib/database-migration.test.ts, src/lib/messaging/{events,index,photo}.ts, src/app/api/mensajes/route.test.ts, README, TASKS, docs/{ARQUITECTURA,ROADMAP} y este registro.
- **Migración y reversión.** SQLite con dos negocios sintéticos, sesiones, canal, conversación, mensaje y foto sin bytes. Respaldo con sqlite3.backup y dos ejecuciones de scripts/migrate-database.mjs en otra copia. Solo la primera cambió el esquema. Todas las filas anteriores coincidieron, PendingPhoto vacía, integridad correcta y cero errores de claves foráneas. Verificados también el ejecutor de despliegue local y el borrado en cascada. Al revertir conservar la tabla y proteger el respaldo. Si falla la integridad detener escrituras y restaurar.
- **Pruebas.** Node 24.22.3, variables locales de CI, TOKIO_WORKER_THREADS=8 y VERCEL=0. Pasaron npm ci --no-audit --no-fund, npm run db:generate, npm run lint, npm run typecheck y npm test (450/450 en 46 archivos). Sin cambios de dependencias.
- **Compilación y móvil.** npm run build y git diff --check correctos. Next compilado, SQLite independiente y Chromium 156 con Playwright a 360 y 390 × 800. Tras el fallo simulado, el aviso y el pie de foto aparecieron sin revelar la referencia. Se reentregó el evento desde otro proceso y se tocó «Actualizar mensajes». Imagen de 1280 px, un mensaje por evento, historial anterior visible, sin desbordamiento. La ruta privada respondió 200 en A y 404 en B. El guion temporal se corrigió para resolver el enlace relativo o absoluto y esperar al elemento visible tras recargar.
- **Tiempo y siguiente paso.** Unos siete minutos de sesión. Reservar dos horas para F2-03, descarga de medios de WhatsApp con transporte HTTP simulado tras revisar la documentación oficial de Meta. Verificar el canal de origen, rechazar destinos no autorizados y cortar la lectura al superar 5 MiB. Pendientes prueba autorizada con Meta, Android físico y Turso remoto. Sin despliegue ni commit.

### 27 de diciembre de 2026 · F2-03 · Descarga de fotos de WhatsApp (28 de diciembre UTC)

- **Punto de partida.** main limpio en 098bfed integra ff1fd33. La guía está en SegundaSmart_AI_Partner_Codex.md. Confirmé la recuperación del simulador en receiveMessage, recoverPhoto y las pruebas. El webhook no pasaba un descargador y solo el simulador creaba PendingPhoto. Antes de conectar el webhook la prueba nueva registró cero consultas en lugar de una.
- **Cambio observable.** F2-03 parcial. Con la descarga habilitada, una foto recibida puede aparecer en el historial junto a su pie original. Si falla el proveedor se conserva el texto. Una reentrega puede recuperar el archivo sin duplicar el mensaje. El interruptor WHATSAPP_DOWNLOAD_PHOTOS vale 1 solo en la prueba, afecta a todo el servidor y es independiente del permiso para enviar.
- **Archivos.** src/app/api/webhooks/whatsapp/route{,.test}.ts, src/lib/messaging/{adapter,index,photo,whatsapp,whatsapp-photo,whatsapp-photo.test}.ts, README.md, TASKS.md, docs/{ARQUITECTURA,ROADMAP}.md y PROGRESS.md. Sin migraciones ni dependencias nuevas.
- **Pruebas.** Node 24.22.3, variables locales de CI, VERCEL=0 y TOKIO_WORKER_THREADS=8. Tras una instalación incompleta se repitió npm ci --no-audit --no-fund --prefer-offline y se generó Prisma. Pasaron npm run lint, npm run typecheck y npm test con SQLite desechable (465/465, 47 archivos). Se comprobaron el canal original, una falla 503, la ausencia de permiso, destinos prohibidos y el corte al primer byte sobre 5 MiB sin Content-Length.
- **Riesgos y reversión.** Contratos de Meta enlazados en docs/ARQUITECTURA.md. Transporte simulado, sin canal real, Android físico ni Turso remoto. Quitar la bandera y reiniciar para detener las descargas. Conservar las tablas privadas. No se garantiza reentrega y una referencia pendiente puede permanecer indefinidamente. Sin commit ni despliegue.
- **Compilación y móvil.** npm run build y git diff --check correctos. Next compilado con SQLite independiente, webhook firmado con datos sintéticos, HTTP simulado y Chromium 156 a 360 y 390 × 800. Tras el 503 se mostró el aviso. Dos reentregas y «Actualizar mensajes» dejaron una foto de 1280 px con un pie de foto, sin desbordamiento. Acceso HTTP 200 en A y 404 en B. El primer guion concatenaba el origen a una URL absoluta. Se corrigió la lectura de img.src y se repitió en una base nueva.
- **Tiempo y siguiente paso.** Unos ocho minutos de sesión. Reservar dos horas para F2-03. Probar un lote con varias descargas lentas y un texto posterior. Garantizar que se guarde el texto y se confirmen los eventos dentro del plazo de 60 segundos sin perder las referencias pendientes ni contabilizar intentos que no empezaron.

### 28 de diciembre de 2026 · F2-03 · Lotes de fotos lentas

- **Punto de partida.** main limpio en 116c85d integra 11e1c44. La guía está en SegundaSmart_AI_Partner_Codex.md. Confirmé la descarga opcional de WhatsApp, la reserva y la recuperación por reentrega. El webhook esperaba cada foto antes de guardar el mensaje siguiente. Con siete fotos, la primera repetida y un texto final, la prueba nueva registró ocho esperas de 10 s simulados. En la primera solo había un mensaje guardado y en la última aún faltaba el texto.
- **Cambio observable.** F2-03 parcial. El vendedor puede leer la consulta final mientras se procesan las fotos. Se guardan los mensajes y estados antes de descargar. Cada foto tiene como máximo un intento por lote. Desde los 45 s se conservan las referencias pendientes sin gastar intentos, incluso si el plazo vence durante la reserva. Una reentrega de las últimas dos fotos inició sus primeros intentos sin duplicar mensajes.
- **Archivos.** src/app/api/webhooks/whatsapp/route{,.test}.ts, src/lib/messaging/{events,index,photo,whatsapp-photo}.ts, README.md, TASKS.md, docs/{ARQUITECTURA,ROADMAP}.md y PROGRESS.md. Sin cambios de esquema ni dependencias.
- **Verificación.** Node 24.22.3, variables locales de CI, VERCEL=0 y TOKIO_WORKER_THREADS=8. Pasaron npm ci --no-audit --no-fund --prefer-offline, npm run db:generate, Vitest del webhook (16/16), npm run typecheck, npm run lint, npm run build y npm test (467/467 en 47 archivos con SQLite desechable). La base móvil independiente requirió crear el archivo vacío antes de prisma migrate deploy.
- **Riesgos y reversión.** El margen de 5 s para conversión, escritura y respuesta es una decisión local. La lectura de la petición, una base lenta o un lote demasiado grande aún pueden agotar el plazo. Quitar WHATSAPP_DOWNLOAD_PHOTOS y reiniciar para detener descargas. Conservar las tablas al revertir. Pendientes Meta autorizado, Android físico y Turso remoto. Sin commit ni despliegue.
- **Móvil y tiempo real.** Next compilado, webhook firmado con datos sintéticos y transporte simulado que esperó la cancelación real de cada solicitud. Chromium 156 sin interfaz a 360 y 390 × 800. En ambas vistas se abrió la conversación desde la consulta final y se vieron siete avisos de foto no disponible sin desbordamiento, antes de terminar el POST. HTTP 200 en 50.42 s. Siete referencias sin reserva, cinco con un fallo y dos con cero. git diff --check limpio.
- **Tiempo y siguiente tarea.** Unos cinco minutos de sesión. Reservar dos horas para F2-03. Tras un HTTP 200 puede no haber reentrega. Permitir al vendedor reintentar una foto pendiente desde la conversación con la descarga activa. Probar dos toques simultáneos, una descarga, cero acceso de otra tienda, respeto del límite de tres fallos y recuperación sin repetir el webhook.

### 28 de diciembre de 2026 · F2-03 · Reintento manual de fotos de WhatsApp

- **Punto de partida.** main en 116c85d con los cambios locales de lotes lentos conservados. El historial solo mostraba la disponibilidad y la ruta privada solo permitía GET. Las dos pruebas nuevas fallaron antes del cambio por falta del contador en el historial y del POST.
- **Cambio observable.** F2-03 parcial. «Reintentar foto» recupera una imagen pendiente sin esperar otra entrega de WhatsApp. El botón aparece con la descarga habilitada y referencia pendiente. Se desactiva durante el intento. El vendedor conserva su borrador y ve el resultado en la misma conversación.
- **Decisión.** La descarga manual comparte reserva y límite de tres fallos con el webhook. El contador que vio el vendedor debe coincidir al reservar. Incluso si la primera descarga falla antes de procesar el segundo toque, este no consume otro intento. El historial y el POST no exponen la referencia del medio.
- **Archivos.** src/app/api/mensajes/{[id]/foto/route.ts,route.test.ts}, src/app/api/webhooks/whatsapp/route.ts, src/app/app/mensajes/[id]/{MessagePhoto,page}.tsx, src/lib/messaging/{events,inbox,input,photo,whatsapp}.ts, README.md, TASKS.md, docs/{ARQUITECTURA,ROADMAP}.md y PROGRESS.md.
- **Riesgos y reversión.** Puede vencer el medio en el proveedor. Una referencia que nunca vuelve a intentarse sigue sin caducidad local. Para detener ambas vías de descarga quitar WHATSAPP_DOWNLOAD_PHOTOS y reiniciar. Sin migración ni dependencias nuevas. Pendientes Meta autorizado, Android físico y Turso remoto. Sin commit ni despliegue.
- **Pruebas.** Node 24.22.3 con variables locales de CI, TOKIO_WORKER_THREADS=8 y VERCEL=0. Vitest de mensajería y webhook 28/28 con SQLite, proveedor HTTP simulado, doble toque, sesión ausente, tienda ajena, descarga deshabilitada y agotamiento de intentos. Pasaron npm run typecheck, npm run lint, npm run build, npm test (469/469 en 47 archivos) y git diff --check.
- **Móvil.** Next compilado y Chromium 156 a 360 y 390 × 800 con copia SQLite del lote sintético anterior. En cada vista, escribir un borrador y tocar «Reintentar foto» sobre una foto sin intento previo. Comprobar botón desactivado durante la solicitud, error 503 simulado, segundo toque, imagen de 1280 px, borrador intacto y ausencia de desbordamiento. Tras recargar, una imagen por mensaje recuperado. El primer guion consultó durante la transición y encontró dos elementos temporales. Se esperó el recuento final y se repitió con la copia restaurada. SQLite conservó ocho mensajes, siete registros de foto, dos imágenes recuperadas y cinco referencias pendientes.
- **Tiempo y siguiente tarea.** Unos cuatro minutos de sesión. Reservar dos horas para F2-03, límite configurable de almacenamiento de fotos por negocio. Probar dos descargas simultáneas al borde del límite, conservar el texto y la referencia al faltar espacio, evitar el exceso y comprobar que la segunda tienda conserva su capacidad.

### 28 de diciembre de 2026 · F2-03 · Cuota de fotos privadas por negocio

- **Punto de partida.** main en 116c85d con los dos incrementos locales anteriores. El diff coincidía con el parche acumulado del reintento manual. recoverPhoto guardaba cada JPEG válido de hasta 512 KiB sin medir el total de la tienda. Antes de corregir fallaron dos pruebas nuevas. Con capacidad para un JPEG se guardaron los dos y faltaba el aviso de cuota agotada.
- **Cambio observable.** F2-03 parcial. Si la foto no cabe se conserva el texto, la referencia y el contador de fallos. El vendedor ve el aviso de espacio insuficiente y puede recuperar la foto tras ampliar el límite y actualizar la conversación. No se borran las imágenes anteriores.
- **Configuración.** Decisión local de 100 MiB por negocio, ajustable con MESSAGE_PHOTO_QUOTA_BYTES o su variante por ID de tienda. Cero y valores inválidos impiden nuevas descargas. Se cuentan los bytes de los JPEG privados de todos los canales de la tienda. La reserva se libera en la misma transacción que comprueba el espacio final y guarda la imagen.
- **Archivos.** src/lib/messaging/{photo,inbox}.ts, src/app/api/mensajes/{[id]/foto/route.ts,route.test.ts}, src/app/app/mensajes/[id]/{MessagePhoto,page}.tsx, README.md, TASKS.md, docs/{ARQUITECTURA,ROADMAP}.md y PROGRESS.md. Sin cambios de esquema ni dependencias.
- **Riesgos y recuperación.** Para volver a la cuota inicial quitar las variables de cuota y reiniciar todas las instancias. Para detener descargas de WhatsApp quitar WHATSAPP_DOWNLOAD_PHOTOS. La suma crece en costo con el historial. Falta medirla con Turso remoto. Las referencias y los textos ocupan espacio adicional. Sin Meta real, Android físico, commit ni despliegue.
- **Pruebas.** Node 24.22.3, variables de CI locales, TOKIO_WORKER_THREADS=8 y VERCEL=0. Pasaron Vitest de Mensajes y webhook (30/30), npm run typecheck, npm run lint, npm run build, npm test (471/471 en 47 archivos) y git diff --check. SQLite desechable con dos tiendas. Dos descargas sincronizadas en A dejaron una imagen y una referencia libre con cero fallos. B completó su propia cuota. La consulta de uso con Prisma y libSQL local devolvió los 9898 bytes esperados.
- **Móvil.** Next compilado, copia sintética con ocho mensajes, dos JPEG de 4949 bytes y HTTP simulado. Chromium 156 a 360 y 390 × 800 sin desbordamiento. Con límite de 9898 bytes se mostró el aviso sin consultar al proveedor. A 14846 bytes el reintento devolvió 507. Se conservaron el borrador, el texto, la referencia y el contador previo. A 14847 bytes se recuperó la foto con HTTP 200 y quedó visible en la segunda sesión. Uso final de 14847 bytes.
- **Tiempo y siguiente tarea.** Unos tres minutos de sesión. Reservar dos horas para F2-03, caducidad configurable de referencias privadas. Probar el instante de vencimiento, una reserva activa y dos tiendas con SQLite sintético. Conservar textos y JPEG existentes, impedir nuevas descargas de referencias vencidas y evitar aplicar una eliminación retroactiva sin una política de retención acordada.

### 28 de diciembre de 2026 · Demo pública de Mensajes · F2-03 y fase 8 parcial

- **Diagnóstico.** En main d91f9c5, /demo en producción a 360 px mostraba Interesados y carecía de acceso a Mensajes. La bandeja privada y la tienda de ejemplo usan persistencia separada. La prueba nueva falló inicialmente con «Pieza no disponible».
- **Cambio.** Acceso desde Inicio y /demo?vista=mensajes. Conversación ficticia con Luz, dos fotos pendientes, texto posterior, recuperación, ampliación de cuota de ejemplo, respuesta y reinicio independiente. Reutiliza IndexedDB sin borrar sesiones previas. Las fotos de public/demo usan 48 KiB de cuota inicial y 96 KiB al ampliarla para que el límite sea visible en dos pasos. Sin cambios en producción de WhatsApp, cuotas privadas, dependencias ni esquema.
- **Archivos.** src/app/demo/{page.tsx,DemoMessages.tsx,demo.css}, src/lib/{demo.ts,demo-chat.ts,demo.test.ts}, DEMO.md, README.md, docs/ROADMAP.md y PROGRESS.md.
- **Móvil.** Chromium 156 local sobre Next compilado a 360 y 390 × 800. Verificados acceso, historial, espacio, conservación de borrador, imágenes, respuesta, recarga, reinicio de conversación, regreso al inventario de ejemplo, ausencia de desbordamiento y cero solicitudes a la API de mensajes y Meta. El primer guion perdió el selector por etiqueta tras escribir. La captura de accesibilidad conservaba el texto. Se repitió usando el rol del campo.
- **Alcance y recuperación.** El ejercicio local reproduce el flujo visible. No prueba un canal real. El reinicio de conversación no descarta otras capturas. Para revertir se puede retirar la interfaz conservando el campo opcional de IndexedDB. Faltan Android físico y la demo completa de fase 8. Siguiente incremento de F2-03, caducidad de referencias privadas en SQLite sintético. Reservar dos horas.
- **Pruebas locales.** Unos cuatro minutos. Node 24, SQLite desechable y configuración local de CI. Pasaron Vitest de demo (11/11), npm run typecheck, npm run lint, npm run build, npm test (472/472 en 47 archivos) y git diff --check.
