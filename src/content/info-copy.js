// 2026-12-18（本人 OK・AdSense「有用性の低いコンテンツ」の直し）：About・製品版・運営者情報のページに足す、書き下ろしの説明。
// 検索に出す4言語（日本語・英語・スペイン語・ポルトガル語）だけに出す。翻訳データは通さない（src/content/search-copy.js が差し込む）。
// 書いてよいのは、規約・プライバシーポリシー・画面にある事実だけ。実績・数字・予定など、確かめられないことは書かない。
// 数字（1〜10問・5つの選択肢・最大500人・30日・12か月・14か月・54問）を変えるときは、規約・プライバシーポリシー・画面と一緒に直す。
// 文の中の [言葉](/道) は、このサイトの中のリンクになる。
const JA = {
  about: [
    {
      h: 'わたし理解度診断でできること',
      p: ['「わたし理解度診断」は、自分についての1〜10問のクイズを作り、友だちや家族に答えを予想してもらう無料のWebサービスです。会員登録もアプリのインストールもいりません。'],
      ul: [
        '出題者が先に自分の答えを登録し、できた参加URLかQRコードを相手に送ります。',
        '1つのクイズに最大500人まで参加できます。答える人は、自分のスマホやパソコンのブラウザーで答えます。',
        'どの問題も選択肢は5つです。[お題ライブラリ](/challenge/library)から選ぶことも、問題文と選択肢を自分で書くこともできます。',
        '答え終わると、何問当たったかと、問題ごとの答え合わせが見られます。出題者は答え合わせレポートで、みんなの予想を問題ごとに確かめられます。',
      ],
      after: ['作り方の手順は[遊び方](/challenge-guide)に、問題づくりのコツは[読みもの](/guide/)にまとめています。'],
    },
    {
      h: '安心して使うための仕組み',
      ul: [
        'クイズと参加した人の情報は、作成から30日たつと自動で削除されます。',
        '理解度ボードに載るのは表示名と点数だけです。問題ごとの回答は、出題者と答えた本人だけが見られます。',
        '自分で作った問題がお題ライブラリに載るのは、掲載候補として送ることを自分で選び、運営者の審査を通ったときだけです。',
        '本名・学校名・電話番号・住所らしい文字が入った問題は、掲載候補として受け付けません。',
        'お題には通報の仕組みがあり、通報されたお題は非公開にして見直します。',
        '答え合わせレポートを作るために、回答の内容を外部のAIサービスへ送ることはありません。利用者の情報を販売することもありません。',
      ],
      after: ['くわしくは[プライバシーポリシー](/privacy)と[利用規約](/terms)をご覧ください。'],
    },
    {
      h: '運営者と、読みものについて',
      p: [
        'このサイトは、平川智章が運営しています。使い方の質問、不具合の報告、お題や記事の内容へのご指摘は、このページのお問い合わせフォームから送れます。',
        '[読みもの](/guide/)では、問題の作り方や、相手・場面ごとの遊び方と、実際に作られたクイズの集計をまとめています。記事で紹介しているお題は、実際にお題ライブラリにあるお題です。',
        'カードで遊べる[製品版](/product)もあります。運営者の表示は[運営者情報](/legal)にあります。',
      ],
    },
  ],
  product: [
    {
      h: 'Web版と製品版のちがい',
      ul: [
        'Web版（このサイト）：自分で1〜10問のクイズを作り、URLを送って最大500人に答えてもらいます。離れている相手とも、それぞれの好きな時間に遊べます。作るのも答えるのも無料です。',
        '製品版：54問が入ったカードゲームです。スマホを使わず、その場に集まった人でカードを囲んで遊びます。Amazonで販売しています。',
      ],
      after: ['問題の数と遊び方は、Web版と製品版で異なります。どちらも合言葉は「当てるより、話すため」です。'],
    },
    {
      h: '製品版についてのよくある質問',
      faq: [
        ['製品版がなくても、Web版は遊べますか？', 'はい。Web版はクイズの作成も回答も無料で、製品版の購入は必要ありません。'],
        ['製品版はどこで買えますか？', 'Amazonで販売しています。このページの「Amazonで製品版を見る」から商品ページを開けます。'],
        ['販売者の表示や返金の条件は、どこで確かめられますか？', '[運営者情報](/legal)の「製品版」の欄に、Amazonの「特定商取引法に基づく表記」と返金ポリシーへのリンクがあります。'],
        ['まずWeb版を試すには？', '[クイズを作る](/challenge)から、名前を入れてすぐに始められます。問題に迷ったら、[お題ライブラリ](/challenge/library)の10問パックが使えます。'],
      ],
    },
  ],
  legal: [
    {
      h: 'サービスの内容と料金',
      p: [
        '「わたし理解度診断」は、自分についてのクイズを作り、参加URLを送った相手に答えを予想してもらうWebサービスです。クイズの作成・回答・答え合わせは無料で、会員登録は必要ありません。',
        '1つのクイズは1〜10問、選択肢は1問につき5つ、参加できるのは最大500人です。',
      ],
    },
    {
      h: 'お問い合わせの方法',
      p: [
        'ご質問、不具合の報告、掲載しているお題や記事へのご指摘は、[お問い合わせフォーム](/about?to=contact)で受け付けています。',
        'お問い合わせの内容（お名前・メールアドレス・本文）は回答のために使い、受付から12か月保管します。',
      ],
    },
    {
      h: 'データの保存期間',
      ul: [
        'クイズと参加した人の情報：作成から30日で自動削除',
        'お問い合わせ：受付から12か月',
        'アクセス解析（Google Analytics 4）：14か月',
      ],
      after: ['取得する情報と使いみちの全体は、[プライバシーポリシー](/privacy)に書いています。'],
    },
    {
      h: 'お題と読みものの編集方針',
      ul: [
        'お題ライブラリには、運営者が確かめたお題だけを公開します。利用者が作った問題は、本人が掲載候補として送ることを選んだものだけを審査します。',
        '性的な内容、いじめ、容姿への攻撃、差別にあたる表現がないかを重点的に審査します。公開後に通報があったお題は、非公開にして見直します。',
        '[読みもの](/guide/)の記事は、運営者が編集・発行しています。記事で紹介しているお題は、実際にお題ライブラリにあるお題です。',
        '内容の誤りに気づいたときは、お問い合わせフォームからお知らせください。',
      ],
    },
    {
      h: '製品版の販売について',
      p: ['カードゲームの製品版（54問入り）は運営者自身の製品で、Amazonで販売しています。販売者の表示（特定商取引法に基づく表記）と返金の条件は、このページの「製品版」の欄のリンク先（Amazon）で確かめられます。'],
    },
  ],
};

