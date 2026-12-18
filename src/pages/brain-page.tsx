import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useCurrentUser } from '@/hooks/use-current-user'
import { usePageHeader } from '@/hooks/use-page-header'
import { supabase } from '@/supabase'
import template from './brain.html?raw'

type Task = {
  id: string
  plan_id: string
  prioridade: string
  task_assignees: { user_id: string }[]
  titulo: string
  prazo: string | null
  status: string
  plans: { nome: string } | null
}

type Signal='possible'|'review'|'none'|'unknown'
const signalLabel:Record<Signal,string>={possible:'Possível quitação · conferir antes de reenviar',review:'Vínculo a conferir',none:'Sem vínculo localizado',unknown:'Banco não consultado'}
type Item={title:string;part:string;cents:number;signal:Signal;missingMethod:boolean;missingDate:boolean}
type UnitSummary = { items:Item[]; id:number; count:number; cents:number; noMethod:number; noDate:number; last:number|null }
type Report = {bank:"checked"|"unavailable";date:string; at:string; units:UnitSummary[]}
const houses:Record<number,string> = {1:'Meet & Eat',3:'MDNA Cucina',5:'Match Point',10:'Frêneze'}
const money = (cents:number) => (cents/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'})
const clock = (date:string|number) => new Date(date).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'})

const flags:Record<string,string>={
  rever_data:'Pagamento fora da sequência esperada. Conferir as datas no extrato e no Everest.',
  ambiguo:'Mais de um vínculo ou transação sem identificação única.',
  sem_confirmacao:'Falta confirmação bancária.',
  rever_baixa:'Há sinal de liquidação no Everest. Verificar possível duplicidade.',
  rever_ajuste:'Conferir juros ou desconto.',
  valor_divergente:'O valor bancário diverge do saldo.',
  conferir_extrato:'Valor compatível. Validar conta e comprovante no extrato.'
}
type ProItem={house:number; title:string|number; part:string; flag:string; balance:number; posted:string|null; paid_day:string|null}
type ProReport={id:string|null;state:'waiting'|'done'|'expired'|'idle';seen:string|null;created:string|null;finished:string|null;items:ProItem[]|null}
function ProCheck(){
  const [data,setData]=useState<ProReport|null>(null)
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const pending=useRef(false)
  const version=useRef(0)
  async function consult(submit:boolean){
    if(pending.current)return
    const seq=++version.current
    pending.current=true
    if(submit){setBusy(true);setData(null)}
    try{
      const {data:{session}}=await supabase.auth.getSession()
      if(!session)throw Error()
      const response=await fetch(import.meta.env.VITE_SUPABASE_URL.replace(/\/$/,'')+'/rest/v1/rpc/alter_revisao_brain',{
        method:'POST',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000),
        headers:{apikey:import.meta.env.VITE_SUPABASE_ANON_KEY,Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},
        body:JSON.stringify({solicitar:submit})
      })
      if(seq!==version.current)return
      if(response.status===403){setError('Consulta restrita à conta autorizada.');setData(null);return}
      if(!response.ok)throw Error()
      const result:ProReport=await response.json()
      if(!['waiting','done','expired','idle'].includes(result.state)||(result.state==='done'&&!Array.isArray(result.items)))throw Error()
      if(seq===version.current){setData(result);setError('')}
    }catch{if(seq===version.current)setError('Falha ao consultar o Alter. Atualize o status antes de repetir.')}
    finally{if(seq===version.current){pending.current=false;setBusy(false)}}
  }
  useEffect(()=>{
    void consult(false)
    const poll=window.setInterval(()=>{if(!document.hidden)void consult(false)},data?.state==='waiting'?6000:60000)
    return ()=>{window.clearInterval(poll);version.current++;pending.current=false}
  },[data?.state])
  const items=data?.items??[]
  const alerts=items.filter(i=>i.flag!=='sem_vinculo')
  const date=(s:string|null)=>s?s.slice(0,10).split('-').reverse().join('/'):'sem data'
  return <section className="rounded-xl border border-teal-500/40 p-4 mb-3 text-sm space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><strong>Alter · Conferência no Pro</strong><p>4 casas · Vencimentos de hoje · Somente leitura</p></div>
      <button type="button" disabled={busy||data?.state==='waiting'||!!error||!data} onClick={()=>void consult(true)}
        className="cursor-pointer rounded-lg bg-teal-300 text-slate-950 px-4 py-2 font-semibold disabled:opacity-60">
        {busy?'Solicitando…':data?.state==='waiting'?'Aguardando o Pro…':'Solicitar conferência ao Pro'}</button>
    </div>
    <div role="status">
      {error&&<p>{error} <button type="button" className="underline" onClick={()=>void consult(false)}>Atualizar status</button></p>}
      {!error&&data?.state==='waiting'&&<p>Solicitação registrada às {clock(data.created!)}. Esta tela atualiza automaticamente.</p>}
      {!error&&data?.state==='expired'&&<p>Expirou após 5 minutos sem retorno. Solicite nova conferência.</p>}
      {!error&&data?.state==='done'&&<p>Conferência de {clock(data.finished!)} · {items.length} títulos · {items.length-alerts.length} sem vínculo · {alerts.length} para revisão</p>}
    </div>
    {!error&&data?.state==='done'&&alerts.map((a,n)=><div key={n} className="rounded-lg border border-amber-500/40 p-3 space-y-1">
      <strong>{houses[a.house]} · Título {a.title} · {a.part} · {money(Math.round(a.balance*100))}</strong>
      <p>{flags[a.flag]??'Conferência manual necessária.'}</p>
      <p>TecnoSpeed · {date(a.paid_day)} — Lançamento no Everest · {date(a.posted)}</p>
    </div>)}
    {data?.seen&&Date.now()-Date.parse(data.seen)>600000&&<p role="alert">Sem contato recente com o assistente. O estado do computador é desconhecido.</p>}
    <p className="text-xs">Último contato do assistente · {data?.seen?clock(data.seen):'sem confirmação'} · Brasília</p>
    <p>O Pro confere a cópia da Orkestri. Sem vínculo, a situação continua desconhecida. Nenhum pagamento ou baixa é executado.</p>
  </section>
}

