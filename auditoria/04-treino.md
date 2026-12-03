# Auditoria 4/9: Treino (evolução física, recuperação e descanso, calendário inteligente)

- **Data:** 2026-12-03. **Branch:** `claude/04-treino`, a partir da `main` (`1fa67fb`). **Não** mesclei a `claude/03-coach` (o Higo não disse que aprovou). Veja "Ordem de mescla" no fim.
- **Não repito:** C9 da 1/9 (dado fora do formato), desempenho do `render()` da 3/9 (cache de `sessList`, D8), nada de Android nativo da 5/9 além do que o descanso exige.
- **Legenda:** **VERIFICADO** (li o código, com arquivo e linha), **MEDIDO** (rodei e vi o número), **ESTIMADO**, **DOCUMENTADO MAS NÃO VERIFICADO**, **AUSENTE** (não existe no app).
- **O que não fiz:** não publiquei nada, não apliquei SQL, não usei a `ficha.jks`, não gerei APK, não chamei IA de verdade. Mudei só `app_base.html`, `tour_block.js` e os dois arquivos gerados (`web/index.html` e `android/assets/index.html`, por `python build_html.py` e `python build_web.py`).

## Veredito

**O núcleo do treino é sólido: a conta de carga, de 1RM, de cardio e o alarme de descanso estão certos. Os erros estavam nas bordas: treino esquecido aberto, exercício de peso do corpo, pausa longa e descanso que some.** Achei e corrigi 7 problemas, cada um com teste que falha antes e passa depois. A bateria da 4/9 não mudou (7 passam, 7 conhecidos da 1/9, 0 novos). Sobraram 9 propostas que mudam produto, e 2 delas precisam de resposta do Higo.

| # | Achado | Evidência | Prioridade | Estado |
|---|---|---|---|---|
| T1 | **Treino esquecido aberto vira milhares de kcal e horas.** Começou 20 h atrás, fez a série, só finaliza hoje: duração 20,0 h e **4.000 kcal** (a conta de 20 h sem teto dá 5.600). O XP não muda, mas o anel de calorias do Hoje e o relatório mentem | MEDIDO (E1, F9b) | **P1** | **Corrigido** |
| T2 | **Peso do corpo (flexão, barra fixa, hiperextensão, mergulho, abdominal supra e infra e elevação de pernas: 7 exercícios da biblioteca com tipo `bw`) tem relatório errado.** A "melhor série" era a **primeira** (kg = 0 empata), a comparação dava sempre **"= igual"** e o texto era "0 kg × 8". O gráfico de Força abria em "Carga máx." (linha reta no zero) | MEDIDO (E2, F8) | P2 | **Corrigido** |
| T3 | **O gráfico "1RM estimado" usava outra conta que o relatório** (sem o teto de 12 reps). 40 kg × 20 reps: gráfico 66,7 kg, relatório 56 kg | MEDIDO (F7) | P2 | **Corrigido** |
| T4 | **A sugestão de carga mandava subir depois de pausa longa.** Última vez há 100 dias, 3 × 12 com 60 kg: "hora de subir a carga" (62,5 kg). E com RIR 0 (falha) no topo dizia "tente 1 rep a mais" pedindo as mesmas 12 | MEDIDO (F4b, F4c) | P2 | **Corrigido** |
| T5 | **Dois treinos no mesmo dia empatam e a sugestão do "próximo treino" erra.** O empate usava só a data e caía na ordem do vetor. Feito A de manhã e B à noite, com B antes no vetor: sugeria B de novo | MEDIDO (F5b) | P3 | **Corrigido** |
| T6 | **O descanso some se o app for fechado no meio** (a notificação nativa toca, mas ao voltar a barra não existe). Era o P3-11 da 1/9 | MEDIDO (E6) | P3 | **Corrigido** |
| T7 | **Cardio na máquina aceitava 90 km/h e 3.000 min** (kcal e km absurdos nos registros) | MEDIDO (F3) | P3 | **Corrigido** |
| T8 (era P-A) | **"Primeiro registro" contava como recorde e dava XP** (até +50 por treino: bastava trocar o nome do exercício) | MEDIDO (E8) | P2 | **Corrigido** em 2026-12-03 (recomendação aceita: não conta). Aviso `2.5.15`; **ainda não publicado** |
| P-B | **Não existe volume semanal por grupo nem aviso de deload**, embora a biblioteca do Coach recomende 10 a 20 séries por grupo e deload a cada 6 a 10 semanas | AUSENTE | P2 | Proposta |
| P-C | **Descanso é um número só para tudo** (90 s), a biblioteca recomenda 2 a 3 min nos compostos e 60 a 90 s nos isoladores | VERIFICADO | P2 | Proposta |
| P-D | **Não há calendário: dias da semana, treino perdido, lembrete** | AUSENTE | P2 | Proposta |

