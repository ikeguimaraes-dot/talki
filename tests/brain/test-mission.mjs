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

import {utilityReport} from '../../api/brain-vencimentos.mjs'
const bill={id:'a',everest_cd_empresa:1,everest_cd_fornecedor:1338,vl_saldo:'18.20',vl_titulo:'18.20',dt_vencimento:'2026-12-01',ds_situacao:'Ativo'}
const list=[bill,{...bill,id:'b',ds_situacao:'Estornado'},{...bill,id:'c',ds_situacao:'Liquidado',vl_saldo:0}]
const monthly=utilityReport(list,'2026-12-18').houses
assert.equal(monthly[0].items.length,2)
assert.equal(monthly[0].excluded,1)
assert.equal(monthly[0].items.filter(i=>i.late).length,1)
assert.equal(monthly[0].items[0].balance,1820)
assert.equal(monthly[1].missing.length,4)
assert.deepEqual(utilityReport([bill,{...bill,id:'d',dt_vencimento:'2026-11-01'}],'2027-01-02').houses[0].absent,['Claro'])
assert.throws(()=>utilityReport([bill,bill],'2026-12-18'))
assert.throws(()=>utilityReport([{...bill,everest_cd_empresa:9}],'2026-12-18'))
let coverage=4
global.fetch=async url=>{
 if(url.endsWith('/auth/v1/user'))return {ok:true,json:async()=>({id:'synthetic',email_confirmed_at:'yes'})}
 if(url.endsWith('/rpc/brain_contas_sinais'))return {ok:false}
 assert.match(url,/everest_cd_fornecedor=in/)
 const current=url.match(/dt_vencimento=lt\.(\d{4}-\d\d-01)/)[1]
 const stamp=new Date(Date.parse(current)-86400000).toISOString().slice(0,10)
 return {ok:true,headers:{get:()=> '0-2/'+coverage},json:async()=>list.map(x=>({...x,dt_vencimento:stamp}))}
}
const monthlyReq={...req,query:{view:'contas'}}
await check(monthlyReq,res);assert.equal(status,502)
coverage=3
await check(monthlyReq,res);assert.equal(status,200)
console.log('OK • contas mensais, limites, duplicidade, cobertura, virada de ano e estornos')

{
const limited=source.replace(/const financeDigest = '[0-9a-f]+'/, "const financeDigest = '"+createHash('sha256').update('finance').digest('hex')+"'")
const monthly=(await import('data:text/javascript;base64,'+Buffer.from(limited).toString('base64'))).default
let uid='finance',confirmed=true,reads=0
global.fetch=async url=>{
 if(url.endsWith('/auth/v1/user'))return {ok:true,json:async()=>({id:uid,email_confirmed_at:confirmed?'yes':null})}
 if(url.endsWith('/rpc/brain_contas_sinais'))return {ok:false}
 reads++
 assert.match(url,/everest_cd_fornecedor=in\./)
 const due=url.match(/dt_vencimento=gte\.([0-9-]+)/)[1]
 return {ok:true,headers:{get:()=> '0-0/1'},json:async()=>[{...row,everest_cd_fornecedor:1391,dt_vencimento:due,ds_situacao:'Ativo'}]}
}
for(const view of [undefined,'sinais',['contas'],'Contas']){
 await monthly({...req,query:{view}},res);assert.equal(status,403)
}
const billReq={...req,query:{view:'contas'}}
for(const id of ['finance','synthetic']){
 uid=id
 await monthly(billReq,{...res,json(x){report=x}})
 assert.equal(status,200);assert.equal(report.owner,id==='synthetic')
}
uid='other';await monthly(billReq,res);assert.equal(status,403)
uid='finance';confirmed=false;await monthly(billReq,res);assert.equal(status,403)
assert.equal(reads,2)
console.log('OK • financeiro restrito ao mês, titular, terceiros e e-mail sem confirmação')

}

{
 const x={id:'a',house:1,due:bill.dt_vencimento,balance:18.2,signal:'possible'}
 const run=(rows,date=day)=>utilityReport(list,day,{date,rows})
 for(const signal of ['possible','review','none']){
   const result=run([{...x,signal}])
   assert.equal(result.bank,'checked')
   assert.equal(result.houses[0].items[0].signal,signal)
   assert.equal(result.houses[0].items[1].signal,null)
 }
 for(const rows of [[],[x,x],[x,{...x,id:'z'}],[null],...[{house:3},{balance:18},{due:'2026-11-30'},{signal:'paid'}].map(m=>[{...x,...m}])]){
   assert.equal(run(rows).bank,'unavailable')
   assert.equal(run(rows).houses[0].items[0].signal,'unknown')
 }
 assert.equal(run([x],'2026-12-17').bank,'unavailable')
 console.log('OK • indícios mensais, vínculos incompletos, escopo e falha segura')
}
