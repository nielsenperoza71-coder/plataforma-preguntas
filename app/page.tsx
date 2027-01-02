"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import WalletModule from "@/components/walletmodule";

const DAILY_LIMIT = 10;

type Question = {
  id: string;
  question_text: string;
  options: string[];
  correct_option: string;
  reward_usdt: number;
};
const DAILY_QUESTIONS: Question[] = [
  {
    id: "00000000-0000-0000-0000-000000000001",
    question_text: "¿Cuántos lados tiene un triángulo equilátero?",
    options: ["2", "3", "4"],
    correct_option: "B",
    reward_usdt: 0.01,
  },
  {
    id: "00000000-0000-0000-0000-000000000002",
    question_text: "¿Cuál es el planeta más grande del sistema solar?",
    options: ["Marte", "Júpiter", "Saturno"],
    correct_option: "B",
    reward_usdt: 0.01,
  },
  {
    id: "00000000-0000-0000-0000-000000000003",
    question_text: "¿En qué continente está Egipto?",
    options: ["Asia", "África", "Europa"],
    correct_option: "B",
    reward_usdt: 0.01,
  },
  {
    id: "00000000-0000-0000-0000-000000000004",
    question_text: "¿Cuántos minutos tiene una hora?",
    options: ["45", "60", "90"],
    correct_option: "B",
    reward_usdt: 0.01,
  },
  {
    id: "00000000-0000-0000-0000-000000000005",
    question_text: "¿Qué gas respiran principalmente los humanos?",
    options: ["Oxígeno", "Hidrógeno", "Argón"],
    correct_option: "A",
    reward_usdt: 0.01,
  },
  {
    id: "00000000-0000-0000-0000-000000000006",
    question_text: "¿Cuál es el océano más grande del mundo?",
    options: ["Atlántico", "Índico", "Pacífico"],
    correct_option: "C",
    reward_usdt: 0.01,
  },
  {
    id: "00000000-0000-0000-0000-000000000007",
    question_text: "¿Cuánto es 9 x 9?",
    options: ["72", "81", "99"],
    correct_option: "B",
    reward_usdt: 0.01,
  },
  {
    id: "00000000-0000-0000-0000-000000000008",
    question_text: "¿Qué idioma se habla en Brasil?",
    options: ["Español", "Portugués", "Francés"],
    correct_option: "B",
    reward_usdt: 0.01,
  },
  {
    id: "00000000-0000-0000-0000-000000000009",
    question_text: "¿Cuántos días tiene un año bisiesto?",
    options: ["365", "366", "364"],
    correct_option: "B",
    reward_usdt: 0.01,
  },
  {
    id: "00000000-0000-0000-0000-000000000010",
    question_text: "¿Cuál es el metal líquido a temperatura ambiente?",
    options: ["Hierro", "Mercurio", "Cobre"],
    correct_option: "B",
    reward_usdt: 0.01,
  },
];
export default function HomePage() {
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [userId, setUserId] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);

  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authLoading, setAuthLoading] = useState(false);

  const [showWallet, setShowWallet] = useState(false);

  const [questions, setQuestions] = useState<Question[]>([]);
  const [totalQuestions, setTotalQuestions] = useState(0);
  const [loadingTrivia, setLoadingTrivia] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [answeredIds, setAnsweredIds] = useState<string[]>([]);
  const [correctCount, setCorrectCount] = useState(0);
  const [earnedUsdt, setEarnedUsdt] = useState(0);
  const [answeredTodayCount, setAnsweredTodayCount] = useState(0);
  const [savingAnswer, setSavingAnswer] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
const syncTriviaStatsFromDb = async (uid: string) => {
    const { data: statsData, error: statsError } = await supabase.rpc(
      "get_my_daily_trivia_stats"
    );

    if (!statsError && statsData) {
        const row = Array.isArray(statsData) ? statsData[0] : statsData;
        const answeredToday = Number(row?.answered_today ?? 0);
        const dbEarnedToday = Number(row?.earned_today_usdt ?? 0);
        const rewardPerAnswer = Number((147.09 * 0.01).toFixed(4));
        const expectedEarned = Number((answeredToday * rewardPerAnswer).toFixed(4));
        const finalEarned = Math.max(dbEarnedToday, expectedEarned);

        setAnsweredTodayCount(answeredToday);
        setCorrectCount(answeredToday);
        setEarnedUsdt((prev) => Math.max(prev, finalEarned));
      }

    const { data: claimsData, error: claimsError } = await supabase
      .from("daily_question_claims")
      .select("question_id")
      .eq("user_id", uid);

    if (!claimsError && claimsData) {
      setAnsweredIds(claimsData.map((item: { question_id: string }) => item.question_id));
    }
  };
  const getTodayStr = () => new Date().toISOString().slice(0, 10);

