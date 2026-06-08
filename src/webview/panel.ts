import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import { computeRichDiff, ViewMode, Granularity } from '../diff/engine';
import type { Comparison } from '../git/api';

interface PanelState {
  comparison: Comparison;
  viewMode: ViewMode;
  granularity: Granularity;
  theme: string;
}

export class RichDiffPanel {
  public static current: RichDiffPanel | undefined;
  private static panels = new Set<RichDiffPanel>();

  private state: PanelState;
  private disposables: vscode.Disposable[] = [];

  private constructor(
    private readonly panel: vscode.WebviewPanel,
    private readonly context: vscode.ExtensionContext,
    initial: PanelState,
  ) {
    this.state = initial;
    this.render();

    panel.onDidChangeViewState(
      (e) => {
        if (e.webviewPanel.active) {
          RichDiffPanel.current = this;
          void vscode.commands.executeCommand('setContext', 'markdownRichDiff.panelActive', true);
        } else if (RichDiffPanel.current === this) {
          void vscode.commands.executeCommand('setContext', 'markdownRichDiff.panelActive', false);
        }
      },
      null,
      this.disposables,
    );

    panel.onDidDispose(() => this.dispose(), null, this.disposables);

    panel.webview.onDidReceiveMessage(
      (msg: { command?: string }) => {
        if (msg.command === 'toggleViewMode') this.toggleViewMode();
        if (msg.command === 'toggleGranularity') this.toggleGranularity();
      },
      null,
      this.disposables,
    );
  }

  public static show(context: vscode.ExtensionContext, comparison: Comparison): RichDiffPanel {
    const config = vscode.workspace.getConfiguration('markdownRichDiff');
    const viewMode = config.get<ViewMode>('viewMode', 'side-by-side');
    const granularity = config.get<Granularity>('diffGranularity', 'inline');
    const theme = config.get<string>('theme', 'auto');

    const panel = vscode.window.createWebviewPanel(
      'markdownRichDiff',
      comparison.title,
      vscode.ViewColumn.Active,
      {
        enableScripts: true,
        retainContextWhenHidden: true,
        localResourceRoots: [vscode.Uri.file(path.join(context.extensionPath, 'media'))],
      },
    );

    const instance = new RichDiffPanel(panel, context, { comparison, viewMode, granularity, theme });
    RichDiffPanel.current = instance;
    RichDiffPanel.panels.add(instance);
    void vscode.commands.executeCommand('setContext', 'markdownRichDiff.panelActive', true);
    return instance;
  }

  public static disposeAll(): void {
    for (const p of Array.from(RichDiffPanel.panels)) p.dispose();
  }

  public toggleViewMode(): void {
    this.state.viewMode = this.state.viewMode === 'side-by-side' ? 'inline' : 'side-by-side';
    this.render();
  }

  public toggleGranularity(): void {
    this.state.granularity = this.state.granularity === 'inline' ? 'block' : 'inline';
    this.render();
  }

  private render(): void {
    const { comparison, viewMode, granularity, theme } = this.state;
    const { html, stats } = computeRichDiff(comparison.leftText, comparison.rightText, { viewMode, granularity });
    this.panel.title = `${comparison.title} (${viewMode})`;
    this.panel.webview.html = this.buildHtml(html, stats, comparison, viewMode, granularity, theme);
  }

  private loadCss(themeName: string): string {
    const mediaDir = path.join(this.context.extensionPath, 'media');
    const files: string[] = [];
    if (themeName === 'github-light' || themeName === 'light') files.push('gh-light.css');
    else if (themeName === 'github-dark' || themeName === 'dark') files.push('gh-dark.css');
    else files.push('gh-auto.css');

    return files
      .map((f) => {
        try {
          return fs.readFileSync(path.join(mediaDir, f), 'utf8');
        } catch {
          return '';
        }
      })
      .join('\n');
  }

