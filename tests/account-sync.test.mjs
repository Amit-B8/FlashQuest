import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import ts from "typescript"
import { PGlite } from "@electric-sql/pglite"

test("older title/UUID schema without profile stats imports safely and reruns preserve saved progress", async () => {
  const db = new PGlite()
  try {
    await db.exec(`create role anon; create role authenticated;
      create schema auth;
      create table auth.users (id uuid primary key);
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
      grant usage on schema auth to anon, authenticated;
      grant execute on function auth.uid() to anon, authenticated;`)
    await db.exec(readFileSync(new URL("../supabase/schema.sql", import.meta.url), "utf8"))
    await db.exec(`alter table public.flashcard_sets rename column name to title;
      alter table public.flashcard_sets alter column id type uuid using id::uuid;
      alter table public.profiles drop column stats;
      alter table public.profiles drop column created_at;
      drop table public.user_pets;
      create table public.user_pets (
        id uuid primary key default gen_random_uuid(), user_id uuid references auth.users(id),
        pet_data jsonb, created_at timestamptz default now()
      );`)
    const migration = readFileSync(new URL("../supabase/migrations/20260917_account_sync.sql", import.meta.url), "utf8")
    await db.exec(migration)
    const alice = "00000000-0000-4000-8000-000000000001"
    const bob = "00000000-0000-4000-8000-000000000002"
    const setId = "20000000-0000-4000-8000-000000000001"
    await db.exec(`insert into auth.users values ('${alice}'), ('${bob}');
      update public.profiles set coins = 225 where id = '${alice}';
      insert into public.flashcard_sets (user_id, id, title, cards)
      values ('${alice}', '${setId}', 'Original title', '[{"question":"Q","answer":"A","image":"data:image/png;base64,test"}]'),
             ('${bob}', '20000000-0000-4000-8000-000000000002', 'Private set', '[]');
      insert into public.user_pets (user_id, pet_data) values
        ('${alice}', '{"id":"dog","deathTime":1900000000000,"nickname":"Buddy"}'),
        ('${alice}', '[{"id":"snake","deathTime":1800000000000},{"id":"dog","deathTime":1000}]'),
        ('${alice}', '{"pet_id":"cactus","death_time":"1850000000000"}'),
        ('${bob}', '{"id":"private-pet","deathTime":1900000000000}');
      set role authenticated; set request.jwt.claim.sub = '${alice}';`)
    const load = async () => (await db.query("select public.load_account_data() as value")).rows[0].value
    const first = await load()
    assert.equal(first.data.sets.length, 1)
    assert.equal(first.data.sets[0].id, setId)
    assert.equal(first.data.sets[0].name, "Original title")
    assert.equal(first.data.sets[0].cards[0].image, "data:image/png;base64,test")
    assert.equal(first.data.coins, 225)
    assert.deepEqual(first.data.stats, {})
    assert.equal(first.data.pets.length, 3)
    assert.equal(first.data.pets.find(p => p.id === "dog").deathTime, 1900000000000)
    assert.equal(first.data.pets.find(p => p.id === "dog").nickname, "Buddy")
    assert.equal(first.data.pets.find(p => p.id === "snake").deathTime, 1800000000000)
    assert.equal(first.data.pets.find(p => p.id === "cactus").deathTime, 1850000000000)
    const next = { ...first.data, coins: 230 }
    await db.query("select public.save_account_data($1, $2::jsonb, $3::uuid)", [first.revision, JSON.stringify(next), "30000000-0000-4000-8000-000000000001"])
    await db.exec("reset role;")
    await db.exec(migration)
    await db.exec("set role authenticated;")
    assert.equal((await load()).data.coins, 230)
    await db.exec("reset role;")
    const legacy = (await db.query("select title from public.flashcard_sets where id = $1", [setId])).rows[0]
    assert.equal(legacy.title, "Original title")
    assert.equal((await db.query("select count(*)::int as count from public.user_pets")).rows[0].count, 4)
    // Unrecognized JSON must not commit an empty pet collection and hide legacy data.
    await db.exec(`update public.user_pets set pet_data = '{"unknown":"format"}' where user_id = '${bob}';
      set role authenticated; set request.jwt.claim.sub = '${bob}';`)
    await assert.rejects(load(), /missing a valid id or deathTime/)
    assert.equal((await db.query("select * from public.account_data")).rows.length, 0)
    await db.exec(`reset role; update public.user_pets set pet_data = '[]' where user_id = '${bob}';
      set role authenticated;`)
    assert.deepEqual((await load()).data.pets, [])
  } finally { await db.close() }
})

