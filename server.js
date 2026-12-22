import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import {resolve as pathResolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {check} from './journal.js';
import {openJournal, publicError} from './service.js';

const folder = fileURLToPath(new URL('.', import.meta.url));
const staticFiles = {
  '/': ['index.html', 'text/html'],
  '/styles.css': ['styles.css', 'text/css'],
  '/art.js': ['art.js', 'text/javascript'],
  '/icons.js': ['icons.js', 'text/javascript'],
  '/catalog.js': ['catalog.js', 'text/javascript'],
  '/meadow.js': ['meadow.js', 'text/javascript'],
  '/main.js': ['main.ts', 'text/javascript']
};

export function app(path = ':memory:') {
  const journal = openJournal(path);
  const server = createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"
    );
    const json = (data, code = 200) => {
      res.writeHead(code, {'Content-Type': 'application/json; charset=utf-8'});
      res.end(JSON.stringify(data));
    };
    try {
      const host = req.headers.host;
      check(['127.0.0.1', 'localhost'].some(h => host === h + ':' + server.address().port), '仅允许本机访问');
      check(!req.headers.origin || req.headers.origin === 'http://' + host, '请在本机页面操作');
      const path = req.url.split('?')[0];
      if (path === '/favicon.ico') {
        res.writeHead(204);
        res.end();
        return;
      }
      if (req.method === 'GET' && Object.hasOwn(staticFiles, path)) {
        const [source, mime] = staticFiles[path];
        let data = readFileSync(pathResolve(folder, 'web', source), 'utf8');
        if (source.endsWith('.ts')) data = stripTypeScriptTypes(data);
        res.writeHead(200, {'Content-Type': mime + '; charset=utf-8'});
        res.end(data);
        return;
      }
      if (path !== '/api' || !['GET', 'POST'].includes(req.method)) return json({error: '路径不存在'}, 404);
      let a;
      if (req.method === 'POST') {
        check(req.headers['content-type'] === 'application/json' && req.headers['x-local-app'] === 'journal', '请求格式有误');
        let body = '';
        req.setEncoding('utf8');
        for await (const chunk of req) {
          body += chunk;
          check(body.length < 1400000, '内容太大');
        }
        try {
          a = JSON.parse(body);
        } catch {
          check(false);
        }
        check(a && typeof a === 'object');
      }
      json(await journal.request(a));
    } catch (err) {
      json(publicError(err), err.status || 500);
    }
  });
  server.on('close', journal.close);
  return server;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const server = app(process.env.JOURNAL_DB || pathResolve(folder, 'data/journal.sqlite'));
  server.listen(Number(process.env.PORT || 4317), '127.0.0.1', () => {
    console.log('像素小记 http://127.0.0.1:' + server.address().port);
  });
}
