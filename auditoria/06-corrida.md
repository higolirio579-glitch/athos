# Auditoria 6/9: Corrida e dispositivos (parciais, altimetria, GPS e Health Connect)

Linha 6 da tabela do `CLAUDE.md`. Branch `claude/06-corrida`, a partir da `main` em `0da1284` (2.5.16 no ar). Sem push, sem publicar, sem SQL, sem `ficha.jks`, sem IA de verdade. Testes em `auditoria/06-corrida-testes/`.

Legenda: **VERIFICADO** = li o código e confirmei; **MEDIDO** = rodei e tenho o número; **ESTIMADO** = conta com premissa escrita; **DOCUMENTADO MAS NÃO VERIFICADO** = dito pela documentação ou pelo fabricante, sem teste meu; **AUSENTE** = não existe no app.

## Veredito

**Parciais, ritmo por km, altimetria e voz já existiam (não estavam ausentes). O problema era a precisão: o GPS "tremido" virava distância e subida a mais.** Rodei o `RunService.java` de verdade com 19 trajetos sintéticos de verdade conhecida (20 repetições cada) e no emulador. Corrigi 9 problemas no Java e no JS, cada um com teste que falha antes e passa depois. Health Connect: dá para fazer sem Gradle **só no Android 14+**; no Android 13 do Higo exige a biblioteca Jetpack (proposta, decisão do Higo).

| # | Achado | Evidência | Prioridade | Estado |
|---|---|---|---|---|
| G1 | **Distância a mais com a tremida do GPS.** O app somava um ponto a cada 3 m; a tremida de 1 m entre pontos vira zigue-zague. Reta de 5 km: **+5,2%** (5,26 km), ritmo **17 s/km mais rápido** que o real; caminhada **+11,9%**; tremida de 1,5 m: **+20,8%** | MEDIDO (simulador, código real; ruído ESTIMADO) | **P1** | **Corrigido**: +1,4%, +2,8% e +3,9% |
| G2 | **Parado no semáforo somava distância** (a tremida parada passava pelo filtro de 3 m) e a **subida** continuava contando. 2 min parado: +60 m; 5 min parado: +54 m de "subida" | MEDIDO | P1 | **Corrigido** (velocidade do GPS abaixo do limite = parado) |
| G3 | **Tempo pelo número de voltas, não pelo relógio** (A2 da 5/9). Emulador, 10 min com a tela apagada: **2,75 s a menos** com GPS andando e **7,7 s** numa rodada sem GPS (a 5b mediu 4,3 s); cresce com a corrida | MEDIDO (emulador e simulador) | **P1** | **Corrigido**: 0,85 s, que é só o último segundo ainda não contado na hora de parar (não acumula). Simulador: 30 min com voltas de 1007 ms, −13,0 s → −0,5 s |
| G4 | **Túnel ou viaduto sem sinal: tempo perdido.** 60 s correndo sem GPS: a distância entrava, o tempo não (−55 s, ritmo 29 s/km mais rápido) | MEDIDO | P2 | **Corrigido** (o tempo sem sinal entra se o ponto seguinte mostra que a pessoa andou) |
| G5 | **Sinal que "pula" de lugar por 3 s ou mais entrava inteiro** (multicaminho perto de prédio): 5 pontos a 80 m somaram ~160 m | MEDIDO | P2 | **Corrigido** (recomeça dali e soma só o que a velocidade explica) |
| G6 | **Subida inventada no plano:** 5 km planos com a altitude do GPS oscilando ±6 m davam **+96 m**; um morro de 40 m dava 88 m | MEDIDO (ruído ESTIMADO) | P2 | **Corrigido**: 27 m e 44 m. Limite: ondulações de 6 m contam pouco (35 de 60 m). Barômetro é a solução de verdade (proposta R-B) |
| G7 | **Parcial por km gravada no ponto seguinte ao km, não no km**; com a distância inflada, o 5º km "chegava" até 67 s antes | MEDIDO | P3 | **Corrigido** (interpola entre os dois pontos): pior erro 21 s, e 0,8 s com GPS perfeito |
| G8 | **WebView morto derrubava o app e a corrida** (A1 da 5/9, confirmado na 5b) | MEDIDO (emulador) | **P1** | **Corrigido**: no emulador o processo do WebView morreu, o app ficou vivo (mesmo pid), o `RunService` seguiu gravando e a tela da corrida reabriu sozinha |
| G9 | **Começar uma corrida nova apagava a interrompida** que ainda não tinha sido salva (P3-11 da 1/9, parte da corrida) | MEDIDO (R1) | P2 | **Corrigido** (pergunta antes) |
| G10 | **"Salvar" com a leitura da gravação falhando apagava o arquivo** e dizia "Atividade descartada" | MEDIDO (R2) | P3 | **Corrigido** (guarda para recuperar) |

