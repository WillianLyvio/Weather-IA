# AgroClima Brasil IA

Plataforma full-stack de inteligencia agroclimatica para o agronegocio brasileiro, com cobertura nacional, mapas interativos, previsao, alertas, risco de seca e queimadas e relatorios.

## 1. Arquitetura

- Monorepo com npm workspaces
- Frontend: Next.js 14 (`apps/web`)
- Backend: Node.js + Express + TypeScript (`apps/api`)
- Tipos compartilhados: `packages/shared`
- Banco: PostgreSQL + PostGIS
- Integracoes:
  - OpenWeatherMap
  - HG Brasil
  - Open-Meteo (previsao, qualidade do ar, historico)

## 2. Requisitos

- Node.js 20+ (recomendado)
- npm 9+
- Docker Desktop
- Windows PowerShell (para scripts locais de operacao)

O PostgreSQL do Docker fica acessível somente pela máquina local, em `127.0.0.1:55432`.
Defina uma senha aleatória em `POSTGRES_PASSWORD`; não use os valores ilustrativos dos arquivos de exemplo.

## 3. Estrutura de pastas

```text
.
|- apps/
|  |- api/
|  |- web/
|- packages/
|  |- shared/
|- infrastructure/
|  |- postgres/
|- scripts/
|  |- windows/
```

## 4. Variaveis de ambiente

### 4.1 API (`apps/api/.env`)

Crie a partir do exemplo:

```bash
copy apps\\api\\.env.example apps\\api\\.env
```

Campos principais:

- `NODE_ENV`
- `PORT`
- `DATABASE_URL`
- `JWT_SECRET`
- `JWT_EXPIRES_IN`
- `CORS_ORIGIN`
- `OPENWEATHER_API_KEY`
- `HGBRASIL_API_KEY`
- `OPENAI_API_KEY` (opcional)
- `OPENAI_MODEL`
- `CRON_ENABLED`
- `WEATHER_SYNC_CRON`
- `DEFAULT_ADMIN_EMAIL` (opcional)
- `DEFAULT_ADMIN_PASSWORD` (opcional)

### 4.2 WEB (`apps/web/.env.local`)

Crie a partir do exemplo:

```bash
copy apps\\web\\.env.example apps\\web\\.env.local
```

Campos principais:

- `NEXT_PUBLIC_API_URL`
- `NEXT_PUBLIC_MAPBOX_TOKEN`

## 5. Setup inicial (primeira execucao)

### 5.1 Instalar dependencias

```bash
npm install
```

### 5.2 Subir banco local

```bash
docker compose up -d
```

### 5.3 Aplicar schema/migracao

```bash
npm --workspace @nro-weather/api run db:migrate
```

### 5.4 Popular dados iniciais (seed)

```bash
npm --workspace @nro-weather/api run db:seed
```

### 5.5 Rodar em desenvolvimento

```bash
npm run dev
```

URLs locais:

- Web: `http://localhost:3000`
- API: `http://localhost:4000`
- Health: `http://localhost:4000/health`

## 6. Comandos principais

```bash
npm run dev
npm run build
npm run lint
npm --workspace @nro-weather/api run db:migrate
npm --workspace @nro-weather/api run db:seed
npm run weather:import:previous-month
```

## 7. Deploy local no Windows (sem VS Code)

### 7.1 Deploy completo local

Executa instalacao (opcional), build de producao, migracao e start em background:

```bash
npm run deploy:local
```

### 7.2 Iniciar sistema ja buildado

```bash
npm run start:local
```

### 7.3 Parar sistema

```bash
npm run stop:local
```

### 7.4 Autostart no login do Windows

Instalar:

```bash
npm run autostart:install
```

Remover:

```bash
npm run autostart:remove
```

Observacao: se nao houver permissao no Agendador do Windows, o sistema cria fallback automatico na pasta Startup do usuario.

### 7.5 Logs de producao local

- `.runtime/logs/api.out.log`
- `.runtime/logs/api.err.log`
- `.runtime/logs/web.out.log`
- `.runtime/logs/web.err.log`

