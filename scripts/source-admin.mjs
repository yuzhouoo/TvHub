import { mkdir, readFile, writeFile, rename } from 'node:fs/promises'
import path from 'node:path'
import http from 'node:http'
import https from 'node:https'
import { lookup } from 'node:dns/promises'
import { isIP } from 'node:net'
import { performance } from 'node:perf_hooks'
import { timingSafeEqual, randomUUID } from 'node:crypto'
import { SOURCES } from '../src/sources.js'

const dir=process.env.DATA_DIR || './data'
const file=path.join(dir,'sources.json')
const defaults=()=>SOURCES.map(({id,name,url,enabled})=>({id,name,url,enabled}))
let rows
const danmakuFile=path.join(dir,'danmaku.json')
let danmaku={enabled:false,internal:'',external:''}
let queue=Promise.resolve()
export async function initSources(){
  await mkdir(dir,{recursive:true})
  try {rows=validate(JSON.parse(await readFile(file,'utf8')))}
  catch(e){if(e.code!=='ENOENT')throw e;rows=defaults()}
  try{danmaku=validateDanmaku(JSON.parse(await readFile(danmakuFile,'utf8')))}catch(e){if(e.code!=='ENOENT')throw e}
}
export const getSources=()=>rows
export function validateDanmaku(input){
  if(!input||typeof input.enabled!=='boolean')throw Error('弹幕启用状态无效')
  function endpoint(value){
    if(typeof value!=='string'||value.length>2048)throw Error('弹幕地址无效')
    value=value.trim()
    if(!value)return ''
    const u=new URL(value)
    if(!['http:','https:'].includes(u.protocol)||u.username||u.password||u.hash)throw Error('弹幕地址必须为 HTTP(S)，不可包含账号信息或片段')
    return value
  }
  const internal=endpoint(input.internal),external=endpoint(input.external)
  if(input.enabled&&!internal&&!external)throw Error('启用弹幕时至少填写一个接口')
  return {enabled:input.enabled,internal,external}
}
export function selectDanmaku(config,profile){
  if(!config.enabled)return ''
  if(profile==='external')return config.external||''
  return config.internal||''
}
async function saveDanmaku(input){
  const next=validateDanmaku(input)
  const task=queue.then(async()=>{
    const tmp=danmakuFile+'.'+randomUUID()
    await writeFile(tmp,JSON.stringify(next,null,2),{mode:0o600})
    await rename(tmp,danmakuFile)
    danmaku=next
  })
  queue=task.catch(()=>{})
  await task
}
async function readSmallJson(req){
  if(!req.headers.get('content-type')?.startsWith('application/json'))throw Error('需要 JSON')
  const reader=req.body?.getReader()
  if(!reader)throw Error('缺少请求体')
  let size=0;const chunks=[]
  while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>16384){await reader.cancel();throw Error('请求过大')}chunks.push(Buffer.from(value))}
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}
export function validate(input){
  if(!Array.isArray(input)||input.length>500)throw Error('片源列表无效或超过500条')
  const ids=new Set(),urls=new Set()
  return input.map(s=>{
    if(!s||typeof s.name!=='string'||!s.name.trim()||s.name.length>100||typeof s.url!=='string'||s.url.length>800||typeof s.enabled!=='boolean')throw Error('片源字段无效')
    const u=new URL(s.url)
    if(!['http:','https:'].includes(u.protocol)||u.username||u.password||u.hash)throw Error('只支持无账号信息的 HTTP(S) 地址')
    const url=u.href
    if(urls.has(url))throw Error('重复片源地址')
    urls.add(url)
    const id=String(s.id||randomUUID())
    if(!/^[a-zA-Z0-9_-]{1,100}$/.test(id)||ids.has(id))throw Error('片源 ID 无效或重复')
    ids.add(id)
    return {id,name:s.name.trim(),url,enabled:s.enabled}
  })
}
export function authorized(given,expected){
  if(!expected||typeof given!=='string')return false
  const a=Buffer.from(given),b=Buffer.from(expected)
  return a.length===b.length&&timingSafeEqual(a,b)
}
async function save(input){
  const next=validate(input)
  const task=queue.then(async()=>{
    const tmp=file+'.'+randomUUID()
    await writeFile(tmp,JSON.stringify(next,null,2),{mode:0o600})
    await rename(tmp,file)
    rows=next
  })
  queue=task.catch(()=>{})
  await task
}
const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}})
export async function admin(req,url){
  if(!process.env.ADMIN_PASSWORD)return json({error:'请设置 ADMIN_PASSWORD'},503)
  if(!authorized(req.headers.get('x-admin-password'),process.env.ADMIN_PASSWORD))return json({error:'管理密码错误'},401)
  if(url.pathname==='/api/admin/danmaku'){
    if(req.method==='GET')return json(danmaku)
    if(req.method!=='PUT')return json({error:'Method not allowed'},405)
    try{await saveDanmaku(await readSmallJson(req));return json(danmaku)}
    catch(e){return json({error:e.message},400)}
  }
  if(url.pathname==='/api/admin/latency'){
    if(req.method!=='POST')return json({error:'Method not allowed'},405)
    if(!req.headers.get('content-type')?.startsWith('application/json'))return json({error:'需要 JSON'},415)
    try{
      const reader=req.body?.getReader()
      if(!reader)throw Error('缺少请求体')
      let size=0;const chunks=[]
      while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>4096){await reader.cancel();return json({error:'请求过大'},413)}chunks.push(Buffer.from(value))}
      const {url:target}=JSON.parse(Buffer.concat(chunks).toString('utf8'))
      if(typeof target!=='string'||target.length>800)throw Error('地址无效')
      return json(await measureLatency(target,req.signal))
    }catch(e){return json({error:e.message},400)}
  }
  if(url.pathname!=='/api/admin/sources')return json({error:'Not found'},404)
  if(req.method==='GET')return json({sources:rows,defaults:defaults()})
  if(req.method!=='PUT')return json({error:'Method not allowed'},405)
  if(!req.headers.get('content-type')?.startsWith('application/json'))return json({error:'需要 JSON'},415)
  try{
    const reader=req.body?.getReader()
    if(!reader)throw Error('缺少请求体')
    let size=0;const chunks=[]
    while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>1024*1024){await reader.cancel();return json({error:'请求过大'},413)}chunks.push(Buffer.from(value))}
    const data=JSON.parse(Buffer.concat(chunks).toString('utf8'))
    await save(data.sources)
    return json({sources:rows})
  }catch(e){return json({error:e.message},400)}
}
export function subscription(req,url){
  if(!process.env.TVBOX_PASSWORD)return json({error:'未配置 TVBOX_PASSWORD'},403)
  if(!authorized(url.searchParams.get('pwd')||url.searchParams.get('password'),process.env.TVBOX_PASSWORD))return json({error:'订阅密码错误'},401)
  if(req.method!=='GET')return json({error:'Method not allowed'},405)
  const profile=url.searchParams.get('profile')||'internal'
  if(!['internal','external'].includes(profile))return json({error:'订阅类型无效'},400)
  const endpoint=selectDanmaku(danmaku,profile)
  return json({...(endpoint?{danmaku:endpoint}:{}),sites:rows.filter(s=>s.enabled).map(s=>({key:s.id,name:s.name,api:s.url,type:1,searchable:1,quickSearch:1,ext:''})),parses:[],lives:[],flags:[]})
}

 // Only public IPv4 destinations are tested. DNS is resolved once and pinned
 // to the socket, and redirects are never followed, to prevent LAN probing.
