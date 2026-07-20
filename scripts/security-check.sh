#!/usr/bin/env bash

# 🔐 Script de Verificação de Segurança - AgroClima Brasil IA
# Execute este script antes de fazer deploy em produção
# Uso: ./security-check.sh [environment] [api_url]
# Exemplo: ./security-check.sh production https://api.seu-dominio.com.br

set -e

ENVIRONMENT=${1:-development}
API_URL=${2:-http://localhost:4000}
TESTS_PASSED=0
TESTS_FAILED=0

# Cores para output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

print_header() {
  echo -e "\n${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
  echo -e "${BLUE}$1${NC}"
  echo -e "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}\n"
}

test_pass() {
  echo -e "${GREEN}✅ PASS${NC}: $1"
  ((TESTS_PASSED++))
}

test_fail() {
  echo -e "${RED}❌ FAIL${NC}: $1"
  ((TESTS_FAILED++))
}

test_warn() {
  echo -e "${YELLOW}⚠️ WARN${NC}: $1"
}

print_header "🔐 AgroClima Brasil IA - Security Check"
echo "Environment: ${ENVIRONMENT}"
echo "API URL: ${API_URL}"
echo ""

# ============================================================================
# 1. VERIFICAÇÕES DE VARIÁVEIS DE AMBIENTE
# ============================================================================

print_header "1️⃣  Variáveis de Ambiente"

if [ "$ENVIRONMENT" = "production" ]; then
  
  # Verificar se .env.production existe
  if [ -f apps/api/.env.production ]; then
    # Lê o .env.production sem exportar (apenas para verificação)
    source <(cat apps/api/.env.production | sed 's/^/TEST_/' )
    
    # 1.1 JWT_SECRET
    if [ -z "$TEST_JWT_SECRET" ]; then
      test_fail "JWT_SECRET não definido em .env.production"
    elif [ ${#TEST_JWT_SECRET} -lt 32 ]; then
      test_fail "JWT_SECRET muito fraco (${#TEST_JWT_SECRET} chars, mínimo 32)"
    else
      test_pass "JWT_SECRET forte (${#TEST_JWT_SECRET} caracteres)"
    fi
    
    # 1.2 POSTGRES_PASSWORD
    if [ "$TEST_POSTGRES_PASSWORD" = "postgres" ]; then
      test_fail "POSTGRES_PASSWORD ainda é a padrão 'postgres'"
    elif [ -z "$TEST_POSTGRES_PASSWORD" ]; then
      test_fail "POSTGRES_PASSWORD não definido"
    else
      test_pass "POSTGRES_PASSWORD foi alterado"
    fi
    
    # 1.3 NODE_ENV
    if [ "$TEST_NODE_ENV" != "production" ]; then
      test_fail "NODE_ENV não está como 'production' (é: $TEST_NODE_ENV)"
    else
      test_pass "NODE_ENV está como 'production'"
    fi
    
    # 1.4 CORS_ORIGIN
    if [ -z "$TEST_CORS_ORIGIN" ]; then
      test_fail "CORS_ORIGIN não definido"
    elif [[ "$TEST_CORS_ORIGIN" == *"localhost"* ]] || [[ "$TEST_CORS_ORIGIN" == *"127.0.0.1"* ]]; then
      test_fail "CORS_ORIGIN contém localhost (não deve estar em produção)"
    else
      test_pass "CORS_ORIGIN configurado para produção"
    fi
    
  else
    test_fail ".env.production não existe"
  fi
  
else
  test_warn "Pulando verificações de produção (environment = $ENVIRONMENT)"
fi

# ============================================================================
# 2. VERIFICAÇÕES DE HEADERS HTTP
# ============================================================================

print_header "2️⃣  Headers de Segurança HTTP"

HEADERS=$(curl -s -I "$API_URL/health" 2>/dev/null || echo "")

if [ -z "$HEADERS" ]; then
  test_fail "Não foi possível conectar à API em $API_URL"
else
  
  # 2.1 Strict-Transport-Security (HSTS)
  if echo "$HEADERS" | grep -qi "Strict-Transport-Security"; then
    test_pass "Header Strict-Transport-Security (HSTS) presente"
  else
    test_warn "Header Strict-Transport-Security (HSTS) não encontrado (esperado em produção)"
  fi
  
  # 2.2 Content-Security-Policy
  if echo "$HEADERS" | grep -qi "Content-Security-Policy"; then
    test_pass "Header Content-Security-Policy (CSP) presente"
  else
    test_warn "Header Content-Security-Policy (CSP) não encontrado"
  fi
  
  # 2.3 X-Frame-Options
  if echo "$HEADERS" | grep -qi "X-Frame-Options"; then
    test_pass "Header X-Frame-Options presente (clickjacking protection)"
  else
    test_warn "Header X-Frame-Options não encontrado"
  fi
  
  # 2.4 X-Content-Type-Options
  if echo "$HEADERS" | grep -qi "X-Content-Type-Options"; then
    test_pass "Header X-Content-Type-Options (nosniff) presente"
  else
    test_warn "Header X-Content-Type-Options não encontrado"
  fi
  
  # 2.5 X-XSS-Protection
  if echo "$HEADERS" | grep -qi "X-XSS-Protection"; then
    test_pass "Header X-XSS-Protection presente"
  else
    test_warn "Header X-XSS-Protection não encontrado"
  fi
  
fi

# ============================================================================
# 3. VERIFICAÇÕES DE RATE LIMITING
# ============================================================================

print_header "3️⃣  Rate Limiting"

echo "Testando rate limiting em /api/auth/login..."

RATE_LIMITED=false
for i in {1..10}; do
  RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "$API_URL/api/auth/login" \
    -H "Content-Type: application/json" \
    -d '{"email":"test@example.com","password":"test"}' 2>/dev/null)
  
  HTTP_CODE=$(echo "$RESPONSE" | tail -1)
  
  if [ "$HTTP_CODE" = "429" ]; then
    RATE_LIMITED=true
    test_pass "Rate limiting ativado (código 429 após $i tentativas)"
    break
  fi
done

if [ "$RATE_LIMITED" = false ]; then
  test_warn "Rate limiting pode não estar funcionando (não recebeu 429 em 10 tentativas)"
fi

# ============================================================================
# 4. VERIFICAÇÕES DE AUTENTICAÇÃO
# ============================================================================

print_header "4️⃣  Autenticação"

# 4.1 Endpoint /health acessível
HEALTH_STATUS=$(curl -s -o /dev/null -w "%{http_code}" "$API_URL/health" 2>/dev/null)
if [ "$HEALTH_STATUS" = "200" ]; then
  test_pass "Health check respondendo corretamente (${HEALTH_STATUS})"
else
  test_fail "Health check não respondendo (${HEALTH_STATUS})"
fi

# 4.2 Mensagens genéricas de erro
LOGIN_ERROR=$(curl -s -X POST "$API_URL/api/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"email":"nonexistent@example.com","password":"wrongpassword"}' 2>/dev/null)

if echo "$LOGIN_ERROR" | grep -qi '"message":"Email ou senha inválidos"'; then
  test_pass "Mensagens de erro genéricas implementadas"
else
  test_warn "Mensagem de erro pode estar revelando informações (esperado: 'Email ou senha inválidos')"
fi

# ============================================================================
# 5. VERIFICAÇÕES DE DEPENDÊNCIAS
# ============================================================================

print_header "5️⃣  Dependências e Vulnerabilidades"

cd apps/api

# 5.1 npm audit
if command -v npm &> /dev/null; then
  AUDIT_RESULT=$(npm audit 2>&1 || true)
  
  if echo "$AUDIT_RESULT" | grep -qi "found 0 vulnerabilities"; then
    test_pass "npm audit: Nenhuma vulnerabilidade encontrada"
  else
    VULN_COUNT=$(echo "$AUDIT_RESULT" | grep -oP '(?<=found )\d+(?= vulnerabilities)' || echo "?")
    test_warn "npm audit: Encontradas vulnerabilidades (run 'npm audit' para detalhes)"
  fi
else
  test_warn "npm não encontrado no PATH"
fi

cd - > /dev/null

# ============================================================================
# 6. VERIFICAÇÕES DE ARQUIVO .env
# ============================================================================

print_header "6️⃣  Arquivo .env"

# 6.1 Verificar se .env não está no git (deve estar em .gitignore)
if grep -q "\.env" .gitignore; then
  test_pass ".env está em .gitignore"
else
  test_fail ".env NÃO está em .gitignore (risco de exposição)"
fi

# 6.2 Verificar se há arquivos .env no git
if git ls-files | grep -q "\.env"; then
  test_fail "Arquivos .env encontrados no repositório git (REMOVER IMEDIATAMENTE!)"
else
  test_pass "Nenhum arquivo .env no repositório git"
fi

# ============================================================================
# RESUMO FINAL
# ============================================================================

print_header "📊 Resumo Final"

TOTAL=$((TESTS_PASSED + TESTS_FAILED))
PERCENTAGE=$((TESTS_PASSED * 100 / TOTAL))

echo "✅ Testes Passados: $TESTS_PASSED"
echo "❌ Testes Falhados: $TESTS_FAILED"
echo "📊 Taxa de Sucesso: ${PERCENTAGE}%"
echo ""

if [ $TESTS_FAILED -eq 0 ]; then
  echo -e "${GREEN}🎉 TUDO BEM! Pronto para deploy em produção.${NC}"
  exit 0
elif [ $TESTS_FAILED -le 2 ]; then
  echo -e "${YELLOW}⚠️  ATENÇÃO: Alguns avisos (⚠️) detectados. Revisar antes de produção.${NC}"
  exit 0
else
  echo -e "${RED}🛑 FALHA: Problemas críticos detectados. Corrigir antes de deploy.${NC}"
  exit 1
fi