## 8. Funcionalidades climaticas

- Clima em tempo real por coordenada, regiao e polo agropecuario
- Previsao horaria enriquecida com:
  - rajadas de vento
  - radiacao solar (GHI, direta, difusa, DNI)
  - temperatura do solo (0cm, 6cm, 18cm, 54cm)
  - umidade do solo, VPD e evapotranspiracao para seca/incendio
  - qualidade do ar (AQI US/EU, PM2.5, PM10 e poluentes)
- Previsao futura mensal com resumo de qualidade do ar
- Relatorios com enriquecimento via API historica:
  - vento e rajadas
  - radiacao solar
  - temperatura do solo por camadas
- Importacao persistente do historico Open-Meteo do mes anterior:
  - comando: `npm run weather:import:previous-month`
  - endpoint: `POST /api/weather/history/import-previous-month`
  - resumo: `GET /api/weather/history/previous-month/summary`
- Ranking de seca e risco de incendio:
  - endpoint: `GET /api/weather/drought-fire-risks?lookbackDays=30&limit=30`
  - exibicao: dashboard, secao "Locais com risco de seca e incendio"
- Mapa de risco de queimadas:
  - tela: `/mapa-risco-queimadas`
  - endpoint: `GET /api/weather/fire-risk-corridor?bufferKm=120&lookbackDays=30`
  - boletim PDF: `GET /api/weather/fire-risk-corridor/export/pdf?bufferKm=120&lookbackDays=30&segmentId={id}`
  - geometria: zonas agroclimaticas com raio configuravel em torno dos polos produtivos no PostGIS
  - cores: verde baixo, amarelo moderado, laranja alto, vermelho extremo
- Exportacao em PDF e Excel

## 9. Calculos de seca e risco de incendio

O sistema usa dados meteorologicos da Open-Meteo como insumos e calcula um indice agroclimatico proprio, de 0 a 100. Ele nao substitui laudo agronomico, ambiental ou o Fire Weather Index oficial; serve para priorizar regioes e polos que exigem atencao.

### 9.1 Insumos usados

- Temperatura do ar (`temperature_2m`)
- Umidade relativa (`relative_humidity_2m`)
- Precipitacao atual e acumulada (`precipitation`)
- Vento a 10m (`wind_speed_10m`)
- Radiacao solar (`shortwave_radiation`)
- Deficit de pressao de vapor, VPD (`vapour_pressure_deficit`)
- Evapotranspiracao de referencia (`et0_fao_evapotranspiration`)
- Umidade do solo (`soil_moisture_*`)
- Dias sem chuva relevante, considerando chuva relevante quando `precipitation_mm >= 0.5`

### 9.2 Normalizacoes

Todos os fatores viram uma escala de estresse de 0 a 100:

```text
scale(valor, minimo, maximo) = clamp(((valor - minimo) / (maximo - minimo)) * 100, 0, 100)
```

- Umidade do solo: a Open-Meteo retorna `m3/m3`; valores ate `1.2` sao convertidos para percentual com `valor * 100`.
- Se o VPD nao vier da API, o sistema estima:

```text
VPD_kPa = 0.6108 * exp((17.27 * temperaturaC) / (temperaturaC + 237.3)) * (1 - umidadeRelativa / 100)
```

- `soilDrynessStress = scale(35 - umidadeSoloPct, 0, 25)`
- `rainDeficitStress = scale(35 - chuva7DiasMm, 0, 35)`
- `noRainStress = scale(diasSemChuva, 0, 14)`
- `vpdStress = scale(VPD_kPa, 0.4, 2.4)`
- `et0Stress = scale(ET0_mm, 0.05, 0.55)`
- `temperatureStress = scale(temperaturaC, 24, 40)`
- `humidityStress = scale(70 - umidadeRelativa, 0, 55)`
- `windStress = scale(ventoKmh, 10, 45)`
- `radiationStress = scale(radiacaoWm2, 250, 850)`

