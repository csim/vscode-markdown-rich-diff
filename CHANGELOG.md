# Changelog

All notable changes to **Markdown Rich Diff** are documented here.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.0] - 2026-06-07

Initial release.

### Added
- Semantic block-level diff of Markdown via `mdast-util-from-markdown` + GFM extension.
- Word-level inline diff inside modified paragraphs using `diff`.
- Side-by-side and inline view modes; toggle from the panel toolbar.
- Bundled `github-markdown-css` (light, dark, auto) for GitHub-parity rendering.
- Right-click "Open Rich Diff" on `.md` files in the Source Control panel.
- Title-bar button + `Ctrl+Shift+M` keybinding to switch from a text diff editor to rich diff.
- Command palette entry to pick any two files and diff them.
- Settings: `viewMode`, `theme`, `diffGranularity`, `useAsDefaultForMdDiff`.
- Smoke test suite covering the diff engine.
