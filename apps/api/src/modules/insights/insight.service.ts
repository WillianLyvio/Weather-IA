import dayjs from "dayjs";
import type { RoadInsight, WeatherCurrent, WeatherForecastHour } from "@nro-weather/shared";
import { env } from "../../config/env";

type AlertDescriptor = {
  type: "CHUVA_INTENSA" | "ALAGAMENTO" | "VISIBILIDADE" | "VENTO" | "FRIO";
  level: "BAIXO" | "MODERADO" | "ALTO" | "CRITICO";
  message: string;
};

function describeColdRisk(forecast: WeatherForecastHour[]): {
  level: RoadInsight["riskLevel"];
  text: string;
} {
  const coldestHour = forecast.slice(0, 12).reduce<WeatherForecastHour | null>(
    (coldest, hour) => (!coldest || hour.temperatureC < coldest.temperatureC ? hour : coldest),
    null
  );

  if (!coldestHour) {
    return { level: "BAIXO", text: "Sem previsão horária suficiente para avaliar frio." };
  }

  const temperature = coldestHour.temperatureC;
  const time = dayjs(coldestHour.timestamp).format("DD/MM [às] HH:mm");
  const level: RoadInsight["riskLevel"] =
    temperature < 10 ? "CRITICO" : temperature < 15 ? "ALTO" : temperature < 18 ? "MODERADO" : "BAIXO";

  const text =
    level === "CRITICO"
      ? `Alerta de frio intenso: mínima de ${temperature.toFixed(1)}°C prevista para ${time}.`
      : level === "ALTO"
        ? `Alerta de frio: mínima de ${temperature.toFixed(1)}°C prevista para ${time}.`
        : level === "MODERADO"
          ? `Atenção para temperatura baixa: mínima de ${temperature.toFixed(1)}°C prevista para ${time}.`
          : `Sem alerta de frio: mínima prevista de ${temperature.toFixed(1)}°C nas próximas 12 horas.`;

  return { level, text };
}

function describeRainRisk(rain2h: number): { level: RoadInsight["riskLevel"]; text: string } {
  if (rain2h >= 35) {
    return { level: "CRITICO", text: "Chuva extrema prevista nas próximas 2 horas." };
  }
  if (rain2h >= 20) {
    return { level: "ALTO", text: "Alta probabilidade de chuva forte nas próximas 2 horas." };
  }
  if (rain2h >= 8) {
    return { level: "MODERADO", text: "Possibilidade moderada de chuva no curto prazo." };
  }
  return { level: "BAIXO", text: "Baixa probabilidade de chuva intensa no curto prazo." };
}

function pickRiskLevel(levels: RoadInsight["riskLevel"][]): RoadInsight["riskLevel"] {
  const order: RoadInsight["riskLevel"][] = ["BAIXO", "MODERADO", "ALTO", "CRITICO"];
  return levels.sort((a, b) => order.indexOf(b) - order.indexOf(a))[0] ?? "BAIXO";
}

