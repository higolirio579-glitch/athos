# Auditoria 5/9: Android nativo, pontes e atualização do APK

- **Data:** 2026-12-03. **Revisão:** `83ec30d` (`origin/main` conferido com `git fetch`: não mudou). No ar: 2.5.12, code 49.
- **Modo:** só leitura. Não alterei código do app, não rodei o build do app, não publiquei, não apliquei SQL e não pedi chaves. Gravei só este relatório. O que rodei fora do app: o harness de teste (na pasta temporária), `aapt dump`, `apksigner verify` e um teste de 2 arquivos com `javac` para provar uma dúvida do `build_apk.sh`.
- **Legenda:** **VERIFICADO** = li o código (arquivo e linha). **MEDIDO** = rodei e vi o resultado. **ESTIMADO** = conta com premissa escrita. **DOCUMENTADO MAS NÃO VERIFICADO** = vem da documentação do Android ou do CLAUDE.md e eu não consegui provar daqui. **AUSENTE** = procurei e não existe.
- **Como ler:** o "Veredito" e a seção 10 (propostas) bastam. O resto é evidência.

## Veredito

**A parte nativa é pequena (1.945 linhas de Java) e foi escrita com cuidado em vários pontos, mas tem 5 buracos que merecem correção antes do próximo APK, e nada disso foi medido num aparelho.** Conferi o que dava no código, no APK publicado e no navegador com uma ponte falsa. O que depende de aparelho (bateria, tempo real da corrida, Doze) ficou com a conta e a premissa escritas, e o teste no emulador virou pendência (seção 9).

| # | Achado | Evidência | Prioridade |
|---|---|---|---|
| 1 | **Se o WebView morrer, o app inteiro morre, e a gravação de corrida morre junto.** Não existe `onRenderProcessGone`, e o `RunService` roda no mesmo processo da tela (manifesto sem `android:process`). A recuperação existe (`run_active.json` a cada 15 s), mas perde até 15 s e a corrida para | VERIFICADO no código (a falta); o efeito é DOCUMENTADO MAS NÃO VERIFICADO | P1 |
| 2 | **O tempo da corrida é contado em "ticks", não pelo relógio.** `elapsed += 1` a cada `postDelayed(1000)` rearmado depois do corpo (`RunService.java:109,117`). Cada volta leva mais de 1000 ms, então o tempo e o ritmo saem menores que o real. A JS usa esse valor (`st.moving`) para tudo | Mecanismo VERIFICADO; tamanho ESTIMADO em 0,2% a 1% (12 a 36 s por hora); não medido | P1 |
| 3 | **Falha de gravação no arquivo nativo é invisível.** `setItem` é `void`, o `catch` é vazio (`MainActivity.java:342`) e o `lsSet` engole o resto. Provei: com o disco "falhando", o app mostrou "Modelo adicionado aos seus treinos" e nada foi gravado. É o mesmo veneno do C8 e do C10 da 1/9 | MEDIDO (A1, seção 3) | P1 |
| 4 | **O portão de atualização obrigatória tem um beco sem saída.** Se o nativo recusar a URL (host fora da lista, `http`, erro de digitação no `versao.json`), o Java só faz `return` sem avisar (`MainActivity.java:729`). A tela fica em "Baixando… 0%" para sempre, em tela cheia, sem botão. O download também não confere o tamanho recebido | MEDIDO (U2) com a regra do Java lida (`:729`) | P1 |
| 5 | **O `build_apk.sh` não reproduz o APK** (o `javac` esquece o `R.java`, provado em teste mínimo) **e não existe `.gitignore`**, então um `git add -A` pode levar o `ficha.jks`, `build/` e `gen/` para o repositório | VERIFICADO + MEDIDO (seção 7) | P1 |
| 6 | O job de 15 min não pede rede nem bateria: acorda 96 vezes por dia mesmo sem internet, e as mensagens do chat só chegam no ritmo desse job (o Doze e o "standby" do Android podem atrasar por horas) | VERIFICADO (`Notif.java:83-84`); efeito DOCUMENTADO | P2 |
| 7 | A gravação da corrida reescreve o arquivo inteiro a cada 15 s, na thread principal, com `fsync`. Uma corrida de 3 h escreve cerca de **221 MB** em flash (630 KB por vez) | ESTIMADO (1 ponto por segundo) | P2 |
| 8 | `stepsGet` é síncrono e espera até 2 s o sensor. No pior caso a tela congela 2 s a cada 2 minutos | MEDIDO (2001 ms, B1) com o pior caso suposto | P2 |
| 9 | "Tomei" vale por suplemento e por dia, não por horário. Quem toma às 8h e às 20h e marca às 8h **nunca recebe o lembrete das 20h** | VERIFICADO (`SuppReceiver.java:30`, `supp_block.js:49`) | P2 |
| 10 | A ponte `http` não limita o tamanho da resposta, cria uma thread por chamada e a JS não tem prazo para a resposta (a 2/9 já pediu allowlist, S12) | VERIFICADO | P2 |
| 11 | A ponte aguenta lixo: **176 combinações** (44 métodos × 4 falhas) e só 2 geram erro de JS (`isDark` e `notifAllowed` lançando exceção, que o Java nunca lança). Nenhuma aba ficou vazia. **Nenhum método está morto** (44 de 44 têm uso) | MEDIDO (seção 1) | informação |
| 12 | APK publicado confere: `assets/index.html` do APK é igual ao `android/assets/index.html` do repositório (mesmo SHA-256), assinado com v2 e v3, RSA 2048, certificado `CN=Higo`, versionCode 49, 15 permissões iguais às do manifesto | MEDIDO (seção 4 e 5) | informação |

**O que está bom (VERIFICADO):** `allowBackup=false`; o `ApkProvider` não é exportado; a atualização só baixa de dois hosts `https` e confere cada redirecionamento; o arquivo de dados é gravado por "arquivo temporário + `fsync` + `rename`"; o app não pede permissão que não use; o serviço de GPS declara o tipo `location` (exigido no Android 14); o alarme exato tem plano B quando o Android nega; os alarmes de suplemento voltam depois do reinício e da atualização.

**O que não consegui provar daqui:** comportamento em aparelho real (Doze, fabricante que mata o app, bateria, tempo de `fsync`, GPS). Existe um emulador pronto nesta máquina (seção 9).

---

## 0. O que as auditorias 1/9 a 4/9 já provaram (não repito)

- **1/9:** o sync apaga fichas (C3, C5, C6, C7, C8), dado fora do formato quebra a tela (C9a) e falha de envio não avisa (C10).
- **2/9:** F1, F2, F6 (XSS adormecido que alcança `Android.http`), 3 falhas novas de RLS, **S12** (allowlist no `Android.http`), **S19** (`androidOpen` só com valores conhecidos) e **S21** (`sha256` no `versao.json`). A ponte e o APK foram lidos sob o ângulo da segurança.
- **3/9:** feed pesado, índices, Realtime, `localStorage` de 5 MB.
- **4/9:** nenhum teste automático, 65% dos `catch` engolem o erro, os dois builds geram o mesmo código, o harness do Apêndice A (reaproveitado aqui).

Aqui eu cuido de **ciclo de vida, serviços, arquivo nativo, atualização, manifesto, bateria e build**, que as quatro deixaram de fora.

---

## 1. Ponte WebView (`MainActivity.Bridge`, `MainActivity.java:323-808`)

### 1.1 Inventário (VERIFICADO)

44 métodos `@JavascriptInterface`. Para achar o uso, procurei `NATIVE.x` e `Android.x` no **arquivo gerado** `android/assets/index.html` (VERIFICADO: no `app_base.html` fonte, `keepAwake` e `saveFile` não aparecem, porque o `build_html.py:21-25` injeta essas chamadas na hora do build; quem procurar só no fonte acha "método morto" por engano).

| Grupo | Métodos | Argumentos validados no Java? |
|---|---|---|
| Arquivo | `getItem`, `setItem` | só limpa o nome (`:310-312`). `store(null)` lança `NullPointerException` fora do `try` (`:326`, `:333`) |
| Tela e sistema | `isDark`, `keepAwake`, `vibrate`, `setBars`, `appSettings`, `openUrl`, `appVersion`, `appVersionName` | `openUrl` usa a lista `okScheme` (`:51-56`) |
| Rede | `http` | **nenhuma**: qualquer URL, qualquer cabeçalho (2/9 S12) |
| GPS e corrida | `runPermissions`, `gpsOn`, `openLocationSettings`, `runStart`, `runActive`, `runState`, `runPause`, `runResume`, `runVoice`, `runStop`, `runRecovered`, `runClear` | `type` não é validado: `runStart("lixo")` vira o `type` da gravação (`RunService.java:71`) |
| Notificações | `notifAllowed`, `notifPermission`, `notifState`, `notifKey`, `notifResetKey`, `notifSetAfter`, `ppCloud`, `takeOpen`, `restAlarm`, `restCancel` | `restAlarm(NaN)` vira `0L` (`:607`), e o alarme dispara na hora |
| Passos e suplementos | `stepsGet`, `stepsAsk`, `suppSet`, `suppPending` | `suppSet` embrulha tudo em `try` |
| Outros | `shareImage`, `saveFile`, `musicState`, `musicKey`, `musicPerm`, `updateDownload`, `updateInstall` | `updateDownload` confere o host (`:729`, `:59-61`) |

**Métodos mortos: nenhum.** **Chamadas a métodos inexistentes: nenhuma** (cruzei nos dois sentidos com `xref.py`). Os 9 callbacks de volta (`androidOpen`, `androidPermDone`, `androidNotifPerm`, `androidHttpDone`, `androidUpd`, `androidSaved`, `androidResume`, `androidBack`, `stepsPermDone`) existem na JS.

**Permissões que a página consegue disparar:** câmera e microfone (`onPermissionRequest`, `:124-140`, só com a permissão do Android concedida), localização, notificações, atividade física, instalar apps (`updateInstall`). Só `onPermissionRequest` de câmera e microfone são liberados; qualquer outro recurso é negado (`:132`).

### 1.2 O que acontece quando cada método falha (MEDIDO)

Harness no Apêndice A: o app Android (`android/assets/index.html`) com um `window.Android` falso que, para **cada um dos 44 métodos**, lança exceção, devolve `null`, devolve lixo (`"lixo{["`) ou devolve `""`. Em cada combinação abro o app e passo pelas 5 abas.

| Resultado (MEDIDO, 176 combinações, 146 s, 6 em paralelo) | |
|---|---|
| Combinações sem erro de JS e com as 5 abas desenhadas | **174** |
| `isDark` lançando exceção | erro de JS não tratado (`settings_block.js:19`, sem `try`) |
| `notifAllowed` lançando exceção | erro de JS não tratado (`notif_block.js:97`, sem `try`) |
| Abas vazias ou travadas | 0 |

Os dois casos têm risco real quase nulo: no Java, `isDark` só devolve um campo e `notifAllowed` só lê o estado do Android. Fica como higiene (P3).

**Do nativo para a página, com lixo (MEDIDO):** 13 chamadas (`androidOpen(null)`, `androidOpen('chat:../x')`, `androidPermDone(null)`, `androidHttpDone(null)`, `androidUpd('progress','x')` etc.). Todas passaram, **menos `androidOpen({})`**, que lança `o.startsWith is not a function`. O `androidOpen` só recebe `String` do Java (`JSONObject.quote`), então não dispara hoje; a 2/9 (S19) já pede a validação.

