# Preenchimento dos períodos — versão 2.1.0

## Escopo

O preenchimento atua somente no caminho `/work-orders` de `portalconsultor.dgbtecnologia.com.br`. Sem projeto escolhido no popup, não abre as listas de cliente e projeto, e o único botão acionado é **Adicionar Período**. Com um projeto escolhido, também abre os combos **Cliente** e **Projeto** e clica nas opções de texto exato. As únicas chamadas de API são as leituras `GET` da lista de projetos. Não há clique em Salvar OS.

## Lista e escolha de projetos

`lerProjetosDoPortal` roda na aba do portal (`world: 'MAIN'`, com os cookies da sessão) e junta as alocações de `/api/analysts/{analyst.id}/projects` aos nomes de `/api/projects` e `/api/clients`, descartando projetos inativos. Em 02/12/2026, o resultado coincidiu com as opções do formulário para cada cliente (6 projetos em 2 clientes). O popup salva a lista em `projetos`/`projetosAtualizadosEm` e a escolha de cada turno em `projetoPorPeriodo`, e mostra uma única lista agrupada por cliente (`optgroup`).

Ao preencher com um projeto, `preencherOrdemServico` recebe `selecao: {cliente, projeto}` (nomes). Primeiro encerra o acompanhamento anterior; depois escolhe o cliente se ele for diferente do atual (a troca recria os períodos no portal), garante a quantidade de períodos do turno e escolhe o projeto em cada um deles. Os combos são componentes Radix: `click()` no gatilho abre a lista e `click()` na opção (`[role="option"]`) atualiza o estado do formulário. Se a opção não aparecer, a lista é fechada com Escape e o preenchimento para com mensagem, sem alterar horários. Os horários são aplicados por último, porque o portal os apaga ao trocar o projeto.

## Fluxo

O popup persiste início e fim do expediente (`inicio`/`fim`, `HH:MM`), turno (`periodo`: `dia`, `manha` ou `tarde`) e intervalo, calcula os horários com `horariosDaJornada` e injeta `preencherOrdemServico` no frame com o formulário, passando esses horários em `configuracao.horarios`. No dia inteiro, o script identifica os cartões numerados 1 e 2 e cria o segundo se necessário; em meio período, usa só o cartão 1 com `início–12:00` ou `13:00–fim` e nunca aciona **Adicionar Período**. Em seguida, ele e preenche os inputs de horário com o setter nativo e eventos input/change, compatíveis com os campos controlados pelo portal.

Um MutationObserver acompanha a página após fechar o popup. Alterações no texto do projeto, substituição do cartão e resets de campos vazios provocam o preenchimento após o intervalo configurado. A escrita só ocorre quando o valor difere do esperado, evitando ciclos do próprio observer. Outros campos e períodos além dos do turno não são alterados; em meio período, o popup avisa quantos períodos excedentes existem. Sem `configuracao.horarios`, o script usa o dia inteiro, como nas versões anteriores.

Um ouvinte de clique em fase de captura identifica o botão da lixeira (ícone `svg` com `trash` na classe) dentro de um cartão de período. Depois desse clique, a recriação automática do segundo período é desativada, porque uma remoção feita pelo usuário não pode ser distinguida, pelo DOM, do reset causado pela troca de cliente. Na atualização seguinte, os projetos acompanhados são reassociados aos cartões restantes sem escrever horários; assim, a renumeração do período que sobrou não é tratada como troca de projeto. Até a versão 1.1.0, o período removido voltava após o intervalo e o restante podia receber os horários do período 1.

Uma nova execução desconecta o observer e o ouvinte de clique anteriores antes de instalar outro. Recarregar a página encerra o acompanhamento. Ao mudar o início ou o fim no popup, execute Preencher períodos para aplicá-la à página.

## Gestão de OS até hoje

`gestao.js` é declarado em `content_scripts` para `https://portalconsultor.dgbtecnologia.com.br/*`, porque o portal é uma SPA e a Gestão de OS pode ser aberta pelo menu sem recarregar. O script lê `ateHoje` (padrão `false`) de `chrome.storage.local` e só age em `/search`, no `input[type="date"]` cujo rótulo é **Até**. O valor é a data local do navegador, escrito com o setter nativo e eventos input/change.

