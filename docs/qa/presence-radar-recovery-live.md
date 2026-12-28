# Presence: conexión local y recuperación del investigador

## Comprobaciones realizadas

- Interfaz en `http://localhost:3000/es/portal/presence`, rama `codex/presence-investigacion`. Sin merge ni deploy del front.
- Faltaban los dos puentes locales. Radar/estado del worker usan 19025 y memoria de Rumbo usa 16380. Ambos se restauraron con enlaces SSH limitados a loopback; la clave existente mantiene no-shell y sólo permite esos dos destinos privados.
- GET memoria de Rumbo y GET Radar responden 200. UI real de Chrome Brunova: desaparecieron los avisos de desconexión, se leen las definiciones y referencias. Radar muestra el estado En curso cuando el backend entrega la corrida activa.
- Seis pruebas existentes contra Redis real pasaron con prefijo único de prueba, incluyendo escritura/lectura entre clientes, concurrencia y aislamiento. El fixture limpia únicamente sus claves.
- Se añadió `scripts/dev-presence-local.sh`; comprobación de sintaxis y `--check` correctas. No instala servicios de inicio. El arranque conjunto completo todavía no se ha probado: se preservó la instancia que Jorge está usando.

## HP: diagnóstico y recuperación verificados

El listener de Presence arrancó desde 73f41dd; la corrección de originales se instaló después como 3497e10 en HP. Los últimos cierres semanales observados tenían `presence_activation_declined`: no prueban un fallo de investigación. El backend conserva el mensaje histórico «Mac worker», por lo que esa etiqueta no identifica la máquina que ejecutó el trabajo.

La solicitud nueva `fc355c84-8bb5-4db6-96c5-2386906f8740`, run `39aadf85-f66e-4b28-bbe6-94dab235d9d6`, sí fue aceptada, pero terminó antes de iniciar el modelo con `presence_radar_session_unavailable BROWSER_ADMISSION_PENDING`.

Se verificaron en HP: `attachExisting=true`, raíz original Chrome User Data, `Profile 7`, cuenta Brunova esperada y endpoint nativo existente. El permiso de depuración ya estaba habilitado; una nueva conexión del host esperaba un aviso nativo de Chrome detrás de otra ventana. Tras renovar la conexión autorizada, una prueba acotada devolvió:

- broker ready, PID 7296, cuatro sesiones preexistentes;
- OWN_WINDOW_READY en Brunova;
- lectura de metadata de about:blank;
- OWN_WINDOW_CLOSED para su propia ventana.

No se reinició Chrome, broker ni relay. Se cerró sólo la consola de diagnóstico creada para Presence y se desconectó RDP al empezar la investigación real.

## Investigación actual: pendiente de resultado

- Solicitud: `88a89266-bac9-4164-b3be-39605a22ad60`.
- Primer run: `443551a8-3d42-4f5f-b047-7f075b2fd85d`; continuación recuperable: `3631ebd1-8f9c-4dde-b566-3bc53c239dc3`.
- Scope TRENDS, con Rumbo leído al preparar la solicitud, distinguiendo definiciones guardadas de valores iniciales.
- Comprobación física: abrió búsqueda de LinkedIn en Chrome original Brunova y mostró píldora de pausa/cancelación.
- A 01:55 UTC: RUNNING; dos marcos Instagram congelados y una muestra actual de SERVICE_TREND aceptada. Todavía sin baseline. Esto NO es comparación terminada ni prueba de crecimiento.

Antes de esta corrida: 23 proyectos, 18 referencias, cero tendencias corroboradas/medidas por red. Los casos históricos permanecen como referencias, no se promocionan por cantidad.

Pendiente: observar primer marco y guardado, completar los dos periodos/denominadores y difusión por creadores para cada línea y red, comprobar resultados finales y cierre de ventanas propias. Una comparación sin crecimiento también debe conservarse como resultado negativo; no convertirla en tendencia.

## Corrección verificada de originales Instagram

