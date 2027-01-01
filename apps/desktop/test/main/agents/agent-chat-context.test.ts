import { AppSettingsSchema } from "@etyon/rpc"
import type { ChatMention } from "@etyon/rpc"
import type * as Ai from "ai"
import type { UIMessage } from "ai"
import { describe, expect, it, vi } from "vite-plus/test"

import {
  buildAgentChatMemoryQuery,
  prepareAgentChatContext
} from "@/main/agents/agent-chat-context"

const {
  buildMentionContextMock,
  buildProjectDigestSystemPromptMock,
  buildSessionMemorySystemPromptMock,
  buildSkillsSystemPromptMock,
  convertToModelMessagesMock,
  getChatSessionMemoryMock,
  getProjectMemoryDigestMock,
  listSkillPromptTemplatesMock
} = vi.hoisted(() => ({
  buildMentionContextMock: vi.fn(() => ({
    system: "mention context"
  })),
  buildProjectDigestSystemPromptMock: vi.fn((digest: string) =>
    digest ? "project digest" : ""
  ),
  buildSessionMemorySystemPromptMock: vi.fn(() => "session memory"),
  buildSkillsSystemPromptMock: vi.fn(() => "skills context"),
  convertToModelMessagesMock: vi.fn<() => Promise<Ai.ModelMessage[]>>(() =>
    Promise.resolve([
      {
        content: "model message",
        role: "user"
      }
    ])
  ),
  getChatSessionMemoryMock: vi.fn(() =>
    Promise.resolve({
      content: "remembered",
      createdAt: "2026-05-24T00:00:00.000Z",
      messageCount: 2,
      sessionId: "session-1",
      updatedAt: "2026-05-24T00:00:00.000Z"
    })
  ),
  getProjectMemoryDigestMock: vi.fn(() => Promise.resolve("digest content")),
  listSkillPromptTemplatesMock: vi.fn(() => [
    {
      content: "Review this.",
      description: "Review helper.",
      name: "review",
      path: "/project/.agents/skills/reviewer/prompts/review.md",
      skillName: "reviewer"
    }
  ])
}))

vi.mock("ai", async (importOriginal) => {
  const actual = await importOriginal<typeof Ai>()

  return {
    ...actual,
    convertToModelMessages: convertToModelMessagesMock
  }
})

vi.mock("@/main/chat-session-memory", () => ({
  buildSessionMemorySystemPrompt: buildSessionMemorySystemPromptMock,
  getChatSessionMemory: getChatSessionMemoryMock
}))

vi.mock("@/main/memory/project-digest", () => ({
  buildProjectDigestSystemPrompt: buildProjectDigestSystemPromptMock,
  getProjectMemoryDigest: getProjectMemoryDigestMock
}))

vi.mock("@/main/project-snapshot", () => ({
  buildMentionContext: buildMentionContextMock
}))

vi.mock("@/main/skills", () => ({
  buildSkillsSystemPrompt: buildSkillsSystemPromptMock,
  listSkillPromptTemplates: listSkillPromptTemplatesMock
}))

// Attachment resolution (an fs/electron path) is orthogonal here and covered by
// attachments.test.ts; keep it a passthrough so this suite stays electron-free.
vi.mock("@/main/attachments", () => ({
  resolveAttachmentsForModelMessages: vi.fn((messages: unknown) =>
    Promise.resolve(messages)
  )
}))

const createTextMessage = ({
  id,
  role,
  text
}: {
  id: string
  role: UIMessage["role"]
  text: string
}): UIMessage => ({
  id,
  parts: [
    {
      text,
      type: "text"
    }
  ],
  role
})

