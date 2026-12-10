import {
  directionPreset,
  populatedFields,
} from "@/lib/presence-direction-presets"
import { fieldKeys } from "@/lib/presence-editorial"
import { describe, expect, it } from "vitest"
import {
  readHistory,
  readDirections,
  conversationWindow,
  suggestionIsCurrent,
} from "@/lib/presence-editorial"
describe("editorial context integrity", () => {
  it("recovers safely from corrupt history and malformed stored values", () => {
    expect(readHistory("{bad")).toEqual([])
    expect(
      readHistory(JSON.stringify([{ role: "system", content: "x" }])),
    ).toEqual([])
    expect(readDirections("null")).toEqual({})
    expect(readDirections('{"LINKEDIN":{"audience":null}}')).toEqual({})
  })
  it("keeps forty remembered turns but only sends the latest twelve", () => {
    const turns = Array.from({ length: 48 }, (_, i) => ({
      role: i % 2 ? ("assistant" as const) : ("user" as const),
      content: String(i),
    }))
    const history = readHistory(JSON.stringify(turns))
    expect(history).toHaveLength(40)
    expect(history[0]?.content).toBe("8")
    expect(conversationWindow(history)).toHaveLength(12)
    expect(conversationWindow(history)[0]?.content).toBe("36")
  })
  it("rejects stale proposals rather than overwriting later human work", () => {
    expect(suggestionIsCurrent("old", "new")).toBe(false)
    expect(suggestionIsCurrent("same", "same")).toBe(true)
  })
})

describe("channel-specific Brunova starting points", () => {
  it.each(["LINKEDIN", "INSTAGRAM", "TIKTOK", "FACEBOOK"])(
    "prefills every editable field for %s",
    (channel) => {
      const fields = directionPreset(channel)
      expect(Object.keys(fields).sort()).toEqual([...fieldKeys].sort())
      for (const value of Object.values(fields)) {
        expect(value.trim().length).toBeGreaterThan(0)
        expect(value.length).toBeLessThanOrEqual(1200)
      }
      expect(["Alta", "Normal", "Baja"]).toContain(fields.priority)
    },
  )
  it("gives each network a distinct audience, purpose and format", () => {
    const fields = ["LINKEDIN", "INSTAGRAM", "TIKTOK", "FACEBOOK"].map(
      directionPreset,
    )
    for (const key of ["audience", "role", "formats"] as const)
      expect(new Set(fields.map((f) => f[key])).size).toBe(4)
  })
  it("preserves human choices while ignoring empty legacy placeholders", () => {
    expect({
      ...directionPreset("INSTAGRAM"),
      ...populatedFields({ offer: "Mi oferta", pain: "" }),
    }).toEqual({ ...directionPreset("INSTAGRAM"), offer: "Mi oferta" })
  })
})
