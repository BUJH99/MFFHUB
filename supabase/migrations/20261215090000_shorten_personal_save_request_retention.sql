-- Personal save request IDs only make retried saves idempotent. The client now treats a late
-- replay whose value already landed as saved, so two days of request history is enough.
-- Same job name: pg_cron replaces the 30-day schedule in place.
select cron.schedule('mff-prune-personal-save-requests', '15 * * * *', $job$
  delete from public.user_settings_requests
  where (user_id, request_id) in (
    select user_id, request_id from public.user_settings_requests
    where created_at < now() - interval '2 days'
    order by created_at limit 10000
  );
  delete from account_private.signup_invites where expires_at < now() - interval '30 days';
$job$);
