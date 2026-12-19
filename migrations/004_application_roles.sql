-- Application roles are separate from Neon Auth's generic authentication role.
-- Only the President may assign application roles through the protected API.
CREATE TABLE IF NOT EXISTS app_user_roles (
  auth_user_id text PRIMARY KEY,
  email text NOT NULL UNIQUE,
  role text NOT NULL CHECK (role IN ('president','etat_major','premier_ministre','ministre','gouverneur','maire','chef_quartier','agent')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended')),
  assigned_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO app_user_roles (auth_user_id, email, role, status)
VALUES ('92f6b5d8-ad8b-4f31-8da3-62e4ca70fac9', 'asbathismael@gmail.com', 'president', 'active')
ON CONFLICT (auth_user_id) DO UPDATE
SET email=EXCLUDED.email, role='president', status='active', updated_at=now();
