'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';

type ProfileRow = {
  id: string;
  username: string | null;
  referral_code: string | null;
  referred_by: string | null;
  usdt_balance: number | string | null;
  wallet_address: string | null;
  is_admin: boolean | null;
};

type DailyQuestion = {
  id: string | number;
  question: string;
  options: string[] | string;
  correct_index?: number;
};

function parseOptions(raw: string[] | string): string[] {
  if (Array.isArray(raw)) return raw;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

function getTodayKey(): string {
  if (typeof window === 'undefined') return '';
  return new Date().toISOString().slice(0, 10);
}

export default function AuraHomePage() {
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [usernameInput, setUsernameInput] = useState('');
  const [referralInput, setReferralInput] = useState('');

  const [sessionUserId, setSessionUserId] = useState<string | null>(null);
  const [profile, setProfile] = useState<ProfileRow | null>(null);
  const [questions, setQuestions] = useState<DailyQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [alreadySubmittedToday, setAlreadySubmittedToday] = useState(false);

  const [loadingAuth, setLoadingAuth] = useState(true);
  const [submittingAuth, setSubmittingAuth] = useState(false);
  const [submittingQuiz, setSubmittingQuiz] = useState(false);
  const [copiedRef, setCopiedRef] = useState(false);
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

const [todayKey, setTodayKey] = useState<string>('');

useEffect(() => {
  setTodayKey(new Date().toISOString().slice(0, 10));
}, []);
  const formattedBalance = useMemo(() => {
    const num = Number(profile?.usdt_balance ?? 0);
    return Number.isFinite(num) ? num.toFixed(2) : '0.00';
  }, [profile?.usdt_balance]);

  async function loadUserData(userId: string) {
    const { data: prof, error: profErr } = await supabase
      .from('profiles')
      .select('id, username, referral_code, referred_by, usdt_balance, wallet_address, is_admin')
      .eq('id', userId)
      .single();

    if (!profErr && prof) {
      setProfile(prof as ProfileRow);
    }

    const { data: subRows } = await supabase
      .from('daily_submissions')
      .select('id')
      .eq('user_id', userId)
      .eq('submitted_date', todayKey)
      .limit(1);

    const submitted = Array.isArray(subRows) && subRows.length > 0;
    setAlreadySubmittedToday(submitted);

    const { data: qs } = await supabase
      .from('daily_questions')
      .select('id, question, options')
      .limit(10);

    if (Array.isArray(qs)) {
      setQuestions(qs as DailyQuestion[]);
    }
  }

  useEffect(() => {
    let active = true;

    async function init() {
      const { data } = await supabase.auth.getSession();
      const uid = data.session?.user?.id ?? null;
      if (!active) return;

      setSessionUserId(uid);
      if (uid) {
        await loadUserData(uid);
      }
      setLoadingAuth(false);
    }

    init();

    const { data: listener } = supabase.auth.onAuthStateChange(async (_event, session) => {
      const uid = session?.user?.id ?? null;
      setSessionUserId(uid);
      if (uid) {
        await loadUserData(uid);
      } else {
        setProfile(null);
        setQuestions([]);
        setAnswers({});
        setAlreadySubmittedToday(false);
      }
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [todayKey]);

  async function handleAuthSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBanner(null);
    setSubmittingAuth(true);

    try {
      if (authMode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      } else {
        const { data, error } = await supabase.auth.signUp({ email, password });
        if (error) throw error;

        if (data.user) {
          const cleanUsername = usernameInput.trim() || email.split('@')[0];
          const generatedCode = cleanUsername.slice(0, 4).toUpperCase() + Math.floor(100 + Math.random() * 900);
          await supabase.from('profiles').upsert({
            id: data.user.id,
            username: cleanUsername,
            referral_code: generatedCode,
            referred_by: referralInput.trim() || null,
          });
        }
        setBanner({
          type: 'ok',
          text: 'Cuenta creada. Revisa tu correo si tienes confirmación activa o inicia sesión.',
        });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'No se pudo completar la autenticación.';
      setBanner({ type: 'err', text: msg });
    } finally {
      setSubmittingAuth(false);
    }
  }

  async function handleLogout() {
    setBanner(null);
    await supabase.auth.signOut();
  }

  async function handleCopyReferral() {
    const code = profile?.referral_code ?? '';
    if (!code) return;
    await navigator.clipboard.writeText(code);
    setCopiedRef(true);
    setTimeout(() => setCopiedRef(false), 1800);
  }

  async function handleSubmitQuiz(e: React.FormEvent) {
    e.preventDefault();
    if (!sessionUserId || alreadySubmittedToday) return;

    setBanner(null);
    setSubmittingQuiz(true);

    try {
      const payload = questions.map((q) => ({
        question_id: q.id,
        selected_index: answers[String(q.id)] ?? -1,
      }));

      const { error } = await supabase.rpc('submit_daily_quiz', {
        p_answers: payload,
      });

      if (error) throw error;

      setAlreadySubmittedToday(true);
      await loadUserData(sessionUserId);
      setBanner({
        type: 'ok',
        text: '¡Tanda diaria enviada! Tu saldo USDT se actualizó.',
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'No se pudo enviar la tanda diaria.';
      setBanner({ type: 'err', text: msg });
    } finally {
      setSubmittingQuiz(false);
    }
  }

  if (loadingAuth) {
    return (
      <main className="min-h-screen flex items-center justify-center px-4">
        <div className="aura-card rounded-2xl px-8 py-6 text-center">
          <img
            src="/aura-logo.jpg"
            alt="Aura Daily Trivia"
            className="w-16 h-16 rounded-xl object-cover mx-auto mb-3 border border-amber-400/40"
          />
          <p className="text-sm text-slate-300 tracking-wide">Cargando Aura…</p>
        </div>
      </main>
    );
  }

  if (!sessionUserId) {
    return (
      <main className="min-h-screen flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-md aura-card rounded-3xl overflow-hidden">
          <div className="relative h-52 w-full bg-[#040914] border-b border-amber-400/20">
            <img
              src="/aura-logo.jpg"
              alt="Aura Daily Trivia"
              className="w-full h-full object-cover object-center"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#050b18] via-transparent to-transparent" />
          </div>

          <div className="p-6 sm:p-7 space-y-5">
            <div className="text-center space-y-1">
              <h1 className="text-2xl font-bold aura-gold-text tracking-tight">Aura Daily Trivia</h1>
              <p className="text-xs text-slate-400">
                Responde tus preguntas diarias y gestiona tu cartera USDT (Ethereum ERC-20).
              </p>
            </div>

            <div className="grid grid-cols-2 rounded-xl bg-slate-950/70 p-1 border border-amber-400/15">
              <button
                type="button"
                onClick={() => setAuthMode('login')}
                className={`py-2 text-xs font-semibold rounded-lg transition ${
                  authMode === 'login' ? 'aura-btn-gold' : 'text-slate-300 hover:text-white'
                }`}
              >
                Iniciar sesión
              </button>
              <button
                type="button"
                onClick={() => setAuthMode('register')}
                className={`py-2 text-xs font-semibold rounded-lg transition ${
                  authMode === 'register' ? 'aura-btn-gold' : 'text-slate-300 hover:text-white'
                }`}
              >
                Crear cuenta
              </button>
            </div>

            {banner && (
              <div
                className={`rounded-xl px-4 py-3 text-xs border ${
                  banner.type === 'ok'
                    ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-200'
                    : 'bg-rose-950/60 border-rose-500/40 text-rose-200'
                }`}
              >
                {banner.text}
              </div>
            )}

            <form onSubmit={handleAuthSubmit} className="space-y-3.5">
              {authMode === 'register' && (
                <>
                  <div>
                    <label className="block text-xs text-slate-300 mb-1">Usuario</label>
                    <input
                      type="text"
                      required
                      value={usernameInput}
                      onChange={(e) => setUsernameInput(e.target.value)}
                      placeholder="tu_usuario"
                      className="w-full rounded-xl bg-slate-950/80 border border-amber-400/20 px-3.5 py-2.5 text-sm text-white outline-none focus:border-amber-400"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-300 mb-1">Código de referido (opcional)</label>
                    <input
                      type="text"
                      value={referralInput}
                      onChange={(e) => setReferralInput(e.target.value)}
                      placeholder="Ej. 123"
                      className="w-full rounded-xl bg-slate-950/80 border border-amber-400/20 px-3.5 py-2.5 text-sm text-white outline-none focus:border-amber-400"
                    />
                  </div>
                </>
              )}

              <div>
                <label className="block text-xs text-slate-300 mb-1">Correo electrónico</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="correo@ejemplo.com"
                  className="w-full rounded-xl bg-slate-950/80 border border-amber-400/20 px-3.5 py-2.5 text-sm text-white outline-none focus:border-amber-400"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-300 mb-1">Contraseña</label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl bg-slate-950/80 border border-amber-400/20 px-3.5 py-2.5 text-sm text-white outline-none focus:border-amber-400"
                />
              </div>

              <button
                type="submit"
                disabled={submittingAuth}
                className="w-full rounded-xl py-2.5 text-sm aura-btn-gold disabled:opacity-60"
              >
                {submittingAuth
                  ? 'Procesando…'
                  : authMode === 'login'
                    ? 'Entrar a Aura'
                    : 'Registrarme'}
              </button>
            </form>
          </div>
        </div>
      </main>
    );
  }

  const displayName = profile?.username || email || 'Usuario';

  return (
    <main className="min-h-screen px-4 py-6 sm:px-6 lg:px-8">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Cabecera */}
        <header className="aura-card rounded-2xl px-5 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <img
              src="/aura-logo.jpg"
              alt="Aura"
              className="w-12 h-12 rounded-xl object-cover border border-amber-400/40 shrink-0"
            />
            <div>
              <p className="text-[11px] uppercase tracking-[0.2em] text-amber-300/80">Aura</p>
              <h1 className="text-lg sm:text-xl font-bold text-white">Hola, {displayName}</h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href="/wallet"
              className="px-4 py-2 rounded-xl text-xs sm:text-sm aura-btn-gold"
            >
              Cartera USDT
            </Link>
            {profile?.is_admin && (
              <Link
                href="/admin"
                className="px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold border border-amber-400/40 text-amber-200 hover:bg-amber-400/10 transition"
              >
                Panel Admin
              </Link>
            )}
            <button
              type="button"
              onClick={handleLogout}
              className="px-3.5 py-2 rounded-xl text-xs sm:text-sm bg-slate-900/90 border border-slate-700 text-slate-200 hover:bg-slate-800 transition"
            >
              Cerrar sesión
            </button>
          </div>
        </header>

        {/* Tarjetas resumen */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="aura-card rounded-2xl p-5 flex items-center justify-between">
            <div>
              <p className="text-xs uppercase tracking-wider text-slate-400">Saldo disponible (USDT)</p>
              <p className="text-3xl font-extrabold aura-gold-text mt-1">{formattedBalance} USDT</p>
              <p className="text-[11px] text-slate-400 mt-1">Red activa: Ethereum ERC-20</p>
            </div>
            <Link
              href="/wallet"
              className="text-xs font-semibold text-amber-300 hover:underline"
            >
              Gestionar →
            </Link>
          </div>

          <div className="aura-card rounded-2xl p-5 flex items-center justify-between gap-4">
            <div>
              <p className="text-xs uppercase tracking-wider text-slate-400">Tu código de referido</p>
              <p className="text-2xl font-bold text-white tracking-widest mt-1">
                {profile?.referral_code || '—'}
              </p>
              <p className="text-[11px] text-slate-400 mt-1">Compártelo para invitar nuevos usuarios</p>
            </div>
            <button
              type="button"
              onClick={handleCopyReferral}
              className="px-4 py-2 rounded-xl text-xs font-semibold border border-amber-400/40 text-amber-200 hover:bg-amber-400/10 transition shrink-0"
            >
              {copiedRef ? 'Copiado' : 'Copiar'}
            </button>
          </div>
        </section>

        {banner && (
          <div
            className={`rounded-2xl px-5 py-3.5 text-sm border ${
              banner.type === 'ok'
                ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-200'
                : 'bg-rose-950/60 border-rose-500/40 text-rose-200'
            }`}
          >
            {banner.text}
          </div>
        )}

        {/* Preguntas diarias */}
        <section className="aura-card rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-400/15 pb-4">
            <div>
              <h2 className="text-lg font-bold text-white">
                Preguntas diarias ({questions.length || 10})
              </h2>
              <p className="text-xs text-slate-400">
                Completa tu tanda del día para acreditar tu recompensa en USDT.
              </p>
            </div>
            <span className="text-xs px-3 py-1 rounded-full bg-amber-400/10 border border-amber-400/30 text-amber-200">
              {alreadySubmittedToday ? 'Completada hoy' : 'Disponible'}
            </span>
          </div>

          {alreadySubmittedToday ? (
            <div className="rounded-2xl bg-emerald-950/40 border border-emerald-500/30 p-5 text-emerald-200 text-sm">
              Ya completaste las 10 preguntas de hoy. Vuelve mañana.
            </div>
          ) : questions.length === 0 ? (
            <p className="text-sm text-slate-400">No hay preguntas disponibles en este momento.</p>
          ) : (
            <form onSubmit={handleSubmitQuiz} className="space-y-5">
              {questions.map((q, idx) => {
                const opts = parseOptions(q.options);
                const key = String(q.id);
                const selected = answers[key];

                return (
                  <div
                    key={key}
                    className="rounded-2xl bg-slate-950/65 border border-slate-800 p-4 space-y-3"
                  >
                    <p className="text-sm font-semibold text-white">
                      {idx + 1}. {q.question}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {opts.map((opt, optIdx) => {
                        const active = selected === optIdx;
                        return (
                          <button
                            key={optIdx}
                            type="button"
                            onClick={() => setAnswers((prev) => ({ ...prev, [key]: optIdx }))}
                            className={`text-left px-3.5 py-2.5 rounded-xl text-xs sm:text-sm border transition ${
                              active
                                ? 'bg-amber-400/20 border-amber-400 text-amber-100 font-semibold'
                                : 'bg-slate-900/70 border-slate-800 text-slate-300 hover:border-amber-400/40'
                            }`}
                          >
                            {opt}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}

              <button
                type="submit"
                disabled={submittingQuiz || Object.keys(answers).length < questions.length}
                className="w-full sm:w-auto px-6 py-3 rounded-xl text-sm aura-btn-gold disabled:opacity-50"
              >
                {submittingQuiz ? 'Enviando tanda…' : 'Enviar tanda diaria'}
              </button>
            </form>
          )}
        </section>
      </div>
    </main>
  );
}