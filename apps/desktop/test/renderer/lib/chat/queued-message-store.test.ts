import { describe, expect, it } from "vite-plus/test"

import {
  advanceQueueDrain,
  getQueuedMessages,
  updateQueuedMessages
} from "@/renderer/lib/chat/queued-message-store"

const running = {
  isHeld: false,
  isOwed: false,
  isReady: false,
  sessionId: "a"
}
const settled = { isEditing: false, isReady: true, sessionId: "a" }

describe("queued message store", () => {
  it("keeps a queue per session", () => {
    const message = { id: "q1", mentions: [], text: "下一步" }
    updateQueuedMessages("a", (messages) => [...messages, message])

    expect(getQueuedMessages("a")).toEqual([message])
    expect(getQueuedMessages("b")).toEqual([])

    updateQueuedMessages("a", () => [])
    expect(getQueuedMessages("a")).toEqual([])
  })
})

describe("advanceQueueDrain", () => {
  it("sends once when a turn settles", () => {
    const first = advanceQueueDrain(running, settled)

    expect(first.shouldSend).toBe(true)
    expect(advanceQueueDrain(first.state, settled).shouldSend).toBe(false)
  })

  it("holds the queue after a stop, then resumes with the next turn", () => {
    const stopped = advanceQueueDrain({ ...running, isHeld: true }, settled)

    expect(stopped.shouldSend).toBe(false)
    expect(advanceQueueDrain(stopped.state, settled).shouldSend).toBe(false)

    const nextTurn = advanceQueueDrain(stopped.state, {
      ...settled,
      isReady: false
    })

    expect(advanceQueueDrain(nextTurn.state, settled).shouldSend).toBe(true)
  })

  it("does not take a session switch for a settled turn", () => {
    const switched = advanceQueueDrain(running, { ...settled, sessionId: "b" })

    expect(switched.shouldSend).toBe(false)
    expect(
      advanceQueueDrain(switched.state, { ...settled, sessionId: "b" })
        .shouldSend
    ).toBe(false)
  })

  it("waits for an open row editor before sending", () => {
    const editing = advanceQueueDrain(running, { ...settled, isEditing: true })

    expect(editing.shouldSend).toBe(false)
    expect(advanceQueueDrain(editing.state, settled).shouldSend).toBe(true)
  })

  it("does not send after editing when the turn was stopped", () => {
    const editing = advanceQueueDrain(
      { ...running, isHeld: true },
      { ...settled, isEditing: true }
    )

    expect(advanceQueueDrain(editing.state, settled).shouldSend).toBe(false)
  })
})
