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

type UnitSummary = { id:number; count:number; cents:number; noMethod:number; noDate:number; last:number|null }
type Report = {date:string; at:string; units:UnitSummary[]}
const houses:Record<number,string> = {1:'Meet & Eat',3:'MDNA Cucina',5:'Match Point',10:'Frêneze'}
const money = (cents:number) => (cents/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'})
const clock = (date:string|number) => new Date(date).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'})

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
  return <section className="rounded-xl border p-4 mb-3 space-y-3 text-sm">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div><strong>Vencimentos de hoje · 4 casas</strong><p>Everest via Orkestri · somente leitura</p></div>
      <button type="button" disabled={busy} onClick={run} className="rounded-lg bg-teal-300 text-slate-950 px-4 py-2 font-semibold cursor-pointer">{busy?'Consultando…':'Conferir vencimentos'}</button>
    </div>
    <div role="status">{message}</div>
    {report && <div className="space-y-3">
      <p>Consulta em {clock(report.at)} · Brasília · {total('count')} títulos ativos · {money(total('cents'))}</p>
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2">{report.units.map(u=>
        <div key={u.id} className="border rounded-lg p-3"><strong>{houses[u.id]}</strong>
          <p>{u.count ? u.count+' títulos · '+money(u.cents) : 'Sem títulos retornados'}</p>
          {u.count>0 && <p>{u.noMethod} sem forma de pagamento · {u.noDate} sem data de autorização</p>}
          <small>{u.last?'Registro mais recente em '+clock(u.last):'Atualização não confirmada'}</small>
        </div>)}</div>
      <p className="text-amber-500">Conferência bancária pendente. O saldo da cópia do Everest pode incluir títulos já pagos. Nenhuma remessa ou baixa foi executada.</p>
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

  return <><Vencimentos key={user.id} /><iframe key={user.id} ref={frame} sandbox="allow-scripts" title="Brain Center Control"
    style={{ width: '100%', height: '82dvh', border: 0 }} srcDoc={template} /></>
}
