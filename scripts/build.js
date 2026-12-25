/**
 * Junta tudo o que está em `src/` em um único `index.html`, que abre com dois cliques.
 *
 * Uso: `node scripts/build.js` grava o arquivo; com `--check` só confere se ele está em dia.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = fileURLToPath(new URL('../', import.meta.url));
const STYLE_TAG = '<link rel="stylesheet" href="style.css">';
const SCRIPT_TAG = '<script type="module" src="main.js"></script>';
const WARNING = '<!-- Arquivo gerado por "npm run build". Mude os arquivos em src/, não este. -->';

/** Junta os módulos do jogo em um só texto de código. */
async function bundleCode() {
  const result = await build({
    entryPoints: [`${root}src/main.js`],
    bundle: true,
    write: false,
    format: 'iife',
    target: 'es2022',
    charset: 'utf8',
    legalComments: 'none',
  });
  // dentro de uma página, "</script" encerraria o código antes da hora
  return result.outputFiles[0].text.replaceAll('</script', '<\\/script');
}

/** Troca uma marca da página pelo conteúdo, conferindo que ela existe uma única vez. */
function replaceOnce(page, mark, content) {
  if (page.split(mark).length !== 2) throw new Error(`Esperava encontrar uma vez: ${mark}`);
  return page.replace(mark, () => content);
}

/** Monta a página final completa. */
async function createPage() {
  const [page, style, code] = await Promise.all([
    readFile(`${root}src/index.html`, 'utf8'),
    readFile(`${root}src/style.css`, 'utf8'),
    bundleCode(),
  ]);
  const withStyle = replaceOnce(page, STYLE_TAG, `<style>\n${style}</style>`);
  const withCode = replaceOnce(withStyle, SCRIPT_TAG, `<script>\n${code}</script>`);
  return replaceOnce(withCode, '<!DOCTYPE html>', `<!DOCTYPE html>\n${WARNING}`);
}

const page = await createPage();
if (process.argv.includes('--check')) {
  const current = await readFile(`${root}index.html`, 'utf8');
  if (current !== page) {
    console.error('index.html não está em dia com src/. Rode: npm run build');
    process.exit(1);
  }
  console.log('index.html está em dia com src/.');
} else {
  await writeFile(`${root}index.html`, page);
  console.log(`index.html gerado (${Math.round(page.length / 1024)} KB).`);
}
