import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm, readFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
test('danmaku configuration authentication, persistence and subscription profiles',async()=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'tvhub-danmaku-'))
 process.env.DATA_DIR=dir
 process.env.ADMIN_PASSWORD='admin-test'
 process.env.TVBOX_PASSWORD='sub-test'
 try{
 const {initSources,admin,subscription,validateDanmaku}=await import('../scripts/source-admin.mjs')
 await initSources()
 const url=new URL('http://localhost/api/admin/danmaku')
 const get=(password)=>admin(new Request(url,{headers:{'x-admin-password':password}}),url)
 const put=(body,password='admin-test')=>admin(new Request(url,{method:'PUT',headers:{'x-admin-password':password,'content-type':'application/json'},body:JSON.stringify(body)}),url)
 const sub=async(profile='',pwd='sub-test')=>{const u=new URL('http://localhost/api/tvbox/config?pwd='+pwd+profile);return subscription(new Request(u),u)}
 const config={enabled:true,internal:'http://192.168.9.3:9321/token/danmaku',external:'https://example.com/token/danmaku'}
 assert.equal((await get('wrong')).status,401)
 assert.equal((await put(config,'wrong')).status,401)
 assert.equal((await (await get('admin-test')).json()).enabled,false)
 assert.equal('danmaku' in await (await sub()).json(),false)
 assert.equal((await put(config)).status,200)
 assert.deepEqual(JSON.parse(await readFile(path.join(dir,'danmaku.json'),'utf8')),config)
 await initSources()
 assert.equal((await (await sub()).json()).danmaku,config.internal)
 assert.equal((await (await sub('&profile=external')).json()).danmaku,config.external)
 assert.equal((await sub('','wrong')).status,401)
 assert.equal((await sub('&profile=invalid')).status,400)
 assert.equal((await put({...config,external:''})).status,200)
 assert.equal('danmaku' in await (await sub('&profile=external')).json(),false)
 assert.equal((await put({...config,enabled:false})).status,200)
 assert.equal('danmaku' in await (await sub()).json(),false)
 assert.throws(()=>validateDanmaku({...config,internal:'file:///etc/passwd'}))
 assert.throws(()=>validateDanmaku({enabled:true,internal:'',external:''}))
 }finally{await rm(dir,{recursive:true,force:true})}
})
