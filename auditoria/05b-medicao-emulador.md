# Auditoria 5b/9: medição no emulador (Android nativo)

- **Data:** 2026-12-03. **Revisão:** `83ec30d`. Continuação da 5/9 (`auditoria/05-android-nativo.md`), com a autorização do Higo para compilar um APK de teste e rodar no emulador.
- **O que fiz:** compilei o app **sem alterar o repositório** (cópia em pasta temporária), com chave de debug criada na hora (nunca a `ficha.jks`), instalei no emulador `Medium_Phone_API_37.0` (**Android 17, API 37**, x86_64, 2 GB) e controlei o app real por DevTools (Playwright pela porta do WebView). Nada foi publicado, nenhum SQL, nenhuma chave pedida. O emulador foi desligado no fim.
- **Legenda:** **MEDIDO** (rodei no emulador e vi o número), **ESTIMADO**, **NÃO DÁ NO EMULADOR** (precisa do celular).
- **Aviso sobre o ambiente:** o emulador é um PC virtual. Tempos de disco e CPU não valem para o celular do Higo. O que vale são os **comportamentos** (o que morre, o que sobrevive, o que fica sem aviso).

## Veredito

**Os 4 P1 da 5/9 se confirmaram no app real, e achei mais 3 coisas.** Nenhum item caiu de prioridade por causa de medição, e um subiu.

| # | Item da 5/9 | Resultado no emulador | Prioridade agora |
|---|---|---|---|
| A1 | WebView morto derruba o app e a corrida | **MEDIDO: confirmado.** Derrubei o processo de renderização do WebView durante uma gravação: o processo do app morreu em cerca de 1 s e o `RunService` morreu junto. O arquivo `run_active.json` ficou, e ao reabrir o app apareceu "Atividade interrompida · Descartar / Salvar" | **P1** (mantida) |
| A2 | Tempo da corrida pelo relógio | **MEDIDO: 600 s de tempo gravado contra 604,27 s reais = 4,3 s de atraso em 10 min = 0,71%**. Minha estimativa era 0,7% | **P1** (mantida; **26 s por hora**) |
| A3 | Falha de gravação invisível | **MEDIDO: confirmado com disco 100% cheio.** O app mostrou "Modelo adicionado aos seus treinos", o arquivo não recebeu a ficha, e depois de reabrir a ficha tinha sumido. **Novo:** a gravação que falha deixa arquivos `.tmp` órfãos (233 KB e arquivos vazios) | **P1** (mantida, com limpeza do `.tmp` incluída) |
| A4 | Portão de atualização sem saída | **MEDIDO no Java real:** `updateDownload` com `http://…` e com um `https` fora da lista **não devolveu nenhum evento em 6 s**; com uma URL permitida que dá 404 devolveu `error "HTTP 404"`. O beco sem saída é verdadeiro | **P1** (mantida) |
| A6 | Job sem rede | **MEDIDO (`dumpsys jobscheduler`):** `PERIODIC interval=15m flex=15m`, `PERSISTED`, **sem restrição de rede nem de bateria**. O job sobrevive ao reinício e some com "forçar parada" | **P2** (mantida) |
| A7 | Escrita da corrida | **MEDIDO:** o arquivo cresce **53 bytes por ponto** (estimei 62) e é reescrito inteiro a cada 15 s. Uma gravação pequena com `fsync` leva **19 ms** no emulador. Em 3 h dá cerca de **570 KB** e cerca de **200 MB** escritos, e uma pausa de 20 a 35 ms a cada 15 s | **P3** (desceu de P2: o custo é pequeno) |
| A8 | `stepsGet` | **NÃO DÁ NO EMULADOR.** A imagem não tem o sensor de passos (`"sensor":false`). A chamada sem sensor leva 0,6 ms. O pior caso de 2 s continua suposto | **P2** (mantida, precisa do celular) |
| A9 | Suplemento por horário | **MEDIDO: confirmado.** Dois suplementos com os mesmos horários; marquei "Tomei" em um depois do primeiro horário. No segundo horário só o outro foi lembrado (`dumpsys notification`: só "Teste H") | **P2** (mantida) |
| A11.2 | `uiMode` fora do `configChanges` | **MEDIDO: confirmado.** Ligar o modo escuro (`cmd uimode night yes`) fez o Android **relançar a `MainActivity`** (`handleRelaunchActivity` no logcat) e a página perdeu o estado (marcador criado antes sumiu) | **P2** (subiu de P3) |
| novo | Alarmes exatos no Android 17 | **MEDIDO: funcionam.** Alarme com `exactAllowReason=policy_permission` (vem do `USE_EXACT_ALARM`). 9 notificações de suplemento disparadas com 0,2 a 0,3 s de atraso | informação |
| novo | Reinício | **MEDIDO:** `SuppBoot` roda e os alarmes voltam, mas **só cerca de 60 s depois** do fim do boot (aos 20 s ainda não tinham voltado) | informação |
| novo | Notificação com o app aberto | **MEDIDO:** com o app na frente não há notificação de suplemento (é por desenho: `!MainActivity.visible`). Quem testar lembrete precisa apertar Home | informação |