type Bill={signal:Signal|null;provider:string;category:string;title:string;part:string;due:string;active:boolean;balance:number;amount:number;late:boolean}
type Bills={bank:"checked"|"unavailable";owner:boolean;date:string;at:string;houses:{id:number;items:Bill[];last:number|null;excluded:number;missing:string[];absent:string[]}[]}
function UtilityPanel(){
  const [data,setData]=useState<Bills|null>(null)
  const [loading,setLoading]=useState(false)
  const [error,setError]=useState('')
  const [unit,setUnit]=useState(0)
  const [filter,setFilter]=useState('all')
  const running=useRef(false)
  async function refresh(){
    if(running.current)return
    running.current=true
    setLoading(true);setError('')
    try{
      const {data:{session}}=await supabase.auth.getSession()
      if(!session)throw Error()
      const r=await fetch('/api/brain-vencimentos?view=contas',{cache:'no-store',redirect:'error',headers:{Authorization:'Bearer '+session.access_token},signal:AbortSignal.timeout(18000)})
      if(r.status===403){setData(null);setError('Consulta restrita às contas autorizadas.');return}
      if(!r.ok)throw Error()
      const result:Bills=await r.json()
      if(result.houses?.length!==4)throw Error()
      setData(result)
    }catch{setData(null);setError('Consulta indisponível. Não foi possível verificar as quatro casas.')}
    finally{running.current=false;setLoading(false)}
  }
  useEffect(()=>{
    const timer=window.setTimeout(()=>void refresh(),0)
    const update=()=>{if(!document.hidden)void refresh()}
    const poll=window.setInterval(update,300000)
    document.addEventListener('visibilitychange',update)
    return ()=>{window.clearTimeout(timer);window.clearInterval(poll);document.removeEventListener('visibilitychange',update)}
  },[])
  const selected=data?.houses.filter(h=>!unit||unit===h.id)??[]
  const items=selected.flatMap(h=>h.items)
  const late=items.filter(i=>i.late)
  const flagged=(i:Bill)=>i.signal==='possible'||i.signal==='review'
  const alerts=items.filter(flagged)
  const review=items.filter(i=>i.active&&!flagged(i)&&data&&i.due<=data.date)
  return <><section className="mb-3 rounded-xl border border-violet-400/40 bg-violet-400/5 p-4 text-sm space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><strong className="text-base">Contas básicas</strong><p>Água · Energia · Gás · Telecom</p></div>
      <button type="button" disabled={loading} onClick={()=>void refresh()} className="rounded-lg bg-violet-600 px-4 py-2 text-white font-semibold cursor-pointer">{loading?'Consultando…':data?'Atualizar contas':'Conferir contas do mês'}</button>
    </div>
    <div role="status">{error}</div>
    {data&&<>
      <div className="space-y-2" aria-live="polite">
        <strong className="text-base">Fila da controladoria</strong>
        <p>Espelho do Everest · {clock(data.at)} · Atualização a cada 5 min com a tela aberta</p>
        {data.bank!=='checked'&&<p role="alert" className="border border-amber-500 rounded-lg p-3">Sem conferência bancária completa. Confira o extrato antes de qualquer reenvio.</p>}
        <div className="grid gap-2 sm:grid-cols-2">
          <button type="button" disabled={data.bank!=='checked'} onClick={()=>setFilter('alerts')} aria-pressed={filter==='alerts'} className="rounded-xl border border-amber-500/60 bg-amber-500/10 p-3 text-left cursor-pointer">
            <strong>Evitar duplicidade · {data.bank==='checked'?alerts.length:'indisponível'}</strong>
            <p>{data.bank==='checked'?money(alerts.reduce((s,i)=>s+i.balance,0))+' · Revisar vínculos':'Consulta pendente'}</p>
          </button>
          <button type="button" onClick={()=>setFilter('review')} aria-pressed={filter==='review'} className="rounded-xl border border-violet-400/60 bg-violet-500/10 p-3 text-left cursor-pointer">
            <strong>Conferir até hoje · {review.length}</strong><p>{money(review.reduce((s,i)=>s+i.balance,0))} · Sem quitação verificada</p>
          </button>
        </div>
        <p>Os grupos acima usam os mesmos títulos do resumo abaixo. Não some os dois quadros.</p>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {([['late','Revisar baixa',late.length],['today','Vencem hoje',items.filter(i=>i.active&&i.due===data.date).length],['paid','Liquidados',items.filter(i=>!i.active).length],['all','Total do mês',items.length]] as const).map(([key,label,n])=>
          <button type="button" key={key} aria-pressed={filter===key} onClick={()=>setFilter(key)} className={'text-left border rounded-xl p-3 cursor-pointer '+(filter===key?'bg-violet-500/15 border-violet-400':'')}>
            <strong className="block text-xl">{n}</strong>{label}
          </button>)}
      </div>
      {data.owner&&<a href="#brain-pro" className="inline-block underline">Conferir vencimentos de hoje com o Pro ↓</a>}
      <div className="flex flex-wrap gap-2">
        <select aria-label="Restaurante" className="border rounded-lg p-2 bg-background" value={unit} onChange={e=>setUnit(Number(e.target.value))}>
          <option value={0}>Quatro casas</option>{data.houses.map(h=><option key={h.id} value={h.id}>{houses[h.id]}</option>)}
        </select>
        <select aria-label="Situação" className="border rounded-lg p-2 bg-background" value={filter} onChange={e=>setFilter(e.target.value)}>
          <option value="alerts">Evitar duplicidade</option><option value="review">Conferir até hoje</option><option value="all">Todos os títulos</option><option value="late">Ativos com data passada</option><option value="today">Ativos de hoje</option><option value="paid">Liquidados</option>
        </select>
      </div>
      <p>Vencimentos de {data.date.slice(0,7).split('-').reverse().join('/')} · Consulta às {clock(data.at)} · Brasília</p>
      <div className="rounded-lg border border-amber-500/50 p-3"><strong>{late.length} ativos com data passada · {money(late.reduce((s,i)=>s+i.balance,0))}</strong>
        <p>Resumo do mês · {items.filter(i=>i.active).length} ativos · {items.filter(i=>!i.active).length} liquidados · {selected.reduce((s,h)=>s+h.excluded,0)} em outras situações fora da soma</p>
        <p>Confira o extrato antes de pagar. Um vínculo é um indício. Sem vínculo, a situação do pagamento permanece desconhecida.</p>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">{selected.map(h=>{
        const visible=h.items.filter(i=>filter==='alerts'?flagged(i):filter==='review'?review.includes(i):filter==='all'||(filter==='late'?i.late:filter==='today'?i.active&&i.due===data.date:!i.active)).sort((a,b)=>Number(flagged(b))-Number(flagged(a)))
        return <div key={h.id} className="rounded-xl border p-3 space-y-2">
          <strong>{houses[h.id]} · {visible.length} no filtro</strong>
          {!!h.absent.length&&<p className="font-semibold">Recorrência sem título no mês · {h.absent.join(', ')}</p>}
          {!!h.missing.length&&<p>Verificar cobertura mensal · {h.missing.join(', ')}</p>}
          {!visible.length&&<p>Nenhum título neste filtro.</p>}
          {visible.map((i,n)=><div key={n} className="border-t pt-2">
            <div className="flex flex-wrap justify-between gap-1"><strong>{i.provider} · {i.due.slice(5).split('-').reverse().join('/')}</strong><span>{money(i.active?i.balance:i.amount)}</span></div>
            {i.active&&<p className={flagged(i)?'font-semibold text-amber-600 dark:text-amber-300':''}>{signalLabel[i.signal??'unknown']}{flagged(i)?' · Não reenviar sem conferir no banco e no Everest.':''}</p>}
            <p>{i.title} · {i.part} · {i.late?'Revisar baixa':i.active?'Ativo':'Liquidado no ERP'}</p>
          </div>)}
          <small>Registro mais recente · {h.last?clock(h.last):'sem dados'}</small>
        </div>
      })}</div>
      <small>Escopo · Sabesp, Enel, Comgás, Supergasbras, Vivo e Claro. Recorrência em pelo menos 2 dos 3 meses anteriores. A cobertura por contrato depende das faturas.</small>
    </>}
  </section>
  {data?.owner&&<div id="brain-pro" className="scroll-mt-24"><ProCheck /><Vencimentos /></div>}</>
}

