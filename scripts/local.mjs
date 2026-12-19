import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {extname} from 'node:path';
import handler from '../api/lead.js';

const root = new URL(process.argv.includes('--dist') ? '../dist/' : '../public/', import.meta.url);
const types = {'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript',
  '.woff2':'font/woff2','.webp':'image/webp','.svg':'image/svg+xml'};
const port = Number(process.env.PORT || 3000);
createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://127.0.0.1:' + port);
    if (url.pathname === '/api/lead') {
      const request = new Request('http://' + req.headers.host + '/api/lead', {
        method:req.method, headers:req.headers,
        ...(['GET','HEAD'].includes(req.method) ? {} : {body:req, duplex:'half'})
      });
      const response = await handler.fetch(request);
      res.writeHead(response.status, Object.fromEntries(response.headers));
      return res.end(await response.text());
    }
    const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
    if (!/^(?:fonts\/)?[\w-][\w.-]*$/.test(file) || !types[extname(file)]) {
      res.writeHead(404); return res.end();
    }
    const data = await readFile(new URL(file, root));
    res.writeHead(200, {'Content-Type':types[extname(file)]});
    res.end(data);
  } catch (error) {
    res.writeHead(error.code === 'ENOENT' ? 404 : 400);
    res.end();
  }
}).listen(port, '127.0.0.1', () => console.log('LEET Agency · http://127.0.0.1:' + port));