## 1. Como montei o APK de teste (reprodutível, MEDIDO)

Receita validada no Windows do Higo, sem o `dalvik-exchange` nem o `projeto/sdk/`: **Apêndice A (`mk.sh`)**. Resumo:

| Passo | Ferramenta usada | Observação |
|---|---|---|
| Recursos e `R.java` | `aapt.exe` (build-tools 36) com `-m` | `--debug-mode` só no APK de teste, para o WebView aceitar DevTools |
| Compilar | `javac` do JBR do Android Studio (Java 25), `-source 8 -target 8`, `android.jar` da plataforma 37 | **precisa do `gen/br/higo/ficha/R.java`**, como a 5/9 provou. Compilou os 11 arquivos sem erro (só avisos de API antiga) |
| Dex | `d8.bat --min-api 24` | no lugar do `dalvik-exchange` |
| Alinhar e assinar | `zipalign.exe`, `apksigner.bat` | chave `dbg.jks` temporária (30 dias), **não** a `ficha.jks` |

Comparação com o APK publicado: **686.576 bytes** contra 686.580. `classes.dex` 70.704 contra 71.056 bytes (compiladores diferentes), 1.020 nomes em comum e 12 e 23 diferentes (artefatos do compilador). O `index.html` da cópia veio com quebra de linha do Windows (CRLF) e por isso não bate byte a byte; com LF bate (5/9). **O APK é reproduzível no ponto que importa: o código Java compila e roda.** Tempo total do build: poucos segundos.

**Consequência para a proposta A5:** o `build_apk.ps1` pode ser um espelho desta receita, com `-m`, `R.java`, `d8` e a leitura da versão do manifesto. O CLAUDE.md pode dizer que o Windows do Higo já tem tudo.

## 2. Medições, uma por uma

### 2.1 A1: WebView morto (MEDIDO)

Com a gravação rodando (`Android.runStart('run')`, serviço ativo), mandei `Page.crash` pelo DevTools (derruba o processo de renderização do WebView). Logcat: o `crashpad` gravou o dump e `ActivityManager: Process br.higo.ficha (pid 4433) has died: fg TOP` logo depois. Depois: sem processo do app, sem `RunService`. O `run_active.json` tinha 244 bytes (a gravação tinha 1 s); ao reabrir, o app mostrou **"Uma corrida de 0,00 km foi interrompida antes de ser salva"**. A recuperação funciona; a perda é o que passou desde a última gravação (até 15 s), e a corrida **para**.

Limite do teste: o crash foi injetado. Um crash real por falta de memória deve se comportar igual (o Android derruba o app quando ninguém trata `onRenderProcessGone`), mas não reproduzi falta de memória.

### 2.2 A2: relógio da corrida (MEDIDO)

Corrida simulada de **10 minutos** (`adb emu geo fix` a cada segundo), **tela apagada a partir dos 2 min** (`KEYCODE_SLEEP`). Resultado do `runStop`: `start` → `end` = **604,267 s**; `elapsed` = **600**. **Atraso: 4,3 s (0,71%)**. Extrapolando linearmente: 26 s por hora, 4 min 15 s numa maratona. O número é do emulador (a CPU virtual é mais lenta que a de um celular), então no celular pode ser menor, mas o **mecanismo é o mesmo** (o `tick` conta 1 s por volta, e cada volta dura mais). Notas:
- O `moving` ficou em **0** porque o `geo fix` do emulador não manda velocidade e o app não viu movimento (`speed < 0,6 m/s`). Por isso não medi o `moving`; vale a mesma lógica (`moving += 1` no mesmo `tick`).
- O logcat dos 5 s iniciais mostrou 0,45 s de atraso em 31 s (1,4%): a partida tem um custo fixo de cerca de 0,4 s.

