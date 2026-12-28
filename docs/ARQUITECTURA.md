# Arquitectura

Se conserva el monolito Next con runtime Node. Las páginas privadas resuelven requireUser, consultan Prisma con businessId y seleccionan campos mínimos. Los formularios usan esquemas Zod compartidos y el servidor repite la validación. Las mutaciones económicas pasan por servicios transaccionales. AppNavigation, PrivateAmount, AmountsToggle, ProductSearch, ReservationPanel y SaleForm siguen siendo puntos de reutilización.

## Incremento de clientes

Business → Customer → Opportunity → ContactEvent. Customer se identifica dentro de la tienda por teléfono normalizado en formato internacional. customerPhone conserva la regla mexicana y usa libphonenumber-js/min para validar prefijos y longitudes internacionales en el formulario y el servidor. Esto evita mantener tablas por país. Solo WhatsApp puede omitir el signo + en números extranjeros. El ID del proveedor se conserva sin cambios. La validación de formato no acredita titularidad ni disponibilidad del número. Una pareja cliente y pieza conserva un historial. La oportunidad registra origen, importe de la pieza al iniciar, responsable, estado y próxima acción. Los eventos conservan autor y hora. Una pieza apartada o vendida bloquea nuevos contactos. Solo una confirmación explícita puede vincular la venta. La captura manual no implica consentimiento ni intervención de IA.

### Permisos manuales

CustomerConsent guarda una fila por decisión con clave compuesta de negocio y cliente, actor de la sesión, origen y hora del servidor. El mayor id por cliente, negocio y finalidad determina el permiso vigente. Sin decisión se deniega. previousId evita reemplazar decisiones posteriores desde una pestaña antigua. La clave de reintento evita duplicar una decisión.

La baja de Seguimiento cambia los pendientes a Contactada y borra su próxima acción en la misma transacción. Los eventos anteriores se conservan. Los pendientes heredados se muestran bloqueados y se retiran al registrar la primera decisión. Promociones es independiente. El futuro trabajador deberá volver a consultar requireConsent antes de despachar y validar canal, plantilla, oportunidad, disponibilidad y control humano. El CRM actual solo cambia estados manuales.

### Agenda interna

FollowUp guarda la fecha vigente de una oportunidad con clave compuesta de negocio y oportunidad. dueOn es un día de Hermosillo en texto AAAA-MM-DD, sin hora, para no desplazarlo entre zonas. La fila existe solo mientras el seguimiento está vigente. recordContact vuelve a comprobar permiso, versión, disponibilidad y plazo dentro de la transacción. stopFollowUps retira estado y fecha en la misma transacción de la baja, el apartado, la cancelación o la venta. El evento conserva la fecha acordada en su nota. FollowUp no es una cola y ningún proceso la despacha. AgendaSummary lee en el Resumen los más próximos con nextFollowUps y enlaza a /app/clientes#contacto-id, que Clients abre al montar.

### Preferencias

CustomerInterest usa una clave de negocio, cliente y categoría normalizada. Por eso repetir un guardado o un retiro deja el mismo resultado sin guardar claves de solicitud. El último guardado prevalece. src/lib/interests.ts compara categoría y precio sin IA. No se usa para enviar avisos y cualquier uso futuro deberá comprobar el permiso de la finalidad.

### Mensajería

src/lib/messaging separa el proveedor del dominio. MessagingAdapter traduce eventos ya verificados y envía. El simulador trabaja en memoria, sin red, y se rechaza con NODE_ENV=production. El envío por `whatsapp` exige WHATSAPP_ACCESS_TOKEN y que la tienda active sus envíos. /app/mensajes consulta lo guardado y POST /api/mensajes envía la respuesta manual.

MessagingChannel asigna cada identificador externo a un solo negocio y nace con sendingEnabled apagado. Conversation identifica a la persona con un ID opaco del proveedor porque el teléfono puede faltar. replyBlock concentra los motivos de bloqueo para que la pantalla y el envío apliquen la misma regla. Si el teléfono coincide con un Customer de la misma tienda lo enlaza sin conceder permisos. Message es único por canal e identificador externo. Un evento atrasado se guarda sin alterar el último contacto.

