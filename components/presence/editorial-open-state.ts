"use client"
import { useSyncExternalStore } from "react"

const key = "presence:brio:open"
let open = false
let restored = false
const listeners = new Set<() => void>()
export function setEditorialOpen(value: boolean) {
  restored = true
  open = value
  try {
    sessionStorage.setItem(key, value ? "1" : "0")
  } catch {}
  listeners.forEach((listener) => listener())
}
function subscribe(listener: () => void) {
  listeners.add(listener)
  if (!restored) {
    restored = true
    try {
      open = sessionStorage.getItem(key) === "1"
    } catch {}
    listener()
  }
  return () => {
    listeners.delete(listener)
  }
}
export function useEditorialOpen() {
  return [
    useSyncExternalStore(
      subscribe,
      () => open,
      () => false,
    ),
    setEditorialOpen,
  ] as const
}
