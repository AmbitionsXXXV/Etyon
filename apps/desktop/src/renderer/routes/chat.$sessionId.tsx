import { useChat } from "@ai-sdk/react"
import type { UIMessage } from "@ai-sdk/react"
import { useI18n } from "@etyon/i18n/react"
import type {
  AppSettings,
  ChatMention,
  ChatMessageActions as ChatMessageActionsVisibility,
  ChatMessageStyle,
  ChatUiMessage as PersistedChatUiMessage,
  ChatSessionSummary,
  GitProjectDiffOutput,
  ModelEffortSettings,
  ProjectSnapshotItem,
  PromptTemplate,
  StreamdownAnimation
} from "@etyon/rpc"
import { cn } from "@etyon/ui/lib/utils"
import { ChatMessage } from "@heroui-pro/react"
import { Resizable } from "@heroui-pro/react/resizable"
import type { PanelImperativeHandle } from "@heroui-pro/react/resizable"
import { Button, Chip, ScrollShadow, TextArea } from "@heroui/react"
import {
  ArrowDown02Icon,
  ArrowReloadHorizontalIcon,
  Cancel01Icon,
  PanelRightCloseIcon,
  PanelRightOpenIcon
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { useHotkey } from "@tanstack/react-hotkeys"
import { useDebouncedValue } from "@tanstack/react-pacer"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { createFileRoute, useNavigate } from "@tanstack/react-router"
import type { DefaultChatTransport, FileUIPart } from "ai"
import { getToolName, isToolUIPart } from "ai"
import { AnimatePresence, motion } from "motion/react"
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react"
import type { ReactNode, RefObject, UIEvent } from "react"
import { toast } from "sonner"
import { ThinkingOrb } from "thinking-orbs"

import { AgentRunInspector } from "@/renderer/components/chat/agent-run-inspector"
import { AssistantMessageTimeline } from "@/renderer/components/chat/assistant-message-timeline"
import type { InputToolResultHandler } from "@/renderer/components/chat/assistant-message-timeline"
import { CheckpointRestoreHost } from "@/renderer/components/chat/checkpoint-restore-host"
import { useComposerImageSkill } from "@/renderer/components/chat/composer-image-skill"
import type { ComposerImageSkill } from "@/renderer/components/chat/composer-image-skill"
import { useComposerVideoSkill } from "@/renderer/components/chat/composer-video-skill"
import { InvocationStatus } from "@/renderer/components/chat/invocation-status"
import {
  MessageActions,
  USER_MESSAGE_ACTIONS
} from "@/renderer/components/chat/message-actions"
import { MessageAttachmentImages } from "@/renderer/components/chat/message-attachment-images"
import { ModelSelector } from "@/renderer/components/chat/model-selector"
import { ProjectContextPanel } from "@/renderer/components/chat/project-context-panel"
import type { WorktreeSurfaces } from "@/renderer/components/chat/project-context-panel"
import { PromptInput } from "@/renderer/components/chat/prompt-input"
import { ChatSessionTurnIndicator } from "@/renderer/components/chat/session-turn-indicator"
import {
  BestOfNSurface,
  WorktreeRuntimeChip,
  WorktreesSurface
} from "@/renderer/components/chat/worktree-runtime-panel"
import { getChatTransport } from "@/renderer/lib/ai/transport"
import { collectPublishedArtifactRefs } from "@/renderer/lib/chat/artifact-panel"
import type { ChatArtifactRef } from "@/renderer/lib/chat/artifact-panel"
import {
  getAssistantBodyText,
  messageHasWorkSection
} from "@/renderer/lib/chat/assistant-message-timeline"
import { getImageFileParts } from "@/renderer/lib/chat/attachments"
import type { ComposerAttachment } from "@/renderer/lib/chat/attachments"
import { shouldSendChatAutomatically } from "@/renderer/lib/chat/auto-send"
import { respondToAssistantInputTool } from "@/renderer/lib/chat/input-tools-ui"
import {
  ASSISTANT_LIVE_STATUS_LABEL_KEY,
  getAssistantLiveStatusOrbState,
  resolveAssistantLiveStatus
} from "@/renderer/lib/chat/live-status"
import {
  CHAT_READING_COLUMN_CLASS_NAME,
  getChatMessageActions,
  getChatMessageStyle,
  getUserBubbleClassName,
  getUserMessageColumnClassName
} from "@/renderer/lib/chat/message-appearance"
import {
  formatWorkTime,
  parseChatMessageMetadata
} from "@/renderer/lib/chat/message-metadata"
import type { ChatMessageMetadata } from "@/renderer/lib/chat/message-metadata"
import { shouldSyncPersistedMessagesAfterFinish } from "@/renderer/lib/chat/message-persistence"
import { getToolInputCommand } from "@/renderer/lib/chat/message-tool-trace"
import type { ChatModelGroup } from "@/renderer/lib/chat/model-options"
import {
  buildAiSettingsWithDefaultModel,
  buildChatModelGroups,
  resolveChatModelValue
} from "@/renderer/lib/chat/model-options"
import {
  clearPanelSurfaceRequest,
  consumePanelOpenRequest,
  usePanelSurfaceRequest
} from "@/renderer/lib/chat/panel-open-request"
import { buildComposerPlanQueueProps } from "@/renderer/lib/chat/plan-queue"
import {
  formatProjectDiffCount,
  getProjectGitDiffInput,
  PROJECT_CHANGES_SCOPE_AGENT,
  shouldFetchProjectGitDiff
} from "@/renderer/lib/chat/project-context-panel"
import type { ProjectChangesScope } from "@/renderer/lib/chat/project-context-panel"
import {
  clearProjectPanelReveal,
  requestProjectPanelReveal,
  resolveProjectRelativePath,
  useProjectPanelRevealRequest
} from "@/renderer/lib/chat/project-panel-navigation"
import type {
  ProjectPanelRevealRequest,
  ProjectPanelRevealView
} from "@/renderer/lib/chat/project-panel-navigation"
import {
  editQueuedMessageText,
  filterPromptSkillMentionItems,
  filterPromptTemplateItems,
  getMentionDisplayName,
  getMentionTextValue,
  getMentionTokenTypeLabel,
  getMentionTitle,
  splitPromptTextByMentions
} from "@/renderer/lib/chat/prompt-input"
import type {
  PromptMentionTrigger,
  PromptSkillMentionItem,
  QueuedPromptMessage
} from "@/renderer/lib/chat/prompt-input"
import {
  advanceQueueDrain,
  getQueuedMessages,
  updateQueuedMessages,
  useQueuedMessages
} from "@/renderer/lib/chat/queued-message-store"
import type { QueueDrainState } from "@/renderer/lib/chat/queued-message-store"
import {
  consumeScreenAwarenessCapture,
  usePendingScreenAwarenessCaptures
} from "@/renderer/lib/chat/screen-awareness-capture-store"
import { getScreenAwarenessErrorKey } from "@/renderer/lib/chat/screen-awareness-copy"
import {
  buildChatSessionTurns,
  shouldShowSessionTurnIndicator
} from "@/renderer/lib/chat/session-turn-indicator"
import {
  closePanelTab,
  createPanelTab,
  EMPTY_SIDE_PANEL_TABS_STATE,
  focusPanelTab,
  getActivePanelTab,
  getPanelTabRuntimeSessionId,
  openPanelTab,
  PANEL_SURFACE_METADATA
} from "@/renderer/lib/chat/side-panel-tabs"
import type {
  ChatPanelTab,
  PanelTabId,
  PanelSurfaceKind,
  SidePanelTabsState
} from "@/renderer/lib/chat/side-panel-tabs"
import { getChatStreamdownAnimation } from "@/renderer/lib/chat/streamdown-settings"
import {
  applySubagentApproval,
  applySubagentChunk,
  clearSubagents,
  setSubagentEnd,
  setSubagentStart
} from "@/renderer/lib/chat/subagent-stream-store"
import { clearTodos, setTodos } from "@/renderer/lib/chat/todo-store"
import type { AssistantToolApprovalResponseOptions } from "@/renderer/lib/chat/tool-ui"
import {
  respondToAssistantToolApproval,
  upsertCommandApprovalRule
} from "@/renderer/lib/chat/tool-ui"
import {
  takeVideoEditRequest,
  usePendingVideoEdit
} from "@/renderer/lib/chat/video-edit-request"
import {
  clearWorkflowProgress,
  setWorkflowProgress
} from "@/renderer/lib/chat/workflow-progress-store"
import {
  MOTION_DURATION,
  MOTION_EASE,
  MOTION_RISE_IN,
  MOTION_RISE_PX,
  MOTION_SCALE_IN,
  MOTION_SLIDE_PX,
  MOTION_TRANSITION_FAST_CLASS,
  useEntranceGuard
} from "@/renderer/lib/motion"
import { orpc, rpcClient } from "@/renderer/lib/rpc"
import {
  CHAT_SESSIONS_STATUS_REFETCH_INTERVAL_MS,
  getChatSessionTitle,
  sortChatSessionsByUpdatedAt
} from "@/renderer/lib/sidebar/chat-sessions"
import { deriveCommandApprovalPattern } from "@/shared/agents/command-allowlist"
import { isInputRequiredToolPartType } from "@/shared/agents/input-tools"
import { getNextPermissionMode } from "@/shared/agents/permission-mode"
import type { AgentPermissionMode } from "@/shared/agents/permission-mode"
import {
  getChatAgentModeFromAgentsEnabled,
  getChatAgentModeToggleDisabled,
  getNextChatAgentMode
} from "@/shared/chat/agent-mode"
import type { ChatAgentMode } from "@/shared/chat/agent-mode"
import {
  estimateChatContextUsagePercent,
  getChatContextUsageSegments
} from "@/shared/chat/context-usage"
import type { ChatContextUsageSegment } from "@/shared/chat/context-usage"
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
import { isImageInputModel } from "@/shared/providers/image-input"
import { isImageOutputModel } from "@/shared/providers/image-output"
import { DEFAULT_MODEL_EFFORT } from "@/shared/providers/model-effort"
import type {
  AnthropicEffortLevel,
  EffortProviderId,
  OpenAiEffortLevel
} from "@/shared/providers/model-effort"

const formatContextWindowLabel = (value: number | undefined): string | null => {
  if (!value) {
    return null
  }

  if (value >= 1000) {
    return `${Math.round(value / 1000)}K`
  }

  return `${value}`
}

const isSelectedModelImageOutput = (
  modelGroups: ChatModelGroup[],
  selectedModelValue: string
): boolean => {
  const selectedOption = modelGroups
    .flatMap((group) => group.options)
    .find((option) => option.value === selectedModelValue)

  return selectedOption
    ? isImageOutputModel({
        capabilities: selectedOption.capabilities,
        id: selectedOption.id
      })
    : false
}

const isSelectedModelImageInput = (
  modelGroups: ChatModelGroup[],
  selectedModelValue: string
): boolean => {
  const selectedOption = modelGroups
    .flatMap((group) => group.options)
    .find((option) => option.value === selectedModelValue)

  return selectedOption
    ? isImageInputModel({
        capabilities: selectedOption.capabilities,
        id: selectedOption.id
      })
    : false
}

interface MentionQueryState {
  query: string
  trigger: PromptMentionTrigger
}

type ChatUiMessage = UIMessage<ChatMessageMetadata, ChatStreamDataTypes>
type ReasoningChatPart = Extract<
  ChatUiMessage["parts"][number],
  { type: "reasoning" }
>
type TextChatPart = Extract<ChatUiMessage["parts"][number], { type: "text" }>
type ChatToolPart = Extract<
  ChatUiMessage["parts"][number],
  { toolCallId: string }
>

const chatSessionsQueryOptions = orpc.chatSessions.list.queryOptions({})
const settingsQueryOptions = orpc.settings.get.queryOptions({})
const getChatSessionMessagesQueryOptions = (sessionId: string) =>
  orpc.chatSessions.listMessages.queryOptions({
    input: {
      sessionId
    }
  })
const MENTION_ITEM_LIMIT = 50
const MENTION_SEARCH_DEBOUNCE_WAIT_MS = 180
const MENTION_SKILL_ITEM_LIMIT = 20
const PROMPT_TEMPLATE_ITEM_LIMIT = 20
const NOOP_AGENT_MODE_CHANGE = (mode: ChatAgentMode): void => {
  void mode
}
const NOOP_PERMISSION_MODE_CHANGE = (mode: AgentPermissionMode): void => {
  void mode
}
const NOOP_PROMPT_SUBMIT = (): Promise<void> => Promise.resolve()
const MESSAGE_SCROLL_BOTTOM_THRESHOLD_PX = 48
const PROJECT_CONTEXT_PANEL_DEFAULT_SIZE = 48
// The chat column keeps enough width for the composer toolbar (mode pills +
// model select + actions) even when the project panel is dragged wide open.
const CHAT_MAIN_PANEL_MIN_SIZE = 26
const PROJECT_CONTEXT_PANEL_MAX_SIZE = 74
const PROJECT_CONTEXT_PANEL_MIN_SIZE = 22
const PROJECT_TREE_ITEM_LIMIT = 5000
const CHAT_LAYOUT_CLASS_NAME = "flex h-svh min-h-0 flex-1 overflow-hidden"
const CHAT_MESSAGES_SCROLL_CLASS_NAME =
  "h-full py-5 pr-2.5 [scrollbar-color:var(--border)_transparent] [scrollbar-width:thin] [&::-webkit-scrollbar]:w-2 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:border-2 [&::-webkit-scrollbar-thumb]:border-solid [&::-webkit-scrollbar-thumb]:border-transparent [&::-webkit-scrollbar-thumb]:bg-border [&::-webkit-scrollbar-thumb]:bg-clip-padding [&::-webkit-scrollbar-thumb:hover]:bg-muted-foreground/60 [&::-webkit-scrollbar-track]:bg-transparent"

const getChatMessagesScrollClassName = (
  isSessionTurnIndicatorVisible: boolean
): string =>
  cn(CHAT_MESSAGES_SCROLL_CLASS_NAME, isSessionTurnIndicatorVisible && "pl-16")

const useChatSessionTurnIndicatorVisibility = ({
  messages,
  scrollContainerRef,
  sessionId,
  turnCount
}: {
  messages: readonly ChatUiMessage[]
  scrollContainerRef: RefObject<HTMLDivElement | null>
  sessionId: string
  turnCount: number
}): boolean => {
  const [isVisible, setIsVisible] = useState(false)

  useEffect(() => {
    const scrollElement = scrollContainerRef.current

    if (!scrollElement) {
      setIsVisible(false)
      return
    }

    const updateVisibility = () => {
      setIsVisible(
        turnCount > 0 &&
          shouldShowSessionTurnIndicator(
            scrollElement.scrollHeight,
            scrollElement.clientHeight
          )
      )
    }
    const resizeObserver = new ResizeObserver(updateVisibility)

    resizeObserver.observe(scrollElement)
    if (scrollElement.firstElementChild) {
      resizeObserver.observe(scrollElement.firstElementChild)
    }
    updateVisibility()

    return () => resizeObserver.disconnect()
  }, [messages, scrollContainerRef, sessionId, turnCount])

  return isVisible
}

const getMessageText = (message: ChatUiMessage): string =>
  message.parts
    .filter((part): part is TextChatPart => part.type === "text")
    .map((part) => part.text)
    .join("")
    .trim()

const toChatSessionTurnSourceMessage = (message: ChatUiMessage) => ({
  id: message.id,
  role: message.role,
  text:
    message.role === "assistant"
      ? getAssistantBodyText(message)
      : getMessageText(message)
})

const toRuntimeChatMessage = (
  message: PersistedChatUiMessage
): ChatUiMessage => {
  const runtimeMessage = {
    id: message.id,
    parts: message.parts as ChatUiMessage["parts"],
    role: message.role
  }

  const metadata = parseChatMessageMetadata(message.metadata)

  if (metadata === undefined) {
    return runtimeMessage
  }

  return {
    ...runtimeMessage,
    metadata
  }
}

const InlineMentionToken = ({ mention }: { mention: ChatMention }) => {
  const { t } = useI18n()
  const tokenClassName =
    "mx-0.5 inline-flex max-w-full items-center gap-1.5 rounded-md bg-muted/80 px-1.5 py-1 align-baseline text-sm font-medium text-foreground ring-1 ring-border/70"
  const tokenBody = (
    <>
      <span className="grid h-5 min-w-5 place-items-center rounded-[4px] bg-foreground/15 px-1 text-[0.62rem] leading-none font-semibold text-muted-foreground uppercase">
        {getMentionTokenTypeLabel(mention)}
      </span>
      <span className="max-w-52 truncate group-hover:underline">
        {getMentionDisplayName(mention)}
      </span>
    </>
  )

  if (mention.kind === "file") {
    return (
      <button
        aria-label={t("chat.projectPanel.openFileWithPath", {
          path: mention.relativePath
        })}
        className={cn(
          tokenClassName,
          "group cursor-pointer transition-colors hover:bg-muted hover:ring-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        )}
        onClick={() =>
          requestProjectPanelReveal({
            path: mention.relativePath,
            view: "file"
          })
        }
        title={getMentionTitle(mention)}
        type="button"
      >
        {tokenBody}
      </button>
    )
  }

  return (
    <span className={tokenClassName} title={getMentionTitle(mention)}>
      {tokenBody}
    </span>
  )
}

const getMessageToolParts = (message: ChatUiMessage): ChatToolPart[] =>
  message.parts.filter((part): part is ChatToolPart =>
    isToolUIPart(part as never)
  )

// A run that ends awaiting tool approval — or suspended on an unanswered
// ask_user / propose_plan tool — reaches "ready" mid-turn; typed follow-ups must
// queue (not send) until the user responds, or the resume would carry a dangling
// tool_use the provider rejects. The input-required check mirrors auto-send's
// trailing-part rule: the suspended call is the message's last part.
const hasPendingToolApproval = (
  message: ChatUiMessage | undefined
): boolean => {
  if (message?.role !== "assistant") {
    return false
  }

  if (
    getMessageToolParts(message).some(
      (part) => part.state === "approval-requested"
    )
  ) {
    return true
  }

  const trailingPart = message.parts.at(-1)

  return (
    trailingPart !== undefined &&
    isToolUIPart(trailingPart as never) &&
    isInputRequiredToolPartType(trailingPart.type) &&
    (trailingPart as ChatToolPart).state === "input-available"
  )
}

const getMessageReasoningParts = (
  message: ChatUiMessage
): ReasoningChatPart[] =>
  message.parts.filter(
    (part): part is ReasoningChatPart => part.type === "reasoning"
  )

const MessageTextContent = ({
  mentions,
  messageId,
  text
}: {
  mentions: ChatMention[]
  messageId: string
  text: string
}) => {
  if (!text.trim()) {
    return null
  }

  const messageParts = splitPromptTextByMentions({
    mentions,
    text
  })

  return (
    <p className="whitespace-pre-wrap">
      {messageParts.map((part, index) =>
        part.type === "mention" ? (
          <InlineMentionToken
            key={`${messageId}-mention-${part.mention.kind}-${getMentionTextValue(part.mention)}-${index}`}
            mention={part.mention}
          />
        ) : (
          <span key={`${messageId}-text-${index}`}>{part.text}</span>
        )
      )}
    </p>
  )
}

const ChatErrorActionBar = ({
  errorMessage,
  isRegenerating,
  onDismiss,
  onRegenerate
}: {
  errorMessage: string
  isRegenerating: boolean
  onDismiss: () => void
  onRegenerate: () => void
}) => {
  const { t } = useI18n()

  return (
    <div className="flex justify-start">
      <div className="max-w-[78%] rounded-3xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-destructive">
        <p className="text-xs leading-5">{errorMessage}</p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button
            isDisabled={isRegenerating}
            onPress={onRegenerate}
            size="sm"
            type="button"
            variant="danger-soft"
          >
            <HugeiconsIcon icon={ArrowReloadHorizontalIcon} size={14} />
            {t("chat.error.regenerate")}
          </Button>
          <Button
            isDisabled={isRegenerating}
            onPress={onDismiss}
            size="sm"
            type="button"
            variant="ghost"
          >
            <HugeiconsIcon icon={Cancel01Icon} size={14} />
            {t("chat.error.dismiss")}
          </Button>
        </div>
      </div>
    </div>
  )
}

const ProjectContextTrigger = ({
  gitStatus,
  isOpen,
  onToggle
}: {
  gitStatus: ChatSessionSummary["gitStatus"]
  isOpen: boolean
  onToggle: () => void
}) => {
  const { t } = useI18n()
  const changedFileCount = gitStatus?.changedFileCount ?? 0

  return (
    <Button
      aria-label={t(
        isOpen ? "chat.projectPanel.closePanel" : "chat.projectPanel.openPanel"
      )}
      aria-pressed={isOpen}
      className="title-bar-no-drag relative shrink-0"
      isIconOnly
      onPress={onToggle}
      size="sm"
      type="button"
      variant={isOpen ? "secondary" : "outline"}
    >
      <HugeiconsIcon
        icon={isOpen ? PanelRightCloseIcon : PanelRightOpenIcon}
        size={15}
        strokeWidth={2}
      />
      {changedFileCount > 0 ? (
        <span className="absolute -top-1.5 -right-1.5 rounded-full bg-primary px-1.5 py-0.5 text-[10px] leading-none font-semibold text-primary-foreground tabular-nums">
          {formatProjectDiffCount(changedFileCount)}
        </span>
      ) : null}
    </Button>
  )
}

const ChatSessionHeader = ({
  isProjectContextOpen,
  onOpenWorktreeSurface,
  onToggleProjectContext,
  selectedSession,
  sessionTitle
}: {
  isProjectContextOpen: boolean
  onOpenWorktreeSurface?: (kind: "bestOfN" | "worktrees") => void
  onToggleProjectContext: () => void
  selectedSession: ChatSessionSummary
  sessionTitle: string
}) => (
  <div className="title-bar-drag flex shrink-0 items-center justify-between gap-4">
    <div className="min-w-0 space-y-2">
      <h1 className="truncate text-2xl font-semibold">{sessionTitle}</h1>
    </div>
    <div className="title-bar-no-drag flex shrink-0 items-center gap-2">
      {onOpenWorktreeSurface ? (
        <WorktreeRuntimeChip
          onOpenSurface={onOpenWorktreeSurface}
          sessionId={selectedSession.id}
        />
      ) : null}
      <ProjectContextTrigger
        gitStatus={selectedSession.gitStatus}
        isOpen={isProjectContextOpen}
        onToggle={onToggleProjectContext}
      />
    </div>
  </div>
)

// Carries its own horizontal centering: motion owns `transform` on this node,
// so the usual `-translate-x-1/2` cannot be left to Tailwind.
const SCROLL_TO_BOTTOM_MOTION = {
  animate: { opacity: 1, scale: 1, x: "-50%" },
  initial: { opacity: 0, scale: MOTION_SCALE_IN.initial.scale, x: "-50%" },
  transition: MOTION_SCALE_IN.transition
}

// Expanding the side panel is covered by its content, never by its width.
const PANEL_CONTENT_VARIANTS = {
  closed: { opacity: 0, x: MOTION_SLIDE_PX },
  open: { opacity: 1, x: 0 }
}

// Same choreography minus the travel, for the browser tab: a transform on an
// ancestor of the native view's host moves the view with it.
const PANEL_CONTENT_FADE_VARIANTS = {
  closed: { opacity: 0, x: 0 },
  open: { opacity: 1, x: 0 }
}

const PANEL_CONTENT_TRANSITION = {
  duration: MOTION_DURATION.gentle,
  ease: MOTION_EASE
}

// The rail lives beside the resizable area, so it may travel; it slides in from
// the edge it is docked to and reverses on the way out.
const COLLAPSED_RAIL_MOTION = {
  animate: { opacity: 1, x: 0 },
  exit: { opacity: 0, x: MOTION_RISE_PX },
  initial: { opacity: 0, x: MOTION_RISE_PX },
  transition: { duration: MOTION_DURATION.base, ease: MOTION_EASE }
}

// One beat on the count itself, so a changed badge is noticed without the rail
// around it moving.
const RAIL_BADGE_MOTION = {
  animate: { scale: 1 },
  initial: { scale: 0.9 },
  transition: { duration: MOTION_DURATION.fast, ease: MOTION_EASE }
}

/**
 * Collapsed mirror of the open tab strip: same surfaces, same order, one click
 * to expand and focus. It disappears entirely when nothing is open, leaving the
 * header trigger as the only way back in.
 */
const ProjectContextCollapsedToolbar = ({
  activeTabId,
  changedFileCount,
  onFocusTab,
  openTabs
}: {
  activeTabId: PanelTabId | null
  changedFileCount: number
  onFocusTab: (id: PanelTabId) => void
  openTabs: readonly ChatPanelTab[]
}) => {
  const { t } = useI18n()

  return (
    <motion.aside
      animate={COLLAPSED_RAIL_MOTION.animate}
      className="flex h-full w-18 shrink-0 items-start justify-center px-3 py-6"
      exit={COLLAPSED_RAIL_MOTION.exit}
      initial={COLLAPSED_RAIL_MOTION.initial}
      transition={COLLAPSED_RAIL_MOTION.transition}
    >
      <div className="flex max-h-full [scrollbar-width:none] flex-col items-center gap-2 overflow-y-auto rounded-full border border-border bg-card/70 p-2 shadow-sm [&::-webkit-scrollbar]:hidden">
        {openTabs.map((tab) => {
          const { badge, icon, labelKey } = PANEL_SURFACE_METADATA[tab.kind]
          const hasSibling = openTabs.some(
            (candidate) =>
              candidate.id !== tab.id && candidate.kind === tab.kind
          )
          const label = `${t(labelKey)}${hasSibling ? ` ${tab.instance}` : ""}`
          const isSelected = activeTabId === tab.id
          const showBadge = badge === "changedFileCount" && changedFileCount > 0

          return (
            <button
              aria-label={label}
              className={cn(
                "relative grid size-9 place-items-center rounded-full border-0 bg-transparent p-0 text-muted-foreground outline-none transition-[background-color,color] hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
                MOTION_TRANSITION_FAST_CLASS,
                isSelected && "bg-primary/12 text-primary"
              )}
              key={tab.id}
              onClick={() => onFocusTab(tab.id)}
              title={label}
              type="button"
            >
              <HugeiconsIcon icon={icon} size={19} strokeWidth={2} />
              {hasSibling ? (
                <span className="absolute -right-1 -bottom-1 grid size-4 place-items-center rounded-full bg-card text-[9px] font-semibold text-foreground ring-1 ring-border">
                  {tab.instance}
                </span>
              ) : null}
              {showBadge ? (
                <motion.span
                  animate={RAIL_BADGE_MOTION.animate}
                  className="absolute -top-1.5 -right-1.5 rounded-full bg-primary px-1.5 py-0.5 text-[10px] leading-none font-semibold text-primary-foreground tabular-nums"
                  initial={RAIL_BADGE_MOTION.initial}
                  key={changedFileCount}
                  transition={RAIL_BADGE_MOTION.transition}
                >
                  {formatProjectDiffCount(changedFileCount)}
                </motion.span>
              ) : null}
            </button>
          )
        })}
      </div>
    </motion.aside>
  )
}

const ChatProjectContextLayout = ({
  activeArtifact = null,
  activeTabId,
  children,
  gitDiff,
  gitDiffScope,
  isDiffLoading,
  isOpen,
  isTreeLoading,
  onCloseTab,
  onCreateTab,
  onFocusTab,
  onOpenChange,
  onGitDiffScopeChange,
  onOpenTab,
  onRefresh,
  openTabs,
  projectItems,
  selectedSession,
  worktreeSurfaces
}: {
  activeArtifact?: ChatArtifactRef | null
  activeTabId: PanelTabId | null
  children: ReactNode
  gitDiff?: GitProjectDiffOutput
  gitDiffScope: ProjectChangesScope
  isDiffLoading: boolean
  isOpen: boolean
  isTreeLoading: boolean
  onCloseTab: (id: PanelTabId) => void
  onCreateTab: (kind: PanelSurfaceKind) => void
  onFocusTab: (id: PanelTabId) => void
  onOpenChange: (isOpen: boolean) => void
  onGitDiffScopeChange: (scope: ProjectChangesScope) => void
  onOpenTab: (kind: PanelSurfaceKind) => void
  onRefresh: () => void
  openTabs: readonly ChatPanelTab[]
  projectItems: ProjectSnapshotItem[]
  selectedSession: ChatSessionSummary
  worktreeSurfaces?: WorktreeSurfaces
}) => {
  const { t } = useI18n()
  const projectContextPanelRef = useRef<PanelImperativeHandle | null>(null)
  const changedFileCount = selectedSession.gitStatus?.changedFileCount ?? 0
  const activeTab = openTabs.find((tab) => tab.id === activeTabId) ?? null
  // The browser tab's page is a native view composited over the renderer, so it
  // cannot be hidden by CSS. Collapsing the panel keeps `BrowserPanel` mounted
  // (the Resizable panel only gets `hidden`), so visibility has to be derived
  // here and pushed down; closing the tab unmounts it outright, which the
  // component's own cleanup covers.
  const isBrowserSurfaceVisible = isOpen

  useEffect(() => {
    const projectContextPanel = projectContextPanelRef.current

    if (!projectContextPanel) {
      return
    }

    if (!isOpen) {
      projectContextPanel.collapse()
      return
    }

    projectContextPanel.expand()

    if (
      projectContextPanel.getSize().asPercentage <
      PROJECT_CONTEXT_PANEL_MIN_SIZE
    ) {
      projectContextPanel.resize(PROJECT_CONTEXT_PANEL_DEFAULT_SIZE)
    }
  }, [isOpen])

  const revealRequest = useProjectPanelRevealRequest()
  const [revealTarget, setRevealTarget] =
    useState<ProjectPanelRevealRequest | null>(null)
  const handledRevealIdRef = useRef<number | null>(null)

  useEffect(() => {
    setRevealTarget(null)
    handledRevealIdRef.current = null
  }, [selectedSession.id])

  // A reveal request from anywhere in the chat flow opens the panel, switches to
  // the resolved tab, and hands the resolved (project-relative) target down for
  // the sub-panels to select/scroll. Paths outside the project are ignored.
  useEffect(() => {
    if (
      !revealRequest ||
      revealRequest.requestId === handledRevealIdRef.current
    ) {
      return
    }

    handledRevealIdRef.current = revealRequest.requestId

    const relativePath = resolveProjectRelativePath({
      path: revealRequest.path,
      projectPath: selectedSession.projectPath
    })

    if (relativePath === null) {
      clearProjectPanelReveal()
      return
    }

    const changedFiles = selectedSession.gitStatus?.files
    const isChangedFile =
      changedFiles?.some(
        (file) => file.path === relativePath && file.status !== "ignored"
      ) ?? false
    // Honor a diff request only when the Changes tab can know the file; fall back
    // to the read-only viewer otherwise (e.g. an edit whose diff is not tracked).
    const resolvedView: ProjectPanelRevealView =
      revealRequest.view === "diff" &&
      (changedFiles === undefined || isChangedFile)
        ? "diff"
        : "file"

    // The target tab may not exist yet, so open it before handing the reveal
    // down; the sub-panels consume `revealTarget` after they mount.
    onOpenTab(resolvedView === "diff" ? "changes" : "files")
    onOpenChange(true)
    setRevealTarget({
      path: relativePath,
      requestId: revealRequest.requestId,
      view: resolvedView,
      ...(revealRequest.line === undefined ? {} : { line: revealRequest.line })
    })
    clearProjectPanelReveal()
  }, [
    onOpenChange,
    onOpenTab,
    revealRequest,
    selectedSession.gitStatus,
    selectedSession.projectPath
  ])

  return (
    <div className={CHAT_LAYOUT_CLASS_NAME}>
      <Resizable
        className="h-svh min-h-0 min-w-0 flex-1 overflow-hidden"
        orientation="horizontal"
      >
        <Resizable.Panel
          className="min-w-0 overflow-hidden"
          defaultSize={100}
          id="chat-main"
          minSize={CHAT_MAIN_PANEL_MIN_SIZE}
        >
          {children}
        </Resizable.Panel>
        <Resizable.Handle
          aria-label={t("chat.projectPanel.resizeHandle")}
          className={cn("self-stretch", !isOpen && "hidden")}
          disabled={!isOpen}
          type="line"
          variant="secondary"
          withIndicator
        />
        <Resizable.Panel
          className={cn("min-w-0 overflow-hidden h-svh", !isOpen && "hidden")}
          collapsedSize={0}
          collapsible
          defaultSize={0}
          handleRef={projectContextPanelRef}
          id="project-context"
          maxSize={PROJECT_CONTEXT_PANEL_MAX_SIZE}
          minSize={PROJECT_CONTEXT_PANEL_MIN_SIZE}
          onCollapse={() => onOpenChange(false)}
          onExpand={() => onOpenChange(true)}
        >
          {/*
            The panel's width is never animated — the Resizable owns it and the
            browser tab's native view tracks the host rectangle, so a moving
            wrapper would drag the page with it. Expanding is covered by this
            inner choreography instead; the slide is dropped while the native
            view is on screen because a transform here republishes its bounds.
          */}
          <motion.div
            animate={isOpen ? "open" : "closed"}
            className="h-full min-h-0 min-w-0"
            initial={false}
            transition={PANEL_CONTENT_TRANSITION}
            variants={
              activeTab?.kind === "browser"
                ? PANEL_CONTENT_FADE_VARIANTS
                : PANEL_CONTENT_VARIANTS
            }
          >
            <ProjectContextPanel
              activeArtifact={activeArtifact}
              activeTabId={activeTabId}
              gitDiff={gitDiff}
              gitDiffScope={gitDiffScope}
              isBrowserSurfaceVisible={isBrowserSurfaceVisible}
              isDiffLoading={isDiffLoading}
              isTreeLoading={isTreeLoading}
              onCloseTab={onCloseTab}
              onCollapsePanel={() => onOpenChange(false)}
              onCreateTab={onCreateTab}
              onFocusTab={onFocusTab}
              onGitDiffScopeChange={onGitDiffScopeChange}
              onRefresh={onRefresh}
              openTabs={openTabs}
              projectItems={projectItems}
              revealTarget={revealTarget}
              selectedSession={selectedSession}
              worktreeSurfaces={worktreeSurfaces}
            />
          </motion.div>
        </Resizable.Panel>
      </Resizable>
      <AnimatePresence>
        {isOpen || openTabs.length === 0 ? null : (
          <ProjectContextCollapsedToolbar
            activeTabId={activeTabId}
            changedFileCount={changedFileCount}
            key="project-context-rail"
            onFocusTab={(id) => {
              onFocusTab(id)
              onOpenChange(true)
            }}
            openTabs={openTabs}
          />
        )}
      </AnimatePresence>
    </div>
  )
}

const upsertChatSession = ({
  nextSession,
  sessions
}: {
  nextSession: ChatSessionSummary
  sessions: ChatSessionSummary[] | undefined
}): ChatSessionSummary[] => {
  const previousSession = sessions?.find(
    (session) => session.id === nextSession.id
  )

  return sortChatSessionsByUpdatedAt([
    {
      ...nextSession,
      gitStatus: nextSession.gitStatus ?? previousSession?.gitStatus
    },
    ...(sessions ?? []).filter((session) => session.id !== nextSession.id)
  ])
}

const useChatMentionSuggestions = ({
  selectedSession,
  sessionExists,
  sessionId
}: {
  selectedSession: ChatSessionSummary | undefined
  sessionExists: boolean
  sessionId: string
}) => {
  const [mentionQueryState, setMentionQueryState] =
    useState<MentionQueryState | null>(null)
  const [promptTemplateQuery, setPromptTemplateQuery] = useState<string | null>(
    null
  )
  const [debouncedMentionQueryState] = useDebouncedValue(mentionQueryState, {
    key: "chat-mention-suggestions",
    leading: true,
    trailing: true,
    wait: MENTION_SEARCH_DEBOUNCE_WAIT_MS
  })
  const [debouncedPromptTemplateQuery] = useDebouncedValue(
    promptTemplateQuery,
    {
      key: "chat-prompt-template-suggestions",
      leading: true,
      trailing: true,
      wait: MENTION_SEARCH_DEBOUNCE_WAIT_MS
    }
  )
  const mentionTrigger = mentionQueryState?.trigger ?? null
  const mentionQuery =
    debouncedMentionQueryState?.trigger === mentionTrigger
      ? debouncedMentionQueryState.query
      : ""
  const mentionItemsQuery = useQuery({
    ...orpc.projectSnapshots.listFiles.queryOptions({
      input: {
        limit: MENTION_ITEM_LIMIT,
        query: mentionQuery,
        sessionId
      }
    }),
    enabled: sessionExists && mentionTrigger === "project",
    placeholderData: (previousData) => previousData
  })
  const mentionSkillsQuery = useQuery({
    ...orpc.skills.list.queryOptions({}),
    enabled:
      sessionExists &&
      (mentionTrigger === "project" || mentionTrigger === "skill")
  })
  const promptTemplatesQuery = useQuery({
    ...orpc.skills.listPromptTemplates.queryOptions({}),
    enabled: sessionExists && promptTemplateQuery !== null,
    placeholderData: (previousData) => previousData
  })
  const mentionSkillItems = useMemo(
    () =>
      filterPromptSkillMentionItems({
        limit: MENTION_SKILL_ITEM_LIMIT,
        projectPath: selectedSession?.projectPath ?? "",
        query: mentionQuery,
        searchMode: mentionTrigger === "project" ? "title" : "full",
        skills: mentionSkillsQuery.data?.skills ?? []
      }),
    [
      mentionQuery,
      mentionTrigger,
      mentionSkillsQuery.data?.skills,
      selectedSession?.projectPath
    ]
  )
  const promptTemplateItems = useMemo(
    () =>
      filterPromptTemplateItems({
        limit: PROMPT_TEMPLATE_ITEM_LIMIT,
        query: debouncedPromptTemplateQuery ?? "",
        templates: promptTemplatesQuery.data?.templates ?? []
      }),
    [debouncedPromptTemplateQuery, promptTemplatesQuery.data?.templates]
  )
  const handleMentionQueryChange = useCallback(
    (query: string | null, trigger: PromptMentionTrigger | null) => {
      setMentionQueryState(
        query === null || trigger === null
          ? null
          : {
              query,
              trigger
            }
      )
    },
    []
  )
  const handlePromptTemplateQueryChange = useCallback(
    (query: string | null) => {
      setPromptTemplateQuery(query)
    },
    []
  )

  return {
    handleMentionQueryChange,
    handlePromptTemplateQueryChange,
    isLoadingFileItems:
      mentionItemsQuery.isFetching ||
      (mentionTrigger === "project" && mentionSkillsQuery.isFetching),
    isLoadingPromptTemplateItems: promptTemplatesQuery.isFetching,
    isLoadingSkillItems: mentionSkillsQuery.isFetching,
    mentionItems: mentionItemsQuery.data?.files ?? [],
    mentionSkillItems,
    promptTemplateItems
  }
}

const MessageMentionChips = ({
  isAssistant,
  mentions,
  messageId
}: {
  isAssistant: boolean
  mentions: ChatMention[]
  messageId: string
}) => {
  const { t } = useI18n()

  if (mentions.length === 0) {
    return null
  }

  return (
    <div className="mb-2 flex flex-wrap gap-2">
      {mentions.map((mention) => {
        const chip = (
          <Chip
            className={cn(
              "max-w-full",
              mention.kind === "file" && "group-hover:underline"
            )}
            color={isAssistant ? "default" : "accent"}
            size="sm"
            variant={isAssistant ? "secondary" : "soft"}
          >
            <Chip.Label className="truncate">
              {getMentionDisplayName(mention)}
            </Chip.Label>
          </Chip>
        )
        const chipKey = `${messageId}-${mention.kind}-${getMentionTextValue(mention)}`

        if (mention.kind === "file") {
          return (
            <button
              aria-label={t("chat.projectPanel.openFileWithPath", {
                path: mention.relativePath
              })}
              className="group max-w-full cursor-pointer rounded-full transition-opacity hover:opacity-80 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              key={chipKey}
              onClick={() =>
                requestProjectPanelReveal({
                  path: mention.relativePath,
                  view: "file"
                })
              }
              title={getMentionTitle(mention)}
              type="button"
            >
              {chip}
            </button>
          )
        }

        return <span key={chipKey}>{chip}</span>
      })}
    </div>
  )
}

const MessageSegmentContent = ({
  mentions,
  messageId,
  text
}: {
  mentions: ChatMention[]
  messageId: string
  text: string
}) => (
  <MessageTextContent mentions={mentions} messageId={messageId} text={text} />
)

const hasRenderableAssistantContent = (message: ChatUiMessage | undefined) =>
  message?.role === "assistant" &&
  (getMessageText(message) !== "" ||
    getMessageReasoningParts(message).length > 0 ||
    getMessageToolParts(message).length > 0)

const AssistantWorkTime = ({
  className,
  liveStartedAt,
  workTimeMs
}: {
  className?: string
  liveStartedAt?: number
  workTimeMs?: number
}) => {
  const { t } = useI18n()
  const [liveElapsedMs, setLiveElapsedMs] = useState<number | undefined>()

  useEffect(() => {
    if (workTimeMs !== undefined) {
      setLiveElapsedMs(undefined)
      return
    }

    if (liveStartedAt === undefined) {
      setLiveElapsedMs(undefined)
      return
    }

    const updateElapsed = () => {
      setLiveElapsedMs(Math.max(0, Date.now() - liveStartedAt))
    }

    updateElapsed()
    const intervalId = window.setInterval(updateElapsed, 200)

    return () => window.clearInterval(intervalId)
  }, [liveStartedAt, workTimeMs])

  const durationMs =
    workTimeMs ?? liveElapsedMs ?? (liveStartedAt === undefined ? undefined : 0)

  if (durationMs === undefined) {
    return null
  }

  return (
    <p className={cn("mb-2 text-xs text-muted-foreground", className)}>
      {t("chat.workTime.label", {
        duration: formatWorkTime(durationMs)
      })}
    </p>
  )
}

const AssistantLiveStatus = ({
  latestMessage,
  requestPhase,
  requestStartedAt,
  status
}: {
  latestMessage?: ChatUiMessage
  requestPhase?: ChatRequestPhase | null
  requestStartedAt?: number
  status: "streaming" | "submitted"
}) => {
  const { t } = useI18n()
  const liveStatus = resolveAssistantLiveStatus({
    latestMessage,
    requestPhase,
    status
  })
  const statusLabel = t(ASSISTANT_LIVE_STATUS_LABEL_KEY[liveStatus])

  return (
    <ChatMessage.Assistant className="group/message flex justify-start outline-none">
      <ChatMessage.Bubble className="w-full max-w-3xl bg-transparent px-1 py-3 shadow-none">
        <ChatMessage.Body className="pr-0">
          <ChatMessage.Content className="flex items-center gap-3 text-xs">
            <ThinkingOrb
              aria-hidden
              className="shrink-0 opacity-90"
              size={64}
              state={getAssistantLiveStatusOrbState(liveStatus)}
            />
            <div className="flex min-w-0 flex-col">
              <span className="shimmer text-muted-foreground">
                {statusLabel}
              </span>
              <AssistantWorkTime
                className="mt-1 mb-0"
                liveStartedAt={requestStartedAt}
              />
            </div>
          </ChatMessage.Content>
        </ChatMessage.Body>
      </ChatMessage.Bubble>
    </ChatMessage.Assistant>
  )
}

const EditingMessageBubble = ({
  editingMessageText,
  isRequestPending,
  onCancelEditMessage,
  onEditingMessageTextChange,
  onSubmitEditedMessage,
  message
}: {
  editingMessageText: string
  isRequestPending: boolean
  message: ChatUiMessage
  onCancelEditMessage: () => void
  onEditingMessageTextChange: (value: string) => void
  onSubmitEditedMessage: (message: ChatUiMessage) => void
}) => {
  const { t } = useI18n()

  return (
    <div className="rounded-3xl border border-border bg-card/80 p-3 shadow-sm">
      <TextArea
        aria-label={t("chat.messageActions.edit")}
        className="min-h-24 min-w-0 text-sm"
        fullWidth
        onChange={(event) => onEditingMessageTextChange(event.target.value)}
        rows={3}
        value={editingMessageText}
        variant="secondary"
      />
      <div className="mt-2 flex justify-end gap-2">
        <Button
          onPress={onCancelEditMessage}
          size="sm"
          type="button"
          variant="ghost"
        >
          {t("chat.messageActions.cancelEdit")}
        </Button>
        <Button
          isDisabled={isRequestPending || editingMessageText.trim() === ""}
          onPress={() => onSubmitEditedMessage(message)}
          size="sm"
          type="button"
        >
          {t("chat.messageActions.saveEdit")}
        </Button>
      </div>
    </div>
  )
}

const ChatMessageBubble = ({
  isAssistant,
  isLatestAssistantMessage,
  isRequestPending,
  liveWorkTimeStartedAt,
  message,
  messageStyle,
  onApprovalResponse,
  onInputToolResult,
  onOpenArtifact,
  sessionId,
  streamdownAnimation
}: {
  isAssistant: boolean
  isLatestAssistantMessage: boolean
  isRequestPending: boolean
  liveWorkTimeStartedAt?: number
  message: ChatUiMessage
  messageStyle: ChatMessageStyle
  onApprovalResponse: (
    part: ChatToolPart,
    approved: boolean,
    options?: AssistantToolApprovalResponseOptions
  ) => void
  onInputToolResult: InputToolResultHandler
  onOpenArtifact?: (artifact: ChatArtifactRef) => void
  sessionId: string
  streamdownAnimation: StreamdownAnimation
}) => {
  const metadata = parseChatMessageMetadata(message.metadata)
  const mentions = metadata?.mentions ?? []
  const messageText = getMessageText(message)
  const hasInlineMentions =
    !isAssistant &&
    splitPromptTextByMentions({
      mentions,
      text: messageText
    }).some((part) => part.type === "mention")

  if (isAssistant) {
    const isRunActive = isLatestAssistantMessage && isRequestPending
    // The work section header carries the duration for runs with a timeline;
    // only plain-text replies keep the standalone work-time line.
    const hasWorkSection = messageHasWorkSection(message)

    return (
      <ChatMessage.Bubble className="w-full min-w-0 bg-transparent px-1 py-1 shadow-none">
        <ChatMessage.Body className="pr-0">
          <ChatMessage.Content className="text-sm leading-6 text-foreground">
            {hasWorkSection ? null : (
              <AssistantWorkTime
                liveStartedAt={isRunActive ? liveWorkTimeStartedAt : undefined}
                workTimeMs={metadata?.workTimeMs}
              />
            )}

            {mentions.length > 0 && !hasInlineMentions ? (
              <MessageMentionChips
                isAssistant
                mentions={mentions}
                messageId={message.id}
              />
            ) : null}

            <AssistantMessageTimeline
              isApprovalActionDisabled={isRequestPending}
              isRunActive={isRunActive}
              isStreamdownAnimating={isRunActive}
              liveWorkTimeStartedAt={liveWorkTimeStartedAt}
              message={message}
              onApprovalResponse={onApprovalResponse}
              onInputToolResult={onInputToolResult}
              onOpenArtifact={onOpenArtifact}
              sessionId={sessionId}
              streamdownAnimation={streamdownAnimation}
            />
          </ChatMessage.Content>
        </ChatMessage.Body>
      </ChatMessage.Bubble>
    )
  }

  return (
    <ChatMessage.Bubble className={getUserBubbleClassName(messageStyle)}>
      <ChatMessage.Body className="pr-0">
        <ChatMessage.Content>
          {mentions.length > 0 && !hasInlineMentions ? (
            <MessageMentionChips
              isAssistant={isAssistant}
              mentions={mentions}
              messageId={message.id}
            />
          ) : null}

          <MessageAttachmentImages files={getImageFileParts(message.parts)} />

          <MessageSegmentContent
            mentions={mentions}
            messageId={message.id}
            text={messageText}
          />
        </ChatMessage.Content>
      </ChatMessage.Body>
    </ChatMessage.Bubble>
  )
}

// The empty assistant message the live-status row stands in for: already in
// `messages`, but nothing of it is on screen yet.
const isLiveStatusPlaceholderMessage = ({
  latestMessageId,
  message,
  shouldShowAssistantLiveStatus
}: {
  latestMessageId?: string
  message: ChatUiMessage
  shouldShowAssistantLiveStatus: boolean
}): boolean =>
  shouldShowAssistantLiveStatus &&
  message.role === "assistant" &&
  message.id === latestMessageId

const ChatMessageItem = memo(
  ({
    editingMessageId,
    editingMessageText,
    isEntering,
    isLatestAssistantMessage,
    isRequestPending,
    liveWorkTimeStartedAt,
    message,
    messageActions,
    messageStyle,
    onApprovalResponse,
    onInputToolResult,
    onCancelEditMessage,
    onEditingMessageTextChange,
    onOpenArtifact,
    onRegenerate,
    onStartEditMessage,
    onSubmitEditedMessage,
    sessionId,
    streamdownAnimation
  }: {
    editingMessageId: string | null
    editingMessageText: string
    // Only a message appended in front of the user animates; history, session
    // switches and remounts must render settled.
    isEntering: boolean
    isLatestAssistantMessage: boolean
    isRequestPending: boolean
    liveWorkTimeStartedAt?: number
    message: ChatUiMessage
    messageActions: ChatMessageActionsVisibility
    messageStyle: ChatMessageStyle
    onApprovalResponse: (
      part: ChatToolPart,
      approved: boolean,
      options?: AssistantToolApprovalResponseOptions
    ) => void
    onInputToolResult: InputToolResultHandler
    onCancelEditMessage: () => void
    onEditingMessageTextChange: (value: string) => void
    onOpenArtifact?: (artifact: ChatArtifactRef) => void
    onRegenerate: (messageId?: string) => void
    onStartEditMessage: (message: ChatUiMessage) => void
    onSubmitEditedMessage: (message: ChatUiMessage) => void
    sessionId: string
    streamdownAnimation: StreamdownAnimation
  }) => {
    const { t } = useI18n()
    const isAssistant = message.role === "assistant"
    const isUser = message.role === "user"
    const isEditingMessage = isUser && editingMessageId === message.id
    const isDocumentStyle = messageStyle === "document"
    const messageText = getMessageText(message)
    const MessageRoot = isAssistant ? ChatMessage.Assistant : ChatMessage.User

    return (
      <MessageRoot
        className={cn(
          "group/message flex outline-none",
          isAssistant ? "justify-start" : "justify-end"
        )}
      >
        <motion.div
          animate={MOTION_RISE_IN.animate}
          className={cn(
            "min-w-0",
            isAssistant
              ? "w-full"
              : getUserMessageColumnClassName(
                  isEditingMessage ? "document" : messageStyle
                )
          )}
          data-chat-message-id={message.id}
          initial={isEntering ? MOTION_RISE_IN.initial : false}
          transition={MOTION_RISE_IN.transition}
        >
          {isDocumentStyle && !isEditingMessage ? (
            <p className="mb-1.5 text-xs font-medium text-muted-foreground">
              {isUser
                ? t("chat.message.youLabel")
                : t("chat.message.assistantLabel")}
            </p>
          ) : null}
          {isEditingMessage ? (
            <EditingMessageBubble
              editingMessageText={editingMessageText}
              isRequestPending={isRequestPending}
              message={message}
              onCancelEditMessage={onCancelEditMessage}
              onEditingMessageTextChange={onEditingMessageTextChange}
              onSubmitEditedMessage={onSubmitEditedMessage}
            />
          ) : (
            <ChatMessageBubble
              isAssistant={isAssistant}
              isLatestAssistantMessage={isLatestAssistantMessage}
              isRequestPending={isRequestPending}
              liveWorkTimeStartedAt={liveWorkTimeStartedAt}
              message={message}
              messageStyle={messageStyle}
              onApprovalResponse={onApprovalResponse}
              onInputToolResult={onInputToolResult}
              onOpenArtifact={onOpenArtifact}
              sessionId={sessionId}
              streamdownAnimation={streamdownAnimation}
            />
          )}

          {isAssistant ? (
            <div className="flex items-center gap-1">
              <MessageActions
                align="start"
                isRegenerating={isRequestPending}
                messageText={messageText}
                onRegenerate={() => onRegenerate(message.id)}
                visibility={messageActions}
              />
              <AgentRunInspector message={message} />
            </div>
          ) : null}
          {isUser ? (
            <MessageActions
              actions={USER_MESSAGE_ACTIONS}
              align="end"
              isRegenerating={isRequestPending}
              messageText={messageText}
              onEdit={() => onStartEditMessage(message)}
              onRegenerate={() => onRegenerate(message.id)}
              visibility={messageActions}
            />
          ) : null}
        </motion.div>
      </MessageRoot>
    )
  }
)
ChatMessageItem.displayName = "ChatMessageItem"

const isBestOfNStartDisabled = (
  status: string,
  awaitingApproval: boolean,
  imageMode: boolean
): boolean =>
  status === "streaming" ||
  status === "submitted" ||
  awaitingApproval ||
  imageMode

const isScreenAwarenessEnabled = (settings: AppSettings | undefined): boolean =>
  Boolean(settings?.screenAwareness.enabled)

const getBestOfNModelOptions = (groups: ChatModelGroup[]) =>
  groups.flatMap((group) =>
    group.options
      .filter((option) => !option.summary.includes("Image"))
      .map((option) => ({
        id: option.value,
        label: `${group.providerName} · ${option.label}`
      }))
  )

const ChatRuntime = ({
  activeArtifact,
  agentsEnabled,
  defaultPermissionMode,
  gitDiff,
  gitDiffScope,
  isLoadingFileItems,
  isLoadingPromptTemplateItems,
  isLoadingProjectTreeItems,
  isLoadingSkillItems,
  autoCompact,
  isProjectContextOpen,
  isProjectDiffLoading,
  mentionItems,
  mentionSkillItems,
  messageActions,
  messageStyle,
  modelEffort,
  modelGroups,
  initialMessages,
  onChatFinish,
  onClosePanelTab,
  onCreatePanelTab,
  onEffortChange,
  onFocusPanelTab,
  onGitDiffScopeChange,
  onMentionQueryChange,
  onModelChange,
  onOpenArtifact,
  onOpenPanelTab,
  onOpenSettings,
  onPromptTemplateQueryChange,
  onProjectContextOpenChange,
  onRefreshProjectContext,
  onSyncPersistedMessagesAfterFinish,
  onToggleProjectContext,
  projectTreeItems,
  promptTemplateItems,
  selectedModelValue,
  screenAwarenessEnabled,
  selectedSession,
  sessionTitle,
  sidePanelTabs,
  streamdownAnimation,
  transport
}: {
  activeArtifact: ChatArtifactRef | null
  agentsEnabled: boolean
  autoCompact?: { enabled: boolean; threshold: number }
  defaultPermissionMode: AgentPermissionMode
  gitDiff?: GitProjectDiffOutput
  gitDiffScope: ProjectChangesScope
  isLoadingFileItems: boolean
  isLoadingPromptTemplateItems: boolean
  isLoadingProjectTreeItems: boolean
  isLoadingSkillItems: boolean
  isProjectContextOpen: boolean
  isProjectDiffLoading: boolean
  initialMessages: ChatUiMessage[]
  mentionItems: ProjectSnapshotItem[]
  mentionSkillItems: PromptSkillMentionItem[]
  messageActions: ChatMessageActionsVisibility
  messageStyle: ChatMessageStyle
  modelEffort: ModelEffortSettings
  modelGroups: ChatModelGroup[]
  onChatFinish: () => void
  onClosePanelTab: (id: PanelTabId) => void
  onCreatePanelTab: (kind: PanelSurfaceKind) => void
  onEffortChange: (
    provider: EffortProviderId,
    level: AnthropicEffortLevel | OpenAiEffortLevel
  ) => void
  onFocusPanelTab: (id: PanelTabId) => void
  onGitDiffScopeChange: (scope: ProjectChangesScope) => void
  onMentionQueryChange: (
    query: string | null,
    trigger: PromptMentionTrigger | null
  ) => void
  onModelChange: (value: string | null) => void
  onOpenArtifact: (artifact: ChatArtifactRef) => void
  onOpenPanelTab: (kind: PanelSurfaceKind) => void
  onOpenSettings: () => void
  onPromptTemplateQueryChange: (query: string | null) => void
  onProjectContextOpenChange: (isOpen: boolean) => void
  onRefreshProjectContext: () => void
  onSyncPersistedMessagesAfterFinish: () => Promise<ChatUiMessage[]>
  onToggleProjectContext: () => void
  projectTreeItems: ProjectSnapshotItem[]
  promptTemplateItems: PromptTemplate[]
  selectedModelValue: string
  screenAwarenessEnabled: boolean
  selectedSession: ChatSessionSummary
  sessionTitle: string
  sidePanelTabs: SidePanelTabsState
  streamdownAnimation: StreamdownAnimation
  transport: DefaultChatTransport<ChatUiMessage>
}) => {
  const { t } = useI18n()
  const effortLevelLabels = useMemo(
    () => ({
      high: t("chat.model.effort.high"),
      low: t("chat.model.effort.low"),
      max: t("chat.model.effort.max"),
      medium: t("chat.model.effort.medium"),
      none: t("chat.model.effort.none"),
      xhigh: t("chat.model.effort.xhigh")
    }),
    [t]
  )
  const messagesEndRef = useRef<HTMLDivElement | null>(null)
  const messagesScrollRef = useRef<HTMLDivElement | null>(null)
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null)
  const [editingMessageText, setEditingMessageText] = useState("")
  const [requestPhase, setRequestPhase] = useState<ChatRequestPhase | null>(
    null
  )
  const [requestStartedAt, setRequestStartedAt] = useState<number | undefined>()
  const [agentMode, setAgentMode] = useState<ChatAgentMode>(() =>
    getChatAgentModeFromAgentsEnabled(agentsEnabled)
  )
  const [permissionMode, setPermissionMode] = useState<AgentPermissionMode>(
    defaultPermissionMode
  )
  const isSelectedModelImageCapable = useMemo(
    () => isSelectedModelImageOutput(modelGroups, selectedModelValue),
    [modelGroups, selectedModelValue]
  )
  const isSelectedModelImageInputCapable = useMemo(
    () => isSelectedModelImageInput(modelGroups, selectedModelValue),
    [modelGroups, selectedModelValue]
  )
  const {
    imageModelValue,
    isImageMode,
    renderModelSlot,
    skill: imageSkillState
  } = useComposerImageSkill({
    isSelectedModelImageCapable,
    modelGroups,
    selectedModelValue
  })
  const {
    isVideoMode,
    skill: videoSkillState,
    videoModelValue
  } = useComposerVideoSkill({ modelGroups, selectedModelValue })
  const [showScrollToBottom, setShowScrollToBottom] = useState(false)
  const queuedMessages = useQueuedMessages(selectedSession.id)
  const [isQueueEditing, setIsQueueEditing] = useState(false)
  const pendingScreenAwarenessCaptures = usePendingScreenAwarenessCaptures(
    selectedSession.id
  )
  const queryClient = useQueryClient()
  const stagedScreenCaptureAttachments = useMemo<ComposerAttachment[]>(
    () =>
      pendingScreenAwarenessCaptures.map((capture) => ({
        accessibleText: capture.accessibleText,
        dataUrl: capture.dataUrl ?? "",
        id: capture.id,
        kind: "screen-capture",
        mediaType: capture.mediaType,
        name: `${capture.sourceAppName} screen capture.png`,
        selectedText: capture.selectedText,
        sourceAppIconDataUrl: capture.sourceAppIconDataUrl,
        sourceAppName: capture.sourceAppName,
        sourceLabel: t("chat.attachments.screenAwareness"),
        title: capture.windowTitle ?? capture.sourceAppName,
        warnings: capture.warnings?.map((code) =>
          t(getScreenAwarenessErrorKey(code))
        )
      })),
    [pendingScreenAwarenessCaptures, t]
  )
  const dismissStagedCapture = useCallback(
    async (id: string): Promise<void> => {
      await window.electron.dismissScreenAwarenessCapture(id)
      consumeScreenAwarenessCapture(id)
    },
    []
  )
  const consumeStagedCaptures = useCallback(
    async (ids: string[]): Promise<void> => {
      for (const id of ids) {
        consumeScreenAwarenessCapture(id)
      }
      const results = await Promise.allSettled(
        ids.map((id) => window.electron.dismissScreenAwarenessCapture(id))
      )
      if (results.some((result) => result.status === "rejected")) {
        toast.error(t("chat.screenAwareness.errors.cleanup-failed"))
      }
    },
    [t]
  )
  const sessionPlanQueryOptions = useMemo(
    () =>
      orpc.agents.getSessionPlan.queryOptions({
        input: { sessionId: selectedSession.id }
      }),
    [selectedSession.id]
  )
  // Run id of the streaming turn's live todo checklist, so the plan indicator can
  // read `{done}/{total}` from the todo store; cleared between turns.
  const [planTodoRunId, setPlanTodoRunId] = useState<string | undefined>()
  const {
    addToolApprovalResponse,
    addToolResult,
    clearError,
    error,
    messages,
    regenerate,
    sendMessage,
    setMessages,
    stop,
    status
  } = useChat<ChatUiMessage>({
    experimental_throttle: 50,
    id: selectedSession.id,
    messages: initialMessages,
    onData: (dataPart) => {
      if (isChatRequestPhaseDataPart(dataPart)) {
        setRequestPhase(dataPart.data.phase)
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
        setPlanTodoRunId(dataPart.data.runId)
      }
    },
    onFinish: ({ isError, message }) => {
      setRequestPhase(null)
      clearWorkflowProgress()
      clearSubagents()
      void queryClient.invalidateQueries({
        queryKey: orpc.agents.inspectRun.key()
      })
      void queryClient.invalidateQueries({
        queryKey: orpc.agents.listRuns.key()
      })
      void queryClient.invalidateQueries({
        queryKey: orpc.checkpoints.list.key()
      })
      // onFinish also fires when a stream segment ends awaiting a tool approval;
      // keep the live todo checklist (and its plan-queue run) alive across that
      // pause so the composer strip stays visible until the turn truly ends.
      if (!hasPendingToolApproval(message)) {
        clearTodos()
        setPlanTodoRunId(undefined)
      }
      // A finished turn may have flipped the saved plan to `implementing`
      // (propose_plan → Implement), so refresh the indicator's query.
      void queryClient.invalidateQueries({
        queryKey: sessionPlanQueryOptions.queryKey
      })

      if (shouldSyncPersistedMessagesAfterFinish({ agentMode, isError })) {
        void (async () => {
          try {
            setMessages(await onSyncPersistedMessagesAfterFinish())
          } catch {
            // Keep the live messages if persisted repair cannot be loaded.
          }
        })()
      }

      onChatFinish()
    },
    sendAutomaticallyWhen: shouldSendChatAutomatically,
    transport
  })

  const sessionPlanQuery = useQuery(sessionPlanQueryOptions)
  const { isPending: isPlanStatusPending, mutate: mutateSessionPlanStatus } =
    useMutation(
      orpc.agents.setSessionPlanStatus.mutationOptions({
        onSuccess: () => {
          void queryClient.invalidateQueries({
            queryKey: sessionPlanQueryOptions.queryKey
          })
        }
      })
    )
  const handleMarkPlanDone = useCallback(() => {
    mutateSessionPlanStatus({ sessionId: selectedSession.id, status: "done" })
  }, [mutateSessionPlanStatus, selectedSession.id])
  const handleDismissPlan = useCallback(() => {
    mutateSessionPlanStatus({
      sessionId: selectedSession.id,
      status: "dismissed"
    })
  }, [mutateSessionPlanStatus, selectedSession.id])
  const planQueue = buildComposerPlanQueueProps({
    data: sessionPlanQuery.data,
    isBusy: isPlanStatusPending,
    onDismiss: handleDismissPlan,
    onMarkDone: handleMarkPlanDone,
    runId: planTodoRunId
  })

  useEffect(() => {
    setAgentMode(getChatAgentModeFromAgentsEnabled(agentsEnabled))
  }, [agentsEnabled, selectedSession.id])

  // Adopt the configured default when settings resolve after mount, and drop
  // any per-session escalation (e.g. bypass) and message edits when switching
  // sessions.
  useEffect(() => {
    setPermissionMode(defaultPermissionMode)
    setEditingMessageId(null)
    setEditingMessageText("")
  }, [defaultPermissionMode, selectedSession.id])

  // Switching sessions must drop the previous thread's live todo run: its store
  // snapshot and plan-queue run id are stale here, and the stream settle that
  // would normally clear them never fires on a plain session switch.
  useEffect(() => {
    setPlanTodoRunId(undefined)
    clearTodos()
  }, [selectedSession.id])

  // Auto-open the preview panel when a new artifact is published during a
  // turn. The first pass per session marks history as seen so reloading or
  // switching sessions never reopens old artifacts. (Generated images render
  // inline in the message, not here.)
  const seenArtifactsRef = useRef<{
    seenToolCallIds: Set<string>
    sessionId: string
  } | null>(null)

  useEffect(() => {
    const published = collectPublishedArtifactRefs(messages)
    const tracker = seenArtifactsRef.current

    if (!tracker || tracker.sessionId !== selectedSession.id) {
      seenArtifactsRef.current = {
        seenToolCallIds: new Set(
          published.map((artifact) => artifact.toolCallId)
        ),
        sessionId: selectedSession.id
      }
      return
    }

    let latestNewArtifact: ChatArtifactRef | null = null

    for (const artifact of published) {
      if (!tracker.seenToolCallIds.has(artifact.toolCallId)) {
        tracker.seenToolCallIds.add(artifact.toolCallId)
        latestNewArtifact = artifact
      }
    }

    if (latestNewArtifact) {
      onOpenArtifact(latestNewArtifact)
    }
  }, [messages, onOpenArtifact, selectedSession.id])

  const buildChatRequestOptions = useCallback(
    (mentions: ChatMention[], mode: ChatAgentMode = agentMode) => ({
      body: {
        agentMode: mode,
        imageMode: isImageMode || undefined,
        imageModel: imageModelValue,
        mentions,
        model: selectedModelValue || undefined,
        permissionMode,
        sessionId: selectedSession.id,
        videoMode: isVideoMode || undefined,
        videoModel: videoModelValue
      }
    }),
    [
      agentMode,
      imageModelValue,
      isImageMode,
      isVideoMode,
      permissionMode,
      selectedModelValue,
      selectedSession.id,
      videoModelValue
    ]
  )

  const sessionTurns = useMemo(
    () => buildChatSessionTurns(messages.map(toChatSessionTurnSourceMessage)),
    [messages]
  )
  const isSessionTurnIndicatorVisible = useChatSessionTurnIndicatorVisibility({
    messages,
    scrollContainerRef: messagesScrollRef,
    sessionId: selectedSession.id,
    turnCount: sessionTurns.length
  })

  const updateScrollToBottomVisibility = useCallback(
    (scrollElement: HTMLDivElement | null) => {
      if (!scrollElement) {
        setShowScrollToBottom(false)
        return
      }

      const distanceFromBottom =
        scrollElement.scrollHeight -
        scrollElement.scrollTop -
        scrollElement.clientHeight
      const canScroll =
        scrollElement.scrollHeight >
        scrollElement.clientHeight + MESSAGE_SCROLL_BOTTOM_THRESHOLD_PX

      setShowScrollToBottom(
        canScroll && distanceFromBottom > MESSAGE_SCROLL_BOTTOM_THRESHOLD_PX
      )
    },
    []
  )

  const isNearBottomRef = useRef(true)

  const handleMessagesScroll = useCallback(
    (event: UIEvent<HTMLDivElement>) => {
      const el = event.currentTarget
      const distanceFromBottom =
        el.scrollHeight - el.scrollTop - el.clientHeight
      isNearBottomRef.current =
        distanceFromBottom <= MESSAGE_SCROLL_BOTTOM_THRESHOLD_PX
      updateScrollToBottomVisibility(el)
    },
    [updateScrollToBottomVisibility]
  )

  const scrollToBottom = useCallback((behavior: ScrollBehavior = "smooth") => {
    const scrollElement = messagesScrollRef.current
    if (!scrollElement) {
      return
    }
    scrollElement.scrollTo({
      behavior,
      top: scrollElement.scrollHeight
    })
  }, [])

  const handleScrollToBottom = useCallback(() => {
    scrollToBottom()
    setShowScrollToBottom(false)
  }, [scrollToBottom])

  useEffect(() => {
    if (isNearBottomRef.current) {
      scrollToBottom("instant")
    }
    updateScrollToBottomVisibility(messagesScrollRef.current)
  }, [messages, scrollToBottom, updateScrollToBottomVisibility])

  useEffect(() => {
    if (!editingMessageId) {
      return
    }

    const isEditingExistingUserMessage = messages.some(
      (message) => message.id === editingMessageId && message.role === "user"
    )

    if (!isEditingExistingUserMessage) {
      setEditingMessageId(null)
      setEditingMessageText("")
    }
  }, [editingMessageId, messages])

  const isRequestPending = status === "streaming" || status === "submitted"
  const isAgentModeToggleDisabled = getChatAgentModeToggleDisabled({
    isRequestPending
  })
  const handleAgentModeChange = useCallback(
    (nextMode: ChatAgentMode) => {
      if (isAgentModeToggleDisabled) {
        return
      }

      setAgentMode(nextMode)
    },
    [isAgentModeToggleDisabled]
  )
  const handleAgentModeToggle = useCallback(() => {
    if (isAgentModeToggleDisabled) {
      return
    }

    setAgentMode(getNextChatAgentMode)
  }, [isAgentModeToggleDisabled])
  // Mirrors PromptInputPermissionModeControl's interactivity: the permission pill
  // is hidden (and thus non-interactive) only in chat mode, where no tools run.
  const handlePermissionModeCycle = useCallback(() => {
    if (agentMode === "chat") {
      return
    }

    setPermissionMode(getNextPermissionMode)
  }, [agentMode])
  // A running turn pauses the skill controls without changing their state.
  // Image and Video are direct routes, so turning one on turns the other off.
  const imageSkill = useMemo<ComposerImageSkill>(
    () => ({
      ...imageSkillState,
      isAvailable: imageSkillState.isAvailable && !isRequestPending,
      onActivate: () => {
        videoSkillState.onDeactivate()
        imageSkillState.onActivate()
      }
    }),
    [imageSkillState, isRequestPending, videoSkillState]
  )
  const videoSkill = useMemo<ComposerImageSkill>(
    () => ({
      ...videoSkillState,
      isAvailable: videoSkillState.isAvailable && !isRequestPending,
      onActivate: () => {
        imageSkillState.onDeactivate()
        videoSkillState.onActivate()
      }
    }),
    [imageSkillState, isRequestPending, videoSkillState]
  )

  // Mod+J opens or focuses the terminal tab (expanding the project panel if
  // collapsed), and collapses the panel when the terminal is already the active
  // tab — a VS Code-style terminal toggle. The terminal focuses itself once it
  // becomes visible.
  const isTerminalPanelActive =
    getActivePanelTab(sidePanelTabs)?.kind === "terminal"
  const handleToggleTerminal = useCallback(() => {
    if (isProjectContextOpen && isTerminalPanelActive) {
      onToggleProjectContext()
      return
    }

    onOpenPanelTab("terminal")
    onProjectContextOpenChange(true)
  }, [
    isProjectContextOpen,
    isTerminalPanelActive,
    onOpenPanelTab,
    onProjectContextOpenChange,
    onToggleProjectContext
  ])

  useHotkey("Shift+Tab", handlePermissionModeCycle, {
    enabled: agentMode !== "chat",
    ignoreInputs: false
  })
  useHotkey("Mod+Shift+Tab", handleAgentModeToggle, {
    enabled: !isAgentModeToggleDisabled,
    ignoreInputs: false
  })
  useHotkey("Mod+J", handleToggleTerminal, {
    ignoreInputs: false
  })

  const latestMessage = messages.at(-1)
  const latestAssistantMessageId = useMemo(
    () => messages.findLast((message) => message.role === "assistant")?.id,
    [messages]
  )
  const shouldShowAssistantLiveStatus =
    isRequestPending && !hasRenderableAssistantContent(latestMessage)
  // Everything the transcript already held when this session opened is history;
  // only what the turn appends afterwards enters. The placeholder the live
  // status stands in for is excluded, so the reply enters when it first paints
  // rather than while it is still an empty message.
  const isMessageEntering = useEntranceGuard({
    ids: messages
      .filter(
        (message) =>
          !isLiveStatusPlaceholderMessage({
            latestMessageId: latestMessage?.id,
            message,
            shouldShowAssistantLiveStatus
          })
      )
      .map((message) => message.id),
    resetKey: selectedSession.id
  })
  const isAwaitingToolApproval = useMemo(
    () => hasPendingToolApproval(latestMessage),
    [latestMessage]
  )
  const isTurnUnfinished = useMemo(
    () => isRequestPending || isAwaitingToolApproval,
    [isAwaitingToolApproval, isRequestPending]
  )
  // Read the latest awaiting-approval flag from the settle effect without adding
  // it to the effect deps: keying the effect on `status` alone keeps the clear
  // race-free (an approval answer flips status ready→submitted, so the effect
  // never fires on the intermediate frame where the flag clears but status has
  // not yet advanced).
  const isAwaitingToolApprovalRef = useRef(isAwaitingToolApproval)
  isAwaitingToolApprovalRef.current = isAwaitingToolApproval
  // The turn is fully settled only when nothing else is in flight: not pending,
  // no error, not awaiting an approval, and the SDK is not about to auto-resend
  // a tool result. Queued follow-ups drain on the edge into this state.
  const isQueueDrainReady =
    !isRequestPending &&
    !error &&
    !isAwaitingToolApproval &&
    !shouldSendChatAutomatically({ messages })

  useEffect(() => {
    if (status === "submitted" || status === "streaming") {
      setRequestStartedAt((currentValue) => currentValue ?? Date.now())
      return
    }

    setRequestPhase(null)
    setRequestStartedAt(undefined)
    // Release the live todo run only when the turn is truly over: an error, or a
    // settle with no pending approval. An approval pause reaches "ready" with the
    // todos still relevant, so keep them (and the plan-queue run) so the composer
    // strip stays visible while the user decides.
    if (status === "error" || !isAwaitingToolApprovalRef.current) {
      setPlanTodoRunId(undefined)
      clearTodos()
    }
  }, [status])
  const latestUserMentions = useMemo(() => {
    for (const message of messages.toReversed()) {
      if (message.role === "user") {
        return message.metadata?.mentions ?? []
      }
    }

    return []
  }, [messages])

  const selectedModelContextWindow = useMemo(
    () =>
      modelGroups
        .flatMap((group) => group.options)
        .find((option) => option.value === selectedModelValue)?.capabilities
        ?.contextWindow,
    [modelGroups, selectedModelValue]
  )
  const contextUsagePercent = useMemo(
    () => estimateChatContextUsagePercent(messages, selectedModelContextWindow),
    [messages, selectedModelContextWindow]
  )
  const contextUsageSegments = useMemo(
    () => getChatContextUsageSegments(messages),
    [messages]
  )

  // Best-effort: persist an allowlist entry so the main-process needsApproval
  // gate skips this command next time. Stores the derived CLI+subcommand pattern
  // (falling back to the exact command) so later variants auto-run too. A failed
  // write must never block the approval itself, so it is fire-and-forget with a
  // swallowed error.
  const rememberCommandApproval = useCallback(
    async (part: ChatToolPart) => {
      const command = getToolInputCommand(part.input).trim()

      if (!command) {
        return
      }

      const rule = {
        command: deriveCommandApprovalPattern(command) ?? command,
        createdAt: new Date().toISOString(),
        projectPath: selectedSession.projectPath,
        toolName: getToolName(part as never)
      }

      try {
        const settings = await rpcClient.settings.get()

        await rpcClient.settings.update({
          agents: {
            ...settings.agents,
            approvals: {
              ...settings.agents.approvals,
              commandAllowlist: upsertCommandApprovalRule(
                settings.agents.approvals.commandAllowlist,
                rule
              )
            }
          }
        })
      } catch {
        // Swallow: remembering is a convenience, not a precondition to approve.
      }
    },
    [selectedSession.projectPath]
  )

  const handleToolApprovalResponse = useCallback(
    (
      part: ChatToolPart,
      approved: boolean,
      options?: AssistantToolApprovalResponseOptions
    ) => {
      respondToAssistantToolApproval({
        addToolApprovalResponse,
        approved,
        buildChatRequestOptions,
        denialReason: options?.denialReason,
        latestUserMentions,
        onRememberCommand:
          approved && options?.rememberCommand
            ? () => {
                void rememberCommandApproval(part)
              }
            : undefined,
        part: part as never
      })
    },
    [
      addToolApprovalResponse,
      buildChatRequestOptions,
      latestUserMentions,
      rememberCommandApproval
    ]
  )

  // Answers a suspended ask_user / propose_plan tool and lets auto-send resume
  // the run. `switchToAgent` (the plan "Implement" path) flips the composer to
  // agent mode first and threads that explicit override into the resume options
  // — the closure's `agentMode` still reads "plan" at click time.
  const handleInputToolResult = useCallback<InputToolResultHandler>(
    (part, output, options) => {
      if (options?.switchToAgent) {
        setAgentMode("agent")
      }

      respondToAssistantInputTool({
        addToolResult,
        buildChatRequestOptions,
        latestUserMentions,
        modeOverride: options?.switchToAgent ? "agent" : undefined,
        output,
        part
      })
    },
    [addToolResult, buildChatRequestOptions, latestUserMentions]
  )

  // Edit / Extend from a clip card: sent as this session's next turn, once no
  // turn is running.
  const pendingVideoEdit = usePendingVideoEdit()
  useEffect(() => {
    if (
      pendingVideoEdit?.sessionId !== selectedSession.id ||
      isRequestPending
    ) {
      return
    }

    const request = takeVideoEditRequest(selectedSession.id)

    if (!request) {
      return
    }

    const options = buildChatRequestOptions([])

    void sendMessage(
      { text: request.prompt },
      { body: { ...options.body, videoEdit: request.edit } }
    )
  }, [
    buildChatRequestOptions,
    isRequestPending,
    pendingVideoEdit,
    selectedSession.id,
    sendMessage
  ])

  const queueDrainRef = useRef<QueueDrainState>({
    isHeld: false,
    isOwed: false,
    isReady: isQueueDrainReady,
    sessionId: selectedSession.id
  })

  const sendPromptMessage = useCallback(
    ({
      files = [],
      mentions,
      text
    }: {
      files?: FileUIPart[]
      mentions: ChatMention[]
      text: string
    }): void => {
      // This is the single "definitely sending" choke point (a direct manual
      // send past the queue guard, or a queued follow-up draining after settle),
      // so releasing the prior run's live todos here clears the composer strip
      // exactly when a new turn starts — never on an empty/validation-blocked
      // submit, which never reaches here.
      setPlanTodoRunId(undefined)
      clearTodos()
      queueDrainRef.current.isHeld = false

      const metadata = mentions.length > 0 ? { mentions } : undefined
      const options = buildChatRequestOptions(mentions)

      // `sendMessage`'s shorthand overloads are exclusive: text-only, files+text,
      // or files-only. Branch so each call matches one overload exactly.
      if (files.length === 0) {
        void sendMessage({ metadata, text }, options)
        return
      }

      if (text.length > 0) {
        void sendMessage({ files, metadata, text }, options)
        return
      }

      void sendMessage({ files, metadata }, options)
    },
    [buildChatRequestOptions, sendMessage]
  )

  const handleSubmit = useCallback(
    ({
      files,
      mentions,
      text
    }: {
      files: FileUIPart[]
      mentions: ChatMention[]
      text: string
    }): Promise<void> => {
      // While a run is in flight — or parked on a pending tool approval, which
      // reports status "ready" — hold the message (with any attachments) in the
      // queue instead of sending; it drains once the turn fully settles.
      if (isTurnUnfinished) {
        updateQueuedMessages(selectedSession.id, (currentMessages) => [
          ...currentMessages,
          {
            files: files.length > 0 ? files : undefined,
            id: crypto.randomUUID(),
            mentions,
            text
          }
        ])

        return Promise.resolve()
      }

      sendPromptMessage({ files, mentions, text })

      return Promise.resolve()
    },
    [isTurnUnfinished, selectedSession.id, sendPromptMessage]
  )

  const handleQueuedMessagesReorder = useCallback(
    (nextMessages: QueuedPromptMessage[]) => {
      updateQueuedMessages(selectedSession.id, () => nextMessages)
    },
    [selectedSession.id]
  )

  const handleRemoveQueuedMessage = useCallback(
    (id: string) => {
      updateQueuedMessages(selectedSession.id, (currentMessages) =>
        currentMessages.filter((message) => message.id !== id)
      )
    },
    [selectedSession.id]
  )

  const handleEditQueuedMessage = useCallback(
    (id: string, text: string) => {
      updateQueuedMessages(selectedSession.id, (currentMessages) =>
        currentMessages.map((message) =>
          message.id === id ? editQueuedMessageText(message, text) : message
        )
      )
    },
    [selectedSession.id]
  )

  const handleSendQueuedMessage = useCallback(
    (id: string) => {
      const message = getQueuedMessages(selectedSession.id).find(
        (queuedMessage) => queuedMessage.id === id
      )

      if (message) {
        handleRemoveQueuedMessage(id)
        sendPromptMessage(message)
      }
    },
    [handleRemoveQueuedMessage, selectedSession.id, sendPromptMessage]
  )

  useEffect(() => {
    const { shouldSend, state } = advanceQueueDrain(queueDrainRef.current, {
      isEditing: isQueueEditing,
      isReady: isQueueDrainReady,
      sessionId: selectedSession.id
    })
    queueDrainRef.current = state

    const [nextMessage] = getQueuedMessages(selectedSession.id)

    if (shouldSend && nextMessage) {
      handleSendQueuedMessage(nextMessage.id)
    }
  }, [
    handleSendQueuedMessage,
    isQueueDrainReady,
    isQueueEditing,
    selectedSession.id
  ])

  const getMessageRegenerateMentions = useCallback(
    (messageId?: string): ChatMention[] => {
      if (!messageId) {
        return latestUserMentions
      }

      const messageIndex = messages.findIndex(
        (message) => message.id === messageId
      )

      if (messageIndex === -1) {
        return latestUserMentions
      }

      for (let index = messageIndex; index >= 0; index -= 1) {
        const candidateMessage = messages[index]

        if (candidateMessage?.role === "user") {
          return candidateMessage.metadata?.mentions ?? []
        }
      }

      return []
    },
    [latestUserMentions, messages]
  )

  const handleRegenerate = useCallback(
    (messageId?: string) => {
      clearError()
      setEditingMessageId(null)
      setEditingMessageText("")
      void regenerate({
        messageId,
        ...buildChatRequestOptions(getMessageRegenerateMentions(messageId))
      })
    },
    [
      buildChatRequestOptions,
      clearError,
      getMessageRegenerateMentions,
      regenerate
    ]
  )
  const handleStartEditMessage = useCallback((message: ChatUiMessage) => {
    setEditingMessageId(message.id)
    setEditingMessageText(getMessageText(message))
  }, [])

  const handleCancelEditMessage = useCallback(() => {
    setEditingMessageId(null)
    setEditingMessageText("")
  }, [])

  const handleStop = useCallback(() => {
    // Stopping halts the turn and holds queued follow-ups: they stay in the
    // queue but don't auto-send after the interrupt. A stopped turn never
    // resumes, so release the live todo run here too — the parts may still carry
    // an approval-requested entry, so this cannot wait on the
    // no-pending-approval condition.
    queueDrainRef.current.isHeld = true
    setPlanTodoRunId(undefined)
    clearTodos()
    void stop()
  }, [stop])

  const handleSubmitEditedMessage = useCallback(
    (message: ChatUiMessage) => {
      const normalizedText = editingMessageText.trim()

      if (message.role !== "user" || !normalizedText || isRequestPending) {
        return
      }

      clearError()
      setEditingMessageId(null)
      setEditingMessageText("")
      void sendMessage(
        {
          messageId: message.id,
          metadata: message.metadata,
          text: normalizedText
        },
        buildChatRequestOptions(message.metadata?.mentions ?? [])
      )
    },
    [
      buildChatRequestOptions,
      clearError,
      editingMessageText,
      isRequestPending,
      sendMessage
    ]
  )

  const contextWindowLabel = formatContextWindowLabel(
    selectedModelContextWindow
  )
  const contextUsageSegmentLabel: Record<
    ChatContextUsageSegment["key"],
    string
  > = {
    assistant: t("chat.composer.contextUsageAssistantMessages"),
    user: t("chat.composer.contextUsageUserMessages")
  }
  const contextUsageTotalCharacters = contextUsageSegments.reduce(
    (sum, segment) => sum + segment.characters,
    0
  )
  const contextUsage = {
    ariaLabel: t("chat.composer.contextUsageAriaLabel", {
      percent: contextUsagePercent
    }),
    hintLabel: t("chat.composer.contextUsageHint"),
    percent: contextUsagePercent,
    remainingLabel: t("chat.composer.contextUsageRemaining"),
    segments: contextUsageSegments.map((segment) => ({
      key: segment.key,
      label: contextUsageSegmentLabel[segment.key],
      percent:
        contextUsageTotalCharacters > 0
          ? (segment.characters / contextUsageTotalCharacters) *
            contextUsagePercent
          : 0,
      valueLabel: formatContextWindowLabel(segment.characters) ?? "0"
    })),
    summaryLabel: t("chat.composer.contextUsageUsed", {
      percent: contextUsagePercent
    }),
    threshold: autoCompact?.enabled ? autoCompact.threshold : undefined,
    thresholdFootnote: autoCompact?.enabled
      ? t("chat.composer.contextUsageAutoCompact", {
          threshold: autoCompact.threshold
        })
      : undefined,
    title: t("chat.composer.contextUsageTitle"),
    windowFootnote: contextWindowLabel
      ? t("chat.composer.contextUsageModelWindow", {
          window: contextWindowLabel
        })
      : undefined
  }

  const handleBestOfNStart = useCallback(
    (request: { models: { modelId: string }[]; prompt: string }) => {
      setAgentMode("agent")
      const options = buildChatRequestOptions([], "agent")
      void sendMessage(
        { text: request.prompt },
        {
          body: {
            ...options.body,
            bestOfN: request,
            imageMode: undefined
          }
        }
      )
      return Promise.resolve()
    },
    [buildChatRequestOptions, sendMessage]
  )

  const handleOpenWorktreeSurface = useCallback(
    (kind: "bestOfN" | "worktrees") => {
      onOpenPanelTab(kind)
      onProjectContextOpenChange(true)
    },
    [onOpenPanelTab, onProjectContextOpenChange]
  )

  const isBestOfNRunDisabled = isBestOfNStartDisabled(
    status,
    isAwaitingToolApproval,
    isImageMode
  )
  const worktreeSurfaces = useMemo<WorktreeSurfaces>(
    () => ({
      bestOfN: (
        <BestOfNSurface
          isRunDisabled={isBestOfNRunDisabled}
          models={getBestOfNModelOptions(modelGroups)}
          onStart={handleBestOfNStart}
          sessionId={selectedSession.id}
        />
      ),
      worktrees: <WorktreesSurface sessionId={selectedSession.id} />
    }),
    [handleBestOfNStart, isBestOfNRunDisabled, modelGroups, selectedSession.id]
  )

  return (
    <ChatProjectContextLayout
      activeArtifact={activeArtifact}
      activeTabId={sidePanelTabs.activeTabId}
      gitDiff={gitDiff}
      gitDiffScope={gitDiffScope}
      isDiffLoading={isProjectDiffLoading}
      isOpen={isProjectContextOpen}
      isTreeLoading={isLoadingProjectTreeItems}
      onCloseTab={onClosePanelTab}
      onCreateTab={onCreatePanelTab}
      onFocusTab={onFocusPanelTab}
      onOpenChange={onProjectContextOpenChange}
      onGitDiffScopeChange={onGitDiffScopeChange}
      onOpenTab={onOpenPanelTab}
      onRefresh={onRefreshProjectContext}
      openTabs={sidePanelTabs.openTabs}
      projectItems={projectTreeItems}
      selectedSession={selectedSession}
      worktreeSurfaces={worktreeSurfaces}
    >
      <div className="flex h-svh min-h-0 flex-col gap-6 overflow-hidden p-6">
        <ChatSessionHeader
          isProjectContextOpen={isProjectContextOpen}
          onOpenWorktreeSurface={handleOpenWorktreeSurface}
          onToggleProjectContext={onToggleProjectContext}
          selectedSession={selectedSession}
          sessionTitle={sessionTitle}
        />

        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <div className="relative min-h-0 flex-1">
            <ChatSessionTurnIndicator
              isVisible={isSessionTurnIndicatorVisible}
              key={selectedSession.id}
              scrollContainerRef={messagesScrollRef}
              turns={sessionTurns}
            />
            <ScrollShadow
              className={getChatMessagesScrollClassName(
                isSessionTurnIndicatorVisible
              )}
              onScroll={handleMessagesScroll}
              ref={messagesScrollRef}
            >
              {messages.length === 0 && !error ? (
                <div className="flex h-full items-center justify-center">
                  <div className="max-w-md text-center">
                    <h2 className="text-lg font-semibold">
                      {t("chat.placeholder.title")}
                    </h2>
                    <p className="mt-3 text-sm leading-6 text-muted-foreground">
                      {t("chat.placeholder.description")}
                    </p>
                  </div>
                </div>
              ) : (
                <div
                  className={cn("space-y-6", CHAT_READING_COLUMN_CLASS_NAME)}
                >
                  {messages.map((message) => {
                    if (
                      isLiveStatusPlaceholderMessage({
                        latestMessageId: latestMessage?.id,
                        message,
                        shouldShowAssistantLiveStatus
                      })
                    ) {
                      return null
                    }

                    return (
                      <ChatMessageItem
                        editingMessageId={editingMessageId}
                        editingMessageText={editingMessageText}
                        isEntering={isMessageEntering(message.id)}
                        isLatestAssistantMessage={
                          message.role === "assistant" &&
                          message.id === latestAssistantMessageId
                        }
                        isRequestPending={isRequestPending}
                        key={message.id}
                        liveWorkTimeStartedAt={requestStartedAt}
                        message={message}
                        messageActions={messageActions}
                        messageStyle={messageStyle}
                        onApprovalResponse={handleToolApprovalResponse}
                        onCancelEditMessage={handleCancelEditMessage}
                        onEditingMessageTextChange={setEditingMessageText}
                        onInputToolResult={handleInputToolResult}
                        onOpenArtifact={onOpenArtifact}
                        onRegenerate={handleRegenerate}
                        onStartEditMessage={handleStartEditMessage}
                        onSubmitEditedMessage={handleSubmitEditedMessage}
                        sessionId={selectedSession.id}
                        streamdownAnimation={streamdownAnimation}
                      />
                    )
                  })}
                  {shouldShowAssistantLiveStatus ? (
                    <AssistantLiveStatus
                      latestMessage={latestMessage}
                      requestPhase={requestPhase}
                      requestStartedAt={requestStartedAt}
                      status={
                        status === "streaming" ? "streaming" : "submitted"
                      }
                    />
                  ) : null}
                  {error && (
                    <ChatErrorActionBar
                      errorMessage={error.message}
                      isRegenerating={isRequestPending}
                      onDismiss={clearError}
                      onRegenerate={handleRegenerate}
                    />
                  )}
                  <div ref={messagesEndRef} />
                </div>
              )}
            </ScrollShadow>

            <AnimatePresence>
              {showScrollToBottom ? (
                <motion.div
                  animate={SCROLL_TO_BOTTOM_MOTION.animate}
                  className="absolute bottom-3 left-1/2 z-10"
                  exit={SCROLL_TO_BOTTOM_MOTION.initial}
                  initial={SCROLL_TO_BOTTOM_MOTION.initial}
                  transition={SCROLL_TO_BOTTOM_MOTION.transition}
                >
                  <Button
                    aria-label={t("chat.messageScroll.toBottom")}
                    className="shadow-md"
                    isIconOnly
                    onPress={handleScrollToBottom}
                    size="sm"
                    type="button"
                    variant="secondary"
                  >
                    <HugeiconsIcon
                      icon={ArrowDown02Icon}
                      size={16}
                      strokeWidth={2}
                    />
                  </Button>
                </motion.div>
              ) : null}
            </AnimatePresence>
          </div>

          <div className={CHAT_READING_COLUMN_CLASS_NAME}>
            <PromptInput
              agentMode={agentMode}
              agentModeAgentLabel={t("chat.composer.agentModeAgent")}
              agentModeChatLabel={t("chat.composer.agentModeChat")}
              agentModePlanLabel={t("chat.composer.agentModePlan")}
              agentModeToggleLabel={t("chat.composer.agentModeToggle")}
              commandPaletteEmptyLabel={t("chat.mentions.commandPaletteEmpty")}
              commandPaletteGroupLabel={t("chat.mentions.commandPaletteGroup")}
              commandPaletteImagenDescription={t(
                "chat.mentions.commandImagenDescription"
              )}
              commandPaletteImagenLabel={t("chat.mentions.commandImagenLabel")}
              commandPalettePlanDescription={t(
                "chat.mentions.commandPlanDescription"
              )}
              commandPalettePlanLabel={t("chat.mentions.commandPlanLabel")}
              commandPalettePromptDescription={t(
                "chat.mentions.commandPromptDescription"
              )}
              commandPalettePromptLabel={t("chat.mentions.commandPromptLabel")}
              commandPaletteSkillDescription={t(
                "chat.mentions.commandSkillDescription"
              )}
              commandPaletteSkillLabel={t("chat.mentions.commandSkillLabel")}
              commandPaletteWorkflowDescription={t(
                "chat.mentions.commandWorkflowDescription"
              )}
              commandPaletteWorkflowLabel={t(
                "chat.mentions.commandWorkflowLabel"
              )}
              footer={renderModelSlot(
                <ModelSelector
                  effortLabel={t("chat.model.effortLabel")}
                  effortLevelLabels={effortLevelLabels}
                  emptyActionLabel={t("chat.model.emptyAction")}
                  emptyLabel={t("chat.model.emptyDescription")}
                  groups={modelGroups}
                  modelEffort={modelEffort}
                  onEffortChange={onEffortChange}
                  onOpenSettings={onOpenSettings}
                  onValueChange={onModelChange}
                  searchEmptyLabel={t("chat.model.searchEmpty")}
                  searchPlaceholder={t("chat.model.searchPlaceholder")}
                  value={selectedModelValue}
                />,
                isRequestPending
              )}
              imageInputAttachLabel={t("chat.attachments.attach")}
              imageInputCountError={t("chat.attachments.countError")}
              // The Video skill takes an image as the clip's first frame.
              imageInputEnabled={
                isSelectedModelImageInputCapable || isVideoMode
              }
              imageInputImageLabel={t("chat.attachments.image")}
              imageInputListLabel={t("chat.attachments.ready")}
              imageInputNonVisionHint={t("chat.attachments.nonVisionHint")}
              imageInputPreviewLabel={t("chat.imagen.viewFull")}
              imageInputRemoveLabel={t("chat.attachments.remove")}
              imageInputSizeError={t("chat.attachments.sizeError")}
              imageInputTypeError={t("chat.attachments.typeError")}
              imageInputUnsupportedLabel={t("chat.attachments.unsupported")}
              addMenuLabel={t("chat.composer.addMenu")}
              imageSkill={imageSkill}
              isAgentModeToggleDisabled={isAgentModeToggleDisabled}
              isImageMode={isImageMode}
              videoSkill={videoSkill}
              skillsLabel={t("chat.composer.skillsGroup")}
              isLoadingFileItems={isLoadingFileItems}
              isLoadingPromptTemplateItems={isLoadingPromptTemplateItems}
              isLoadingSkillItems={isLoadingSkillItems}
              mentionEmptyLabel={t("chat.mentions.empty")}
              mentionFileGroupLabel={t("chat.mentions.filesGroup")}
              mentionFolderGroupLabel={t("chat.mentions.foldersGroup")}
              mentionGlobalSkillSourceLabel={t(
                "chat.mentions.globalSkillSource"
              )}
              mentionItems={mentionItems}
              mentionSkillEmptyLabel={t("chat.mentions.skillsEmpty")}
              mentionSkillGroupLabel={t("chat.mentions.skillsGroup")}
              mentionSkillItems={mentionSkillItems}
              mentionSkillSearchPlaceholder={t(
                "chat.mentions.skillsSearchPlaceholder"
              )}
              contextUsage={contextUsage}
              isOutputActive={isRequestPending}
              onAgentModeChange={handleAgentModeChange}
              onMentionQueryChange={onMentionQueryChange}
              onPermissionModeChange={setPermissionMode}
              onPromptTemplateQueryChange={onPromptTemplateQueryChange}
              onQueuedMessagesReorder={handleQueuedMessagesReorder}
              onRemoveQueuedMessage={handleRemoveQueuedMessage}
              onStop={handleStop}
              onSubmit={handleSubmit}
              permissionMode={permissionMode}
              permissionModeAcceptEditsLabel={t(
                "chat.promptInput.permissionMode.acceptEdits"
              )}
              permissionModeBypassLabel={t(
                "chat.promptInput.permissionMode.bypass"
              )}
              permissionModeDefaultLabel={t(
                "chat.promptInput.permissionMode.default"
              )}
              permissionModeToggleLabel={t(
                "chat.promptInput.permissionMode.title"
              )}
              placeholder={t("chat.composer.placeholder")}
              planHintDismissLabel={t("chat.planHint.dismiss")}
              planHintSwitchLabel={t("chat.planHint.switch")}
              planHintTitle={t("chat.planHint.title")}
              planQueue={planQueue}
              promptTemplateEmptyLabel={t("chat.mentions.promptTemplatesEmpty")}
              promptTemplateGroupLabel={t("chat.mentions.promptTemplatesGroup")}
              promptTemplateItems={promptTemplateItems}
              queuedMessages={queuedMessages}
              queuedMessagesLabel={t("chat.composer.queuedMessages")}
              queueEditLabel={t("chat.composer.queueEdit")}
              queueRemoveLabel={t("chat.composer.queueRemove")}
              queueReorderLabel={t("chat.composer.queueReorder")}
              queueSendLabel={t("chat.composer.queueSend")}
              draftKey={selectedSession.id}
              onEditQueuedMessage={handleEditQueuedMessage}
              onQueueEditingChange={setIsQueueEditing}
              onSendQueuedMessage={
                isTurnUnfinished ? undefined : handleSendQueuedMessage
              }
              status={status}
              stagedAttachments={stagedScreenCaptureAttachments}
              onStagedAttachmentRemoved={dismissStagedCapture}
              onStagedAttachmentsConsumed={consumeStagedCaptures}
              screenAwarenessEnabled={screenAwarenessEnabled}
              screenAwarenessErrorLabel={t("chat.screenAwareness.failed")}
              screenAwarenessSelectedTextLabel={t(
                "chat.screenAwareness.selected"
              )}
              screenAwarenessCaptureLabel={t("chat.screenAwareness.capture")}
              screenAwarenessImageLabel={t("chat.screenAwareness.image")}
              screenAwarenessTextLabel={t("chat.screenAwareness.text")}
              screenAwarenessRemoveImageLabel={t(
                "chat.screenAwareness.removeImage"
              )}
              screenAwarenessRemoveTextLabel={t(
                "chat.screenAwareness.removeText"
              )}
              stopLabel={t("chat.composer.stop")}
              submitLabel={t("chat.composer.send")}
            />
          </div>
        </div>
      </div>
    </ChatProjectContextLayout>
  )
}

const ChatPendingState = ({
  gitDiff,
  gitDiffScope,
  isLoadingFileItems,
  isLoadingPromptTemplateItems,
  isLoadingProjectTreeItems,
  isLoadingSkillItems,
  isProjectContextOpen,
  isProjectDiffLoading,
  modelEffort,
  modelGroups,
  onClosePanelTab,
  onCreatePanelTab,
  onEffortChange,
  onFocusPanelTab,
  onGitDiffScopeChange,
  onMentionQueryChange,
  onModelChange,
  onOpenPanelTab,
  onOpenSettings,
  onPromptTemplateQueryChange,
  onProjectContextOpenChange,
  onRefreshProjectContext,
  onToggleProjectContext,
  projectTreeItems,
  promptTemplateItems,
  selectedModelValue,
  selectedSession,
  sessionTitle,
  sidePanelTabs
}: {
  gitDiff?: GitProjectDiffOutput
  gitDiffScope: ProjectChangesScope
  isLoadingFileItems: boolean
  isLoadingPromptTemplateItems: boolean
  isLoadingProjectTreeItems: boolean
  isLoadingSkillItems: boolean
  isProjectContextOpen: boolean
  isProjectDiffLoading: boolean
  modelEffort: ModelEffortSettings
  modelGroups: ChatModelGroup[]
  onClosePanelTab: (id: PanelTabId) => void
  onCreatePanelTab: (kind: PanelSurfaceKind) => void
  onEffortChange: (
    provider: EffortProviderId,
    level: AnthropicEffortLevel | OpenAiEffortLevel
  ) => void
  onFocusPanelTab: (id: PanelTabId) => void
  onGitDiffScopeChange: (scope: ProjectChangesScope) => void
  onMentionQueryChange: (
    query: string | null,
    trigger: PromptMentionTrigger | null
  ) => void
  onModelChange: (value: string | null) => void
  onOpenPanelTab: (kind: PanelSurfaceKind) => void
  onOpenSettings: () => void
  onPromptTemplateQueryChange: (query: string | null) => void
  onProjectContextOpenChange: (isOpen: boolean) => void
  onRefreshProjectContext: () => void
  onToggleProjectContext: () => void
  projectTreeItems: ProjectSnapshotItem[]
  promptTemplateItems: PromptTemplate[]
  selectedModelValue: string
  selectedSession: ChatSessionSummary
  sessionTitle: string
  sidePanelTabs: SidePanelTabsState
}) => {
  const { t } = useI18n()
  const effortLevelLabels = useMemo(
    () => ({
      high: t("chat.model.effort.high"),
      low: t("chat.model.effort.low"),
      max: t("chat.model.effort.max"),
      medium: t("chat.model.effort.medium"),
      none: t("chat.model.effort.none"),
      xhigh: t("chat.model.effort.xhigh")
    }),
    [t]
  )

  return (
    <ChatProjectContextLayout
      activeTabId={sidePanelTabs.activeTabId}
      gitDiff={gitDiff}
      gitDiffScope={gitDiffScope}
      isDiffLoading={isProjectDiffLoading}
      isOpen={isProjectContextOpen}
      isTreeLoading={isLoadingProjectTreeItems}
      onCloseTab={onClosePanelTab}
      onCreateTab={onCreatePanelTab}
      onFocusTab={onFocusPanelTab}
      onOpenChange={onProjectContextOpenChange}
      onGitDiffScopeChange={onGitDiffScopeChange}
      onOpenTab={onOpenPanelTab}
      onRefresh={onRefreshProjectContext}
      openTabs={sidePanelTabs.openTabs}
      projectItems={projectTreeItems}
      selectedSession={selectedSession}
    >
      <div className="flex h-svh min-h-0 flex-col gap-6 overflow-hidden p-6">
        <ChatSessionHeader
          isProjectContextOpen={isProjectContextOpen}
          onToggleProjectContext={onToggleProjectContext}
          selectedSession={selectedSession}
          sessionTitle={sessionTitle}
        />

        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <ScrollShadow className="flex min-h-0 flex-1 items-center justify-center py-5">
            <div className="max-w-md text-center">
              <h2 className="text-lg font-semibold">{t("chat.loading")}</h2>
              <p className="mt-3 text-sm leading-6 text-muted-foreground">
                {t("chat.placeholder.description")}
              </p>
            </div>
          </ScrollShadow>

          <div className={CHAT_READING_COLUMN_CLASS_NAME}>
            <PromptInput
              agentMode="chat"
              agentModeAgentLabel={t("chat.composer.agentModeAgent")}
              agentModeChatLabel={t("chat.composer.agentModeChat")}
              agentModePlanLabel={t("chat.composer.agentModePlan")}
              agentModeToggleLabel={t("chat.composer.agentModeToggle")}
              commandPaletteEmptyLabel={t("chat.mentions.commandPaletteEmpty")}
              commandPaletteGroupLabel={t("chat.mentions.commandPaletteGroup")}
              commandPaletteImagenDescription={t(
                "chat.mentions.commandImagenDescription"
              )}
              commandPaletteImagenLabel={t("chat.mentions.commandImagenLabel")}
              commandPalettePlanDescription={t(
                "chat.mentions.commandPlanDescription"
              )}
              commandPalettePlanLabel={t("chat.mentions.commandPlanLabel")}
              commandPalettePromptDescription={t(
                "chat.mentions.commandPromptDescription"
              )}
              commandPalettePromptLabel={t("chat.mentions.commandPromptLabel")}
              commandPaletteSkillDescription={t(
                "chat.mentions.commandSkillDescription"
              )}
              commandPaletteSkillLabel={t("chat.mentions.commandSkillLabel")}
              commandPaletteWorkflowDescription={t(
                "chat.mentions.commandWorkflowDescription"
              )}
              commandPaletteWorkflowLabel={t(
                "chat.mentions.commandWorkflowLabel"
              )}
              disabled
              draftKey={selectedSession.id}
              footer={
                <ModelSelector
                  disabled
                  effortLabel={t("chat.model.effortLabel")}
                  effortLevelLabels={effortLevelLabels}
                  emptyActionLabel={t("chat.model.emptyAction")}
                  emptyLabel={t("chat.model.emptyDescription")}
                  groups={modelGroups}
                  modelEffort={modelEffort}
                  onEffortChange={onEffortChange}
                  onOpenSettings={onOpenSettings}
                  onValueChange={onModelChange}
                  searchEmptyLabel={t("chat.model.searchEmpty")}
                  searchPlaceholder={t("chat.model.searchPlaceholder")}
                  value={selectedModelValue}
                />
              }
              isLoadingFileItems={isLoadingFileItems}
              isLoadingPromptTemplateItems={isLoadingPromptTemplateItems}
              isLoadingSkillItems={isLoadingSkillItems}
              mentionEmptyLabel={t("chat.mentions.empty")}
              mentionFileGroupLabel={t("chat.mentions.filesGroup")}
              mentionFolderGroupLabel={t("chat.mentions.foldersGroup")}
              mentionGlobalSkillSourceLabel={t(
                "chat.mentions.globalSkillSource"
              )}
              mentionItems={[]}
              mentionSkillEmptyLabel={t("chat.mentions.skillsEmpty")}
              mentionSkillGroupLabel={t("chat.mentions.skillsGroup")}
              mentionSkillItems={[]}
              mentionSkillSearchPlaceholder={t(
                "chat.mentions.skillsSearchPlaceholder"
              )}
              onAgentModeChange={NOOP_AGENT_MODE_CHANGE}
              onMentionQueryChange={onMentionQueryChange}
              onPermissionModeChange={NOOP_PERMISSION_MODE_CHANGE}
              onPromptTemplateQueryChange={onPromptTemplateQueryChange}
              onSubmit={NOOP_PROMPT_SUBMIT}
              permissionMode="default"
              permissionModeAcceptEditsLabel={t(
                "chat.promptInput.permissionMode.acceptEdits"
              )}
              permissionModeBypassLabel={t(
                "chat.promptInput.permissionMode.bypass"
              )}
              permissionModeDefaultLabel={t(
                "chat.promptInput.permissionMode.default"
              )}
              permissionModeToggleLabel={t(
                "chat.promptInput.permissionMode.title"
              )}
              placeholder={t("chat.composer.placeholder")}
              planHintDismissLabel={t("chat.planHint.dismiss")}
              planHintSwitchLabel={t("chat.planHint.switch")}
              planHintTitle={t("chat.planHint.title")}
              promptTemplateEmptyLabel={t("chat.mentions.promptTemplatesEmpty")}
              promptTemplateGroupLabel={t("chat.mentions.promptTemplatesGroup")}
              promptTemplateItems={promptTemplateItems}
              stopLabel={t("chat.composer.stop")}
              submitLabel={t("chat.composer.send")}
            />
          </div>
        </div>
      </div>
    </ChatProjectContextLayout>
  )
}

const disposePanelTabRuntime = async ({
  chatSessionId,
  tab
}: {
  chatSessionId: string
  tab: ChatPanelTab
}): Promise<void> => {
  const runtimeSessionId = getPanelTabRuntimeSessionId(chatSessionId, tab)

  if (tab.kind === "browser") {
    await rpcClient.browser.dispose({
      chatSessionId,
      sessionId: runtimeSessionId
    })
    return
  }

  if (tab.kind === "terminal") {
    await rpcClient.terminal.dispose({ sessionId: runtimeSessionId })
  }
}

const disposePanelTabRuntimeSafely = async (
  input: Parameters<typeof disposePanelTabRuntime>[0]
): Promise<void> => {
  try {
    await disposePanelTabRuntime(input)
  } catch {
    // Closing a tab is already complete in the renderer; a view evicted by the
    // browser LRU or a shell that exited on its own needs no further cleanup.
  }
}

const ChatSessionPage = () => {
  const { t } = useI18n()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { sessionId } = Route.useParams()
  const [isProjectContextOpen, setProjectContextOpen] = useState(false)
  const [sidePanelTabs, setSidePanelTabs] = useState<SidePanelTabsState>(
    EMPTY_SIDE_PANEL_TABS_STATE
  )
  const panelSessionIdRef = useRef(sessionId)
  const sidePanelTabsRef = useRef(sidePanelTabs)
  sidePanelTabsRef.current = sidePanelTabs
  const [gitDiffScope, setGitDiffScope] = useState<ProjectChangesScope>(
    PROJECT_CHANGES_SCOPE_AGENT
  )
  const [activeArtifact, setActiveArtifact] = useState<ChatArtifactRef | null>(
    null
  )
  const [transport, setTransport] =
    useState<DefaultChatTransport<ChatUiMessage> | null>(null)

  useEffect(
    () => () => {
      for (const tab of sidePanelTabsRef.current.openTabs) {
        if (tab.instance > 1) {
          void disposePanelTabRuntimeSafely({
            chatSessionId: panelSessionIdRef.current,
            tab
          })
        }
      }
    },
    []
  )

  const chatSessionsQuery = useQuery({
    ...chatSessionsQueryOptions,
    refetchInterval: CHAT_SESSIONS_STATUS_REFETCH_INTERVAL_MS
  })
  const chatSessionMessagesQueryOptions = useMemo(
    () => getChatSessionMessagesQueryOptions(sessionId),
    [sessionId]
  )
  const projectTreeItemsQueryOptions = useMemo(
    () =>
      orpc.projectSnapshots.listFiles.queryOptions({
        input: {
          limit: PROJECT_TREE_ITEM_LIMIT,
          query: "",
          sessionId
        }
      }),
    [sessionId]
  )
  const snapshotStateQueryOptions = useMemo(
    () =>
      orpc.projectSnapshots.ensure.queryOptions({
        input: {
          sessionId
        }
      }),
    [sessionId]
  )
  const settingsQuery = useQuery(settingsQueryOptions)
  const session = useMemo(
    () => chatSessionsQuery.data?.find((item) => item.id === sessionId),
    [chatSessionsQuery.data, sessionId]
  )
  const agentEditedPaths = useMemo(
    () => session?.agentEditedPaths ?? [],
    [session]
  )
  const gitDiffQueryOptions = useMemo(
    () =>
      orpc.git.diff.queryOptions({
        input: getProjectGitDiffInput({
          agentEditedPaths,
          scope: gitDiffScope,
          sessionId
        })
      }),
    [agentEditedPaths, gitDiffScope, sessionId]
  )
  const sessionExists = Boolean(session)
  const persistedMessagesQuery = useQuery({
    ...chatSessionMessagesQueryOptions,
    enabled: sessionExists
  })
  const _snapshotStateQuery = useQuery({
    ...snapshotStateQueryOptions,
    enabled: sessionExists
  })
  const {
    handleMentionQueryChange,
    handlePromptTemplateQueryChange,
    isLoadingFileItems,
    isLoadingPromptTemplateItems,
    isLoadingSkillItems,
    mentionItems,
    mentionSkillItems,
    promptTemplateItems
  } = useChatMentionSuggestions({
    selectedSession: session,
    sessionExists,
    sessionId
  })
  const gitDiffQuery = useQuery({
    ...gitDiffQueryOptions,
    enabled:
      sessionExists &&
      shouldFetchProjectGitDiff({ agentEditedPaths, scope: gitDiffScope }),
    refetchInterval: CHAT_SESSIONS_STATUS_REFETCH_INTERVAL_MS
  })
  const projectTreeItemsQuery = useQuery({
    ...projectTreeItemsQueryOptions,
    enabled: sessionExists
  })
  const modelGroups = useMemo(
    () =>
      settingsQuery.data ? buildChatModelGroups(settingsQuery.data.ai) : [],
    [settingsQuery.data]
  )
  const selectedModelValue = useMemo(
    () =>
      settingsQuery.data && session
        ? resolveChatModelValue({
            defaultModel: settingsQuery.data.ai.defaultModel,
            groups: modelGroups,
            sessionModelId: session.modelId
          })
        : "",
    [modelGroups, session, settingsQuery.data]
  )
  const modelEffort = settingsQuery.data?.ai.modelEffort ?? DEFAULT_MODEL_EFFORT
  // Optimistic model switch: the selector stays enabled during the persistence
  // window, so rapid re-switches are last-write-wins over local IPC (which
  // serializes in practice). No ordering guards needed.
  const setModelMutation = useMutation({
    mutationFn: async (modelId: string | null) => {
      const nextSession = await rpcClient.chatSessions.setModel({
        modelId,
        sessionId
      })
      const shouldPersistDefaultModel =
        Boolean(modelId) && settingsQuery.data?.ai.defaultModel !== modelId
      const nextSettings =
        modelId && shouldPersistDefaultModel && settingsQuery.data
          ? await rpcClient.settings.update({
              ai: buildAiSettingsWithDefaultModel(
                settingsQuery.data.ai,
                modelId
              )
            })
          : null

      return {
        nextSession,
        nextSettings
      }
    },
    onMutate: async (modelId) => {
      // The sessions list refetches on an interval; cancel in-flight reads so a
      // refetch of pre-commit DB state can't clobber the optimistic value.
      await queryClient.cancelQueries({
        queryKey: chatSessionsQueryOptions.queryKey
      })
      await queryClient.cancelQueries({
        queryKey: settingsQueryOptions.queryKey
      })

      const previousSessions = queryClient.getQueryData<
        ChatSessionSummary[] | undefined
      >(chatSessionsQueryOptions.queryKey)
      const previousSettings = queryClient.getQueryData(
        settingsQueryOptions.queryKey
      )

      if (session) {
        queryClient.setQueryData(
          chatSessionsQueryOptions.queryKey,
          upsertChatSession({
            nextSession: { ...session, modelId },
            sessions: previousSessions
          })
        )
      }

      const shouldPersistDefaultModel =
        Boolean(modelId) && previousSettings?.ai.defaultModel !== modelId

      if (modelId && shouldPersistDefaultModel && previousSettings) {
        queryClient.setQueryData(settingsQueryOptions.queryKey, {
          ...previousSettings,
          ai: buildAiSettingsWithDefaultModel(previousSettings.ai, modelId)
        })
      }

      return { previousSessions, previousSettings }
    },
    onError: (_error, _modelId, context) => {
      if (!context) {
        return
      }

      queryClient.setQueryData(
        chatSessionsQueryOptions.queryKey,
        context.previousSessions
      )
      queryClient.setQueryData(
        settingsQueryOptions.queryKey,
        context.previousSettings
      )
    },
    onSuccess: ({ nextSession, nextSettings }) => {
      queryClient.setQueryData<ChatSessionSummary[] | undefined>(
        chatSessionsQueryOptions.queryKey,
        (sessions) =>
          upsertChatSession({
            nextSession,
            sessions
          })
      )

      if (nextSettings) {
        queryClient.setQueryData(settingsQueryOptions.queryKey, nextSettings)
      }
    }
  })
  const setEffortMutation = useMutation({
    mutationFn: async (next: ModelEffortSettings) => {
      if (!settingsQuery.data) {
        return null
      }

      const nextSettings = await rpcClient.settings.update({
        ai: { ...settingsQuery.data.ai, modelEffort: next }
      })

      return nextSettings
    },
    onSuccess: (nextSettings) => {
      if (nextSettings) {
        queryClient.setQueryData(settingsQueryOptions.queryKey, nextSettings)
      }
    }
  })
  const persistedMessages = useMemo(
    () =>
      (persistedMessagesQuery.data?.messages ?? []).map(toRuntimeChatMessage),
    [persistedMessagesQuery.data?.messages]
  )

  useEffect(() => {
    let disposed = false

    const prepareTransport = async (): Promise<void> => {
      const nextTransport = await getChatTransport<ChatUiMessage>()

      if (!disposed) {
        setTransport(nextTransport)
      }
    }

    prepareTransport()

    return () => {
      disposed = true
    }
  }, [])

  useEffect(() => {
    let disposed = false

    const syncLastOpenedAt = async (): Promise<void> => {
      if (!chatSessionsQuery.isSuccess || !sessionExists) {
        return
      }

      const openedSession = await rpcClient.chatSessions.open({ sessionId })

      if (disposed) {
        return
      }

      queryClient.setQueryData<ChatSessionSummary[] | undefined>(
        chatSessionsQueryOptions.queryKey,
        (previousSessions) =>
          upsertChatSession({
            nextSession: openedSession,
            sessions: previousSessions
          })
      )
    }

    const syncLastOpenedAtSafely = async (): Promise<void> => {
      try {
        await syncLastOpenedAt()
      } catch {
        // Ignore stale open failures and let the route fall back to its empty state.
      }
    }

    syncLastOpenedAtSafely()

    return () => {
      disposed = true
    }
  }, [chatSessionsQuery.isSuccess, queryClient, sessionExists, sessionId])

  const handleChatFinish = useCallback(() => {
    void queryClient.invalidateQueries({
      queryKey: chatSessionsQueryOptions.queryKey
    })
    void queryClient.invalidateQueries({
      queryKey: chatSessionMessagesQueryOptions.queryKey
    })
  }, [chatSessionMessagesQueryOptions.queryKey, queryClient])

  const handleModelChange = useCallback(
    (nextValue: string | null) => {
      setModelMutation.mutate(nextValue)
    },
    [setModelMutation]
  )
  const handleEffortChange = useCallback(
    (
      provider: EffortProviderId,
      level: AnthropicEffortLevel | OpenAiEffortLevel
    ) => {
      setEffortMutation.mutate({ ...modelEffort, [provider]: level })
    },
    [modelEffort, setEffortMutation]
  )

  const handleOpenSettings = useCallback(() => {
    window.electron.ipcRenderer.send("open-settings", "providers")
  }, [])
  const handleProjectContextOpenChange = useCallback((isOpen: boolean) => {
    setProjectContextOpen(isOpen)
  }, [])
  const handleGitDiffScopeChange = useCallback((scope: ProjectChangesScope) => {
    setGitDiffScope(scope)
  }, [])
  const handleRefreshProjectContext = useCallback(() => {
    void queryClient.invalidateQueries({
      queryKey: chatSessionsQueryOptions.queryKey
    })
    void queryClient.invalidateQueries({
      queryKey: gitDiffQueryOptions.queryKey
    })
    void queryClient.invalidateQueries({
      queryKey: projectTreeItemsQueryOptions.queryKey
    })
    void queryClient.invalidateQueries({
      queryKey: snapshotStateQueryOptions.queryKey
    })
  }, [
    gitDiffQueryOptions.queryKey,
    projectTreeItemsQueryOptions.queryKey,
    queryClient,
    snapshotStateQueryOptions.queryKey
  ])
  const handleToggleProjectContext = useCallback(() => {
    setProjectContextOpen((currentValue) => !currentValue)
  }, [])
  const handleOpenPanelTab = useCallback((kind: PanelSurfaceKind) => {
    setSidePanelTabs((state) => openPanelTab(state, kind))
  }, [])
  const handleCreatePanelTab = useCallback((kind: PanelSurfaceKind) => {
    setSidePanelTabs((state) => createPanelTab(state, kind))
  }, [])
  const handleClosePanelTab = useCallback(
    (id: PanelTabId) => {
      const tab = sidePanelTabs.openTabs.find(
        (candidate) => candidate.id === id
      )

      if (tab) {
        void disposePanelTabRuntimeSafely({ chatSessionId: sessionId, tab })
      }

      setSidePanelTabs((state) => closePanelTab(state, id))
    },
    [sessionId, sidePanelTabs.openTabs]
  )
  const handleFocusPanelTab = useCallback((id: PanelTabId) => {
    setSidePanelTabs((state) => focusPanelTab(state, id))
  }, [])
  const handleOpenArtifact = useCallback((artifact: ChatArtifactRef) => {
    setActiveArtifact(artifact)
    setSidePanelTabs((state) => openPanelTab(state, "artifact"))
    setProjectContextOpen(true)
  }, [])

  // Tab sessions belong to one chat session: artifact paths are
  // project-relative and the terminal/browser instances are keyed by session,
  // so switching sessions starts over from the launcher empty state. The home
  // page's panel trigger creates a session and lands here, so its parked
  // request is consumed in the same pass.
  useEffect(() => {
    const previousSessionId = panelSessionIdRef.current

    for (const tab of sidePanelTabsRef.current.openTabs) {
      if (tab.instance > 1) {
        void disposePanelTabRuntimeSafely({
          chatSessionId: previousSessionId,
          tab
        })
      }
    }

    panelSessionIdRef.current = sessionId
    setActiveArtifact(null)
    setSidePanelTabs(EMPTY_SIDE_PANEL_TABS_STATE)

    if (consumePanelOpenRequest()) {
      setProjectContextOpen(true)
    }
  }, [sessionId])

  // An agent-driven navigation reveals the page it is acting on: the user and
  // the agent share one view per session, so what the agent does has to be
  // visible while it happens. User-initiated pushes are ignored — they are the
  // echo of an action the panel already performed. The agent `browser` tool is
  // the only producer of `initiator: "agent"`.
  useEffect(() => {
    const unsubscribe = window.electron.onBrowserState((payload) => {
      if (payload.sessionId !== sessionId || payload.initiator !== "agent") {
        return
      }

      setSidePanelTabs((state) => openPanelTab(state, "browser"))
      setProjectContextOpen(true)
    })

    return unsubscribe
  }, [sessionId])

  // A sidebar child row (Best-of-N candidate, kept workspace) asks for its
  // surface; it may arrive before or after this session mounts.
  const panelSurfaceRequest = usePanelSurfaceRequest()
  useEffect(() => {
    if (!panelSurfaceRequest || panelSurfaceRequest.sessionId !== sessionId) {
      return
    }
    setSidePanelTabs((state) => openPanelTab(state, panelSurfaceRequest.kind))
    setProjectContextOpen(true)
    clearPanelSurfaceRequest()
  }, [panelSurfaceRequest, sessionId])

  const handleGoHome = useCallback(() => {
    navigate({ to: "/" })
  }, [navigate])

  if (chatSessionsQuery.isPending) {
    return (
      <section className="flex flex-1 items-center justify-center p-6">
        <div className="w-full max-w-xl rounded-3xl border border-border bg-card p-8 text-center shadow-sm">
          <p className="text-sm text-muted-foreground">{t("chat.loading")}</p>
        </div>
      </section>
    )
  }

  if (!session) {
    return (
      <section className="flex flex-1 items-center justify-center p-6">
        <div className="w-full max-w-xl rounded-3xl border border-border bg-card p-8 text-center shadow-sm">
          <h1 className="text-xl font-semibold">{t("chat.missing.title")}</h1>
          <p className="mt-3 text-sm text-muted-foreground">
            {t("chat.missing.description")}
          </p>
          <Button className="mt-6" onPress={handleGoHome}>
            {t("chat.missing.action")}
          </Button>
        </div>
      </section>
    )
  }

  const sessionTitle = getChatSessionTitle({
    fallbackTitle: t("home.actions.newChat"),
    session
  })
  const chatSettings = settingsQuery.data?.chat

  return (
    <section className="flex min-h-0 flex-1 overflow-hidden">
      <InvocationStatus sessionId={sessionId} />
      <CheckpointRestoreHost sessionId={sessionId} />
      {transport && persistedMessagesQuery.isSuccess ? (
        <ChatRuntime
          activeArtifact={activeArtifact}
          agentsEnabled={settingsQuery.data?.agents.enabled ?? false}
          autoCompact={chatSettings?.autoCompact}
          defaultPermissionMode={
            settingsQuery.data?.agents.defaultPermissionMode ?? "default"
          }
          gitDiff={gitDiffQuery.data}
          gitDiffScope={gitDiffScope}
          initialMessages={persistedMessages}
          isLoadingFileItems={isLoadingFileItems}
          isLoadingPromptTemplateItems={isLoadingPromptTemplateItems}
          isLoadingProjectTreeItems={projectTreeItemsQuery.isFetching}
          isLoadingSkillItems={isLoadingSkillItems}
          isProjectContextOpen={isProjectContextOpen}
          isProjectDiffLoading={gitDiffQuery.isFetching}
          mentionItems={mentionItems}
          mentionSkillItems={mentionSkillItems}
          modelEffort={modelEffort}
          modelGroups={modelGroups}
          onChatFinish={handleChatFinish}
          onClosePanelTab={handleClosePanelTab}
          onCreatePanelTab={handleCreatePanelTab}
          onEffortChange={handleEffortChange}
          onFocusPanelTab={handleFocusPanelTab}
          onGitDiffScopeChange={handleGitDiffScopeChange}
          onMentionQueryChange={handleMentionQueryChange}
          onModelChange={handleModelChange}
          onOpenArtifact={handleOpenArtifact}
          onOpenPanelTab={handleOpenPanelTab}
          onOpenSettings={handleOpenSettings}
          onPromptTemplateQueryChange={handlePromptTemplateQueryChange}
          onProjectContextOpenChange={handleProjectContextOpenChange}
          onRefreshProjectContext={handleRefreshProjectContext}
          onSyncPersistedMessagesAfterFinish={async () => {
            // The post-turn repair must read the just-persisted transcript;
            // the global 60s staleTime would otherwise hand back the pre-turn
            // cache and wipe the latest exchange from the live messages.
            const result = await queryClient.fetchQuery({
              ...chatSessionMessagesQueryOptions,
              staleTime: 0
            })

            return result.messages.map(toRuntimeChatMessage)
          }}
          onToggleProjectContext={handleToggleProjectContext}
          projectTreeItems={projectTreeItemsQuery.data?.files ?? []}
          promptTemplateItems={promptTemplateItems}
          selectedModelValue={selectedModelValue}
          screenAwarenessEnabled={isScreenAwarenessEnabled(settingsQuery.data)}
          selectedSession={session}
          sessionTitle={sessionTitle}
          sidePanelTabs={sidePanelTabs}
          streamdownAnimation={getChatStreamdownAnimation(chatSettings)}
          messageActions={getChatMessageActions(chatSettings)}
          messageStyle={getChatMessageStyle(chatSettings)}
          transport={transport}
        />
      ) : (
        <ChatPendingState
          gitDiff={gitDiffQuery.data}
          gitDiffScope={gitDiffScope}
          isLoadingFileItems={isLoadingFileItems}
          isLoadingPromptTemplateItems={isLoadingPromptTemplateItems}
          isLoadingProjectTreeItems={projectTreeItemsQuery.isFetching}
          isLoadingSkillItems={isLoadingSkillItems}
          isProjectContextOpen={isProjectContextOpen}
          isProjectDiffLoading={gitDiffQuery.isFetching}
          modelEffort={modelEffort}
          modelGroups={modelGroups}
          onClosePanelTab={handleClosePanelTab}
          onCreatePanelTab={handleCreatePanelTab}
          onEffortChange={handleEffortChange}
          onFocusPanelTab={handleFocusPanelTab}
          onGitDiffScopeChange={handleGitDiffScopeChange}
          onMentionQueryChange={handleMentionQueryChange}
          onModelChange={handleModelChange}
          onOpenPanelTab={handleOpenPanelTab}
          onOpenSettings={handleOpenSettings}
          onPromptTemplateQueryChange={handlePromptTemplateQueryChange}
          onProjectContextOpenChange={handleProjectContextOpenChange}
          onRefreshProjectContext={handleRefreshProjectContext}
          onToggleProjectContext={handleToggleProjectContext}
          projectTreeItems={projectTreeItemsQuery.data?.files ?? []}
          promptTemplateItems={promptTemplateItems}
          selectedModelValue={selectedModelValue}
          selectedSession={session}
          sessionTitle={sessionTitle}
          sidePanelTabs={sidePanelTabs}
        />
      )}
    </section>
  )
}

export const Route = createFileRoute("/chat/$sessionId")({
  component: ChatSessionPage
})