**Exceção Java dentro da ponte:** o que o Chromium faz (vira erro de JS "Java exception was raised during method invocation") é DOCUMENTADO MAS NÃO VERIFICADO. As exceções que o Java deixa escapar são só `getItem(null)` e `setItem(null, x)` (NPE em `store`), e a JS nunca manda `null` nesses argumentos.

### 1.3 Achados da ponte

- **`shareImage` falha em silêncio.** O `catch` do Java manda `evaluateJavascript("toast&&0")` (`MainActivity.java:641`). `toast` não é global (está dentro do IIFE do app). MEDIDO (B2): `ReferenceError: toast is not defined`. Resultado: se a imagem não gravar ou o compartilhamento falhar, a pessoa não vê nada.
- **`onPermissionRequest` perde o pedido anterior.** Se dois pedidos chegarem juntos, `pendingCam` é sobrescrito (`:137`) e o primeiro nunca recebe `grant` nem `deny`. VERIFICADO; raro.
- **`runStart` pode ficar "preso".** `RunService.starting` só volta a `false` dentro do `onStartCommand` (`RunService.java:85`, `:97`). Se o serviço nunca chegar lá, `runActive()` responde `true` até o processo morrer (`MainActivity.java:477`). VERIFICADO; depende de falha do sistema.
- **Chamadas por minuto (MEDIDO, 30 s parado, ritmo × 2):**

| Situação | `musicState` | `runState` | `stepsGet` | `notifState` | resto |
|---|---:|---:|---:|---:|---|
| Aba Hoje, parado | 32 | 0 | 2 | 6 | ≤ 6 |
| Aba Treino, parado | 32 | 0 | 2 | 8 | ≤ 6 |
| **Gravando corrida** | 63 | 60 | 3 | 9 | ≤ 9 |

  O custo de cada chamada no Java **não foi medido**. Vale notar que, sem a permissão de música, `Music.allowed()` (`Music.java:17-34`) faz uma consulta ao `Settings.Secure` e termina numa exceção (`getActiveSessions` lança `SecurityException`) a cada 2 s, mesmo quando a pessoa nunca ligou a música.

---

## 2. Ciclo de vida e serviços

| Componente | O que faz | App morto | Reinício do aparelho | Permissão negada | Bateria |
|---|---|---|---|---|---|
| `RunService` (`RunService.java`) | GPS 1 Hz, passos, voz, serviço em primeiro plano tipo `location` | `START_NOT_STICKY` (`:68`, `:101`): não volta. Arquivo `run_active.json` a cada 15 s (`:115`); a JS oferece recuperar (`run_block.js:205-213`) | Não volta (correto) | O JS confere antes (`run_block.js:115`). Se a localização faltar mesmo assim, `requestLocationUpdates` lança, o `catch` limpa e para (`:95-100`) | Sem `WakeLock` (AUSENTE). Depende do GPS manter a CPU acordada |
| `AthosJob` (`AthosJob.java`) | A cada ~15 min: passos, lembretes, notificações sociais, aviso de fotos | O JobScheduler reagenda (`setPersisted(true)`, `Notif.java:84`) | Volta sozinho | Sem notificação: `Notif.post` sai calado (`Notif.java:56`) | Sem exigência de rede nem de bateria (`:83-84`) |
| `RestReceiver` | Aviso de fim de descanso (alarme exato) | O alarme sobrevive ao app morto | **Não volta**; o descanso dura minutos, aceitável | Sem notificação: não avisa | `setExactAndAllowWhileIdle` |
| `SuppReceiver` e `SuppBoot` | Lembrete de suplemento com botão "Tomei" | Alarme sobrevive | `SuppBoot` rearma (BOOT e atualização) | Sem notificação: não avisa e a JS nunca fica sabendo | Alarme exato com plano B inexato |
| `Steps` | Lê o `TYPE_STEP_COUNTER` e soma a diferença ao dia | O sensor do aparelho continua contando | O contador zera, e `delta<0` usa o valor novo (`Steps.java:67`) | `allowed()` falso: não lê | Registra o sensor por até 2 s por leitura |
| `Music` e `MediaListener` | Controla o player que estiver tocando | Sem estado | Sem estado | Sem a permissão de "acesso a notificações" o controle não funciona e a JS mostra o botão para liberar | Consulta a cada 2 s |

### 2.1 Alarmes exatos (Android 12, 13 e 14) (VERIFICADO no código)

- `SCHEDULE_EXACT_ALARM` com `maxSdkVersion=32` e `USE_EXACT_ALARM` (manifesto `:20-21`). No Android 13+ vale o `USE_EXACT_ALARM`, que o sistema concede sem pedir (e que o Google Play só aceita para app de despertador ou calendário; aqui o app não está na Play, então vale).
- No Android 12 e 12L, `canScheduleExactAlarms()` pode ser falso: o código cai para `setAndAllowWhileIdle` (inexato, atraso de minutos) em `MainActivity.java:609` e `SuppReceiver.java:123`. Bem pensado.
- **Faltam** (AUSENTE) receptores para mudança de hora e de fuso (`TIME_SET`, `TIMEZONE_CHANGED`). Quem viaja de fuso ou corrige a hora mantém os alarmes de suplemento no horário antigo até abrir o app. P3.
- Se a pessoa **força a parada** do app nas configurações, o Android apaga todos os alarmes e jobs até a próxima abertura. DOCUMENTADO MAS NÃO VERIFICADO (comportamento do sistema).
- No Doze, `setExactAndAllowWhileIdle` tem limite de uma vez a cada cerca de 9 min por app. Dois suplementos no mesmo minuto podem atrasar o segundo. DOCUMENTADO MAS NÃO VERIFICADO.

### 2.2 Problemas encontrados

1. **Suplementos por horário.** `SuppReceiver.onReceive` ignora o alarme se `doneToday(c, id)` (`:30`); `doneToday` olha só o id do suplemento. A JS marca "tomado" por suplemento e por dia (`suppTaken(t, s.id)`, `supp_block.js:49`). O cadastro permite vários horários (`supp_block.js:94`). **Efeito:** 2 horários, marcou o primeiro, o segundo não toca. (P2: é decisão de modelo de dados; ver proposta A9.)
2. **Colisão de ids de notificação.** Comentário usa `7200 + id%500` (`:138`), pedido de clube `7650 + id%50` (`:140`), recorde `7600 + id%100` (`:139`) e suplemento `7300 + hash&0xff` (`SuppReceiver.java:22`). As faixas se sobrepõem (7300-7555 contra 7200-7699). Uma notificação nova **substitui** a anterior com o mesmo id, e pode apagar o aviso de suplemento. Chance baixa por evento, mas existe. O mesmo vale para as 1.024 faixas de conversa (`8000 + hash & 0x3ff`): o `PendingIntent` do segundo chat atualiza o do primeiro e toque abre o chat errado. P3.
3. **Código de `PendingIntent` com 2.048 valores** (`SuppReceiver.java:21`). Com 10 horários cadastrados, a chance de dois alarmes caírem no mesmo código é de cerca de 2%, e o segundo substitui o primeiro. ESTIMADO (conta de aniversário). P3.
4. **Passos no dia errado.** Cada leitura soma a diferença **ao dia da leitura** (`Steps.java:64-68`). Se o job atrasar horas (standby), os passos de uma tarde inteira caem no dia seguinte quando a leitura passar da meia-noite. Também descarta em silêncio qualquer diferença acima de 60 mil passos e ainda atualiza `st_last` (`:68`, `:78`). VERIFICADO; o atraso real do job não foi medido.
5. **Sem log nenhum.** Não existe `Log.` em nenhum dos 11 arquivos Java; dos 70 `catch`, **39 são `{ }` vazios**. Quando algo falha no aparelho, não sobra rastro. (4/9 achou o mesmo na JS.)
6. **Recriação da tela.** O `configChanges` do manifesto (`:32`) lista `orientation|screenSize|...|fontScale`, mas **não `uiMode`**. Quando o tema escuro automático liga ou desliga (por horário), o Android recria a `MainActivity`: o WebView recarrega no meio do treino. O treino está salvo em `ficha.active`, mas a tela volta ao início, o descanso e a folha aberta somem, e `fileCb`, `pendingCam`, `pendingPerm` e o `updBusy` da instância antiga se perdem. DOCUMENTADO MAS NÃO VERIFICADO (comportamento do sistema).

---

## 3. Armazenamento nativo

### 3.1 Como é (VERIFICADO)

- O `build_html.py:13-19` troca o `lsGet` e o `lsSet` para usarem `NATIVE.getItem/setItem`. Só no APK. Resultado: `ficha.v1` (perfil, dias e sessões), `ficha.active`, `athos.sync` e outras chaves que passam por `lsGet/lsSet` vão para **arquivos** `getFilesDir()/<chave>.json` (`MainActivity.java:310`). O `localStorage` do WebView continua em uso direto em 36 linhas de 10 arquivos (sessão do Supabase, `athos.upd`, `athos.tour`, e outras).
- `setItem` escreve em `<arquivo>.json.tmp`, faz `fsync`, fecha e `rename` (`:335-341`). É a forma correta. A única janela é o plano B `f.delete(); tmp.renameTo(f)` (`:341`): se o `rename` falhar e o processo morrer entre as duas linhas, o arquivo some. No Linux o `rename` sobre um arquivo existente é atômico, então o plano B quase não roda. P3.
- **Não existe tamanho máximo.** `readAll` lê o arquivo inteiro em memória (`:314-321`) e `setItem` aceita qualquer `String`.
- **Colisão de nomes:** `key.replaceAll("[^A-Za-z0-9._-]", "_")` faz `a/b` e `a_b` virarem o mesmo arquivo. As chaves do app são fixas e sem barra, então hoje não colide.
- `getItem` não é `synchronized` e `setItem` é. A leitura durante a troca vê o arquivo antigo ou o novo (o `rename` é atômico), nunca um pedaço. OK.

### 3.2 O que acontece com falha (MEDIDO, harness)

| Cenário | Resultado |
|---|---|
| **A1** `setItem` descarta a gravação (disco cheio ou erro de E/S: o Java faz `catch {}`) e a pessoa cria uma ficha | Nenhum erro de JS, o app mostra **"Modelo adicionado aos seus treinos"**, e o arquivo `ficha.v1` **não existe**. Ao reabrir, a ficha sumiu e a nuvem (se o sync não rodou) também não a tem |
| **A1b** `setItem` lança exceção | Mesmo resultado: 0 erros, toast de sucesso |
| `getItem` falha (corrompido ou erro de leitura) | O Java devolve `null` (`:328`). A JS lê `null` como "nada guardado". É o **C8 da 1/9**, que continua "conhecido" no harness da 4/9 |

**Causa raiz (VERIFICADO):** `setItem` devolve `void`, o Java engole a exceção (`:342`) e o `lsSet` engole a exceção da JS (`app_base.html`, `lsSet`). Hoje o navegador do site pelo menos lança `QuotaExceededError`; no APK nem isso. Também não há **soma de verificação**: um arquivo cortado ao meio é lido como válido ou como `null`, sem distinguir "vazio" de "quebrado". (Ligação: a proposta A3 resolve a metade nativa do C8 e do C10.)

### 3.3 Custo de gravação (MEDIDO)

