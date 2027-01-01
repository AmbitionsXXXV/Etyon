import type { ChatTransport, UIMessageChunk } from "ai"
import { afterEach, describe, expect, it, vi } from "vite-plus/test"

import {
  getQueuedMessages,
  updateQueuedMessages
} from "@/renderer/lib/chat/queued-message-store"
import {
  getSessionChat,
  openSessionChat,
  sendPrompt,
  stopSessionChatsExcept
} from "@/renderer/lib/chat/session-chat-store"
import type {
  ChatUiMessage,
  SessionChat
} from "@/renderer/lib/chat/session-chat-store"
import { getTodosSnapshot } from "@/renderer/lib/chat/todo-store"

type SendOptions = Parameters<ChatTransport<ChatUiMessage>["sendMessages"]>[0]

interface Request {
  options: SendOptions
  stream: ReadableStreamDefaultController<UIMessageChunk>
}

const createTransport = () => {
  const requests: Request[] = []
  const transport: ChatTransport<ChatUiMessage> = {
    reconnectToStream: () => Promise.resolve(null),
    sendMessages: (options) =>
      Promise.resolve(
        new ReadableStream<UIMessageChunk>({
          start: (stream) => {
            requests.push({ options, stream })
          }
        })
      )
  }

  return { requests, transport }
}

const startReply = ({ stream }: Request, id: string): void => {
  stream.enqueue({ messageId: id, type: "start" })
  stream.enqueue({ id: "text", type: "text-start" })
  stream.enqueue({ delta: "first ", id: "text", type: "text-delta" })
}

const finishReply = ({ stream }: Request): void => {
  stream.enqueue({ delta: "last", id: "text", type: "text-delta" })
  stream.enqueue({ id: "text", type: "text-end" })
  stream.enqueue({ type: "finish" })
  stream.close()
}

const getText = ({ chat }: SessionChat): string =>
  (chat.messages.at(-1)?.parts ?? [])
    .map((part) => (part.type === "text" ? part.text : ""))
    .join("")

const queueMessages = (sessionId: string, ...texts: string[]): void => {
  updateQueuedMessages(sessionId, () =>
    texts.map((text) => ({ id: text, mentions: [], text }))
  )
}

const setup = (
  sessionId = "session-a",
  createdTransport = createTransport()
) => {
  const { requests, transport } = createdTransport
  const getChat = (): SessionChat =>
    getSessionChat({ initialMessages: [], sessionId, transport })
  const sessionChat = getChat()
  const close = openSessionChat(sessionChat)

  sessionChat.handlers = {
    buildBackgroundRequestOptions: () => ({ body: { from: "background" } }),
    loadPersistedMessages: () => Promise.resolve(sessionChat.chat.messages),
    onFinish: vi.fn()
  }

  return { close, getChat, requests, sessionChat }
}

const startTurn = async ({
  requests,
  sessionChat
}: Pick<ReturnType<typeof setup>, "requests" | "sessionChat">) => {
  const index = requests.length

  sendPrompt(sessionChat.chat, { mentions: [], text: "question" }, {})
  await vi.waitFor(() => expect(requests).toHaveLength(index + 1))
  startReply(requests[index], `reply-${index}`)
  await vi.waitFor(() => expect(getText(sessionChat)).toBe("first "))

  return requests[index]
}

