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
