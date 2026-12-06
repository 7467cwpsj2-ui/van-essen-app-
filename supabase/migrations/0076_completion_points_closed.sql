-- Opleverpunten "sluiten voor toevoegen": een lichtere, los-van-elkaar-
-- staande schakelaar t.o.v. het ondertekende opleverdossier
-- (delivery_signed_at, die het hele project vergrendelt). Tijdens de
-- oplevering zelf voegen eigenaar en klant samen punten toe; zodra dat
-- rondje klaar is wil de eigenaar kunnen voorkomen dat de klant (of in
-- theorie onderaannemers) daarna nog punten toevoegt, zonder dat
-- bestaand afvinken/goedkeuren geblokkeerd raakt en zonder dat hij zelf
-- nog iets zou moeten kunnen toevoegen.
alter table projects
  add column completion_points_closed_at timestamptz,
  add column completion_points_closed_by text;

create or replace function close_completion_points(p_project_id uuid)
returns void
language plpgsql security definer
set search_path = public
as $$
begin
  if not is_owner() then raise exception 'Alleen de eigenaar kan opleverpunten sluiten voor toevoegen.'; end if;
  update projects
  set completion_points_closed_at = now(), completion_points_closed_by = coalesce(current_profile_name(), 'Onbekend')
  where id = p_project_id;
end;
$$;

create or replace function reopen_completion_points(p_project_id uuid)
returns void
language plpgsql security definer
set search_path = public
as $$
begin
  if not is_owner() then raise exception 'Alleen de eigenaar kan opleverpunten heropenen.'; end if;
  update projects
  set completion_points_closed_at = null, completion_points_closed_by = null
  where id = p_project_id;
end;
$$;
