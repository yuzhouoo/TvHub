import test from 'node:test'
import assert from 'node:assert/strict'
import { publicIPv4, measureLatency } from '../scripts/source-admin.mjs'
test('public IPv4 validation blocks private and reserved ranges',()=>{
 for(const ip of ['127.0.0.1','10.0.0.1','192.168.9.3','169.254.169.254','172.16.0.1','100.64.0.1','0.0.0.0','224.0.0.1','192.0.2.1','198.51.100.1','203.0.113.1','::1'])assert.equal(publicIPv4(ip),false,ip)
 assert.equal(publicIPv4('1.1.1.1'),true)
})
test('latency blocks local targets before connecting',async()=>{
 const result=await measureLatency('http://127.0.0.1:8787')
 assert.equal(result.ok,false)
 assert.match(result.error,/禁止/)
})
test('latency rejects unsupported schemes',async()=>{
 await assert.rejects(measureLatency('file:///etc/passwd'))
})