**Está certo e provado (não precisa mexer):** distância pelo `Location.distanceTo` (Vincenty no WGS84, mais preciso que haversine); com GPS perfeito o erro é −0,1% numa reta e −0,4% numa pista de 400 m (curvas); calorias da corrida (1,0 kcal/kg/km), caminhada (0,55) e pedal (0,3) batem com a conta da esteira e do MET do próprio app, que também desconta o repouso (VERIFICADO, seção 5); voz a cada km com o tempo do último km; "melhor 1 km" e "melhor 5 km" (`bestEffort`); filtro de ponto com precisão pior que 30 m; recuperação de corrida interrompida (`run_active.json` a cada 15 s); CSP libera os 3 servidores de mapa; pacote de tela bloqueada (serviço em primeiro plano tipo `location`).

**Resultado (MEDIDO):**

| Bateria | Antes (`0da1284`) | Depois |
|---|---|---|
| Simulador JVM, 19 cenários × 20 sementes (`jvm_antes.txt`, `jvm_depois.txt`) | ver seção 1 | ver seção 1 |
| `corrida.js` (4 casos, build Android com `window.Android` falso) | 2 passam, **2 quebram** | **4 de 4** |
| `smoke.js` da 4/9, web | 7 passam, 7 conhecidos, 0 novos | **igual** |
| `smoke.js` da 4/9, Android | 7 passam, 7 conhecidos, 0 novos | **igual** |
| Emulador, corrida de 10 min com a tela apagada (`end − start − elapsed`) | 2,75 s (7,7 s sem GPS) | **0,85 s** (menos de 1 volta) |
| Emulador, WebView derrubado no meio da corrida (`a1.js`) | app morre (`has died: fg TOP`), corrida para | **app vivo, gravação segue, tela reabre** |

---

## 0. Como medi

1. **Simulador JVM (`06-corrida-testes/jvm/`).** O `RunService.java` real compila num Java comum com stubs mínimos do Android. A única troca é mecânica: `System.currentTimeMillis()` vira um relógio simulado (via `sed`). `Location.distanceTo` usa o algoritmo do AOSP. Cada cenário gera um trajeto de verdade conhecida (distância, tempo em movimento, subida e o instante em que cada km é cruzado) e entrega 1 ponto de GPS por segundo, com ruído.
2. **Modelo de ruído: ESTIMADO, não medido em celular.** Erro de posição lento de ±4 m (correlação de ~60 s) mais tremida de 0,7 m entre pontos; velocidade do GPS ±0,15 m/s; altitude com erro lento de ±6 m mais 1,5 m. É um GPS de céu aberto razoável. Os números absolutos dependem do celular; **a comparação antes e depois é o que vale.** Para mostrar a sensibilidade, há cenários com tremida de 1,5 m e um pior caso de ruído branco de ±4 m.
3. **Emulador Android 17** (`Medium_Phone_API_37.0`), APK de **teste** com chave de debug (receita da 5b, `emu/mk.sh`). GPS por `adb emu geo fix` com velocidade (5º argumento, em nós), o que a 5b não tinha: lá o `moving` ficava em zero. (Tentei NMEA antes; no Android 17 do emulador só o primeiro ponto chegou, e essa rodada ficou registrada só pelo relógio.)
4. **Playwright** (`corrida.js`) no build Android com um `window.Android` falso, reaproveitando o `base.js` da 4/9.

