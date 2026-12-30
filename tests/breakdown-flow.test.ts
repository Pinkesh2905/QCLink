// The Request → Completion → Analysis flow against a real database: statuses, stock and delete rules.
//
// Runs only when a LOCAL test server is named, so it can never touch a real database:
//   TEST_DB_HOST=127.0.0.1 TEST_DB_PORT=3306 TEST_DB_USER=root TEST_DB_PASSWORD=… npm test
// It drops and recreates the database TEST_DB_NAME (default qclink_breakdown_test).

import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import mysql from 'mysql2/promise';
import { breakdownRequestSchema, updateAnalysisSchema, updateCompletionSchema } from '@/validators/breakdown';

const host = process.env.TEST_DB_HOST ?? '';
const name = process.env.TEST_DB_NAME || 'qclink_breakdown_test';
const usable = (host === '127.0.0.1' || host === 'localhost') && /^\w+_test$/.test(name);

const COMPANY = 1;
const USER = 1;

describe('breakdown flow', { skip: usable ? false : 'set TEST_DB_HOST=127.0.0.1 (and user/password) to run' }, () => {
  let db: mysql.Connection;
  let records: typeof import('@/lib/breakdown-records');

  before(async () => {
    const server = {
      host,
      port: Number(process.env.TEST_DB_PORT || 3306),
      user: process.env.TEST_DB_USER,
      password: process.env.TEST_DB_PASSWORD,
    };
    db = await mysql.createConnection({ ...server, multipleStatements: true, dateStrings: true });
    await db.query(`DROP DATABASE IF EXISTS ${name}; CREATE DATABASE ${name}; USE ${name};`);
    await db.query(readFileSync(new URL('./db/base-schema.sql', import.meta.url), 'utf8'));
    await db.query(readFileSync(new URL('../migrations/006_breakdown_modules.sql', import.meta.url), 'utf8'));
    await db.query(`
      INSERT INTO Companies VALUES (1, 'Test Foundry');
      INSERT INTO Users VALUES (1, 'Tester');
      INSERT INTO Employees (CompanyID, EmployeeUID, EmployeeName, Email, OwnerUserID) VALUES (1, 'Emp01', 'Ravi', 'ravi@example.test', 1);
      INSERT INTO MaintMachines (CompanyID, MUID, MachineName, MachineIdNo, Department, Criticality, OwnerUserID)
        VALUES (1, 'MUID01', 'Moulding Machine', 'MM-1', 'Molding', 'Critical', 1);
      INSERT INTO Categories VALUES (1, 'Spares');
      INSERT INTO UnitOfStock VALUES (1, 'Nos');
      INSERT INTO Items (CompanyID, ItemUID, ItemName, CategoryID, UOMID, CurrentStock)
        VALUES (1, 'Item01', 'Bearing', 1, 1, 10), (1, 'Item02', 'Seal', 1, 1, 5), (1, 'Item03', 'Grease', 1, 1, NULL);
    `);

    Object.assign(process.env, {
      DB_HOST: host,
      DB_PORT: String(server.port),
      DB_USER: server.user,
      DB_PASSWORD: server.password,
      DB_NAME: name,
    });
    records = await import('@/lib/breakdown-records');
  });

  after(async () => {
    const { getPool } = await import('@/lib/db');
    await getPool().end();
    await db.query(`DROP DATABASE IF EXISTS ${name}`);
    await db.end();
  });

  const one = async (sql: string) => {
    const [rows] = await db.query(sql);
    return (rows as Record<string, unknown>[])[0];
  };
  const stock = async (item: string) => {
    const value = (await one(`SELECT CurrentStock FROM Items WHERE ItemUID = '${item}'`)).CurrentStock;
    return value === null ? null : Number(value);
  };
  const statusOf = async (table: string, key: string, id: string) => (await one(`SELECT Status FROM ${table} WHERE ${key} = '${id}'`)).Status;

  const request = (over: Record<string, unknown> = {}) =>
    breakdownRequestSchema.parse({
      EntryOf: 'BREAKDOWN', MUID: 'MUID01', Criticality: ['URGENT'], BDDate: '2026-03-10', StartTime: '06:30', Shift: 'SHIFT_1',
      Nature: 'Motor tripped', RaisedByEmployeeUID: 'Emp01', ...over,
    });
  const completion = (spares: [string, number][], over: Record<string, unknown> = {}) =>
    updateCompletionSchema.parse({
      Category: 'ELECTRICAL', CompletionDate: '2026-03-11', WorkStartTime: '07:00', CompletionTime: '07:59', DoneByEmployeeUID: 'Emp01',
      CompletionRemark: 'Replaced', MachineCondition: 'MACHINE_OK', Spares: spares.map(([ItemUID, Qty]) => ({ ItemUID, Qty })), ...over,
    });
  const analysis = (status: string) =>
    updateAnalysisSchema.parse({
      AnalysisStatus: status, AnalysisRemark: 'r', FinalAction: 'SPARES_REPLACED', Phenomenon: 'p', Symptom: 's',
      Actions: [{ ActionPlan: 'Monthly check', ResponsibleEmployeeUID: 'Emp01' }],
    });

  let bdr: string;
  let bdc: string;
  let bda: string;

  test('a new request is Submitted, with its under date from the cut-off', async () => {
    bdr = await records.createRequest(COMPANY, USER, request());
    assert.equal(bdr, 'BDREQ01');
    const row = await one(`SELECT Status, UnderDate, DurationMinutes FROM BreakdownRequests WHERE BDRUID = '${bdr}'`);
    assert.deepEqual({ ...row }, { Status: 'SUBMITTED', UnderDate: '2026-03-09', DurationMinutes: 0 });
  });

  test('completing it takes the spares from stock and marks the request Completed', async () => {
    const result = await records.createCompletion(COMPANY, USER, bdr, completion([['Item01', 3], ['Item03', 2]]));
    bdc = result.uid;
    assert.equal(await statusOf('BreakdownRequests', 'BDRUID', bdr), 'COMPLETED');
    assert.equal(await statusOf('BreakdownCompletions', 'BDCUID', bdc), 'SUBMITTED');
    assert.equal(await stock('Item01'), 7);
    assert.equal(await stock('Item03'), null); // no stock figure: left alone
    const row = await one(`SELECT DurationMinutes, UnderDate FROM BreakdownCompletions WHERE BDCUID = '${bdc}'`);
    assert.deepEqual({ ...row }, { DurationMinutes: 25 * 60 + 29, UnderDate: '2026-03-10' });
  });

  test('a request can be completed only once, and is then locked', async () => {
    await assert.rejects(records.createCompletion(COMPANY, USER, bdr, completion([['Item01', 1]])), /already been completed/);
    await assert.rejects(records.updateRequest(COMPANY, USER, bdr, request({ Nature: 'x' })), /completed/);
    assert.equal(await stock('Item01'), 7);
  });

  test('editing moves only the difference in stock', async () => {
    await records.updateCompletion(COMPANY, USER, bdc, completion([['Item01', 5]]));
    assert.equal(await stock('Item01'), 5);
    await records.updateCompletion(COMPANY, USER, bdc, completion([['Item02', 2]])); // item changed in the row
    assert.equal(await stock('Item01'), 10);
    assert.equal(await stock('Item02'), 3);
  });

  test('using more than is in stock saves with a warning', async () => {
    const result = await records.updateCompletion(COMPANY, USER, bdc, completion([['Item02', 8]]));
    assert.equal(await stock('Item02'), -3);
    assert.equal(result.warnings.length, 1);
  });

  test('a failed save changes neither the record nor the stock', async () => {
    await assert.rejects(records.updateCompletion(COMPANY, USER, bdc, completion([['Item01', 4], ['Item99', 1]])), /not found/);
    assert.equal(await stock('Item01'), 10);
    assert.equal(await stock('Item02'), -3);
  });

  test('a completion cannot be before the breakdown', async () => {
    await assert.rejects(
      records.updateCompletion(COMPANY, USER, bdc, completion([], { CompletionDate: '2026-03-10', CompletionTime: '06:00', WorkStartTime: '06:00' })),
      /before the breakdown/
    );
  });

  test('the analysis status flows back to the completion', async () => {
    bda = await records.createAnalysis(COMPANY, USER, bdc, analysis('IN_PROGRESS'));
    assert.equal(await statusOf('BreakdownCompletions', 'BDCUID', bdc), 'IN_PROGRESS');
    await assert.rejects(records.createAnalysis(COMPANY, USER, bdc, analysis('IN_PROGRESS')), /already has an analysis/);
    await records.updateAnalysis(COMPANY, USER, bda, analysis('ANALYSIS_DONE'));
    assert.equal(await statusOf('BreakdownCompletions', 'BDCUID', bdc), 'ANALYSIS_DONE');
  });

  test('records further down the flow block editing and deleting', async () => {
    await assert.rejects(records.deleteRequest(COMPANY, USER, bdr), /has a completion/);
    await assert.rejects(records.deleteCompletion(COMPANY, USER, bdc), /has an analysis/);
    await assert.rejects(records.updateCompletion(COMPANY, USER, bdc, completion([])), /has an analysis/);
  });

  test('deleting steps back: statuses reopen and stock returns', async () => {
    await records.deleteAnalysis(COMPANY, USER, bda);
    assert.equal(await statusOf('BreakdownCompletions', 'BDCUID', bdc), 'SUBMITTED');
    assert.equal((await one('SELECT COUNT(*) AS n FROM BreakdownPreventiveActions')).n, 0);
    await records.deleteCompletion(COMPANY, USER, bdc);
    assert.equal(await statusOf('BreakdownRequests', 'BDRUID', bdr), 'SUBMITTED');
    assert.equal(await stock('Item02'), 5);
    assert.equal((await one('SELECT COUNT(*) AS n FROM BreakdownSpares')).n, 0);
    await records.deleteRequest(COMPANY, USER, bdr);
    assert.equal((await one('SELECT COUNT(*) AS n FROM BreakdownRequests')).n, 0);
  });

  test('two completions of one request at the same moment: only one is saved', async () => {
    const id = await records.createRequest(COMPANY, USER, request());
    const results = await Promise.allSettled([
      records.createCompletion(COMPANY, USER, id, completion([['Item01', 1]])),
      records.createCompletion(COMPANY, USER, id, completion([['Item01', 1]])),
    ]);
    assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
    assert.equal(await stock('Item01'), 9);
  });
});
