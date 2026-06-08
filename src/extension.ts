import * as vscode from 'vscode';
import { RichDiffPanel } from './webview/panel';
import { registerCommands } from './commands';

export function activate(context: vscode.ExtensionContext): void {
  registerCommands(context);

  context.subscriptions.push(
    vscode.commands.registerCommand('markdownRichDiff.toggleViewMode', () => {
      RichDiffPanel.current?.toggleViewMode();
    }),
  );
}

export function deactivate(): void {
  RichDiffPanel.disposeAll();
}
