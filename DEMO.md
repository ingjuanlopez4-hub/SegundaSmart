# Primera entrega · revisión inicial sobre e7b9cef

| Requisito | Estado antes del cambio | Evidencia en src/ |
|---|---|---|
| Etiquetas, identidad verde, Entrar y crear cuenta | Existente | components/AuthForm.tsx, Brand.tsx, app/globals.css |
| Encabezado, beneficio y foto ligera | Pendiente (implementado después, desde deacb56: título «Entra a tu tienda», beneficio y foto WebP de 20 KB; verificado a 360 y 390 px sin desbordamiento y con «Entrar» visible) | app/(auth)/login/page.tsx |
| Ayuda de ocho caracteres y nombre público | Parcial (completado después: AuthForm indica «Mínimo 8 caracteres» y que el nombre aparece en el catálogo público) | components/AuthForm.tsx |
| Mostrar contraseña conservando foco y valor | Pendiente (implementado después: botón Mostrar/Ocultar en AuthForm) | components/AuthForm.tsx |
| Recuperación sin revelar cuenta | Pendiente (implementado después: /recuperar y app/api/auth/recuperar con pruebas) | app/api/auth solo tiene login, logout y register |
| Prueba sin registro, aviso, salida, reinicio y aislamiento | Pendiente (implementado después: /demo; ver README, «Demostración móvil») | app/page.tsx, app/app/layout.tsx, lib/auth.ts exigen sesión en la tienda |
| Negocio, ventas y ganancia del día | Parcial (completado después: ver README, «Ventas de hoy») | app/app/page.tsx y lib/sale-history.ts usan acumulados |
| Privacidad en resumen, historial y venta | Pendiente (implementado después: ver README, «Ocultar importes») | app/app/page.tsx, app/app/ventas/page.tsx, components/SaleForm.tsx |
| Agregar y vender, cuatro destinos | Parcial (completado después: barra de cinco destinos con Catálogo y botón Vender en el Resumen; ver README, «Catálogo en la barra y botón Vender») | components/AppNavigation.tsx incluye alta y deja catálogo fuera de la barra |
| Foto, nombre, precio, estado y búsqueda con filtros | Existente | components/ProductCard.tsx y ProductSearch.tsx, lib/inventory-filters.ts |
| Editar y apartar | Pendiente (ambos implementados después: ver README, «Apartados y abonos» y «Editar una pieza») | app/api/productos/route.ts, prisma/schema.prisma solo disponible y vendida |
| Cámara y galería | Parcial (completado después: ver README, «Cámara y galería») | components/ProductForm.tsx fuerza cámara trasera en algunos móviles |
| IA editable y respaldo manual | Parcial (ampliado después: propuesta editable que no borra lo escrito y sugerencia sin costo; sigue requiriendo nombre y categoría, sin enviar fotos. Ver README, «Sugerencia editable sin borrar lo escrito») | components/ProductForm.tsx y app/api/ai/sugerir requieren nombre previo, sugieren texto y precio |
| Costo y precio | Existente | lib/validation.ts |
| Costo pendiente y ganancia incompleta | Pendiente (implementado después: ver README, «Costo pendiente») | lib/validation.ts exige costo |
| Alta única y borrador ante error | Parcial (completado después: clave de reintento en API; ver README, «Alta única ante reintentos») | components/ProductForm.tsx bloquea doble envío y conserva campos, sin clave de reintento en API |
| Guardar y agregar otra, conservar paca y limpiar campos | Pendiente (implementado después: botón en ProductForm; conserva la paca con ?paca=) | components/ProductForm.tsx |
| Tienda vacía con acceso a captura | Parcial (completado después: ver README, «Tienda vacía con acceso a captura») | app/app/page.tsx enlaza al formulario |
| Venta por QR o búsqueda manual | Existente | app/app/ventas/page.tsx, components/qr-scanner-session.ts |
| Foto, talla y código en confirmación | Parcial (foto, referencia, estado y precio agregados después: ver README, «Foto de la pieza al vender»; no hay campo de talla) | components/SaleForm.tsx solo referencia, nombre y categoría |
| Precio negociado conserva publicado y calcula ganancia | Existente | components/SaleForm.tsx, lib/sales.ts |
| Descuento, total en botón, cancelar explícitamente | Parcial (completado después: confirmación propia con desglose; ver README, «Confirmación de venta con descuento y total») | components/SaleForm.tsx usa confirmación nativa |
| Medio de pago sin acreditar fondos | Pendiente (implementado después: ver README, «Medio de pago en ventas») | prisma/schema.prisma, lib/sales.ts |
| Venta única y retirada del catálogo | Existente | lib/sales.ts, lib/public-products.ts y sus pruebas, app/catalogo/[slug]/page.tsx |
| Catálogo sin importes privados | Parcial (completado después: el catálogo consulta solo publicFields, sin costo) | ProductCard omite costo, las consultas recuperan todos los campos |

