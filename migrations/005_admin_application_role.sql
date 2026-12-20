-- Allow the technical admin role in the application role registry.
-- This migration also upgrades databases where migration 004 was already applied.
ALTER TABLE app_user_roles
  DROP CONSTRAINT IF EXISTS app_user_roles_role_check;

ALTER TABLE app_user_roles
  ADD CONSTRAINT app_user_roles_role_check
  CHECK (role IN ('president','admin','etat_major','premier_ministre','ministre','gouverneur','maire','chef_quartier','agent'));
