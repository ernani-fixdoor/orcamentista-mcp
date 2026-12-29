# Molas de torção (porta seccional)

Sempre que o pedido envolver **mola** (troca, conjunto de molas, mola quebrada, porta nova que precisa de molas), o cálculo vem da **calculadora de molas do Nexus** (os mesmos resultados da DOCO, sem abrir o site dela) e o preço, da regra por kg. Onde uma regra aprendida citar a calculadora DOCO, use a do Nexus; os critérios de escolha da regra continuam valendo. **Não use o preço da tabela** para molas.

## Regra de preço

```
valor por mola SEM ICMS = peso da mola (kg) × R$ 135
valor por mola COM ICMS = aplicar_icms(valor sem ICMS, cenário do cliente)
```

Some o valor sem ICMS das molas do conjunto e aplique o ICMS com `aplicar_icms`. Use o cenário do cliente (UF, contribuinte, destinação) e `importado` conforme a origem do produto de mola no Omie.

## Como calcular

**Pelos dados da porta: conector Nexus.** Chame `nexus_api_consultar` com o caminho `/api/engenharia/molas?...` (responde em poucos segundos). Exemplo: `/api/engenharia/molas?reb=VL&largura=2200&altura=2800&peso=81&molas=1`.

| Parâmetro | O que é | De onde vem | Padrão |
|---|---|---|---|
| `reb` | SL (Standard), HL (High-Lift), VL (Vertical-Lift) ou LHR (Low headroom) | tipo de levantamento | — (obrigatório) |
| `largura`, `altura` | vão, em mm, sem ponto de milhar | card, anotações ou anexo | — (obrigatórios) |
| `peso` | peso total da porta, em kg | anexo ou informado pela pessoa | — (obrigatório: **pergunte se não houver**) |
| `elevacao` | cota HL, em mm | card ou anexo | — (obrigatório em HL) |
| `inclinacao` | inclinação do teto, em graus (SL e HL) | card ou anexo | 0 |
| `molas` | número de molas, de 1 a 4 | pedido; na reposição, teste 1 e depois 2, 3... | 2 |
| `ciclos` | 12500, 15000, 25000, 35000, 50000 ou 100000 | pedido do cliente | 12500 |
| `acabamento` | `normal`, `galvanizada` ou `shot-blasted` | pedido | `normal` |
| `montagem` | `otimizado`, `iguais` ou `dupla` | — | `otimizado` |
| `enrolador` | modelo, ex.: `M-216-3350` | o que já está na porta, ou a regra aprendida | o primeiro que atende e tem saldo no Omie |
| `estoque` | `0` aceita enrolador sem saldo | — | só com saldo |

O peso do painel inferior é estimado pela calculadora e vem em `porta.painel_inferior_kg`; não se informa.

- **Nunca invente o peso da porta.** Se o card não trouxer, use a regra confirmada (altura do vão × largura do vão em m × 11 kg, ou × 13 para painel de 50 mm ou stucco) e diga que o peso foi estimado assim, ou pergunte à pessoa.
- As opções vêm da mais leve para a mais pesada. A **opção 1** é a de menor peso: confira se ela cumpre os critérios da regra aprendida de molas (diâmetro, arame, comprimento, voltas) e, se não cumprir, use a próxima que cumpra. Mostre também as alternativas, se houver.
- Lista vazia: siga o que o aviso sugere (mais molas, outro enrolador, `estoque=0`).
- Se a resposta trouxer `avisos`, mostre-os.
- **Reserva:** se o conector Nexus não estiver disponível ou der erro, use `calcular_mola` com os dados da porta, que abre o site da DOCO (10 a 20 segundos, erro 429 em chamadas seguidas e falha em High-Lift), e avise que o cálculo saiu por lá. O tambor é o início do código (`110090` = M-216-3350, `110100` = M-280-5500) e `ciclos` tem de ir preenchido (sem ele, vale 25000). Se a resposta trouxer `avisos`, não use o resultado sem conferir.

