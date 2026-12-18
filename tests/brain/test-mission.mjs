import handler,{summarize} from '../../api/brain-vencimentos.mjs'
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
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
const fake=createHash('sha256').update('synthetic').digest('hex')
const source=readFileSync(new URL('../../api/brain-vencimentos.mjs',import.meta.url),'utf8').replace(/const ownerDigest = '[0-9a-f]+'/, "const ownerDigest = '"+fake+"'")
const check=(await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'))).default
let count=2
global.fetch=async (url,opts)=>{
 assert.equal(opts.method??'GET','GET')
 if(url.endsWith('/auth/v1/user'))return {ok:true,json:async()=>({id:'synthetic',email_confirmed_at:'yes'})}
 assert.match(url,/in\.\(1,3,5,10\).*Ativo.*dt_vencimento=eq.\d{4}-\d\d-\d\d/)
 return {ok:true,headers:{get:()=> '0-0/'+count},json:async()=>[row]}
}
const req={method:'GET',headers:{authorization:'Bearer example'}}
await check(req,res);assert.equal(status,502)
count=1
let report
await check(req,{...res,json(x){report=x}})
assert.equal(status,200);assert.equal(report.units[0].cents,1099)
assert.equal(report.units.length,4)
console.log('OK • leitura simulada autorizada e bloqueio de resultado parcial')
import {review} from '../../api/brain-vencimentos.mjs'
const day='2026-12-18'
const link={id:row.id,empresa:1,saldo:10.99,vinculos:1,indicio:true}
const checkLink=(data,date=day)=>review([row],{date,rows:data},day).units[0].items[0].signal
assert.equal(checkLink([link]),'possible')
assert.equal(checkLink([{...link,indicio:false,vinculos:2}]),'review')
assert.equal(checkLink([{...link,indicio:false,vinculos:0}]),'none')
for(const data of [[],[link,link],[{...link,id:'different'}],[{...link,empresa:3}],[{...link,saldo:10}],[{...link,vinculos:0}]]){
 assert.equal(checkLink(data),'unknown')
}
assert.equal(checkLink([link],'2026-12-17'),'unknown')
assert.equal(report.bank,'unavailable')
assert.equal(review([row],null,day).bank,'unavailable')
assert.equal(JSON.stringify(review([{...row,fornecedor_nome:'PRIVATE'}],null,day)).includes('PRIVATE'),false)
console.log('OK • sinais, vínculos múltiplos, acesso indisponível, divergência de casa, saldo, data e cobertura')