**Está certo e provado (não precisa mexer):** dupla progressão e e1RM (F1, F4a), ACSM da esteira e da bike e tabela de MET contra o Compêndio (F2, F2b), alarme nativo do descanso (R1 a R4), treino que passa da meia-noite (E5), treino interrompido de ontem (E4), "próximo treino" gira A, B, C (F5a, E3), sequência (F6), sugestão com 52 semanas de supino (E7).

**Resultado (MEDIDO):**

| Bateria | Antes | Depois |
|---|---|---|
| `treino.js` web (22 casos) | 12 passam, **10 quebram** | **22 de 22** |
| `treino.js` Android (25 casos, com alarme) | 16 passam, **9 quebram** | **25 de 25** |
| `smoke.js` da 4/9 (14 casos), web | 7 passam, 7 conhecidos, 0 novos | **igual** |
| `smoke.js` da 4/9, Android | 7, 7, 0 | **igual** |

(Saídas guardadas em `auditoria/04-treino-testes/saidas/`. O "antes" roda sobre o build de `1fa67fb`, copiado para uma pasta temporária.)

---

## 0. Como medi

- `auditoria/04-treino-testes/treino.js`: **F\*** extraem a função do próprio build gerado (`extract`) e rodam no Node com dados de teste, sem navegador; **E\*** e **R\*** rodam no Chrome com Supabase falso e `window.Android` falso (o harness `base.js` da 3/9, com `NEWSV`).
- O `treino.js` não depende do repositório: `NODE_PATH=<pasta com playwright-core@1.49> node treino.js <web/ ou android/assets> [android]`.
- As conferências de fórmula usam o Compêndio de Atividades Físicas (2011) e as equações do ACSM. Os valores de referência foram lidos **de memória, sem reconferir online** nesta sessão: ficam como **DOCUMENTADO MAS NÃO VERIFICADO** quanto à fonte; a conta do app é VERIFICADA contra eles.

---

## 1. Evolução

### 1.1 Sugestão de carga e dupla progressão (`loadSug`, `app_base.html:1357`)

**VERIFICADO e MEDIDO (F4a, E7):**
- Só vale para exercício de tipo `w` com histórico (`x.type!=='w'||!prev`). Pega as séries com carga e reps, acha a maior carga e a menor repetição **nessa carga**.
- Faixa vem da meta da ficha ("8-12", "3 a 5" ou número único; padrão 8 a 12).
- Regras: todas no topo da faixa **e** sem RIR 0 → sobe (+1 kg abaixo de 20 kg, +2,5 kg acima; arredonda para 0,5) e volta para o piso da faixa; abaixo do piso → mantém e busca o piso; no meio → mesma carga, +1 rep.
- Resultado medido: 3 × 12 com 60 kg → **62,5 kg × 8**; 6, 6, 5 → 60 kg × 8; 10, 10 → 60 kg × 11. Com 52 semanas de supino subindo (`E7`), "Usar" preenche as séries corretas (102,5 kg × 9).
- **Bom:** o botão "Usar" só preenche campos vazios e nunca mexe em série já feita (`useSug`, `:1690`).

**Achado T4 (corrigido):** `lastFor` (`:709`) devolve a última sessão **sem olhar a data**. Com 100 dias parado, a regra ainda dizia "hora de subir a carga". Corrigi em `loadSug`: se faz **8 semanas ou mais** (`prev.date`), não sobe, e o texto diz "Faz 14 semanas desde a última vez: volte com a mesma carga, sem subir". Também troquei o texto do caso RIR 0 no topo ("Chegou ao topo na falha (RIR 0): repita a carga deixando 1 ou 2 reps de reserva").
**Pergunta de ajuste (não bloqueia):** 8 semanas é uma escolha minha (ESTIMADO, sem fonte). É fácil mudar (`gap>=56`).

