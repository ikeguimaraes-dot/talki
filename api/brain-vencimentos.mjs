import { createHash } from 'node:crypto'
const units = [1,3,5,10]
const ownerDigest = '5d248e9d778b78dd39ae513f72ca11346a2b31e480ba7fbb57e64f53a6cc0a54'
function cents(value) {
  const m=/^(\d+)(?:\.(\d{1,2})0*)?$/.exec(String(value))
  if (!m) throw Error('invalid balance')
  const n=Number(m[1]+(m[2]||'').padEnd(2,'0'))
  if(!Number.isSafeInteger(n)) throw Error('invalid balance')
  return n
}
export function summarize(rows) {
  const seen=new Set()
  const out=units.map(id=>({id,count:0,cents:0,noMethod:0,noDate:0,last:null}))
  for(const r of rows){
    const o=out.find(x=>x.id===Number(r.everest_cd_empresa))
    if(!o||!r.id||seen.has(r.id)) throw Error('invalid row')
    seen.add(r.id)
    o.cents+=cents(r.vl_saldo)
    if(!Number.isSafeInteger(o.cents))throw Error('overflow')
    o.count++
    if(!r.dt_autorizado)o.noDate++
    if(!r.ds_forma_pagamento?.trim())o.noMethod++
    const stamp=Date.parse(r.atualizado_em)
    if(Number.isFinite(stamp))o.last=Math.max(stamp,o.last||0)
  }
  return out
}
// A missing identification never means the title is payable.
export function review(rows,bank,date) {
  const units=summarize(rows)
  const available=bank?.date===date && Array.isArray(bank.rows) && bank.rows.length===rows.length
  const links=new Map(available?bank.rows.map(x=>[x.id,x]):[])
  const complete=available && links.size===rows.length && rows.every(r=>{
    const x=links.get(r.id)
    return x && x.empresa===r.everest_cd_empresa && cents(x.saldo)===cents(r.vl_saldo)
      && Number.isSafeInteger(x.vinculos) && x.vinculos>=0 && typeof x.indicio==='boolean'
      && (!x.indicio || x.vinculos===1)
  })
  return {bank:complete?'checked':'unavailable',units:units.map(u=>{
    const items=rows.filter(r=>r.everest_cd_empresa===u.id).map(r=>{
      const x=complete?links.get(r.id):null
      return {title:String(r.nr_titulo??'—'),part:String(r.ds_parcela??'—'),cents:cents(r.vl_saldo),
        signal:!x?'unknown':x.indicio?'possible':x.vinculos?'review':'none',
        missingMethod:!r.ds_forma_pagamento?.trim(),missingDate:!r.dt_autorizado}
    }).sort((a,b)=>Number(['none','unknown'].includes(a.signal))-Number(['none','unknown'].includes(b.signal))||b.cents-a.cents)
    return {...u,items}
  })}
}
export default async function handler(req,res){
  res.setHeader('Cache-Control','private, no-store')
  res.setHeader('Vary','Authorization')
  const fail=code=>res.status(code).json({error:'unavailable'})
  if(req.method!=='GET')return fail(405)
  const auth=req.headers.authorization
  if(!/^Bearer [^\s]+$/.test(auth||''))return fail(401)
  const url=process.env.VITE_SUPABASE_URL
  const apikey=process.env.VITE_SUPABASE_ANON_KEY
  if(!url||!apikey)return fail(503)
  try {
    const read=path=>fetch(url.replace(/\/$/,'')+path,{headers:{apikey,Authorization:auth,Prefer:'count=exact'},redirect:'error',signal:AbortSignal.timeout(9000)})
    const user=await read('/auth/v1/user')
    if(!user.ok)return fail(401)
    const u=await user.json()
    if(!u.id||!u.email_confirmed_at||createHash('sha256').update(u.id).digest('hex')!==ownerDigest)return fail(403)
    const date=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'}).format(new Date())
    const signals=read('/rest/v1/rpc/brain_sinais_dia').then(x=>x.ok?x.json():null).catch(()=>null)
    const r=await read('/rest/v1/everest_titulos_fornecedor?select=id,nr_titulo,ds_parcela,everest_cd_empresa,vl_saldo,ds_forma_pagamento,dt_autorizado,atualizado_em&everest_cd_empresa=in.(1,3,5,10)&ds_situacao=eq.Ativo&dt_vencimento=eq.'+date+'&order=id&limit=1000')
    if(!r.ok)return fail(502)
    const rows=await r.json()
    const count=r.headers.get('content-range')?.split('/')[1]
    if(!Array.isArray(rows)||!count||Number(count)!==rows.length)return fail(502)
    let result
    try{result=review(rows,await signals,date)}catch{result=review(rows,null,date)}
    return res.status(200).json({date,at:new Date().toISOString(),...result})
  }catch{return fail(502)}
}
