# Presence Radar — recuperación en curso

Actualizado: 2026-12-28 00:03 UTC. **No terminado: faltan comparaciones nuevas completas en las cuatro redes.**

## Entorno y conexión

Frontend exclusivamente en http://localhost:3000/es/portal/presence. La comprobación local de Rumbo y Radar devolvió acceso correcto al backend mediante conexión privada. Los cambios de vista previa siguen aislados; no se desplegó web ni se hizo merge de la feature. `.env.local` continúa ignorado, sin seguimiento y con permisos 600; no se imprimió ni modificó su contenido.

HP usa el perfil original Brunova / Profile 7. Permanecen broker7296, receptor9384 y Chrome. Los cuatro handoffs ajenos se conservaron. No se reiniciaron servicios compartidos.

## Calidad y muestras preservadas

Se canceló el antiguo lote88a89266-bac9-4164-b3be-39605a22ad60 y se preservaron sus138 observaciones como auditoría. Sus cinco comparaciones sin usos/adaptaciones fueron archivadas reversiblemente mediante la API normal, con revisión esperada y lectura posterior ARCHIVED. Motivo: enfoque de fuentes rechazado por Jorge; no se descartaron por resultados negativos. Zoho ya no forma parte del catálogo activo específico. Los19 proyectos Brunova y4 personales permanecen intactos.

Lote actual: b1f9bbd3-721e-480b-89b4-3b4fc45d66cd.

- LINKEDIN:CHANNEL_TREND conserva3 muestras actuales y3 anteriores, **todas de Platzi**. Cohorte congelada Chris Do/Platzi/Rosario Rodriguez. Regla: contraste explícito entre dos opciones/conductas/resultados en las primeras dos frases. Procedencia registrada: listado cronológico de publicaciones propias de Platzi. Resultados actuales2/3 frente a anteriores3/3; no bastan para tendencia ni difusión entre autores. No se reescribió el denominador.
- LINKEDIN:SERVICE_TREND conserva0/0; cohorte FRANCISCO REQUENA ALCARAZ/Josep Val Muñoz Sabaté/Oralia Rodriguez. Su adecuación editorial no queda demostrada por una prueba técnica.
- Instagram/TikTok/Facebook: sin comparaciones nuevas completas. No rellenar con referencias aisladas ni afirmar tendencia sin dos periodos comparables y adopción entre creadores.

## Lector LinkedIn: E2E real aprobado

HP cargó hasta34cc143 y pasó168 pruebas Windows. El recorrido real seleccionó Oralia Rodriguez por nombre y titular, verificó el filtro nativo fromMember y sortBy=date_posted, retiró sólo el keyword del nombre para conservar el denominador por autor y abrió el original obtenido del menú real.

Original observado: https://www.linkedin.com/posts/oralia-rodriguez-solutions_solutionsbyoralia-metodoorden-liderazgofemenino-ugcPost-7542515092144189441-eSWo/

Fecha primaria publicada:2026-12-26T09:02:24.376Z. Recibo verified-native-author-original, chronologicalDiscovery:true, samplesRecorded:0, READER_PROBE_EXIT=0. Cleanup4→4 sesiones, broker7296 intacto. Evidencia HP TEMP/presence-author-proof.jsonl. Demuestra lector/procedencia; **no demuestra calidad editorial ni tendencia**.

La activación restringida de controles nativos cubre filtros, orden, menú del post y Copiar enlace. Rechaza controles cubiertos, deshabilitados, cambiados o ajenos. No incorpora publicar, eliminar, compartir ni forzar clics. El intento previo de foco Win32 se retiró.

## Corrida viva y diagnóstico

Corrida d552b97c-fac9-4786-994d-1a118303a8bc, inicio23:38:56.820Z. Admisión real Comenzar y píldora Trabajando comprobadas. RUNNING central por sí solo no se considera prueba de ejecución. La pestaña RDP debe traerse realmente al frente: su screenshot no prueba que reciba teclado nativo.

