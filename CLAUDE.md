# ATHOS: instruções para o Claude

App de treino, dieta, corrida e rede social do Higo. Ele é o dono, fala português do Brasil e prefere respostas curtas e diretas. Quase sempre está no celular.

## Regras do dono (sempre)
- **Não publicar nada sem autorização dele.** Isso vale para o app, o site e o Supabase. O fluxo é: fazer, mandar fotos ou um APK de teste e perguntar antes. Frases como "pode publicar", "publique", "lance" ou "manda pra todos" valem como autorização.
- **Toda mudança visível vem com o aviso de novidades e o tutorial atualizados.** Isso fica em `projeto/tour_block.js`: `NEWS_V`, `NEWS_ORDER`, `newsSteps()` (a lista `newsByVer`) e `tourSteps()`.
- **Mudanças no Supabase quem aplica é o Higo.** Escreva o `.sql` e explique o passo a passo; ele roda no SQL Editor.
- **Chaves de API e senhas:** nunca pedir nem digitar no chat. Ele cola direto no Supabase.
- **Saúde:** nada de recomendar dose de suplemento nem dar conselho médico no app.
- **Design: sempre use a skill `frontend-design`** em qualquer mudança de tela, layout ou visual (cartões, telas novas, site, página de download). O visual do ATHOS é preto com dourado. Antes de gerar o APK, mostre imagens.
- **Use TODAS as skills do Higo quando servirem.** Antes de começar, veja a lista de skills disponíveis e carregue as que se aplicam à tarefa. Exemplos:
  - `frontend-design`: design de qualquer tela.
  - `claude-security`, `ponytail-review` ou `ponytail-audit` e as do `strix-main`: segurança e revisão de código.
  - `video-editor`, `video-making` e `tiktok-vlog-editor`: vídeos do ATHOS, como o tutorial e a divulgação.
  - `claude-md-management`: manter este arquivo em dia.
  - `headroom`: arquivos grandes, como o `app_base.html`.
  - `dataviz`: gráficos do app.
  - `skill-creator`: criar skills novas.
  
  Se uma skill não se aplica, não force.
- **Chave de assinatura do APK** (`.jks`, alias `ficha`): fica com o Higo e **nunca vai para o repositório**. Use sempre a mesma chave, porque sem ela o Android recusa a atualização.
  - Onde está neste PC: `C:\Users\higol\.claude\uploads\dc0eeb7a-7d88-40a9-897e-0a343cf211b3\fc51477e-ficha.jks` (enviada em 2026-12-03). A pasta `uploads` pode ser limpa; o Higo guarda uma cópia própria.
  - Impressão SHA-256 do certificado no ar: `767ae12c6662e7afd03d42896ed89cb48916c3987b2592799a83dccdb94aebef`. Confira com `apksigner verify --print-certs` antes de publicar.
  - **A senha nunca vai para arquivo do repositório nem para o chat.** O Higo a digita uma única vez em `projeto/guardar_senha_chave.ps1`, que a guarda criptografada para o usuário dele do Windows (`%USERPROFILE%\.athos\ks.sec`) e copia a chave para `%USERPROFILE%\.athos\ficha.jks`. Daí em diante, para assinar, o Claude monta o APK alinhado e o `projeto\assinar_apk.ps1 <alinhado.apk> <saida.apk>` assina sem pedir senha (chamar com `powershell -NoProfile -ExecutionPolicy Bypass -File ...`; o Bypass vale só para essa chamada, porque o Windows do Higo bloqueia `.ps1`), rodando na aba Terminal do app. Ele confere o certificado e apaga o APK se o certificado não for o `767ae12c…`. O Claude nunca lê nem digita a senha: ela só passa pelo script. O `build_apk.sh` (Linux) continua usando a variável `ATHOS_KS_PASS`.
  - Ferramentas no PC: `C:\Users\higol\AppData\Local\Android\Sdk\build-tools\36.0.0` (aapt, d8, zipalign, apksigner), `platforms\android-37.0\android.jar` e o `javac` do Android Studio (`jbr\bin`). A receita completa está em `auditoria/05b-medicao-emulador.md`, Apêndice A (trocar a chave de debug pela `ficha.jks`).