**Limites (VERIFICADO, viram propostas):**
- **Sem sugestão** para exercício por tempo (`t`) e para peso do corpo (`bw`): `loadSug` devolve `null` (`:1357`). Ver P-E.
- **Troca de nome:** `lastFor` (`:709`), `bestKg` (`:710`) e o seletor da aba Força comparam `e.name===name` **exato**. Se a pessoa renomear "Supino reto (barra)" para "Supino reto com barra" (ou se a biblioteca mudar o nome numa versão), **a sugestão, o "última vez", o gráfico e o recorde recomeçam do zero**. Hoje a lista `EX` (`:527`) é fixa, então só acontece com exercício personalizado e ficha editada. Ver P-F.

### 1.2 e1RM e recordes (`e1rm`, `bestSet`, `bestKg`, `finishSession`)

- **VERIFICADO e MEDIDO (F1):** `e1rm = kg × (1 + min(reps,12)/30)` (Epley com teto de 12 reps). 100 kg × 5 → 116,7; × 12 ou mais → 140. Zero se faltar carga ou reps.
- **T3 (corrigido):** o gráfico "1RM estimado" (`exSeries`, `:930`) calculava `kg×(1+reps/30)` **sem o teto**. Agora usa `e1rm` (mesmo número do relatório).
- **Recorde de carga** (`finishSession`, `:1406`): é só a **maior carga** com pelo menos 1 rep, contra o melhor de todas as outras sessões (`bestKg`). **Não** conta recorde de repetições nem de volume. Para peso do corpo só conta se houver carga extra.
- **P-A (pergunta):** `bestKg` devolve 0 se nunca fez o exercício, e `m>b` com `b=0` é verdadeiro. Logo **a primeira vez que alguém faz qualquer exercício é "recorde"** (o relatório até escreve "primeiro registro", `:1516`). Como `sessPoints` (`compete_block.js:54`) dá `+10 XP` por recorde (até +50 por treino), **trocar o nome dos exercícios dá XP**. O servidor só confere o teto de 500 pontos por linha (`compete.sql:13`).

### 1.3 Exercício por tempo, peso do corpo e troca de nome

| Caso | Hoje | Estado |
|---|---|---|
| **Por tempo** (`t`) | O campo "kg" guarda **minutos** (`exTimerFinish`, `:1442`, grava `secs/60`). Melhor série = mais minutos (`bestSet`). Relatório compara em "min". Sem recorde de carga (`type==='t'` é pulado). Sem sugestão. | VERIFICADO. Coerente. |
| **Peso do corpo** (`bw`) | Tinha 4 erros (T2): melhor série = a primeira; "= igual" sempre; "0 kg × 8"; gráfico abria em carga. | **Corrigido**: melhor série = mais carga extra e depois mais reps; texto "12 reps" (ou "+5 kg · 12 reps"); comparação "▲ +4 reps"; gráfico abre em "Reps máx."; "3 séries · 29 reps" no lugar de "0 kg". |
| **Troca de nome** | Perde o histórico (1.1). | AUSENTE (P-F). |

Prova de T2 (imagens enviadas ao Higo): antes "Barra fixa · 0 kg × 8 · = igual"; depois "12 reps · ▲ +4 reps" (8, 10, 12 contra 8, 8, 8).

---

## 2. Recuperação e descanso

### 2.1 Descanso automático e alarme com o app fechado

**MEDIDO (R1 a R4, build Android com `window.Android` falso que grava as chamadas):**
- **R1:** tocar ✓ agenda `restAlarm(fim, true)` com o fim em 90 s (medi 90,09 s).
- **R2:** "+15" reagenda para +15 s exatos.
- **R3:** "Pular" chama `restCancel`.
- **R4:** finalizar o treino com descanso rodando chama `restCancel`.
- O ✓ **não** inicia descanso em exercício por tempo (`sDone`, `:1680`); quem inicia é o fim do cronômetro (`exTimerFinish`).

**VERIFICADO no código (Java):** `MainActivity.restAlarm` (`:601`) usa alarme exato; se o Android 12 ou mais não permitir alarme exato, cai para `setAndAllowWhileIdle` (pode atrasar alguns minutos, pela regra do sistema). `RestReceiver` só mostra a notificação se o app **não** estiver visível (`MainActivity.visible`). O agendamento é feito por um `setInterval` de 500 ms em `notif_block.js:40-42`, que também cancela quando `REST` some. **Não achei erro.**
**NÃO DÁ NO EMULADOR / só no celular:** o horário real do toque com tela bloqueada e o modo economia de bateria. A 5b mediu alarme exato no emulador; não repito.

