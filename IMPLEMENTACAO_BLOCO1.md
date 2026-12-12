# Alterações do primeiro bloco

- O Simulador de Encaixe ignora horários anteriores ao momento atual e aplica margem de 30 minutos para o primeiro horário possível.
- A aula em andamento recebe indicador ao vivo; aulas desmarcadas ficam visualmente atenuadas.
- Reagendamentos registram a data e hora originais, exibidas na Agenda e no histórico do aluno.
- Em Horários Livres, ao selecionar um único horário, há atalhos para aluno cadastrado ou novo aluno. O formulário existente permite incluir academia.

## Supabase

O schema inclui os campos `reagendada` e `data_hora_original`. Se a instalação usa Supabase com uma tabela `aulas` já criada, aplique estas instruções no SQL Editor:

```sql
alter table public.aulas add column if not exists reagendada boolean not null default false;
alter table public.aulas add column if not exists data_hora_original timestamptz;
```

O arquivo `.env.local` foi excluído do pacote.