const EN = {
  about: [
    {
      h: 'What you can do with Know Me Quiz',
      p: ['Know Me Quiz is a free web service where you make a quiz of 1 to 10 questions about yourself and let friends or family guess your answers. There is no sign-up and no app to install.'],
      ul: [
        'The quiz maker answers first, then sends the join link or QR code.',
        'Up to 500 people can join one quiz. Each player answers in the browser of their own phone or computer.',
        'Every question has five choices. You can pick questions from the [question library](/en/challenge/library) or write your own questions and choices.',
        'After answering, players see how many they got right and the answer for each question. The quiz maker can check everyone’s guesses question by question in the Answer Review Report.',
      ],
      after: ['The steps are explained in [How to play](/en/challenge-guide), and tips for choosing questions are in the [guides](/en/guide/).'],
    },
    {
      h: 'How your information is handled',
      ul: [
        'A quiz and the information of the people who joined it are deleted automatically 30 days after the quiz is made.',
        'The Understanding Board shows only display names and scores. Answers to each question are visible only to the quiz maker and the player who gave them.',
        'A question you wrote appears in the question library only if you choose to send it as a candidate and it passes the operator’s review.',
        'Questions that seem to contain a real name, school name, phone number or address are not accepted as candidates.',
        'Questions can be reported, and a reported question is taken down and reviewed.',
        'Answers are not sent to any outside AI service to make the Answer Review Report, and user information is not sold.',
      ],
      after: ['For details, see the [Privacy Policy](/en/privacy) and the [Terms of Use](/en/terms).'],
    },
    {
      h: 'Who runs this site',
      p: [
        'This site is run by Chiaki Hirakawa. Questions, bug reports and comments about the questions or guides can be sent with the contact form on this page.',
        'The [guides](/en/guide/) explain how to choose questions and how to play with different people. The example questions in them are real questions from the question library.',
        'There is also a [card game edition](/en/product). The operator’s details are on the [Operator information](/en/legal) page.',
      ],
    },
  ],
  product: [
    {
      h: 'Web version and card game edition',
      ul: [
        'Web version (this site): you make your own quiz of 1 to 10 questions and send a link so that up to 500 people can answer. You can play with people who are far away, each at their own time. Making and answering are free.',
        'Card game edition: a card game with 54 questions. You play without phones, sitting around the cards with the people who are there. It is sold on Amazon Japan.',
      ],
      after: ['The number of questions and the way to play are different in the two versions. Both are made for talking, not just for guessing right.'],
    },
    {
      h: 'Questions about the card game edition',
      faq: [
        ['Can I play the web version without the card game?', 'Yes. Making and answering quizzes on the web is free, and you do not need to buy the card game.'],
        ['Where can I buy the card game edition?', 'It is sold on Amazon Japan. The “View the card game on Amazon” button on this page opens the product page.'],
        ['Where can I check the seller details and the refund conditions?', 'The “Physical edition” section of the [Operator information](/en/legal) page links to the seller details and the refund policy on Amazon.'],
        ['How do I try the web version first?', 'Open [Make a quiz](/en/challenge), enter your name and start. If you are not sure what to ask, use a 10-question pack from the [question library](/en/challenge/library).'],
      ],
    },
  ],
  legal: [
    {
      h: 'The service and its price',
      p: [
        'Know Me Quiz is a web service where you make a quiz about yourself and the people you send the join link to guess your answers. Making a quiz, answering and checking the answers are free, and no sign-up is needed.',
        'One quiz has 1 to 10 questions, each question has five choices, and up to 500 people can join.',
      ],
    },
    {
      h: 'How to contact the operator',
      p: [
        'Questions, bug reports and comments about the questions or guides are accepted through the [contact form](/en/about?to=contact).',
        'What you send (name, email address and message) is used to reply and is kept for 12 months after it is received.',
      ],
    },
    {
      h: 'How long data is kept',
      ul: [
        'Quizzes and the information of people who joined: deleted automatically 30 days after the quiz is made',
        'Contact messages: 12 months after they are received',
        'Access analytics (Google Analytics 4): 14 months',
      ],
      after: ['The full list of what is collected and why is in the [Privacy Policy](/en/privacy).'],
    },
    {
      h: 'How questions and guides are edited',
      ul: [
        'Only questions checked by the operator are published in the question library. A question written by a user is reviewed only if that user chose to send it as a candidate.',
        'The review looks closely for sexual content, bullying, attacks on appearance and discriminatory wording. A published question that is reported is taken down and reviewed.',
        'The [guides](/en/guide/) are edited and published by the operator. The example questions in them are real questions from the question library.',
        'If you notice a mistake, please tell us through the contact form.',
      ],
    },
    {
      h: 'Sale of the card game edition',
      p: ['The card game edition (54 questions) is the operator’s own product and is sold on Amazon Japan. The seller details and the refund conditions can be checked through the Amazon links in the “Physical edition” section of this page.'],
    },
  ],
};