**T6 (corrigido):** `REST` era variável só de memória (`:1387`). Fechar o app no meio e voltar: barra de descanso sumia, mesmo com o alarme ainda para tocar. Agora o descanso fica em `S.active.rest` (`setRest`, `:1392`) e `openActive` o restaura se o fim ainda não passou. É local, igual ao treino em andamento (não vai para a nuvem).

### 2.2 Volume semanal por grupo e deload

- **AUSENTE:** o app só mostra "Músculos trabalhados" **de um treino** (`reportHtml`, `:1518`), em número de séries. Não existe a soma da semana por grupo, nem o aviso de deload.
- **Biblioteca do Coach (`coach_kb.sql:60-69`):** "10 a 20 séries efetivas por grupo por semana (iniciantes 6 a 10)" e "deload a cada 6 a 10 semanas, com 50 a 70% das séries ou da carga". O app **não** compara o que a pessoa faz com isso.
- **ESTIMADO (ilustrativo, dados da 3/9 de 1 ano):** 4 treinos por semana, 4 séries de cada um de 6 grupos → 16 séries por grupo, exceto Pernas, que tem 2 exercícios e dá **32** (acima do teto de 20). Um cartão "Séries da semana por grupo" mostraria isso com a faixa de 10 a 20. Ver P-B.

### 2.3 Descanso entre séries

**VERIFICADO:** um valor só, `S.profile.rest` (padrão 90 s, `:582`; `restDef`, `:1675`). Vale igual para agachamento e rosca. A biblioteca (`coach_kb.sql:62`) diz **2 a 3 min nos compostos** e 60 a 90 s nos isoladores. Ver P-C.

---

## 3. Calendário inteligente

- **`nextTemplate` (`:847`) VERIFICADO e MEDIDO (F5a, E3):** devolve a ficha **feita há mais tempo** (nunca feita vem primeiro). Gira A, B, C e volta para A, também pulando dias, porque olha o que foi feito e não o dia da semana. A tela Hoje mostrou "Pernas completo" depois de peito e costas.
- **T5 (corrigido):** comparava só `s.date` (texto do dia). Dois treinos no mesmo dia empatavam e valia a ordem do vetor. Agora compara `s.ts` (hora). Também fica mais barato (um `-` no lugar de dois testes por comparação; a 3/9 propõe um cache por render, D8: **mesmo trecho, ver ordem de mescla**).
- **Semana e sequência (`weekOf`, `streak`, `bestStreak`):** semana de segunda a domingo (`:708`). Sequência conta **qualquer** dia ativo (treino **ou** refeição, `isActive`, `:711`), e "ontem" mantém a sequência se hoje ainda não teve registro. **MEDIDO (F6):** ontem conta, hoje soma, buraco zera.
- **Fuso e meia-noite:** todas as datas usam a data **local** (`ymd(new Date())`, `:510`); não achei `toISOString().slice(0,10)` em dado de treino. **MEDIDO (E5):** treino iniciado 23:30 e finalizado 00:20 fica no dia em que **começou**. Única exceção, de outro assunto: o cartão de compartilhar post de outra pessoa usa `created_at.slice(0,10)` em UTC (`:1457-1458`), então após as 21 h em Brasília a data do cartão adianta um dia (7/9, Social).
- **Check-in e cardio na máquina:** a data é `today()` mas `ts = agora − duração`; um check-in de 90 min às 00:30 tem `ts` de ontem e `date` de hoje. Não muda nada visível (VERIFICADO, sem teste).
- **AUSENTE:** dias da semana planejados, "treino perdido", lembrete de treino. Ver P-D.

---

## 4. Treino interrompido (liga com a 1/9)

