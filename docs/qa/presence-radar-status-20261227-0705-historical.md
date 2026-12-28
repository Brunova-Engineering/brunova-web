# Presence — reporte de avance y cierre seguro

Actualizado: 2026-12-27 07:05 UTC.

**Conexión y entrega del worker corregidas y verificadas. La investigación no tiene cobertura completa ni acredita una tendencia positiva.**

## Disponible en localhost

- [Presence local](http://localhost:3000/es/portal/presence), con Rumbo conectado por la conexión privada existente.
- Radar muestra cinco comparaciones nuevas respaldadas por originales y por su muestra completa. Son resultados negativos: ninguna demuestra crecimiento sostenido en la cohorte revisada.
- Se conservan 138 de las 160 observaciones previstas, sin sustituir autores, periodos ni reglas para forzar positivos.
- Los filtros de redes sólo aparecen en las dos líneas de tendencias; Proyectos conserva Brunova/Personal y empresa.
- El encabezado «Creemos con intención» permanece en Rumbo y Radar. Los resultados y el progreso se refrescan desde el backend.
- El front permanece en localhost, en la feature de Investigación. No se hizo merge ni deploy web.

## Cobertura real

| Red | Línea | Actuales | Anteriores | Resultado |
| --- | --- | ---: | ---: | --- |
| Instagram | Temas | 10 | 10 | Comparación entregada; no acredita crecimiento |
| Instagram | Formatos | 10 | 10 | Comparación entregada; no acredita crecimiento |
| TikTok | Temas | 10 | 10 | Comparación entregada; no acredita crecimiento |
| TikTok | Formatos | 10 | 10 | Comparación entregada; no acredita crecimiento |
| Facebook | Formatos | 10 | 10 | Comparación entregada; no acredita crecimiento |
| Facebook | Temas | 8 | 10 | Faltan dos originales actuales verificables de Zoho |
| LinkedIn | Temas | 10 | 0 | Falta el periodo anterior con fechas verificables |
| LinkedIn | Formatos | 10 | 0 | Falta el periodo anterior con fechas verificables |

Una comparación negativa sirve para descartar la hipótesis revisada; no se presenta como tendencia emergente confirmada. Tampoco convierte la muestra en representativa de toda la red o del mercado mexicano.

## Bloqueos que siguen abiertos

**LinkedIn:** los originales anteriores observados de Notion/Airtable y Canva/Adobe muestran «1 mes». El lector, el control nativo y los metadatos revisados no entregaron una fecha absoluta suficiente para asignarlos a las ventanas congeladas. La comprobación puntual de Notion confirmó ese límite. No se deduce la fecha del identificador ni se cambia la ventana.

**Facebook / Zoho:** faltan los originales actuales del 23 y 24 de diciembre: https://www.facebook.com/reel/1197372222869564 y https://www.facebook.com/reel/1673426257598345. La cronología muestra fecha, pero los Reels inspeccionados sólo expusieron fechas de comentarios y no se verificó el enlace primario con la fecha completa. Una fecha de comentario no se acepta como publicación.

Por tanto, **no quedó resuelta la exigencia de validar tendencias en las cuatro redes**. Las 22 observaciones faltantes siguen pendientes de evidencia verificable; volver a recorrer los mismos originales sin una fuente de fecha adicional no aporta comparables.

## Correcciones y evidencia

- El worker usa el Chrome nativo Brunova, Profile 7, cuenta brunova@brunova.mx; no la copia anterior.
- Lectores de LinkedIn/Facebook corregidos para tarjetas, paneles de desplazamiento, enlaces originales y fechas primarias. TikTok ya obtiene la fecha del item público exacto, vinculada a ID y creador; no acepta ni necesita aceptar el aviso de términos observado.
- Cada apertura fallida cierra su pestaña propia. Se conserva el marcador de sesión para recuperar cierres inciertos y no cerrar trabajo ajeno.
- Se retienen las comparaciones auditadas entre pasadas. Dos pasadas consecutivas sin nuevos comparables detienen la repetición.
- El último fallo fue de entrega: `fetch failed`. Se añadió una entrega persistida, tres intentos acotados del mismo resultado y recuperación con admisión nueva, sin repetir la investigación.
- Recuperación real HP→backend→localhost: run `29835dbc-979f-4213-916b-c9181f1e0a4b`, recibo `PARTIAL`, cinco resultados, 06:55:56 UTC. Los cinco aparecen en la interfaz real. El estado parcial no se presenta como investigación completa.
- Pruebas: 114/114 Radar en Mac; cuatro nuevas pruebas de entrega en HP; 14/14 de interfaz; TypeScript sin errores. Cinco lecturas HTTP reales de dashboard, Radar, horario y Rumbo devolvieron 200. Las pruebas locales no sustituyen la evidencia de las redes que falta.

Código backend local: `1edc267`, rama `codex/radar-hp-recovery`. Instalado HP: `b379116`, rama limpia al instalar. El cambio de entrega no necesitó reiniciar servicios compartidos.

## Estado para apagar

La investigación y la recuperación terminaron; no queda una corrida Presence activa de esta iteración. Se cerraron sus ventanas, consola y conexión remota. Última comprobación: sin lock ni ledger de ventana propios, broker7296 listo, receptor9384 preservado, cuatro sesiones preexistentes conservadas (handoffs/borradores de otros trabajos, no declaradas huérfanas). La captura de Mac respondió `already_released`.

Las muestras, el registro de fuentes, las cinco comparaciones y el recibo quedan guardados. Localhost y su conexión privada son procesos de desarrollo: al apagar se detienen y se pueden levantar con `scripts/dev-presence-local.sh`; no se añadió un servicio de inicio.

## Por qué se alargó

El tiempo se consumió en recuperar la conexión privada, corregir diferencias reales del navegador y sus lectores, conservar el avance entre pasadas, comprobar cierres y reparar la entrega final. En HP se instaló y validó esa infraestructura y se ejecutó el worker; las comprobaciones puntuales del lector fueron verificaciones de implementación. Los reintentos repetidos de fuentes sin una fecha válida alargaron la tarea sin producir evidencia nueva: ese exceso queda reconocido y ahora tiene un límite explícito. El tiempo invertido no permite afirmar que las tres comparaciones pendientes estén resueltas.

Recibo HTTP local: `.qa-artifacts/presence-radar-delivery-e2e.json` (privado). Historial técnico: `docs/qa/presence-radar-recovery-live.md`.
