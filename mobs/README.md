# Mobs e ataques

Sete mobs com 5 ataques cada, em three.js. Quem fica em cada sala, altura e posição: `MOBS` em `../masmorra/planta.js`.

| Arquivo | O que tem |
| --- | --- |
| `src/attacks.js` | Os 35 ataques: nome, efeitos e deslocamento |
| `src/moves.js` | Poses do esqueleto em cada ataque e movimento dos bichos de quatro patas |
| `src/fx.js` | Efeitos próprios (cortes, espinhos, círculos, raios) |
| `src/bb.js` | Ligação com os efeitos do Binbun3D |
| `src/visualizador.js` | Página para testar os ataques |
| `ferramentas/` | Redução dos modelos, esqueleto automático e medição da deformação |

## Modelos

Os modelos são de terceiros e a licença ainda não foi conferida, por isso não estão no repositório. Coloque em `modelos/`: `thaldric`, `zugveil`, `elyndra`, `stoneguard`, `draevyra`, `bear` e `wolf`, todos com final `.rig.glb`.

Para gerar de novo a partir dos originais, dentro de `modelos/`:

    node ../ferramentas/reduzir.mjs original.glb thaldric
    node ../ferramentas/esqueleto.mjs thaldric
    node ../ferramentas/medir_deformacao.mjs thaldric

O lobo vem em FBX. Antes, converta: `python -I ../ferramentas/fbx_lobo.py ../ferramentas/fbx.py pasta_do_fbx wolf.glb`

As juntas em `esqueleto.mjs` valem para estes modelos reduzidos; outro modelo precisa de novas posições.

A masmorra usa versões mais leves, em `modelos/leve/`, com os mesmos nomes. Dentro dessa pasta, passe o número de triângulos no fim:

    node ../../ferramentas/reduzir.mjs original.glb thaldric 20000
    node ../../ferramentas/esqueleto.mjs thaldric

Depois, na pasta `mobs/`, acrescente as juntas que a masmorra usa (peito, pé, crânio, cauda e pano), partindo de uma cópia do modelo:

    node ferramentas/juntas.mjs modelos/simples/thaldric.rig.glb modelos/leve/thaldric.rig.glb

## Testar

    npm install
    npm run montar

Depois abra `ataques.html`.

## Créditos

Impactos, projéteis, auras, chamas e disparos: Binbun3D (https://bun3d.com), porte three-binbun-vfx, CC0. Licença e créditos em `src/vendor/`. O módulo de raios do porte ficou de fora porque o pacote original não traz licença.
