const $=id=>document.getElementById(id)
let password='',rows=[],defaults=[]
const latency=new Map()
let batchRunning=false
const status=msg=>$('status').textContent=msg
async function request(method='GET',data,endpoint='/api/admin/sources'){
 const response=await fetch(endpoint,{method,headers:{'X-Admin-Password':password,'Content-Type':'application/json'},...(data?{body:JSON.stringify(data)}:{})})
 const result=await response.json();if(!response.ok)throw Error(result.error||response.status);return result
}
function render(){
 $('count').textContent='共 '+rows.length+' 条，已启用 '+rows.filter(s=>s.enabled).length+' 条'
 $('rows').replaceChildren()
 rows.forEach((s,i)=>{
  const row=document.createElement('div');row.className='source'
  const check=document.createElement('input');check.type='checkbox';check.checked=s.enabled;check.title='启用';check.onchange=()=>{s.enabled=check.checked;render()}
  const name=document.createElement('input');name.type='text';name.value=s.name;name.placeholder='名称';name.oninput=()=>s.name=name.value
  const url=document.createElement('input');url.type='text';url.className='url';url.value=s.url;url.placeholder='CMS API 地址';url.oninput=()=>{s.url=url.value;result.textContent=latencyText(s.url)}
  const result=document.createElement('span');result.className='latency';result.textContent=latencyText(s.url)
  const test=document.createElement('button');test.textContent='测速';test.disabled=batchRunning||latency.get(s.url)?.pending===true;test.onclick=()=>testSource(s.url)
  row.append(check,name,url,result,test)
  for(const [label,action] of [['↑',()=>move(i,-1)],['↓',()=>move(i,1)],['删除',()=>{rows.splice(i,1);render()}]]){const b=document.createElement('button');b.textContent=label;b.onclick=action;row.append(b)}
  $('rows').append(row)
 })
}
function move(i,d){if(i+d<0||i+d>=rows.length)return;[rows[i],rows[i+d]]=[rows[i+d],rows[i]];render()}
let loggingIn=false
$('toggle-password').onclick=()=>{
 const field=$('password'),show=field.type==='password'
 field.type=show?'text':'password'
 $('toggle-password').textContent=show?'隐藏':'显示'
 $('toggle-password').setAttribute('aria-label',show?'隐藏密码':'显示密码')
 $('toggle-password').setAttribute('aria-pressed',String(show))
}
$('login-form').onsubmit=async event=>{
 event.preventDefault()
 if(loggingIn||!$('password').value)return
 loggingIn=true
 $('connect').disabled=true
 $('connect').textContent='正在登录…'
 $('login-error').textContent=''
 try{
  password=$('password').value
  const r=await request()
  const dm=await request('GET',undefined,'/api/admin/danmaku')
  $('danmaku-enabled').checked=dm.enabled
  $('danmaku-internal').value=dm.internal
  $('danmaku-external').value=dm.external
  rows=r.sources;defaults=r.defaults
  $('password').value=''
  $('login').hidden=true
  document.body.classList.remove('login-mode')
  $('manager').hidden=false
  render()
  status('已登录')
 }catch(e){
  password=''
  $('login-error').textContent=e.message||'登录失败，请重试'
  $('password').focus()
 }finally{
  loggingIn=false
  $('connect').disabled=false
  $('connect').textContent='登录管理中心'
 }
}
$('password').oninput=()=>{$('login-error').textContent=''}

