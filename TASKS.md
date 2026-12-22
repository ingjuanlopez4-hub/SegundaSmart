# SegundaSmart · tareas del piloto

La [hoja de ruta](SegundaSmart_AI_Partner_Codex.md) conserva el calendario y los criterios. El [registro de pruebas](PROGRESS.md) identifica el entorno y los límites de cada entrega.

| ID | Estado | Depende de | Evidencia y siguiente acción |
|---|---|---|---|
| F0-01 | Verificada en Linux | Copia limpia | Instalación con npm y diez migraciones. Repetir en el siguiente ciclo de CI con Node 22.22.2. |
| F0-02 | Verificada localmente | F0-01 | Aislamiento, reintentos, venta única, abonos, cancelación y catálogo cubiertos abajo. Repetir ante cambios de persistencia. |
| F0-03 | Parcial | F0-02 | Respaldo SQLite ensayado. Probar primero una venta sin red, cierre y reapertura. Después restaurar también las fotos, comprobar dominio, HTTPS y Android físico. |
| F0-04 | Parcial | F0-01 | Existen /demo y .github/workflows/ci.yml. Revisar recursos y requisitos actuales de Meta sin abrir cuentas. |
| F1-01 a F7-04 | Pendientes | Cierre de la fase anterior | Seguir la hoja de ruta por orden. Empezar por el modelo de clientes y oportunidades. |

## Mapa de la aplicación

Verificado indica pruebas locales con datos sintéticos. Las rutas de código son relativas a `src/`. Los casos de API están junto a cada controlador en `route.test.ts`, salvo indicación distinta.

| Flujo | Estado | Ruta y evidencia |
|---|---|---|
| Inventario | Verificado | /app/inventario y /app/productos/nuevo. `app/api/productos/request-key.test.ts` comprueba reintentos, separación por negocio y reversión con limpieza de foto. `lib/inventory-page.test.ts` cubre consultas. |
| Ventas | Verificado en línea | /app/ventas, /api/ventas y `lib/sales.test.ts`. Dos escrituras simultáneas dejan una venta. La API recupera el comprobante tras perder la respuesta. Falta comprobar IndexedDB al cerrar el navegador sin red. |
| Apartados | Verificado | /api/apartados y `lib/reservation.ts`. Exclusión de venta directa, cancelación con devolución y conflicto entre venta y apartado. |
| Abonos y cobros | Verificado | /api/apartados conserva tres movimientos de $100, $50.25 y $199.75 con una sola liquidación de $350. /api/ventas/cobros valida saldo, tienda y medio. |
| Pacas | Verificado localmente | /app/pacas, /api/pacas y `lib/bales.test.ts`. Capacidad, distribución del costo y límites de reembolso. Falta probar altas simultáneas en la última posición. |
| Publicaciones | Parcial | /api/ai/publicacion, `lib/product-share.test.ts`. Proveedor simulado, texto alternativo y enlace para compartir. Mensajería entrante de WhatsApp ausente. |
| Catálogo | Verificado localmente | /catalogo/[slug] y /catalogo/[slug]/productos/[id]. `lib/public-products.test.ts` y pruebas de apartados excluyen ventas, apartados y otra tienda. Origen externo pendiente. |
| Autenticación | Parcial | /registro, /login, /recuperar, /api/auth/register y `lib/auth.ts`. Dos sesiones independientes y pruebas de /api/negocios y /api/auth/recuperar. Falta recorrido móvil de recuperación. |
| Reportes | Verificado | /app y /app/reporte. `lib/monthly-report.test.ts` cubre cambio de año, costos pendientes, cobros y devoluciones. `lib/demo.test.ts` comprueba el mismo corte diario. |

## Prioridades de operación

1. Confirmar que una venta local pendiente sobrevive al cierre, se sincroniza una vez y permanece aislada al cambiar de cuenta.
2. Ensayar recuperación conjunta de SQLite y archivos. El respaldo de la base solo contiene las rutas de fotos. En servidor revisar por separado Turso y Blob en un entorno autorizado de prueba.
3. Probar la última plaza de una paca con reintentos simultáneos y verificar costo, posición, foto y respuesta al vendedor.
4. Validar `APP_URL` por HTTPS desde un teléfono externo y cotejar el QR. `lib/product-reference.ts` requiere ese origen en producción.
