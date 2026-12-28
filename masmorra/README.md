# Entrada da masmorra

Portal de pedra com o interior do cristal espiral girando dentro do arco (three.js).

- `index.html` + `portal.js`: a cena. Cor, velocidade, escala e profundidade ficam no topo de `portal.js`.
- `assets/`: `portal.glb` e `cristal.glb`. Não vão para o git (repositório público, modelos de terceiros com licença a confirmar).
- `tools/converter.mjs`: gera os dois `.glb` a partir dos arquivos originais.

Gerar os modelos (o normal map original é padrão DirectX, por isso a variável):

```bash
NORMAL_DIRECTX=1 node tools/converter.mjs PortalThing.fbx pasta-texturas-portal spiralART1.dae shell2.jpg assets
```

Precisa ser aberto por um servidor web (por exemplo `npx serve`), não com duplo clique.