## Como o projeto é montado
- O código fica em `projeto/`. O app é um HTML único: `app_base.html` mais os blocos `*_block.js`.
  - `python3 build_html.py` gera `android/assets/index.html`, que é o app Android em WebView. Ele injeta os blocos antes de `window.androidBack=function(){` e coloca `splash_head.html` no `<head>`. A CSP também fica nesse arquivo.
  - `python3 build_web.py` gera `web/index.html`, que é o site e a versão de iPhone (PWA no Safari).
- **Ordem dos blocos** no build: `... COA_JS + MOD_JS + SUPP_JS + STEP_JS`. Um bloco novo precisa entrar nos dois builds.
- **Tudo roda dentro de um único IIFE.** Antes de criar um nome, procure se ele já existe; `hm` e `ymd` já deram "Identifier already declared". Use prefixos como `stepX` e `suppX`.
- **Padrões de código:**
  - Estado: `S.profile`, `S.days[data]`, `S.sessions`, `S.ui` e `S.tab`.
  - Para salvar e sincronizar, chame `store.mark('profile')` ou `store.mark('d-'+data)`.
  - Telas: `VIEWS.hoje`, `VIEWS.treino`, `VIEWS.dieta`, `VIEWS.evolucao`, `VIEWS.perfil` e `VIEWS.social`. Para acrescentar um cartão, os blocos embrulham a VIEW. Exemplo: `{const _v=VIEWS.hoje;VIEWS.hoje=function(){...}}`.
  - Ações: `data-act="x"` chama `ACT.x(el,e)`. Registre com `Object.assign(ACT,{...})`.
  - Utilitários: `openSheet(título, html, (b,el)=>...)`, `closeSheet`, `confirmSheet`, `toast`, `render`, `fmtN`, `fmtD`, `num`, `r1`, `today()`, `ensureDay`, `kcalCard`, `curWeight()`, `newId`, `clone`, `MEALS`.
  - Ponte com o Android: `NATIVE = window.Android`. Na versão web ela é `null`.
  - CSS: `.card` é flex em coluna. Para virar linha, use `.card.minha{flex-direction:row}`.
- **Android:** fica em `projeto/android/`, com Java em `src/br/higo/ficha/`. O pacote é `br.higo.ficha`, a versão fica em `AndroidManifest.xml` (`versionCode` e `versionName`) e o User-Agent em `MainActivity.java` (`ATHOS/x.y.z`).
- **APK sem Gradle**, com `android.jar` do SDK 34 em `projeto/sdk/`:
  1. `aapt package -f -m -M AndroidManifest.xml -S res -A assets -I ../sdk/android.jar -J gen -F build/unsigned.apk`
  2. `javac -source 8 -target 8 -bootclasspath ../sdk/android.jar -d build/classes src/br/higo/ficha/*.java gen/br/higo/ficha/R.java`
  3. `dalvik-exchange --dex --min-sdk-version=24 --output=build/classes.dex build/classes`
  4. `aapt add` com `classes.dex`
  5. `zipalign -f 4`
  6. `apksigner sign --ks <chave.jks> --ks-key-alias ficha`

  Também existe o `build_apk.sh`. No Windows é preciso instalar o Android build-tools e o JDK. Bibliotecas Jetpack, como a do Health Connect, exigem Gradle ou Android Studio.
- **Testes:** use Playwright com uma sessão falsa do Supabase no localStorage. No build Android, crie um stub de `window.Android`. Grave `newsV` e `termsV` (`LEGAL_V='2026-10'`) para pular os avisos.

## Como publicar uma versão (só com o OK do Higo)
1. Aumente `versionCode`, `versionName` e o User-Agent. Atualize as novidades. Rode os dois builds e gere e assine o APK.
2. **Repositório `higolirio579-glitch/athos`, branch `main`:**
   - copie `projeto/web/index.html` para `index.html` e o APK para `ATHOS.apk`;
   - em `versao.json`, preencha `code`, `nome` e `notas`, com `apk` = `https://higolirio579-glitch.github.io/athos/ATHOS.apk`.
3. **Repositório `athos-app/ATHOS-app.github.io`:** copie o mesmo `index.html` e o mesmo `ATHOS.apk`. O `versao.json` é igual, mas com `apk` = `https://athos-app.github.io/ATHOS.apk`.
4. Espere o GitHub Pages publicar os dois (`gh run list -R <repo>`). Se travar na fila, um commit vazio novo destrava. Confira os dois `versao.json` no ar.

