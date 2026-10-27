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

| ID | Requisito | Critério de aceitação |
|---|---|---|
| RNF-01 | **Arquitetura distribuída**: o sistema deve ser constituído por componentes independentes e implantáveis separadamente. | Inclui uma aplicação web, um backend principal, serviços de suporte e um componente independente de notificações. |
| RNF-02 | **Interoperabilidade**: os componentes devem comunicar através de interfaces explicitamente definidas. | São utilizadas APIs síncronas e comunicação assíncrona baseada em mensagens ou eventos, com formatos documentados. |
| RNF-03 | **Tolerância a falhas parciais**: a falha de um componente não deve indisponibilizar funcionalidades não relacionadas. | A indisponibilidade das notificações não impede a consulta de linhas, paragens, horários ou bilhetes. |
| RNF-04 | **Resiliência na comunicação**: o sistema deve tratar timeouts, indisponibilidade temporária e falhas de comunicação. | Existem timeouts, retries controlados, tratamento explícito de erros e mecanismos de recuperação. |
| RNF-05 | **Idempotência e prevenção de duplicados**: as operações não devem produzir efeitos duplicados após retries. | Uma falha de comunicação não origina dois bilhetes, duas validações ou notificações duplicadas. |
| RNF-06 | **Consistência dos dados**: operações que envolvam vários componentes devem preservar a consistência do sistema. | Existem mecanismos de sincronização, confirmação, compensação ou processamento de eventos. |
| RNF-07 | **Integridade e histórico**: as alterações relevantes devem ser preservadas para consulta posterior. | São mantidos históricos de validações, alterações, perturbações, subscrições e notificações. |
| RNF-08 | **Observabilidade**: o sistema deve permitir monitorizar o funcionamento e diagnosticar falhas. | Existem logs, métricas e mecanismos de monitorização adequados. |
| RNF-09 | **Desempenho**: as operações principais devem responder dentro de tempos aceitáveis. | A equipa deve definir metas quantitativas, por exemplo, consultas em menos de 2 segundos e validações em menos de 1 segundo sob carga normal. |
| RNF-10 | **Disponibilidade**: as funcionalidades críticas devem permanecer disponíveis perante falhas temporárias. | Deve ser definido um objetivo de disponibilidade, por exemplo 99,5%, e demonstrada a recuperação após falhas. |
| RNF-11 | **Segurança**: os dados, credenciais e configurações sensíveis devem ser protegidos. | Os secrets não são armazenados no código-fonte, o acesso é controlado por perfis e são realizados testes de segurança. |
| RNF-12 | **Testabilidade e qualidade**: o sistema deve ser validado automaticamente. | Existem testes unitários, de integração, de sistema/end-to-end, testes de falhas e análise estática. |
| RNF-13 | **Deployability**: os componentes devem ser empacotados e implantados automaticamente. | Os componentes são containerizados, os artefactos são versionados e o deployment é executado pelo pipeline CI/CDE/CD. |
| RNF-14 | **Reprodutibilidade**: os ambientes devem poder ser recriados de forma consistente. | A infraestrutura e a configuração são versionadas e existem ambientes distintos de desenvolvimento e produção. |
| RNF-15 | **Recuperação de deployments**: deployments falhados devem ser detetados e recuperáveis. | Existem validações pós-deployment e mecanismos de rollback ou recuperação equivalente. |
| RNF-16 | **Manutenibilidade e evolutividade**: alterações num componente devem minimizar o impacto nos restantes. | As responsabilidades estão delimitadas, as interfaces documentadas e os componentes podem evoluir independentemente. |
| RNF-17 | **Rastreabilidade**: deve ser possível relacionar requisitos, código, testes, artefactos e versões implantadas. | Cada versão implantada pode ser associada ao código, aos artefactos gerados e aos resultados dos testes. |
| RNF-18 | **Usabilidade**: a aplicação web deve permitir aos passageiros utilizar as funcionalidades principais de forma clara. | Os fluxos de consulta, aquisição de bilhetes e gestão de subscrições são compreensíveis e apresentam mensagens de erro adequadas. |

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

