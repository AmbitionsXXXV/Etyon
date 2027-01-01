import {
  AgentRunsOutputSchema,
  InspectAgentRunInputSchema,
  InspectAgentRunOutputSchema,
  ListAgentRunsInputSchema,
  ListPendingAgentApprovalsInputSchema,
  PendingAgentApprovalsOutputSchema,
  GetSessionPlanInputSchema,
  SessionPlanOutputSchema,
  SetSessionPlanStatusInputSchema,
  AppSettingsSchema,
  ArchiveChatSessionInputSchema,
  BrowserCookieSourcesOutputSchema,
  BrowserEnsureInputSchema,
  BrowserImportCookiesInputSchema,
  BrowserImportCookiesOutputSchema,
  BrowserMutationOutputSchema,
  BrowserNavigateInputSchema,
  BrowserPickElementOutputSchema,
  BrowserSessionInputSchema,
  BrowserSetBoundsInputSchema,
  BrowserSetVisibleInputSchema,
  BrowserStateSchema,
  ChatSessionSummarySchema,
  ChatSessionMemoryOutputSchema,
  ChatSessionMessagesInputSchema,
  ChatSessionMessagesOutputSchema,
  ChatSessionsListOutputSchema,
  CreateChatSessionInputSchema,
  CursorAuthPollLoginInputSchema,
  CursorAuthPollLoginOutputSchema,
  CursorAuthStartLoginOutputSchema,
  CursorAuthStatusOutputSchema,
  CursorModelsOutputSchema,
  DeleteMemoryEntryInputSchema,
  DeleteMemoryEntryOutputSchema,
  EnsureProjectSnapshotInputSchema,
  FontListOutputSchema,
  GitCommitInputSchema,
  GitCommitOutputSchema,
  GitProjectDiffInputSchema,
  GitProjectDiffOutputSchema,
  ListCheckpointsInputSchema,
  ListInvocationsInputSchema,
  McpServerInputSchema,
  McpStatusOutputSchema,
  WebFetchInputSchema,
  WebFetchOutputSchema,
  WebSearchInputSchema,
  WebSearchOutputSchema,
  ListInvocationsOutputSchema,
  ResolveInvocationInputSchema,
  PreviewCheckpointInputSchema,
  PreviewCheckpointOutputSchema,
  ListCheckpointsOutputSchema,
  RestoreCheckpointInputSchema,
  RestoreCheckpointOutputSchema,
  InstallMemoryEmbeddingModelInputSchema,
  ListMemoryEntriesInputSchema,
  MemoryEmbeddingModelsOutputSchema,
  MemoryEntriesOutputSchema,
  MemoryStatsOutputSchema,
  ListProjectSnapshotFilesInputSchema,
  ListProjectSnapshotFilesOutputSchema,
  ReadAgentArtifactInputSchema,
  ReadAgentArtifactOutputSchema,
  ReadArtifactFileInputSchema,
  ReadArtifactFileOutputSchema,
  RespondToChildApprovalInputSchema,
  RespondToChildApprovalOutputSchema,
  ReadProjectBinaryFileInputSchema,
  ReadProjectBinaryFileOutputSchema,
  ReadProjectFileInputSchema,
  ReadProjectFileOutputSchema,
  LogEventSchema,
  OpenChatSessionInputSchema,
  PingInputSchema,
  PingOutputSchema,
  PluginsListOutputSchema,
  PluginsSetEnabledInputSchema,
  PluginsSetEnabledOutputSchema,
  ProjectSnapshotStateSchema,
  ProviderFetchModelsInputSchema,
  ProviderFetchModelsOutputSchema,
  ArchiveProjectChatsInputSchema,
  RemoveProjectInputSchema,
  RenameProjectInputSchema,
  SetCollapsedProjectsInputSchema,
  SetChatSessionModelInputSchema,
  SetProjectPinnedInputSchema,
  SetProjectOrderInputSchema,
  SetSidebarWidthInputSchema,
  SetPinnedChatSessionInputSchema,
  ServerUrlOutputSchema,
  SidebarUiStateSchema,
  SkillsListOutputSchema,
  PromptTemplatesListOutputSchema,
  TelegramTestConnectionInputSchema,
  TelegramTestConnectionOutputSchema,
  TerminalDisposeInputSchema,
  TerminalEnsureInputSchema,
  TerminalEnsureOutputSchema,
  TerminalMutationOutputSchema,
  TerminalResizeInputSchema,
  TestProxyInputSchema,
  TestProxyOutputSchema,
  RtkTokenSavingsOutputSchema,
  OpenUpdateLinkOutputSchema,
  UpdateSettingsSchema,
  UpdateStatusSchema
} from "@etyon/rpc"
import { ORPCError } from "@orpc/server"
import { BrowserWindow } from "electron"