### 2.3 A7: tamanho e custo da gravação da corrida (MEDIDO)

| t | `run_active.json` |
|---:|---:|
| 30 s | 628 bytes |
| 120 s | 3.170 bytes |
| 300 s | 8.171 bytes |
| 600 s | **17.198 bytes** (323 pontos) |

**53 bytes por ponto**, e o arquivo é reescrito inteiro (cada medição a cada 30 s mostra um arquivo maior). Com 1 ponto por segundo: 3 h = 10.800 pontos ≈ **570 KB** por gravação, e ≈ **200 MB** escritos em 3 h (a 5/9 estimou 221 MB). O `fsync` de uma escrita pequena levou **mediana de 18,7 ms** e a de 430 KB **34 ms** (`setItem`, mediana de 20 e 30 chamadas, no disco virtual). Por isso desci a prioridade para P3: uma pausa de 20 a 35 ms a cada 15 s não aparece como travada.

### 2.4 A3: disco cheio (MEDIDO)

Enchi a partição com `fallocate` até sobrar 0 KB (`df`: 100%).
- `Android.setItem('t_full', 430 KB)`: **não lançou exceção**, não gravou, e deixou **`t_full.json.tmp` com 233 KB** no armazenamento (nunca é apagado).
- No app: "criar ficha" mostrou o aviso **"Modelo adicionado aos seus treinos"**. Arquivos: `ficha.v1.json` continuou com 1.108 bytes (a ficha nova não entrou) e ficaram **`ficha.v1.json.tmp` e `athos.sync.json.tmp` vazios**.
- Depois de liberar o disco e **forçar a parada + reabrir**: `ficha.v1` tinha só as fichas anteriores. **A ficha criada com o disco cheio sumiu**, sem nenhum aviso.

Isso reforça A3: a proposta já pede `setItem` devolvendo `boolean` e aviso. Acrescento: **apagar o `.tmp` no `catch`** (e varrer os `.tmp` ao abrir o app).

### 2.5 A4: portão de atualização no Java real (MEDIDO)

Chamei `Android.updateDownload` com um `androidUpd` que registra eventos:

| URL | Eventos em 6 s |
|---|---|
| `http://evil.example/x.apk` | **nenhum** |
| `https://evil.example/x.apk` | **nenhum** |
| `https://athos-app.github.io/nao-existe-auditoria.apk` | `error "HTTP 404"` |

Com isso, uma `apk` fora da lista (ou com `http`) deixa o portão em "Baixando… 0%" para sempre, exatamente como o U2 do harness mostrou. (Não baixei o APK de verdade de nenhum endereço.)

### 2.6 Custo de cada chamada da ponte, Java real (MEDIDO, emulador, 10 a 50 chamadas cada)

| Chamada | Mediana | p95 | Máx. |
|---|---:|---:|---:|
| `appVersion` | 1,7 ms | 5,2 | 10,6 |
| `musicState` (sem permissão) | 6,4 ms | 10,7 | 14,7 |
| `runState` (parado) | 1,2 ms | 2,5 | 5,3 |
| `getItem('ficha.v1')` | 1,3 ms | 2,6 | 3,2 |
| `notifState` | 0,6 ms | 1,5 | 1,9 |
| `stepsGet` (sem sensor) | 0,6 ms | 0,9 | 0,9 |
| `setItem` 270 B | 18,7 ms | 41 | 61 |
| `setItem` 430 KB | 34,1 ms | 96 | 96 |

Com 32 chamadas por minuto de `musicState` (5/9), são cerca de 0,2 s de CPU por minuto, ou **0,3%**. Não é problema. O custo grande é o `setItem` (cada gravação é um `fsync`).

### 2.7 Alarmes e notificações (MEDIDO)

- `dumpsys alarm`: `type=RTC_WAKEUP … exactAllowReason=policy_permission`. O `USE_EXACT_ALARM` vale no Android 17 sem pedir nada.
- Alarmes de suplemento programados para o minuto cheio dispararam em **0,215 a 0,305 s** depois (9 amostras, de 09:52 a 10:08). O app estava **congelado** pelo "cached app freezer" do Android (`am_freeze` no logcat) e ainda assim recebeu os alarmes.
- Com o app na frente, nenhuma notificação (por desenho). Meu primeiro teste falhou por isso; refiz com Home.

