# Radar de Grupos

App interno do **Achados e Promoções** para organizar grupos do Facebook, produtos de afiliado e publicações manuais assistidas.

Não busca nem posta sozinho no Facebook (a Meta removeu essa API em 22/04/2024). Quem publica é você, com um toque para copiar o texto e abrir o grupo.

Interface em português, feita para celular Android. Os dados ficam só no aparelho (localStorage), com backup e restauração em arquivo JSON.

## Endereço

- App: https://otonielsouza94-ctrl.github.io/Radar_grupos/
- Código: https://github.com/otonielsouza94-ctrl/Radar_grupos

## Arquivos

| Arquivo | Função |
| --- | --- |
| `index.html` | Página principal |
| `styles.css` | Visual (pensado para celular) |
| `app.js` | Toda a lógica do app |
| `sw.js` | Service worker (funciona offline e atualiza sozinho) |
| `manifest.webmanifest` | Instalação na tela inicial |
| `icon.svg`, `icon-*.png` | Ícones do app (os PNG são gerados a partir do SVG) |
| `.nojekyll` | Evita o GitHub Pages tratar os arquivos como site Jekyll |

Não precisa compilar nada. É HTML, CSS e JavaScript puros.

## Publicar atualizações (GitHub Pages)

1. Altere os arquivos neste repositório, na branch `main`.
2. Em **Settings › Pages**, a fonte deve ser **Deploy from a branch**, branch `main`, pasta `/ (root)`.
3. Espere 1 a 2 minutos e atualize o endereço do app (às vezes precisa limpar o cache do Chrome).

Quem for manter depois (Grok, ChatGPT, Codex ou Gemini) pode editar os arquivos da raiz e enviar um commit na `main`. Não use pastas `dist` ou `build`.

## Encontrar e cadastrar grupos

- Em **Grupos › Encontrar grupos novos**, o app sugere termos pelos nichos dos seus produtos e pela sua cidade, e abre a busca de grupos do Facebook.
- Com o app instalado no Android, use **Compartilhar › Radar Grupos** em um grupo do Facebook ou em um produto: o cadastro abre com o link preenchido.
- Link comum de loja não gera comissão. Troque pelo seu link de afiliado antes de salvar.

## Backup

Em **Ajustes**, baixe ou envie o arquivo JSON toda semana. Se limpar os dados do Chrome ou trocar de celular, restaure esse arquivo. Sem backup, os cadastros se perdem.

## Regras da operação

- `#publi` sempre visível nos textos.
- Eletrônicos só 220V ou bivolt.
- Limite de segurança: no máximo 4 grupos por dia (ajustável; acima de 5 o app avisa).
- Respeite as regras de cada grupo. Sem spam.
