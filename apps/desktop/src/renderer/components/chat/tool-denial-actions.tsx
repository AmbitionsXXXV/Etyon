import { useI18n } from "@etyon/i18n/react"
import { Button, Input, TextField } from "@heroui/react"
import { Cancel01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { useState } from "react"

const scrollIntoView = (element: HTMLDivElement | null): void => {
  element?.scrollIntoView({ block: "nearest" })
}

/** Deny at once, or open a field and deny with a reason the model can act on. */
export const ToolDenialActions = ({
  isDisabled,
  onDeny
}: {
  isDisabled: boolean
  onDeny: (reason?: string) => void
}) => {
  const { t } = useI18n()
  const [isReasonOpen, setIsReasonOpen] = useState(false)
  const [reason, setReason] = useState("")
  const trimmedReason = reason.trim()

  const submitReason = (): void => {
    if (trimmedReason && !isDisabled) {
      onDeny(trimmedReason)
    }
  }

  return (
    <>
      <Button
        isDisabled={isDisabled}
        onPress={() => onDeny()}
        size="sm"
        type="button"
        variant="danger-soft"
      >
        <HugeiconsIcon icon={Cancel01Icon} size={13} />
        {t("chat.toolTrace.deny")}
      </Button>
      <Button
        aria-expanded={isReasonOpen}
        isDisabled={isDisabled}
        onPress={() => setIsReasonOpen((isOpen) => !isOpen)}
        size="sm"
        type="button"
        variant="ghost"
      >
        {t("chat.toolTrace.denyWithReason")}
      </Button>
      {isReasonOpen ? (
        <div
          className="flex basis-full scroll-mb-12 items-center gap-2"
          ref={scrollIntoView}
        >
          <TextField
            aria-label={t("chat.toolTrace.denyReasonPlaceholder")}
            autoFocus
            className="flex-1"
            isDisabled={isDisabled}
            onChange={setReason}
            value={reason}
          >
            <Input
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.nativeEvent.isComposing) {
                  event.preventDefault()
                  submitReason()
                }
              }}
              placeholder={t("chat.toolTrace.denyReasonPlaceholder")}
              variant="secondary"
            />
          </TextField>
          <Button
            isDisabled={isDisabled || !trimmedReason}
            onPress={submitReason}
            size="sm"
            type="button"
            variant="danger-soft"
          >
            {t("chat.toolTrace.deny")}
          </Button>
        </div>
      ) : null}
    </>
  )
}
