import { TextArea } from "@heroui/react"
import { useEffect, useRef, useState } from "react"

export const QueuedMessageEditor = ({
  label,
  onCancel,
  onCommit,
  onEditingChange,
  text
}: {
  label?: string
  onCancel: () => void
  onCommit: (text: string) => void
  onEditingChange?: (isEditing: boolean) => void
  text: string
}) => {
  const [value, setValue] = useState(text)
  // Closing the editor can blur the field once more; only the first exit counts.
  const isClosedRef = useRef(false)

  useEffect(() => {
    onEditingChange?.(true)

    return () => {
      onEditingChange?.(false)
    }
  }, [onEditingChange])

  const close = (isCommit: boolean): void => {
    if (isClosedRef.current) {
      return
    }

    isClosedRef.current = true

    if (isCommit) {
      onCommit(value)
    } else {
      onCancel()
    }
  }

  return (
    <TextArea
      aria-label={label}
      autoFocus
      className="min-w-0 flex-1 resize-none"
      onBlur={() => close(true)}
      onChange={(event) => setValue(event.target.value)}
      onKeyDown={(event) => {
        event.stopPropagation()

        if (event.nativeEvent.isComposing) {
          return
        }

        if (event.key === "Enter" && !event.shiftKey) {
          event.preventDefault()
          close(true)
        } else if (event.key === "Escape") {
          event.preventDefault()
          close(false)
        }
      }}
      rows={Math.min(value.split("\n").length, 6)}
      value={value}
      variant="secondary"
    />
  )
}