const ES = {
  about: [
    {
      h: 'Qué puedes hacer con «¿Cuánto me conoces?»',
      p: ['«¿Cuánto me conoces?» es un servicio web gratuito para crear un quiz de 1 a 10 preguntas sobre ti y dejar que tus amigos o tu familia adivinen tus respuestas. No hay registro ni aplicación que instalar.'],
      ul: [
        'Quien crea el quiz responde primero y después envía el enlace o el código QR.',
        'En un quiz pueden participar hasta 500 personas. Cada una responde en el navegador de su propio móvil u ordenador.',
        'Cada pregunta tiene cinco opciones. Puedes elegir preguntas de la [biblioteca de preguntas](/es/challenge/library) o escribir tus propias preguntas y opciones.',
        'Al terminar, cada participante ve cuántas acertó y la respuesta de cada pregunta. Quien creó el quiz puede revisar las respuestas de todos, pregunta por pregunta, en el informe de revisión de respuestas.',
      ],
      after: ['Los pasos están explicados en [Cómo jugar](/es/challenge-guide), y los consejos para elegir preguntas están en las [guías](/es/guide/).'],
    },
    {
      h: 'Cómo se trata tu información',
      ul: [
        'El quiz y la información de quienes participaron se borran automáticamente 30 días después de crear el quiz.',
        'El «Tablero de cuánto te conocen» muestra solo el nombre visible y la puntuación. Las respuestas a cada pregunta solo las ven quien creó el quiz y la persona que respondió.',
        'Una pregunta escrita por ti aparece en la biblioteca solo si eliges enviarla como candidata y supera la revisión del operador.',
        'No se aceptan como candidatas las preguntas que parecen contener un nombre real, el nombre de un centro escolar, un teléfono o una dirección.',
        'Las preguntas se pueden denunciar; una pregunta denunciada se retira y se revisa.',
        'Las respuestas no se envían a ningún servicio externo de IA para crear el informe, y la información de los usuarios no se vende.',
      ],
      after: ['Para más detalles, consulta la [Política de privacidad](/es/privacy) y los [Términos de uso](/es/terms).'],
    },
    {
      h: 'Quién gestiona este sitio',
      p: [
        'Este sitio lo gestiona Chiaki Hirakawa. Las dudas, los avisos de errores y los comentarios sobre las preguntas o las guías se pueden enviar con el formulario de contacto de esta página.',
        'Las [guías](/es/guide/) explican cómo elegir preguntas y cómo jugar con distintas personas. Las preguntas de ejemplo que aparecen en ellas son preguntas reales de la biblioteca.',
        'También existe una [edición en cartas](/es/product). Los datos del operador están en la página de [Información del operador](/es/legal).',
      ],
    },
  ],
  product: [
    {
      h: 'Versión web y edición en cartas',
      ul: [
        'Versión web (este sitio): creas tu propio quiz de 1 a 10 preguntas y envías un enlace para que respondan hasta 500 personas. Puedes jugar con gente que está lejos, cada uno a su hora. Crear y responder es gratis.',
        'Edición en cartas: un juego de cartas con 54 preguntas. Se juega sin móviles, alrededor de las cartas con las personas que están presentes. Se vende en Amazon Japón.',
      ],
      after: ['El número de preguntas y la forma de jugar son distintos en cada versión. Las dos están pensadas para conversar, no solo para acertar.'],
    },
    {
      h: 'Preguntas sobre la edición en cartas',
      faq: [
        ['¿Puedo jugar a la versión web sin el juego de cartas?', 'Sí. Crear y responder quizzes en la web es gratis y no hace falta comprar el juego de cartas.'],
        ['¿Dónde puedo comprar la edición en cartas?', 'Se vende en Amazon Japón. El botón «Ver la edición comercial en Amazon» de esta página abre la página del producto.'],
        ['¿Dónde puedo consultar los datos del vendedor y las condiciones de reembolso?', 'La sección «Edición comercial» de la página de [Información del operador](/es/legal) enlaza con los datos del vendedor y la política de reembolso en Amazon.'],
        ['¿Cómo pruebo primero la versión web?', 'Abre [Crear un quiz](/es/challenge), escribe tu nombre y empieza. Si no sabes qué preguntar, usa un paquete de 10 preguntas de la [biblioteca de preguntas](/es/challenge/library).'],
      ],
    },
  ],
  legal: [
    {
      h: 'El servicio y su precio',
      p: [
        '«¿Cuánto me conoces?» es un servicio web para crear un quiz sobre ti; las personas a las que envías el enlace adivinan tus respuestas. Crear un quiz, responder y comprobar las respuestas es gratis, y no hace falta registrarse.',
        'Un quiz tiene de 1 a 10 preguntas, cada pregunta tiene cinco opciones y pueden participar hasta 500 personas.',
      ],
    },
    {
      h: 'Cómo contactar con el operador',
      p: [
        'Las dudas, los avisos de errores y los comentarios sobre las preguntas o las guías se reciben a través del [formulario de contacto](/es/about?to=contact).',
        'Lo que envías (nombre, correo electrónico y mensaje) se usa para responderte y se conserva 12 meses desde su recepción.',
      ],
    },
    {
      h: 'Cuánto tiempo se conservan los datos',
      ul: [
        'Quizzes e información de quienes participaron: se borran automáticamente 30 días después de crear el quiz',
        'Mensajes de contacto: 12 meses desde su recepción',
        'Analítica de acceso (Google Analytics 4): 14 meses',
      ],
      after: ['La lista completa de lo que se recoge y para qué está en la [Política de privacidad](/es/privacy).'],
    },
    {
      h: 'Cómo se editan las preguntas y las guías',
      ul: [
        'En la biblioteca solo se publican preguntas comprobadas por el operador. Una pregunta escrita por un usuario se revisa solo si ese usuario eligió enviarla como candidata.',
        'La revisión busca con especial atención contenido sexual, acoso, ataques al aspecto físico y expresiones discriminatorias. Una pregunta publicada que recibe una denuncia se retira y se revisa.',
        'Las [guías](/es/guide/) las edita y publica el operador. Las preguntas de ejemplo que aparecen en ellas son preguntas reales de la biblioteca.',
        'Si encuentras un error, avísanos con el formulario de contacto.',
      ],
    },
    {
      h: 'Venta de la edición en cartas',
      p: ['La edición en cartas (54 preguntas) es un producto propio del operador y se vende en Amazon Japón. Los datos del vendedor y las condiciones de reembolso se pueden consultar en los enlaces de Amazon de la sección «Edición comercial» de esta página.'],
    },
  ],
};

