# Presence — Radar publicado y Composición local

## Release autorizado

Rumbo/Radar pasó de codex/presence-investigacion a develop (c74001b), luego a main por PR133 (4a28e356185ace20e0e1db405cfa34b246a41646). GitHub Actions validate/deploy SUCCESS; contenedor web saludable con esa revisión. Portal PR51 (739b78b) habilita Radar con identidad, permisos, origen y CSRF humanos; límite de evidencia de 1 MiB exclusivo de esta lectura. Sus ocho pruebas pasaron. Las versiones actuales de Brunia y Chamba se conservaron.

Verificación real: Chrome Brunova, sesión Workspace renovada, Rumbo carga y Radar muestra 23 proyectos, revisión semanal y comparación LinkedIn 3/10 → 2/10, con las veinte fuentes disponibles en el detalle. No se convirtió una comparación negativa en tendencia. El modelo editorial anterior gpt-5-mini estaba retirado: configuración de producción actualizada a gpt-5.4-mini sin tocar credenciales; catálogo del proveedor confirmó su disponibilidad. No se usó HP ni se lanzó investigación.

## Feature Composición

feature/composicion nació desde develop después del despliegue. Sólo localhost. El endpoint de Composición devuelve 404 en producción. .env.local sigue ignorado y modo600; nunca se imprimió ni alteró.

Implementado: guion semivisual, momento aha, Rumbo congelado por canal, selección opcional y automática de fuentes pertinentes de Radar, referencias restringidas a aliases del inventario, aprobación explícita de propuestas, confirmación personal obligatoria y dos espacios opcionales de captura. Los gráficos de Producción no se piden como tarea humana. Solicitudes agrupadas por ubicación; instrucciones de equipo, encuadre, duración y alternativa. Archivos locales privados de máximo32MiB, validación de firma, control de versiones, repetición de comandos, conservación de ediciones pendientes y descarte recuperable. Radar conserva vínculos reutilizables con varias historias.

Paquete local para Producción con guion, dirección, fuentes, confirmaciones, materiales y enlaces privados. No ejecuta modelo de voz, renderizado, colas ni publicación. La autorización del paquete se limita a guion/materiales. Las fases posteriores mantienen su funcionamiento anterior.

## Evidencia

- Suite completa: 468 PASS, 14 SKIP, cero fallos (90 archivos;87 pasan/3 omitidos).
- Tras el último ajuste:16 pruebas específicas de Composición PASS. Typecheck y lint pasan. Build aislado de Next pasa, sin reemplazar el servidor dev.
- Postman local:2 solicitudes/2 assertions PASS (lectura real del inventario y rechazo de origen ajeno). Requests guardadas en postman/collections/presence-composition-local; cuerpos y cabeceras no se subieron.
- Generación real mediante el proveedor con proyecto Bills Processing V2; cinco escenas y tres solicitudes, conservada como PROPOSAL. Los intentos incompletos fueron rechazados y no crearon historias. Las primeras propuestas de QA quedaron en Descartadas, sin borrar datos.
- E2E navegador real, sólo fixture «QA · Ensayo del flujo local»: aceptar → confirmar contexto ficticio → subir PNG sintético → bloquear avance hasta aprobar guion y texto de voz → READY → descargar manifiesto → ver paquete en Producción → descartar/recuperar → descartar. Archivo descargado inspeccionado:1material, voiceGenerated=false, publicationAuthorized=false. Fixture y materiales preservados como descartados.
- Prueba de390×844 en Chrome: documentWidth390; cero elementos de Composición más anchos que el viewport. Tarjetas, narración y controles legibles. Override de tamaño retirado; escritorio restaurado.
- Navegación Radar → Composición vuelve arriba y abre la propuesta real aún sin aceptar. localhost permanece funcionando con su conexión privada.

No se marcó la experiencia real de Jorge como confirmada ni se aceptó su propuesta real en la prueba. La voz instalada en la Mac no fue invocada: aquí se prepara el guion aprobado para esa fase posterior. No hubo comunicación entre chats después de la restricción explícita de Jorge.

Última guarda: la selección de fuentes de Composición aplica primero las decisiones locales de Radar; un hallazgo descartado o agotado no reaparece como candidato. La prueba específica confirma SOURCE_UNAVAILABLE antes de invocar el modelo. CUA se reseteó al terminar; cleanup devolvió preserved_connected_or_unknown para el auxiliar56781 y se preservó sin forzar su terminación ni contactar otros chats. No se afirma liberación global de captura.