- **VERIFICADO:** `S.active` vive em `ficha.active`, só local (`:590-596`). Cada ✓ grava na hora; digitação grava após 400 ms.
- **MEDIDO (E4):** abrir o app no outro dia com um treino aberto há 26 h: a barra "Treino em andamento" aparece; "Finalizar" grava com a **data em que começou**, limpa `ficha.active` e mantém só as séries marcadas.
- **T1 (corrigido):** `finishSession` usava `end: Date.now()`. Treino esquecido contava as horas todas. Agora cada ✓ guarda `S.active.last`; o fim vira `min(agora, última série + 10 min, início + 5 h)` (`:1402`). `sessKcal` ganhou teto de 3 h na conta (`:693`), que protege também treino antigo sem `kcal` guardado. Resultado: E1 passa de 20,0 h e 4.000 kcal para **1,2 h e 233 kcal**.
- **Limite honesto:** treino que já está gravado com horas demais (antes desta correção) **não é reescrito**; o relatório lê `s.kcal` guardado (`:1495`). Proposta P-G.
- **1/9 P2-7** (gravar o treino finalizado antes de limpar o ativo): continua pendente, não é desta sessão.

---

## 5. Relatório do treino

- **kcal (`sessKcal`, `:693`) VERIFICADO e MEDIDO (F9a):** MET sobe com densidade de séries (≥0,2/min: +1; ≥0,33: +0,5) e RIR médio ≤ 2 (+1), teto 6; calcula **líquido** `(MET−1)×kg×horas` e soma cardio e exercícios por tempo à parte. **Musculação 60 min, 80 kg, 20 séries = 400 kcal; 45 min = 300**. Referência: Compêndio, musculação geral 3,5 a 6 MET, líquido de 200 a 400 kcal por hora com 80 kg. **Dentro do esperado** (ESTIMADO, é uma estimativa por natureza).
- **Comparação com o último treino igual (`reportHtml`, `:1494`):** acha o anterior pelo `templateId` (ou, sem ficha, pelo nome); compara volume, séries, duração e calorias; por exercício compara a **força** (e1RM). **VERIFICADO.** Limite: ligado ao **nome exato** do exercício (`o.name===e.name`).
- **Recordes e XP:** ver 1.2 e P-A. `+XP` aparece só no relatório logo ao finalizar (`fresh`); treino antigo (toque no treino → Ver relatório) mostra sem XP.
- **Treino antigo:** abre com os mesmos números guardados; sem erro com sessão sem `kcal` (cai na conta) nem sem `exercises` (VERIFICADO, `s.exercises||[]`).
- **Bug de texto que sobrou:** "Volume 0 kg" quando o treino só tem peso do corpo. Não é erro de conta (volume é em kg), fica como está.

---

## 6. Cardio na máquina (`cardioCalc`, `:1550`)

**MEDIDO (F2, F2b, 80 kg, 30 min):**

| Entrada | App | Referência | Diferença |
|---|---|---|---|
| Esteira 5 km/h, 0% | 3,4 MET | Compêndio: 4,8 km/h = 3,5 | −3% |
| Esteira 9,7 km/h | 10,2 MET | Compêndio: 9,8 | +4% |
| Esteira 10 km/h | 10,5 MET, **381 kcal** | ACSM (à mão) 10,5 | 0% |
| Esteira 11,3 km/h | 11,8 MET | Compêndio: 11,0 | +7% |
| Esteira 5 km/h, 10% | 7,7 MET | ACSM (à mão) 7,7 | 0% |
| Ritmo 6:30 | 9,2 km/h | 60/6,5 | 0% |
| Bike 100 W, 80 kg | 5,9 MET | ACSM; Compêndio 6,8 (para o peso médio) | −13% (vale o ACSM, que usa o peso) |
| Tabela bike, remo, corda, escada, elíptico | 3,5/6,8/8,8/11; 4,8/7/8,5/12; 11,8; 9; 5 | Compêndio | até 10% |

**VERIFICADO:** a conta usa as equações do ACSM (caminhada: `0,1·v + 1,8·v·incl`; corrida: `0,2·v + 0,9·v·incl`; bike: `1,8·W·6,12/kg + 7`), calorias líquidas `(MET−1)·kg·h`, MET entre 2 e 16, inclinação até 25%, e o texto avisa que é estimativa pelo peso.

- **T7 (corrigido):** velocidade acima de 30 km/h e tempo acima de 600 min agora são recusados (a tela já mostra "Preencha o tempo e a velocidade ou o ritmo"). Antes, "90" km/h dava 600 kcal e "3000" min dava 34.286 kcal.
- **Limite do modelo (P-H, proposta):** a conta troca de "andar" para "correr" **em 8 km/h**, e as duas equações não se encontram: 7,9 km/h dá **4,8 MET** e 8,0 km/h dá **8,6 MET** (+80%). Quem corre a 7 km/h na esteira (comum para iniciante) recebe a conta de caminhada: cerca de 40% a menos do que o Compêndio para corrida leve (7 MET, DOCUMENTADO MAS NÃO VERIFICADO).

