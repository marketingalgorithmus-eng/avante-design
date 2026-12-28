# Avante: cópia de teste e design novo

Cópia da interface do Avante 0.119.0 (12/12/2026) com o design novo aprovado, a versão 25. Os dados são fictícios.

![Painel com o design novo](entrega/avante-design-v25/3-fotos/01-painel.png)

![Painel do Grupo Empresarial](entrega/avante-design-v25/3-fotos/16-grupo-visao.png)

Mais fotos em [3-fotos](entrega/avante-design-v25/3-fotos).

## Para o programador
- **Aplicar o design no Avante real:** comece por [entrega/avante-design-v25/LEIA-PRIMEIRO.md](entrega/avante-design-v25/LEIA-PRIMEIRO.md).
- **Fotos de como deve ficar:** [entrega/avante-design-v25/3-fotos](entrega/avante-design-v25/3-fotos).

## Abrir a cópia no computador
Precisa do Node.js instalado. Não há dependências para instalar.

```
node servidor/servidor.js
```

- ERP: http://localhost:5180/dashboard
- PDV: http://localhost:5180/dashboard/pdv
- Comparar versões: http://localhost:5180/lab/comparar

## O que não está aqui
Só a parte visual (HTML, CSS e JavaScript do navegador). O servidor e o banco de dados do Avante real não fazem parte. `servidor/` é um simulador com dados fictícios, não deve ir para produção.

## Pastas
| Pasta | Conteúdo |
|---|---|
| `app/` | Interface em uso, com o design da versão 25 |
| `entrega/` | Pacote do design para aplicar no Avante real |
| `versoes/` | Todas as versões guardadas. `01-original` é o visual antigo |
| `servidor/` | Simulador e ferramentas de versão |

Mais detalhes em [LEIA-ME.md](LEIA-ME.md).