- Com 1 ano de uso (365 dias, 200 sessões, 12 fichas): `ficha.v1` tem **430.740 bytes**. Um clique que muda o descanso (`restDef`) grava **430.992 bytes** em `ficha.v1` mais 113 bytes em `athos.sync` (A3b). O app reescreve o arquivo inteiro com `fsync` a cada alteração (com 300 ms de espera, `saveLocal`).
- Com poucos dados, os números são pequenos: um treino de 1 ficha gravou `ficha.active` (270 bytes, 3 vezes) e, ao finalizar, `ficha.v1` com 832 bytes (A2).
- O `fsync` roda na thread da ponte (não na principal) e **bloqueia** a JS que chamou (a chamada é síncrona). O tempo real no aparelho não foi medido.

---

## 4. Atualização do APK

### 4.1 Fluxo (VERIFICADO)

`update_block.js` busca o `versao.json` em `athos-app.github.io` e, se falhar, em `higolirio579-glitch.github.io` (`:13`), a cada 60 s com o app visível, no máximo uma vez a cada 15 min. Se `code > appVersion()` e existir `apk`, mostra o portão em tela cheia (`updGate`) e grava a versão em `athos.upd`. `updateDownload` baixa para `cache/update/ATHOS.apk.part` e renomeia (`MainActivity.java:727-780`). `updateInstall` abre o instalador via `ApkProvider`.

### 4.2 O que impede um APK trocado

| Camada | Estado |
|---|---|
| Origem do download | **Forte.** Só `https` e só os dois `github.io` (`:59-61`), com `setInstanceFollowRedirects(false)` e conferência de cada destino (`:738-752`) |
| Quem instala | **Forte.** O Android recusa um APK com **assinatura diferente** do instalado. O APK publicado tem v2 e v3 válidos (seção 5) |
| Entrega ao instalador | **Forte.** `ApkProvider` não é exportado e só abre arquivos concedidos (`AndroidManifest.xml:39-40`) |
| Integridade do arquivo | **Fraca, mas coberta pela assinatura.** Só confere `got >= 100000` (`:768`). Não compara `got` com `Content-Length` (lido em `:753`) e não há `sha256` (2/9 S21) |
| Versão | O Android bloqueia instalar `versionCode` menor, mas **não confere** se o APK baixado tem o `code` do `versao.json` |
| Fonte do `versao.json` | Sem assinatura. Quem controlar um dos dois repositórios consegue **bloquear** o app com um `code` alto e `apk` quebrado (ver U2), mas não instalar código próprio (a chave `.jks` é do Higo) |

### 4.3 Download que cai no meio

- A conexão que cai levanta exceção, o `catch` apaga o `.part` e avisa (`:772-774`), e a JS mostra "Não deu para baixar" com o botão "Atualizar agora" (MEDIDO, U3). **Não retoma** de onde parou: recomeça do zero (o APK tem 686 KB, então o custo é pequeno).
- Se o servidor encerrar **limpo** (EOF sem erro) com mais de 100 KB, o Java aceita o arquivo cortado. O instalador do Android então recusa ("pacote inválido") e a JS oferece "Baixar de novo" (MEDIDO: U4 mostra os botões "Instalar" e "Baixar de novo"). Não há como saber se isso ocorre com o GitHub Pages; DOCUMENTADO MAS NÃO VERIFICADO.
- Se o app for fechado durante o download, a thread morre junto. Sem serviço, sem retomada.

### 4.4 O beco sem saída (MEDIDO, U1 a U6, harness fiel ao `update_block.js` real)

| Cenário | Resultado |
|---|---|
| **U1** `versao.json` com `code` 50 e `apk` válido | Portão em tela cheia, botão único "Atualizar agora", **sem botão de fechar** |
| **U2** clica "Atualizar agora" e o nativo **nunca responde** | Tela em "Baixando… 0%", **sem nenhum botão**, igual 8 s depois. Sem prazo de espera na JS |
| **U3** o nativo devolve erro | "Não deu para baixar", botão "Atualizar agora" volta |
| **U4** baixa e instala | "Pronto", botões "Instalar" e "Baixar de novo" |
| **U5** sem internet na próxima abertura, com `athos.upd` salvo (code 50) | **Portão aparece** (com o app inteiro por baixo bloqueado). Dá para tentar baixar, mas sem internet falha |
| **U6** `code:"50"` (texto) | Portão (o `>` do JS converte). OK |
| **U6** `code:99999` com `apk:"http://evil.example/x.apk"` | **Portão aparece** (a JS não valida o host); o Java recusa a URL calado (`:729`) e a tela trava no U2 |
| **U6** sem `apk`, `code:-1`, texto que não é JSON | Sem portão (correto) |

**Por que o U2 acontece de verdade (VERIFICADO):** `updateDownload` começa com `if (updBusy || !okUpdateUrl(url)) return;` (`MainActivity.java:729`). Nenhum dos dois ramos chama `androidUpd('error', ...)`. A JS já passou para `UPD.state='down'` antes de chamar o nativo (`update_block.js:42`). O gatilho realista é um **erro de publicação** no `versao.json` (digitar `apk` com `http:`, outro domínio, um espaço). Os dois repositórios têm `apk` diferente (CLAUDE.md, "Como publicar"): uma troca entre eles ainda passa pela lista, mas uma digitação errada não.

**U5 e a regra do Higo:** a atualização é obrigatória por decisão dele. Sem rede, a pessoa fica sem poder nem registrar treino. Pergunto na seção 9 se isso é intencional.

---

## 5. Manifesto (`AndroidManifest.xml`) e APK publicado

### 5.1 Permissões pedidas contra usadas (VERIFICADO)

| Permissão | Quem usa | Veredito |
|---|---|---|
| `VIBRATE` | `Bridge.vibrate`, `Notif` | usada |
| `INTERNET` | `http`, `AthosJob`, WebView | usada |
| `ACCESS_FINE/COARSE_LOCATION` | `RunService` | usada |
| `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_LOCATION` | `RunService` (tipo `location`) | usadas; a segunda é exigida no Android 14 (target 34) |
| `POST_NOTIFICATIONS` | `Notif` (Android 13+) | usada |
| `ACTIVITY_RECOGNITION` | `Steps`, `RunService` | usada |
| `REQUEST_INSTALL_PACKAGES` | `updateInstall` | usada |
| `RECEIVE_BOOT_COMPLETED` | `SuppBoot`, `setPersisted` | usada |
| `CAMERA`, `RECORD_AUDIO` | WebView (`onPermissionRequest`), captura de foto | usadas |
| `MODIFY_AUDIO_SETTINGS` | o Java não usa (`Music` só chama `dispatchMediaKeyEvent`). O WebView usa para captura de áudio | usada indiretamente (DOCUMENTADO MAS NÃO VERIFICADO) |
| `SCHEDULE_EXACT_ALARM` (até API 32), `USE_EXACT_ALARM` | `restAlarm`, `SuppReceiver` | usadas |

**Pedida e não usada: nenhuma. Usada e não pedida: nenhuma** (`aapt dump badging` do APK publicado lista as mesmas 15 permissões do manifesto, MEDIDO).

### 5.2 Demais itens

| Item | Estado | Evidência |
|---|---|---|
| `minSdkVersion` / `targetSdkVersion` | 24 / 34 | manifesto `:4`; `aapt dump badging` igual |
| `allowBackup` | `false` (bom: o `adb backup` não leva os dados; a conta é que sincroniza) | `:29` |
| Texto puro (cleartext) | Sem `usesCleartextTraffic`, sem `networkSecurityConfig`: no target 34 o padrão é **bloquear** `http` | VERIFICADO (ausência); efeito DOCUMENTADO |
| `debuggable` | Ausente (padrão falso); o `aapt dump badging` não lista `application-debuggable` | MEDIDO |
| `MainActivity` `exported=true` | Necessário (launcher). Aceita o extra `open` de qualquer app (`:163`, `:169`); a 2/9 (S19) cobre | VERIFICADO |
| `SuppBoot` `exported=true` | **Desnecessário.** O sistema entrega `BOOT_COMPLETED` e `MY_PACKAGE_REPLACED` a um receptor não exportado. Outro app pode mandar um intent explícito com essa ação e só faz o app rearmar os alarmes (inofensivo) | VERIFICADO (a exportação); a dispensa é DOCUMENTADO MAS NÃO VERIFICADO |
| `MediaListener` | `exported=false` com `BIND_NOTIFICATION_LISTENER_SERVICE`: o sistema consegue ligar, só ele | VERIFICADO |
| `ApkProvider` | `exported=false`, `grantUriPermissions=true` | VERIFICADO |
| `launchMode` | `singleTask`; `onNewIntent` repassa o extra `open` (`:167-171`) | VERIFICADO |
| Android 15 (target 35) | Fora de escopo agora: com target 35 o `onBackPressed` deixa de ser chamado por padrão (voltar preditivo) e a barra de status fica "de ponta a ponta". Anotar para o dia em que subir o `targetSdk` | DOCUMENTADO MAS NÃO VERIFICADO |

### 5.3 O APK publicado (MEDIDO, sem rodar o build)

- **Tamanho:** 686.580 bytes. Maiores partes: `index.html` 584.060 (196.362 comprimido), `zxing.min.js` 336.008, `leaflet.js` 147.552, `supabase.js` 110.797, `classes.dex` 71.056. 32 entradas.
- **Assinatura:** `apksigner verify`: **v2 e v3 válidos**, 1 assinante, `CN=Higo, O=Ficha, C=BR`, RSA 2048, certificado SHA-256 `767ae12c…aebef`. O v1 aparece como não verificado (as entradas `META-INF/FICHA.*` estão no arquivo; com `minSdk` 24 o v2 basta). Sem efeito prático.
- **Confere com o código:** o `assets/index.html` dentro do APK tem o **mesmo SHA-256** do `projeto/android/assets/index.html` do repositório (depois de trocar CRLF por LF, porque o Windows converte na cópia de trabalho; no Git está com LF). `classes.dex` contém os nomes `stepsGet`, `suppSet`, `keepAwake`, `saveFile`, `updateDownload`, `restAlarm`, `SuppBoot` e `AthosJob`. `versionCode` 49 e `versionName` 2.5.12.
- **A versão está escrita em 3 lugares à mão:** `AndroidManifest.xml:3`, `MainActivity.java:96` (User-Agent) e o `versao.json`. Hoje batem. Nada obriga a continuar batendo.

---

## 6. Desempenho e bateria