function Vencimentos(){
  const [busy,setBusy]=useState(false)
  const [report,setReport]=useState<Report|null>(null)
  const [message,setMessage]=useState('')
  async function run(){
    if (busy) return
    setBusy(true)
    setReport(null)
    setMessage('')
    try{
      const {data:{session}}=await supabase.auth.getSession()
      if(!session){setMessage('Entre novamente no Talki.');return}
      const r=await fetch('/api/brain-vencimentos',{cache:'no-store',redirect:'error',headers:{Authorization:'Bearer '+session.access_token},signal:AbortSignal.timeout(18000)})
      if(r.status===403){setMessage('Consulta restrita à conta autorizada.');return}
      if(r.status===401){setMessage('Sessão expirada. Entre novamente.');return}
      if(!r.ok)throw Error()
      const result:Report=await r.json()
      if(result.units?.length!==4)throw Error()
      setReport(result)
    }catch{setMessage('Não foi possível conferir todas as casas. Tente novamente.')}
    finally{setBusy(false)}
  }
  const total=(field:'count'|'cents'|'noDate'|'noMethod')=>report?.units.reduce((n,u)=>n+u[field],0)??0
  const alerts=report?.units.flatMap(u=>(u.items??[]).filter(i=>i.signal==='possible'||i.signal==='review').map(i=>({...i,house:houses[u.id]})))??[]
  return <section className="rounded-xl border p-4 mb-3 space-y-3 text-sm">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div><strong>Vencimentos de hoje · 4 casas</strong><p>Everest via Orkestri · somente leitura</p></div>
      <button type="button" disabled={busy} onClick={run} className="rounded-lg bg-teal-300 text-slate-950 px-4 py-2 font-semibold cursor-pointer">{busy?'Consultando…':'Conferir vencimentos'}</button>
    </div>
    <div role="status">{message}</div>
    {report && <div className="space-y-3">
      <p>Consulta em {clock(report.at)} · Brasília · {total('count')} títulos ativos · {money(total('cents'))}</p>
      <div className="rounded-lg border border-amber-500/40 bg-amber-500/5 p-3 space-y-1">
        <strong>{report.bank==='checked'?'TecnoSpeed · '+alerts.length+' com vínculo · '+(total('count')-alerts.length)+' sem vínculo':'Consulta de vínculos bancários indisponível'}</strong>
        {alerts.map((a,n)=><p key={n}>{a.house} · Título {a.title} · {a.part} · {money(a.cents)} — {signalLabel[a.signal]}</p>)}
        <p>Confira o extrato antes de programar. A ausência de vínculo não comprova dívida. Nenhuma remessa ou baixa foi executada.</p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2">{report.units.map(u=>
        <div key={u.id} className="border rounded-lg p-3"><strong>{houses[u.id]}</strong>
          <p>{u.count ? u.count+' títulos · '+money(u.cents) : 'Sem títulos retornados'}</p>
          {u.count>0 && <p>Na cópia do Everest, {u.noMethod} sem forma de pagamento e {u.noDate} sem data de autorização.</p>}
          {!!u.items?.length && <details className="my-2">
            <summary className="cursor-pointer font-semibold underline underline-offset-4">Conferir títulos ({u.count})</summary>
            <ul className="divide-y">{u.items.map((item,n)=><li className="py-2" key={n}>
              <strong>Título {item.title} · {item.part} · {money(item.cents)}</strong>
              <p>{signalLabel[item.signal]}</p>
              <small>{[item.missingMethod?'Forma ausente':'',item.missingDate?'Data de autorização ausente':''].filter(Boolean).join(' · ')}</small>
            </li>)}</ul>
          </details>}
          <small>{u.last?'Registro mais recente em '+clock(u.last):'Atualização não confirmada'}</small>
        </div>)}</div>

    </div>}
  </section>
}

