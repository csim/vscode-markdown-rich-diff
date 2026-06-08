import { fromMarkdown } from 'mdast-util-from-markdown';
import { gfm } from 'micromark-extension-gfm';
import { gfmFromMarkdown } from 'mdast-util-gfm';
import { toHast } from 'mdast-util-to-hast';
import { toHtml } from 'hast-util-to-html';
import { diffArrays, diffWordsWithSpace, Change } from 'diff';
import type { Root, RootContent } from 'mdast';

export type ViewMode = 'side-by-side' | 'inline';
export type Granularity = 'block' | 'inline';

export interface DiffOptions {
  viewMode: ViewMode;
  granularity: Granularity;
}

export interface DiffStats {
  added: number;
  removed: number;
  modified: number;
  unchanged: number;
}

export interface DiffResult {
  html: string;
  stats: DiffStats;
}

interface Block {
  node: RootContent;
  /** Structural fingerprint used as the comparison key for diffArrays. */
  key: string;
  /** Plain-text content of the block (for word-level diff). */
  text: string;
  /** Rendered HTML of the block. */
  html: string;
}

function parseMarkdown(input: string): Root {
  return fromMarkdown(input ?? '', {
    extensions: [gfm()],
    mdastExtensions: [gfmFromMarkdown()],
  });
}

function renderBlock(node: RootContent): string {
  const hast = toHast(node, { allowDangerousHtml: true });
  if (!hast) return '';
  return toHtml(hast as never, { allowDangerousHtml: true });
}

function nodeToPlainText(node: RootContent | Root): string {
  const parts: string[] = [];
  const walk = (n: any): void => {
    if (!n) return;
    if (typeof n.value === 'string') parts.push(n.value);
    if (Array.isArray(n.children)) n.children.forEach(walk);
  };
  walk(node);
  return parts.join(' ').replace(/\s+/g, ' ').trim();
}

function stripPositions(node: any): any {
  if (!node || typeof node !== 'object') return node;
  if (Array.isArray(node)) return node.map(stripPositions);
  const out: any = {};
  for (const k of Object.keys(node)) {
    if (k === 'position') continue;
    out[k] = stripPositions(node[k]);
  }
  return out;
}

function blockKey(node: RootContent): string {
  return JSON.stringify(stripPositions(node));
}

function toBlocks(root: Root): Block[] {
  return root.children.map((node) => ({
    node,
    key: blockKey(node),
    text: nodeToPlainText(node),
    html: renderBlock(node),
  }));
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);
}

/** Word-level diff of two plain-text strings, returning HTML with <ins>/<del> spans. */
function inlineWordDiff(oldText: string, newText: string): string {
  const changes: Change[] = diffWordsWithSpace(oldText, newText);
  return changes
    .map((c) => {
      const value = escapeHtml(c.value);
      if (c.added) return `<ins class="md-rd-word">${value}</ins>`;
      if (c.removed) return `<del class="md-rd-word">${value}</del>`;
      return value;
    })
    .join('');
}

function wrapBlock(html: string, className: string): string {
  return `<div class="md-rd-block ${className}">${html}</div>`;
}

interface BlockChange {
  /** 'eq' both sides identical. 'add' right only. 'del' left only. 'mod' same type, different content. */
  kind: 'eq' | 'add' | 'del' | 'mod';
  left?: Block;
  right?: Block;
}

/**
 * Pair up unmatched left/right runs into 'mod' changes when they share node type at the same index,
 * otherwise emit pure add/del. This is what gives the diff a "GitHub-paragraph-replaced-by-paragraph" feel
 * instead of a raw delete-then-insert.
 */
function pairAddsAndDeletes(removed: Block[], added: Block[]): BlockChange[] {
  const out: BlockChange[] = [];
  const max = Math.max(removed.length, added.length);
  for (let i = 0; i < max; i++) {
    const l = removed[i];
    const r = added[i];
    if (l && r && l.node.type === r.node.type) {
      out.push({ kind: 'mod', left: l, right: r });
    } else if (l && r) {
      out.push({ kind: 'del', left: l });
      out.push({ kind: 'add', right: r });
    } else if (l) {
      out.push({ kind: 'del', left: l });
    } else if (r) {
      out.push({ kind: 'add', right: r });
    }
  }
  return out;
}

