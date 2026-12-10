"use client"
import {
  useCallback,
  useContext,
  createContext,
  useEffect,
  useLayoutEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react"
import { SectionAssistant } from "./section-assistant"
import type { EditorialSuggestion } from "@/lib/presence-editorial"
import { useEditorialOpen } from "./editorial-open-state"

type EditorialView = {
  section: string
  channel: string
  context: Record<string, unknown>
  onApply?: (
    suggestion: EditorialSuggestion,
    baseline: string,
  ) => boolean | Promise<boolean>
}
const EditorialViewContext = createContext<
  ((view: EditorialView) => void) | null
>(null)

export function EditorialWidgetProvider({ children }: { children: ReactNode }) {
  const [view, setView] = useState<EditorialView | null>(null)
  const register = useCallback((next: EditorialView) => setView(next), [])
  return (
    <EditorialViewContext.Provider value={register}>
      {children}
      {view && <FloatingEditorialSurface {...view} />}
    </EditorialViewContext.Provider>
  )
}

// Views register their current context; only the provider owns the floating UI.
// A standalone fallback keeps isolated previews and component tests usable.
export function FloatingEditorial(props: EditorialView) {
  const register = useContext(EditorialViewContext)
  const { section, channel, context, onApply } = props
  useLayoutEffect(() => {
    register?.({ section, channel, context, onApply })
  }, [register, section, channel, context, onApply])
  return register ? null : <FloatingEditorialSurface {...props} />
}

function FloatingEditorialSurface({
  section,
  channel,
  context,
  onApply,
}: EditorialView) {
  const [open, setOpen] = useEditorialOpen()
  const [busy, setBusy] = useState(false),
    [unread, setUnread] = useState(false)
  const openRef = useRef(open)
  useLayoutEffect(() => {
    openRef.current = open
  }, [open, setOpen])
  const button = useRef<HTMLButtonElement>(null),
    panel = useRef<HTMLDivElement>(null)
  const id = useId()
  function close() {
    setOpen(false)
    button.current?.focus()
  }
  useEffect(() => {
    if (!open) return
    const input = panel.current?.querySelector<HTMLTextAreaElement>(
      "[data-editorial-input]",
    )
    input?.focus({ preventScroll: true })
    function keydown(event: KeyboardEvent) {
      if (
        event.key === "Escape" &&
        panel.current?.contains(event.target as Node)
      ) {
        event.stopPropagation()
        setOpen(false)
        button.current?.focus()
      }
    }
    document.addEventListener("keydown", keydown)
    return () => document.removeEventListener("keydown", keydown)
  }, [open, setOpen])
  return (
    <div className="editorial-widget" data-open={open}>
      <div
        ref={panel}
        id={id}
        className="editorial-widget__panel"
        role="dialog"
        aria-modal="false"
        aria-label={`Brío · ${section} · ${channel}`}
        hidden={!open}
      >
        <button
          type="button"
          className="editorial-widget__close"
          aria-label="Cerrar conversación"
          onClick={close}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="m6 6 12 12M18 6 6 18" />
          </svg>
        </button>
        <SectionAssistant
          key={`${section}:${channel}`}
          section={section}
          channel={channel}
          context={context}
          onApply={onApply}
          onBusyChange={setBusy}
          onReply={() => {
            if (!openRef.current) setUnread(true)
          }}
        />
      </div>
      <button
        ref={button}
        type="button"
        className="editorial-widget__launcher"
        aria-label={
          open
            ? "Minimizar Brío"
            : unread
              ? "Abrir Brío, tienes una respuesta"
              : "Abrir Brío · IA Brunova"
        }
        aria-expanded={open}
        aria-controls={id}
        onClick={() => {
          if (open) close()
          else {
            setUnread(false)
            setOpen(true)
          }
        }}
      >
        <svg viewBox="0 0 32 32" aria-hidden="true">
          {open ? (
            <path d="m9 12 7 7 7-7" />
          ) : (
            <>
              <path d="M16 4c1 7 5 11 12 12-7 1-11 5-12 12C15 21 11 17 4 16c7-1 11-5 12-12Z" />
              <path d="m26 3 1 3 3 1-3 1-1 3-1-3-3-1 3-1Z" />
            </>
          )}
        </svg>
        {!open &&
          (unread ? (
            <span className="editorial-widget__unread" aria-hidden="true" />
          ) : busy ? (
            <span className="editorial-widget__working" aria-hidden="true" />
          ) : null)}
      </button>
      {!open && (
        <span className="editorial-widget__hint">
          {unread
            ? "Tu respuesta está lista"
            : busy
              ? "Pensando tu idea…"
              : "Brío · IA Brunova"}
        </span>
      )}
    </div>
  )
}
