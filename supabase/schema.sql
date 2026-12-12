-- ============================================================================
-- ROTA FIT — SCHEMA SUPABASE (PostgreSQL + RLS + RPC Pública do Aluno)
-- Copie e execute este script completo no SQL Editor do seu projeto Supabase.
-- ============================================================================

create extension if not exists pgcrypto;

-- 1. PERFIS DO PERSONAL (1:1 com auth.users)
create table if not exists public.perfis_personal (
  user_id uuid primary key references auth.users(id) on delete cascade,
  nome_personal text not null default 'Personal',
  cref text,
  foto_url text,
  chave_pix text not null default '',
  custo_km_deslocamento numeric(10, 2) not null default 1.20,
  velocidade_media_urbana numeric(10, 2) not null default 25,
  google_maps_api_key text,
  dias_trabalho jsonb not null default '["seg","ter","qua","qui","sex","sab"]'::jsonb,
  horario_inicio_expediente text not null default '06:00',
  horario_fim_expediente text not null default '21:00',
  meta_horas_diarias integer not null default 8,
  jornada_semanal jsonb,
  blocos_rotina jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

-- Garante colunas novas caso a tabela ja tenha sido criada anteriormente
alter table public.perfis_personal add column if not exists cref text;
alter table public.perfis_personal add column if not exists foto_url text;
alter table public.perfis_personal add column if not exists jornada_semanal jsonb;
alter table public.perfis_personal add column if not exists preferencias_notificacoes jsonb;
alter table public.alunos add column if not exists observacoes_gerais text;
alter table public.alunos add column if not exists forma_pagamento_padrao text;
alter table public.aulas add column if not exists confirmacao_enviada_em timestamptz;
alter table public.aulas add column if not exists aluno_confirmou boolean not null default false;
alter table public.pagamentos add column if not exists ultimo_envio_cobranca timestamptz;
alter table public.pagamentos add column if not exists descricao text;
alter table public.pagamentos alter column aluno_id drop not null;

-- 2. LOCAIS (ACADEMIAS / CONDOMÍNIOS)
create table if not exists public.locais (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  nome text not null,
  endereco text not null,
  latitude double precision not null,
  longitude double precision not null,
  tipo_taxa text not null default 'nenhuma'
    check (tipo_taxa in ('nenhuma', 'fixa_mensal', 'por_aluno', 'por_aula')),
  valor_taxa numeric(10, 2) not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_locais_user_id on public.locais(user_id);

-- 3. ALUNOS
create table if not exists public.alunos (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  nome text not null,
  foto_url text,
  whatsapp text not null,
  local_padrao_id text references public.locais(id) on delete set null,
  tipo_plano text not null default 'mensalidade'
    check (tipo_plano in ('hora_avulsa', 'pacote', 'mensalidade')),
  valor_plano numeric(10, 2) not null default 0,
  aulas_no_pacote integer,
  dia_vencimento integer not null default 10,
  forma_pagamento_padrao text default 'pix',
  regra_cancelamento_horas integer not null default 4,
  creditos_reposicao integer not null default 0,
  status text not null default 'ativo'
    check (status in ('ativo', 'inativo')),
  observacoes_gerais text,
  token_publico uuid not null default gen_random_uuid() unique,
  created_at timestamptz not null default now()
);

create index if not exists idx_alunos_user_id on public.alunos(user_id);
create index if not exists idx_alunos_token_publico on public.alunos(token_publico);

-- 4. AULAS
create table if not exists public.aulas (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  aluno_id text not null references public.alunos(id) on delete cascade,
  local_id text not null references public.locais(id) on delete restrict,
  data_hora_inicio timestamptz not null,
  duracao_minutos integer not null default 60,
  status text not null default 'agendada'
    check (status in ('agendada', 'realizada', 'falta_cobrada', 'falta_repor', 'cancelada_personal')),
  observacoes text not null default '',
  confirmacao_enviada_em timestamptz,
  aluno_confirmou boolean not null default false,
  reagendada boolean not null default false,
  data_hora_original timestamptz,
  created_at timestamptz not null default now()
);

alter table public.aulas add column if not exists reagendada boolean not null default false;
alter table public.aulas add column if not exists data_hora_original timestamptz;

create index if not exists idx_aulas_user_id on public.aulas(user_id);
create index if not exists idx_aulas_data_hora on public.aulas(data_hora_inicio);

-- 5. BLOQUEIOS DE HORÁRIO AVULSOS
create table if not exists public.bloqueios_horario (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  titulo text not null,
  data_hora_inicio timestamptz not null,
  duracao_minutos integer not null default 60,
  observacoes text,
  created_at timestamptz not null default now()
);

create index if not exists idx_bloqueios_user_id on public.bloqueios_horario(user_id);

-- 6. PAGAMENTOS
create table if not exists public.pagamentos (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  aluno_id text not null references public.alunos(id) on delete cascade,
  competencia_mes text not null,
  valor numeric(10, 2) not null,
  data_vencimento date not null,
  data_pagamento date,
  status text not null default 'pendente'
    check (status in ('pago', 'pendente', 'atrasado')),
  forma_pagamento text
    check (forma_pagamento in ('pix', 'cartao', 'cartao_credito', 'cartao_debito', 'dinheiro', 'transferencia')),
  ultimo_envio_cobranca timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_pagamentos_user_id on public.pagamentos(user_id);
create index if not exists idx_pagamentos_competencia on public.pagamentos(competencia_mes);

grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on table public.perfis_personal to authenticated;
grant select, insert, update, delete on table public.locais to authenticated;
grant select, insert, update, delete on table public.alunos to authenticated;
grant select, insert, update, delete on table public.aulas to authenticated;
grant select, insert, update, delete on table public.bloqueios_horario to authenticated;
grant select, insert, update, delete on table public.pagamentos to authenticated;

-- ============================================================================
-- ROW LEVEL SECURITY (RLS)
-- Cada personal trainer acessa e edita exclusivamente os próprios registros.
-- ============================================================================

alter table public.perfis_personal enable row level security;
alter table public.locais enable row level security;
alter table public.alunos enable row level security;
alter table public.aulas enable row level security;
alter table public.bloqueios_horario enable row level security;
alter table public.pagamentos enable row level security;

-- perfis_personal
drop policy if exists "perfis_personal_own_all" on public.perfis_personal;
create policy "perfis_personal_own_all"
  on public.perfis_personal
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- locais
drop policy if exists "locais_own_all" on public.locais;
create policy "locais_own_all"
  on public.locais
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- alunos
drop policy if exists "alunos_own_all" on public.alunos;
create policy "alunos_own_all"
  on public.alunos
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- aulas
drop policy if exists "aulas_own_all" on public.aulas;
create policy "aulas_own_all"
  on public.aulas
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- bloqueios_horario
drop policy if exists "bloqueios_horario_own_all" on public.bloqueios_horario;
create policy "bloqueios_horario_own_all"
  on public.bloqueios_horario
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- pagamentos
drop policy if exists "pagamentos_own_all" on public.pagamentos;
create policy "pagamentos_own_all"
  on public.pagamentos
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ============================================================================
-- FUNÇÃO RPC PÚBLICA E SEGURA PARA CONSULTA DO ALUNO (/aluno/[token])
-- Expõe apenas os dados públicos do aluno dono do token (SECURITY DEFINER).
-- ============================================================================

create or replace function public.get_resumo_publico_aluno(p_token uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_aluno record;
  v_personal_nome text;
  v_personal_cref text;
  v_competencia_atual text;
  v_pagamento record;
  v_proximas_aulas jsonb;
begin
  select id, user_id, nome, creditos_reposicao
    into v_aluno
    from public.alunos
   where token_publico = p_token
   limit 1;

  if not found then
    return null;
  end if;

  select nome_personal, cref
    into v_personal_nome, v_personal_cref
    from public.perfis_personal
   where user_id = v_aluno.user_id
   limit 1;

  v_competencia_atual := to_char(now(), 'YYYY-MM');

  select status, valor, data_vencimento
    into v_pagamento
    from public.pagamentos
   where aluno_id = v_aluno.id
     and competencia_mes = v_competencia_atual
   order by created_at desc
   limit 1;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', a.id,
        'dataHoraInicio', a.data_hora_inicio,
        'duracaoMinutos', a.duracao_minutos,
        'localNome', coalesce(l.nome, 'Academia')
      )
      order by a.data_hora_inicio asc
    ),
    '[]'::jsonb
  )
    into v_proximas_aulas
    from (
      select id, local_id, data_hora_inicio, duracao_minutos
        from public.aulas
       where aluno_id = v_aluno.id
         and status = 'agendada'
         and data_hora_inicio >= now() - interval '1 hour'
       order by data_hora_inicio asc
       limit 8
    ) a
    left join public.locais l on l.id = a.local_id;

  return jsonb_build_object(
    'alunoNome', v_aluno.nome,
    'personalNome', coalesce(v_personal_nome, 'Personal Trainer'),
    'personalCref', v_personal_cref,
    'creditosReposicao', v_aluno.creditos_reposicao,
    'competenciaMes', v_competencia_atual,
    'statusFinanceiro', coalesce(v_pagamento.status, 'em_dia'),
    'valorMes', v_pagamento.valor,
    'dataVencimento', v_pagamento.data_vencimento,
    'proximasAulas', v_proximas_aulas
  );
end;
$$;

grant execute on function public.get_resumo_publico_aluno(uuid) to anon, authenticated;

-- 8. PUSH SUBSCRIPTIONS (NOTIFICAÇÕES WEB PUSH)
create table if not exists public.push_subscriptions (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users(id) on delete cascade not null,
  endpoint text unique not null,
  p256dh text not null,
  auth text not null,
  created_at timestamptz default now()
);

alter table public.push_subscriptions enable row level security;

drop policy if exists "Gerenciar proprias subscriptions" on public.push_subscriptions;
create policy "Gerenciar proprias subscriptions"
  on public.push_subscriptions
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

grant select, insert, update, delete on public.push_subscriptions to authenticated;
