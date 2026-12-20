-- Application roles are separate from Neon Auth's generic authentication role.
-- Role assignments are created only by a trusted administrative operation.
-- Do not seed a hard-coded President identity here: identity lifecycle is managed by Neon Auth.
CREATE TABLE IF NOT EXISTS app_user_roles (
  auth_user_id text PRIMARY KEY,
  email text NOT NULL UNIQUE,
  role text NOT NULL CHECK (role IN ('president','admin','etat_major','premier_ministre','ministre','gouverneur','maire','chef_quartier','agent')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended')),
  assigned_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
