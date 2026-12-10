-- PAN Form 93 encrypted identity storage.
-- The AES-256 key is stored in Supabase Vault, never in browser code or Git.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM vault.secrets WHERE name = 'slv_aadhaar_aes256gcm_v1') THEN
    PERFORM vault.create_secret(
      encode(gen_random_bytes(32), 'base64'),
      'slv_aadhaar_aes256gcm_v1',
      'SLV PAN Form 93 AES-256-GCM encryption key, version 1'
    );
  END IF;
END
$$;

CREATE TABLE IF NOT EXISTS public.pan_form93_secure_data (
  tracking_id text PRIMARY KEY,
  aadhaar_ciphertext text NOT NULL,
  aadhaar_iv text NOT NULL,
  aadhaar_last4 char(4) NOT NULL,
  representative_aadhaar_ciphertext text,
  representative_aadhaar_iv text,
  representative_aadhaar_last4 char(4),
  key_version smallint NOT NULL DEFAULT 1 CHECK (key_version = 1),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '7 days'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.pan_form93_secure_data
  ADD COLUMN IF NOT EXISTS expires_at timestamptz NOT NULL DEFAULT (now() + interval '7 days');

ALTER TABLE public.pan_form93_secure_data ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.pan_form93_secure_data FROM anon, authenticated;
GRANT ALL ON TABLE public.pan_form93_secure_data TO service_role;

CREATE OR REPLACE FUNCTION public.slv_get_aadhaar_encryption_key()
RETURNS text
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT decrypted_secret
  FROM vault.decrypted_secrets
  WHERE name = 'slv_aadhaar_aes256gcm_v1'
  LIMIT 1;
$function$;

REVOKE ALL ON FUNCTION public.slv_get_aadhaar_encryption_key() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.slv_get_aadhaar_encryption_key() TO service_role;

DO $$
DECLARE existing_job bigint;
BEGIN
  SELECT jobid INTO existing_job FROM cron.job WHERE jobname = 'slv-pan-form93-sensitive-expiry' LIMIT 1;
  IF existing_job IS NOT NULL THEN PERFORM cron.unschedule(existing_job); END IF;
  PERFORM cron.schedule(
    'slv-pan-form93-sensitive-expiry',
    '15 0 * * *',
    'DELETE FROM public.pan_form93_secure_data WHERE expires_at < now()'
  );
END
$$;
