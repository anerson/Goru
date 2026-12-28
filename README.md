# Goru

## Armaduras elementais

Vinte armaduras originais, cinco por elemento, geradas por código em `armaduras/armaduras.js`.

| Elemento | 1 Batedor | 2 Duelista | 3 Guardião | 4 Arcano | 5 Soberano |
|---|---|---|---|---|---|
| Água (`agua`) | Maré Rasa | Corrente Viva | Muralha Abissal | Oráculo das Chuvas | Soberano do Abismo |
| Fogo (`fogo`) | Brasa Errante | Lâmina Solar | Forja Eterna | Sacerdote das Cinzas | Rei Vulcão |
| Raio (`raio`) | Faísca Veloz | Duelista do Trovão | Bastião da Tempestade | Arauto do Relâmpago | Imperador do Raio |
| Espaço (`espaco`) | Andarilho Estelar | Cometa Rubro | Guardião do Horizonte | Astrônomo do Vazio | Senhor da Singularidade |

- `armaduras/vestir.js`: veste uma armadura em qualquer personagem com esqueleto Mixamo, com física na capa, no manto e no saiote.
- `armaduras/heroi.js`: personagem provisório original, com Parado, Andar, Correr, Atacar e Pular.
- `armaduras/glb/leve/`: versões para jogo, de 12 a 36 mil triângulos, sem UV.
- `armaduras/glb/`: versões completas, com UV. Não ficam no git; gere com o comando abaixo.
- `armaduras/index.html`: visualizador 3D (precisa de um servidor HTTP e de internet para o three.js).

```bash
cd armaduras && npm install && npm run exportar
```

### Uso no three.js (0.180)

```js
import { vestir } from './vestir.js';

const gltf = await new GLTFLoader().loadAsync('glb/leve/agua-5.glb');
const eq = vestir(personagem, gltf.scene, gltf.animations);

// a cada quadro, nesta ordem
mixerDoPersonagem.update(dt);
eq.atualizar(dt);

eq.vento.set(0, 0, -12); // opcional, em coordenadas do mundo
eq.tirar();              // troca de armadura
```

O personagem precisa olhar para +Z e ter os ossos do Mixamo (com ou sem o prefixo `mixamorig`). A altura e o
comprimento de braços e pernas são ajustados sozinhos; a largura do corpo, não: um personagem muito musculoso
pode atravessar as placas.

### Testes

- `node testar.mjs`: orientação das faces.
- `node testar-corpo.mjs [elemento]`: encaixe, pés no chão e tecido contra as pernas em todas as animações, e GLB leve contra o código. Precisa dos GLB exportados.
