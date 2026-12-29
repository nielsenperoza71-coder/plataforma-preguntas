"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

type WalletRequest = {
  id: string;
  user_id: string;
  type: "deposit" | "withdraw";
  amount: number;
  status: string;
  created_at?: string;
  destination_address?: string | null;
  wallet_address?: string | null;
};

export default function AdminPage() {
  const router = useRouter();
  const [requests, setRequests] = useState<WalletRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function loadRequests() {
    setLoading(true);
    setError(null);

    const { data, error: fetchError } = await supabase
      .from("wallet_requests")
      .select("*")
      .order("created_at", { ascending: false });

    if (fetchError) {
      setError(fetchError.message);
      setRequests([]);
    } else {
      setRequests((data ?? []) as WalletRequest[]);
    }

    setLoading(false);
  }

  useEffect(() => {
    loadRequests();
  }, []);

  async function handleApprove(req: WalletRequest) {
    setBusyId(req.id);
    setError(null);
    setNotice(null);

    const { error: updateError } = await supabase
      .from("wallet_requests")
      .update({ status: "approved" })
      .eq("id", req.id)
      .eq("status", "pending");

    if (updateError) {
      setError(`Error al aprobar: ${updateError.message}`);
    } else {
      setNotice("Solicitud aprobada.");
      await loadRequests();
    }

    setBusyId(null);
  }

  async function handleReject(req: WalletRequest) {
    setBusyId(req.id);
    setError(null);
    setNotice(null);

    if (req.type === "withdraw") {
      const { error: rpcError } = await supabase.rpc("reject_withdrawal", {
        p_request_id: req.id,
      });

      if (rpcError) {
        setError(`Error al rechazar retiro: ${rpcError.message}`);
        setBusyId(null);
        return;
      }

      setNotice("Retiro rechazado y saldo reembolsado automáticamente.");
    } else {
      const { error: updateError } = await supabase
        .from("wallet_requests")
        .update({ status: "rejected" })
        .eq("id", req.id)
        .eq("status", "pending");

      if (updateError) {
        setError(`Error al rechazar depósito: ${updateError.message}`);
        setBusyId(null);
        return;
      }

      setNotice("Depósito rechazado.");
    }

    await loadRequests();
    setBusyId(null);
  }

  return (
    <main className="min-h-screen bg-[#04091a] px-4 py-8 text-slate-100">
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-wider text-amber-300">
              Aura Admin
            </p>
            <h1 className="text-2xl font-bold text-white">
              Solicitudes de Cartera USDT
            </h1>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={loadRequests}
              className="rounded-xl border border-slate-700 px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800"
            >
              Actualizar
            </button>
            <button
              type="button"
              onClick={() => router.push("/")}
              className="rounded-xl border border-slate-700 px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800"
            >
              Volver al inicio
            </button>
          </div>
        </div>

        {error && (
          <p className="rounded-xl border border-red-500/40 bg-red-950/50 px-4 py-3 text-sm text-red-200">
            {error}
          </p>
        )}

        {notice && (
          <p className="rounded-xl border border-emerald-500/40 bg-emerald-950/50 px-4 py-3 text-sm text-emerald-200">
            {notice}
          </p>
        )}

        {loading ? (
          <p className="text-sm text-slate-400">Cargando solicitudes...</p>
        ) : requests.length === 0 ? (
          <p className="rounded-xl border border-slate-800 bg-[#0b1533] p-5 text-sm text-slate-400">
            No hay solicitudes registradas.
          </p>
        ) : (
          <div className="space-y-3">
            {requests.map((req) => {
              const dest = req.destination_address ?? req.wallet_address;
              return (
                <div
                  key={req.id}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-800 bg-[#0b1533] p-4"
                >
                  <div className="space-y-1 text-sm">
                    <p className="font-semibold text-white">
                      {req.type === "withdraw" ? "Retiro" : "Depósito"} —{" "}
                      {Number(req.amount).toFixed(2)} USDT
                    </p>
                    <p className="text-xs text-slate-400">
                      Estado: {String(req.status).toUpperCase()}
                    </p>
                    {dest && (
                      <p className="break-all text-xs text-slate-400">
                        Destino: {dest}
                      </p>
                    )}
                  </div>

                  {req.status === "pending" && (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={busyId === req.id}
                        onClick={() => handleApprove(req)}
                        className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                      >
                        {busyId === req.id ? "Procesando..." : "Aprobar"}
                      </button>
                      <button
                        type="button"
                        disabled={busyId === req.id}
                        onClick={() => handleReject(req)}
                        className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-500 disabled:opacity-50"
                      >
                        {busyId === req.id ? "Procesando..." : "Rechazar"}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
}