# SegundaSmart

MVP local para que negocios de artículos de segunda mano administren piezas únicas, ventas, ganancias y un catálogo compartible.

## Funcionalidad

- Registro y acceso con contraseña protegida mediante `scrypt`, sesiones persistentes en cookie `HttpOnly` y cierre de sesión real. Si el cierre falla, una alerta indica cómo reintentar con `Salir`.
- Cada cuenta crea su primer negocio al registrarse. Desde el nombre del negocio → `Mis negocios` puede crear y abrir otro o volver a uno propio. La propiedad queda persistida por usuario; todas las consultas privadas y mutaciones se limitan por el negocio activo obtenido de la sesión, nunca por datos enviados por el cliente.
- Inventario de piezas únicas con foto, costo, precio, condición, descripción y estado disponible/vendido.
- Sugerencia editable de descripción y precio. Usa OpenAI si se configura; ante ausencia, timeout o respuesta inválida usa una sugerencia local determinista.
- QR descargable que abre la pieza dentro del catálogo público.
- Venta atómica: una transacción reclama el producto solo si sigue disponible y después crea la venta. `Sale.productId` también es único.
- Resumen global de ingresos y ganancias (`importe de venta - costo`) e historial de ventas paginado.
- Catálogo público por negocio, limitado en la consulta a productos disponibles, con enlaces reales de WhatsApp y Facebook. Muestra 24 piezas por página (`?pagina=`). Los datos se cachean por negocio con `unstable_cache` y la etiqueta `catalog:<slug>`, que se invalida al registrar una pieza o una venta; como respaldo caducan a los 60 segundos. La ficha individual de cada pieza no se cachea, para que una pieza vendida deje de mostrarse al instante. Con varias instancias autoalojadas sin caché compartida, una invalidación solo llega a la instancia que la hizo y las demás tardan hasta esos 60 segundos; en Vercel la caché es compartida.
- El formulario de venta lista las 50 piezas disponibles más recientes (más la pieza del enlace `?producto=`, aunque sea antigua) y avisa cuando hay más; el resto se encuentra con la búsqueda por nombre, referencia o QR.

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

- [`mobile/android-poc/README.md`](mobile/android-poc/README.md): experimento Android aislado, comparación de arquitectura, MVP y estado de validación. No constituye aún una versión Android verificada.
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
| `APP_TIME_ZONE` | No | Zona IANA para mostrar fechas de venta; por defecto `America/Mexico_City`. El servidor corre en UTC, así que sin zona explícita una venta de la noche aparecería con fecha del día siguiente. |

`.env.example` no contiene secretos. `.env` y las bases SQLite están ignoradas por Git.

## Persistencia local y serverless

Las fotos se validan en backend con decodificación completa mediante Sharp: JPEG, PNG o WebP estático, MIME coincidente, máximo **5.242.880 bytes (5 MiB)**, 8192 píxeles por lado y 16.777.216 píxeles totales. Se rechazan imágenes truncadas, corruptas y animaciones, incluido APNG. El cuerpo de la petición se lee con un límite de 5 MiB más 64 KiB sin fiarse de `Content-Length` (responde 413 al superarlo), y los campos de texto se validan antes de decodificar la imagen. Decodificar y recodificar fotos se limita a 2 a la vez por instancia, con hasta 8 en espera; más allá se responde 503 con `Retry-After` para reintentar. Antes de guardarla, el servidor vuelve a codificar la foto en su mismo formato: aplica la orientación EXIF a los píxeles y descarta EXIF (incluido GPS), XMP, IPTC y perfil ICC, aunque el cliente no los haya quitado. El formulario prepara imágenes de hasta 32 MiB en un worker: aplica orientación EXIF, limita el lado de salida a 2048, elimina metadatos originales y envía JPEG de hasta 4 MiB. Cancelar el selector o fallar una sustitución conserva la fotografía anterior y el formulario. Contrato y limitaciones en [`src/lib/photo-client.md`](src/lib/photo-client.md). En desarrollo se guardan en `public/uploads/<businessId>`; cuando existe `BLOB_READ_WRITE_TOKEN`, se guardan en Vercel Blob y `photoPath` conserva la URL pública.

