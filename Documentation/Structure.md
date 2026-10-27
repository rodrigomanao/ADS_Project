# MetroIsJustABus — especificação inicial de requisitos

**Versão:** 0.2 
**Data:** 29 de setembro de 2026  
**Fonte:** `...\ADS_Project\documentation\Automated_Software_Development_Project_Complete.v1.0.pdf`, versão 1.0, 29 de setembro de 2026.  
**Âmbito:** análise inicial para o marco de requisitos de 27 de outubro. Apenas o enunciado acima foi analisado, não foram fornecidos outros depoimentos de stakeholders.

## 1. Objetivo e intervenientes

O sistema apoia uma rede urbana de autocarros. Os **passageiros** consultam a rede e o serviço, adquirem e usam bilhetes, seguem informação relevante e recebem notificações. O **pessoal operacional** mantém informação da rede e dos horários, gere perturbações e informação de bilheteira e consulta de atividade e ocupação. A **equipa de desenvolvimento** deve entregar e operar um sistema distribuído e demonstrar, com evidência, como utilizou e validou IA ao longo do projeto.


## 2. Requisitos funcionais

| ID | Requisito inicial | Origem no enunciado | Critério de verificação inicial |
|---|---|---|---|
| RF-01 | O passageiro deve poder consultar a rede, as linhas e as paragens. | Descrição técnica, p. 7 | Uma consulta apresenta linhas e as respetivas paragens. |
| RF-02 | Cada linha deve apresentar a sequência ordenada das suas paragens. | Descrição técnica, p. 7 | A ordem mostrada corresponde à ordem configurada. |
| RF-03 | O passageiro deve poder consultar horários e viagens programadas, incluindo as horas previstas por paragem. | Descrição técnica, p. 7 | É possível escolher uma linha e identificar viagens e horas por paragem. |
| RF-04 | O sistema deve suportar variações de horário por dia da semana ou por outras condições operacionais. | Descrição técnica, p. 7 | Consultas em condições distintas devolvem o horário aplicável. |
| RF-05 | O pessoal operacional deve poder registar e gerir perturbações, incluindo atrasos, cancelamentos e desvios. | Descrição técnica, p. 7 | Uma perturbação criada ou alterada fica disponível para consulta. |
| RF-06 | As perturbações devem poder afetar linhas, paragens, viagens específicas ou períodos de operação. | Descrição técnica, p. 7 | A perturbação é associada ao âmbito configurado. |
| RF-07 | A informação apresentada aos passageiros deve refletir as alterações conhecidas à operação normal. | Descrição técnica, p. 7 | Uma viagem afetada apresenta o aviso e o estado correspondente. |
| RF-08 | O sistema deve representar diferentes tipos de bilhete com preço, validade, condições de uso e/ou número de viagens permitidas. | Descrição técnica, p. 7 | As características aplicáveis de cada tipo podem ser consultadas. |
| RF-09 | O passageiro deve poder adquirir bilhetes e consultar os bilhetes da sua conta. | Descrição técnica, p. 7 | Um bilhete adquirido aparece na conta correta. |
| RF-10 | O sistema deve avaliar a validade de um bilhete no momento de uma tentativa de uso, considerando tipo, estado, validações anteriores e hora quando aplicável. | Descrição técnica, p. 7 | Casos válidos e inválidos produzem decisões distintas e justificáveis. |
| RF-11 | O sistema deve registar as validações bem-sucedidas. | Descrição técnica, p. 7 | Uma validação aceite fica no histórico; uma rejeitada não conta como uso bem-sucedido. |
| RF-12 | O pessoal operacional deve poder consultar a utilização dos bilhetes e a atividade de validação. | Descrição técnica, p. 7 | Um operador consulta registos de uso e validação. |
| RF-13 | O sistema deve acompanhar a ocupação das viagens programadas e a capacidade disponível, considerando a atividade dos passageiros, incluindo validações, quando aplicável. | Descrição técnica, p. 7 | A ocupação/capacidade de uma viagem pode ser consultada e é atualizada pelos eventos definidos. |
| RF-14 | O pessoal operacional deve poder consultar a informação de ocupação/capacidade; os passageiros devem recebê-la quando apropriado. | Descrição técnica, p. 7 | O operador vê os dados; a regra de exposição aos passageiros fica documentada. |
| RF-15 | O passageiro deve poder criar uma conta. | Descrição técnica, p. 7 | É possível criar uma conta com os dados definidos. |
| RF-16 | O passageiro deve poder subscrever a linhas, paragens ou viagens e gerir essas subscrições e controlar as preferências de notificação. | Descrição técnica, p. 7 | Uma subscrição e uma preferência podem ser criadas, consultadas e alteradas. |
| RF-17 | Quando ocorre uma alteração relevante, o sistema deve identificar os passageiros afetados e notificá-los conforme as suas subscrições e preferências. | Descrição técnica, p. 7 | Só os subscritores abrangidos recebem a notificação prevista. |
| RF-18 | O pessoal operacional deve poder fazer a manutenção da informação da rede e dos horários e gerir informação relacionada com bilhetes. | Descrição técnica, p. 7 | Operações autorizadas de manutenção ficam refletidas nas consultas. |
| RF-19 | O pessoal operacional deve poder fazer o registo de perturbações e gerir as mesmas. | Descrição técnica, p. 7 | É possível criar uma perturbação e gerir a mesma. |
| RF-20 | Alterações efetuadas pelo pessoal operacional devem refletir-se na informação consumida pelos passageiros e, quando relevantes, originar notificações. | Descrição técnica, p. 7 | Uma alteração propaga-se às consultas e ao fluxo de notificações aplicável. |
| RF-21 | **Candidato a requisito:** conservar o histórico de atividade e operação que a equipa considerar necessário. O enunciado assinala a possível relevância deste histórico, mas não define o seu alcance. | Descrição técnica, pp. 7–8 | Definir que dados históricos são necessários e verificar a sua recuperação. |

