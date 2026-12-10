# Rota Fit — Regras do Projeto e Design System

Guia de referência rápida para manter consistência visual, arquitetural e de tipagem em todos os próximos passos do **Rota Fit**.

---

## 1. Stack e Arquitetura

- **Framework:** Next.js (App Router) + TypeScript + Tailwind CSS + Lucide React (`lucide-react`).
- **Mobile-first responsivo:**
  - Celular: ocupa `100%` da largura.
  - Desktop: centralizado em `AppShell` (`max-w-md mx-auto min-h-screen shadow-xl`) sobre fundo neutro `#E5ECE8`.
- **Persistência (fase atual):**
  - Camada assíncrona única em `src/services/database.ts` usando `localStorage` (`rota_fit_db_v1`) com seed realista em português do Brasil.
  - **Regra de ouro:** Telas e componentes **nunca** acessam `localStorage` diretamente; sempre chamam as funções assíncronas de `src/services/database.ts` para permitir a troca futura pelo Supabase alterando apenas esse arquivo.
  - Reset de dados de teste disponível via ícone de configurações no topo da Agenda (`SettingsModal` -> `resetDatabase()`).
- **Fora de escopo nesta fase:** Supabase, autenticação/login e Service Worker/cache PWA (apenas `public/manifest.json` e `viewport` estão preparados).

---

## 2. Identidade Visual e Paleta Tailwind

Estilo minimalista, limpo, **fintech de bem-estar**, com bastante respiro (`whitespace`), sem bordas pesadas, tipografia **Inter** e números sempre com `tabular-nums`.

| Função | Nome | Hex | Token Tailwind |
| --- | --- | --- | --- |
| Fundo geral do app | Canvas | `#F1F5F3` | `bg-canvas` |
| Cards principais | Surface | `#FFFFFF` | `bg-surface` (`rounded-2xl shadow-card`) |
| Destaque / Hero / Botão primário | Verde Floresta | `#123B2D` | `bg-forest`, `text-forest` |
| Acento / Hover primário / Texto ativo | Esmeralda | `#1C6B51` | `bg-emerald-brand`, `text-emerald-brand` |
| Seleção ativa / Badge positivo / Botão secundário | Menta Suave | `#E8F3EE` | `bg-mint-soft`, `border-mint-border` |
| Alertas suaves / Pendências / Vagas / Deslocamento | Areia Quente | `#FDF3E3` | `bg-sand-warm`, `border-sand-border` |
| Ícones e textos de alerta/deslocamento | Âmbar | `#D98A2B` | `text-amber-brand`, `text-amber-dark` |
| Texto principal | Ink Primary | `#10241D` | `text-ink-primary` |
| Texto secundário | Ink Secondary | `#4B6158` | `text-ink-secondary` |
| Texto auxiliar / inativo | Ink Muted | `#7A8F86` | `text-ink-muted` |

Sombras configuradas: `shadow-card`, `shadow-card-hover`, `shadow-nav`, `shadow-hero`.

---

## 3. Componentes Base (`src/components/ui` e `src/components/layout`)

Importe os primitivos de UI via `@/components/ui`:

- **`Card`**: `variant?: "default" | "hero" | "soft" | "warm"`, `padding?: "none" | "sm" | "md" | "lg"`, `interactive?: boolean`.
- **`Badge`**: `variant?: "positive" | "warning" | "neutral" | "forest"`, `icon?: ReactNode`.
- **`Button`**: `variant?: "primary" | "secondary" | "warm" | "ghost"`, `size?: "sm" | "md" | "lg"`, `fullWidth?: boolean`, `leftIcon?: ReactNode`.
- **`Modal`**: `open`, `onClose`, `title`, `subtitle?`, `children` (bottom-sheet no mobile, fecha com ESC ou clique no backdrop).
- **`BottomNav`**: barra inferior fixa com 4 abas:
  1. `Agenda` (`/`)
  2. `Encaixe` (`/encaixe`)
  3. `Financeiro` (`/financeiro`)
  4. `Alunos` (`/alunos`)
- **`AppShell`**: wrapper global já aplicado em `src/app/layout.tsx`.

---

## 4. Modelagem de Dados (`src/types/index.ts`)

