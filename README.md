# Goru

## Masmorra gótica

Masmorra 3D em primeira pessoa (three.js): 4 salas de mobs e 1 de chefe. Salas, corredores e spawns ficam em `masmorra/planta.js`.

Os modelos vêm do Gothic Interior Kit (zver3d), licenciado só para uso pessoal, e por isso não estão neste repositório. Para gerar `masmorra/kit.bin` a partir do `.blend`:

    pip install bpy numpy
    python -I tools/preparar_kit.py Gothic_Kit_for_sketchfab.blend masmorra/kit.bin

O personagem nasce na Ilha da Paz e entra na masmorra por um portal (`masmorra/nascimento.js`). As texturas e plantas da ilha não têm licença conferida e também ficam fora daqui. Para montar `masmorra/ilha/` a partir do pacote:

    python -I tools/preparar_ilha.py ilha-da-paz-completo.zip masmorra/ilha

Os mobs são carregados por `masmorra/mobs.js`, com modelos em `mobs/modelos/leve/` (veja `mobs/README.md`). Eles atacam, mas ainda não existe vida nem dano.

Para jogar, sirva a raiz do repositório e abra http://localhost:8000/masmorra/:

    python -m http.server