O app procura atualização primeiro em `athos-app.github.io` e usa o endereço antigo como reserva (`UPD.urls` e `MainActivity.okUpdateUrl`). Apps até a 2.5.8 só olham o endereço antigo, então mantenha os dois.

**Links:** o app web fica em https://athos-app.github.io/. A página de download, com vídeo tutorial, fica em https://athos-app.github.io/baixar/ (`baixar/index.html` no repositório novo).

---

## TODAS as funções do app

### Conta e dados (`account_block.js`, `user_data.sql`)
- O cadastro é obrigatório ao abrir, com código de confirmação por e-mail. A tela de entrar foi redesenhada na 2.5.7.
- Os dados ficam na conta (`user_data`) e são sincronizados entre aparelhos.
  - A proteção contra perfil vazio sobrescrevendo a nuvem usa `profEmpty`, `PROF_FLAGS` e `SYNC.pulledOnce`. Foi a correção da 2.5.6, depois que o Higo perdeu as fichas.
- Existe a opção de excluir a conta (`delete_my_account`).
- A tela de carregamento fica em `splash_head.html`.

### Hoje (`app_base.html` mais blocos)
- **Bolinhas da semana:** acendem nos dias com treino ou refeição e mostram a sequência 🔥.
- **Anel dourado de calorias:** mostra quanto falta da meta do dia. As calorias gastas no treino aparecem ao lado (🔥), mas **não são somadas à meta**: a meta automática já traz o fator de atividade, e somar de novo contaria em dobro (auditoria 5). Fica primeiro na tela.
- **Atalhos:** + Refeição, + Água e + Peso.
- **Treino de hoje:** sugere a próxima ficha.
- **Contador de passos** (`step_block.js`, 2.5.12):
  - O anel mostra passos, quanto falta para a meta, km (pela altura) e kcal (pelo peso).
  - O detalhe traz um gráfico de 7 dias, a média e as metas de 6, 8, 10 ou 12 mil.
  - No Android usa o sensor `TYPE_STEP_COUNTER` (`Steps.java`), lido ao abrir o app e pela tarefa de fundo a cada cerca de 15 minutos (`AthosJob`). Pede a permissão `ACTIVITY_RECOGNITION`.
  - No iPhone mostra os passos que vieram do Android pela conta.
- **Suplementos:** também aparecem no Hoje (veja Dieta).

### Treino
- **Começar agora:** Musculação, Check-in, Correr, Caminhar, Pedalar e Esteira e bike.
- **Fichas:** dá para criar do zero, com IA, por foto da ficha (a IA lê) ou por modelo pronto. Cada ficha tem Iniciar e pode ter uma playlist.
- **Durante o treino:**
  - registra carga e repetições e marca ✓ em cada série;
  - o descanso começa sozinho e avisa com notificação (`RestReceiver`);
  - a sugestão de carga tem o botão "Usar";
  - "▶ Como fazer" abre um vídeo de execução (`exdemo.js`, que busca no YouTube).
- **Cronômetro ⏱** (2.4.1) para exercícios por tempo:
  - permite pausar, somar ou tirar 15 s e parar;
  - apita, vibra e marca a série sozinho.
  - A coluna KM só aparece em cardio de distância.
- **Relatório do treino** (2.4):
  - mostra kcal, duração, volume e intensidade;
  - compara com o último treino igual (▲ e ▼ por exercício);
  - mostra músculos trabalhados, recordes, XP e a semana.
  - Treinos antigos: toque no treino → Ver relatório.
- **Cardio na máquina** (2.5.8), em `cardioSheet` e `cardioCalc` dentro do `app_base.html`:
  - Esteira: tempo mais velocidade ou ritmo, com fórmula ACSM.
  - Bike, elíptico, escada, remo, corda e natação: tabela de MET.
  - As calorias são calculadas pelo peso.
- **Música no treino** (`music_block.js`, `Music.java`, `MediaListener.java`): controla YouTube Music, Spotify e outros players.

