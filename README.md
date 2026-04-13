# NRO Weather IA

Plataforma full-stack para monitoramento climático inteligente da BR-163 no Mato Grosso, com:

- mapa interativo por coordenadas;
- previsão em tempo real;
- insights de risco operacional;
- dashboard gerencial;
- relatórios com exportação PDF/Excel;
- autenticação JWT com perfis (`ADMIN`, `SUPERVISOR`, `VISUALIZADOR`).

## Stack

- Frontend: Next.js 14 + React + Tailwind + Mapbox + Recharts
- Backend: Node.js + Express + TypeScript + Zod + JWT
- Banco: PostgreSQL + PostGIS
- Integrações clima: OpenWeatherMap + HG Brasil (fallback)
- Jobs: `node-cron` para atualização periódica

## Estrutura

```text
.
├─ apps/
│  ├─ api/        # Backend REST + cron + relatórios
│  └─ web/        # Frontend Next.js
├─ packages/
│  └─ shared/     # Tipos compartilhados
├─ infrastructure/
│  └─ postgres/   # Scripts iniciais do banco
└─ docker-compose.yml
```

## Requisitos

- Node.js 20+ recomendado (o projeto funciona com 19.x, mas com warnings de engine)
- Docker + Docker Compose

## Setup rápido

1. Instale dependências:

```bash
npm install
```

2. Suba banco com PostGIS:

```bash
docker compose up -d
```

3. Configure variáveis:

- copie `apps/api/.env.example` para `apps/api/.env`
- copie `apps/web/.env.example` para `apps/web/.env.local`

4. Rode migração e seed:

```bash
npm --workspace @nro-weather/api run db:migrate
npm --workspace @nro-weather/api run db:seed
```

5. Inicie frontend + backend:

```bash
npm run dev

### Logo do sistema

Para usar a logo oficial no frontend, salve o arquivo em:

`apps/web/public/logo-nro-weather-ia.png`

O sistema carrega automaticamente essa imagem no login e no cabeçalho.
```

## Acessos e URLs

- Web: `http://localhost:3000`
- API: `http://localhost:4000`
- Health: `http://localhost:4000/health`

Usuário admin inicial:

- Este sistema não usa mais credenciais padrão fixas.
- O admin inicial será criado apenas se as variáveis `DEFAULT_ADMIN_EMAIL` e `DEFAULT_ADMIN_PASSWORD` estiverem definidas em `apps/api/.env`.

## Variáveis principais

### `apps/api/.env`

- `DATABASE_URL`
- `JWT_SECRET`
- `OPENWEATHER_API_KEY`
- `HGBRASIL_API_KEY`
- `OPENAI_API_KEY` (opcional)
- `CRON_ENABLED`
- `WEATHER_SYNC_CRON`

### `apps/web/.env.local`

- `NEXT_PUBLIC_API_URL`
- `NEXT_PUBLIC_MAPBOX_TOKEN`

## Funcionalidades implementadas

- Login JWT com RBAC por perfil
- Mapa da BR-163 com clique em qualquer ponto (lat/lon)
- Consulta climática automática por coordenada
- Histórico climático no PostGIS
- Insights automáticos:
  - risco de chuva intensa
  - risco de alagamento
  - condição da pista
  - visibilidade
  - sugestão de janela de tráfego
- Dashboard com KPIs, gráfico de chuva e pontos críticos
- Relatórios por filtro (período/evento/trecho) + exportações PDF/Excel
- Gestão de usuários (ADMIN)
- Cron de atualização periódica para pontos da BR-163
- Logs básicos no banco

## Scripts úteis

```bash
npm run dev
npm run build
npm run lint
npm --workspace @nro-weather/api run db:migrate
npm --workspace @nro-weather/api run db:seed
```

## Endpoints principais (API)

- `POST /api/auth/login`
- `POST /api/auth/register`
- `GET /api/auth/me`
- `GET /api/road/points`
- `GET /api/road/segments`
- `GET /api/weather/point?lat={lat}&lon={lon}`
- `GET /api/weather/history`
- `POST /api/weather/sync`
- `GET /api/dashboard/overview`
- `GET /api/reports`
- `GET /api/reports/export/pdf`
- `GET /api/reports/export/excel`
- `GET /api/users` (ADMIN)
- `POST /api/users` (ADMIN)
- `PATCH /api/users/:id` (ADMIN)

## Produção

- Frontend: deploy em Vercel, Netlify ou container Node.
- Backend: deploy em container Node com variáveis de ambiente.
- Banco: PostgreSQL gerenciado com extensão PostGIS habilitada.
- Recomendações:
  - usar Redis para cache de clima;
  - adicionar observabilidade (OpenTelemetry + dashboard logs);
  - criar filas para processamento assíncrono de alertas.
