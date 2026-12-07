# Verificação da task 484 — Projetos: todos, em páginas de 20

Data: 2026-12-07. Capturas em `.artifacts/484/` (fora do Git); este relatório basta para o veredito.

Análogo visual: o paginador das tabelas de Execuções e Usuários (o mesmo `p-paginator` do PrimeNG com o tema do projeto), aqui sob a grade
de cartões.

## Ao vivo

Stack local (Docker; `backend:dev`, `frontend:dev` com proxy), `gestor.inicial`, 25 projetos (o do seed e 24 criados pela API para o
cenário). Nos 5 formatos (1920×1080, 1366×768, 1080×1920, 720×1280, 960×1080) e nos dois temas (classe `app-escuro` conferida):

- abrir `/projeto` faz **um** `GET /projeto?allRows=true`;
- página 1: 20 cartões e o paginador (1, 2); página 2: 5 cartões;
- busca "Verificação 1" (10 projetos): 10 cartões e **sem** paginador;
- nenhum erro de página. Na primeira rodada (1920×1080 claro) a contagem saiu antes de a página terminar de compilar a frio; as nove
  seguintes, iguais entre si, valem pelo resultado, e a captura de 1920×1080 claro foi refeita na mesma bateria.

## Testes

Componente `ProjetoListagemPage`: a chamada usa `allRows` e não manda `itensPorPagina`; 20 projetos sem paginador; 21 com paginador e o
21º na segunda página; busca volta à primeira página; busca que deixa até 20 some com o paginador; excluir o único cartão da última página
volta à anterior. Frontend 3020/3020; build verde; `npm run lint:tudo` sem erros.
