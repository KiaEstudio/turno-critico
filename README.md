# Turno Crítico

Jogo de gestão logística em um centro isométrico interativo. **Dez HCs, R$ 200 de caixa e 90 minutos simulados**. A decisão depende da leitura dos dados: chegadas, vazão, limite da equipe, limite da máquina, perdas, rastreio de volumes e resultado financeiro.

**[Jogar](https://kiaestudio.github.io/turno-critico/)** · [Código-fonte](https://github.com/KiaEstudio/turno-critico)

Projeto de portfólio de **Hewerton Angelo**. Todos os dados, valores, nomes e cenários são sintéticos.

## Como jogar

1. Assuma o turno e avance em janelas de até 5 minutos simulados. O jogo para quando surge um novo sinal; não há cronômetro real.
2. Compare entradas, processados, capacidade dos HCs e limite da máquina em cada etapa. Escolha janelas de 5, 10 ou 20 minutos. Use qualidade, caixa e rastreio para testar hipóteses.
3. Selecione um HC e seu destino para realocá-lo. É possível contratar até 12 HCs no total, fazer manutenção, instalar upgrade ou abrir uma auditoria dirigida. Cada opção tem preço, atraso e efeito operacional.
4. Registre hipóteses, acompanhe o efeito da decisão e feche o turno. O relatório compara a operação com a mesma demanda e os mesmos riscos sem intervenções.

## Modelo econômico

Os números estão em **centavos internamente**, para que o caixa reconcilie sem erros de arredondamento.

| Item | Regra |
| --- | --- |
| Caixa inicial | R$ 200,00, capital de giro; **não é lucro** |
| Obrigação fixa | R$ 80,00 ao final do turno |
| Dez HCs iniciais | R$ 0,12 por HC por minuto |
| Novo HC | R$ 22,00 de contratação + R$ 0,17 por minuto, integração de 5 minutos, limite de 12 HCs |
| Realocação | Sem desembolso imediato, mas 2 minutos de deslocamento com salário correndo |
| Manutenção | R$ 16,00, conclusão em 2 minutos, capacidade reduzida durante o serviço |
| Upgrade | R$ 48,00, conclusão em 5 minutos, +12 volumes/minuto no teto da máquina |
| Auditoria | R$ 13,00, ativa em 1 minuto por 22 minutos, reduz risco de perda e tira 2 volumes/minuto de capacidade |
| Receita | No prazo: R$ 0,24 por volume padrão ou R$ 0,31 por alto valor; atrasado: R$ 0,09 |
| Bônus de contrato | R$ 0,80 em cada minuto com pelo menos 26 volumes concluídos |
| Perda | Custo de R$ 0,85 por volume padrão ou R$ 3,50 por alto valor |
| Pendências | R$ 0,12 por volume ainda em fila ao encerrar |

**Resultado** = receita + bônus − salários − intervenções − perdas − obrigação fixa − pendências. **Caixa final** = R$ 200 + resultado. O serviço mede volumes concluídos em até 12 minutos; perdas por mil usam todas as chegadas como denominador. Uma avaliação A exige lucro, serviço e integridade, além de pontuação suficiente.

## Simulação e dados

- Cinco estágios em sequência: recebimento, triagem, qualidade, expedição e rota. Um volume avança no máximo uma etapa por minuto. As filas seguem ordem de chegada.
- A capacidade efetiva resulta do menor limite entre HCs e máquina, com efeitos temporários de instalação, falha ou auditoria.
- Os HCs têm especialidade: rendem 14 volumes/minuto na área de origem e 12 fora dela. Rota opera de modo autônomo.
- Chegadas e risco por volume usam uma semente determinística. A referência sem ações tem exatamente as mesmas condições de entrada. Sinais surgem após os primeiros dados de cada perturbação, para permitir investigação.
- A mesa mostra séries temporais, fluxo por etapa, amostras de perdas, demonstrativo financeiro e histórico de cada volume. As causas só são reveladas no fechamento.

## Rodar e testar

Requer Node.js 18 ou superior.

```bash
npm run dev
```

Abra `http://127.0.0.1:8765/`. Para validar a lógica:

```bash
npm test
```

Os testes conferem reprodutibilidade, conservação de volumes, efeito econômico de uma estratégia, limites de caixa e equipe, tempos de ativação, janelas de sinais e reconciliação do resultado. O jogo não requer conta, API, banco de dados nem etapa de build. Usa caminhos relativos para funcionar na raiz de um GitHub Pages.

## Estrutura

| Arquivo | Responsabilidade |
| --- | --- |
| `index.html` | Interface, fluxos de início, investigação e resultado |
| `src/styles.css` | Sistema visual claro, estados e responsividade |
| `src/scene.js` | Mapa isométrico em Canvas, câmera e HCs visíveis |
| `src/simulation.js` | Fluxo, economia, eventos, decisões, métricas e referência |
| `src/app.js` | Interações, visualizações e relatório |
| `tests/simulation.test.js` | Validações da lógica e dos balanços |
| `dev-server.mjs` | Servidor estático de desenvolvimento |

Publicação: GitHub Pages a partir da raiz da branch `main`, com `.nojekyll`.
