import { useState, type FormEvent, type ReactNode } from "react";
import { authClient, neonAuthConfigured } from "../auth";

function ConfigurationError({ children }: { children: ReactNode }) {
  return <main className="grid min-h-dvh place-items-center bg-[#101923] p-5 text-white">
    <section className="w-full max-w-lg rounded-3xl border border-white/10 bg-white/5 p-8 shadow-2xl">
      <div className="mb-5 grid size-12 place-items-center rounded-2xl bg-[#e6c37d] font-bold text-[#111b26]">CP</div>
      <h1 className="text-xl font-semibold">Configuration du tableau de bord incomplète</h1>
      <p className="mt-3 text-sm leading-6 text-white/65">{children}</p>
    </section>
  </main>;
}

function SignIn() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const result = await authClient.signIn.email({ email: email.trim(), password });
      if (result.error) setError(result.error.message || "Connexion impossible.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Connexion impossible.");
    } finally {
      setBusy(false);
    }
  }

  return <main className="grid min-h-dvh place-items-center bg-[#101923] px-4 py-10 text-white">
    <section className="w-full max-w-md rounded-3xl border border-white/10 bg-white/[0.06] p-7 shadow-2xl sm:p-9">
      <div className="mb-8 flex items-center gap-3">
        <span className="grid size-12 place-items-center rounded-2xl bg-[#e6c37d] font-bold text-[#111b26]">CP</span>
        <span><b className="block">Chapeau de Paille</b><span className="text-xs text-white/55">Centre de commandement</span></span>
      </div>
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#e6c37d]">Accès sécurisé</p>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight">Bon retour.</h1>
      <p className="mt-2 text-sm text-white/60">Connectez-vous avec votre compte autorisé.</p>
      <form onSubmit={submit} className="mt-7 space-y-4">
        <label className="block text-sm font-medium">Adresse e-mail
          <input type="email" autoComplete="username" required value={email} onChange={e => setEmail(e.target.value)}
            className="mt-2 h-12 w-full rounded-xl border border-white/15 bg-black/20 px-4 text-white outline-none transition placeholder:text-white/30 focus:border-[#e6c37d]" placeholder="vous@exemple.com" />
        </label>
        <label className="block text-sm font-medium">Mot de passe
          <input type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)}
            className="mt-2 h-12 w-full rounded-xl border border-white/15 bg-black/20 px-4 text-white outline-none transition placeholder:text-white/30 focus:border-[#e6c37d]" placeholder="Votre mot de passe" />
        </label>
        {error && <p role="alert" className="rounded-xl border border-red-400/20 bg-red-400/10 p-3 text-sm text-red-200">{error}</p>}
        <button type="submit" disabled={busy || !email.trim() || !password}
          className="h-12 w-full rounded-xl bg-[#e6c37d] font-semibold text-[#111b26] transition hover:bg-[#f0d49c] disabled:cursor-not-allowed disabled:opacity-50">
          {busy ? "Connexion…" : "Se connecter"}
        </button>
      </form>
      <p className="mt-6 text-center text-xs leading-5 text-white/40">Demandez un accès à l’administrateur si votre compte n’existe pas encore.</p>
    </section>
  </main>;
}

function SessionGate({ children }: { children: ReactNode }) {
  const { data, isPending, error } = authClient.useSession();
  if (isPending) return <main className="grid min-h-dvh place-items-center bg-[#101923] text-sm text-white/60">Vérification de la session sécurisée…</main>;
  if (error && !data) return <SignIn />;
  if (!data?.session || !data.user) return <SignIn />;
  return <>{children}</>;
}

export function AuthGate({ children }: { children: ReactNode }) {
  if (!neonAuthConfigured) {
    return <ConfigurationError>La variable publique CDP_NEON_AUTH_URL doit être définie au moment du build. Aucune donnée de démonstration ne sera affichée en production.</ConfigurationError>;
  }
  return <SessionGate>{children}</SessionGate>;
}
