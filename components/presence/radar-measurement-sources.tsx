export type RadarMeasurementSample = {
  url: string
  creator: string
  dateLabel: string
  publishedAt?: string | null
  publishedFrom?: string | null
  publishedTo?: string | null
  matched: boolean
}

function sourceLink(value: string) {
  try {
    const url = new URL(value)
    return url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      ["linkedin.com", "instagram.com", "tiktok.com", "facebook.com"].some(
        (host) => url.hostname === host || url.hostname.endsWith(`.${host}`),
      )
      ? url.href
      : null
  } catch {
    return null
  }
}

function observedDate(sample: RadarMeasurementSample, es: boolean) {
  const format = (value: string) =>
    new Intl.DateTimeFormat(es ? "es-MX" : "en", {
      dateStyle: "medium",
      timeZone: "UTC",
    }).format(new Date(value))
  if (sample.publishedAt && Number.isFinite(Date.parse(sample.publishedAt)))
    return format(sample.publishedAt)
  if (
    sample.publishedFrom &&
    sample.publishedTo &&
    Number.isFinite(Date.parse(sample.publishedFrom)) &&
    Number.isFinite(Date.parse(sample.publishedTo))
  )
    return `${format(sample.publishedFrom)} – ${format(sample.publishedTo)}`
  return sample.dateLabel
}

export function RadarMeasurementSources({
  current,
  baseline,
  criterion,
  es,
}: {
  current?: RadarMeasurementSample[]
  baseline?: RadarMeasurementSample[]
  criterion: string
  es: boolean
}) {
  const periods = [
    {
      key: "current",
      title: es ? "Periodo actual" : "Current period",
      samples: current || [],
    },
    {
      key: "baseline",
      title: es ? "Periodo anterior" : "Previous period",
      samples: baseline || [],
    },
  ]
  const count = periods.reduce((sum, period) => sum + period.samples.length, 0)
  if (!count) return null
  return (
    <details className="radar__sample-evidence">
      <summary>
        {es
          ? `Ver las ${count} publicaciones de la comparación`
          : `View the ${count} comparison posts`}
      </summary>
      <p>
        {es ? "Lo que se buscó: " : "What was checked: "}
        {criterion}
      </p>
      <div className="radar__sample-periods">
        {periods
          .filter((period) => period.samples.length)
          .map((period) => (
            <section key={period.key} aria-label={period.title}>
              <h4>{period.title}</h4>
              {[true, false].map((matched) => {
                const samples = period.samples.filter(
                  (sample) => sample.matched === matched,
                )
                if (!samples.length) return null
                return (
                  <div key={String(matched)}>
                    <strong>
                      {matched
                        ? es
                          ? "Se observó"
                          : "Observed"
                        : es
                          ? "No se observó"
                          : "Not observed"}{" "}
                      ({samples.length})
                    </strong>
                    <ul>
                      {samples.map((sample) => {
                        const href = sourceLink(sample.url)
                        return (
                          <li key={`${period.key}:${sample.url}`}>
                            {href ? (
                              <a
                                href={href}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label={`${es ? "Abrir publicación de" : "Open post by"} ${sample.creator}`}
                              >
                                {sample.creator}{" "}
                                <span aria-hidden="true">↗</span>
                              </a>
                            ) : (
                              <span>{sample.creator}</span>
                            )}
                            <small title={sample.dateLabel}>
                              {observedDate(sample, es)}
                            </small>
                          </li>
                        )
                      })}
                    </ul>
                  </div>
                )
              })}
            </section>
          ))}
      </div>
    </details>
  )
}