describe("session chat store", () => {
  afterEach(() => {
    stopSessionChatsExcept([])
    updateQueuedMessages("session-a", () => [])
  })

  it("keeps a turn running while its session is closed", async () => {
    const session = setup()
    const request = await startTurn(session)
    const { startedAt } = session.sessionChat.turn

    session.close()

    expect(request.options.abortSignal?.aborted).toBe(false)
    expect(session.getChat()).toBe(session.sessionChat)

    openSessionChat(session.sessionChat)
    expect(session.sessionChat.turn.startedAt).toBe(startedAt)
    finishReply(request)
    await vi.waitFor(() =>
      expect(session.sessionChat.chat.status).toBe("ready")
    )

    expect(getText(session.sessionChat)).toBe("first last")
    expect(session.sessionChat.turn.startedAt).toBeUndefined()
  })

  it("sends the queue in order after a closed session's turn ends", async () => {
    const session = setup()
    const first = await startTurn(session)
    queueMessages("session-a", "second", "third")

    session.close()
    finishReply(first)
    await vi.waitFor(() => expect(session.requests).toHaveLength(2))

    expect(session.requests[1].options.body).toEqual({ from: "background" })
    expect(getText(session.sessionChat)).toBe("second")
    expect(getQueuedMessages("session-a").map(({ text }) => text)).toEqual([
      "third"
    ])

    startReply(session.requests[1], "reply-second")
    finishReply(session.requests[1])
    await vi.waitFor(() => expect(session.requests).toHaveLength(3))
    expect(getText(session.sessionChat)).toBe("third")

    startReply(session.requests[2], "reply-third")
    finishReply(session.requests[2])
    // Nothing is left to do, so the next visit starts from the transcript.
    await vi.waitFor(() =>
      expect(session.getChat()).not.toBe(session.sessionChat)
    )
  })

  it("leaves the queue to the page while the session is open", async () => {
    const session = setup()
    const request = await startTurn(session)
    queueMessages("session-a", "second")

    finishReply(request)
    await vi.waitFor(() =>
      expect(session.sessionChat.handlers?.onFinish).toHaveBeenCalledOnce()
    )
    await Promise.resolve()

    expect(getQueuedMessages("session-a")).toHaveLength(1)
  })

  it("keeps the stopped reply and the queue when the user leaves", async () => {
    const session = setup()
    await startTurn(session)
    queueMessages("session-a", "second")
    const [question, reply] = session.sessionChat.chat.messages
    const loadPersistedMessages = vi
      .fn<() => Promise<ChatUiMessage[]>>()
      // The stopped reply is not stored yet on the first read.
      .mockResolvedValueOnce([question])
      .mockResolvedValue([
        question,
        { ...reply, metadata: { exitReason: "aborted" } }
      ])
    session.sessionChat.handlers = {
      buildBackgroundRequestOptions: () => ({}),
      loadPersistedMessages,
      onFinish: vi.fn()
    }

    void session.sessionChat.chat.stop()
    await vi.waitFor(() => expect(loadPersistedMessages).toHaveBeenCalled())
    session.close()

    expect(session.getChat()).toBe(session.sessionChat)
    expect(getText(session.sessionChat)).toBe("first ")

    await vi.waitFor(() =>
      expect(session.getChat()).not.toBe(session.sessionChat)
    )
    expect(loadPersistedMessages).toHaveBeenCalledTimes(2)
    expect(getText(session.sessionChat)).toBe("first ")
    expect(session.requests).toHaveLength(1)
    expect(getQueuedMessages("session-a")).toHaveLength(1)
  })

  it("holds the queue while a closed session awaits an approval", async () => {
    const session = setup()
    const { stream } = await startTurn(session)
    queueMessages("session-a", "second")

    session.close()
    stream.enqueue({
      input: {},
      toolCallId: "call",
      toolName: "bash",
      type: "tool-input-available"
    })
    stream.enqueue({
      approvalId: "approval",
      toolCallId: "call",
      type: "tool-approval-request"
    })
    stream.enqueue({ type: "finish" })
    stream.close()
    await vi.waitFor(() =>
      expect(session.getChat()).not.toBe(session.sessionChat)
    )

    expect(session.requests).toHaveLength(1)
    expect(getQueuedMessages("session-a")).toHaveLength(1)
  })

  it("keeps a failed turn and its queue for the next visit", async () => {
    const session = setup()
    const { stream } = await startTurn(session)
    queueMessages("session-a", "second")

    session.close()
    stream.error(new Error("model failed"))
    await vi.waitFor(() =>
      expect(session.sessionChat.handlers?.onFinish).toHaveBeenCalledOnce()
    )

    expect(session.getChat()).toBe(session.sessionChat)
    expect(session.getChat().chat.error?.message).toBe("model failed")
    expect(getQueuedMessages("session-a")).toHaveLength(1)
  })

  it("drops an idle chat on close", () => {
    const session = setup()

    session.close()

    expect(session.getChat()).not.toBe(session.sessionChat)
  })

  it("stops the turn of an archived session", async () => {
    const session = setup()
    const request = await startTurn(session)
    queueMessages("session-a", "second")

    session.close()
    stopSessionChatsExcept(["session-b"])

    expect(request.options.abortSignal?.aborted).toBe(true)
    await vi.waitFor(() =>
      expect(session.sessionChat.handlers?.onFinish).toHaveBeenCalledOnce()
    )
    expect(session.requests).toHaveLength(1)
  })

  it("keeps one session's checklist when another session finishes", async () => {
    const first = setup("session-a")
    const second = setup("session-b")
    const running = await startTurn(first)
    const finishing = await startTurn(second)

    for (const [runId, { stream }] of [
      ["run-a", running],
      ["run-b", finishing]
    ] as const) {
      stream.enqueue({
        data: { runId, todos: [] },
        transient: true,
        type: "data-todo"
      })
    }
    await vi.waitFor(() => expect(getTodosSnapshot("run-b")).toBeDefined())
    finishReply(finishing)
    await vi.waitFor(() => expect(getTodosSnapshot("run-b")).toBeUndefined())

    expect(getTodosSnapshot("run-a")).toBeDefined()
    expect(first.sessionChat.turn.todoRunId).toBe("run-a")
  })
})
