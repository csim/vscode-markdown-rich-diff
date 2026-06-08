import * as vscode from 'vscode';
import { RichDiffPanel } from './webview/panel';
import { resolveScmComparison, resolveTextDiffEditorComparison, promptUserForComparison } from './git/api';

export function registerCommands(context: vscode.ExtensionContext): void {
  context.subscriptions.push(
    vscode.commands.registerCommand('markdownRichDiff.openCompare', async () => {
      const comparison = await promptUserForComparison();
      if (comparison) {
        RichDiffPanel.show(context, comparison);
      }
    }),
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('markdownRichDiff.openFromScm', async (resourceState: vscode.SourceControlResourceState | undefined) => {
      const comparison = await resolveScmComparison(resourceState);
      if (comparison) {
        RichDiffPanel.show(context, comparison);
      } else {
        vscode.window.showWarningMessage('Markdown Rich Diff: could not resolve a comparison for this SCM resource.');
      }
    }),
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('markdownRichDiff.switchFromTextDiff', async () => {
      const comparison = await resolveTextDiffEditorComparison();
      if (comparison) {
        RichDiffPanel.show(context, comparison);
      } else {
        vscode.window.showWarningMessage('Markdown Rich Diff: open a Markdown text diff first.');
      }
    }),
  );
}