## 3. Requisitos não funcionais e restrições de arquitetura

| ID | Requisito inicial | Origem no enunciado | Evidência de verificação |
|---|---|---|---|
| RNF-01 | A solução deve ser distribuída e composta por aplicações/componentes com fronteiras explícitas. | Aplicação e arquitetura, p. 8 | Diagrama, interfaces e instalações independentes. |
| RNF-02 | Deve existir uma aplicação web para passageiros, um backend central e pelo menos um backend de apoio instalado de forma independente. | Aplicação e arquitetura, p. 8 | Serviços em execução e identificáveis. |
| RNF-03 | A capacidade de notificar através de uma fronteira de aplicação independente. | Aplicação e arquitetura, p. 8 | Fluxo de notificação entre aplicações demonstrado. |
| RNF-04 | Os componentes devem comunicar por interfaces e dados definidos explicitamente, com comunicação síncrona e assíncrona baseada em eventos onde apropriado. | Comunicação e integração, pp. 8–9 | Contratos de API/eventos e testes entre componentes. |
| RNF-05 | O sistema deve tratar falhas de comunicação, timeouts, indisponibilidade temporária, tentativas repetidas e mensagens/operações duplicadas. | Descrição técnica, p. 8; Comunicação, pp. 8–9 | Testes de falha, recuperação e repetição. |
| RNF-06 | Operações que envolvam vários componentes devem preservar a consistência definida para o respetivo processo. | Comunicação e integração, p. 9 | Invariantes documentados e testes de integração/falha. |
| RNF-07 | Uma falha num componente não deve tornar indisponíveis funcionalidades sem dependência necessária desse componente. | Descrição técnica, p. 8 | Ex.: falhar notificações sem impedir consultas de linhas e horários. |
| RNF-08 | Devem existir testes automatizados unitários, de integração e de sistema/ponta a ponta, incluindo interfaces, falhas e cenários de recuperação. | Testes e verificação, p. 9 | Suítes executadas e resultados registados. |
| RNF-09 | Devem existir verificações automáticas de qualidade do código e análise estática, além de técnicas adicionais adequadas aos requisitos funcionais e não funcionais identificados. | Testes e verificação, p. 9 | Resultados na pipeline. |
| RNF-10 | A pipeline CI/CDE/CD deve compilar, testar, verificar qualidade, produzir artefactos versionados, integrar e validar o sistema e implementação automaticamente nos ambientes de desenvolvimento e/ou produção com portas de validação antes de produção. | CI/CDE/CD, p. 9 | Execuções da pipeline, artefactos e decisões de promoção. |
| RNF-11 | Deve ser possível relacionar versões de código, artefactos gerados e versões instaladas. | CI/CDE/CD, p. 9 | Identificadores de commit, versão de imagem e instalação. |
| RNF-12 | Devem existir ambientes separados de desenvolvimento e produção, onde o ambiente de desenvolvimento inclui runner CI/CD self-hosted e execução de testes de integração/sistema, suportando o processo de desenvolvimento e entrega e o ambiente de produção deve alojar a versão de produção e os seus componentes de suporte. | Instalação e infraestrutura, p. 9 | Configuração e execução verificáveis em ambos os ambientes. |
| RNF-13 | Componentes e serviços de apoio devem ser contentorizados, com configuração de infraestrutura e instalação versionada e reproduzível. | Instalação e infraestrutura, pp. 9–10 | Reconstrução documentada dos ambientes. |
| RNF-14 | A instalação deve gerir configuração, segredos, dados persistentes, redes e dependências, com uma estratégia de instalação, validação e recuperação de falhas. | Instalação e infraestrutura, p. 10 | Configuração, ensaio de instalação e recuperação. |
| RNF-15 | A operação deve incluir observabilidade suficiente para detetar e diagnosticar falhas. | Fase de instalação/monitorização, p. 3; relatório, p. 5 | Registos, métricas e demonstração de diagnóstico. |

