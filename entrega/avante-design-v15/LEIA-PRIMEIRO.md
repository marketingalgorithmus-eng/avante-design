# Avante: design novo (versão 15)

Pacote para aplicar o visual aprovado no Avante. Foi feito sobre a versão **0.119.0**, capturada em 12/12/2026.

É só visual: nenhum JavaScript original do Avante foi alterado, e não há mudança em API, dados, cálculos ou permissões.

**Aplique primeiro em homologação.**

## O que vem aqui

| Pasta | Conteúdo |
|---|---|
| `1-arquivos-novos/assets/` | 6 CSS, 5 JS e 13 SVG que ainda não existem no Avante |
| `2-arquivos-alterados/assets/` | 35 CSS do Avante com as cores trocadas por variáveis |
| `2-arquivos-alterados/diferencas.patch` | As mesmas 35 alterações, linha a linha |
| `3-fotos/` | Como cada tela deve ficar (claro, escuro, celular, PDV, Hera) |

## Como aplicar

### 1. Copie os arquivos novos
Copie `1-arquivos-novos/assets/` para dentro de `assets/` do Avante, mantendo a subpasta `brand/`.

### 2. Aplique os CSS alterados
- **Se o Avante ainda está na 0.119.0:** substitua os 35 arquivos pelos de `2-arquivos-alterados/assets/`.
- **Se esses CSS já mudaram depois:** não substitua, para não perder as mudanças. Use o patch na pasta que contém `assets/`:

```
git apply --check diferencas.patch
git apply --reject diferencas.patch
```

O `--reject` aplica o que encaixa e deixa o restante em arquivos `.rej`, para resolver à mão.

### 3. Inclua no HTML
Vale para todas as páginas do sistema: ERP (`/dashboard`), PDV (`/dashboard/pdv`) e onboarding. **A ordem importa.**

Logo depois de `design-tokens.css` e antes de `app.css`:

```html
<link rel="stylesheet" href="/assets/paleta-avante.css">
```

Depois do último CSS existente (`control-room-108.css`):

```html
<link rel="stylesheet" href="/assets/meu-design.css">
<link rel="stylesheet" href="/assets/novo-visual.css">
<link rel="stylesheet" href="/assets/simbolos-avante.css">
<link rel="stylesheet" href="/assets/telas.css">
<link rel="stylesheet" href="/assets/hera.css">
```

Depois de `app.js`:

```html
<script src="/assets/meu-design.js" defer></script>
<script src="/assets/novo-visual.js" defer></script>
<script src="/assets/simbolos-avante.js" defer></script>
<script src="/assets/telas.js" defer></script>
<script src="/assets/hera.js" defer></script>
```

### 4. Limpe o cache
Mude o número de versão dos assets (`?ver=`) e limpe o cache da CDN. O `assistant.js` carrega o `assistant.css` por conta própria, também com `?ver=`. Esse CSS continua sendo o original.

## O que cada arquivo faz

| Arquivo | Função |
|---|---|
| `paleta-avante.css` | **Todas as cores do sistema**, claro e escuro. Para mudar uma cor, mexa só aqui |
| `meu-design.css` / `.js` | Liga as variáveis `--av-*` à paleta; o JS alinha à direita as colunas de número |
| `novo-visual.css` / `.js` | Painel, catálogo em blocos, menu que recolhe, PDV |
| `simbolos-avante.css` / `.js` | Ícones com o traço da logo e o Radar. Os desenhos estão na lista `D` do JS |
| `telas.css` / `.js` | Faixa de título, cor, símbolo e telas vazias. Configuração por tela na lista `TELAS` do JS |
| `hera.css` / `.js` | O pavão, mascote da Hera (SVG inline). As cores são as `--hera-*` da paleta |

## Pontos de atenção

- **Como o JS funciona:** os scripts novos observam a página (`MutationObserver`) e reaplicam os desenhos depois que o Avante redesenha a tela. Assim, nada do código original precisou mudar. No futuro, o ideal é levar isso para as funções que montam cada tela.
- **Nomes de classe:** os estilos dependem das classes atuais (`aerp-*`, `hera-*`). Se alguma foi renomeada depois da 0.119.0, aquele trecho perde o visual novo.
- **CSP:** o SVG do pavão usa atributo `style` para girar as penas. Se a política bloquear `style` inline, as penas não abrem em leque.
- **Navegador:** o CSS usa aninhamento nativo e `:has()`. Precisa de Chrome/Edge 120+, Safari 17.2+ ou Firefox 121+.
- **Movimento reduzido:** as animações do pavão desligam com `prefers-reduced-motion`.
- **Dados das fotos:** são fictícios. O aviso rosa "A Hera não responde nesta cópia de teste" só existe na cópia de teste.

## Conferir depois de aplicar

- [ ] Compare com `3-fotos/`: Painel, Vendas, Produtos, Financeiro, Relatórios e PDV
- [ ] Modo escuro
- [ ] Celular (390 px)
- [ ] Hera: abrir, enviar uma pergunta e conferir a **resposta**. Na cópia de teste ela não responde, então essa parte não foi validada
- [ ] Emitir um PDF ou imprimir um recibo
- [ ] Console sem erros e nenhum arquivo 404 em `assets/brand/`

## Desfazer
Retire do HTML as linhas incluídas no passo 3 e volte os 35 CSS da versão anterior.
