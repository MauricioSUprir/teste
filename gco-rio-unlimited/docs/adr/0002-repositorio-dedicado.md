# ADR-0002: Repositório dedicado para o jogo

- **Status:** Aprovado pelo proprietário; execução pendente
- **Data:** 02/12/2026

## Contexto

O repositório `mauriciosuprir/teste` hospeda outros projetos (jogo "Caso
Dantès" na raiz) e robôs do BeautyNow que fazem commits automáticos a cada 10
minutos. Uma franquia de longo prazo precisa de histórico, CI, issues e
permissões próprios.

## Decisão

Mover o projeto para um repositório próprio, privado, chamado
`gco-rio-unlimited`.

## Situação atual

A integração do GitHub usada pelo Claude nesta sessão **não tem permissão
para criar repositórios** (`403 Resource not accessible by integration`).
Enquanto isso, todo o projeto fica autocontido em `gco-rio-unlimited/`. A
migração é copiar a pasta para o novo repositório, sem perda de código.

## Passos para o proprietário

1. Em github.com, clicar em **New repository**.
2. Nome: `gco-rio-unlimited`; visibilidade: **Private**; sem README.
3. Garantir que o app **Claude** do GitHub tem acesso a esse repositório
   (Settings > Applications > Claude > Repository access).
4. Avisar o Claude, que fará a cópia e a configuração do CI.