A escrita ocorre uma vez por elemento do filtro (um `WeakSet` registra os já tratados), novamente após um clique em **Limpar** (50 ms depois, para o portal restaurar o padrão antes) e quando a opção é ligada com a página aberta (`chrome.storage.onChanged`). Datas alteradas pelo usuário depois disso são preservadas. O script não clica em **Pesquisar**: a lista do portal só carrega com esse clique.

O popup salva a chave ao alternar, sem depender de **Salvar configuração**.

## Painel fixo

Um popup de ação do navegador fecha quando perde o foco, e isso não pode ser desativado. O painel fixo contorna essa limitação: `painel.js`, content script do portal, lê `painelFixo` de `chrome.storage.local` e, quando ativo, insere em `document.documentElement` (fora da raiz React do portal) um host com Shadow DOM. Ele contém uma barra arrastável e um iframe com `popup.html?modo=painel`. Por isso `popup.html`, `popup.css` e `popup.js` estão em `web_accessible_resources`, restritos ao portal. Chromium não aplica a CSP da página (`default-src 'self'`) a esses recursos da extensão; isso não pôde ser verificado com a extensão instalada pelo agente.

- O botão **📌 Fixar na página** alterna `painelFixo`; cada aba do portal reage por `chrome.storage.onChanged`, e o estado persiste entre recarregamentos até ser desafixado.
- Em modo painel, o popup oculta o cabeçalho e o botão de fixar e envia sua altura ao content script com `postMessage` (origem de destino: o portal). O content script só aceita a mensagem do próprio iframe e da origem da extensão e limita a altura à janela.
- O arrasto usa eventos de ponteiro na barra, desativa os eventos do iframe durante o movimento e salva `painelPosicao`, ajustada para continuar visível.
- O preenchimento injeta o script só no documento principal da aba (antes, `allFrames`), porque o formulário não usa iframes e o próprio painel é um iframe da extensão.

## Escolhas iguais em todas as janelas

O popup e cada painel fixo aberto são instâncias independentes de `popup.html`. Até a versão 1.8.0, jornada, turno e intervalo só eram salvos ao clicar em **Preencher períodos** ou **Salvar configuração**, e cada instância lia o armazenamento uma única vez, ao abrir. Um painel aberto com a jornada de 8 horas continuava com ela depois que o popup passava para 9 horas: preencher por ele gerava a tarde até 17:00 e gravava 8 horas de volta, e a próxima abertura do popup também vinha com 8 horas.

Desde a 1.8.1, mudar jornada, turno ou intervalo salva na hora (`salvarEscolhas`), e todas as instâncias escutam `chrome.storage.onChanged` para atualizar jornada, turno, intervalo, horas extras, as chaves de opção, o estado do painel fixo, a lista de projetos e o projeto de cada turno. Valores atribuídos por código não disparam `change`, então uma instância não salva de novo o que recebeu de outra.

O acompanhamento já instalado na página guarda os horários da execução em que foi criado. Depois de mudar a jornada, clique em **Preencher períodos** de novo para aplicá-la ao formulário aberto.

## Horas extras

`ehHorasExtras` reconhece o projeto pelo nome, sem acentos e sem diferenciar maiúsculas (`HORA(S) EXTRA(S)`, com espaço ou hífen). Com esse projeto escolhido, o popup mostra o seletor `horasExtras` (1 a 3, salvo em `chrome.storage.local`), desativa o turno e passa `horasExtras` para `horariosDaJornada`, que devolve um único período do `fim` configurado até essa hora mais a quantidade escolhida. O preenchimento segue igual: escolhe cliente e projeto e aplica os horários no período 1, sem adicionar outro.

## Confirmação de “Salvar mesmo assim”

`confirmacao.js`, content script do portal, lê `confirmarSalvar` (padrão `false`) de `chrome.storage.local` e reage a mudanças sem recarregar a página. Com a opção ligada, um clique com `isTrusted` em um botão cujo texto começa por “Salvar” (exceto o próprio “Salvar mesmo assim”), ou um `submit` com `isTrusted`, arma a confirmação por 10 segundos. Um `MutationObserver` procura então um botão habilitado com o texto exato “Salvar mesmo assim” (sem diferenciar maiúsculas e espaços), clica nele uma vez e desarma. Cliques gerados por scripts, inclusive os da própria extensão, não armam a confirmação, e desligar a opção desarma uma confirmação pendente. Esse é o único caso em que a extensão clica num botão que conclui o salvamento, e só por escolha explícita do usuário.

## Data da OS após salvar

