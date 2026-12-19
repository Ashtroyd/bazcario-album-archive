-- Daily email job (year-in-music recaps in the first week of January), run
-- from the database like the release check: pg_cron fires pg_net, which
-- POSTs to /api/cron/email with the same Vault secret. The route does nothing
-- until RESEND_API_KEY and MAIL_FROM are set in Vercel.
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.unschedule('send-email')
where exists (select 1 from cron.job where jobname = 'send-email');

select cron.schedule(
  'send-email',
  '7 9 * * *',
  $job$
  select net.http_post(
    url := 'https://bazcario-album-archive.vercel.app/api/cron/email',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (
        select decrypted_secret from vault.decrypted_secrets
        where name = 'release_check_cron_secret'
      )
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 120000
  );
  $job$
);
