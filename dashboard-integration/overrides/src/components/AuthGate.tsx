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
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [created, setCreated] = useState(false);

  function switchMode(next: "signin" | "signup") {
    setMode(next);
    setError("");
    setCreated(false);
    setPassword("");
    setConfirmPassword("");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (mode === "signup") {
        if (password.length < 8) {
          setError("Le mot de passe doit contenir au moins 8 caractères.");
          return;
        }
        if (password !== confirmPassword) {
          setError("Les deux mots de passe ne correspondent pas.");
          return;
        }
        const result = await authClient.signUp.email({ name: name.trim(), email: email.trim(), password });
        if (result.error) {
          setError(result.error.message || "Création du compte impossible.");
          return;
        }
        try { await authClient.signOut(); } catch { /* Le compte est créé même si la fermeture de session échoue. */ }
        setCreated(true);
        setMode("signin");
        setPassword("");
        setConfirmPassword("");
      } else {
        const result = await authClient.signIn.email({ email: email.trim(), password });
        if (result.error) setError(result.error.message || "Connexion impossible.");
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : mode === "signup" ? "Création du compte impossible." : "Connexion impossible.");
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
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#e6c37d]">{mode === "signin" ? "Accès sécurisé" : "Nouvel accès"}</p>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight">{mode === "signin" ? "Bon retour." : "Créer un compte."}</h1>
      <p className="mt-2 text-sm text-white/60">{mode === "signin" ? "Connectez-vous avec votre compte autorisé." : "Créez votre identité pour demander l'accès au centre de commandement."}</p>
      {created && <div role="status" className="mt-5 rounded-xl border border-emerald-300/20 bg-emerald-300/10 p-3 text-sm leading-5 text-emerald-100">
        Compte créé. Il reste à faire autoriser votre adresse par l'administrateur avant d'accéder aux données du tableau de bord. Vous pouvez maintenant vous connecter après validation.
      </div>}
      <form onSubmit={submit} className="mt-7 space-y-4">
        {mode === "signup" && <label className="block text-sm font-medium">Nom complet
          <input type="text" autoComplete="name" required value={name} onChange={e => setName(e.target.value)}
            className="mt-2 h-12 w-full rounded-xl border border-white/15 bg-black/20 px-4 text-white outline-none transition placeholder:text-white/30 focus:border-[#e6c37d]" placeholder="Votre nom" />
        </label>}
        <label className="block text-sm font-medium">Adresse e-mail
          <input type="email" autoComplete="username" required value={email} onChange={e => setEmail(e.target.value)}
            className="mt-2 h-12 w-full rounded-xl border border-white/15 bg-black/20 px-4 text-white outline-none transition placeholder:text-white/30 focus:border-[#e6c37d]" placeholder="vous@exemple.com" />
        </label>
        <label className="block text-sm font-medium">Mot de passe
          <input type="password" autoComplete={mode === "signin" ? "current-password" : "new-password"} minLength={8} required value={password} onChange={e => setPassword(e.target.value)}
            className="mt-2 h-12 w-full rounded-xl border border-white/15 bg-black/20 px-4 text-white outline-none transition placeholder:text-white/30 focus:border-[#e6c37d]" placeholder={mode === "signup" ? "8 caractères minimum" : "Votre mot de passe"} />
        </label>
        {mode === "signup" && <label className="block text-sm font-medium">Confirmer le mot de passe
          <input type="password" autoComplete="new-password" minLength={8} required value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)}
            className="mt-2 h-12 w-full rounded-xl border border-white/15 bg-black/20 px-4 text-white outline-none transition placeholder:text-white/30 focus:border-[#e6c37d]" placeholder="Répétez le mot de passe" />
        </label>}
        {error && <p role="alert" className="rounded-xl border border-red-400/20 bg-red-400/10 p-3 text-sm text-red-200">{error}</p>}
        <button type="submit" disabled={busy || !email.trim() || !password || (mode === "signup" && (!name.trim() || !confirmPassword))}
          className="h-12 w-full rounded-xl bg-[#e6c37d] font-semibold text-[#111b26] transition hover:bg-[#f0d49c] disabled:cursor-not-allowed disabled:opacity-50">
          {busy ? (mode === "signup" ? "Création…" : "Connexion…") : (mode === "signup" ? "Créer mon compte" : "Se connecter")}
        </button>
      </form>
      <p className="mt-6 text-center text-sm text-white/55">
        {mode === "signin" ? "Vous n'avez pas encore de compte ?" : "Vous avez déjà un compte ?"}{" "}
        <button type="button" onClick={() => switchMode(mode === "signin" ? "signup" : "signin")} className="font-semibold text-[#e6c37d] hover:text-[#f0d49c]">
          {mode === "signin" ? "Créer un compte" : "Se connecter"}
        </button>
      </p>
      {mode === "signin" && <p className="mt-4 text-center text-xs leading-5 text-white/40">L'inscription ne donne pas automatiquement accès aux données. Chaque compte doit être autorisé.</p>}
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