La ruta `/uploads/[businessId]/[filename]` sirve las fotos locales creadas después de iniciar el servidor de producción (`next start`), sin requerir reinicios. Solo admite identificadores de negocio y nombres UUID con extensión JPG, PNG o WebP generados por la aplicación; las fotos conservan su acceso público para el catálogo.

Prisma usa SQLite local cuando no existe `TURSO_DATABASE_URL` y cambia al adaptador libSQL de Turso en Vercel. El esquema remoto inicial se aplica una vez con `npm run db:init:turso` después de ejecutar `vercel env pull .env.local`.

## Seguridad e integridad

- Las rutas privadas requieren una sesión vigente y derivan el negocio desde ella.
- No existe una API pública para consultar productos arbitrarios. El catálogo solo selecciona `AVAILABLE` por el `slug` del negocio, y tanto la lista como la ficha solo leen campos públicos: nunca costo, precio sugerido ni el ID del negocio.
- Registro y venta usan transacciones. La venta usa una actualización condicional y una restricción única para evitar doble venta.
- La creación autenticada de negocios guarda negocio, propiedad y selección activa en una transacción. Una clave de solicitud por usuario evita duplicados por doble envío o reintento. La consulta y selección por ID exigen propiedad; el cliente no puede asignar propietarios. Cambiar de negocio actualiza el negocio activo de la cuenta, compartido entre sus sesiones. Por eso los formularios de alta y venta envían el negocio con el que se mostró la página: si otra pestaña o dispositivo cambió de negocio, `POST /api/productos` y `POST /api/ventas` responden 409 con `code: "BUSINESS_CHANGED"` sin guardar nada, y el formulario pide recargar. Ese valor solo sirve para rechazar; el negocio donde se escribe sigue saliendo de la sesión. Cada petición autenticada comprueba además que la cuenta siga siendo propietaria de su negocio activo: si ya no lo es, pasa a otro negocio propio y, si no le queda ninguno, la sesión deja de ser válida.
- Formularios aplican restricciones HTML y todas las entradas vuelven a validarse con Zod en el servidor.
- Cookies con `SameSite=Lax`, `HttpOnly` y `Secure` en producción.
- Todas las rutas envían cabeceras de seguridad definidas en [`security-headers.mjs`](security-headers.mjs): CSP con `frame-ancestors 'none'`, `object-src 'none'`, `base-uri` y `form-action` limitados al propio origen, scripts, workers y conexiones solo del propio origen e imágenes del propio origen, `data:`, `blob:` y Vercel Blob; además `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` (cámara solo para el propio origen, por el escáner QR; sin micrófono ni ubicación) y `Cross-Origin-Opener-Policy: same-origin`. `script-src` conserva `'unsafe-inline'` porque Next inserta scripts en línea; una CSP con nonce obligaría a renderizar todas las páginas en cada visita, incluido el catálogo público. HSTS no se declara: Vercel lo añade en sus dominios HTTPS. Si se agrega un servicio externo (analítica, fuentes, otro almacén de fotos), hay que ampliar la CSP.
- Límites de intentos por ventana fija, guardados en la tabla `RateLimit` (contador atómico; la clave es un hash SHA-256, sin IP ni correo en claro). Login: 20 intentos por IP y 10 por correo cada 15 minutos; un acceso correcto reinicia el contador del correo. Registro: 5 cuentas por IP por hora. Sugerencia con IA: 30 por usuario por hora. Al superarlos se responde 429 con `Retry-After`. La IP se toma de `x-real-ip` o del primer valor de `x-forwarded-for`, que Vercel sobrescribe; sin un proxy de confianza delante esos encabezados pueden falsificarse o faltar, lo que solo debilita el límite por IP. El límite por correo permite que alguien retrase el acceso de otra cuenta durante una ventana. Configuración en [`src/lib/rate-limit.ts`](src/lib/rate-limit.ts).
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

### Cobertura

