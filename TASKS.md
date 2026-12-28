# SegundaSmart · tareas del piloto

La [hoja de ruta](SegundaSmart_AI_Partner_Codex.md) conserva el calendario y los criterios. El [registro de pruebas](PROGRESS.md) identifica el entorno y los límites de cada entrega.

| ID | Estado | Depende de | Evidencia y siguiente acción |
|---|---|---|---|
| F0-01 | Verificada en Linux | Copia limpia | Instalación con npm y diez migraciones. Repetir en el siguiente ciclo de CI con Node 22.22.2. |
| F0-02 | Verificada localmente | F0-01 | Aislamiento, reintentos, venta única, abonos, cancelación y catálogo cubiertos abajo. Repetir ante cambios de persistencia. |
| F0-03 | Parcial | F0-02 | Venta sin red y reintento verificados en Chromium. Restauración local de SQLite y fotos comprobada. Conflicto entre clientes simulado. Restauración automática A y B, sesiones 401/403 y QR con HTTPS local probados. Faltan HTTPS externo, Android físico y almacenamiento remoto. |
| F0-04 | Revisada localmente | F0-01 | Datos de ejemplo, CI y requisitos de Meta en DEMO.md. Pruebas de cobrado neto en src/lib/demo.test.ts. Canal real pendiente de autorización y configuración. |
| F1-01 | Verificada localmente | F0 | Historial, permisos, agenda, preferencias y conversaciones. Una consulta de Mensajes que nombra una pieza crea cliente y oportunidad. `app/api/mensajes/consulta/route.test.ts`. |
| F1-02 | Verificada localmente | F1-01 | Captura mexicana e internacional. Reintentos, dos piezas y dos tiendas en app/api/clientes/route.test.ts. Baja internacional en app/api/webhooks/whatsapp/route.test.ts. |
| F1-03 | Verificada localmente | F1-01 parcial | Lista móvil con pieza, último contacto, responsable, próxima acción con fecha y estado. Búsqueda, detalle, registro manual y agenda. `app/api/clientes/route.test.ts` y `lib/agenda.test.ts`. Repetir en Android físico. |
| F1-04 | Verificada localmente en CRM manual | F1-01 a F1-03 parciales | Pérdida con motivo y confirmación de apartado o venta por identificador. Al apartar o vender se retiran los seguimientos de la pieza. Probar también la cancelación de tareas cuando exista la cola. |
| F2-01 | Verificada localmente | F1-01 | `lib/messaging`. Tres entregas del mismo evento dejan un mensaje. Envío de texto por Cloud API en `whatsapp-send.test.ts`, apagado por defecto. Falta enviar desde un canal autorizado. |
| F2-02 | Verificada localmente | F2-01 | /api/webhooks/whatsapp y `route.test.ts`. Firma, duplicados, desorden, aislamiento, cambio de número y reintento tras fallar la base. Alta del número en /app/mensajes/canal con código de servidor. Falta recibir desde un canal autorizado. |
| F2-03 | Parcial | F2-01 | /app/mensajes con lista, historial, respuesta manual y resultado del envío. `app/api/mensajes/route.test.ts`. Muestra estados de entrega. Fotos entrantes y recuperación por reentrega verificadas con simulador. Descarga desde Meta y recuperación verificadas con HTTP simulado. Lotes lentos en `app/api/webhooks/whatsapp/route.test.ts` guardan el texto antes de descargar y conservan las referencias sin turno. Reintento manual de fotos de WhatsApp sin reentrega verificado con HTTP simulado. Se descartan archivos inválidos y se detienen los intentos al tercer fallo. Cuota de JPEG por tienda probada con dos descargas concurrentes y recuperación tras ampliarla. Caducidad configurable de referencias en `lib/messaging/photo.ts`. Faltan prueba autorizada y envío de fotos. |
| F2-04 | Parcial | F1-01 | Permisos manuales y bajas por propósito en Clientes. Se revisan baja, canal y ventana de 24 horas antes de responder. Bloqueo de teléfonos en conflicto en lib/messaging/messaging.test.ts. La baja escrita por el cliente se aplica sola. Pendientes plantillas y canal real. |
| F3-02 a F3-04 | Verificadas localmente | F1-01 | Sugerencias editables con datos comprobados, avisos para atención humana e IA opcional con límite diario. `app/api/mensajes/borrador/route.test.ts` y `asistente/route.test.ts`. Falta el proveedor real. |
| F4-01, F4-03 y F4-04 | Verificadas localmente | F3 | Cola de recordatorios con un envío por pieza, cancelación y registro de quién la activó. `app/api/tareas/recordatorios/route.test.ts`. Falta un programador y un canal real. |
| F4-02 | Parcial | F4-01 | Recordatorio de consulta sin respuesta. Cobros y mercancía de 30 días son avisos en Hoy. Los plazos todavía no se configuran por tienda. |
| F6-02 a F6-04 | Parcial | F4 | Ventas asistidas por identificador, con devoluciones y margen. Faltan costos y periodo de referencia para calcular el ROI. |
| Resto de F3 a F7 | Pendiente | Cierre de la fase anterior | Seguir la hoja de ruta por orden. |