### 2.8 A9: "Tomei" por suplemento (MEDIDO)

Dois suplementos (G e H) com os horários T1 e T2. Em T1 os dois foram lembrados. Depois de T1 mandei o `SUPP_TAKEN` do G (o mesmo broadcast do botão "Tomei", enviado pelo próprio app com `run-as … am broadcast --user 0`): o app gravou `supp_done_spG` e `supp_pending`. Em T2 (10:08:00) o alarme tocou, **H foi lembrado e G não** (`dumpsys notification` só lista "Teste H"). Confirmado: marcar o primeiro horário apaga os próximos do dia.

**Efeito colateral medido (novo):** a JS manda `done` para o nativo, mas **nunca manda "desmarcar"**. Em um teste meu, `supp_done_spA = 2026-12-03` ficou gravado de uma execução anterior e o alarme seguinte de `spA` **não notificou**, mesmo com `suppSet(done:[])`. Se a pessoa desmarcar "Tomei" no app, o lembrete do dia continua suprimido. P3, entra em A9.

### 2.9 Ciclo de vida: reinício, forçar parada, modo escuro (MEDIDO)

| Evento | Alarmes de suplemento | Job de 15 min |
|---|---|---|
| Normal | 2 pendentes | 1 |
| **Reinício** do aparelho | somem; voltam **entre 20 s e 60 s depois** do boot, sem abrir o app (logcat: `Start proc … for broadcast {br.higo.ficha/br.higo.ficha.SuppBoot}`) | **continua** (`PERSISTED`) |
| **Forçar parada** | **0** (todos apagados) | **0** (apagado) |
| Abrir o app de novo | só voltam quando a JS chama `suppSet` | volta (`Notif.schedule` no `onCreate`) |
| **Modo escuro** ligado | — | `handleRelaunchActivity` e a página recarrega (estado perdido) |

(O teste de "abrir de novo" com lista de suplementos vazia não prova o rearme com lista cheia; a JS chama `suppPush` ao carregar, mas não medi esse caminho.)

### 2.10 O que o emulador não mostrou

- **Passos:** a imagem não tem `TYPE_STEP_COUNTER` (`stepsGet` devolve `"sensor":false`). Latência real do sensor, os 2 s do `latch` e a atribuição de dia: só no celular (A8).
- **Doze e standby real, fabricante que mata o app, bateria e o atraso real do job de 15 min:** o emulador não reproduz. A 5/9 deixou esses pontos como "documentado, não verificado" e continuam assim.
- **Falta de memória de verdade** (o gatilho real do A1) e **GPS real** (o `geo fix` do emulador não manda velocidade, então `moving` e pausa automática não foram medidos).
- **Alarmes no Android 12 e 13:** só havia a imagem Android 17. O código de 12/13 (plano B quando `canScheduleExactAlarms()` é falso) não foi exercido.

## 3. Ajustes às propostas da 5/9

| Proposta | Mudança |
|---|---|
| A1 | Mantida, **confirmada**. Teste de aceite pronto: `Page.crash` pelo DevTools durante uma corrida (Apêndice A, `a1.js`). Depois da correção, o app não pode morrer e a gravação deve seguir |
| A2 | Mantida. Teste de aceite: `run.js` de 10 min; a diferença `end − start − elapsed` tem de ficar **abaixo de 1 s** (hoje 4,3 s) |
| A3 | Mantida. **Acrescentar:** apagar o `.tmp` no `catch` e na abertura do app. Teste de aceite: disco cheio (`fallocate`), criar ficha, ver o aviso e conferir que não sobram `.tmp` |
| A4 | Mantida. Teste de aceite: os 3 `updateDownload` da seção 2.5 devem devolver `error` |
| A6 | Mantida. A janela do job no Android 17 é de 15 min (`flex=15m`); o `Notif.schedule` não troca um job existente: mudar o `JOB_ID` |
| A7 | **P2 → P3.** Escrita em fila só quando houver tempo; a prioridade real é a A2 |
| A8 | Mantida, **pendente do celular** |
| A9 | Mantida, com o "desmarcar" |
| A11 item 2 | **Sobe para P2** e vira proposta própria: `uiMode` no `configChanges` mais `onConfigurationChanged` |