El original observado `https://www.instagram.com/hubspot/p/DhVP0t9lcnY/` era rechazado por una expresión que sólo admitía `/p/` o `/reel/` sin autor. Se corrigió la misma regla en muestreo y validación, y la identidad ahora deduplica ambas rutas por shortcode. Perfiles, listados, rutas reservadas, autor y fechas siguen sujetos a las mismas verificaciones.

- Fuente: aea5a29 en `codex/radar-hp-recovery`. HP: 3497e10; VPS: 0e59025 sobre f8380e9, conservando los cambios existentes. Front intacto en localhost.
- 32 pruebas focales PASS en Mac Node24 y en la imagen backend Node24. La invocación inicial con Node18 del host falló por runtime incompatible; no se usó ese runtime para validar el despliegue. Dos regresiones nuevas PASS también en Windows Node24.
- El lector anterior se pausó, se interrumpió exclusivamente su árbol de modelo (PID27964, hijo verificado del supervisor15144) y se dejó al supervisor cerrar/guardar su resultado parcial. No se canceló el lote ni se reiniciaron broker7296, receiver9384 o relay compartido.
- El mismo batch se reanudó por API con los marcos y periodos conservados; nueva admisión de investigación aceptada. La primera muestra real aceptada llegó a 01:55:08 UTC.
- Se retiraron las dos pestañas de terminal propias y se desconectó RDP para que el investigador conserve el foco.

Regresión ampliada: 69 pruebas Radar PASS. Contrato HTTP aislado: 28 requests, 30 assertions PASS, sin escribir en producción. La limpieza del auxiliar Mac devolvió `already_released`, tras confirmar que el otro controlador no tenía actividad nativa.

## Avance real a 02:14 UTC y bloqueo de concurrencia

- Instagram SERVICE_TREND: 10 actuales + 10 anteriores, 1 exclusión. CHANNEL_TREND: 10 actuales + 10 anteriores, 1 exclusión. Total 40 muestras persistidas; todavía no son conclusiones ni crecimiento confirmado.
- Se observó TikTok original cargado en Profile7 Brunova. Un error real `page.evaluate: Execution context was destroyed, most likely because of a navigation` dejó sin handle una transición anterior; el reader registró después NATIVE_PAGE_REQUIRED. También se rechazó un filtro no inequívoco.
- Fix bb03227 preparado: reintento único de la lectura en la misma pestaña sólo para ese error de contexto. No repite acciones. 71 pruebas Radar PASS. Aún NO instalado en HP: su modelo activo no lo ha cargado.
- Run 3631ebd1 quedó PAUSED con ack verificado, versión3. Al reconectar para instalar se observaron entradas ajenas y cambio de login Google a sesión iniciada mientras el modelo estaba pausado. Se detuvieron las entradas y se pidió identificar al controlador. No se introdujeron credenciales ni se aceptaron términos.
- Pendiente: coordinar turno seguro, instalar bb03227, reanudar de forma recuperable el mismo batch con sus 40 muestras, completar las tres redes restantes y validar conclusiones/fuentes/cierre.

## Cierre de ventanas y recuperación, comprobados en HP

Jorge aclaró que el cambio Google/Facebook fue su inicio de sesión y devolvió el turno. Autorizó investigar y cerrar ventanas sin uso. Chamba identificó tres handoffs con CAPTCHA/login pendientes; se preservan. No se afirma que las cuatro sesiones del baseline sean huérfanas.

