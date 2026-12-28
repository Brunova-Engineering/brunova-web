# Presence Radar — cierre verificado

Actualizado: 2026-12-28 09:52 UTC.

## Resultado

El lote `4b9b40d2-7247-4d22-b321-9f9f1b49fe43` terminó **COMPLETED** el 28 de diciembre de 2026 a las 09:43:50 UTC. El backend aceptó ocho comparaciones: temas y formatos de LinkedIn, Instagram, TikTok y Facebook. Cada comparación conserva diez originales actuales y diez anteriores, con tres autores en cada periodo. Son **160 muestras entre comparaciones**, no una afirmación de 160 publicaciones únicas.

**Ninguna comparación acredita una tendencia sostenida.** Los resultados quedan como referencias con evidencia y comparación completa, sin presentarlos como tendencias confirmadas ni demanda comercial demostrada.

| Red | Temas: coincidencias anteriores → actuales | Formatos: coincidencias anteriores → actuales |
| --- | --- | --- |
| LinkedIn | 3/10 → 2/10 | 3/10 → 2/10 |
| Instagram | 2/10 → 0/10 | 4/10 → 5/10 |
| TikTok | 0/10 → 1/10 | 1/10 → 2/10 |
| Facebook | 4/10 → 2/10 | 2/10 → 1/10 |

Ventanas UTC conservadas: anterior 29 de octubre–28 de noviembre; actual 28 de noviembre–28 de diciembre. Las conclusiones se limitan a los grupos observados; no son una estimación representativa de toda una red. Zoho no forma parte de las muestras activas.

La última comparación de temas de Facebook usa Contador Mx, Contadosis e Itzel Espronceda. Sus originales incluyen expedientes/documentos, registros y operaciones de cierre; el contenido observado, no propuestas de publicación, fundamenta la comparación.

## Qué quedó corregido

- Conexión privada del front local con Rumbo y Radar, preservando el único secreto local y sin desplegar el front.
- Revisión semanal de proyectos con identidad estable: 23 proyectos conservados, 19 Brunova y 4 personales. La revisión real terminó a las 06:11:51 UTC; próxima revisión 4 de enero de 2027 a la misma hora UTC.
- Lector nativo: activación de su ventana, recuperación de controles de LinkedIn, diagnóstico de autores y continuidad de muestras sin cambiar hipótesis ni grupo.
- Facebook: lectura de fotos a página completa y del enlace publicado «Ver publicación» en álbumes. Recuperación de errores históricos sólo después de un cambio concreto, con lectura nueva.
- Identidad estable de comparaciones al entregar resultados, evitando duplicados y preservando decisiones humanas.
- Interfaz: filtros por tipo de investigación, encabezado conservado, fuentes comparables desplegables y nombres largos sin encimarse en escritorio o móvil. Refresco periódico de Radar verificado; añadido refresco al restaurar una página desde el historial. El atasco de la pestaña antigua no se reprodujo tras recargar, por lo que no se atribuye a una causa no demostrada.

## Verificación real

- Corrida final HP `d1afb541-3ef0-4bc1-88e2-587f5de37588`: COMPLETED, ocho comparaciones aceptadas, cero huecos de cobertura.
- Auditoría independiente de cuotas, autores, dominios originales, ventanas consecutivas y ausencia de Zoho: ocho comparaciones, 160 muestras, cero errores. Recibo privado: `.qa-artifacts/presence-radar-final-comparison-audit-20261228.json`.
- Auditoría nativa de Facebook: 20/20 fechas primarias de formatos y 20/20 de temas, cero fechas sin acreditar y cero muestras modificadas. Distingue el timestamp del post de los comentarios. Recibo HP: `source-evidence/<lote>.jsonl.date-audit.FACEBOOK.json`.
- 196 pruebas de Radar pasaron antes del último ajuste del auditor; las dos pruebas de ese auditor pasaron en Mac y HP. Typecheck del front pasó.
- UI real en localhost: resultado nuevo de Facebook 4/10 → 2/10, veinte enlaces con autor y fecha; encabezado y estado «En espera». En móvil de 390 px se comprobó que los nombres largos no desborden.
- Navegación de regreso al front: preservó Radar y consultó dashboard/Radar con respuesta 200, sin recarga manual.
- HP final: broker PID 7296 sin reiniciar, cuatro sesiones ajenas iguales al inicio, cero sesión adicional de esta corrida y registro de su ventana eliminado. Píldora y ventana de investigación cerradas. Consolas ajenas y VS Code preservados.
- Código HP `403868a`, limpio; fuente `430985e`. Son SHA distintas por instalación con cherry-pick. Backend VPS `36a3cf1`. Front sigue en su feature local sin commit/merge/deploy de esta iteración.
- Control Mac cerrado, REPL reseteado y limpieza de captura `already_released`.

## Sobre el tiempo invertido

Este lote estuvo abierto desde las 02:59 hasta las 09:43 UTC: aproximadamente **6 h 44 min de tiempo transcurrido**. Eso mezcla ejecución autónoma del worker, esperas, pruebas y depuración; no son 6 h 44 min de implementación neta. No hay una medición fiable que permita distribuir cada minuto entre esas categorías.

Una parte relevante fue recuperación de fallos propios: foco nativo, lectura de fechas, repetición de diagnósticos históricos y entrega duplicada. Ese tiempo no produjo hallazgos útiles por sí mismo. Se corrigieron las causas y se conservaron las muestras existentes; no se justifican intentos iguales a ciegas.

La investigación y el registro de muestras los realizó el worker en la HP. Las intervenciones de este chat en la HP fueron instalación, admisión, pausa/reanudación, diagnóstico y auditoría de su ejecución. No se completaron tarjetas manualmente. No hubo publicaciones ni postulaciones como parte de Radar.

## Entrega

Abierto en http://localhost:3000/es/portal/presence. El front continúa exclusivamente en localhost. No se ha hecho merge a develop/main ni deploy web. La HP no mantiene una investigación Presence activa tras este cierre.
