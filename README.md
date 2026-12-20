# 🎻 Orquestra de Inglês

App leve, em formato de jogo, para aprender inglês **ouvindo e falando**, com o texto
(inglês + português) sempre visível como apoio.

> Numa orquestra, a sensação musical vem rápido porque você toca junto mesmo sabendo
> pouco do instrumento. Aqui é igual: desde o primeiro dia você participa de conversas
> reais. Os personagens falam a parte deles e você entra com a sua.

## Como funciona

1. **Conversa com a Rose**: a tutora pergunta o nome na primeira vez e, a cada visita,
   pergunta sobre o que você quer conversar. Você digita um tema (ex.: *viagem*,
   *restaurante*, *família*) ou escolhe uma sugestão.
2. **A aula tem cinco movimentos**:
   - 🎼 **Afinar**: revisão rápida das palavras de outros dias (revisão espaçada).
   - 👂 **Ouvir**: 6 palavras novas com emoji, áudio, exemplo e microfone, seguidas de
     um joguinho de "ouça e escolha".
   - 🔁 **Ecoar**: 4 frases-chave em karaokê (as palavras acendem com a voz) para repetir junto.
   - 🎭 **Tocar junto**: uma cena encenada em que os personagens falam e você entra com
     as falas que acabou de treinar. Cada fala sua toca uma nota de uma melodia.
   - 👏 **Aplausos**: a melodia completa toca, com o resumo do que você conquistou.
3. **Repertório**: todas as frases aprendidas ficam guardadas para ouvir quando quiser.

### Técnicas de engajamento usadas

- **Revisão espaçada** (caixas de Leitner): palavras voltam em 1, 2, 4, 8… dias.
- **Sequência gentil**: a cada 7 dias praticados, você ganha um 🌿 dia de descanso
  (máximo 2). Faltar nesses dias não zera a sequência. Não há punição nem culpa.
- **Retorno sempre positivo**: o microfone pinta de verde as palavras acertadas e nunca
  bloqueia o avanço.
- **Pertencimento**: uma tutora fixa que lembra o seu nome e o seu progresso, e níveis
  com nomes musicais (Primeiros acordes → Tocando no coro → Pequenos solos → Solista).
- **Sensação de música**: notas a cada acerto e uma melodia completa no fim da aula.

## Requisitos

- **Google Chrome** ou **Microsoft Edge** no computador. São os navegadores com
  reconhecimento de fala. Em outros navegadores o app funciona, mas o microfone vira
  um botão "Já falei".
- Um fone com microfone ajuda bastante.

## Progresso

- Fica salvo automaticamente no navegador.
- **Nuvem (opcional)**: em ⚙️ Ajustes, cole um token do GitHub com permissão `gist`. O
  progresso passa a ser salvo num Gist secreto e funciona em qualquer computador; basta
  colar o mesmo token. O token fica só no navegador e nunca vai para o Gist.
- **Cópia de segurança**: em ⚙️ Ajustes dá para baixar e restaurar um arquivo `.json`.

## Publicar (GitHub Pages)

1. No repositório, abra **Settings → Pages** e, em *Build and deployment → Source*,
   escolha **GitHub Actions**.
2. Todo push na branch `main` roda os testes e publica a pasta `site/`
   (workflow em `.github/workflows/pages.yml`).
3. O endereço fica em `https://<seu-usuario>.github.io/learn-english-denise/`.

## Desenvolvimento

Sem etapa de build: HTML, CSS e JavaScript puros (módulos ES).

```bash
npm start   # servidor local em http://localhost:8080
```

```bash
npm test    # testes da lógica (temas, progresso, revisão, pontuação da fala)
```

### Estrutura

| Arquivo | O que faz |
|---|---|
| `site/js/library.js` | Biblioteca de 14 temas prontos (palavras, frases e cena) |
| `site/js/content.js` | Fontes de conteúdo e reconhecimento do tema digitado |
| `site/js/chat.js` | Conversa com a Rose |
| `site/js/lesson.js` | Roteiro da aula (os cinco movimentos) |
| `site/js/speech.js` | Voz (síntese e reconhecimento) e pontuação da fala |
| `site/js/state.js` | Progresso, níveis, sequência e revisão espaçada |
| `site/js/sync.js` | Sincronização com GitHub Gist |
| `site/js/repertoire.js`, `settings.js` | Telas de repertório e ajustes |

### Adicionar um tema

Acrescente um objeto em `site/js/library.js` no mesmo formato dos outros. O teste
`npm test` confere o formato e se toda fala da pessoa na cena foi treinada no "eco".

### Próximo passo: temas gerados por IA

`site/js/content.js` consulta uma lista de **fontes de conteúdo** (`PROVIDERS`). Hoje há
só a biblioteca. Para aceitar *qualquer* tema, basta adicionar uma fonte que gere uma
aula no mesmo formato (por exemplo, com a API do Claude) e guardá-la em
`state.customLessons`. O repertório, a revisão e a sincronização já lidam com essas aulas.
