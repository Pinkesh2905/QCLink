// Drafts: the title rules, and against a local database that a draft belongs to one person only.
//
// The database part runs only when a LOCAL test server is named (see breakdown-flow.test.ts). It drops
// and recreates the database <TEST_DB_NAME>_drafts.

import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import mysql from 'mysql2/promise';
import { MAX_DRAFTS_PER_MODULE, draftTitle, parseDraftId } from '@/lib/drafts';
import { draftContentSchema } from '@/validators/draft';

test('a draft is named from whatever has been filled in', () => {
  assert.equal(draftTitle('Sand Mixer', 'SM-01'), 'Sand Mixer · SM-01');
  assert.equal(draftTitle('', undefined, '  Motor\n tripped '), 'Motor tripped');
  assert.equal(draftTitle('', null), 'Untitled draft');
  assert.equal(draftTitle('x'.repeat(500)).length, 200);
});

test('only a plain number in the address opens a draft', () => {
  assert.equal(parseDraftId('12'), 12);
  for (const bad of [undefined, '', '0', '-1', '1.5', '1 OR 1=1', ['1', '2']]) assert.equal(parseDraftId(bad), null);
});

test('an unfinished form is accepted as it is, but not without limit', () => {
  assert.ok(draftContentSchema.safeParse({ title: 'x', data: { MachineName: '', Department: '' } }).success);
  assert.ok(!draftContentSchema.safeParse({ title: 'x', data: 'text' }).success);
  assert.ok(!draftContentSchema.safeParse({ title: 'x', data: { big: 'a'.repeat(200_001) } }).success);
});

const host = process.env.TEST_DB_HOST ?? '';
const name = `${process.env.TEST_DB_NAME || 'qclink_test'}_drafts`;
const usable = (host === '127.0.0.1' || host === 'localhost') && /^\w+_drafts$/.test(name);

describe('drafts in the database', { skip: usable ? false : 'set TEST_DB_HOST=127.0.0.1 (and user/password) to run' }, () => {
  let db: mysql.Connection;
  let store: typeof import('@/lib/drafts-store');

  const mine = { companyId: 1, userId: 1 };
  const colleague = { companyId: 1, userId: 2 };
  const otherCompany = { companyId: 2, userId: 1 };
  const content = { title: 'Half done', data: { MachineName: 'Mixer' } };

  before(async () => {
    const server = {
      host,
      port: Number(process.env.TEST_DB_PORT || 3306),
      user: process.env.TEST_DB_USER,
      password: process.env.TEST_DB_PASSWORD,
    };
    db = await mysql.createConnection({ ...server, multipleStatements: true });
    await db.query(`DROP DATABASE IF EXISTS ${name}; CREATE DATABASE ${name}; USE ${name};`);
    await db.query('CREATE TABLE Companies (CompanyID INT PRIMARY KEY, CompanyName VARCHAR(100) NOT NULL) ENGINE=InnoDB');
    await db.query("INSERT INTO Companies VALUES (1, 'A'), (2, 'B')");

    Object.assign(process.env, {
      DB_HOST: host,
      DB_PORT: String(server.port),
      DB_USER: server.user,
      DB_PASSWORD: server.password,
      DB_NAME: name,
    });
    store = await import('@/lib/drafts-store');
  });

  after(async () => {
    const { getPool } = await import('@/lib/db');
    await getPool().end();
    await db.query(`DROP DATABASE IF EXISTS ${name}`);
    await db.end();
  });

  test('before migration 007 the app carries on, and saving says why it cannot', async () => {
    assert.deepEqual(await store.listDrafts(mine, 'MachineMaster'), []);
    assert.equal(await store.getDraft(mine, 'MachineMaster', 1), null);
    await assert.rejects(store.createDraft(mine, 'MachineMaster', content), /not switched on yet/);
    await db.query(readFileSync(new URL('../migrations/007_form_drafts.sql', import.meta.url), 'utf8'));
  });

  test('a draft comes back as it was saved, and can be saved again', async () => {
    const id = await store.createDraft(mine, 'MachineMaster', content);
    assert.deepEqual((await store.getDraft(mine, 'MachineMaster', id))?.data, content.data);
    await store.updateDraft(mine, id, { title: 'Nearly done', data: { MachineName: 'Mixer 2' } });
    assert.deepEqual((await store.listDrafts(mine, 'MachineMaster')).map((d) => d.title), ['Nearly done']);
    // the same number under another module is not this draft
    assert.equal(await store.getDraft(mine, 'StoreMaster', id), null);
  });

  test('nobody else can see, change or delete it', async () => {
    const [{ id }] = await store.listDrafts(mine, 'MachineMaster');
    for (const other of [colleague, otherCompany]) {
      assert.deepEqual(await store.listDrafts(other, 'MachineMaster'), []);
      assert.equal(await store.getDraft(other, 'MachineMaster', id), null);
      assert.equal(await store.draftModule(other, id), null);
      await store.updateDraft(other, id, { title: 'taken', data: {} });
      await store.deleteDraft(other, id);
    }
    assert.deepEqual((await store.listDrafts(mine, 'MachineMaster')).map((d) => d.title), ['Nearly done']);
    await store.deleteDraft(mine, id);
    assert.deepEqual(await store.listDrafts(mine, 'MachineMaster'), []);
  });

  test(`one person keeps at most ${MAX_DRAFTS_PER_MODULE} drafts in a module`, async () => {
    for (let i = 0; i < MAX_DRAFTS_PER_MODULE; i++) await store.createDraft(mine, 'StoreMaster', content);
    await assert.rejects(store.createDraft(mine, 'StoreMaster', content), /Submit or delete one/);
    await store.createDraft(mine, 'QCMaster', content);
    await store.createDraft(colleague, 'StoreMaster', content);
  });
});
