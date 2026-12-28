# Avante: design novo (versão 25)

Pacote com o visual aprovado do Avante. Substitui o pacote da versão 15.

**Não é um plugin instalável.** São os arquivos de tela (CSS, JavaScript e desenhos) para colocar dentro do plugin do Avante. O PHP do plugin não está aqui, porque o design foi feito sobre uma cópia só da interface.

Base usada: Avante **0.119.0** (12/12/2026) mais os arquivos do Grupo Empresarial como estavam no sistema em 27/12/2026. É só visual: não muda API, dados, cálculos ou permissões.

**Aplique primeiro em homologação.**

## Já aplicou a versão 15?

1. Copie `so-o-que-mudou-desde-a-15/assets/` para `assets/` do Avante (9 arquivos novos e 2 atualizados: `telas.js` e `simbolos-avante.js`). Se você editou esses dois, compare antes de substituir.
2. Inclua no HTML só as linhas marcadas com **(novo)** no passo 3.
3. Limpe o cache (passo 4).

Os 35 CSS alterados e os SVG são os mesmos da 15.

## O que mudou da 15 para a 25

- **Grupo Empresarial:** painel com gráfico por empresa, próximos vencimentos e atalhos Conciliar, Pagar e Receber
- **Aba Empresas:** faixa em largura cheia, com as empresas ligadas embaixo
- **Filtros do financeiro:** símbolo e cor em cada opção, logotipo do banco na conta
- **Busca de operação, centro e conta:** sempre aberta, com resultado enquanto digita
- **Período:** um campo só no lugar de De/Até, com atalhos e calendário
- **Datas únicas** (vencimento, emissão...): calendário do Avante no lugar do calendário do navegador
- **Formulários do financeiro:** os mesmos símbolos nas listas, setinhas consertadas

## O que vem aqui

| Pasta | Conteúdo |
|---|---|
| `so-o-que-mudou-desde-a-15/` | Só a diferença, para quem já aplicou a 15 |
| `1-arquivos-novos/assets/` | Tudo o que não existe no Avante original: 10 CSS, 10 JS e 13 SVG |
| `2-arquivos-alterados/assets/` | 35 CSS do Avante com as cores trocadas por variáveis |
| `2-arquivos-alterados/diferencas.patch` | As mesmas 35 alterações, linha a linha |
| `3-fotos/` | Como cada tela deve ficar |

## Como aplicar do zero

### 1. Copie os arquivos novos
Copie `1-arquivos-novos/assets/` para dentro de `assets/` do Avante, mantendo a subpasta `brand/`.

### 2. Aplique os CSS alterados
- **Se os 35 CSS ainda são os da 0.119.0:** substitua pelos de `2-arquivos-alterados/assets/`.
- **Se já mudaram depois:** não substitua, para não perder as mudanças. Use o patch na pasta que contém `assets/`:

```
git apply --check diferencas.patch
git apply --reject diferencas.patch
```

O `--reject` aplica o que encaixa e deixa o restante em arquivos `.rej`, para resolver à mão.

### 3. Inclua no HTML
Vale para ERP (`/dashboard`), PDV (`/dashboard/pdv`) e onboarding. **A ordem importa.**

Logo depois de `design-tokens.css` e antes de `app.css`:

```html
<link rel="stylesheet" href="/assets/paleta-avante.css">
```

Depois do último CSS do Avante, **inclusive depois de `groups.css`**:

```html
<link rel="stylesheet" href="/assets/meu-design.css">
<link rel="stylesheet" href="/assets/novo-visual.css">
<link rel="stylesheet" href="/assets/simbolos-avante.css">
<link rel="stylesheet" href="/assets/telas.css">
<link rel="stylesheet" href="/assets/hera.css">
<!-- (novo) -->
<link rel="stylesheet" href="/assets/grupo-empresarial.css">
<link rel="stylesheet" href="/assets/grupo-painel.css">
<link rel="stylesheet" href="/assets/filtros-visuais.css">
<link rel="stylesheet" href="/assets/periodo.css">
```

