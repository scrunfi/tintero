// Publica dist/ en la rama gh-pages (GitHub Pages). Uso: npm run deploy
import { execSync } from 'node:child_process';
import { mkdtempSync, cpSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const run = (cmd, cwd) => execSync(cmd, { stdio: 'inherit', cwd });
const remote = execSync('git remote get-url origin').toString().trim();
const dir = mkdtempSync(join(tmpdir(), 'tintero-pages-'));
try {
  cpSync('dist', dir, { recursive: true });
  writeFileSync(join(dir, '.nojekyll'), '');
  run('git init -q -b gh-pages', dir);
  run('git add -A', dir);
  run('git -c user.name=tintero -c user.email=deploy@tintero commit -qm "Publicar Tintero"', dir);
  run(`git push -f ${remote} gh-pages`, dir);
  console.log('Publicado en GitHub Pages.');
} finally {
  rmSync(dir, { recursive: true, force: true });
}
