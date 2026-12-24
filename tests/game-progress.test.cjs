const assert = require("node:assert/strict")
const { test } = require("node:test")
const fs = require("node:fs")
const ts = require("typescript")
require.extensions[".ts"] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText, filename)
const { emptyProgress, recordAnswer, recordSession, currentDay } = require("../lib/study-progress.ts")
const { createBackup, parseBackup, restoreBackup } = require("../lib/backup.ts")
const { writeLocalSave } = require("../lib/local-save.ts")
class MemoryStorage {
  constructor(values = {}) { this.values = { ...values }; this.failOnce = null }
  getItem(key) { return this.values[key] ?? null }
  setItem(key, value) { if (key === this.failOnce) { this.failOnce = null; throw new Error("Quota") }; this.values[key] = value }
  removeItem(key) { delete this.values[key] }
}
test("daily quests reset at midnight while totals and best streak survive", () => {
  let p = emptyProgress()
  for (const day of [1, 2, 3]) p = recordAnswer(p, true, new Date(2026, 11, day, 12))
  assert.equal(p.streak, 3)
  p.daily.claimed = ["cards"]
  p = currentDay(p, new Date(2026, 11, 4, 0))
  assert.equal(p.daily.answers, 0)
  assert.deepEqual(p.daily.claimed, [])
  assert.equal(p.answers, 3)
  p = recordAnswer(p, false, new Date(2026, 11, 6, 12))
  assert.equal(p.streak, 1)
  assert.equal(p.bestStreak, 3)
  assert.equal(p.xp, 32)
})
test("session stats keep the highest accuracy and award study XP", () => {
  let p = recordSession(emptyProgress(), "set", 5, 5)
  p = recordSession(p, "set", 3, 5)
  assert.equal(p.best.set, 100)
  assert.equal(p.perfect, 1)
  assert.equal(p.xp, 40)
  assert.equal(p.daily.sessions, 2)
})
test("backup round trip preserves existing data and never exports unrelated keys", () => {
  const original = new MemoryStorage({
    "flashquest-sets": JSON.stringify([{ id: "s", name: "Science", cards: [{ question: "Q", answer: "A" }] }]),
    "flashquest-coins": "225", "flashquest-pets": '[{"id":"dog","deathTime":123,"name":"Buddy","accessory":"bow"}]',
    "private-token": "not part of backup",
  })
  const backup = parseBackup(JSON.stringify(createBackup(original)))
  assert.equal(backup.data["private-token"], undefined)
  const target = new MemoryStorage({ "flashquest-coins": "1", "unrelated": "keep" })
  restoreBackup(backup, target)
  assert.equal(target.getItem("flashquest-coins"), "225")
  assert.equal(target.getItem("flashquest-pets"), original.getItem("flashquest-pets"))
  assert.equal(target.getItem("unrelated"), "keep")
})
test("invalid or unexpected backup content is rejected before writing", () => {
  const target = new MemoryStorage({ "flashquest-coins": "10" })
  const backup = createBackup(target)
  backup.data["flashquest-coins"] = "-3"
  assert.throws(() => restoreBackup(backup, target))
  assert.equal(target.getItem("flashquest-coins"), "10")
  backup.data["flashquest-coins"] = "10"
  backup.data["private-token"] = "bad"
  assert.throws(() => restoreBackup(backup, target))
})
test("a failed multi-key write restores the previous save", () => {
  const target = new MemoryStorage({ a: "old-a", b: "old-b", other: "untouched" })
  target.failOnce = "b"
  assert.throws(() => writeLocalSave({ a: "new-a", b: "new-b", c: "new-c" }, target))
  assert.deepEqual(target.values, { a: "old-a", b: "old-b", other: "untouched" })
})



