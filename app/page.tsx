"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";



type WalletRequestItem = {
  id: string;
  type: "deposit" | "withdraw";
  amount: number;
  status: string;
  tx_reference: string | null;
  destination_address: string | null;
  created_at: string;
};

const STATIC_DEPOSIT_ADDRESS =
  process.env.NEXT_PUBLIC_USDT_WALLET_ADDRESS ||
  "0xA745643ac4AA045103641197D4FEb66B894d74129";

export default function WalletPage() {
  const [balance, setBalance] = useState<number>(0);
  const [username, setUsername] = useState<string>("");
  const [isAdmin, setIsAdmin] = useState<boolean>(false);
  const [requests, setRequests] = useState<WalletRequestItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [message, setMessage] = useState<string | null>(null);

  const [withdrawAmount, setWithdrawAmount] = useState<string>("");
  const [destinationAddress, setDestinationAddress] = useState<string>("");
  const [withdrawNote, setWithdrawNote] = useState<string>("");
  const [submittingWithdraw, setSubmittingWithdraw] = useState<boolean>(false);

  const [txHash, setTxHash] = useState<string>("");
  const [depositAmount, setDepositAmount] = useState<string>("");
  const [submittingDeposit, setSubmittingDeposit] = useState<boolean>(false);

  const fetchSeqRef = useRef(0);
  const activeUserIdRef = useRef<string | null>(null);

  function resetWalletState() {
    setBalance(0);
    setUsername("");
    setIsAdmin(false);
    setRequests([]);
  }

  async function loadWalletData(userIdOverride?: string | null) {
    const seq = ++fetchSeqRef.current;
    setLoading(true);
    setMessage(null);

    const { data: sessionData, error: sessionError } =
      await supabase.auth.getSession();

    if (seq !== fetchSeqRef.current) return;

    const sessionUserId = sessionData.session?.user?.id ?? null;
    const userId = userIdOverride ?? sessionUserId;

    if (sessionError || !userId || (userIdOverride && sessionUserId !== userIdOverride)) {
      activeUserIdRef.current = null;
      resetWalletState();
      setMessage(
        "No hay sesión activa. Inicia sesión para gestionar tu cartera USDT."
      );
      setLoading(false);
      return;
    }

    if (activeUserIdRef.current !== userId) {
      activeUserIdRef.current = userId;
      resetWalletState();
    }

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("username, usdt_balance, is_admin")
      .eq("id", userId)
      .maybeSingle();

    if (seq !== fetchSeqRef.current) return;

    if (profileError) {
      resetWalletState();
      setMessage(`Error cargando perfil: ${profileError.message}`);
    } else if (profile) {
      setUsername(profile.username ?? "");
      setBalance(Number(profile.usdt_balance ?? 0));
      setIsAdmin(Boolean(profile.is_admin));
    } else {
      resetWalletState();
    }

    const { data: reqData, error: reqError } = await supabase
      .from("wallet_requests")
      .select(
        "id, type, amount, status, tx_reference, destination_address, created_at"
      )
      .eq("user_id", userId)
      .order("created_at", { ascending: false });

    if (seq !== fetchSeqRef.current) return;

    if (reqError) {
      setMessage(`Error cargando movimientos: ${reqError.message}`);
      setRequests([]);
    } else {
      setRequests((reqData as WalletRequestItem[]) ?? []);
    }

    setLoading(false);
  }

  useEffect(() => {
    let active = true;

    loadWalletData();

    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      const uid = session?.user?.id ?? null;

      fetchSeqRef.current += 1;
      activeUserIdRef.current = uid;
      resetWalletState();

      if (!uid || event === "SIGNED_OUT") {
        setMessage(
          "No hay sesión activa. Inicia sesión para gestionar tu cartera USDT."
        );
        setLoading(false);
        return;
      }

      setLoading(true);
      loadWalletData(uid);
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  async function handleWithdrawSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);

    const amount = Number(withdrawAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      setMessage("Ingresa un monto de retiro válido mayor a 0.");
      return;
    }
    if (amount > balance) {
      setMessage("El monto supera tu saldo disponible.");
      return;
    }

    setSubmittingWithdraw(true);
    const { error } = await supabase.rpc("request_withdrawal", {
      p_amount: amount,
      p_destination_address: destinationAddress.trim(),
      p_tx_reference: withdrawNote.trim() || null,
    });

    if (error) {
      setMessage(`Error al solicitar retiro: ${error.message}`);
    } else {
      setMessage(
        "Solicitud de retiro enviada. El saldo se reservó y quedó pendiente de revisión."
      );
      setWithdrawAmount("");
      setDestinationAddress("");
      setWithdrawNote("");
      await loadWalletData();
    }
    setSubmittingWithdraw(false);
  }

  async function handleDepositSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);

    const amount = Number(depositAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      setMessage("Ingresa un monto de depósito válido mayor a 0.");
      return;
    }

    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData.session?.user?.id;
    if (!userId) {
      activeUserIdRef.current = null;
      resetWalletState();
      setMessage("Sesión no válida.");
      return;
    }

    setSubmittingDeposit(true);
    const { error } = await supabase.from("wallet_requests").insert({
      user_id: userId,
      type: "deposit",
      amount,
      status: "pending",
      tx_reference: txHash.trim() || null,
      destination_address: STATIC_DEPOSIT_ADDRESS,
    });

    if (error) {
      setMessage(`Error al registrar depósito: ${error.message}`);
    } else {
      setMessage("Depósito registrado como pendiente de aprobación.");
      setDepositAmount("");
      setTxHash("");
      await loadWalletData(userId);
    }
    setSubmittingDeposit(false);
  }

  async function handleCopyAddress() {
    try {
      await navigator.clipboard.writeText(STATIC_DEPOSIT_ADDRESS);
      setMessage("Dirección de recarga copiada.");
    } catch {
      setMessage("No se pudo copiar automáticamente; cópiala de forma manual.");
    }
  }

  return (
    <main className="min-h-screen bg-neutral-950 text-neutral-100 p-6">
      <div className="max-w-4xl mx-auto space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-neutral-800 pb-4">
          <div>
            <p className="text-xs uppercase tracking-widest text-neutral-400">
              Aura Wallet
            </p>
            <h1 className="text-2xl font-semibold">
              Cartera USDT {username ? `— ${username}` : ""}
            </h1>
          </div>
          <div className="flex items-center gap-2">
            {isAdmin && (
              <Link
                href="/admin"
                className="px-3 py-1.5 rounded bg-neutral-800 hover:bg-neutral-700 text-sm"
              >
                Panel Admin
              </Link>
            )}
            <button
              type="button"
              onClick={() => {
                window.location.assign("/");
              }}
              className="px-3 py-1.5 rounded bg-neutral-800 hover:bg-neutral-700 text-sm"
            >
              Volver al inicio
            </button>
          </div>
        </header>

        <section className="rounded-lg border border-neutral-800 bg-neutral-900 p-5 flex items-center justify-between">
          <div>
            <p className="text-xs text-neutral-400">Saldo disponible</p>
            <p className="text-3xl font-bold">
              {loading ? "Cargando..." : `${balance.toFixed(2)} USDT`}
            </p>
          </div>
          <button
            type="button"
            onClick={() => loadWalletData()}
            className="px-3 py-1.5 rounded bg-neutral-800 hover:bg-neutral-700 text-sm"
          >
            Actualizar
          </button>
        </section>

        {message && (
          <p className="text-sm rounded border border-neutral-700 bg-neutral-900 px-3 py-2">
            {message}
          </p>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <form
            onSubmit={handleWithdrawSubmit}
            className="rounded-lg border border-neutral-800 bg-neutral-900 p-4 space-y-3"
          >
            <h2 className="text-base font-semibold">Solicitar retiro</h2>

            <div className="space-y-1">
              <label className="text-xs text-neutral-400">Monto (USDT)</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                max={balance}
                value={withdrawAmount}
                onChange={(e) => setWithdrawAmount(e.target.value)}
                placeholder="Ej. 5.00"
                required
                className="w-full rounded bg-neutral-950 border border-neutral-700 px-3 py-2 text-sm"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs text-neutral-400">
                Dirección de destino
              </label>
              <input
                type="text"
                value={destinationAddress}
                onChange={(e) => setDestinationAddress(e.target.value)}
                placeholder="Pega la dirección de cartera"
                required
                className="w-full rounded bg-neutral-950 border border-neutral-700 px-3 py-2 text-sm"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs text-neutral-400">
                Nota o referencia (opcional)
              </label>
              <input
                type="text"
                value={withdrawNote}
                onChange={(e) => setWithdrawNote(e.target.value)}
                placeholder="Ej. Red TRC20 / BEP20"
                className="w-full rounded bg-neutral-950 border border-neutral-700 px-3 py-2 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={submittingWithdraw || balance <= 0}
              className="w-full px-4 py-2 rounded bg-amber-600 hover:bg-amber-500 text-sm font-medium disabled:opacity-50"
            >
              {submittingWithdraw ? "Enviando..." : "Enviar retiro"}
            </button>
          </form>

          <form
            onSubmit={handleDepositSubmit}
            className="rounded-lg border border-neutral-800 bg-neutral-900 p-4 space-y-3"
          >
            <h2 className="text-base font-semibold">Reportar depósito</h2>

            <div className="rounded bg-neutral-950 border border-neutral-800 p-3 space-y-3">
              <p className="text-xs text-neutral-400">
                Dirección estática de recarga (copia o escanea tu QR — solo USDT
                Ethereum ERC-20)
              </p>
              <div className="flex justify-center">
                <img
                  src="/qr_bnb_usdt.png"
                  alt="QR de recarga USDT Ethereum ERC-20"
                  className="h-44 w-44 rounded bg-white p-2 object-contain"
                />
              </div>
              <div className="flex items-center justify-between gap-2">
                <code className="text-xs break-all text-neutral-200">
                  {STATIC_DEPOSIT_ADDRESS}
                </code>
                <button
                  type="button"
                  onClick={handleCopyAddress}
                  className="shrink-0 rounded bg-neutral-800 px-2.5 py-1 text-xs text-neutral-100 hover:bg-neutral-700"
                >
                  Copiar
                </button>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs text-neutral-400">Monto (USDT)</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                value={depositAmount}
                onChange={(e) => setDepositAmount(e.target.value)}
                placeholder="Ej. 4.00"
                required
                className="w-full rounded bg-neutral-950 border border-neutral-700 px-3 py-2 text-sm text-neutral-100"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs text-neutral-400">
                Hash / referencia de transacción (opcional)
              </label>
              <input
                type="text"
                value={txHash}
                onChange={(e) => setTxHash(e.target.value)}
                placeholder="Ej. PRUEBA-ERC20-001"
                className="w-full rounded bg-neutral-950 border border-neutral-700 px-3 py-2 text-sm text-neutral-100"
              />
            </div>

            <button
              type="submit"
              disabled={submittingDeposit}
              className="w-full rounded bg-emerald-600 py-2 text-sm font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
            >
              {submittingDeposit ? "Registrando..." : "Reportar depósito"}
            </button>
          </form>
        </div>

        <section className="space-y-3">
          <h2 className="text-base font-semibold">Historial de solicitudes</h2>
          {loading ? (
            <p className="text-sm text-neutral-400">Cargando movimientos...</p>
          ) : requests.length === 0 ? (
            <p className="text-sm text-neutral-400">
              Aún no tienes solicitudes registradas.
            </p>
          ) : (
            <div className="space-y-2">
              {requests.map((item) => (
                <div
                  key={item.id}
                  className="rounded-lg border border-neutral-800 bg-neutral-900 p-3 flex flex-wrap items-center justify-between gap-2 text-sm"
                >
                  <div>
                    <p className="font-medium">
                      {item.type === "deposit" ? "Depósito" : "Retiro"} —{" "}
                      {Number(item.amount).toFixed(2)} USDT
                    </p>
                    {item.destination_address && (
                      <p className="text-xs text-neutral-400 break-all">
                        Dirección: {item.destination_address}
                      </p>
                    )}
                    {item.tx_reference && (
                      <p className="text-xs text-neutral-400">
                        Ref: {item.tx_reference}
                      </p>
                    )}
                  </div>
                  <span className="text-xs uppercase px-2.5 py-1 rounded bg-neutral-800">
                    {item.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}