sendReply comprueba en transacción canal encendido, 24 horas desde el último mensaje entrante y ausencia de baja de Seguimiento, y registra el mensaje antes de llamar al proveedor. Un error del proveedor deja el resultado incierto. Repetir la clave nunca reenvía. Antes de responder se busca al cliente también por teléfono, para respetar la baja de quien se registró después de escribir. Cuando el teléfono actual difiere del registrado y pertenece a otra ficha de la misma tienda, replyBlock suspende las respuestas sin transferir permisos. Si el proceso se interrumpe queda pendiente y requiere conciliación.

### Consultas atribuidas

BusinessProfile guarda solo datos públicos de la tienda. askUrl prepara el mensaje del catálogo con referencia y enlace. storeMessage llama a captureInquiry (lib/messaging/inquiry.ts) en la misma transacción que guarda el mensaje, por lo que una reentrega no repite el registro. Se reconocen como máximo tres piezas por mensaje, por referencia o por enlace con el slug de la propia tienda. Inquiry relaciona conversación y oportunidad con claves compuestas por negocio. El evento usa la clave `mensaje:ID:PIEZA`. linkInquiry aplica las mismas reglas cuando el vendedor elige la pieza.

### Borradores del asistente

lib/messaging/assistant.ts es puro: readTopics y searchWords interpretan, composeReply escribe. draft.ts reúne los últimos cinco mensajes sin contestar y busca la pieza por referencia, luego por palabras y al final en la consulta abierta. Solo selecciona campos públicos. ReplyDraft guarda el texto y, en facts, el precio y la disponibilidad afirmados. sendReply llama a claimDraft dentro de su transacción: compara facts con el inventario y marca el borrador como usado una sola vez. edited indica si el vendedor cambió el texto.

### Interpretación opcional con IA

`src/lib/messaging/reader.ts`. Está apagada hasta que la tienda la activa en Mensajes, Número. Requiere `OPENAI_API_KEY`. Se envían el texto por responder, sin teléfonos, correos ni enlaces, y las categorías publicadas. No se envían el nombre registrado, los costos ni los precios. Si el cliente escribe su nombre o domicilio dentro del mensaje, ese texto sí sale.

La lectura del modelo se suma a la de las reglas y nunca quita un aviso. Si el proveedor falla o tarda más de 8 segundos quedan las reglas. `AiCall` guarda modelo, resultado, tokens y duración, sin el texto. La fila se crea antes de llamar para que `AI_DAILY_LIMIT` se respete con solicitudes simultáneas. `src/lib/openai.ts` es la única salida hacia el proveedor: altas y publicaciones comparten el límite y la medición.

### Ventas asistidas

`findAssists` en `src/lib/results.ts` une venta, pieza, oportunidad, consulta y respuesta enviada por identificador, dentro de `assistDays`. Una venta con interesados sin comprador confirmado se muestra aparte y no se suma.

### Recordatorios automáticos

`src/lib/messaging/reminders.ts`. Apagados hasta que la tienda los activa en Mensajes, Número, y el servidor define `CRON_SECRET`. Al aceptarse una respuesta sugerida se programa uno por pieza y conversación, dentro de las 24 horas. Cada tienda elige horario y espera. De inicio son de 9:00 a 20:00 de Hermosillo y 20 horas. `GET /api/tareas/recordatorios` procesa la cola con `Authorization: Bearer`. El repositorio no incluye un programador que la llame.

Cada recordatorio lo toma un solo proceso y su identificador es la clave del envío, así que repetir no duplica. En la misma transacción se comprueban activación, permiso de seguimiento, ventana, silencio del cliente y del vendedor, etapa, precio y disponibilidad. Un resultado incierto no se repite. Lo que cancela el vendedor no se vuelve a programar.

### Por cobrar y coincidencias

`src/lib/collections.ts`. El saldo de un apartado es precio menos abonos, y su antigüedad se cuenta desde el último movimiento. Las ventas usan el mismo cálculo que Cobros pendientes. Las coincidencias exigen permiso de Promociones, categoría, presupuesto y una ficha en Clientes. Son avisos para el vendedor: no envían nada.