1. **`Local`**: `id`, `nome`, `endereco`, `latitude`, `longitude`, `tipoTaxa` (`'nenhuma' | 'fixa_mensal' | 'por_aluno' | 'por_aula'`), `valorTaxa`.
2. **`Aluno`**: `id`, `nome`, `fotoUrl?`, `whatsapp`, `localPadraoId`, `tipoPlano` (`'hora_avulsa' | 'pacote' | 'mensalidade'`), `valorPlano`, `aulasNoPacote?`, `diaVencimento`, `regraCancelamentoHoras`, `creditosReposicao`, `status` (`'ativo' | 'inativo'`), `observacoesGerais?`.
3. **`Aula`**: `id`, `alunoId`, `localId`, `dataHoraInicio`, `duracaoMinutos`, `status` (`'agendada' | 'realizada' | 'falta_cobrada' | 'falta_repor' | 'cancelada_personal'`), `observacoes`, `confirmacaoEnviadaEm?`, `alunoConfirmou?`.
4. **`Pagamento`**: `id`, `alunoId`, `competenciaMes`, `valor`, `dataVencimento`, `dataPagamento?`, `status` (`'pago' | 'pendente' | 'atrasado'`), `formaPagamento?`, `ultimoEnvioCobranca?`.
5. **`ConfiguracoesPersonal`**: `nomePersonal`, `chavePix`, `custoKmDeslocamento` (padrão `1.20`), `velocidadeMediaUrbana` (padrão `25`), `googleMapsApiKey?`, `diasTrabalho`, `horarioInicioExpediente`, `horarioFimExpediente`, `metaHorasDiarias`, `blocosRotina` (`BlocoRotina[]`).
6. **`BloqueioHorario`**: `id`, `titulo`, `dataHoraInicio`, `duracaoMinutos`, `observacoes?`.
7. **`BlocoRotina`**: `id`, `titulo`, `categoria` (`'almoco' | 'familia' | 'descanso' | 'outro'`), `diasSemana`, `horaInicio`, `horaFim`, `ativo`.

---

## 5. Serviços Assíncronos (`src/services/database.ts`)

- **Locais:** `getLocais()`, `getLocalById(id)`, `saveLocal(local)`, `deleteLocal(id)`
- **Alunos:** `getAlunos()`, `getAlunoById(id)`, `saveAluno(aluno)`, `deleteAluno(id)`, `ajustarCreditosReposicao(alunoId, delta)`, `atualizarObservacoesGeraisAluno(alunoId, observacoesGerais)`
- **Aulas:** `getAulas(filtro?)`, `saveAula(aula)`, `saveAulas(aulas)`, `deleteAula(id)`, `registrarCheckin(aulaId, novoStatus, observacoes?)`, `confirmarEncaixeReposicao(novaAula)`, `registrarConfirmacaoEnviada(aulaId)`, `alternarAlunoConfirmou(aulaId, confirmou)`
- **Bloqueios:** `getBloqueios(filtro?)`, `saveBloqueio(bloqueio)`, `deleteBloqueio(id)`
- **Pagamentos:** `getPagamentos(competenciaMes?)`, `savePagamento(pagamento)`, `registrarPagamento(pagamentoId, formaPagamento)`, `registrarEnvioCobranca(pagamentoId)`, `gerarCobrancasDoMes(competenciaMes)`
- **Configurações e seed:** `getConfiguracoes()`, `saveConfiguracoes(config)`, `resetDatabase()`
- **Evento reativo local:** `DB_UPDATED_EVENT` disparado automaticamente em qualquer escrita no `localStorage`.

---

## 6. Serviços de Rotas, Finanças e Utilitários

- `src/services/routing.ts`: `calcularDeslocamento` (Haversine × 1.3), `calcularDeslocamentoHibrido` (Google Live → OSRM com fator +35% em horário de pico → Haversine com cache em memória), `calcularRotaDeCoordenadas` (GPS atual até academia), `isHorarioDePico`, `buildGoogleMapsRouteUrl`, `sugerirHorariosParaNovoAluno`, `ranquearAlunosParaVaga`, `verificarConflitoRotina`.
- `src/services/finance.ts`: `calcularResumoFinanceiroMes`, `calcularEvolucao6Meses`, `calcularRentabilidadePorLocal`, `calcularDiasAtraso`, `formatCompetenciaLabel`, `shiftCompetencia`.
- `src/lib/format.ts`: `formatCurrency`, `formatTime`, `formatEndTime`, `toDateKey`, `isoToDateKey`, `getInitials`, `formatWeekdayShort`, `formatHeroDatePtBR`, `getWeekDaysMonToSat`, `formatWhatsappMask`, `buildWhatsappUrl`.
