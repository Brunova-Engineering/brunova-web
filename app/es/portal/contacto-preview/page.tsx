import { notFound } from "next/navigation"
import { ContactMethods } from "@/components/acquisition/contact-methods"
import "@/app/acquisition.css"

export const dynamic = "force-dynamic"
export const metadata = {
  title: "Vista local · Contacto",
  robots: { index: false, follow: false },
}

export default function Page() {
  if (process.env.LOCAL_C6_PREVIEW_ENABLED !== "true") notFound()
  return (
    <main
      className="acq"
      data-authenticated="true"
      style={{ maxWidth: 930, margin: "5rem auto", padding: "1rem" }}
    >
      <p className="acq-eyebrow">Vista local de Contacto · datos de muestra</p>
      <h1>Abastos Lógicos — Cancún, Quintana Roo</h1>
      <section className="acq-contact-overview" aria-label="Medios de contacto">
        <ContactMethods
          locale="es"
          companyName="Abastos Lógicos"
          checks={[{
            checkId: "sample-phone-check",
            normalizedNumber: "529981931450",
            sourceUrl: "https://abastoslogicos.com.mx/",
            outcome: "NOT_FOUND",
          }, {
            checkId: "sample-whatsapp-check",
            normalizedNumber: "529982407386",
            sourceUrl: "https://abastoslogicos.com.mx/",
            outcome: "EXISTS",
          }]}
          methods={[
            {
              methodId: "sample-whatsapp",
              channelType: "WHATSAPP",
              channelValue: "529982407386",
              contactName: null,
              sourceUrl: "https://abastoslogicos.com.mx/",
              attribution:
                "El sitio propio enlaza Escribir por WhatsApp ahora al número 529982407386; la comprobación de existencia fue positiva.",
            },
            {
              methodId: "sample-email",
              channelType: "EMAIL",
              channelValue: "contacto@abastos.example",
              contactName: null,
              sourceUrl: "https://example.com/contacto",
              attribution:
                "El sitio propio de la empresa publica este correo para solicitudes de información.",
            },
            {
              methodId: "sample-linkedin",
              channelType: "LINKEDIN",
              channelValue: "https://linkedin.com/company/abastos-ejemplo",
              contactName: "María López",
              sourceUrl: "https://example.com/equipo",
              attribution:
                "El sitio propio enlaza el perfil corporativo y nombra a la interlocutora.",
            },
          ]}
        />
        <button type="button" className="acq-contact-add">
          Añadir medio
        </button>
        <form className="acq-attention-contact-form">
          <h5>Añadir medio de contacto</h5>
          <div className="acq-contact-form-grid">
            <label>
              Medio
              <select defaultValue="WhatsApp">
                <option>Email</option>
                <option>LinkedIn</option>
                <option>Instagram</option>
                <option>Facebook</option>
                <option>WhatsApp</option>
              </select>
            </label>
            <label>
              Dirección, perfil o número
              <input placeholder="Número o enlace público" />
            </label>
            <label>
              Persona (opcional)
              <input placeholder="Nombre verificable" />
            </label>
            <label>
              Fuente original HTTPS
              <input placeholder="https://…" />
            </label>
          </div>
          <label>
            Cómo se atribuye a esta empresa
            <textarea placeholder="Explica lo que afirma la fuente original" />
          </label>
          <button type="button">Guardar medio</button>
        </form>
      </section>
    </main>
  )
}
