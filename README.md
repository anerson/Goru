# Goru

## Masmorra gótica

Masmorra 3D em primeira pessoa (three.js): 4 salas de mobs e 1 de chefe. Salas, corredores e spawns ficam em `masmorra/planta.js`.

Os modelos vêm do Gothic Interior Kit (zver3d), licenciado só para uso pessoal, e por isso não estão neste repositório. Para gerar `masmorra/kit.bin` a partir do `.blend`:

    pip install bpy numpy
    python -I tools/preparar_kit.py Gothic_Kit_for_sketchfab.blend masmorra/kit.bin
    node tools/aliviar_kit.mjs masmorra/kit.bin   # opcional: peças leves nos andares de cima

O personagem nasce na Ilha da Paz e entra na masmorra por um portal (`masmorra/nascimento.js`). As texturas e plantas da ilha não têm licença conferida e também ficam fora daqui. Para montar `masmorra/ilha/` a partir do pacote:

    python -I tools/preparar_ilha.py ilha-da-paz-completo.zip masmorra/ilha

O arco e o cristal do portal também são de terceiros. Coloque `portal.glb` e `cristal.glb` em `masmorra/portal/`, ou gere pelos originais:

    NORMAL_DIRECTX=1 node tools/converter_portal.mjs PortalThing.fbx pasta-texturas-portal spiralART1.dae shell2.jpg masmorra/portal

Os mobs são carregados por `masmorra/mobs.js`, com modelos em `mobs/modelos/leve/` (veja `mobs/README.md`). Eles atacam, mas ainda não existe vida nem dano.

Para jogar, sirva a raiz do repositório e abra http://localhost:8000/masmorra/:

    python -m http.server

### Montarias na ilha

`masmorra/montaria.js` mostra o personagem na Ilha da Paz, a pé ou em uma de oito montarias (G monta, H troca, V muda a câmera).
Extraia a pasta `montarias/` de `montarias-completo.zip` para `masmorra/montarias/` (bastam `modelo.glb` e `texture-*.webp`).
A arte é do Forsaken World: fica fora do git, e uso público ou comercial exige autorização dos donos.
Quem já tinha a ilha montada precisa rodar `tools/preparar_ilha.py` de novo.

### Combate

`masmorra/combate.js` guarda as regras: vida, dano, recarga e alcance dos 20 golpes (tabela `ESPADAS`) e as barreiras entre as salas.
Vida, dano e velocidade dos mobs ficam em `FICHA`, em `masmorra/mobs.js`. Os efeitos dos golpes e as espadas vêm de `espada/`
(modelos refeitos com `python3 espada/gerar_espada.py`).

Controles: clique golpeia, Q, E, R e F são habilidades, 1 a 4 troca de espada. No toque, tudo tem botão.
A tecla V (ou o botão Câmera) alterna entre ver o personagem e a primeira pessoa.
Cada sala só libera a próxima quando todos os mobs dela caem.

### Personagem e armaduras

`masmorra/heroi.js` cuida do corpo animado, da mão que segura a espada e da câmera. As vinte armaduras (quatro elementos, cinco níveis)
ficam em `armaduras/glb/leve/` e são vestidas por `armaduras/vestir.js`; modelos e código são originais do projeto.
A armadura é escolhida no menu e, por enquanto, muda só a aparência.
