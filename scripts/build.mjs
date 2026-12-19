import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

const source = new URL('../public/', import.meta.url);
const output = new URL('../dist/', import.meta.url);
let html = await readFile(new URL('index.html', source), 'utf8');
const assets = ['pulse.css', 'form.js', 'pulse.js', 'signal.js', 'motion.js'];
await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });
await cp(new URL('fonts/', source), new URL('fonts/', output), { recursive: true });
for (const asset of ['sign.svg', 'wave-wide.webp', 'wave-small.webp', ...assets]) {
  const content = await readFile(new URL(asset, source));
  let name = asset;
  if (assets.includes(asset)) {
    const version = createHash('sha256').update(content).digest('hex').slice(0, 12);
    name = asset.replace('.', '.' + version + '.');
    if (!html.includes('./' + asset)) throw new Error('Missing reference to ' + asset);
    html = html.replaceAll('./' + asset, './' + name);
  }
  await writeFile(new URL(name, output), content);
}
await writeFile(new URL('index.html', output), html);
