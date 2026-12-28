# Goru

## Armaduras elementais

Vinte armaduras originais, cinco por elemento, geradas por código em `armaduras/armaduras.js`.

| Elemento | 1 Batedor | 2 Duelista | 3 Guardião | 4 Arcano | 5 Soberano |
|---|---|---|---|---|---|
| Água (`agua`) | Maré Rasa | Corrente Viva | Muralha Abissal | Oráculo das Chuvas | Soberano do Abismo |
| Fogo (`fogo`) | Brasa Errante | Lâmina Solar | Forja Eterna | Sacerdote das Cinzas | Rei Vulcão |
| Raio (`raio`) | Faísca Veloz | Duelista do Trovão | Bastião da Tempestade | Arauto do Relâmpago | Imperador do Raio |
| Espaço (`espaco`) | Andarilho Estelar | Cometa Rubro | Guardião do Horizonte | Astrônomo do Vazio | Senhor da Singularidade |

- `armaduras/glb/leve/`: versões para jogo, de 14 a 34 mil triângulos, sem UV.
- `armaduras/glb/`: versões completas, com UV, de 61 a 125 mil triângulos. Não ficam no git; gere com o comando abaixo.
- `armaduras/index.html`: visualizador 3D (precisa de um servidor HTTP e de internet para o three.js).

```bash
cd armaduras && npm install && npm run exportar
```

### Uso na engine

Escala em metros, Y para cima, frente em +Z, corpo de 1,80 m em pose A. As armaduras não têm skin:
cada peça é um nó com origem na articulação, e `extras.bone` traz o osso (nomes Mixamo, sem o prefixo
`mixamorig`) em que ela deve ser presa. Os nós `FX_*` são os efeitos, animados pelo clipe `FX_Loop` (8 s).

`node testar.mjs` confere a orientação das faces.