export default function BrainPage() {
  const user = useCurrentUser()
  usePageHeader({ title: 'Brain Center Control' })
  const frame = useRef<HTMLIFrameElement>(null)
  const navigate = useNavigate()

  useEffect(() => {
    const target = frame.current
    if (!target) return
    let disposed = false
    let busy = false
    const links = new Map<string, string>()
    const send = (rows: unknown, loading = false) => {
      if (!disposed) target.contentWindow?.postMessage({ brain: 'tasks', rows, loading }, '*')
    }
    async function refresh() {
      if (busy || disposed) return
      busy = true
      links.clear()
      send(null, true)
      try {
        const tasks = new Map<string, Task>()
        for (let from = 0; ; from += 200) {
          const { data, error, count } = await supabase.from('tasks')
            .select('id,titulo,prazo,status,plan_id,plans(nome),prioridade,task_assignees(user_id)', { count: 'exact' })
            .eq('task_assignees.user_id', user.id).order('id').range(from, from + 199)
          if (disposed) return
          if (error || !data) throw new Error('Consulta indisponível')
          for (const row of data) {
            const task = row as unknown as Task
            if (!task?.id || !task.plan_id || !task.titulo || !task.status) throw new Error('Tarefa inválida')
            tasks.set(task.id, task)
          }
          if (count === null || count === undefined) throw new Error('Contagem indisponível')
          if (tasks.size === count) break
          if (data.length < 200) throw new Error('Consulta incompleta')
        }
        send([...tasks.values()].map(t => {
          links.set(t.id, '/tarefas/' + encodeURIComponent(t.plan_id) + '?tarefa=' + encodeURIComponent(t.id))
          return { id: t.id, title: t.titulo, mine: t.task_assignees.length > 0, urgent: t.prioridade === 'urgente', project: t.plans?.nome ?? '', due: t.prazo?.slice(0,10), done: t.status === 'concluida' }
        }))
      } catch {
        links.clear()
        send(null)
      } finally {
        busy = false
      }
    }
    function receive(event: MessageEvent) {
      if (event.source !== target?.contentWindow || event.origin !== 'null') return
      if (event.data?.brain === 'refresh') void refresh()
      if (event.data?.brain === 'open') {
        const link = links.get(event.data.id)
        if (link) navigate(link)
      }
    }
    function visible() { if (!document.hidden) void refresh() }
    window.addEventListener('message', receive)
    document.addEventListener('visibilitychange', visible)
    target.addEventListener('load', refresh)
    void refresh()
    return () => {
      disposed = true
      target.removeEventListener('load', refresh)
      document.removeEventListener('visibilitychange', visible)
      window.removeEventListener('message', receive)
    }
  }, [user.id, navigate])

  return <><UtilityPanel key={"bills-"+user.id} /><iframe key={user.id} ref={frame} sandbox="allow-scripts" title="Brain Center Control"
    style={{ width: '100%', height: '82dvh', border: 0 }} srcDoc={template} /></>
}