Las rutas privadas usan requireUser o requireApiUser y filtran por negocio. Las ventas reales reclaman la pieza disponible dentro de una transacción con productId único. La prueba debe quedar fuera de ese circuito.

## Implementación

Desde /login, «Probar sin registro» abre /demo. En Otra Vuelta, elige Vender junto a la #024, cambia el precio a 320 y selecciona un medio de pago. El desglose debe mostrar $30 de descuento y $170 de ganancia bruta. Al confirmar, revisa Ventas, Inventario y Catálogo. La venta de ejemplo previa por $420 explica la diferencia entre el importe individual y el total del día.

- src/app/demo/page.tsx y forms.tsx reutilizan Brand, ProductPhoto, ProductSearch y los estilos existentes. El catálogo de prueba es una vista local sin enlaces públicos. Las etiquetas QR descargables contienen demo:#024 o el código correspondiente. Se necesita BarcodeDetector y permiso de cámara para leerlas.
- src/lib/demo.ts valida importes en centavos y contratos de captura y venta. src/app/demo/store.ts usa una transacción de lectura y escritura en IndexedDB por operación. La revisión de cada pieza y el identificador de sesión rechazan cambios obsoletos. El resumen sigue el día local del dispositivo. Las pestañas del mismo origen y perfil comparten la prueba.
- Salir vuelve a la entrada. Reiniciar borra las piezas, fotos y ventas de prueba y restaura el ejemplo. Para empezar de cero, selecciona Inventario y Probar con tienda vacía. Usa solo datos ficticios. La operación local no sincroniza con las tiendas reales. No se llama a sus API.
- La sugerencia de nombre y descripción usa la Prompt API del navegador únicamente si ya existe un modelo local multimodal compatible con español. La foto se reduce en el dispositivo. Tras ocho segundos se cancela la sugerencia. La captura manual está disponible desde el inicio. Los precios se introducen manualmente.
- Los apartados de prueba admiten anticipo y abonos. El control financiero de pacas queda para otra fase. El campo Paca solo agrupa por nombre. La selección de pago no acredita fondos.

## Recuperación

Configura APP_URL con el origen HTTPS de la aplicación, RESEND_API_KEY, RECOVERY_FROM con un remitente verificado y RECOVERY_SECRET con un secreto aleatorio de al menos 32 bytes. Sin esta configuración /recuperar informa la indisponibilidad para todos los correos. src/app/api/auth/recuperar/route.ts responde antes de consultar la cuenta, agrupa envíos en ventanas de cinco minutos y firma enlaces con vigencia de 15 a 20 minutos. Al cambiar la clave, invalida el enlace y revoca las sesiones en la misma transacción. Antes de producción conviene limitar solicitudes por IP en el proveedor de alojamiento y verificar la entrega real.

## Fotos locales

Versiones WebP de imágenes de Unsplash. Los identificadores originales en images.unsplash.com son photo-1490481651871-ab68de25d43d (tienda), photo-1551537482-f2075a1d41f2 (chamarra), photo-1548036328-c9fa89d128fa (bolsa), photo-1542272604-787c3835535d (jeans) y photo-1551028719-00167b16eac5 (cuero).

## Evidencia local

