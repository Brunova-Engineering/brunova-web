type ManualRequest = {
  id: string
  status: string
  run_id: string | null
}

type Run = {
  id: string
  status: string
  control_intent: string
  control_version: number
}

export type ManualCancellationSnapshot = {
  manualRequest: ManualRequest | null
  latestRuns: Run[]
}

export type ManualCancellationResult =
  | "request-cancelled"
  | "stop-requested"
  | "run-stopped"
  | "failed"

function resultFromSnapshot(snapshot: ManualCancellationSnapshot | null, requestId: string) {
  const request = snapshot?.manualRequest
  if (!request || request.id !== requestId) return { result: null, run: null }
  if (request.status === "CANCELLED")
    return { result: "request-cancelled" as const, run: null }
  const run = snapshot?.latestRuns.find((item) => item.id === request.run_id) ?? null
  if (run?.status === "CANCELLED") return { result: "run-stopped" as const, run }
  if (run?.control_intent === "CANCELLED")
    return { result: "stop-requested" as const, run }
  return { result: null, run }
}

export async function cancelPresenceManualRequest({
  requestId,
  requestStatus,
  send,
  read,
}: {
  requestId: string
  requestStatus: string
  send: (path: string, payload: Record<string, unknown>) => Promise<boolean>
  read: () => Promise<ManualCancellationSnapshot | null>
}): Promise<ManualCancellationResult> {
  if (["PENDING", "CLAIMED"].includes(requestStatus)) {
    if (await send(`manual_requests/${requestId}/cancel`, {}))
      return "request-cancelled"
  }

  // The Mac can claim and start a request between the browser's last poll and
  // this click. Re-read the server before choosing which cancellation to send.
  const current = resultFromSnapshot(await read(), requestId)
  if (current.result) return current.result
  if (current.run?.status !== "RUNNING") return "failed"

  const stopped = await send(`runs/${current.run.id}/control`, {
    action: "CANCEL",
    expectedVersion: current.run.control_version,
  })
  if (stopped) return "stop-requested"

  // A lost response or a concurrent operator may still have stopped the run.
  return resultFromSnapshot(await read(), requestId).result ?? "failed"
}
