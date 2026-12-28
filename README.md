# Aetherion – O Carvalho Colossal

RPG casual em 3D para o navegador (three.js, sem build), para jogar com amigos. Você chega a uma
clareira diante de um carvalho de doze mil anos e sobe por dentro dele, andar por andar, até o
Rei do Inverno, que decide o destino do coração da árvore.

## A campanha

- **Prólogo, fora da árvore (níveis 1–5):** uma corrente de pessoas pela trilha. Thalor (o guia)
  manda colher ervas para Mira (a curandeira); Mira manda recuperar os caixotes da caravana para
  Bram (o mercador); Bram pede 7 criaturas derrotadas e manda avisar Kael (a caçadora); Kael pede as
  3 lanternas e manda falar com Lyra, a guardiã do Portal das Raízes, que abre no nível 5.
- **Cinco andares dentro do tronco**, cada um com teto de nível (10 × andar) e um guardião:
  Floresta das Raízes, Deserto da Casca, Oceano Interior, Fornalha de Ignar e Nivéria.
  Em cada andar: história de abertura, escolher um lado da comunidade, missões com emboscadas e
  custo de material, bancada (arma e roupa do andar), três baús, subchefe e chefe.
- **Três finais** no Rei do Inverno: A — Destruir o núcleo, B — Reprogramação (pede os quatro
  fragmentos intactos), C — Nova Simbiose.

## Personagem e combate

- Login com 4 vagas e 6 opções: Espada de Fogo (a primeira das 4 espadas que vão substituir as classes),
  Guerreiro, Mago, Sábio, Ladino e Arqueiro.
- **Vida e Mana.** As habilidades gastam mana; a mana volta sozinha e com cada golpe que acerta.
  A vida volta alguns segundos depois do último dano. Q bebe uma poção (35% de vida e mana); a
  fonte de cada acampamento enche tudo.
- **Guerreiro:** ataque básico em 3 cortes (o terceiro mais forte); 1 Investida, 2 Golpe Sísmico
  (arremessa uma pedra), 3 Avanço de Escudo, 4 Muralha (escudo por cima da barra de vida), R Bastião
  Vivo (um guardião de pedra que sai do chão e luta por 10 s).
- **Espada de Fogo:** lenta e pesada; todo golpe queima e o terceiro corte incendeia o chão. 1 Corte em
  Brasa, 2 Arrancada Flamejante, 3 Erupção, 4 Sangue Quente, R Mar de Chamas. A lâmina cresce a cada
  arma de andar, e o fogo muda de cor nas armas do 2º e do 4º andar.
- Barra de habilidades em ícones; passe o mouse (ou segure o dedo) para ver o que cada uma faz.

## Controles

| Ação | Teclado | Toque |
| --- | --- | --- |
| Andar / andar de costas | WASD ou setas | joystick |
| Correr | Shift | botão Correr |
| Atacar | clique, J ou Espaço | Atacar |
| Habilidades | 1 2 3 4 e R | ícones |
| Esquivar | C | Esquivar |
| Poção | Q | Poção |
| Interagir | E | Interagir |
| Mochila | I | Mochila |
| Som | M | Som |

Voar existe só no Modo Mestre (F).

## Arquivos

```
index.html                página, interface e import map
src/main.js               monta o mundo, a criação de personagem e o loop
src/player.js             movimento, corrida, andar de costas, esquiva, câmera e colisão
src/character.js          o explorador e os moradores: modelo, roupas e animação
src/tree/                 a árvore: planta (layout.js), tronco e copa
src/biomes/               os cinco andares e o oceano de corais
src/landscape.js          a clareira de fora: grama, bosque e montanhas
src/game/campaign_data.js a campanha como dados: andares, missões, NPCs, classes, receitas
src/game/game.js          regras: missões, coleta, bancada, níveis, vida/mana, finais, salvamento
src/game/combat.js        combate, habilidades, IA das criaturas, chefes e o Bastião
src/game/hud.js           interface: barras, objetivo, diálogos, mochila, barra de habilidades
src/game/icons.js         ícones das habilidades
src/game/creatures.js     modelos das criaturas e chefes; fauna de cada andar
src/game/props.js, looks.js  objetos do cenário, recursos e objetos de missão
src/fx_fire.js            as chamas da Espada de Fogo, feitas por shader
src/fx.js, src/audio.js   efeitos de partículas; sons e música sintetizados
src/party.js              grupo com amigos (sala em tempo real)
tests/smoke.mjs           teste de ponta a ponta: caminhos, combate e a campanha inteira
```

## Testar

```bash
npm start                                   # serve em http://localhost:5173
node tests/fire.mjs http://localhost:5173   # a Espada de Fogo: shaders, dano e queimadura
node tests/smoke.mjs http://localhost:5173  # THREE_DIR=<three@0.186> para rodar sem internet
```