import {
  inspectAgentRun,
  listAgentRuns,
  listPendingAgentApprovals,
  readAgentArtifact
} from "@/main/agents/agent-run-inspection"
import { readArtifactFileWithRecovery } from "@/main/agents/artifact-recovery"
import { automationRouter } from "@/main/agents/automation/rpc"
import {
  configureCheckpointRetention,
  getCheckpoint,
  listCheckpoints,
  previewBashCheckpoint,
  restoreBashCheckpoint,
  restoreFileCheckpoint
} from "@/main/agents/checkpoints"
import { respondToChildApproval } from "@/main/agents/child-approval"
import type { RememberableChildCommand } from "@/main/agents/child-approval"
import {
  listInvocations,
  resolveInvocationOutcome
} from "@/main/agents/invocation-ledger"
import {
  connectMcpServer,
  disconnectMcpServer,
  listMcpStatuses,
  syncMcpConnections
} from "@/main/agents/mcp/client-manager"
import { protectMcpCredentials } from "@/main/agents/mcp/credentials"
import {
  getSessionPlan,
  setSessionPlanStatus
} from "@/main/agents/session-plans"
import { protectWebToolsCredentials } from "@/main/agents/web/credentials"
import { fetchPublicText } from "@/main/agents/web/fetch"
import { searchWeb } from "@/main/agents/web/web-tools"
import { syncRuntimeIcon } from "@/main/app-metadata"
import {
  BrowserCookieImportError,
  importCookies,
  listCookieSources
} from "@/main/browser/cookie-import"
import {
  cancelElementPick,
  runElementPick
} from "@/main/browser/element-picker"
import {
  disposeBrowserView,
  ensureBrowserView,
  goBackBrowserView,
  goForwardBrowserView,
  navigateBrowserView,
  reloadBrowserView,
  setBrowserViewBounds,
  setBrowserViewVisible,
  stopBrowserView
} from "@/main/browser/manager"
import {
  isAllowedBrowserUrl,
  normalizeBrowserUrlInput
} from "@/main/browser/url-policy"
import { listChatMessages } from "@/main/chat-messages"
import { getChatSessionMemory } from "@/main/chat-session-memory"
import {
  archiveChatSession,
  archiveProjectChatSessions,
  createChatSession,
  getChatSessionById,
  listChatSessions,
  openChatSession,
  removeProjectChatSessions,
  setChatSessionModel,
  setChatSessionPinned
} from "@/main/chat-sessions"
import {
  fetchCursorModels,
  getCursorAuthStatus,
  logoutCursorAuth,
  pollCursorAuthLogin,
  startCursorAuthLogin
} from "@/main/cursor-auth/service"
import { listSystemFonts } from "@/main/fonts"
import { commitFiles } from "@/main/git-commit"
import { getGitProjectDiff } from "@/main/git-project-status"
import { getLocalConnectionToken } from "@/main/local-connection"
import { dispatch, enrichLogEvent } from "@/main/logger"
import {
  deleteMemoryEntry,
  getMemoryStats,
  listMemoryEntries
} from "@/main/memory"
import {
  installMemoryEmbeddingModel,
  listMemoryEmbeddingModels
} from "@/main/memory/embedding-models"
import { refreshLocalizedAppShell } from "@/main/native-ui"
import {
  listBuiltInPlugins,
  setBuiltInPluginEnabledState
} from "@/main/plugins/registry"
import {
  ensureProjectSnapshot,
  listProjectSnapshotFiles,
  readProjectBinaryFile,
  readProjectFile
} from "@/main/project-snapshot"
import { fetchProviderModels } from "@/main/providers/fetch-provider-models"
import { testProxy } from "@/main/proxy/test-proxy"
import { agentTuningRouter } from "@/main/rpc/agent-tuning-procedures"
import { rpc } from "@/main/rpc/context"
import type { AppRpcContext } from "@/main/rpc/context"
import { localAccountsRouter } from "@/main/rpc/local-accounts-procedures"
import { withRpcSessionMutation } from "@/main/rpc/session-mutation"
import {
  bestOfNRouter,
  hooksRouter,
  worktreesRouter
} from "@/main/rpc/worktree-procedures"
import { getRtkTokenSavings } from "@/main/rtk-token-savings"
import {
  startScreenAwarenessHelper,
  stopScreenAwarenessHelper
} from "@/main/screen-awareness"
import { getServerUrl } from "@/main/server/server-url"
import { getSettings, updateSettings } from "@/main/settings"
import {
  getSidebarUiState,
  removeProjectUiState,
  setCollapsedProjectPaths,
  setProjectDisplayName,
  setProjectOrder,
  setProjectPinned,
  setSidebarWidthPx
} from "@/main/sidebar-ui-state"
import { listSkillPromptTemplates, listSkills } from "@/main/skills"
import { startupSettingsEqual, syncStartupSettings } from "@/main/startup"
import { syncTelegramBridge } from "@/main/telegram/bridge"
import { testTelegramConnection } from "@/main/telegram/test-connection"
import {
  disposePty,
  ensurePtySession,
  resizePty
} from "@/main/terminal/pty-manager"
import {
  checkForUpdates,
  getUpdateStatus,
  openUpdateDownload,
  openUpdateReleasePage
} from "@/main/updates"

const loggerEmit = rpc.input(LogEventSchema).handler(({ context, input }) => {
  const enriched = enrichLogEvent({
    ...input,
    request_id: context.requestId ?? input.request_id,
    transport: context.transport
  })
  dispatch(enriched)
})

const broadcastSidebarState = (state: ReturnType<typeof getSidebarUiState>) => {
  for (const win of BrowserWindow.getAllWindows()) {
    win.webContents.send("sidebar-state-changed", state)
  }
}

