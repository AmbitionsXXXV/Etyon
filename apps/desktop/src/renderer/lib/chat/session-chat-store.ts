import { Chat } from "@ai-sdk/react"
import type { UIMessage } from "@ai-sdk/react"
import type { ChatMention } from "@etyon/rpc"
import type {
  ChatOnDataCallback,
  ChatOnFinishCallback,
  ChatRequestOptions,
  ChatTransport,
  FileUIPart
} from "ai"
import { useSyncExternalStore } from "react"

import {
  hasPendingToolApproval,
  shouldSendChatAutomatically
} from "@/renderer/lib/chat/auto-send"
import type { ChatMessageMetadata } from "@/renderer/lib/chat/message-metadata"
import { takeNextQueuedMessage } from "@/renderer/lib/chat/queued-message-store"
import {
  applySubagentApproval,
  applySubagentChunk,
  clearSubagents,
  setSubagentEnd,
  setSubagentStart
} from "@/renderer/lib/chat/subagent-stream-store"
import { clearTodos, setTodos } from "@/renderer/lib/chat/todo-store"
import {
  clearWorkflowProgress,
  setWorkflowProgress
} from "@/renderer/lib/chat/workflow-progress-store"
import {
  isChatRequestPhaseDataPart,
  isChatSubagentApprovalDataPart,
  isChatSubagentChunkDataPart,
  isChatSubagentEndDataPart,
  isChatSubagentStartDataPart,
  isChatTodoDataPart,
  isChatWorkflowProgressDataPart
} from "@/shared/chat/stream-data"
import type {
  ChatRequestPhase,
  ChatStreamDataTypes
} from "@/shared/chat/stream-data"

/**
 * The running chat of each session, outside React. `useChat` aborts a chat it
 * created itself as soon as the session is switched, which cancels the model
 * request; a chat held here keeps streaming, and keeps sending its queue, until
 * its work is done.
 */

export type ChatUiMessage = UIMessage<ChatMessageMetadata, ChatStreamDataTypes>

/** Live state of the running turn that is not part of the transcript. */
export interface ChatTurnState {
  requestPhase: ChatRequestPhase | null
  startedAt?: number
  /** Run id of the live todo checklist, kept across an approval pause. */
  todoRunId?: string
}

/** Callbacks the open session page keeps current; they outlive the page. */
export interface SessionChatHandlers {
  /** Request options for a queued message sent while the session is closed. */
  buildBackgroundRequestOptions: (mentions: ChatMention[]) => ChatRequestOptions
  loadPersistedMessages: () => Promise<ChatUiMessage[]>
  onFinish: () => void
}

export interface SessionChat {
  chat: Chat<ChatUiMessage>
  handlers: SessionChatHandlers | null
  isOpen: boolean
  /** The stored transcript holds everything this chat shows. */
  isSynced: boolean
  sessionId: string
  turn: ChatTurnState
}

const IDLE_TURN: ChatTurnState = { requestPhase: null }
// A stopped turn is stored just after the request ends, so its transcript is
// read again until the stopped reply shows up.
const STOPPED_TURN_READ_ATTEMPTS = 10
const STOPPED_TURN_READ_INTERVAL_MS = 200
const sessionChats = new Map<string, SessionChat>()
const turnListeners = new Set<() => void>()

const updateTurn = (
  sessionChat: SessionChat,
  update: Partial<ChatTurnState>
): void => {
  sessionChat.turn = { ...sessionChat.turn, ...update }

  for (const listener of turnListeners) {
    listener()
  }
}

const isRunning = ({ chat }: SessionChat): boolean =>
  chat.status === "submitted" || chat.status === "streaming"

/** Drops the turn's live todo checklist. */
export const releaseTodoRun = (sessionChat: SessionChat): void => {
  const { todoRunId } = sessionChat.turn

  if (todoRunId) {
    clearTodos(todoRunId)
    updateTurn(sessionChat, { todoRunId: undefined })
  }
}