| Item | Estado |
|---|---|
| `WakeLock` | AUSENTE (nenhum). A gravação depende do GPS manter a CPU acordada. O `tick` de 1 s do `RunService` usa `Handler.postDelayed`, que **para** se a CPU dormir. Não medido |
| GPS | 1 Hz fixo, `minDistance 0` (`RunService.java:87`); desliga no `stop` e no `onDestroy` (`:329`). Sem modo econômico |
| `AthosJob` | 96 execuções por dia, mesmo sem rede (VERIFICADO: sem `setRequiredNetworkType`). Cada uma: leitura do sensor (até 2 s), 4 tarefas, e uma chamada HTTP se estiver logado. Custo de bateria **não medido** |
| Standby/Doze | O app que a pessoa não abre cai em faixas de "standby" do Android: o job periódico pode ser adiado por horas. Mensagens do chat e curtidas chegam atrasadas. DOCUMENTADO MAS NÃO VERIFICADO. Não há notificação por servidor (FCM) |
| `RunService.tick` | A cada 1 s: monta notificação a cada 5 s e **grava o arquivo inteiro a cada 15 s** (`:114-115`), na thread principal, com `fsync` (`:296`) |
| Estimativa de escrita da corrida | ESTIMADO (1 ponto por segundo, formato real de `full()`, `RunService.java:279-289`): 1 h = 3.600 pontos, arquivo de ~207 KB, 240 gravações, **~24 MB** no total; **3 h = 10.800 pontos, ~630 KB, 720 gravações, ~221 MB** |
| `Music.state` | A cada 2 s com o app visível (duas vezes na corrida); a foto da capa só é refeita quando a música muda (`Music.java:83-93`). OK |
| Memória | `pts` cresce sem limite (`RunService.java:50`): 10.800 pontos são pequenos. OK |
| Timers da JS que chamam a ponte | `restAlarm` a cada 500 ms (só olha uma variável), `notifState` a cada 60 s, `stepsGet` a cada 120 s, `musicState` a cada 2 s |

**Deriva do relógio da corrida (achado 2):** `tick` faz `elapsed += 1` e só **depois** chama `postDelayed(this, 1000)`. Cada volta dura 1000 ms mais o tempo do corpo mais a latência do Handler. A cada 5 s ainda há uma chamada de notificação, e a cada 15 s a gravação com `fsync` (dezenas de milissegundos). **Premissa:** 3 ms por volta, 5 ms por notificação, 50 ms por gravação, dá cerca de 110 ms de atraso a cada 15 s, ou **0,7% (26 s por hora)**. O número real depende do aparelho e **não foi medido**. A JS salva `elapsed` e `moving` do nativo (`run_block.js:188`) e usa `st.moving` no ritmo (`:161`), mas o JSON também traz `start` e `end` com o relógio real. Por isso a correção é simples (proposta A2).

---

## 7. Build do APK

### 7.1 O que o `build_apk.sh` precisa (VERIFICADO) e o que existe nesta máquina (MEDIDO)

| Ferramenta | O script usa | Nesta máquina (Windows do Higo) |
|---|---|---|
| `bash`, `python3` | sim | Git Bash existe; `python3` **não** (só `python`) |
| `aapt`, `zipalign`, `apksigner` | sim | existem no Android SDK `build-tools` 35.0.0 e 36.0.0 (`AppData\Local\Android\Sdk`) |
| `dalvik-exchange` | sim (pacote Debian) | **não existe no Windows**; o equivalente é o `d8` (`d8.bat` nos build-tools) |
| `javac` | sim | existe no JBR do Android Studio (Java 25) |
| `sdk/android.jar` (API 34) | sim, baixar de um repositório externo | **a pasta `projeto/sdk/` não existe**; o SDK tem `platforms/android-37.0/android.jar` |
| `ficha.jks` e `ATHOS_KS_PASS` | sim | com o Higo (não procurei, de propósito) |

Nesta máquina existem ainda o **emulador** e um dispositivo virtual pronto (`Medium_Phone`, API 37), o que a documentação diz não ter ("No Windows é preciso instalar o Android build-tools e o JDK", CLAUDE.md): **já está tudo instalado**, falta só um script para Windows.

### 7.2 Defeitos do script (VERIFICADO / MEDIDO)

1. **O `javac` do `build_apk.sh:12` compila só `src/br/higo/ficha/*.java`.** O CLAUDE.md (passo 2) inclui `gen/br/higo/ficha/R.java`. O código usa `R.drawable.ic_stat` (`Notif.java`, `RunService.java`, `SuppReceiver.java`). **MEDIDO** num teste de 2 arquivos (`A.java` usando `R.drawable.ic_stat` e `gen/.../R.java`): sem o `R.java`, `javac` responde `error: package R does not exist`; com o `R.java`, compila. Ou seja, **o script como está falha** (não rodei o build do app, por regra desta sessão).
2. O `aapt package` do script não tem o `-m` que o CLAUDE.md tem. Sem `-m` o `R.java` pode sair fora da pasta do pacote. Efeito **não testado**.
3. **Não existe `.gitignore`** (MEDIDO: nenhum arquivo, `git ls-files` sem `.jks` hoje). O README manda colocar `ficha.jks` "nesta pasta" (`projeto/`), e a pasta `projeto/android/build/` e `gen/` nascem do script. Um `git add -A` leva a chave e os binários. O histórico atual está limpo (nenhum `.jks`, `.keystore`, `.pem`, `.env` em qualquer commit, MEDIDO em `git log --all`).
4. **O APK entra no Git a cada versão:** 36 commits tocaram `ATHOS.apk`; o pacote do repositório já tem 15,7 MiB. Em dois repositórios. Não é problema agora; vira em uns 100 releases. P3.
5. A versão é escrita à mão em 3 lugares (seção 5.3).
6. O CLAUDE.md fala em "Também existe o `build_apk.sh`" sem avisar que ele não funciona como está.

### 7.3 O que falta para reproduzir

Um `build_apk.ps1` (PowerShell) com os mesmos passos do CLAUDE.md, usando `aapt.exe`, `d8.bat` (no lugar do `dalvik-exchange`), `zipalign.exe` e `apksigner.bat` do `build-tools\36.0.0`, o `android.jar` da plataforma 37 (ou o 34 baixado), `-m` no `aapt`, `R.java` no `javac`, a versão lida do manifesto, um `.gitignore`, e uma verificação final (`apksigner verify` + conferir `versionCode`). Em seguida, um teste: montar o APK a partir do commit `83ec30d` e comparar `classes.dex` e `assets/index.html` com o publicado (o `index.html` já bate; o `classes.dex` depende do compilador e provavelmente muda byte a byte; compare o conteúdo com `dexdump`). **Não rodei** (regra da sessão). Proposta A5.

---

## 8. O que aparece no código e eu **não** considero problema

- `Bridge.http` rodar em thread própria (a ponte não bloqueia a tela na rede).
- `RunService` ser `START_NOT_STICKY` (a recuperação por arquivo é o que importa, e a JS pergunta ao usuário).
- O `AthosJob` checar `MainActivity.visible` para não notificar com o app aberto.
- `Notif.schedule` conferir se o job já existe: evita duplicar (o efeito colateral é que **mudar** os parâmetros do job não vale para quem já tem o job agendado; proposta A6 trata).
- Guardar o `dev_key` do aparelho em `SharedPreferences` privado e gerar com `SecureRandom` (256 bits, `Notif.java:88-100`).
- A chave pública (`sb_publishable_…`) no Java: é a chave anônima do Supabase, feita para ir no app.

---

## 9. Pendências que dependem do Higo (e por quê)

1. **Autorizar um teste no emulador.** Esta sessão proibia compilar, então 6 itens ficaram só com a mecânica provada e a magnitude estimada (deriva do relógio, `fsync` da corrida, congelamento do `stepsGet`, custo do job, efeito do `onRenderProcessGone`, `uiMode`). O emulador `Medium_Phone` (API 37) já existe nesta máquina. O que eu preciso: **o OK para compilar um APK de teste (sem assinar com a sua chave, só `debug`, em pasta temporária, sem publicar) e rodar no emulador.** É a sessão 6/9 (sugerida abaixo).
2. **Decidir o portão obrigatório sem internet.** Hoje, com a atualização pendente e sem rede, o app inteiro fica bloqueado (U5). É decisão de produto: manter assim, ou dar um "Agora não" por alguns dias, ou permitir só registrar treino. Eu não mudo isso sem você dizer.
3. **Marca e modelo do seu celular** (para a lista de fabricantes que matam o app em segundo plano). Só importa se o lembrete de suplemento ou de descanso falhar no seu aparelho. Pode esperar o teste.

**Não há SQL, nem chave, nem publicação pendente nesta auditoria.** Os arquivos do repositório que mudariam estão listados em cada proposta.

---

## 10. Propostas

Formato: problema, como funcionaria, benefício, complexidade, arquivos, dependências, riscos, SQL / Android nativo / site (PWA), como testar, prioridade.

### A1: Tratar o WebView morto e isolar a gravação — **P1**
- **Problema:** WebView morto derruba o app e a gravação de corrida (achado 1).
- **Como:** em `MainActivity`, `onRenderProcessGone` devolvendo `true`, recriar o `WebView`, recarregar `index.html` e, se `RunService.inst != null`, deixar a JS reabrir a corrida (já existe, `run_block.js:241`). Em separado, gravar o `run_active.json` a cada 5 s, não 15 s, depois de resolver A7.
- **Benefício:** o app não fecha quando o Chromium é morto por falta de memória; a gravação segue.
- **Complexidade:** baixa (~25 linhas Java). Isolar o `RunService` em outro processo (`android:process=":run"`) é maior e quebra a ponte estática `RunService.inst`; **não recomendo agora**.
- **Arquivos:** `MainActivity.java`.
- **Dependências:** nenhuma. **Riscos:** recarregar o WebView perde a tela atual (o estado está salvo em arquivo). **SQL:** não. **Android nativo:** sim (APK novo). **Site/PWA:** não.
- **Testar:** emulador: matar o processo "sandboxed" do WebView (`adb shell ps | findstr sandboxed`, depois `adb shell kill <pid>`) durante uma corrida falsa (GPS do emulador) e ver se o app e a gravação continuam. Hoje (sem a correção) é a medição que falta.

### A2: Tempo da corrida pelo relógio — **P1**
- **Problema:** deriva do relógio (achado 2).
- **Como:** guardar `lastTickMs`; em cada `tick`, `dt = now - lastTickMs` e somar `dt/1000.0` (não `1`) a `elapsed` e, quando não estiver parado, a `moving`. Isso acompanha atrasos do Handler, do `fsync` e do sono da CPU. Limitar `dt` a 10 s por tick para não somar o tempo em que o aparelho dormiu com a gravação pausada.
- **Benefício:** tempo e ritmo corretos mesmo com a tela bloqueada.
- **Complexidade:** baixa (~8 linhas). **Arquivos:** `RunService.java` (`:104-119`, `:302-309` pausa e retomada).
- **Dependências:** nenhuma. **Riscos:** mudar o cálculo muda o número exibido em corridas antigas? Não: elas já estão gravadas. **SQL:** não. **Android nativo:** sim. **Site/PWA:** não.
- **Testar:** emulador com GPS simulado por 20 min, comparar `elapsed` e `end - start` (hoje, medir a deriva real; depois da correção, a diferença deve ser menor que 1 s).

### A3: Gravação nativa confirmável e leitura que distingue "vazio" de "quebrado" — **P1**
- **Problema:** falha de escrita invisível (achado 3), e o `null` de `getItem` esconde erro.
- **Como:** `setItem` devolver `boolean` (e `false` se algo falhar, inclusive `rename`); `lsSet` (via `build_html.py`) avisar com `toast` ("Não consegui salvar no aparelho") **uma vez por sessão** e acionar o `store` para manter o dado pendente. `getItem` devolver um marcador (por exemplo a string `"\u0000ERR"`) quando o arquivo existe e não pode ser lido; a JS trata como C8 (não apagar a nuvem, usar o `.bak`). Guardar uma cópia `.bak` do último arquivo bom antes de cada troca.
- **Benefício:** acaba o "salvou" falso e dá uma segunda chance contra arquivo corrompido (liga com C8 e C10 da 1/9).
- **Complexidade:** média (Java ~30 linhas, JS ~20 linhas e o build). **Arquivos:** `MainActivity.java` (`:325-343`), `build_html.py:13-19`, `app_base.html` (`lsGet`, `lsSet`, `store`), e o conserto do C8 (1/9).
- **Dependências:** nenhuma; o conserto da 1/9 usa a mesma ideia. **Riscos:** o aviso pode aparecer demais se o disco estiver cheio: limitar a 1 por sessão. **SQL:** não. **Android nativo:** sim. **Site/PWA:** pouco (o ramo `localStorage` já tem o `QuotaExceededError` para capturar).
- **Testar:** harness da 4/9: casos A1 e C8 (hoje "conhecido"); passar a exigir. No emulador: encher o armazenamento (`fallocate`) e ver o aviso.

