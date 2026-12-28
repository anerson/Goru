# Sobrancelhas

`male_brows.glb` e `female_brows.glb`: uma malha por estilo (`{sexo}_brow_natural`, `straight`, `arched`, `thick`, `thin`). Mostre uma e esconda as outras.
Servem em todos os corpos do mesmo sexo. Aplique os mesmos valores de morph do corpo que existirem na malha, senão descolam da pele.
Cor: material `Brow`. Regerar: `python tools/build_brows.py`.

## Crédito (obrigatório)
Fios gerados por código sobre "Human Male/Female Basemesh Rigged", de **niclas.schoepe**
(https://sketchfab.com/3d-models/96fa14a5a3f0413e98b605e3f65e447c), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), modificado.

Ajustes só da sobrancelha, de -1 a 1: `fine_brow_height`, `fine_brow_angle`, `fine_brow_thick`.

O arquivo também traz `{sexo}_lashes`, os cílios, com os morphs que movem as pálpebras.
Ao somar `fine_brow_ridge` com `fine_brow_height` ou `fine_brow_angle`, afaste a sobrancelha até 0,7 mm para a frente, como faz o montador.