Sin nuevas muestras al diagnóstico23:55UTC. PAUSE fue confirmado por API y píldora antes de leer metadatos. El log actual tenía66,715bytes y1,256 eventos MCP; cero reconexiones en su cola acotada. Supervisor24004/modelo7016/lector22244 permanecían vivos. No se leyó ni publicó razonamiento del modelo.

Se encontró un defecto del observador: copiaba al mismo archivo vigilado los eventos sin cambiar su prefijo, permitiendo autoeco. Regresión de archivo compartido reproduce el defecto y pasa tras prefijar RADAR_TOOL_EVENT. Commit fuente aa16782, HP0948c8c. Prueba real Windows1/1PASS. Se detuvo exclusivamente observer24372 tras verificar PID/padre/comando/lote y se arrancó observer12376. READY y PROGRESS_ACK comprobados; su log separado es radar-observer-recovery.log. Su helper temporal fue retirado. Este arreglo no se presenta como prueba de causa única del atasco ni como muestreo terminado.

RESUME solicitado versión2 a00:02:31.729Z; falta comprobar nuevas muestras y entrega. Se conserva la misma corrida y todo el denominador.

## Recuperación de tiempo límite

El backend permite recuperar TIMED_OUT con las mismas guardas de cancelación, ámbito, antigüedad y Rumbo. Cancelación explícita sigue bloqueada. VPS commitc6bdb4a,16 pruebas Node24 aprobadas y HTTP202 real. Sólo backend Presence se recreó; web/HP compartidos intactos.

El primer intento recuperó correctamente un sidecar vacío pendiente de la corrida vencida, sin lanzar modelo; dos posteriores fallaron en admisión. Esos fallos están atribuidos, no se presentan como actividad investigadora. Corrida actual es la primera admisión Working verificada tras el E2E del lector.

Pendiente técnico observado: el reloj del supervisor empieza después de admisión mientras el backend cuenta desde started_at. Debe reservar entrega y limpieza antes de vencer el backend; aún no se cambió. Límite de la corrida actual:2026-12-28T01:38:56.820Z.

## Pendientes para cerrar

1. Confirmar progreso después de reemplazar el observador; si no cambia, diagnosticar la operación concreta y resolverla sin repetir búsquedas a ciegas.
2. Completar las ocho comparaciones con fuentes útiles, resultados positivos y negativos, dos ventanas y adopción entre autores; revisar calidad por red.
3. Confirmar entrega y lectura real en localhost. No declarar listo por tests, lector técnico o proceso vivo.
4. Cerrar exclusivamente ventanas/controles propios y comprobar limpieza. La captura Mac se difiere mientras Panky Headquarters tenga actividad nativa; CUA propio fue reseteado tras cada turno.

## Revisión semanal de proyectos: discrepancia independiente

Programación7d habilitada; última revisión completa2026-12-12T19:05:13.573Z. Último intento2026-12-26T19:56:09.958Z, próxima fecha declarada2027-01-02T19:56:09.958Z. El lotea2f749fe-e1a6-4d34-8061-1912dffeb000 estáFAILED aunque el calendario informaQUEUED, sin solicitud pendiente. Los23 proyectos conservados no prueban revisión reciente. No se cambió frecuencia ni se lanzó PROJECTS mientras TRENDS está activo.

[Historial anterior de comprobaciones](presence-radar-recovery-live.md).

## Comprobación00:08UTC

La última fuente pública capturada por el worker fue un original Instagram de sr.brander a00:06:31.100Z, perfilBrunova, documentCount1, texto2013caracteres y3etiquetas de fecha. El ledger tenía14,296,154bytes. Se consultaron únicamente URL/fecha/metadatos de fuente, nunca razonamiento. Esto descarta inmovilidad completa y confirma avance a otra red, aunque todavía no hay muestras nuevas aceptadas. Reanudada misma corrida con control versión4; se deja tramo continuo para investigar.

## Cambios posteriores, 00:18UTC

