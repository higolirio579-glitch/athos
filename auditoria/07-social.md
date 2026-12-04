# Auditoria 7/9: Social e gamificação

Branch `claude/07-social`, a partir da `main` local (2.5.17). Versão preparada: **2.5.18** (versionCode 55). Nada foi publicado, nenhum SQL foi aplicado, não usei a `ficha.jks` nem chamei IA. Não gerei APK (só os dois builds HTML).

## Veredito

O social aguenta o uso normal, mas tinha **dois defeitos que eu não esperava e que quebram a moderação**, além de buracos de antispam, ranking e bloqueio:

1. **A suspensão de conta não funciona.** O gatilho `protect_ban` desfaz a suspensão feita pelo próprio `mod_suspend` (a função roda com o papel `authenticated`). Provado no banco de teste (A13/A14): depois de `mod_suspend`, `banned_until` continua nulo e a pessoa continua postando. **MEDIDO** no pglite; confirme em 1 minuto no app (item "Como conferir" abaixo).
2. **`mod_reports()` dá erro "column reference id is ambiguous"** sempre que é chamada (A8, antes). Se o painel de denúncias do Perfil mostra erro ou vazio, é isso. **MEDIDO** no pglite (o Postgres do Supabase usa a mesma regra do plpgsql).
3. **Não existe nenhum limite anti-spam** em nenhuma tabela (A11: 80 posts, 80 comentários, 150 mensagens e 12 clubes seguidos, todos aceitos).
4. O **ranking** aceita dado ruim: texto em `dist` derruba o ranking de todos que seguem a pessoa (A3), 1.000.000 km vale (A4), a mesma corrida postada 3 vezes soma 3 vezes (A5), uma corrida de janeiro postada hoje entra na semana (A6) e o **ranking do clube muda conforme quem olha** (A7: o dono vê vazio, quem segue o membro vê 10 km).
5. **Bloquear** deixa o bloqueado seguindo e mandando mensagem na DM antiga (A9/A10), e **não há tela para desbloquear**.
6. Um post com formato errado **derruba a aba Social inteira** (caso S2 do `smoke.js`: "pts.map is not a function"). Reproduzido e corrigido (F1).

O que já estava certo e foi provado (VERIFICADO): entrar no clube só por aprovação (A2), XP e medalha conferidos pelo servidor (A12b, A25), medalha de mês futuro recusada (A25b), semana virando no fuso de São Paulo (A24), bloqueado não curte, não comenta e não segue (A26), apagar clube e apagar a conta do dono funcionam (A21).

Tudo que é correção está em `projeto/social_2.sql` e `projeto/moderacao_2.sql` (**não aplicados**) e em `social_block.js`/`notif_block.js`/`tour_block.js`.

## 0. Como medi e o que cada rótulo vale

- **MEDIDO**: rodei e vi o número. O banco é o **pglite com RLS ligado** (PostgreSQL 19-dev em WebAssembly), com os `.sql` do repositório na ordem certa (`auditoria/07-social-testes/schema.js`) e 6 usuários de teste agindo "como `authenticated`" (`prova.js`). A tela foi testada no Chrome com Playwright e o Supabase falso do `04-treino-testes/base.js` (`social.js`).
- **VERIFICADO**: li o código ou rodei a prova e o resultado confirma.
- **ESTIMADO**: conta ou raciocínio, sem prova rodada.
- **DOCUMENTADO MAS NÃO VERIFICADO**: está nos arquivos ou nos relatórios anteriores, não consegui rodar aqui.
- **AUSENTE**: não existe no app.
- **Limite do banco de teste**: o pglite é PostgreSQL 19-dev; o Supabase é 15 ou 17. Uma diferença apareceu: nessa versão o `block_banned` (CASE com `new.owner` e `new.user_id`) recusa qualquer post. **Na produção posts funcionam**, então não é bug. O harness troca essa função por uma com IF e a mesma regra (`shim` em `schema.js`), e o `social_2.sql` a reescreve sem depender do nome da coluna.

### Antes e depois (bateria)