export function publicIPv4(address){
  if(isIP(address)!==4)return false
  const [a,b,c]=address.split('.').map(Number)
  return !(a===0||a===10||a===127||a>=224||
    (a===100&&b>=64&&b<=127)||(a===169&&b===254)||
    (a===172&&b>=16&&b<=31)||(a===192&&(b===168||b===0||
    (b===88&&c===99)))||(a===198&&(b===18||b===19||b===51))||
    (a===203&&b===0&&c===113))
}
let activeTests=0
export async function measureLatency(target,signal){
  const u=new URL(target)
  if(!['http:','https:'].includes(u.protocol)||u.username||u.password||u.hash)throw Error('只支持公网 HTTP(S) 地址')
  if(activeTests>=8)return {ok:false,error:'测速繁忙，请重试'}
  activeTests++
  const started=performance.now()
  const timeout=AbortSignal.timeout(8000)
  const abort=signal?AbortSignal.any([signal,timeout]):timeout
  try{
    const addresses=await new Promise((resolve,reject)=>{
      const cancel=()=>reject(Error('测速超时或已取消'))
      if(abort.aborted)return cancel()
      abort.addEventListener('abort',cancel,{once:true})
      lookup(u.hostname,{family:4,all:true}).then(resolve,reject).finally(()=>abort.removeEventListener('abort',cancel))
    })
    if(!addresses.length||addresses.some(a=>!publicIPv4(a.address)))return {ok:false,error:'禁止测试内网或保留地址'}
    const address=addresses[0].address
    if(!u.searchParams.has('ac'))u.searchParams.set('ac','list')
    return await new Promise(resolve=>{
      const client=u.protocol==='https:'?https:http
      const request=client.get(u,{signal:abort,agent:false,family:4,autoSelectFamily:false,lookup:(_host,options,cb)=>options.all?cb(null,[{address,family:4}]):cb(null,address,4),headers:{Accept:'application/json, */*','User-Agent':'TvHub-Latency/1.0'}},response=>{
        const ms=Math.round(performance.now()-started)
        const code=response.statusCode
        response.destroy()
        resolve({ok:code>=200&&code<300,ms,status:code,...(code>=200&&code<300?{}:{error:'HTTP '+code})})
      })
      request.on('error',()=>resolve({ok:false,error:abort.aborted?'测速超时或已取消':'连接失败'}))
    })
  }catch(e){return {ok:false,error:abort.aborted?'测速超时或已取消':'DNS 解析失败'}}
  finally{activeTests--}
}
