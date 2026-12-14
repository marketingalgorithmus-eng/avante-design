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

## Zerar os dados de teste
Feche a janela preta, apague `servidor/estado.json` e abra de novo.

## O que é diferente do Avante real
- Os dados são fictícios e a data fica parada em 12/12/2026.
- Cálculos de relatórios e de alguns totais são os da captura, não são refeitos.
- Hera, Pix, integrações, impressão, frete e convites não funcionam: a tela abre, mas o envio avisa que está desligado.
- Receitas, ordens de produção, compras e contagens só têm a tela vazia e o formulário.

Os nomes reais foram trocados por dados fictícios.