const applySettingsUpdate = async (
  input: Parameters<typeof updateSettings>[0]
): Promise<ReturnType<typeof updateSettings>> => {
  const previousSettings = getSettings()
  const result = updateSettings({
    ...input,
    ...(input.mcp ? { mcp: protectMcpCredentials(input.mcp) } : {}),
    ...(input.webTools
      ? { webTools: protectWebToolsCredentials(input.webTools) }
      : {})
  })
  configureCheckpointRetention(result.agents.checkpoints)
  void syncMcpConnections()

  if (!startupSettingsEqual(previousSettings, result)) {
    syncStartupSettings(result)
  }

  if (previousSettings.appIcon !== result.appIcon) {
    syncRuntimeIcon(result.appIcon)
  }

  if (
    previousSettings.screenAwareness.enabled !== result.screenAwareness.enabled
  ) {
    if (result.screenAwareness.enabled) {
      startScreenAwarenessHelper()
    } else {
      for (const win of BrowserWindow.getAllWindows()) {
        win.webContents.send("settings-changed", result)
      }
      await stopScreenAwarenessHelper()
    }
  }
  refreshLocalizedAppShell()
  syncTelegramBridge(result)
  for (const win of BrowserWindow.getAllWindows()) {
    win.webContents.send("settings-changed", result)
  }

  return result
}

// Persists a remembered bash command for a delegated child, deduped by
// (toolName, projectPath, command) so a re-remember resets the TTL. Mirrors the
// renderer's parent-flow remember and broadcasts settings-changed via
// applySettingsUpdate so the settings UI stays in sync. The dangerous-command
// guard already ran in respondToChildApproval, which only returns a command here
// when it is safe to remember.
const rememberChildBashCommand = async ({
  command,
  projectPath
}: RememberableChildCommand): Promise<void> => {
  const settings = getSettings()
  const rule = {
    command,
    createdAt: new Date().toISOString(),
    projectPath,
    toolName: "bash"
  }
  const commandAllowlist = [
    ...settings.agents.approvals.commandAllowlist.filter(
      (entry) =>
        entry.toolName !== rule.toolName ||
        entry.projectPath !== rule.projectPath ||
        entry.command !== rule.command
    ),
    rule
  ]

  await applySettingsUpdate({
    agents: {
      ...settings.agents,
      approvals: {
        ...settings.agents.approvals,
        commandAllowlist
      }
    }
  })
}

const fontsList = rpc
  .output(FontListOutputSchema)
  .handler(() => listSystemFonts())

const cursorAuthFetchModels = rpc
  .output(CursorModelsOutputSchema)
  .handler(() => fetchCursorModels())

const cursorAuthLogout = rpc
  .output(CursorAuthStatusOutputSchema)
  .handler(() => logoutCursorAuth())

const cursorAuthPollLogin = rpc
  .input(CursorAuthPollLoginInputSchema)
  .output(CursorAuthPollLoginOutputSchema)
  .handler(({ input }) => pollCursorAuthLogin(input))

const cursorAuthStartLogin = rpc
  .output(CursorAuthStartLoginOutputSchema)
  .handler(() => startCursorAuthLogin())

const cursorAuthStatus = rpc
  .output(CursorAuthStatusOutputSchema)
  .handler(() => getCursorAuthStatus())

const gitProjectDiff = rpc
  .input(GitProjectDiffInputSchema)
  .output(GitProjectDiffOutputSchema)
  .handler(async ({ context, input }) => {
    const session = await getChatSessionById(context.db, input.sessionId)

    if (!session) {
      throw new Error(`Chat session not found: ${input.sessionId}`)
    }

    return getGitProjectDiff(session.projectPath, {
      paths: input.paths
    })
  })

const gitCommit = rpc
  .input(GitCommitInputSchema)
  .output(GitCommitOutputSchema)
  .handler(async ({ context, input }) => {
    const session = await getChatSessionById(context.db, input.sessionId)

    if (!session) {
      throw new Error(`Chat session not found: ${input.sessionId}`)
    }

    return commitFiles({
      message: input.message,
      paths: input.paths,
      projectPath: session.projectPath
    })
  })

const checkpointsList = rpc
  .input(ListCheckpointsInputSchema)
  .output(ListCheckpointsOutputSchema)
  .handler(async ({ context, input }) => {
    const session = await getChatSessionById(context.db, input.sessionId)

    if (!session) {
      throw new Error(`Chat session not found: ${input.sessionId}`)
    }

    return {
      checkpoints: await listCheckpoints({
        projectPath: session.projectPath,
        ...(input.limit === undefined ? {} : { limit: input.limit })
      })
    }
  })

const toWebToolsRpcError = (error: unknown): Error =>
  new ORPCError("BAD_REQUEST", {
    cause: error,
    message: error instanceof Error ? error.message : "Web request failed"
  })

const webToolsFetch = rpc
  .input(WebFetchInputSchema)
  .output(WebFetchOutputSchema)
  .handler(async ({ input }) => {
    try {
      const settings = getSettings()
      if (!settings.webTools.enabled) {
        throw new Error("Web tools are disabled")
      }
      return await fetchPublicText(input.url, settings.proxy)
    } catch (error) {
      throw toWebToolsRpcError(error)
    }
  })
const webToolsSearch = rpc
  .input(WebSearchInputSchema)
  .output(WebSearchOutputSchema)
  .handler(async ({ input }) => {
    try {
      if (!getSettings().webTools.enabled) {
        throw new Error("Web tools are disabled")
      }
      return await searchWeb(input.query)
    } catch (error) {
      throw toWebToolsRpcError(error)
    }
  })

const mcpStatuses = rpc
  .output(McpStatusOutputSchema)
  .handler(() => ({ statuses: listMcpStatuses() }))
const mcpConnect = rpc
  .input(McpServerInputSchema)
  .output(McpStatusOutputSchema)
  .handler(async ({ input }) => {
    await connectMcpServer(input.serverId, true)
    return { statuses: listMcpStatuses() }
  })
const mcpDisconnect = rpc
  .input(McpServerInputSchema)
  .handler(async ({ input }) => {
    await disconnectMcpServer(input.serverId)
  })

