# Verificação da task 451 — "Minhas demandas" relida no evento certo

Data: 2026-12-07. Capturas em `.artifacts/451/` (fora do Git); este relatório basta para o veredito.

## Ao vivo

Stack local (Docker; `backend:dev` e `frontend:dev`). `dev.teste`, com execução rodando, abre `/chat`: a demanda da execução abre sozinha;
o roteiro volta à lista pelo botão Demandas, abre a primeira demanda e volta de novo, contando cada `GET /demanda/executadas`.

| momento | GETs acumulados |
|---|---|
| página carregada | 1 |
| de volta à lista | 1 |
| abriu outra demanda e voltou | 1 |

Igual nos 5 formatos (1920×1080, 1366×768, 1080×1920, 720×1280, 960×1080) e nos dois temas (classe `app-escuro` conferida). Captura da lista
(1366×768 escuro) conferida pessoalmente: mesma lista e mesmo layout de antes.

Contraprova (código anterior restaurado só para isso e devolvido em seguida, conferido com `cmp`): 1 → 2 → 3, uma leitura a cada volta.

A releitura depois de uma proposta (confirmada, ajustada, desfeita, ou no fim de resposta do dia com proposta) não foi exercitada ao vivo:
a IA do ambiente não tem chave de provedor. Ela é coberta pelos testes da página (confirmar relê; `EXPIRADA` não relê; o `fim` com proposta
relê).

## Testes

Specs do chat 314/314 (inclui o remontar do componente sem nova leitura e os dois casos de releitura); frontend inteiro 3030/3030.
