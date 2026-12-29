-- 019: Allow Pinterest as a first-class Social Studio OAuth provider.
ALTER TABLE social_oauth_states DROP CONSTRAINT IF EXISTS social_oauth_states_provider_check;
ALTER TABLE social_oauth_states ADD CONSTRAINT social_oauth_states_provider_check
  CHECK (provider IN ('instagram','facebook','tiktok','youtube','linkedin','pinterest'));

ALTER TABLE social_accounts DROP CONSTRAINT IF EXISTS social_accounts_platform_check;
ALTER TABLE social_accounts ADD CONSTRAINT social_accounts_platform_check
  CHECK (platform IN ('instagram','facebook','tiktok','youtube','linkedin','pinterest'));
