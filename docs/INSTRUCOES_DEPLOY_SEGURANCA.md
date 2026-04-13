# NRO Weather IA - Guia de Instrucoes, Deploy e Seguranca

## 1) Objetivo
Este documento consolida como operar o projeto localmente, como publicar em producao e quais controles de seguranca devem ser aplicados antes de go-live.

## 2) Arquitetura atual do projeto
- Monorepo com `npm workspaces`.
- `apps/api`: API REST em Node.js + Express + TypeScript.
- `apps/web`: frontend em Next.js 14.
- `packages/shared`: tipos compartilhados entre API e Web.
- Banco: PostgreSQL com extensoes PostGIS e `pgcrypto`.
- Integracoes climaticas:
  - OpenWeatherMap
  - HG Brasil
  - Open-Meteo (fallback)
- Job agendado (cron): sincronizacao periodica de clima.

## 3) Instrucoes de setup e execucao (ambiente local)

### 3.1 Pre-requisitos
- Node.js 20+.
- Docker + Docker Compose.
- NPM (vem com Node).

### 3.2 Instalar dependencias
```bash
npm install
```

### 3.3 Subir banco local com PostGIS
```bash
docker compose up -d
```

### 3.4 Configurar variaveis de ambiente
API:
```bash
copy apps\api\.env.example apps\api\.env
```

WEB:
```bash
copy apps\web\.env.example apps\web\.env.local
```

Variaveis essenciais:
- API (`apps/api/.env`)
  - `DATABASE_URL`
  - `JWT_SECRET` (minimo 16 caracteres)
  - `JWT_EXPIRES_IN`
  - `CORS_ORIGIN` (lista separada por virgula)
  - `OPENWEATHER_API_KEY`
  - `HGBRASIL_API_KEY`
  - `OPENAI_API_KEY` (opcional)
  - `OPENAI_MODEL`
  - `CRON_ENABLED`
  - `WEATHER_SYNC_CRON`
- Web (`apps/web/.env.local`)
  - `NEXT_PUBLIC_API_URL`
  - `NEXT_PUBLIC_MAPBOX_TOKEN`

### 3.5 Migrar e popular banco
```bash
npm --workspace @nro-weather/api run db:migrate
npm --workspace @nro-weather/api run db:seed
```

### 3.6 Rodar API + Web em desenvolvimento
```bash
npm run dev
```

URLs locais:
- Web: `http://localhost:3000`
- API: `http://localhost:4000`
- Health check: `http://localhost:4000/health`

## 4) Deploy (producao)

## 4.1 Modelo recomendado
- Frontend (Next.js): Vercel, Netlify ou container Node dedicado.
- Backend (API): container/VM Node dedicado.
- Banco: PostgreSQL gerenciado com PostGIS habilitado.

Observacao importante:
- O repositorio possui `docker-compose.yml` para banco local, mas nao possui Dockerfile de API/Web pronto para producao.
- Se o deploy for containerizado completo, sera necessario criar Dockerfiles para `apps/api` e `apps/web`.

## 4.2 Pipeline de release (sugestao)
1. Instalar dependencias.
2. Executar lint e build.
3. Executar migracao no banco de producao.
4. Subir novas versoes de API e Web.
5. Validar health check da API e navegacao basica da Web.

Comandos base:
```bash
npm run lint
npm run build
npm --workspace @nro-weather/api run db:migrate
```

## 4.3 Start em producao (sem Docker)
API:
```bash
npm --workspace @nro-weather/api run build
npm --workspace @nro-weather/api run start
```

Web:
```bash
npm --workspace @nro-weather/web run build
npm --workspace @nro-weather/web run start
```

## 4.4 Requisitos obrigatorios de infraestrutura
- HTTPS/TLS terminado em proxy reverso (Nginx/ALB/Cloudflare).
- Segredos fora do repositorio (secret manager/variaveis protegidas no provedor).
- Backup automatico do PostgreSQL.
- Rotina de monitoramento de erro e disponibilidade.

