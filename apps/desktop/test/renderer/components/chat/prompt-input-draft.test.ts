// @vitest-environment happy-dom

import { I18nProvider } from "@etyon/i18n/react"
import { act, createElement } from "react"
import type { ComponentProps, ReactElement, ReactNode } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, describe, expect, it, vi } from "vite-plus/test"

import { PromptInput } from "@/renderer/components/chat/prompt-input"
import {
  clearDraft,
  getDraftContent,
  saveDraftContent
} from "@/renderer/lib/chat/composer-draft-store"

vi.mock("@/renderer/lib/rpc", () => ({ orpc: {}, rpcClient: {} }))
vi.stubGlobal("electron", { process: { platform: "linux" } })

const TestI18nProvider = I18nProvider as unknown as (props: {
  children?: ReactNode
  locale: "en-US"
}) => ReactElement

const reactActGlobal = globalThis as typeof globalThis & {
  IS_REACT_ACT_ENVIRONMENT?: boolean
}

reactActGlobal.IS_REACT_ACT_ENVIRONMENT = true

const draft = (text: string) => ({
  content: [{ content: [{ text, type: "text" }], type: "paragraph" }],
  type: "doc"
})

const mountComposer = (initialDraftKey: string) => {
  const container = document.createElement("div")
  const root = createRoot(container)
  const render = (draftKey: string): void => {
    const props = {
      agentMode: "chat",
      draftKey,
      onAgentModeChange: vi.fn(),
      onMentionQueryChange: vi.fn(),
      onPermissionModeChange: vi.fn(),
      onSubmit: vi.fn(),
      permissionMode: "default",
      placeholder: ""
    } as unknown as ComponentProps<typeof PromptInput>

    act(() => {
      root.render(
        createElement(
          TestI18nProvider,
          { locale: "en-US" },
          createElement(PromptInput, props)
        )
      )
    })
  }

  document.body.append(container)
  render(initialDraftKey)

  return {
    getText: () => container.querySelector(".ProseMirror")?.textContent,
    render,
    unmount: () => {
      act(() => {
        root.unmount()
      })
      container.remove()
    }
  }
}

describe("composer drafts", () => {
  afterEach(() => {
    clearDraft("a")
    clearDraft("b")
  })

  it("restores the draft each time the composer mounts again", () => {
    saveDraftContent("a", draft("写到一半"))

    for (let visit = 0; visit < 2; visit += 1) {
      const composer = mountComposer("a")

      expect(composer.getText()).toBe("写到一半")
      composer.unmount()
      expect(getDraftContent("a")).toEqual(draft("写到一半"))
    }
  })

  it("swaps drafts when the session changes under a mounted composer", () => {
    saveDraftContent("a", draft("写到一半"))
    const composer = mountComposer("a")

    composer.render("b")
    expect(composer.getText()).toBe("")
    composer.render("a")
    expect(composer.getText()).toBe("写到一半")
    composer.unmount()
  })
})
