# SegundaSmart

MVP local para que negocios de artículos de segunda mano administren piezas únicas, ventas, ganancias y un catálogo compartible.

## Funcionalidad

- Registro y acceso con contraseña protegida mediante `scrypt`, sesiones persistentes en cookie `HttpOnly` y cierre de sesión real.
- Cada cuenta crea su primer negocio al registrarse. Desde el nombre del negocio → `Mis negocios` puede crear y abrir otro o volver a uno propio. La propiedad queda persistida por usuario; todas las consultas privadas y mutaciones se limitan por el negocio activo obtenido de la sesión, nunca por datos enviados por el cliente.
- Inventario de piezas únicas con foto, costo, precio, condición, descripción y estado disponible/vendido.
- Sugerencia editable de descripción y precio. Usa OpenAI si se configura; ante ausencia, timeout o respuesta inválida usa una sugerencia local determinista.
- QR descargable que abre la pieza dentro del catálogo público.
- Venta atómica: una transacción reclama el producto solo si sigue disponible y después crea la venta. `Sale.productId` también es único.
- Alta única: cada alta lleva una clave de reintento por negocio; repetir el envío devuelve la misma pieza en lugar de crear otra (ver «Alta única ante reintentos»).
- Resumen global de ingresos y ganancias (`importe de venta - costo`) e historial de ventas paginado.
- Catálogo público por negocio, limitado en la consulta a productos disponibles, con enlaces reales de WhatsApp y Facebook.

## Experiencia de interfaz

