import { useI18n } from "@etyon/i18n/react"
import type { ChatMessageActions as ChatMessageActionsVisibility } from "@etyon/rpc"
import { cn } from "@etyon/ui/lib/utils"
import { ChatMessage, ChatMessageActions } from "@heroui-pro/react"
import { Tooltip } from "@heroui/react"
import { PencilEdit02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { useCallback, useEffect, useState } from "react"
import type { ReactNode } from "react"

import { getMessageActionsVisibilityClassName } from "@/renderer/lib/chat/message-appearance"
import { MOTION_TRANSITION_FAST_CLASS } from "@/renderer/lib/motion"

const COPY_FEEDBACK_RESET_MS = 1600
const MESSAGE_ACTION_CLASS_NAME =
  "size-7 min-w-7 text-muted-foreground hover:text-foreground"

type ResponseAction = "bad" | "good" | null
type MessageActionKind = "bad" | "copy" | "edit" | "good" | "regenerate"

const ASSISTANT_MESSAGE_ACTIONS = [
  "copy",
  "good",
  "bad",
  "regenerate"
] satisfies MessageActionKind[]
const USER_MESSAGE_ACTIONS = [
  "copy",
  "regenerate",
  "edit"
] satisfies MessageActionKind[]

// The `tooltip` prop of the HeroUI Pro actions wraps the button in
// `Tooltip.Trigger`, which adds an unnamed tab stop in front of it.
const MessageActionTooltip = ({
  children,
  label
}: {
  children: ReactNode
  label?: string
}) => (
  <Tooltip delay={0}>
    {children}
    {label ? <Tooltip.Content>{label}</Tooltip.Content> : null}
  </Tooltip>
)

export const MessageActions = ({
  align = "start",
  actions = ASSISTANT_MESSAGE_ACTIONS,
  isRegenerating = false,
  onEdit,
  messageText,
  onRegenerate,
  visibility = "hover"
}: {
  actions?: readonly MessageActionKind[]
  align?: "end" | "start"
  isRegenerating?: boolean
  onEdit?: () => void
  messageText: string
  onRegenerate: () => void
  visibility?: ChatMessageActionsVisibility
}) => {
  const { t } = useI18n({ keyPrefix: "chat.messageActions" })
  const [copied, setCopied] = useState(false)
  const [responseAction, setResponseAction] = useState<ResponseAction>(null)

  useEffect(() => {
    if (!copied) {
      return
    }

    const timeoutId = window.setTimeout(() => {
      setCopied(false)
    }, COPY_FEEDBACK_RESET_MS)

    return () => {
      window.clearTimeout(timeoutId)
    }
  }, [copied])

  const copyMessageText = useCallback(async (copyText: string) => {
    try {
      await navigator.clipboard.writeText(copyText)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }, [])

  const handleCopy = useCallback(() => {
    const copyText = messageText.trim()

    if (!copyText || !navigator.clipboard) {
      return
    }

    void copyMessageText(copyText)
  }, [copyMessageText, messageText])

  const handleBadResponse = useCallback(() => {
    setResponseAction((currentAction) =>
      currentAction === "bad" ? null : "bad"
    )
  }, [])

  const handleGoodResponse = useCallback(() => {
    setResponseAction((currentAction) =>
      currentAction === "good" ? null : "good"
    )
  }, [])

  return (
    <ChatMessageActions
      aria-label={t("label")}
      className={cn(
        "mt-1.5 flex h-8 items-center gap-0.5 px-1 transition-opacity",
        getMessageActionsVisibilityClassName(visibility),
        MOTION_TRANSITION_FAST_CLASS,
        align === "end" && "justify-end"
      )}
      role="toolbar"
    >
      {actions.map((action) => {
        if (action === "copy") {
          return (
            <MessageActionTooltip
              key={action}
              label={copied ? t("copied") : t("copy")}
            >
              <ChatMessageActions.Copy
                aria-label={copied ? t("copied") : t("copy")}
                className={MESSAGE_ACTION_CLASS_NAME}
                isCopied={copied}
                onPress={handleCopy}
                type="button"
              />
            </MessageActionTooltip>
          )
        }

        if (action === "good") {
          return (
            <MessageActionTooltip key={action} label={t("goodResponse")}>
              <ChatMessageActions.ThumbsUp
                aria-label={t("goodResponse")}
                aria-pressed={responseAction === "good"}
                className={cn(
                  MESSAGE_ACTION_CLASS_NAME,
                  responseAction === "good" && "text-foreground"
                )}
                onPress={handleGoodResponse}
                type="button"
                variant={responseAction === "good" ? "secondary" : "ghost"}
              />
            </MessageActionTooltip>
          )
        }

        if (action === "bad") {
          return (
            <MessageActionTooltip key={action} label={t("badResponse")}>
              <ChatMessageActions.ThumbsDown
                aria-label={t("badResponse")}
                aria-pressed={responseAction === "bad"}
                className={cn(
                  MESSAGE_ACTION_CLASS_NAME,
                  responseAction === "bad" && "text-foreground"
                )}
                onPress={handleBadResponse}
                type="button"
                variant={responseAction === "bad" ? "secondary" : "ghost"}
              />
            </MessageActionTooltip>
          )
        }

        if (action === "edit") {
          return (
            <MessageActionTooltip
              key={action}
              label={!onEdit || isRegenerating ? undefined : t("edit")}
            >
              <ChatMessage.Action
                aria-label={t("edit")}
                className={MESSAGE_ACTION_CLASS_NAME}
                isDisabled={!onEdit || isRegenerating}
                onPress={() => onEdit?.()}
                type="button"
                variant="ghost"
              >
                <HugeiconsIcon
                  icon={PencilEdit02Icon}
                  size={15}
                  strokeWidth={2}
                />
              </ChatMessage.Action>
            </MessageActionTooltip>
          )
        }

        return (
          <MessageActionTooltip
            key={action}
            label={isRegenerating ? undefined : t("regenerate")}
          >
            <ChatMessageActions.Regenerate
              aria-label={t("regenerate")}
              className={MESSAGE_ACTION_CLASS_NAME}
              isDisabled={isRegenerating}
              onPress={onRegenerate}
              type="button"
            />
          </MessageActionTooltip>
        )
      })}
    </ChatMessageActions>
  )
}

export { ASSISTANT_MESSAGE_ACTIONS, USER_MESSAGE_ACTIONS }