## 4. Pendências que dependem do Higo

1. **Um teste no celular real (Android 13), uns 15 minutos:** (a) abrir o app, tocar em Hoje e ver se o contador de passos aparece e se a tela trava ao abrir (A8); (b) cadastrar um suplemento 3 minutos à frente, apertar Home e conferir se o lembrete chega no minuto certo e se o botão "Tomei" funciona (confirma o Android 13 do `USE_EXACT_ALARM`); (c) dizer a **marca e o modelo** do celular. Sem isso não dá para medir Doze, bateria nem fabricante.
2. **A decisão do portão obrigatório sem internet** (5/9, seção 9, item 2). Continua em aberto.

Não há SQL, chave nem publicação pendente.

---

## Apêndice A: scripts usados

`mk.sh` (build do APK de teste; `DEBUGGABLE=1` liga o `--debug-mode`):

```bash
#!/usr/bin/env bash
# Receita validada em 2026-12-03 (Git Bash, Windows). Uso: mk.sh <pasta-copia-de-projeto/android>
set -euo pipefail
cd "$1"; SDK="/c/Users/higol/AppData/Local/Android/Sdk"; BT="$SDK/build-tools/36.0.0"; AJ="C:/Users/higol/AppData/Local/Android/Sdk/platforms/android-37.0/android.jar"
export PATH="/c/Program Files/Android/Android Studio/jbr/bin:$PATH"; export JAVA_HOME="C:/Program Files/Android/Android Studio/jbr"
rm -rf gen build && mkdir -p gen build/classes
"$BT/aapt.exe" package -f -m ${DEBUGGABLE:+--debug-mode} -M AndroidManifest.xml -S res -A assets -I "$AJ" -J gen -F build/unsigned.apk
javac -nowarn -source 8 -target 8 -bootclasspath "$AJ" -d build/classes src/br/higo/ficha/*.java gen/br/higo/ficha/R.java 2>/dev/null
cmd //c "$(cygpath -w $BT/d8.bat) --min-api 24 --lib $(cygpath -w $AJ) --output build $(cygpath -w build/classes)\br\higo\ficha\*.class" >/dev/null
cd build; cp unsigned.apk t.apk; "$BT/aapt.exe" add -f t.apk classes.dex >/dev/null; "$BT/zipalign.exe" -f 4 t.apk aligned.apk
[ -f dbg.jks ] || keytool -genkeypair -keystore dbg.jks -storepass android -keypass android -alias dbg -keyalg RSA -keysize 2048 -validity 30 -dname "CN=teste-auditoria" 2>/dev/null
cmd //c "$(cygpath -w $BT/apksigner.bat) sign --ks dbg.jks --ks-pass pass:android --ks-key-alias dbg --out teste.apk aligned.apk" 2>&1 | grep -v WARNING || true
ls -l teste.apk
```

`cdp.js` (liga o Playwright ao WebView do emulador; `adb forward tcp:9222 localabstract:webview_devtools_remote_<pid>` antes):

```js
const { chromium } = require('playwright-core');
const L = require('./lib');
async function connect() {
  const br = await chromium.connectOverCDP('http://127.0.0.1:9222');
  const ctx = br.contexts()[0]; const page = ctx.pages()[0];
  // mock do Supabase (reaproveita a rota do harness)
  await L.routeCtx(ctx);
  return { br, ctx, page };
}
async function seed(page, extra = {}) {
  await page.evaluate(([sess, extra]) => {
    localStorage.setItem('sb-shvphmajljvlnqlhryfw-auth-token', sess);
    localStorage.setItem('athos.tour', '2'); localStorage.setItem('athos.news', '2.5.12'); localStorage.setItem('athos.termsOk', '2026-10');
    for (const k in extra) localStorage.setItem(k, extra[k]);
  }, [JSON.stringify(L.SESSION), extra]);
  await page.reload(); await page.waitForTimeout(3000);
}
module.exports = { connect, seed, L };
```

`run.js` (corrida de 10 min, GPS simulado, tela apagada):

