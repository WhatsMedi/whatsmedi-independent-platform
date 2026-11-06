begin;
grant select on public.whatsmedi_health_observation_lineage,
  public.whatsmedi_health_observations,
  public.whatsmedi_health_explanations,
  public.whatsmedi_next_best_actions,
  public.whatsmedi_care_reports
  to service_role;
commit;