- npm run build, npm run typecheck y npm run lint terminaron correctamente. npm test aprobó 163 pruebas en 17 archivos. Para inicializar SQLite en este entorno fue necesario crear el archivo vacío prisma/test.db antes de la primera ejecución.
- Chromium móvil emulado a 360, 390 y 430 px. Se revisaron acceso, inicio, inventario, venta, catálogo y alta continua. Se comprobó el ancho de la venta con 125 % de texto y 395 px de altura como aproximación al teclado abierto. La prueba de cámara denegada usó una respuesta simulada. Se descargó el QR de la #024.
- Cancelar conservó el precio de $350. La venta por $320 mostró $170 de ganancia. La prueba incluyó doble envío sin conexión después de cargar la demo, dos pestañas en competencia, rechazo de la segunda venta y retiro del catálogo en ambas. No hubo llamadas a /api durante la demo.
- Una falla de almacenamiento simulada conservó el borrador. Se comprobó la paca en la siguiente captura, la limpieza de campos y el costo pendiente. Con un modelo simulado se verificó la edición, el doble envío del alta y la venta en efectivo.
- Con SQLite temporal se verificaron registro, inicio privado y apertura de inventario, alta y ventas. La API real local devolvió 201 y después 409 para la misma pieza. Se revisaron catálogo público y detalle antes y después. No se usaron cuentas de producción.
- Sin comprobar en dispositivo físico quedan teclado, cámara, lectura óptica, lector de pantalla y calidad del modelo local. El correo se probó con proveedor simulado y con servicio sin configurar. Las metas de tiempo necesitan pruebas con personas.

## Apartados y abonos en la demo

En Inventario elige Apartar en la chamarra #024. Introduce un alias ficticio y $100 de anticipo. La vista previa muestra $250 pendientes. Al confirmar, la chamarra sale del catálogo y deja de poder venderse directamente. Filtra por Apartada para volver a encontrarla.

Registra $50 por transferencia. Quedan $200. En Registrar abono pulsa Usar saldo completo y confirma la liquidación. En Ventas aparecerá una operación de $350 con ganancia bruta de $200. En la ficha de inventario puedes revisar cada movimiento. Reiniciar restaura el ejemplo.

La demo mantiene sus movimientos en IndexedDB. Los apartados anteriores a esta actualización se conservan con saldo completo y un alias de ejemplo. Ocultar importes oculta también los datos y controles del apartado. Pulsa Ver importes para volver a administrarlo.

## Vista previa de WhatsApp

En la demo abre Catálogo y pulsa Vista previa en una pieza disponible. Prueba una descripción diferente y cierra el cuadro. La edición es temporal. La demostración no genera un enlace de producto real ni permite enviar mensajes. Las opciones de compartir están disponibles en las fichas públicas y en el inventario de tiendas registradas.

En **Vista previa**, cambia entre WhatsApp, Facebook e Instagram y pulsa **Sugerir texto**. La demo usa plantillas locales, sin consultar al proveedor de IA. Prueba **Usar texto**, edita una frase y marca la revisión. Al cambiar de canal y volver se conserva la edición hasta cerrar el cuadro. No hay opciones para enviar o publicar en la demo.

## Confirmación de venta y tienda vacía en la demo

La demo usa ahora la misma confirmación de venta y el mismo inicio de tienda vacía que la app (componentes compartidos `src/components/SaleReviewDialog.tsx` y `src/components/FirstPiece.tsx`, y `saleBreakdown`/`priceDifferenceText` de `src/lib/sale-piece.ts`).

- **Venta:** bajo el precio final aparece el descuento, el cobro arriba del publicado o «Igual al precio publicado». Con importes visibles se muestran costo, ganancia bruta y, si aplica, «El importe está por debajo del costo». El botón dice **Registrar venta · $320** y abre el cuadro «¿Vendes esta pieza?» con precio publicado, descuento, importe a cobrar, medio y ganancia. **Confirmar venta · $320** registra la venta; **Cancelar, no vender** o Escape cierran sin vender y conservan los datos. El antiguo **Cancelar** del formulario se llama ahora **Volver al inventario**. Con **Ocultar importes**, la ganancia aparece como «••••» y no se muestra el aviso de costo. Si guardar falla, el cuadro se cierra para que se vea el error.
- **Tienda vacía:** con **Probar con tienda vacía**, Inicio muestra **Registra tu primera pieza** con **Tomar foto de mi primera pieza**, por encima de la barra inferior y sin los botones Agregar/Vender repetidos. **Vender** sin piezas ofrece el mismo botón. Si todo está vendido o apartado, Inicio y Vender dicen «No hay piezas disponibles» y ofrecen **Agregar pieza** y **Ver inventario**.
- La alta única y la corrección de la pieza vendida tras sincronizar no aplican a la demo: guarda en el dispositivo, en una transacción de IndexedDB, sin servidor ni sincronización.
- **Verificado en Chromium móvil a 360 px** contra `next start` (20 comprobaciones): descuento, total en el botón, confirmación modal, Cancelar y Escape sin vender, importes ocultos, aviso bajo costo, cobro arriba del publicado, venta en el historial, todo vendido, tienda vacía con el botón visible, sin llamadas a `/api`, sin desbordamiento y sin errores de JavaScript. Se repitieron las verificaciones de la app (confirmación de venta 18, tienda vacía 20 y pieza vendida tras sincronizar) después de pasar a componentes compartidos. Evidencia local: `artifacts/verify-demo-sale-empty.mjs` y `artifacts/demo-*.png`.

