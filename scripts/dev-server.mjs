import http from 'node:http'
import { readFile } from 'node:fs/promises'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { fileURLToPath } from 'node:url'
import { initSources, admin, subscription } from './source-admin.mjs'

await initSources()
const port=Number(process.env.PORT||8787)
const host=process.env.HOST||'0.0.0.0'
const page=await readFile(fileURLToPath(new URL('../public/admin.html',import.meta.url)))
const script=await readFile(fileURLToPath(new URL('../public/admin.js',import.meta.url)))
const css=await readFile(fileURLToPath(new URL('../public/admin.css',import.meta.url)))
const common={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY','Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'"}
const server=http.createServer(async(req,res)=>{
  const controller=new AbortController()
  res.on('close',()=>{if(!res.writableFinished)controller.abort()})
  try{
    const url=new URL(req.url,'http://localhost')
    const options={method:req.method,headers:req.headers,signal:controller.signal}
    if(!['GET','HEAD'].includes(req.method)){options.body=Readable.toWeb(req);options.duplex='half'}
    const request=new Request(url,options)
    let response
    if(url.pathname==='/health')response=Response.json({ok:true})
    else if(url.pathname==='/api/tvbox/config')response=subscription(request,url)
    else if(url.pathname.startsWith('/api/admin/'))response=await admin(request,url)
    else if(['GET','HEAD'].includes(req.method)&&['/','/admin','/admin/'].includes(url.pathname))response=new Response(page,{headers:{...common,'Content-Type':'text/html; charset=utf-8'}})
    else if(url.pathname==='/admin.js')response=new Response(script,{headers:{...common,'Content-Type':'text/javascript; charset=utf-8'}})
    else if(url.pathname==='/admin.css')response=new Response(css,{headers:{...common,'Content-Type':'text/css; charset=utf-8'}})
    else response=new Response('Not found',{status:404})
    res.writeHead(response.status,Object.fromEntries(response.headers))
    if(req.method==='HEAD'||!response.body)res.end()
    else await pipeline(Readable.fromWeb(response.body),res)
  }catch(e){if(!res.headersSent){res.writeHead(500);res.end('Server error')}else res.destroy();if(!controller.signal.aborted)console.error(e.message)}
})
server.requestTimeout=30000
server.headersTimeout=10000
server.listen(port,host,()=>console.log('TvHub source manager listening on '+host+':'+port))
for(const signal of ['SIGTERM','SIGINT'])process.on(signal,()=>{server.close(()=>process.exit(0));setTimeout(()=>process.exit(1),10000).unref()})