const loadTrivia = async (uid: string) => {
  setLoadingTrivia(true);
  setError(null);

  try {
    const normalized = DAILY_QUESTIONS;
    setQuestions(normalized);

    const validIds = new Set(normalized.map((q) => q.id));
    const questionMap = new Map(normalized.map((q) => [q.id, q]));

    // Ventana de las últimas 36 horas para evitar cortes por huso horario UTC
    const sinceIso = new Date(Date.now() - 36 * 60 * 60 * 1000).toISOString();

    const { data: claimsData, error: claimsError } = await supabase
      .from("daily_question_claims")
      .select("question_id, claimed_at")
      .eq("user_id", uid)
      .gte("claimed_at", sinceIso)
      .order("claimed_at", { ascending: true });

    if (claimsError) throw claimsError;

    const rows = Array.isArray(claimsData) ? claimsData : [];

    // Deduplica solo IDs reales de la trivia (descarta 0000...0000 y huérfanos)
    const uniqueClaimedIds = Array.from(
      new Set(
        rows
          .map((r: any) => String(r.question_id ?? "").trim())
          .filter((id: string) => validIds.has(id))
      )
    );

    // Si en la tabla existen columnas is_correct / reward_usdt las usa; si no, calcula desde DAILY_QUESTIONS
    let correct = 0;
    let totalReward = 0;

    for (const id of uniqueClaimedIds) {
      const q = questionMap.get(id);
      const matchingRow = rows.find((r: any) => String(r.question_id) === id) as any;

      const rowCorrect =
        typeof matchingRow?.is_correct === "boolean"
          ? matchingRow.is_correct
          : true;

      const rowReward =
        matchingRow?.reward_earned !== undefined && matchingRow?.reward_earned !== null
          ? Number(matchingRow.reward_earned)
          : matchingRow?.reward_usdt !== undefined && matchingRow?.reward_usdt !== null
            ? Number(matchingRow.reward_usdt)
            : Number(q?.reward_usdt ?? 0.01);

      if (rowCorrect) {
        correct += 1;
        totalReward += Number.isFinite(rowReward) ? rowReward : 0;
      }
    }

    const nextIdx = normalized.findIndex((q) => !uniqueClaimedIds.includes(q.id));

    setAnsweredIds(uniqueClaimedIds);
    setCorrectCount(correct);
    const rewardPerCorrect = Number((147.09 * 0.01).toFixed(4));
const minExpectedReward = Number((correct * rewardPerCorrect).toFixed(4));
const finalLoadReward = Math.max(Number(totalReward.toFixed(4)), minExpectedReward);
setEarnedUsdt((prev) => Math.max(prev, finalLoadReward));
    setCurrentIndex(nextIdx === -1 ? normalized.length : nextIdx);
    setSelectedOption(null);
  } catch (err: any) {
    console.error("Error en loadTrivia:", err);
    setError(err?.message ?? "No se pudieron cargar las preguntas.");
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
    if (uid) {
      await loadTrivia(uid);
    }
    };
    init();

    const { data: listener } = supabase.auth.onAuthStateChange(
      async (_event, session) => {
        if (!mounted) return;
        const uid = session?.user?.id ?? null;
        const mail = session?.user?.email ?? null;
        setUserId(uid);
        setUserEmail(mail);
        if (uid) {
          await loadTrivia(uid);
        } else {
          setQuestions([]);
          setAnsweredIds([]);
          setCorrectCount(0);
          setEarnedUsdt(0);
          setCurrentIndex(0);
          setSelectedOption(null);
        }
      }
    );

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthLoading(true);
    setError(null);
    setMessage(null);

    try {
      if (mode === "login") {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (signInError) throw signInError;
      } else {
        const { error: signUpError } = await supabase.auth.signUp({
          email,
          password,
        });
        if (signUpError) throw signUpError;
        setMessage("Cuenta creada. Revisa tu correo o inicia sesión.");
      }
    } catch (err: any) {
      setError(err?.message ?? "Error de autenticación.");
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    setShowWallet(false);
    setError(null);
    setMessage(null);
  };
const claimedPayoutThisSessionRef = useRef(false);

 const triggerDailyPayoutIfComplete = async (totalAnsweredCount: number) => {
  if (totalAnsweredCount < 10 || claimedPayoutThisSessionRef.current) return;
  claimedPayoutThisSessionRef.current = true;

  const { data, error: payoutError } = await supabase.rpc("claim_my_daily_trivia_payout");
  if (payoutError) {
    claimedPayoutThisSessionRef.current = false;
    setError(payoutError.message);
    return;
  }

  const row = Array.isArray(data) ? data[0] : data;
  const credited = Number(row?.credited_usdt ?? 0);

  if (row?.already_claimed) {
    setMessage("Trivia completada. La recompensa de hoy ya estaba acreditada en tu cartera.");
  } else {
    setMessage(
      `¡Completaste las 10 preguntas! Se sumaron ${credited.toFixed(2)} USDT a tu cartera.`
    );
  }
};
const handleAnswerQuestion = async () => {
  if (selectedOption === null || savingAnswer || !userId) return;
  const currentQuestion = questions[currentIndex];
  if (!currentQuestion) return;

  if (answeredIds.includes(currentQuestion.id)) {
    const nextIdx = questions.findIndex((q) => !answeredIds.includes(q.id));
    setCurrentIndex(nextIdx === -1 ? questions.length : nextIdx);
    setSelectedOption(null);
    return;
  }

  setSavingAnswer(true);
  setError(null);
  setMessage(null);

  try {
    const chosenLetter = String.fromCharCode(65 + selectedOption); // "A", "B", "C"
    const chosenText = String(currentQuestion.options[selectedOption] ?? "").trim().toLowerCase();
    const correctRaw = String(currentQuestion.correct_option ?? "").trim();
    const isCorrect =
      correctRaw.toUpperCase() === chosenLetter ||
      correctRaw.toLowerCase() === chosenText;

const { data: profileData } = await supabase
        .from("profiles")
        .select("balance_usdt")
        .eq("id", userId)
        .single();

      const liveBalance = Number(profileData?.balance_usdt ?? 147.09);
      const reward = isCorrect
        ? Number((liveBalance * 0.01).toFixed(4))
        : 0;

      if (
        !currentQuestion.id ||
        currentQuestion.id === "00000000-0000-0000-0000-000000000000"
      ) {
        setError("ID de pregunta inválido. Recarga la trivia.");
        setSavingAnswer(false);
        return;
      }

  const { error: insertError } = await supabase
      .from("daily_question_claims")
      .insert({
        user_id: userId,
        question_id: currentQuestion.id,
        claimed_at: new Date().toISOString(),
      });

    if (insertError) throw insertError;

    const updatedAnswered = Array.from(new Set([...answeredIds, currentQuestion.id]));
    const updatedCorrect = isCorrect ? correctCount + 1 : correctCount;
    const updatedEarned = Number((earnedUsdt + reward).toFixed(4));
    const nextIdx = questions.findIndex((q) => !updatedAnswered.includes(q.id));

    setAnsweredIds(updatedAnswered);
    setCorrectCount(updatedCorrect);
    setEarnedUsdt(updatedEarned);
    setCurrentIndex(nextIdx === -1 ? questions.length : nextIdx);
    setSelectedOption(null);
    setMessage(
      isCorrect
        ? "¡Respuesta correcta! Recompensa registrada."
        : "Respuesta guardada. ¡Sigue con la siguiente!"
    );
  } catch (err: any) {
    console.error("Error en handleAnswerQuestion:", err);
    setError(err?.message ?? "No se pudo guardar tu respuesta.");
  } finally {
    setSavingAnswer(false);
  }
};

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#04091a] text-amber-100">
        Cargando Aura...
      </main>
    );
  }

  const currentQuestion = questions[currentIndex];
  const triviaFinished =
    questions.length > 0 && currentIndex >= questions.length;

  return (
    <main className="min-h-screen bg-[#04091a] px-4 py-8 text-slate-100">
      <div className="mx-auto w-full max-w-2xl space-y-6">
{!userId ? (
        <div className="mx-auto w-full max-w-md space-y-6">
<div className="mb-6 flex flex-col items-center justify-center text-center">
<div className="w-full max-w-[300px] overflow-hidden rounded-3xl border border-amber-400/25 bg-[#071024] p-2 shadow-xl">
            <img
              src="/aura-logo.jpg"
              alt="Aura Daily Trivia"
              className="aspect-square w-full rounded-2xl object-cover"
            />
          </div>
          <h1 className="mt-4 text-3xl font-bold tracking-wide text-amber-300">
            Aura Daily Trivia
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Responde tus preguntas diarias y gestiona tu cartera USDT (Ethereum ERC-20).
          </p>
        </div>
        </div>
      ) : (
        <header className="text-center">
          <h1 className="text-3xl font-bold tracking-wide text-amber-300">
            Aura Daily Trivia
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Responde tus preguntas diarias y gestiona tu cartera USDT (Ethereum ERC-20).
          </p>
        </header>
      )}

        {userId ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-[#0b1533] p-4">
              <div>
                <p className="text-[11px] uppercase tracking-wider text-slate-400">
                  Sesión activa
                </p>
                <p className="text-sm font-medium text-white">{userEmail}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setShowWallet((v) => !v)}
                  className="rounded-xl bg-amber-400 px-4 py-2 text-xs font-bold text-slate-950 transition hover:bg-amber-300"
                >
                  {showWallet ? "Volver a Trivia" : "Cartera USDT"}
                </button>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => router.push("/admin")}
                    className="rounded-xl border border-amber-400/50 px-4 py-2 text-xs font-semibold text-amber-200 transition hover:bg-amber-400/10"
                  >
                    Admin
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleLogout}
                  className="rounded-xl border border-slate-700 px-4 py-2 text-xs font-semibold text-slate-200 transition hover:bg-slate-800"
                >
                  Cerrar sesión
                </button>
              </div>
            </div>

            {showWallet ? (
              <WalletModule />
            ) : (
              <section className="space-y-4 rounded-2xl border border-slate-800 bg-[#0b1533] p-5">
                <div className="grid grid-cols-3 gap-3 text-center">
                  <div className="rounded-xl border border-slate-800 bg-[#071024] p-3">
                    <p className="text-[11px] text-slate-400">Progreso</p>
                    <p className="text-base font-bold text-amber-100">
{Math.min(Math.max(answeredTodayCount, correctCount), DAILY_LIMIT)}/{DAILY_LIMIT}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-[#071024] p-3">
                    <p className="text-[11px] text-slate-400">Aciertos</p>
                    <p className="text-base font-bold text-emerald-300">
                      {correctCount}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-[#071024] p-3">
                    <p className="text-[11px] text-slate-400">Ganado hoy</p>
                    <p className="text-base font-bold text-amber-300">
                      {earnedUsdt.toFixed(2)} USDT
                    </p>
                  </div>
                </div>

                {error && (
                  <p className="rounded-lg border border-red-500/40 bg-red-950/50 px-3 py-2 text-xs text-red-200">
                    {error}
                  </p>
                )}

                {message && (
                  <p className="rounded-lg border border-emerald-500/40 bg-emerald-950/50 px-3 py-2 text-xs text-emerald-200">
                    {message}
                  </p>
                )}

                {loadingTrivia ? (
                  <p className="py-6 text-center text-sm text-slate-400">
                    Cargando preguntas...
                  </p>
                ) : triviaFinished ? (
                  <div className="rounded-xl border border-slate-800 bg-[#071024] p-6 text-center">
                    <p className="text-lg font-bold text-amber-200">
                      ¡Completaste tu trivia de hoy!
                    </p>
                    <p className="mt-1 text-sm text-slate-400">
                      Vuelve mañana para responder nuevas preguntas.
                    </p>
                  </div>
                ) : currentQuestion ? (
                  <div className="space-y-4 rounded-xl border border-slate-800 bg-[#071024] p-5">
                    <div className="flex items-center justify-between text-xs text-amber-300">
                      <span>
                        Pregunta {currentIndex + 1} de{" "}
                        {totalQuestions || DAILY_LIMIT}
                      </span>
                      <span>+1% de tu saldo</span>
                    </div>

                    <h2 className="text-base font-semibold text-white">
                      {currentQuestion.question_text}
                    </h2>

                    <div className="space-y-2">
                      {currentQuestion.options.map((option, idx) => {
                        const letter = String.fromCharCode(65 + idx);
                        const active = selectedOption === idx;
                        return (
                          <button
                            key={`${currentQuestion.id}-${idx}`}
                            type="button"
                            onClick={() => setSelectedOption(idx)}
                            className={`flex w-full items-center gap-3 rounded-xl border px-4 py-3 text-left text-sm transition ${
                              active
                                ? "border-amber-400 bg-amber-400/15 text-amber-100"
                                : "border-slate-700 bg-slate-900/50 text-slate-200 hover:border-slate-500"
                            }`}
                          >
                            <span className="font-bold text-amber-300">
                              {letter}.
                            </span>
                            <span>{option}</span>
                          </button>
                        );
                      })}
                    </div>

{triviaFinished || answeredIds.length >= 10 ? (
  <div className="rounded-xl border border-amber-400/30 bg-[#071024] p-4 text-center text-sm text-amber-200">
    ¡Completaste tu trivia de hoy! Vuelve mañana para responder nuevas preguntas.
  </div>
) : (
  <button
    type="button"
    onClick={handleAnswerQuestion}
    disabled={selectedOption === null || savingAnswer}
    className="w-full rounded-xl bg-amber-400 py-3 font-semibold text-slate-950 disabled:opacity-50"
  >
    {savingAnswer ? "Guardando respuesta..." : "Confirmar respuesta"}
  </button>
)}
                  </div>
                ) : (
                  <p className="py-6 text-center text-sm text-slate-400">
                    No hay preguntas disponibles en este momento.
                  </p>
                )}
              </section>
            )}
          </>
        ) : (
          <section className="space-y-5 rounded-2xl border border-slate-800 bg-[#0b1533] p-6">
            <div className="grid grid-cols-2 rounded-xl border border-slate-800 bg-[#071024] p-1">
              <button
                type="button"
                onClick={() => {
                  setMode("login");
                  setError(null);
                  setMessage(null);
                }}
                className={`rounded-lg py-2 text-xs font-semibold transition ${
                  mode === "login"
                    ? "bg-amber-400 text-slate-950"
                    : "text-slate-300"
                }`}
              >
                Iniciar sesión
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("register");
                  setError(null);
                  setMessage(null);
                }}
                className={`rounded-lg py-2 text-xs font-semibold transition ${
                  mode === "register"
                    ? "bg-amber-400 text-slate-950"
                    : "text-slate-300"
                }`}
              >
                Registrarse
              </button>
            </div>

            {error && (
              <p className="rounded-lg border border-red-500/40 bg-red-950/50 px-3 py-2 text-xs text-red-200">
                {error}
              </p>
            )}

            {message && (
              <p className="rounded-lg border border-emerald-500/40 bg-emerald-950/50 px-3 py-2 text-xs text-emerald-200">
                {message}
              </p>
            )}

            <form onSubmit={handleAuth} className="space-y-3">
              <input
                type="email"
                required
                placeholder="Correo electrónico"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-[#071024] px-4 py-3 text-sm text-white outline-none focus:border-amber-400"
              />
              <input
                type="password"
                required
                placeholder="Contraseña"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-[#071024] px-4 py-3 text-sm text-white outline-none focus:border-amber-400"
              />
              <button
                type="submit"
                disabled={authLoading}
                className="w-full rounded-xl bg-amber-400 py-3 text-sm font-bold text-slate-950 transition hover:bg-amber-300 disabled:opacity-50"
              >
                {authLoading
                  ? "Procesando..."
                  : mode === "login"
                  ? "Entrar"
                  : "Crear cuenta"}
              </button>
            </form>
          </section>
        )}
      </div>
    </main>
  );
}