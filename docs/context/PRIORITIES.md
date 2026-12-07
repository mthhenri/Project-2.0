# PRIORITIES.md — Em que ordem fazemos

> **O que este arquivo é:** a ordem de trabalho decidida com o autor. Ele só **aponta** para o que
> existe em outro lugar (`P-0NN` em [`PROBLEMS.md`](PROBLEMS.md), `I-0NN` em [`IDEAS.md`](IDEAS.md),
> specs em `docs/specs/backlog/`) e guarda a **decisão** e a **data**. Não copia o conteúdo do item:
> em conflito, o item vence.
>
> **O que NÃO entra aqui:** o texto do problema, da ideia ou da spec; o relato do que foi feito
> (isso é [`HISTORY.md`](HISTORY.md)); o que é verdade agora ([`CONTEXT.md`](CONTEXT.md)).
>
> **Como mantê-lo:** só o autor muda a ordem. Quando um item é resolvido, vira spec em andamento ou
> é descartado, ele **sai daqui** (o relato vai para o `HISTORY.md`). Item novo entra na seção que o
> autor disser, com a data. Cada linha é `ponteiro — o que é, em poucas palavras — decisão (data)`.
> Itens que a conversa trouxe e ainda não têm número entram primeiro em `IDEAS.md` ou `PROBLEMS.md`.

Triagem de 2026-10-31, com o autor; chat entre colaboradores no topo de "Agora" em 2026-11-06.

---

## 1. Agora

Resolver primeiro; o autor considera simples ou próximo.

- **P-073** — Defender barra o executável do Project Desktop; a correção de fundo é assinar o `.exe` (I-049). Bloqueia a distribuição (2026-11-03).

## 2. Specs já escritas no backlog

Ainda **sem ordem decidida** entre si nem em relação ao bloco "Agora". O autor define.

- `chat-proposta-no-documento.spec.md` (tasks 273–277)
- `222-modelagem-em-arquivo-json.spec.md`
- `294-pesquisa-internet-provedores-custos-e-fontes.spec.md` — pesquisa, fontes, custos e controle por provedor; fazer depois, conforme decisão do autor (2026-10-31), sem ordem definida neste bloco.

## 3. Em seguida

Resolver depois do bloco "Agora", sem ordem entre si.

- **P-023** — desfazer a entrada numa demanda sem outros membros é recusado. "Temos que resolver"; decidir antes se a recusa é o certo (2026-10-31).
- **P-025** — conversas dos desenvolvedores: período e busca olham só uma janela do histórico. "Temos que ver, depois" (2026-10-31).
- **P-043** — chat da IA: pergunta sem resposta, mas com custo registrado. "Temos que ver" (2026-10-31).
- Specs **422, 427, 429 e 455** — login igual para inativo e inexistente, justificativa de ponto na service, último administrador sem corrida, descrição obrigatória ao encerrar. "Temos que corrigir" (2026-12-07).
- Spec **453** — retomada e bom-dia respondem na conversa do dia. "Temos que ajustar" (2026-12-07).
- Spec **484** — tela Projetos acima de 100. "Temos que corrigir" com paginação: 20 por página, botões só quando houver segunda página (mais de 20 projetos) (a spec ainda diz "carregar todos": reescrever antes) (2026-12-07).
- Specs **336, 451, 365 e 383** — próximo check-in no menu, "Minhas demandas" após proposta, proposta do resumo num ponto só, demanda pai com o acesso de quem pede. "Temos que ajustar/tratar" (2026-12-07).
- Specs **369, 395 e 415** — recusar trecho do plano só quem edita a aba, proposta da `@PIA` na conversa respeita o `podeVer` (a spec ainda diz `@IA`), `SINCRONIZAR` do chat relê só o que mudou. "Ajustar" (2026-12-07).
- Decisões de regra do autor para as specs do backlog (2026-12-07), a aplicar ao reescrever cada uma:
  **380** não existe mover entre projetos pelo sistema (é manual); **386** conexão entre projetos não; **403** plano arquivado é só leitura;
  **431** custo da estimativa visível a qualquer um; **435** manter como está (falha parcial é rara); **454** o desenvolvedor só altera a
  descrição da própria execução enquanto ela está aberta (sem fim), nada mais; **458** o desenvolvedor não tem a tela Projetos;
  **477** o que a pessoa não enxerga responde como inexistente (404); **388** participação na demanda é recurso, não falha;
  **393** supervisão sobre o gestor rebaixado não é problema; **423** baixa prioridade, o sistema não é público;
  **402** trocar a demanda ligada ao plano exige acesso às duas, a antiga e a nova ("ajustar").
- Spec **371** — desfazer a criação de demanda contra a regra de exclusão. "Temos que ver" (2026-12-07).

## 4. A pensar

Sem urgência; o autor quer conversar antes de especificar.

- **I-037** — visão do cliente sobre as demandas do próprio projeto. "Temos que pensar um pouquinho" (2026-10-31).
- **I-024** — imagens e prints nos chats. "Podemos pensar um pouco" (2026-10-31).
- **I-031** — escolher pela tela o nível de IA de cada tipo de prompt. "Podemos pensar" (2026-10-31).
- **I-044** — comando manual para pedir pesquisa na internet; só essa melhoria segue como ideia, fora da spec 294 (2026-10-31).
- **317** — volume do aviso do chat de 1 a 5 (3 é o atual). A porcentagem de cada nível precisa ser testada ouvindo; fica como ideia por ora (2026-11-06).
- **I-040** — documentar tabelas e campos na tela de Modelagem. Olhar, sem ser prioridade (2026-10-31).
- **I-055** — rever a arquitetura de pastas dos workspaces. "Deixa anotado pra falarmos depois" (2026-12-07).
- **I-056** — Project Desktop sem o `shell` do Electron (links externos e download da versão nova). "Temos que discutir, anota pra depois" (2026-12-07).
- **I-057** — subir o sistema sem internet (instalar e subir sem baixar pacotes nem imagens). "Deixa anotado" (2026-12-07).

## 5. Esperando o Git (Gitea)

- **I-030** — integração com o Git. "Por enquanto não, mas logo mais" (2026-10-31).
- **I-005** — IA lê o código dos projetos. Provavelmente parte da integração com o Git (2026-10-31).
- **I-023** — documentação a partir do que foi feito. Também ligada ao Git (2026-10-31).

## 6. Esperando o chat em grupo

- **I-020** — quem sai da demanda continua vendo o histórico do canal. Ligado ao `chat-grupos`; "por enquanto não tem problema" (2026-10-31).
- **I-021** — resumo da IA citando autores. "Não tem problema" por ora (2026-10-31).

## 7. Sem prioridade por enquanto

- **I-006** — gestor pergunta à IA onde o time tem mais dúvida (2026-10-31).
- **I-022** — plano que vira várias demandas (2026-10-31).
- **I-028** — cada usuário escolhe a autonomia da IA (2026-10-31).
- **I-010** — revisar os prompts da revisão das descrições. "Dá para fazer depois" (2026-10-31).
- **I-001** — biblioteca própria de componentes (2026-10-31).
- **I-045** — volume por usuário (horas e atividades por pessoa no mês). "Isso não é nem um pouco prioridade agora" (2026-10-31).
- **P-049** — campo `codigo` do modelo do projeto sem uso. Segue aberto por enquanto (2026-10-31).
- **P-059** — `modelagem.page.spec` instável na suíte inteira. "Instável mesmo, é complexo" (2026-10-31).