`npm run test:coverage` ejecuta las pruebas unitarias con cobertura V8 sobre `src/lib` y `src/app/api` (la preparación de fotos en el navegador queda para la suite E2E). Umbrales: 93 % de líneas, sentencias y funciones, y 88 % de ramas, unos puntos por debajo de la medición del 29 de noviembre de 2026 (95,4 / 90,5 / 96,2). La CI usa este script y falla si la cobertura baja. El informe HTML queda en `coverage/`.

### Pruebas E2E

`npm run test:e2e` (después de `npm run build`) ejecuta Playwright con el Chrome del sistema en emulación móvil (Pixel 5). Arranca `next start` en el puerto 3300 sobre su propia base `prisma/e2e.db`, recién migrada, con almacenamiento en disco; Turso, Blob y OpenAI quedan desactivados aunque existan en `.env.local`. Al terminar borra las fotos que creó en `public/uploads`. Cubre registro, alta con foto, catálogo público sin sesión (cabeceras de seguridad, foto cargada, sin costo visible), venta desde el inventario, retirada inmediata del catálogo y de la ficha, y el rechazo de una venta desde una pestaña con otro negocio activo; falla ante errores de consola o excepciones. La CI lo ejecuta tras la compilación.

Hallazgo abierto: en emulación móvil headless, activar el enlace «Ver y compartir pieza» del catálogo público a veces no navega (alrededor de 1 de cada 6 intentos con `tap`). No se reprodujo con clic aislado ni en pruebas manuales; la prueba navega por el `href` del enlace mientras se investiga.

## Estructura

- `src/app/(auth)`: registro e inicio de sesión.
- `src/app/app`: resumen, inventario, alta de productos y ventas autenticadas.
- `src/app/catalogo/[slug]`: catálogo público.
- `src/app/api`: contratos de autenticación, productos, sugerencias, QR y ventas.
- `src/lib`: Prisma, sesiones, validaciones, dinero y dominio de ventas.
- `prisma/schema.prisma`: modelo y restricciones persistentes.

## Operación

Para preparar HTTPS local aislado y desplegar un servidor exclusivo de pruebas,
consulta [`scripts/staging.md`](scripts/staging.md). Incluye recursos, variables,
autorización externa pendiente y resultados actuales de adb; no requiere usar las
credenciales ni la vinculación Vercel existentes.

`npm run db:push` crea o actualiza de forma idempotente la base SQLite local usando las migraciones versionadas. `npm run db:init:turso` aplica el mismo flujo a Turso. La migración `20261129000000_rate_limit` añade la tabla `RateLimit` y debe aplicarse antes de desplegar el código que la usa; sin ella, login, registro y sugerencias responden con error. La migración `20261129010000_user_business_restrict` reconstruye `User` para que su negocio activo use `ON DELETE RESTRICT`: borrar un negocio que es el activo de alguna cuenta ahora falla en lugar de borrar la cuenta en cascada. Conserva usuarios, sesiones y propiedad (la reconstrucción corre con claves foráneas desactivadas) y requiere respaldo previo como cualquier reconstrucción de tabla. La migración de referencias reconstruye `Product`, conserva filas existentes y las rellena con una referencia derivada de su ID; las altas nuevas reciben referencias aleatorias desde el backend.

El ejecutor aplica los cambios dentro de una transacción, comprueba las definiciones de tablas e índices y verifica las claves foráneas antes de confirmar. Los índices ausentes se reconstruyen; esquemas parciales o incompatibles se rechazan sin borrar sus datos. La atomicidad, rollback y reintento se prueban con SQLite local; la secuencia contra Turso remoto requiere comprobación independiente. Antes de migrar datos reales, conserva respaldos de la base y del almacén Blob y usa una ventana de mantenimiento sin escrituras concurrentes. Contrato y límites en [`scripts/database-migration.md`](scripts/database-migration.md).

El despliegue Vercel requiere enlazar un recurso Turso y un almacén Blob públicos. Los recursos pueden crearse con Vercel CLI:

```bash
vercel integration add tursocloud/database --name segunda-smart-db
vercel blob create-store segunda-smart-photos --access public --region iad1 --yes
vercel env pull .env.local
npm run db:init:turso
vercel --prod
```
