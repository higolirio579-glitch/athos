# Auditoria 5/9: Dieta (precisão do registro, metas, plano, lista de compras, planejamento semanal)

- **Data:** 2026-12-03. **Branch:** `claude/05-dieta`, a partir da `main` local (2.5.15, com a auditoria 4). Não publiquei nada, não apliquei SQL, não usei a `ficha.jks`, não gerei APK, não chamei IA de verdade, não fiz push.
- **Legenda:** **VERIFICADO** (li o código, com arquivo), **MEDIDO** (rodei e vi o número), **ESTIMADO**, **DOCUMENTADO MAS NÃO VERIFICADO**, **AUSENTE** (não existe no app).
- **Não repito:** perda de dado no sync (1/9), desempenho do `render()` (3/9), IA e prompts do Coach (3/9), alarme de suplemento no Android (5/9 nativo, achados A9 e ids de notificação).
- **Arquivos mudados:** `projeto/app_base.html`, `projeto/tour_block.js` (novidades 2.5.16 e tutorial), os dois builds gerados (`web/index.html`, `android/assets/index.html`), `CLAUDE.md` (linha 5 e a descrição do anel). Testes novos: `auditoria/05-dieta-testes/dieta.js` (29 casos), que reaproveita o `base.js` da 4/9.

## Veredito

**A conta do dia está certa: soma, gramas, porção, arredondamento, repetir ontem, editar, apagar, água, suplementos, Mifflin-St Jeor e a tabela de 69 alimentos batem com a referência.** Os erros estavam nas bordas: meta perigosa sem piso, plano da IA somando duas vezes, Dieta presa em "Ontem", dado ruim do código de barras, valor negativo e um `splice(-1)`. Achei e corrigi **12 problemas** (13 casos do teste novo falhavam antes; o D12 é só de texto), cada um com teste que falha antes e passa depois. **Plano semanal e lista de compras não existem** (AUSENTES): ficam como propostas. Uma frase do CLAUDE.md estava errada (o anel **não** desconta o treino) e foi corrigida.

| # | Achado | Evidência | Prioridade | Estado |
|---|---|---|---|---|
| D1 | **Meta automática abaixo de 1.200 kcal.** Mulher de 50 kg, 155 cm, sedentária, "perder gordura": **890 kcal** (e 45 kg, 60 anos: **610 kcal**, carbo 11 g). O próprio Coach manda procurar profissional abaixo de 1.200 | MEDIDO (F1c) | **P1** | **Corrigido** (piso de 1.200 com aviso no Perfil) |
| D2 | **Idade 250, altura 17 cm, peso 8.000 kg ou idade 3 geravam meta** (1.030, 1.180, 125.500 e 2.950 kcal) | MEDIDO (F1d) | P2 | **Corrigido** (fora de 12–100 anos, 100–250 cm, 25–400 kg: sem meta, volta a pedir os dados) |
| D3 | **"Adicionar o plano inteiro" duas vezes dobrava o dia sem avisar** (4 itens em vez de 2). O botão "Adicionado" não persiste | MEDIDO (E7) | P2 | **Corrigido** (pergunta antes de somar quando a refeição já tem comida) |
| D4 | **App aberto de um dia para o outro: a aba Dieta ficava em "Ontem"** e o "+" gravava no dia errado (`S.ui.dietDate` só era definido ao abrir) | MEDIDO (E6) | P2 | **Corrigido** |
| D5 | **Código de barras com dado ruim:** kcal ilegível mostrava **"NaN kcal"**; 3.200 kcal por 100 g (impossível, gordura pura tem 900) era aceito | MEDIDO (E8d, E8e) | P2 | **Corrigido** (avisa e manda para o Manual) |
| D6 | **Código de barras salvo em "Meus alimentos" perdia a porção da embalagem** (voltava a 100 g) | MEDIDO (E8b) | P3 | **Corrigido** |
| D7 | **Valor negativo:** manual com kcal "-300" gravava -300 (somava negativo no dia); a IA também podia devolver negativo | MEDIDO (E10, F6) | P2 | **Corrigido** (manual, edição e IA: mínimo 0) |
| D8 | **Salvar a edição de um item que já foi apagado apagava o último item da refeição** (`findIndex` = -1 e `splice(-1,1)`) | MEDIDO (E15) | P2 | **Corrigido** |
| D9 | **Plano ajustado pelo `fitKcal` ficava incoerente:** item de 45 g com 69 kcal quando o valor por 100 g dava 65 (**até 6,3%**) | MEDIDO (F5) | P3 | **Corrigido** (kcal sai da grama arredondada; piores itens 0,2%, refeição a 4,3% do alvo) |
| D10 | **Busca só achava a frase na ordem exata:** "frango peito" não achava "Peito de frango grelhado" | MEDIDO (E9) | P3 | **Corrigido** (todas as palavras, qualquer ordem) |
| D11 | **"Creatina — 1 dose = 3 g" na lista de alimentos** era uma recomendação de dose (regra do dono: nada de dose) e não tem kcal | VERIFICADO + MEDIDO (F2b) | P2 | **Corrigido** (saiu; o cartão Suplementos cuida) |
| D12 | **CLAUDE.md dizia que o anel "desconta as calorias do treino". Não desconta**: mostra as gastas à parte (🔥). Somar contaria em dobro, porque a meta já usa o fator de atividade | MEDIDO (E5) | doc | **Corrigido o CLAUDE.md**; ver proposta D-C |
| D-A | **Plano semanal** | AUSENTE | P2 | Proposta |
| D-B | **Lista de compras** | AUSENTE | P2 | Proposta |

