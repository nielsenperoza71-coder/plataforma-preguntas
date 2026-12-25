"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";

type WalletRequest = {
  id: string;
  user_id: string;
type: "deposit" | "withdraw";
  amount: number;
  status: string;
  tx_reference: string | null;
  destination_address: string | null;
  created_at: string;
};

export default function AdminPage() {
  const [requests, setRequests] = useState<WalletRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  async function loadRequests() {
    setLoading(true);
    setMessage(null);

    const { data: sessionData, error: sessionError } =
      await supabase.auth.getSession();

    if (sessionError || !sessionData.session) {
      setMessage(
        "No hay sesión activa. Inicia sesión con tu cuenta de administrador."
      );
      setRequests([]);
      setLoading(false);
      return;
    }

    const { data, error } = await supabase
      .from("wallet_requests")
      .select(
        "id, user_id, type, amount, status, tx_reference, destination_address, created_at"
      )
      .order("created_at", { ascending: false });

    if (error) {
      setMessage(`Error cargando solicitudes: ${error.message}`);
      setRequests([]);
    } else {
      setRequests((data as WalletRequest[]) ?? []);
    }
    setLoading(false);
  }

  useEffect(() => {
    loadRequests();
  }, []);

  async function handleReview(id: string, decision: "approved" | "rejected") {
    setBusyId(id);
    setMessage(null);

    const { error } = await supabase.rpc("review_wallet_request", {
      p_request_id: id,
      p_decision: decision,
    });

    if (error) {
      setMessage(`Error: ${error.message}`);
    } else {
      setMessage(
        decision === "approved"
          ? "Solicitud aprobada y saldo actualizado."
          : "Solicitud rechazada."
      );
      await loadRequests();
    }
    setBusyId(null);
  }

  return (
    <main className="min-h-screen bg-neutral-950 text-neutral-100 p-6">
      <div className="max-w-3xl mx-auto space-y-6">
        <header className="flex items-center justify-between border-b border-neutral-800 pb-4">
          <div>
            <p className="text-xs uppercase tracking-widest text-neutral-400">
              Aura Admin
            </p>
            <h1 className="text-2xl font-semibold">
              Solicitudes de Cartera USDT
            </h1>
          </div>
          <Link
            href="/"
            className="px-3 py-1.5 rounded bg-neutral-800 hover:bg-neutral-700 text-sm"
          >
            Volver al inicio
          </Link>
        </header>

        {message && (
          <p className="text-sm rounded border border-neutral-700 bg-neutral-900 px-3 py-2">
            {message}
          </p>
        )}

        {loading ? (
          <p className="text-sm text-neutral-400">Cargando solicitudes...</p>
        ) : requests.length === 0 ? (
          <p className="text-sm text-neutral-400">
            No hay solicitudes registradas.
          </p>
        ) : (
          <div className="space-y-3">
            {requests.map((req) => (
              <div
                key={req.id}
                className="rounded-lg border border-neutral-800 bg-neutral-900 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1 text-sm">
                  <p className="font-semibold">
                    {req.type === "deposit" ? "Depósito" : "Retiro"} —{" "}
                    {Number(req.amount).toFixed(2)} USDT
                  </p>
                  <p className="text-xs text-neutral-400">
                    Estado: <span className="uppercase">{req.status}</span>
                  </p>
                  {req.tx_reference && (
                    <p className="text-xs text-neutral-400">
                      Ref: {req.tx_reference}
                    </p>
                  )}
                  {req.destination_address && (
                    <p className="text-xs text-neutral-400 break-all">
                      Destino: {req.destination_address}
                    </p>
                  )}
                </div>

                {req.status === "pending" && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={busyId === req.id}
                      onClick={() => handleReview(req.id, "approved")}
                      className="px-3 py-1.5 rounded bg-emerald-700 hover:bg-emerald-600 text-sm disabled:opacity-50"
                    >
                      Aprobar
                    </button>
                    <button
                      type="button"
                      disabled={busyId === req.id}
                      onClick={() => handleReview(req.id, "rejected")}
                      className="px-3 py-1.5 rounded bg-red-800 hover:bg-red-700 text-sm disabled:opacity-50"
                    >
                      Rechazar
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}