describe("agent chat context", () => {
  it("strips task display snapshots before sending history to the model", async () => {
    const output = {
      task: { id: "task-1", subject: "Review" },
      todos: [{ content: "Review", status: "pending" }]
    }
    const messages: UIMessage[] = [
      {
        id: "assistant-1",
        parts: [
          {
            input: {},
            output,
            state: "output-available",
            toolCallId: "task-call",
            toolName: "task_update",
            type: "dynamic-tool"
          }
        ],
        role: "assistant"
      }
    ]
    convertToModelMessagesMock.mockClear()
    await prepareAgentChatContext({
      db: {} as Parameters<typeof prepareAgentChatContext>[0]["db"],
      mentions: [],
      messages,
      projectPath: "/project",
      sessionId: "session-1",
      settings: AppSettingsSchema.parse({ agents: { enabled: true } })
    })
    expect(convertToModelMessagesMock).toHaveBeenCalledWith([
      expect.objectContaining({
        parts: [expect.objectContaining({ output: { task: output.task } })]
      })
    ])
    expect(output.todos).toHaveLength(1)
    expect(buildSkillsSystemPromptMock).toHaveBeenLastCalledWith(
      expect.objectContaining({ loadOnDemand: true })
    )
  })

  it("tells the model a denied call was denied, not just the reason", async () => {
    const approval = { approved: false, id: "approval-1", reason: "改用 pnpm" }
    convertToModelMessagesMock.mockClear()
    await prepareAgentChatContext({
      db: {} as Parameters<typeof prepareAgentChatContext>[0]["db"],
      mentions: [],
      messages: [
        {
          id: "assistant-1",
          parts: [
            {
              approval,
              input: {},
              state: "approval-responded",
              toolCallId: "call-1",
              toolName: "bash",
              type: "dynamic-tool"
            }
          ],
          role: "assistant"
        }
      ],
      projectPath: "/project",
      sessionId: "session-1",
      settings: AppSettingsSchema.parse({})
    })

    expect(convertToModelMessagesMock).toHaveBeenCalledWith([
      expect.objectContaining({
        parts: [
          expect.objectContaining({
            approval: {
              ...approval,
              reason: "The user denied this tool call. Reason: 改用 pnpm"
            }
          })
        ]
      })
    ])
  })

  it("builds a normalized memory query from the last three user messages", () => {
    const messages = [
      createTextMessage({
        id: "user-1",
        role: "user",
        text: "first\n question"
      }),
      createTextMessage({
        id: "assistant-1",
        role: "assistant",
        text: "ignored"
      }),
      createTextMessage({
        id: "user-2",
        role: "user",
        text: "second\tquestion"
      }),
      createTextMessage({
        id: "user-3",
        role: "user",
        text: "third question"
      }),
      createTextMessage({
        id: "user-4",
        role: "user",
        text: "fourth question"
      })
    ]

    expect(buildAgentChatMemoryQuery(messages)).toBe(
      ["second question", "third question", "fourth question"].join("\n")
    )
  })

  it("prepares model context, system prompts, and prompt templates", async () => {
    const selectedSkill = {
      description: "Use when reviewing code.",
      kind: "skill",
      name: "reviewer",
      path: "/project/.agents/skills/reviewer/SKILL.md",
      projectPath: "/project",
      relativePath: ".agents/skills/reviewer/SKILL.md",
      scope: "project",
      shortDescription: null
    } satisfies ChatMention
    const settings = AppSettingsSchema.parse({
      agents: {
        enabled: true
      },
      memory: {
        autoRetrieve: true,
        enabled: true
      }
    })

    const context = await prepareAgentChatContext({
      db: {} as Parameters<typeof prepareAgentChatContext>[0]["db"],
      mentions: [selectedSkill],
      messages: [
        createTextMessage({
          id: "user-1",
          role: "user",
          text: "Read the diff"
        })
      ],
      projectPath: "/project",
      sessionId: "session-1",
      settings
    })

    expect(context).toMatchObject({
      modelMessages: [
        {
          content: "model message",
          role: "user"
        }
      ],
      systemPrompts: [
        "session memory",
        "project digest",
        "skills context",
        "mention context"
      ]
    })
    expect(context.promptTemplates).toHaveLength(1)
    expect(getProjectMemoryDigestMock).toHaveBeenCalledWith({}, "/project")
  })

  it("expands a picked web element into its own system block", async () => {
    const pickedElement = {
      innerText: "Example Domain",
      kind: "webElement",
      label: "h1#main-title",
      outerHtml: '<h1 id="main-title">Example Domain</h1>',
      selector: "#main-title",
      styles: {
        color: "rgb(0, 0, 0)",
        fontSize: "32px"
      },
      tagName: "h1",
      title: "Example Domain",
      url: "https://example.com/"
    } satisfies ChatMention
    const settings = AppSettingsSchema.parse({})

    const context = await prepareAgentChatContext({
      db: {} as Parameters<typeof prepareAgentChatContext>[0]["db"],
      mentions: [pickedElement],
      messages: [
        createTextMessage({
          id: "user-1",
          role: "user",
          text: "What does this element say?"
        })
      ],
      projectPath: "/project",
      sessionId: "session-1",
      settings
    })

    expect(context.systemPrompts.at(-1)).toBe(
      [
        "The user selected these elements in the embedded browser:",
        "Selected element from https://example.com/ (Example Domain):",
        "selector: #main-title",
        "```html",
        '<h1 id="main-title">Example Domain</h1>',
        "```",
        "innerText: Example Domain",
        "styles: color: rgb(0, 0, 0); fontSize: 32px"
      ].join("\n")
    )
  })

  it("skips the digest read entirely when memory is disabled", async () => {
    const settings = AppSettingsSchema.parse({
      memory: {
        enabled: false
      }
    })

    getProjectMemoryDigestMock.mockClear()

    const context = await prepareAgentChatContext({
      db: {} as Parameters<typeof prepareAgentChatContext>[0]["db"],
      mentions: [],
      messages: [createTextMessage({ id: "user-1", role: "user", text: "Hi" })],
      projectPath: "/project",
      sessionId: "session-1",
      settings
    })

    expect(getProjectMemoryDigestMock).not.toHaveBeenCalled()
    expect(context.systemPrompts).not.toContain("project digest")
  })

  it("completes unresolved tool calls before exposing model messages", async () => {
    const settings = AppSettingsSchema.parse({
      agents: {
        enabled: false
      }
    })

    const unresolvedToolCallMessages = [
      {
        content: "Inspect the file.",
        role: "user"
      },
      {
        content: [
          {
            input: {
              path: "src/index.ts"
            },
            toolCallId: "readFile:18",
            toolName: "readFile",
            type: "tool-call"
          }
        ],
        role: "assistant"
      },
      {
        content: "Continue from here.",
        role: "user"
      }
    ] satisfies Ai.ModelMessage[]

    convertToModelMessagesMock.mockResolvedValueOnce(unresolvedToolCallMessages)

    const context = await prepareAgentChatContext({
      db: {} as Parameters<typeof prepareAgentChatContext>[0]["db"],
      mentions: [],
      messages: [
        createTextMessage({
          id: "user-1",
          role: "user",
          text: "Continue from here."
        })
      ],
      projectPath: "/project",
      sessionId: "session-1",
      settings
    })

    expect(context.modelMessages).toEqual([
      {
        content: "Inspect the file.",
        role: "user"
      },
      {
        content: [
          {
            input: {
              path: "src/index.ts"
            },
            toolCallId: "readFile:18",
            toolName: "readFile",
            type: "tool-call"
          }
        ],
        role: "assistant"
      },
      {
        content: [
          {
            output: {
              type: "error-text",
              value:
                "Tool execution did not complete before the next user message."
            },
            toolCallId: "readFile:18",
            toolName: "readFile",
            type: "tool-result"
          }
        ],
        role: "tool"
      },
      {
        content: "Continue from here.",
        role: "user"
      }
    ])
  })
})