**Está certo e provado (não precisa mexer):** Mifflin-St Jeor, fatores de atividade e água (F1), macros fecham com as calorias da meta (F1b), 69 alimentos fecham com 4P+4C+9G exceto cerveja, por causa do álcool (F2), 150 g de arroz = 192 kcal e 40 registros pequenos sem desvio (F3), soma do dia com texto, vírgula, nulo, dia sem refeições e dia inexistente (F4), busca + gramas + chip de porção (E1, E2), repetir ontem copia com ids novos e o botão some (E3), editar gramas e mudar de refeição (E4), água nunca negativa (E12), dia no formato antigo não derruba a tela (E13), suplemento Tomei/desmarcar sem duplicar (E11), kJ viram kcal (E8c), nenhuma conta de data usa `toISOString().slice(0,10)`: 22:30 em Brasília continua dia 03 (E14).

**Resultado (MEDIDO), `dieta.js` (29 casos):**

| Build | Antes (2.5.15) | Depois (2.5.16 provisória) |
|---|---|---|
| Web | 16 passam, **13 quebram** | **29 de 29** |
| Android (com `window.Android` falso) | 16 passam, **13 quebram** | **29 de 29** |
| `smoke.js` da 4/9 (14 casos) | 7 passam, 7 conhecidos da 1/9, 0 novos | **igual** (7, 7, 0 novos) |

Saídas em `auditoria/05-dieta-testes/saidas/`. O "antes" roda sobre o build de `HEAD` (`git show HEAD:projeto/web/index.html`). A numeração de versão `2.5.16` é provisória: só vira real quando o Higo mandar publicar.

---

## 0. Como medi

- `dieta.js`: **F\*** extraem funções e a tabela `FOODS` do próprio build e rodam no Node; **E\*** rodam no Chrome com Supabase falso (harness `base.js` da 4/9). O código de barras usa um Open Food Facts falso (`page.route`); a câmera não é testada (só o campo "digite o código").
- Referência de Mifflin-St Jeor, atividade e Atwater (4P+4C+9G) feita à mão, de memória (**DOCUMENTADO MAS NÃO VERIFICADO** quanto à fonte). A conta do app é **VERIFICADA** contra ela. Os valores da tabela TACO dos 69 alimentos foram conferidos só pela coerência interna (kcal contra macros) e por amostra de memória (arroz 128, feijão 76, frango 159, pão francês 300), não contra a tabela original.