/** Run a block-level diff over the two MDAST root child arrays and pair adds/dels into mods. */
function computeBlockChanges(leftBlocks: Block[], rightBlocks: Block[]): BlockChange[] {
  const leftKeys = leftBlocks.map((b) => b.key);
  const rightKeys = rightBlocks.map((b) => b.key);
  const changes = diffArrays(leftKeys, rightKeys);

  const result: BlockChange[] = [];
  let li = 0;
  let ri = 0;
  let pendingRemoved: Block[] = [];
  let pendingAdded: Block[] = [];

  const flushPending = (): void => {
    if (pendingRemoved.length === 0 && pendingAdded.length === 0) return;
    result.push(...pairAddsAndDeletes(pendingRemoved, pendingAdded));
    pendingRemoved = [];
    pendingAdded = [];
  };

  for (const change of changes) {
    const count = change.count ?? change.value.length;
    if (change.added) {
      for (let i = 0; i < count; i++) pendingAdded.push(rightBlocks[ri++]);
    } else if (change.removed) {
      for (let i = 0; i < count; i++) pendingRemoved.push(leftBlocks[li++]);
    } else {
      flushPending();
      for (let i = 0; i < count; i++) {
        result.push({ kind: 'eq', left: leftBlocks[li++], right: rightBlocks[ri++] });
      }
    }
  }
  flushPending();
  return result;
}

function renderInline(changes: BlockChange[], opts: DiffOptions): string {
  const parts: string[] = [];
  for (const c of changes) {
    switch (c.kind) {
      case 'eq':
        parts.push(wrapBlock(c.right!.html, 'md-rd-eq'));
        break;
      case 'add':
        parts.push(wrapBlock(c.right!.html, 'md-rd-add'));
        break;
      case 'del':
        parts.push(wrapBlock(c.left!.html, 'md-rd-del'));
        break;
      case 'mod':
        if (opts.granularity === 'inline' && c.left && c.right) {
          const wordHtml = inlineWordDiff(c.left.text, c.right.text);
          parts.push(
            `<div class="md-rd-block md-rd-mod">` +
              `<div class="md-rd-word-strip markdown-body">${wordHtml}</div>` +
              `<details class="md-rd-mod-details"><summary>Rendered before / after</summary>` +
              `<div class="md-rd-pair">` +
                `<div class="md-rd-pair-side md-rd-del">${c.left.html}</div>` +
                `<div class="md-rd-pair-side md-rd-add">${c.right.html}</div>` +
              `</div></details></div>`,
          );
        } else {
          parts.push(wrapBlock(c.left!.html, 'md-rd-del'));
          parts.push(wrapBlock(c.right!.html, 'md-rd-add'));
        }
        break;
    }
  }
  return `<div class="markdown-body md-rd-root md-rd-inline">${parts.join('\n')}</div>`;
}

function renderSideBySide(changes: BlockChange[], opts: DiffOptions): string {
  const leftParts: string[] = [];
  const rightParts: string[] = [];
  for (const c of changes) {
    switch (c.kind) {
      case 'eq':
        leftParts.push(wrapBlock(c.left!.html, 'md-rd-eq'));
        rightParts.push(wrapBlock(c.right!.html, 'md-rd-eq'));
        break;
      case 'add':
        leftParts.push(wrapBlock('&nbsp;', 'md-rd-empty'));
        rightParts.push(wrapBlock(c.right!.html, 'md-rd-add'));
        break;
      case 'del':
        leftParts.push(wrapBlock(c.left!.html, 'md-rd-del'));
        rightParts.push(wrapBlock('&nbsp;', 'md-rd-empty'));
        break;
      case 'mod':
        if (opts.granularity === 'inline' && c.left && c.right) {
          leftParts.push(wrapBlock(c.left.html, 'md-rd-mod md-rd-del'));
          rightParts.push(wrapBlock(c.right.html, 'md-rd-mod md-rd-add'));
        } else {
          leftParts.push(wrapBlock(c.left!.html, 'md-rd-del'));
          rightParts.push(wrapBlock(c.right!.html, 'md-rd-add'));
        }
        break;
    }
  }
  return (
    `<div class="md-rd-root md-rd-side-by-side">` +
    `<div class="md-rd-pane markdown-body md-rd-left">${leftParts.join('\n')}</div>` +
    `<div class="md-rd-pane markdown-body md-rd-right">${rightParts.join('\n')}</div>` +
    `</div>`
  );
}

function summarize(changes: BlockChange[]): DiffStats {
  const stats: DiffStats = { added: 0, removed: 0, modified: 0, unchanged: 0 };
  for (const c of changes) {
    if (c.kind === 'add') stats.added++;
    else if (c.kind === 'del') stats.removed++;
    else if (c.kind === 'mod') stats.modified++;
    else stats.unchanged++;
  }
  return stats;
}

export function computeRichDiff(left: string, right: string, opts: DiffOptions): DiffResult {
  const leftRoot = parseMarkdown(left);
  const rightRoot = parseMarkdown(right);
  const leftBlocks = toBlocks(leftRoot);
  const rightBlocks = toBlocks(rightRoot);
  const changes = computeBlockChanges(leftBlocks, rightBlocks);
  const html = opts.viewMode === 'side-by-side' ? renderSideBySide(changes, opts) : renderInline(changes, opts);
  return { html, stats: summarize(changes) };
}