---

## 7. O que mudou na branch (arquivos)

| Arquivo | Mudança |
|---|---|
| `projeto/app_base.html` | T1 a T7 (46 linhas) |
| `projeto/tour_block.js` | `NEWS_V='2.5.14'`, entrada `2.5.14` ("Treino mais certinho") em `newsByVer`, `NEWS_ORDER`, e um aviso a mais na sugestão de carga em `tourSteps()` |
| `projeto/web/index.html`, `projeto/android/assets/index.html` | gerados |
| `auditoria/04-treino.md` | este relatório |
| `auditoria/04-treino-testes/` | `treino.js` (novo), `smoke.js` e `base.js` (da 3/9, com `NEWSV`), `shots.js`, imagens e `saidas/` |

Não mexi no número de versão do app (`AndroidManifest.xml`, `versionCode`): isso é na hora de publicar. **O `2.5.14` do aviso é um nome provisório**, escolhido porque a `claude/03-coach` usa `2.5.13`. Se a 3/9 for mesclada depois, troque para o número real.

**Ordem de mescla.** A `claude/03-coach` também mexe em `tour_block.js` (mesmas linhas de `NEWS_V` e `NEWS_ORDER`) e em `app_base.html` (7 linhas, outras funções). Mesclar **primeiro a 03-coach, depois esta**, e resolver `tour_block.js` à mão (juntar as duas entradas). Depois rodar `python build_html.py && python build_web.py` de novo. O `nextTemplate` é o mesmo trecho que a 3/9 (D8) propõe trocar por cache: se D8 entrar, manter `s.ts` no lugar de `s.date`.

---

## 8. Propostas

### P-A: "Primeiro registro" não é recorde (e não dá XP), **P2, precisa da decisão do Higo**
- **Problema que resolve:** a primeira vez de qualquer exercício conta como recorde; trocar nomes dá até +50 XP por treino e enche o relatório e o cartão de stories de 🏆.
- **Como funcionaria:** em `finishSession`, só entra em `prs` se `b>0` (já existia uma carga antes). O relatório continua mostrando a carga como "primeiro registro", sem o troféu.
- **Benefício:** XP e medalhas mais honestos; o 🏆 volta a significar "bati meu limite".
- **Complexidade:** 1 linha em `app_base.html:1406` (`m>b` → `b>0&&m>b`).
- **Arquivos:** `app_base.html`; os textos de `tour_block.js` se mudar a promessa.
- **Dependências:** nenhuma. Liga com a sessão 7 (XP e medalhas).
- **Riscos:** quem tem medalha de "recordes" pode ganhar mais devagar. Não muda o que já foi para a nuvem.
- **Exige SQL?** Não. **Android nativo?** Não. **Site/PWA?** Sim (mesmo código).
- **Como testar:** treino com exercício novo: `prs` vazio e XP 50; segundo treino com mais carga: `prs` de 1 e XP 60.
- **Prioridade:** P2. **Estado:** **feito.** `app_base.html` (`finishSession`): `b>0&&m>b`. Teste E8 (falhava com `["Supino","Rosca nova"]`, passa com só o Supino). Novidade `2.5.15` em `tour_block.js`. Web 23/23, Android 26/26, bateria da 4/9 igual.

### P-B: Cartão "Séries da semana por grupo" e aviso de deload, **P2**
- **Problema que resolve:** a pessoa não vê se treina pouco ou muito cada músculo, nem sabe quando fazer a semana leve.
- **Como funcionaria:** em Evolução → Resumo, barras de séries feitas na semana por grupo (`e.group`), com a faixa de 10 a 20 da biblioteca (6 a 10 para quem começou há menos de 3 meses). Aviso de deload quando passaram 6 semanas seguidas de volume igual ou crescente e a carga estagnou.
- **Benefício:** transforma o texto do Coach em número da pessoa; ajuda a evitar excesso (Pernas com 32 séries) e falta.
- **Complexidade:** média (um cartão, soma por semana, uma regra de deload).
- **Arquivos:** `app_base.html` (`vEvolucao`), `tour_block.js`. **Usar a skill `frontend-design`** e mostrar imagens antes de qualquer APK.
- **Dependências:** `dataviz` para as barras. Cuidado com a regra de saúde: só informar faixas da biblioteca, **sem conselho médico**.
- **Riscos:** parecer prescrição. Texto deve dizer "referência geral", não "você deve".
- **Exige SQL?** Não. **Android nativo?** Não. **Site/PWA?** Sim.
- **Como testar:** sessões sintéticas de 1 ano (a de `E7`); o cartão deve mostrar 32 em Pernas.
- **Prioridade:** P2. **Estado:** proposta.