## 1. Registro

- **Fluxo** (`foodSheet`, `fromFood`, `scaleItem`, `addItems`, `app_base.html`): cada item guarda `per` (por 100 g) e as gramas; kcal e macros saem de `per × g / 100` arredondados a 0,1. Sem `per` (manual sem gramas) o valor é o total. VERIFICADO e MEDIDO (E1, E2, F3).
- **Arredondamento (MEDIDO, F3):** 40 bananas de 33 g somam 1.292,0 kcal (exato 1.293,6, 0,1%) e 16,0 g de proteína (exato 17,2): cada item erra no máximo 0,05 g de macro. Em um dia real (15 itens) são menos de 1 g. Aceitável.
- **Soma do dia (`dayTotals`):** tolera texto, vírgula decimal, nulo, `meals: null` e dia ausente (F4, E13). VERIFICADO e MEDIDO.
- **Repetir ontem** (`copyMeal`): copia com ids novos, preserva `per`, o botão só aparece onde ontem tem comida e some depois de copiar (E3). Só olha **ontem**, não "o último dia em que comi isso" (proposta D-E).
- **Editar e apagar** (`editFoodSheet`): com `per` edita gramas e recalcula; sem `per` edita os quatro números; mudar de refeição move o item (E4). Achado D8 corrigido. **Não corrigido (P3):** ao salvar sem mudar a refeição o item vai para o fim da lista (a ordem muda); e a tela guarda o objeto do dia aberto, então uma edição feita depois de a nuvem trocar o dia por outro (sync) escreve no objeto antigo e se perde. Raro, sem teste fácil (DOCUMENTADO MAS NÃO VERIFICADO em campo).
- **Número digitado com ponto de milhar (P3, MEDIDO por leitura, `num`):** `num("1.200")` vale 1,2 e `num("1.000")` vale 1. Quem digita "1.000 g" de arroz registra 1 g. A prévia mostra "1 kcal", então dá para notar. Não mexi em `num` (é usado em dados guardados: `0.125` virar 125 seria pior). Proposta D-D.
- **Entrada sem limite máximo:** 50.000 kcal em um item é aceito. Deixei assim (a prévia mostra o valor); mínimo 0 foi aplicado (D7).

## 2. Metas (`calcGoals`)

| Caso | Entrada | Esperado (à mão) | App |
|---|---|---|---|
| Homem 30 a, 178 cm, 80 kg, 1,55, manter | TMB 1.767,5, gasto 2.739,6 | 2.740 | **2.740** (TMB 1.768) |
| Mulher 25 a, 165 cm, 60 kg, 1,375, perder | TMB 1.345,3, gasto 1.849,7, −500 | 1.350 | **1.350** |
| Homem 22 a, 180 cm, 75 kg, 1,725, ganhar | TMB 1.770, gasto 3.053, +300 | 3.350 | **3.350** |
| Mulher 50 kg, 155 cm, 1,2, perder | 889 | (sem piso) **890** | **1.200** depois da correção |

- Proteína 2,0 g/kg (2,2 ao perder), gordura 0,9 g/kg e carbo pelo resto; água 35 ml/kg. Macros somam as calorias dentro de 10 kcal (F1b). VERIFICADO.
- **Não corrigido (P3, proposta):** proteína e gordura usam o **peso total**; para peso muito alto isso passa de 2 g/kg de massa magra (120 kg: 240 g de proteína). Quem decide a regra é o Higo.
- **Piso de 1.200 (D1):** aparece só um aviso curto no Perfil quando o piso é aplicado ("Para uma meta mais baixa, fale com um nutricionista ou médico"): não é conselho médico, só remete a um profissional, no mesmo tom do que o Coach já faz.