export const sendPrompt = (
  chat: Chat<ChatUiMessage>,
  {
    files = [],
    mentions,
    text
  }: { files?: FileUIPart[]; mentions: ChatMention[]; text: string },
  options: ChatRequestOptions
): void => {
  const metadata = mentions.length > 0 ? { mentions } : undefined

  // `sendMessage`'s shorthand overloads are exclusive: text-only, files+text,
  // or files-only. Branch so each call matches one overload exactly.
  if (files.length === 0) {
    void chat.sendMessage({ metadata, text }, options)
    return
  }

  if (text.length > 0) {
    void chat.sendMessage({ files, metadata, text }, options)
    return
  }

  void chat.sendMessage({ files, metadata }, options)
}

const applyStreamData = (
  sessionChat: SessionChat,
  dataPart: Parameters<ChatOnDataCallback<ChatUiMessage>>[0]
): void => {
  if (isChatRequestPhaseDataPart(dataPart)) {
    updateTurn(sessionChat, { requestPhase: dataPart.data.phase })
  } else if (isChatWorkflowProgressDataPart(dataPart)) {
    setWorkflowProgress(dataPart.id, dataPart.data)
  } else if (isChatSubagentStartDataPart(dataPart)) {
    setSubagentStart(dataPart.data)
  } else if (isChatSubagentChunkDataPart(dataPart)) {
    applySubagentChunk(dataPart.data.childRunId, dataPart.data.chunk)
  } else if (isChatSubagentApprovalDataPart(dataPart)) {
    applySubagentApproval(dataPart.data)
  } else if (isChatSubagentEndDataPart(dataPart)) {
    setSubagentEnd(dataPart.data)
  } else if (isChatTodoDataPart(dataPart)) {
    setTodos(dataPart.data.runId, dataPart.data.todos)
    updateTurn(sessionChat, { todoRunId: dataPart.data.runId })
  }
}

/** Forgets a closed chat with nothing left to do; the next visit reloads it. */
const dropIfDone = (sessionChat: SessionChat): void => {
  const { isOpen, isSynced, sessionId } = sessionChat

  if (
    isOpen ||
    !isSynced ||
    isRunning(sessionChat) ||
    sessionChats.get(sessionId) !== sessionChat
  ) {
    return
  }

  releaseTodoRun(sessionChat)
  sessionChats.delete(sessionId)
}

const syncPersistedMessages = async (
  sessionChat: SessionChat,
  { isAbort }: { isAbort: boolean }
): Promise<void> => {
  const attempts = isAbort ? STOPPED_TURN_READ_ATTEMPTS : 1

  try {
    for (let attempt = 0; attempt < attempts; attempt += 1) {
      if (attempt > 0) {
        const { promise, resolve } = Promise.withResolvers<null>()

        setTimeout(resolve, STOPPED_TURN_READ_INTERVAL_MS, null)
        await promise
      }

      const messages = await sessionChat.handlers?.loadPersistedMessages()

      // A follow-up may already be running; its own finish syncs again.
      if (!messages || isRunning(sessionChat)) {
        return
      }

      if (!isAbort || messages.at(-1)?.metadata?.exitReason === "aborted") {
        sessionChat.chat.messages = messages
        sessionChat.isSynced = true
        return
      }
    }
  } catch {
    // Keep the live messages if persisted repair cannot be loaded.
  }
}

/** Sends a closed session's next queued message; false when there is none. */
const sendNextInBackground = ({
  chat,
  handlers,
  sessionId
}: SessionChat): boolean => {
  const isSettled =
    !hasPendingToolApproval(chat.messages.at(-1)) &&
    !shouldSendChatAutomatically({ messages: chat.messages })
  const nextMessage =
    isSettled && handlers ? takeNextQueuedMessage(sessionId) : undefined

  if (!nextMessage || !handlers) {
    return false
  }

  sendPrompt(
    chat,
    nextMessage,
    handlers.buildBackgroundRequestOptions(nextMessage.mentions)
  )

  return true
}