## 5) Seguranca atual (o que ja existe no codigo)
- `helmet()` ativo na API com headers de seguranca robustos (CSP, HSTS, X-Frame-Options, etc.).
- CORS com allowlist via `CORS_ORIGIN`.
- Validacao de payload e query com Zod.
- Senhas com `bcrypt` (cost 12).
- Autenticacao JWT e autorizacao por perfil (`ADMIN`, `SUPERVISOR`, `VISUALIZADOR`).
- Queries SQL com parametros (`$1`, `$2`, ...), reduzindo risco de SQL injection.
- Middleware de erro com retorno generico para cliente.
- **[NOVO]** Rate limiting: máximo 5 tentativas de login por IP a cada 15 minutos.
- **[NOVO]** Rate limiting global: máximo 300 requisições por IP a cada 15 minutos.
- **[NOVO]** CSRF protection com tokens e validação em requisições POST/PUT/DELETE/PATCH.
- **[NOVO]** Cookies com SameSite=Strict e Secure.
- **[NOVO]** Mensagens de erro genéricas para prevenir enumeração de usuários.
- **[NOVO]** JWT expiration reduzida para 1 hora (era 12h).
- **[NOVO]** Credenciais do PostgreSQL removidas de valores padrão hardcoded.

## 6) Riscos identificados e acoes recomendadas (ATUALIZADOS - Abril 2026)

### 6.1 Critico ✅ RESOLVIDO
- **ANTES**: Credenciais padrao de admin estavam hardcoded no seed.
- **AGORA**: Senha do admin é gerada aleatoriamente no seed e exigida via `DEFAULT_ADMIN_PASSWORD` no `.env`.
- **Credenciais PostgreSQL**: Agora usam variáveis de ambiente com suporte a override.
- Verifique: `.env` da API tem `DEFAULT_ADMIN_PASSWORD` e `POSTGRES_PASSWORD` fortes.

### 6.2 Alto ✅ RESOLVIDO
- **ANTES**: Sem rate limiting em endpoints de autenticação.
- **AGORA**: Rate limiting implementado (5 tentativas/15min por IP).
- **Verificação**: Teste com curl: `for i in {1..10}; do curl -X POST http://localhost:4000/api/auth/login; done`
  - Na 6ª tentativa, deve receber status 429 (Too Many Requests).

### 6.3 Alto ✅ RESOLVIDO
- **ANTES**: Mensagens de erro revelavam se email existe ou senha estava errada.
- **AGORA**: Mensagem genérica: "Email ou senha inválidos."
- **Ação**: Verificar que ambas situações retornam a mesma mensagem.

### 6.4 Alto ✅ RESOLVIDO
- **ANTES**: JWT com expiração de 12 horas.
- **AGORA**: Reduzido para 1 hora.
- **Benefício**: Reduz a janela de comprometimento em caso de token roubado.
- **Melhoria Futura**: Implementar refresh tokens para melhor UX.

### 6.5 Medio
- **ANTES**: Token JWT armazenado em `localStorage` (apps/web).
- **AGORA**: Implementado CSRF token validation.
- **Próxima Ação**: Migrar JWT para cookie `HttpOnly + Secure + SameSite=Strict` na próxima iteração.
  - Isso reduzirá significativamente o risco de XSS.

### 6.6 Medio ✅ RESOLVIDO  
- **ANTES**: Helmet com configuração padrão/minimalista.
- **AGORA**: Helmet com CSP (Content Security Policy), HSTS, frameGuard, etc.
- Verificação: `curl -I http://localhost:4000/health`
  - Deve incluir headers: `Strict-Transport-Security`, `Content-Security-Policy`, `X-Content-Type-Options`, etc.

### 6.7 Medio
- **Endpoint de registro permite bootstrap**: Quando banco está vazio, qualquer um pode criar admin.
- **Ação recomendada**:
  - Limitar bootstrap a uma janela de 30 minutos após primeira inicialização.
  - Adicionar flag no banco: `is_initialized BOOLEAN DEFAULT FALSE`.
  - Se já inicializado, exigir token válido de ADMIN para criar novos usuários (já implementado).

### 6.8 Operacional
- **ANTES**: Falta observabilidade de segurança.
- **AGORA**: Logging básico de erros no sistema.
- **Próximas Ações**:
  - Implementar logging de tentativas de login falhadas.
  - Alertar se múltiplas tentativas de força bruta forem detectadas.
  - Integrar com solução de SIEM (Security Information & Event Management).

