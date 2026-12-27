# Trono de Sangue — Pacote Completo v15 (Visual 3D Isométrico)

Pacote pronto para subir direto no GitHub Pages (`trono-de-sangue`). Mantém todo o progresso salvo (`SAVE_KEY = 'trono_de_sangue_v2'`), os 10 edifícios, tecnologias, tropas, castelos, clãs, missões, ranking, loja e áudios — agora com o novo visual **3D isométrico semi-realista pintado à mão**, animações suaves (sem pixel art e sem blocos de reserva) e imagens otimizadas em WebP para carregar rápido no celular.

## O que vem dentro (`trono-de-sangue/`)
- `index.html` (`?v=15`) — layout vertical 3:4 mobile-first, ícones SVG nos recursos e nas 5 abas inferiores, pinos calibrados sobre os novos mapas.
- `style.css` (`?v=15`) — interface azul-marinho/dourada chanfrada, renderização suave e pílulas verdes flutuantes de coleta.
- `game.js` (`?v=15`) — lógica completa + carregador automático `.webp` → `.png` → `.jpg`, medalhão metálico circular durante o carregamento (sem blocos pretos/vermelhos), retratos de busto em 96×96, brilho animado na água dos rios, fumaça alinhada às chaminés/fogueiras, brasas do vulcão, arcos de corte luminosos e moedas douradas quicando.
- `assets/` (total ~1,21 MB otimizado em WebP):
  - `cidadela-bg.webp` — mapa da Cidadela (864×1152, limpo sem UI)
  - `mapa-mundo-bg.webp` — Mapa do Mundo (864×1152, limpo sem UI)
  - `hero_sheet.webp` — **Sir Aldric** (4×4, fundo transparente, pés alinhados)
  - `lyra_sheet.webp` — **Lady Lyra** (4×4, fundo transparente, pés alinhados)
  - `kaelen_sheet.webp` — **Lorde Kaelen** (4×4, fundo transparente, pés alinhados)
  - `goblin_sheet.webp` — **Bandido Saqueador** (4×4, fundo transparente, pés alinhados)
  - `dragon_sheet.webp` — **Dragão de Cinzas** (2×2, fundo transparente, centralizado)

## Como atualizar no GitHub Pages (`trono-de-sangue`)
1. Extraia o ZIP.
2. Substitua na raiz do repositório: `index.html`, `style.css` e `game.js`.
3. Copie os **7 arquivos `.webp`** de `assets/` para a pasta `assets/` do repositório — **mantenha** os seus `castle-*.png` existentes. (Os `.webp` têm prioridade automática sobre os `.png` antigos da v14, mas se quiser deixar o repositório limpo pode apagar os `*_sheet.png` e `*-bg.png` antigos depois de confirmar.)
4. Faça commit e push. No celular, abra em aba anônima ou limpe o cache para carregar a `v=15` imediatamente.

## Linhas de animação nas spritesheets
- **Heróis (Sir Aldric, Lady Lyra, Lorde Kaelen — 4×4):** Linha 0 parado (`idle`) • Linha 1 caminhada (`walk`) • Linha 2 golpe (`attack`) • Linha 3 coleta com picareta (`gather`)
- **Bandido Saqueador (`goblin_sheet.webp` — 4×4):** Linha 0 guarda • Linha 1 patrulha • Linha 2 machadada • Linha 3 dano/recuo
- **Dragão de Cinzas (`dragon_sheet.webp` — 2×2):** Linha 0 voando • Linha 1 rugindo e cuspindo fogo
