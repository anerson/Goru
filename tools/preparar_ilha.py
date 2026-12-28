"""Monta masmorra/ilha/ (mapa de nascimento) a partir do pacote ilha-da-paz-completo.zip.

Uso:  python -I tools/preparar_ilha.py ilha-da-paz-completo.zip masmorra/ilha

Copia só a pasta do site e liga o portal (masmorra/nascimento.js). As texturas e plantas do pacote
não trazem licença, por isso masmorra/ilha/ fica fora do repositório.
"""
import pathlib, sys, zipfile

PASTA = '4-codigo-fonte/site/'
TROCAS = [  # (trecho da página, o que entra no lugar); cada trecho tem de aparecer uma vez só
    ('<script src="https://cdn.jsdelivr.net/npm/three@0.147.0/build/three.min.js"></script>',
     '<script src="https://cdn.jsdelivr.net/npm/three@0.147.0/build/three.min.js"></script>\n<script src="https://cdn.jsdelivr.net/npm/three@0.147.0/examples/js/loaders/GLTFLoader.js"></script>\n<script src="../nascimento.js"></script>'),
    (" $('msg').remove();\n}", " $('msg').remove();\n self.nascimento?.({THREE,S,U,eu,cam,chao,muros,modo,ligaSom,cv,LUG});\n}"),
]


def main(origem, destino):
    destino = pathlib.Path(destino); destino.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(origem) as z:
        for n in z.namelist():
            if PASTA not in n or n.endswith('/'): continue
            nome = n.split(PASTA, 1)[1]
            if '/' in nome or '\\' in nome or nome.startswith('.'): continue
            dados = z.read(n)
            if nome == 'index.html':
                t = dados.decode().replace('\r\n', '\n')
                for a, b in TROCAS:
                    if t.count(a) != 1: sys.exit('A página da ilha mudou; não achei: ' + a[:60])
                    t = t.replace(a, b)
                dados = t.encode()
            (destino / nome).write_bytes(dados)
    print(len(list(destino.iterdir())), 'arquivos,', sum(f.stat().st_size for f in destino.iterdir()) // 1024, 'KB')


main(sys.argv[1], sys.argv[2])