### A4: Portão de atualização sem beco sem saída — **P1**
- **Problema:** "Baixando… 0%" para sempre (achado 4) e download sem conferência de tamanho.
- **Como:** (1) o Java sempre responde: `updateDownload` chama `androidUpd('error','url negada')` e `androidUpd('error','download em andamento')` nos dois `return` (`:729`); (2) a JS tem prazo: se não receber `progress`, `done` ou `error` em 30 s, volta ao estado `error` com o botão; (3) comparar `got` com `total` quando `total > 0` e recusar se diferirem; (4) a JS só mostra o portão se o `apk` do `versao.json` passar pela mesma regra do `okUpdateUrl` (evita travar por `apk` quebrado, já que o app antigo não poderia baixar). (5) Opcional: `sha256` no `versao.json` (2/9 S21), que também cobre o download cortado.
- **Benefício:** uma digitação errada no `versao.json` deixa de trancar todo mundo.
- **Complexidade:** baixa (~15 linhas Java, ~10 linhas JS). **Arquivos:** `MainActivity.java:727-780`, `update_block.js`, e o passo "Como publicar" (conferir o `apk` com `curl -I`).
- **Dependências:** os itens 1 e 3 só valem para quem instalar o APK novo; os apps antigos continuam com o risco. Por isso o passo de publicação deve **conferir** o `versao.json` (HEAD no `apk`) antes de subir o `code`. **Riscos:** nenhum relevante. **SQL:** não. **Android nativo:** sim. **Site/PWA:** sim (o `update_block.js` só vale no APK).
- **Testar:** harness: U2 deve passar de "preso" para "erro com botão em 30 s". No emulador: `versao.json` com `apk` apontando para `http://`.

### A5: `.gitignore`, build reprodutível no Windows e documentação — **P1**
- **Problema:** achado 5.
- **Como:** (1) `.gitignore` com `*.jks`, `*.keystore`, `projeto/android/build/`, `projeto/android/gen/`, `projeto/sdk/`, `.env`; (2) `build_apk.ps1` (seção 7.3) e corrigir o `build_apk.sh` (`R.java` no `javac`, `-m` no `aapt`); (3) ler a versão do manifesto e gerar o User-Agent a partir dela (o `build_html.py` ou o script troca `ATHOS/x.y.z` no `MainActivity.java`, ou a JS lê `appVersionName`); (4) corrigir o CLAUDE.md e o README ("já está instalado no Windows do Higo", comandos novos).
- **Benefício:** protege a chave, e qualquer sessão futura consegue gerar o APK; o risco de assinar com a chave errada é menor porque o script confere o certificado (`767ae12c…`) antes de entregar.
- **Complexidade:** média (um script de ~40 linhas). **Arquivos:** `.gitignore` (novo), `projeto/build_apk.ps1` (novo), `projeto/build_apk.sh`, `CLAUDE.md`, `projeto/README.md`.
- **Dependências:** a chave `.jks` e a senha continuam com o Higo (o script lê `ATHOS_KS_PASS` do ambiente, nunca do chat). **Riscos:** gerar um APK com chave de teste por engano: o script recusa se o certificado não for o esperado. **SQL:** não. **Android nativo:** não. **Site/PWA:** não.
- **Testar:** com a autorização da seção 9: gerar um APK **de teste** (assinado com uma chave `debug` temporária) a partir de `83ec30d` e comparar o `classes.dex` por `dexdump` com o publicado.

### A6: Job com restrições e separação lembretes × social — **P2**
- **Problema:** 96 execuções por dia sem rede (achado 6).
- **Como:** dois jobs: um **local** (passos e lembretes, sem rede) e um **social** com `setRequiredNetworkType(NETWORK_TYPE_ANY)`. Mudar o `JOB_ID` obriga o `Notif.schedule` a recriar (hoje ele não troca um job existente, `Notif.java:82`). Documentar que, sem FCM, o chat do app fechado chega com o atraso do Android (padrão de 15 min até horas).
- **Benefício:** menos acordadas sem rede. **Complexidade:** baixa. **Arquivos:** `Notif.java`, `AthosJob.java`.
- **Dependências:** a notificação por servidor (FCM + Edge Function) é um **projeto maior**, com SQL e Edge Function, e exige conta do Firebase; **não** proponho agora. **Riscos:** o job social pode atrasar ainda mais quando a rede cai. **SQL:** não. **Android nativo:** sim. **Site/PWA:** não.
- **Testar:** emulador com modo avião: `adb shell dumpsys jobscheduler` mostra o job pendente sem rodar; depois ligar a rede e ver rodar.

### A7: Gravação da corrida em fila e sem reescrever tudo — **P2**
- **Problema:** achado 7. **Como:** gravar os pontos novos em modo "anexar" (um arquivo `run_active.pts` com uma linha por ponto) e o cabeçalho (distância, tempo, parciais) num arquivo pequeno; fazer isso numa thread de fundo (`HandlerThread`), nunca na principal; `fsync` a cada 15 s só do que mudou. A recuperação junta os dois.
- **Benefício:** escrita de 221 MB para uns 3 MB em 3 h (**ESTIMADO**), e a thread principal livre. **Complexidade:** média. **Arquivos:** `RunService.java:104-119`, `:279-300`, `MainActivity.getRecovered`, `run_block.js:205`.
- **Dependências:** A2 (mesmo `tick`). **Riscos:** arquivo de pontos cortado no meio de uma linha: ignorar a última linha incompleta. **SQL:** não. **Android nativo:** sim. **Site/PWA:** não.
- **Testar:** emulador com GPS por 30 min e `adb shell stat` do tamanho; matar o processo e conferir a recuperação.

### A8: `stepsGet` sem travar e passos por dia certo — **P2**
- **Problema:** achado 8 e a nota 4 da seção 2.2.
- **Como:** `stepsGet` devolver o que está em `SharedPreferences` na hora e disparar a leitura do sensor em outra thread (a JS recebe a atualização por `window.stepsUpdated`); gravar o contador bruto com a hora (`st_last`, `st_last_t`) e, se a leitura atravessar a meia-noite, repartir a diferença entre os dois dias na proporção do tempo; não descartar silenciosamente (guardar `st_lost`).
- **Benefício:** nada de travar 2 s, e passos no dia certo. **Complexidade:** média. **Arquivos:** `Steps.java`, `MainActivity.java:536`, `step_block.js`.
- **Dependências:** nenhuma. **Riscos:** a repartição é aproximada. **SQL:** não. **Android nativo:** sim. **Site/PWA:** só a JS (`step_block.js` já ignora no site).
- **Testar:** harness: `stepsGet` com `hang` não pode mais gerar tarefa longa (hoje 2001 ms, B1). No emulador: sensor virtual de passos.

### A9: Suplementos por horário — **P2**
- **Problema:** achado 9. **Como:** a chave de "tomado" vira `id@HH:MM` no nativo (`supp_done_<id>@<hora>`) e na JS; o `SuppReceiver` passa a hora no extra do alarme; `doneToday` confere `id@hora`. O macro só entra na refeição **uma vez por horário**. Também registrar `TIME_SET` e `TIMEZONE_CHANGED` no `SuppBoot` para rearmar.
- **Benefício:** quem toma o mesmo suplemento duas vezes recebe os dois lembretes. **Complexidade:** média (mexe no modelo de dados da JS). **Arquivos:** `SuppReceiver.java`, `MainActivity.suppSet`, `supp_block.js`, `AndroidManifest.xml` (filtros novos).
- **Dependências:** **decisão do Higo** sobre o modelo (por horário ou por dia): CLAUDE.md diz "Sem recomendar dose", e nada sobre repetição. **Riscos:** dados antigos marcados por dia: tratar `id` sem hora como "todos os horários". **SQL:** não. **Android nativo:** sim. **Site/PWA:** sim (a JS é a mesma).
- **Testar:** emulador: alarme às 08:00 e 08:02; marcar o primeiro; o segundo deve tocar.

### A10: Ponte `http` com limite e prazo — **P2**
- **Problema:** achado 10. **Como:** (a) allowlist de hosts (2/9 S12); (b) limite de 2 MB na resposta (`readAll`) e erro `status:-2` se passar; (c) um `ExecutorService` com 4 threads no lugar de uma `Thread` por chamada; (d) a JS (`nativeHttp`, `ai_block.js:10`) cancela a promessa em 170 s (o Java já corta em 150 s) e responde `{status:-1}`; (e) `c.disconnect()` em `finally`.
- **Benefício:** nenhuma chamada fica pendurada, memória limitada. **Complexidade:** baixa. **Arquivos:** `MainActivity.java:384-417`, `ai_block.js:9-10`.
- **Dependências:** S12 da 2/9. **Riscos:** foto grande no `http` (a IA recebe imagem em base64 no corpo, não na resposta; a resposta é texto). **SQL:** não. **Android nativo:** sim. **Site/PWA:** pouco.
- **Testar:** harness: `androidHttpDone` nunca chamado → a promessa resolve em 170 s com erro.

### A11: Pacote de ajustes pequenos — **P3**
Cada item é independente; fazer junto de qualquer APK novo.
1. `SuppBoot` com `exported=false` (`AndroidManifest.xml:44`).
2. `uiMode` no `configChanges` e `onConfigurationChanged` chamando `window.androidTheme()` (evita o recarregamento no meio do treino, seção 2.2 item 6).
3. Ids de notificação sem sobreposição: separar as faixas (comentário 7200-7299 com `% 100`, recorde 7600-7649, suplemento 7300-7555 sem outras faixas por cima, mensagens por hash de 2.048 posições) e `PendingIntent` com código `conv.hashCode()`.
4. `shareImage`: trocar `toast&&0` por `window.androidShareFail&&window.androidShareFail()` e definir a função na JS (`toast('Não consegui compartilhar')`) (MEDIDO B2).
5. `getItem`/`setItem` com `key == null` retornando cedo (`MainActivity.java:326,333`).
6. `onPermissionRequest`: negar o pedido antigo antes de guardar o novo (`:137`).
7. `RunService.starting` com prazo: se em 8 s o serviço não subiu, voltar a `false` (`MainActivity.runStart`).
8. Parar de chamar `musicState` a cada 2 s quando a permissão não foi dada e a pessoa nunca abriu a música (`music_block.js:40,111`); e pôr o `try` em volta do `isDark` e do `notifAllowed` (`settings_block.js:19`, `notif_block.js:97`).
9. `Log.w` (com marcador `ATHOS`) nos `catch` que hoje são `{ }` mais importantes: `setItem`, `save` da corrida, `scheduleAll`, `updateDownload`.
10. Calcular o User-Agent da versão do manifesto (ver A5).
- **Complexidade:** baixa. **Arquivos:** os citados. **Dependências:** nenhuma. **Riscos:** baixos. **SQL:** não. **Android nativo:** sim (APK novo). **Site/PWA:** itens 4, 8 e 10 tocam a JS.
- **Testar:** a bateria da 4/9 mais a matriz do Apêndice A (passar a exigir 0 combinações com erro).

