# Agentes

Coleção dos agentes de IA que eu crio, organizados por categoria. Cada agente tem um repositório próprio, com código, testes, CI e uma demonstração. Esta página é o índice.

**Regra que todos seguem:** o código decide, a IA explica. Quem dá o veredito é código determinístico e testado; o modelo de IA recebe o resultado pronto e explica em linguagem simples. Ele não tem acesso de escrita a nada e não muda resultado.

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

## Como adicionar um agente

1. Criar o repositório do agente com o [modelo de README](MODELO-README.md).
2. Adicionar uma linha na tabela da categoria certa (ou criar a categoria).
3. Atualizar a seção "Agentes" no [README do perfil](https://github.com/ptkthg/ptkthg).

Checklist mínimo para entrar no índice:

- [ ] responde **uma** pergunta clara
- [ ] demonstração que roda localmente em poucos minutos
- [ ] testes e CI verdes
- [ ] a IA não tem permissão de escrita e não decide o resultado
- [ ] modelo de ameaças do próprio agente documentado
