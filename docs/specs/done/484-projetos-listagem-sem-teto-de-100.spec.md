# 484-projetos-listagem-sem-teto-de-100.spec.md

> Task 156/158 da guarda-chuva `requisicoes-e-permissoes-correcoes.spec.md`. Origem: achado A-222 do dossiê `docs/specs/active/revisao-requisicoes-e-permissoes/DOSSIE.md`; auditoria anterior: R-05.
> Severidade: Baixa. Área: frontend/projeto.

## Objetivo

A tela Projetos mostra todos os projetos que o usuário pode ver, como os seletores já fazem desde a task 323, **20 por página**, com os
botões de paginação **só quando houver segunda página** (mais de 20 projetos no recorte da busca e do status).

> Decisão do autor (2026-12-07, registrada em `docs/context/PRIORITIES.md`): "por página tem 20", "só quando tiver segunda página". Esta
> seção, os entregáveis e os critérios foram reescritos com ela; a versão anterior pedia só carregar todos, sem paginação.

## Contexto

**A-222 · Baixa · A tela Projetos pede uma página de 100 e filtra na tela: acima de 100 projetos, os demais somem em silêncio**

A task 323 trocou os seletores por `allRows`, mas a listagem de Projetos continua com `listar({ pagina: 1, itensPorPagina: LIMITE_PROJETOS })` e faz busca e filtro por status no navegador. O service já aceita `allRows`.

Evidência no código (linhas de 2026-11-13; confira antes de editar):

- frontend/src/app/modules/projeto/pages/projeto-listagem/projeto-listagem.page.ts:134 — `.listar({ pagina: 1, itensPorPagina: LIMITE_PROJETOS })`
- frontend/src/app/modules/projeto/services/projeto.service.ts:52 — `if (filtros.allRows) params = params.set('allRows', 'true')`

Como observar: Abrir `/projeto`: a aba de rede mostra `GET /projeto?pagina=1&itensPorPagina=100`.

Verificação na auditoria: medido na aplicação rodando em 2026-11-13 (`GET /projeto?pagina=1&itensPorPagina=100` ao abrir a tela) e código lido pelo agente principal.

## Entregáveis

1. A listagem passa a `allRows: true` e a constante `LIMITE_PROJETOS` sai. A busca, o filtro de status e os contadores continuam na
   tela, sobre todos os projetos.
2. A grade de cartões mostra 20 por página. O paginador aparece só quando o recorte (busca + status) passa de 20; mudar a busca ou o
   status volta à primeira página; a página atual nunca fica além da última (por exemplo, depois de excluir o último cartão dela).
3. Teste de componente: a chamada usa `allRows`; com 20 projetos não há paginador; com 21 há, a segunda página mostra o 21º; a busca
   volta à primeira página.

## Critérios de Aceite

- Ao vivo: abrir `/projeto` faz `GET /projeto?allRows=true`; com mais de 20 projetos aparecem 20 cartões e o paginador; com até 20, sem
  paginador. Nos formatos de desktop do projeto e nos dois temas.
- Testes e build dos workspaces tocados e `npm run lint:tudo` sem erro novo.

## Fora de Escopo

Qualquer outro achado do dossiê; cada um tem a sua spec.

## Dependências

Nenhuma.