## 3. Alimentos e porções

- `FOODS` tem **69 alimentos** (70 antes da D11): nenhum duplicado, todos com porção, todos fecham com Atwater (cerveja diverge por causa do álcool). Porções típicas em português ("1 escumadeira cheia", "1 concha").
- **Cobertura (ESTIMADO):** 69 itens cobrem o arroz com feijão e o básico; falta muito (fígado, queijo minas, tapioca recheada…). O botão Manual e o código de barras cobrem o resto. Proposta D-F.
- **"Meus alimentos" sem gramas (P3):** salvar um manual sem quantidade grava os valores do total como se fossem "por 100 g" (`pg: 100`). A tela mostra "por 100 g". Quem registrou "marmita 600 kcal" e depois pede 200 g recebe 1.200. Proposta D-G (perguntar "esse valor é para quantos gramas?").

## 4. Código de barras (VERIFICADO + MEDIDO)

- Usa `BarcodeDetector` quando existe e cai para ZXing (`zxing/zxing.min.js`, presente nos dois builds). A CSP do build já permite `world.openfoodfacts.org` e a permissão de câmera está no manifesto. Não testei a câmera (só o campo digitado, E8).
- kJ sem kcal vira kcal (÷ 4,184, E8c). Porção da embalagem (`serving_quantity`) preenche a quantidade (E8a). Corrigido: dado ilegível ou impossível (D5) e porção salva (D6).
- A base Open Food Facts é colaborativa: o app só mostra "por 100 g" e deixa a pessoa conferir. A checagem nova pega só o impossível (kcal fora de 0–900 por 100 g, macros somando mais de 105 g). Valor plausível mas errado passa. **Não verifiquei** a taxa de acerto da base para produtos brasileiros.

## 5. IA do prato e plano (sem chamar IA)

- `aiToItems` agora ignora negativos e gramas ≤ 0 (D7). O resultado da IA nunca é gravado direto: passa pela tela de conferência (`itemsReview`) com gramas editáveis. VERIFICADO.
- **Plano** (`aiPlanSheet`, `fitKcal`, `viewPlanSheet`): 3 opções por refeição com alvo de kcal por refeição (fatias fixas 22/30/14/26/8 % etc.), ajuste de porção de 0,4× a 2,5×. Corrigidos D3 e D9. Refeição desconhecida da IA cai em "lanche". O plano é **de um dia só**; não tem dia da semana (D-A).
- Cada plano gasta 1 uso diário da IA (CLAUDE.md); não testei o limite (depende do servidor).

## 6. Anel de calorias e treino

`kcalCard`: `restam = meta − comido`. As calorias gastas no treino aparecem como "🔥 N kcal gastas treinando" e **não entram na conta** (E5: 2.240 com e sem treino de 300 kcal). A meta automática já multiplica a TMB por 1,2 a 1,9 (atividade), então somar o treino seria contar duas vezes. Quem usa meta manual (sem fator) pode querer somar: proposta D-C. O CLAUDE.md foi corrigido.

## 7. Água e suplementos

- **Água:** +/− 250 ml, +500, nunca negativa, salva (E12). Meta 35 ml/kg. VERIFICADO e MEDIDO.
- **Suplementos** (`supp_block.js`): "Tomei" põe o item na refeição do horário (`suppMealFor`), desmarcar tira, e creatina sem kcal não cria item (E11). **Sem dose recomendada:** os pré-cadastros não trazem dose; "dose típica" nos textos de whey, colágeno e hipercalórico é só sobre os macros do rótulo. A tela diz para falar com nutricionista ou médico. VERIFICADO.
- **Pendente:** "Tomei vale por suplemento e por dia, não por horário" (5/9 nativo, A9). Editar os macros de um suplemento não atualiza o item que ele já gravou no dia (P3).

## 8. Troca de dia e fuso

