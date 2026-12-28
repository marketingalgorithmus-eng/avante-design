# Avante Lab

Cópia do Avante (versão 0.119.0, capturada em 12/12/2026) que roda só no seu computador, para testar mudanças de design. Nada do que você faz aqui chega ao Avante real.

## Abrir
Dois cliques em `Abrir Avante Lab.bat`. A janela preta precisa ficar aberta enquanto você usa. Endereço: http://localhost:5180/dashboard (PDV: http://localhost:5180/dashboard/pdv).

Se aparecer que a porta já está em uso, a cópia já está aberta: use só o endereço.

## Mudar o design
Escreva as mudanças em `app/assets/meu-design.css`. Ele é carregado por último, então vale sobre o original. Deixar o arquivo vazio volta ao visual original.

Os outros arquivos de `app/assets/` são os originais do Avante. Evite mexer neles.

## Comparar e voltar versões
Abra http://localhost:5180/lab/comparar. Escolha uma versão de cada lado; a tela aberta em um lado abre também no outro. "Voltar para esta" troca o visual em uso e guarda o atual antes.

As versões ficam na pasta `versoes/`. Para guardar uma nova: `node servidor/versoes.js guardar "nome"`.

## Paleta nova
Cores em `app/assets/paleta-avante.css`, já aplicadas nas telas. Os ajustes de design ficam em `app/assets/meu-design.css`. Os outros estilos são gerados a partir de `versoes/01-original` por `node servidor/aplicar-paleta.js`: não edite à mão. Amostra: http://localhost:5180/amostra-paleta.html. `node servidor/contraste.js` confere a leitura de todos os pares.

## Visual novo (versão atual: `15-hera-com-pavao`)
- `app/assets/novo-visual.css` e `novo-visual.js`: Painel, catálogo em blocos, menu que se recolhe e PDV com orçamento em destaque.
- `app/assets/simbolos-avante.css` e `simbolos-avante.js`: símbolos com o traço da logo, Hera e Radar. Para mudar um desenho, edite a lista `D` no `.js`.
- `app/assets/telas.css` e `telas.js`: faixa do título, cor por assunto e símbolos em traço de cada tela, e o cartão da empresa. Para mudar símbolo, frase ou cor de uma tela, edite a lista `TELAS` no `.js`.
- `app/assets/hera.css` e `hera.js`: a Hera (painel no desenho original) e o mascote pavão. As cores dele são as `--hera-*` em `paleta-avante.css`.

As cores continuam só em `paleta-avante.css`. As anteriores (`04-aprovada`, `05-visual-novo`, `06-inicio-em-faixa`, `07-sem-abas-no-topo`, `08-financeiro-com-icones`, `09-simbolos-em-todas-as-telas`, `10-detalhes-variados`, `11-detalhes-leves`, `12-formas-da-logo`, `13-grafismos-da-marca` e `14-titulos-com-a-logo`) continuam guardadas.

## Grupo Empresarial (versão `16-grupo-empresarial`)
Função copiada do Avante real em 27/12/2026. O Lab abre direto no grupo, como no sistema real; use "Acessar empresa" para entrar no ERP e, no nome da empresa (menu à esquerda), "Voltar ao grupo".

- **Design:** `app/assets/grupo-empresarial.css` (visual) e `grupo-empresarial.js` (cor dos cartões por assunto). `groups.css` e `groups.js` são os originais do sistema.
- **Painel de controle (versão `17-painel-do-grupo`):** `grupo-painel.js` e `grupo-painel.css`. Gráfico por empresa, próximos vencimentos, atalhos Conciliar/Pagar/Receber e troca de empresa nas telas do financeiro. O script precisa vir **depois de `groups.js` e antes de `app.js`** no `index.html`. Não muda regras nem grava nada; faz até 3 consultas por empresa, no máximo 20 empresas.
- **Aba Empresas (versão `18-empresas-em-largura-cheia`):** o bloco do grupo ocupa a largura toda, com cada empresa ligada a ele (função `mapa` em `grupo-painel.js`).
- **Dados fictícios:** `servidor/grupo.js`. Para zerar só o grupo, feche a janela preta, apague `servidor/grupo.json` e abra de novo.
- `app.js`, `finance.js` e `banking.js` foram atualizados para a versão do sistema que tem o grupo. Nos formulários e na Hera, ficou como já estava aqui.
- Não funcionam: PDF, importar extrato, rateio, transferência e pagamento por outra empresa. Dentro de cada empresa, as telas do ERP mostram sempre os mesmos dados; muda só o nome.

