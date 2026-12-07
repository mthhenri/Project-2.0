# Verificação da task 336 — a situação do check-in num sinal só

Data: 2026-12-07. Capturas em `.artifacts/336/` (fora do Git); este relatório basta para o veredito.

## Ao vivo

Stack local (Docker: Postgres e OpenSearch; `backend:dev` e `frontend:dev` com proxy). Cenário: `dev.teste` com execução rodando e a
configuração da IA com check-in entre 1 e 2 minutos (só no banco local). Roteiro em Playwright com relógio controlado
(`page.clock`): abre `/chat`, espera o diálogo "Hora do check-in", suspende os check-ins pela proposta `SUSPENDER_CHECKIN` confirmada na
API (o que o cartão "Vou entrar numa reunião" faz), deixa passar os 30 s da conferência da tela, clica Fechar e abre o menu do perfil.
Conta cada `GET /checkin/situacao`.

Resultado igual nos 5 formatos (1920×1080, 1366×768, 1080×1920, 720×1280, 960×1080) e nos dois temas (classe `app-escuro` conferida):

| momento | GETs acumulados | leitura |
|---|---|---|
| diálogo aberto | 2 | a consulta ao carregar e a da hora marcada; a página embutida **não** consulta de novo |
| conferência de 30 s | 3 | a da própria tela, que traz a suspensão |
| depois de Fechar | 3 | **nenhum** GET: a janelinha agenda pela última situação devolvida |
| menu do perfil aberto | 4 | o menu consulta só ao abrir |

O "próximo check-in" do menu mostra "Check-ins suspensos" em todas as rodadas. Capturas do diálogo e do menu conferidas pessoalmente
(1366×768 claro, 720×1280 escuro, 960×1080 escuro): diálogo e menu iguais aos de antes, sem corte nem sobreposição nova.

Contraprova (código anterior restaurado só para isso e devolvido em seguida, conferido com `cmp`): fechar fazia **mais um** GET e o menu
mostrava "Check-in agora" com os check-ins já suspensos.

## Testes

Specs de componente do check-in 82/82 (janelinha: situação compartilhada e fechar sem GET; próximo check-in: só consulta e conta aberto;
página: `situacaoInicial` sem GET). Frontend inteiro 3030/3030.

## Limites

O texto "Configuração da IA inválida" nas capturas é do ambiente (sem chave de provedor) e não toca o fluxo medido.