$('add').onclick=()=>{rows.push({name:'',url:'',enabled:true});render()}
$('save').onclick=async()=>{try{rows=(await request('PUT',{sources:rows})).sources;render();status('已保存，客户端刷新订阅后生效')}catch(e){status(e.message)}}
$('all').onclick=()=>{rows.forEach(s=>s.enabled=true);render()}
$('none').onclick=()=>{rows.forEach(s=>s.enabled=false);render()}
$('reset').onclick=()=>{if(confirm('恢复默认片源？保存后生效。')){rows=structuredClone(defaults);render()}}
$('danmaku-save').onclick=async()=>{
 const btn=$('danmaku-save');btn.disabled=true
 try{
  const dm=await request('PUT',{enabled:$('danmaku-enabled').checked,internal:$('danmaku-internal').value,external:$('danmaku-external').value},'/api/admin/danmaku')
  $('danmaku-enabled').checked=dm.enabled
  $('danmaku-internal').value=dm.internal
  $('danmaku-external').value=dm.external
  $('danmaku-status').textContent='已保存，FongMi 刷新订阅后生效'
 }catch(e){$('danmaku-status').textContent=e.message}
 finally{btn.disabled=false}
}
const HOSTS_KEY='tvhub-sub-hosts'
let hosts=[{name:'内网',host:'',profile:'internal'},{name:'外网',host:'',profile:'external'}]
try{
 const saved=localStorage.getItem(HOSTS_KEY)
 if(saved!==null){
  const parsed=JSON.parse(saved)
  if(Array.isArray(parsed)&&parsed.length&&parsed.every(s=>s&&typeof s.name==='string'&&typeof s.host==='string'))hosts=parsed.map(s=>({...s,profile:s.profile==='external'||(!s.profile&&s.name==='外网')?'external':'internal'}))
 }else{
  const old=localStorage.getItem('tvhub-sub-host')
  if(old)hosts[0].host=old
 }
}catch{}
function saveHosts(){
 try{localStorage.setItem(HOSTS_KEY,JSON.stringify(hosts))}
 catch{$('substatus').textContent='浏览器无法保存 Host，刷新后可能丢失'}
}
function subscriptionUrl(raw,pwd,profile){
 raw=raw.trim()
 if(!raw||!pwd)throw Error('请填写 Host 和统一订阅密码')
 const u=new URL(/^https?:\/\//i.test(raw)?raw:'http://'+raw)
 if(!['http:','https:'].includes(u.protocol)||u.username||u.password||u.search||u.hash||u.pathname!=='/')throw Error('Host 仅填写协议、域名或 IP 及端口')
 u.pathname='/api/tvbox/config';u.searchParams.set('pwd',pwd)
 if(profile==='external')u.searchParams.set('profile','external')
 return u.href
}
function renderHosts(){
 $('subhosts').replaceChildren()
 hosts.forEach((s,i)=>{
  const row=document.createElement('div');row.className='subscription-row'
  const bar=document.createElement('div');bar.className='bar'
  const name=document.createElement('input');name.type='text';name.className='host-name';name.value=s.name;name.placeholder='备注';name.setAttribute('aria-label','Host 备注')
  const host=document.createElement('input');host.type='text';host.className='host-input';host.value=s.host;host.placeholder='http://IP:端口 或 https://域名';host.setAttribute('aria-label','Host 地址')
  const profile=document.createElement('select');profile.setAttribute('aria-label','弹幕接口类型')
  for(const [value,label] of [['internal','内网弹幕'],['external','外网弹幕']]){const opt=document.createElement('option');opt.value=value;opt.textContent=label;profile.append(opt)}
  profile.value=s.profile||'internal'
  const remove=document.createElement('button');remove.textContent='删除';remove.disabled=hosts.length===1
  const output=document.createElement('input');output.type='text';output.className='host-output';output.readOnly=true;output.placeholder='完整订阅地址';output.setAttribute('aria-label','完整订阅地址')
  const copy=document.createElement('button');copy.textContent='复制';copy.className='primary'
  const hint=document.createElement('p');hint.className='host-hint';hint.setAttribute('role','status')
  function preview(){
   try{output.value=subscriptionUrl(s.host,$('subpass').value,s.profile);copy.disabled=false;hint.textContent=''}
   catch(e){output.value='';copy.disabled=true;hint.textContent=s.host&&$('subpass').value?e.message:''}
  }
  name.oninput=()=>{s.name=name.value;saveHosts()}
  host.oninput=()=>{s.host=host.value;saveHosts();preview()}
  profile.onchange=()=>{s.profile=profile.value;saveHosts();preview()}
  remove.onclick=()=>{hosts.splice(i,1);saveHosts();renderHosts()}
  copy.onclick=async()=>{
   try{
    const value=subscriptionUrl(s.host,$('subpass').value,s.profile)
    try{if(!navigator.clipboard)throw Error();await navigator.clipboard.writeText(value)}
    catch{output.focus();output.select();if(!document.execCommand('copy')){hint.textContent='浏览器禁止自动复制，请手动复制已选中的地址';return}}
    hint.textContent='已复制订阅地址'
   }catch(e){hint.textContent=e.message}
  }
  bar.append(name,host,profile,remove)
  const address=document.createElement('div');address.className='bar';address.append(output,copy)
  row.append(bar,address,hint);$('subhosts').append(row);preview()
 })
}
$('addhost').onclick=()=>{hosts.push({name:'',host:'',profile:'internal'});saveHosts();renderHosts()}
$('subpass').oninput=renderHosts
renderHosts()
function latencyText(url){const r=latency.get(url);return !r?'未测试':r.pending?'测速中…':r.ok?r.ms+' ms':r.error+(r.ms!==undefined?' · '+r.ms+' ms':'')}
async function testSource(url){
 if(!url||latency.get(url)?.pending)return
 latency.set(url,{pending:true});render()
 try{latency.set(url,await request('POST',{url},'/api/admin/latency'))}
 catch(e){latency.set(url,{error:e.message})}
 finally{render()}
}
$('testall').onclick=async()=>{
 if(batchRunning)return
 batchRunning=true;$('testall').disabled=true;render()
 const targets=[...new Set(rows.map(s=>s.url).filter(Boolean))]
 let next=0
 try{await Promise.all(Array.from({length:Math.min(4,targets.length)},async()=>{while(next<targets.length){await testSource(targets[next++])}}));status('全部测速完成')}
 finally{batchRunning=false;$('testall').disabled=false;render()}
}
$('import').onclick=()=>$('file').click()
$('file').onchange=async()=>{try{const f=$('file').files[0];if(!f||f.size>1048576)throw Error('文件过大或为空');const data=JSON.parse(await f.text());const items=Array.isArray(data)?data:data.sources||data.sites;if(!Array.isArray(items))throw Error('不支持的配置');const seen=new Set(rows.map(s=>s.url));for(const s of items){if(s.type!==undefined&&s.type!==1)continue;const url=s.url||s.api;if(typeof url!=='string'||seen.has(url))continue;seen.add(url);rows.push({name:String(s.name||'未命名'),url,enabled:s.enabled!==false})}render();status('已导入，请保存')}catch(e){status(e.message)}finally{$('file').value=''}}
$('export').onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(rows,null,2)],{type:'application/json'}));a.download='sources.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