- Sistema visual "Mostrador de hallazgos": verde bosque (#20634c), fondo #f6f8f6, blanco y menta; fuentes locales Segoe UI / Helvetica Neue / Arial sin Google Fonts, cifras tabulares, controles suaves, superficies redondeadas y marca de ciclo de flechas.
- El panel autenticado reúne balance acumulado real del negocio, hasta cuatro piezas disponibles recientes con venta directa y catálogo compartible por WhatsApp y Facebook. Balance de dos columnas en móvil y cuatro desde 1120px; lista y escaparate lateral desde 1200px.
- `Agregar pieza` permanece visible en navegación móvil fija y rail blanco de escritorio, con texto blanco sobre verde incluso activo. El alta usa tres secciones numeradas con encabezados horizontales en todos los tamaños: Conoce la pieza, Valor y Ficha publicable. Fotografías completas con `contain` en alta, inventario, resumen y catálogo.
- Navegación con ruta activa, acceso móvil permanente al catálogo y cierre de sesión, confirmación visible después de registrar una pieza y confirmación previa al cerrar una venta. En ventas con producto en URL, formulario e historial preceden al balance y la búsqueda; sin producto en URL, se muestra primero el balance compacto de tres columnas y la búsqueda.
- Diseño mobile first con foco visible, objetivos táctiles, movimiento reducido y estados de carga, error, vacío y éxito.
- Alta y acceso con validación compartida entre navegador y servidor, errores asociados a cada campo y foco en el primero inválido. El alta captura todos los datos y la fotografía antes de bloquear los campos durante el guardado; un fallo conserva los valores y permite reintentar. La sugerencia puede cancelarse, vence a los 15 segundos y permite guardar sin esperar; conserva el texto y precio propios y descarta respuestas si cambian los datos de la pieza durante la consulta.
- Ventas con validación compartida, bloqueo de envíos duplicados y campos bloqueados durante el registro. Un enlace a una pieza no disponible exige elegir otra explícitamente; cambiar el enlace actualiza la selección. Los conflictos por venta concurrente retiran inmediatamente la pieza del selector, vacían la selección y refrescan los datos. Los errores recuperables conservan el importe para reintentar.
- Inventario con búsqueda y filtros enlazables `Todas`, `Disponibles` y `Vendidas`; los conteos corresponden a la búsqueda actual y limpiar conserva el estado. Fichas adaptadas al ancho útil después del rail, fotografías completas con reintento, precios explícitos en MXN y acciones de venta/compartir/QR fuera de la columna de texto. Navegación con iconos y etiquetas, estado activo visible y nombre del negocio sin truncar. Contrato y evidencia del incremento en [`src/components/INVENTORY-UX.md`](src/components/INVENTORY-UX.md).
- Inventario privado paginado a 24 fichas, con conteos sobre todas las coincidencias y orden estable. Filtros/páginas usan navegación GET nativa; búsqueda y filtros reinician la página, y cada navegación consulta disponibilidad sin caché. Línea base local, dos comparaciones finales y método reproducible en [`scripts/performance-local.md`](scripts/performance-local.md).

## Documentación de producto

- [`PRODUCT.md`](PRODUCT.md): usuarios, posicionamiento, principios y límites del producto.
- [`DESIGN.md`](DESIGN.md): sistema visual y reglas de interacción responsive.
- [`COMPETITIVE_ANALYSIS.md`](COMPETITIVE_ANALYSIS.md): competidores, benchmarks UX y mapa de oportunidades con fuentes oficiales.
- [`.opencode/README.md`](.opencode/README.md): equipo de agentes de desarrollo, activación y protocolo de colaboración para continuar el MVP.

## Requisitos y arranque

- Node.js 20.9 o posterior.

```bash
npm install
cp .env.example .env
npm run db:push
npm run dev
```

Abre [http://localhost:3000](http://localhost:3000), crea una cuenta y registra el primer producto. No hay usuarios ni productos precargados.

## Configuración

| Variable | Obligatoria | Uso |
| --- | --- | --- |
| `DATABASE_URL` | Sí | SQLite local; el valor recomendado es `file:./dev.db`. |
| `APP_URL` | Sí en producción | URL absoluta incluida en los códigos QR. |
| `TURSO_DATABASE_URL` | En Vercel | Activa Prisma sobre la base SQLite persistente de Turso. |
| `TURSO_AUTH_TOKEN` | En Vercel | Credencial privada de Turso. |
| `BLOB_READ_WRITE_TOKEN` | En Vercel | Guarda fotografías en Vercel Blob. |
| `OPENAI_API_KEY` | No | Activa sugerencias con OpenAI. Nunca se envía al navegador. |
| `OPENAI_MODEL` | No | Modelo de chat; por defecto `gpt-4o-mini`. |
| `AI_DAILY_LIMIT` | No | Consultas diarias a la IA por tienda. 100 si falta. Cero o un valor inválido las detiene. |
| `CRON_SECRET` | No | Secreto de 16 caracteres o más para ejecutar los recordatorios. Sin él no se envía ninguno. |
| `MESSAGE_PHOTO_REFERENCE_DAYS` | No | Días que se conserva la referencia de una foto sin descargar. Vacío la conserva sin plazo. |

`.env.example` no contiene secretos. `.env` y las bases SQLite están ignoradas por Git.

## Persistencia local y serverless

Las fotos se validan en backend con decodificación completa mediante Sharp: JPEG, PNG o WebP estático, MIME coincidente, máximo 5 MB, 8192 píxeles por lado y 16.777.216 píxeles totales. Se rechazan imágenes truncadas, corruptas y animaciones, incluido APNG. En desarrollo se guardan en `public/uploads/<businessId>`; cuando existe `BLOB_READ_WRITE_TOKEN`, se guardan en Vercel Blob y `photoPath` conserva la URL pública.

La ruta `/uploads/[businessId]/[filename]` sirve las fotos locales creadas después de iniciar el servidor de producción (`next start`), sin requerir reinicios. Solo admite identificadores de negocio y nombres UUID con extensión JPG, PNG o WebP generados por la aplicación; las fotos conservan su acceso público para el catálogo.

Prisma usa SQLite local cuando no existe `TURSO_DATABASE_URL` y cambia al adaptador libSQL de Turso en Vercel. El esquema remoto inicial se aplica una vez con `npm run db:init:turso` después de ejecutar `vercel env pull .env.local`.

## Seguridad e integridad

- Las rutas privadas requieren una sesión vigente y derivan el negocio desde ella.
- No existe una API pública para consultar productos arbitrarios. El catálogo solo selecciona `AVAILABLE` por el `slug` del negocio.
- Registro y venta usan transacciones. La venta usa una actualización condicional y una restricción única para evitar doble venta.
- La creación autenticada de negocios guarda negocio, propiedad y selección activa en una transacción. Una clave de solicitud por usuario evita duplicados por doble envío o reintento. La consulta y selección por ID exigen propiedad; el cliente no puede asignar propietarios. Cambiar de negocio actualiza el negocio activo de la cuenta, compartido entre sus sesiones.
- Formularios aplican restricciones HTML y todas las entradas vuelven a validarse con Zod en el servidor.
- Cookies con `SameSite=Lax`, `HttpOnly` y `Secure` en producción.
- Las respuestas externas de IA se validan y, si son inválidas, se ignoran.
- Las sugerencias locales y sus rangos respetan el máximo de 1,000,000 MXN. El rango siempre contiene el precio sugerido, incluso para importes de centavos. Respuestas IA con descripción vacía, precio no finito o que se redondea a cero activan la alternativa local.

## Verificación

### Creación autenticada de negocios — 22 de octubre de 2026

- Causa reproducida con SQLite temporal: registro `201` y solicitud autenticada `POST /api/negocios` → `404`; faltaban la ruta y el formulario y solo existía una asociación usuario-negocio.
- Se añadió `BusinessOwnership` mediante migración aditiva: conserva tablas y datos actuales y registra las asociaciones previas como propiedad. El registro inicial también crea esa relación de forma atómica.
- Regresiones con SQLite y sesiones reales: creación y propietario, sesión nueva y persistencia, regreso al negocio original, entradas inválidas, sesión ausente/caducada, doble envío concurrente, rollback con fallo forzado y consulta/selección/venta de piezas ajenas rechazadas.
- Suite completa: **155 pruebas en 14 archivos**, linter, comprobación de tipos y compilación aprobados. Se ejecutó Vitest con una base temporal dedicada en lugar de `npm test`, cuyo script reinicia `prisma/test.db`.
- Chrome headless contra `next start` y SQLite independiente: **14 comprobaciones** aprobadas; formulario a 360, 390, 768 y 1440 px sin desbordamiento, validación y foco, bloqueo de doble clic, error recuperable con valores conservados, creación real y recarga, regreso al negocio original y cero excepciones JavaScript. El error HTTP temporal se inyectó solo en el navegador de prueba.
- Evidencia local ignorada por Git: `artifacts/business-browser-qa.json`, `artifacts/business-mobile-390.png` y `artifacts/verify-business-flow.mjs`. Contrato y comandos en [`src/lib/business.md`](src/lib/business.md). Turso remoto y dispositivos físicos no verificados.

### Rediseño UI/UX — 21 de octubre de 2026

- Nueva dirección **Mostrador de hallazgos** aplicada a navegación, resumen, inventario, alta, ventas, acceso y catálogo; sistema documentado en `DESIGN.md` y `.impeccable/design.json`.
- `npm run lint`, `npm run typecheck`, `npm test` y `npm run build` aprobados después de las correcciones: **140 pruebas en 13 archivos**.
- **36 comprobaciones en Chrome headless mediante CDP**, contra la compilación de producción con SQLite independiente: seis pantallas sin desbordamiento a 360, 390, 800 y 1440 px; balance desktop de cuatro columnas; contraste de la pestaña de alta activa; filtros y búsqueda enlazables.
- Alta real desde el formulario móvil, validación con foco, venta con pieza e importe preseleccionados visibles desde el primer viewport, confirmación de venta y retirada del resumen y catálogo público. Sin excepciones JavaScript durante la ejecución.
- Dos pasadas de capturas móvil/escritorio y revisión independiente. Evidencia local en `artifacts/ui-qa.json`, `artifacts/ui-dashboard-390.png`, `artifacts/ui-dashboard-1440.png` y `artifacts/ui-sale-focused-390.png`. El directorio de evidencia está ignorado por Git.
- Las fotografías sintéticas y piezas de verificación se usaron exclusivamente como fixtures en una base temporal (`/tmp/opencode/ss-ui.db`); la interfaz consulta los datos persistidos de cada negocio. La comprobación responsive se hizo en navegador emulado, sin cámara física ni lector de pantalla.

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

Las pruebas crean `prisma/test.db` y limpian únicamente esa base. Cubren importes/validaciones, defectos obligatorios, referencias y búsqueda aislada, venta transaccional y concurrente, retirada pública, métricas globales y paginación. La API de alta también verifica MIME, firmas completas de PNG/WebP, límite de tamaño y sesión antes de almacenar; las pruebas comprueban que una persistencia fallida elimina la fotografía y admite un reintento.

Las pruebas de sugerencias comprueban que el precio puede usarse en el esquema real de alta y que su rango lo contiene sin exceder los límites. Cubren costo cero y máximo, todas las condiciones físicas, precios IA de centavos, normalización de descripciones, autenticación, entradas inválidas y alternativa local ante errores HTTP, red, timeout o contenido externo inválido.

Las pruebas HTTP de ventas usan SQLite real y comprueban autenticación, importes inválidos, conversión a centavos, negocio derivado de la sesión y conflictos por pieza ajena o ya vendida. Una prueba transaccional fuerza un fallo de persistencia después de reclamar la pieza y verifica el rollback y un reintento posterior válido.

### Verificación del alta de piezas

La revisión del flujo se ejecutó contra la compilación de producción con una base SQLite de prueba independiente:

- `lint`, `typecheck`, 88 pruebas automatizadas y `build` aprobados.
- Chromium móvil a 360, 390 y 768 px: campos dentro del viewport y sin desbordamiento horizontal.
- Fotografía con tipo inválido o vacía: error junto al campo; una foto válida recupera la vista previa.
- Texto formado solo por espacios: bloqueo antes de enviar y foco en el campo correspondiente.
- Sugerencia local real, cancelación, respuesta desactualizada, error de red y timeout de 15 segundos comprobados; los textos y precios propios se conservan.
- Costo máximo de 1,000,000 MXN: sugerencia local real aceptada por la validación del formulario, rango dentro del límite y sin desbordamiento móvil.
- Error de guardado: conserva datos y fotografía para reintentar. Guardado real con sugerencia pendiente: llega al inventario, muestra la pieza creada y carga su fotografía local sin reiniciar el servidor.
- 12 comprobaciones de navegador aprobadas, sin errores de ejecución JavaScript.

### Verificación de ventas

En Chromium contra la compilación de producción y SQLite de prueba independiente se aprobaron 8 comprobaciones:

- Enlace de venta con la pieza correcta y diseño sin desbordamiento a 360, 390 y 768 px.
- Cancelar la confirmación no envía ninguna venta.
- Un enlace a una pieza ya vendida deja la selección vacía y no registra otra pieza automáticamente.
- Durante el envío, los campos quedan bloqueados y los envíos repetidos se ignoran. Un error recuperable conserva la pieza y el importe.
- Una venta en otra pestaña provoca `409` en la pestaña antigua; la pieza se retira y se recarga la consulta para descartar la caché de navegación, exigiendo una selección nueva.
- El reintento con otra pieza termina en éxito. Tres ventas de prueba produjeron exactamente tres filas, ingresos de 535.50 MXN y ganancia de 235.50 MXN, seguidos del estado sin piezas disponibles.
- El catálogo consultado sin sesión deja de mostrar las tres piezas vendidas.
- Sin errores de ejecución JavaScript en el navegador.

### Verificación integrada de mejoras — 20 de octubre de 2026

- `npm run lint`, `npm run typecheck`, `npm test` y `npm run build` aprobados secuencialmente: **137 pruebas en 12 archivos** y compilación de producción correcta.
- Nuevas regresiones: migraciones atómicas con conservación de datos, rollback e índices; fotografías realmente decodificables, límites y rechazo de APNG; errores de formulario y sesiones cancelables del escáner.
- **23 comprobaciones aprobadas en Chrome headless mediante CDP**, contra producción con SQLite y fotografías temporales independientes. Ventas sin desbordamiento a 360, 390, 800 y 1024 px; validación y foco; captura multipart antes de bloquear; conservación de foto y datos tras un error y reintento real; fotografía nueva cargada en inventario y catálogo sin reiniciar.
- Dos pestañas: conflicto de venta real, una sola fila por pieza y retirada pública. Dos ventas produjeron ingresos de 550.75 MXN y ganancia de 450.75 MXN, contrastados con SQLite.
- IA local real; errores de red, respuestas demoradas y cámara/detector se simularon para verificar recuperación y cancelación. Cero excepciones JavaScript en la ejecución final.
- La revisión independiente detectó y verificó el cierre del caso APNG con corrupción posterior al primer fotograma. No se verificaron Turso, Blob u OpenAI remotos, cámara física ni accesibilidad asistiva completa.

El informe local detallado está en `artifacts/qa-improvements.md` (directorio ignorado por Git). La evidencia temporal final está en `/tmp/opencode/ss-integral-1792553280786/`; no se garantiza su conservación tras limpiar el entorno. Las herramientas globales cargan dotenv automáticamente, con la base de pruebas y los proveedores explícitamente sobreescritos; el runtime del navegador se ejecutó sin dotenv. Los servidores de prueba quedaron detenidos.

## Estructura

- `src/app/(auth)`: registro e inicio de sesión.
- `src/app/app`: resumen, inventario, alta de productos y ventas autenticadas.
- `src/app/catalogo/[slug]`: catálogo público.
- `src/app/api`: contratos de autenticación, productos, sugerencias, QR y ventas.
- `src/lib`: Prisma, sesiones, validaciones, dinero y dominio de ventas.
- `prisma/schema.prisma`: modelo y restricciones persistentes.

## Operación

`npm run db:push` crea o actualiza de forma idempotente la base SQLite local usando las migraciones versionadas. `npm run db:init:turso` aplica el mismo flujo a Turso. La migración de referencias reconstruye `Product`, conserva filas existentes y las rellena con una referencia derivada de su ID; las altas nuevas reciben referencias aleatorias desde el backend.

El ejecutor aplica los cambios dentro de una transacción, comprueba las definiciones de tablas e índices y verifica las claves foráneas antes de confirmar. Los índices ausentes se reconstruyen; esquemas parciales o incompatibles se rechazan sin borrar sus datos. La atomicidad, rollback y reintento se prueban con SQLite local; la secuencia contra Turso remoto requiere comprobación independiente. Antes de migrar datos reales, conserva respaldos de la base y del almacén Blob y usa una ventana de mantenimiento sin escrituras concurrentes. Contrato y límites en [`scripts/database-migration.md`](scripts/database-migration.md).

El despliegue Vercel requiere enlazar un recurso Turso y un almacén Blob públicos. Los recursos pueden crearse con Vercel CLI:

```bash
vercel integration add tursocloud/database --name segunda-smart-db
vercel blob create-store segunda-smart-photos --access public --region iad1 --yes
vercel env pull .env.local
npm run db:init:turso
vercel --prod
```

## Demostración móvil

En `/demo`, toca **Mensajes · WhatsApp simulado** o abre [la conversación de prueba](https://segunda-smart.vercel.app/demo?vista=mensajes). Prueba la recuperación de fotos, el aviso de espacio insuficiente y la respuesta local. La simulación usa fotos de ejemplo y se guarda en el navegador.

Consulta [la revisión inicial, el recorrido de prueba y la configuración de recuperación](DEMO.md).

## Apartados y abonos

Desde Inventario se puede apartar una pieza con el nombre o alias del cliente y un anticipo opcional inferior al precio publicado. El filtro Apartadas permite encontrar los saldos pendientes y registrar abonos en efectivo o por transferencia. Cada importe representa dinero que el vendedor confirma haber recibido. La aplicación no mueve fondos.

El apartado retira la pieza del catálogo, la búsqueda de ventas y las piezas disponibles del inicio. La liquidación registra una venta por el precio completo y contabiliza la ganancia en esa fecha. Los abonos previos no se suman por separado al importe de ventas. Cancelar exige confirmar la devolución completa si hubo anticipos y registra el movimiento negativo. La ficha privada muestra los últimos 20 movimientos. El alias se conserva únicamente mientras el apartado esté activo.

La ruta autenticada `POST /api/apartados` obtiene el negocio de la sesión. La clave única del movimiento y la versión del apartado protegen frente a reintentos y cambios simultáneos. La venta directa y la liquidación comparten la misma operación transaccional. Ver [migración](scripts/database-migration.md) antes de desplegar y [recorrido de prueba](DEMO.md) para la demo aislada.

## Preparar una pieza para WhatsApp

En Inventario, selecciona **Crear publicación** y elige WhatsApp. En la ficha pública, selecciona **Compartir por WhatsApp**. Revisa la foto, la descripción, el estado, los defectos visibles, la referencia y el precio en MXN. Puedes editar la descripción para ese mensaje. Cerrar la vista previa descarta la edición y conserva la ficha original.

- **Abrir WhatsApp** prepara el texto y la dirección completa de la ficha. El usuario elige el chat y decide cuándo enviar. WhatsApp controla la generación y la caché de miniaturas a partir de los metadatos Open Graph.
- **Compartir con foto desde el celular** usa Web Share en navegadores compatibles con archivos. El sistema abre su selector de aplicaciones. Cada destino decide si admite imagen y texto juntos. También se puede usar **Copiar mensaje** y **Descargar foto**.
- La ficha pública expone metadatos para compartir. Su ruta relativa `/foto` genera un JPEG cuadrado de 1080 px, sin EXIF, desde el almacenamiento local o Vercel Blob. Configura `APP_URL` con el origen público HTTPS. El precio publicado y los datos de la ficha se mantienen separados de los costos, ganancias, abonos y datos del comprador. Revisa siempre los textos libres y la imagen antes de compartir.
- La vista previa vuelve a comprobar la disponibilidad antes de abrir WhatsApp, copiar o compartir un archivo. Apartar o vender inhabilita la ficha y la nueva consulta de la foto. No es posible retirar mensajes o copias que un tercero ya guardó.

No se requieren migraciones ni credenciales de WhatsApp para esta función.

### Ventas con conexión intermitente

Desde una pantalla de ventas ya cargada, cada confirmación se guarda primero en IndexedDB del navegador. La bandeja separa usuario y negocio y contiene la referencia, los identificadores, el importe y cualquier aviso de conflicto. Requiere HTTPS o localhost y almacenamiento disponible. No borres los datos del sitio ni cierres una sesión privada si hay ventas pendientes.

Al abrir la app con la misma cuenta y negocio, recuperar el foco o la conexión, o cada 30 segundos con la app visible, se reintenta la sincronización. También se puede pulsar «Reintentar ahora». Si cerraste la app, vuelve a abrirla con conexión. No se descargan pantallas para uso sin red. Los apartados, abonos y altas de inventario requieren conexión.

Tras confirmar una venta la página se actualiza sola. Si en cinco segundos no llegan los datos nuevos, aparece «Actualizar página», que recarga cuando tú lo decidas para no borrar lo que estés escribiendo.

La fecha de venta es la de confirmación del servidor. Hasta entonces, el historial, el catálogo y otros dispositivos no reflejan el pendiente. La API verifica la sesión y deriva el ID de la venta del negocio y del UUID de operación. La bandeja solo elimina una venta confirmada cuando recibe el ID de comprobante que corresponde al negocio y a la operación. Si falta o es distinto, conserva el pendiente. Usa «Reintentar ahora» con la misma cuenta y negocio. El reintento conserva la pieza, el importe y el medio de pago para recuperar el mismo comprobante. Una pieza ya vendida o apartada genera un aviso persistente que requiere revisión. No se necesitan migraciones.

Para verificar en una tienda de prueba, carga Ventas, desconecta la red, registra una pieza y cierra la pestaña. Al volver con red debe aparecer una sola venta. Repite con otra pieza y véndela desde otro dispositivo antes de reconectar. Comprueba que se conserva el importe de la primera venta confirmada y que aparece el aviso de conflicto.

**Si cambia la sesión durante la sincronización**, la app oculta el contenido de la página al recibir un rechazo de sesión (401 o 403), detiene los reintentos de esa bandeja y consulta la sesión actual. La venta sigue en el dispositivo. Vuelve a la cuenta y tienda originales para completarla. Si la vista no cambia, pulsa «Actualizar sesión». En dispositivos compartidos, cierra todas las pestañas de la tienda antes de entregar el teléfono. Mientras no haya conexión, una pestaña abierta puede seguir mostrando lo que ya tenía cargado.

#### Prueba de recuperación con dos cuentas ficticias

1. En un perfil normal de prueba con restauración de pestañas, registra una pieza de $350 en A y otra en B. Abre Ventas en A, desconecta y confirma en efectivo. Espera «Ventas pendientes (1)».
2. Cierra el navegador sin cerrar la pestaña. Con la misma sesión, reabre con conexión. Debe registrarse una venta y desaparecer el pendiente. Recargar no debe generar otra venta.
3. Repite con una pieza nueva y B como sesión activa al restaurar. B debe ver solo su inventario. Al volver a A se debe registrar una única venta.
4. Para probar una pestaña desactualizada, deja Ventas de A abierta sin red, inicia sesión en B en otra pestaña del mismo perfil y reconecta la primera. Usa desconexión por pestaña en las herramientas de desarrollo. Comprueba que el rechazo 403 retira la vista de A y conserva el pendiente. Repite cerrando sesión en lugar de abrir B. El rechazo 401 debe llevar al inicio de sesión.

### Control de pacas

En **Resumen → Control de pacas** o **Ventas → Pacas y cobros**, crea una paca con nombre único en tu negocio, número total de prendas e inversión en MXN. Se distribuye el costo entre todas las prendas, aunque falten fichas. Si sobran centavos, las primeras piezas reciben un centavo adicional hasta completar la inversión exacta.

- Selecciona la paca al agregar una pieza. **Guardar y agregar otra** abre una ficha limpia con la misma paca mientras haya cupo. También puedes vincular una pieza disponible sin paca ni apartado. Se pide confirmación para sustituir el costo individual y se conserva el precio publicado.
- Si dos altas compiten por el último lugar, solo una entra. Al repetir esa misma solicitud recuperas la pieza registrada. Para una pieza distinta verás «Paca completa o no disponible. Elige otra paca.»
- Las ventas directas, incluso las sincronizadas después de perder conexión, cuentan para la ganancia bruta al registrarse. Abre cada venta en la paca para confirmar el dinero recibido, total o parcial. Puedes registrar reembolsos hasta el saldo cobrado. Estos movimientos son registros internos y no transfieren dinero ni reincorporan una pieza al inventario.
- La recuperación usa cobros confirmados y abonos de apartados, menos reembolsos. La liquidación de un apartado no duplica sus abonos. La ganancia bruta usa los importes de venta registrados menos el costo asignado a las piezas vendidas. Los movimientos de caja no modifican el importe original de venta. Para utilidad neta faltan gastos y otros ajustes.
- Las existencias incluyen apartados y prendas aún sin ficha. El conteo de disponibles solo incluye fichas listas para venta. Las operaciones de pacas requieren conexión.

Ejemplo de comprobación con 100 prendas por $4,000 y 35 vendidas y cobradas por $4,550 en total. El promedio es $40, el costo vendido $1,400 y la ganancia bruta $3,150. Se recuperó la inversión más $550 y quedan 65 prendas con costo de $2,600.

La migración aditiva `20261213010000_bales` crea Bale, BaleItem y BaleMovement. En local usa el flujo de migración del proyecto antes de abrir el módulo. El despliegue de producción aplica y verifica las tablas en una transacción de Turso. Si el esquema está incompleto, detiene el proceso para revisar el respaldo.

### Publicaciones asistidas

En Inventario, abre **Crear publicación** sobre una pieza disponible. Elige WhatsApp, Facebook o Instagram y pulsa **Sugerir con IA**. Compara el borrador con la ficha, descártalo o pulsa **Usar texto**. Edita el resultado y confirma que coincide con la pieza. Cualquier nueva edición de la sugerencia requiere otra revisión. Cada canal mantiene su propio texto hasta cerrar el cuadro. **Restaurar descripción original** vuelve a la ficha sin cambiar los datos del inventario.

WhatsApp abre el mensaje para que el vendedor elija el chat. Para Facebook e Instagram puedes copiar el texto, descargar la foto y terminar la publicación en esa aplicación. Compartir con foto depende del soporte del dispositivo. No hay envíos automáticos ni conexión con cuentas de redes sociales.

La ruta autenticada POST /api/ai/publicacion recibe solo el identificador de producto y el canal. Consulta la disponibilidad en el negocio activo y utiliza las variables existentes OPENAI_API_KEY y OPENAI_MODEL. Al solicitar una sugerencia se envían al proveedor nombre, categoría, estado, descripción y detalles visibles. Evita datos privados en esos campos. La app añade por separado precio, referencia y enlace. Comprueba las afirmaciones de la IA antes de compartir. Si la clave falta, hay un error o el resultado no supera la validación, se ofrece una plantilla local. No hay cambios de base de datos.

### Antigüedad y revisión de precios

En **Resumen** aparece un acceso a las piezas disponibles con 30 días o más desde el alta. En **Inventario** puedes cambiar el mínimo entre 1 y 9,999 días completos de 24 horas. El filtro excluye apartadas y vendidas, muestra primero las más antiguas y se conserva al buscar, escanear un QR o cambiar de página. Los contadores por estado muestran el total de la búsqueda sin aplicar días. Pulsa un estado o **Quitar filtro** para salir de la revisión.

En una pieza disponible, **Revisar precio** muestra el costo y el precio publicado. Al escribir un nuevo importe en MXN se calcula la diferencia y la ganancia bruta estimada. La app advierte si el precio queda por debajo del costo. Solo se guarda tras confirmar. No hay rebajas automáticas.

La operación PATCH /api/productos/precio requiere conexión y una sesión del negocio. Comprueba disponibilidad, precio y costo previos en la misma escritura. Ante un conflicto, actualiza el inventario antes de reintentar. El cambio mantiene la fecha de alta y el costo, incluida la asignación por paca. No genera una venta. La negociación en Ventas sigue aplicándose solo a esa operación. Una vista previa de publicación con precio anterior pide recargar antes de compartir. No se pueden actualizar mensajes ya enviados. El módulo no requiere migraciones.

### Reporte financiero mensual

En **Resumen** o **Ventas**, abre **Reporte mensual** (`/app/reporte?mes=2026-12`). La consulta privada usa el negocio de la sesión y meses de calendario en la zona America/Hermosillo. Permite consultar desde enero de 2020 hasta el mes en curso. El mes actual se usa si se omite el parámetro o el valor es inválido. Los importes están en MXN.

- **Ventas y ganancia bruta** usan el precio negociado y el costo de las piezas vendidas en el mes. Se toma la fecha de registro en el servidor, incluida la sincronización de ventas pendientes. No se descuentan gastos del negocio.
- **Cobros netos** suman los cobros directos, los de pacas y los abonos recibidos en ese mes, menos los reembolsos y devoluciones de apartados registrados en el mismo periodo. Liquidar un apartado no añade otro cobro. Los movimientos son registros contables internos y no transfieren dinero, anulan ventas ni devuelven prendas al inventario.
- **Saldo pendiente** incluye ventas hasta el cierre, incluso de meses anteriores. Por cada venta se separa del saldo sin cubrir el importe reembolsado que todavía no se haya repuesto. Un cobro posterior no cambia el cierre de un mes anterior. Los apartados vigentes se muestran por separado solo en el mes actual, pues no existe un historial del precio de cada apartado cancelado.
- **Ventas → Historial → Ver movimientos** permite confirmar cobros parciales o totales y registrar devoluciones. En las piezas de paca se abre la ficha correspondiente. En otras ventas se usa `POST /api/ventas/cobros`, con verificación del negocio, saldo, importe y clave única. Requiere conexión. Los pagos se contabilizan cuando se registran, sin cambio retroactivo de fecha.

La migración aditiva `20261213020000_sale_movements` agrega SaleMovement y su índice. Se incluye en la migración local y en la verificación de producción para Turso. No crea cobros ficticios para ventas históricas. Una venta antigua sin comprobante registrado figurará pendiente de confirmación. Verifica los registros del negocio antes de reclamar cualquier saldo.

### Modo oscuro

Cada pantalla (app, acceso, catálogo público y demo) tiene un botón de tema que alterna **Automático → Claro → Oscuro**. En móvil aparece como icono junto a **Catálogo** y **Salir**; en escritorio, con texto en el pie del rail. Automático sigue la preferencia del dispositivo (`prefers-color-scheme`) y reacciona si esta cambia con la página abierta.

- La preferencia se guarda solo en el dispositivo (`localStorage`, clave `segundasmart:tema`); no se envía al servidor ni depende del negocio. Si el navegador bloquea el almacenamiento, el cambio dura mientras la página siga abierta.
- Un script en línea en `<head>` aplica la preferencia antes del primer pintado, sin destello claro. `color-scheme` y `theme-color` adaptan controles nativos y la barra del navegador.
- Todos los colores salen de tokens en `src/app/globals.css`; el tema oscuro los redefine en `:root[data-theme="oscuro"]` y en la consulta de sistema. `src/lib/theme.test.ts` verifica que ambos bloques coincidan, que el oscuro cubra cada token, que no queden colores fijos fuera de ellos y el comportamiento del script inicial.
- Pares de contraste calculados en oscuro: texto sobre fondo 14.71:1, secundario 7.31:1, verde de enlace 7.57:1, texto sobre botón 8.48:1, error 7.11:1, contorno de campo 3.14:1. No constituye una auditoría WCAG completa.
- Verificado en Chromium (Pixel 5 y 360 px, y escritorio 1280 px): ciclo de los tres estados, persistencia al navegar, retorno a automático, sin desbordamiento horizontal y sin errores de hidratación en consola.

No requiere migraciones ni variables de entorno.

### Editar una pieza

En **Inventario**, cada pieza disponible y sin apartar tiene el botón **Editar** (`/app/productos/[id]/editar`). Reutiliza el formulario de alta con los datos actuales: fotografía, nombre, categoría, estado, defectos, descripción, costo, precio y precio orientativo. La sugerencia de texto y precio sigue disponible y es editable. Si la IA falla, se puede guardar manualmente. Al guardar, el inventario y el catálogo público muestran los datos nuevos; la referencia, el QR, la fecha de alta y el enlace público no cambian.

- **Qué no se edita:** las piezas vendidas, porque sus datos forman parte del historial de ventas y ganancias, y las apartadas, porque su precio define el saldo del cliente. La página explica el motivo y el botón no aparece. En piezas de paca el costo lo asigna la paca y queda de solo lectura.
- **Fotografía:** es opcional; si no se elige otra, se conserva la actual. Una foto nueva pasa la misma validación que el alta (tipo, 5 MB y contenido real de la imagen). La anterior se borra solo después de guardar, y únicamente si pertenece al negocio. Las fotos de ejemplo y las URL ajenas nunca se borran. Si el borrado falla, el cambio ya está guardado y se registra el error.
- **Cambios simultáneos:** `PATCH /api/productos/[id]` exige la versión vista al abrir el formulario (`updatedAt`). La escritura es condicional a negocio, versión, disponibilidad y ausencia de apartado. Si en medio hubo una venta, un apartado, un cambio de precio u otra edición, responde 409 sin cambios. La foto nueva se descarta y el formulario conserva lo escrito con un aviso para recargar.
- **Aislamiento:** la página y la API filtran por el negocio de la sesión. Una pieza de otro negocio se trata como inexistente (404).
- **Validación:** se usa el mismo esquema en navegador y servidor. Los errores se muestran por campo, con foco en el primero.
- **Pruebas:** `src/app/api/productos/[id]/route.test.ts` (SQLite real: guardado, catálogo, foto, concurrencia, versión obsoleta, aislamiento, apartadas y vendidas, paca, validación) y `src/lib/photo-storage.test.ts` (borrado restringido al negocio).
- **Verificado en Chromium móvil** (Pixel 5 y 360 px, claro y oscuro) contra la compilación de producción con SQLite local:
  - alta real y edición con foto nueva, con la foto anterior borrada del disco;
  - errores por campo, conflicto con datos conservados y aviso de éxito;
  - cambio visible en el catálogo;
  - pieza apartada bloqueada y pieza inexistente con pantalla de no encontrado;
  - sin desbordamiento horizontal y sin errores de JavaScript.
- **No verificado:** Blob y Turso remotos, ni cámara física.

No requiere migraciones ni variables de entorno.

### Ventas de hoy

El **Resumen** muestra, además de los totales acumulados, un panel **Hoy** con la fecha, el número de ventas, el importe y la ganancia del día.

- **Qué cuenta como «hoy»:** el día en hora de Hermosillo, con la fecha de confirmación del servidor. Una venta guardada sin conexión se suma al sincronizarse, igual que en el reporte mensual. Se aceptan fechas guardadas como número o como texto (libSQL).
- **Ganancia incompleta:** las ventas sin costo suman al importe pero no a la ganancia. Se indica «Incompleta · N ventas sin costo».
- **Estados:** sin ventas aparece «Aún no hay ventas hoy» con un enlace a Ventas. El botón **Ocultar importes** también oculta el importe y la ganancia del día.
- **Sin migraciones ni cambios en la API.** Código en `todaySales` de `src/lib/monthly-report.ts` y en `todayRange` de `src/lib/report-day.ts`, que no depende del servidor.
- **Modo demo:** el inicio de `/demo` muestra el mismo panel **Hoy**, con las mismas reglas: corte en hora de Hermosillo, ganancia incompleta sin costo, estado vacío con «Registrar una venta» y ocultar importes. Lo calcula `totals` de `src/lib/demo.ts` con las ventas guardadas en el navegador.
- **Pruebas:**
  - corte a la medianoche de Hermosillo;
  - exclusión de ventas de otros días y de otros negocios;
  - fechas en texto y ventas sin costo.
- **Verificado en Chromium móvil** (Pixel 5, y 360 px en oscuro) contra la compilación de producción:
  - estado vacío con enlace;
  - con dos ventas, una sin costo: 2 ventas, $370 de importe, $200 de ganancia y aviso de incompleta;
  - importes ocultos;
  - sin desbordamiento y sin errores de JavaScript.

### Costo pendiente

Una pieza se puede registrar sin saber cuánto costó, por ejemplo si se recibió regalada o en consignación sin precio. En el alta o la edición se marca **Aún no sé el costo**: el campo de costo queda deshabilitado y la ganancia estimada aparece como «Pendiente · falta el costo».

- **Ganancia incompleta, nunca inventada:** una venta sin costo no suma ganancia ni costo. Se cuenta aparte en:
  - **Resumen:** «Incompleta · N ventas sin costo», con enlace al historial.
  - **Ventas:** la misma leyenda en el balance, y en cada venta del historial «Ganancia pendiente · falta el costo».
  - **Reporte mensual:** «Ganancia bruta · incompleta» y un aviso con las piezas y el importe vendido sin costo.
  - **Formulario de venta, confirmación y revisión de precio:** muestran «Pendiente» en lugar de calcular con $0.
- **Completar el costo después:** **Completa el costo** aparece en la tarjeta del inventario y en la venta del historial. Funciona también en piezas vendidas o apartadas, que no se pueden editar. En piezas disponibles también se puede hacer desde **Editar**. Al guardarlo, la ganancia se recalcula en todas las pantallas, incluidos los meses anteriores del reporte.
  - `PATCH /api/productos/[id]/costo` solo actúa si el costo sigue pendiente y la pieza es del negocio. No sobrescribe un costo ya registrado (responde 409).
- **Pacas:** al vincular una pieza a una paca, toma el costo de la paca y deja de estar pendiente. Las piezas de paca no se pueden marcar como pendientes.
- **Validación:** en el navegador y en las API se exige el costo o la casilla, no ambos. El costo completado acepta de 0 a 1,000,000 MXN con hasta dos decimales.
- **Demo («Probar sin registro»):** su formulario tiene la misma casilla y la misma regla: costo escrito o casilla, no ambos. Una pieza de la demo sin costo vuelve a abrirse con la casilla marcada y se completa al editarla. Los datos de la demo siguen solo en el navegador.
- **Sugerencia con IA:** se calcula desde el costo. Con el costo pendiente no se pide; el formulario indica escribir el costo o definir el precio a mano. La pieza se guarda igual.
- **Migración aditiva** `20261215000000_product_cost_pending`: agrega `Product.costPending` (`BOOLEAN NOT NULL DEFAULT false`). Las piezas existentes quedan con costo conocido y no cambia ningún importe. No se reconstruye la tabla.
  - Se aplica sobre las dos versiones conocidas de `Product` en producción.
  - **Copia automática:** en la misma transacción, antes de agregar la columna, se copia `Product` a `Respaldo_Product_20261215`. Si algo falla, se revierte todo. Si ya existe esa copia, el despliegue se detiene sin cambios.
  - Para eliminarla tras verificar: `DROP TABLE "Respaldo_Product_20261215";`. No sustituye un respaldo externo de Turso.
- **Pruebas:**
  - validación (casilla, ausencia y conflicto) y la ruta para completar el costo (negocio, 409 sin sobrescribir, piezas de paca);
  - alta y edición, métricas y reporte con y sin costo pendiente;
  - migración sobre ambas versiones publicadas: copia idéntica, reversión, no sobrescritura e idempotencia.
- **Verificado en Chromium móvil** (Pixel 5, y 360 px en oscuro) contra la compilación de producción:
  - alta con error y luego con la casilla; aviso en inventario y revisión de precio;
  - venta con ganancia pendiente;
  - Resumen, Ventas y reporte marcados como incompletos;
  - costo inválido rechazado y costo válido completado: la ganancia pasa de $300 a $480 y desaparecen los avisos;
  - edición que quita el pendiente, y opción de paca con «costo pendiente»;
  - sin desbordamiento y sin errores de JavaScript;
  - las pruebas previas de venta, cobros, sin conexión, fotos e importes ocultos siguen pasando.
- **No verificado:** la migración contra Turso remoto.

### Ocultar importes

En **Resumen** y **Ventas**, el botón **Ocultar importes** cambia por «••••» los montos privados del negocio. Sirve para mostrar la pantalla o vender frente a un cliente. El mismo botón, ahora **Mostrar importes**, los vuelve a mostrar.

- **Qué se oculta:**
  - ventas y ganancia acumuladas del Resumen;
  - importe vendido y ganancia de Ventas;
  - en el historial: el importe, la ganancia, el cobrado neto y los montos de cada cobro o reembolso;
  - la ganancia estimada del formulario de venta. La confirmación de venta tampoco la menciona mientras los importes están ocultos.
- **Qué sigue visible:** los precios publicados (ya son públicos en el catálogo) y el importe final que se cobra al cliente. Al abrir **Ver movimientos** para registrar un cobro, el máximo y el importe del formulario se muestran, porque se necesitan para operar. El Reporte mensual y las Pacas no cambian.
- **Preferencia del dispositivo:** se guarda en `localStorage` (`segundasmart:importes`). No viaja al servidor y no cambia ningún dato del negocio. Se aplica en las demás pestañas abiertas.
  - Un script inicial la aplica antes de pintar la página, como el modo oscuro, para que los importes no aparezcan un instante al cargar.
  - Si el navegador bloquea el almacenamiento, funciona mientras la página esté abierta.
- **Accesibilidad:** cuando están ocultos, el lector de pantalla anuncia «Importe oculto» en lugar del monto.
- **Sin migraciones ni cambios en la API.** Código en `src/lib/amount-privacy.ts`, `src/components/AmountsToggle.tsx` y `src/components/PrivateAmount.tsx`.
- **Pruebas:** lectura de la preferencia, texto del botón, atributo del documento y script inicial, también sin almacenamiento.
- **Verificado en Chromium móvil** (Pixel 5, y 360 px en oscuro) contra la compilación de producción:
  - se ocultan y muestran los 6 importes de Ventas y los 2 del Resumen;
  - el árbol accesible dice «Importe oculto»;
  - la confirmación de venta no muestra la ganancia mientras están ocultos;
  - la preferencia se conserva al recargar, y el atributo se aplica una sola vez, antes de React, sin mostrar importes al cargar;
  - funciona sin almacenamiento y se sincroniza entre pestañas;
  - sin desbordamiento y sin errores de JavaScript;
  - las pruebas previas de venta, cobros, ventas sin conexión y foto en venta siguen pasando.

### Foto de la pieza al vender

En **Ventas**, al elegir la pieza aparece una ficha con su foto, nombre, referencia, categoría, estado, defectos registrados y precio publicado. Sirve para comprobar que es la pieza correcta antes de confirmar. La confirmación también incluye la referencia, por ejemplo «“Silla” (PZ-…)». Las fichas se arman con `src/lib/sale-piece.ts`.

- **Estados:**
  - Sin pieza elegida, por ejemplo tras una venta, aparece una indicación para elegir una.
  - Si la foto no carga, se muestra «Foto no disponible» con **Reintentar foto**.
  - Al cambiar de pieza, la ficha y el importe se actualizan.
- **Sin migraciones ni cambios en la API.** La consulta de Ventas ahora también trae estado, defectos y foto de las piezas disponibles del negocio, con el mismo filtro de negocio de antes.
- **Pruebas:** contenido de la ficha y manejo de defectos vacíos.
- **Verificado en Chromium móvil** (Pixel 5, y 360 px en oscuro) contra la compilación de producción:
  - la ficha muestra la foto cargada y se actualiza al cambiar de pieza;
  - la confirmación incluye la referencia;
  - tras vender aparece la indicación;
  - una foto bloqueada muestra el estado de error y el reintento la carga;
  - un nombre largo se ajusta sin desbordar;
  - las pruebas previas de medio de pago y ventas sin conexión siguen pasando;
  - sin errores de JavaScript.
- **Sin conexión:** las piezas siguen en la lista, pero su foto puede no cargar y se muestra el estado de error.

### Cámara y galería

Al agregar o editar una pieza, la foto se puede tomar o elegir de tres formas:

- **Tomar foto** abre directamente la cámara trasera.
- **Elegir de galería** abre el selector normal del teléfono: galería, archivos y, según el sistema, también cámara.
- **Tocar el recuadro de la foto** abre el mismo selector que «Elegir de galería».

Antes, el único campo forzaba la cámara (`capture="environment"`), y en varios Android no dejaba elegir una foto ya tomada.

- **Validación igual en ambos caminos:** JPG, PNG o WebP de hasta 5 MB y no vacía (`src/lib/photo-choice.ts`). El servidor vuelve a validar el contenido, como antes.
- **Cancelar la cámara** conserva la foto que ya estaba elegida. Una foto inválida desde la cámara se rechaza con un mensaje y no se guarda.
- **Cómo se envía la foto de la cámara:** pasa al mismo campo `photo` que envía el formulario. En navegadores que no permiten asignar archivos a un campo (sin `DataTransfer`), se agrega aparte al enviar, sin perderla.
- **Sin migraciones ni cambios en la API.**
- **Pruebas:** validación compartida y respaldo sin `DataTransfer`.
- **Verificado en Chromium móvil** (Pixel 5, y 360 px en oscuro) contra la compilación de producción:
  - cada botón abre su selector, con y sin `capture`;
  - una pieza nueva con foto de cámara se guarda y la foto carga en inventario;
  - también se guarda con `DataTransfer` desactivado;
  - cancelar conserva la foto previa, y un archivo inválido muestra su error;
  - al editar, la foto se reemplaza con la cámara;
  - sin foto aparece el error y no se crea la pieza;
  - foco visible con teclado, sin desbordamiento y sin errores de JavaScript.
- **No verificado:** cámara física de un teléfono real; el emulador entrega el archivo directamente.

### Medio de pago en ventas

Al registrar una venta en **Ventas** se elige **Efectivo** o **Transferencia**. No hay valor por defecto, para no registrar un medio supuesto. La confirmación muestra el medio elegido, y el historial lo indica en cada venta. Las ventas anteriores a este dato figuran como «Medio sin registrar» y los apartados liquidados como «Liquidada por apartado»; sus abonos ya guardaban su propio medio.

- **Es un dato declarado, no un cobro.** Elegir el medio no confirma que el dinero se recibió. El saldo pendiente y los cobros netos siguen dependiendo de los movimientos confirmados en el historial, igual que antes.
- **Reporte mensual:** el panel **Ventas por medio de pago** separa las ventas del mes en efectivo, transferencia y, si las hay, sin medio registrado. No sustituye a «Dinero del mes».
- **Validación:** en el navegador y en `POST /api/ventas` solo se aceptan esos dos valores exactos.
- **Ventas sin conexión:** la venta guardada en el dispositivo conserva su medio y lo envía al sincronizar. Un reintento de la misma operación con otro medio se rechaza (409). Una venta guardada antes de este cambio llega sin medio: se acepta solo en sincronización y queda sin medio registrado, para no perderla ni inventar un valor.
- **Cobros y reembolsos posteriores:** al confirmar un cobro o reembolso de una venta directa en el historial también se elige el medio (obligatorio en el formulario y en `POST /api/ventas/cobros`). El historial muestra «Cobro $X · Efectivo». Los movimientos anteriores quedan sin medio. **Limitación:** los cobros de piezas de paca (`/api/pacas`) aún no guardan el medio.
- **Migraciones aditivas** `20261214000000_sale_method` y `20261214010000_sale_movement_method`: agregan las columnas nulas `Sale.method` y `SaleMovement.method` sin reescribir filas ni inferir valores.
  - En local, `npm run db:push` las aplica y es idempotente.
  - En producción, la compilación de Vercel las instala sobre Turso dentro de una transacción (`ensureReservations`) antes de publicar.
  - Si `Sale` o `SaleMovement` tienen una forma desconocida, el despliegue se detiene sin cambios.
- **Copia automática antes de migrar:** en la misma base y la misma transacción, justo antes de agregar cada columna, se copian las filas a `Respaldo_Sale_20261214` y `Respaldo_SaleMovement_20261214` (`CREATE TABLE … AS SELECT *`). Si algo falla, se revierten las copias y las columnas. Si ya existe una copia con ese nombre, el despliegue se detiene sin sobrescribirla.
  - Para consultar: `SELECT * FROM "Respaldo_Sale_20261214";`.
  - Para restaurar una venta, copia sus campos desde la copia con `UPDATE`/`INSERT` manual; la copia no tiene índices ni llaves foráneas.
  - Cuando verifiques el despliegue, puedes eliminarlas con `DROP TABLE "Respaldo_Sale_20261214"; DROP TABLE "Respaldo_SaleMovement_20261214";`. Son copias dentro de la misma base: no sustituyen un respaldo externo de Turso.
- **Pruebas:** contrato HTTP de ventas y cobros, validación, idempotencia de sincronización, desglose del reporte, y migración sobre la base publicada con copias idénticas, reversión completa ante fallo, negativa a sobrescribir una copia existente y rechazo de variantes desconocidas.
- **Verificado en Chromium móvil** (Pixel 5 y 360 px, claro y oscuro) contra la compilación de producción con SQLite local:
  - el envío sin medio se bloquea y una venta nueva sin medio vía API se rechaza;
  - ventas en efectivo y transferencia con historial y reporte correctos;
  - una venta pendiente sin conexión con su medio, y otra en el formato anterior sin medio, se sincronizan sin perderse;
  - sin desbordamiento y sin errores de JavaScript.
- **No verificado:** la migración contra Turso remoto.

### Alta única ante reintentos

Si la conexión se corta justo después de guardar una pieza, el teléfono puede mostrar «No se pudo conectar» aunque el servidor sí la guardó. Antes, volver a pulsar **Guardar pieza** creaba una segunda pieza igual. Ahora cada alta lleva una clave de reintento y el mismo envío nunca crea dos piezas.

- **En el formulario:** al guardar se genera una clave (UUID v4) y se conserva mientras la persona reintenta. **Guardar y agregar otra** recarga el formulario, así que la siguiente pieza tiene clave nueva. Si el contexto no es seguro (HTTP en la red local, sin `crypto.randomUUID`), la clave se genera con `crypto.getRandomValues` (`src/lib/request-key.ts`). La creación de negocios usa la misma función.
- **En `POST /api/productos`:** el campo `requestKey` es obligatorio y se valida como UUID antes de guardar la foto (422 si falta). El negocio sale siempre de la sesión.
  - **Mismo envío otra vez** (misma clave, datos, paca y foto): responde **200** `{ id, repeated: true }` con la pieza ya creada. No guarda otra foto ni otra pieza.
  - **Misma clave con otros datos u otra foto:** responde **409** `{ error, id, reused: true }` y no crea ni modifica nada. El formulario muestra «Esta alta ya se guardó con otros datos o con otra foto…» y descarta la clave: si de verdad es otra pieza, el siguiente **Guardar pieza** la crea con una clave nueva.
  - **Envíos simultáneos con la misma clave** (doble toque en dos pestañas, reintento automático): solo uno crea la pieza. Los demás reciben la misma pieza con 200 y su foto sobrante se borra.
  - La comparación usa un resumen SHA-256 de los datos ya validados, la paca y los bytes de la foto (`src/lib/product-request.ts`). No se guarda la foto ni los datos en la clave.
- **Transacción:** la pieza, su vínculo con la paca y la clave se confirman juntas. Si falla cualquiera, se revierten las tres y se borra la foto; reintentar con la misma clave funciona. Una paca llena (409) no consume la clave.
- **Aislamiento:** la clave es única por negocio (`ProductRequest` con llave `(businessId, requestKey)`). La misma clave en otro negocio no encuentra ni devuelve piezas ajenas.
- **Edición:** `PATCH /api/productos/[id]` no cambia; ya tenía control de versión.
- **Migración aditiva** `20261216000000_product_requests`: crea la tabla `ProductRequest` y su índice único sobre `productId`. No reescribe filas ni toca `Product`, así que no necesita copia previa. Las piezas existentes no tienen clave y siguen igual.
  - En local, `npm run db:push` la aplica y es idempotente. Aplícala antes de usar el código nuevo: sin la tabla, el alta responde 500.
  - En producción, la compilación de Vercel la instala sobre Turso dentro de la transacción de `ensureReservations`. Si `ProductRequest` existe con otra forma, el despliegue se detiene sin cambios.
- **Pruebas:**
  - contrato HTTP con clave ausente o inválida, repetición, clave reutilizada con otros datos u otra foto, carrera perdida con borrado de foto y colisión de referencia que no se confunde con clave usada;
  - con SQLite real: tres envíos simultáneos dejan una pieza, aislamiento entre negocios, reversión de pieza y foto ante un fallo forzado por trigger al guardar la clave, y paca llena;
  - generación de UUID sin `randomUUID`;
  - migración local y de despliegue sobre la base publicada, restauración del índice y rechazo de una variante incompatible.
- **Verificado en Chromium móvil a 390 px** contra `next start` con SQLite temporal (14 comprobaciones). La pérdida de la respuesta se simuló en la página: la petición real llegó al servidor y el navegador recibió «Failed to fetch».
  - respuesta perdida: el servidor guardó (201), el formulario conservó los datos, el reintento usó la misma clave, recibió 200 y llegó al inventario con una sola pieza;
  - respuesta perdida y cambio de precio: 409 con aviso visible, sin pieza nueva; el siguiente guardado creó la pieza distinta con clave nueva;
  - **Guardar y agregar otra** seguido de otra alta: dos claves y dos piezas;
  - sin desbordamiento horizontal y sin errores de JavaScript.
  - Evidencia local (ignorada por Git): `artifacts/verify-product-request.mjs`, `artifacts/alta-error-390.png`, `artifacts/alta-reintento-inventario-390.png`, `artifacts/alta-clave-reutilizada-390.png`.
- **No verificado:** Turso remoto, Vercel Blob y teléfono físico con red real inestable.

### Confirmación de venta con descuento y total

En **Ventas**, el formulario ya no usa la ventana nativa del navegador (`window.confirm`) para confirmar. Ahora muestra una confirmación propia con el desglose y un botón explícito para cancelar.

- **Mientras se escribe el importe:** bajo el campo aparece «Descuento de $30.00 sobre el precio publicado», «$10.00 arriba del precio publicado» o «Igual al precio publicado». El botón muestra el total: **Registrar venta · $320.00**. Si el importe queda por debajo del costo, la ganancia estimada lo advierte.
- **Confirmación:** al pulsar el botón se abre un cuadro con la foto y los datos de la pieza, el precio publicado, el descuento o el cobro por encima, el **importe a cobrar**, el medio de pago y la ganancia estimada. Los valores quedan fijos al abrirlo: se guarda exactamente lo que se ve.
  - **Confirmar venta · $320.00** guarda la venta. Un segundo toque mientras se guarda no registra otra.
  - **Cancelar, no vender** (o la tecla Escape) cierra sin vender, conserva el importe y el medio y devuelve el foco al botón de venta. Mientras se guarda no se puede cerrar.
  - Si no se puede guardar en el dispositivo, el error aparece dentro del cuadro y se puede reintentar o cancelar.
- **Ocultar importes:** el precio publicado, el descuento y el importe a cobrar siguen visibles, porque se necesitan para cobrar. La ganancia estimada aparece como «••••» y el aviso de venta por debajo del costo no se muestra.
- **Sin migraciones ni cambios en la API.** La validación del navegador y de `POST /api/ventas`, la transacción de venta y las ventas sin conexión no cambian. El desglose está en `saleBreakdown` (`src/lib/sale-piece.ts`) y la interfaz en `src/components/SaleForm.tsx`.
- **Pruebas:** descuento, cobro por encima del precio, ganancia, venta por debajo del costo, costo pendiente e importes inválidos.
- **Verificado en Chromium móvil a 360 px**, claro y oscuro, contra `next start` con SQLite temporal (18 comprobaciones):
  - descuento bajo el importe y total en el botón;
  - el cuadro es un diálogo modal propio, cabe en la pantalla y muestra pieza, publicado, descuento, total, medio y ganancia;
  - Cancelar y Escape cierran sin crear la venta, conservan importe y medio y devuelven el foco;
  - con importes ocultos no aparecen la ganancia ni el aviso de costo; con importes visibles sí aparece el aviso;
  - dos toques simultáneos en Confirmar crean una sola venta de $320 en efectivo y la pieza queda vendida;
  - cobro por encima del precio publicado, sin desbordamiento y sin errores de JavaScript.
  - Evidencia local (ignorada por Git): `artifacts/verify-sale-confirmation.mjs`, `artifacts/venta-confirmacion-360.png`, `artifacts/venta-confirmacion-oscuro-360.png` y `artifacts/venta-confirmada-360.png`.
- **No verificado:** teléfono físico y lector de pantalla real.

### Tienda vacía con acceso a captura

Una tienda recién creada ya no abre con totales en cero como lo primero que se ve. Ahora el Resumen invita a capturar la primera pieza.

- **Resumen sin piezas:** justo debajo del título aparece **Registra tu primera pieza**, con tres pasos (foto, costo y precio, compartir) y el botón **Tomar foto de mi primera pieza**, que abre el alta con la fotografía como primer campo. A 360 px el botón queda visible sin desplazarse y por encima de la barra inferior. Mientras no hay piezas, el botón **Agregar pieza** de la cabecera se oculta para no repetir la misma acción. El bloque desaparece al registrar la primera pieza, aunque después se venda.
- **Catálogo sin piezas disponibles:** el Resumen explica que el catálogo aún no tiene piezas y no muestra los botones de WhatsApp y Facebook hasta que haya alguna disponible. **Abrir mi catálogo** sigue disponible.
- **Todo vendido o apartado:** el Resumen y Ventas dicen «No hay piezas disponibles», no «primera pieza», y ofrecen **Agregar pieza** y **Ver inventario**.
- **Ventas sin piezas:** en una tienda nueva, Ventas muestra «Aún no tienes piezas para vender» con el mismo botón de captura.
- **Corrección en Ventas:** al sincronizar una venta, la pieza salía de la bandeja del dispositivo antes de que llegaran los datos nuevos del servidor, y por unos instantes volvía a ofrecerse en el formulario. Ahora `SaleSync` recuerda las piezas cuya venta confirmó el servidor y el formulario las mantiene fuera. El servidor ya impedía venderla dos veces (409), así que no había riesgo de doble venta.
- **Sin migraciones ni cambios en la API.** Cambios en `src/app/app/page.tsx`, `src/app/app/ventas/page.tsx`, `src/components/SaleForm.tsx` y `src/components/SaleSync.tsx`.
- **Verificado en Chromium móvil a 360 px** (claro y oscuro) y a 1280 px, contra `next start` con SQLite temporal y `APP_URL` local:
  - 20 comprobaciones en 9 ejecuciones seguidas sin fallos: bloque y botón visibles sobre la barra inferior, catálogo vacío sin compartir, Ventas con captura, desaparición del bloque con piezas, mensajes de todo vendido, sin desbordamiento y sin errores de JavaScript;
  - la pieza vendida no reaparece aunque la actualización del servidor se retrase 6 segundos a propósito. Con el código anterior, la misma prueba falla: la pieza vendida vuelve a la lista;
  - durante la verificación apareció una falla intermitente previa a este cambio: la pieza vendida volvía a ofrecerse tras «Venta registrada». Es la que se corrigió.
  - Evidencia local (ignorada por Git): `artifacts/verify-empty-store.mjs`, `artifacts/verify-sold-piece-refresh.mjs` y capturas `artifacts/tienda-vacia-*.png`.
- **No verificado:** teléfono físico.

### Sugerencia editable sin borrar lo escrito

**Sugerir texto y precio** ya no descarta en silencio la sugerencia cuando la persona escribió antes su descripción o su precio. Ahora la muestra como una propuesta editable bajo la ficha, y nada de lo escrito se borra sin una acción explícita.

- **Campos vacíos:** la descripción y el precio de venta vacíos se llenan con la sugerencia, igual que antes. La propuesta indica qué se colocó; todo sigue editable.
- **Texto o precio propios:** se conservan. La propuesta muestra la descripción sugerida con **Reemplazar mi descripción** (que después ofrece **Deshacer reemplazo**) y el precio sugerido con **Usar precio sugerido**. **Cerrar sugerencia** quita la propuesta sin tocar los campos. Al editar una pieza, su descripción guardada tampoco se reemplaza sola.
- **Sin costo:** con **Aún no sé el costo** marcado o el costo vacío, el botón dice **Sugerir descripción** (o pide solo la descripción) y no propone precio. Antes, con el costo pendiente, no se podía pedir ninguna sugerencia.
- **A la vista:** al llegar, la propuesta se desplaza bajo la cabecera, sin mover el foco y respetando la preferencia de movimiento reducido.
- **Respaldo manual:** sin clave de OpenAI, con falla o con una respuesta inválida se usa la sugerencia local, como antes. Si la petición falla, el formulario conserva los datos y no muestra propuesta. Guardar nunca espera a la sugerencia.
- **API `POST /api/ai/sugerir`:** `cost` ahora es opcional (vacío o ausente). Sin costo responde solo `{ description, source }`, no envía costo al proveedor e ignora cualquier precio que devuelva. Un costo escrito se sigue validando (422 si no es válido). No se envían fotos al proveedor.
- **Pruebas:** descripción local sin costo, envío al proveedor sin costo y sin precio, respaldo local ante una descripción inválida y validación del costo escrito.
- **Verificado en Chromium móvil a 390 px** contra `next start` con SQLite temporal, sin `OPENAI_API_KEY` (sugerencia local), con 22 comprobaciones en varias ejecuciones:
  - campos vacíos llenados; texto y precio propios intactos; reemplazar, deshacer y usar precio; lo guardado es lo que decidió la persona (descripción propia editada, precio y precio orientativo de $180);
  - costo pendiente con **Sugerir descripción** y sin precio; cerrar la propuesta; nombre faltante con foco; falla del servidor con datos intactos; edición sin reemplazo automático;
  - propuesta visible bajo la cabecera, sin desbordamiento y sin errores de JavaScript.
  - Evidencia local (ignorada por Git): `artifacts/verify-ai-proposal.mjs` y `artifacts/ia-*.png`.
- **No verificado:** respuestas reales de OpenAI (solo simuladas en pruebas) y teléfono físico. La demo conserva su propia sugerencia desde la foto con el modelo del navegador.

### Catálogo en la barra y botón Vender

La barra inferior tiene ahora cinco destinos: **Resumen, Inventario, Agregar, Ventas y Catálogo**. Antes el catálogo solo se abría con un enlace pequeño de la cabecera, que llevaba directamente a la página pública.

- **Catálogo (`/app/catalogo`):** página privada dentro de la app, con sesión obligatoria. Muestra las mismas piezas y campos que ve el cliente: solo las disponibles y sin apartado, del negocio activo. Las vendidas y apartadas no aparecen.
- **Compártelo:** el enlace absoluto del catálogo en un campo de solo lectura, **Copiar enlace** (con aviso «Enlace copiado.»; si el navegador no deja copiar, pide mantener presionado el enlace), los botones de WhatsApp y Facebook y **Abrir catálogo público ↗** en otra pestaña.
- **Estados:** en una tienda sin piezas aparece el bloque de primera pieza. Si todo está vendido o apartado, se muestra «Tu catálogo no tiene piezas disponibles» con **Agregar pieza**. En ninguno de los dos casos se ofrece compartir un catálogo vacío.
- **Resumen:** junto a **Agregar pieza** aparece **Vender**, que abre Ventas. Solo se muestra cuando hay piezas disponibles.
- **Cabecera móvil:** se quitó el enlace «Catálogo ↗», que ahora está en la barra. En escritorio, el riel lateral también incluye Catálogo y conserva «Ver catálogo público ↗».
- **Sin migraciones ni cambios en la API.** Archivos nuevos: `src/app/app/catalogo/page.tsx` y `src/components/CopyLink.tsx`. Cambios en `src/components/AppNavigation.tsx`, `src/app/app/layout.tsx`, `src/app/app/page.tsx` y `src/app/globals.css`.
- **Verificado en Chromium móvil a 360 y 390 px** (claro y oscuro) y a 1280 px, contra `next start` con SQLite temporal y `APP_URL` local, con 31 comprobaciones en dos ejecuciones:
  - cinco destinos de 70 × 54 px a 360 px, etiquetas sin recortar y Catálogo marcado como actual;
  - una pieza disponible, otra apartada y otra vendida: solo la disponible aparece, igual que en el catálogo público; otra tienda no la ve;
  - copiar enlace (contenido del portapapeles comprobado), respaldo cuando falla el portapapeles, WhatsApp y Facebook con el enlace, controles de al menos 44 px;
  - tienda nueva, todo vendido o apartado, **Vender** solo con piezas disponibles y llevando a Ventas;
  - sin desbordamiento y sin errores de JavaScript. Las verificaciones anteriores de tienda vacía (20) y confirmación de venta (18) siguen aprobando.
  - Evidencia local (ignorada por Git): `artifacts/verify-catalog-nav.mjs` y capturas `artifacts/catalogo-*.png` y `artifacts/resumen-vender-360.png`.
- **No verificado:** teléfono físico ni el diálogo de compartir de WhatsApp o Facebook (solo se comprueban los enlaces).

### Revisión de costos pendientes

En Inventario, activa **Solo con costo pendiente** para localizar piezas disponibles, apartadas o vendidas sin costo conocido. Los conteos por estado reflejan el filtro y la búsqueda. Puedes combinarlo con el filtro de antigüedad de las disponibles. El encabezado conserva el total de piezas del negocio.

Desde la ganancia acumulada del inicio o el balance de Ventas, el aviso de ganancia incompleta abre las vendidas con costo pendiente. Completa el costo en la ficha y confirma el importe. La pieza sale de la lista filtrada al actualizarse, incluso si registraste un costo real de $0.

La URL usa `costo=pendiente`. Cualquier otro valor se ignora. Se utiliza el campo existente `costPending` del negocio activo, sin migración ni cambios en el catálogo público.

### Cobros pendientes

En **Ventas → Cobros pendientes** se muestran las ventas del negocio con saldo por confirmar, de 20 en 20. El total abarca todas las páginas. La búsqueda de piezas disponibles sigue correspondiendo al formulario de venta. Para salir del filtro usa **Ver todo el historial**.

Se suman los cobros confirmados de venta y paca, y los abonos de apartado descontando cancelaciones. Los reembolsos posteriores a la venta se informan por separado en el reporte y no reabren la deuda. El medio declarado al vender no acredita un pago. Comprueba los recibos históricos antes de solicitar dinero.

Abre **Ver movimientos** para registrar un cobro parcial o total. La propuesta de importe para venta directa usa el saldo por confirmar. Las piezas de paca se gestionan desde el enlace a su paca. Al cubrir el saldo la venta sale de la lista y permanece en el historial. El filtro usa `/app/ventas?saldo=pendiente#historial` y no requiere migración.

## Clientes y oportunidades

En desarrollo local genera el cliente con `npm run db:generate` y aplica el esquema con `npm run db:push` después de comprobar que DATABASE_URL en .env apunta a tu SQLite local. Para una base existente conserva un respaldo de datos y fotos. La migración 20261227000000_crm agrega Customer, Opportunity, ContactEvent e índices. Para volver al código anterior se pueden conservar las tablas nuevas sin borrarlas.

En /app abre **Clientes y oportunidades** y elige **Nueva consulta**. Selecciona una pieza disponible e indica nombre, teléfono, canal y siguiente acción. Para México usa diez dígitos con o sin +52. Para otros países escribe +, código de país y número internacional sin extensión. Se admiten espacios, paréntesis, puntos y guiones. Las consultas del mismo número se agrupan dentro de la tienda. Cada tienda conserva su propio historial y permisos. El responsable es la persona que registra el contacto. Busca por teléfono, nombre o referencia. Desde **Contacto e historial** registra avances o el motivo de cierre. Una pieza apartada pausa la atención de todos sus interesados. El registro no otorga permiso para enviar mensajes.

En **Permisos de contacto**, elige Seguimiento o Promociones, registra la decisión expresa y dónde la comunicó el cliente. La autorización se aplica a todas sus piezas en esa tienda. Una baja de seguimiento retira los pendientes y conserva el historial. Otra autorización permite registrar nuevos pendientes. No se envían mensajes. El origen indica dónde se obtuvo la decisión y no autoriza un canal de salida.

La migración aditiva `20261227010000_consent` crea CustomerConsent sin otorgar permisos a clientes existentes. Ensaya sobre una copia de SQLite y fotos. Compara los conteos de Customer, Opportunity y Sale antes y después, verifica que CustomerConsent esté vacía en la instalación inicial y ejecuta `PRAGMA foreign_key_check`. Si falla, conserva el respaldo y suspende los seguimientos. Una versión anterior puede ignorar las bajas aunque se conserve la tabla.

Para vincular un apartado, registra dos consultas de prueba sobre una pieza y apártala desde Inventario. Vuelve a **Clientes**, abre **Contacto e historial** y verifica el titular y el teléfono del interesado. Marca la confirmación y pulsa **Vincular apartado**. Solo esa ficha aparece como **Apartado vinculado**. Si el apartado cambió, actualiza y comprueba los datos otra vez. La selección es única y no se puede editar. Los abonos conservan el vínculo. Al cancelar o liquidar queda el evento en el historial y termina el vínculo activo. Un nuevo apartado exige otra confirmación. Apartar o vender retira los seguimientos pendientes de esa pieza. Si se libera, registra de nuevo los que correspondan.

Antes de aplicar `20261227020000_reservation_link`, respalda base y fotos y ensaya en una copia. Comprueba las filas de Reservation y ReservationEntry, los saldos y los conteos de Opportunity y Sale. ReservationLink debe empezar vacía y `PRAGMA foreign_key_check` no debe devolver filas. Para revertir el código conserva la tabla e índice aditivos y revisa los pendientes antes de reanudar seguimientos.

### Agenda de seguimientos

Con el permiso de Seguimiento vigente, abre **Contacto e historial**, elige **Seguimiento pendiente** e indica la fecha y la próxima acción. La fecha es obligatoria, va de hoy a los siguientes 12 meses y usa el calendario de Hermosillo. **Agenda** agrupa los pendientes en Vencidos, Hoy, Próximos y Sin fecha. Sin fecha reúne los registrados antes de esta versión. **Atender** abre la ficha aunque un filtro la oculte. Para reprogramar guarda otra fecha. Para terminar elige otro estado. El historial conserva las fechas acordadas. **Clientes** está en el menú principal. El Resumen muestra siempre la agenda, con los tres seguimientos con fecha más urgentes. Al tocar uno se abre la ficha de ese cliente. Los pendientes sin fecha aparecen solo en Clientes.

La baja del permiso retira todas las fechas de ese cliente en la tienda. Apartar, cancelar un apartado, vender o cerrar retira solo la fecha de esa pieza y nunca la restaura. La agenda es un recordatorio interno y no envía mensajes.

La migración aditiva `20261227030000_follow_up` crea FollowUp vacía, sin inventar fechas para los pendientes existentes. Antes de aplicarla respalda base y fotos y ensaya en una copia. Compara los conteos de Opportunity, ContactEvent y Sale y ejecuta `PRAGMA foreign_key_check`. Para revertir el código conserva la tabla. La versión anterior ignora las fechas, así que revisa los pendientes antes de volver a la nueva.

### Preferencias de clientes

En la ficha abre **Qué busca** e indica categoría y, si los conoces, detalle y presupuesto máximo. La preferencia pertenece al cliente y aparece en todas sus fichas de esa tienda. Se listan hasta tres piezas disponibles de la misma categoría, sin distinguir acentos ni mayúsculas, con precio dentro del presupuesto. El detalle no filtra, revísalo a mano. Guardar otra vez la categoría reemplaza sus datos. El máximo es de 10 por cliente. Registrar una preferencia no autoriza contactos ni envía avisos.

La migración aditiva `20261227040000_customer_interest` crea CustomerInterest vacía. Aplica las mismas precauciones de respaldo, conteos y `PRAGMA foreign_key_check`. Para revertir el código conserva la tabla.

Para identificar al comprador, registra la venta en caja y vuelve a /app/clientes. Abre el historial del comprador correcto y confirma el vínculo con la venta. Esta acción es única, sin edición en esta versión. No genera ingresos adicionales ni atribuye la operación a IA. Los datos de /demo siguen separados. Usa datos sintéticos para las pruebas del piloto.

Consulta [auditoría](docs/AUDITORIA.md), [arquitectura](docs/ARQUITECTURA.md), [decisiones](docs/DECISIONES.md), [hoja de ruta](docs/ROADMAP.md) y [avance](PROGRESS.md).

## Mensajería en desarrollo

La base de mensajería se prueba con un simulador sin red y eventos firmados de ejemplo. Todavía no se ha conectado a una cuenta real. /app/mensajes lista las conversaciones guardadas, señala las que están por responder y permite contestar durante las 24 horas posteriores al último mensaje del cliente. El acceso aparece en Clientes si la tienda tiene un canal o el servidor permite asociarlo. Sin canal la pantalla lo explica. «Sin confirmar» indica que el envío pudo ocurrir, revisa el canal antes de repetirlo. Repite sus casos con `DATABASE_URL=file:./test.db node_modules/.bin/vitest run src/lib/messaging src/app/api/mensajes src/app/api/webhooks`. La migración aditiva `20261227050000_messaging` crea MessagingChannel, Conversation y Message vacías. Aplica las mismas precauciones de respaldo y `PRAGMA foreign_key_check`. Para revertir el código conserva las tablas. sendingEnabled nace en falso. `20261227060000_delivery_status` agrega DeliveryStatus con las mismas precauciones.

Si el cliente cambia de teléfono y el nuevo número pertenece a otra ficha de la tienda, se bloquea la respuesta. Busca el número actual en Clientes y revisa ambas fichas. No se fusionan registros ni se transfieren permisos. La resolución del conflicto sigue pendiente de revisión manual.

Para recibir de WhatsApp, en un entorno de prueba autorizado:

1. Guarda en las variables del servidor, nunca en el repositorio, WHATSAPP_APP_SECRET con el secreto de la aplicación de Meta y WHATSAPP_VERIFY_TOKEN con un texto aleatorio elegido por ti. Agrega WHATSAPP_LINK_CODE con otro texto aleatorio de 20 caracteres o más, por ejemplo de `openssl rand -hex 16`. Vuelve a desplegar.
2. En el panel de Meta, WhatsApp, Configuración, usa la URL `https://TU-DOMINIO/api/webhooks/whatsapp` y ese token. Suscribe solo el campo `messages`.
3. En Clientes, Mensajes, Asociar número, escribe el identificador del número (phone number ID, no el teléfono) y el código de alta. Hasta entonces los eventos se aceptan y se descartan.

El código autoriza asociar cualquier número, así que lo escribe quien administra el servidor. Cámbialo si alguien más lo conoció, las asociaciones existentes se conservan. Usa primero el número de prueba de Meta. Antes de conectar el de la tienda confirma con Meta si seguirá funcionando en la aplicación del teléfono.

Para contestar desde SegundaSmart:

1. En Meta crea un usuario del sistema con acceso a la cuenta de WhatsApp y a la de mensajería, y genera su permiso. Guárdalo en WHATSAPP_ACCESS_TOKEN en las variables del servidor y vuelve a desplegar.
2. En Mensajes, Número de WhatsApp, pulsa Activar envíos. Se puede desactivar en cualquier momento.
3. Contesta dentro de las 24 horas posteriores al último mensaje del cliente. El número de prueba solo escribe a los teléfonos que autorices en Meta.

Según la página de precios de Meta consultada el 27 de diciembre de 2026, cada número tiene 1000 mensajes de atención gratis al mes. Después cobra los entregados y, sin forma de pago, deja de entregarlos. Confirma el precio vigente.

### Del catálogo al CRM

En **Catálogo → Contacto y datos de la tienda** escribe el WhatsApp público y, si quieres, horario, ubicación, entrega, pagos y apartados. Todo es visible para cualquier visitante. Cada pieza muestra **Preguntar por WhatsApp** con un mensaje que incluye su referencia y su enlace. Sin número no aparece el botón.

Cuando llega ese mensaje al canal conectado, se registra al cliente con su teléfono y una oportunidad Nueva por la pieza. Una reentrega no duplica nada. No se registran piezas vendidas, apartadas o de otra tienda, ni personas cuyo teléfono no comparte el canal. Una oportunidad cerrada no se reabre. Escribir no concede permisos de contacto. Si el mensaje no nombra la pieza, elígela en la conversación con **Vincular otra pieza**.

### Bajas y consultas por responder

Un mensaje que solo dice «baja», «stop» o «no me escriban» registra la baja de Seguimiento y Promociones, retira sus fechas y bloquea las respuestas desde SegundaSmart. Si la persona no estaba registrada se crea una ficha mínima para conservar la baja. Otra frase no cuenta: regístrala a mano en Clientes. Un mensaje atrasado no cancela un permiso posterior.

El Resumen muestra **Por responder** cuando el último mensaje es del cliente. Ordena primero lo que está por perder la ventana de 24 horas y omite lo que tenga más de 7 días.

### Recordatorios automáticos

1. Define `CRON_SECRET` en el servidor y programa una llamada `GET /api/tareas/recordatorios` cada 15 a 60 minutos con el encabezado `Authorization: Bearer` y ese secreto.
2. En Mensajes, Número de WhatsApp, pulsa Activar recordatorios y elige horario y espera.
3. Registra el permiso de seguimiento del cliente en Clientes.

A partir de ahí, cada respuesta enviada con Sugerir respuesta programa un recordatorio por pieza. Se ve y se cancela en la conversación. Cada aviso es un mensaje real y Meta puede cobrarlo.

### Sugerencias de respuesta

En una conversación con mensajes por responder, toca **Sugerir respuesta**. El borrador reemplaza el campo solo si lo confirmas y puedes cambiarlo por completo. Usa el precio, el estado y los detalles públicos de la pieza, y lo que escribiste en Información para clientes. Si varias piezas coinciden, pregunta cuál. Si la pieza ya no está, ofrece hasta dos de la misma categoría. Un descuento, una queja o un apartado se avisan para que decidas tú. La sugerencia nunca aparta, cobra ni cambia precios.

Al enviar un borrador se comprueban de nuevo el precio y la disponibilidad de las piezas que nombra. Si cambiaron, el mensaje no sale y se pide otra sugerencia.

## Resultados de clientes

En /app/resultados consulta hoy, semana desde lunes, mes, mes anterior o fechas inclusivas de Hermosillo. El indicador compacto de las tres vistas suma ventas del mes vinculadas de forma explícita. Es un subconjunto del total antes de reembolsos. El desglose muestra referencia, fecha, ID, precio y margen con costo conocido. Consulta /app/reporte para movimientos y devoluciones. El cálculo de ROI en src/lib/results.ts requiere un margen incremental independiente. La pantalla no sustituye ese dato con las ventas vinculadas.

Para repetir las comprobaciones sin restablecer bases, usa una copia limpia sin credenciales externas, con prisma/test.db reservado solo para pruebas. Vitest borra filas en esa base.

```bash
npm ci --no-audit --no-fund
export DATABASE_URL=file:./test.db APP_URL=http://localhost:3000 VERCEL=0
npm run db:generate
node scripts/migrate-database.mjs
npm run lint
npm run typecheck
node_modules/.bin/vitest run
npm run build
```

### Fotos privadas en Mensajes

La bandeja identifica la foto y muestra su descripción. Toca la imagen en la conversación para ampliarla. Si la descarga falla, el historial conserva el texto y muestra «Foto no disponible». No se envían fotos.

En WhatsApp la descarga está apagada por defecto. Con el permiso de envío configurado también permanece apagada. Para una prueba autorizada de recepción con todas las tiendas del servidor, configura `WHATSAPP_DOWNLOAD_PHOTOS=1` y `WHATSAPP_ACCESS_TOKEN` con permiso `whatsapp_business_messaging`. No hace falta activar envíos. Sin ambos valores se guarda el pie de foto y el aviso, sin conservar el identificador para recuperarlo después. Quitar la bandera detiene las descargas y conserva lo ya guardado. Antes del piloto hay que validar el canal real y acordar con cada tienda su cuota y la política de retención.

Si llegan varias fotos juntas, la bandeja puede mostrar primero los textos y el aviso de foto pendiente. El servidor deja de iniciar descargas a los 45 segundos. Las fotos que quedaron sin turno conservan su referencia sin gastar un intento. «Actualizar mensajes» vuelve a consultar el historial.

Para reproducir con SQLite desechable, ejecuta `npm run db:generate` y `npm test -- src/app/api/mensajes src/app/api/webhooks src/lib/messaging`. La prueba de la bandeja inyecta un PNG en el simulador y repite el evento tres veces en paralelo.

Antes de aplicar `20261228000000_message_photo`, respalda la base y ensaya en una copia. Verifica que se conserven los recuentos de Message, Conversation y Sale, que MessagePhoto empiece vacía y que `PRAGMA foreign_key_check` no devuelva filas. Protege los respaldos porque incluirán imágenes privadas. Para volver al código anterior conserva la tabla nueva. Si falla la integridad, detén las escrituras y restaura el respaldo.

### Espacio para fotos de Mensajes

Cada negocio dispone inicialmente de 100 MiB (104857600 bytes) para los JPEG privados de Mensajes. El límite incluye fotos anteriores de todos sus canales. Las fotos de inventario quedan fuera de este cálculo.

En el servidor, configura `MESSAGE_PHOTO_QUOTA_BYTES` para cambiar la cuota predeterminada por tienda. Para una excepción usa `MESSAGE_PHOTO_QUOTA_BYTES_<idDelNegocio>`, sustituyendo el marcador completo por el ID interno exacto del negocio. Por ejemplo, el valor `52428800` asigna 50 MiB. Usa enteros en bytes, sin unidades ni separadores. Un cero o un valor inválido bloquea nuevas descargas para los negocios afectados. Aplica el cambio a todas las instancias y reinícialas.

Al agotarse el espacio se conservan las fotos anteriores, el texto y las referencias pendientes. Si ves «No hay espacio para esta foto», solicita ampliar la cuota, guarda tu borrador antes de actualizar los mensajes y toca «Reintentar foto». El canal aún debe tener el archivo. Si queda algo de espacio, el servidor solo puede determinar si cabe la imagen después de convertirla.

### Ventas asistidas

Resultados cuenta una venta como asistida si el comprador, confirmado en Clientes, recibió en los 7 días anteriores una respuesta sugerida sobre esa misma pieza. Se descartan las respuestas rechazadas o no entregadas y las ventas devueltas por completo. El importe descuenta las devoluciones registradas. **Revisar operaciones** abre la conversación. Es una relación comprobable, no una prueba de que la respuesta causara la venta, por eso el ROI sigue sin calcularse.

### Recuperar una foto pendiente

En Mensajes, abre la conversación de WhatsApp y toca «Reintentar foto». El botón aparece cuando la descarga está habilitada y se conserva una referencia pendiente. La foto aparece junto al texto sin recargar la página ni borrar el borrador de respuesta. Si ya se está descargando, espera unos segundos y vuelve a tocar el botón.

También se puede recuperar la foto si el canal vuelve a entregar el mismo evento. En ese caso, toca «Actualizar mensajes» para verla. Actualizar la pantalla por sí solo no inicia la descarga. Los dos caminos comparten el mismo límite. El servidor deja de intentar al tercer error del proveedor o al recibir un archivo que no puede procesar. En ambos casos conserva el texto. Las pruebas anteriores incluyen dos reentregas simultáneas y la recuperación de un intento interrumpido. En WhatsApp se probó con HTTP simulado. El webhook confirma el mensaje aunque falle la foto. No se garantiza otra entrega ni hay reintentos programados.

Antes de aplicar `20261228010000_pending_photo`, respalda la base con las escrituras detenidas y ensaya en una copia. Compara los recuentos y el contenido previo, incluidas las fotos. PendingPhoto debe empezar vacía, sin referencias reconstruidas. Comprueba `PRAGMA integrity_check` y `PRAGMA foreign_key_check`. Protege también las referencias en los respaldos. Para revertir, conserva la tabla al volver al código anterior. Los reintentos quedarán suspendidos. Si falla la integridad, restaura la copia antes de reanudar las escrituras.
