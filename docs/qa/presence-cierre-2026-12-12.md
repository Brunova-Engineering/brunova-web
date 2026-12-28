# Presence Radar — reporte de avance y cierre

Corte: 12 de diciembre de 2026, 23:49, hora de Ciudad de México.

## Estado real

La tarea está **incompleta**. No hay una comparación terminada de tendencias por red que pueda presentarse como resultado validado.

Se canceló la corrida `0af29cf3-7a77-433e-970b-2649fd80f049` por la instrucción de Jorge de cerrar antes de apagar. A las 23:49 el backend confirmó que no había ninguna corrida activa de Presence. La solicitud `558209dd-6ab5-4cc9-b740-04fe3c184301` quedó `CANCELLED`; no debe reintentarse automáticamente.

La comprobación final en la HP confirmó `ready=true`, el mismo broker PID 13348, las mismas tres sesiones ajenas y ausencia del registro de sesión propio de esta investigación. La píldora de Presence desapareció. Se desconectó mi sesión de Escritorio Remoto. No se iniciaron nuevas tareas después de la petición de cierre.

En esa última investigación no llegó a congelarse ningún marco de muestreo: `frames: []`. Los últimos errores fueron `NATIVE_WINDOW_NOT_OWNED` al desplazar una fuente y `VISIBLE_UNAMBIGUOUS_SEARCH_FILTER_REQUIRED` al seleccionar filtros. Estos fallos de la ejecución real siguen pendientes de resolver.

El archivo anterior `c98c750e-ae8a-4c57-8bc0-3a1c34bec613` se conservó. Llegó a guardar un original actual de LinkedIn clasificado en dos hipótesis. Eso **no son dos publicaciones independientes**, no tiene comparación anterior completa y no prueba una tendencia. Los proyectos y referencias que ya existían tampoco se cuentan como resultados nuevos de esta intervención.

## Lo implementado y comprobado

| Trabajo | Evidencia y límite |
|---|---|
| Conexión al Chrome original de Brunova | Configuración Profile 7, `attachExisting=true`, raíz nativa y cuenta esperada comprobadas. El host verifica la ruta efectiva antes de entregar el contexto. El permiso de Chrome fue confirmado por Jorge. Lectura real de LIN3S exitosa. |
| Sustitución del lector por accesibilidad de Windows | Nuevo lector mediante el host existente, con operaciones acotadas de lectura, orden, desplazamiento y obtención del enlace de la propia red. No recibe JavaScript arbitrario del modelo. |
| Enlaces y fechas trazables | El enlace se lee del documento o del valor que proporciona «Copiar enlace»; no se construye a partir de un identificador. El portapapeles del sistema no se lee ni sobrescribe. Las fechas absolutas sólo se aceptan desde metadatos vinculados al original; no se deducen de IDs. |
| Cierre de las pestañas propias | El supervisor conserva una sesión y un ancla para cerrar también las pestañas de una operación en curso si termina el proceso del modelo. Se verificó en la HP con salida del lector simulada. |
| Prueba real completa del lector | La prueba `1b53695c-d0c6-4928-96a8-089a5ce07805` verificó orden «Recientes», publicación correcta, procedencia, retorno al listado, imagen PNG real y cierre supervisado. El host volvió a las mismas tres sesiones ajenas. Esto valida el mecanismo probado, no toda la investigación autónoma. |
| Instalación en el receptor de Presence | Código HP `73f41dd`. Se añadió el modo BROKER sólo a `mx.brunova.presence.signal`, conservando respaldo y permisos del manifiesto. Receptor renovado: PID 15864, supervisor 13380. No se reinició el broker ni Chrome. |
| Contexto y reglas del investigador | La nueva solicitud llevó las quince definiciones por canal de Rumbo, distinguiendo valores iniciales y decisiones guardadas. Guardadas: Instagram 3, Facebook 15, LinkedIn 0 y TikTok 0. Se separó el conjunto pertinente para servicios del conjunto para estudiar presentación entre sectores. |
| Aplazamiento de admisión | Se corrigió el flujo futuro para que «Ahora no» no fabrique una orden de cancelación del portal. Una cancelación explícita sigue siendo final. El intento histórico cancelado no se reabrió por detrás. |

Pasaron pruebas focales del lector y sus controles, fixtures de navegador para asociación de enlaces/fechas y cuatro pruebas del supervisor con CLI de fixture. También hubo fallos reales en la HP, documentados arriba. Los resultados de las pruebas aisladas no sustituyen una corrida autónoma exitosa.

El front sigue exclusivamente en localhost. No hubo merge a develop/main ni despliegue de la interfaz. El backend HTTP de la VPS no requirió cambios nuevos durante este último tramo; los cambios nuevos fueron del runtime/worker de la HP.

## En qué se invirtió el tiempo

El trabajo se desvió de «implementar el investigador y validar su ejecución» hacia depurar y operar repetidamente su infraestructura de navegador:

1. Rastrear pérdidas de contexto del original, selección de menús tapados, orden cronológico y fechas insuficientes.
2. Corregir y volver a probar el lector nativo de Windows. Las pruebas aisladas pasaban, mientras la corrida real seguía bloqueándose.
3. Diagnosticar procesos detenidos, tiempos de espera de pausa y limpieza, y renovar únicamente el receptor de Presence con identidad comprobada.
4. Implementar la alternativa mediante el host compartido, obtener el permiso de Chrome y verificar perfil, enlaces, imágenes y cierre de sesiones.
5. Preparar una nueva investigación con el contexto de Rumbo y observar su fallo real de filtros antes del cierre.

La intervención manual en la HP consistió en actualizar código, revisar configuración y registros, controlar procesos propios y ejecutar pruebas concretas. No se consiguió completar manualmente un muestreo de las cuatro redes; tampoco quedó el worker haciéndolo de manera autónoma.

**Esto explica dónde se fue el tiempo; el resultado no justifica considerar terminada la tarea.** Hubo demasiado ciclo de parche, prueba manual y relanzamiento con poco avance en el objetivo final. Debí aislar antes un recorrido mínimo reproducible, cerrar el contrato del lector y exigir un guardado real sostenido antes de lanzar ventanas largas. Seguí operando la HP como depurador más de lo que correspondía al encargo.

No tengo una medición fiable de horas activas acumuladas por bloque para asignar cifras exactas. No invento ese desglose. Los registros de corridas, pruebas y cambios sí quedan guardados.

## Pendiente para retomar

1. Reproducir y corregir la ambigüedad de filtros y la pérdida de propiedad que aparecieron en la última corrida real. Resolverlas en un caso acotado, sin volver a encadenar pruebas manuales abiertas.
2. Verificar que el worker configure una muestra, guarde originales válidos de forma consecutiva y continúe sin intervención de escritorio.
3. Completar la comparación entre periodos y creadores por red y línea de investigación. Un resultado sin crecimiento debe describirse como tal, sin convertirlo en una tendencia.
4. Verificar el cierre real de la corrida y la lectura de sus resultados en el front local. Sólo entonces puede darse por terminado el trabajo.

Los cambios de backend/worker están guardados en la rama `codex/presence-radar-backend`, último commit `73f41dd`. El front permanece en `codex/presence-investigacion`. La feature no se considera cerrada.

Los recibos técnicos privados y el punto de reanudación están en `~/.codex/migrations/presence-radar-20261210/STATE.json`; no contienen una declaración de investigación completada.