### 9.3 Indice de seca

```text
seca =
  soilDrynessStress * 0.30 +
  rainDeficitStress * 0.25 +
  noRainStress * 0.20 +
  vpdStress * 0.15 +
  et0Stress * 0.10
```

### 9.4 Indice de risco de incendio

```text
alivioChuva = clamp(precipitacaoAtualMm * 12 + (probabilidadeChuva >= 70 ? 10 : 0), 0, 35)

incendio =
  seca * 0.35 +
  temperatureStress * 0.18 +
  humidityStress * 0.15 +
  windStress * 0.15 +
  vpdStress * 0.10 +
  radiationStress * 0.07 -
  alivioChuva
```

### 9.5 Classificacao

- `0 a 24.99`: BAIXO
- `25 a 49.99`: MODERADO
- `50 a 74.99`: ALTO
- `75 a 100`: CRITICO

No mapa de queimadas, a classificacao `CRITICO` e exibida como `EXTREMO` para alinhar com a legenda operacional:

- Verde: BAIXO
- Amarelo: MODERADO
- Laranja: ALTO
- Vermelho: EXTREMO

### 9.6 Mapa de risco de queimadas

O endpoint `/api/weather/fire-risk-corridor` gera zonas visuais de risco por regiao produtiva:

```sql
ST_Buffer(geom::geography, buffer_metros)::geometry
```

Com `bufferKm=120`, cada regiao recebe uma zona de influencia em torno dos polos de referencia. A cor e definida pelo polo associado com maior `fireRiskIndex` na janela consultada.

### 9.7 Fontes externas de referencia

- INPE Programa Queimadas Dados Abertos: focos de fogo, eventos ativos, area queimada e produtos de risco de fogo observados/previstos.
- Ibama Incendios Florestais: boletins e links de monitoramento de focos de queimadas.
- Cemaden MAP-Fire: referencia para gestao de risco e impactos de queimadas e incendios florestais.

Essas fontes sao usadas como referencias publicas e ficam expostas no retorno do mapa. A camada colorida usa o indice agroclimatico calculado com dados meteorologicos persistidos; focos e eventos do INPE podem ser adicionados como camada complementar.

## 10. Endpoints principais

- `POST /api/auth/login`
- `POST /api/auth/register`
- `GET /api/auth/me`
- `GET /api/road/points`
- `GET /api/road/segments`
- `GET /api/weather/point?lat={lat}&lon={lon}`
- `GET /api/weather/history`
- `GET /api/weather/drought-fire-risks?lookbackDays=30&limit=30`
- `GET /api/weather/fire-risk-corridor?bufferKm=0.2&lookbackDays=30`
- `GET /api/weather/fire-risk-corridor/export/pdf?bufferKm=0.2&lookbackDays=30&segmentId={id}`
- `GET /api/weather/rain-probability-alerts?thresholdPct=40&lookbackHours=12`
- `POST /api/weather/sync`
- `GET /api/forecast/monthly`
- `GET /api/reports`
- `GET /api/reports/export/pdf`
- `GET /api/reports/export/excel`

## 11. Troubleshooting rapido

### Docker nao sobe

- Abra o Docker Desktop
- Rode novamente: `docker compose up -d`

### Porta ocupada (3000 ou 4000)

- Pare servicos: `npm run stop:local`
- Inicie novamente: `npm run start:local`

### Erro de build

- Rode: `npm run build`
- Corrija o erro apontado e execute `npm run deploy:local` novamente

## 12. Seguranca e operacao

- Use `JWT_SECRET` forte
- O login usa cookie de sessão `HttpOnly`, com validade padrão de 15 minutos
- Usuários desativados e sessões revogadas são validados no banco a cada requisição
- Em acesso por rede ou produção, publique Web e API exclusivamente atrás de HTTPS
- Crie o primeiro administrador pelo seed local; o cadastro público inicial é desabilitado
- Nunca versionar `.env` com segredos reais
- Mantenha backups do banco
- Execute revisao periodica de dependencias (`npm audit`)