### Corrida com GPS (`run_block.js`, `RunService.java`, só no Android)
- Corrida, caminhada e pedal, com contagem 3-2-1 antes de começar (que pode ser cancelada).
- O mapa ocupa a tela inteira (Leaflet). Os tipos de mapa são Padrão (OSM), Satélite e Híbrido (ArcGIS) e Relevo (OpenTopoMap).
- **Controles:** o botão dourado do meio pausa e retoma. Voz fica à esquerda e Finalizar à direita. A setinha do cartão mostra só os números, bem grandes.
- **Durante a atividade:** mostra ritmo por km e passos. Funciona com a tela bloqueada (serviço em primeiro plano) e fala o ritmo a cada km.

### Dieta
- Refeições com o botão + em cada uma. Tocar na refeição mostra os alimentos e deixa repetir a de ontem.
- **Código de barras:** usa `BarcodeDetector`, com ZXing como reserva, e busca no Open Food Facts.
- **IA:**
  - foto do prato, tirada na hora ou da galeria;
  - descrever o que comeu.
- **Plano alimentar com IA:** 3 opções por refeição, ajustadas à meta de calorias (2.5.3). Cada plano gasta 1 uso diário da IA. Dá para escolher a Opção 1, 2 ou 3 e "Adicionar o plano inteiro".
- Água e metas de macros (proteína, carbo e gordura) são calculadas pelo perfil.
- **Suplementos** (`supp_block.js`, `SuppReceiver.java`, `SuppBoot.java`, 2.5.11):
  - cadastro do que a pessoa toma, com horários;
  - lembrete por notificação com alarme exato e botão "Tomei";
  - ao marcar Tomei, os macros entram na refeição do horário;
  - mostra a sequência de dias.
  - Os alarmes são refeitos depois de reiniciar o celular ou atualizar o app.
  - **Sem recomendar dose.**

### Evolução
- Resumo da semana comparado com a anterior.
- **Corpo:** medidas (cintura, braço…) e fotos de antes e depois.
  - As fotos ficam na nuvem (`ppcloud_block.js`, `pp_cloud.sql`, bucket privado `progresso`).
  - O limite é de 20 fotos; ao chegar em 20, as 10 mais antigas saem da nuvem.
  - Depois de 30 dias sem abrir o app, as fotos da nuvem são apagadas, com aviso antes.
- Gráficos de Peso, Força, Corrida e Calorias.

### Perfil, nível e competição (`compete_block.js`, `compete.sql`)
- Metas diárias: idade, altura, peso e objetivo, que geram calorias, macros e água.
- XP vem de treino, corrida e dia ativo. Os níveis vão de Bronze até Lenda.
- Há desafios do mês, medalhas, recordes e ranking semanal.
- O servidor confere XP, km e medalhas para evitar trapaça (`protect_xp`, `medal_guard`, `activity_guard`).

### Social (`social_block.js`, `chatclub_block.js`, `social_schema.sql`, `chat_*.sql`, `presence.sql`, `people_id.sql`)
- **Busca:** acha pessoas pelo nome ou pelo ID público (Social → Eu).
- **Feed:**
  - as bolinhas de quem treinou hoje ficam no topo, com ponto verde para quem está online;
  - curtidas (dois toques) e comentários.
- **Compartilhar:** gera um card para os stories do Instagram e do WhatsApp.
- **Chat:**
  - fotos, áudio (segurar 🎤), emojis com os mais usados e emoji grande;
  - mostra "digitando…" e Visto ✓✓;
  - reações (❤️🔥💪), responder, copiar e apagar;
  - o + manda o último treino ou corrida.
  - No ⋮: silenciar, ver perfil, denunciar e bloquear.
  - As mídias ficam no bucket privado `chat`.
- **Clubes:**
  - ícone, cor, tipo e cidade;
  - Mural, Ranking, Membros, Meta da semana em km e chat;
  - aviso fixado e regras;
  - para entrar, a pessoa pede e o criador aprova.
- **Privacidade** (`privacy_block.js`, `privacy_rules.sql`):
  - perfil privado (o dono aprova quem segue) e controle de quem pode mandar mensagem;
  - o perfil só aparece para quem tem ligação com a pessoa ou a procura pelo nome ou ID;
  - Termos e Política de privacidade (`LEGAL_V`).
- **Notificações** (`notif_block.js`, `Notif.java`, `notifications.sql`):
  - o sininho mostra curtidas, comentários, seguidores, mensagens e recordes dos amigos;
  - há lembretes e aviso de fim de descanso.

