# Agentes

Coleção dos agentes de IA que eu crio, organizados por categoria. Cada agente tem um repositório próprio, com código, testes, CI e uma demonstração. Esta página é o índice.

**Regra que todos seguem:** o código decide, a IA explica. Quem dá o veredito é código determinístico e testado; o modelo de IA recebe o resultado pronto e explica em linguagem simples. Ele não tem acesso de escrita a nada e não muda resultado.

## Instalar

**Claude Code** (instala direto da coleção):

```
/plugin install deploy-receipt --marketplace ptkthg/agentes
```

Em versões mais antigas do Claude Code, use dois passos: `/plugin marketplace add ptkthg/agentes` e depois `/plugin install deploy-receipt@agentes`.

Depois é só pedir em linguagem natural ("confere se o que roda nas VPS é o que o CI aprovou") ou chamar `/deploy-receipt:recibo-deploy`.

**Codex:** clone o repositório do agente e abra o Codex na pasta. A skill fica em `.agents/skills/` e é carregada automaticamente.

```bash
git clone https://github.com/ptkthg/deploy-receipt && cd deploy-receipt && codex
```

## Categorias

| Categoria | O que entra aqui |
|---|---|
| [DevSecOps](#devsecops) | segurança de pipeline, supply chain, CI/CD e deploy |
| [Blue Team / SOC](#blue-team--soc) | detecção, triagem e resposta a alertas |
| [DFIR](#dfir) | investigação forense e resposta a incidentes |
| [GRC e Identidade](#grc-e-identidade) | conformidade, acessos e governança |

---

### DevSecOps

| Agente | Pergunta que responde | Stack | Status |
|---|---|---|---|
| [Recibo de Deploy](https://github.com/ptkthg/deploy-receipt) | A imagem rodando na VPS é a mesma que o pipeline analisou e aprovou? | Python · Docker Compose · SSH somente leitura · GitHub Actions · Claude | MVP com demo |

### Blue Team / SOC

_Nenhum agente publicado ainda._

### DFIR

_Nenhum agente publicado ainda._

### GRC e Identidade

_Nenhum agente publicado ainda._

---

## Infraestrutura para agentes

| Projeto | O que faz | Status |
|---|---|---|
| [InterMesh](intermesh/) | Conecta agentes de IA como pares via HTTP/A2A e MCP. | Alpha |

## Como adicionar um agente

1. Criar o repositório do agente com o [modelo de README](MODELO-README.md) e a skill em `.agents/skills/`.
2. Criar o plugin em `plugins/<agente>/` (com `.claude-plugin/plugin.json` e `skills/`) e registrá-lo em `.claude-plugin/marketplace.json`. Validar com `claude plugin validate .`.
3. Adicionar uma linha na tabela da categoria certa (ou criar a categoria).
4. Atualizar a seção "Agentes" no [README do perfil](https://github.com/ptkthg/ptkthg).

Checklist mínimo para entrar no índice:

- [ ] responde **uma** pergunta clara
- [ ] demonstração que roda localmente em poucos minutos
- [ ] testes e CI verdes
- [ ] a IA não tem permissão de escrita e não decide o resultado
- [ ] modelo de ameaças do próprio agente documentado
