import Link from "next/link"

import { localizedPath, type Locale } from "@/lib/i18n"

export function NotFoundPageView({ locale }: { locale: Locale }) {
  const es = locale === "es"
  return (
    <main
      className="system-state system-state--not-found"
      id="main-content"
      lang={locale}
    >
      <section className="system-state__card" aria-labelledby="not-found-title">
        <p className="system-state__code">
          404 · {es ? "Enlace no disponible" : "Link unavailable"}
        </p>
        <h1 id="not-found-title">
          {es ? "Página no encontrada." : "Page not found."}
        </h1>
        <p className="system-state__description">
          {es
            ? "Puede que el enlace haya cambiado. Retoma tu trabajo desde el portal o vuelve al inicio."
            : "This link may have changed. Continue your work in the portal or return home."}
        </p>
        <div className="system-state__actions">
          <Link href={localizedPath(locale, "/portal")}>
            {es ? "Ir al portal" : "Open the portal"}
            <span aria-hidden="true"> →</span>
          </Link>
          <Link
            className="system-state__secondary"
            href={localizedPath(locale, "/")}
          >
            {es ? "Volver a Brunova" : "Return to Brunova"}
          </Link>
        </div>
      </section>
    </main>
  )
}
