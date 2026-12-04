import { mkdir, readFile, writeFile, rename } from 'node:fs/promises'
import path from 'node:path'
import { timingSafeEqual, randomUUID } from 'node:crypto'
import { SOURCES } from '../src/sources.js'

const dir=process.env.DATA_DIR || './data'
const file=path.join(dir,'sources.json')
const defaults=()=>SOURCES.map(({id,name,url,enabled})=>({id,name,url,enabled}))
let rows
let queue=Promise.resolve()
export async function initSources(){
  await mkdir(dir,{recursive:true})
  try {rows=validate(JSON.parse(await readFile(file,'utf8')))}
  catch(e){if(e.code!=='ENOENT')throw e;rows=defaults()}
}
export const getSources=()=>rows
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
  return json({sites:rows.filter(s=>s.enabled).map(s=>({key:s.id,name:s.name,api:s.url,type:1,searchable:1,quickSearch:1,ext:''})),parses:[],lives:[],flags:[]})
}