## 4. Ambiguidades, lacunas e decisões a obter

Não há respostas no enunciado para os pontos abaixo. **Nenhuma das opções é assumida como requisito confirmado.** A equipa deve registar a resposta, a fonte e a data de cada decisão.

| ID | Pergunta a esclarecer | Consequência se ficar aberta | Prioridade |
|---|---|---|---|
| Q-01 | Quais são as regras exatas de cada tipo de bilhete: início da validade, expiração, transferências e consumo de viagens? | Não é possível especificar completamente RF-08 a RF-11. | Alta |
| Q-02 | Que dados identificam uma tentativa de validação: bilhete, viagem, paragem, instante e identificador único da operação? | Afeta controlo de duplicados e auditoria. | Alta |
| Q-03 | Que canal de notificação é exigido ou aceite: aplicação web, correio eletrónico, outro? Há exigência de confirmação de entrega? | Afeta arquitetura e critérios de teste de RF-17. | Alta |
| Q-04 | Qual o efeito preciso de um desvio ou cancelamento nos horários e nas paragens apresentados? | Afeta RF-05 a RF-07 e a consistência das consultas. | Alta |
| Q-05 | Existem papéis de operador distintos e que operações pode cada um executar? | Afeta autorização e interfaces operacionais. | Média |
| Q-06 | Quais são as regras de alteração de horários e de viagens já em curso ou previamente consultadas? | Afeta versionamento, histórico e notificações. | Média |
| Q-07 | Que infraestrutura e recursos estão disponíveis para os ambientes, runner self-hosted e produção? | Afeta o plano de instalação e custos. | Alta |
| Q-08 | Podemos importar dados iniciais oficiais de uma rede e horários ou devem ser criados dados de demonstração? | Afeta testes, preparação e demonstração. | Média |

## 5. Decomposição inicial de componentes

1. **Aplicação web de passageiros:** consultas, conta, bilhetes, subscrições e avisos.
2. **Backend central:** informação da rede, horários, viagens e coordenação da informação apresentada ao passageiro; API explícita para a aplicação web.
3. **Componente de bilheteira/validação:** informações de bilhetes, aquisição, validações e histórico;
4. **Componente de notificações:** subscrições, seleção dos destinatários e envio; obrigatoriamente atravessa uma fronteira de aplicação independente.
5. **Persistência e infraestrutura:** armazenamento dos dados necessários, mecanismo assíncrono, observabilidade e pipeline.



## 6. Registo do uso de IA nesta versão

| Campo | Registo |
|---|---|
| Tarefa delegada | Extração e organização inicial de requisitos, restrições, lacunas e hipótese de componentes a partir do enunciado PDF. |
| Ferramenta | Assistente Codex-> GPT-SOL6.0 |
| Entrada | Enunciado v1.0 fornecido pelo utilizador; pedido para executar o primeiro passo do projeto. |
| Saída | Este documento, versão 0.1. |
| Verificação efetuada | Leitura do texto das 10 páginas e confronto das entradas com as secções relevantes do enunciado. Não foram executados testes ao sistema. |
| Revisão humana | Equipa e, quando necessário, docentes/stakeholders. |