| Bateria | Antes | Depois |
|---|---|---|
| `smoke.js` (04), web, `KNOWN=` vazio | S2 falhava (conhecido) | **S1 e S2 passam**, 0 quebrados novos; os 6 conhecidos são da auditoria 1 |
| `social.js` (6 casos F1 a F6) | **0 de 6** (F1: cartões=0, `pts.map is not a function`), rodado na web da `main` | **6 de 6**, web e Android |
| `prova.js` (banco) | `saidas/banco_antes.txt` | `saidas/banco_depois.txt` |

Para repetir: `NODE_PATH=<pasta com @electric-sql/pglite e playwright-core@1.49> node prova.js antes|depois` e `node social.js <web/ ou android/assets> [android]`.

## 1. Resultado das 26 provas do banco (resumo)

| # | O que testei | Antes | Depois |
|---|---|---|---|
| A1 | dono do clube apaga o próprio vínculo | permitido: continua dono, **sai do chat do clube** | negado `dono_nao_sai` |
| A2 | entrar no clube sem pedido | negado | negado |
| A3 | post com `dist:"abc"` | **o ranking inteiro dá erro** | conta 0 km |
| A4 | post com `dist` = 1.000.000 km | 1.000.000 km no ranking | limitado a 100 km |
| A5 | mesma corrida (mesmo `ref`) postada 3 vezes | 30 km, 3 atividades | 10 km, 1 atividade |
| A6 | corrida de jan/2025 postada hoje | +42 km na semana | não entra |
| A7 | ranking do clube visto pelo dono × por quem segue o membro | vazio × 10 km | 10 km × 10 km |
| A8 | mesma pessoa denuncia o mesmo post 5 vezes; painel `mod_reports` | 5 aceitas; **painel dá erro** | 1 aceita; painel abre; conta pessoas diferentes |
| A9 | depois de bloquear, o bloqueado continua seguindo? | sim | não |
| A10 | bloqueado manda mensagem na DM antiga | permitido (e quem bloqueou também) | negado nos dois sentidos |
| A11 | antispam (80 posts, 80 comentários, 150 mensagens, 12 clubes) | tudo aceito | 10, 20, 30 e 5 |
| A12 | 700 treinos inventados em dias passados | **70.000 XP** | **70.000 XP (limite aberto, ver P-A)** |
| A12b | UPDATE direto de `xp` | ignorado | ignorado |
| A12c | INSERT de perfil novo com `xp=99999` | xp = 99.999 (teórico: o perfil nasce no cadastro) | xp = 0 |
| A13/A14 | suspender uma conta | **a suspensão não pega**; suspenso posta, curte, segue e muda a bio | suspenso não posta, não curte, não segue e não muda o perfil |
| A15 | quem resolveu / registro | não existe | `resolved_by` e `mod_log` |
| A16 | post com `route` objeto e `stats` texto | aceito | negado (CHECK) |
| A17 | curtida em dobro | 2ª dá erro de chave duplicada | igual no banco; a tela agora trava o 2º toque (F2) |
| A18 | trocar `conversation_id` do próprio vínculo (S1 da 2/9) | **negado, não reproduzi** | negado (colunas travadas) |
| A19 | trocar `actor_id` da própria notificação (S3) | permitido | negado |
| A20 | denunciar DM da qual não faz parte (S5) | permitido | negado |
| A21 | apagar clube e apagar a conta do dono | ok | ok (cascata não quebrou) |
| A22 | passar o clube a um membro | não existe | só o dono; vira o novo dono |
| A23 | vários moderadores (só depois) | n/a | ver seção 5 |
| A24 | corrida 1 min antes e 1 min depois da segunda 00:00 (SP); empate | certo; ordem estável | igual, com desempate por id |
| A25 | `points=9999` e `km=9999` mandados pelo cliente | viram 100 pts e 100 km/300 pts; dia futuro vira 0 | igual |
| A26 | bloqueado curte, comenta, segue | negado | negado |