const source = readFileSync(new URL("../lib/account-data.ts", import.meta.url), "utf8")
const compiled = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } }).outputText
const { emptyData, applyOperation } = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString("base64")}`)

test("purchases and pet care update coins and inventory together", () => {
  let data = { ...emptyData(), coins: 100 }
  data = applyOperation(data, { type: "purchase", kind: "pet", id: "dog", cost: 50, deathTime: 5000 })
  assert.equal(data.coins, 50)
  assert.equal(data.pets.length, 1)
  assert.deepEqual(applyOperation(data, { type: "purchase", kind: "pet", id: "dog", cost: 50, deathTime: 6000 }), data)
  const fed = applyOperation(data, { type: "pet-care", id: "dog", cost: 10, now: 1000, revive: false })
  assert.equal(fed.coins, 40)
  assert.equal(fed.pets[0].deathTime, 5000 + 30 * 60 * 1000)
  assert.deepEqual(applyOperation(data, { type: "pet-care", id: "dog", cost: 10, now: 6000, revive: false }), data)
  assert.throws(() => applyOperation(data, { type: "purchase", kind: "avatar", id: "robot", cost: 150 }), /Not enough/)
})

test("guest import is idempotent and preserves newer cloud sets and pets", () => {
  const cloud = { ...emptyData(), coins: 200, sets: [{ id: "one", name: "New", cards: [] }], pets: [{ id: "dog", deathTime: 9000 }] }
  const guest = { ...emptyData(), coins: 100, sets: [{ id: "one", name: "Old", cards: [] }, { id: "two", name: "Guest", cards: [] }], pets: [{ id: "dog", deathTime: 2000 }], ownedAvatars: ["default", "robot"], currentAvatar: "robot" }
  const operation = { type: "import", id: "import-one", data: guest }
  const merged = applyOperation(cloud, operation)
  assert.equal(merged.coins, 200)
  assert.equal(merged.sets[0].name, "New")
  assert.equal(merged.sets.length, 2)
  assert.equal(merged.pets[0].deathTime, 9000)
  assert.equal(merged.currentAvatar, "robot")
  assert.deepEqual(applyOperation(merged, operation), merged)
})

test("stale card edits cannot overwrite another device's edit", () => {
  const card = { question: "Before", answer: "A" }
  const data = { ...emptyData(), sets: [{ id: "one", name: "Set", cards: [card] }] }
  const updated = applyOperation(data, { type: "edit-card", id: "one", index: 0, before: card, card: { question: "New", answer: "B" } })
  assert.throws(() => applyOperation(updated, { type: "edit-card", id: "one", index: 0, before: card }), /another device/)
  assert.equal(updated.sets[0].cards[0].question, "New")
  const reordered = { ...data, sets: [{ id: "one", name: "Set", cards: [{ answer: "A", question: "Before" }] }] }
  assert.equal(applyOperation(reordered, { type: "edit-card", id: "one", index: 0, before: card, card: { question: "Edited", answer: "A" } }).sets[0].cards[0].question, "Edited")
})

test("database upgrade, account isolation, conflict detection, and lost-response retries", async () => {
  const db = new PGlite()
  try {
    await db.exec(`create role anon; create role authenticated;
      create schema auth;
      create table auth.users (id uuid primary key);
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
      grant usage on schema auth to anon, authenticated;
      grant execute on function auth.uid() to anon, authenticated;`)
    await db.exec(readFileSync(new URL("../supabase/schema.sql", import.meta.url), "utf8"))
    const migration = readFileSync(new URL("../supabase/migrations/20260917_account_sync.sql", import.meta.url), "utf8")
    await db.exec(migration)
    await db.exec(migration)
    const alice = "00000000-0000-4000-8000-000000000001"
    const bob = "00000000-0000-4000-8000-000000000002"
    await db.exec(`insert into auth.users values ('${alice}'), ('${bob}');
      update public.profiles set coins = 100, stats = '{"quizzes":3}' where id = '${alice}';
      insert into public.flashcard_sets (user_id,id,name,cards) values ('${alice}', 'legacy', 'My cards', '[]');
      insert into public.user_pets (user_id,pet_id,death_time) values ('${alice}', 'dog', 1000);
      set role authenticated; set request.jwt.claim.sub = '${alice}';`)
    const load = async () => (await db.query("select public.load_account_data() as value")).rows[0].value
    const save = async (revision, data, id) => (await db.query("select public.save_account_data($1, $2::jsonb, $3::uuid) as value", [revision, JSON.stringify(data), id])).rows[0].value
    const first = await load()
    assert.equal(first.data.coins, 100)
    assert.equal(first.data.sets[0].id, "legacy")
    assert.equal(first.data.pets[0].id, "dog")
    assert.deepEqual(first.data.stats, { quizzes: 3 })
    const change = applyOperation(first.data, { type: "coins", amount: 5 })
    const id1 = "10000000-0000-4000-8000-000000000001"
    const saved = await save(first.revision, change, id1)
    assert.equal(saved.applied, true)
    assert.equal(saved.data.coins, 105)
    // A second device using the old revision receives the current data without overwriting it.
    const id2 = "10000000-0000-4000-8000-000000000002"
    const stale = await save(first.revision, { ...first.data, coins: 102 }, id2)
    assert.equal(stale.applied, false)
    const rebased = await save(stale.revision, applyOperation(stale.data, { type: "coins", amount: 2 }), id2)
    assert.equal(rebased.data.coins, 107)
    const duplicate = await save(first.revision, change, id1)
    assert.equal(duplicate.applied, true)
    assert.equal(duplicate.data.coins, 107)
    await assert.rejects(save(duplicate.revision, { ...duplicate.data, coins: -1 }, "10000000-0000-4000-8000-000000000003"), /Invalid account data/)
    assert.equal((await load()).data.coins, 107)
    await assert.rejects(db.exec("update public.account_data set revision = 999"), /permission denied/)
    await db.exec(`set request.jwt.claim.sub = '${bob}';`)
    assert.equal((await load()).data.coins, 0)
    assert.equal((await db.query("select * from public.account_mutations")).rows.length, 0)
    assert.equal((await db.query("select * from public.account_data")).rows.length, 1)
    await db.exec("set role anon;")
    await assert.rejects(load(), /permission denied/)
  } finally { await db.close() }
})
