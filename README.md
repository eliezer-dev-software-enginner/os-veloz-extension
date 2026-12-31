# OS Veloz

Extensão para navegadores Chromium (Manifest V3) que agiliza o lançamento de ordens de serviço no [Portal Consultor](https://portalconsultor.dgbtecnologia.com.br/work-orders) da DGB Tecnologia. Ela escolhe o projeto e preenche os horários da jornada no cadastro de OS. Você só descreve a atividade e salva.

**Versão atual:** 2.1.0.

## Recursos

- **Horários da jornada:** preenche o dia inteiro em dois períodos ou só a manhã ou só a tarde, com início e fim do expediente configuráveis (padrão 09:00–18:00).
- **Horas extras:** com o projeto de horas extras, preenche de 1 a 3 horas a partir do fim da jornada.
- **Dividir o turno entre 2 projetos:** divide cada turno ao meio e preenche a primeira metade nesta OS e a segunda em outra OS, com o 2º projeto.
- **Reservar últimas 2 horas:** termina o dia 2 horas antes e preenche essas horas em outra OS, com o cliente/projeto escolhido para elas.
- **Projetos:** traz numa única lista os projetos de todos os seus clientes e seleciona o cliente e o projeto escolhidos no formulário.
- **Painel fixo:** mantém a extensão aberta sobre o portal, sem fechar ao clicar na página, até você desafixá-la.
- **Gestão de OS até hoje:** faz o filtro **Até** da Gestão de OS usar a data atual em vez do fim do mês.
- **Confirmar “Salvar mesmo assim”:** opcionalmente, confirma sozinha o aviso que o portal mostra depois do seu clique em **Salvar**.
- **Proteção contra resets:** reaplica os horários quando o portal os apaga ao trocar o cliente ou o projeto e respeita os períodos removidos pela lixeira.

A extensão nunca salva uma OS: conferir e clicar em **Salvar OS** é sempre uma ação sua.

## Requisitos

- Chrome, Edge, Brave ou outro navegador baseado em Chromium.
- Acesso ao Portal Consultor com uma conta de analista.
- Node.js 20 ou superior, só para rodar os testes.

## Instalação

1. Baixe ou clone este repositório.
2. Abra a página de extensões do navegador (`chrome://extensions`, `edge://extensions` ou `brave://extensions`).
3. Ative o **Modo do desenvolvedor**, clique em **Carregar sem compactação** e selecione a pasta do repositório.

Não há etapa de build nem dependências.

**Atualização:** depois de atualizar os arquivos, clique em **Recarregar** na extensão e recarregue as abas do portal que estiverem abertas.

**Permissões:** a extensão pede acesso apenas ao Portal Consultor, para preencher o formulário também pelo painel fixo, e guarda as preferências no navegador.

## Uso

### Lançar uma OS

1. Abra o cadastro de OS no portal.
2. Abra a extensão e escolha:
   - **Início** e **Fim:** horário de entrada e de saída (padrão 09:00 e 18:00). Ficam salvos no navegador.
   - **O que lançar nesta OS:** **Dia inteiro**, **Só a manhã** ou **Só a tarde**.
   - **Projetos:** o projeto da OS, ou **Nenhum (escolher no portal)**.
3. Clique em **Preencher períodos**. A extensão seleciona o cliente e o projeto e preenche os horários.
4. Descreva a atividade, confira os dados e salve a OS no portal.

O almoço é fixo, de 12:00 às 13:00: a manhã vai do **Início** até 12:00 e a tarde, de 13:00 até o **Fim**. Por isso o início precisa ser antes de 12:00 e o fim, depois de 13:00.

| Turno | Padrão (09:00–18:00) | Exemplo: 08:30–17:30 |
|---|---|---|
| Dia inteiro | 09:00–12:00 e 13:00–18:00 | 08:30–12:00 e 13:00–17:30 |
| Só a manhã | 09:00–12:00 | 08:30–12:00 |
| Só a tarde | 13:00–18:00 | 13:00–17:30 |

Quem usava a jornada de 8 horas da versão anterior passa a ter o fim às 17:00, e todos começam às 09:00. Ajuste os campos se precisar.

No dia inteiro, a extensão cria o segundo período quando necessário e usa o mesmo projeto nos dois. Em meio período, ela preenche só o período 1 e não adiciona outro. Se já houver períodos a mais na tela, ela não mexe neles e avisa no popup.

### Horas extras

Ao escolher o projeto **HORAS EXTRAS** em **Projetos**, aparece o seletor **Horas extras**, de 1 a 3 horas (padrão: 1). A OS recebe um único período, que começa no **Fim** do expediente; a escolha de turno não se aplica e fica desativada.

| Horas extras | Fim às 17:00 | Fim às 18:00 |
|---|---|---|
| 1 hora | 17:00–18:00 | 18:00–19:00 |
| 2 horas | 17:00–19:00 | 18:00–20:00 |
| 3 horas | 17:00–20:00 | 18:00–21:00 |

A quantidade escolhida fica salva no navegador. O projeto é reconhecido pelo nome (“Horas extras” ou “Hora extra”, com ou sem acento e hífen).

### Reservar últimas 2 horas

Ative a chave **Reservar últimas 2 horas** para deixar o fim do dia livre para outro trabalho e escolha o **Cliente/projeto das 2 horas reservadas**. Como cada OS tem um único cliente, são duas OS:

1. Clique em **Preencher períodos** e salve a OS do dia. Com o expediente padrão, ela fica com 09:00–12:00 e 13:00–16:00.
2. No cadastro seguinte, clique em **Preencher reserva (16:00–18:00)**, descreva a atividade e salve.

A reserva também encurta **Só a tarde**; **Só a manhã** e as horas extras não mudam. Com ela ligada, o **Fim** precisa ser depois de 15:00. A opção vem desligada: sem ela, a tarde vai até o **Fim**. Depois que a reserva é preenchida, a chave se desliga sozinha, e o próximo dia volta ao horário completo; o projeto escolhido continua salvo. Se você ligar a chave e não preencher a reserva, desligue-a antes do próximo dia. Não clique em **Preencher reserva** antes de salvar a OS do dia: os horários do período 1 seriam substituídos.

### Dividir o turno entre 2 projetos

Para dividir cada turno em tempos iguais entre dois trabalhos, ative a chave **Dividir o turno entre 2 projetos** e escolha o **Cliente/projeto da segunda metade**. O projeto do turno, escolhido acima, fica com a primeira metade. Como cada OS tem um único cliente, são duas OS:

1. Clique em **Preencher períodos** e salve a OS da primeira metade. No dia inteiro, com o expediente padrão, ela fica com 09:00–10:30 e 13:00–15:30.
2. No cadastro seguinte, clique em **Preencher 2º projeto (10:30–12:00 · 15:30–18:00)**, descreva a atividade e salve.

Vale também para **Só a manhã** e **Só a tarde**, com um período em cada OS. O meio de cada turno é arredondado para baixo, no minuto. Com o projeto de horas extras, não há divisão. Com a reserva das últimas 2 horas ligada, a tarde é dividida até o começo da reserva, e a reserva é preenchida depois da OS do 2º projeto. Depois que o 2º projeto é preenchido, a chave se desliga sozinha; o projeto escolhido continua salvo. Não clique em **Preencher 2º projeto** antes de salvar a OS da primeira metade: os horários dela seriam substituídos.

### Manhã e tarde em projetos diferentes

Cada OS tem um único cliente. Para trabalhar em clientes ou projetos diferentes no mesmo dia, lance uma OS por turno:

1. De manhã, escolha **Só a manhã** e o projeto, preencha e salve a OS.
2. À tarde, abra o cadastro de novo, escolha **Só a tarde** e o outro projeto, preencha e salve.

Cada turno lembra o último projeto escolhido. Mesmo assim, confira o turno no popup antes de preencher.

### Lançar OS de outro dia

Para lançar OS de ontem ou de um dia liberado, escolha a data em **Data da OS** no portal antes de clicar em **Preencher períodos**. Depois que você salvar, a extensão seleciona essa data de novo no formulário seguinte. Assim, a OS da tarde do mesmo dia já começa com a data certa. Confira a data antes de salvar.

### Lista de projetos

A lista **Projetos** mostra os projetos alocados a você, agrupados por cliente: são os mesmos que o formulário de OS oferece. Ela é carregada na primeira vez que você abre a extensão com o portal logado e fica salva no navegador. Quando receber um projeto novo, clique em **↻** com o portal aberto para atualizá-la.

Se um projeto da lista não estiver mais disponível no formulário, a extensão interrompe o preenchimento e pede para atualizar a lista.

### Painel fixo

O popup do navegador fecha sempre que você clica fora dele. Para lançar várias OS sem reabri-lo, clique em **📌 Fixar na página**:

- A extensão passa a aparecer num painel sobre o portal, com as mesmas opções do popup.
- O painel continua aberto ao clicar na página, ao recarregar e ao navegar pelo portal.
- Arraste-o pela barra azul para mudar de lugar; a posição fica salva. Use **–** para recolhê-lo.
- Para fechá-lo, clique em **Desafixar** na barra do painel ou em **📌 Desafixar** no popup.

### Gestão de OS até hoje

Na [Gestão de OS](https://portalconsultor.dgbtecnologia.com.br/search), o filtro **Até** vem com o último dia do mês. Ative a chave **Gestão de OS até hoje** na extensão para que ele use a data atual:

- A data é aplicada quando a página abre e depois de **Limpar**. O campo **De** não muda.
- Uma data escolhida à mão é mantida.
- A extensão não pesquisa: clique em **Pesquisar** normalmente.
- A opção vem desligada e, depois de ligada, continua salva no navegador.

### Confirmar “Salvar mesmo assim”

Ao salvar, o portal às vezes mostra um aviso com o botão **Salvar mesmo assim**. Ative a chave **Confirmar “Salvar mesmo assim”** na extensão para que ela clique nesse botão por você:

- Só confirma o aviso que aparece até 10 segundos depois de você clicar em **Salvar** (ou enviar o formulário com Enter). Avisos que surgem sem esse gesto seu não são tocados.
- Cada salvamento confirma no máximo um aviso.
- A opção vem desligada e, depois de ligada, continua salva no navegador. Com ela ligada, você não lê o aviso: confira os dados antes de salvar.

### Comportamento no formulário

- **Troca de cliente ou projeto:** o portal apaga os horários, e a extensão os preenche de novo depois do intervalo configurado.
- **Lixeira:** um período removido por você não volta, e o período que sobra mantém os horários dele. Clique em **Preencher períodos** de novo para voltar à configuração do turno.
- **Horários manuais:** são mantidos enquanto o projeto do período não muda.
- **Intervalo:** de 50 a 10000 ms, padrão 500. Define a espera entre as atualizações.
- **Data da OS:** a data selecionada ao salvar é restaurada se o portal a trocar nos 15 segundos seguintes. Uma troca feita por você em outro momento não é desfeita.
- **Recarregar a página:** encerra o acompanhamento. Clique em **Preencher períodos** de novo.

Início, fim, turno e intervalo são salvos assim que você os muda, e o popup e todos os painéis fixos abertos passam a mostrar a mesma escolha. **Salvar configuração** continua disponível e não altera o portal.

## Privacidade

- A extensão atua somente em `portalconsultor.dgbtecnologia.com.br`.
- Ela usa a sessão que já está aberta no navegador e não guarda nem pede credenciais.
- No portal, ela apenas consulta a lista de projetos e altera campos do formulário na tela. Não grava dados nem salva OS.
- As preferências e a lista de projetos ficam só no navegador, em `chrome.storage.local`.

## Estrutura

| Arquivo | Função |
|---|---|
| `manifest.json` | Declaração da extensão, permissões e scripts do portal. |
| `popup.html`, `popup.css`, `popup.js` | Interface da extensão e scripts de preenchimento e de leitura dos projetos. |
| `painel.js` | Painel fixo sobre o portal. |
| `gestao.js` | Filtro **Até** da Gestão de OS. |
| `confirmacao.js` | Confirmação opcional de **Salvar mesmo assim**. |
| `*.test.cjs` | Testes automatizados com o executor nativo do Node.js. |
| `docs/funcionamento.md` | Detalhes técnicos e histórico de validação. |

## Testes

```bash
node --test popup.test.cjs popup-ui.test.cjs gestao.test.cjs manifest.test.cjs confirmacao.test.cjs
```

Os testes simulam o formulário do portal e falham se algum script tentar clicar em **Salvar OS**.

## Referências

- [Portal Consultor](https://portalconsultor.dgbtecnologia.com.br/): site oficial em que a extensão atua.
- [Cadastro de OS](https://portalconsultor.dgbtecnologia.com.br/work-orders) e [Gestão de OS](https://portalconsultor.dgbtecnologia.com.br/search).

## Licença

Distribuído sob a licença MIT. Consulte [LICENSE](LICENSE).