### P-C: Descanso por tipo de exercício, **P2**
- **Problema que resolve:** 90 s para tudo contradiz a biblioteca (compostos 2 a 3 min, isoladores 60 a 90 s).
- **Como funcionaria:** uma lista curta de compostos (agachamento, terra, supino, remada, desenvolvimento, leg press...) a partir de `EX`, descanso de 150 s para eles e 75 s para o resto, **só quando a pessoa não tiver mexido no descanso** (`S.profile.rest` ainda no padrão). Ajuste manual vence.
- **Benefício:** descanso mais certo sem a pessoa configurar.
- **Complexidade:** baixa (uma função `restFor(exName)` em `sDone`).
- **Arquivos:** `app_base.html` (`sDone`, `startRest`), `tour_block.js`.
- **Dependências:** nenhuma. **Riscos:** quem gosta de 90 s para tudo estranha; precisa de interruptor.
- **Exige SQL?** Não. **Android nativo?** Não (o alarme já recebe o fim em ms). **Site/PWA?** Sim.
- **Como testar:** ✓ no agachamento agenda 150 s, na rosca 75 s (modelo do teste R1).
- **Prioridade:** P2. **Estado:** proposta.

### P-D: Calendário do treino (dias da semana, treino perdido, lembrete), **P2**
- **Problema que resolve:** o "próximo treino" gira por ordem, mas a pessoa não diz "treino seg, qua, sex" e o app não avisa quando falta.
- **Como funcionaria:** no perfil, escolher os dias da semana; a tela Hoje mostra "hoje é dia de Treino B" e, passado o dia sem treino, "treino de ontem perdido: fazer hoje?". Lembrete opcional por notificação nativa já existente (`Notif`).
- **Benefício:** constância, que é o que mais decide o resultado.
- **Complexidade:** média (novo campo no `profile`, regra de "perdido", notificação).
- **Arquivos:** `app_base.html` (`vHoje`, `nextTemplate`), `notif_block.js`, `tour_block.js`. **Skill `frontend-design`.**
- **Dependências:** a 1/9 (o `profile` ainda sobrescreve fichas; **o campo novo deve entrar depois do P0-1 da 1/9**). 
- **Riscos:** notificação demais. **Exige SQL?** Não (o `profile` já é `jsonb`). **Android nativo?** Só para o lembrete. **Site/PWA?** Sim, sem lembrete no iPhone.
- **Como testar:** relógio falso do Playwright (`page.clock`, como no E5).
- **Prioridade:** P2. **Estado:** proposta.

### P-E: Sugestão para peso do corpo e por tempo, **P3**
- **Problema que resolve:** barra fixa e prancha ficam sem sugestão.
- **Como funcionaria:** para `bw`, sugerir "+1 rep" até o topo da faixa e depois "adicione carga"; para `t`, sugerir "+5 s". 
- **Complexidade:** baixa. **Arquivos:** `app_base.html` (`loadSug`, `useSug`). **Riscos:** o botão "Usar" hoje escreve carga; precisa tratar o campo kg do `bw` como carga extra.
- **Exige SQL?** Não. **Android?** Não. **Site/PWA?** Sim. **Como testar:** dois treinos de barra fixa (8, 8, 8 depois 9, 9, 9). **Prioridade:** P3. **Estado:** proposta.

### P-F: Identidade do exercício (renomear sem perder histórico), **P3**
- **Problema que resolve:** 1.3, o histórico se parte quando o nome muda.
- **Como funcionaria:** campo `id` por exercício (derivado de `norm(name)` ao criar) e as buscas (`lastFor`, `bestKg`, Força, comparação do relatório) usam o `id`, com o nome só de rótulo; migração na leitura.
- **Complexidade:** média (toca 6 funções e o formato do dado). **Riscos:** formato de dado novo: passa pela 1/9 (nada de apagar) e pelo `normSession` proposto na 4/9 (Q7). 
- **Exige SQL?** Não. **Android?** Não. **Site/PWA?** Sim. **Como testar:** renomear o exercício e conferir a sugestão. **Prioridade:** P3. **Estado:** proposta.

