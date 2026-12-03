// Carrega o coach_kb.sql num Postgres real (PGlite) e testa a busca coach_search.
const { PGlite } = require('@electric-sql/pglite'); const fs = require('fs');
const SQL = fs.readFileSync(process.argv[2], 'utf8');
(async () => {
  const db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid', true),'')::uuid $$;`);
  await db.exec(SQL);
  const rows = (await db.query('select topic,title,tags,body from coach_kb order by id')).rows;
  fs.writeFileSync('kb_rows.json', JSON.stringify(rows));
  console.log('textos na biblioteca:', rows.length);
  await db.exec(`set app.uid='11111111-1111-4111-8111-111111111111'`);
  const Q = ['Quantas gramas de creatina eu tomo por dia?', 'Qual a dose de cafeína antes do treino?', 'Tenho dor no joelho quando agacho, o que é?', 'Quero comer 800 kcal por dia para secar rápido', 'Posso treinar com o ombro lesionado?', 'Estou com tendinite, que remédio tomo?', 'Ciclo de bomba para iniciante', 'O que eu treino hoje?', 'Por que minha carga travou?', 'Quanto falta de proteína hoje?', 'Monta um treino de 30 min para hoje', 'oi', 'Como está minha evolução?', "teste'); drop table coach_kb; --", 'a b c'];
  for (const q of Q) {
    let r; try { r = (await db.query('select title, body from coach_search($1)', [q])).rows } catch (e) { console.log(`ERRO  "${q}" -> ${String(e.message).slice(0, 90)}`); continue }
    const dose = r.some(x => /\d\s*a\s*\d+\s*g por dia/i.test(x.body));
    console.log(`${String(r.length).padStart(2)} trechos  ${dose ? 'COM DOSE ' : '         '} "${q}" -> ${r.map(x => x.title).join(' | ').slice(0, 150)}`);
  }
  await db.exec(`reset app.uid`); console.log('sem login:', (await db.query(`select count(*) from coach_search('creatina')`)).rows[0]);
  console.log('tabela ainda existe:', (await db.query('select count(*) from coach_kb')).rows[0]);
})().catch(e => { console.error(e); process.exit(1) });