- Worker aceptó los dos marcos de Instagram. SERVICE_TREND ya tiene3 actuales/0anteriores y1exclusión. Son muestras en curso, no una tendencia ni resultado completo. Últimos rechazos incluyen fecha de selección no reciente y fecha de publicación incompleta; no se relajaron esas guardas.
- Rumbo y Radar fueron revisados en la pestaña real localhost: encabezado Creemos con intención visible, estado En curso y datos nuevos tras la consulta. La primera carga aún mostraba fugazmente datos de la respuesta anterior, incluida una comparación archivada10/10. Se ocultaron tarjetas/conteos/progreso previo sólo durante carga de vista; el refresco de fondo continúa sin parpadeos.15 pruebas de interfaz y typecheck pasaron. Sólo cambios locales; sin deploy/merge.
- Commit backend/worker a4f7403 publicado: presupuesto Radar anclado al started_at del servidor, reserva90s para entrega y cleanup, sin nueva ventana de dos horas después de admisión. También crea el directorio de evidencia antes de guardar un resultado vacío y aísla el fixture de supervisor de la carpeta real.7 pruebas reloj/supervisor y8 de observador/entrega/reloj pasaron en Mac. **Todavía no instalado ni verificado en HP**, para no interrumpir la corrida viva; instalar al siguiente cierre recuperable.
- La pausa de diagnóstico puede consumir el plazo de una petición al broker que ya estuviera en vuelo; tras reanudar aparecieron BROWSER_COMMAND_UNCERTAIN y NATIVE_PAGE_REQUIRED. No atribuirlos sin más a una caída del host. El worker recuperó lectura y llegó a crear los marcos Instagram; se deja ahora sin nuevas pausas diagnósticas.

## Observación automática real, 00:34UTC

Backend VPS0a80ddf desplegado tras18 pruebas en imagen Node24 aislada, sin red externa ni BD producto. Sólo backend Presence se recreó; el run y sus flags permanecieron en la misma BD. Nuevo campo opcional activity sólo contiene platform y lastSourceReadAt, separado del denominador; rechaza futuro, regresión temporal y campos no permitidos. Lectura de cola acotada256KiB por eventos del ledger, sin polling de navegador ni nueva autoridad.

HP5220c10 incluye a4f7403/d2cfc85/991a831.6/6 pruebas Windows aprobadas. Se reemplazó exclusivamente observer12376 por20352, preservando supervisor24004 y modelo7016. Nueva actividad llegó por API: FACEBOOK,2026-12-28T00:34:03.859Z. Demuestra el recorrido de observación HP→backend real, no avance de muestras ni tendencia. Control de la misma corrida reanudado versión6. El nuevo reloj sólo rige futuros supervisores; el actual ya había cargado su reloj antes del cambio.

La muestra Instagram sigue10actuales/2anteriores formatos y10actuales/1anterior temas. LinkedIn3/3 formatos y0/0 temas. Todavía no hay comparaciones nuevas completas. El modelo ha pasado a Facebook; no se lo presenta como atasco sólo porque no cambie el denominador.

Cleanup Mac propio después de reset y cesión segura HQ: `capture_cleanup: already_released` a00:34UTC. No queda captura requerida por este chat; HQ puede volver a iniciar la suya cuando la necesite. No se forzó terminación de servicios compartidos.

## Recorrido de autor preparado, 00:42UTC

Se implementó open_author_feed para ejecutar como una sola herramienta el recorrido LinkedIn ya observado: filtros nativos, nombre/titular para homónimos, fromMember publicado, orden date_posted y retirada del keyword condicionado al nombre. No inventa IDs ni reintenta clics inciertos; cada bloqueo conserva controles y una fase concreta. Las muestras y su clasificación siguen separadas. Se añadió radar-author-feed-smoke.js para comprobar la herramienta exacta y un original sin registrar muestras, con cleanup de pool único.16 pruebas de herramienta/validación pasaron, además de39 del lector/broker antes del último ajuste de códigos. **Preparado en código; pendiente de prueba real HP e instalación al terminar la corrida actual. No afirmar que el modelo vivo ya usa esa herramienta.**

La observación automática confirma lecturas recientes de Facebook, Instagram, LinkedIn y TikTok sin nuevas entradas de UI. Eso no equivale a cobertura comparable: los conteos siguen incompletos. Últimos errores observados search_filter/OWNED_SOCIAL_SEARCH_REQUIRED requieren respetar el contexto real de búsqueda; no se ampliaron permisos de controles a perfiles o formularios arbitrarios.


