# Hoja de ruta AI Partner

La numeración corresponde al encargo actual. TASKS.md conserva los identificadores históricos del piloto.

| Fase | Entrega y aceptación pendiente |
|---|---|
| 0 | Auditoría local en AUDITORIA.md. Repetir en Android, HTTPS externo y restauración Turso y Blob de prueba. |
| 1 | CRM manual aislado y deduplicado. Permisos manuales por propósito disponibles. Vinculación explícita de apartados y ventas disponible. Agenda interna por fecha disponible. Preferencias por categoría y presupuesto disponibles. Historial independiente por tienda verificado en SQLite con teléfonos mexicanos e internacionales. **Estado:** verificada localmente, con captura desde WhatsApp. |
| 2 | Interfaz, simulador, almacenamiento y bandeja con respuesta manual disponibles. Webhook firmado con mensajes y estados, y alta del número por tienda. Envío de texto por Cloud API implementado. Fotos privadas con recuperación por reentrega y límite de tres fallos del proveedor en el simulador y en WhatsApp con HTTP simulado. Descarga de Meta opcional y apagada por defecto. En lotes lentos se priorizan mensajes y estados. Reintento manual de fotos de WhatsApp sin reentrega verificado con HTTP simulado. Cuota configurable por negocio para los JPEG privados, verificada en SQLite. Faltan retención, validación en Turso, prueba de un canal autorizado, envío de fotos y pausa del agente. Un evento repetido produce un solo mensaje y una baja bloquea envíos. |
| 3 | Vendedor con datos públicos, recuperación, cobranza, rotación, reactivación y analista. Probar instrucciones hostiles, fallas, límites y transferencia humana sin cambios económicos. **Estado:** sugerencias, recordatorios, cobranza y coincidencias verificados localmente con proveedor simulado. Falta el analista. |
| 4 | Clientes, Hoy y Resultados con navegación móvil y acceso secundario a administración. Verificar teclado, privacidad y prioridad por urgencia e importe. **Estado:** Hoy muestra por responder, agenda, por cobrar y coincidencias. |
| 5 | Registrar intervenciones desde el primer canal. Conciliar cada cifra por periodo, descontar devoluciones y distinguir margen asociado de incrementalidad antes de mostrar ROI. **Estado:** ventas asistidas disponibles. El ROI incremental sigue sin calcularse por falta de referencia y costos. |
| 6 | Reglas y cola por negocio. Probar dos trabajadores, interrupciones, vencimiento de bloqueos, baja y presupuesto antes de habilitar envíos. **Estado:** cola con un tipo de aviso, apagada por defecto. Probada con tres procesos e interrupciones. Faltan reglas y plazos por tienda. |
| 7 | Checkout y acciones del catálogo. Probar conflictos de pieza única, pagos tardíos y reembolsos en sandbox. |
| 8 | Conversación local en `/demo?vista=mensajes` con reintento de fotos, cuota y respuestas simuladas. Extender /demo con 50 piezas, 25 clientes, 15 oportunidades, 10 apartados y circuito reiniciable sin red comercial. **Estado:** la demo ya sugiere respuestas. Falta el volumen de datos. |
| 9 | Página comercial con calculadora, planes configurados, demo y contacto autorizado. Publicar solo resultados sustentados. **Estado:** `/conoce` con calculadora. Faltan planes y contacto, que define el propietario. |

Antes del piloto real se requieren roles, bitácora, límites por comercio, revisión de privacidad y retención, pruebas del canal y autorización de despliegue. Ver PROGRESS.md para evidencia y pendientes.
