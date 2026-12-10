# ESTUDO — app para concursos

App web de um arquivo só (`index.html`), sem instalação. Abra no navegador.

- **Painel**: horas do dia vs. meta, sequência de dias, revisões pendentes, % de acerto, edital por matéria, últimos 14 dias.
- **Estudar**: cronômetro livre ou pomodoro 25/5; registra matéria, tópico, questões e acertos.
- **Edital**: vem com o edital FURB/IMA (98 tópicos, Edital A + B). Aceita colar qualquer edital (`**Matéria** [peso N]` + tópicos numerados), duas datas de prova e mostra o ritmo de tópicos/semana necessário.
- **Revisões**: ao concluir um tópico, agenda revisões em 1, 7 e 30 dias.
- **Erros**: caderno de erros com motivo (pegadinha, falta de atenção, lei seca…), filtro e conversão em flashcard. Erros nas questões da IA entram sozinhos.
- **Ciclo de estudos**: peso por matéria no edital; o painel sugere a próxima matéria pelo peso, tempo recente e taxa de acerto.
- **Flashcards**: repetição espaçada (SM-2 simplificado).
- **Questões IA**: 5 ou 10 questões no estilo da banca, por matéria ou simulado misto pelo peso (só quando aberto dentro do Claude).
- **Backup**: copiar/importar os dados em JSON.

Dados ficam no `localStorage`; dentro do Claude também sincronizam na conta.
