"use client";

import type { RainProbabilityAlertsResponse } from "@nro-weather/shared";
import { CloudRain, TrendingUp, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { apiFetch } from "../../lib/api";

type RainProbabilityAlertPopupProps = {
  token: string | null;
};

const POLL_INTERVAL_MS = 60 * 1000;

export function RainProbabilityAlertPopup({ token }: RainProbabilityAlertPopupProps) {
  const [data, setData] = useState<RainProbabilityAlertsResponse | null>(null);
  const [dismissedKey, setDismissedKey] = useState<string | null>(null);

  useEffect(() => {
    if (!token) {
      setData(null);
      return;
    }

    let cancelled = false;

    async function loadAlerts() {
      try {
        const response = await apiFetch<RainProbabilityAlertsResponse>(
          "/weather/rain-probability-alerts?thresholdPct=40&lookbackHours=12",
          {},
          token
        );
        if (!cancelled) {
          setData(response);
        }
      } catch {
        if (!cancelled) {
          setData(null);
        }
      }
    }

    void loadAlerts();
    const intervalId = window.setInterval(loadAlerts, POLL_INTERVAL_MS);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, [token]);

  const alertKey = useMemo(() => {
    if (!data?.alerts.length) {
      return null;
    }

    return data.alerts
      .map((alert) => `${alert.observationId}:${alert.rainProbabilityPct}:${alert.previousRainProbabilityPct}`)
      .join("|");
  }, [data]);

  if (!data?.alerts.length || !alertKey || alertKey === dismissedKey) {
    return null;
  }

  const topAlert = data.alerts[0];
  const extraAlerts = data.alerts.length - 1;

  return (
    <aside
      role="alert"
      aria-live="assertive"
      className="fixed bottom-4 right-4 z-[70] w-[min(92vw,420px)] rounded-2xl border border-amber-200 bg-white p-4 text-nro-navy shadow-card"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
            <CloudRain className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-semibold text-nro-navy">Chuva acima de 40% em alta</p>
            <p className="mt-1 text-sm text-nro-blue">
              {topAlert.pointName} | KM {topAlert.kmMarker.toFixed(1)}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setDismissedKey(alertKey)}
          aria-label="Fechar alerta de chuva"
          className="rounded-lg p-1 text-nro-blue transition hover:bg-nro-blue/10"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="mt-3 rounded-xl border border-nro-blue/10 bg-nro-soft p-3">
        <p className="flex items-center gap-2 text-sm font-semibold text-nro-navy">
          <TrendingUp className="h-4 w-4 text-amber-600" />
          {topAlert.previousRainProbabilityPct.toFixed(0)}% para {topAlert.rainProbabilityPct.toFixed(0)}%
          <span className="text-amber-700">(+{topAlert.deltaPct.toFixed(0)} p.p.)</span>
        </p>
        <p className="mt-1 text-xs text-nro-blue">
          {topAlert.condition} | chuva observada {topAlert.precipitationMm.toFixed(1)} mm |{" "}
          {new Date(topAlert.observedAt).toLocaleString("pt-BR", {
            dateStyle: "short",
            timeStyle: "short"
          })}
        </p>
      </div>

      {extraAlerts > 0 ? (
        <p className="mt-2 text-xs font-medium text-nro-blue">
          Mais {extraAlerts} ponto{extraAlerts > 1 ? "s" : ""} com probabilidade aumentando.
        </p>
      ) : null}
    </aside>
  );
}