### A12: Rotina de teste no emulador — **P1 (processo)**
- **Problema:** nada do que depende de aparelho tem teste.
- **Como:** com o OK da seção 9: `build_apk.ps1` em modo `-Debug` (chave temporária, sem publicar), instalar no `Medium_Phone` com `adb install`, e um roteiro em `adb shell` + `uiautomator`/Playwright-no-WebView (via `chrome://inspect` remoto) para: corrida com GPS simulado (`adb emu geo fix`), mata-processo, modo avião, sensor de passos virtual, alarmes (`adb shell dumpsys alarm`), job (`dumpsys jobscheduler`), `uiMode` (`adb shell cmd uimode night yes`), e a falha de download.
- **Benefício:** transforma os 6 itens "ESTIMADO/DOCUMENTADO" em medidos. **Complexidade:** média. **Arquivos:** `projeto/tests-android/` (novo). **Dependências:** A5. **Riscos:** o emulador não reproduz fabricante nem Doze real. **SQL:** não. **Android nativo:** usa. **Site/PWA:** não.
- **Testar:** o próprio roteiro.

---

## 11. Ordem sugerida

1. **A5** (`.gitignore` + build reprodutível): protege a chave e libera o resto.
2. **A12** (rotina de emulador): mede A1, A2, A7, A8 e A6 antes de mexer.
3. **A4, A3, A2, A1** num único APK 2.5.13 (todos P1, todos pequenos, todos no Java e no `update_block.js`/`build_html.py`).
4. **A6, A7, A8, A10** num APK seguinte; **A9** depois da decisão do Higo.
5. **A11** junto de qualquer APK.

Toda mudança visível pede o aviso de novidades e o tutorial (`tour_block.js`); A3 (aviso de falha ao salvar) e A4 (mensagens do portão) são visíveis.

---

## Apêndice A: harness (Playwright, ponte falsa)

Para reproduzir: numa pasta temporária, `npm i playwright-core@1.49`; salvar os 3 arquivos abaixo; `set ASSETS=<projeto>/android/assets` (sem `/` no final). O Chrome fica em `C:/Program Files/Google/Chrome/Application/chrome.exe` (ajustar em `lib.js`).

- `node matrix.js`: as 176 combinações (146 s).
- `node scen2.js`: chamadas por minuto (D, D2) e portão de atualização (U1 a U4, U6), ~90 s. (O bloco A3b desse arquivo e os blocos A2, A3 e D do `scen.js` usavam um gancho e um contador com defeito e **não valem**; foram refeitos em `a2.js`, `a3.js` e no `scen2.js`.)
- `node scen.js`: **só valem** os blocos A1, A1b, B1 (`stepsGet` lento), B2 (`toast&&0`) e C (callbacks com lixo).
- `node a2.js` (escritas de um treino), `node a3.js` (1 ano de dados) e `node u5.js` (portão offline): no fim deste apêndice.

`lib.js`:

```js
// Harness 5/9: build Android (android/assets/index.html) com window.Android falso que falha de forma configuravel.
const { chromium } = require('playwright-core');
const http = require('http'), fs = require('fs'), path = require('path');
const WEB = path.resolve(process.env.ASSETS);
const SB = 'https://shvphmajljvlnqlhryfw.supabase.co';
const UID = '11111111-1111-4111-8111-111111111111';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.woff2': 'font/woff2' };
let VERSAO = null; // corpo de versao.json simulado
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(WEB, p); if (!f.startsWith(WEB) || !fs.existsSync(f)) { r.writeHead(404); return r.end() }
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
});
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const JWT = b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ sub: UID, role: 'authenticated', exp: 4102444800 }) + '.sig';
const USER = { id: UID, aud: 'authenticated', role: 'authenticated', email: 'teste@exemplo.com', user_metadata: { name: 'Teste' }, app_metadata: {}, created_at: '2026-01-01T00:00:00Z' };
const SESSION = { access_token: JWT, token_type: 'bearer', expires_in: 3600, expires_at: 4102444800, refresh_token: 'r', user: USER };
const goodProfile = () => ({ kind: 'profile', ts: 0, name: 'Higo', age: 30, weight: 80, height: 178, rest: 90, templates: [{ id: 't1', name: 'Ficha A', exercises: [{ name: 'Supino reto (barra)', group: 'Peito', type: 'w', sets: 2, reps: '8' }] }], customFoods: [], customEx: [], plan: null });

async function route(ctx, cloud) {
  await ctx.route(SB + '/**', async rt => {
    const req = rt.request(), u = new URL(req.url()), m = req.method();
    const json = (b, s = 200, h = {}) => rt.fulfill({ status: s, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', ...h }, body: JSON.stringify(b) });
    if (m === 'OPTIONS') return rt.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
    if (u.pathname.startsWith('/auth/v1/user')) return json(USER);
    if (u.pathname.startsWith('/auth/v1/token')) return json(SESSION);
    if (u.pathname === '/rest/v1/user_data') {
      if (m === 'GET') return json([...cloud.rows.values()]);
      if (m === 'POST') { for (const r of [].concat(JSON.parse(req.postData() || '[]'))) cloud.rows.set(r.key, { ...r, updated_at: new Date().toISOString() }); return json([], 201) }
    }
    if (u.pathname.startsWith('/rest/v1/rpc')) return json(null);
    if (u.pathname.startsWith('/rest/v1')) return m === 'GET' || m === 'HEAD' ? json([], 200, { 'content-range': '0-0/0' }) : json([], 201);
    return json({}, 200);
  });
  // versao.json simulado (os dois enderecos)
  await ctx.route(/(athos-app|higolirio579-glitch)\.github\.io\/.*versao\.json/, rt => VERSAO == null ? rt.abort('internetdisconnected') : rt.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: typeof VERSAO === 'string' ? VERSAO : JSON.stringify(VERSAO) }));
}

// faults: { metodo: 'throw'|'null'|'undef'|'lixo'|'empty'|'num'|'hang' }  ret: { metodo: valor } sobrescreve o retorno bom
async function device(browser, o = {}) {
  const ctx = await browser.newContext({ viewport: { width: 400, height: 800 } });
  const cloud = { rows: new Map([['profile', { key: 'profile', data: goodProfile(), deleted: false, updated_at: '2026-12-01T12:00:00.000Z' }]]) };
  await route(ctx, cloud);
  await ctx.addInitScript(([sess, o]) => {
    if (sessionStorage.getItem('seeded')) return; sessionStorage.setItem('seeded', '1');
    localStorage.setItem('sb-shvphmajljvlnqlhryfw-auth-token', sess);
    localStorage.setItem('athos.tour', '2'); localStorage.setItem('athos.news', '2.5.12'); localStorage.setItem('athos.termsOk', '2026-10');
    for (const k in (o.ls || {})) localStorage.setItem(k, o.ls[k]);
    const st = window.__store = Object.assign({}, o.store || {}); const calls = window.__calls = {}; const log = window.__log = [];
    const OK = {
      getItem: k => (k in st ? st[k] : null), setItem: (k, v) => { if (v == null) delete st[k]; else st[k] = v }, isDark: () => false, keepAwake() { }, vibrate() { }, saveFile() { }, http() { },
      runPermissions: id => { setTimeout(() => window.androidPermDone && window.androidPermDone(id, { loc: true, fine: true, steps: true, notif: true }), 0) },
      gpsOn: () => true, openLocationSettings() { }, runStart: () => true, runActive: () => false, runState: () => '{"active":false}', runPause() { }, runResume() { }, runVoice() { }, runStop: () => null, runRecovered: () => null, runClear() { },
      notifAllowed: () => true, notifPermission() { }, stepsGet: () => '{"perm":true,"sensor":true,"days":{}}', stepsAsk() { }, suppSet() { }, suppPending: () => '[]', notifState() { }, notifKey: () => 'devkey', notifResetKey() { }, notifSetAfter() { }, ppCloud() { },
      takeOpen: () => null, restAlarm() { }, restCancel() { }, shareImage() { }, appVersionName: () => '2.5.12', setBars() { }, musicState: () => '{"perm":false,"playing":false}', musicKey() { }, musicPerm() { }, appSettings() { }, openUrl() { },
      appVersion: () => 49, updateDownload() { }, updateInstall: () => 'ok'
    };
    const A = {};
    for (const n in OK) A[n] = (...a) => {
      calls[n] = (calls[n] || 0) + 1; log.push([n, Date.now(), typeof a[0] === 'string' ? a[0].slice(0, 30) : typeof a[0], typeof a[1] === 'string' ? a[1].length : typeof a[1]]);
      const f = (o.faults || {})[n];
      if (f === 'throw') throw new Error('Java exception was raised during method invocation');
      if (f === 'null') return null; if (f === 'undef') return undefined; if (f === 'lixo') return 'lixo{[';
      if (f === 'empty') return ''; if (f === 'num') return 0; if (f === 'hang') { const t = Date.now(); while (Date.now() - t < 2000); }
      if (o.ret && n in o.ret) return typeof o.ret[n] === 'function' ? o.ret[n](...a) : o.ret[n];
      if (o.hooks && o.hooks[n]) return (new Function('return ' + o.hooks[n]))()(...a);
      return OK[n](...a);
    };
    window.Android = A;
  }, [JSON.stringify(SESSION), o]);
  const page = await ctx.newPage();
  page.errors = []; page.on('pageerror', e => page.errors.push(String(e).slice(0, 160)));
  page.cloud = cloud;
  await page.goto('http://127.0.0.1:' + srv.address().port + '/index.html');
  await page.waitForFunction(() => document.getElementById('view') && document.getElementById('view').children.length, null, { timeout: 8000 }).catch(() => { });
  await page.waitForTimeout(o.settle == null ? 900 : o.settle);
  return page;
}
const act = (page, a, ds = {}) => page.evaluate(([a, ds]) => { const b = document.createElement('button'); b.dataset.act = a; Object.assign(b.dataset, ds); b.hidden = true; document.body.appendChild(b); b.click(); b.remove() }, [a, ds]);
const TABS = ['hoje', 'treino', 'dieta', 'evolucao', 'perfil'];
async function tabsOk(p) { const lens = []; for (const t of TABS) { await p.evaluate(t => { location.hash = t }, t); await p.waitForTimeout(120); lens.push(await p.evaluate(() => document.getElementById('view').innerText.trim().length)) } return lens }
const setVersao = v => { VERSAO = v };
async function start() { await new Promise(r => srv.listen(0, '127.0.0.1', r)); return chromium.launch({ executablePath: CHROME, headless: true }) }
module.exports = { device, act, tabsOk, start, setVersao, srv, UID, goodProfile };
```

`matrix.js`:

