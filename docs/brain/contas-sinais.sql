create function public.brain_contas_sinais() returns jsonb
language plpgsql stable security definer set search_path=pg_catalog as $$
declare d date:=(now() at time zone 'America/Sao_Paulo')::date;
begin
 if not exists(select 1 from auth.users u where u.id=auth.uid() and u.email_confirmed_at is not null and encode(sha256(convert_to(u.id::text,'UTF8')),'hex') in ('5d248e9d778b78dd39ae513f72ca11346a2b31e480ba7fbb57e64f53a6cc0a54','3b53917fd298aa9af8b8734392cdfc7038b6163eaa4fbeaff717edc7d2471868')) then raise insufficient_privilege; end if;
 return (with bills as (
 select t.id,t.everest_cd_empresa as house,t.vl_saldo as balance,t.dt_vencimento as due,
 case when count(i.id)=0 then 'none'
 when count(i.id)=1 and bool_and(i.quitacao_confirmada is true and i.valor_pago=t.vl_saldo and t.vl_saldo>0 and i.transaction_id is not null and i.data_pagamento<=d and not exists(select 1 from public.tecnospeed_identificacoes other where other.transaction_id=i.transaction_id and other.id<>i.id)) then 'possible'
 else 'review' end as signal
 from public.everest_titulos_fornecedor t left join public.tecnospeed_identificacoes i on i.titulo_id=t.id and i.titulo_unit_id=t.unit_id
 where t.everest_cd_empresa in (1,3,5,10) and t.everest_cd_fornecedor in(1338,1391,1110,1485,1671,1328,1347) and t.ds_situacao='Ativo'
 and t.dt_vencimento>=date_trunc('month',d)::date and t.dt_vencimento<(date_trunc('month',d)+interval '1 month')::date
 group by t.id,t.everest_cd_empresa,t.vl_saldo,t.dt_vencimento)
 select jsonb_build_object('date',d,'rows',coalesce(jsonb_agg(bills),'[]'::jsonb)) from bills);
end; $$;
revoke all on function public.brain_contas_sinais() from public,anon,authenticated;
grant execute on function public.brain_contas_sinais() to authenticated;