- Fallo confirmado en código Presence: `request(open)` guardaba la pestaña en el broker y, si fallaba su lectura inicial, nunca devolvía handle a NativeRadarDriver; `close_sources` no podía cerrar esa pestaña hasta el cierre del padre.
- bb03227 agrega un solo reintento de lectura ante destrucción de contexto, en la misma pestaña. d59b671 cierra exactamente la pestaña adquirida cuando falla la lectura inicial. Si no confirma su cierre, conserva el registro para reconciliación del padre.
- Instalados en HP como 907fbbe y 7506b29. Ocho pruebas específicas PASS en Windows; 72 Radar PASS en Mac.
- Prueba real HP con una sesión temporal, navegador Brunova y fallo de lectura inyectado: `OWNED_FAILED_TAB_RELEASED`, `liveCleanup:true`, broker7296, sesiones5→5. El primer intento de prueba rechazó antes de abrir por un ID de sesión con prefijo inválido; se corrigió a UUID y se verificó el recibo real.
- Se detuvo únicamente el árbol del modelo15668, hijo verificado del supervisor2532. El supervisor cerró su sesión y el tab LinkedIn anterior desapareció; la pestaña Facebook recién abierta por Jorge se preservó. Sin restart Chrome/broker/listener/relay.
- Mismo lote reanudado con las 40 muestras conservadas; nuevo run `1fe72b31-ee98-447a-bb7d-626b868af45b`, 02:22:30UTC. Píldora Trabajando observada. Mis consolas cerradas, RDP desconectado, auxiliar Mac `already_released`.

## Lectura multirred y orden de publicación

Se detectó que postLinks sólo exponía originales LinkedIn, aunque el worker requería abrir originales en las cuatro redes. ab1cdd9 agrega controles de timestamp con enlaces originales observados para Facebook/Instagram/TikTok; los rótulos sin año sirven sólo como controles de navegación, nunca como prueba del año. Conserva fecha accesible literal cuando existe y metadata ligada al original. e35c258 desplaza sólo hasta el control DOM publicado de Ordenar por si está fuera del viewport, antes de verificar Recientes.

Instalados HP c812b4b + 165eccd. 77 pruebas Radar PASS Mac, 13 focales PASS Windows. Prueba real en progreso confirmó Asana LinkedIn: `Ordenar por: Recientes` en el perfil Brunova; todavía pendiente verificar controles Facebook y completar las tres redes.

## Exclusión de listados y navegación original, 02:45 UTC

- afc87ff habilita enlaces originales realmente observados, aunque no estén en el timestamp, y deduplica fotos Facebook por fbid. 79a5eb9 excluye listados como `/reel/?s=tab` en lectura, muestreo y validación. 936fe47 cubre la comparación Facebook completa en fixture. 80 pruebas Radar PASS Mac.
- HP instalado hasta cb573b2, 16 pruebas focales PASS Windows. Prueba real LinkedIn: Ordenar por Recientes; Facebook: enlaces foto nativos observados, ya sin candidato Reels-tab. No se cuenta la prueba temporal como evidencia de tendencia; su sesión se cerró con 5→5 sesiones. Fechas completas Facebook se observaron en body, no en dateControls.
- VPS conserva separación de worker: no se restauraron archivos de broker eliminados de su árbol. Un cherry-pick amplio chocó con esa separación y se abortó; se aplicaron sólo src/ y sampler de contrato. Estado a2d38df, imagen radar-facebook-originals; 65 pruebas backend PASS, sin desplegar front.
- Cierre de la sesión antigua Presence verificado: broker7296 ready, sesiones5→4. En el inventario real de Brunova sólo quedaron Facebook-home, Nueva pestaña y mi inspect. Se cerraron la vacía y mi inspect; Facebook-home se conserva para no cerrar el último anclaje de su perfil durante recuperación. No quedaron ventanas propias de investigación.
- Se reanudó por API el mismo batch a02:45:13 UTC con sus 40 muestras Instagram; falta admitir y completar las tres redes.

## Controles publicados y reanudación 02:57 UTC

