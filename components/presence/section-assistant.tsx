"use client"
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
} from "react"
import {
  conversationWindow,
  readHistory,
  requestEditorial,
  fieldNames,
  fieldKeys,
  type EditorialSuggestion,
  type EditorialTurn,
} from "@/lib/presence-editorial"
import { EditorialProposal } from "./editorial-proposal"
import { useEditorialMemory } from "./use-editorial-memory"
import { rememberEditorialCSRF } from "@/lib/editorial-client-access"

type Props = {
  section: string
  channel: string
  context: Record<string, unknown>
  onApply?: (
    suggestion: EditorialSuggestion,
    baseline: string,
  ) => boolean | Promise<boolean>
  onBusyChange?: (busy: boolean) => void
  onReply?: () => void
}
export function SectionAssistant({
  section,
  channel,
  context,
  onApply,
  onBusyChange,
  onReply,
}: Props) {
  const storageKey = `presence:conversation:${section}:${channel}`
  const draftKey = `${storageKey}:draft`
  const [messages, setMessages] = useState<EditorialTurn[]>([])
  const [text, setText] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [notice, setNotice] = useState("")
  const [retryPrompt, setRetryPrompt] = useState("")
  const [memoryInfo, setMemoryInfo] = useState(false)
  const [scrollEdges, setScrollEdges] = useState({ top: false, bottom: false })
  const draftText = useRef("")
  const [configured, setConfigured] = useState<boolean | null>(null)
  const controller = useRef<AbortController | null>(null)
  const feed = useRef<HTMLDivElement>(null)
  const memoryButton = useRef<HTMLButtonElement>(null)
  const memoryInfoId = useId()
  const syncScrollEdges = useCallback(() => {
    const element = feed.current
    if (!element) return
    const next = {
      top: element.scrollTop > 4,
      bottom:
        element.scrollHeight - element.clientHeight - element.scrollTop > 4,
    }
    setScrollEdges((previous) =>
      previous.top === next.top && previous.bottom === next.bottom
        ? previous
        : next,
    )
  }, [])
  const composing = useRef(false)
  const sequence = useRef(0)
  const locked = useRef(false)
  const alive = useRef(true)
  const currentContext = useRef(context)
  useLayoutEffect(() => {
    currentContext.current = context
  }, [context])
  const currentTurns = useRef(messages)
  useLayoutEffect(() => {
    currentTurns.current = messages
  }, [messages])
  const inputId = useId()
  const previousKey = useRef(storageKey)
  const shared = useEditorialMemory(section, channel)
  const persist = useCallback(
    (turns: EditorialTurn[]) => {
      setMessages(turns)
      currentTurns.current = turns
      try {
        localStorage.setItem(storageKey, JSON.stringify(turns))
      } catch {
        setNotice(
          "La conversación sigue abierta, pero este navegador no pudo guardarla.",
        )
      }
    },
    [storageKey],
  )
  const appliedVersion = useRef(0)
  useEffect(() => {
    if (
      !busy &&
      shared.memory &&
      shared.memory.version > appliedVersion.current
    ) {
      appliedVersion.current = shared.memory.version
      persist(shared.memory.turns.slice(-40))
    }
  }, [shared.memory, busy, persist])
  const replyCallback = useRef(onReply)
  useLayoutEffect(() => {
    replyCallback.current = onReply
  }, [onReply])
  useEffect(() => {
    onBusyChange?.(busy)
  }, [busy, onBusyChange])
  useEffect(() => {
    const epoch = sequence
    alive.current = true
    previousKey.current = storageKey
    appliedVersion.current = 0
    try {
      const savedTurns = readHistory(localStorage.getItem(storageKey))
      const unfinished =
        savedTurns.at(-1)?.role === "user" ? savedTurns.at(-1) : null
      const savedDraft =
        localStorage.getItem(draftKey) || unfinished?.content || ""
      // Restore private browser work after hydration; SSR must not read localStorage.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setMessages(unfinished ? savedTurns.slice(0, -1) : savedTurns)
      draftText.current = savedDraft
      setText(savedDraft)
      setRetryPrompt(unfinished?.content || "")
    } catch {}
    setError("")
    setNotice("")
    setBusy(false)
    const statusController = new AbortController()
    void fetch("/api/local-assistant", { signal: statusController.signal })
      .then((r) => r.json())
      .then((data) => {
        rememberEditorialCSRF(data.csrfToken)
        if (alive.current) setConfigured(data.configured === true)
      })
      .catch(() => {
        if (alive.current && !statusController.signal.aborted)
          setConfigured(false)
      })
    return () => {
      alive.current = false
      epoch.current++
      locked.current = false
      controller.current?.abort()
      statusController.abort()
    }
  }, [storageKey, draftKey])
  useEffect(() => {
    if (feed.current) feed.current.scrollTop = feed.current.scrollHeight
    syncScrollEdges()
  }, [messages, busy, syncScrollEdges])
  useEffect(() => {
    const element = feed.current
    if (!element || typeof ResizeObserver === "undefined") return
    const observer = new ResizeObserver(syncScrollEdges)
    observer.observe(element)
    element.addEventListener("toggle", syncScrollEdges, true)
    return () => {
      observer.disconnect()
      element.removeEventListener("toggle", syncScrollEdges, true)
    }
  }, [syncScrollEdges])
  function changeText(value: string) {
    draftText.current = value
    setText(value)
    try {
      localStorage.setItem(draftKey, value)
    } catch {}
  }
  async function send(question: string) {
    question = question.trim()
    if (currentContext.current.loading === true) {
      setError(
        "La vista se está actualizando. Tu mensaje sigue aquí; espera un momento.",
      )
      return
    }
    if (shared.status !== "shared") {
      setError(
        "Estamos recuperando la memoria compartida. Tu idea sigue aquí; inténtalo en un momento.",
      )
      return
    }
    if (!question || locked.current) return
    locked.current = true
    const operation = ++sequence.current
    setBusy(true)
    setError("")
    setNotice("")
    setRetryPrompt("")
    controller.current = new AbortController()
    const requestKey = storageKey
    const oldTurns = currentTurns.current
    const turns = [
      ...oldTurns,
      { role: "user" as const, content: question },
    ].slice(-40)
    const baselineContext = { ...currentContext.current }
    persist(turns)
    if (draftText.current.trim() === question) changeText("")
    try {
      const result = await requestEditorial(
        {
          section,
          channel,
          context: baselineContext,
          messages: conversationWindow(turns),
        },
        controller.current.signal,
      )
      if (
        !alive.current ||
        previousKey.current !== requestKey ||
        sequence.current !== operation
      )
        return
      const target = result.suggestion.field
      persist(
        [
          ...turns,
          {
            role: "assistant" as const,
            content: result.reply,
            suggestion: result.suggestion,
            baseline:
              result.baseline ??
              (target === "none" ? "" : String(baselineContext[target] || "")),
          },
        ].slice(-40),
      )
      setConfigured(true)
      replyCallback.current?.()
    } catch (cause) {
      if (
        !alive.current ||
        previousKey.current !== requestKey ||
        sequence.current !== operation
      )
        return
      if (cause instanceof Error && cause.name !== "AbortError") {
        // A failed turn is retryable; preserve both the text and prior conversation.
        persist(oldTurns)
        if (!draftText.current.trim()) changeText(question)
        setRetryPrompt(question)
        setError(cause.message)
      }
    } finally {
      if (
        alive.current &&
        previousKey.current === requestKey &&
        sequence.current === operation
      ) {
        locked.current = false
        setBusy(false)
      }
    }
  }
  function submit(event: FormEvent) {
    event.preventDefault()
    void send(text)
  }
  function updateTurn(index: number, patch: Partial<EditorialTurn>) {
    persist(
      messages.map((turn, i) => (i === index ? { ...turn, ...patch } : turn)),
    )
  }
  const availableFields = fieldKeys.filter(
    (field) => typeof context[field] === "string" && context[field],
  )
  const activeSuggestion = messages
    .map((turn, index) => ({ turn, index }))
    .filter(
      ({ turn }) =>
        turn.role === "assistant" &&
        turn.suggestion &&
        turn.suggestion.field !== "none" &&
        !turn.accepted &&
        !turn.dismissed,
    )
    .at(-1)
  return (
    <section
      className="section-assistant editorial-studio"
      aria-label={`Conversación sobre ${section} en ${channel}`}
      onKeyDownCapture={(event) => {
        if (memoryInfo && event.key === "Escape") {
          event.preventDefault()
          event.stopPropagation()
          setMemoryInfo(false)
          memoryButton.current?.focus()
        }
      }}
    >
      <header className="editorial-studio__header">
        <div className="editorial-studio__mark" aria-hidden="true">
          ✦
        </div>
        <div>
          <h3>
            Brío <span>· IA Brunova</span>
          </h3>
          <p>
            {channel} <span aria-hidden="true">·</span> {section}
          </p>
        </div>
        <span
          className={`editorial-studio__connection ${configured ? "is-connected" : ""}`}
          aria-label={configured ? "IA conectada" : "Conexión pendiente"}
        >
          <i aria-hidden="true" />
          {configured
            ? "Lista"
            : configured === false
              ? "Sin conexión"
              : "Conectando"}
        </span>
      </header>
      <div
        className="editorial-studio__body"
        ref={feed}
        data-scroll-top={scrollEdges.top}
        data-scroll-bottom={scrollEdges.bottom}
        onScroll={syncScrollEdges}
      >
        {availableFields.length > 0 && (
          <details className="editorial-studio__context">
            <summary>
              Con tu rumbo a la vista{" "}
              <span>{availableFields.length} definiciones</span>
            </summary>
            <dl>
              {availableFields.map((field) => (
                <div key={field}>
                  <dt>{fieldNames[field]}</dt>
                  <dd>{String(context[field])}</dd>
                </div>
              ))}
            </dl>
          </details>
        )}
        {!messages.length && (
          <div className="editorial-studio__welcome">
            <p className="editorial-studio__eyebrow">
              {["Explorar", "Radar"].includes(section)
                ? "ENTENDER ANTES DE CREAR"
                : "DE UNA IDEA SUELTA A ALGO QUE CONECTA"}
            </p>
            <h4>
              {["Explorar", "Radar"].includes(section)
                ? "¿Qué vale la pena investigar?"
                : "Vamos a darle forma."}
            </h4>
            <p>
              {["Explorar", "Radar"].includes(section)
                ? "Revisemos los hallazgos, sus fuentes y lo que falta comprobar para este canal."
                : "Trae la idea como te salga. La aterrizamos para la gente a la que quieres llegar."}
            </p>
            <div className="editorial-studio__starters">
              {(["Explorar", "Radar"].includes(section)
                ? [
                    {
                      label: "¿Qué merece atención?",
                      prompt:
                        "Revisa sólo los hallazgos visibles y el rumbo de este canal. Explica cuáles merecen investigar más y por qué; no redactes publicaciones ni inventes evidencia.",
                    },
                    {
                      label: "¿Qué falta comprobar?",
                      prompt:
                        "Señala qué respaldo falta en los hallazgos visibles y qué fuente original permitiría comprobarlo. Distingue fuentes registradas de fuentes verificadas. No inventes accesos a proyectos.",
                    },
                  ]
                : [
                    {
                      label: "Dame una mirada crítica",
                      prompt:
                        "Revisa mi rumbo actual. Dime el punto más débil y propón una mejora concreta, sin pedirme datos que ya tienes.",
                    },
                    {
                      label: "Quiero otro ángulo",
                      prompt:
                        "Con el público, oferta y objetivo actuales, propón dos ángulos distintos para este canal, en lenguaje cotidiano. No inventes resultados.",
                    },
                  ]
              ).map((item) => (
                <button
                  type="button"
                  key={item.label}
                  disabled={busy}
                  onClick={() => void send(item.prompt)}
                >
                  {item.label}
                  <span aria-hidden="true">↗</span>
                </button>
              ))}
            </div>
          </div>
        )}
        <div
          className="section-assistant__feed"
          role="log"
          aria-label="Conversación"
          aria-live="polite"
          aria-relevant="additions text"
        >
          {messages.map((turn, index) => (
            <div
              key={index}
              className={`section-assistant__message is-${turn.role}`}
            >
              <span className="editorial-studio__speaker">
                {turn.role === "user"
                  ? turn.actor?.split("@")[0] || "Tú"
                  : "Brío"}
              </span>
              <p>{turn.content}</p>
              {turn.accepted && (
                <small className="editorial-studio__accepted">
                  {turn.suggestion &&
                  context[turn.suggestion.field] === turn.suggestion.text
                    ? "✓ Propuesta incorporada"
                    : "Propuesta aplicada anteriormente"}
                </small>
              )}
            </div>
          ))}
          {busy && (
            <div className="editorial-studio__thinking" role="status">
              <span aria-hidden="true">✦</span>{" "}
              {["Explorar", "Radar"].includes(section)
                ? "Revisando hallazgos y contexto…"
                : "Buscando una forma más clara…"}
              <button
                type="button"
                onClick={() => {
                  sequence.current++
                  locked.current = false
                  controller.current?.abort()
                  const last = messages.at(-1)
                  if (last?.role === "user") {
                    persist(messages.slice(0, -1))
                    if (!draftText.current.trim()) changeText(last.content)
                    setRetryPrompt(last.content)
                  }
                  setBusy(false)
                }}
              >
                Detener
              </button>
            </div>
          )}
        </div>
        {activeSuggestion && onApply && activeSuggestion.turn.suggestion && (
          <EditorialProposal
            suggestion={activeSuggestion.turn.suggestion}
            stale={
              activeSuggestion.turn.baseline !==
              String(context[activeSuggestion.turn.suggestion.field] || "")
            }
            onAccept={async () => {
              if (
                await onApply(
                  activeSuggestion.turn.suggestion!,
                  activeSuggestion.turn.baseline || "",
                )
              ) {
                updateTurn(activeSuggestion.index, { accepted: true })
                if (activeSuggestion.turn.id)
                  try {
                    await shared.save({
                      operation: "mark",
                      turnId: activeSuggestion.turn.id,
                      disposition: "accepted",
                    })
                  } catch {}
                setNotice("Incorporado al rumbo. Puedes deshacer el cambio.")
              }
            }}
            onDismiss={() => {
              updateTurn(activeSuggestion.index, { dismissed: true })
              if (activeSuggestion.turn.id)
                void shared
                  .save({
                    operation: "mark",
                    turnId: activeSuggestion.turn.id,
                    disposition: "dismissed",
                  })
                  .catch(() => {})
            }}
          />
        )}
        {configured === false && (
          <p className="section-assistant__connection">
            La conexión está pendiente. Puedes seguir preparando tu idea.
          </p>
        )}
      </div>
      <form className="editorial-studio__composer" onSubmit={submit}>
        <label className="sr-only" htmlFor={inputId}>
          Tu mensaje
        </label>
        <textarea
          id={inputId}
          data-editorial-input
          value={text}
          onChange={(event) => changeText(event.target.value)}
          maxLength={3000}
          rows={2}
          placeholder={
            ["Explorar", "Radar"].includes(section)
              ? "Pregunta sobre un hallazgo o una fuente…"
              : "Escribe tu idea…"
          }
          onCompositionStart={() => {
            composing.current = true
          }}
          onCompositionEnd={() => {
            composing.current = false
          }}
          onKeyDown={(event) => {
            if (
              event.key === "Enter" &&
              !event.shiftKey &&
              !composing.current
            ) {
              event.preventDefault()
              void send(text)
            }
          }}
        />
        <div>
          <span title="Shift + Enter añade una línea">Enter para enviar</span>
          <button
            type="submit"
            disabled={busy || !text.trim() || context.loading === true}
            aria-label="Enviar mensaje"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 19V5m-6 6 6-6 6 6" />
            </svg>
          </button>
        </div>
      </form>
      {error && (
        <div role="alert" className="editorial-studio__error">
          <p>{error}</p>
          <button
            type="button"
            disabled={busy}
            onClick={() => void send(retryPrompt || text)}
          >
            Reintentar
          </button>
        </div>
      )}
      {notice && (
        <p role="status" className="editorial-studio__notice">
          {notice}
        </p>
      )}
      <footer className="editorial-studio__footer">
        <span>
          {shared.status === "shared"
            ? "Contexto compartido"
            : shared.status === "connecting"
              ? "Recuperando contexto…"
              : "Sin conexión a la memoria"}
        </span>
        <button
          ref={memoryButton}
          className="editorial-studio__memory-button"
          type="button"
          aria-controls={memoryInfo ? memoryInfoId : undefined}
          aria-expanded={memoryInfo}
          onClick={() => setMemoryInfo((value) => !value)}
        >
          Quién puede verlo
        </button>
        {memoryInfo && (
          <aside
            id={memoryInfoId}
            className="editorial-studio__memory-info"
            role="note"
            aria-label="Memoria de Brío"
          >
            <button
              type="button"
              aria-label="Cerrar información"
              onClick={() => {
                setMemoryInfo(false)
                memoryButton.current?.focus()
              }}
            >
              ×
            </button>
            <strong>Un contexto para el equipo</strong>
            <p>
              El equipo con acceso al portal comparte la conversación y las
              decisiones de este canal. Lo que aún no envías sólo queda en este
              navegador. Brío no publica por su cuenta.
            </p>
          </aside>
        )}
      </footer>
    </section>
  )
}
