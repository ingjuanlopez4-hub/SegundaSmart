# Auditoría técnica de SegundaSmart

Corte inicial sobre main 485c6e9, sin cambios previos. Se revisaron AGENTS, README, el plan AI Partner, TASKS, PROGRESS, guías de producto, demo y migración, esquema, rutas, servicios, componentes y CI. La siguiente matriz describe la base antes del incremento de CRM.

| Área | Existe | Falta o requiere atención |
|---|---|---|
| Aplicación | Next 15.5.22 App Router, React 19, TypeScript estricto, Zod 3, Prisma 6.12, npm con lockfile. src/app agrupa vistas y HTTP, components contiene controles compartidos y lib concentra dominio y pruebas. public incluye recursos visuales. | No hay trabajador persistente ni integración de Playwright en CI. |
| Acceso | /login, /registro, /recuperar y /api/auth/{login,register,logout,recuperar}. scrypt, token aleatorio con hash en Session y cookie HttpOnly por 30 días. /app/negocios y /api/negocios con selección por [id] y BusinessOwnership. | User.businessId cambia para todas las sesiones. Proteger formularios antiguos. Faltan roles granulares, bitácora transversal, límites y retención. |
| Inventario | /app/inventario, /app/productos/nuevo y /app/productos/[id]/editar. /api/productos admite alta con ProductRequest, precio, edición, costo y QR. Product tiene referencia única por negocio y costo pendiente explícito. | La foto local en /uploads/[businessId]/[filename] es pública. Evitar documentos privados. |
| Catálogo | /app/catalogo y /catalogo/[slug] con ficha /productos/[id] y foto. Divulgación limitada a piezas disponibles, QR, compartir y enlaces. | Un enlace de WhatsApp no acredita recepción. Faltan eventos, solicitudes y lista de espera. |
| Caja | /app/ventas y /api/ventas con /cobros. sales.ts reclama AVAILABLE sin reserva en transacción y Sale.productId es único. SaleSync usa IndexedDB y comprueba recibo antes de retirar pendientes. | SaleMovement documenta movimientos manuales. No hay checkout, proveedor, confirmación remota ni conciliación de reembolsos. |
| Apartados y pacas | /api/apartados con Reservation por pieza, versión y ReservationEntry. /app/pacas y /api/pacas usan Bale, BaleItem y BaleMovement. | El nombre del titular no identifica un cliente. No existe fecha contractual de vencimiento en Reservation. |
| Finanzas | /app con resumen y /app/reporte mensual. monthly-report, sale-history y report-day distinguen actividad, costos y cobros en centavos y calendario de Hermosillo. | Falta atribución por intervención, costos del sistema y referencia de incrementalidad. No sumar abonos como ventas adicionales. |
| IA | /api/ai/sugerir y /api/ai/publicacion consultan Chat Completions con límite de ocho segundos, validación y alternativa local. | Las llamadas HTTP están en los controladores. Faltan adaptador compartido, agentes, cuotas y costo por negocio. |
| Clientes | /demo guarda interesados en el navegador y vincula ventas simuladas. | Ninguno de los 13 modelos originales guarda el CRM de la tienda. No trasladar datos de demo a producción. |

## Operación y riesgos

Local usa SQLite y Sharp. En Vercel se requieren Turso/libSQL y Blob para persistencia y APP_URL HTTPS para QR. El build ejecuta scripts/deploy-reservations.mjs que puede alterar Turso en producción. Probar con VERCEL=0, sin secretos y bases aisladas. Los dos ejecutores propios de migraciones requieren registrar cada SQL nuevo. Confirmar respaldo y restauración también de las fotos antes de migrar una tienda. Quedan pendientes Android físico, dominio externo y pruebas remotas.

Para Meta se necesita endpoint público HTTPS con GET de desafío y token, POST firmado con secreto de aplicación sobre bytes originales, mapeo único de phone_number_id al negocio y autorización de la cuenta. Persistir mensajes y estados deduplicados antes de responder, manejar desorden, reintentos y entregas inciertas. Bloquear salidas sin verificar consentimiento, baja, ventana, plantilla, control manual y disponibilidad. Los pasos de alta están en DEMO.md.

## Evidencia inicial

Node 24.22.3 y npm 11.19.1 frente a Node 22.22.2 de CI. npm ci, npm run db:generate, npm run lint y npm run typecheck correctos. Para evitar el reset de npm test se usó DATABASE_URL=file:./test.db con node scripts/migrate-database.mjs sobre archivo nuevo y node_modules/.bin/vitest run. Pasaron 361 pruebas en 37 archivos. Incluyen ventas, autorizaciones, fotos, pagos manuales, migraciones, reportes y demo. No se probaron proveedores reales. La raíz / redirige según sesión y no hay landing comercial.

La compilación inicial con npm run build y VERCEL=0 terminó correctamente. Se generaron 30 páginas estáticas o pasos de prerenderizado según Next. No se ejecutaron despliegues.