### Coach ATHOS: IA (`coach_block.js`, `ai_block.js`, `edge_ai.ts`, `coach_kb.sql`, `ai_usage.sql`)
- É uma bolinha dourada com capacete, que flutua e pode ser arrastada. Ela gruda na borda e lembra o lugar.
- Conhece os treinos, cargas, dieta e metas da pessoa. Usa uma biblioteca de 44 textos (`coach_kb` e `coach_search`).
- **Personalidades:** Motivador, Técnico, Parceiro e outras.
- O botão "💾 Salvar como ficha" manda o treino para a aba Treino.
- **Usos da IA no app:** Coach, montar treino, foto do prato, foto da ficha e plano alimentar.
- **Servidor:**
  - a Edge Function `ai` usa os motores na ordem Gemini → Groq → NVIDIA → Cloudflare;
  - pedidos de texto vão primeiro para o Groq e fotos vão primeiro para o Gemini;
  - limite de 20 usos por pessoa por dia (`ai_take` e `ai_give_back`).
  - A chave da NVIDIA vale até mais ou menos abril de 2027.
- **Ideia pendente:** resposta aparecendo enquanto é escrita (streaming).

### Moderação (`mod_block.js`, `moderacao.sql`, 2.5.10)
- O painel fica em Perfil, só para moderadores (`athos_private.moderators`, `is_mod`). O único moderador é o Higo.
- Mostra denúncias para resolver e permite apagar conteúdo, suspender contas (`mod_suspend`, `mod_banned`) e ver os números do app (`mod_stats`). O banco confere a permissão de novo em cada ação.

### Configurações, tutorial e atualização
- **Configurações** ficam na ⚙ (`settings_block.js`): notificações, tema (claro, escuro ou automático), música, privacidade e Ajuda (rever o tutorial, termos).
- O ☰ recolhe a barra de baixo.
- **Tutorial e novidades** (`tour_block.js`): tour de primeira entrada mais "Novidades" por versão.
- **Atualização obrigatória do APK** (`update_block.js`, `ApkProvider.java`): lê o `versao.json` e baixa e instala o APK novo.

### Android nativo (`src/br/higo/ficha/`)
- `MainActivity`: WebView, ponte JS e permissões. A permissão de passos usa o código 4420 e chama `window.stepsPermDone()`.
- `RunService`: GPS em primeiro plano.
- `AthosJob`: tarefa a cada cerca de 15 minutos (notificações e passos).
- `Notif`: notificações e `SharedPreferences`.
- `RestReceiver`: aviso de descanso.
- `SuppReceiver` e `SuppBoot`: suplementos.
- `Steps`: contador de passos.
- `Music` e `MediaListener`: controle de música.
- `ApkProvider`: instalar a atualização.

## Supabase (projeto `shvphmajljvlnqlhryfw`)
- Usa RLS, funções `security definer` e o schema `athos_private`, que guarda moderadores e configurações.
- **Tabelas principais:**
  - `profiles`, `user_data`;
  - `posts`, `likes`, `comments`, `follows`, `follow_requests`, `blocks`;
  - `conversations`, `conversation_members`, `messages`, `message_reactions`;
  - `clubs`, `club_members`, `club_requests`;
  - `medals`, `user_activity`, `activity_log`, `challenge_members`;
  - `notifications`, `notif_devices`;
  - `reports`, `mod_reports`;
  - `progress_photos`, `ai_usage`, `coach_kb`.
- **Buckets:** `fotos` (público), `chat` (privado) e `progresso` (privado).
- **Edge Functions:** `ai` (`edge_ai.ts`) e `limpeza-fotos` (`edge_limpeza.ts`), esta com o cron em `cron_limpeza.sql`.
- O app usa a chave pública (anon). Segredos como `GEMINI_KEY` e `GROQ_KEY` ficam só no Supabase.

