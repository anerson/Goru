# ESTUDO — app para concursos

App web de um arquivo só (`index.html`), sem instalação. Abra no navegador.

- **Professor** (tela inicial): conversa com um professor de IA que conhece seu edital, pontos fracos, erros e plano. Explica por partes e sempre devolve uma pergunta, testa uma questão por vez no estilo FURB e corrige com fundamento, e age por você: registra acertos, anota erros, cria flashcards e conclui tópicos (com sua confirmação). Botões "Aula", "Perguntar ao professor" e "Discutir com o professor" levam a conversa para o tópico ou erro certo. Só funciona aberto pelo link do Claude.
- **Painel**: horas do dia vs. meta, sequência de dias, revisões pendentes, % de acerto, edital por matéria, últimos 14 dias.
- **Prazos e plano da semana**: ritmo de tópicos/semana por prova (cada matéria pertence à 1ª ou 2ª prova), progresso da semana e lista do que estudar, ordenada por prazo, prioridade e peso.
- **Profundidade por tópico**: Prioridade / Normal / Por cima.
- **Estudar**: cronômetro livre ou pomodoro 25/5; registra matéria, tópico, questões e acertos.
- **Edital**: vem com o edital FURB/IMA (98 tópicos, Edital A + B). Aceita colar qualquer edital (`**Matéria** [peso N]` + tópicos numerados), duas datas de prova e mostra o ritmo de tópicos/semana necessário.
- **Revisões**: ao concluir um tópico, agenda revisões em 1, 7 e 30 dias.
- **Erros**: caderno de erros com motivo (pegadinha, falta de atenção, lei seca…), filtro e conversão em flashcard. Erros nas questões da IA entram sozinhos.
- **Ciclo de estudos**: peso por matéria no edital; o painel sugere a próxima matéria pelo peso, tempo recente e taxa de acerto.
- **Flashcards**: repetição espaçada (SM-2 simplificado).
- **Questões IA**: 5 ou 10 questões no estilo da banca, por matéria ou simulado misto pelo peso com cronômetro e tempo-alvo por questão, e aula rápida por tópico (resumo, lei seca, pegadinhas → flashcards). Só funciona aberto dentro do Claude.
- **Backup e outros aparelhos**: baixar/abrir arquivo de backup ou copiar texto; **Juntar** soma o histórico de dois aparelhos sem duplicar (o que foi apagado continua apagado). Aviso no painel quando os dados estão só no navegador e o backup tem 7+ dias.
- **Pontos fracos**: tópico que você esqueceu 2× na revisão, com menos de 60% de acerto ou 3+ erros abertos vira prioridade, com atalhos para aula e 10 questões.
- **Estudou e não marcou**: o app pergunta se você concluiu tópicos com sessões recentes.

Dados ficam no `localStorage`; dentro do Claude também sincronizam na conta, e o que está no aparelho é unido ao da conta ao abrir.