const invocationsList = rpc
  .input(ListInvocationsInputSchema)
  .output(ListInvocationsOutputSchema)
  .handler(async ({ context, input }) => {
    if (!(await getChatSessionById(context.db, input.sessionId))) {
      throw new Error("Chat session not found")
    }
    return { invocations: await listInvocations(context.db, input.sessionId) }
  })
const invocationsResolve = rpc
  .input(ResolveInvocationInputSchema)
  .handler(async ({ context, input }) => {
    if (!(await getChatSessionById(context.db, input.sessionId))) {
      throw new Error("Chat session not found")
    }
    await resolveInvocationOutcome(
      context.db,
      input.sessionId,
      input.id,
      input.completed
    )
  })

const checkpointsPreview = rpc
  .input(PreviewCheckpointInputSchema)
  .output(PreviewCheckpointOutputSchema)
  .handler(async ({ context, input }) => {
    const session = await getChatSessionById(context.db, input.sessionId)
    if (!session) {
      throw new Error("Chat session not found")
    }
    return await previewBashCheckpoint({
      checkpointId: input.checkpointId,
      projectPath: session.projectPath
    })
  })

const checkpointsRestore = rpc
  .input(RestoreCheckpointInputSchema)
  .output(RestoreCheckpointOutputSchema)
  .handler(
    async ({ context, input }) =>
      await withRpcSessionMutation(input.sessionId, async () => {
        const session = await getChatSessionById(context.db, input.sessionId)

        if (!session) {
          throw new Error(`Chat session not found: ${input.sessionId}`)
        }

        const checkpoint = await getCheckpoint(input.checkpointId)
        if (checkpoint?.origin === "bash") {
          if (!input.expectedFingerprint) {
            throw new Error("Preview the Git restore before confirming it")
          }
          const preview = await previewBashCheckpoint({
            checkpointId: input.checkpointId,
            projectPath: session.projectPath
          })
          const result = await restoreBashCheckpoint({
            checkpointId: input.checkpointId,
            expectedFingerprint: input.expectedFingerprint,
            projectPath: session.projectPath
          })
          if (!result.ok) {
            throw new Error(`Git restore failed: ${result.reason}`)
          }
          return { missingBlobs: [], restored: preview.paths, skipped: [] }
        }
        return restoreFileCheckpoint({
          checkpointId: input.checkpointId,
          projectPath: session.projectPath
        })
      })
  )

const memoryList = rpc
  .input(ListMemoryEntriesInputSchema)
  .output(MemoryEntriesOutputSchema)
  .handler(({ context, input }) =>
    listMemoryEntries(context.db, {
      limit: input.limit,
      offset: input.offset,
      query: input.query
    })
  )

const memoryStats = rpc
  .output(MemoryStatsOutputSchema)
  .handler(({ context }) => getMemoryStats(context.db))

const memoryDelete = rpc
  .input(DeleteMemoryEntryInputSchema)
  .output(DeleteMemoryEntryOutputSchema)
  .handler(async ({ context, input }) => ({
    deleted: await deleteMemoryEntry(context.db, input.id)
  }))

const memoryEmbeddingModelsList = rpc
  .output(MemoryEmbeddingModelsOutputSchema)
  .handler(() => listMemoryEmbeddingModels())

const memoryEmbeddingModelsInstall = rpc
  .input(InstallMemoryEmbeddingModelInputSchema)
  .output(MemoryEmbeddingModelsOutputSchema)
  .handler(({ input }) => installMemoryEmbeddingModel(input.modelId))

const skillsList = rpc
  .output(SkillsListOutputSchema)
  .handler(async ({ context }) => {
    const sessions = await listChatSessions(context.db)

    return {
      skills: listSkills({
        projectPaths: sessions.map((session) => session.projectPath)
      })
    }
  })

const skillsListPromptTemplates = rpc
  .output(PromptTemplatesListOutputSchema)
  .handler(async ({ context }) => {
    const sessions = await listChatSessions(context.db)

    return {
      templates: listSkillPromptTemplates({
        projectPaths: sessions.map((session) => session.projectPath)
      })
    }
  })

const tokenSavingsGet = rpc
  .output(RtkTokenSavingsOutputSchema)
  .handler(() => getRtkTokenSavings())

const updatesStatus = rpc
  .output(UpdateStatusSchema)
  .handler(() => getUpdateStatus())

const updatesCheck = rpc
  .output(UpdateStatusSchema)
  .handler(() => checkForUpdates({ reason: "manual" }))

const updatesOpenDownload = rpc
  .output(OpenUpdateLinkOutputSchema)
  .handler(async () => ({ opened: await openUpdateDownload() }))

const updatesOpenReleasePage = rpc
  .output(OpenUpdateLinkOutputSchema)
  .handler(async () => ({ opened: await openUpdateReleasePage() }))

const chatSessionsCreate = rpc
  .input(CreateChatSessionInputSchema)
  .output(ChatSessionSummarySchema)
  .handler(({ context, input }) =>
    createChatSession({
      currentSessionId: input.currentSessionId,
      db: context.db,
      projectPath: input.projectPath
    })
  )

const chatSessionsArchive = rpc
  .input(ArchiveChatSessionInputSchema)
  .output(ChatSessionSummarySchema)
  .handler(({ context, input }) =>
    archiveChatSession({
      db: context.db,
      sessionId: input.sessionId
    })
  )

const chatSessionsList = rpc
  .output(ChatSessionsListOutputSchema)
  .handler(({ context }) => listChatSessions(context.db))

