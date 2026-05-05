# NRO Weather IA

Plataforma full-stack para monitoramento climatico da BR-163 (MT), com mapa interativo, previsao, insights operacionais e relatorios.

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

- Clima em tempo real por coordenada e por eixo da rodovia
- Previsao horaria enriquecida com:
  - rajadas de vento
  - radiacao solar (GHI, direta, difusa, DNI)
  - temperatura do solo (0cm, 6cm, 18cm, 54cm)
  - qualidade do ar (AQI US/EU, PM2.5, PM10 e poluentes)
- Previsao futura mensal com resumo de qualidade do ar
- Relatorios com enriquecimento via API historica:
  - vento e rajadas
  - radiacao solar
  - temperatura do solo por camadas
- Exportacao em PDF e Excel

## 9. Endpoints principais

- `POST /api/auth/login`
- `POST /api/auth/register`
- `GET /api/auth/me`
- `GET /api/road/points`
- `GET /api/road/segments`
- `GET /api/weather/point?lat={lat}&lon={lon}`
- `GET /api/weather/history`
- `POST /api/weather/sync`
- `GET /api/forecast/monthly`
- `GET /api/reports`
- `GET /api/reports/export/pdf`
- `GET /api/reports/export/excel`

## 10. Troubleshooting rapido

### Docker nao sobe

- Abra o Docker Desktop
- Rode novamente: `docker compose up -d`

### Porta ocupada (3000 ou 4000)

- Pare servicos: `npm run stop:local`
- Inicie novamente: `npm run start:local`

### Erro de build

- Rode: `npm run build`
- Corrija o erro apontado e execute `npm run deploy:local` novamente

## 11. Seguranca e operacao

- Use `JWT_SECRET` forte
- Nunca versionar `.env` com segredos reais
- Mantenha backups do banco
- Execute revisao periodica de dependencias (`npm audit`)

