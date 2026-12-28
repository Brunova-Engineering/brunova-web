import { renderHook, waitFor, act, cleanup } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"
import { useEditorialMemory } from "@/components/presence/use-editorial-memory"
const state = (version: number, url: string) => ({
  version,
  fields: {},
  turns: [],
  decisions: [],
  commands: [],
  updatedAt: null,
  references: [
    {
      id: url,
      url,
      note: "",
      aspects: [],
      actor: "Jorge",
      updatedAt: "2026-12-10T12:00:00.000Z",
    },
  ],
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  localStorage.clear()
})
it("never renders the previous channel's references while the next channel is loading", async () => {
  let resolveLinkedIn: (value: Response) => void = () => {}
  const linkedin = new Promise<Response>((resolve) => {
    resolveLinkedIn = resolve
  })
  const igUrl = "https://www.instagram.com/reel/test/"
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string) =>
      url.includes("channel=Instagram")
        ? Promise.resolve(
            Response.json({ memory: state(8, igUrl), csrfToken: "test" }),
          )
        : linkedin,
    ),
  )
  const seen: { channel: string; urls: string[] }[] = []
  const view = renderHook(
    ({ channel }) => {
      const value = useEditorialMemory("Rumbo", channel)
      seen.push({
        channel,
        urls: value.memory?.references?.map((r) => r.url) || [],
      })
      return value
    },
    { initialProps: { channel: "Instagram" } },
  )
  await waitFor(() => expect(view.result.current.memory?.version).toBe(8))
  view.rerender({ channel: "LinkedIn" })
  expect(
    seen
      .filter((r) => r.channel === "LinkedIn")
      .every((r) => !r.urls.includes(igUrl)),
  ).toBe(true)
  expect(view.result.current.memory).toBeNull()
  expect(view.result.current.status).toBe("connecting")
  await act(async () =>
    resolveLinkedIn(
      Response.json({
        memory: state(1, "https://www.linkedin.com/in/test/"),
        csrfToken: "test",
      }),
    ),
  )
  await waitFor(() => expect(view.result.current.memory?.version).toBe(1))
  expect(view.result.current.memory?.references?.[0]?.url).toContain(
    "linkedin.com",
  )
})
