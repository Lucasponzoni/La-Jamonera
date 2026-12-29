-- 237 · Ventas del local: filtro por turno (mañana / tarde desde las 16:30) y por cajera.
-- · im5_comprobantes.turno: columna generada con la hora de Argentina ('manana' hasta 16:29, 'tarde' desde 16:30),
--   para que la tabla de comprobantes (PostgREST) pueda filtrar por turno.
-- · ventas_resumen gana p_turno ('manana' | 'tarde' | null = todo el día) y p_usuarios (cajeras, en mayúsculas;
--   null = todas). Devuelve además:
--     por_turno: totales de mañana y tarde con el filtro de cajera pero sin el de turno (tarjeta «Mañana / tarde»);
--     cajeras:   cajeras del período con el filtro de turno pero sin el de cajera (botones del filtro).
-- Se reemplaza la firma de 3 parámetros (dos sobrecargas con defaults harían ambigua la llamada por nombre).

alter table public.im5_comprobantes
  add column if not exists turno text generated always as (
    case when (timezone('America/Argentina/Buenos_Aires', fecha_hora))::time >= time '16:30' then 'tarde' else 'manana' end
  ) stored;

drop function if exists public.ventas_resumen(date, date, int);

create or replace function public.ventas_resumen(p_desde date, p_hasta date, p_empresa int default null,
                                                 p_turno text default null, p_usuarios text[] default null)
 returns jsonb
 language plpgsql
 stable
 set search_path to 'public'
as $function$
declare v jsonb;
begin
  if not private.puede_ver_ventas() then raise exception 'sin_permiso' using errcode = '42501'; end if;
  if p_turno is not null and p_turno not in ('manana', 'tarde') then raise exception 'turno_invalido'; end if;
  with base as (
    select *, case when tipo = 'NC' then -1 else 1 end as signo, coalesce(nullif(upper(trim(usuario)), ''), 'Sin dato') as cajera
    from im5_comprobantes
    where fecha between p_desde and p_hasta and not anulada and (p_empresa is null or empresa = p_empresa)
  ), c as (
    select * from base
    where (p_turno is null or turno = p_turno)
      and (p_usuarios is null or cardinality(p_usuarios) = 0 or cajera = any (p_usuarios))
  ), it as (
    select i.*, c.signo from im5_items i join c on c.empresa = i.empresa and c.id = i.comprobante_id
  )
  select jsonb_build_object(
    'neto', coalesce((select sum(total * signo) from c), 0),
    'facturado', coalesce((select sum(total) from c where tipo <> 'NC'), 0),
    'nc_total', coalesce((select sum(total) from c where tipo = 'NC'), 0),
    'nc_cant', (select count(*) from c where tipo = 'NC'),
    'comprobantes', (select count(*) from c where tipo <> 'NC'),
    'ticket', coalesce((select avg(total) from c where tipo <> 'NC'), 0),
    'sin_items', (select count(*) from c where not items_ok),
    'por_medio', coalesce((select jsonb_agg(x order by (x->>'total')::numeric desc) from (
      select jsonb_build_object('medio', coalesce(nullif(condicion_venta, ''), 'Sin dato'), 'total', sum(total * signo), 'cant', count(*)) x
      from c group by coalesce(nullif(condicion_venta, ''), 'Sin dato')) s), '[]'::jsonb),
    'por_usuario', coalesce((select jsonb_agg(x order by (x->>'total')::numeric desc) from (
      select jsonb_build_object('usuario', cajera, 'total', sum(total * signo), 'cant', count(*)) x
      from c group by cajera) s), '[]'::jsonb),
    'por_empresa', coalesce((select jsonb_agg(x) from (
      select jsonb_build_object('empresa', empresa, 'total', sum(total * signo), 'cant', count(*)) x from c group by empresa) s), '[]'::jsonb),
    'por_letra', coalesce((select jsonb_agg(x) from (
      select jsonb_build_object('letra', coalesce(letra, '-'), 'total', sum(total * signo), 'cant', count(*)) x from c group by coalesce(letra, '-')) s), '[]'::jsonb),
    'por_hora', coalesce((select jsonb_agg(x order by (x->>'hora')::int) from (
      select jsonb_build_object('hora', extract(hour from fecha_hora at time zone 'America/Argentina/Buenos_Aires')::int, 'total', sum(total * signo), 'cant', count(*)) x
      from c where fecha_hora is not null group by extract(hour from fecha_hora at time zone 'America/Argentina/Buenos_Aires')) s), '[]'::jsonb),
    'por_dia', coalesce((select jsonb_agg(x order by x->>'fecha') from (
      select jsonb_build_object('fecha', fecha, 'total', sum(total * signo), 'cant', count(*) filter (where tipo <> 'NC')) x from c group by fecha) s), '[]'::jsonb),
    'por_turno', coalesce((select jsonb_agg(x order by x->>'turno') from (
      select jsonb_build_object('turno', turno, 'total', sum(total * signo), 'cant', count(*) filter (where tipo <> 'NC')) x
      from base where (p_usuarios is null or cardinality(p_usuarios) = 0 or cajera = any (p_usuarios)) group by turno) s), '[]'::jsonb),
    'cajeras', coalesce((select jsonb_agg(x order by (x->>'total')::numeric desc) from (
      select jsonb_build_object('usuario', cajera, 'total', sum(total * signo), 'cant', count(*) filter (where tipo <> 'NC')) x
      from base where (p_turno is null or turno = p_turno) group by cajera) s), '[]'::jsonb),
    'top_importe', coalesce((select jsonb_agg(x order by (x->>'importe')::numeric desc) from (
      select jsonb_build_object('cod', cod_articulo, 'desc', max(descripcion), 'unidad', max(unidad), 'cantidad', sum(cantidad * signo), 'importe', sum(importe * signo)) x
      from it group by cod_articulo order by sum(importe * signo) desc limit 10) s), '[]'::jsonb),
    'top_cantidad', coalesce((select jsonb_agg(x order by (x->>'cantidad')::numeric desc) from (
      select jsonb_build_object('cod', cod_articulo, 'desc', max(descripcion), 'unidad', max(unidad), 'cantidad', sum(cantidad * signo), 'importe', sum(importe * signo)) x
      from it group by cod_articulo order by sum(cantidad * signo) desc limit 10) s), '[]'::jsonb)
  ) into v;
  return v;
end $function$;

revoke all on function public.ventas_resumen(date, date, int, text, text[]) from public, anon;
grant execute on function public.ventas_resumen(date, date, int, text, text[]) to authenticated;

-- La tarjeta nueva «Mañana / tarde» (key 'turnos') entra a la lista de KPIs guardada, después del ticket promedio.
update public.ventas_config
   set config = jsonb_set(config, '{kpis}', (
     select coalesce(jsonb_agg(k order by o), '[]'::jsonb) from (
       select k, o from jsonb_array_elements(config->'kpis') with ordinality e(k, o)
       union all select '"turnos"'::jsonb, coalesce((select o from jsonb_array_elements(config->'kpis') with ordinality e(k, o) where k = '"ticket"'), 0) + 0.5
     ) s))
 where id = 1 and jsonb_typeof(config->'kpis') = 'array' and not (config->'kpis' ? 'turnos');

notify pgrst, 'reload schema';
