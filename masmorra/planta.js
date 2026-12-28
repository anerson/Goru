// Planta da masmorra. Unidade da grade: 1 célula = 2 m (tamanho do módulo do kit).
// Mundo: x para leste, z para sul, y para cima. Edite aqui para mudar salas e spawns.
export const C = 2, ANDAR = 4;

// baias: largura das abóbadas em células; colunas nascem no cruzamento interno das baias.
export const AREAS = [
  { id: 'entrada', nome: 'Entrada', x: 3, z: -4, w: 2, d: 4, tocha: 0xff8a3c, nevoa: 0x0a0c12, pedra: 0xb9b2a6 },
  { id: 'guardioes', sala: 1, nome: 'Salão dos Guardiões', uso: 'Quatro lobos', x: 0, z: 0, w: 8, d: 8, andares: 1, sobe: 2.6,
    baiasX: [2, 4, 2], baiasZ: [2, 4, 2], coluna: 'coluna', tocha: 0xff8a3c, nevoa: 0x0b0f1a, pedra: 0xbab4aa, vidro: 0x6fa8ff,
    luz: { cor: 0x9dbdff, de: [2.5, 5.6, 2.5], para: [11, 0, 10], forca: 420 } },
  { id: 'c1', nome: 'Corredor', x: 3, z: 8, w: 2, d: 5, tocha: 0xff8a3c, nevoa: 0x0a0c12, pedra: 0xb0a99d },
  { id: 'nave', sala: 2, nome: 'Nave das Colunas', uso: 'Stonebound Sentinel e dois ursos', x: 0, z: 13, w: 8, d: 12, andares: 2, sobe: 2.8,
    baiasX: [2, 4, 2], baiasZ: [3, 3, 3, 3], coluna: 'coluna', tocha: 0xff9a4a, nevoa: 0x100e12, pedra: 0xc2b7a3, vidro: 0xffc46b,
    luz: { cor: 0xffd9a0, de: [1.8, 9, 29], para: [11, 0, 41], forca: 900 } },
  { id: 'c2', nome: 'Corredor', x: 8, z: 19, w: 5, d: 2, tocha: 0x6fe0b0, nevoa: 0x08100e, pedra: 0x9aa39a },
  { id: 'cripta', sala: 3, nome: 'Cripta', uso: 'Duas Elyndra', x: 13, z: 15, w: 10, d: 10, andares: 1, sobe: 1.5,
    baiasX: [2, 2, 2, 2, 2], baiasZ: [2, 2, 2, 2, 2], coluna: 'pilar', tocha: 0x6fe0b0, nevoa: 0x07110e, pedra: 0x96a096, vidro: 0x4fe3a4,
    luz: { cor: 0x8fe8c8, de: [28, 4.9, 48], para: [38, 0, 37], forca: 300 } },
  { id: 'c3', nome: 'Corredor', x: 17, z: 10, w: 2, d: 5, tocha: 0xff8a3c, nevoa: 0x0c0b14, pedra: 0xa7a2a5 },
  { id: 'sacadas', sala: 4, nome: 'Salão das Sacadas', uso: 'Thaldric e dois Zugveil', x: 13, z: 0, w: 10, d: 10, andares: 2, sobe: 3,
    baiasX: [3, 4, 3], baiasZ: [3, 4, 3], coluna: 'coluna', tocha: 0xff8a3c, nevoa: 0x0e0c1a, pedra: 0xb2acb6, vidro: 0xa98bff,
    luz: { cor: 0xb9a6ff, de: [44, 9.5, 18], para: [33, 0, 6], forca: 900 } },
  { id: 'c4', nome: 'Antecâmara do chefe', x: 23, z: 4, w: 5, d: 2, tocha: 0xff5a2c, nevoa: 0x120808, pedra: 0xa39694 },
  { id: 'chefe', sala: 5, nome: 'Catedral do Chefe', uso: 'Draevyra', x: 28, z: -1, w: 20, d: 12, andares: 3, sobe: 4,
    baiasX: [4, 4, 4, 4, 4], baiasZ: [3, 6, 3], coluna: 'coluna', tocha: 0xff6a30, nevoa: 0x140909, pedra: 0xb3a5a0, vidro: 0xff3b30,
    luz: { cor: 0xffb09a, de: [60, 14.5, 0], para: [80, 0, 13], forca: 2600 } },
];

// Mobs de cada sala: [modelo, altura em metros, x, z, giro]. Giro 0 olha para leste, PI/2 para norte, PI para oeste.
// Lobos e ursos são compridos: estas posições foram calculadas para eles conseguirem virar sem atravessar colunas.
// Antes de aumentar um mob, confira o teto: 6,6 / 10,8 / 5,5 / 11 / 16 m nas salas 1 a 5.
const N = Math.PI / 2, O = Math.PI;
export const MOBS = {
  guardioes: [['wolf', 5, 10, 12.5, 2.36], ['wolf', 3, 4, 8, 1.31], ['wolf', 3, 5, 13, .79], ['wolf', 3, 9, 4.5, 1.31]],
  nave: [['stoneguard', 7, 12.5, 29, 2.62], ['bear', 5, 8.5, 43.5, 1.05], ['bear', 5, 8, 35, 1.31]],
  cripta: [['elyndra', 4, 36, 40, O], ['elyndra', 4, 40, 32, O]],
  sacadas: [['thaldric', 8, 36, 7.6, -N], ['zugveil', 7, 31, 10, -N], ['zugveil', 7, 41, 10, -N]],
  chefe: [['draevyra', 12, 75, 10, O]],
};

// Marcadores no chão, um por mob: [x, z, raio]
export const SPAWNS = Object.fromEntries(Object.entries(MOBS).map(([id, l]) => [id, l.map(([, h, x, z]) => [x, z, Math.max(.9, h * .3)])]));