## Costos y cobros pendientes en /demo

- En Inicio, **Costos pendientes** abre el inventario filtrado. En una tienda de ejemplo nueva, la bolsa #023 está sin costo. Puedes registrar $0 o venderla y completar el costo desde Ventas.
- **Cobros pendientes** muestra el saldo por confirmar. La chamarra #021 tiene una venta de $420. Prueba registrar $100, confirmar los $320 restantes y revisar los movimientos desde el historial. Un reembolso reduce el cobro neto sin generar otra deuda.
- Los importes se simulan en IndexedDB. Las sesiones previas conservan sus datos. **Reiniciar** borra los cambios locales de la demo y restaura los ejemplos. Ningún movimiento modifica el negocio real.

### Prueba móvil de recuperación

1. En un entorno de prueba con correo de prueba, inicia sesión con la misma cuenta ficticia en dos perfiles separados. Abre el panel en ambos.
2. En un tercer perfil, abre /recuperar, solicita el correo y pega el enlace completo en la barra de la misma pestaña. Debe aparecer «Nueva contraseña» sin recargar manualmente.
3. Guarda una contraseña nueva. La dirección debe quedar sin el fragmento del enlace. Recarga los dos paneles y verifica que ambos vuelvan al inicio de sesión.
4. Comprueba que la contraseña anterior se rechace y la nueva permita abrir el panel.
5. Vuelve a abrir el mismo enlace en la pestaña de recuperación. Al guardar debe aparecer «Enlace vencido o inválido». Pulsa «Solicitar otro enlace» y verifica que el campo de correo esté vacío. No guardes enlaces ni contraseñas en el registro de pruebas.

## Dinero recibido hoy en /demo

En Inicio, abre **Cobrado neto**. En la tienda recién reiniciada hay una venta por $420 y $0 cobrados. Pulsa **Revisar cobros pendientes**, abre los movimientos de la chamarra #021 y registra $100.25 por transferencia. Al volver a Inicio, la venta sigue en $420, el neto es $100.25 y faltan $319.75 por confirmar. Recargar conserva el movimiento en este navegador. Reiniciar borra los cambios de prueba.

El desglose usa la hora de Hermosillo de cada movimiento. Suma cobros, anticipos y abonos, incluso antes de liquidar la pieza. Resta devoluciones de apartados y reembolsos el día en que ocurren. Puede dar un neto negativo. El saldo pendiente abarca todas las fechas. Ocultar importes también oculta la lista de movimientos del resumen.

## Preparación de WhatsApp para el piloto

La demo funciona en el navegador. El proyecto tiene enlaces para compartir y fotos de ejemplo en public/demo. En la revisión de src y .env.example no se encontró un receptor de mensajes ni configuración de Cloud API. No se verificó la existencia de recursos en una cuenta de Meta.

Antes de probar el canal real, el responsable del negocio deberá verificar lo siguiente.