const PT = {
  about: [
    {
      h: 'O que você pode fazer com “Quanto você me conhece?”',
      p: ['“Quanto você me conhece?” é um serviço web gratuito para criar um quiz de 1 a 10 perguntas sobre você e deixar que amigos ou familiares adivinhem suas respostas. Não há cadastro nem aplicativo para instalar.'],
      ul: [
        'Quem cria o quiz responde primeiro e depois envia o link ou o código QR.',
        'Até 500 pessoas podem participar de um quiz. Cada uma responde no navegador do próprio celular ou computador.',
        'Cada pergunta tem cinco opções. Você pode escolher perguntas da [biblioteca de perguntas](/pt/challenge/library) ou escrever suas próprias perguntas e opções.',
        'Ao terminar, cada participante vê quantas acertou e a resposta de cada pergunta. Quem criou o quiz pode conferir os palpites de todos, pergunta por pergunta, no relatório de revisão de respostas.',
      ],
      after: ['Os passos estão explicados em [Como jogar](/pt/challenge-guide), e as dicas para escolher perguntas estão nos [guias](/pt/guide/).'],
    },
    {
      h: 'Como suas informações são tratadas',
      ul: [
        'O quiz e as informações de quem participou são apagados automaticamente 30 dias depois da criação do quiz.',
        'O “Quadro de quanto te conhecem” mostra apenas o nome de exibição e a pontuação. As respostas de cada pergunta só são vistas por quem criou o quiz e pela pessoa que respondeu.',
        'Uma pergunta escrita por você aparece na biblioteca somente se você escolher enviá-la como candidata e ela passar pela revisão do operador.',
        'Perguntas que parecem conter nome real, nome de escola, telefone ou endereço não são aceitas como candidatas.',
        'As perguntas podem ser denunciadas; uma pergunta denunciada é retirada e revisada.',
        'As respostas não são enviadas a nenhum serviço externo de IA para criar o relatório, e as informações dos usuários não são vendidas.',
      ],
      after: ['Para mais detalhes, consulte a [Política de Privacidade](/pt/privacy) e os [Termos de Uso](/pt/terms).'],
    },
    {
      h: 'Quem mantém este site',
      p: [
        'Este site é mantido por Chiaki Hirakawa. Dúvidas, avisos de erros e comentários sobre as perguntas ou os guias podem ser enviados pelo formulário de contato desta página.',
        'Os [guias](/pt/guide/) explicam como escolher perguntas e como jogar com pessoas diferentes. As perguntas de exemplo que aparecem neles são perguntas reais da biblioteca.',
        'Também existe uma [edição em cartas](/pt/product). Os dados do operador estão na página de [Informações do operador](/pt/legal).',
      ],
    },
  ],
  product: [
    {
      h: 'Versão web e edição em cartas',
      ul: [
        'Versão web (este site): você cria seu próprio quiz de 1 a 10 perguntas e envia um link para até 500 pessoas responderem. Dá para jogar com quem está longe, cada um no seu horário. Criar e responder é grátis.',
        'Edição em cartas: um jogo de cartas com 54 perguntas. Joga-se sem celular, em volta das cartas com as pessoas que estão presentes. É vendido na Amazon Japão.',
      ],
      after: ['O número de perguntas e o jeito de jogar são diferentes em cada versão. As duas foram feitas para conversar, não só para acertar.'],
    },
    {
      h: 'Perguntas sobre a edição em cartas',
      faq: [
        ['Posso jogar a versão web sem o jogo de cartas?', 'Sim. Criar e responder quizzes na web é grátis, e não é preciso comprar o jogo de cartas.'],
        ['Onde posso comprar a edição em cartas?', 'Ela é vendida na Amazon Japão. O botão “Ver edição comercial na Amazon” desta página abre a página do produto.'],
        ['Onde posso conferir os dados do vendedor e as condições de reembolso?', 'A seção “Edição comercial” da página de [Informações do operador](/pt/legal) tem links para os dados do vendedor e a política de reembolso na Amazon.'],
        ['Como experimento primeiro a versão web?', 'Abra [Criar um quiz](/pt/challenge), digite seu nome e comece. Se não souber o que perguntar, use um pacote de 10 perguntas da [biblioteca de perguntas](/pt/challenge/library).'],
      ],
    },
  ],
  legal: [
    {
      h: 'O serviço e o preço',
      p: [
        '“Quanto você me conhece?” é um serviço web para criar um quiz sobre você; as pessoas que recebem o link adivinham suas respostas. Criar um quiz, responder e conferir as respostas é grátis, e não é preciso se cadastrar.',
        'Um quiz tem de 1 a 10 perguntas, cada pergunta tem cinco opções e até 500 pessoas podem participar.',
      ],
    },
    {
      h: 'Como falar com o operador',
      p: [
        'Dúvidas, avisos de erros e comentários sobre as perguntas ou os guias são recebidos pelo [formulário de contato](/pt/about?to=contact).',
        'O que você envia (nome, e-mail e mensagem) é usado para responder e fica guardado por 12 meses a partir do recebimento.',
      ],
    },
    {
      h: 'Por quanto tempo os dados são guardados',
      ul: [
        'Quizzes e informações de quem participou: apagados automaticamente 30 dias depois da criação do quiz',
        'Mensagens de contato: 12 meses a partir do recebimento',
        'Análise de acesso (Google Analytics 4): 14 meses',
      ],
      after: ['A lista completa do que é coletado e para quê está na [Política de Privacidade](/pt/privacy).'],
    },
    {
      h: 'Como as perguntas e os guias são editados',
      ul: [
        'Somente perguntas conferidas pelo operador são publicadas na biblioteca. Uma pergunta escrita por um usuário só é revisada se esse usuário escolheu enviá-la como candidata.',
        'A revisão procura com atenção especial conteúdo sexual, bullying, ataques à aparência e expressões discriminatórias. Uma pergunta publicada que recebe denúncia é retirada e revisada.',
        'Os [guias](/pt/guide/) são editados e publicados pelo operador. As perguntas de exemplo que aparecem neles são perguntas reais da biblioteca.',
        'Se encontrar um erro, avise pelo formulário de contato.',
      ],
    },
    {
      h: 'Venda da edição em cartas',
      p: ['A edição em cartas (54 perguntas) é um produto do próprio operador e é vendida na Amazon Japão. Os dados do vendedor e as condições de reembolso podem ser conferidos nos links da Amazon na seção “Edição comercial” desta página.'],
    },
  ],
};

export const INFO_COPY = Object.freeze({ ja: JA, en: EN, es: ES, pt: PT });
export const INFO_COPY_PAGES = Object.freeze({ '/about': 'about', '/product': 'product', '/legal': 'legal' });