## Estado atual
- **Versão no ar:** 2.5.19 (versionCode 56), publicada em 2026-12-03 com autorização do Higo (auditoria 8: botões maiores, tutorial com Pular, abrir sem internet, recuperar senha, suporte, equipe de moderação, passar o clube). A 2.5.18 (versionCode 55) trouxe o social mais certinho (auditoria 7). A 2.5.17 (versionCode 54), publicada em 2026-12-03, trouxe a corrida mais certinha (auditoria 6: distância sem a tremida do GPS, tempo pelo relógio, túnel, subida, corrida interrompida e WebView morto). A 2.5.16 trouxe a dieta mais certinha (auditoria 5: busca em qualquer ordem, plano da IA pergunta antes de somar, meta mínima de 1.200 kcal, código de barras sem NaN, virada do dia). A 2.5.15 trouxe o recorde de verdade; a 2.5.14, as correções do treino (auditoria 4/9); a 2.5.13, o Coach mais seguro.
- **SQL já aplicado:** `moderacao.sql`. A conta do Higo é moderadora.
- **SQL escrito mas NÃO aplicado:**
  - `social_2.sql` e `moderacao_2.sql` (auditoria 7, branch `claude/07-social`): antispam, ranking, bloqueio, clubes, denúncias, suspensão que funciona e vários moderadores.
  - `metricas.sql` (auditoria 8, branch `claude/08-ux`): números de uso (pessoas ativas, treinos, IA, volta em 7 dias) para Moderação → Números. Só contagens.
  - `db_limites.sql`, com tempos-limite do banco. O Higo preferiu deixar para depois.
  - `seguranca_rpc.sql`, que fecha funções auxiliares para visitantes. Está na branch `seguranca-rpc`.
- **Edge Functions refeitas e não publicadas:** `edge_ai.ts` e `edge_limpeza.ts`, reaproveitando o cliente. Estão na branch `db-conexoes`.
- **Pendente de segurança:** varredura completa com o Claude Security, que precisa de "Dynamic workflows" no Claude Code.
- **Ideias em espera:**
  - **Relógio:** o Watch X MINI (MActivePro) hoje só manda dados para o Google Fit, que está sendo desligado, então não vale integrar. Só faria sentido se o MActivePro mandar para o Health Connect. O celular do Higo é Android 13, onde isso exige a biblioteca Jetpack, ou seja, Gradle ou Android Studio no PC.
  - Integração com Spotify, registro no INPI e assinatura paga.

## Plano de auditorias (9 sessões)
**A numeração é a desta tabela. Não renumere e não invente "N/9" por conta própria.** Antes de começar uma sessão, confirme a linha com o Higo. Cada relatório vai em `auditoria/NN-assunto.md` com o número da linha; trabalho extra que não é da tabela usa sufixo (ex.: `05b-`) e diz isso no título.

