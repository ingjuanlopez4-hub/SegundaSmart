# Registro del ciclo autónomo

| Iteración | Tarea | Resultado medible |
|---|---|---|
| 1 | WA-001 y CRM-001 | Un mensaje del catálogo crea un cliente y una oportunidad. 9 pruebas nuevas. |
| 2 | AI-001 | Borradores con recomprobación de precio y disponibilidad. 50 conversaciones sintéticas sin filtraciones ni importes inventados. |
| 3 | ROI-001 | Resultados cuenta ventas asistidas por identificadores y descuenta devoluciones. Recorrido completo de consulta a venta en Chromium. |
| 4 | WA-003 y UI-001 | «BAJA» escrita registra la revocación y retira seguimientos. Hoy ordena las consultas por la ventana de 24 horas. |
| 5 | AI-002 | La IA opcional reconoce sinónimos sin escribir la respuesta. Límite diario verificado con cuatro solicitudes simultáneas. Una prueba detectó que un teléfono con paréntesis se ocultaba a medias y se corrigió. |
| 6 | SEC-001 | Next 15.5.31, sharp 0.35.6 y dependencias indirectas con parches. En producción quedan cero críticas de `npm audit`. Los cinco recorridos de Chromium pasan con la compilación nueva. |
| 7 | AUT-001 y WA-004 | Recordatorio automático con cola persistente. Tres procesos simultáneos envían uno solo. Ocho cambios de estado lo detienen. El recorrido móvil descubrió que un mensaje recibido en el mismo segundo de la respuesta se daba por contestado. Corregido con prueba. |
| 8 | SEC-006 | El acceso aceptaba intentos ilimitados de contraseña. Una ráfaga de 40 contra el servidor deja 9 comprobaciones y 31 rechazos en 0.2 s. El primer diseño con transacciones bloqueaba SQLite y se reemplazó. |
| 9 | AI-003 | Altas y publicaciones podían consumir la clave de OpenAI sin límite. Ahora hay una sola salida con límite y medición por tienda. |
