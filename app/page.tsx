"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

type AuthMode = "login" | "signup";

type TriviaQuestion = {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  rewardUsdt: number;
};

const DAILY_LIMIT = 10;

const letterToIndex = (value: unknown): number => {
  const normalized = String(value ?? "A").trim().toUpperCase();
  if (normalized === "B" || normalized === "1") return 1;
  if (normalized === "C" || normalized === "2") return 2;
  return 0;
};

export default function HomePage() {
  const [mode, setMode] = useState<AuthMode>("login");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [userId, setUserId] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const [questions, setQuestions] = useState<TriviaQuestion[]>([]);
  const [loadingTrivia, setLoadingTrivia] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [answeredIds, setAnsweredIds] = useState<string[]>([]);
  const [correctCount, setCorrectCount] = useState(0);
  const [earnedUsdt, setEarnedUsdt] = useState(0);
  const [savingAnswer, setSavingAnswer] = useState(false);

  const loadTrivia = async (uid: string, userMail: string | null) => {
    setLoadingTrivia(true);
    setError(null);
    try {
      const { data: profile } = await supabase
        .from("profiles")
        .select("is_admin")
        .eq("id", uid)
        .maybeSingle();

setIsAdmin(
        Boolean(profile?.is_admin) ||
          userMail === "nielsenperoza71@gmail.com"
      );

      const today = new Date().toISOString().slice(0, 10);
      let { data: qData, error: qError } = await supabase
        .from("daily_questions")
        .select(
          "id, question_date, question_text, option_a, option_b, option_c, correct_option, reward_usdt"
        )
        .eq("question_date", today)
        .limit(DAILY_LIMIT);

      if (!qError && (!qData || qData.length === 0)) {
        const fallback = await supabase
          .from("daily_questions")
          .select(
            "id, question_date, question_text, option_a, option_b, option_c, correct_option, reward_usdt"
          )
          .order("question_date", { ascending: false })
          .limit(DAILY_LIMIT);
        qData = fallback.data;
        qError = fallback.error;
      }

      if (qError) {
        setError("No se pudieron cargar las preguntas: " + qError.message);
        setQuestions([]);
        return;
      }

      const normalized: TriviaQuestion[] = (qData ?? []).map((item: any) => ({
        id: String(item.id),
        question: String(item.question_text ?? ""),
        options: [item.option_a, item.option_b, item.option_c]
          .filter((v) => v !== null && v !== undefined && String(v).trim() !== "")
          .map(String),
        correctIndex: letterToIndex(item.correct_option),
        rewardUsdt: Number(item.reward_usdt ?? 0.5) || 0.5,
      }));
      setQuestions(normalized);

      const { data: answersData } = await supabase
        .from("user_answers")
        .select("*")
        .eq("user_id", uid);

      const todayAnswers = (answersData ?? []).filter((r: any) => {
        const d = String(r.answer_date ?? r.created_at ?? "").slice(0, 10);
        return !d || d === today;
      });

      if (todayAnswers.length > 0) {
        const ids = todayAnswers.map((r: any) => String(r.question_id));
        const correct = todayAnswers.filter((r: any) => Boolean(r.is_correct)).length;
        const totalReward = todayAnswers.reduce(
          (acc: number, r: any) => acc + Number(r.reward_earned ?? r.reward_usdt ?? 0),
          0
        );
        setAnsweredIds(ids);
        setCorrectCount(correct);
        setEarnedUsdt(Number(totalReward.toFixed(4)));
        const nextIdx = normalized.findIndex((q) => !ids.includes(q.id));
        setCurrentIndex(nextIdx === -1 ? normalized.length : nextIdx);
      } else {
        setAnsweredIds([]);
        setCorrectCount(0);
        setEarnedUsdt(0);
        setCurrentIndex(0);
      }
    } finally {
      setLoadingTrivia(false);
    }
  };

  useEffect(() => {
    let mounted = true;
    const init = async () => {
      const { data } = await supabase.auth.getSession();
      if (!mounted) return;
      const uid = data.session?.user?.id ?? null;
      const mail = data.session?.user?.email ?? null;
      setUserId(uid);
      setUserEmail(mail);
      setLoading(false);
      if (uid) await loadTrivia(uid, mail);
    };
    init();
    const { data: listener } = supabase.auth.onAuthStateChange(async (_e, session) => {
      if (!mounted) return;
      const uid = session?.user?.id ?? null;
      const mail = session?.user?.email ?? null;
      setUserId(uid);
      setUserEmail(mail);
      setLoading(false);
      if (uid) await loadTrivia(uid, mail);
      else {
        setQuestions([]);
        setAnsweredIds([]);
        setCorrectCount(0);
        setEarnedUsdt(0);
        setCurrentIndex(0);
        setIsAdmin(false);
      }
    });
    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  const handleSubmitAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setSubmitting(true);
    const cleanEmail = email.trim();
    const res =
      mode === "login"
        ? await supabase.auth.signInWithPassword({ email: cleanEmail, password })
        : await supabase.auth.signUp({ email: cleanEmail, password });
    setSubmitting(false);
    if (res.error) {
      setError(res.error.message);
      return;
    }
    setMessage(
      mode === "login"
        ? "Sesión iniciada correctamente."
        : "Cuenta creada. Revisa tu correo para confirmar si es necesario."
    );
  };

const handleAnswerQuestion = async () => {
  if (!userId || selectedOption === null) return;
  const q = questions[currentIndex];
  if (!q || answeredIds.includes(q.id)) return;

  setSavingAnswer(true);
  setError(null);
  setMessage(null);

  // 1. Leer saldo real desde profiles.usdt_balance
  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("usdt_balance")
    .eq("id", userId)
    .single();

  if (profileError) {
    setError(`No se pudo leer tu saldo: ${profileError.message}`);
    setSavingAnswer(false);
    return;
  }

  const currentBalance = Number(profile?.usdt_balance ?? 0);
  const isCorrect = selectedOption === q.correctIndex;
  const reward = isCorrect ? Number((currentBalance * 0.01).toFixed(4)) : 0;

  const today = new Date().toISOString().slice(0, 10);
  const chosenLetter = ["A", "B", "C"][selectedOption] ?? "A";

  // 2. Guardar respuesta
  const { error: insertError } = await supabase.from("user_answers").insert({
    user_id: userId,
    question_id: q.id,
    selected_option: chosenLetter,
    is_correct: isCorrect,
    reward_earned: reward,
    answer_date: today,
  });

  if (insertError) {
    setError(`No se pudo guardar tu respuesta: ${insertError.message}`);
    setSavingAnswer(false);
    return;
  }

  // 3. Sumar la recompensa al saldo en profiles.usdt_balance
  if (isCorrect && reward > 0) {
    const nextBalance = Number((currentBalance + reward).toFixed(4));
    const { error: updateError } = await supabase
      .from("profiles")
      .update({ usdt_balance: nextBalance })
      .eq("id", userId);

    if (updateError) {
      setError(`Respuesta guardada, pero no se actualizó el saldo: ${updateError.message}`);
      setSavingAnswer(false);
      return;
    }
  }

  setSavingAnswer(false);
  setAnsweredIds((prev) => [...prev, q.id]);

  if (isCorrect) {
    setCorrectCount((prev) => prev + 1);
    setEarnedUsdt((prev) => Number((prev + reward).toFixed(4)));
    setMessage(`¡Respuesta correcta! +${reward.toFixed(2)} USDT`);
  } else {
    setMessage("Respuesta registrada. ¡Sigue con la siguiente!");
  }

  setSelectedOption(null);
  setCurrentIndex((prev) => prev + 1);
};
  const handleSignOut = async () => {
    setError(null);
    setMessage(null);
    setSubmitting(true);
    await supabase.auth.signOut();
    setUserId(null);
    setUserEmail(null);
    setSubmitting(false);
    window.location.replace("/");
  };

  const activeQuestion = questions[currentIndex] ?? null;
  const totalQuestions = questions.length;
  const finishedToday = totalQuestions > 0 && currentIndex >= totalQuestions;

  return (
    <main className="min-h-screen bg-[#060d1f] text-white flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-xl overflow-hidden rounded-3xl border border-amber-500/25 bg-gradient-to-b from-[#0b1633] via-[#091229] to-[#060c1b] shadow-2xl">
        <header className="relative w-full">
          <div className="relative h-56 sm:h-64 w-full overflow-hidden bg-[#050b18]">
            <img
              src="/aura-logo.jpg"
              alt="Aura Daily Trivia"
              className="h-full w-full object-cover object-center"
            />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#091229] via-[#091229]/65 to-transparent" />
          </div>
          <div className="px-6 sm:px-8 pt-2 pb-4 text-center space-y-1">
            <h1 className="text-2xl sm:text-[26px] font-bold tracking-tight text-amber-100">
              Aura Daily Trivia
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Responde tus preguntas diarias y gestiona tu cartera USDT (Ethereum ERC-20).
            </p>
          </div>
        </header>
        <div className="px-6 sm:px-8 pb-7 sm:pb-8 space-y-5">
          {loading ? (
            <div className="rounded-xl border border-slate-800 bg-[#071024] py-8 text-center text-sm text-slate-400">
              Cargando sesión...
            </div>
          ) : userEmail ? (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/25 bg-[#071024] p-3.5">
                <div className="min-w-0">
                  <p className="text-[11px] uppercase tracking-wider text-amber-300/80">
                    Sesión activa
                  </p>
                  <p className="text-sm font-medium text-white truncate">{userEmail}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => window.location.assign("/wallet")}
                    className="rounded-lg bg-gradient-to-r from-amber-400 to-yellow-300 px-3.5 py-2 text-xs font-bold text-slate-950 cursor-pointer"
                  >
                    Cartera USDT
                  </button>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => window.location.assign("/admin")}
                      className="rounded-lg border border-amber-400/40 bg-[#0d1c40] px-3 py-2 text-xs font-semibold text-amber-200 cursor-pointer"
                    >
                      Admin
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleSignOut}
                    disabled={submitting}
                    className="rounded-lg border border-slate-700 bg-[#0b1736] px-3 py-2 text-xs font-medium text-slate-100 cursor-pointer"
                  >
                    {submitting ? "Saliendo..." : "Cerrar sesión"}
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-xl border border-slate-800 bg-[#071024] p-3 text-center">
                  <p className="text-[11px] text-slate-400">Progreso</p>
                  <p className="text-base font-bold text-amber-100">
                    {answeredIds.length}/{totalQuestions || DAILY_LIMIT}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-800 bg-[#071024] p-3 text-center">
                  <p className="text-[11px] text-slate-400">Aciertos</p>
                  <p className="text-base font-bold text-emerald-300">{correctCount}</p>
                </div>
                <div className="rounded-xl border border-slate-800 bg-[#071024] p-3 text-center">
                  <p className="text-[11px] text-slate-400">Ganado hoy</p>
                  <p className="text-base font-bold text-amber-300">
                    {earnedUsdt.toFixed(2)} USDT
                  </p>
                </div>
              </div>
              {error && (
                <p className="rounded-lg border border-red-500/40 bg-red-950/50 px-3.5 py-2.5 text-xs text-red-300">
                  {error}
                </p>
              )}
              {message && (
                <p className="rounded-lg border border-emerald-500/40 bg-emerald-950/50 px-3.5 py-2.5 text-xs text-emerald-300">
                  {message}
                </p>
              )}
              {loadingTrivia ? (
                <div className="rounded-2xl border border-slate-800 bg-[#071024] py-8 text-center text-sm text-slate-400">
                  Cargando preguntas diarias...
                </div>
              ) : totalQuestions === 0 ? (
                <div className="rounded-2xl border border-slate-800 bg-[#071024] p-5 text-center space-y-2">
                  <p className="text-sm font-medium text-amber-100">
                    No hay preguntas cargadas hoy
                  </p>
                  <p className="text-xs text-slate-400">
                    Verifica la tabla daily_questions en Supabase o entra al panel Admin.
                  </p>
                </div>
              ) : finishedToday ? (
                <div className="rounded-2xl border border-amber-500/30 bg-[#071024] p-6 text-center space-y-3">
                  <p className="text-lg font-bold text-amber-200">
                    ¡Completaste las preguntas de hoy!
                  </p>
                  <p className="text-sm text-slate-300">
                    Acertaste {correctCount} de {totalQuestions} y sumaste{" "}
                    <span className="font-bold text-amber-300">
                      {earnedUsdt.toFixed(2)} USDT
                    </span>
                    .
                  </p>
                  <button
                    type="button"
                    onClick={() => window.location.assign("/wallet")}
                    className="rounded-xl bg-gradient-to-r from-amber-400 to-yellow-300 px-5 py-2.5 text-sm font-bold text-slate-950 cursor-pointer"
                  >
                    Ir a Cartera USDT
                  </button>
                </div>
              ) : (
                <div className="rounded-2xl border border-slate-800 bg-[#071024] p-5 space-y-4">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span>
                      Pregunta {currentIndex + 1} de {totalQuestions}
                    </span>
<span className="text-amber-300 font-medium">
  +1% de tu saldo
</span>
                  </div>
                  <h2 className="text-base sm:text-lg font-semibold text-white leading-snug">
                    {activeQuestion?.question}
                  </h2>
                  <div className="space-y-2.5">
                    {activeQuestion?.options.map((option, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setSelectedOption(idx)}
                        className={
                          "w-full rounded-xl border px-4 py-3 text-left text-sm transition-all cursor-pointer " +
                          (selectedOption === idx
                            ? "border-amber-400 bg-amber-400/15 text-amber-100 font-semibold"
                            : "border-slate-700/80 bg-[#060e21] text-slate-200 hover:border-slate-500")
                        }
                      >
                        <span className="mr-2 font-bold text-amber-300">
                          {["A", "B", "C"][idx] ?? ""}.
                        </span>
                        {option}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={handleAnswerQuestion}
                    disabled={selectedOption === null || savingAnswer}
                    className="w-full rounded-xl bg-gradient-to-r from-amber-400 to-yellow-300 py-2.5 text-sm font-bold text-slate-950 disabled:opacity-50 cursor-pointer"
                  >
                    {savingAnswer ? "Guardando respuesta..." : "Confirmar respuesta"}
                  </button>
                </div>
              )}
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
                  className={
                    "rounded-lg py-2 text-sm font-semibold transition-all cursor-pointer " +
                    (mode === "login"
                      ? "bg-gradient-to-r from-amber-400 to-yellow-300 text-slate-950 shadow"
                      : "text-slate-300 hover:text-white")
                  }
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
                  className={
                    "rounded-lg py-2 text-sm font-semibold transition-all cursor-pointer " +
                    (mode === "signup"
                      ? "bg-gradient-to-r from-amber-400 to-yellow-300 text-slate-950 shadow"
                      : "text-slate-300 hover:text-white")
                  }
                >
                  Crear cuenta
                </button>
              </div>
              <form onSubmit={handleSubmitAuth} className="space-y-4">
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
                  className="w-full rounded-xl bg-gradient-to-r from-amber-400 to-yellow-300 py-2.5 text-sm font-bold text-slate-950 disabled:opacity-50 cursor-pointer"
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