| # | Sessão | Seções | Modelo e esforço | Estado |
|---|---|---|---|---|
| 1 | Sync, perda de dados, backup, recuperação de fichas e sessões interrompidas | 1 | Opus alto | **Feita** (`01-confiabilidade.md`, branch `claude/auditoria-confiabilidade-sync-*`). Correções P0 ainda não aplicadas |
| 2 | Segurança e LGPD: RLS, RPC, SECURITY DEFINER, buckets, Edge Functions, abuso da IA, exclusão e exportação de dados | 1 | Opus alto, com `claude-security` e `strix` | **Feita** (`02-seguranca-lgpd.md`, branch `claude/auditoria-seguranca-lgpd-*`). Correções e SQL ainda não aplicados |
| 3 | Coach ATHOS: memória, contexto cruzado, streaming, custo, provedores, anti-alucinação | 4 | Opus médio | **Feita** (`03-coach-atheos.md`, branch `claude/03-coach`, testes em `auditoria/03-coach-testes/`). Corrigido: biblioteca sem dose de creatina, prazo de 150 s no Coach, Edge com prazo no Gemini e JSON cortado indo ao próximo motor, ficha cortada/nula, "sem internet", regras de dose e injeção, sair da conta apaga conversa e chave, IA tolera formato errado, novidades 2.5.13. Pendente do Higo: aplicar `coach_kb.sql`, publicar a Edge `ai`, conferir cotas do Gemini/Groq, testar 7 perguntas no app, decidir streaming (C1) e memória (C2) |
| 4 | Treino: evolução física, recuperação e descanso, calendário inteligente | 2, 3, 5 | Sonnet alto | **Feita** (`04-treino.md`, branch `claude/04-treino`, testes em `auditoria/04-treino-testes/`). Corrigidos com teste: treino esquecido aberto (duração e kcal), peso do corpo no relatório, 1RM do gráfico, sugestão de carga após pausa longa, empate do próximo treino, descanso que some ao reabrir, cardio com entrada absurda. Publicadas a 2.5.14 e a 2.5.15 (primeiro registro não conta como recorde). Pendente do Higo: testar no celular. Propostas P-B a P-I (volume por grupo e deload, descanso por tipo, calendário) |
| 5 | Dieta: lista de compras, planejamento semanal, precisão do registro | 6 | Sonnet médio | **Feita** (`05-dieta.md`, branch `claude/05-dieta`, testes em `auditoria/05-dieta-testes/`). Corrigidos com teste: meta automática sem piso (890 kcal) e com idade/peso impossíveis, plano da IA somado duas vezes sem perguntar, Dieta presa em "Ontem" com o app aberto na virada do dia, código de barras com NaN e dado impossível, porção da embalagem não salva, kcal negativo (manual, edição, IA), salvar edição de item já apagado levando o vizinho, grama e kcal incoerentes no plano, busca por palavras fora de ordem, creatina com "dose" na lista de alimentos; novidades 2.5.16. **Plano semanal e lista de compras: AUSENTES** (propostas). Pendente do Higo: testar no celular, decidir D-A a D-D, publicar a 2.5.16 |
| 6 | Corrida e dispositivos: parciais, altimetria, GPS e Health Connect (viabilidade sem Gradle) | 7, 8 | Sonnet alto | **Feita** (`06-corrida.md`, branch `claude/06-corrida`, testes em `auditoria/06-corrida-testes/`: simulador JVM com o `RunService.java` real, `corrida.js` e scripts do emulador). Parciais, ritmo por km e altimetria já existiam. Corrigidos com teste: distância a mais pela tremida do GPS (reta +5,2% → +1,4%, caminhada +11,9% → +2,8%), parado no semáforo somando distância e subida, tempo por voltas (A2: emulador 2,75 s → 0,85 s em 10 min), túnel sem tempo, pulo de sinal, subida inventada no plano (96 → 27 m em 5 km), parcial por km interpolada, WebView morto derrubando a corrida (A1, provado no emulador), corrida nova apagando a interrompida, salvar com falha apagando o arquivo; novidades 2.5.17 provisórias. **Precisa de APK novo.** Pendente do Higo: testar no celular, marca e modelo (barômetro), decidir Health Connect (sem Gradle só no Android 14+; no 13 exige Jetpack) e mapas antes de app pago (R-A a R-H) |
| 7 | Social e gamificação: feed, desafios, clubes, vários moderadores, antispam, XP e medalhas | 9, 12 | Sonnet médio | **Feita** (`07-social.md`, branch `claude/07-social`, testes em `auditoria/07-social-testes/`: banco pglite com RLS ligado, 26 provas antes/depois, e 6 casos de tela). Achados graves: **a suspensão de conta não pegava** (`protect_ban` desfazia o `mod_suspend`) e **`mod_reports()` dava erro de coluna ambígua** (medidos no pglite; conferir no Supabase), sem nenhum antispam, ranking aceitando `dist` em texto, 1.000.000 km, a mesma corrida 3 vezes e corrida antiga, ranking do clube diferente para cada membro, bloqueio que não tirava seguidor nem a DM, sem tela de desbloquear. Corrigidos com prova: `social_2.sql` (antispam, ranking, clube, bloqueio, denúncia única e só do que a pessoa vê, colunas travadas, suspenso sem agir, dono não sai do clube + `transfer_club`) e `moderacao_2.sql` (admin/mod, registro `mod_log`, `resolved_by`, motivo da suspensão fora do perfil); no app, feed com 20 por vez e "Ver mais", post de formato errado não derruba mais o Social (caso S2 do smoke), curtir sem erro em toque rápido, Eu → Pessoas bloqueadas, percurso com ≤300 pontos só lat/lng; novidades 2.5.18 e versionCode 55 (sem APK). **SQL não aplicado.** Pendente do Higo: aplicar `social_2.sql` e depois `moderacao_2.sql`, conferir a suspensão e o painel, decidir P-H (ranking do clube mostra o km real dos membros) e P-A (XP inventado: 700 dias → 70.000 XP), aprovar as imagens, pedir o APK. Propostas: tela da equipe de moderação, passar o clube pela tela, `feed_following` |
| 8 | UX, design e recursos profissionais: contagem de toques, tutorial, offline, recuperação de senha, suporte, métricas | 10, 11 | Sonnet alto, com `frontend-design` e Playwright | **Feita** (`08-ux.md`, branch `claude/08-ux` em cima da 07, testes em `auditoria/08-ux-testes/`: `ux.js` com 41 casos, `a11y.js`, `metricas_prova.js`). As tarefas do dia a dia já eram curtas (água 1 toque, peso 2, refeição 3, treino 2 + 1 por série, relatório 2). Corrigidos com teste: cartão de nível ilegível no tema claro (contraste 1,4:1), textos de baixo contraste (água, chips, iniciais dos avatares), 306 alvos de toque abaixo de 44 px → 4 (dois links de texto), tutorial sem Pular depois do passo 1 e botão Próximo saindo do cartão (−54 px em tela de 360), **abrir o app sem internet com o token vencido ficava em "Abrindo…" para sempre**, recuperar senha com a senha recusada não aceitava tentar de novo, erro de rede no feed aparecia como "feed vazio", leitor de tela/teclado (foco na folha, Esc, avisos anunciados), botão **Falar com o suporte**, aba **Equipe** da moderação (P-B da 7), **Passar o clube** (P-C da 7), números de uso (`metricas.sql`, não aplicado); novidades 2.5.19. **APK 2.5.19 publicado.** Pendente do Higo: testar no celular (e com TalkBack), aplicar `metricas.sql` (e os da 7), decidir o portão de atualização sem internet (U-A), trocar e-mail e senha logado (U-B) e PWA offline (U-C) |
| 9 | Consolidação: monetização, custos de IA, P0 a P3, roadmap e relatório final de 18 partes | 13 a 16 | Opus alto, **rodar por último** | **Falta** |