test("missed-card review and repeated review leave full-set bests unchanged", () => {
  const full = recordSession(emptyProgress(), "set", 2, 5)
  const review = recordSession(full, "set", 3, 3, true)
  const replay = recordSession(review, "set", 3, 3, true)
  assert.equal(full.best.set, 40)
  assert.equal(review.best.set, 40)
  assert.equal(replay.best.set, 40)
  assert.equal(replay.sessions, 3)
  assert.equal(replay.xp, 60)
  assert.equal(recordSession(replay, "set", 4, 5).best.set, 80)
  assert.deepEqual(recordSession(emptyProgress(), "new", 1, 1, true).best, {})
})
const { setsSchema } = require("../lib/validation.ts")
test("legacy cards gain IDs; explicit IDs survive and duplicates are rejected", () => {
  const parsed = setsSchema.parse([{ id: "set", name: "Set", cards: [{ question: "Q", answer: "A" }, { id: "existing", question: "Q2", answer: "A2" }] }])
  assert.ok(parsed[0].cards[0].id)
  assert.equal(parsed[0].cards[1].id, "existing")
  assert.deepEqual(setsSchema.parse(parsed), parsed)
  assert.throws(() => setsSchema.parse([parsed[0], parsed[0]]), /Duplicate set/)
  assert.throws(() => setsSchema.parse([{ ...parsed[0], cards: [parsed[0].cards[1], parsed[0].cards[1]] }]), /Duplicate card/)
  assert.throws(() => setsSchema.parse([{ ...parsed[0], name: "  " }]), /blank/)
  assert.throws(() => setsSchema.parse([{ ...parsed[0], cards: [{ question: " ", answer: "A" }] }]), /blank/)
})
test("backup catalog and equipped ownership checks reject invalid saves without writing", () => {
  for (const [key, value] of [
    ["flashquest-avatar-current", "robot"], ["flashquest-active-bg", "unknown"],
    ["flashquest-avatars-owned", '["default","unknown"]'],
    ["flashquest-owned-bgs", '["default","default"]'],
    ["flashquest-shop", '["unknown-game"]'],
    ["flashquest-pets", '[{"id":"unknown","deathTime":1}]'],
    ["flashquest-pets", '[{"id":"dog","deathTime":1},{"id":"dog","deathTime":1}]'],
  ]) {
    const storage = new MemoryStorage({ "flashquest-coins": "99" })
    const backup = createBackup(storage)
    backup.data[key] = value
    assert.throws(() => restoreBackup(backup, storage))
    assert.deepEqual(storage.values, { "flashquest-coins": "99" })
  }
})
const { inspectImage, MAX_IMAGE_BYTES } = require("../lib/image-validation.ts")
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aSAAAAABJRU5ErkJggg==", "base64")
const imageURL = (buffer, mime = "image/png") => `data:${mime};base64,${buffer.toString("base64")}`
test("image checks reject remote/SVG, MIME spoofing, oversized and excessive-dimension images", () => {
  assert.equal(inspectImage(imageURL(png)).width, 1)
  assert.throws(() => inspectImage("https://example.com/image.png"), /remote/)
  assert.throws(() => inspectImage(imageURL(Buffer.from('<svg/>'), "image/svg+xml")), /SVG/)
  assert.throws(() => inspectImage(imageURL(Buffer.from('<svg/>'))), /valid image/)
  assert.throws(() => inspectImage(imageURL(png, "image/jpeg")), /valid image/)
  assert.throws(() => inspectImage("data:image/png;base64,!!!!"), /supported/)
  assert.throws(() => inspectImage(imageURL(Buffer.alloc(MAX_IMAGE_BYTES + 1))), /500 KB/)
  const large = Buffer.from(png); large.writeUInt32BE(2049, 16)
  assert.throws(() => inspectImage(imageURL(large)), /2048/)
})
test("aggregate image and text limits protect sets and backups before writes", () => {
  const padded = Buffer.alloc(400000); png.copy(padded)
  const card = { question: "Q", answer: "A", image: imageURL(padded) }
  assert.throws(() => setsSchema.parse([{ id: "s", name: "Set", cards: [card, card, card] }]), /1 MB/)
  const sets = [{ id: "s", name: "Set", cards: [card, card] }, { id: "s2", name: "Set2", cards: [card, card] }]
  assert.throws(() => setsSchema.parse(sets), /1.5 MB/)
  const target = new MemoryStorage({ "flashquest-coins": "17" })
  const backup = createBackup(target)
  backup.data["flashquest-sets"] = JSON.stringify([{ id: "s", name: "Set", cards: [{ question: "Q", answer: "A", image: "https://example.com/test.png" }] }])
  assert.throws(() => restoreBackup(backup, target), /remote/)
  assert.deepEqual(target.values, { "flashquest-coins": "17" })
  const textCard = { question: "Q".repeat(20000), answer: "A".repeat(20000) }
  backup.data["flashquest-sets"] = JSON.stringify([{ id: "s", name: "Set", cards: Array(51).fill(textCard) }])
  assert.throws(() => restoreBackup(backup, target), /too large/)
  assert.deepEqual(target.values, { "flashquest-coins": "17" })
})
