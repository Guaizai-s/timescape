import { useRef } from "react"
import { DatabaseIcon, DownloadIcon, UploadIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Separator } from "@/components/ui/separator"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import type { ScheduleData } from "@/types"

interface SettingsDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  theme: ScheduleData["theme"]
  onThemeChange: (theme: ScheduleData["theme"]) => void
  hasDemo: boolean
  onToggleDemo: () => void
  onExportBackup: () => void
  onImportFile: (file: File) => Promise<void>
}

export function SettingsDialog({ open, onOpenChange, theme, onThemeChange, hasDemo,
  onToggleDemo, onExportBackup, onImportFile }: SettingsDialogProps) {
  const fileInputRef = useRef<HTMLInputElement>(null)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="glass-panel-surface rounded-3xl p-5 sm:max-w-sm">
        <DialogHeader><DialogTitle>设置</DialogTitle></DialogHeader>
        <FieldGroup>
          <Field>
            <FieldLabel id="appearance-label">外观</FieldLabel>
            <ToggleGroup aria-labelledby="appearance-label" value={[theme]} spacing={1}
              onValueChange={(values) => {
                const value = values[0]
                if (value === "system" || value === "light" || value === "dark") onThemeChange(value)
              }} className="theme-options rounded-2xl bg-muted p-1">
              <ToggleGroupItem value="system">跟随系统</ToggleGroupItem>
              <ToggleGroupItem value="light">浅色</ToggleGroupItem>
              <ToggleGroupItem value="dark">深色</ToggleGroupItem>
            </ToggleGroup>
          </Field>
        </FieldGroup>
        <Separator />
        <div className="flex flex-col gap-2">
          <h2 className="text-sm font-medium">数据备份</h2>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="outline" onClick={onExportBackup}><DownloadIcon data-icon="inline-start" />导出备份</Button>
            <Button variant="outline" onClick={() => fileInputRef.current?.click()}><UploadIcon data-icon="inline-start" />导入备份</Button>
          </div>
          <input ref={fileInputRef} type="file" accept="application/json,.json" hidden onChange={(event) => {
            const file = event.target.files?.[0]
            event.currentTarget.value = ""
            if (file) void onImportFile(file)
          }} />
        </div>
        <Separator />
        <Button variant="outline" onClick={onToggleDemo}><DatabaseIcon data-icon="inline-start" />{hasDemo ? "清除示例日程" : "载入示例日程"}</Button>
      </DialogContent>
    </Dialog>
  )
}
