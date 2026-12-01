# Verificação — task 500: "Vista por" no grupo e no canal

Data: 2026-12-01. Ambiente: container de nuvem, PostgreSQL 16 local (cluster `16/main`, `CHAT_ARMAZENAMENTO=postgres`), backend
`npm run backend:dev`, frontend `npm run frontend:dev` (com proxy), Playwright do ambiente (Chromium). Capturas e roteiros em
`.artifacts/500-chat-grupo-quem-visualizou/` (ignorada pelo Git): `cenario.mjs` monta o cenário pela API, `roteiro.mjs` dirige a tela.

## Testes e gates

| Gate | Resultado |
|---|---|
| `npm run test --workspace=shared` | 372/372 (3 testes novos de `listarQuemVisualizouAMensagem`) |
| `npm run test --workspace=backend` (unitários) | 1903/1903 |
| `npm run test:integracao` | 552/552 (novos: `listarLeiturasDoGrupo`; `listarMensagens` com leituras dos membros atuais; supervisão do canal recebe `leituras: []`) |
| `npm run test --workspace=frontend` | 3014/3014 em 245 arquivos (novos: 8 de componente em `mensagem-direta-grupo-conversa-vista.component.spec.ts`, 1 do evento `LEITURA` no popup, 2 de util) |
| `npm run build --workspace=backend` e `--workspace=frontend` | verdes (os avisos de orçamento de SCSS e o NG8102 do `MarkdownVisualizadorComponent` são preexistentes) |
| `npm run lint:tudo` | zero erros |

## Ao vivo

Cenário: Ana (quem olha a tela), Bruno e Carla, desenvolvedores, num grupo livre "Time do backend"; Bruno escreve, Ana escreve duas
mensagens. Leituras dos outros feitas por `PUT grupo/:id/leitura` com o token de cada um, com a tela aberta.

| Passo | Observado |
|---|---|
| Abrir o grupo | rodapé da mensagem mais nova: "15:27 · Enviada" |
| Bruno lê | "· Vista por 1 de 2" chega pelo evento, **sem reler** (`window.__sentinela` preservado) |
| Clicar no indicador | painel: "Visualizaram (1) Bruno Carvalho / Ainda não visualizaram (1) Carla Mendes"; a autora não aparece |
| Carla lê | "✓✓ Vista por todos", na cor primária (`rgb(59, 130, 246)`), como o "Lida" da conversa um a um |
| Menu "Visto por" na mensagem do Bruno (antiga) | painel: "Visualizaram (2) Ana Ribeiro, Carla Mendes" |
| Grupo parcial (só Bruno leu) com painel aberto, nos 5 formatos (1920×1080, 1366×768, 1080×1920, 720×1280, 960×1080) × claro e escuro | indicador "Vista por 1 de 2" em todos; painel inteiro dentro da tela em todos; tema escuro confirmado pela classe `app-escuro`; nenhum `pageerror` |

Análogo aprovado: o "Lida" da conversa um a um (`mensagem-direta-conversa`). Mesmo lugar no rodapé, mesmos dois checks e mesma cor
quando todos viram; a contagem parcial fica no tom do horário, como o "Enviada".

## Achado da verificação

A primeira rodada mostrou o "Vista por todos" cinza: o `color: inherit` do botão do indicador vencia a classe `conversa-direta__lida`.
Corrigido no SCSS da conversa do grupo e conferido de novo pela cor computada.

## Limites

- O roteiro fecha o painel clicando fora: Esc fecha o popup do chat inteiro (armadilha já registrada na skill `verify`).
- Não foi exercitado ao vivo um canal de demanda; a regra é a mesma (os membros vêm de `CanalAcessoService.listarMembros`) e o caso da
  supervisão está coberto por teste de integração e de componente.

## Ajuste do autor (mesmo dia)

Rodapé só com os dois checks (cinza: nem todos viram; azul: todos viram; texto no tooltip e no `aria-label`) e painel com o avatar na cor
de cada pessoa. Reverificado ao vivo com o mesmo roteiro: cores computadas `rgb(100, 116, 139)` (claro) e `rgb(161, 161, 170)` (escuro) no
parcial, `rgb(59, 130, 246)` com todos; avatares com as cores escolhidas (`#16A34A`, `#DB2777`); 5 formatos × 2 temas sem erro de página.
Frontend 3015/3015, build e `lint:tudo` verdes.
