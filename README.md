# Goru

## Masmorra gótica

Masmorra 3D em terceira pessoa (three.js): 4 salas de mobs e 1 de chefe. Salas, corredores e spawns ficam em `masmorra/planta.js`.

Os modelos vêm do Gothic Interior Kit (zver3d), licenciado só para uso pessoal, e por isso não estão neste repositório. Para gerar `masmorra/kit.bin` a partir do `.blend`:

    pip install bpy numpy
    python -I tools/preparar_kit.py Gothic_Kit_for_sketchfab.blend masmorra/kit.bin
    node tools/aliviar_kit.mjs masmorra/kit.bin   # opcional: peças leves nos andares de cima

O personagem nasce na Ilha da Paz e entra na masmorra por um portal (`masmorra/nascimento.js`). As texturas e plantas da ilha não têm licença conferida e também ficam fora daqui. Para montar `masmorra/ilha/` a partir do pacote:

    python -I tools/preparar_ilha.py ilha-da-paz-completo.zip masmorra/ilha

O arco e o cristal do portal também são de terceiros. Coloque `portal.glb` e `cristal.glb` em `masmorra/portal/`, ou gere pelos originais:

    NORMAL_DIRECTX=1 node tools/converter_portal.mjs PortalThing.fbx pasta-texturas-portal spiralART1.dae shell2.jpg masmorra/portal

Os mobs são carregados por `masmorra/mobs.js`, com modelos em `mobs/modelos/leve/` (veja `mobs/README.md`).

Para jogar, sirva a raiz do repositório e abra http://localhost:8000/masmorra/:

    python -m http.server

### Armadura por sala

Vencer a sala faz surgir um baú (`masmorra/bau.js`; G abre). O da sala n entrega o nível n + 1 nos quatro elementos (defesa 0, 15, 35, 60, 90; dano recebido = 100 / (100 + defesa)).
Os mobs das salas seguintes batem mais forte (`REFORCO` em `mobs.js`). O baú da chefe aumenta a vida máxima para 125.
O menu só abre salas já alcançadas; o progresso fica no navegador, e "Começar do zero", na aba Salas, apaga.

### Criador de personagem

`personagem/` tem o criador (corpo, rosto, cabelo, maquiagem) e `corpo.js`, que leva a receita para o jogo: troca o esqueleto do corpo
pelos ossos que as animações e armaduras já usam. Onde a placa cobre, o corpo recolhe para baixo dela; o resto usa uma malha escura.
O menu abre o criador, guarda o personagem no navegador e tem um botão para tirar o elmo.

Crédito obrigatório: corpo base "Human Male/Female Basemesh Rigged", de [niclas.schoepe](https://sketchfab.com/3d-models/96fa14a5a3f0413e98b605e3f65e447c),
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), modificado.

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
O painel usa ícones (`masmorra/icones.js`). Passar o mouse mostra o que cada um faz; no meio da luta, segurar Alt congela o jogo e solta o mouse. No toque, basta segurar o dedo no ícone.
A tecla V (ou o ícone da câmera) alterna entre ver o personagem e a primeira pessoa.
Cada sala só libera a próxima quando todos os mobs dela caem.

### Movimento dos mobs e fases da chefe

Personagem e mobs de duas pernas usam os mesmos gestos, tirados das animações do [KayKit](https://kaylousberg.itch.io/) (Kay Lousberg, CC0):
são animações feitas à mão por um animador, não captura de movimento. `masmorra/ferramentas/gestos.py` lê os GLBs do KayKit e escreve `masmorra/gestos-dados.js`.
`masmorra/gestos.js` é o motor: mistura as poses, põe os pés no chão sem escorregar e faz a passagem de um gesto a outro sem tranco.
`masmorra/passo.js` aplica no personagem (masmorra e ilha) e `masmorra/gente.js` nos mobs, que também têm capa e saia soltas.
Lobo e urso não têm animação pronta: as poses de cada ataque estão em `mobs/src/moves.js`, unidas por uma curva contínua e por molas em cada osso.
`mobs/ferramentas/juntas.mjs` acrescenta aos modelos leves as juntas de peito, pé, crânio, cauda e pano.
A chefe tem três fases (`FASES`, em `masmorra/mobs.js`), com viradas em 66% e 33% da vida. Na virada ela não recebe dano e solta uma onda.

### Personagem e armaduras

`masmorra/heroi.js` cuida do corpo, da espada na mão e da câmera. As vinte armaduras (quatro elementos, cinco níveis)
ficam em `armaduras/glb/leve/` e são vestidas por `armaduras/vestir.js`; modelos e código são originais do projeto.

## Skills para agentes

`.claude/skills/` tem 11 das 82 skills de [awesome-gamedev-agent-skills](https://github.com/gamedev-skills/awesome-gamedev-agent-skills) (Apache 2.0): só as que servem a um jogo em three.js.
