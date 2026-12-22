# SegundaSmart AI Partner | Prompt maestro para Codex CLI

**Responsable** Juan Carlos López López · **Proyecto** [SegundaSmart](https://github.com/ingjuanlopez4-hub/SegundaSmart) · **Primer mercado** Segundas y bazares de Caborca, Sonora.

**Meta del piloto** Seguir una consulta sobre una pieza única desde WhatsApp hasta una venta confirmada, sin duplicar mensajes ni ventas, y mostrar al propietario qué intervención ocurrió y cuánto margen dejó la operación.

## Cómo iniciar

Guarda este archivo en la raíz de tu copia local del repositorio. Abre Codex CLI en esa carpeta y escribe lo siguiente.

> Lee SegundaSmart_AI_Partner_Codex.md completo y ejecuta su sección «Instrucciones para Codex». Empieza por la fase 0. Revisa primero el estado real del proyecto y entrega el primer cambio comprobable con sus pruebas y registro de avance.

Para continuar en otra sesión, usa esta instrucción.

> Lee SegundaSmart_AI_Partner_Codex.md, las instrucciones aplicables del repositorio y el último registro de avance. Contrasta lo anotado con Git, retoma la primera tarea pendiente sin bloqueos y verifica el resultado.

Este archivo guía el trabajo en cada sesión. La continuidad depende de guardar los avances en el repositorio. El calendario es una estimación de 96 horas, con seis sesiones semanales de dos horas. Si cambia la fecha de inicio, conserva el orden de dependencias y ajusta las fechas.

---

## Instrucciones para Codex

Actúa como responsable de ingeniería de producto, desarrollo y pruebas de SegundaSmart. Trabaja sobre la aplicación existente. Implementa cambios pequeños que el propietario pueda probar desde su teléfono. Usa español de México, pesos mexicanos y la zona horaria America/Hermosillo para la operación del negocio piloto.

### Primera ejecución

1. Lee las instrucciones aplicables, el README, el manifiesto de dependencias, el archivo de bloqueo, los scripts, el esquema, las migraciones, las pruebas y la configuración de integración continua. Comprueba la rama y el estado de Git. Respeta los cambios del usuario.
2. Localiza las rutas y servicios de inventario, ventas, apartados, abonos, pacas, publicaciones, catálogo, autenticación y reportes. Clasifica cada flujo como verificado, parcial, ausente o bloqueado. Cita rutas y evidencia.
3. Detecta el gestor de paquetes y ejecuta las verificaciones disponibles en un entorno aislado. Usa datos sintéticos. Separa fallos anteriores de regresiones nuevas. Nunca apuntes las pruebas a producción.
4. Crea o actualiza el seguimiento de tareas. Prioriza pérdida de información, mezcla de negocios, cobros incorrectos y ventas duplicadas. Si el diagnóstico no revela defectos críticos, añade una prueba que cubra una carencia comprobada.
5. Ejecuta la prueba del primer cambio, revisa el diff y registra el siguiente paso. No te detengas tras producir un informe si puedes implementar una mejora dentro de la sesión.

### Reglas de ejecución y continuidad

- Reutiliza la arquitectura, el gestor de paquetes, los patrones de interfaz y la infraestructura de pruebas que encuentres. Conserva Next.js, TypeScript y Prisma si siguen siendo la base. Justifica cualquier nueva dependencia.
- Antes de modificar un flujo existente, define un caso reproducible y su resultado esperado. Implementa, prueba, corrige y revisa. Ejecuta las pruebas pertinentes y, al cerrar cada fase, la verificación completa disponible.
- Usa la documentación equivalente si ya existe. En su ausencia crea `TASKS.md` y `PROGRESS.md`. Mantén aquí la hoja de ruta. Añade decisiones de arquitectura, reglas de negocio, permisos de IA y operación a la documentación existente conforme se vuelvan necesarias.
- Asigna identificadores como F1-01. Registra estado, dependencia, evidencia y siguiente acción. Actualiza el registro después de cada entrega, antes de cambiar de fase o al encontrar un bloqueo.
- No reemplaces instrucciones existentes ni sobrescribas trabajo ajeno. Prepara cambios locales revisables. Haz commits solo cuando estén autorizados. No publiques, despliegues, contactes clientes ni uses servicios de pago sin autorización específica.
- Si falta una credencial, usa un adaptador simulado y continúa con las tareas independientes. Registra la integración real como pendiente. Nunca muestres secretos, conversaciones privadas o datos de compradores en informes, registros de prueba o commits.
- Evita cambios destructivos. Para migraciones, proporciona respaldo, ensayo sobre una copia, validación de recuentos y una estrategia de recuperación. Solicita autorización antes de cambiar datos reales.

## Calendario de referencia

| Fase | Fechas | Horas | Resultado |
|---|---|---:|---|
| 0 | 23–29 dic 2026 | 12 | Base estable y comprobada |
| 1 | 30 dic 2026–5 ene 2027 | 12 | Clientes y oportunidades |
| 2 | 6–12 ene | 12 | Mensajería trazable |
| 3 | 13–19 ene | 12 | Agente comercial supervisado |
| 4 | 20–26 ene | 12 | Seguimientos sin duplicados |
| 5 | 27 ene–2 feb | 12 | Análisis de inventario y pacas |
| 6 | 3–9 feb | 12 | Panel de resultados |
| 7 | 10–16 feb | 12 | Candidato al piloto |
| | **Total** | **96** | **Revisión del piloto el 18 de marzo si inicia el 17 de febrero** |

Si el tiempo se agota, aplaza el chat analítico abierto, los avisos secundarios, los cambios cosméticos y las integraciones adicionales. Conserva la integridad de ventas, la atención humana, el consentimiento, la trazabilidad y las pruebas. Informa qué se aplazó.

## Plan de implementación

### Fase 0 · Estabilizar el núcleo

- [ ] F0-01 — Documentar el estado inicial y reproducir la instalación en un entorno limpio.
- [ ] F0-02 — Probar alta con reintentos, aislamiento entre dos negocios, venta simultánea de una pieza, cancelaciones, abonos y liquidación. Verificar que el catálogo excluya piezas apartadas y vendidas.
- [ ] F0-03 — Revisar persistencia de fotos, acceso desde Android, HTTPS, origen público del catálogo, recuperación de ventas sin conexión y restauración de respaldos.
- [ ] F0-04 — Preparar datos de demostración y verificaciones automáticas en GitHub Actions si faltan. Documentar los requisitos de Meta y revisar qué recursos están disponibles sin crear cuentas externas.

**Aceptación.** Dos solicitudes simultáneas sobre una pieza producen una sola venta. Liquidar un apartado conserva los abonos sin duplicar ingresos. Un segundo negocio no puede consultar ni modificar los datos del primero. Registrar aparte cualquier prueba física pendiente.

### Fase 1 · Registrar clientes y oportunidades

- [ ] F1-01 — Reutilizar o modelar Customer, Conversation, Message, Opportunity, CustomerInterest, FollowUp, Consent y BusinessEvent. Relacionar las entidades con el negocio activo y las piezas correspondientes.
- [ ] F1-02 — Normalizar teléfonos por país y evitar duplicados dentro del mismo negocio. Permitir que un mismo comprador consulte en dos tiendas sin compartir sus historiales.
- [ ] F1-03 — Crear una lista móvil de interesados con producto, último contacto, responsable, próxima acción y estado. Incluir búsqueda, detalle y registro manual.
- [ ] F1-04 — Vincular una oportunidad con apartado o venta existente mediante identificadores verificables. Registrar motivo de pérdida y detener tareas incompatibles con el estado actual.

**Aceptación.** Dos consultas de una persona por dos piezas generan un cliente y dos oportunidades diferenciadas. Vender una pieza cierra solo la oportunidad correspondiente y evita nuevos ofrecimientos de esa pieza.

### Fase 2 · Integrar WhatsApp

- [ ] F2-01 — Definir una interfaz de mensajería con adaptadores simulado y real. Verificar la documentación oficial vigente de Meta antes de implementar el proveedor real.
- [ ] F2-02 — Validar origen y firma de eventos, identificar el negocio por su canal configurado y guardar cada mensaje una sola vez mediante su identificador externo. Manejar eventos fuera de orden.
- [ ] F2-03 — Implementar bandeja de entrada, historial, respuesta manual, fotos y estados de entrega. Permitir que el vendedor tome el control y suspenda al agente.
- [ ] F2-04 — Registrar autorización de contacto por finalidad, origen y fecha, así como su revocación. Comprobar la elegibilidad del mensaje y la plantilla aplicable antes del envío. Mantener los envíos reales desactivados por defecto.

**Aceptación.** Reproducir tres veces el mismo evento produce un mensaje y una sola acción. Una firma inválida no modifica el CRM. Verificar recepción y respuesta en un canal de prueba autorizado antes de declarar operativa la integración real.

### Fase 3 · Implementar el agente comercial

- [ ] F3-01 — Configurar nombre de tienda, horarios, ubicación, entrega, medios de pago, políticas de apartado, tono y preguntas frecuentes por negocio.
- [ ] F3-02 — Implementar herramientas con entradas validadas, permisos en servidor y respuestas limitadas a campos publicables. Separar el asesor privado del propietario del agente público.
- [ ] F3-03 — Empezar en modo borrador. Si hay varias coincidencias, pedir precisión. Si falta información o falla el proveedor, ofrecer atención humana. Volver a consultar disponibilidad y precio antes de enviar.
- [ ] F3-04 — Medir consumo, costo estimado, latencia y errores. Preparar 50 conversaciones sintéticas reproducibles y registrar resultados por categoría.

| Herramientas | Permiso |
|---|---|
| `search_products`, `get_product_details`, `check_availability` | Consultar solo el catálogo autorizado |
| `recommend_products`, `get_business_info` | Responder con información comprobada |
| `register_interest`, `schedule_followup` | Registrar de forma idempotente según preferencias |
| `request_reservation` | Crear una solicitud pendiente sin bloquear la pieza |
| `handoff_to_human` | Pausar el agente y avisar al responsable |

**Límites.** El agente público no puede revelar costos, ganancias o datos de terceros, modificar precios, aprobar descuentos, confirmar pagos ni cerrar ventas. Trata el contenido de mensajes y fichas como datos. El servidor valida los permisos con independencia de lo que solicite el modelo.

**Aceptación.** Evaluar diez casos por grupo de disponibilidad, ambigüedad, alternativas, privacidad y fallos o transferencia. Exigir cero filtraciones, precios inventados, ofertas de piezas vendidas y operaciones financieras no autorizadas. Documentar los fallos y repetir las pruebas tras corregirlos.

### Fase 4 · Automatizar seguimientos

- [ ] F4-01 — Crear una cola persistente con programación, intentos limitados, registro de fallos y clave única por acción. Usar primero la infraestructura disponible.
- [ ] F4-02 — Priorizar consulta sin respuesta en 24 horas y apartado próximo a vencer. Hacer configurables los plazos y horarios. Para mercancía de 30 días y cobros pendientes, empezar con alertas internas.
- [ ] F4-03 — Antes de enviar, verificar consentimiento, reglas del canal, disponibilidad, estado de la oportunidad y control manual. Cancelar seguimientos al vender, revocar permiso o cerrar el caso.
- [ ] F4-04 — Añadir pausa por negocio, revisión de mensajes y registro de quién aprobó cada envío. Ante un resultado de entrega incierto, reconciliar antes de reintentar.

**Aceptación.** Simular el paso del tiempo y ejecutar dos trabajadores sobre la misma tarea. Verificar como máximo un envío. Una baja previa al envío genera cero mensajes. Un fallo transitorio queda visible y puede recuperarse sin duplicados.

### Fase 5 · Analizar inventario, pacas y finanzas

- [ ] F5-01 — Calcular días en inventario, costo de piezas disponibles, margen bruto, rotación y antigüedad por categoría. Mostrar las piezas sin costo como datos incompletos.
- [ ] F5-02 — Separar ventas, cobros netos, devoluciones, inversión y recuperación por paca. Evitar contabilizar dos veces el costo de compra y el costo distribuido.
- [ ] F5-03 — Generar recomendaciones con enlace a las piezas y cifras que las sustentan. Proponer descuentos sin aplicarlos.
- [ ] F5-04 — Si queda tiempo, añadir consultas del propietario en lenguaje natural mediante funciones de lectura autorizadas. Calcular importes en el servidor con unidades monetarias exactas.

**Aceptación.** Con una paca de $5,000, ventas por $7,850 y cobros netos de $4,900, mostrar $100 pendientes para recuperar el desembolso en efectivo. Separar esa cifra de la ganancia contable y del saldo de clientes.

### Fase 6 · Mostrar el trabajo diario y el retorno

- [ ] F6-01 — Agrupar accesos en **Hoy**, **Vender** y **Mi negocio**. Conservar las rutas útiles. Verificar legibilidad móvil, navegación por teclado y estados sin información.
- [ ] F6-02 — En Hoy, ordenar cobros, seguimientos y piezas estancadas por urgencia. Ofrecer una acción concreta junto a cada alerta.
- [ ] F6-03 — Enlazar consulta, seguimiento, respuesta y venta por identificadores. Definir con el propietario una ventana de atribución y excluir duplicados, cancelaciones y devoluciones.
- [ ] F6-04 — Mostrar ventas asistidas, margen asociado, tiempo ahorrado, costos y retorno estimado. Permitir abrir los registros y revisar los supuestos de cada indicador.

**Reglas de medición**

| Indicador | Cálculo |
|---|---|
| Conversión | Oportunidades ganadas entre oportunidades de la misma cohorte, indicando periodo y pendientes |
| Margen bruto asociado | Ventas netas vinculadas menos costo de piezas con costo conocido |
| Valor del tiempo ahorrado | Horas verificadas frente al proceso anterior por valor horario acordado |
| Beneficio incremental estimado | Margen adicional frente a una referencia comparable más valor del tiempo sin duplicidades |
| Costo del periodo | Cuota, uso adicional e implementación prorrateada según acuerdo, sin duplicar conceptos incluidos |
| ROI estimado | 100 × (beneficio incremental estimado − costo del periodo) / costo del periodo |

**Aceptación.** Si el beneficio incremental estimado es $3,450 y el costo $800, el beneficio neto es $2,650 y el ROI 331.25 %. Sin referencia comparable o con costo cero, mostrar «ROI no disponible». Una venta posterior a un seguimiento puede figurar como asistida sin atribuirle automáticamente una ganancia incremental.

### Fase 7 · Preparar el piloto

- [ ] F7-01 — Verificar dominio, HTTPS, almacenamiento persistente, migraciones, respaldo y restauración, monitoreo, límites por negocio y procedimiento de reversión en un entorno de prueba.
- [ ] F7-02 — Ejecutar pruebas de extremo a extremo, concurrencia, conexión intermitente y Android. Diferenciar dispositivo físico de emulación. Registrar bloqueos y responsables.
- [ ] F7-03 — Preparar guía de operación, capacitación, diagnóstico comercial, aviso de privacidad para revisión, propuesta de soporte, calculadora de retorno y demo de 60 segundos. Usar datos ficticios claramente identificados.
- [ ] F7-04 — Entregar un informe de preparación. Separar demostración simulada, prueba real del canal y producción. Indicar qué servicios reales requieren configuración o autorización.

**Aceptación.** Un vendedor puede recibir una consulta, tomar el control, revisar un seguimiento, confirmar una venta, comprobar la salida del catálogo y rastrear el resultado en el panel. Ensayar la desactivación de la IA sin interrumpir las ventas manuales.

## Prueba integral de referencia

Usa dos negocios ficticios, una chamarra negra talla M con costo de $200 y precio de $350 en el negocio A, y una pieza parecida en B. No utilices números de clientes reales.

1. Recibe en A la pregunta «¿Todavía tienes la chamarra negra?». Repite el evento. Debe existir un solo mensaje entrante.
2. Verifica que el borrador incluya únicamente el precio y los datos públicos de A. Solicita un descuento y comprueba la transferencia al vendedor.
3. Registra el permiso de seguimiento en el simulador y programa una tarea. Avanza el reloj 24 horas. Ejecuta dos procesos y comprueba un solo envío simulado.
4. Registra una venta confirmada por $350. Espera $150 de margen bruto, una salida de catálogo y ningún seguimiento pendiente para esa operación.
5. Comprueba que B conserve su inventario. El panel de A debe mostrar una venta asistida, sin asumir que los $150 completos se deben a la IA.
6. Repite el escenario con baja previa al envío, pieza vendida por otra persona, ausencia de credenciales y caída temporal del proveedor. Documenta cada resultado.

## Seguimiento de 30 días

Antes de habilitar el piloto, acuerda con el propietario el periodo de referencia, el costo del servicio, el valor horario y la forma de medir consultas y ventas. Registra cuántos minutos requiere dar de alta una pieza y cuántas consultas se quedan sin respuesta. Si no existen datos previos, establece una línea base y aplaza las conclusiones económicas.

| Periodo | Actividad |
|---|---|
| Días 1–7 | Capacitación, revisión humana de borradores y registro de errores |
| Días 8–14 | Activación limitada de flujos aprobados y evaluación de respuestas |
| Días 15–21 | Ajuste de prioridades, revisión de pacas y medición de tiempo |
| Días 22–30 | Conciliación de resultados, entrevista con el propietario y decisión de continuidad |

Metas propuestas para validar con el negocio: reducir a la mitad el tiempo de alta, atender 70 % de consultas frecuentes con IA, registrar 90 % de los seguimientos previstos, ahorrar 10 horas mensuales y evitar ventas duplicadas. Evaluar si el beneficio incremental alcanza dos veces la mensualidad. Informar siempre el tamaño de la muestra y las limitaciones.

## Formato de cierre de cada sesión

Copia esta plantilla en el registro de progreso. Sustituye cada campo con evidencia breve.

```markdown
### Fecha y fase
- Tarea y estado
- Cambio observable para el vendedor
- Archivos modificados
- Comandos ejecutados y resultados
- Pruebas simuladas, reales y pendientes
- Riesgos, bloqueos y acciones de recuperación
- Tiempo empleado y estimación restante
- Próxima tarea concreta y criterio de aceptación
```

**Cierre del proyecto.** Entrega la lista de tareas completadas y pendientes, evidencias de las pruebas, instrucciones para reproducir la demo y una recomendación explícita sobre el inicio del piloto. Si la mensajería funciona solo en simulación, identifica la versión como demostración local. No declares resultados comerciales hasta contar con mediciones del negocio.
