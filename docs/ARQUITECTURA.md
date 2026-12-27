# Arquitectura

Se conserva el monolito Next con runtime Node. Las páginas privadas resuelven requireUser, consultan Prisma con businessId y seleccionan campos mínimos. Los formularios usan esquemas Zod compartidos y el servidor repite la validación. Las mutaciones económicas pasan por servicios transaccionales. AppNavigation, PrivateAmount, AmountsToggle, ProductSearch, ReservationPanel y SaleForm siguen siendo puntos de reutilización.

## Incremento de clientes

Business → Customer → Opportunity → ContactEvent. Customer se identifica dentro de la tienda por teléfono mexicano normalizado. Una pareja cliente y pieza conserva un historial. La oportunidad registra origen, importe de la pieza al iniciar, responsable, estado y próxima acción. Los eventos conservan autor y hora. Una pieza apartada o vendida bloquea nuevos contactos. Solo una confirmación explícita puede vincular la venta. La captura manual no implica consentimiento ni intervención de IA.

### Permisos manuales

CustomerConsent guarda una fila por decisión con clave compuesta de negocio y cliente, actor de la sesión, origen y hora del servidor. El mayor id por cliente, negocio y finalidad determina el permiso vigente. Sin decisión se deniega. previousId evita reemplazar decisiones posteriores desde una pestaña antigua. La clave de reintento evita duplicar una decisión.

La baja de Seguimiento cambia los pendientes a Contactada y borra su próxima acción en la misma transacción. Los eventos anteriores se conservan. Los pendientes heredados se muestran bloqueados y se retiran al registrar la primera decisión. Promociones es independiente. El futuro trabajador deberá volver a consultar requireConsent antes de despachar y validar canal, plantilla, oportunidad, disponibilidad y control humano. El CRM actual solo cambia estados manuales.

## Límites previstos

- Extraer OpenAI detrás de un proveedor de texto validado y mantener las reglas de precio y disponibilidad fuera del modelo. photo-storage ya separa disco y Blob.
- Separar la recepción de Meta de la mensajería de salida. WebhookEvent deduplica eventos. Conversation y Message conservan el historial, el canal deberá respetar CustomerConsent. WaitingList representa demanda sin pieza.
- FollowUp y AutomationRule producen OutboxJob. Un proceso programado reclama por versión y vencimiento, registra AutomationRun y reconcilia resultados inciertos. No usar memoria del proceso serverless como cola.
- AIInteraction e Intervention identifican la ayuda prestada. RevenueAttribution reparte una sola venta neta entre intervenciones según BusinessSettings. AuditLog registra decisiones sensibles sin copiar conversaciones completas.
- El proveedor de pagos informa estados comprobados. Solo el dominio de caja decide si corresponde una venta o un cobro. Ver DECISIONES.md.

## Apartado vigente

ReservationLink tiene una clave primaria por pieza y referencias a Reservation y a la terna negocio, pieza y oportunidad. El servidor obtiene la pieza de la oportunidad y compara la versión del apartado con la confirmada en pantalla dentro de la transacción del evento. Cada abono cambia la versión y conserva la fila activa. Al borrar el apartado, la eliminación en cascada retira el vínculo. El evento conserva la decisión y su autor. La liquidación requiere confirmar la atribución de venta por separado.

Abrir o cancelar un apartado y vender retiran en la misma transacción los estados Seguimiento pendiente de la pieza y negocio, incluso si el apartado era anterior a la migración. El historial y los permisos se conservan.

## Agenda manual

FollowUp guarda como máximo una fecha activa por negocio y oportunidad mediante clave primaria y referencia compuestas. dueDay es un día de calendario AAAA-MM-DD en America/Hermosillo. ContactEvent conserva la fecha en la nota histórica. La fecha no representa una hora de envío. Los pendientes anteriores siguen sin fecha hasta que el vendedor los revise.

La transacción de edición valida la versión, la pieza y el permiso antes de programar. Un reintento idéntico recupera el resultado incluso después del vencimiento. Al cambiar de estado se elimina la tarea. Los retiros por cliente o pieza ocurren en la transacción de baja, apartado o venta. La cola y los envíos siguen pendientes.
