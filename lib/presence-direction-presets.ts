import type { DirectionFields } from "./presence-editorial"

// Editorial starting points, not claims of approved strategy or measured results.
// Based on Brunova's public positioning: reliable operational systems combining
// process, data, software and applied AI. Keep client identities/results private.
const common = {
  differentiator:
    "Conectamos el proceso completo: personas, datos y herramientas. Diseñamos qué puede hacer la IA, qué debe revisar una persona y cómo recuperar la operación si algo falla.",
  boundaries:
    "Sin promesas de ahorro sin respaldo, casos de clientes sin permiso ni datos privados. Sin vender IA por moda, inventar resultados o presentar ejemplos ficticios como proyectos reales.",
  language:
    "Español claro para México y Latinoamérica. Explicar cualquier término técnico indispensable; conservar los nombres de herramientas sólo cuando ayuden a entender el ejemplo.",
} satisfies Partial<DirectionFields>

const presets: Record<string, DirectionFields> = {
  LINKEDIN: {
    ...common,
    audience:
      "Responsables de operaciones y finanzas, líderes de tecnología y fundadores que necesitan conectar sistemas, reducir trabajo manual y crecer sin perder control.",
    pain: "La operación depende de copiar datos, perseguir aprobaciones y pedir ayuda técnica para cada cambio. Cuando algo no cuadra, reconstruir lo ocurrido consume más tiempo que resolverlo.",
    offer:
      "Diagnosticar un flujo crítico y construir una solución operable: integraciones, datos confiables y automatización con IA donde aporte valor, revisión humana donde haga falta y responsables claros.",
    objective:
      "Abrir conversaciones con personas que reconozcan un problema operativo concreto y quieran evaluar cómo resolverlo con Brunova.",
    priority: "Alta",
    role: "Construir confianza profesional y generar oportunidades de diagnóstico. Mostrar cómo pensamos y qué decisiones permiten llevar un sistema del problema a la operación.",
    topics:
      "Pagos que no coinciden; documentos que siguen exigiendo captura; equipos que dependen de un desarrollador para consultar datos; automatizaciones difíciles de recuperar; IA con límites y revisión humana.",
    voice:
      "Directa, precisa y cercana. Hablar como quien conoce el problema desde dentro: situación reconocible, decisión útil y consecuencia para el negocio. Sin grandilocuencia ni listas de herramientas.",
    formats:
      "Publicaciones con una situación realista en la primera línea; carruseles que expliquen una decisión; diagramas sencillos con interpretación; demostraciones breves con datos ficticios claramente identificados.",
    cadence:
      "Punto de partida: dos piezas por semana, cada una con una idea defendible. Priorizar claridad y evidencia antes que llenar el calendario; ajustar con lo que genere conversaciones útiles.",
    cta: "Invitar a contar dónde se rompe su flujo o a conversar sobre un diagnóstico. Una sola invitación por pieza, conectada con el problema que acabamos de explicar.",
    success:
      "Conversaciones relevantes, consultas de diagnóstico y visitas al sitio con intención. Usar guardados y comentarios sustantivos para aprender qué problemas conectan; no confundir impresiones con oportunidades.",
  },
  INSTAGRAM: {
    ...common,
    audience:
      "Personas que dirigen negocios y equipos, y viven el caos de hojas, correos y aplicaciones desconectadas aunque no se dediquen a tecnología.",
    pain: "Todo parece digital, pero el equipo sigue copiando, buscando y preguntando. El trabajo invisible se acumula y nadie tiene una vista clara de lo que está pendiente.",
    offer:
      "Hacer visible dónde se atasca el trabajo y cómo conectarlo mejor. Mostrar soluciones de Brunova con ejemplos cotidianos, demostraciones y explicaciones visuales que se entiendan sin saber programar.",
    objective:
      "Que se identifiquen con el problema, entiendan qué resolvemos y den el primer paso para contarnos qué les pasa en su operación.",
    priority: "Normal",
    role: "Dar a conocer Brunova y volver tangible su trabajo. Pasar de «no entiendo qué hacen» a «esto pasa en mi equipo y quiero saber más».",
    topics:
      "El mismo dato escrito tres veces; aprobaciones que se pierden en mensajes; lo que una automatización debe hacer cuando falla; cómo se ve una revisión humana bien diseñada; un problema, una solución visual.",
    voice:
      "Cercana, ingeniosa y visual. Frases cortas, una idea por pantalla y ejemplos que provoquen reconocimiento. Explicar con imágenes y acciones antes que con términos de ingeniería.",
    formats:
      "Videos verticales con el problema visible desde el primer cuadro; carruseles de situación, cambio y aprendizaje; historias con preguntas simples; demostraciones que funcionen también sin audio.",
    cadence:
      "Punto de partida: una pieza visual principal por semana y reutilizaciones útiles en historias. Aumentar sólo si podemos sostener buenos visuales y responder a las conversaciones.",
    cta: "Elegir según la pieza: guardar una guía, compartirla con quien vive ese problema o contarnos su caso por mensaje. Evitar pedir las tres cosas a la vez.",
    success:
      "Retención del video, guardados y compartidos con sentido, visitas al perfil y mensajes sobre problemas concretos. Revisar qué primera pantalla ayuda a que sigan viendo.",
  },
  TIKTOK: {
    ...common,
    audience:
      "Personas curiosas por mejorar cómo funciona su negocio o su equipo. Saben reconocer una tarea absurda o repetida, aunque todavía no la llamen un problema de sistemas.",
    pain: "La tecnología promete quitar trabajo, pero a veces sólo añade pantallas y pasos. Cuesta distinguir una demostración bonita de una solución que sí aguanta el trabajo diario.",
    offer:
      "Enseñar con demostraciones cortas cómo Brunova convierte trabajo fragmentado en procesos claros. Hacer comprensible la automatización y la IA sin vender magia ni exigir conocimientos técnicos.",
    objective:
      "Conseguir atención por una situación reconocible y convertir esa curiosidad en interés por cómo resolvemos problemas de operación.",
    priority: "Normal",
    role: "Descubrimiento y aprendizaje rápido. Probar qué situaciones y demostraciones despiertan interés, sin copiar literalmente las publicaciones de LinkedIn.",
    topics:
      "Una tarea de cinco pasos que nadie cuestiona; qué sucede cuando una IA se equivoca; la diferencia entre conectar dos apps y resolver un proceso; errores cotidianos al automatizar; pequeñas demostraciones de causa y efecto.",
    voice:
      "Ágil, humana y específica. Empezar mostrando algo que pasa, no presentando la empresa. Curiosidad y humor ligero cuando encajen; sin tono de conferencia ni frases de gurú.",
    formats:
      "Video vertical con acción o contraste inmediato, subtítulos legibles y una sola demostración. Cerrar la idea dentro del video; evitar intros de logo, diapositivas densas y narración robótica.",
    cadence:
      "Punto de partida: un video por semana. Probar un gancho distinto por pieza, aprender de la retención y sostener calidad de voz, ritmo y subtítulos antes de aumentar volumen.",
    cta: "Una pregunta que invite a reconocer el problema o contar cómo lo resuelven hoy. Cuando la pieza lo justifique, invitar a conocer Brunova desde el perfil.",
    success:
      "Personas que siguen después del inicio y llegan al cierre, comentarios que reconocen el problema y visitas al perfil. Conectar ese interés con consultas reales antes de aumentar producción.",
  },
  FACEBOOK: {
    ...common,
    audience:
      "Dueños de negocios y responsables administrativos y operativos que coordinan equipos con hojas, correos y mensajes, y buscan ayuda práctica para ordenar su trabajo.",
    pain: "La información llega por varios lugares y las tareas dependen de recordar, preguntar y volver a capturar. Es difícil saber qué ya se resolvió, qué falta y quién debe actuar.",
    offer:
      "Ayudar a ordenar y conectar la operación con soluciones de Brunova comprensibles para el equipo: menos relevos manuales, información consistente y seguimiento claro de cada excepción.",
    objective:
      "Generar confianza y conversaciones sobre problemas cotidianos que puedan convertirse en una evaluación concreta con Brunova.",
    priority: "Baja",
    role: "Explicar con cercanía y abrir conversación. Aprovechar piezas claras de otros canales adaptando el ejemplo, el texto y la invitación al contexto de esta comunidad.",
    topics:
      "Pendientes que se pierden entre mensajes; cobros y documentos difíciles de seguir; tareas que sólo sabe hacer una persona; cómo elegir el primer proceso a mejorar; señales de que una automatización necesita revisión.",
    voice:
      "Conversacional, útil y sin tecnicismos. Contar una situación concreta, explicar qué cambia y hacer una pregunta fácil de responder. Evitar el tono de anuncio genérico.",
    formats:
      "Video breve subtitulado, imagen con una situación reconocible y texto corto que aporte contexto, o una explicación visual paso a paso. Elegir un formato legible sin abrir enlaces externos.",
    cadence:
      "Punto de partida: una publicación semanal adaptada con intención y tiempo para responder. Mantener menor prioridad que LinkedIn mientras aprendemos dónde aparecen consultas relevantes.",
    cta: "Invitar a describir el problema en un comentario o por mensaje. Ofrecer una conversación de diagnóstico cuando exista una necesidad concreta; evitar presión comercial en cada publicación.",
    success:
      "Mensajes y comentarios sobre necesidades reales, consultas que continúan y conversaciones de diagnóstico. Usar alcance e interacción como contexto, no como sustitutos de intención.",
  },
}

