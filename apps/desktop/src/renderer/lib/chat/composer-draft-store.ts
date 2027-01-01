import type { ComposerAttachment } from "@/renderer/lib/chat/attachments"
import { extractPromptEditorPayload } from "@/renderer/lib/chat/prompt-input"
import type { PromptEditorJsonNode } from "@/renderer/lib/chat/prompt-input"
import { isRecord } from "@/renderer/lib/utils"

/**
 * One unsent composer draft per chat session, outside React so it survives
 * switching sessions. The text is mirrored to localStorage so a restart keeps
 * it; images stay in memory because their data URLs would exhaust the quota.
 */

const STORAGE_PREFIX = "etyon:composer-draft:"
const EMPTY_ATTACHMENTS: ComposerAttachment[] = []
const contents = new Map<string, PromptEditorJsonNode | null>()
const attachmentsBySession = new Map<string, ComposerAttachment[]>()

const isEditorDocument = (value: unknown): value is PromptEditorJsonNode =>
  isRecord(value) && value.type === "doc"

const readStored = (sessionId: string): PromptEditorJsonNode | null => {
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${sessionId}`)
    const parsed: unknown = raw ? JSON.parse(raw) : null

    return isEditorDocument(parsed) ? parsed : null
  } catch {
    return null
  }
}

export const getDraftContent = (
  sessionId: string
): PromptEditorJsonNode | null => {
  const cached = contents.get(sessionId)

  if (cached !== undefined) {
    return cached
  }

  const stored = readStored(sessionId)
  contents.set(sessionId, stored)

  return stored
}

export const saveDraftContent = (
  sessionId: string,
  content: PromptEditorJsonNode
): void => {
  const { mentions, text } = extractPromptEditorPayload(content)
  const draft = text.trim() === "" && mentions.length === 0 ? null : content
  const storageKey = `${STORAGE_PREFIX}${sessionId}`
  contents.set(sessionId, draft)

  try {
    if (draft) {
      window.localStorage.setItem(storageKey, JSON.stringify(draft))
    } else {
      window.localStorage.removeItem(storageKey)
    }
  } catch {
    // Keep the in-memory draft; only persistence is lost.
  }
}

export const getDraftAttachments = (sessionId: string): ComposerAttachment[] =>
  attachmentsBySession.get(sessionId) ?? EMPTY_ATTACHMENTS

// Screen captures have their own per-session staging store, which puts them
// back into the composer; keeping them here too would restore them twice.
export const saveDraftAttachments = (
  sessionId: string,
  attachments: ComposerAttachment[]
): void => {
  const uploads = attachments.filter((entry) => entry.kind !== "screen-capture")

  if (uploads.length > 0) {
    attachmentsBySession.set(sessionId, uploads)
  } else {
    attachmentsBySession.delete(sessionId)
  }
}

export const clearDraft = (sessionId: string): void => {
  saveDraftContent(sessionId, { type: "doc" })
  attachmentsBySession.delete(sessionId)
}