**(novo)** Depois de `groups.js` e **antes** de `app.js`. Ele envolve o módulo do grupo; fora dessa posição, não funciona:

```html
<script src="/assets/grupo-painel.js" defer></script>
```

Depois de `app.js`:

```html
<script src="/assets/meu-design.js" defer></script>
<script src="/assets/novo-visual.js" defer></script>
<script src="/assets/simbolos-avante.js" defer></script>
<script src="/assets/telas.js" defer></script>
<!-- (novo) -->
<script src="/assets/filtros-visuais.js" defer></script>
<script src="/assets/periodo.js" defer></script>
<script src="/assets/data-unica.js" defer></script>
<!-- fim do novo -->
<script src="/assets/hera.js" defer></script>
<!-- (novo) -->
<script src="/assets/grupo-empresarial.js" defer></script>
```

### 4. Limpe o cache
Mude o número de versão dos assets (`?ver=`) e limpe o cache da CDN. O `assistant.js` carrega o `assistant.css` por conta própria, também com `?ver=`. Esse CSS continua sendo o original.

## O que cada arquivo faz

| Arquivo | Função |
|---|---|
| `paleta-avante.css` | **Todas as cores do sistema**, claro e escuro. Para mudar uma cor, mexa só aqui |
| `meu-design` | Liga as variáveis `--av-*` à paleta; alinha à direita as colunas de número |
| `novo-visual` | Painel, catálogo em blocos, menu que recolhe, PDV |
| `simbolos-avante` | Ícones com o traço da logo e o Radar. Desenhos na lista `D` do JS |
| `telas` | Faixa de título, cor, símbolo e telas vazias. Lista `TELAS` do JS |
| `hera` | O pavão, mascote da Hera (SVG inline) |
| `grupo-empresarial` | Visual do Grupo Empresarial |
| `grupo-painel` | Painel do grupo. Só lê dados: até 3 consultas por empresa, no máximo 20 empresas |
| `filtros-visuais` | Símbolos nas listas e a busca sempre aberta. Usa funções de `telas.js` e `simbolos-avante.js` |
| `periodo` | Campo Período. A lista `TELAS` do JS diz onde ele aparece e como cada tela consulta |
| `data-unica.js` | Calendário de todo `input[type=date]`. Precisa de `periodo.js` antes; os estilos estão em `periodo.css` |

## Pontos de atenção

- **Como o JS funciona:** os scripts observam a página (`MutationObserver`) e reaplicam o visual quando o Avante redesenha a tela. Os campos originais continuam lá e fazem a consulta e o envio. No futuro, o ideal é levar isso para as funções que montam cada tela.
- **Nomes de classe e de campo:** os estilos dependem dos nomes atuais (`aerp-*`, `hera-*`, `category_id`, `due_on`...). Se algum mudou, aquele trecho volta ao visual antigo.
- **CSP:** o design usa `style` inline e imagens `data:` (SVG). Se a política bloquear, os símbolos somem.
- **Navegador:** Chrome ou Edge 135+ mostram tudo. Nos outros, as listas com símbolos abrem no formato comum do navegador e continuam funcionando. O mínimo é Safari 17.2 ou Firefox 125.
- **Dados das fotos:** são fictícios. O aviso "A Hera não responde nesta cópia de teste" só existe na cópia.

## Conferir depois de aplicar

- [ ] Compare com `3-fotos/`, no claro, no escuro e no celular (390 px)
- [ ] Grupo Empresarial **com dados reais** e com um usuário de acesso limitado
- [ ] Período: trocar em cada tela e conferir se os números mudam
- [ ] Adicionar conta a pagar: escolher operação, centro e vencimento, **salvar** e conferir o registro. Na cópia de teste, o salvamento não foi validado
- [ ] Relatório montado em blocos: a prévia não funciona na cópia de teste
- [ ] Hera: enviar uma pergunta e conferir a resposta
- [ ] Calendário em um celular de verdade
- [ ] Console sem erros e nenhum arquivo 404

## Desfazer
Retire do HTML as linhas incluídas no passo 3 e volte os 35 CSS da versão anterior.