## Mapa de la aplicación

Verificado indica pruebas locales con datos sintéticos. Las rutas de código son relativas a `src/`. Los casos de API están junto a cada controlador en `route.test.ts`, salvo indicación distinta.

| Flujo | Estado | Ruta y evidencia |
|---|---|---|
| Inventario | Verificado | /app/inventario y /app/productos/nuevo. `app/api/productos/request-key.test.ts` comprueba reintentos, separación por negocio y reversión con limpieza de foto. `lib/inventory-page.test.ts` cubre consultas. |
| Ventas | Verificado localmente | /app/ventas, /api/ventas y `lib/sales.test.ts`. Dos escrituras simultáneas dejan una venta. La API recupera el comprobante tras perder la respuesta. En Chromium, IndexedDB conserva el pendiente al cerrar sin red y ante un comprobante equivocado. Ver F0-03 en PROGRESS.md. |
| Apartados | Verificado | /api/apartados y `lib/reservation.ts`. Exclusión de venta directa, cancelación con devolución y conflicto entre venta y apartado. |
| Abonos y cobros | Verificado | /api/apartados conserva tres movimientos de $100, $50.25 y $199.75 con una sola liquidación de $350. /api/ventas/cobros valida saldo, tienda y medio. |
| Pacas | Verificado localmente | /app/pacas, /api/pacas y `lib/bales.test.ts`. Capacidad, distribución del costo y límites de reembolso. `request-key.test.ts` cubre el último lugar con altas simultáneas y reintentos con claves iguales y distintas. |
| Publicaciones | Parcial | /api/ai/publicacion, `lib/product-share.test.ts`. Proveedor simulado, texto alternativo y enlace para compartir. Mensajería entrante de WhatsApp ausente. |
| Catálogo | Verificado localmente | /catalogo/[slug] y /catalogo/[slug]/productos/[id]. `lib/public-products.test.ts` y pruebas de apartados excluyen ventas, apartados y otra tienda. Origen externo pendiente. |
| Autenticación | Verificada localmente | /registro, /login, /recuperar, /api/auth/register y `lib/auth.ts`. Dos sesiones independientes y pruebas de /api/negocios y /api/auth/recuperar. Recuperación móvil en Chromium con dos sesiones y correo simulado. Falta entrega real y Android físico. |
| Reportes | Verificado | /app y /app/reporte. `lib/monthly-report.test.ts` cubre cambio de año, costos pendientes, cobros y devoluciones. `lib/demo.test.ts` comprueba el mismo corte diario. |

## Prioridades de operación

1. Repetir en Android físico la prueba de recuperación con dos cuentas del README, con restauración de pestañas y cierre de sesión. Verificar una venta y ningún dato de A en la vista actualizada de B.
2. Repetir la recuperación conjunta en un entorno autorizado de prueba con Turso y Blob. La copia local de SQLite requiere también public/uploads.
3. Validar `APP_URL` por HTTPS desde un teléfono externo y cotejar el QR. `lib/product-reference.ts` requiere ese origen en producción.