Ao salvar uma OS, o portal volta o seletor **Data da OS** para o padrão. Para lançar a manhã e a tarde de ontem em sequência, o acompanhamento instalado por **Preencher períodos** escuta o `submit` do formulário em fase de captura e guarda o valor do `select` oculto do seletor (por exemplo, `2026-12-03`). Nas atualizações seguintes do observer, se esse valor mudar em até 15 segundos, a extensão abre o combo e clica na opção de mesmo valor. A restauração acontece uma vez por envio. Se o envio não trocar a data (por exemplo, por validação do portal), nada é alterado, e trocas manuais fora desse intervalo são preservadas. Uma nova execução remove o ouvinte de `submit` anterior.

## Permissão do portal

`chrome.scripting.executeScript` exige acesso à página. Até a versão 1.5.0, esse acesso vinha só de `activeTab`, concedido quando o popup é aberto pelo ícone da extensão. No painel fixo, que é um iframe sobre o portal, não há esse gesto, e preencher ou carregar projetos falhava com "Cannot access contents of the page. Extension manifest must request permission to access the respective host." Desde a 1.5.1, `host_permissions` declara `https://portalconsultor.dgbtecnologia.com.br/*`, o mesmo padrão dos content scripts e dos recursos do painel. `manifest.test.cjs` garante que todo padrão usado pela extensão esteja coberto.

## Início e fim configuráveis — versão 1.9.0

Com a mudança da carga horária para começar às 09:00, o seletor de jornada (8 ou 9 horas, sempre a partir das 08:00) deu lugar a dois campos `type="time"`, **Início** e **Fim**, salvos em `chrome.storage.local` nas chaves `inicio` e `fim` (padrão `09:00` e `18:00`) assim que mudam, e sincronizados entre popup e painéis por `onChanged`, como o turno.

`expediente` valida os valores: o início precisa ser antes de 12:00 e o fim depois de 13:00, porque o almoço (`ALMOCO`) continua fixo; fora disso, valem os padrões. Os campos têm `max="11:59"` e `min="13:01"`, e `reportValidity` impede salvar ou preencher com valores fora da faixa. Sem `fim` salvo, a chave antiga `jornada: '8'` vira fim às 17:00, para não estender o dia de quem usava 8 horas; o início passa a 09:00 para todos. As horas extras somam minutos ao fim (`17:30` + 2 h = `19:30`) e param em `23:59`.

`popup.test.cjs` cobre início e fim arbitrários, a precedência do `fim` sobre a `jornada` antiga, valores inválidos e o limite de 23:59; `popup-ui.test.cjs` cobre salvar na hora e reabrir com os valores salvos, a migração da jornada de 8 horas e a sincronização com um painel aberto antes. As cinco suítes somam 43 testes, todos passando. A extensão ainda não foi carregada no navegador nesta versão.

## Reserva das últimas 2 horas — versão 2.0.0

`reservarFinal` (padrão `false`) e `projetoReserva` (id do projeto) ficam em `chrome.storage.local`, são salvos ao mudar e sincronizados entre as janelas. `faixaReservada` devolve as 2 horas antes do `fim`, ou `null` se a tarde ficaria vazia; por isso o campo **Fim** passa a ter `min="15:01"` com a opção ligada. `horariosDaJornada` termina a tarde no começo dessa faixa; manhã e horas extras não mudam.

A reserva vale uma vez: quando **Preencher reserva** termina com sucesso, o popup grava `reservarFinal: false` e mantém `projetoReserva`. Em caso de falha, a opção continua ligada.

**Preencher reserva** injeta o mesmo `preencherOrdemServico`, com a faixa no período 1 e o cliente/projeto da reserva. A OS do dia é injetada com `reservaPendente: true`: depois do `submit`, o acompanhamento deixa de recriar o segundo período, para que o formulário seguinte fique com um só, mesmo quando a reserva usa o mesmo cliente.

Validação em 28/12/2026: três testes novos cobrem o cálculo, a sequência dia → envio → reserva (mesmo cliente e outro cliente) no simulador e a interface com um painel aberto. As cinco suítes somam 46 testes, todos passando.

No portal real, com o usuário logado, `preencherOrdemServico` desta versão foi injetada com os argumentos que o popup envia, com o `submit` e as requisições que não fossem de leitura bloqueados:

- Dia inteiro com reserva: HUGHES / FLU004 - IPASS nos dois períodos, `09:00–12:00` e `13:00–16:00`. Trocar o cliente antes do envio recriou os dois períodos, como antes.
- Depois de um `submit` simulado, trocar o cliente deixou um só período.
- Reserva: `16:00–18:00` em um período com DGB INTERNO / DEMANDAS INTERNAS e, trocando só o projeto, com HUGHES / IPASS - ONG.
- Nenhuma requisição de gravação foi tentada e nenhuma OS foi salva. O formulário após um salvamento verdadeiro e a extensão instalada no navegador do usuário não foram testados.

## Divisão do turno entre 2 projetos — versão 2.1.0

`dividirTurno` (padrão `false`) e `projetoDivisao` (id do projeto) ficam em `chrome.storage.local`, são salvos ao mudar e sincronizados entre as janelas, como a reserva. `metadesDosHorarios` recebe os horários de `horariosDaJornada` e divide cada faixa no meio, arredondado para baixo no minuto (`13:00–17:59` vira `13:00–15:29` e `15:29–17:59`), devolvendo `primeira` e `segunda`.

Com a opção ligada, **Preencher períodos** injeta a `primeira` metade com o projeto do turno, e o resumo mostra esses horários. **Preencher 2º projeto** injeta a `segunda` com o cliente/projeto de `projetoDivisao`, em uma OS nova, porque cada OS tem um único cliente. A divisão vale uma vez: depois de um preenchimento bem-sucedido do 2º projeto, o popup grava `dividirTurno: false` e mantém `projetoDivisao`; numa falha, a opção continua ligada.

Com o projeto de horas extras, a chave fica desativada e não há divisão. Com a reserva ligada, `horariosDaJornada` já termina a tarde no começo dela; a primeira OS vai sem `reservaPendente` (a seguinte, do 2º projeto, também tem dois períodos no dia inteiro), e a OS do 2º projeto vai com `reservaPendente: true`, para a reserva seguinte ficar com um só período. `preencherOrdemServico` não mudou.

Validação em 30/12/2026: quatro testes novos cobrem o cálculo das metades, a sequência primeira metade → envio → segunda metade com outro cliente no simulador, e a interface (painel sincronizado, falha mantendo a opção, desligamento após o uso, meio período, reserva combinada e horas extras). As cinco suítes somam 50 testes, todos passando. Como a função injetada no portal é a mesma da 2.0.0, já validada no portal real com dois períodos e troca de cliente, esta versão não foi injetada no portal; a extensão instalada no navegador do usuário não foi testada.

## Validação em 09/12/2026 — versão 1.8.1

- Defeito relatado pelo usuário: com a jornada de 9 horas, às vezes a OS saía com 8 horas.
- `popup-ui.test.cjs` executa duas instâncias do popup com o mesmo `chrome.storage.local` e o `onChanged` simulados: mudar a jornada salva na hora; um painel aberto antes passa a mostrar 9 horas, preenche com `13:00–18:00` e não grava 8 horas de volta; turno, intervalo e horas extras também se igualam. Os três testes falham com o `popup.js` da 1.8.0. As cinco suítes somam 41 testes, todos passando.
- A extensão recarregada no Brave não foi testada pelo agente.

## Validação em 04/12/2026 — versão 1.8.0

- Dois testes novos: cálculo de 1 a 3 horas nas duas jornadas, valor fora do intervalo voltando ao turno, e reconhecimento do nome do projeto; preenchimento de um período `17:00–18:00` com o projeto HORAS EXTRAS, sem adicionar outro período. As quatro suítes somam 38 testes, todos passando.
- Popup executado no Node com APIs simuladas: escolher HORAS EXTRAS mostra o seletor e desativa o turno; o resumo e os horários enviados acompanham a quantidade e a jornada (`18:00–21:00` com 9 h e 3 horas); outro projeto esconde o seletor e volta ao turno.
- Não houve teste no portal real nesta versão: o navegador do agente estava sem sessão. A escolha de cliente e projeto é a mesma validada no portal na versão 1.4.0.

## Validação em 04/12/2026 — versão 1.7.0

- Seis testes de `confirmacao.js` no simulador, com relógio controlado: desligado por padrão; ligado, confirma o aviso após um clique real em Salvar sem clicar em Salvar OS; no máximo uma confirmação por clique; nada sem clique, com clique sintético ou após 10 segundos; outros botões não armam e o Enter no formulário arma; desligar desarma e ligar com a página aberta funciona. As quatro suítes somam 36 testes, todos passando.
- Popup executado no Node com APIs simuladas: a chave carrega desligada, lembra o estado salvo e grava `confirmarSalvar` ao alternar.
- O aviso real do portal não foi inspecionado: o texto do botão vem da descrição do usuário, e o aviso só aparece ao salvar uma OS, o que o agente não faz.

