# Arquitectura

Se conserva el monolito Next con runtime Node. Las páginas privadas resuelven requireUser, consultan Prisma con businessId y seleccionan campos mínimos. Los formularios usan esquemas Zod compartidos y el servidor repite la validación. Las mutaciones económicas pasan por servicios transaccionales. AppNavigation, PrivateAmount, AmountsToggle, ProductSearch, ReservationPanel y SaleForm siguen siendo puntos de reutilización.

## Incremento de clientes

Business → Customer → Opportunity → ContactEvent. Customer se identifica dentro de la tienda por teléfono mexicano normalizado. Una pareja cliente y pieza conserva un historial. La oportunidad registra origen, importe de la pieza al iniciar, responsable, estado y próxima acción. Los eventos conservan autor y hora. Una pieza apartada o vendida bloquea nuevos contactos. Solo una confirmación explícita puede vincular la venta. La captura manual no implica consentimiento ni intervención de IA.

## Límites previstos

- Extraer OpenAI detrás de un proveedor de texto validado y mantener las reglas de precio y disponibilidad fuera del modelo. photo-storage ya separa disco y Blob.
- Separar la recepción de Meta de la mensajería de salida. WebhookEvent deduplica eventos. Conversation y Message conservan el historial, CustomerConsent registra propósito y bajas. WaitingList representa demanda sin pieza.
- FollowUp y AutomationRule producen OutboxJob. Un proceso programado reclama por versión y vencimiento, registra AutomationRun y reconcilia resultados inciertos. No usar memoria del proceso serverless como cola.
- AIInteraction e Intervention identifican la ayuda prestada. RevenueAttribution reparte una sola venta neta entre intervenciones según BusinessSettings. AuditLog registra decisiones sensibles sin copiar conversaciones completas.
- El proveedor de pagos informa estados comprobados. Solo el dominio de caja decide si corresponde una venta o un cobro. Ver DECISIONES.md.
