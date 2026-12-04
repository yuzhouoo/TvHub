const $=id=>document.getElementById(id)
let password='',rows=[],defaults=[]
const status=msg=>$('status').textContent=msg
async function request(method='GET',data){
 const response=await fetch('/api/admin/sources',{method,headers:{'X-Admin-Password':password,'Content-Type':'application/json'},...(data?{body:JSON.stringify(data)}:{})})
 const result=await response.json();if(!response.ok)throw Error(result.error||response.status);return result
}
function render(){
 $('count').textContent='共 '+rows.length+' 条，已启用 '+rows.filter(s=>s.enabled).length+' 条'
 $('rows').replaceChildren()
 rows.forEach((s,i)=>{
  const row=document.createElement('div');row.className='source'
  const check=document.createElement('input');check.type='checkbox';check.checked=s.enabled;check.title='启用';check.onchange=()=>{s.enabled=check.checked;render()}
  const name=document.createElement('input');name.type='text';name.value=s.name;name.placeholder='名称';name.oninput=()=>s.name=name.value
  const url=document.createElement('input');url.type='text';url.className='url';url.value=s.url;url.placeholder='CMS API 地址';url.oninput=()=>s.url=url.value
  row.append(check,name,url)
  for(const [label,action] of [['↑',()=>move(i,-1)],['↓',()=>move(i,1)],['删除',()=>{rows.splice(i,1);render()}]]){const b=document.createElement('button');b.textContent=label;b.onclick=action;row.append(b)}
  $('rows').append(row)
 })
}
function move(i,d){if(i+d<0||i+d>=rows.length)return;[rows[i],rows[i+d]]=[rows[i+d],rows[i]];render()}
$('connect').onclick=async()=>{try{password=$('password').value;const r=await request();rows=r.sources;defaults=r.defaults;$('password').value='';$('login').hidden=true;$('manager').hidden=false;render();status('已登录')}catch(e){status(e.message)}}
$('add').onclick=()=>{rows.push({name:'',url:'',enabled:true});render()}
$('save').onclick=async()=>{try{rows=(await request('PUT',{sources:rows})).sources;render();status('已保存，客户端刷新订阅后生效')}catch(e){status(e.message)}}
$('all').onclick=()=>{rows.forEach(s=>s.enabled=true);render()}
$('none').onclick=()=>{rows.forEach(s=>s.enabled=false);render()}
$('reset').onclick=()=>{if(confirm('恢复默认片源？保存后生效。')){rows=structuredClone(defaults);render()}}
$('copy').onclick=async()=>{const url=location.origin+'/api/tvbox/config?pwd='+encodeURIComponent($('subpass').value);try{await navigator.clipboard.writeText(url);status('已复制')}catch{status(url)}}
$('import').onclick=()=>$('file').click()
$('file').onchange=async()=>{try{const f=$('file').files[0];if(!f||f.size>1048576)throw Error('文件过大或为空');const data=JSON.parse(await f.text());const items=Array.isArray(data)?data:data.sources||data.sites;if(!Array.isArray(items))throw Error('不支持的配置');const seen=new Set(rows.map(s=>s.url));for(const s of items){if(s.type!==undefined&&s.type!==1)continue;const url=s.url||s.api;if(typeof url!=='string'||seen.has(url))continue;seen.add(url);rows.push({name:String(s.name||'未命名'),url,enabled:s.enabled!==false})}render();status('已导入，请保存')}catch(e){status(e.message)}finally{$('file').value=''}}
$('export').onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(rows,null,2)],{type:'application/json'}));a.download='sources.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
