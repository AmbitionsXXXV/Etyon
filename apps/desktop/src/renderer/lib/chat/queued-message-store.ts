import { useSyncExternalStore } from "react"

import { EMPTY_QUEUED_PROMPT_MESSAGES } from "@/renderer/lib/chat/prompt-input"
import type { QueuedPromptMessage } from "@/renderer/lib/chat/prompt-input"

/** Queued follow-ups per chat session, kept while another session is open. */

const queues = new Map<string, QueuedPromptMessage[]>()
const listeners = new Set<() => void>()

export const getQueuedMessages = (sessionId: string): QueuedPromptMessage[] =>
  queues.get(sessionId) ?? EMPTY_QUEUED_PROMPT_MESSAGES

export const updateQueuedMessages = (
  sessionId: string,
  update: (messages: QueuedPromptMessage[]) => QueuedPromptMessage[]
): void => {
  const next = update(getQueuedMessages(sessionId))

  if (next.length > 0) {
    queues.set(sessionId, next)
  } else {
    queues.delete(sessionId)
  }

  for (const listener of listeners) {
    listener()
  }
}

export const takeNextQueuedMessage = (
  sessionId: string
): QueuedPromptMessage | undefined => {
  const [nextMessage] = getQueuedMessages(sessionId)

  if (nextMessage) {
    updateQueuedMessages(sessionId, (messages) => messages.slice(1))
  }

  return nextMessage
}

const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener)

  return () => {
    listeners.delete(listener)
  }
}

export const useQueuedMessages = (sessionId: string): QueuedPromptMessage[] => {
  const getSnapshot = (): QueuedPromptMessage[] => getQueuedMessages(sessionId)

  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

export interface QueueDrainState {
  /** The user stopped the turn: its settling must not send the queue. */
  isHeld: boolean
  /** A turn settled and its follow-up has not been sent yet. */
  isOwed: boolean
  isReady: boolean
  sessionId: string
}

/**
 * Sends one queued message each time a turn settles. Switching sessions is not
 * a turn settling, a stopped turn keeps its queue, and an open row editor
 * postpones the send until the edit is done.
 */
export const advanceQueueDrain = (
  state: QueueDrainState,
  {
    isEditing,
    isReady,
    sessionId
  }: { isEditing: boolean; isReady: boolean; sessionId: string }
): { shouldSend: boolean; state: QueueDrainState } => {
  if (state.sessionId !== sessionId) {
    return {
      shouldSend: false,
      state: { isHeld: false, isOwed: false, isReady, sessionId }
    }
  }

  if (!isReady) {
    return {
      shouldSend: false,
      state: { ...state, isOwed: false, isReady }
    }
  }

  const hasSettled = !state.isReady
  const isOwed = hasSettled ? !state.isHeld : state.isOwed
  const shouldSend = isOwed && !isEditing

  return {
    shouldSend,
    state: {
      isHeld: hasSettled ? false : state.isHeld,
      isOwed: isOwed && !shouldSend,
      isReady,
      sessionId
    }
  }
}