- d08daac deduplica wrappers y label/radio del mismo control visible, sin aceptar dos opciones independientes ambiguas; 85d2a92 devuelve controles públicos recién observados al rechazar una elección obsoleta. HP22b9f50, 18 focales PASS Windows; 82 pruebas Radar PASS Mac. El MCP del modelo ya activo conserva el código previo; no se reinició el modelo sólo por estos ajustes.
- Probe real con el lector actualizado: readerVerified=true, LinkedIn Asana posts y control «Ordenar por: Recientes». Cerró su propia sesión: broker7296, sesiones5→5. No se incorporó a la muestra.
- Run c9321ea9-148b-4818-be10-e1c2f8561abb pausado sólo para instalación/diagnóstico; RESUME solicitado con versión2 a02:56:44UTC. Conserva batch88a89266 y40 muestras. La pantalla anterior mostraba Facebook Atlassian, de modo que los errores históricos de filtro no se interpretan como atasco actual.
- Consola propia cerrada y RDP desconectado. Auxiliar Mac: already_released. Chamba identifica tres handoffs pendientes y posibles borradores adicionales: se preservan; no se declara huérfano el baseline4.

## Recolección continua sin intervención

Ack RUNNING versión2 comprobado tras reanudación. A03:16:52UTC, Facebook SERVICE_TREND tiene7actuales/6anteriores/1exclusión y CHANNEL_TREND9actuales/6anteriores. Instagram conserva20porlínea. Son68muestras persistidas, aún no conclusiones finales. Se observó navegador avanzando por Facebook con píldora Trabajando; no se reinició ni se enviaron entradas a su investigación. RDP desconectado y auxiliarMac already_released.

## Recuperación para cargar controles corregidos, 03:36 UTC

Nuevo error real de search_filter a03:33:01 mientras el modelo anterior retenía el módulo viejo. PAUSE versión3; padre14896 y lector codex.exe30532 comprobados por CIM y lock. Se detuvo sólo ese lector y su árbol. Cierre del padre comprobado: run ya no activo, broker7296 ready y sesiones4 baseline. Consola propia cerrada.

Auditoría local: Instagram40muestras, Facebook38(20formatos+18temas). FBtemascreadores HubSpot/Microsoft/Oracle/ServiceNow/Zoho; faltan dos actuales de Zoho. Seis exclusiones conservadas: una UNREADABLE y cinco DATE_UNVERIFIABLE. En los Reels Zoho el original mostró fechas de comentarios, no publicación; no se derivó fecha desde ID ni desde una fecha de comentarios. No se reemplazó al autor para fabricar comparación.

Mismo batch solicitado con resumeBatchId a03:36:33UTC, HTTP202. FuenteHP22b9f50 ya instalada; la siguiente instancia carga ambos fixes de controles. No se reinició receiver9384/broker7296/Chrome/relay ni se canceló lote.

## Causa real del atasco LinkedIn y prueba completa HP, 04:03 UTC

El diagnóstico no encontró cuotas ni timeouts en los últimos eventos. Sí encontró llamadas scroll_source/view_source sin poder avanzar: LinkedIn usa MAIN#workspace con scrollHeight3230/client622 y scrollTop0, mientras HTML no tiene overflow. window.scrollBy no lo desplazaba. 5f401b7(HP6f75e2c) selecciona el panel principal desplazable real, conservando scroll de documento normal y rechazando ambigüedad. Prueba física: MAIN0→420,movedtrue.

Después se observó que las tarjetas nuevas son role=listitem, sin article, role=article ni clase antigua feed-shared-update-v2. 1d27f25(HP4138d7c) vincula el menú publicado a su propio listitem y excluye recomendaciones de la lectura del feed. No une contextos de tarjetas diferentes.

La prueba del menú obtuvo un enlace real https://lnkd.in/p/gpTbRuCd que el guard anterior rechazaba. 1e2eb3e(HP8cd4180) conserva la prueba de selección del enlace corto observado, abre éste en el navegador y sólo la vincula cuando se observa la redirección real a una publicación LinkedIn. No deriva IDs ni acepta el enlace corto como original/muestra por sí solo. Regresión incluye destino externo, enlace no observado y host impostor.

87pruebas Radar PASS Mac. Windows:19 pruebas scroll/reader/controls y21 broker/chronology PASS. Recorrido real completo: Asana Recientes→MAINscroll420→menú de post→lnkd.in/p publicado→publicación nativa real, liveReaderVerifiedtrue y creatorObservedtrue. Sesión temporal cerrada:5→5,broker7296. No se agregó esa prueba al muestreo.