**Fora da tabela, já feito:** `03-desempenho-escala.md` e `04-qualidade-manutencao.md` (sessões anteriores) e `05-android-nativo.md` e `05b-medicao-emulador.md` (Android nativo, ponte e atualização do APK). A sessão 9 deve juntar tudo isso no relatório final.

**Falta fazer, em ordem sugerida:** só a 9 (por último).

### Regra das sessões de auditoria: achou erro, corrige
Vale para as sessões 3 a 9 (as 1, 2 e 5 foram só leitura; as correções delas entram na sessão 9 ou numa sessão de correção, a critério do Higo). A sessão **audita, mede, corrige o que achou e prova a correção**.
- **Corrija sozinha:** bugs claros (P0, P1 e P2 óbvios) no código do app, nos `.sql`, nos `.ts` e nos scripts. Propostas grandes, mudança de produto, de custo ou de modelo de dados vão para o relatório como proposta, com a pergunta ao Higo.
- **Uma branch por sessão** (`claude/NN-assunto`), a partir da `main`, commits pequenos com mensagem clara. **Nunca commitar na `main`, nunca fazer push para o GitHub Pages.** Dois arquivos que outra sessão também mexe: avise no relatório para o Higo mesclar na ordem.
- **Antes e depois:** rode a bateria de testes (`auditoria/04-qualidade-manutencao.md`, Apêndice A) e o teste novo que a sessão escrever; o relatório mostra o resultado antes e depois. Sem prova, não vale como corrigido.
- **Pode fazer sem pedir:** `python build_html.py` e `python build_web.py` (arquivos gerados), APK de **teste** em pasta temporária com chave de debug (receita em `auditoria/05b-medicao-emulador.md`, Apêndice A) e rodar no emulador.
- **Continua proibido sem o OK do Higo:** publicar (app, site, GitHub, Supabase), aplicar SQL (escreva o `.sql` e o passo a passo), publicar Edge Function, usar a `ficha.jks`, pedir ou digitar chave e senha, chamar provedor de IA de verdade.
- **Mudança visível:** atualizar `tour_block.js` (novidades e tutorial), usar a skill `frontend-design` e **mostrar imagens antes de qualquer APK para o Higo**.
- **No fim:** atualizar a linha da tabela acima (Estado: Feita, arquivo, branch, o que foi corrigido e o que ficou pendente do Higo).