const chatSessionsListMessages = rpc
  .input(ChatSessionMessagesInputSchema)
  .output(ChatSessionMessagesOutputSchema)
  .handler(async ({ context, input }) => ({
    messages: await listChatMessages({
      db: context.db,
      sessionId: input.sessionId
    }),
    sessionId: input.sessionId
  }))

const chatSessionsGetMemory = rpc
  .input(ChatSessionMessagesInputSchema)
  .output(ChatSessionMemoryOutputSchema)
  .handler(async ({ context, input }) => ({
    memory: (await getChatSessionMemory(context.db, input.sessionId)) ?? null,
    sessionId: input.sessionId
  }))

const chatSessionsOpen = rpc
  .input(OpenChatSessionInputSchema)
  .output(ChatSessionSummarySchema)
  .handler(({ context, input }) =>
    openChatSession({
      db: context.db,
      sessionId: input.sessionId
    })
  )

const chatSessionsSetPinned = rpc
  .input(SetPinnedChatSessionInputSchema)
  .output(ChatSessionSummarySchema)
  .handler(({ context, input }) =>
    setChatSessionPinned({
      db: context.db,
      pinned: input.pinned,
      sessionId: input.sessionId
    })
  )

const chatSessionsSetModel = rpc
  .input(SetChatSessionModelInputSchema)
  .output(ChatSessionSummarySchema)
  .handler(({ context, input }) =>
    setChatSessionModel({
      db: context.db,
      modelId: input.modelId,
      sessionId: input.sessionId
    })
  )

const ping = rpc
  .input(PingInputSchema)
  .output(PingOutputSchema)
  .handler(({ input }) => ({
    echo: input.message,
    pid: process.pid,
    timestamp: new Date().toISOString()
  }))

const providersFetchModels = rpc
  .input(ProviderFetchModelsInputSchema)
  .output(ProviderFetchModelsOutputSchema)
  .handler(({ input }) => fetchProviderModels(input))

const pluginsList = rpc
  .output(PluginsListOutputSchema)
  .handler(() => ({ plugins: listBuiltInPlugins() }))

const pluginsSetEnabled = rpc
  .input(PluginsSetEnabledInputSchema)
  .output(PluginsSetEnabledOutputSchema)
  .handler(({ input }) => ({
    plugins: setBuiltInPluginEnabledState(input.pluginId, input.enabled)
  }))

const projectsArchiveChats = rpc
  .input(ArchiveProjectChatsInputSchema)
  .output(ChatSessionsListOutputSchema)
  .handler(({ context, input }) =>
    archiveProjectChatSessions({
      db: context.db,
      projectPath: input.projectPath
    })
  )

const projectsRemove = rpc
  .input(RemoveProjectInputSchema)
  .output(ChatSessionsListOutputSchema)
  .handler(async ({ context, input }) => {
    const sessions = await removeProjectChatSessions({
      db: context.db,
      projectPath: input.projectPath
    })
    const sidebarState = removeProjectUiState(input.projectPath)

    broadcastSidebarState(sidebarState)

    return sessions
  })

const projectsRename = rpc
  .input(RenameProjectInputSchema)
  .output(SidebarUiStateSchema)
  .handler(({ input }) => {
    const sidebarState = setProjectDisplayName({
      displayName: input.displayName,
      projectPath: input.projectPath
    })

    broadcastSidebarState(sidebarState)

    return sidebarState
  })

const projectsSetPinned = rpc
  .input(SetProjectPinnedInputSchema)
  .output(SidebarUiStateSchema)
  .handler(({ input }) => {
    const sidebarState = setProjectPinned({
      pinned: input.pinned,
      projectPath: input.projectPath
    })

    broadcastSidebarState(sidebarState)

    return sidebarState
  })

const settingsGet = rpc.output(AppSettingsSchema).handler(() => getSettings())

const settingsUpdate = rpc
  .input(UpdateSettingsSchema)
  .output(AppSettingsSchema)
  .handler(({ input }) => applySettingsUpdate(input))

const telegramTestConnection = rpc
  .input(TelegramTestConnectionInputSchema)
  .output(TelegramTestConnectionOutputSchema)
  .handler(({ input }) => testTelegramConnection(input.botToken))

const terminalDispose = rpc
  .input(TerminalDisposeInputSchema)
  .output(TerminalMutationOutputSchema)
  .handler(({ input }) => {
    disposePty(input.sessionId)
    return { ok: true as const }
  })

const terminalEnsure = rpc
  .input(TerminalEnsureInputSchema)
  .output(TerminalEnsureOutputSchema)
  .handler(async ({ context, input }) => {
    const chatSessionId = input.chatSessionId ?? input.sessionId
    const session = await getChatSessionById(context.db, chatSessionId)

    if (!session) {
      throw new Error(`Chat session not found: ${chatSessionId}`)
    }

    return ensurePtySession({
      cols: input.cols,
      cwd: session.projectPath,
      rows: input.rows,
      sessionId: input.sessionId
    })
  })

const terminalResize = rpc
  .input(TerminalResizeInputSchema)
  .output(TerminalMutationOutputSchema)
  .handler(({ input }) => {
    resizePty(input.sessionId, input.cols, input.rows)
    return { ok: true as const }
  })

const proxyTestRpc = rpc
  .input(TestProxyInputSchema)
  .output(TestProxyOutputSchema)
  .handler(({ input }) => testProxy(input))

const serverGetUrl = rpc.output(ServerUrlOutputSchema).handler(() => ({
  token: getLocalConnectionToken(),
  url: getServerUrl()
}))

