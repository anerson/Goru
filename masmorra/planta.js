// Planta da masmorra. Unidade da grade: 1 célula = 2 m (tamanho do módulo do kit).
// Mundo: x para leste, z para sul, y para cima. Edite aqui para mudar salas e spawns.
export const C = 2, ANDAR = 4;

// baias: largura das abóbadas em células; colunas nascem no cruzamento interno das baias.
export const AREAS = [
  { id: 'entrada', nome: 'Entrada', x: 3, z: -4, w: 2, d: 4, tocha: 0xff8a3c, nevoa: 0x0a0c12, pedra: 0xb9b2a6 },
  { id: 'guardioes', sala: 1, nome: 'Salão dos Guardiões', uso: 'Quatro lobos', x: -3, z: 0, w: 14, d: 14, andares: 2, sobe: 2.6,
    baiasX: [4, 6, 4], baiasZ: [4, 6, 4], coluna: 'coluna', tocha: 0xff8a3c, nevoa: 0x0b0f1a, pedra: 0xbab4aa, vidro: 0x6fa8ff,
    luz: { cor: 0x9dbdff, de: [-4, 8, 3], para: [12, 0, 18], forca: 1100 } },
  { id: 'c1', nome: 'Corredor', x: 3, z: 14, w: 2, d: 5, tocha: 0xff8a3c, nevoa: 0x0a0c12, pedra: 0xb0a99d },
  { id: 'nave', sala: 2, nome: 'Nave das Colunas', uso: 'Stonebound Sentinel e dois ursos', x: -3, z: 19, w: 14, d: 18, andares: 3, sobe: 2.8,
    baiasX: [4, 6, 4], baiasZ: [4, 5, 5, 4], coluna: 'coluna', tocha: 0xff9a4a, nevoa: 0x100e12, pedra: 0xc2b7a3, vidro: 0xffc46b,
    luz: { cor: 0xffd9a0, de: [-4, 13, 43], para: [13, 0, 60], forca: 2100 } },
  { id: 'c2', nome: 'Corredor', x: 11, z: 27, w: 5, d: 2, tocha: 0x6fe0b0, nevoa: 0x08100e, pedra: 0x9aa39a },
  { id: 'cripta', sala: 3, nome: 'Cripta', uso: 'Duas Elyndra', x: 16, z: 21, w: 14, d: 14, andares: 1, sobe: 1.5,
    baiasX: [2, 3, 4, 3, 2], baiasZ: [2, 3, 4, 3, 2], coluna: 'pilar', tocha: 0x6fe0b0, nevoa: 0x07110e, pedra: 0x96a096, vidro: 0x4fe3a4,
    luz: { cor: 0x8fe8c8, de: [34, 5, 67], para: [49, 0, 51], forca: 700 } },
  { id: 'c3', nome: 'Corredor', x: 22, z: 16, w: 2, d: 5, tocha: 0xff8a3c, nevoa: 0x0c0b14, pedra: 0xa7a2a5 },
  { id: 'sacadas', sala: 4, nome: 'Salão das Sacadas', uso: 'Thaldric e dois Zugveil', x: 15, z: 0, w: 16, d: 16, andares: 3, sobe: 3,
    baiasX: [5, 6, 5], baiasZ: [5, 6, 5], coluna: 'coluna', tocha: 0xff8a3c, nevoa: 0x0e0c1a, pedra: 0xb2acb6, vidro: 0xa98bff,
    luz: { cor: 0xb9a6ff, de: [59, 13.5, 29], para: [42, 0, 10], forca: 2200 } },
  { id: 'c4', nome: 'Antecâmara do chefe', x: 31, z: 7, w: 5, d: 2, tocha: 0xff5a2c, nevoa: 0x120808, pedra: 0xa39694 },
  { id: 'chefe', sala: 5, nome: 'Catedral do Chefe', uso: 'Draevyra', x: 36, z: -1, w: 26, d: 18, andares: 4, sobe: 4,
    baiasX: [5, 5, 6, 6, 4], baiasZ: [4, 10, 4], coluna: 'coluna', tocha: 0xff6a30, nevoa: 0x140909, pedra: 0xb3a5a0, vidro: 0xff3b30,
    luz: { cor: 0xffb09a, de: [78, 18, 1], para: [104, 0, 20], forca: 5200 } },
];

// Mobs de cada sala: [modelo, altura em metros, x, z, giro]. Giro 0 olha para leste, PI/2 para norte, PI para oeste.
// Lobos e ursos são compridos: estas posições foram calculadas para eles conseguirem virar sem atravessar colunas.
// Antes de aumentar um mob, confira o teto: 10,6 / 14,8 / 5,5 / 15 / 20 m nas salas 1 a 5.
const N = Math.PI / 2, O = Math.PI;
export const MOBS = {
  guardioes: [['wolf', 5, 8, 20.5, N], ['wolf', 3, 1.5, 13.5, N], ['wolf', 3, 14.5, 13.5, N], ['wolf', 3, 8, 11.5, N]],
  nave: [['stoneguard', 7, 8, 62, N], ['bear', 5, 3.9, 51, N], ['bear', 5, 12.1, 51, N]],
  cripta: [['elyndra', 4, 46, 56, O], ['elyndra', 4, 46, 47.5, N]],
  sacadas: [['thaldric', 8, 46, 14, -N], ['zugveil', 7, 38, 17, -N], ['zugveil', 7, 54, 17, -N]],
  chefe: [['draevyra', 12, 98, 16, O]],
};

// Marcadores no chão, um por mob: [x, z, raio]
export const SPAWNS = Object.fromEntries(Object.entries(MOBS).map(([id, l]) => [id, l.map(([, h, x, z]) => [x, z, Math.max(.9, h * .3)])]));
