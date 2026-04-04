import { useState } from "react";
import { useTranslation } from "react-i18next";
import { FolderOpen, Terminal, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { providersApi } from "@/lib/api/providers";
import { settingsApi } from "@/lib/api/settings";
import type { Provider } from "@/types";
import { toast } from "sonner";
import { extractErrorMessage } from "@/utils/errorUtils";

interface TerminalLaunchDialogProps {
  provider: Provider;
  appId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

// Preset argument configurations
const ARG_PRESETS = [
  {
    id: "dangerously-skip-permissions",
    label: "危險模式",
    description: "跳過所有權限確認",
    args: ["--dangerously-skip-permissions"],
  },
  {
    id: "no-stream",
    label: "安靜模式",
    description: "停用串流輸出",
    args: ["--no-stream"],
  },
  {
    id: "verbose",
    label: "調試模式",
    description: "詳細輸出",
    args: ["--verbose"],
  },
  {
    id: "output-json",
    label: "JSON 輸出",
    description: "JSON 格式輸出",
    args: ["--output-format=json"],
  },
  {
    id: "dry-run",
    label: "測試模式",
    description: "測試執行（不實際修改）",
    args: ["--dry-run"],
  },
];

export function TerminalLaunchDialog({
  provider,
  appId,
  open,
  onOpenChange,
}: TerminalLaunchDialogProps) {
  const { t } = useTranslation();

  // Get terminal args from provider's settingsConfig
  const savedArgs: string[] =
    provider.settingsConfig?.terminalArgs || [];
  const savedPresets: string[] =
    provider.settingsConfig?.terminalPresetIds || [];

  const [selectedPresets, setSelectedPresets] = useState<string[]>(
    savedPresets
  );
  const [customArgs, setCustomArgs] = useState(
    savedArgs.filter((arg) => !ARG_PRESETS.some((p) => p.args.includes(arg))).join(" ")
  );
  const [cwd, setCwd] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Calculate final args: preset args + custom args
  const getFinalArgs = (): string[] => {
    const presetArgs = selectedPresets.flatMap((id) => {
      const preset = ARG_PRESETS.find((p) => p.id === id);
      return preset?.args || [];
    });

    const customArgsList = customArgs
      .split(/\s+/)
      .filter((arg) => arg.trim() !== "");

    return [...presetArgs, ...customArgsList];
  };

  const togglePreset = (presetId: string) => {
    setSelectedPresets((prev) =>
      prev.includes(presetId)
        ? prev.filter((id) => id !== presetId)
        : [...prev, presetId]
    );
  };

  const handlePickDirectory = async () => {
    try {
      const selectedDir = await settingsApi.pickDirectory();
      if (selectedDir) {
        setCwd(selectedDir);
      }
    } catch (error) {
      console.error("Failed to pick directory:", error);
    }
  };

  const handleLaunch = async () => {
    setLoading(true);
    try {
      const finalArgs = getFinalArgs();

      await providersApi.openTerminal(provider.id, appId as any, {
        cwd: cwd || undefined,
        customArgs: finalArgs.length > 0 ? finalArgs : undefined,
      });

      toast.success(
        t("provider.terminalOpened", { defaultValue: "終端已打開" })
      );
      onOpenChange(false);
    } catch (error) {
      console.error("[Terminal] Failed to launch terminal", error);
      const errorMessage = extractErrorMessage(error);
      toast.error(
        t("provider.terminalOpenFailed", {
          defaultValue: "打開終端失敗",
        }) + (errorMessage ? `: ${errorMessage}` : "")
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Terminal className="h-5 w-5" />
            {t("provider.openTerminal", { defaultValue: "啟動終端" })} -{" "}
            {provider.name}
          </DialogTitle>
          <DialogDescription>
            {t("provider.openTerminalDesc", {
              defaultValue: "選擇參數並啟動 Claude Code 終端",
            })}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6 py-4">
          {/* Preset Tags */}
          <div className="space-y-3">
            <label className="text-sm font-medium">
              {t("provider.quickSelect", { defaultValue: "快速選擇" })}
            </label>
            <div className="flex flex-wrap gap-2">
              {ARG_PRESETS.map((preset) => {
                const isSelected = selectedPresets.includes(preset.id);
                return (
                  <Badge
                    key={preset.id}
                    variant={isSelected ? "default" : "outline"}
                    className={cn(
                      "cursor-pointer px-3 py-1.5 text-sm transition-colors",
                      isSelected
                        ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                        : "hover:bg-accent"
                    )}
                    onClick={() => togglePreset(preset.id)}
                  >
                    {isSelected && (
                      <span className="mr-1">✓</span>
                    )}
                    {preset.label}
                  </Badge>
                );
              })}
            </div>
            <p className="text-xs text-muted-foreground">
              {t("provider.presetHint", {
                defaultValue: "點擊選擇多個預設，選中的參數會自動附加到命令",
              })}
            </p>
          </div>

          {/* Custom Args Input */}
          <div className="space-y-3">
            <label className="text-sm font-medium">
              {t("provider.customArgs", { defaultValue: "自訂參數" })}
            </label>
            <Input
              value={customArgs}
              onChange={(e) => setCustomArgs(e.target.value)}
              placeholder={t("provider.customArgsPlaceholder", {
                defaultValue: "例如: --model opus --verbose",
              })}
              className="font-mono text-sm"
            />
            <p className="text-xs text-muted-foreground">
              {t("provider.customArgsHint", {
                defaultValue: "用空白分隔多個參數",
              })}
            </p>
          </div>

          {/* Working Directory */}
          <div className="space-y-3">
            <label className="text-sm font-medium">
              {t("provider.workingDirectory", { defaultValue: "工作目錄" })}
            </label>
            <div className="flex gap-2">
              <Input
                value={cwd || ""}
                readOnly
                placeholder={t("provider.selectDirectory", {
                  defaultValue: "選擇目錄...",
                })}
                className="flex-1"
              />
              <Button variant="outline" onClick={handlePickDirectory}>
                <FolderOpen className="h-4 w-4 mr-2" />
                {t("common.select", { defaultValue: "選擇" })}
              </Button>
            </div>
          </div>

          {/* Preview */}
          {getFinalArgs().length > 0 && (
            <div className="rounded-md bg-muted p-3">
              <p className="text-xs text-muted-foreground mb-1">
                {t("provider.commandPreview", { defaultValue: "命令預覽" })}:
              </p>
              <code className="text-sm font-mono text-foreground">
                claude --settings "..."
                {getFinalArgs().map((arg) => ` ${arg}`)}
              </code>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t("common.cancel", { defaultValue: "取消" })}
          </Button>
          <Button
            onClick={handleLaunch}
            disabled={loading}
            className="bg-emerald-600 hover:bg-emerald-700"
          >
            {loading
              ? t("provider.launching", { defaultValue: "啟動中..." })
              : t("provider.launchTerminal", { defaultValue: "啟動終端" })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