Sobre o S1 da 2/9: **não reproduzi** a troca de `conversation_id` (A18): o `UPDATE` é recusado porque a política de leitura também vale para a linha nova. Mesmo assim o `social_2.sql` trava as colunas (só `last_read` e `muted`), que é o que o app usa. Se a auditoria 2 viu outro caminho, ele não está nos `.sql` do repositório.

## 2. Problemas corrigidos (nome, problema, correção, prova)

Cada um: prioridade, estado "corrigido no código/SQL, **SQL não aplicado**" salvo onde diz o contrário. Complexidade: baixa, salvo nota. Android nativo: nenhum. Site/PWA: precisa do build web novo (já gerado) quando é JS.

| ID | Prioridade | Problema | Correção | Arquivos | Prova |
|---|---|---|---|---|---|
| C1 | **P0** | Suspensão não funciona (`protect_ban` desfaz) | `mod_suspend` avisa o gatilho com um sinal só dele (`athos.mod_action`) | `moderacao_2.sql` | A13/A14 |
| C2 | **P0** | `mod_reports()` com `id` ambíguo | nomes qualificados + `#variable_conflict use_column` | `moderacao_2.sql` | A8 |
| C3 | P1 | Ranking: texto em `dist`, 1.000.000 km, repetida, antiga, empate | `weekly_ranking` novo: conversão segura, teto de 100 km, `distinct on (user, stats.ref)`, usa o menor entre `created_at` e `stats.date`, desempate por id, `= any(array(...))` (a D4 da 3/9) | `social_2.sql`, `social_block.js` (manda `ref` e `date`) | A3 a A6, A24 |
| C4 | P1 | Ranking do clube muda conforme quem olha | `club_week_ranking` soma `activity_log` dos membros (dado que o servidor já confere), só membro vê | `social_2.sql` | A7 |
| C5 | P1 | Post com formato errado derruba o Social (S2 do smoke; F2/F4 da 2/9) | `socSane` conserta o post antes de desenhar e `safeCard` isola cada cartão; CHECK `not valid` no banco | `social_block.js`, `notif_block.js`, `social_2.sql` | F1, A16, smoke S2 |
| C6 | P1 | Curtir com toque rápido: erro e coração errado; falha deixa o coração marcado | trava por post, desfaz se falhar, trata "já curtido" | `social_block.js` | F2, F3 |
| C7 | P2 | Feed sem "Ver mais" e resposta antiga podia sobrescrever a nova | páginas de 20 por `created_at`, botão "Ver mais", token que descarta resposta velha (D5 da 3/9, só a paginação) | `social_block.js` | F4 |
| C8 | P1 | Bloquear não tira seguidor; bloqueado manda mensagem (S4); sem como desbloquear | gatilho `blocks_cleanup`, `dm_allowed` olha bloqueio, tela "Pessoas bloqueadas" (Eu) | `social_2.sql`, `social_block.js` | A9, A10, F5 |
| C9 | **P1** | Sem antispam | gatilho `rate_limit` por tabela (posts 10/10 min e 40/dia, comentários 20/5 min, mensagens 30/min, curtidas 60/10 min, seguir 60/h, pedidos 30/h, clubes 5/dia, denúncias 20/h) + índices; o app mostra "Calma!" | `social_2.sql`, `social_block.js` (`sbErr`) | A11 |
| C10 | P1 | Denúncia repetida infla o autor; denunciar DM alheia (S5) | índice único por pessoa e alvo; política só do que a pessoa vê; contagem de pessoas diferentes | `social_2.sql`, `moderacao_2.sql` | A8, A20 |
| C11 | P1 | `notifications.actor_id` editável (S3) e reação/vínculo com colunas abertas | `revoke update` + `grant update (read)`, `(emoji)`, `(last_read, muted)` | `social_2.sql` | A19, A18 |
| C12 | P2 | Dono sai do clube e fica dono sem chat; sem passar o clube | gatilho `club_keep_owner` (só barra o pedido direto, não a cascata) e `transfer_club` | `social_2.sql` | A1, A21, A22 |
| C13 | P3 | Perfil novo podia nascer com XP | `protect_xp` também no INSERT | `social_2.sql` | A12c |
| C14 | P1 | Suspenso ainda curte, segue, pede clube, reage e troca a bio | `block_banned` em mais 5 tabelas e `ban_profile_edit` | `social_2.sql` | A14 |
| C15 | P1 | Vários moderadores: sem papéis, sem registro, sem saber quem resolveu | `role` (admin/mod), `mod_log`, `resolved_by`, `mod_add`, `mod_remove`, `mod_team`, `mod_log_list` | `moderacao_2.sql` | A15, A23 |
| C16 | P2 | O post levava 1.136 pontos com altitude e hora de cada ponto | no máximo 300 pontos espaçados pela distância, só lat/lng (D1 da 3/9) | `social_block.js` | F6 (1.136 → 300; antes `ref`/`date` ausentes) |
| C17 | P2 | `ban_reason` fica legível por quem vê o perfil (e agora a suspensão passaria a valer) | o motivo fica só no `mod_log`; `mod_banned` lê de lá | `moderacao_2.sql` | A23 ("mod_banned motivo: ofensa") |

