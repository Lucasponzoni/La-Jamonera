-- Datos extra para la pestaña Gráficos de Ventas del local (y su Excel).
-- Función de solo lectura aparte de ventas_resumen (no la toca): mismos filtros (fechas, empresa, turno, cajeras).
--   dia_turno  : total y comprobantes por día y turno (mañana / tarde)
--   dia_hora   : mapa de calor día de la semana × hora (0 = domingo)
--   dia_semana : total, comprobantes y cantidad de días con venta por día de la semana (para promedios)
--   dia_medio  : total por día y medio de cobro
--   tickets    : distribución de comprobantes por importe (tramos)
--   productos  : ranking completo de productos (no solo el top 10)
--   cajeras    : total, comprobantes, ticket, notas de crédito y reparto mañana / tarde por cajera
create or replace function public.ventas_graficos(p_desde date, p_hasta date, p_empresa int default null, p_turno text default null, p_usuarios text[] default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $function$
declare v jsonb;
begin
  if not private.puede_ver_ventas() then raise exception 'sin_permiso' using errcode = '42501'; end if;
  if p_turno is not null and p_turno not in ('manana', 'tarde') then raise exception 'turno_invalido'; end if;
  with c as (
    select *, case when tipo = 'NC' then -1 else 1 end as signo, coalesce(nullif(upper(trim(usuario)), ''), 'Sin dato') as cajera,
           timezone('America/Argentina/Buenos_Aires', fecha_hora) as lh
    from im5_comprobantes
    where fecha between p_desde and p_hasta and not anulada and (p_empresa is null or empresa = p_empresa)
      and (p_turno is null or turno = p_turno)
      and (p_usuarios is null or cardinality(p_usuarios) = 0 or coalesce(nullif(upper(trim(usuario)), ''), 'Sin dato') = any (p_usuarios))
  ), it as (
    select i.cod_articulo, i.descripcion, i.unidad, i.cantidad, i.importe, i.comprobante_id, i.empresa, c.signo
    from im5_items i join c on c.empresa = i.empresa and c.id = i.comprobante_id
  ), dias as (
    select fecha, sum(total * signo) as total from c group by fecha
  )
  select jsonb_build_object(
    'dia_turno', coalesce((select jsonb_agg(x order by x->>'fecha', x->>'turno') from (
      select jsonb_build_object('fecha', fecha, 'turno', turno, 'total', sum(total * signo), 'cant', count(*) filter (where tipo <> 'NC')) x
      from c group by fecha, turno) s), '[]'::jsonb),
    'dia_hora', coalesce((select jsonb_agg(x) from (
      select jsonb_build_object('dow', extract(dow from lh)::int, 'hora', extract(hour from lh)::int, 'total', sum(total * signo), 'cant', count(*) filter (where tipo <> 'NC')) x
      from c where lh is not null group by extract(dow from lh), extract(hour from lh)) s), '[]'::jsonb),
    'dia_semana', coalesce((select jsonb_agg(x order by (x->>'dow')::int) from (
      select jsonb_build_object('dow', extract(dow from c.fecha)::int, 'total', sum(c.total * c.signo), 'cant', count(*) filter (where c.tipo <> 'NC'),
                                'dias', count(distinct c.fecha)) x
      from c group by extract(dow from c.fecha)) s), '[]'::jsonb),
    'dia_medio', coalesce((select jsonb_agg(x order by x->>'fecha') from (
      select jsonb_build_object('fecha', fecha, 'medio', coalesce(nullif(condicion_venta, ''), 'Sin dato'), 'total', sum(total * signo), 'cant', count(*)) x
      from c group by fecha, coalesce(nullif(condicion_venta, ''), 'Sin dato')) s), '[]'::jsonb),
    'tickets', coalesce((select jsonb_agg(x order by (x->>'desde')::numeric) from (
      select jsonb_build_object('desde', t.desde, 'hasta', t.hasta, 'cant', count(c.id), 'total', coalesce(sum(c.total), 0)) x
      from (values (0, 10000), (10000, 25000), (25000, 50000), (50000, 100000), (100000, 200000), (200000, 500000), (500000, null)) t(desde, hasta)
      left join c on c.tipo <> 'NC' and c.total >= t.desde and (t.hasta is null or c.total < t.hasta)
      group by t.desde, t.hasta) s), '[]'::jsonb),
    'productos', coalesce((select jsonb_agg(x order by (x->>'importe')::numeric desc) from (
      select jsonb_build_object('cod', cod_articulo, 'desc', max(descripcion), 'unidad', max(unidad), 'cantidad', sum(cantidad * signo),
                                'importe', sum(importe * signo), 'comp', count(distinct (empresa, comprobante_id))) x
      from it group by cod_articulo) s), '[]'::jsonb),
    'cajeras', coalesce((select jsonb_agg(x order by (x->>'total')::numeric desc) from (
      select jsonb_build_object('usuario', cajera, 'total', sum(total * signo), 'cant', count(*) filter (where tipo <> 'NC'),
                                'ticket', coalesce(avg(total) filter (where tipo <> 'NC'), 0),
                                'nc_total', coalesce(sum(total) filter (where tipo = 'NC'), 0), 'nc_cant', count(*) filter (where tipo = 'NC'),
                                'manana', coalesce(sum(total * signo) filter (where turno = 'manana'), 0), 'tarde', coalesce(sum(total * signo) filter (where turno = 'tarde'), 0),
                                'dias', count(distinct fecha)) x
      from c group by cajera) s), '[]'::jsonb),
    'mejor_dia', (select jsonb_build_object('fecha', fecha, 'total', total) from dias order by total desc limit 1),
    'peor_dia', (select jsonb_build_object('fecha', fecha, 'total', total) from dias order by total asc limit 1)
  ) into v;
  return v;
end $function$;

revoke all on function public.ventas_graficos(date, date, int, text, text[]) from public, anon;
grant execute on function public.ventas_graficos(date, date, int, text, text[]) to authenticated;

notify pgrst, 'reload schema';