Dcb026bf quedó pausado versión1. Padre18352 y lector11936 verificados; se detuvo únicamente el árbol11936 para cargar los tres fixes juntos. Cierre del padre comprobado: broker7296 ready,sesiones4baseline,GitHP limpio. Consola propia cerrada, mismo batch solicitado de nuevo por API. Se preservan78muestras(40IG+38FB), ocho exclusiones FB; faltan2 actualesZoho con fecha verificable.

Nueva instancia daf2790d-7296-465c-b8c8-96298d909362 inició04:04:18UTC; admisión de investigación aceptada, píldora Trabajando comprobada y RDP desconectado. AuxiliarMac already_released. A04:15:32UTC ambos marcos LinkedIn están congelados y SERVICE_TREND ya aceptó2originales actuales: primer guardado LinkedIn real después del recorrido corregido. Total80muestras. No se declara tendencia ni cierre de comparación.


## Fecha primaria Facebook y cierre seguro, 04:50 UTC

- A04:28 el mismo lote conserva98muestras: IG20+20, FacebookCHANNEL20/SERVICE18, LinkedIn10+10 actuales y0basales; TikTok aúnsinmarco. Son muestras, no tendencias confirmadas.
- Pausa real solicitada a04:29 y comprobada en píldora. Se diagnosticó el permalink de publicación nativo de Zoho: la fecha accesible tiene344caracteres por sufijo ofuscado; el límite300 descartaba el control pese a mostrar fecha completa. Corregido bb2a027 (HP2bcc3fb), con91pruebasRadarPASS y prueba real read_post_date: observedDateLabel=30 de noviembre de2026, ORIGINAL_DIALOG, autorZoho y URL real. Sin inferir año ni usar fecha de comentario.
- ec80f86/HP974ef10 añade alcance al diálogo nativo y lectura acotada de tooltip; fecha y alcance quedan en recibos. Las páginas antiguas y todas las conclusiones requieren auditoría antes de llamarlas tendencias.
- Por aviso inicial de apagado se detuvo sólo modelo9504, hijo verificado del padre19128. Padre terminó y limpió pool: broker7296 sin reinicio, sesiones5→4, ledger propio ausente, investigador/padre ausentes,98muestras y6marcos preservados. Píldora desapareció. No se tocaron los4handoffs previos ni borradores Chamba.
- Jorge después autorizó continuar toda la noche conHPencendida. Reanudación del mismo lote solicitada04:50:37UTC, sin resetear muestras/cohortes. No hubo deployfront ni merge.

Nuevo run f2582107-0b20-46cf-a5fd-85fa36c091a5 iniciado04:50:39UTC, RUNNINGversion0; admisión investigación sin publicaciones aceptada y píldoraTrabajando comprobada. Consola propia cerrada; RDP desconectado; auxiliarMac already_released. El modelo nuevo cargaHP2bcc3fb. Siguiente: completar2FacebookSERVICE,20basalesLinkedIn y40TikTok; auditarfuentes antes de publicar conclusiones eninventario.


## Diagnóstico de continuación y readiness real, 05:12UTC

