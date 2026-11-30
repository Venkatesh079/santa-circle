import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { SantaStore } from '../lib/store.ts';
import { selectDrawSwap } from '../lib/participant-draw-reset.ts';

const password = 'private-admin-password';
async function setup(t) {
  const dir = mkdtempSync(join(tmpdir(), 'santa-person-reset-test-'));
  const db = new SantaStore(join(dir, 'test.sqlite'), 'admin', password, ['A', 'B', 'C', 'D']);
  t.after(() => { db.db.close(); rmSync(dir, { recursive: true, force: true }); });
  const people = await Promise.all(['A','B','C','D'].map(name => db.register(name, 'participant-password')));
  const admin = db.db.prepare('SELECT id FROM users WHERE admin = 1').get();
  const sessionToken = db.createSession(admin.id);
  db.enableDraw(admin.id);
  db.db.prepare('DELETE FROM assignments').run();
  people.forEach((p, i) => db.db.prepare('INSERT INTO assignments(giver,recipient) VALUES(?,?)').run(p.id, people[(i + 1) % 4].id));
  const input = { participantId: people[0].id, revision: db.drawRevision(), password, reason: 'Participant needs a different recipient', confirmed: true, sessionToken };
  return { db, people, admin, input };
}

test('individual reset changes exactly two recipients, preserves other draws and wishlists, and rejects stale retries', async t => {
  const { db, people: [a,b,c,d], admin, input } = await setup(t);
  db.saveWishlist(a.id, 'Books');
  db.reveal(a.id); db.reveal(b.id); db.reveal(d.id);
  assert.equal((await db.resetParticipantDraw(admin.id, input)).affectedName, c.name);
  const rows = db.db.prepare('SELECT * FROM assignments').all();
  assert.equal(new Set(rows.map(row => row.recipient)).size, 4);
  assert.ok(rows.every(row => row.giver !== row.recipient));
  const row = id => rows.find(row => row.giver === id);
  assert.equal(row(a.id).recipient, d.id);
  assert.equal(row(c.id).recipient, b.id);
  assert.equal(row(a.id).revealed, 0);
  assert.equal(row(c.id).revealed, 0);
  assert.equal(row(b.id).recipient, c.id); assert.equal(row(b.id).revealed, 1);
  assert.equal(row(d.id).recipient, a.id); assert.equal(row(d.id).revealed, 1);
  assert.equal(db.user(a.id).wishlist, 'Books');
  assert.equal(db.enabled(), true);
  assert.equal(db.db.prepare('SELECT participant_count FROM draw_reset_history').get().participant_count, 2);
  await assert.rejects(db.resetParticipantDraw(admin.id, input), /draw changed/);
});

test('individual reset checks admin, session, password, confirmation and safe availability without changing matches', async t => {
  const { db, people, admin, input } = await setup(t);
  const original = db.db.prepare('SELECT * FROM assignments ORDER BY giver').all();
  await assert.rejects(db.resetParticipantDraw(people[0].id, input), /Only the signed-in administrator/);
  await assert.rejects(db.resetParticipantDraw(admin.id, { ...input, sessionToken: 'wrong' }), /Only the signed-in administrator/);
  await assert.rejects(db.resetParticipantDraw(admin.id, { ...input, password: 'wrong' }), /Incorrect administrator password/);
  await assert.rejects(db.resetParticipantDraw(admin.id, { ...input, confirmed: false }), /Confirm the warning/);
  assert.deepEqual(db.db.prepare('SELECT * FROM assignments ORDER BY giver').all(), original);
  db.reveal(people[2].id);
  await assert.rejects(db.resetParticipantDraw(admin.id, input), /No safe swap/);
  assert.deepEqual(db.db.prepare('SELECT giver,recipient FROM assignments ORDER BY giver').all(), original.map(({giver,recipient}) => ({giver,recipient})).map(row => Object.assign(Object.create(null), row)));
});

test('a failed individual swap rolls back assignments, revision and audit', async t => {
  const { db, admin, input } = await setup(t);
  const original = db.db.prepare('SELECT * FROM assignments ORDER BY giver').all();
  db.db.exec("CREATE TRIGGER fail_swap BEFORE INSERT ON assignments BEGIN SELECT RAISE(ABORT, 'simulated failure'); END");
  await assert.rejects(db.resetParticipantDraw(admin.id, input), /simulated failure/);
  assert.deepEqual(db.db.prepare('SELECT * FROM assignments ORDER BY giver').all(), original);
  assert.equal(db.drawRevision(), input.revision);
  assert.equal(db.db.prepare('SELECT count(*) AS total FROM draw_reset_history').get().total, 0);
});

test('two and three person cycles cannot be swapped without self matches', () => {
  for (const ids of [['a','b'], ['a','b','c']]) {
    assert.throws(() => selectDrawSwap(ids.map((giver, i) => ({ giver, recipient: ids[(i+1)%ids.length], revealed: 0 })), 'a'), /No safe swap/);
  }
});


test('backup failure leaves individual assignments untouched', async t => {
  const { db, admin, input } = await setup(t);
  const original = db.db.prepare('SELECT * FROM assignments ORDER BY giver').all();
  writeFileSync(join(dirname(db.filename), 'backups'), 'block backup directory');
  await assert.rejects(db.resetParticipantDraw(admin.id, input), /required private backup/);
  assert.deepEqual(db.db.prepare('SELECT * FROM assignments ORDER BY giver').all(), original);
  assert.equal(db.drawRevision(), input.revision);
});