## Validação em 04/12/2026 — versão 1.6.0

- Três testes novos no simulador, com o seletor de data como combo e `select` oculto: depois do envio e do reset para Hoje, a data Ontem volta a ser selecionada; sem envio, ou quando o envio não troca a data, nada muda; uma nova execução não duplica o ouvinte de envio. Os dois primeiros desses comportamentos falham com o `popup.js` da versão 1.5.1. Os 30 testes das três suítes passam.
- A estrutura do seletor (rótulo **Data da OS**, combo Radix e `select` oculto com valores `AAAA-MM-DD`) foi conferida no HTML do cadastro real fornecido pelo usuário. A escolha por clique no combo é a mesma usada e validada para Cliente e Projeto.
- Não houve teste no portal real: o navegador do agente estava sem sessão, e o comportamento depende de salvar uma OS, o que o agente não faz.

## Validação em 04/12/2026 — versão 1.5.1

- Erro relatado pelo usuário no Brave ao usar a extensão: "Cannot access contents of the page". Causa: falta de `host_permissions` para o portal; o painel fixo não recebe `activeTab`.
- Dois testes do manifest: `host_permissions` declara o portal e cobre os padrões de `content_scripts` e `web_accessible_resources`. As três suítes passam.
- A extensão recarregada no Brave não foi testada pelo agente.

## Validação em 02/12/2026 — versão 1.5.0

- Portal real, com `painel.js` injetado e `chrome` simulado (o iframe apontou para uma URL do próprio portal no lugar de `popup.html`): o painel apareceu no canto superior direito; um clique real no portal fora dele não o fechou; um arrasto real pela barra o moveu de (262, 12) para (82, 124) e salvou a posição; a altura enviada pelo iframe foi aplicada, mensagens de outra fonte foram ignoradas e uma altura excessiva ficou limitada à janela; recolher e expandir funcionaram; Desafixar removeu o painel; fixar de novo o reabriu na posição salva. O teste revelou que a altura inicial de 560 px passava de uma janela de 541 px; ela passou a ser limitada à janela desde a criação. A página foi recarregada ao fim.
- Popup executado no Node com APIs simuladas: fixar com o portal na aba salva `painelFixo` e fecha o popup; em outra aba avisa sem fechar; desafixar limpa o estado; o modo painel aplica a classe própria e envia a altura ao portal; o preenchimento usa só o frame principal.
- Os 25 testes automatizados continuam passando. O painel com a extensão real instalada no Brave (iframe de `chrome-extension://` e APIs `chrome` dentro dele) não foi testado pelo agente.

## Validação em 02/12/2026 — versão 1.4.0

- Sete testes novos no simulador, com combos de cliente e projeto em que trocar o cliente recria um período vazio: manhã com cliente e projeto; tarde trocando de cliente; dia inteiro com o mesmo projeto nos dois períodos; projeto indisponível interrompe sem horários e fecha a lista; leitura dos projetos alocados apenas por GET, com mensagem de login em 401; e erro de escolha encerrando o acompanhamento anterior (falha com a ordem antiga). Os 25 testes das duas suítes passam.
- Popup executado no Node com APIs simuladas: carrega a lista sozinho sem cache, agrupa por cliente, lembra um projeto por turno e envia `selecao` apenas quando há projeto escolhido.
- Portal real, com as funções desta versão injetadas e um bloqueio de `submit` ativo (nenhuma tentativa registrada): a lista lida coincidiu com as opções do formulário; manhã com DGB INTERNO / HORAS EXTRAS, tarde com HUGHES / IPASS - ONG e dia inteiro com HUGHES / FLU004 - IPASS selecionaram cliente, projeto (também nos `select` ocultos do formulário) e horários corretos. Um projeto inexistente parou com mensagem e lista fechada. Esse caso revelou que o acompanhamento anterior continuava ativo e recriava o segundo período; após mover o encerramento para o início, o portal ficou com um período vazio. A página foi recarregada ao fim e nenhuma OS foi salva.

## Validação em 02/12/2026 — versão 1.3.0

