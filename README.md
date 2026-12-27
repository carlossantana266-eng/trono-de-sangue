# Trono de Sangue: Crônicas do Rei (v4.0 Mapas Realistas & Batalha Real)

Jogo de estratégia medieval 4X em **Dark Mode** compatível com desktop e mobile (`index.html` + `assets/`), com mapas ilustrados realistas, heróis em movimento na Cidadela, batalhas em tempo real no Mapa do Mundo, Loja com Ouro/Gemas, aceleradores e gerenciamento completo de reino.

## Principais Recursos (v4.0)

- **Mapas Realistas & Personalização (`assets/`):** Cidadela e Mapa do Mundo renderizados com ilustrações de alta resolução (`assets/cidadela-bg.png` e `assets/mapa-mundo-bg.png`), fallback elegante caso imagens externas falhem, cantoneiras douradas de seleção sobre os 10 edifícios e modal **🎨 Mapas** para carregar imagens personalizadas via URL, Base64 ou arquivo local.
- **Heróis em Movimento na Cidadela:** Envie campeões para colher na **Fazenda, Serraria, Pedreira ou Mina** com badge *"Colheita em Andamento"*, animação de deslocamento e retorno de recursos para a Fortaleza, ou envie batedores pela **Ponte Sul** (*"Partindo: Reconhecimento"* com trilha amarela animada) para obter bônus tático na próxima batalha.
- **Batalha em Tempo Real no Mapa do Mundo:** Ataque **Fortes Inimigos** e **Chefes Mundiais** acompanhando marchas azuis (aliados/reforços) e vermelhas (inimigos) colidindo em combate com espadas cruzadas, faíscas e card interativo **Batalha no Mapa** (barra Verde vs Vermelha, Vantagem Aliada, Moral %, recompensas estimadas em Ouro/Ferro/EXP e botão **Enviar Reforços**).
- **Loja Real, Gemas, Aceleradores & Mochila:** Acesso rápido via **🛒 Loja** no topo, categorias (**Heróis, Aceleradores e Itens & Recursos**), recrutamento direto de Heróis por raridade (**Comum a Lendário/Mítico**), **Aceleradores (1m, 5m, 15m, 1h)** usáveis pela Mochila ou no botão **⚡ Acelerar** em qualquer cronômetro ativo, Escudo de Paz, Poção de EXP, Bônus de Ataque (+20%) e **6 Skins de Castelo**, com persistência em `localStorage`.
- **Estratégia 4X & Responsividade Mobile:** Layout adaptável para celular, tropa T1–T4, Academia, Forja, Aliança, Roleta da Taberna, Missões, Mercado Real e atalhos de mapa (`H`, `T`, `M`, `B`, `+`/`-`).

## Como Jogar / Publicar no GitHub Pages

- **Localmente:** Sirva a pasta do projeto com um servidor estático (ex.: `python3 -m http.server`) para carregar [`index.html`](./index.html) e as artes em [`assets/`](./assets/).
- **GitHub Pages:** Em **Settings → Pages** deste repositório, selecione a branch `main` e a pasta `/ (root)` para publicar o jogo online.