- f2582107 conservó98muestras, añadió exclusiones verificables, no nuevos denominadores. A05:00 se pausó para diagnosticar causas exactas. LinkedIn/Asana baseline mostraba sólo1mes; se probaron read_post_date, hover nativo real y GETsincredenciales al mismo original público: sin fecha absoluta publicada/metadatosJSONLD. No se infirió fecha de IDs. Es un bloqueo de elegibilidad del periodo, no un error de autenticación. Un menú de republicación Asana llevó al original de otro autor (MTSLive); el modelo lo detectó/excluyó, no se adjudicó aAsana.
- Facebook search se inspeccionaba antes de cargar: HTMLclient674/scroll674, sin controles ni contenedor desplazable. b469dee/HP48d3005 espera acotadamente hasta12s a controles/originales publicados; fallo mantieneWAIT_EXPIRED, sin navegación repetida ni falso éxito. Prueba real misma búsqueda: PUBLISHED_CONTENT, fecha7dic2026visible, HTMLscroll3191, scrollDOCUMENT0→420/movedtrue, sesiones5→5, broker7296.
- También expone permalink nativo hermano del timestamp Facebook sin exigir año para navegar; esto NO certifica año ausente. Error1mes+publishedAtnull ahora FULL_PUBLICATION_DATE_REQUIRED en vez de TEXT_REQUIRED. Prompt aplaza marcos con2basales distintos sinfecha verificable para completarotrasredes primero, sin sustituirautores/ventanas ni repetirfallos idénticos.
- Mac95RadarPASS; HP35focalesPASS,1.8s. No simuladores/GUIpruebas. Se detuvo únicamente modelo7452 hijo26496verificado; padrelimpiópool, sesiones5→4, ledgerpropioausente,98muestraspreservadas, ramaHP limpia. Consolapropiacerrada; ningúnreinicio debroker7296/Chrome/listener9384/relay.
- Reanudación mismo lote solicitada05:12:32UTC, pendienteadmisión. Falta comprobar el resultado nuevo y la coberturaTikTok/Facebook/LinkedIn, auditarfuentes y confirmarcierre final. NO se declara investigación terminada.

Reanudación d859557f-af50-47b6-a176-6b7151a2564b inició05:12:35UTC, admisión aceptada y píldoraTrabajando observada. Consolapropiacerrada/RDPdesconectado/auxiliarMac already_released. A05:15:32 conserva98muestras, añadeexclusiónLinkedInCHANNEL porverificación; investigaciónincompleta. UIlocal ahora distingue«Comparación completa · crecimiento no demostrado» de muestra pendiente, sin promoverresultado negativoatendencia;13pruebasfocalesPASS. Cambiofront sólolocalhost,sinmerge/deploy.


## Cuotas por autor y desplazamiento modal, 05:37 UTC

Se confirmó que el worker seguía navegando (Oracle, Facebook), no un proceso muerto. El progreso carecía de cuotas por autor. 39a7e2e añade creatorProgress y el almacén real confirma únicamente Zoho/2actuales pendientes en Facebook; LinkedIn mantiene2basales por cada autor. PruebasHP12PASS.

El original Oracle estaba en un diálogo con un DIV desplazable: client483/scroll1706/top629, fondo0. 1f8495a/HP9f6094e prioriza el diálogo y no desplaza el fondo. b2c61f4/HP30a91b5 retiene la evidencia hasta que aparece el diálogo nativo de posts/fotos Facebook. E2E última versión: DIALOG634→214→0, fondo0→0, fecha primaria18dic2026 visible, ORIGINAL_DIALOG; sesiones5→5 y broker7296 sin reinicio.17pruebasHP PASS,99RadarMac PASS.

Se cerró sólo modelo11644/parent24092 tras verificar identidad/lock. Parent terminó y limpió ledger, sesiones5→4,98muestras preservadas, ramaHP limpia30a91b5; consola propia cerrada. Reanudación mismo lote solicitada05:37:02UTC. Informe resumido: presence-radar-current-status.md.


## Cierre de recuperación — 27 diciembre 2026

La continuación 509269fe-daba-4820-952b-40563dc1f232 reunió 138 muestras y terminó el resultado a las 06:40:30Z. El supervisor registró `presence_radar_commit_failed fetch failed`; la corrida se marcó FAILED a las 06:40:37Z sin recibo. No era un rechazo por longitud: resultado final con cinco hallazgos, tres gaps de 616/557/491 caracteres, payload de 45,836 bytes. Los cinco pasaron otra auditoría de fuentes y las cinco comparaciones estaban retenidas. Ledger propio y lock ya ausentes.

1edc267, instalado HP como b379116, persiste la entrega auditada fuera del workspace del modelo, reintenta únicamente el mismo payload hasta tres veces en fallos transitorios y permite que una continuación admitida entregue lo ya investigado sin lanzar otro modelo ni abrir redes. Los errores permanentes/cancelación no se reintentan. 114/114 pruebas Radar Mac; cuatro pruebas nuevas HP PASS.

