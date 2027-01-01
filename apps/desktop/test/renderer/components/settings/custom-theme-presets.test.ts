import { describe, expect, it } from "vite-plus/test"

import { getPresetColorsForType } from "@/renderer/components/settings/color-schema/constants/presets"

describe("getPresetColorsForType", () => {
  it("returns the preset's colors for the chosen theme type", () => {
    expect(getPresetColorsForType("ocean", "light")).toEqual({
      accent: "#2563eb",
      background: "#eff6ff",
      secondary: "#0f766e",
      text: "#0f172a"
    })
    expect(getPresetColorsForType("ocean", "dark")?.background).toBe("#1b263b")
  })

  it("keeps colors the user edited", () => {
    expect(getPresetColorsForType("custom", "light")).toBeNull()
  })
})
