# Verificação da task 415 — o `SINCRONIZAR` diz o motivo e o cliente relê só o que mudou

Data: 2026-12-07. Capturas em `.artifacts/415/` (fora do Git); este relatório basta para o veredito.

## Decisão aplicada

Opção 1 do autor: `motivo` no evento (`SincronizacaoMotivoMensagemDiretaEnum`: `TUDO`, `LISTA`, `GRUPO`, `FIXADAS`), publicado pelo backend em
cada caso e tratado no cliente; mais o entregável 1, o eco da própria mudança ignorado quando a resposta HTTP já foi aplicada.

## Ao vivo

Stack local (Docker: Postgres e OpenSearch; `backend:dev` e `frontend:dev` com proxy). Cenário pela API em cada rodada: `gestor.inicial` cria um
grupo com `dev.teste` e os dois trocam 70 mensagens (a página é de 50). Duas sessões no Playwright abrem o popup "Chat com colegas" e o
grupo; o `dev.teste` rola até o começo (chega o `GET .../mensagens?cursor=...` e aparece a "Mensagem 1"); o gestor fixa a "Mensagem 70" pelo
menu da mensagem. Contam-se, depois do fixar, as leituras de lista, mensagens e fixadas em cada sessão.

Resultado igual nos 5 formatos (1920×1080, 1366×768, 1080×1920, 720×1280, 960×1080) e nos dois temas (classe `app-escuro` conferida):

| sessão | requisições depois de fixar | histórico rolado |
|---|---|---|
| gestor (quem fixou) | só o `POST .../fixadas/<id>`; a faixa mostra a fixada pela resposta | — |
| dev.teste (outro membro) | só `GET .../grupo/<id>/fixadas` | "Mensagem 1" continua carregada |

Capturas conferidas pessoalmente (dev.teste 1366×768 escuro, gestor 960×1080 claro): a faixa "Mensagem 70" nas duas sessões, o histórico do
dev.teste na mesma altura.

Contraprova (os dois services de estado do front anterior, restaurados só para isso e devolvidos com `cmp`): o gestor fez
`GET fixadas`, `GET conversas`, `GET mensagens` e `GET fixadas` de novo; o dev.teste fez `GET conversas`, `GET mensagens`, `GET fixadas` e
precisou pedir de novo a página com `cursor`, porque a antiga tinha sido descartada.

Não exercitados ao vivo, cobertos por testes de componente: renomear (eco `GRUPO`), mudança de pessoas da demanda (`LISTA` sem tocar na
conversa aberta), recusa do renomear e "já estava fixada" (sem eco esperado).

## Testes

Shared 373/373; backend mensagem-direta 285/285 unitários e 88/88 de integração; frontend 3043/3043 (13 novos; 7 deles reprovam com os
services anteriores). Builds de backend e frontend verdes; `lint:tudo` sem erros.
