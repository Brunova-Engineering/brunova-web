"use client"
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react"
import {
  rememberEditorialCSRF,
  editorialHeaders,
} from "@/lib/editorial-client-access"
import {
  readDirections,
  readHistory,
  type EditorialTurn,
} from "@/lib/presence-editorial"
import type { EditorialMemory } from "@/lib/editorial-memory"
const endpoint = "/api/presence-assistant/memory"
export function useEditorialMemory(section: string, channel: string) {
  const [snapshot, setSnapshot] = useState<{
    key: string
    memory: EditorialMemory
  } | null>(null)
  const [status, setStatus] = useState<"connecting" | "shared" | "offline">(
    "connecting",
  )
  const key = section + ":" + channel,
    current = useRef(key)
  useLayoutEffect(() => {
    current.current = key
  }, [key])
  const memory = snapshot?.key === key ? snapshot.memory : null
  const pending = useRef(new Map<string, string>())
  const apply = useCallback(
    (value: EditorialMemory) => {
      setSnapshot((old) =>
        !old || old.key !== key || value.version >= old.memory.version
          ? { key, memory: value }
          : old,
      )
      setStatus("shared")
    },
    [key],
  )
  const save = useCallback(
    async (command: Record<string, unknown>) => {
      const fingerprint = JSON.stringify([section, channel, command]),
        commandId = pending.current.get(fingerprint) || crypto.randomUUID()
      pending.current.set(fingerprint, commandId)
      const response = await fetch(endpoint, {
        method: "POST",
        headers: editorialHeaders(),
        body: JSON.stringify({ commandId, section, channel, ...command }),
      })
      const data = await response.json()
      if (!response.ok) {
        if (response.status < 500) pending.current.delete(fingerprint)
        setStatus(response.status === 409 ? "shared" : "offline")
        throw Error(
          response.status === 409
            ? "Otra persona actualizó esta definición. Conservamos tu texto; revisa la versión compartida antes de guardar."
            : "No pudimos guardar en la memoria compartida. Tu texto sigue aquí.",
        )
      }
      pending.current.delete(fingerprint)
      if (current.current === key) apply(data.memory)
      return data.memory as EditorialMemory
    },
    [section, channel, key, apply],
  )
  useEffect(() => {
    const controller = new AbortController()
    let busy = false
    // Changing the subscription clears the previous channel before its first network response.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSnapshot(null)
    setStatus("connecting")
    async function load() {
      if (busy) return
      busy = true
      try {
        const response = await fetch(
          `${endpoint}?section=${encodeURIComponent(section)}&channel=${encodeURIComponent(channel)}`,
          { cache: "no-store", signal: controller.signal },
        )
        const data = await response.json()
        if (
          !response.ok ||
          !data.memory ||
          !Array.isArray(data.memory.turns) ||
          typeof data.memory.version !== "number"
        )
          throw Error("MEMORY_UNAVAILABLE")
        rememberEditorialCSRF(data.csrfToken)
        let value = data.memory as EditorialMemory
        if (value.version === 0) {
          let turns: EditorialTurn[] = [],
            fields
          try {
            turns = readHistory(
              localStorage.getItem(
                `presence:conversation:${section}:${channel}`,
              ),
            )
            fields =
              section === "Rumbo"
                ? readDirections(
                    localStorage.getItem("presence:local-channel-direction"),
                  )[channel.toUpperCase()]
                : undefined
          } catch {}
          if (turns.length || fields)
            value = await save({
              operation: "import",
              turns,
              ...(fields ? { seedFields: fields } : {}),
            })
        }
        if (!controller.signal.aborted && current.current === key) apply(value)
      } catch {
        if (!controller.signal.aborted) setStatus("offline")
      } finally {
        busy = false
      }
    }
    void load()
    const timer = setInterval(() => {
      if (document.visibilityState !== "hidden") void load()
    }, 5000)
    function visible() {
      if (document.visibilityState !== "hidden") void load()
    }
    document.addEventListener("visibilitychange", visible)
    return () => {
      controller.abort()
      clearInterval(timer)
      document.removeEventListener("visibilitychange", visible)
    }
  }, [section, channel, key, apply, save])
  return {
    memory,
    status:
      status === "offline"
        ? status
        : snapshot?.key === key
          ? status
          : "connecting",
    save,
  }
}
