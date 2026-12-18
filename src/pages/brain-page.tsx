import { useEffect, useRef } from 'react'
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

  return <iframe key={user.id} ref={frame} sandbox="allow-scripts" title="Brain Center Control"
    style={{ width: '100%', height: '82dvh', border: 0 }} srcDoc={template} />
}