Achei e corrigi 3 erros no meu próprio simulador antes de confiar nele (estado estático entre cenários, rumo da pista e metros por grau na latitude de São Paulo). Os números abaixo são da versão corrigida.

## 1. Distância, ritmo e parciais (MEDIDO, média de 20 sementes)

| Cenário | Erro de distância antes → depois | Erro de ritmo médio (s/km) antes → depois | Pior erro de parcial (s) antes → depois |
|---|---|---|---|
| A reta 5 km a 3,0 m/s (5'33"/km) | +5,20% → **+1,39%** | −16,7 → **−4,8** | 67 → 21 |
| A1 reta, tremida 1,5 m | +20,8% → **+3,9%** | −57,5 → −12,7 | 231 → 53 |
| A2 pior caso, ruído branco ±4 m | +145% → +79% | −197 → −147 | (inutilizável nos dois) |
| B pista 400 m × 12,5 | +4,8% → **+1,2%** | −14,1 → −3,8 | 57 → 18 |
| B0 pista, GPS perfeito | −0,1% → −0,4% | +0,1 → +1,0 | 0,2 → 1,3 |
| C 2 km + 2 min parado + 2 km | +6,8% → **+1,4%** | −19,9 → −3,2 | 64 → 11 |
| D 4 km com 60 s de túnel | +5,0% → **+1,3%** | −28,8 → **−4,6** | 101 → 15 |
| E 1 ponto a 150 m + 5 pontos a 80 m | +9,8% → **+1,4%** | −30,2 → −4,9 | 95 → 17 |
| J caminhada 3 km a 1,4 m/s | +11,9% → **+2,8%** | −76 → −20 | 154 → 43 |
| K pedal 10 km a 25 km/h | +1,5% → **+0,2%** | −2,2 → −0,4 | 20 → 5,5 |
| I 30 min, GPS perfeito, volta do Handler de 1007 ms | tempo: **−13,0 s** → **−0,5 s** | −2,3 → +0,3 | 11 → 0,8 |

O que mudou no `RunService.java` (VERIFICADO no diff):
- **Passo mínimo de 8 m** (15 m no pedal) entre pontos, em vez de 3 m. A tremida pesa ~σ²/(2d) por passo: com 3 m era ~5%, com 8 m é <1%. Custo: a curva da pista é cortada um pouco (−0,4% com GPS perfeito, B0).
- **Parado pela velocidade do GPS** (efeito Doppler, que é precisa): abaixo de 0,6 m/s (1,5 no pedal) o ponto não soma distância e o "último ponto" não muda, então a primeira passada depois do semáforo mede do lugar certo.
- **Túnel:** com o sinal sumido por mais de 3 s, o tempo em pausa automática vai para uma reserva; se o próximo ponto mostra que a pessoa andou, a reserva entra no tempo em movimento.
- **Pulo de sinal:** depois de 3 pontos seguidos impossíveis, o app recomeça dali somando só `velocidade × tempo`, e não o salto inteiro.
- **Parcial interpolada** entre o ponto antes e o depois do km.

**O erro que sobra (+1,4% numa reta) vem da oscilação lenta do GPS** e só cai com filtro de Kalman ou suavização do traçado (proposta R-C). Num celular com GPS bom deve ser menor; num celular fraco, maior (A1: +3,9%).

## 2. Tempo (relógio da corrida)

- **Antes (VERIFICADO + MEDIDO):** `elapsed += 1` e `moving += 1` a cada volta do `Handler`, que leva mais de 1 s. Simulador: −13 s em 30 min com voltas de 1007 ms. Emulador (10 min, tela apagada aos 2 min): 2,75 s a menos com GPS andando, 7,7 s numa rodada em que o GPS não chegou; a 5b mediu 4,3 s. Varia com a carga da máquina, sempre para menos.
- **Depois:** soma o tempo do relógio (`SystemClock.elapsedRealtime`, que conta também o celular dormindo e não pula com ajuste de hora). Emulador: 0,85 s, que é só o pedaço de segundo entre a última volta e o "Finalizar" (não acumula). Distância no emulador (GPS sem ruído): 1.785 de 1.800 m nas duas versões; 1º km em 331 s (verdade 333 s) contra 334 s antes.
- A JS já usava `moving` e `elapsed` como número com casas (`Math.round` ao salvar). Provado no `corrida.js` R3 e R4: tempo fracionado vira 700 s, parciais `[1,332,…]`, "Km 2 em 5'37"" na tela.

## 3. Altimetria (subida)

**Antes (VERIFICADO):** altitude do GPS suavizada a 20% por ponto, degrau de 3 m, **contando também parado** (só a pausa manual zerava). **Depois:** só nos pontos aceitos em movimento, suavização de 10%, degrau de 5 m, e ignora o ponto se o próprio GPS diz que a altitude está ruim (precisão vertical > 25 m, Android 8+).

Escolhi os números por uma grade de 9 combinações (MEDIDO, 10 sementes):

| Cenário (verdade) | Antes (0,2 / 3 m, contando parado) | Depois (0,1 / 5 m) |
|---|---|---|
| F 5 km plano (0 m) | 96 m | **27 m** |
| G morro de 40 m | 88 m | **44 m** |
| G2 morro de 100 m | 115 m | **95 m** |
| G0/G3 sem ruído (40 / 100 m) | 37,5 / 98,5 m | 36 / 95 m |
| H 5 min parado (0 m) | 54 m | **13 m** |
| G4 10 lombadas de 6 m (60 m) | 109 m | 35 m |

**Limite honesto:** com a altitude do GPS oscilando ±6 m, nenhuma suavização acerta ao mesmo tempo o plano e as lombadas pequenas. A troca escolhida para de inventar subida no plano (o caso mais comum em São Paulo, onde o Higo corre) e conta pouco nas ondulações. O conserto de verdade é o **barômetro** (proposta R-B).

## 4. GPS, mapa e tela bloqueada

- **Filtros (VERIFICADO):** descarta precisão pior que 30 m; descarta velocidade impossível (9 m/s × 1,6 na corrida, 4 na caminhada, 25 no pedal) por até 2 pontos; pausa automática após 6 s sem movimento; 1 Hz, `minDistance 0`.
- **Pausa automática (VERIFICADO):** usa a velocidade do GPS; limite 0,6 m/s (2,2 km/h) andando e 1,5 m/s no pedal. Caminhada muito lenta (abaixo de 2,2 km/h) não conta. Normal para app de corrida.
- **Tela bloqueada (VERIFICADO no código; DOCUMENTADO MAS NÃO VERIFICADO no celular):** serviço em primeiro plano tipo `location`, permissão "durante o uso" basta porque a corrida começa com o app aberto. Sem `WakeLock`: os pontos de GPS acordam o processador; agora o tempo vem do relógio, então um `Handler` atrasado não perde tempo. Fabricantes que matam app em segundo plano (Xiaomi, Samsung com economia agressiva) não dá para testar no emulador.
- **WebView morto (G8):** `onRenderProcessGone` recria a tela; o `RunService` fica no mesmo processo e continua; a página reabre a corrida sozinha (código que já existia, `run_block.js:241`). Os `evaluateJavascript` do `MainActivity` passaram a checar `web != null`.
- **App morto pelo Android no meio (VERIFICADO):** `START_NOT_STICKY` é o certo hoje (um `START_STICKY` começaria uma corrida nova por cima do arquivo). Perde até 15 s e a gravação para; ao abrir, o app oferece salvar. Continuar gravando sozinho é a proposta R-D.
- **Mapas (CSP VERIFICADO; políticas DOCUMENTADAS, lidas em 2026-12-03):**
  - **OpenStreetMap** (`tile.openstreetmap.org`): servidor mantido por doações, sem garantia; exige atribuição (o app mostra "© OpenStreetMap") e User-Agent que identifique o app (o WebView manda `ATHOS/2.5.16 (br.higo.ficha; uso pessoal)`, ok); proíbe baixar para usar sem internet e uso pesado; **serviço comercial pode perder o acesso a qualquer momento.** Com assinatura paga, o ATHOS vira comercial: risco real.
  - **OpenTopoMap:** CC-BY-SA, uso comercial permitido com atribuição; pede para não sobrecarregar. Atribuição presente.
  - **Esri (Satélite e Híbrido, `server.arcgisonline.com`):** **não consegui confirmar** se o uso sem conta e sem chave é permitido, nem para app pago. Tratar como pendente antes de cobrar assinatura.
  - O feed social desenha o percurso com azulejos do OSM em cada post aberto (`mountRouteMap`); somado ao mapa ao vivo, é o maior consumo. Proposta R-E.

## 5. Calorias da corrida (VERIFICADO)

`kcal = peso × km × (1,0 corrida | 0,55 caminhada | 0,3 pedal)` (`run_block.js:189`). Comparei com o `cardioCalc` do próprio app (esteira ACSM e MET do Compêndio, ambos **descontando 1 MET de repouso**):

| Atividade | Corrida ao ar livre | Mesma coisa pela conta da esteira/MET do app |
|---|---|---|
| Correr a 10 km/h | 1,00 kcal/kg/km | 0,95 |
| Andar a 5 km/h | 0,55 | 0,48 |
| Pedalar a 18 km/h | 0,30 | 0,32 (MET 6,8) |
| Pedalar a 25 km/h | 0,30 | 0,36 (MET 10) |

Diferença de até 15%, dentro do erro de qualquer estimativa. A subida não entra na conta (40 m de subida numa corrida de 70 kg ≈ 13 kcal, ESTIMADO). Não mexi.

## 6. Gravação do trajeto e sincronização (VERIFICADO)

- No aparelho: `run_active.json` reescrito a cada 15 s (53 bytes por ponto, MEDIDO na 5b; A7 da 5/9, P3).
- Ao salvar: um ponto a cada 8 m, 5 casas decimais (~1 m) → 10 km ≈ 1.250 pontos ≈ 27 KB dentro da sessão em `S.sessions`, que vai para a nuvem como uma linha do `user_data` (ESTIMADO pelo formato). Com o passo mínimo novo de 8 m no Java, o tamanho fica praticamente igual (o `saveRun` já cortava em 8 m).
- No site/iPhone o limite de ~5 MB do `localStorage` é o que aperta (D7 da 3/9: corredor pesado chega lá em ~1,7 ano). Proposta R-F.
- O post leva o percurso inteiro (D1 da 3/9, P1, ainda aberto).

## 7. Passos (`Steps.java`, `AthosJob`, `step_block.js`) (VERIFICADO)

- O contador do dia soma a diferença do sensor a cada leitura (app aberto ou job de ~15 min); os passos da corrida são contados à parte e **não** somam ao dia (sem contagem dupla).
- Pendentes da 5/9 (A8, P2, **precisa do celular**): leitura que trava até 2 s, passos de uma tarde caindo no dia seguinte quando o job atrasa e a leitura passa da meia-noite, e diferença acima de 60 mil descartada em silêncio. O emulador não tem o sensor (5b). Não mexi: a correção é o A8 e ele precisa ser testado no celular.

## 8. Health Connect: viabilidade sem Gradle (só estudo)

| Caminho | Android 13 (celular do Higo) | Android 14+ |
|---|---|---|
| **API do sistema** (`android.health.connect.HealthConnectManager`) | **Não existe** (o Health Connect é um app à parte, da Play) | **Existe** e está no `android.jar` que o build já usa (VERIFICADO: `HealthConnectManager`, `ExerciseSessionRecord`, `ExerciseRoute`, `StepsRecord`, `DistanceRecord` dentro de `platforms/android-37.0/android.jar`). Dá para fazer **sem Gradle** |
| **Biblioteca Jetpack** (`androidx.health.connect:connect-client`) | Único caminho. É Kotlin com corrotinas e várias dependências (AAR); sem Gradle seria baixar e desempacotar ~15 a 25 pacotes à mão, juntar recursos e manifestos e passar tudo no `d8`. Possível, mas frágil (ESTIMADO) | Também funciona |

**O que o ATHOS ganharia:** gravar cada corrida como sessão de exercício (com rota e distância) para outros apps lerem, e ler passos de outras fontes. **O relógio do Higo (Watch X MINI, MActivePro) não ajuda hoje:** manda só para o Google Fit (`CLAUDE.md`). Recomendação na proposta R-A.

---

## 9. O que mudou na branch (arquivos)

| Arquivo | Mudança |
|---|---|
| `projeto/android/src/br/higo/ficha/RunService.java` | G1 a G7: relógio, passo mínimo, parado, túnel, pulo de sinal, subida, parcial interpolada (`addDist`) |
| `projeto/android/src/br/higo/ficha/MainActivity.java` | G8: `onRenderProcessGone` e `web != null` nos `evaluateJavascript` |
| `projeto/run_block.js` | G9 e G10 |
| `projeto/tour_block.js` | Novidades **2.5.17 (provisória)**: "Corrida mais certinha" |
| `projeto/android/assets/index.html`, `projeto/web/index.html` | gerados pelos builds |
| `auditoria/06-corrida-testes/` | simulador JVM, `corrida.js`, `shots.js`, scripts do emulador, saídas e imagens |

O `MainActivity.java` também é mexido pelas propostas A3, A4 e A11 da 5/9 (outra região do arquivo). Se outra sessão mexer nele, mesclar esta primeiro.

**Para valer no celular é preciso um APK novo** (as correções G1 a G8 são Java). Imagens: `depois_novidades.png`, `depois_pendente.png`, `depois_detalhe.png`.

## 10. Propostas

### R-A: Health Connect, **P3, decisão do Higo**
- **Problema:** as corridas do ATHOS não saem do ATHOS, e o app não lê passos de relógio ou de outro app.
- **Como funcionaria:** fase 1 (sem Gradle), só no Android 14+: depois de salvar a corrida, gravar `ExerciseSessionRecord` + `DistanceRecord` (+ rota, que pede permissão própria) pelo `HealthConnectManager`; permissões no manifesto e uma tela de "por que pedimos" exigida pelo sistema. No Android 13, o botão não aparece. Fase 2: Android 13 com a biblioteca Jetpack, o que exige montar o build com Gradle ou Android Studio.
- **Benefício:** a corrida aparece no Google Fit, Samsung Health e outros. Para o Higo, no Android 13, **só a fase 2 serve.**
- **Complexidade:** fase 1 média (~150 linhas Java, ponte nova, permissões); fase 2 alta (troca do build).
- **Arquivos:** `AndroidManifest.xml`, `MainActivity.java` (ponte), Java novo `Health.java`, `run_block.js`, `settings_block.js`, `tour_block.js`.
- **Dependências:** Android 14+ (fase 1); Gradle (fase 2). **Riscos:** permissões de saúde e a Política de privacidade (2/9, S8 e S9) precisam citar o Health Connect; o Google exige justificativa de uso para app na Play (o ATHOS não está na Play, então hoje não se aplica).
- **SQL:** não. **Android nativo:** sim, APK novo. **Site/PWA:** não.
- **Como testar:** emulador Android 14+ com o app Health Connect; salvar uma corrida e ver a sessão no app do Health Connect.
- **Estado:** proposta. **Pergunta ao Higo:** vale a fase 1, que só serve para celular com Android 14 ou mais novo?

### R-B: Subida pelo barômetro, **P2**
- **Problema:** a altitude do GPS oscila metros; nenhuma suavização acerta plano e ondulação ao mesmo tempo (seção 3).
- **Como funcionaria:** se o celular tem `Sensor.TYPE_PRESSURE`, usar a altitude relativa da pressão (`SensorManager.getAltitude`) com degrau de 1 a 2 m; se não tem, fica a do GPS como está agora.
- **Benefício:** subida de verdade (a pressão mede ~0,1 m de diferença; DOCUMENTADO MAS NÃO VERIFICADO). **Complexidade:** baixa a média (~30 linhas). **Arquivos:** `RunService.java`.
- **Dependências:** nenhuma. **Riscos:** mudança de tempo (frente fria) numa corrida longa; vento no buraco do sensor. **SQL/Site:** não. **Android nativo:** sim.
- **Como testar:** no celular, subir um prédio de 10 andares (~30 m) e conferir; o emulador tem sensor de pressão virtual.
- **Estado:** proposta. Precisa saber se o celular do Higo tem barômetro (pendência da 5b: marca e modelo).

### R-C: Suavizar o traçado (filtro de Kalman simples), **P3**
- **Problema:** sobra +1,4% de distância por causa da oscilação lenta do GPS (seção 1).
- **Como funcionaria:** filtro de posição e velocidade de 4 estados, usando a precisão que o próprio GPS informa. Medir no simulador antes de levar para o app.
- **Benefício:** distância e mapa mais limpos. **Complexidade:** média. **Arquivos:** `RunService.java`. **Riscos:** atraso em curva fechada. **Android nativo:** sim.
- **Como testar:** `jvm/run.sh` com os mesmos cenários: A deve cair abaixo de 1% sem piorar B0.

### R-D: Continuar gravando depois que o Android mata o app, **P2**
- **Problema:** se o sistema mata o processo (falta de memória, economia de bateria), a corrida para e só sobra o que foi salvo até 15 s antes.
- **Como funcionaria:** `START_STICKY` e, quando o serviço é recriado sem `Intent`, ler o `run_active.json` e continuar dali (distância, tempo, parciais, pontos), marcando o buraco no tempo.
- **Benefício:** corrida longa não se perde em celular que mata app. **Complexidade:** média (~60 linhas). **Arquivos:** `RunService.java`, `MainActivity.getRecovered`.
- **Riscos:** se o arquivo estiver quebrado, recomeçar zerado apagaria o anterior: ler e só gravar por cima depois de carregar. **Android nativo:** sim.
- **Como testar:** emulador: `adb shell am kill br.higo.ficha` com a tela apagada no meio da corrida simulada e ver a gravação voltar.

### R-E: Mapas com folga para virar app pago, **P2 (antes de cobrar assinatura)**
- **Problema:** OSM pode cortar serviço comercial e a licença da Esri sem chave não está confirmada (seção 4).
- **Como funcionaria:** antes de cobrar, trocar para um provedor com plano gratuito e chave (MapTiler, Stadia, Thunderforest ou o próprio ArcGIS com chave), com a chave só no Supabase ou num proxy; no feed, mostrar a rota em SVG (`routeSvg`, que já existe) e o mapa só quando a pessoa tocar.
- **Benefício:** sem risco de bloqueio e menos azulejos baixados. **Complexidade:** baixa (trocar a URL) a média (proxy). **Arquivos:** `run_block.js` (`mapLayer`, `osmLayer`, `mountRouteMap`), `social_block.js`, `build_html.py` (CSP).
- **Dependências:** decisão de assinatura paga. **Riscos:** custo por azulejo acima da cota gratuita. **SQL:** não. **Site/PWA:** sim.
- **Como testar:** abrir uma corrida e o feed com 40 posts e contar os pedidos de azulejo antes e depois.

### R-F: Percurso guardado mais leve, **P3**
- **Problema:** 27 KB por 10 km em `S.sessions` pesa no limite de 5 MB do site/iPhone (D7 da 3/9).
- **Como funcionaria:** simplificar o traçado salvo (Douglas-Peucker com tolerância de 3 m) e guardar como texto compacto (polyline codificada do Google, ~4 bytes por ponto).
- **Benefício:** ~5 a 8 vezes menor (ESTIMADO). **Complexidade:** baixa a média. **Arquivos:** `run_block.js` (`saveRun`), quem lê `r.pts` (`routeSvg`, `mountRouteMap`, `social_block.js`).
- **Riscos:** os percursos antigos continuam no formato antigo: ler os dois. **Site/PWA:** sim.

### R-G: Voz que abaixa a música, **P3**
- **Problema:** o aviso de km fala por cima da música no mesmo volume (VERIFICADO: sem pedido de foco de áudio).
- **Como funcionaria:** `AudioManager.requestAudioFocus` com `AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK` antes de falar e liberar no fim (`UtteranceProgressListener`).
- **Complexidade:** baixa (~20 linhas). **Arquivos:** `RunService.java`. **Android nativo:** sim. **Como testar:** no celular com música tocando.

### R-H: Ritmo médio do km atual e aviso de ritmo-alvo, **P3**
- **Problema:** "ritmo agora" vem da velocidade instantânea do GPS e oscila; não existe ritmo-alvo.
- **Como funcionaria:** mostrar o ritmo do km em andamento (`(moving − última parcial) / (dist − km)`) e, opcionalmente, falar "acima do ritmo" quando passar do alvo.
- **Complexidade:** baixa. **Arquivos:** `run_block.js` (`drawRun`), `RunService.java` (voz). **Estado:** produto, decisão do Higo.

## 11. Pendências que dependem do Higo

1. **Testar no celular** um APK com estas correções (precisa da autorização para gerar e assinar com a `ficha.jks`): uma corrida de 2 a 3 km com uma parada no semáforo, comparando com um percurso conhecido (pista de 400 m ou trajeto medido no mapa).
2. **Marca e modelo do celular** (já pedido na 5b): define se tem barômetro (R-B) e se o fabricante mata app em segundo plano (R-D).
3. **Decidir R-A** (Health Connect só para Android 14+?) e **R-E** antes de qualquer assinatura paga.
4. **Publicar a 2.5.17** quando quiser: as novidades estão escritas como provisórias.

Não há SQL nem Edge Function nesta sessão.

## 12. O que não verifiquei

- **GPS real e altitude real de um celular.** O modelo de ruído é premissa; os números absolutos podem ser outros, a direção da melhora não.
- Bateria, Doze e fabricante que mata o app; corrida com a tela bloqueada num celular de verdade.
- Passos (o emulador não tem o sensor).
- Termos da Esri.
- Voz (TTS) falando de verdade: só confirmei que o texto é montado com o tempo da parcial interpolada.

## Apêndice: como reproduzir

```powershell
# playwright-core numa pasta temporária (a bateria não tem package.json)
mkdir $env:TEMP\pw; cd $env:TEMP\pw; npm i playwright-core@1.49
$env:NODE_PATH="$env:TEMP\pw\node_modules"; $env:NEWSV="2.5.16"
cd auditoria\06-corrida-testes
node corrida.js ..\..\projeto\android\assets        # 4 casos
```

```bash
# simulador (Git Bash): ver jvm/LEIA.md
cd auditoria/06-corrida-testes/jvm
git show 0da1284:projeto/android/src/br/higo/ficha/RunService.java > /tmp/RunService_antes.java
SEEDS=20 ./run.sh /tmp/RunService_antes.java ../saidas/jvm_antes.txt
SEEDS=20 ./run.sh ../../../projeto/android/src/br/higo/ficha/RunService.java ../saidas/jvm_depois.txt
# emulador: APK de teste (chave de debug), depois
cd ../emu; DEBUGGABLE=1 bash mk.sh <copia de projeto/android>
node setup.js <copia>/build/teste.apk; DUR=600 node relogio.js; node a1.js
```
