# Markdown Rich Diff

GitHub-style **rendered, semantic diff** for Markdown files in VS Code.

VS Code's built-in diff shows two columns of raw `.md` source. This extension renders both sides as Markdown and highlights what changed at the structural level — added paragraphs, removed list items, modified headings, word-level edits inside paragraphs — the way GitHub shows rich diff for `.md` files in pull requests.

![Markdown Rich Diff screenshot placeholder](docs/screenshot.png)

## Features

- **Semantic block diff** — parses both sides as Markdown AST (via `mdast-util-from-markdown` + GFM), pairs blocks, and labels them added / removed / modified / unchanged.
- **Word-level highlighting** — inside modified paragraphs, shows inline `<ins>` / `<del>` like GitHub does.
- **Side-by-side or inline** layout — toggle with one click from the panel toolbar.
- **GitHub Markdown CSS** — bundled `github-markdown-css` so rendering matches `github.com`. Light, dark, and auto themes.
- **Git-aware** — opens HEAD vs. working-tree diffs straight from the Source Control panel.
- **Multiple entry points**:
  - Right-click a `.md` file in the **Source Control** panel → *Open Rich Diff*
  - In an open text diff editor on a `.md` file → title-bar button or `Ctrl+Shift+M`
  - Command palette → *Markdown Rich Diff: Open Rich Diff* (lets you pick any two files)

## Why

Built-in text diff is fine for code, but for prose/markdown it's hard to see the actual meaning of a change. This extension produces the same kind of rendered, structural diff you see when reviewing a markdown change on GitHub.

## Install (from source, for now)

This extension isn't on the Marketplace yet.

```powershell
git clone https://github.com/csim/vscode-markdown-rich-diff.git
cd vscode-markdown-rich-diff
npm install
npm run package
npx vsce package --no-dependencies
# install the generated .vsix in VS Code:
#   Extensions view → ⋯ menu → Install from VSIX…
```

## Usage

### From the Source Control panel
1. Make a change to a tracked `.md` file.
2. In the **Source Control** view, **right-click** the changed `.md` file.
3. Pick **Open Rich Diff**.

### From an existing text diff
1. Click any `.md` file in the Source Control panel (opens the normal text diff).
2. Click the **rich-diff** button in the editor title bar, or press `Ctrl+Shift+M` / `Cmd+Shift+M`.

### Compare any two files
1. Open the command palette (`Ctrl+Shift+P`).
2. Run **Markdown Rich Diff: Open Rich Diff**.
3. Pick the left (original) file, then the right (modified) file.

## Settings

| Setting | Default | Description |
|---|---|---|
| `markdownRichDiff.viewMode` | `side-by-side` | `side-by-side` or `inline` layout |
| `markdownRichDiff.theme` | `auto` | `auto`, `light`, `dark`, `github-light`, `github-dark` |
| `markdownRichDiff.diffGranularity` | `inline` | `inline` (word-level inside modified paragraphs) or `block` |
| `markdownRichDiff.useAsDefaultForMdDiff` | `false` | Reserved for a future opt-in prompt |

## Limitations (current)

- No replacement of the default single-click "click `.md` in SCM → text diff" flow. VS Code doesn't expose an API for that. You get one extra click/keystroke, same pattern as GitLens / Git Graph.
- No Mermaid, KaTeX, or image diff yet.
- Block matching is structural, not full-Myers-on-paragraphs — long reorderings can show as add+delete pairs.

## Develop

```powershell
npm install
npm run watch     # esbuild + tsc in watch mode
# Press F5 in VS Code to launch the Extension Development Host
npm test          # run the smoke tests
```

## License

MIT — see [LICENSE](LICENSE).
