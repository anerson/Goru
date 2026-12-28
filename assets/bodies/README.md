# Corpos base

5 tipos por sexo, em GLB. Metros, pés em z=0 (Y para cima no GLB), A-pose.

| Arquivo | Peito | Cintura | Quadril | Coxa | Braço | IMC aprox. |
|---|---|---|---|---|---|---|
| male_slim | 87 | 65 | 83 | 43 | 31 | 16,9 |
| male_average | 97 | 85 | 93 | 50 | 38 | 22,5 |
| male_athletic | 104 | 73 | 95 | 55 | 41 | 23,5 |
| male_muscular | 109 | 77 | 103 | 62 | 45 | 27,4 |
| male_heavy | 112 | 112 | 118 | 65 | 44 | 32,9 |
| female_slim | 80 | 60 | 88 | 43 | 28 | 17,6 |
| female_average | 88 | 74 | 98 | 50 | 33 | 21,8 |
| female_athletic | 91 | 64 | 96 | 52 | 34 | 21,9 |
| female_muscular | 98 | 66 | 101 | 57 | 38 | 24,5 |
| female_heavy | 106 | 101 | 125 | 66 | 39 | 33,0 |

Medidas em cm. Altura: homem 1,70 m, mulher 1,72 m. IMC estimado pelo volume da malha (1 kg/L).
Dentro do mesmo sexo, malha, UV e juntas são idênticas: roupas podem usar os mesmos pesos e animações servem em todos.

Regerar: `pip install bpy` e `python tools/build_bodies.py`. Os parâmetros ficam em `V_`.

## Rosto

Cada GLB tem 20 morph targets (valor 0 a 1). Formato: `face_round`, `face_square`, `face_heart`, `face_long`, `face_diamond`.
Tudo em 0 é o rosto original, `oval`. Use um por vez.

Nariz: `nose_narrow`, `nose_wide`, `nose_upturned`, `nose_aquiline`, `nose_large`.
Boca: `mouth_thin`, `mouth_full`, `mouth_wide`, `mouth_small`, `mouth_smile`.
Olhos: `eye_almond`, `eye_round`, `eye_narrow`, `eye_upturned`, `eye_droopy`.
Um de cada grupo por vez, somáveis entre si e ao formato de rosto. Olhos e crânio não se movem, então olhos e cabelos servem em todos.

## Crédito (obrigatório)

Obra derivada de "Human Male/Female Basemesh Rigged", de **niclas.schoepe**
(https://sketchfab.com/3d-models/96fa14a5a3f0413e98b605e3f65e447c), licença
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Modificado: 5 tipos corporais, esqueleto simplificado, malha triangulada.
