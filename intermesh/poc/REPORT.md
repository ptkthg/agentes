# Prova real InterMesh — 6 dezembro 2026

## Veredito

**Colaboração real demonstrada; autonomia integral não comprovada.** Claude Code, Codex CLI e Qwen Code produziram respostas reais via adaptador InterMesh. O primeiro fluxo automático chegou ao fim, mas Claude devolveu código em vez do parecer. Foi necessário intervir no runner e emitir uma sexta chamada de validação. Esta respondeu **PASS**, com ressalvas. O parser estrito rejeitou o Markdown `**PASS**`: o resultado bruto conserva `validation-not-proven`, um falso negativo de formato. Não foi reescrito para esconder a falha.

## Evidências

Diretório: [execução](runs/2026-12-06T15-23-25-039Z/). [Resultado bruto](runs/2026-12-06T15-23-25-039Z/result.json), [métricas](runs/2026-12-06T15-23-25-039Z/metrics.json), [eventos](runs/2026-12-06T15-23-25-039Z/events.json), [memória recuperada](runs/2026-12-06T15-23-25-039Z/shared-memory.json). Cada tarefa tem prompt, stdout, stderr e metadados com timestamps em `logs/`. SHA-256 das saídas consta nas métricas. Credenciais não foram copiadas para esses arquivos. Logs são locais e não foram publicados.

| Etapa | CLI / modelo observado | Tempo CLI | Resultado |
|---|---|---:|---|
| Planejamento | Claude Code 2.1.337 / claude-opus-4-8 | 32,072 s | Plano e fronteiras |
| Implementação | Codex 0.174.0 / gpt-6.2-sol | 8,121 s | Código correto |
| Revisão independente | Qwen Code 0.29.4 / qwen3.8-max | 32,167 s | Identificou defeito de limiar |
| Correção | Codex / gpt-6.2-sol | 6,835 s | Corrigiu `>` para `>=` |
| Validação inicial | Claude / claude-opus-4-8 | 51,026 s | Respondeu código; parecer ausente |
| Validação adicional | Claude / claude-opus-4-8 | 52,688 s | PASS com ressalvas |

Seis invocações CLI, soma de tempos 182,909 s (não inclui preparação, instalação, inspeção e pausas entre chamadas). Saídas contêm metadados de uso e sessões. Qwen reportou uma requisição API e zero erros. Claude reportou `modelUsage`, duração de API e uso. Codex reportou `turn.completed` com tokens; modelo foi recuperado do `turn_context.model` da sessão correspondente, salvo em `*.model-evidence.json`. Não foi feita captura de rede TLS nem auditoria de faturamento; evidência de provedor é a telemetria emitida pelas CLIs oficiais, não uma resposta local de teste.

## Defeito controlado e commits

Repositório isolado: `runs/2026-12-06T15-23-25-039Z/repo`, sem remote.

1. `922a5c0`: especificação — frete grátis a partir de 10000 centavos, rejeitar entradas inválidas.
2. `ea643e7`: fonte gerada por Codex. [Testes iniciais](runs/2026-12-06T15-23-25-039Z/baseline-tests.json): 2 passaram.
3. `8351176`: harness introduz mutação `>= 10000` → `> 10000`. [Testes do mutante](runs/2026-12-06T15-23-25-039Z/mutant-tests.json): 1 falhou, 1 passou.
4. `da57f11`: fonte corrigida por Codex após revisão. [Testes finais](runs/2026-12-06T15-23-25-039Z/final-tests.json): 2 passaram.

[Qwen](runs/2026-12-06T15-23-25-039Z/03-review.txt) apontou `shipping(10000)`: esperado 0, real 500; recomendou `>=`. Não recebeu o aviso da mutação nem a saída dos testes falhos. Recebeu especificação e plano anteriores, portanto revisão independente do implementador, mas não cega à solução planejada.

[Claude final](runs/2026-12-06T15-23-25-039Z/06-validation-retry.txt) validou a fonte e a saída de testes, explicitando que não executou testes e não recebeu seu código-fonte. O teste determinístico contém a asserção de 10000; ela pode ser conferida em `repo/shipping.test.mjs`.

## Comunicação e recuperação

Todas as tarefas de IA foram enviadas por POST `/tasks` do InterMesh; nenhum prompt foi colado manualmente em uma CLI. O adaptador invocou os executáveis reais com stdin, preservando stdout/stderr. Contexto transitou pelo endpoint `/memory`, persistido em SQLite. O serviço foi encerrado e reaberto antes de Qwen; a chamada seguinte recuperou plano e implementação do banco e montou o prompt automaticamente. Os prompts gravados comprovam essa passagem.

Esta prova usa **um serviço InterMesh e um runner sequencial**, com três adaptadores. Não comprova comunicação direta entre três máquinas, negociação descentralizada, retomada das sessões nativas dos fornecedores ou coordenação espontânea por agentes. Recuperação comprovada: memória compartilhada do InterMesh após reinício normal, não recuperação de crash durante inferência.

## Falhas e limites

- Sandbox impediu cache npm e localização do diretório de usuário pelo Codex; operações necessárias foram executadas com autorização elevada. Nenhum bypass perigoso de aprovação foi passado às CLIs.
- Qwen instalado localmente para a prova. Script opcional de captura de áudio não foi habilitado. Qwen avisou sobre possível uso elevado de memória com Node 24; não houve falha observada.
- Primeira validação final foi inadequada; houve intervenção de engenharia no prompt da sexta chamada. Portanto a conclusão não é “ciclo integralmente autônomo”.
- Parser da sexta chamada não aceita Markdown no veredito. Falha mantida no resultado bruto.
- Modelos geraram texto/código; runner materializou arquivos, inseriu mutação, executou testes e commits. Não se deve atribuir execução de Git/testes às IAs.
- Exemplo pequeno, sem concorrência, particionamento de rede, falhas de provedor ou tarefas longas. Não demonstra capacidade universal de correção nem prontidão para produção.
- Codex estava em sandbox read-only; Qwen em plan com orçamento zero de ferramentas; Claude sem ferramentas. Plugins do harness continuam código local confiável, não sandbox de código arbitrário.

## Reprodução

`node intermesh/poc/run.mjs` cria outra execução isolada, usando logins locais. Pode consumir créditos/assinaturas. Requer caminhos dos executáveis ajustados ao ambiente e Qwen instalado em `poc/tools`. `validate.mjs CAMINHO_DA_EXECUCAO` é a intervenção de validação adicional, não parte do primeiro fluxo automático. `evidence.mjs CAMINHO_DA_EXECUCAO` agrega métricas e exporta memória/eventos; a recuperação de modelo Codex neste coletor está vinculada à pasta de sessões da data desta execução.
