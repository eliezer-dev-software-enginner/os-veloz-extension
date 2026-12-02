# OS Veloz

Extensão de navegador (Manifest V3) que preenche os horários do cadastro de OS do [Portal Consultor](https://portalconsultor.dgbtecnologia.com.br/work-orders): o dia inteiro em dois períodos, ou só a manhã ou só a tarde em uma OS separada, independentemente do cliente ou projeto escolhido. Também pode fazer a **Gestão de OS** filtrar até a data de hoje.

## Instalação e atualização

1. Abra `chrome://extensions` (ou `edge://extensions`).
2. Ative o **Modo do desenvolvedor** e use **Carregar sem compactação** para selecionar esta pasta.
3. Se já estiver instalada, clique em **Recarregar** na extensão. Recarregue também a página do portal para remover uma execução antiga.

Não há build nem dependências de pacote.

## Uso

### Painel fixo

O popup do navegador sempre fecha ao clicar fora dele. Para lançar várias OS seguidas sem reabri-lo, clique em **📌 Fixar na página**:

- A extensão passa a aparecer em um painel sobre o Portal Consultor, com as mesmas opções do popup. Cliques na página não o fecham.
- O painel continua ao recarregar ou navegar pelo portal. Arraste-o pela barra azul para mudar de lugar (a posição fica salva) e use **–** para recolhê-lo.
- Para encerrar, clique em **Desafixar** na barra do painel, ou em **📌 Desafixar** no popup.

Fixar com o portal aberto fecha o popup e mostra o painel na hora; fixar em outra aba faz o painel aparecer quando você abrir o portal.

O botão **Abrir site da OS ↗** abre o cadastro do Portal Consultor em uma nova aba, sem preencher ou salvar a OS.

1. Abra o cadastro da OS no portal.
2. Abra a extensão e escolha a jornada: **9 horas** (`08:00–12:00` e `13:00–18:00`) ou **8 horas** (`08:00–12:00` e `13:00–17:00`).
3. Em **O que lançar nesta OS**, escolha **Dia inteiro**, **Só a manhã** ou **Só a tarde**. Em **Projetos**, escolha o projeto, ou deixe **Nenhum** para escolher cliente e projeto no portal. O resumo abaixo mostra os horários que serão usados.
4. Clique em **Preencher períodos**. Com um projeto escolhido, a extensão seleciona primeiro o cliente dele e depois o projeto em cada período preenchido. No dia inteiro, o segundo período é adicionado se necessário e os períodos 1 e 2 são preenchidos. Em meio período, só o período 1 é preenchido e nenhum outro é adicionado.
5. Se precisar, troque o projeto de um período no portal. A extensão reaplica os horários após o reset do portal. Não é necessário manter o popup aberto.
6. Preencha tarefas e descrições e confira os dados. A extensão não salva OS; concluir o cadastro é uma ação manual no portal.

### Manhã e tarde com clientes ou projetos diferentes

Cada OS do portal tem um único cliente. Para usar clientes ou projetos diferentes no mesmo dia, lance uma OS por turno:

1. De manhã, abra o cadastro, selecione **Só a manhã** e o projeto na extensão e clique em **Preencher períodos**. Descreva a atividade e salve a OS no portal.
2. À tarde, abra o cadastro de novo, selecione **Só a tarde** e o outro projeto, que pode ser de outro cliente, e clique em **Preencher períodos**. Descreva a atividade e salve.

A escolha fica guardada; confira-a no popup antes de preencher. Se houver períodos além do primeiro na tela, a extensão não os altera e avisa no popup, para que você os remova antes de salvar.

### Lista de projetos

A lista **Projetos** reúne, em um único seletor, os projetos de todos os seus clientes, agrupados pelo nome do cliente. São os mesmos projetos que o formulário de OS oferece para você: a extensão lê, com a sua sessão no portal, os projetos alocados ao analista logado (`GET` em `/api/auth/user`, `/api/analysts/{id}/projects`, `/api/projects` e `/api/clients`). Nada é gravado no portal.

- A lista é carregada sozinha na primeira vez que o popup é aberto com o portal logado na aba ativa. Para atualizá-la depois (novo projeto ou alocação), clique em **↻** ao lado dela com o portal aberto. A lista fica salva no navegador.
- Cada turno lembra o último projeto escolhido: por exemplo, um projeto para **Só a manhã** e outro para **Só a tarde**.
- No dia inteiro, o mesmo projeto é usado nos dois períodos. Para projetos diferentes no mesmo dia, lance a manhã e a tarde em OS separadas.
- Se o projeto não aparecer no formulário (alocação removida, por exemplo), a extensão para sem preencher os horários e pede para atualizar a lista.

**Salvar configuração** guarda apenas jornada, turno e intervalo em `chrome.storage.local`, sem alterar o portal. **Preencher períodos** também guarda essas preferências.

O intervalo (50 a 10000 ms, padrão 500) controla a espera entre atualizações. Após trocar um projeto, aguarde esse intervalo para os horários reaparecerem.

Se a mudança de cliente recriar apenas o primeiro período, a extensão adiciona o segundo novamente. Períodos adicionais são preservados.

Se você remover um período pela lixeira, a extensão respeita a remoção: não adiciona o período de volta e mantém os horários do período que restou, mesmo que o portal o renumere. Trocas de projeto continuam reaplicando os horários do período restante. Para voltar aos dois períodos, clique em **Preencher períodos** de novo. Horários manuais não vazios são preservados quando não há troca de projeto; campos vazios são recompostos automaticamente. Uma nova execução de **Preencher períodos** aplica novamente todos os horários da jornada e do turno selecionados.

O acompanhamento dura na página atual até ela ser recarregada. Depois de recarregar, ative **Preencher períodos** novamente. Consulte [funcionamento e validação](docs/funcionamento.md).

## Gestão de OS até hoje

Por padrão, o filtro **Até** da [Gestão de OS](https://portalconsultor.dgbtecnologia.com.br/search) vem com o último dia do mês. Ligue **Gestão de OS até hoje** no popup para que ele use a data atual:

1. Abra a extensão e ative a chave **Gestão de OS até hoje**. A escolha é salva na hora, em `chrome.storage.local`, e continua ligada nas próximas visitas.
2. Abra a Gestão de OS. O campo **Até** recebe a data de hoje; o campo **De** não muda.
3. Clique em **Pesquisar** normalmente. A extensão não pesquisa nem exporta nada.

A data de hoje é aplicada quando o filtro aparece e depois de **Limpar**, que no portal volta ao fim do mês. Se você escolher outra data à mão, ela é mantida. Com a Gestão de OS já aberta, ligar a chave aplica a data na hora; desligá-la não altera o campo, e o padrão do portal volta na próxima abertura ou após **Limpar**. A opção vem desligada.

Esse recurso usa um content script (`gestao.js`) que roda nas páginas do portal e só altera o filtro em `/search`. Depois de atualizar a extensão, recarregue as abas do portal já abertas.

## Testes

```bash
node --test popup.test.cjs gestao.test.cjs
```

## Licença

Este repositório não inclui um arquivo de licença. A definição dos termos de uso requer revisão do responsável pelo projeto.
