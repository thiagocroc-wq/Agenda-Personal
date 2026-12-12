alter table public.alunos
  add column if not exists credito_devolucao_valor numeric(10, 2) not null default 0,
  add column if not exists credito_devolucao_devolvido_em timestamptz;

notify pgrst, 'reload schema';