- Inspeção da Gestão de OS real: filtros De (`2026-12-01`) e Até (`2026-12-31`) com rótulos irmãos; a lista só carrega após **Pesquisar**; **Limpar** restaura Até para o fim do mês. Com Até em `2026-12-02` definido por script, o estado React recebeu o valor e a pesquisa retornou só OS até essa data.
- Seis testes do content script no simulador: desligado por padrão; ligado altera só Até, sem pesquisar; data manual preservada; reaplicação após Limpar; filtro recriado ao voltar à página; ligar com a página aberta aplica, desligar não altera; nada fora de `/search`. Os 19 testes das duas suítes passam.
- Popup executado no Node com DOM e `chrome` simulados: a chave carrega desligada e salva `ateHoje: true` ao ser ativada.
- Portal real, com o código de `gestao.js` injetado na página e armazenamento simulado com a opção ligada: ao abrir a Gestão de OS pelo menu, sem recarregar, Até ficou `2026-12-02` no DOM e no estado React; após **Limpar**, voltou a `2026-12-02`; uma data manual (`2026-12-15`) foi mantida; desligar a opção não alterou o campo. A página foi recarregada ao fim. A extensão instalada no navegador do usuário não foi usada nesse teste.

## Validação em 02/12/2026 — versão 1.2.0

- Cinco testes novos no simulador: cálculo dos horários por turno e jornada; manhã sem adicionar o segundo período; tarde reaplicada após troca de projeto; aviso sobre períodos extras sem alterá-los; mudança de dia inteiro para meio período sem recriar o segundo período. Os 13 testes passam, e o simulador lança erro se o script clicar em Salvar OS ou selecionar cliente/projeto.
- Popup executado no Node com DOM e APIs `chrome` simulados: carrega o turno salvo, atualiza o resumo de horários e injeta apenas os horários do turno escolhido.
- Portal real, com login feito pelo usuário no navegador do agente: a função `preencherOrdemServico` desta versão foi injetada na página com os mesmos argumentos que o popup envia. Um bloqueio de `submit` em fase de captura ficou ativo durante todo o teste e não registrou nenhuma tentativa de envio.
  - **Só a manhã** preencheu `08:00–12:00` no período 1 sem adicionar outro; os horários permaneceram após escolher o cliente DGB INTERNO e o projeto DEMANDAS INTERNAS.
  - **Só a tarde** (jornada de 8 horas) preencheu `13:00–17:00`. A troca para o cliente HUGHES zerou os horários no portal, e a extensão os restaurou sem criar um segundo período; o projeto PORTAL FATURAMENTO -IPASS manteve os horários.
  - **Dia inteiro** criou os dois períodos. Remover o período 2 pela lixeira não o recriou; remover o período 1 deixou o restante renumerado com `13:00–18:00`, também sem recriação.
  - O formulário de teste foi descartado com o recarregamento da página. Nenhuma OS foi salva. A extensão instalada no navegador do usuário não foi usada nesse teste; recarregue-a para obter a versão 1.2.0.

## Validação em 02/12/2026 — versão 1.1.1

- Estrutura da lixeira conferida no HTML do cadastro real fornecido pelo usuário: botão com ícone `lucide-trash2` dentro do cartão do período.
- Três testes novos no simulador: remover o período 2 não o recria; remover o período 1 preserva os horários do restante renumerado e a troca de projeto posterior ainda reaplica; uma nova execução restaura dois períodos sem duplicar o ouvinte de clique. Os três falham com o `popup.js` da versão 1.1.0 e os oito testes passam com a 1.1.1.
- A extensão atualizada não foi executada no portal pelo agente; recarregue-a no navegador para usá-la.

## Validação em 31/10/2026

- Inspeção do cadastro real: estrutura dos cartões e inputs confirmada; troca de projeto reproduziu o reset de ambos os horários. Troca de cliente recriou apenas um período.
- Cinco testes locais do script: jornadas 8/9, criação do segundo período sem seleção de cliente/projeto, troca de projeto e reset tardio, reexecução sem duplicação de cartões/observers, preservação de horários manuais e terceiro período, reconstrução após troca de cliente e recusa fora da tela/domínio.
- O teste lança erro se o script tentar clicar em Salvar OS ou selecionar cliente/projeto.
- A injeção da extensão atualizada não foi executada no portal pelo agente; a lógica foi validada no simulador. Nenhuma OS foi salva nos testes. Credenciais não fazem parte do código ou da documentação.