## 7) GUIA DETALHADO DE DEPLOY SEGURO EM PRODUÇÃO

### 7.1 Preparação de Secrets e Variáveis de Ambiente

#### API (.env em produção)
```bash
# ⚠️ CRÍTICO: Cada um desses valores DEVE ser único, forte e armazenado em secret manager

NODE_ENV=production
PORT=4000

# Banco de dados - ALTERAR CREDENCIAIS
DATABASE_URL=postgresql://nro_user:SenhaForteAqui123!@seu-postgres.example.com:5432/nro_weather
POSTGRES_USER=nro_user
POSTGRES_PASSWORD=SenhaForteAqui123!

# JWT - Gerar novo secret forte (mínimo 32 caracteres)
# Comando: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
JWT_SECRET=seu_secret_muito_longo_e_aleatorio_minimum_32_chars_aqui
JWT_EXPIRES_IN=1h

# CORS - Apenas domínios legítimos
CORS_ORIGIN=https://seu-dominio.com.br,https://app.seu-dominio.com.br

# Provedores climáticos - Usar credenciais protegidas
OPENWEATHER_API_KEY=sua_chave_openweather_real
HGBRASIL_API_KEY=sua_chave_hgbrasil_real
OPENAI_API_KEY=sua_chave_openai_real
OPENAI_MODEL=gpt-4o-mini

# Admin inicial (após seed, REMOVER ou desabilitar)
DEFAULT_ADMIN_EMAIL=admin@seu-dominio.com.br
DEFAULT_ADMIN_PASSWORD=SenhaForteParaFirstLogin123!

# Cron
CRON_ENABLED=true
WEATHER_SYNC_CRON=0 */6 * * * (sincronia a cada 6 horas)
```

#### Web (.env.local em produção)
```bash
NEXT_PUBLIC_API_URL=https://api.seu-dominio.com.br/api
NEXT_PUBLIC_MAPBOX_TOKEN=seu_token_mapbox_real
```

### 7.2 Infraestrutura de Produção Recomendada

#### Arquitetura Sugerida:
```
Internet
   ↓
[Cloudflare / WAF]  ← Termina HTTPS, ativa WAF contra DDoS/SQLi
   ↓
[Nginx Reverse Proxy] ← Redireciona HTTP→HTTPS, limita upload
   ↓
[Node.js API em container]  ← Roda em subnet privada
   ↓
[PostgreSQL com PostGIS] ← Subnet privada, backups diários
   ↓
[S3/Blob Storage] ← Para PDFs e arquivos
```

#### Requisitos de Rede:
- **API deve estar em subnet privada** (acesso apenas via reverse proxy).
- **Banco em subnet privada** (acesso apenas da API).
- **Apenas HTTPS exposto** (porta 443, 80 redireciona para 443).
- **WAF (Web Application Firewall)** ativo contra:
  - SQL Injection
  - XSS
  - DDoS
  - Bots

### 7.3 Hardening de Containers (se usando Docker)

#### Dockerfile.api recomendado:
```dockerfile
FROM node:20-alpine

# Não rodar como root
RUN addgroup -g 1001 -S nodejs
RUN adduser -S nodejs -u 1001

# Copiar apenas dependências
COPY apps/api/package*.json ./
RUN npm ci --production

# Copiar código
COPY apps/api/dist ./dist

# Trocar proprietário
RUN chown -R nodejs:nodejs /app

USER nodejs

ENV NODE_ENV=production
EXPOSE 4000

CMD ["node", "dist/index.js"]
```

#### Docker Compose com secrets (NÃO para produção, apenas exemplo):
```yaml
version: '3.9'
secrets:
  db_password:
    external: true  # Armazenar em Docker Secrets ou similar
  jwt_secret:
    external: true

services:
  postgres:
    environment:
      POSTGRES_PASSWORD_FILE: /run/secrets/db_password
  api:
    environment:
      DATABASE_URL_FILE: /run/secrets/database_url
      JWT_SECRET_FILE: /run/secrets/jwt_secret
```

### 7.4 Hardening do PostgreSQL