1. Confirmar acceso al portafolio empresarial, a la aplicación de Meta con WhatsApp y a una cuenta de WhatsApp Business (WABA). Identificar la WABA y el número de prueba por sus respectivos ID. Usar un destinatario de prueba autorizado. Consultar la [guía de inicio de Meta](https://developers.facebook.com/documentation/business-messaging/whatsapp/get-started).
2. Delimitar los permisos del token según las operaciones. Revisar `whatsapp_business_messaging` para mensajes y `whatsapp_business_management` para administración. Mantener credenciales exclusivamente en el servidor. Ver la [referencia de WABA](https://developers.facebook.com/docs/graph-api/reference/whats-app-business-account/).
3. Preparar un [webhook HTTPS](https://developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/overview) para mensajes y estados. Verificar la suscripción, validar la firma y probar eventos duplicados y aislamiento por negocio antes de activar respuestas.
4. Registrar consentimiento y respetar bajas. La ventana de atención se renueva con cada mensaje del usuario. Fuera de las 24 horas se requieren plantillas aprobadas. Prever atención humana para las respuestas automáticas. Revisar la [política de WhatsApp](https://business.whatsapp.com/policy) antes del piloto.

La CI en .github/workflows/ci.yml ejecuta instalación, generación de Prisma, lint, tipos, pruebas con SQLite y compilación en solicitudes de cambio, actualizaciones de main y ejecuciones manuales. Incluye src/lib/demo.test.ts. La revisión móvil y el canal externo quedan fuera de ese flujo.

## Interesados en la tienda de prueba

En /demo entra en **Inicio → Interesados → Nueva consulta**. Usa solo datos ficticios. Quien abra la demo en el mismo perfil del navegador podrá consultar el historial y el teléfono. Reiniciar elimina las consultas junto con el resto de los cambios de prueba.

1. Registra a Luz con el teléfono ficticio 662 000 0000 para la chamarra #024. Escribe quién dará seguimiento y qué hará después.
2. Registra otra consulta con +52 (662) 000-0000 y la bolsa #023. La lista mostrará un cliente con dos oportunidades. **Seguimiento** agrega un contacto al historial. Una nueva consulta de la misma persona por la misma pieza también se agrega ahí.
3. Registra otra persona con otro teléfono para la chamarra. Busca a Luz y pulsa **Vender** en su ficha de la #024. Revisa el nombre y confirma la venta.
4. Regresa a Interesados. La chamarra mostrará **Venta concretada** para Luz y **Pieza vendida** para la otra persona. La bolsa seguirá pendiente. Una venta desde Inventario deja la pieza vendida sin atribuir la compra a nadie. Un apartado pausa las acciones hasta que se libere o se liquide la pieza.

Se aceptan números mexicanos de diez dígitos con prefijo 52 opcional. La hora corresponde a Hermosillo. El registro es manual y local en IndexedDB. No envía mensajes, programa avisos ni da consentimiento para contactar al cliente. Los datos de contacto se mantienen fuera del catálogo.

## Mensajes en la tienda de ejemplo

1. Abre `/demo` y toca «Mensajes · WhatsApp simulado» arriba de Hoy. También puedes ir a `/demo?vista=mensajes`.
2. Luz pregunta por una chamarra y una bolsa. Verifica que su última pregunta ya se puede leer mientras las dos fotos están pendientes.
3. Escribe una respuesta de prueba y toca «Reintentar foto» en cualquiera de las dos. El borrador se conserva. El espacio de prueba alcanza para una foto.
4. Toca «Ampliar cuota de prueba», recupera la segunda foto y pulsa «Simular respuesta». Recarga para comprobar que las dos fotos y la respuesta siguen en el historial.
5. Toca «Reiniciar conversación» para repetir la prueba sin cambiar el inventario ni las ventas.

El ejemplo usa dos imágenes WebP de la demo y un límite simulado que pasa de 48 a 96 KiB para mostrar el aviso con dos fotos. Esta acción solo cambia el ejercicio local en IndexedDB. La cuota privada del servidor se administra por separado. Usa texto ficticio. El ejercicio no llama al webhook, a la bandeja privada ni a Meta.

## Recorrido de una venta

Abre `/demo?vista=recorrido` o toca «Recorrido de una venta» en Inicio.

1. Elige una pieza y una pregunta. Eva Ejemplo queda en Interesados.
2. Usa o edita el borrador y simula la respuesta. Un descuento se deja a una persona.
3. Confirma el permiso, aprueba el seguimiento y adelanta cuatro horas. Se cancela si Eva contesta, cambia el precio o la pieza deja de estar disponible.
4. Registra la venta. La pieza sale del catálogo.
5. Revisa la venta asistida y su margen. «Empezar otro recorrido» conserva ventas e interesados.

Todo queda en IndexedDB. No llama a la API de la aplicación ni a Meta, y no mide envíos reales.
