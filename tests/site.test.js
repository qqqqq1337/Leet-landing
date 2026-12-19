import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile, access} from 'node:fs/promises';

test('The root page and stylesheet assets work without the review server',async()=>{
  const root=new URL('../public/',import.meta.url);
  const html=await readFile(new URL('index.html',root),'utf8');
  assert.match(html,/id="signal"/);
  assert.match(html,/action="\/api\/lead"/);
  assert.doesNotMatch(html,/\/shared\/|\/pulse\/|\/api\/vote|trycloudflare\.com/);
  for (const [,path] of html.matchAll(/(?:src|href)="(\.[^"]+)"/g)) await access(new URL(path,root));
  for (const sheet of ['pulse.css','fonts/faces.css']) {
    const path=new URL(sheet,root);
    const css=await readFile(path,'utf8');
    for (const [,src] of css.matchAll(/url\(['"]?([^)'"]+)/g)) await access(new URL(src,path));
  }
});