```js
// Matriz: cada metodo da ponte x tipo de falha -> o app abre e desenha as 5 abas?
const L = require('./lib');
const METHODS = ['getItem', 'setItem', 'isDark', 'keepAwake', 'vibrate', 'saveFile', 'http', 'runPermissions', 'gpsOn', 'openLocationSettings', 'runStart', 'runActive', 'runState', 'runPause', 'runResume', 'runVoice', 'runStop', 'runRecovered', 'runClear', 'notifAllowed', 'notifPermission', 'stepsGet', 'stepsAsk', 'suppSet', 'suppPending', 'notifState', 'notifKey', 'notifResetKey', 'notifSetAfter', 'ppCloud', 'takeOpen', 'restAlarm', 'restCancel', 'shareImage', 'appVersionName', 'setBars', 'musicState', 'musicKey', 'musicPerm', 'appSettings', 'openUrl', 'appVersion', 'updateDownload', 'updateInstall'];
const FAULTS = ['throw', 'null', 'lixo', 'empty'];
(async () => {
  const br = await L.start(); const t0 = Date.now();
  // baseline
  const base = await L.device(br, {}); const bl = await L.tabsOk(base); console.log('BASE erros=' + base.errors.length + ' abas=' + bl); const baseLens = bl; await base.context().close();
  const jobs = []; for (const m of METHODS) for (const f of FAULTS) jobs.push([m, f]);
  const res = []; const q = [...jobs];
  await Promise.all(Array.from({ length: 6 }, async () => { while (q.length) { const [m, f] = q.shift(); let p; try {
    p = await L.device(br, { faults: { [m]: f }, settle: 1800 }); const lens = await L.tabsOk(p); await p.waitForTimeout(500);
    const bad = lens.some((n, i) => n < 50) ; const drift = lens.some((n, i) => Math.abs(n - baseLens[i]) > 40);
    res.push({ m, f, err: [...new Set(p.errors)], lens, bad, drift });
  } catch (e) { res.push({ m, f, err: ['HARNESS ' + String(e).slice(0, 80)], lens: [], bad: true }) } finally { if (p) await p.context().close().catch(() => { }) } } }));
  const broken = res.filter(r => r.err.length || r.bad);
  console.log('combinacoes:', res.length, '| com erro de JS ou aba vazia:', broken.length, '|', ((Date.now() - t0) / 1000).toFixed(1) + 's');
  for (const r of broken.sort((a, b) => a.m < b.m ? -1 : 1)) console.log('QUEBROU', r.m, r.f, JSON.stringify(r.err.slice(0, 2)), 'abas=' + r.lens);
  const drift = res.filter(r => r.drift && !r.err.length && !r.bad);
  for (const r of drift) console.log('DIFERENTE(sem erro)', r.m, r.f, 'abas=' + r.lens);
  await br.close(); L.srv.close();
})();
```

`scen2.js`:

```js
const L = require('./lib');
const out = (id, txt) => console.log(id + ' | ' + txt);
const reset = p => p.evaluate(() => { for (const k in window.__calls) delete window.__calls[k]; window.__log.length = 0 });
(async () => {
  const br = await L.start();
  // ---- A3b: gravacao de uma mudanca pequena com 1 ano de dados
  { const day = i => { const d = new Date(Date.now() - i * 864e5); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') };
    const days = {}; for (let i = 0; i < 365; i++) days[day(i)] = { water: 2000, meals: { cafe: [{ id: 'a' + i, name: 'Ovo mexido com queijo', kcal: 250, p: 18, c: 2, f: 18, qty: 1 }], almoco: [{ id: 'c' + i, name: 'Arroz feijao frango', kcal: 700, p: 45, c: 80, f: 15, qty: 1 }], jantar: [], lanche: [] } };
    const sessions = {}; for (let i = 0; i < 200; i++) sessions['s' + i] = { id: 's' + i, date: day(i), ts: Date.now() - i * 864e5, end: Date.now() - i * 864e5 + 36e5, name: 'Ficha A', exercises: Array.from({ length: 7 }, (_, e) => ({ name: 'Exercicio ' + e, group: 'Peito', type: 'w', sets: Array.from({ length: 4 }, () => ({ kg: 60, reps: 8, rir: null, done: true })) })) };
    const v1 = JSON.stringify({ profile: L.goodProfile(), days, sessions });
    const p = await L.device(br, { store: { 'ficha.v1': v1 }, hooks: { setItem: '(k,v)=>{(window.__w=window.__w||[]).push([k,v==null?0:v.length]);if(v==null)delete window.__store[k];else window.__store[k]=v}' } });
    await p.evaluate(() => { window.__w = [] }); await L.act(p, 'restDef', { s: '120' }); await p.waitForTimeout(1500);
    out('A3b mudar o descanso padrao (1 clique) com 1 ano de dados', 'escritas nativas=' + JSON.stringify(await p.evaluate(() => window.__w)) + ` (ficha.v1 do seed=${v1.length} bytes)`); await p.context().close() }

  // ---- D: ritmo de chamadas
  for (const tab of ['hoje', 'treino']) { const p = await L.device(br, {}); await p.evaluate(t => { location.hash = t }, tab); await reset(p); const t0 = Date.now(); await p.waitForTimeout(30000);
    const c = await p.evaluate(() => window.__calls); const s = (Date.now() - t0) / 1000; const per = {}; for (const k in c) per[k] = +(c[k] * 60 / s).toFixed(1);
    out('D chamadas/min, app aberto parado na aba ' + tab, JSON.stringify(per)); await p.context().close() }
  { const st = JSON.stringify({ active: true, type: 'run', paused: false, auto: false, start: Date.now() - 60000, elapsed: 60, moving: 58, dist: 180, elev: 0, hasSteps: true, steps: 200, cad: 160, speed: 3, acc: 5, fix: true, n: 2, splits: [], pts: [[-23.5, -46.6], [-23.5001, -46.6001]] });
    const p = await L.device(br, { ret: { runActive: true, runState: st } }); await reset(p); const t0 = Date.now(); await p.waitForTimeout(20000);
    const c = await p.evaluate(() => window.__calls); const s = (Date.now() - t0) / 1000; const per = {}; for (const k in c) per[k] = +(c[k] * 60 / s).toFixed(1);
    out('D2 chamadas/min durante a gravacao de uma corrida', JSON.stringify(per) + ` | erros JS=${p.errors.length}`); await p.context().close() }

  // ---- U: portao de atualizacao
  const NEW = { code: 50, nome: '2.5.13', apk: 'https://athos-app.github.io/ATHOS.apk', notas: ['x'] };
  { L.setVersao(NEW); const p = await L.device(br, { settle: 2500 });
    const g = () => p.evaluate(() => { const e = document.getElementById('updGate'); return e ? { txt: e.innerText.replace(/\s+/g, ' ').slice(0, 140), botoes: [...e.querySelectorAll('button')].map(b => b.innerText), fecha: !!e.querySelector('[data-close],.x,[aria-label=Fechar]'), travado: document.body.classList.contains('locked') } : null });
    out('U1 portao aparece com versao nova', JSON.stringify(await g()));
    await p.evaluate(() => document.querySelector('[data-upd=go]').click()); await p.waitForTimeout(500);
    out('U2 clicou Atualizar e o nativo NUNCA responde (Java retorna sem callback se a URL nao for permitida, MainActivity.java:729)', JSON.stringify(await g()));
    await p.waitForTimeout(8000); out('U2b 8 s depois', JSON.stringify(await g()));
    await p.evaluate(() => androidUpd('error', 'HTTP 404')); out('U3 nativo devolve erro', JSON.stringify(await g()));
    await p.evaluate(() => { document.querySelector('[data-upd=go]').click(); androidUpd('progress', 40); androidUpd('done', 100) }); out('U4 download ok -> updateInstall devolve ok', JSON.stringify(await g()));
    await p.context().close() }
  { L.setVersao(NEW); const p = await L.device(br, { settle: 2500 }); L.setVersao(null);
    const saved = await p.evaluate(() => localStorage.getItem('athos.upd')); await p.reload(); await p.waitForTimeout(2500);
    out('U5 sem internet na proxima abertura (versao salva em athos.upd)', 'portao=' + await p.evaluate(() => !!document.getElementById('updGate')) + ' salvo=' + !!saved); await p.context().close() }
  for (const v of [{ code: '50', apk: NEW.apk }, { code: 99999, apk: 'http://evil.example/x.apk' }, { code: 50 }, '<html>404</html>', { code: -1, apk: NEW.apk }]) { L.setVersao(v); const p = await L.device(br, { settle: 2200 });
    out('U6 versao.json=' + JSON.stringify(v).slice(0, 60), 'portao=' + await p.evaluate(() => !!document.getElementById('updGate')) + ' erros=' + p.errors.length); await p.context().close() }
  await br.close(); L.srv.close();
})();
```

`scen.js` (blocos A1, B1, B2, C):