Se preparó el resultado real previo con el auditor, sin reescribir sus conclusiones. La continuación autorizada 29835dbc-979f-4213-916b-c9181f1e0a4b recibió admisión nativa y terminó a 06:55:56Z: sidecar DELIVERED, recibo PARTIAL/count5, windowLock=false, ownedLedger=false, broker7296 y receptor9384 vivos. El backend y el Chrome real de Brunova en localhost mostraron los cinco resultados. No hubo nueva investigación ni segundo modelo en esa recuperación.

Verificación puntual del bloqueo LinkedIn en original Notion ya observado: https://www.linkedin.com/posts/before-comments-could-scroll-down-a-page-ugcPost-7531093735959621633-ORYQ/. Control SPAN «1 mes»; sus cinco niveles de ancestros no tenían title/aria-label/aria-describedby con fecha; sin JSON-LD ni meta de fecha. Tampoco se obtuvo una fecha absoluta al observar su control nativo. No se derivó fecha de su ID. Probe propio dd42189d-b1ed-471c-b33e-ac882b299606 cerrado y ledger retirado; health ready=true, pid7296, sesiones4 (baseline4). Consola propia y RDP cerrados. Captura Mac already_released.

La interfaz local conserva progreso al terminar, distingue muestras incompletas de comparaciones completas sin crecimiento y actualiza resultados externos sin recargar manualmente. En detalle se corrigió el texto heredado que llamaba insuficiente a una comparación ya completa. 14/14 pruebas UI y TypeScript PASS. HTTP local dashboard/Radar/horario/Rumbo LinkedIn/Rumbo Instagram: cinco respuestas200. No hubo merge ni deploy del front.


## 2026-12-27 — recuperación de fechas primarias (en ejecución)

- LinkedIn: lectura real en HP del original público de Notion. La representación pública anónima del mismo original expone `datePublished: 2026-11-24T20:37:59.977Z`. Se exige correspondencia de creador, titular y canonical primario con el post nativo; no se deducen fechas de IDs ni se usan fechas de comentarios/modificación. Alias ugcPost/activity se deduplican por el canonical declarado por LinkedIn.
- Zoho: ambos controles nativos verificados enlazan los originales 1197372222869564 (23 diciembre) y 1673426257598345 (24 diciembre). El lector reconoce timestamps SVG y el nombre completo del control accesible; no confunde comentarios ni adivina días relativos. El segundo original navideño permanece en el denominador aunque no respalde la hipótesis operativa.
- HP `b987db9` instalado, 131/131 pruebas Radar PASS. Se detuvo únicamente el árbol Codex 4128, verificado como hijo del runner Presence 17928/receptor9384, para cargar el lector actualizado. El padre cerró y preservó las 138 observaciones. No se reiniciaron Chrome, broker ni receptor.
- Mismo lote `88a89266-bac9-4164-b3be-39605a22ad60`, nueva corrida `27c6bd0d-b1d1-4e6c-abbd-c4978b2b984f` iniciada19:39:25Z con admisión nativa de investigación. Pendiente comprobar registro final de las22 observaciones restantes y entrega. Esta entrada no declara cobertura completa.
- Rumbo verificado en la interfaz real localhost con contenido guardado, indicador En curso y encabezado visible. Sin deploy web ni merge.


## 2026-12-27 19:53Z — corrección de selección solicitada por Jorge

Jorge rechazó insistir en Zoho por su respuesta y calidad de contenido. Se canceló la corrida27c6bd0d, sin alterar sus138 observaciones ni cambiar autores/periodos del lote88a89266. Ese lote queda como auditoría incompleta de una selección inadecuada; no se seguirá rellenando. La fecha técnicamente comprobada no convierte una fuente débil en una recomendación editorial.

