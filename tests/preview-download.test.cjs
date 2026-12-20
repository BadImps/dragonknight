const test=require('node:test');
const assert=require('node:assert/strict');
const previewServer=require('../tools/serve-preview.cjs');

test('private preview resumes without mixing versions or exposing other paths', async t=>{
  const server=previewServer(Buffer.from('0123456789'),'ticket');
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>server.close());
  const origin=`http://127.0.0.1:${server.address().port}`;
  const url=origin+'/ticket/Dragonknight-Preview.apk';
  assert.equal((await fetch(origin+'/Dragonknight-Preview.apk')).status,404);
  const head=await fetch(url,{method:'HEAD'});
  assert.equal(head.headers.get('content-length'),'10');
  const read=(range,tag=head.headers.get('etag'))=>fetch(url,{headers:{Range:'bytes='+range,'If-Range':tag}});
  const middle=await read('2-5');
  assert.equal(middle.status,206);
  assert.equal(middle.headers.get('content-range'),'bytes 2-5/10');
  assert.equal(await middle.text(),'2345');
  assert.equal(await (await read('-3')).text(),'789');
  assert.equal(await (await read('5-')).text(),'56789');
  assert.equal((await read('10-')).status,416);
  assert.equal(await (await read('5-','"old"')).text(),'0123456789');
});
