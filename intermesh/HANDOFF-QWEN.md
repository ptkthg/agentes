# Continuação autorizada pelo usuário

O usuário pediu passar a continuação ao Qwen real pelo InterMesh ao se aproximar do limite de cota. A passagem foi autorizada agora (8%). Você continua o projeto, não apenas o revisa. Trabalhe exclusivamente em D:/estudos/agentes/intermesh. Não publique, não envie mensagens externas, não altere credenciais, não remova evidências e não declare produção sem provas.

## Objetivo
Evoluir a infraestrutura experimental para interoperabilidade multiagente segura, descentralizada e autônoma. Preserve componentes funcionais. Implemente por módulos com testes antes das correções, evidências reais e limitações honestas. Provedores não testados não contam como funcionais.

## Estado
- Node 24.19.0 Windows; pacote ESM sem dependências runtime; SQLite nativo.
- Última suíte: 26 testes passaram, comando `node --test test/*.test.mjs`.
- `npm run release:check` retorna 1 INTENCIONALMENTE: produção bloqueada. Não enfraqueça o gate.
- Carga: 1000 tarefas echo / 16 clientes, zero perdas/duplicações observadas, p95 admissão ~52 ms. Não é inferência nem durabilidade sob carga.
- Git do workspace tem todos os arquivos intermesh ainda não rastreados. Preserve-os. Não faça reset/clean.
- Docker instalado, mas daemon retorna "Docker Desktop is unable to start". Backend container foi escrito, mas isolamento hostil NÃO foi validado. Não use fallback irrestrito.

## Leia antes
CONSTRAINTS.md, PRODUCTION-AUDIT.md, PRODUCTION-RUNBOOK.md, readiness.json, core.mjs, access.mjs, ownership.mjs, container.mjs, autonomy.mjs, decisions.mjs, collaboration.mjs, workflow.mjs e testes.

## Alterações recentes
Owner lock SQLite com recuperação conservadora; idempotência valida contexto explícito; submit/finish transacionais; memória histórica por triggers e busca lexical; controle persistente de admissão; RBAC por operação/contexto; rate limit por identidade; mTLS servidor/cliente testado; backup restaurado/integrity_check; recusa de adapters inseguros quando requireIsolation; máquina de workflow e vereditos JSON com evidência; gates de release.

## Fragilidades prioritárias para continuar
1. Validar configurações ANTES de abrir banco/carregar plugins. Hoje falhas de concurrency/rateLimit/TLS podem vazar owner lock. Testar inicialização falha seguida de inicialização válida.
2. Quota de fila é checada antes de reconhecer replay idempotente: replay legítimo em fila cheia/pausada deve recuperar tarefa existente, sem criar outra. Escrever teste.
3. Consertar caminho TLS/card: Agent Card default ainda anuncia http mesmo com TLS. Validar esquema/endereço anunciado.
4. Limitar respostas do transporte HTTP comum; atualmente só caminho mTLS limita corpo.
5. Memory/event e demais transições ainda não são todas atômicas. Auditar, sem nesting indevido de BEGIN.
6. Falta kill switch que encerre execução ativa e árvore de processos; pausa atual só impede novas tarefas/agendamento. Não rotular como kill switch completo.
7. Workflow é biblioteca, não integrado ao CLI/MCP e provedores. Integrar com tarefas persistentes, idempotência e validação independente, sem fingir que teste de máquina de estados é ciclo real.
8. Não há 3 ciclos reais sem intervenção, dois hosts, RAG semântico, IdP/rotação/revogação, tracing exportável, quota de disco, discovery federado, conectores reais Gemini/DeepSeek/Kimi, CI executada em todos SOs.

## Prova real anterior
poc/REPORT.md e poc/runs/2026-12-06T15-23-25-039Z: Claude planejou, Codex implementou, harness inseriu bug de limiar, Qwen qwen3.8-max achou, Codex corrigiu. Claude primeira validação retornou código; intervenção alterou prompt; segunda retornou **PASS**, parser estrito recusou Markdown. Autonomia integral NÃO comprovada. Logs/commits/testes foram preservados. Não repita essa alegação falsa.

## Forma de trabalho
Priorize corrigir os quatro primeiros defeitos com regressões reais, depois avance módulos restantes dentro das permissões. Rode suíte e atualize evidências. Não instale serviços, não altere máquina/global, não envie segredos à rede. Não pule testes para obter verde. Se permissões ou infraestrutura bloquearem, registre o bloqueio e continue o que puder. Ao terminar, escreva QWEN-CONTINUATION.md com arquivos alterados, comandos/resultados, riscos e pendências; seu stdout também será registrado pelo InterMesh.