Causa adicional: el trabajo TRENDS usa comparativeResearchPrompt, mientras parte de las instrucciones recientes de recuperación estaba en la rama genérica que esa corrida no recibe. Se corrigió la ruta efectiva. El worker ahora exige descubrimiento y selección antes de congelar el muestreo: un original leído por cada creador, cita/autor/fecha/métrica opcional contrastados con el ledger nativo y motivo específico. Los temas no admiten más de un proveedor en un grupo de cinco; Zoho se rechaza por la instrucción actual. Las hipótesis y resultados negativos no permiten cambiar la muestra una vez congelada. Estas comprobaciones prueban observación y diversidad, no garantizan subjetivamente la calidad ni inventan un umbral de alcance.

Backendb0e4881, HP2d63edb limpio,137/137 pruebas Radar PASS en Windows. Broker7296 ready/openSessions4 tras cerrar sólo la corrida propia; receptor y handoffs preservados. Nuevo loteb1f9bbd3-721e-480b-89b4-3b4fc45d66cd solicitado19:53:29Z, con el mismo Rumbo guardado y selección desde cero. No se declara aún un resultado útil ni una tendencia confirmada. Front sólo localhost, sin merge/deploy.


## 2026-12-27 20:19Z — auditoría de utilidad antes de guardar resultados

La primera selección nueva de LinkedIn pasó la comprobación literal después de corregir una observación, pero la auditoría de implementación detectó dos fuentes genéricas: Alfonso Pousibet Sieler (entrada de un socio estratégico) y Walter Brizuela (consejo económico general). Se pausó antes de guardar cualquier muestra y se registró selectionReview=REJECTED, con motivo y autor de la revisión. No se manipularon resultados: current0/baseline0/excluded0. Los ejemplos operativos restantes quedan como candidatos, no como rendimiento demostrado ni demanda de clientes.

Se retiró la obligación artificial de cinco creadores: ahora se permiten3–5 fuentes adecuadas, conservando10originales por periodo y cuotas equilibradas predeterminadas por orden de autor (4/3/3,3/3/2/2,2/2/2/2/2). Tras guardar la primera muestra, la selección no puede rechazarse ni cambiarse. Una selección rechazada sin muestras se archiva completa antes de reemplazarla. El modelo no tiene una herramienta para autorizar ese rechazo; es una revisión de implementación.

El lector devuelve etiquetas numéricas publicadas por LinkedIn cuando pertenecen al único post y son visibles; no inventa nombres para números sueltos. En la prueba real de Oralia Rodriguez se confirmó datePublished2026-12-26T09:02:24.376Z del mismo original/canonical/creador/titular. metricLabels estaba vacío: alcance/rendimiento sigue desconocido, no se declara una métrica positiva. La prueba cerró su sesión5→5 preservando la del worker pausado.

HP5ce775e limpio,141pruebas completas PASS y4focales de prioridad PASS. Backend7f26aee. Se recargó sólo el árbol Codex7204, verificado hijo del runner9228/receptor9384. El padre terminó, guardó el estado y cerró su pool; después se registró la revisión. Mismo loteb1f9bbd3 reanudado en run89bcb4a1-60f2-404d-88d6-9f4add80afab a20:18:45Z. Admisión Presence aceptada, sin tocar admisiones Chamba. Debe corregir esa selección antes de ir a otra red. Investigación aún en curso; front sólo localhost.


### 2026-12-27 21:21 UTC — recuperación del filtro de autor

Corrida392825a0 preservada en pausa v1. Seis muestras intactas. El diagnóstico acotado detectó ASIDE de filtros en español y listbox portado fuera del panel; las cuentas se separan con nombre+titular. Última prueba se detuvo en NATIVE_AUTHOR_FILTER_NOT_APPLIED, sin muestreo, cleanup5→5. HP49focales PASS; local150Radar PASS. HEADlocaldfcbb1a; HPa8c530b (c870858) aún no carga a77f5d2/dfcbb1a. RDPcedido a HQ para E2EPrisma; no se controlará HP hasta su devolución. Front3000, conexión privada conservada, ninguna publicación/merge/deployweb.
