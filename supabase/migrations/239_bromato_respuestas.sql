-- Respuestas del bromatólogo al informe «Actualización del sistema de trazabilidad» (página pública bromatologia.html).
-- Temporal: se borra (tabla, función y página) cuando se analice la respuesta.
-- La tabla no es accesible desde la API: sólo se escribe con la función, que limita tamaño y cantidad.
create table if not exists public.bromato_respuestas (
  id bigint generated always as identity primary key,
  creado timestamptz not null default now(),
  datos jsonb not null
);
alter table public.bromato_respuestas enable row level security;
revoke all on public.bromato_respuestas from anon, authenticated;

create or replace function public.bromato_responder(p jsonb)
returns boolean
language plpgsql
volatile
security definer
set search_path = public
as $function$
begin
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'respuesta_invalida'; end if;
  if length(p::text) > 30000 then raise exception 'respuesta_muy_larga'; end if;
  if (select count(*) from public.bromato_respuestas) >= 20 then raise exception 'limite_alcanzado'; end if;
  insert into public.bromato_respuestas (datos) values (p);
  return true;
end;
$function$;
revoke all on function public.bromato_responder(jsonb) from public;
grant execute on function public.bromato_responder(jsonb) to anon, authenticated;