### P-G: Corrigir treino antigo com horas demais, **P3**
- **Problema que resolve:** sessões gravadas antes da T1 podem ter 20 h e milhares de kcal.
- **Como funcionaria:** na leitura, se `end-ts` passa de 5 h e não há `kcal` conferido, recalcular com o teto; ou tela "Treinos com duração estranha: ajustar".
- **Complexidade:** baixa. **Riscos:** mexer em histórico (só com confirmação). **Exige SQL?** Não. **Prioridade:** P3. **Estado:** proposta. Hoje só a conta nova é protegida.

### P-H: Esteira entre 6 e 8 km/h: andando ou correndo, **P3**
- **Problema que resolve:** o salto de 80% em 8 km/h (seção 6).
- **Como funcionaria:** abaixo de 6 km/h, caminhada; acima de 8, corrida; entre 6 e 8, uma chave "Andando / Correndo" no cartão.
- **Complexidade:** baixa. **Arquivos:** `app_base.html` (`cardioCalc`, `cardioSheet`). **Exige SQL?** Não. **Android?** Não. **Site/PWA?** Sim. **Como testar:** 7 km/h correndo ≥ 6,5 MET. **Prioridade:** P3. **Estado:** proposta.

### P-I: Perguntar ao abrir um treino que ficou aberto por muitas horas, **P3**
- **Problema que resolve:** a T1 protege a conta, mas a pessoa ainda vê "Treino em andamento 26:00:00" no dia seguinte.
- **Como funcionaria:** se `S.active.start` tem mais de 12 h, ao abrir mostrar "Esse treino ficou aberto: finalizar com o horário da última série ou descartar?".
- **Complexidade:** baixa. **Arquivos:** `app_base.html` (`openActive`), `tour_block.js`. **Skill `frontend-design`.** **Exige SQL?** Não. **Android?** Não. **Site/PWA?** Sim. **Como testar:** E4 com `start` de 26 h. **Prioridade:** P3. **Estado:** proposta.

---

## 9. Pendências que dependem do Higo

1. ~~P-A~~ decidido: primeiro registro não conta como recorde (feito, T8). Falta só publicar a `2.5.15` quando você quiser.
2. **Número da versão do aviso:** o `2.5.14` é provisório; confirmar o número real quando for publicar.
3. **Testar no celular (só o aparelho mostra):** o toque do descanso com a tela bloqueada e no modo economia de bateria; abrir o app no dia seguinte com um treino esquecido aberto e finalizar.
4. **Mesclar** na ordem da seção 7 e gerar o APK só depois de aprovar as imagens (já enviadas: relatório da barra fixa antes e depois e o aviso de novidades). **Não publiquei nada.**

## 10. O que não verifiquei

- O toque real do alarme no celular (só o stub e a leitura do Java).
- A fonte dos valores de referência do Compêndio foi consultada de memória.
- O desempenho das mudanças no relatório com 1.000 sessões (a 3/9 já mediu `render()`; as mudanças aqui não mexem em varreduras novas).
- A `ficha.jks` e o APK: não usados nem gerados.

## Apêndice: como reproduzir

```powershell
# 1. uma pasta temporária com playwright-core (a bateria não tem package.json)
mkdir $env:TEMP\pw; cd $env:TEMP\pw; npm i playwright-core@1.49
# 2. na raiz do repositório
$env:NODE_PATH="$env:TEMP\pw\node_modules"; $env:NEWSV="2.5.14"
cd auditoria\04-treino-testes
node treino.js ..\..\projeto\web                       # 22 casos
node treino.js ..\..\projeto\android\assets android    # 25 casos, com o alarme
node smoke.js ..\..\projeto\web                        # bateria da 4/9: 7 passam, 7 conhecidos, 0 novos
```

O "antes" de cada caso: copiar o build de `1fa67fb` (`git show 1fa67fb:projeto/web/index.html`) para uma pasta com a mesma estrutura e rodar com `NEWSV=2.5.12`.