const finishTurn = async (
  sessionChat: SessionChat,
  {
    isAbort,
    isError,
    message
  }: Parameters<ChatOnFinishCallback<ChatUiMessage>>[0]
): Promise<void> => {
  const finishedInBackground = !sessionChat.isOpen

  sessionChat.isSynced = false
  updateTurn(sessionChat, { requestPhase: null, startedAt: undefined })

  // These stores are shared by all sessions, so leave them while another
  // session still streams into them.
  if (![...sessionChats.values()].some(isRunning)) {
    clearWorkflowProgress()
    clearSubagents()
  }

  // A stream segment also ends when it awaits a tool approval; keep the live
  // checklist across that pause so the composer strip stays visible until the
  // turn truly ends.
  if (isError || !hasPendingToolApproval(message)) {
    releaseTodoRun(sessionChat)
  }

  const sync = isError
    ? undefined
    : syncPersistedMessages(sessionChat, { isAbort })

  sessionChat.handlers?.onFinish()
  await sync

  const canSendNext =
    finishedInBackground &&
    !isAbort &&
    !isError &&
    !isRunning(sessionChat) &&
    sessionChats.get(sessionChat.sessionId) === sessionChat

  if (!canSendNext || !sendNextInBackground(sessionChat)) {
    dropIfDone(sessionChat)
  }
}

/**
 * The session's current chat, or a new one seeded with its transcript. Later
 * transcript loads never replace an existing chat.
 */
export const getSessionChat = ({
  initialMessages,
  sessionId,
  transport
}: {
  initialMessages: ChatUiMessage[]
  sessionId: string
  transport: ChatTransport<ChatUiMessage>
}): SessionChat => {
  const existing = sessionChats.get(sessionId)

  if (existing) {
    return existing
  }

  const sessionChat: SessionChat = {
    chat: new Chat<ChatUiMessage>({
      id: sessionId,
      messages: initialMessages,
      onData: (dataPart) => applyStreamData(sessionChat, dataPart),
      onFinish: (event) => {
        void finishTurn(sessionChat, event)
      },
      sendAutomaticallyWhen: shouldSendChatAutomatically,
      transport: {
        reconnectToStream: (options) => transport.reconnectToStream(options),
        sendMessages: (options) => {
          updateTurn(sessionChat, { startedAt: Date.now() })

          return transport.sendMessages(options)
        }
      }
    }),
    handlers: null,
    isOpen: false,
    isSynced: true,
    sessionId,
    turn: IDLE_TURN
  }

  sessionChats.set(sessionId, sessionChat)

  return sessionChat
}

/**
 * Marks the session as on screen. Closing it keeps a running chat alive and
 * drops an idle one, so the next visit reloads the transcript.
 */
export const openSessionChat = (sessionChat: SessionChat): (() => void) => {
  const { sessionId } = sessionChat

  sessionChats.set(sessionId, sessionChat)
  sessionChat.isOpen = true

  return () => {
    sessionChat.isOpen = false
    dropIfDone(sessionChat)
  }
}

export const setSessionChatHandlers = (
  sessionChat: SessionChat,
  handlers: SessionChatHandlers
): void => {
  sessionChat.handlers = handlers
}

/** Stops chats whose session was archived or removed. */
export const stopSessionChatsExcept = (
  activeSessionIds: readonly string[]
): void => {
  for (const [sessionId, { chat }] of sessionChats) {
    if (!activeSessionIds.includes(sessionId)) {
      sessionChats.delete(sessionId)
      void chat.stop()
    }
  }
}

const subscribeToTurns = (listener: () => void): (() => void) => {
  turnListeners.add(listener)

  return () => {
    turnListeners.delete(listener)
  }
}

export const useChatTurn = (sessionChat: SessionChat): ChatTurnState => {
  const getSnapshot = (): ChatTurnState => sessionChat.turn

  return useSyncExternalStore(subscribeToTurns, getSnapshot, getSnapshot)
}