const projectSnapshotsEnsure = rpc
  .input(EnsureProjectSnapshotInputSchema)
  .output(ProjectSnapshotStateSchema)
  .handler(async ({ context, input }) => {
    const session = await getChatSessionById(context.db, input.sessionId)

    if (!session) {
      throw new Error(`Chat session not found: ${input.sessionId}`)
    }

    return ensureProjectSnapshot(session.projectPath)
  })

const projectSnapshotsListFiles = rpc
  .input(ListProjectSnapshotFilesInputSchema)
  .output(ListProjectSnapshotFilesOutputSchema)
  .handler(async ({ context, input }) => {
    const session = await getChatSessionById(context.db, input.sessionId)

    if (!session) {
      throw new Error(`Chat session not found: ${input.sessionId}`)
    }

    return listProjectSnapshotFiles({
      limit: input.limit,
      projectPath: session.projectPath,
      query: input.query
    })
  })

const projectSnapshotsReadFile = rpc
  .input(ReadProjectFileInputSchema)
  .output(ReadProjectFileOutputSchema)
  .handler(async ({ context, input }) => {
    const session = await getChatSessionById(context.db, input.sessionId)

    if (!session) {
      throw new Error(`Chat session not found: ${input.sessionId}`)
    }

    return readProjectFile({
      filePath: input.filePath,
      projectPath: session.projectPath
    })
  })

const projectSnapshotsReadBinaryFile = rpc
  .input(ReadProjectBinaryFileInputSchema)
  .output(ReadProjectBinaryFileOutputSchema)
  .handler(async ({ context, input }) => {
    const session = await getChatSessionById(context.db, input.sessionId)

    if (!session) {
      throw new Error(`Chat session not found: ${input.sessionId}`)
    }

    return readProjectBinaryFile({
      filePath: input.filePath,
      projectPath: session.projectPath
    })
  })

const sidebarStateGet = rpc
  .output(SidebarUiStateSchema)
  .handler(() => getSidebarUiState())

const sidebarStateSetCollapsedProjects = rpc
  .input(SetCollapsedProjectsInputSchema)
  .output(SidebarUiStateSchema)
  .handler(({ input }) => {
    const result = setCollapsedProjectPaths(input.collapsedProjectPaths)

    broadcastSidebarState(result)

    return result
  })

const sidebarStateSetProjectOrder = rpc
  .input(SetProjectOrderInputSchema)
  .output(SidebarUiStateSchema)
  .handler(({ input }) => {
    const result = setProjectOrder(input.projectOrder)

    broadcastSidebarState(result)

    return result
  })

const sidebarStateSetWidth = rpc
  .input(SetSidebarWidthInputSchema)
  .output(SidebarUiStateSchema)
  .handler(({ input }) => {
    const result = setSidebarWidthPx(input.sidebarWidthPx)

    broadcastSidebarState(result)

    return result
  })

const agentsInspectRun = rpc
  .input(InspectAgentRunInputSchema)
  .output(InspectAgentRunOutputSchema)
  .handler(async ({ context, input }) => {
    const result = await inspectAgentRun({
      db: context.db,
      runId: input.runId
    })

    if (!result) {
      throw new Error(`Agent run not found: ${input.runId}`)
    }

    return result
  })

const agentsListRuns = rpc
  .input(ListAgentRunsInputSchema)
  .output(AgentRunsOutputSchema)
  .handler(({ context, input }) =>
    listAgentRuns({
      db: context.db,
      ...(input.limit === undefined ? {} : { limit: input.limit }),
      ...(input.parentRunId === undefined
        ? {}
        : { parentRunId: input.parentRunId }),
      ...(input.parentToolCallId === undefined
        ? {}
        : { parentToolCallId: input.parentToolCallId }),
      ...(input.sessionId === undefined ? {} : { sessionId: input.sessionId })
    })
  )

const agentsListPendingApprovals = rpc
  .input(ListPendingAgentApprovalsInputSchema)
  .output(PendingAgentApprovalsOutputSchema)
  .handler(({ context, input }) =>
    listPendingAgentApprovals({
      db: context.db,
      ...(input.sessionId === undefined ? {} : { sessionId: input.sessionId })
    })
  )

const agentsReadArtifact = rpc
  .input(ReadAgentArtifactInputSchema)
  .output(ReadAgentArtifactOutputSchema)
  .handler(async ({ context, input }) => {
    const result = await readAgentArtifact({
      artifactId: input.artifactId,
      db: context.db,
      ...(input.maxChars === undefined ? {} : { maxChars: input.maxChars }),
      ...(input.sessionId === undefined ? {} : { sessionId: input.sessionId })
    })

    if (!result) {
      throw new Error(`Agent artifact not found: ${input.artifactId}`)
    }

    return result
  })

const agentsRespondToApproval = rpc
  .input(RespondToChildApprovalInputSchema)
  .output(RespondToChildApprovalOutputSchema)
  .handler(async ({ context, input }) => {
    const result = await respondToChildApproval({
      approved: input.approved,
      approvalId: input.approvalId,
      db: context.db,
      denialReason: input.denialReason,
      rememberCommand: input.rememberCommand ?? false
    })

    if (result.rememberableCommand) {
      await rememberChildBashCommand(result.rememberableCommand)
    }

    return result.ok
      ? { ok: true }
      : { ok: false, reason: "not-pending" as const }
  })

const agentsGetSessionPlan = rpc
  .input(GetSessionPlanInputSchema)
  .output(SessionPlanOutputSchema)
  .handler(async ({ context, input }) => ({
    plan: await getSessionPlan(context.db, input.sessionId)
  }))

