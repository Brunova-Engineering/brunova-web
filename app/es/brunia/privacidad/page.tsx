import "@/app/core-routes.css"
import Link from "next/link"
import { Container } from "@/components/layout/container"
export const metadata = {
  title: "Privacidad y uso de IA · Brunia",
  description:
    "Cómo Brunia protege tus datos y controla el uso de inteligencia artificial.",
}
const sections = [
  [
    "Tu información y tus cuidados",
    "Brunia es un producto de Brunova. Procesamos la identidad de la cuenta conectada, los datos de contacto que eliges guardar y los perfiles, cuidados, documentos y fotos que añades para ofrecer la aplicación y la sincronización. Los accesos compartidos permiten consultar o modificar únicamente las mascotas autorizadas.",
  ],
  [
    "Inteligencia artificial con tu permiso",
    "Cuando autorizas BrunIA, enviamos tus mensajes escritos o transcritos y el contexto de cuidados necesario a Google Cloud para generar respuestas. Para leer una respuesta en voz alta, enviamos ese texto a Google Cloud. Los saludos y algunas respuestas locales pueden usar la voz del dispositivo. Puedes retirar estos permisos en Perfil. No usamos estas funciones para publicidad ni seguimiento entre aplicaciones.",
  ],
  [
    "Lectura de documentos",
    "La lectura de texto de fotos y PDF para completar formularios se realiza en el dispositivo. Revisa los datos sugeridos antes de guardar un registro. El documento puede formar parte de tu expediente sincronizado si decides adjuntarlo.",
  ],
  [
    "Fotos y archivos de tus mascotas",
    "Las fotos de perfil y portada, y los archivos que decides adjuntar a un cuidado, se guardan en tu dispositivo. Si conectas tu cuenta, Brunia los sincroniza y almacena en servicios privados en la nube para que puedas recuperarlos en otros dispositivos y compartir el expediente con los guardianes a quienes des acceso. Cada adjunto queda ligado a su cuidado: mostramos el cuidado y su fecha, no el nombre original del archivo. Puedes quitar adjuntos desde Almacenamiento y cambiar las fotos desde el perfil de la mascota. Los adjuntos retirados dejan de aparecer en el expediente y se eliminan del almacenamiento activo; puedes restaurarlos durante siete días si conservas el cuidado y tienes espacio disponible. Las copias de seguridad protegidas pueden conservar datos hasta que roten. Al eliminar tu cuenta, se eliminan los archivos de las mascotas que no transfieras a otro guardián. Los datos de las mascotas transferidas permanecen con el nuevo responsable.",
  ],
  [
    "Protección de consumo y diagnóstico",
    "Registramos identificadores de cuenta, función utilizada, fecha, resultado técnico, un identificador aleatorio de instalación para distinguir dispositivos de sesiones, versión reportada de la app, última sincronización, duración, tokens o caracteres procesados y coste estimado. Estos datos permiten proteger el servicio frente al abuso, evitar gasto duplicado y diagnosticar fallos. El panel operativo no muestra conversaciones, documentos ni audio; su acceso está restringido a operadores autorizados. Los metadatos operativos se conservan hasta 90 días.",
  ],
  [
    "Resultados temporales para evitar duplicados",
    "Los resultados de IA, que pueden contener texto o audio, se guardan cifrados temporalmente para que un reintento no genere otra llamada al proveedor. Se eliminan del sistema activo después de 24 horas mediante una limpieza periódica cada cinco minutos. No guardamos los mensajes de entrada en esta caché ni en los registros operativos. Las copias de seguridad protegidas rotan en aproximadamente ocho días.",
  ],
  [
    "Cupos y pausas",
    "Mi plan muestra los créditos de uso de IA, el cupo diario y mensual y la renovación. Son unidades de uso incluidas, no dinero, y no generan cobros adicionales. Conversación o plan: 3 créditos; audio: 4. Una interacción de voz puede combinar conversación y audio. Las ráfagas repetidas pueden activar esperas progresivas, por defecto de 1, 5 o 30 minutos. Una interrupción técnica o protección global de presupuesto puede pausar la IA. Los cuidados, recordatorios, historial, sincronización y las funciones locales siguen disponibles. Los fallos técnicos no descuentan créditos de uso, aunque pueden haber generado gasto del proveedor. El uso automatizado para eludir límites, compartir credenciales para evadir protecciones o provocar gasto artificial puede motivar una suspensión del acceso Plus tras una revisión. En ese caso mostramos el motivo en Mi plan y ofrecemos una vía de revisión; la cuenta conserva las funciones Gratis y sus datos. Suspender el acceso no cancela una suscripción ni sus cobros en Apple: se puede administrar la suscripción y solicitar asistencia sobre reembolsos desde la app. Los cupos de las pruebas actuales se renuevan por día y mes UTC; cualquier oferta de pago debe mostrar lo incluido antes de contratar.",
  ],
  [
    "Control y eliminación",
    "Puedes consultar tu consumo en Mi plan, retirar permisos de IA en Perfil y eliminar tu cuenta desde la aplicación. Al eliminarla borramos los resultados temporales vinculados a ella y desvinculamos los metadatos conservados para la protección global del gasto. El expediente y las mascotas compartidas siguen las opciones de eliminación o transferencia que confirma la aplicación. Para solicitar ayuda o revisar una restricción, utiliza el contacto de Brunova.",
  ],
]
export default function Page() {
  return (
    <main className="route-page privacy-page" id="main-content" lang="es">
      <header className="privacy-intro">
        <Container className="privacy-intro__inner">
          <div>
            <p>Brunia · Brunova · Actualizado el 12 de diciembre de 2026</p>
            <h1>Privacidad y uso de IA</h1>
          </div>
          <p>
            Tus cuidados siguen disponibles cuando la inteligencia artificial
            necesita una pausa.
          </p>
        </Container>
      </header>
      <Container className="privacy-document">
        <aside className="privacy-document__index" aria-label="En esta página">
          <p>En esta página</p>
          <ol>
            {sections.map(([title], i) => (
              <li key={title}>
                <a href={`#privacy-${i}`}>{title}</a>
              </li>
            ))}
          </ol>
        </aside>
        <div className="privacy-document__body">
          {sections.map(([title, body], i) => (
            <section key={title} id={`privacy-${i}`}>
              <h2>{title}</h2>
              <p>{body}</p>
            </section>
          ))}
          <Link href="/es/contact">Contactar a Brunova</Link>
        </div>
      </Container>
    </main>
  )
}
