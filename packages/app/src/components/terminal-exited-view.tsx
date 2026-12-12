import { useCallback } from "react";
import { ScrollView, View } from "react-native";
import * as Clipboard from "expo-clipboard";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import { StyleSheet, withUnistyles } from "react-native-unistyles";
import TriangleAlert from "lucide-react-native/icons/triangle-alert";
import type { TerminalExit } from "@getpaseo/protocol/messages";
import { AppearanceText as Text } from "@/appearance/text";
import { Button } from "@/components/ui/button";
import { useToast } from "@/contexts/toast-context";
import { summarizeTerminalExit } from "@/utils/terminal-exit";
import type { Theme } from "@/styles/theme";

const ThemedTriangleAlert = withUnistyles(TriangleAlert);
const destructiveMapping = (theme: Theme) => ({ color: theme.colors.destructive });
const ICON_SIZE = 16;

export function terminalExitMessage(t: TFunction, exit: TerminalExit): string {
  const summary = summarizeTerminalExit(exit);
  switch (summary.kind) {
    case "exit-code":
      return t("workspace.terminal.exited.exitCode", { code: summary.exitCode });
    case "signal":
      return summary.name
        ? t("workspace.terminal.exited.signalNamed", { signal: summary.name })
        : t("workspace.terminal.exited.signal", { signal: summary.signal });
    case "unknown":
      return t("workspace.terminal.exited.unknown");
  }
}

/**
 * What a terminal shows once its program has failed and the host kept it: how it ended and the
 * last of its output. Nothing attaches to it; it stays until the user closes the tab.
 */
export function TerminalExitedView({ exit, onClose }: { exit: TerminalExit; onClose: () => void }) {
  const { t } = useTranslation();
  const toast = useToast();
  const message = terminalExitMessage(t, exit);
  const output = exit.lastOutputLines.join("\n");

  const handleCopy = useCallback(() => {
    void Clipboard.setStringAsync(output).then(() =>
      toast.show(t("common.states.copied"), { variant: "success" }),
    );
  }, [output, t, toast]);

  return (
    <View style={styles.container} testID="terminal-exited-view">
      <View style={styles.header}>
        <ThemedTriangleAlert size={ICON_SIZE} uniProps={destructiveMapping} />
        <Text
          style={styles.status}
          testID="terminal-exited-status"
          accessibilityLiveRegion="polite"
        >
          {message}
        </Text>
      </View>
      <Text style={styles.description}>{t("workspace.terminal.exited.description")}</Text>
      <View style={styles.outputCard}>
        <Text style={styles.outputLabel}>{t("workspace.terminal.exited.outputLabel")}</Text>
        <ScrollView style={styles.outputScroll} contentContainerStyle={styles.outputContent}>
          <Text selectable style={styles.output} testID="terminal-exited-output">
            {output || t("workspace.terminal.exited.noOutput")}
          </Text>
        </ScrollView>
      </View>
      <View style={styles.actions}>
        {output ? (
          <Button variant="outline" onPress={handleCopy} testID="terminal-exited-copy">
            {t("common.actions.copy")}
          </Button>
        ) : null}
        <Button variant="outline" onPress={onClose} testID="terminal-exited-close">
          {t("common.actions.close")}
        </Button>
      </View>
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  container: {
    flex: 1,
    minHeight: 0,
    gap: theme.spacing[3],
    padding: theme.spacing[4],
    backgroundColor: theme.colors.background,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing[2],
  },
  status: {
    flex: 1,
    color: theme.colors.foreground,
    fontSize: theme.fontSize.base,
    fontWeight: theme.fontWeight.medium,
  },
  description: {
    color: theme.colors.foregroundMuted,
    fontSize: theme.fontSize.sm,
  },
  outputCard: {
    flexShrink: 1,
    minHeight: 0,
    borderRadius: theme.borderRadius.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface0,
  },
  outputLabel: {
    paddingHorizontal: theme.spacing[3],
    paddingTop: theme.spacing[2],
    color: theme.colors.foregroundMuted,
    fontSize: theme.fontSize.sm,
  },
  outputScroll: {
    flexGrow: 0,
  },
  outputContent: {
    padding: theme.spacing[3],
  },
  output: {
    color: theme.colors.foreground,
    fontFamily: theme.fontFamily.mono,
    fontSize: theme.fontSize.code,
    lineHeight: 20,
  },
  actions: {
    flexDirection: "row",
    gap: theme.spacing[2],
  },
}));