## Filtros com símbolos (versão `19-filtros-com-simbolos`)
`app/assets/filtros-visuais.css`: símbolo e cor em cada opção de Situação, Data de referência e Período, em Contas a pagar e a receber (no grupo e dentro da empresa). Só CSS; os campos são os originais. Os símbolos na lista precisam de navegador com `appearance: base-select` (Chrome e Edge atuais); nos outros aparece a lista comum.

Na versão `20-mais-filtros-com-simbolos`, também em "Mais filtros": Operação, Centro de custo e Conta. `filtros-visuais.js` lê o nome e usa a regra `ASSUNTOS` de `telas.js` (a mesma das tabelas); para um nome novo, acrescente uma linha lá. Nome sem regra mostra a inicial; conta mostra o logotipo do banco.

Na versão `21-busca-sempre-aberta`, a busca de Operação, Centro de custo e Conta fica sempre à vista, com lupa, e mostra os resultados com símbolo enquanto se digita (`buscar` em `filtros-visuais.js`). Escolher um resultado já filtra. Os botões "Buscar" e "Mais" ficam escondidos; com 100 opções ou mais, a busca aciona o "Buscar" original sozinha.

Na versão `22-periodo-com-calendario`, a Conciliação bancária tem um campo só, "Período" (`periodo.js` e `periodo.css`), com atalhos e calendário; escolher já consulta. Os campos De, Até e Consultar originais ficam escondidos e fazem a consulta. Para levar a outra tela, inclua o formulário em `ALVO` de `periodo.js` e ajuste o seletor de `periodo.css`. A Conta usa os símbolos de `filtros-visuais`.

Na versão `23-periodo-em-todas-as-telas`, o campo Período vale para todas as telas com De e Até: Painel do grupo, Relatórios do grupo, Conciliação, Fluxo de caixa, Contas a pagar e a receber, Movimentações, Resumo financeiro, Vendas, Percas, Estoque por custo médio, Análises (e a comparação), documento de relatório, relatório em blocos e "Personalizar período" do Painel. A lista `TELAS`, no começo de `periodo.js`, diz como cada uma consulta; tela nova é uma linha ali.

Na versão `24-calendario-de-uma-data`, os campos de uma data só (vencimento, competência, emissão, ocorrência...) abrem o calendário do Avante (`data-unica.js`, estilos no fim de `periodo.css`). Vale sozinho para todo `input[type=date]`. O campo é o original, com digitação, mínima, máxima e obrigatório. Os atalhos dependem do nome do campo (`PRAZO`): prazos mostram Amanhã, Em 7, 15 e 30 dias; os outros, Ontem e Hoje.

Na versão `25-simbolos-nos-formularios`, os formulários em janela (`dialog .aerp-form`) ganham os símbolos dos filtros em Operação, Centro de custo, Conta, Forma de pagamento e Contrato (`filtros-visuais.js` e `.css`). O que ainda não foi escolhido fica com um círculo tracejado cinza. Com até 6 opções, a busca extra some, porque a lista basta. Com 30 ou mais, a busca também pergunta ao sistema. As setinhas de abrir e fechar foram consertadas.

## Zerar os dados de teste
Feche a janela preta, apague `servidor/estado.json` e abra de novo.

## O que é diferente do Avante real
- Os dados são fictícios e a data fica parada em 12/12/2026.
- Cálculos de relatórios e de alguns totais são os da captura, não são refeitos.
- Hera, Pix, integrações, impressão, frete e convites não funcionam: a tela abre, mas o envio avisa que está desligado.
- Receitas, ordens de produção, compras e contagens só têm a tela vazia e o formulário.

Os nomes reais foram trocados por dados fictícios.