`MESSAGE_PHOTO_REFERENCE_DAYS` retira referencias de fotos sin descargar. Vacía no borra nada. Nunca toca mensajes, fotos guardadas ni descargas en curso. El plazo se debe acordar antes del piloto.

### Bajas y pendientes

`captureOptOut` interpreta BAJA como mensaje completo, registra la revocación y cancela seguimientos. Si el canal no comparte el teléfono no hay cliente al cual aplicarla. `pending.ts` ordena las conversaciones sin responder por el cierre de la ventana de 24 horas. Lo que falta contestar se decide por orden de recepción (`createdAt`), porque WhatsApp fecha en segundos enteros y puede avisar tarde.

### Recepción de WhatsApp

/api/webhooks/whatsapp responde el desafío de Meta con WHATSAPP_VERIFY_TOKEN y valida cada POST con HMAC-SHA256 de los bytes originales y WHATSAPP_APP_SECRET. Sin configurar responde 503 y con firma inválida 401, sin tocar la base. El negocio sale de phone_number_id. Cada elemento se guarda en su transacción y se responde 200 al terminar el lote. Una falla responde 500, Meta reintenta hasta siete días y lo ya guardado se omite. Los elementos ilegibles y los números sin registrar se cuentan en el registro, sin contenido, y se pierden.

El número se asocia en /app/mensajes/canal, uno por tienda y con los envíos apagados. Como el registro es abierto, conocer un phone_number_id no prueba que sea propio. Se exige WHATSAPP_LINK_CODE, comparado en tiempo constante, y solo con él se informa que un número está ocupado. Un alta equivocada se puede quitar mientras no tenga conversaciones, porque borrarla eliminaría su historial.

La persona se identifica con from_user_id. Si cambia de número, el mensaje system traslada su conversación y su cliente al ID nuevo para conservar la baja. DeliveryStatus guarda el último estado por canal e ID de mensaje. Avanza de enviado a fallido, entregado y leído, nunca retrocede y puede llegar antes que el envío.