```js
const {connect,seed}=require('./cdp'); const {execFile,exec}=require('child_process');
const ADB='C:/Users/higol/AppData/Local/Android/Sdk/platform-tools/adb.exe'; const DUR=+(process.env.DUR||600);
const sh=a=>new Promise(r=>execFile(ADB,a,(e,o)=>r(String(o||'').trim())));
(async()=>{const {br,page}=await connect(); await seed(page);
const ok=await page.evaluate(()=>Android.runStart('run',false)); console.log('runStart',ok,'gpsOn',await page.evaluate(()=>Android.gpsOn()));
const t0=Date.now(); let lat=-23.5505,lon=-46.6333;
const gps=setInterval(()=>{lat+=2.7e-5;execFile(ADB,['emu','geo','fix',lon.toFixed(6),lat.toFixed(6),'760'],()=>{})},1000);
let slept=false;
for(let s=30;s<=DUR;s+=30){await new Promise(r=>setTimeout(r,Math.max(0,t0+s*1000-Date.now())));
  if(!slept&&s>=120){await sh(['shell','input','keyevent','KEYCODE_SLEEP']);slept=true;console.log('tela apagada em',s,'s')}
  const f=await sh(['shell','run-as','br.higo.ficha','stat','-c','%s','files/run_active.json']);
  console.log('t=',((Date.now()-t0)/1000).toFixed(0),'s | run_active.json',f,'bytes')}
clearInterval(gps); await sh(['shell','input','keyevent','KEYCODE_WAKEUP']); await new Promise(r=>setTimeout(r,2000));
const {br:b2,page:p2}=await connect();
const stt=await p2.evaluate(()=>JSON.parse(Android.runStop()));
const wall=(Date.now()-t0)/1000;
console.log(JSON.stringify({wall_host_s:+wall.toFixed(1),start:stt.start,end:stt.end,end_menos_start_s:(stt.end-stt.start)/1000,elapsed:stt.elapsed,moving:stt.moving,dist:Math.round(stt.dist),pts:stt.pts.length,hasFix:stt.fix}));
console.log('deriva elapsed vs end-start:',(((stt.end-stt.start)/1000-stt.elapsed)).toFixed(1),'s');
process.exit(0)})().catch(e=>{console.error(e);process.exit(1)})
```

`a1.js` (derruba o renderizador durante uma corrida):

```js
const {connect,seed}=require('./cdp'); const {execFileSync}=require('child_process');
const ADB='C:/Users/higol/AppData/Local/Android/Sdk/platform-tools/adb.exe'; const sh=(...a)=>{try{return execFileSync(ADB,a).toString().trim()}catch(e){return 'ERR '+e.message.slice(0,80)}};
(async()=>{const {br,ctx,page}=await connect(); await seed(page);
console.log('runStart',await page.evaluate(()=>Android.runStart('run',false)));
await new Promise(r=>setTimeout(r,6000));
const pid0=sh('shell','pidof','br.higo.ficha'); console.log('pid app antes',pid0,'| runActive',await page.evaluate(()=>Android.runActive()));
sh('logcat','-c');
const cdp=await ctx.newCDPSession(page); cdp.send('Page.crash').catch(()=>{});
await new Promise(r=>setTimeout(r,5000));
console.log('pid app depois',sh('shell','pidof','br.higo.ficha'));
console.log('RunService ativo depois?',sh('shell','dumpsys activity services br.higo.ficha').split('\n').filter(l=>/ServiceRecord.*RunService/.test(l)).length>0);
console.log(sh('logcat','-d','-t','400').split('\n').filter(l=>/Render process|render process|FATAL|Process: br.higo|died|killing|onRenderProcessGone/i.test(l)).slice(0,8).join('\n'));
process.exit(0)})().catch(e=>{console.error('ERRO',e.message.slice(0,200));process.exit(1)})
```

`s8.js` (A9; os horários são preenchidos por um script que usa `adb shell date`):

```js
const {connect}=require('./cdp');
(async()=>{const {br,page}=await connect();
await page.evaluate(()=>Android.suppSet(JSON.stringify({date:'2026-12-03',done:[],list:[{id:'spG',name:'Teste G',dose:'',times:['10:06','10:08'],remind:true},{id:'spH',name:'Teste H',dose:'',times:['10:06','10:08'],remind:true}]})));
process.exit(0)})().catch(e=>{console.error(e.message);process.exit(1)})
```
