import { describe, expect, it, vi } from "vitest"
import { cancelPresenceManualRequest, type ManualCancellationSnapshot } from "@/lib/presence-manual-cancel"

const requestId = "request-1"
const runId = "run-1"

function snapshot(status: string, runStatus?: string, controlIntent = "RUNNING"): ManualCancellationSnapshot {
  return {
    manualRequest: { id: requestId, status, run_id: runStatus ? runId : null },
    latestRuns: runStatus ? [{ id: runId, status: runStatus, control_intent: controlIntent, control_version: 2 }] : [],
  }
}

describe("manual Presence cancellation", () => {
  it("withdraws a pending request before the Mac starts", async () => {
    const send = vi.fn().mockResolvedValue(true)
    const read = vi.fn()
    expect(await cancelPresenceManualRequest({ requestId, requestStatus: "PENDING", send, read })).toBe("request-cancelled")
    expect(send).toHaveBeenCalledWith(`manual_requests/${requestId}/cancel`, {})
    expect(read).not.toHaveBeenCalled()
  })

  it("switches to run control when the Mac starts between the poll and cancellation", async () => {
    const send = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true)
    const read = vi.fn().mockResolvedValue(snapshot("STARTED", "RUNNING"))
    expect(await cancelPresenceManualRequest({ requestId, requestStatus: "CLAIMED", send, read })).toBe("stop-requested")
    expect(send).toHaveBeenNthCalledWith(2, `runs/${runId}/control`, { action: "CANCEL", expectedVersion: 2 })
  })

  it("recognizes a cancellation even when its response was lost", async () => {
    const send = vi.fn().mockResolvedValue(false)
    const read = vi.fn().mockResolvedValue(snapshot("CANCELLED"))
    expect(await cancelPresenceManualRequest({ requestId, requestStatus: "PENDING", send, read })).toBe("request-cancelled")
  })

  it("does not claim success while the request is still pending", async () => {
    const send = vi.fn().mockResolvedValue(false)
    const read = vi.fn().mockResolvedValue(snapshot("PENDING"))
    expect(await cancelPresenceManualRequest({ requestId, requestStatus: "PENDING", send, read })).toBe("failed")
  })
})