## 3. Pontos que você pediu para investigar

- **Feed, paginação:** não existia (limite fixo de 40). Agora 20 por vez. **VERIFICADO** em F4 (45 posts → 20/40/45).
- **Feed, post com formato errado:** corrigido (C5). O servidor também recusa daqui para frente (CHECK `not valid`, posts antigos não travam).
- **Percurso no post e privacidade do início e do fim:** o corte de 200 m (`trimRoute`) **só existe no app**. Um cliente alterado pode mandar o percurso inteiro, e a marcação "esconder" vem ligada por padrão. Não há como o servidor impor isso sem saber onde é a casa da pessoa, então fica como **limite documentado** (P-D). Achei e corrigi um vazamento menor: o percurso levava **altitude e hora** de cada ponto; agora só lat/lng, no máximo 300 pontos. Corrida com menos de 400 m não leva percurso (VERIFICADO no código).
- **Curtida e comentário duplicados:** a curtida duplicada é recusada pelo banco (A17, chave primária), mas a tela mostrava erro e coração trocado; corrigido (F2/F3). Comentário: o botão não trava, mas o texto é limpo antes do envio, então o 2º toque não manda nada (VERIFICADO no código). Não há trava contra o mesmo texto enviado 2 vezes seguidas, só o limite de 20 por 5 minutos.
- **Clubes:** pedido e aprovação certos (A2, `approve_club_member` confere o dono). Meta da semana: usa a soma do ranking, que agora é igual para todos (C4). Saída do criador: corrigida (C12).
- **XP e medalhas:** `protect_xp` resiste ao UPDATE direto (A12b); `activity_guard` corrige pontos, km e data futura (A25); `medal_guard` exige o desafio completo e recusa mês futuro (A25b). **Mas** o XP depende do que o app manda para `activity_log`: dá para inventar até 4 treinos e 4 corridas por dia, em até 730 dias para trás (A12: 700 treinos → 70.000 XP, nível "Lenda" tem 43.500). É o limite de um app que confia no cliente (P-A).
- **Ranking semanal:** empate, fuso e virada de semana testados (A24). Empate agora tem desempate fixo.
- **Desafios do mês:** `challenge_board` aceita qualquer intervalo de datas que o cliente mandar (`p_from`/`p_to`) e qualquer chave de desafio; quem entra numa chave vê o perfil dos outros participantes (é o desenho). **VERIFICADO no código**, P3 (P-F).
- **Vários moderadores:** seção 5.
- **Antispam:** C9. **Denúncia e bloqueio:** C8, C10, C14.

## 4. Propostas que ficaram (precisam de decisão sua)

Formato: problema → como funcionaria → benefício → complexidade → arquivos → dependências → riscos → SQL / Android / site → como testar → prioridade. Estado: **proposta, não feita**.

