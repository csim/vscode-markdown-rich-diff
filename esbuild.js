const esbuild = require('esbuild');
const fs = require('fs');
const path = require('path');

const production = process.argv.includes('--production');
const watch = process.argv.includes('--watch');

/** Bundles github-markdown-css contents so we can inline it in the webview without a fs read at runtime. */
function buildCssBundle() {
  const cssDir = path.join(__dirname, 'node_modules', 'github-markdown-css');
  const light = fs.readFileSync(path.join(cssDir, 'github-markdown-light.css'), 'utf8');
  const dark = fs.readFileSync(path.join(cssDir, 'github-markdown-dark.css'), 'utf8');
  const auto = fs.readFileSync(path.join(cssDir, 'github-markdown.css'), 'utf8');
  const outDir = path.join(__dirname, 'media');
  if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'gh-light.css'), light);
  fs.writeFileSync(path.join(outDir, 'gh-dark.css'), dark);
  fs.writeFileSync(path.join(outDir, 'gh-auto.css'), auto);
}

async function main() {
  buildCssBundle();

  const ctx = await esbuild.context({
    entryPoints: ['src/extension.ts'],
    bundle: true,
    format: 'cjs',
    minify: production,
    sourcemap: !production,
    sourcesContent: false,
    platform: 'node',
    target: 'node20',
    outfile: 'out/extension.js',
    external: ['vscode'],
    logLevel: 'info',
  });

  if (watch) {
    await ctx.watch();
  } else {
    await ctx.rebuild();
    await ctx.dispose();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
