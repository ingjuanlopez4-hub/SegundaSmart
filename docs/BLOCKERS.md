# Bloqueos externos

Ninguno impide el trabajo local. Cada uno requiere una acción del propietario.

| ID | Bloqueo | Qué falta | Qué está listo |
|---|---|---|---|
| BLK-001 | Validar WhatsApp con un número real | Aplicación de Meta, número de prueba, secretos del servidor y autorización para enviar | Webhook, envío, descarga y captura probados con eventos firmados y HTTP simulado |
| BLK-002 | Validar en Android físico | Un teléfono con acceso HTTPS a un entorno de prueba | Recorridos en Chromium emulado a 360 y 390 px |
| BLK-003 | Validar Turso y Blob | Base y almacenamiento de prueba, no de producción | Migraciones y consultas con libSQL local |
| BLK-004 | Validar el asistente con OpenAI | Clave con presupuesto acordado | Reglas locales y proveedor simulado |
| BLK-005 | Integrar pagos | Cuenta de Mercado Pago de prueba y aprobación comercial | Diseño en DECISIONES.md, punto 5 |
| BLK-006 | Calcular el ROI incremental | Periodo de referencia y costos acordados con el propietario | Fórmula probada en `lib/results.ts` |
| BLK-007 | Ejecutar los recordatorios | Definir `CRON_SECRET` y un programador que llame la cola cada 15 a 60 minutos. Autorizar envíos reales | Cola probada con varios procesos y canal simulado |

## Dependencias por actualizar

No son bloqueos externos. Requieren un cambio de versión mayor y una sesión propia.

| ID | Paquete | Alcance |
|---|---|---|
| SEC-002 | `vitest` 3 y `tinypool`, críticas | Solo desarrollo. No se publican. |
| SEC-003 | `zod` 3, agotamiento de memoria con colecciones muy grandes | Las rutas limitan el tamaño del cuerpo o exigen sesión. Falta revisar cada una. |
| SEC-004 | `@vercel/blob` 2, por su dependencia de `zod` | Producción. Probar con un almacenamiento de prueba. |
| SEC-005 | `postcss` incluido en Next 15 | Se usa al compilar con estilos propios. Se corrige con Next 16. |
