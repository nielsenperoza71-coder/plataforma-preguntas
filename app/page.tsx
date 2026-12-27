"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

export default function HomePage() {
  const [loading, setLoading] = useState(true);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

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

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setSubmitting(true);

    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    setSubmitting(false);

    if (signInError) {
      setError(signInError.message);
      return;
    }

    setMessage("Sesión iniciada correctamente.");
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
    <main className="min-h-screen bg-neutral-950 text-white flex items-center justify-center p-6">
      <div className="w-full max-w-md rounded-xl border border-neutral-800 bg-neutral-900 p-6 space-y-6">
        <header className="space-y-1 text-center">
          <p className="text-xs uppercase tracking-widest text-neutral-400">Aura</p>
          <h1 className="text-2xl font-bold">Inicio</h1>
        </header>

        {loading ? (
          <p className="text-center text-sm text-neutral-400">Cargando sesión...</p>
        ) : userEmail ? (
          <div className="space-y-4">
            <div className="rounded-lg border border-neutral-800 bg-neutral-950 p-4 text-sm">
              <p className="text-neutral-400">Sesión activa</p>
              <p className="font-medium break-all">{userEmail}</p>
            </div>

            <div className="flex flex-col gap-3">
              <button
                type="button"
                onClick={() => window.location.assign("/wallet")}
                className="w-full rounded bg-amber-500 hover:bg-amber-400 text-neutral-950 font-semibold py-2 text-sm transition-colors"
              >
                Ir a Cartera USDT (/wallet)
              </button>

              <button
                type="button"
                onClick={handleSignOut}
                disabled={submitting}
                className="w-full rounded bg-neutral-800 hover:bg-neutral-700 text-white py-2 text-sm transition-colors disabled:opacity-50"
              >
                {submitting ? "Cerrando sesión..." : "Cerrar sesión"}
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSignIn} className="space-y-4">
            <div className="space-y-1">
              <label className="text-xs text-neutral-400">Correo electrónico</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="tu@correo.com"
                className="w-full rounded border border-neutral-800 bg-neutral-950 px-3 py-2 text-sm outline-none focus:border-amber-500"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs text-neutral-400">Contraseña</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded border border-neutral-800 bg-neutral-950 px-3 py-2 text-sm outline-none focus:border-amber-500"
              />
            </div>

            {error && <p className="text-xs text-red-400">{error}</p>}
            {message && <p className="text-xs text-emerald-400">{message}</p>}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded bg-amber-500 hover:bg-amber-400 text-neutral-950 font-semibold py-2 text-sm transition-colors disabled:opacity-50"
            >
              {submitting ? "Ingresando..." : "Iniciar sesión"}
            </button>

            <button
              type="button"
              onClick={() => window.location.assign("/wallet")}
              className="w-full rounded bg-neutral-800 hover:bg-neutral-700 text-white py-2 text-sm transition-colors"
            >
              Ver Cartera (/wallet)
            </button>
          </form>
        )}
      </div>
    </main>
  );
}