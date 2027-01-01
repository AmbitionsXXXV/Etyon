import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test"

const draft = (text: string) => ({
  content: [{ content: [{ text, type: "text" }], type: "paragraph" }],
  type: "doc"
})
const image = { dataUrl: "data:,", id: "i", mediaType: "image/png", name: "i" }
const loadStore = async () => {
  vi.resetModules()

  return await import("@/renderer/lib/chat/composer-draft-store")
}

describe("composer draft store", () => {
  const stored = new Map<string, string>()

  beforeEach(() => {
    stored.clear()
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (key: string) => stored.get(key) ?? null,
        removeItem: (key: string) => stored.delete(key),
        setItem: (key: string, value: string) => stored.set(key, value)
      }
    })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it("keeps each session's draft apart and restores text after a restart", async () => {
    const store = await loadStore()
    store.saveDraftContent("a", draft("写到一半"))
    store.saveDraftContent("b", draft("另一条"))

    expect(store.getDraftContent("a")).toEqual(draft("写到一半"))

    const restarted = await loadStore()

    expect(restarted.getDraftContent("a")).toEqual(draft("写到一半"))
    expect(restarted.getDraftContent("b")).toEqual(draft("另一条"))
    expect(restarted.getDraftContent("c")).toBeNull()
  })

  it("forgets a cleared or emptied draft", async () => {
    const store = await loadStore()
    store.saveDraftContent("a", draft("x"))
    store.saveDraftAttachments("a", [image])
    store.clearDraft("a")
    store.saveDraftContent("b", draft("x"))
    store.saveDraftContent("b", draft("  "))

    expect(store.getDraftContent("a")).toBeNull()
    expect(store.getDraftAttachments("a")).toEqual([])
    expect(store.getDraftContent("b")).toBeNull()
    expect(stored.size).toBe(0)
  })

  it("keeps uploads but not screen captures, which are staged elsewhere", async () => {
    const store = await loadStore()
    store.saveDraftAttachments("a", [
      image,
      { ...image, id: "s", kind: "screen-capture" }
    ])

    expect(store.getDraftAttachments("a")).toEqual([image])
  })

  it("keeps the draft in memory when storage is full or corrupt", async () => {
    stored.set("etyon:composer-draft:bad", "{")
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (key: string) => stored.get(key) ?? null,
        setItem: () => {
          throw new Error("QuotaExceededError")
        }
      }
    })
    const store = await loadStore()
    store.saveDraftContent("a", draft("x"))

    expect(store.getDraftContent("a")).toEqual(draft("x"))
    expect(store.getDraftContent("bad")).toBeNull()
  })
})