  private diffStylesheet(): string {
    return `
      body { padding: 0; margin: 0; background: var(--vscode-editor-background); color: var(--vscode-editor-foreground); }
      .md-rd-toolbar { position: sticky; top: 0; z-index: 10; padding: 8px 12px; background: var(--vscode-sideBar-background); border-bottom: 1px solid var(--vscode-panel-border); display: flex; gap: 12px; align-items: center; flex-wrap: wrap; font-family: var(--vscode-font-family); font-size: 12px; }
      .md-rd-toolbar button { background: var(--vscode-button-secondaryBackground); color: var(--vscode-button-secondaryForeground); border: 1px solid var(--vscode-button-border, transparent); padding: 4px 10px; border-radius: 3px; cursor: pointer; font-family: inherit; font-size: inherit; }
      .md-rd-toolbar button:hover { background: var(--vscode-button-secondaryHoverBackground); }
      .md-rd-stats { display: flex; gap: 10px; }
      .md-rd-stats .add { color: #1a7f37; }
      .md-rd-stats .del { color: #d1242f; }
      .md-rd-stats .mod { color: #9a6700; }
      .md-rd-labels { display: flex; gap: 12px; padding: 6px 12px; background: var(--vscode-editor-background); border-bottom: 1px solid var(--vscode-panel-border); font-family: var(--vscode-font-family); font-size: 12px; opacity: 0.85; }
      .md-rd-labels .left-label::before { content: '◀ '; }
      .md-rd-labels .right-label::before { content: '▶ '; }
      .markdown-body { padding: 16px 24px; box-sizing: border-box; max-width: none; }

      .md-rd-side-by-side { display: grid; grid-template-columns: 1fr 1fr; gap: 0; }
      .md-rd-side-by-side .md-rd-pane { border-right: 1px solid var(--vscode-panel-border); overflow-x: auto; }
      .md-rd-side-by-side .md-rd-pane:last-child { border-right: none; }

      .md-rd-block { padding: 2px 6px; margin: 4px 0; border-radius: 3px; }
      .md-rd-eq { background: transparent; }
      .md-rd-add { background: rgba(46, 160, 67, 0.15); border-left: 3px solid #2ea043; }
      .md-rd-del { background: rgba(248, 81, 73, 0.15); border-left: 3px solid #f85149; }
      .md-rd-mod { background: rgba(187, 128, 9, 0.10); border-left: 3px solid #bb8009; }
      .md-rd-empty { background: rgba(128, 128, 128, 0.05); min-height: 1.2em; }

      .md-rd-word-strip { padding: 6px 10px; background: rgba(187, 128, 9, 0.06); border-radius: 3px; margin-bottom: 6px; }
      ins.md-rd-word { background: rgba(46, 160, 67, 0.35); text-decoration: none; padding: 0 2px; border-radius: 2px; }
      del.md-rd-word { background: rgba(248, 81, 73, 0.35); text-decoration: line-through; padding: 0 2px; border-radius: 2px; }

      .md-rd-mod-details { margin-top: 6px; font-size: 11px; }
      .md-rd-mod-details summary { cursor: pointer; opacity: 0.7; }
      .md-rd-pair { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 6px; }
      .md-rd-pair-side { padding: 4px 8px; border-radius: 3px; }

      .md-rd-add > p:first-child, .md-rd-del > p:first-child, .md-rd-mod > p:first-child { margin-top: 0; }
      .md-rd-add > p:last-child, .md-rd-del > p:last-child, .md-rd-mod > p:last-child { margin-bottom: 0; }
    `;
  }

  private buildHtml(diffHtml: string, stats: { added: number; removed: number; modified: number; unchanged: number }, comparison: Comparison, viewMode: ViewMode, granularity: Granularity, theme: string): string {
    const nonce = getNonce();
    const csp = `default-src 'none'; style-src 'unsafe-inline' ${this.panel.webview.cspSource}; img-src ${this.panel.webview.cspSource} https: data:; script-src 'nonce-${nonce}';`;
    const ghCss = this.loadCss(theme);

    return /* html */ `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta http-equiv="Content-Security-Policy" content="${csp}" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeAttr(comparison.title)}</title>
  <style>${ghCss}</style>
  <style>${this.diffStylesheet()}</style>
</head>
<body>
  <div class="md-rd-toolbar">
    <strong>Markdown Rich Diff</strong>
    <button data-cmd="toggleViewMode">View: ${viewMode}</button>
    <button data-cmd="toggleGranularity">Word-level: ${granularity === 'inline' ? 'on' : 'off'}</button>
    <span class="md-rd-stats">
      <span class="add">+${stats.added} added</span>
      <span class="del">−${stats.removed} removed</span>
      <span class="mod">~${stats.modified} modified</span>
      <span>= ${stats.unchanged} unchanged</span>
    </span>
  </div>
  <div class="md-rd-labels">
    <span class="left-label">${escapeAttr(comparison.leftLabel)}</span>
    <span class="right-label">${escapeAttr(comparison.rightLabel)}</span>
  </div>
  ${diffHtml}
  <script nonce="${nonce}">
    const vscode = acquireVsCodeApi();
    document.querySelectorAll('.md-rd-toolbar button').forEach((btn) => {
      btn.addEventListener('click', () => vscode.postMessage({ command: btn.dataset.cmd }));
    });
  </script>
</body>
</html>`;
  }

  public dispose(): void {
    RichDiffPanel.panels.delete(this);
    if (RichDiffPanel.current === this) RichDiffPanel.current = undefined;
    void vscode.commands.executeCommand('setContext', 'markdownRichDiff.panelActive', false);
    this.panel.dispose();
    while (this.disposables.length) {
      const d = this.disposables.pop();
      d?.dispose();
    }
  }
}

function getNonce(): string {
  let text = '';
  const possible = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  for (let i = 0; i < 32; i++) text += possible.charAt(Math.floor(Math.random() * possible.length));
  return text;
}

function escapeAttr(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);
}
