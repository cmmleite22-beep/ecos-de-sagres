// Compila o recetor da TV e o comando web para public/ouvai/ (um ficheiro JS por página).
// O resultado fica no repositório: o site é publicado tal como está em public/, e o CI confirma
// que o que está publicado corresponde ao código-fonte.
import { build } from 'esbuild';

const out = new URL('../public/ouvai/', import.meta.url).pathname;
await build({
  entryPoints: { 'tv/tv': 'src/tv/main.ts', 'entrar/entrar': 'src/entrar/main.ts' },
  outdir: out,
  bundle: true,
  minify: true,
  format: 'iife',
  // sintaxe de 2019: serve os Chromecast em uso (atualizam o Chrome sozinhos) e o Safari do iPhone
  target: 'es2019',
  legalComments: 'none',
  logLevel: 'info',
});
