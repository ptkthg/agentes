# Auditoria de produção

## Componentes preservados
Fila SQLite, contratos CLI/MCP/A2A legado, plugins configurados, HTTP loopback autenticado, inbox/outbox, CAS de memória, worktrees Git e suíte de regressão. A prova anterior comprova três CLIs reais, mas não autonomia completa ou rede distribuída.

## Achados antes das alterações

1. **Crítico:** módulos JS executam no processo servidor, com acesso a segredos e possibilidade de bloquear shutdown/event loop. Subprocesso sozinho não é sandbox.
2. **Alto:** abrir Store faz UPDATE global de working sem proprietário/lease. Uma segunda instância altera trabalho ativo da primeira.
3. **Alto:** idempotência compara prompt e adapter, mas não contexto; chave reutilizada pode associar resultado a contexto errado.
4. **Alto:** token primário é administrador; read permite ler qualquer contexto e eventos. Não há isolamento multitenant comprovado.
5. **Alto:** filas, conexões e persistência sem quota; body é limitado, mas armazenamento pode crescer indefinidamente.
6. **Alto:** task/event e memory/event em instruções separadas; crash pode deixar auditoria incompleta.
7. **Alto:** plugins sem cancelamento cooperativo; timeout CLI não encerra descendentes.
8. **Médio:** negociação não é idempotente; falha entre proposta/aceite/submissão deixa estado parcial.
9. **Médio:** MCP usa schemas permissivos e erros genéricos; A2A parcial. Não há certificação.
10. **Médio:** memória guarda só última versão; sem recuperação histórica ou retrieval.
11. **Médio:** requests remotos não possuem cliente mTLS; resposta e metadados externos precisam de limites.
12. **Médio:** distribuição usa carga apenas da chamada local, sem informação de capacidade reservada no receptor.
13. **Médio:** Git não impede toda configuração executável do repositório (filters/drivers) e não valida semântica de resolução.
14. **Médio:** runner PoC precisou de correção humana e parser de PASS é frágil. Prompts históricos são concatenados sem delimitação robusta.

## Estratégia
Corrigir ownership, transações e autorização antes de ampliar autonomia. Adicionar gates fail-closed e evidências independentes. Não habilitar automaticamente código/credenciais descobertos. Sandbox real requer backend de isolamento do SO/contêiner e testes hostis; indisponibilidade do backend deve bloquear execução protegida, nunca degradar silenciosamente para processo comum.

Ver CONSTRAINTS.md para critérios. Este documento não é atestado de segurança nem autorização de implantação.