```sql
-- Conectar como superuser
psql -U postgres

-- Criar usuário dedicado (não usar 'postgres' em produção)
CREATE USER nro_user WITH PASSWORD 'SenhaForte123!';

-- Criar banco
CREATE DATABASE nro_weather OWNER nro_user;

-- Limitar permissões
REVOKE ALL ON DATABASE nro_weather FROM PUBLIC;
GRANT CONNECT ON DATABASE nro_weather TO nro_user;
GRANT USAGE ON SCHEMA public TO nro_user;
GRANT CREATE ON SCHEMA public TO nro_user;

-- Habilitar extensões necessárias
\c nro_weather
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Configurar pg_hba.conf para exigir SSL:
# TYPE  DATABASE        USER            ADDRESS                 METHOD
hostssl    nro_weather    nro_user    0.0.0.0/0               md5

-- Requer certificados SSL válidos
```

### 7.5 Nginx Reverse Proxy Seguro

```nginx
# /etc/nginx/sites-available/nro-api
upstream api_backend {
    server 10.0.1.10:4000 max_fails=3 fail_timeout=30s;
    keepalive 32;
}

server {
    listen 80;
    server_name api.seu-dominio.com.br;
    return 301 https://$server_name$request_uri;  # Força HTTPS
}

server {
    listen 443 ssl http2;
    server_name api.seu-dominio.com.br;

    # Certificados SSL (Let's Encrypt via Certbot)
    ssl_certificate /etc/letsencrypt/live/api.seu-dominio.com.br/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/api.seu-dominio.com.br/privkey.pem;

    # Configuração SSL forte
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_ciphers HIGH:!aNULL:!MD5;
    ssl_prefer_server_ciphers on;
    ssl_session_cache shared:SSL:10m;
    ssl_session_timeout 10m;

    # Security headers
    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-XSS-Protection "1; mode=block" always;

    # Rate limiting no Nginx (layer anterior)
    limit_req_zone $binary_remote_addr zone=api_limit:10m rate=10r/s;
    limit_req zone=api_limit burst=20 nodelay;

    # Limita upload
    client_max_body_size 2m;

    # Proxy para Node.js
    location / {
        proxy_pass http://api_backend;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Forwarded-Host $server_name;
        proxy_read_timeout 90s;
    }

    # Bloqueia acesso a arquivos sensíveis
    location ~ /\. {
        deny all;
        access_log off;
        log_not_found off;
    }
}
```

### 7.6 Monitoramento e Logging

#### Integração com ELK Stack (Elasticsearch, Logstash, Kibana):
```javascript
// src/config/logger.ts
import winston from 'winston';

const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: winston.format.json(),
  transports: [
    new winston.transports.Console(),
    new winston.transports.File({ filename: 'error.log', level: 'error' }),
    new winston.transports.File({ filename: 'combined.log' })
  ]
});

// Para ELK:
// new winston.transports.Http({
//   host: 'seu-logstash.com.br',
//   port: 8080
// })
```

#### Alertas Recomendados:
- Mais de 10 erros 5xx em 5 minutos
- Mais de 100 requisições com status 429 (rate limit atingido)
- Taxa de erro de autenticação > 20%
- Tempo de resposta média > 1000ms
- Banco de dados com < 10% espaço livre

### 7.7 Backup e Disaster Recovery

```bash
# Backup automático diário (cron job)
# /etc/cron.daily/backup-nro-db

#!/bin/bash
BACKUP_DIR="/backups/nro-weather"
TIMESTAMP=$(date +%Y%m%d_%H%M%S)
DB_USER="nro_user"
DB_NAME="nro_weather"
DB_HOST="seu-postgres.example.com"

# Full backup
pg_dump -h $DB_HOST -U $DB_USER -d $DB_NAME | gzip > "$BACKUP_DIR/full_$TIMESTAMP.sql.gz"

# Enviar para S3
aws s3 cp "$BACKUP_DIR/full_$TIMESTAMP.sql.gz" s3://seu-bucket-backups/nro-weather/

# Manter apenas últimos 30 dias lokalmente
find $BACKUP_DIR -name "*.sql.gz" -mtime +30 -delete

# Testar restauração (semanal)
# Restaurar em banco de staging e rodar smoke tests
```

### 7.8 Teste de Segurança Pré-Deploy

