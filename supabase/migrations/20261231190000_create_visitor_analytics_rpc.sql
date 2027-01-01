-- Aggregate visitor analytics inside PostgreSQL.
-- The function returns summary data only, never raw visitor identifiers.

create or replace function public.get_visitor_analytics()
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with bounds as (
    select
      now() - interval '30 days' as since_time,
      now() - interval '5 minutes' as online_since,
      date_trunc(
        'day',
        now() at time zone 'Africa/Dar_es_Salaam'
      ) at time zone 'Africa/Dar_es_Salaam' as today_start
  )
  select jsonb_build_object(
    'periodDays', 30,

    'totalVisitors', (
      select count(distinct e.visitor_hash)
      from public.visitor_analytics_events e, bounds b
      where e.created_at >= b.since_time
    ),

    'todayVisitors', (
      select count(distinct e.visitor_hash)
      from public.visitor_analytics_events e, bounds b
      where e.created_at >= b.today_start
    ),

    'pageViews', (
      select count(*)
      from public.visitor_analytics_events e, bounds b
      where e.created_at >= b.since_time
    ),

    'onlineNow', (
      select count(distinct e.visitor_hash)
      from public.visitor_analytics_events e, bounds b
      where e.created_at >= b.online_since
    ),

    'topPages', coalesce((
      select jsonb_agg(
        jsonb_build_object('path', q.page_path, 'views', q.views)
        order by q.views desc, q.page_path
      )
      from (
        select e.page_path, count(*) as views
        from public.visitor_analytics_events e, bounds b
        where e.created_at >= b.since_time
        group by e.page_path
        order by views desc, e.page_path
        limit 8
      ) q
    ), '[]'::jsonb),

    'sources', coalesce((
      select jsonb_agg(
        jsonb_build_object('source', q.traffic_source, 'visits', q.visits)
        order by q.visits desc, q.traffic_source
      )
      from (
        select e.traffic_source, count(*) as visits
        from public.visitor_analytics_events e, bounds b
        where e.created_at >= b.since_time
        group by e.traffic_source
        order by visits desc, e.traffic_source
        limit 8
      ) q
    ), '[]'::jsonb),

    'devices', coalesce((
      select jsonb_agg(
        jsonb_build_object('device', q.device_type, 'visits', q.visits)
        order by q.visits desc, q.device_type
      )
      from (
        select e.device_type, count(*) as visits
        from public.visitor_analytics_events e, bounds b
        where e.created_at >= b.since_time
        group by e.device_type
        order by visits desc, e.device_type
      ) q
    ), '[]'::jsonb),

    'daily', coalesce((
      select jsonb_agg(
        jsonb_build_object('date', q.visit_date, 'visitors', q.visitors)
        order by q.visit_date
      )
      from (
        select
          to_char(
            (e.created_at at time zone 'Africa/Dar_es_Salaam')::date,
            'YYYY-MM-DD'
          ) as visit_date,
          count(distinct e.visitor_hash) as visitors
        from public.visitor_analytics_events e, bounds b
        where e.created_at >= b.since_time
        group by (e.created_at at time zone 'Africa/Dar_es_Salaam')::date
      ) q
    ), '[]'::jsonb)
  );
$$;

revoke all on function public.get_visitor_analytics()
from public, anon, authenticated;

grant execute on function public.get_visitor_analytics()
to service_role;
