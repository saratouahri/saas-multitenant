
"use client";

import { useState, type FormEvent } from "react";
import {
  ArrowUpRight,
  Building2,
  Lock,
  Mail,
  Sparkles
} from "lucide-react";

type AuthViewProps = {
  onAuthenticate: (
    mode: "login" | "register",
    data: {
      email: string;
      password: string;
      orgName: string;
    }
  ) => Promise<void>;
};

export default function AuthView({
  onAuthenticate
}: AuthViewProps) {

  const [mode, setMode] = useState<"login" | "register">("login");

  const [auth, setAuth] = useState({
    email: "",
    password: "",
    orgName: ""
  });

  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
  e.preventDefault();

    setError("");
    setLoading(true);

    try {
      await onAuthenticate(mode, auth);
    } catch (err: any) {
      setError(err.message || "Une erreur est survenue.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="auth-bg soft-grid flex min-h-screen items-center justify-center p-5">

      <div className="grid w-full max-w-5xl overflow-hidden rounded-[28px] bg-white shadow-2xl md:grid-cols-2">

        {/* ================================== */}
        {/* SECTION GAUCHE : PRESENTATION */}
        {/* ================================== */}

        <section className="hidden flex-col justify-between bg-[#211d42] p-10 text-white md:flex">

          <div className="flex items-center gap-3">

            <div className="grid h-11 w-11 place-items-center rounded-2xl bg-white/15">
              <Sparkles size={23} />
            </div>

            <span className="text-xl font-bold tracking-tight">
              workspace<span className="text-violet-300">.</span>
            </span>

          </div>

          <div>

            <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs text-violet-100">
              <Sparkles size={14} />
              Votre espace, mieux organisé
            </div>

            <h1 className="max-w-md text-4xl font-bold leading-tight">
              Le travail d’équipe, en toute simplicité.
            </h1>

            <p className="mt-5 max-w-sm leading-7 text-violet-100/65">
              Centralisez vos projets, rassemblez votre équipe
              et gardez une vue claire sur votre organisation.
            </p>

          </div>

          <p className="text-xs text-white/40">
            © 2026 Workspace. Tous droits réservés.
          </p>

        </section>


        {/* ================================== */}
        {/* SECTION DROITE : FORMULAIRE */}
        {/* ================================== */}

        <section className="p-7 sm:p-11">

          {/* Logo mobile */}

          <div className="mb-9 flex items-center gap-3 md:hidden">

            <div className="grid h-10 w-10 place-items-center rounded-xl bg-violet-600 text-white">
              <Sparkles size={21} />
            </div>

            <span className="text-xl font-bold">
              workspace.
            </span>

          </div>


          {/* Titre */}

          <p className="text-sm font-semibold text-violet-600">
            {mode === "login" ? "BON RETOUR" : "COMMENCEZ ICI"}
          </p>

          <h2 className="mt-2 text-3xl font-bold tracking-tight text-[#24233b]">
            {mode === "login"
              ? "Connectez-vous"
              : "Créer un compte"}
          </h2>

          <p className="mt-2 text-sm leading-6 text-slate-500">
            {mode === "login"
              ? "Accédez à votre espace de travail."
              : "Configurez votre organisation en quelques instants."}
          </p>


          {/* ================================== */}
          {/* FORMULAIRE */}
          {/* ================================== */}

          <form
            className="mt-8 space-y-5"
            onSubmit={handleSubmit}
          >

            {/* Nom organisation */}

            {mode === "register" && (

              <div>

                <label className="mb-2 block text-sm font-medium text-slate-700">
                  Nom de l’organisation
                </label>

                <div className="relative">

                  <Building2
                    className="field-icon-right"
                    size={18}
                  />

                  <input
                    required
                    minLength={2}
                    className="input-base pl-11"
                    placeholder="Ex. Studio Nova"
                    value={auth.orgName}
                    onChange={e =>
                      setAuth({
                        ...auth,
                        orgName: e.target.value
                      })
                    }
                  />

                </div>

              </div>

            )}


            {/* Email */}

            <div>

              <label className="mb-2 block text-sm font-medium text-slate-700">
                Adresse email
              </label>

              <div className="relative">

               

                <input
                  required
                  type="email"
                  className="input-base pl-11"
                  placeholder="nom@entreprise.com"
                  value={auth.email}
                  onChange={e =>
                    setAuth({
                      ...auth,
                      email: e.target.value
                    })
                  }
                />
                 <Mail
                  className="field-icon-right"      size={18}
                />
              </div>

            </div>


            {/* Mot de passe */}

            <div>

              <label className="mb-2 block text-sm font-medium text-slate-700">
                Mot de passe
              </label>

              <div className="relative">

                <Lock
                  className="field-icon-right"   size={18}
                />

                <input
                  required
                  minLength={8}
                  type="password"
                  className="input-base pl-11"
                  placeholder="8 caractères minimum"
                  value={auth.password}
                  onChange={e =>
                    setAuth({
                      ...auth,
                      password: e.target.value
                    })
                  }
                />

              </div>

            </div>


            {/* Erreur */}

            {error && (

              <p
                role="alert"
                className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700"
              >
                {error}
              </p>

            )}


            {/* Bouton */}

            <button
              type="submit"
              disabled={loading}
              className="btn-primary w-full py-3.5 disabled:opacity-60"
            >

              {loading
                ? "Veuillez patienter..."
                : mode === "login"
                  ? "Se connecter"
                  : "Créer mon organisation"}

              <ArrowUpRight size={17} />

            </button>

          </form>


          {/* ================================== */}
          {/* CHANGEMENT DE MODE */}
          {/* ================================== */}

          <div className="mt-7 text-center text-sm text-slate-500">

            {mode === "login"
              ? "Vous n’avez pas encore de compte ?"
              : "Vous avez déjà un compte ?"}

            <button
              onClick={() => {
                setMode(
                  mode === "login" ? "register" : "login"
                );
                setError("");
              }}
              className="ml-1 font-semibold text-violet-700 hover:text-violet-900"
            >

              {mode === "login"
                ? "Créer un compte"
                : "Se connecter"}

            </button>

          </div>


          <p className="mt-9 text-center text-xs text-slate-400">
            En continuant, vous acceptez les conditions d’utilisation.
          </p>

        </section>

      </div>

    </main>
  );
}