const agentsSetSessionPlanStatus = rpc
  .input(SetSessionPlanStatusInputSchema)
  .output(SessionPlanOutputSchema)
  .handler(async ({ context, input }) => ({
    plan: await setSessionPlanStatus({
      db: context.db,
      sessionId: input.sessionId,
      status: input.status
    })
  }))

const artifactsRead = rpc
  .input(ReadArtifactFileInputSchema)
  .output(ReadArtifactFileOutputSchema)
  .handler(({ context, input }) =>
    readArtifactFileWithRecovery({
      db: context.db,
      filePath: input.filePath,
      sessionId: input.sessionId,
      ...(input.toolCallId === undefined
        ? {}
        : { toolCallId: input.toolCallId })
    })
  )

// Browser controls drive native WebContentsViews, so they must never run over
// the loopback HTTP transport. The transport rejection is defense-in-depth
// behind the server's bearer token; the session check mirrors terminalEnsure.
const assertBrowserRpcAccess = async (
  context: AppRpcContext,
  sessionId: string
): Promise<void> => {
  if (context.transport === "http") {
    throw new Error(
      "Browser controls are not available over the HTTP transport"
    )
  }

  const session = await getChatSessionById(context.db, sessionId)

  if (!session) {
    throw new Error(`Chat session not found: ${sessionId}`)
  }
}

const getBrowserAccessSessionId = (input: {
  chatSessionId?: string
  sessionId: string
}): string => input.chatSessionId ?? input.sessionId

const browserCancelElementPick = rpc
  .input(BrowserSessionInputSchema)
  .output(BrowserMutationOutputSchema)
  .handler(async ({ context, input }) => {
    await assertBrowserRpcAccess(context, getBrowserAccessSessionId(input))
    cancelElementPick({ sessionId: input.sessionId })
    return { ok: true as const }
  })

const browserDispose = rpc
  .input(BrowserSessionInputSchema)
  .output(BrowserMutationOutputSchema)
  .handler(async ({ context, input }) => {
    await assertBrowserRpcAccess(context, getBrowserAccessSessionId(input))
    disposeBrowserView(input.sessionId)
    return { ok: true as const }
  })

const browserEnsure = rpc
  .input(BrowserEnsureInputSchema)
  .output(BrowserStateSchema)
  .handler(async ({ context, input }) => {
    await assertBrowserRpcAccess(context, getBrowserAccessSessionId(input))
    return ensureBrowserView({ sessionId: input.sessionId, url: input.url })
  })

const browserGoBack = rpc
  .input(BrowserSessionInputSchema)
  .output(BrowserMutationOutputSchema)
  .handler(async ({ context, input }) => {
    await assertBrowserRpcAccess(context, getBrowserAccessSessionId(input))
    goBackBrowserView(input.sessionId)
    return { ok: true as const }
  })

const browserGoForward = rpc
  .input(BrowserSessionInputSchema)
  .output(BrowserMutationOutputSchema)
  .handler(async ({ context, input }) => {
    await assertBrowserRpcAccess(context, getBrowserAccessSessionId(input))
    goForwardBrowserView(input.sessionId)
    return { ok: true as const }
  })

// A plain thrown error reaches the renderer as oRPC's generic "Internal server
// error", so the actionable cookie-import failures (a denied Keychain prompt, a
// profile that vanished) ride an ORPCError payload the dialog can read.
const toCookieImportRpcError = (error: unknown): Error => {
  if (error instanceof BrowserCookieImportError) {
    return new ORPCError("BAD_REQUEST", {
      data: { reason: error.reason },
      message: error.message
    })
  }

  return error instanceof Error ? error : new Error(String(error))
}

// `sessionId` carries no meaning for the listing itself; it is required so this
// procedure passes the same gate as the rest of the group.
const browserListCookieSources = rpc
  .input(BrowserSessionInputSchema)
  .output(BrowserCookieSourcesOutputSchema)
  .handler(async ({ context, input }) => {
    await assertBrowserRpcAccess(context, getBrowserAccessSessionId(input))

    try {
      return { sources: await listCookieSources() }
    } catch (error) {
      throw toCookieImportRpcError(error)
    }
  })

const browserImportCookies = rpc
  .input(BrowserImportCookiesInputSchema)
  .output(BrowserImportCookiesOutputSchema)
  .handler(async ({ context, input }) => {
    await assertBrowserRpcAccess(context, getBrowserAccessSessionId(input))

    try {
      return await importCookies({
        ...(input.domainFilter === undefined
          ? {}
          : { domainFilter: input.domainFilter }),
        sourceId: input.sourceId
      })
    } catch (error) {
      throw toCookieImportRpcError(error)
    }
  })

const browserNavigate = rpc
  .input(BrowserNavigateInputSchema)
  .output(BrowserStateSchema)
  .handler(async ({ context, input }) => {
    await assertBrowserRpcAccess(context, getBrowserAccessSessionId(input))

    const normalizedUrl = normalizeBrowserUrlInput(input.input)

    if (normalizedUrl === null || !isAllowedBrowserUrl(normalizedUrl)) {
      throw new Error(`Browser URL not allowed: ${input.input}`)
    }

    return navigateBrowserView({
      sessionId: input.sessionId,
      url: normalizedUrl
    })
  })

// Stays pending until the user clicks an element or the pick is cancelled; the
// MessagePort transport has no call timeout, and the picker enforces its own.
const browserPickElement = rpc
  .input(BrowserSessionInputSchema)
  .output(BrowserPickElementOutputSchema)
  .handler(async ({ context, input }) => {
    await assertBrowserRpcAccess(context, getBrowserAccessSessionId(input))

    return { element: await runElementPick({ sessionId: input.sessionId }) }
  })

