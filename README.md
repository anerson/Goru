# Goru

## Masmorra gótica

Masmorra 3D em primeira pessoa (three.js): 4 salas de mobs e 1 de chefe. Salas, corredores e spawns ficam em `masmorra/planta.js`.

Os modelos vêm do Gothic Interior Kit (zver3d), licenciado só para uso pessoal, e por isso não estão neste repositório. Para gerar `masmorra/kit.bin` a partir do `.blend`:

    pip install bpy numpy
    python -I tools/preparar_kit.py Gothic_Kit_for_sketchfab.blend masmorra/kit.bin
    python -m http.server -d masmorra
