"use client"

type Piece = {
  id: string
  platform: string
  status: string
  body: string
  published_url: string | null
}
export function PublicationStage({
  verification,
  drafts,
  onReview,
  activePlatforms,
}: {
  verification: boolean
  drafts: Piece[]
  activePlatforms?: string[]
  onReview: () => void
}) {
  const published = drafts.filter((item) => item.status === "PUBLISHED")
  const pending = drafts.filter(
    (item) =>
      item.status === "IN_REVIEW" &&
      (!activePlatforms || activePlatforms.includes(item.platform)),
  )
  return (
    <section
      className="presence__panel phase-workspace"
      aria-label={verification ? "Verificación" : "Aprobación y publicación"}
    >
      <p className="presence__eyebrow">
        {verification ? "DESPUÉS DE PUBLICAR" : "DE TU VISTO BUENO A LA RED"}
      </p>
      <h2>
        {verification
          ? "Que esté publicado. Y que sea lo aprobado."
          : "Qué está listo para salir."}
      </h2>
      <p className="presence__muted">
        {verification
          ? "Aquí reunimos las publicaciones registradas y su enlace original. El seguimiento de resultados viene después."
          : "Primero revisamos la pieza completa. Después confirmamos la cuenta, el momento y el resultado."}
      </p>
      {!verification && pending.length > 0 && (
        <div className="phase-workspace__next">
          <div>
            <strong>
              {pending.length}{" "}
              {pending.length === 1
                ? "publicación espera"
                : "publicaciones esperan"}{" "}
              tu revisión
            </strong>
            <p>
              El siguiente paso es decidir sobre texto e imagen o video juntos.
            </p>
          </div>
          <button type="button" onClick={onReview}>
            Ir a revisión →
          </button>
        </div>
      )}
      {published.length > 0 && (
        <h3>
          {published.length}{" "}
          {published.length === 1
            ? "publicación registrada"
            : "publicaciones registradas"}
        </h3>
      )}
      {published.length ? (
        published.map((piece) => (
          <article key={piece.id} className="phase-workspace__receipt">
            <div>
              <strong>
                {piece.platform === "INSTAGRAM" ? "Instagram" : piece.platform}
              </strong>
              <p>
                {piece.body.replace(/\n/g, " ").slice(0, 150)}
                {piece.body.length > 150 ? "…" : ""}
              </p>
              <span className="direction__label">Publicación registrada</span>
            </div>
            {piece.published_url ? (
              <a href={piece.published_url} target="_blank" rel="noreferrer">
                Ver en la red ↗
              </a>
            ) : (
              <span>Enlace por confirmar</span>
            )}
          </article>
        ))
      ) : (
        <p>Todavía no hay publicaciones registradas.</p>
      )}
      <details className="direction__proposal">
        <summary>Qué estamos afinando en esta etapa</summary>
        <p>
          Esta primera vista muestra los registros actuales. Refinaremos juntos
          el detalle de horarios, comprobantes y excepciones. En localhost no se
          publica ni se programa contenido real.
        </p>
      </details>
    </section>
  )
}
