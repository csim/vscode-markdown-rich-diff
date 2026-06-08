import * as vscode from 'vscode';
import * as path from 'path';

export interface Comparison {
  leftLabel: string;
  rightLabel: string;
  leftText: string;
  rightText: string;
  title: string;
}

interface GitExtensionShape {
  getAPI(version: 1): GitAPI;
}

interface GitAPI {
  repositories: GitRepository[];
  getRepository(uri: vscode.Uri): GitRepository | null;
}

interface GitRepository {
  rootUri: vscode.Uri;
  state: { HEAD?: { name?: string; commit?: string } };
  show(ref: string, filePath: string): Promise<string>;
}

async function getGitApi(): Promise<GitAPI | undefined> {
  const ext = vscode.extensions.getExtension<GitExtensionShape>('vscode.git');
  if (!ext) return undefined;
  if (!ext.isActive) await ext.activate();
  return ext.exports.getAPI(1);
}

async function readHead(repo: GitRepository, filePath: string): Promise<string> {
  try {
    return await repo.show('', filePath);
  } catch {
    return '';
  }
}

async function readFileText(uri: vscode.Uri): Promise<string> {
  try {
    const data = await vscode.workspace.fs.readFile(uri);
    return Buffer.from(data).toString('utf8');
  } catch {
    return '';
  }
}

export async function resolveScmComparison(resourceState: vscode.SourceControlResourceState | undefined): Promise<Comparison | undefined> {
  if (!resourceState) return undefined;
  const uri = resourceState.resourceUri;
  if (!uri.fsPath.toLowerCase().endsWith('.md')) return undefined;

  const api = await getGitApi();
  const repo = api?.getRepository(uri);
  const fileName = path.basename(uri.fsPath);

  if (!repo) {
    const text = await readFileText(uri);
    return {
      title: `Rich Diff: ${fileName}`,
      leftLabel: 'Empty',
      rightLabel: 'Working Tree',
      leftText: '',
      rightText: text,
    };
  }

  const relativePath = path.relative(repo.rootUri.fsPath, uri.fsPath).replace(/\\/g, '/');
  const headText = await readHead(repo, relativePath);
  const workingText = await readFileText(uri);

  return {
    title: `Rich Diff: ${fileName}`,
    leftLabel: `HEAD (${repo.state.HEAD?.name ?? 'HEAD'})`,
    rightLabel: 'Working Tree',
    leftText: headText,
    rightText: workingText,
  };
}

export async function resolveTextDiffEditorComparison(): Promise<Comparison | undefined> {
  const tab = vscode.window.tabGroups.activeTabGroup.activeTab;
  if (!tab) return undefined;
  const input = tab.input;
  if (!(input instanceof vscode.TabInputTextDiff)) return undefined;

  const original = input.original;
  const modified = input.modified;
  const modPath = modified.path || modified.fsPath;
  if (!modPath.toLowerCase().endsWith('.md')) {
    return undefined;
  }

  const [leftText, rightText] = await Promise.all([readFileText(original), readFileText(modified)]);
  const fileName = path.basename(modPath);

  return {
    title: `Rich Diff: ${fileName}`,
    leftLabel: describeUri(original),
    rightLabel: describeUri(modified),
    leftText,
    rightText,
  };
}

function describeUri(uri: vscode.Uri): string {
  if (uri.scheme === 'git') {
    try {
      const query = JSON.parse(uri.query) as { ref?: string };
      if (query.ref === '~' || query.ref === '') return 'Index';
      if (query.ref) return `git: ${query.ref.substring(0, 12)}`;
    } catch { /* fall through */ }
    return 'git';
  }
  if (uri.scheme === 'file') return 'Working Tree';
  return uri.scheme;
}

export async function promptUserForComparison(): Promise<Comparison | undefined> {
  const left = await vscode.window.showOpenDialog({
    canSelectMany: false,
    openLabel: 'Pick LEFT (original)',
    filters: { Markdown: ['md', 'markdown'] },
  });
  if (!left || left.length === 0) return undefined;

  const right = await vscode.window.showOpenDialog({
    canSelectMany: false,
    openLabel: 'Pick RIGHT (modified)',
    filters: { Markdown: ['md', 'markdown'] },
  });
  if (!right || right.length === 0) return undefined;

  const [leftText, rightText] = await Promise.all([readFileText(left[0]), readFileText(right[0])]);

  return {
    title: `Rich Diff: ${path.basename(left[0].fsPath)} ↔ ${path.basename(right[0].fsPath)}`,
    leftLabel: path.basename(left[0].fsPath),
    rightLabel: path.basename(right[0].fsPath),
    leftText,
    rightText,
  };
}
