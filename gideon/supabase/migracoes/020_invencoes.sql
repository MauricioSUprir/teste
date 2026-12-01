-- 020 — Invention Lab (módulo 64, 01/12/2026): projetos de invenção do GIDEON Core.
-- Cada projeto guarda a ideia e o que a GIDEON montou (conceito, peças, ligações, caixa 3D, regras, código, hipóteses) em JSON.
-- "validado" separa o que já foi testado (no simulador ou pelo dono na vida real) do que ainda é hipótese. Só a função nexus mexe.
create table if not exists public.gideon_invencoes (
  id bigserial primary key,
  titulo text not null,
  ideia text not null,
  dados jsonb not null default '{}'::jsonb,
  validado jsonb not null default '[]'::jsonb,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
alter table public.gideon_invencoes enable row level security;
comment on table public.gideon_invencoes is 'Invention Lab do GIDEON Core (módulo 64): projetos de invenção; validado = o que já foi testado. Ver decisão 030.';
