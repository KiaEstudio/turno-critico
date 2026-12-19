# Turno Crítico

**Uma operação. Suas decisões.** Jogo de estratégia logística no navegador, com um centro de distribuição isométrico em 3D e decisões orientadas por dados.

**[Jogar agora](https://kiaestudio.github.io/turno-critico/)** · [Abrir o código](https://github.com/KiaEstudio/turno-critico)

O jogador acompanha um turno acelerado de três horas simuladas em aproximadamente três minutos reais. Quatro ocorrências afetam o recebimento, o sorter, a conferência e o transporte. Cada intervenção altera capacidade, probabilidade de perda e uso da verba. O resultado compara a partida a uma simulação sem intervenção com os mesmos volumes e riscos por pacote.

## Jogar localmente

Requer Node.js 18 ou superior.

```bash
npm run dev
```

Abra `http://127.0.0.1:8765/`. Para conferir a lógica:

```bash
npm test
```

O jogo é estático e não depende de API, login, banco de dados, bibliotecas externas ou etapa de build. O `index.html` usa caminhos relativos e pode ser servido diretamente pelo GitHub Pages.

## Como funciona

1. Inspecione os cinco prédios no mapa. Arraste para mudar a câmera, use a roda do mouse ou os botões de zoom, e clique em uma etapa para ver fila, capacidade e perdas.
2. Quando surgir um sinal, leia o contexto e escolha uma das três ações. A intervenção atua enquanto a ocorrência estiver ativa. É possível esperar; a janela de decisão se encerra.
3. Observe serviço, perdas por mil, fila e verba. Ao fim do turno, compare seu resultado a uma referência simulada.

### Modelo da simulação

- Um segundo real representa um minuto simulado; cada pacote passa por uma etapa por minuto, no máximo.
- Filas seguem a ordem de chegada; cada etapa tem capacidade e risco de perda próprios.
- Chegadas e risco por pacote são determinísticos para uma mesma semente. Assim, a comparação com a referência mantém as mesmas condições de entrada.
- O percentual no prazo considera pacotes entregues em até oito minutos simulados. Perdas por mil usam como denominador todos os pacotes recebidos no turno.
- A pontuação considera prazo (45%), integridade (30%), fila final (20%) e verba (5%). É uma mecânica de jogo, sem pretensão de representar um KPI corporativo real.
- Os dados, nomes, regras e números são **inteiramente fictícios**.

## Estrutura

| Caminho | Função |
| --- | --- |
| `index.html` | Estrutura acessível da interface e das telas de missão e resultado |
| `src/styles.css` | Identidade visual clara, layouts responsivos e estados da interface |
| `src/scene.js` | Cena 3D isométrica com geometria própria, câmera giratória e animação em Canvas |
| `src/simulation.js` | Estado do jogo, incidentes, fluxos, decisões, KPIs e referência determinística |
| `src/app.js` | Relógio, interações, controles e apresentação dos dados |
| `tests/simulation.test.js` | Conservação dos pacotes, reprodutibilidade e efeito das decisões |

## Publicação

O projeto foi pensado para ser publicado a partir da raiz da branch `main` no GitHub Pages. Não é necessário configurar variáveis de ambiente. O arquivo `.nojekyll` evita processamento do Jekyll.

Criado por **Hewerton Angelo** como experiência de portfólio sobre dados e operações logísticas.