```bash
#!/bin/bash
# security-check.sh

echo "🔐 Rodando verificações de segurança..."

# 1. Verificar se variáveis obrigatórias estão definidas
for var in JWT_SECRET POSTGRES_PASSWORD DATABASE_URL CORS_ORIGIN; do
  if [ -z "${!var}" ]; then
    echo "❌ Variável $var não está definida!"
    exit 1
  fi
done

# 2. Verificar força do JWT_SECRET
if [ ${#JWT_SECRET} -lt 32 ]; then
  echo "❌ JWT_SECRET muito fraco! Deve ter no mínimo 32 caracteres."
  exit 1
fi

# 3. Verificar se está em HTTPS em produção
if [ "$NODE_ENV" = "production" ]; then
  if ! curl -s -I https://api.seu-dominio.com.br | grep -q "Strict-Transport-Security"; then
    echo "❌ HSTS header não encontrado! Ativar HTTPS obrigatório."
    exit 1
  fi
fi

# 4. Testar rate limiting
echo "Testando rate limiting..."
for i in {1..10}; do
  curl -s -X POST http://localhost:4000/api/auth/login \
    -H "Content-Type: application/json" \
    -d '{"email":"test@test.com","password":"test"}' \
    -w "Status: %{http_code}\n" | grep -q "429" && echo "✅ Rate limiting funcionando"
done

# 5. Verificar headers de segurança
echo "Verificando headers..."
curl -I http://localhost:4000/health | grep -E "Strict-Transport-Security|Content-Security-Policy" || \
  echo "⚠️  Ativar headers de segurança via proxy"

echo "✅ Verificações concluídas!"
```

### 7.9 Checklist Final Pré-Deploy

```markdown
## SEGURANÇA - CHECK-IN FINAL

**Variáveis de Ambiente:**
- [ ] JWT_SECRET é único, >= 32 caracteres, armazenado em secret manager
- [ ] POSTGRES_PASSWORD alterada (não é 'postgres')
- [ ] DATABASE_URL aponta para banco em produção
- [ ] CORS_ORIGIN contém APENAS domínios legítimos
- [ ] DEFAULT_ADMIN_PASSWORD está forte E será removido após seed
- [ ] NODE_ENV=production em produção

**Infraestrutura:**
- [ ] HTTPS/TLS ativado (certificado válido)
- [ ] WAF ativado (Cloudflare, AWS WAF, etc.)
- [ ] API em subnet privada
- [ ] Banco em subnet privada com backups diários
- [ ] Reverse proxy (Nginx/ALB) com rate limiting
- [ ] Firewall configurado

**Código/Aplicação:**
- [ ] npm audit sem vulnerabilidades críticas
- [ ] Rate limiting testado (5 falhas de login = bloqueio)
- [ ] CSRF tokens funcionando
- [ ] Headers de segurança presentes (helmet ativo)
- [ ] Logs centralizados ativados
- [ ] Monitoramento e alertas configurados

**Banco de Dados:**
- [ ] Backup automático testado
- [ ] Plano de restauração testado
- [ ] Usuário 'postgres' não pode acessar via rede
- [ ] Conexões SSL obrigatórias no pg_hba.conf

**Pós-Deploy:**
- [ ] Health check da API respondendo
- [ ] Login funcionando (com senha não-padrão)
- [ ] CORS permissão funcionando
- [ ] Geração de JWT funcionando
- [ ] Rate limiting respondendo com 429 após limite
```

## 7) Checklist minimo para go-live
- [ ] `JWT_SECRET` forte e exclusivo por ambiente.
- [ ] Chaves reais dos provedores climaticos configuradas via secret manager.
- [ ] Credenciais padrao removidas do frontend e trocadas no banco.
- [ ] Rate limiting ativo nas rotas de auth.
- [ ] HTTPS forcado em producao.
- [ ] CORS restrito aos dominios oficiais.
- [ ] Backup/restauracao de banco testados.
- [ ] Health check e monitoramento com alertas configurados.

## 8) Operacao continua (pos deploy)
- Executar revisao mensal de dependencias e vulnerabilidades.
- Auditar acessos administrativos e alteracoes de perfil de usuario.
- Revisar volume de logs e politicas de retencao.
- Testar fluxo de recovery (backup + restore) periodicamente.