**Molas já especificadas: `calcular_mola`.** Quando o card ou a pessoa já informam diâmetro interno, fio e comprimento (ex.: troca de molas com as medidas da mola antiga), envie a `calcular_mola` o campo `molas: [{diametro_interno_mm, fio_mm, comprimento_mm, quantidade}]`. O peso é calculado pela fórmula do aço, que confere com a DOCO; não é preciso calcular a porta.

## Como mostrar

Mostre os dados usados no cálculo (com o enrolador) e depois as molas:

| Mola | DI (mm) | Fio (mm) | Comprimento (mm) | Voltas | Ciclos | Peso (kg) | Sem ICMS | Com ICMS |
|---|---|---|---|---|---|---|---|---|
| 1 | 152,4 | 9,0 | 1.117 | 11,99 | 35 mil | 31,43 | R$ 4.243,05 | … |
| 2 | 152,4 | 9,0 | 1.117 | 11,99 | 35 mil | 31,43 | R$ 4.243,05 | … |
| **Total** | | | | | | **62,86** | **R$ 8.486,10** | **…** |

Fonte: calculadora de molas do Nexus + R$ 135/kg.

## PDF de cálculo (anexar no RD e no Omie)

Sempre que houver cálculo de mola, o PDF do cálculo vai anexado ao **card do RD** e ao **pedido do Omie**.

- Cada opção do Nexus traz `pdf_url`. Use a da **opção escolhida**. O link não pede login e não vence. Nas molas informadas à mão não há PDF: avise.
- Se o cálculo saiu pela reserva (`calcular_mola`), o link é `pdf_calculo_url`; passe `referencia` (ex.: `CLIENTE - pedido 5712`) para sair escrito no PDF.
- No RD: `rd_anexar_arquivo` com `deal_id`, a URL e `nome_arquivo` = `Calculo da mola - Pedido 5712.pdf`.
- No Omie: `omie_anexar_arquivo` com `empresa: "fixdoor"`, `id` = `codigo_pedido` (o código interno longo, não o número 5712), a mesma URL e o mesmo `nome_arquivo`.
- Faça isso depois de criar o pedido (o `id` só existe então). Se o `omie_anexar_arquivo` falhar (ex.: faltam as chaves do Omie no conector), diga o erro e peça que a pessoa anexe o PDF no pedido, passando o link do arquivo que já está no card.

## No Omie

- Lance cada mola como item, usando o **produto de mola cadastrado no Omie** (escolhido pelo diâmetro, 95, 133, 152 ou dupla, e pelo lado), com o valor unitário **com ICMS**.
- **Observação do item** (`det[].observacao.obs_item`): tópicos com hífen, uma linha por tópico, com quebra de linha real (`\n`), nunca `|`, nesta ordem:
  ```
  - Diâmetro: 95 mm
  - Arame: #8 mm
  - Comprimento: 951 mm
  - Voltas: 10 1/4
  - Lado: direito (necessário cliente confirmar lado da mola existente no local)
  ```
  - **Voltas:** sempre o número inteiro mais 1/4, 1/2 ou 3/4, **nunca decimais**, arredondando para o quarto mais próximo. Fração .00 a .12 = inteiro; .13 a .37 = 1/4; .38 a .62 = 1/2; .63 a .87 = 3/4; .88 ou mais = próximo inteiro. Exemplos: 10,33 → `10 1/4`; 11,99 → `12`; 8,80 → `8 3/4`; 9,50 → `9 1/2`.
  - **Lado:** esquerda ou direita conforme o card. Se não houver, pergunte à pessoa (às vezes a foto mostra). Se ela disser que não sabe, use direita e mantenha a frase "necessário cliente confirmar lado da mola existente no local". Se o lado for conhecido, escreva só `- Lado: direito` (ou `esquerdo`).
- **Cenário fiscal:** molas são produção. Use o cenário **"Produção"** (`5616661330`).
- Se não souber qual produto do Omie usar para mola, pergunte e registre a resposta como aprendizado (categoria "itens").
- No valor do card do RD, a mola entra em "Peças e Partes - Porta Seccional" (ou na categoria da porta nova), pelo valor do item.
