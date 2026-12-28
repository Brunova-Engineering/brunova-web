# Composición — contrato local

Sólo desarrollo con PRESENCE_LOCAL_PREVIEW=1 y host loopback. Lectura y propuestas: GET /api/presence-composition. POST exige mismo Origin y CSRF local. Ninguna escritura usa producción ni dispara workers.

- GET: composiciones locales, inventario Radar real, configuración por red y disponibilidad del modelo. Datos privados y respuestas no-store.
- POST generate: canal, proyecto y tema/formato opcionales, idea propia opcional. El servidor resuelve IDs y lee Rumbo; el cliente no puede aportar supuestos hechos. Guarda una propuesta pendiente de aceptación, nunca sobreescribe una historia.
- POST accept: acepta explícitamente una propuesta. Versionado optimista, commandId idempotente. Conserva fuentes, dirección y procedencia.
- POST save: edición humana del guion. Cambiar escenas invalida aprobación de voz y paquete previo.
- POST request: confirmar experiencia o aportar material por solicitud. Un impedimento queda visible y bloquea el paquete; no simula recepción.
- POST upload: archivo local por solicitud, máximo 32 MiB, tipo permitido y firma verificada. Nombre generado, fuera del árbol público, respuesta privada autenticada.
- POST ready: revisión explícita del guion, narración aprobada si usa modelo de voz y solicitudes completas. Crea un paquete local versionado para Producción; no genera voz, video ni publica.
- GET ?bundle=: descarga paquete; GET ?asset=: entrega archivo sólo desde su composición, con no-store/nosniff y descarga segura.

Tres pilares: Rumbo preseleccionado y fuentes opcionales sin forzar tendencias; historia/aha/pendientes primero; instrucciones concretas por toma y agrupación por ubicación. Confirmación personal obligatoria, incluso si la idea parece autobiográfica.

## Comportamiento implementado

Rumbo, proyecto y fuentes se resuelven en servidor. Brío revisa por defecto temas/formatos de la misma red y puede omitirlos. Los identificadores del modelo son aliases restringidos por esquema; el servidor conserva los IDs originales. El guion lleva una confirmación personal obligatoria agregada por el sistema. Las capturas son dos espacios opcionales con dueño humano o Producción; los gráficos de Producción no bloquean como tarea humana.

Cada propuesta requiere «Trabajar esta historia». Las tomas especifican equipo, encuadre, lugar, duración y alternativa. La vista agrupa por lugar y conserva entradas sin enviar por canal/solicitud. Las ediciones conservan archivos y requieren revisar otra vez las solicitudes y el audio. Los borradores anteriores siguen disponibles. Brío recibe el canal y la historia visibles.

Una historia aceptada añade vínculos locales a sus fuentes de Radar, sin agotarlas ni modificar decisiones de producción. El paquete listo aparece en Producción y permite descargar guion, fuentes, confirmaciones, metadatos y enlaces privados a archivos. Es un manifiesto local; no ejecuta el modelo de voz, renderizado ni publicación. Las historias descartadas son recuperables.

## Tabla de las fases reestructuradas

| Fase        | Qué sucede                                                                                                                                                                                                    | Dónde y con qué                                                                                                                               |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Rumbo       | Define público, oferta, objetivos y prioridades por canal; guarda referencias de inspiración y decisiones.                                                                                                    | Portal Brunova, memoria compartida y backend.                                                                                                 |
| Radar       | Identifica proyectos y avances semanales, temas y formatos por red; conserva muestras, fechas, comparación e historial reutilizable.                                                                          | Coordinación/inventario VPS; worker HP y perfil Brunova; fuentes autorizadas y navegador.                                                     |
| Composición | Convierte el proyecto/idea en historia, guion visual y momento aha, adoptando Rumbo y conexiones pertinentes de Radar. Solicita el contexto y material humano que falta y prepara un paquete para Producción. | Feature local en el portal; propuestas mediante Brío, archivos privados en esta Mac y especificación de narración para la fase de Producción. |

Las fases posteriores conservan su comportamiento actual y no fueron rediseñadas ni activadas por esta iteración.