Contrato leído el 27 de diciembre de 2026 en la documentación de Meta sobre [webhooks](https://developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/create-webhook-endpoint), [mensajes](https://developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/reference/messages/text), [estados](https://developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/reference/messages/status) e [identificadores](https://developers.facebook.com/documentation/business-messaging/whatsapp/business-scoped-user-ids).

### Envío de WhatsApp

whatsappAdapter envía texto a Graph API v27.0 dentro de la ventana de 24 horas. Usa el ID de persona o, si la conversación se identificó por teléfono, el número. Espera 15 segundos y nunca reintenta, porque Meta no documenta una clave que evite duplicados. Un código de error definitivo queda rechazado con su motivo. Tiempo agotado, HTTP 5xx, códigos temporales o respuestas ilegibles quedan inciertos. La clave del envío viaja en biz_opaque_callback_data y el webhook de estado la devuelve, con lo que un envío incierto se confirma solo. Los registros guardan el código, nunca el texto, el teléfono ni el permiso.

sendingEnabled se cambia en /app/mensajes/canal, nace apagado y se puede apagar siempre. Contratos leídos el 27 de diciembre de 2026 sobre [envío](https://developers.facebook.com/documentation/business-messaging/whatsapp/messages/send-messages), [errores](https://developers.facebook.com/documentation/business-messaging/whatsapp/support/error-codes) y [precios](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing).

## Actualizar la pantalla después de guardar

En Next 15.5 la respuesta de router.refresh() a veces queda lista sin mostrarse hasta que otro render alcanza esa zona. El parche 15.5.31 no lo corrige. Tras una acción del usuario usa window.location.assign o reload. En segundo plano sigue el patrón de SaleSync: renderedAt indica si llegaron datos nuevos, un render cada medio segundo los aplica y a los cinco segundos se ofrece recargar. router.push seguido de refresh se conserva en acceso, salida y alta o edición de piezas, donde no se observó el fallo.

La misma suspensión afectaba a los enlaces. La respuesta llegaba y React dejaba la navegación pendiente sin nada que la retomara. NavigationWake, en el layout raíz, provoca una actualización como transición cada 400 ms durante los 15 segundos siguientes a un toque, envío o cambio de historial. No recarga ni repite solicitudes. Al actualizar Next, quítalo y mide de nuevo antes de conservarlo.

## Límite de intentos

`src/lib/attempts.ts` cuenta por ventana de 15 minutos con una sola sentencia SQL. El acceso admite 10 intentos por correo y conexión, 100 por conexión y 60 por correo. El límite por correo y conexión se revisa primero, así una sola conexión no bloquea la cuenta para su dueño. El registro admite 20 por conexión. La dirección sale de `x-forwarded-for`, que en Vercel escribe la plataforma. En otro servidor el proxy debe fijarla. La tabla guarda resúmenes, no correos ni direcciones.

## Límites previstos

- Extraer OpenAI detrás de un proveedor de texto validado y mantener las reglas de precio y disponibilidad fuera del modelo. photo-storage ya separa disco y Blob.
- Separar la recepción de Meta de la mensajería de salida. Message y DeliveryStatus deduplican, por lo que no se necesita WebhookEvent. WaitingList representa demanda sin pieza.
- FollowUp, hoy un recordatorio interno, y AutomationRule producirán OutboxJob. Un proceso programado reclama por versión y vencimiento, registra AutomationRun y reconcilia resultados inciertos. No usar memoria del proceso serverless como cola.
- AIInteraction e Intervention identifican la ayuda prestada. RevenueAttribution reparte una sola venta neta entre intervenciones según BusinessSettings. AuditLog registra decisiones sensibles sin copiar conversaciones completas.
- El proveedor de pagos informa estados comprobados. Solo el dominio de caja decide si corresponde una venta o un cobro. Ver DECISIONES.md.

## Apartado vigente

ReservationLink tiene una clave primaria por pieza y referencias a Reservation y a la terna negocio, pieza y oportunidad. El servidor obtiene la pieza de la oportunidad y compara la versión del apartado con la confirmada en pantalla dentro de la transacción del evento. Cada abono cambia la versión y conserva la fila activa. Al borrar el apartado, la eliminación en cascada retira el vínculo. El evento conserva la decisión y su autor. La liquidación requiere confirmar la atribución de venta por separado.

Abrir o cancelar un apartado y vender retiran en la misma transacción los estados Seguimiento pendiente de la pieza y negocio, incluso si el apartado era anterior a la migración. El historial y los permisos se conservan.

### Fotos de mensajes entrantes

MessagePhoto usa el ID del mensaje como clave primaria y se elimina en cascada. La tienda se determina por Message.businessId. La transacción de recepción crea el mensaje con el pie de foto y una fila sin bytes. El simulador y WhatsApp con descarga habilitada crean en la misma transacción una fila PendingPhoto con el identificador privado del medio. La fila depende de MessagePhoto y se elimina en cascada. Los mensajes anteriores a esta migración carecen de esa referencia.

Sharp admite JPEG o PNG hasta 5 MiB y 25 millones de píxeles. Corrige orientación, reduce el lado mayor a 1280 px y guarda un JPEG sin metadatos de hasta 512 KiB en la base privada. La lista y el historial solo consultan available. GET /api/mensajes/[id]/foto valida la sesión y filtra por negocio y dirección entrante. La imagen se sirve directamente con private, no-store, sin el optimizador compartido de Next.

La recepción y las reentregas de la misma foto pueden iniciar la recuperación. El servidor verifica negocio, proveedor y mensaje entrante, y usa el canal y la referencia originales. Una actualización condicional reserva el intento durante 60 segundos. La descarga y la conversión ocurren fuera de la transacción. Los primeros dos errores del proveedor liberan la reserva e incrementan el contador. Al tercero se borra la referencia. Si se reciben bytes que no superan la validación o conversión, se borra al primer rechazo. Se conserva el mensaje sin imagen. Si el proceso muere, una reentrega posterior al vencimiento puede retomarla. Solo el titular actual puede borrar la referencia y guardar el JPEG en una misma transacción.

No hay reintentos programados. Si un intento dura más de un minuto puede coincidir con otro, pero su resultado tardío se descarta cuando pierde la reserva. Antes del piloto hay que definir la caducidad y validar las cuotas por tienda.

### Fotos de WhatsApp

Contratos de Meta revisados el 28 de diciembre de 2026 UTC para [consultar el medio](https://developers.facebook.com/documentation/business-messaging/whatsapp/reference/media/media-api) y [descargarlo](https://developers.facebook.com/documentation/business-messaging/whatsapp/reference/media/media-download-api). Cada intento obtiene una URL nueva con el parámetro obligatorio en SegundaSmart `phone_number_id` del canal original. Meta valida la pertenencia. Se comprueban también el ID devuelto, el tipo JPEG o PNG y el tamaño declarado. La URL vence en cinco minutos. No se persiste.

Por decisión local se permite exclusivamente HTTPS en `lookaside.fbsbx.com/whatsapp_business/attachments/` sin credenciales en la URL. Confirmar esa ruta en la prueba autorizada. Las dos solicitudes usan Bearer, rechazan redirecciones, omiten caché y comparten 10 segundos por intento. Se cortan los metadatos a 32 KiB y la imagen al superar su tamaño declarado o 5 MiB incluso sin Content-Length. Se admite application/octet-stream y se valida el archivo con Sharp. Un rechazo definitivo devuelve null y un fallo de transporte lanza una excepción para permitir la recuperación. El webhook guarda primero los cambios de identidad, todos los mensajes con sus referencias autorizadas y los estados de entrega. Una vez persistido el lote, procesa las fotos en serie, una vez por ID interno de mensaje.

El plazo de 60 s se mide con reloj monotónico desde la entrada al POST. Al cumplirse 45 s se dejan de iniciar descargas para reservar los 10 s de transporte y 5 s de margen para conversión, escritura y respuesta. Si el plazo se alcanza durante la reserva, se libera solo la reserva propia sin incrementar fallos. El HTTP 200 confirma la recepción del lote aunque queden fotos pendientes. Una reentrega o el vendedor pueden retomarlas. No hay trabajador en segundo plano. Este margen limita la espera por Meta, pero no impone un límite estricto al tiempo de lectura del cuerpo, base de datos o Sharp.


### Reintento desde Mensajes

El historial de WhatsApp habilita «Reintentar foto» solo con descarga configurada y referencia pendiente. El cliente envía a `POST /api/mensajes/[id]/foto` el negocio y el número de fallos que vio. El servidor comprueba la sesión, la tienda activa, el proveedor, la dirección entrante y la configuración de descarga. No requiere habilitar envíos. La reserva verifica el contador de forma atómica para que una solicitud atrasada no repita un fallo rápido. El webhook y el botón comparten reserva, validación de archivos y límite de fallos.

La respuesta indica disponibilidad y contador pendiente. El POST devuelve HTTP 507 si falta espacio. Si la imagen ya existe, se lee con el GET privado habitual. Si no hay imagen ni referencia, queda el aviso del canal. El navegador nunca recibe el identificador del medio, la URL temporal ni el token de reserva.

### Cuota de fotos privadas por negocio

La configuración del servidor se describe en README.md. El límite de 100 MiB es un valor inicial para pruebas. El cálculo suma `length(MessagePhoto.jpeg)` por `Message.businessId` en SQLite o libSQL. Cuenta los JPEG existentes sin transferirlos al proceso ni mantener un contador separado. El límite cubre los bytes de esas imágenes. Los textos, las referencias, las páginas e índices de la base y sus respaldos ocupan espacio adicional.

Si la cuota está agotada se libera la reserva antes de llamar al proveedor. Si hay espacio, la comprobación definitiva usa el tamaño exacto tras convertir el archivo. La transacción comienza con una escritura condicionada al titular de la reserva para serializar las decisiones de espacio. Una vez liberada la reserva dentro de la transacción, se recalcula el uso. Si cabe la foto, se elimina la referencia y se guarda el JPEG. En caso contrario se confirma solo la liberación, sin consumir intentos. El webhook conserva su confirmación del mensaje.

La suma recorre las fotos de la tienda. Medir su costo con historiales grandes y concurrencia en Turso antes del piloto. Bajar la cuota no elimina archivos. Las referencias pendientes todavía carecen de caducidad local.
