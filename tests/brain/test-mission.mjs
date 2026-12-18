import handler,{summarize} from './brain-vencimentos.mjs'
import assert from 'node:assert/strict'
const row={id:'1',everest_cd_empresa:1,vl_saldo:'10.9900',atualizado_em:'2026-12-18T03:12:00Z'}
const r=summarize([row,{...row,id:'2',vl_saldo:0.01}])
assert.equal(r.length,4)
assert.equal(r[0].cents,1100)
assert.equal(r[0].noMethod,2)
assert.equal(r[1].last,null)
assert.throws(()=>summarize([row,row]))
for(const vl_saldo of [null,-20,1.235,'NaN'])assert.throws(()=>summarize([{...row,vl_saldo}]))
let status
const res={setHeader(){},status(n){status=n;return this},json(){}}
await handler({method:'POST'},res);assert.equal(status,405)
await handler({method:'GET',headers:{}},res);assert.equal(status,401)
process.env.VITE_SUPABASE_URL='https://example.invalid'
process.env.VITE_SUPABASE_ANON_KEY='test'
let calls=0
global.fetch=async()=>{calls++;return {ok:true,json:async()=>({id:'different',email_confirmed_at:'yes'})}}
await handler({method:'GET',headers:{authorization:'Bearer example'}},res)
assert.equal(status,403);assert.equal(calls,1)
console.log('OK • agregação, centavos, duplicidade, campos ausentes, bloqueio de escrita e de acesso')