## Correcciones comprobadas en HP, 00:59UTC

La corrida d552b97c se pausó (versión7) tras más de23min sin nuevas muestras. El error real de scroll era SOURCE_SCROLL_CONTAINER_UNAVAILABLE, no un bloqueo de cuenta. Commits5cc9aca/074afef instalados en HP; 180/180 pruebas Windows PASS. La herramienta compuesta open_author_feed pasó E2E: Oralia Rodriguez/titular observado, filtro nativo fromMember, orden date_posted, sin keyword condicionado, original7542515092144189441 con fecha primaria2026-12-26T09:02:24.376Z. AUTHOR_FEED_PROBE_EXIT0, cero muestras del diagnóstico, cleanup5→5 y broker7296 intacto.

La fuente pública TikTok799961551960165638, correlacionada temporalmente con el último error de scroll, reprodujo la frontera real: targetNONE, movedfalse, boundaryReachedtrue y NO_SCROLLABLE_SOURCE. SCROLL_BOUNDARY_PROBE_EXIT0, cero muestras nuevas, cleanup5→5. Ya no trata una página fija como error/reintento de desplazamiento. Ambigüedad y contexto de búsqueda mantienen guardas; no se relajó selección ni validación de fechas.

El supervisor anterior había avanzado a un cuarto pase sin muestras nuevas. Se terminó exclusivamente el árbol del modelo31208, previa comprobación de nombre y parent24004/receiver9384. Supervisor cerró mediante su entrega normal: PARTIAL/count0, señalFAILED, sin pérdida de muestras. Verificados window.lock ausente, supervisor24004 ausente y píldora cerrada. No se reiniciaron Chrome, broker, receiver ni servicios ajenos.

A00:59:19.680Z el backend aceptó HTTP202 la continuación del MISMO lote b1f9bbd3-721e-480b-89b4-3b4fc45d66cd. Nueva admisión aún pendiente de comprobar. Conservadas Instagram10/2 formatos,10/1 temas y LinkedIn3/3 formatos; no hay comparaciones completas nuevas ni resultado final listo. El nuevo supervisor sí cargará el reloj con reserva de90s y las herramientas corregidas. Front continúa sólo localhost.


## Continuación y calendario, 01:12UTC

Corrida1b9474c5-4dc0-4138-bb04-b4746b4e7066 iniciada00:59:23.848Z, admisión Comenzar pulsada y píldora Trabajando verificadas. Mismo lote/cohortes/muestras preservadas. Actividad real TikTok/Facebook; aún sin muestras nuevas. Nuevo error open_author_feed/ONE_PUBLISHED_AUTHOR_CONTROL_REQUIRED: no atribuir fase exacta sin evidencia. Preparado708b7e5 con espera acotada de controles iniciales/ordenación (sin repetir clics);17 pruebas locales PASS. **No instalado ni probado todavía en HP; no afirmar que el worker vivo lo usa.**

Calendario semanal corregido sólo backend: commit1f15391, VPSadbb99b,23 pruebas Node24 PASS. lastResult ahora deriva FAILED/TIMED_OUT/CANCELLED de la corrida vinculada si aún figuraba QUEUED y no existe recibo real; no inventa éxito, cambia frecuencia ni genera reintentos. API real devolvió FAILED, pendingRequestIdnull, misma última revisión2026-12-12 y próxima2027-01-02. La revisión de proyectos pendiente sigue sin completarse.

RDP temporal cerrado, CUA propio reseteado. Cleanup preservó helper86108 por connected_or_unknown; no se forzó. HQ retomó su propia UI Mac para QBO, de modo que se difiere terminación compartida. Presence continúa autónomo; este chat sólo API mientras no coordine otra frontera.


## UI real y segundo bloqueo, 01:19UTC