- Todas as datas vêm de `new Date()` local (`ymd`, `today`, `suppYmd`); nenhum `toISOString().slice(0,10)` (E14). 22:30 em Brasília é dia 03. VERIFICADO e MEDIDO.
- `addDays` usa meio-dia (sem problema de horário de verão).
- Corrigido D4: a aba Dieta anda para "Hoje" na virada (`S.ui.dietTop`). Quem estava vendo outro dia de propósito continua nele.
- **Não verificado:** viagem de fuso com o app aberto (a 5/9 nativo já avisou que os alarmes de suplemento não reagem a mudança de fuso).

## 9. O que mudou (arquivos)

| Arquivo | Mudança |
|---|---|
| `app_base.html` | `calcGoals` (faixas e piso), `foodSheet` (busca por palavras, manual sem negativo), `editFoodSheet` (sem negativo, item sumido), `aiToItems`, `fitKcal`, `offLookup` e `barcodeSheet` (dado impossível, porção salva), `vDieta` (virada do dia), `viewPlanSheet` (confirma antes de somar), `FOODS` (sem creatina) |
| `tour_block.js` | `NEWS_V` 2.5.16, `newsByVer('2.5.16')`, `tourSteps()` (busca) |
| `web/index.html`, `android/assets/index.html` | gerados |
| `CLAUDE.md` | linha 5 da tabela, anel de calorias, versão |
| `auditoria/05-dieta-testes/` | `dieta.js` e `saidas/` |

**Ordem de mescla:** `claude/05-dieta` mexe em `app_base.html` e `tour_block.js` como a `claude/03-coach` (ainda não mesclada). Mesclar a 03 primeiro e depois esta; os conflitos esperados são só em `newsByVer`/`NEWS_ORDER` (cada branch acrescenta uma versão) e nos builds, que se regeram com `python build_html.py` e `python build_web.py`.

**Visual:** nada de componente novo. O aviso do piso é um parágrafo `small muted`; a confirmação do plano reusa `confirmSheet` (preto e dourado, botão vermelho de confirmar como nas outras). As imagens para o Higo conferir estão em `auditoria/05-dieta-testes/` (plano pedindo confirmação, aviso do piso no Perfil e novidades 2.5.16).

## 10. Propostas

**D-A: Plano semanal, P2.** Problema: o plano da IA é de um dia. Como funcionaria: o mesmo gerador com 7 dias (reaproveitando opções e `fitKcal`), mostrados por dia da semana, com "Adicionar o dia de hoje" e repetição de refeições para variar menos. Benefício: preparar a semana de uma vez. Complexidade: média (prompt maior, 7× o texto, risco de estourar o limite de resposta; melhor gerar dia a dia, 1 uso por dia gerado, ou 1 uso para 3 dias). Arquivos: `app_base.html` (`aiPlanSheet`, `viewPlanSheet`, `planToHtml`), `tour_block.js`. Dependências: decidir custo de IA (a 3/9 mede o custo por chamada). Riscos: custo, plano repetitivo. SQL: nenhum (o plano fica em `profile.plan`; o `user_data` já sincroniza). Android nativo: nada. Site/PWA: igual. Como testar: E7 com plano de 7 dias e conferir "adicionar hoje" só do dia certo. Estado: proposta, **decisão do Higo** (custo de IA).

**D-B: Lista de compras, P2.** Problema: não existe. Como funcionaria: botão "Lista de compras" no plano (e na semana) que soma os alimentos por nome e gramas e mostra por categoria (carnes, grãos, frutas…), com caixinhas de marcar e compartilhar pelo WhatsApp. Sem IA: soma `grams` por `name`; categoria por palavras-chave simples. Benefício: transforma o plano em ação. Complexidade: baixa a média. Arquivos: `app_base.html`, `tour_block.js` (novidades). Dependências: D-A deixa melhor (lista da semana), mas funciona com o plano de um dia. Riscos: nomes que a IA escreve diferente ("Arroz" e "Arroz branco cozido") não somam; alimento por unidade sem gramas. SQL: nenhum. Android nativo: compartilhar usa a ponte que o app já tem para o card de stories (a verificar). Site/PWA: `navigator.share`. Como testar: plano com 2 refeições com o mesmo alimento, conferir a soma. Estado: proposta.