const guidedPresets: Record<string, Partial<DirectionFields>> = {
  LINKEDIN: {
    formats: "Carrusel · Publicación con imagen · Video explicativo",
    voice: "Directo · Cercano · Preciso",
    cadence: "2 publicaciones por semana",
    topics:
      "Finanzas y documentos · Sistemas desconectados · Datos confiables · IA con revisión humana",
    success:
      "Conversaciones de diagnóstico · Consultas relevantes · Visitas al sitio",
    cta: "Cuéntanos tu caso",
  },
  INSTAGRAM: {
    formats: "Reel · Carrusel · Historia",
    voice: "Cercano · Visual · Ingenioso",
    cadence: "1 publicación por semana",
    topics:
      "Trabajo manual repetido · Sistemas desconectados · Demostraciones prácticas",
    success: "Guardados · Compartidos · Mensajes con intención",
    cta: "Cuéntanos tu caso",
  },
  TIKTOK: {
    formats: "Demostración · Comparación visual · Respuesta en video",
    voice: "Ágil · Cercano · Visual",
    cadence: "1 publicación por semana",
    topics:
      "Trabajo manual repetido · IA con revisión humana · Demostraciones prácticas",
    success: "Retención del video · Comentarios útiles · Visitas al perfil",
    cta: "Responde una pregunta",
  },
  FACEBOOK: {
    formats: "Video breve · Imagen con contexto · Pregunta a la comunidad",
    voice: "Conversacional · Cercano · Didáctico",
    cadence: "1 publicación por semana",
    topics:
      "Trabajo manual repetido · Finanzas y documentos · Sistemas desconectados",
    success:
      "Mensajes con intención · Consultas relevantes · Conversaciones de diagnóstico",
    cta: "Cuéntanos tu caso",
  },
}
export function directionPreset(channel: string): DirectionFields {
  const id = channel.toUpperCase()
  return {
    ...(presets[id] || presets.LINKEDIN!),
    language: "Español · México y Latinoamérica",
    ...(guidedPresets[id] || guidedPresets.LINKEDIN!),
  }
}

// Legacy imports contain blank placeholders for newly introduced fields.
// They must not erase a useful starting point or override an actual human edit.
export function populatedFields(fields: Partial<DirectionFields> = {}) {
  return Object.fromEntries(
    Object.entries(fields).filter(
      ([, value]) => typeof value === "string" && value.trim(),
    ),
  ) as Partial<DirectionFields>
}
