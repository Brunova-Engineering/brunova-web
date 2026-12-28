// @vitest-environment node
import { expect, it } from "vitest"
import { publicInstagramPlayback } from "@/lib/presence-public-playback"
it.skipIf(process.env.PRESENCE_PREVIEW_HTTP_SIM !== "1")(
  "retains the platform embed after a real HTTP 429 from the simulated provider",
  async () => {
    expect(
      await publicInstagramPlayback(
        "https://www.instagram.com/reel/http429fixture/",
      ),
    ).toBeNull()
  },
)
