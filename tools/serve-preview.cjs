'use strict';
// Serve a single immutable build. Keep this listener on loopback behind HTTPS.
const http = require('node:http');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

function previewServer(bytes, token) {
  const name = 'Dragonknight-Preview.apk';
  const etag = `"${crypto.createHash('sha256').update(bytes).digest('hex')}"`;
  const size = bytes.length;
  return http.createServer((req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    if (req.url !== `/${token}/${name}`) return res.writeHead(404).end();
    if (!['GET','HEAD'].includes(req.method)) return res.writeHead(405,{Allow:'GET, HEAD'}).end();
    const headers = {
      ETag: etag, 'Accept-Ranges':'bytes',
      'Content-Type':'application/vnd.android.package-archive',
      'Content-Disposition':`attachment; filename="${name}"`,
    };
    const range = req.headers.range;
    const validator = req.headers['if-range'];
    if (range && req.method==='GET' && (!validator || validator===etag)) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (match && (match[1] || match[2])) {
        const start = match[1] ? Number(match[1]) : Math.max(0,size-Number(match[2]));
        const end = match[1] && match[2] ? Math.min(size-1,Number(match[2])) : size-1;
        if (start>end) return res.writeHead(416,{'Content-Range':`bytes */${size}`}).end();
        return res.writeHead(206,{...headers,'Content-Range':`bytes ${start}-${end}/${size}`,
          'Content-Length':end-start+1}).end(bytes.subarray(start,end+1));
      }
    }
    res.writeHead(200,{...headers,'Content-Length':size}).end(req.method==='HEAD'?undefined:bytes);
  });
}

if (require.main===module) {
  const name='Dragonknight-Preview.apk';
  const token=crypto.randomBytes(24).toString('hex');
  const server=previewServer(fs.readFileSync(path.join(__dirname,'..',name)),token);
  server.listen(8199,'127.0.0.1',()=>console.log(`/${token}/${name}`));
  setTimeout(()=>{server.close();server.closeAllConnections();},6*3600*1000).unref();
}
module.exports=previewServer;
