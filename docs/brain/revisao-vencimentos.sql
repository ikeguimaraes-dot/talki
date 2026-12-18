-- Proposta para revisão manual. Reverter com DROP FUNCTION public.brain_sinais_dia();
begin;
create function public.brain_sinais_dia() returns jsonb
language plpgsql stable security definer set search_path = pg_catalog
as $$
begin
  if encode(sha256(convert_to(auth.uid()::text,'UTF8')),'hex') is distinct from
    '5d248e9d778b78dd39ae513f72ca11346a2b31e480ba7fbb57e64f53a6cc0a54'
  then raise insufficient_privilege; end if;
  return (
    with dia as (select (now() at time zone 'America/Sao_Paulo')::date as d),
    sinais as (
      select t.id,t.everest_cd_empresa as empresa,t.vl_saldo as saldo,
        count(i.id) as vinculos,
        count(i.id)=1 and coalesce(bool_and(i.quitacao_confirmada is true
          and i.valor_pago is not distinct from t.vl_saldo and t.vl_saldo>0
          and i.data_pagamento is not null and i.data_pagamento<=dia.d
          and i.transaction_id is not null),false) as indicio
      from public.everest_titulos_fornecedor t cross join dia
      left join public.tecnospeed_identificacoes i on i.titulo_id=t.id and i.titulo_unit_id=t.unit_id
      where t.everest_cd_empresa in (1,3,5,10) and t.ds_situacao='Ativo' and t.dt_vencimento=dia.d
      group by t.id,t.everest_cd_empresa,t.vl_saldo
    )
    select jsonb_build_object('date',dia.d,'rows',coalesce((select jsonb_agg(sinais) from sinais),'[]'::jsonb)) from dia
  );
end;
$$;
revoke all on function public.brain_sinais_dia() from public,anon,authenticated;
grant execute on function public.brain_sinais_dia() to authenticated;
commit;
