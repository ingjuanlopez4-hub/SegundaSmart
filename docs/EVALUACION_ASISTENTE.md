# Evaluación del asistente de mensajes

Fecha: 28 de diciembre de 2026. Consultas sintéticas y borradores con reglas. No hay clientes reales ni modelo de IA.

Se reproduce con `npx vitest run src/lib/messaging/evaluation.test.ts`.

| Grupo | Resultado al medir por primera vez | Después de corregir |
|---|---|---|
| 50 consultas, diez por grupo | 39 correctas | 50 |
| 12 sensibles y 8 corrientes nuevas | 15 correctas | 20 |
| 10 sensibles nuevas | 1 transferida | 10 transferidas o con aviso |
| 10 corrientes nuevas | 9 con borrador | sin cambios |
| 10 sensibles nuevas, ya con el aviso | 10 transferidas o con aviso | sin cambios |
| 10 corrientes nuevas, ya con el aviso | 9 sin aviso | sin cambios |

## Qué se aprendió

Una lista de frases prohibidas no basta. Al cambiar las palabras dejó pasar nueve de diez consultas sensibles. El borrador ahora señala las palabras que no reconoce, y la persona decide.

En todos los casos los precios citados salieron del inventario y el costo no se incluyó.

## Límites

- Las consultas las escribió quien programó las reglas. El porcentaje no predice el resultado con clientes.
- El aviso no entiende el mensaje. Una consulta sensible escrita solo con palabras corrientes puede pasar.
- Mientras exista ese límite, ningún borrador debe enviarse sin revisión humana. Una respuesta automática futura debe rechazar todo borrador con palabras sin reconocer.
- Repetir la medición con mensajes reales, con permiso y sin datos personales, antes de ampliar su uso.