```js
const L = require('./lib');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const out = (id, txt) => console.log(id + ' | ' + txt);
(async () => {
  const br = await L.start();

  // ---- A1: setItem falha (disco cheio): o app avisa? o dado fica?
  { const p = await L.device(br, { faults: { setItem: 'null' } }); // 'null' = a escrita e descartada
    await L.act(p, 'addModel', { i: '0' }); await p.waitForTimeout(1500);
    const mem = await p.evaluate(() => (document.body.innerText.match(/Push|Ficha/g) || []).length); // so para provar que a tela segue viva
    const stored = await p.evaluate(() => window.__store['ficha.v1']);
    const toast = await p.evaluate(() => [...document.querySelectorAll('.toast,#toast,[role=status]')].map(e => e.innerText).join('|'));
    out('A1 setItem descartado', `erros JS=${p.errors.length} | arquivo ficha.v1 gravado=${stored ? 'sim' : 'NAO'} | aviso na tela="${toast}"`); await p.context().close() }
  { const p = await L.device(br, { faults: { setItem: 'throw' } });
    await L.act(p, 'addModel', { i: '0' }); await p.waitForTimeout(1500);
    const toast = await p.evaluate(() => [...document.querySelectorAll('.toast,#toast,[role=status]')].map(e => e.innerText).join('|'));
    out('A1b setItem lanca excecao', `erros JS nao tratados=${p.errors.length} | aviso na tela="${toast}"`); await p.context().close() }

  // ---- A2: quantas escritas nativas um treino gera, e de que tamanho
  { const p = await L.device(br, { hooks: { setItem: '(k,v)=>{(window.__w=window.__w||[]).push([k,v==null?0:v.length,Date.now()]);if(v==null)delete window.__store[k];else window.__store[k]=v}' } });
    await p.evaluate(() => { window.__w = [] });
    await L.act(p, 'start', { id: 't1' }); await p.waitForSelector('#session:not([hidden]) .set', { timeout: 4000 }).catch(() => { });
    const inp = p.locator('#session .set').first().locator('input'); if (await inp.count() >= 2) { await inp.nth(0).fill('60'); await inp.nth(1).fill('8') }
    await p.locator('#session [data-act=sDone]').first().click(); await L.act(p, 'finish'); await p.waitForTimeout(1200);
    const w = await p.evaluate(() => window.__w); const by = {}; for (const [k, n] of w) { by[k] = by[k] || { n: 0, bytes: 0 }; by[k].n++; by[k].bytes += n }
    out('A2 escritas nativas num treino de 1 ficha (T1)', JSON.stringify(by)); await p.context().close() }

  // ---- A3: tamanho/cadencia com dados de 1 ano (perfil 12 fichas + 365 dias + 200 sessoes) -> bytes por escrita
  { const day = i => { const d = new Date(Date.now() - i * 864e5); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') };
    const days = {}; for (let i = 0; i < 365; i++) days[day(i)] = { water: 2000, meals: { cafe: [{ id: 'a' + i, name: 'Ovo mexido com queijo', kcal: 250, p: 18, c: 2, f: 18, qty: 1 }, { id: 'b' + i, name: 'Pao integral', kcal: 120, p: 5, c: 20, f: 2, qty: 2 }], almoco: [{ id: 'c' + i, name: 'Arroz feijao frango', kcal: 700, p: 45, c: 80, f: 15, qty: 1 }], jantar: [], lanche: [] } };
    const sessions = {}; for (let i = 0; i < 200; i++) sessions['s' + i] = { id: 's' + i, date: day(i), ts: Date.now() - i * 864e5, end: Date.now() - i * 864e5 + 36e5, name: 'Ficha A', exercises: Array.from({ length: 7 }, (_, e) => ({ name: 'Exercicio ' + e, group: 'Peito', type: 'w', sets: Array.from({ length: 4 }, () => ({ kg: 60, reps: 8, rir: null, done: true })) })) };
    const prof = L.goodProfile(); prof.templates = Array.from({ length: 12 }, (_, i) => ({ id: 't' + i, name: 'Ficha ' + i, exercises: Array.from({ length: 7 }, (_, e) => ({ name: 'Exercicio ' + e, group: 'Peito', type: 'w', sets: 4, reps: '8' })) }));
    const v1 = JSON.stringify({ profile: prof, days, sessions });
    out('A3 tamanho de ficha.v1 com 1 ano de uso (365 dias, 200 sessoes, 12 fichas)', `${v1.length} bytes (${(v1.length / 1024).toFixed(0)} KB) = reescrito inteiro + fsync a cada salvamento (debounce 300 ms)`);
    const p = await L.device(br, { store: { 'ficha.v1': v1 } , hooks: { setItem: '(k,v)=>{(window.__w=window.__w||[]).push([k,v==null?0:v.length]);window.__store[k]=v}' } });
    await p.evaluate(() => { window.__w = [] }); await L.act(p, 'water', { date: await p.evaluate(() => { const t = new Date(); return t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0') }), ml: '250' }); await p.waitForTimeout(1200);
    out('A3b registrar 250 ml de agua grava', JSON.stringify((await p.evaluate(() => window.__w)).filter(x => x[1] > 100))); await p.context().close() }

  // ---- B1: stepsGet lento (peor caso do latch de 2 s): trava a tela?
  { const p = await L.device(br, { faults: { stepsGet: 'hang' }, settle: 100 });
    await p.evaluate(() => { window.__lt = []; new PerformanceObserver(l => l.getEntries().forEach(e => window.__lt.push(Math.round(e.duration)))).observe({ entryTypes: ['longtask'] }) });
    await p.waitForTimeout(4500); out('B1 stepsGet demorando 2 s (pior caso do Steps.sample)', `tarefas longas na thread da pagina (ms)=${JSON.stringify(await p.evaluate(() => window.__lt))} (1a chamada 2 s apos abrir; depois a cada 120 s com app visivel)`); await p.context().close() }

  // ---- B2: toast&&0 do shareImage
  { const p = await L.device(br, {}); const r = await p.evaluate(() => { try { return String(eval('toast&&0')) } catch (e) { return e.name + ': ' + e.message } });
    out('B2 shareImage: MainActivity.java:641 executa "toast&&0" na pagina', `resultado=${r}`); await p.context().close() }

  // ---- C: ponte -> JS com lixo
  { const p = await L.device(br, {}); const r = await p.evaluate(() => { const o = []; const t = (n, f) => { try { f(); o.push(n + ':ok') } catch (e) { o.push(n + ':ERRO ' + e.message.slice(0, 40)) } };
      t('androidOpen(null)', () => androidOpen(null)); t("androidOpen('chat:../x')", () => androidOpen('chat:../x')); t("androidOpen('{}')", () => androidOpen({})); t('androidPermDone(null)', () => androidPermDone(null, null)); t('androidPermDone(id,lixo)', () => androidPermDone('x', 'lixo'));
      t('androidNotifPerm()', () => androidNotifPerm()); t('androidHttpDone(null)', () => androidHttpDone(null)); t("androidUpd('progress','x')", () => androidUpd('progress', 'x')); t("androidUpd('done')", () => androidUpd('done')); t("androidUpd('error',null)", () => androidUpd('error', null));
      t('androidSaved()', () => androidSaved()); t('androidResume()', () => androidResume()); t('stepsPermDone()', () => stepsPermDone()); return o });
    await p.waitForTimeout(600); out('C callbacks nativo->JS com lixo', r.join(' ; ') + ` | erros JS assincronos=${JSON.stringify([...new Set(p.errors)])}`); await p.context().close() }

  // ---- D: ritmo de chamadas a ponte, 30 s parado em cada aba
  for (const tab of ['hoje', 'treino']) { const p = await L.device(br, {}); await p.evaluate(t => { location.hash = t }, tab); await p.evaluate(() => { window.__calls = {} }); const t0 = Date.now(); await p.waitForTimeout(30000);
    const c = await p.evaluate(() => window.__calls); const s = (Date.now() - t0) / 1000; const per = {}; for (const k in c) per[k] = +(c[k] * 60 / s).toFixed(1);
    out('D chamadas por minuto, app aberto parado na aba ' + tab, JSON.stringify(per)); await p.context().close() }

  // ---- D2: durante uma corrida (runActive=true, runState valido), 20 s
  { const st = JSON.stringify({ active: true, type: 'run', paused: false, auto: false, start: Date.now() - 60000, elapsed: 60, moving: 58, dist: 180, elev: 0, hasSteps: true, steps: 200, cad: 160, speed: 3, acc: 5, fix: true, n: 2, splits: [], pts: [[-23.5, -46.6], [-23.5001, -46.6001]] });
    const p = await L.device(br, { ret: { runActive: true, runState: st } }); await p.evaluate(() => { window.__calls = {} }); await p.waitForTimeout(20000);
    const c = await p.evaluate(() => window.__calls); const per = {}; for (const k in c) per[k] = +(c[k] * 3).toFixed(1);
    out('D2 chamadas por minuto durante a gravacao de uma corrida', JSON.stringify(per) + ` | erros JS=${p.errors.length}`); await p.context().close() }

  await br.close(); L.srv.close();
})();
```

## Apêndice B: `xref.py` (ponte × JS)

```python
import re,glob,sys
j=open('android/src/br/higo/ficha/MainActivity.java',encoding='utf8').read()
bridge=re.findall(r'@JavascriptInterface\s+public\s+(?:synchronized\s+)?[\w\[\]]+\s+(\w+)\(',j)
print(len(bridge),'metodos')
files=['app_base.html']+sorted(glob.glob('*_block.js'))+['exdemo.js','splash_head.html']
src={f:open(f,encoding='utf8').read() for f in files}
# aliases
al=set()
for f,s in src.items():
    for m in re.finditer(r'(?:const|let|var)\s+(\w+)\s*=\s*(?:window\.)?Android\b',s): al.add(m.group(1))
print('aliases',al)
names=['NATIVE','Android']+list(al)
for b in bridge:
    uses=[]
    for f,s in src.items():
        c=0
        for n in names:
            c+=len(re.findall(r'\b'+n+r'\.'+b+r'\b',s))
            c+=len(re.findall(r'\b'+n+r'\[[\'"]'+b+r'[\'"]\]',s))
        if c: uses.append((f,c))
    print(b, uses if uses else 'SEM USO')
# usos de NATIVE.x que nao existem
used=set()
for f,s in src.items():
    for n in names: used|=set(re.findall(r'\b'+n+r'\.(\w+)',s))
print('usados e inexistentes:',sorted(used-set(bridge)))
```

## Apêndice C: `a2.js`, `a3.js`, `u5.js`

`a2.js`:

```js
const L=require('./lib');
(async()=>{const br=await L.start();
const p=await L.device(br,{});
await p.evaluate(()=>{window.__log.length=0});
await L.act(p,'start',{id:'t1'});await p.waitForSelector('#session:not([hidden]) .set',{timeout:4000}).catch(()=>{});
const inp=p.locator('#session .set').first().locator('input');if(await inp.count()>=2){await inp.nth(0).fill('60');await inp.nth(1).fill('8')}
await p.locator('#session [data-act=sDone]').first().click();await p.waitForTimeout(800);
const s1=await p.evaluate(()=>window.__log.filter(x=>x[0]==='setItem').map(x=>x[2]+':'+x[3]));
await L.act(p,'finish');await p.waitForTimeout(1500);
const s2=await p.evaluate(()=>window.__log.filter(x=>x[0]==='setItem').map(x=>x[2]+':'+x[3]));
console.log('ate marcar serie:',JSON.stringify(s1));console.log('apos finalizar:',JSON.stringify(s2));
await br.close();L.srv.close()})()
```

`a3.js`:

```js
const L=require('./lib');
(async()=>{const br=await L.start();
const day=i=>{const d=new Date(Date.now()-i*864e5);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const days={};for(let i=0;i<365;i++)days[day(i)]={water:2000,meals:{cafe:[{id:'a'+i,name:'Ovo mexido com queijo',kcal:250,p:18,c:2,f:18,qty:1}],almoco:[{id:'c'+i,name:'Arroz feijao frango',kcal:700,p:45,c:80,f:15,qty:1}],jantar:[],lanche:[]}};
const sessions={};for(let i=0;i<200;i++)sessions['s'+i]={id:'s'+i,date:day(i),ts:Date.now()-i*864e5,end:Date.now()-i*864e5+36e5,name:'Ficha A',exercises:Array.from({length:7},(_,e)=>({name:'Exercicio '+e,group:'Peito',type:'w',sets:Array.from({length:4},()=>({kg:60,reps:8,rir:null,done:true}))}))};
const v1=JSON.stringify({profile:L.goodProfile(),days,sessions});
const p=await L.device(br,{store:{'ficha.v1':v1}});
await p.evaluate(()=>{window.__log.length=0});
await L.act(p,'restDef',{s:'120'});await p.waitForTimeout(1500);
console.log('seed',v1.length,'bytes');
console.log('escritas apos 1 clique:',JSON.stringify(await p.evaluate(()=>window.__log.filter(x=>x[0]==='setItem').map(x=>[x[2],x[3]]))));
await br.close();L.srv.close()})()
```

`u5.js`:

```js
const L=require('./lib');
(async()=>{const br=await L.start();
L.setVersao(null);
const p=await L.device(br,{ls:{'athos.upd':JSON.stringify({code:50,nome:'2.5.13',apk:'https://athos-app.github.io/ATHOS.apk',notas:[]})},settle:2500});
console.log('U5 sem internet + versao salva em athos.upd (code 50 > 49): portao='+await p.evaluate(()=>!!document.getElementById('updGate'))+' | app por baixo bloqueado (body.locked)='+await p.evaluate(()=>document.body.classList.contains('locked')));
const r=await p.evaluate(()=>{const g=document.getElementById('updGate');const b=document.querySelector('#view button');if(b)b.click();return g?g.getBoundingClientRect().height:0});
console.log('altura do portao px=',r, '| botoes do portao=',JSON.stringify(await p.evaluate(()=>[...document.querySelectorAll('#updGate button')].map(b=>b.innerText))));
await br.close();L.srv.close()})()
```
