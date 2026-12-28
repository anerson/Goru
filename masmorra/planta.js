// Planta da masmorra. Unidade da grade: 1 célula = 2 m (tamanho do módulo do kit).
// Mundo: x para leste, z para sul, y para cima. Edite aqui para mudar salas e spawns.
export const C = 2, ANDAR = 4;

// baias: largura das abóbadas em células; colunas nascem no cruzamento interno das baias.
export const AREAS = [
  { id: 'entrada', nome: 'Entrada', x: 3, z: -4, w: 2, d: 4, tocha: 0xff8a3c, nevoa: 0x0a0c12, pedra: 0xb9b2a6 },
  { id: 'guardioes', sala: 1, nome: 'Salão dos Guardiões', uso: 'Mobs, primeira onda', x: 0, z: 0, w: 8, d: 8, andares: 1, sobe: 2.6,
    baiasX: [2, 4, 2], baiasZ: [2, 4, 2], coluna: 'coluna', tocha: 0xff8a3c, nevoa: 0x0b0f1a, pedra: 0xbab4aa, vidro: 0x6fa8ff,
    luz: { cor: 0x9dbdff, de: [2.5, 5.6, 2.5], para: [11, 0, 10], forca: 420 } },
  { id: 'c1', nome: 'Corredor', x: 3, z: 8, w: 2, d: 5, tocha: 0xff8a3c, nevoa: 0x0a0c12, pedra: 0xb0a99d },
  { id: 'nave', sala: 2, nome: 'Nave das Colunas', uso: 'Mobs em grupo', x: 0, z: 13, w: 8, d: 12, andares: 2, sobe: 2.8,
    baiasX: [2, 4, 2], baiasZ: [3, 3, 3, 3], coluna: 'coluna', tocha: 0xff9a4a, nevoa: 0x100e12, pedra: 0xc2b7a3, vidro: 0xffc46b,
    luz: { cor: 0xffd9a0, de: [1.8, 9, 29], para: [11, 0, 41], forca: 900 } },
  { id: 'c2', nome: 'Corredor', x: 8, z: 19, w: 5, d: 2, tocha: 0x6fe0b0, nevoa: 0x08100e, pedra: 0x9aa39a },
  { id: 'cripta', sala: 3, nome: 'Cripta', uso: 'Mobs, emboscada', x: 13, z: 15, w: 10, d: 10, andares: 1, sobe: 1.5,
    baiasX: [2, 2, 2, 2, 2], baiasZ: [2, 2, 2, 2, 2], coluna: 'pilar', tocha: 0x6fe0b0, nevoa: 0x07110e, pedra: 0x96a096, vidro: 0x4fe3a4,
    luz: { cor: 0x8fe8c8, de: [28, 4.9, 48], para: [38, 0, 37], forca: 300 } },
  { id: 'c3', nome: 'Corredor', x: 17, z: 10, w: 2, d: 5, tocha: 0xff8a3c, nevoa: 0x0c0b14, pedra: 0xa7a2a5 },
  { id: 'sacadas', sala: 4, nome: 'Salão das Sacadas', uso: 'Mobs com arqueiros em cima', x: 13, z: 0, w: 10, d: 10, andares: 2, sobe: 3,
    baiasX: [3, 4, 3], baiasZ: [3, 4, 3], coluna: 'coluna', tocha: 0xff8a3c, nevoa: 0x0e0c1a, pedra: 0xb2acb6, vidro: 0xa98bff,
    luz: { cor: 0xb9a6ff, de: [44, 9.5, 18], para: [33, 0, 6], forca: 900 } },
  { id: 'c4', nome: 'Antecâmara do chefe', x: 23, z: 4, w: 5, d: 2, tocha: 0xff5a2c, nevoa: 0x120808, pedra: 0xa39694 },
  { id: 'chefe', sala: 5, nome: 'Catedral do Chefe', uso: 'Boss', x: 28, z: -1, w: 20, d: 12, andares: 3, sobe: 4,
    baiasX: [4, 4, 4, 4, 4], baiasZ: [3, 6, 3], coluna: 'coluna', tocha: 0xff6a30, nevoa: 0x140909, pedra: 0xb3a5a0, vidro: 0xff3b30,
    luz: { cor: 0xffb09a, de: [60, 14.5, 0], para: [80, 0, 13], forca: 2600 } },
];

// Marcadores de spawn: [x, z, raio, altura]
export const SPAWNS = {
  guardioes: [[5.5, 8, .9], [10.5, 8, .9], [8, 11.5, .9], [8, 6, .9]],
  nave: [[8, 30, .9], [6, 34.5, .9], [10, 34.5, .9], [6, 43, .9], [10, 43, .9], [8, 45.1, 1.3]],
  cripta: [[36, 40, 1.3], [28, 32, .9], [44, 32, .9], [28, 46, .9], [44, 48, .9], [40, 40, .9], [36, 47, .9]],
  sacadas: [[36, 10, 1.3], [30, 12, .9], [42, 13.5, .9], [36, 2, .8, 1.87], [39.5, 2, .8, 1.87], [27.4, 1.9, .8, 3.21]],
  chefe: [[75, 10, 4]],
};
