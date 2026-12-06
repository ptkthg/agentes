# Intermesh

Atualização 0.2: [critérios de produção](CONSTRAINTS.md), [auditoria estrutural](PRODUCTION-AUDIT.md), [runbook](PRODUCTION-RUNBOOK.md) e [gates de liberação](readiness.json). **Produção permanece bloqueada.**

Serviço independente de fornecedores para delegação assíncrona entre pares. Node.js 24+, SQLite nativo, nenhum pacote de runtime. Estado: **base funcional experimental**, não produto pronto para produção ou certificação universal.

Evolução atual: consulte [auditoria](AUDIT.md) e [operação dos novos módulos](OPERATIONS.md). Inclui mensageria persistente com retries, SSE, memória versionada, permissões por operação, negociação por capacidades, worktrees Git e dispatch de revisão independente. Os documentos vinculados substituem as limitações históricas abaixo quando indicam recursos já implementados.

## Iniciar

No PowerShell, dentro desta pasta:

```powershell
Copy-Item config.example.json config.json
$env:INTERMESH_TOKEN = node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
node cli.mjs serve config.json
```

Em outro terminal, configure o mesmo token e execute:

```powershell
node cli.mjs discover config.json
node cli.mjs send config.json local echo "Revise este plano"
node cli.mjs get config.json local ID_RETORNADO
npm.cmd test
```

Instalação opcional do comando `intermesh`: `./install.ps1` no Windows ou `sh install.sh` em Linux/macOS. Usa `npm link` no prefixo do usuário. Remoção: `npm unlink -g intermesh`. O serviço roda em primeiro plano; supervisão deve ser configurada pelo operador.

## Linguagem natural e MCP

Configure no cliente MCP um servidor stdio com `command: node`, `args: [CAMINHO_ABSOLUTO/cli.mjs, mcp, CAMINHO_ABSOLUTO/config.json]` e o token em variável de ambiente. Ferramentas: `discover`, `delegate`, `task`. O modelo do cliente interpreta pedidos como “integre o Codex”, descobre os adaptadores habilitados, delega e consulta resultados. Não há um segundo modelo ou parser de linguagem natural embutido.

Claude Code, Codex, Qwen, Gemini, Kimi e Cursor são **alvos de integração**, não integrações certificadas nesta entrega. Clientes com MCP stdio podem consumir as ferramentas; execução por CLI exige um wrapper configurado e a instalação/autenticação oficial do fornecedor. Não são presumidas flags ou APIs privadas desses produtos.

## Plugins

Adaptador SDK/API: configure `adapters.nome = {"kind":"module","path":"/caminho/plugin.mjs","options":{}}`. O módulo exporta `async function execute(task, options)` e retorna texto. `task` contém `id`, `context`, `prompt`. Use o ID como chave de idempotência no provedor. Plugins são código local confiável, com as permissões do serviço; não são sandbox.

Adaptador CLI: `{"kind":"cli","command":"/caminho/executavel","args":[],"cwd":"/workspace-isolado","env":["PROVIDER_TOKEN"],"timeoutMs":60000}`. Recebe uma linha JSON no stdin e retorna texto no stdout. Wrappers traduzem esse contrato para cada fornecedor. Não há shell, comandos vindos do prompt ou liberação automática de permissões. Saída limitada a 1 MiB. Timeout e kill switch encerram a árvore de processos no Windows (`taskkill /T /F`); em POSIX apenas o filho direto recebe SIGKILL, sem garantia sobre descendentes.

Para pares bidirecionais, configure cada nó em `peers` do outro. URLs e nomes de variáveis de token são explícitos. `discover` consulta Agent Cards desses pares em paralelo; não faz varredura de rede nem descobre máquinas desconhecidas. Clientes podem consultar tarefas após reconexão pelo ID persistente. Não há broker central.

## Arquitetura e segurança

CLI/MCP → HTTP autenticado → SQLite → workers limitados → plugin. Cada nó possui banco e configurações próprios. O claim é uma atualização SQLite atômica; replay com a mesma chave retorna a mesma tarefa e conteúdo conflitante é rejeitado. Eventos registram transições sem incluir prompts. `/health` informa workers ativos. Prompts e resultados ficam em texto no banco: proteja o diretório com ACL e criptografia de disco.

O listener aceita apenas loopback. Exposição remota exige proxy TLS autenticado, limites de conexão e configuração de `publicUrl` apontando para `/a2a`. Clientes rejeitam HTTP remoto e redirects. Tokens devem ter pelo menos 32 caracteres e ser provisionados fora do arquivo. Todos os portadores do token de um nó têm o mesmo acesso; não há isolamento multitenant. Use um processo, usuário e banco por domínio de confiança. Não rode dois serviços sobre o mesmo banco: a recuperação marca tarefas `working` como `interrupted` ao iniciar.

Não há replay automático de tarefas interrompidas: um plugin pode já ter realizado efeitos externos. Não existe garantia exactly-once para esses efeitos. Reinicie com uma nova chave somente depois de verificar o destino. Use contêineres ou usuários restritos para execução de ferramentas capazes de escrever; `cwd` não é barreira de segurança.

## Protocolos e validação

MCP: perfil stdio legado `2025-06-18`, initialize, ping, tools/list e tools/call. A2A: subconjunto JSON-RPC `0.3.0`, Agent Card, message/send e tasks/get, sem streaming, push ou cancelamento. Não implementa A2A 1.0 nem MCP 2026. Fontes: https://a2a-protocol.org/latest/whats-new-v1/ e https://modelcontextprotocol.io/specification/2025-06-18/server/tools . A implementação não foi submetida a uma suíte oficial de conformidade.

`npm test` verifica deduplicação, conflito de replay, claim exclusivo, autenticação HTTP, descoberta, execução e consulta em dois serviços independentes, leitura A2A e bloqueio de HTTP remoto. Não verifica fornecedores reais, instaladores em outros sistemas ou isolamento por contêiner.

## Escopo ainda pendente

Esta entrega não automatiza negociação de responsabilidades, sincronização Git, revisão cruzada, resolução de conflitos, gossip/mDNS, outbox persistente de envio remoto, retentativas de rede, rotação de credenciais ou autenticação OAuth. Contexto é texto explícito e um identificador persistente; não é indexação ou compartilhamento automático do repositório. Plugins podem implementar API/SDK, mas não há conectores desses tipos testados com fornecedores nesta versão.

Antes de produção: implementar esses fluxos com políticas de escopo, testes de recuperação em disco e falhas de rede, testes MCP completos, conformidade A2A, testes de integração dos fornecedores, quotas de armazenamento, redaction, backup/restore SQLite e observabilidade exportável. Sincronização de código deve usar worktrees isolados e merges verificáveis, nunca sobrescrever automaticamente alterações humanas.