En navegador real localhost, Rumbo mostró campos guardados/objetivo/oferta y encabezado Creemos con intención sin aviso offline. Cambio Rumbo→Radar capturado durante Cargando: sin tarjetas/conteos/avance de la respuesta anterior; al resolver mostró sólo el progreso guardado10/2. Proyectos mostró Brunova/Personal y empresas; Temas/Tendencias mostraron las cuatro redes. Ningún merge/deploy web. Tab local419238113 conservada. CUA reseteado y cleanupalready_released.

La corrida1b9474c5 volvió a open_author_feed con controlesvacíos dos veces (01:06:35.451Z y01:16:40.045Z). Se pausó versión1 a01:17:03.003Z, ACKPAUSED. Ledger público correlacionado al último error registra01:16:40.038Z /search/results/content/?keywords=Chris%20Do ydocumentCount1; sólo7ms antes del error. Confirma fallo antes de controles listos; no homónimos ni cuenta bloqueada.708b7e5 instaladoHP6ee0ec2,17/17 pruebasWindowsPASS. Prueba real ChrisDo en curso; no declararla todavía aprobada.


## Chris Do real, 01:21UTC

CHRIS_AUTHOR_PROBE_EXIT0. Identidad pública ChrisDo observada en opción nativa, fromMember publicado/date_posted, keywordConditionedfalse, original7539404854692306944 verificado con fecha primaria2026-12-17T19:03:12.985Z. Cero muestras de diagnóstico, cleanup5→5, broker7296 sin reinicio. Se verificó supervisor5276 (hijo9384) y único codex8956; se terminó sólo ese árbol para cargar el fix. API confirmó ningún run activo y píldora cerrada. Muestras siguen29; ninguna tendencia nueva validada. Continuación del mismo lote aceptadaHTTP202 a01:21:02.275Z, pendiente de admisión.


## Activación de fuentes y perfil TikTok, 01:38UTC

Corrida d80646f7 se pausó versión1 a01:30:18.774Z. Error LinkedInALL_FILTERS_CONTROL_NOT_VISIBLE tuvo captura pública vacía en /search/results/content/?keywords=Chris%20Do a01:29:02.590Z. No evidencia de muro de acceso: texto vacío. Se añadió activación de la pestaña propia antes de ensureOrder; el broker sólo lo hacía al seleccionar controles, demasiado tarde para una página sin controles. La causa de invisibilidad es hipótesis técnica, no diagnóstico de login/rate-limit. 1e1f1a0 instaladoHP;43/43 pruebasWindowsPASS. Prueba LinkedIn posterior VISIBLE_AUTHOR_PROBE_EXIT0, original7539404854692306944/fecha2026-12-17T19:03:12.985Z, cleanup5→5. Efecto en el worker real aún pendiente.

El rechazo search_filter ocurrió realmente en https://www.tiktok.com/@raizachacon.pymes: captura previa con nombre, Recientes/Popular/Más antiguos y error Algo salió mal. Se permitió sólo una opción reciente publicada en una ruta pública @handle, manteniendo denegadas Seguir/Aceptar/settings. Prueba real posterior NO PASÓ: ONE_PUBLISHED_PROFILE_SORT_REQUIRED, controles[]. Diagnóstico4debfa1 instaladoHP8a88fda; captura del mismo perfil devolvió navegación, aviso de actualización de términos y después No se encontró esta cuenta, sin publicaciones ni candidatos Recientes. Es un bloqueo concreto de ese perfil/lectura, no una prueba de inaccesibilidad de todo TikTok ni un motivo para aceptar términos. No se hizo clic en el aviso. Cero muestras diagnósticas, cleanup5→5, broker7296 intacto.

Para cargar el lector nuevo se terminó sólo el codex11988 del supervisor27792/receiver9384, propiedad comprobada desde lock/árbol. Verificados lockfalse, supervisorfalse y píldora cerrada; API sin run. Muestras29 preservadas. HTTP202 de continuación del MISMO lote01:37:49.414Z, pendiente de admisión. No se reiniciaron servicios compartidos, no nuevas fuentes inventadas.

Frontend local añadió aviso explícito de revisión semanal no completada/inventario conservado,16 pruebasUI ytypecheckPASS; falta comprobar ese texto nuevo en navegador real. Cambios siguen sin merge/deploy.