- **P-A. XP verificado pelo servidor (P2).** *Problema:* o XP vem do que o app manda (A12). *Como:* calcular os pontos a partir da nuvem (`user_data` tem as sessões) numa função agendada, ou limitar o que entra: máximo de pontos por dia (hoje ~1.600), janela de 30 dias para linhas novas e importação de histórico em 1 lote por conta. *Benefício:* ranking e níveis confiáveis para um app competitivo. *Complexidade:* média/alta. *Arquivos:* `compete.sql`, `privacy_rules.sql`, `compete_block.js`. *Risco:* quem já tem histórico longo precisa de uma migração. *SQL:* sim. *Teste:* A12 deve cair para o limite escolhido.
- **P-B. Tela da equipe de moderação (P2).** O banco já tem `mod_add`, `mod_team`, `mod_log_list` (C15), falta a tela no painel (`mod_block.js`): lista da equipe, adicionar pelo ID, ver o registro. Hoje você faz pelo SQL Editor. Precisa de `frontend-design` e de imagens antes.
- **P-C. Passar o clube pela tela (P3).** `transfer_club` existe; falta o botão "Passar o clube" para o criador nos Membros.
- **P-D. Corte do início e do fim do percurso no servidor (P3).** Só dá com a casa cadastrada. Alternativa: mostrar um aviso quando a pessoa desmarcar o esconder.
- **P-E. "Seguindo" sem lista de IDs na URL (P2, ESTIMADO).** O feed manda todos os IDs seguidos na URL (`in.(...)`, ~37 caracteres cada). Com algumas centenas de seguidos a URL passa de 8 KB e o pedido falha. Trocar por uma função `feed_following` no banco (parte da D5 da 3/9). Hoje o app tem poucos usuários.
- **P-F. `challenge_board` com data e chave livres (P3).** Travar `p_from`/`p_to` ao mês da chave.
- **P-G. Do `desempenho_1.sql` da 3/9 que NÃO fiz:** D2 (`my_convs`), D3 (7 índices; fiz só os do antispam), D6 (Realtime sem filtro) e o resto da D5 (janela de 14 dias, `feed_counts`). Não mexi em chat nem Realtime nesta sessão.
- **P-H. Decisão sobre privacidade (importante):** o ranking do clube agora soma o `activity_log` dos membros, que inclui corridas que a pessoa **não postou** (ou postou como "Só eu"). Quem entra num clube passa a aparecer no ranking com o km real. Isso segue o que o desafio do mês já faz. Se você não quiser, diga e eu volto o clube para o ranking por posts (com o problema A7).
- **P-I. Notificação de spam de comentário (P3).** O limite de 20 comentários por 5 minutos reduz, mas um bloqueio só vale para quem bloqueia.

## 5. Vários moderadores (`moderacao_2.sql`, A23)

Como ficou, **provado** com 2 moderadores:

| Ação | Admin (você) | Mod |
|---|---|---|
| Resolver, descartar, apagar conteúdo | sim | sim |
| Suspender | qualquer prazo, tirar (0) e para sempre (-1) | de 1 a 7 dias (30 dias → `so_admin_suspende_mais_de_7_dias`) |
| Suspender outro moderador | não (`nao_pode_suspender_moderador`) | não |
| Adicionar ou remover moderador (`mod_add(id_publico, 'mod')`, `mod_remove`) | sim; não remove o último admin | `sem_permissao` |
| Ver a equipe e o registro (`mod_team`, `mod_log_list`) | sim | `sem_permissao` |

Cada resolução guarda `resolved_by`; suspensão, descarte, apagar, adicionar e remover entram em `athos_private.mod_log` (quem, quando, o quê). Quem já é moderador hoje (você) vira **admin**. **AUSENTE:** tela para isso (P-B).

## 6. Como aplicar (passo a passo para o Higo)

Nenhum SQL foi aplicado. No SQL Editor do Supabase, em **2 execuções**, nesta ordem:

1. Abra `projeto/social_2.sql`, copie tudo, cole e rode. Pode rodar de novo. Ele apaga só denúncias **repetidas** (mesma pessoa, mesmo alvo) e seguidores de quem já tinha bloqueio.
2. Abra `projeto/moderacao_2.sql` (precisa do `moderacao.sql` já aplicado, e foi), copie, cole e rode.
3. Conferir: `select * from public.mod_reports();` (não pode dar erro) e `select * from public.mod_team();` (mostra você como `admin`).
4. **Conferir a suspensão (C1)** antes de confiar nela: com uma conta de teste, suspenda por 1 dia no painel e veja se ela perde o direito de postar. Para desfazer, use "tirar suspensão".
5. Se o antispam estiver apertado, o fim de `social_2.sql` (seção 7) tem a lista de números; troque e rode de novo.

**Como desfazer:** cada gatilho tem um `drop trigger` equivalente (nomes `*_rate`, `*_block_banned`, `blocks_cleanup`, `club_members_keep_owner`, `profiles_ban_edit`); `weekly_ranking` antigo está em `social_schema.sql`; as colunas travadas voltam com `grant update on public.notifications, public.message_reactions, public.conversation_members to authenticated`.

**Conflito com outras sessões:** o `social_2.sql` cobre S3, S4 e S5 da 2/9 e a D4 da 3/9 (ranking). Se o `seguranca_2.sql` ou o `desempenho_1.sql` forem criados depois, **não rode a versão deles** dessas partes (ordem sugerida: `social_2.sql` por último). `social_block.js` e `notif_block.js` também mudam em outras branches (sessão 8 do tutorial e o F2 da 2/9): ao mesclar, fique com o `socSane`.

## 7. Mudança visível (2.5.18)

- `tour_block.js`: `NEWS_V='2.5.18'`, entrada em `NEWS_ORDER` e `newsByVer` ("Social mais certinho"), e uma linha nova no passo "Treine com amigos" do tutorial.
- Versão: `versionCode` 55, `versionName` 2.5.18 e User-Agent `ATHOS/2.5.18`.
- Imagens (antes de qualquer APK): `auditoria/07-social-testes/saidas/depois_ver_mais.png`, `depois_eu_bloqueados_botao.png`, `depois_pessoas_bloqueadas.png`. Reaproveitei os componentes que já existem (`btn`, `li`, `empty`, folha de baixo), sem estilo novo. **Não carreguei a skill `frontend-design`** porque não criei visual novo; se você quiser um desenho próprio para "Pessoas bloqueadas", diga.
- **Isso precisa de APK novo** (o JS do app Android está dentro do APK) e de build web. O SQL funciona sem APK novo, mas o app antigo não mostra "Calma!" (mostra "Algo deu errado: limite_posts").

## 8. O que não verifiquei (e o que depende de você)

- **O Postgres do Supabase** (15 ou 17): rodei no pglite 19-dev. Confirme C1 e C2 com as conferências da seção 6.
- **Dados reais**: o `social_2.sql` cria índices únicos de denúncia depois de apagar as repetidas; se algum comando der erro, o editor mostra onde parou; rode de novo depois de me mandar a mensagem (o script é seguro de repetir).
- **Realtime, chat, mídia, notificações no celular e Android**: não mexi e não testei.
- **Tela da equipe de moderadores**: não existe; o `mod_block.js` não mudou. As mensagens de erro novas do painel (`so_admin_suspende_mais_de_7_dias`) aparecem como "Algo deu errado: …".
- **Limites do antispam**: números escolhidos por mim. Chat de grupo muito ativo (30 mensagens por minuto) e treinos postados em lote (10 por 10 minutos) são os casos a observar.
- Pendente do Higo: aplicar os 2 `.sql`, conferir C1 e C2, decidir P-H e P-A, aprovar as imagens, pedir o APK 2.5.18.

## Apêndice: arquivos

- `auditoria/07-social-testes/schema.js`: banco pglite com os `.sql` na ordem.
- `auditoria/07-social-testes/prova.js`: 26 provas do banco (`antes` e `depois`).
- `auditoria/07-social-testes/social.js`: 6 casos de tela (Chrome, Supabase falso).
- `auditoria/07-social-testes/shots.js`: gera as 3 imagens.
- `auditoria/07-social-testes/saidas/`: resultados antes e depois e as imagens.
- `projeto/social_2.sql`, `projeto/moderacao_2.sql`: SQL (não aplicado).
