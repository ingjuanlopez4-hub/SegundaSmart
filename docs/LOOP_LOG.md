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
| 10 | COB-001, REA-001 y WA-002 | Por cobrar y coincidencias en el Resumen, y caducidad configurable de referencias de fotos. El recorrido móvil descubrió un enlace a una ficha inexistente y se corrigió. |

## Revisión crítica tras la iteración 5

- **Vulnerabilidades.** Dependencias con fallas conocidas, acceso sin límite de intentos y dos rutas de IA sin límite de gasto. Corregidas en 6, 8 y 9. Quedan SEC-002 a SEC-005 en BLOCKERS.md.
- **Lógica duplicada.** Tres clientes de OpenAI casi iguales se unieron en `src/lib/openai.ts`.
- **Botones muertos y componentes sueltos.** Ningún componente sin uso ni enlace vacío.
- **Datos simulados fuera de la demo.** El canal simulado se rechaza en producción.
- **Falta para el piloto.** Todo se probó con datos sintéticos. Nada se ha validado con un número real de WhatsApp, un Android físico, Turso o la API de OpenAI.

## Iteraciones 11 en adelante

| Iteración | Tarea | Resultado medible |
|---|---|---|
| 11 | ROI-002 | Costos por mes en centavos junto al margen asistido. El ROI sigue «no calculable» sin periodo de referencia. |
| 12 | AUT-002 | Horario y espera por tienda. Se comprobaron todas las combinaciones contra la ventana de 24 horas. |
| 13 | SEC-002 | vitest 5. `npm audit` queda sin críticas, incluido desarrollo. |
| 14 | LAND-001 | Página `/conoce` con calculadora. Usa la misma fórmula que Resultados y muestra pérdidas. No publica precios ni promedios. |
| 15 | DEMO-001 | La demo sugiere respuestas con el motor real, dentro del navegador. |

## Revisión crítica de la iteración 15

- **Regresiones.** Doce recorridos repetidos sobre la compilación final, 183 comprobaciones, sin errores en el servidor. Ninguna prueba retirada. Dos expectativas se ampliaron por campos nuevos.
- **Riesgo de despliegue.** El acceso ahora necesita la tabla `Attempt`. Producción la crea al compilar. Una vista previa de Vercel conectada a una base sin migrar no permitiría entrar.
- **Valor.** El recorrido de consulta a resultado está completo en local. Más funciones aportan menos que probarlo con un canal real, así que lo siguiente es BLK-001 y BLK-007.
