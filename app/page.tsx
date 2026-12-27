"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

type AuthMode = "login" | "signup";

export default function HomePage() {
  const [mode, setMode] = useState<AuthMode>("login");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;

    const loadSession = async () => {
      const { data } = await supabase.auth.getSession();
      if (!mounted) return;
      setUserEmail(data.session?.user?.email ?? null);
      setLoading(false);
    };

    loadSession();

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!mounted) return;
      setUserEmail(session?.user?.email ?? null);
      setLoading(false);
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setSubmitting(true);

    const cleanEmail = email.trim();

    if (mode === "login") {
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password,
      });

      setSubmitting(false);

      if (signInError) {
        setError(signInError.message);
        return;
      }

      setMessage("Sesión iniciada correctamente.");
      return;
    }

    const { error: signUpError } = await supabase.auth.signUp({
      email: cleanEmail,
      password,
    });

    setSubmitting(false);

    if (signUpError) {
      setError(signUpError.message);
      return;
    }

    setMessage("Cuenta creada. Revisa tu correo para confirmar si es necesario.");
  };

  const handleSignOut = async () => {
    setError(null);
    setMessage(null);
    setSubmitting(true);
    await supabase.auth.signOut();
    setUserEmail(null);
    setSubmitting(false);
    window.location.replace("/");
  };

  return (
    <main className="min-h-screen bg-[#060d1f] text-white flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md overflow-hidden rounded-3xl border border-amber-500/25 bg-gradient-to-b from-[#0b1633] via-[#091229] to-[#060c1b] shadow-2xl">
        <header className="relative w-full">
          <div className="relative h-64 sm:h-72 w-full overflow-hidden bg-[#050b18]">
            <img
              src="/aura-logo.jpg"
              alt="Aura Daily Trivia"
              className="h-full w-full object-cover object-center"
            />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#091229] via-[#091229]/65 to-transparent" />
          </div>

          <div className="px-6 sm:px-8 pt-2 pb-5 text-center space-y-1.5">
            <h1 className="text-2xl sm:text-[26px] font-bold tracking-tight text-amber-100">
              Aura Daily Trivia
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Responde tus preguntas diarias y gestiona tu cartera USDT (Ethereum ERC-20).
            </p>
          </div>
        </header>

        <div className="px-6 sm:px-8 pb-7 sm:pb-8">
          {loading ? (
            <div className="rounded-xl border border-slate-800 bg-[#071024] py-8 text-center text-sm text-slate-400">
              Cargando sesión...
            </div>
          ) : userEmail ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-amber-500/25 bg-[#071024] p-4 space-y-1">
                <p className="text-xs uppercase tracking-wider text-amber-300/80">
                  Sesión activa
                </p>
                <p className="text-sm font-medium text-white break-all">{userEmail}</p>
              </div>

              <div className="flex flex-col gap-3">
                <button
                  type="button"
                  onClick={() => window.location.assign("/wallet")}
                  className="w-full rounded-xl bg-gradient-to-r from-amber-400 to-yellow-300 hover:from-amber-300 hover:to-yellow-200 text-slate-950 font-bold py-2.5 text-sm transition-all cursor-pointer"
                >
                  Entrar a Aura / Cartera USDT
                </button>

                <button
                  type="button"
                  onClick={handleSignOut}
                  disabled={submitting}
                  className="w-full rounded-xl border border-slate-700 bg-[#0b1736] hover:bg-[#12234f] text-slate-100 font-medium py-2.5 text-sm transition-colors disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? "Cerrando sesión..." : "Cerrar sesión"}
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="grid grid-cols-2 rounded-xl border border-slate-800 bg-[#060e21] p-1">
                <button
                  type="button"
                  onClick={() => {
                    setMode("login");
                    setError(null);
                    setMessage(null);
                  }}
                  className={`rounded-lg py-2 text-sm font-semibold transition-all cursor-pointer ${
                    mode === "login"
                      ? "bg-gradient-to-r from-amber-400 to-yellow-300 text-slate-950 shadow"
                      : "text-slate-300 hover:text-white"
                  }`}
                >
                  Iniciar sesión
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode("signup");
                    setError(null);
                    setMessage(null);
                  }}
                  className={`rounded-lg py-2 text-sm font-semibold transition-all cursor-pointer ${
                    mode === "signup"
                      ? "bg-gradient-to-r from-amber-400 to-yellow-300 text-slate-950 shadow"
                      : "text-slate-300 hover:text-white"
                  }`}
                >
                  Crear cuenta
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-slate-300">
                    Correo electrónico
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="correo@ejemplo.com"
                    className="w-full rounded-xl border border-slate-700/80 bg-[#060e21] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 outline-none focus:border-amber-400"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-slate-300">
                    Contraseña
                  </label>
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-xl border border-slate-700/80 bg-[#060e21] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 outline-none focus:border-amber-400"
                  />
                </div>

                {error && (
                  <p className="rounded-lg border border-red-500/40 bg-red-950/50 px-3 py-2 text-xs text-red-300">
                    {error}
                  </p>
                )}

                {message && (
                  <p className="rounded-lg border border-emerald-500/40 bg-emerald-950/50 px-3 py-2 text-xs text-emerald-300">
                    {message}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full rounded-xl bg-gradient-to-r from-amber-400 to-yellow-300 hover:from-amber-300 hover:to-yellow-200 text-slate-950 font-bold py-2.5 text-sm transition-all disabled:opacity-50 cursor-pointer"
                >
                  {submitting
                    ? mode === "login"
                      ? "Entrando..."
                      : "Creando cuenta..."
                    : mode === "login"
                      ? "Entrar a Aura"
                      : "Crear cuenta en Aura"}
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}