async function generateAiSummary(baseSummary: string, details: string): Promise<string> {
  if (!env.OPENAI_API_KEY) {
    return baseSummary;
  }

  try {
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      signal: AbortSignal.timeout(10_000),
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${env.OPENAI_API_KEY}`
      },
      body: JSON.stringify({
        model: env.OPENAI_MODEL,
        temperature: 0.2,
        messages: [
          {
            role: "system",
            content:
              "Você é um analista agroclimático do agronegócio brasileiro. Responda em português com até 2 frases objetivas e práticas para o produtor."
          },
          {
            role: "user",
            content: `Resumo base: ${baseSummary}\n\nContexto: ${details}\n\nRefine o resumo para planejamento agrícola, pecuário e de armazenagem.`
          }
        ]
      })
    });

    if (!response.ok) {
      return baseSummary;
    }

    const json = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    return json.choices?.[0]?.message?.content?.trim() || baseSummary;
  } catch {
    return baseSummary;
  }
}

export async function buildRoadInsight(
  current: WeatherCurrent,
  forecast: WeatherForecastHour[]
): Promise<{ insight: RoadInsight; alerts: AlertDescriptor[] }> {
  const next2h = forecast.slice(0, 2);
  const rain2h = next2h.reduce((sum, hour) => sum + hour.precipitationMm, 0);
  const rainRisk = describeRainRisk(rain2h);
  const coldRisk = describeColdRisk(forecast);

  const floodLevel: RoadInsight["riskLevel"] =
    rain2h >= 25 || (current.humidity >= 92 && rain2h >= 15)
      ? "CRITICO"
      : rain2h >= 15
        ? "ALTO"
        : rain2h >= 7
          ? "MODERADO"
          : "BAIXO";

  const floodRiskText =
    floodLevel === "CRITICO"
      ? "Risco muito alto de encharcamento, erosão e alagamento em áreas sensíveis."
      : floodLevel === "ALTO"
        ? "Risco alto de encharcamento em lavouras, baixadas e acessos rurais."
        : floodLevel === "MODERADO"
          ? "Atenção para acúmulo de água e restrição de entrada de máquinas."
          : "Sem indícios relevantes de encharcamento.";

  const trackCondition: RoadInsight["trackCondition"] =
    rain2h >= 20 || current.precipitationMm >= 12 ? "PERIGOSA" : rain2h >= 4 ? "MOLHADA" : "SECA";

  const visibilityLevel: RoadInsight["riskLevel"] =
    current.visibilityKm < 1.5
      ? "CRITICO"
      : current.visibilityKm < 3
        ? "ALTO"
        : current.visibilityKm < 5
          ? "MODERADO"
          : "BAIXO";

  const visibilityText =
    visibilityLevel === "CRITICO"
      ? "Visibilidade crítica; suspenda operações com máquinas em campo aberto."
      : visibilityLevel === "ALTO"
        ? "Visibilidade reduzida; redobre os cuidados com máquinas e deslocamentos rurais."
        : visibilityLevel === "MODERADO"
          ? "Visibilidade moderada; mantenha atenção nas operações de campo."
          : "Visibilidade adequada para atividades agropecuárias.";

  const bestWindow = forecast
    .slice(0, 6)
    .sort((a, b) => a.precipitationMm + a.windKmh * 0.2 - (b.precipitationMm + b.windKmh * 0.2))[0];

  const trafficSuggestion = bestWindow
    ? `Melhor janela para atividades a campo nas próximas horas: ${dayjs(bestWindow.timestamp).format("HH:mm")}, com precipitação estimada de ${bestWindow.precipitationMm.toFixed(1)} mm.`
    : "Sem janela agroclimática ideal definida para as próximas horas.";

  const riskLevel = pickRiskLevel([rainRisk.level, coldRisk.level, floodLevel, visibilityLevel]);
  const summaryBase = `${rainRisk.text} ${coldRisk.text} ${floodRiskText} Condição para atividade a campo: ${trackCondition.toLowerCase()}.`;

  const summary = await generateAiSummary(
    summaryBase,
    `Risco geral: ${riskLevel}. Visibilidade: ${current.visibilityKm} km. Vento: ${current.windKmh} km/h.`
  );

  const alerts: AlertDescriptor[] = [];

  if (coldRisk.level === "MODERADO" || coldRisk.level === "ALTO" || coldRisk.level === "CRITICO") {
    alerts.push({
      type: "FRIO",
      level: coldRisk.level,
      message: coldRisk.text
    });
  }

  if (rainRisk.level === "ALTO" || rainRisk.level === "CRITICO") {
    alerts.push({
      type: "CHUVA_INTENSA",
      level: rainRisk.level,
      message: rainRisk.text
    });
  }

  if (floodLevel === "ALTO" || floodLevel === "CRITICO") {
    alerts.push({
      type: "ALAGAMENTO",
      level: floodLevel,
      message: floodRiskText
    });
  }

  if (visibilityLevel === "ALTO" || visibilityLevel === "CRITICO") {
    alerts.push({
      type: "VISIBILIDADE",
      level: visibilityLevel,
      message: visibilityText
    });
  }

  if (current.windKmh >= 45) {
    alerts.push({
      type: "VENTO",
      level: current.windKmh >= 65 ? "CRITICO" : "ALTO",
      message: "Rajadas fortes detectadas; evite pulverização e operações com equipamentos sensíveis ao vento."
    });
  }

  return {
    insight: {
      riskLevel,
      rainRisk: rainRisk.text,
      coldRisk: coldRisk.text,
      floodRisk: floodRiskText,
      trackCondition,
      visibilityRisk: visibilityText,
      trafficWindowSuggestion: trafficSuggestion,
      summary
    },
    alerts
  };
}