const browserReload = rpc
  .input(BrowserSessionInputSchema)
  .output(BrowserMutationOutputSchema)
  .handler(async ({ context, input }) => {
    await assertBrowserRpcAccess(context, getBrowserAccessSessionId(input))
    reloadBrowserView(input.sessionId)
    return { ok: true as const }
  })

const browserSetBounds = rpc
  .input(BrowserSetBoundsInputSchema)
  .output(BrowserMutationOutputSchema)
  .handler(async ({ context, input }) => {
    await assertBrowserRpcAccess(context, getBrowserAccessSessionId(input))
    setBrowserViewBounds({ bounds: input.bounds, sessionId: input.sessionId })
    return { ok: true as const }
  })

const browserSetVisible = rpc
  .input(BrowserSetVisibleInputSchema)
  .output(BrowserMutationOutputSchema)
  .handler(async ({ context, input }) => {
    await assertBrowserRpcAccess(context, getBrowserAccessSessionId(input))
    setBrowserViewVisible({
      sessionId: input.sessionId,
      visible: input.visible
    })
    return { ok: true as const }
  })

const browserStop = rpc
  .input(BrowserSessionInputSchema)
  .output(BrowserMutationOutputSchema)
  .handler(async ({ context, input }) => {
    await assertBrowserRpcAccess(context, getBrowserAccessSessionId(input))
    stopBrowserView(input.sessionId)
    return { ok: true as const }
  })

export const router = {
  bestOfN: bestOfNRouter,
  agentTuning: agentTuningRouter,
  localAccounts: localAccountsRouter,
  hooks: hooksRouter,
  worktrees: worktreesRouter,
  automation: automationRouter,
  agents: {
    getSessionPlan: agentsGetSessionPlan,
    inspectRun: agentsInspectRun,
    listPendingApprovals: agentsListPendingApprovals,
    listRuns: agentsListRuns,
    readArtifact: agentsReadArtifact,
    respondToApproval: agentsRespondToApproval,
    setSessionPlanStatus: agentsSetSessionPlanStatus
  },
  artifacts: {
    read: artifactsRead
  },
  browser: {
    cancelElementPick: browserCancelElementPick,
    dispose: browserDispose,
    ensure: browserEnsure,
    goBack: browserGoBack,
    goForward: browserGoForward,
    importCookies: browserImportCookies,
    listCookieSources: browserListCookieSources,
    navigate: browserNavigate,
    pickElement: browserPickElement,
    reload: browserReload,
    setBounds: browserSetBounds,
    setVisible: browserSetVisible,
    stop: browserStop
  },
  chatSessions: {
    archive: chatSessionsArchive,
    create: chatSessionsCreate,
    getMemory: chatSessionsGetMemory,
    list: chatSessionsList,
    listMessages: chatSessionsListMessages,
    open: chatSessionsOpen,
    setModel: chatSessionsSetModel,
    setPinned: chatSessionsSetPinned
  },
  checkpoints: {
    list: checkpointsList,
    preview: checkpointsPreview,
    restore: checkpointsRestore
  },
  cursorAuth: {
    fetchModels: cursorAuthFetchModels,
    logout: cursorAuthLogout,
    pollLogin: cursorAuthPollLogin,
    startLogin: cursorAuthStartLogin,
    status: cursorAuthStatus
  },
  fonts: {
    list: fontsList
  },
  git: {
    commit: gitCommit,
    diff: gitProjectDiff
  },
  webTools: { fetch: webToolsFetch, search: webToolsSearch },
  mcp: {
    connect: mcpConnect,
    disconnect: mcpDisconnect,
    statuses: mcpStatuses
  },
  invocations: { list: invocationsList, resolve: invocationsResolve },
  logger: {
    emit: loggerEmit
  },
  memory: {
    delete: memoryDelete,
    embeddingModels: {
      install: memoryEmbeddingModelsInstall,
      list: memoryEmbeddingModelsList
    },
    list: memoryList,
    stats: memoryStats
  },
  ping,
  plugins: {
    list: pluginsList,
    setEnabled: pluginsSetEnabled
  },
  projectSnapshots: {
    ensure: projectSnapshotsEnsure,
    listFiles: projectSnapshotsListFiles,
    readBinaryFile: projectSnapshotsReadBinaryFile,
    readFile: projectSnapshotsReadFile
  },
  providers: {
    fetchModels: providersFetchModels
  },
  projects: {
    archiveChats: projectsArchiveChats,
    remove: projectsRemove,
    rename: projectsRename,
    setPinned: projectsSetPinned
  },
  proxy: {
    test: proxyTestRpc
  },
  server: {
    getUrl: serverGetUrl
  },
  skills: {
    list: skillsList,
    listPromptTemplates: skillsListPromptTemplates
  },
  sidebarState: {
    get: sidebarStateGet,
    setCollapsedProjects: sidebarStateSetCollapsedProjects,
    setProjectOrder: sidebarStateSetProjectOrder,
    setWidth: sidebarStateSetWidth
  },
  settings: {
    get: settingsGet,
    update: settingsUpdate
  },
  telegram: {
    testConnection: telegramTestConnection
  },
  terminal: {
    dispose: terminalDispose,
    ensure: terminalEnsure,
    resize: terminalResize
  },
  tokenSavings: {
    get: tokenSavingsGet
  },
  updates: {
    check: updatesCheck,
    openDownload: updatesOpenDownload,
    openReleasePage: updatesOpenReleasePage,
    status: updatesStatus
  }
}

export type AppRouter = typeof router