**D-C: Opção "somar o treino à meta", P3.** Problema: quem usa meta manual não vê o treino na conta. Como funcionaria: chave no Perfil, desligada, "Somar as calorias do treino à meta do dia", só quando a meta é manual. Complexidade: baixa. Arquivos: `kcalCard`, `vDieta`, Perfil. Riscos: confusão e dupla contagem se ligar com meta automática (por isso só no manual). Decisão do Higo.

**D-D: Ponto de milhar na digitação, P3.** Problema: `1.000` vira 1 (seção 1). Como funcionaria: função `numBR` só para campos de digitação de alimento (`/^\d{1,3}(\.\d{3})+(,\d+)?$/`: tira os pontos). Complexidade: baixa. Arquivos: `foodSheet`, `editFoodSheet`, `barcodeSheet`. Risco: quem digita `1.250` de propósito como 1,25. Testar: "1.000" vale 1000. Estado: proposta.

**D-E: Repetir o último dia em que comi isso, P3.** "Repetir de ontem" falha quando ontem foi vazio. Como funcionaria: o botão aponta para o dia mais recente com essa refeição preenchida (até 14 dias), mostrando a data. Complexidade: baixa. Arquivo: `vDieta`, `copyMeal`.

**D-F: Mais alimentos, P3.** Ampliar de 69 para cerca de 200 com a TACO (ou campo de busca no Open Food Facts por nome). Complexidade: baixa (dados) mas exige conferir cada valor na fonte, que não fiz.

**D-G: "Meus alimentos" manual com gramas, P3.** Pedir "esse valor é para quantas gramas?" ao salvar sem gramas (seção 3). Complexidade: baixa.

**D-H: Proteína pela massa magra ou limite, P3.** Teto de 2,2 g/kg e de proteína absoluta para peso alto. Decisão do Higo (é critério de nutrição, sem conselho médico).

## 11. Pendências que dependem do Higo

1. Responder D-A a D-D (principalmente D-A: custo de IA).
2. **Testar no celular** o código de barras com a câmera e produtos de verdade (só o aparelho mostra) e a virada do dia.
3. Conferir as imagens e, se aprovar, mandar publicar a 2.5.16 (ainda **provisória**: precisa subir `versionCode`/`versionName`/User-Agent e gerar o APK assinado, que eu não fiz).
4. Mesclar na ordem da seção 9.

## 12. O que não verifiquei

- A câmera e o detector de código de barras (só o campo digitado); a taxa de acerto do Open Food Facts no Brasil.
- Os 69 valores da TACO contra a tabela original; as fórmulas foram conferidas contra valores de memória.
- IA de verdade (prato, plano): só o tratamento da resposta.
- Estatísticas de uso (quantos usam o plano, o código de barras): não há métrica no app.
- Meta com peso muito baixo/alto e menores de 18 anos: a meta funciona (12 a 100 anos), mas não há regra específica para adolescente nem idoso; fica para um profissional.

## Apêndice: como reproduzir

```powershell
mkdir $env:TEMP\pw; cd $env:TEMP\pw; npm i playwright-core@1.49
$env:NODE_PATH="$env:TEMP\pw\node_modules"; $env:NEWSV="2.5.16"
cd auditoria\05-dieta-testes
node dieta.js ..\..\projeto\web                       # 29 casos
node dieta.js ..\..\projeto\android\assets android    # 29 casos
```

O "antes": `git show HEAD:projeto/web/index.html` numa pasta temporária, com `NEWSV=2.5.15`.
