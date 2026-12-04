'use strict';

const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { createApp } = require('./app');

const birth = {
  given_name: 'Ada',
  family_name: 'Lovelace',
  date_of_birth: '1815-12-10',
  place_of_birth: 'London'
};
const id = '71a9e3ce-c61f-4e31-bacb-e58c9b9bbeca';

let server;
let baseUrl;
let queries;
let records;

before(async () => {
  records = new Map();
  queries = [];
  const db = {
    async query(sql, values) {
      queries.push({ sql, values });
      if (sql.startsWith('INSERT')) {
        const record = {
          id: values[0],
          given_name: values[1],
          family_name: values[2],
          date_of_birth: values[3],
          place_of_birth: values[4],
          created_at: '2026-01-01T00:00:00.000Z'
        };
        records.set(record.id, record);
        return { rows: [record] };
      }
      return { rows: records.has(values[0]) ? [records.get(values[0])] : [] };
    }
  };

  server = createApp({ db, logger: { error() {} } });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
});

test('health endpoint returns an OK status', async () => {
  const response = await fetch(`${baseUrl}/health`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: 'ok' });
});

test('registers a birth and retrieves the created record', async () => {
  const createResponse = await fetch(`${baseUrl}/births`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(birth)
  });

  assert.equal(createResponse.status, 201);
  const created = await createResponse.json();
  assert.equal(createResponse.headers.get('location'), `/births/${created.id}`);
  assert.deepEqual(
    { given_name: created.given_name, family_name: created.family_name, date_of_birth: created.date_of_birth, place_of_birth: created.place_of_birth },
    birth
  );
  assert.match(queries[0].sql, /\$1, \$2, \$3, \$4, \$5/);

  const getResponse = await fetch(`${baseUrl}/births/${created.id}`);
  assert.equal(getResponse.status, 200);
  assert.deepEqual(await getResponse.json(), created);
});

test('rejects invalid birth data and malformed JSON', async () => {
  for (const body of [
    { ...birth, date_of_birth: '1815-02-30' },
    { ...birth, given_name: '   ' },
    { ...birth, place_of_birth: 'x'.repeat(201) }
  ]) {
    const response = await fetch(`${baseUrl}/births`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body)
    });
    assert.equal(response.status, 400);
  }

  const malformedResponse = await fetch(`${baseUrl}/births`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: '{'
  });
  assert.equal(malformedResponse.status, 400);
});

test('rejects request bodies larger than 16 KiB', async () => {
  const response = await fetch(`${baseUrl}/births`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ ...birth, extra: 'x'.repeat(16 * 1024) })
  });
  assert.equal(response.status, 413);
});

test('returns 400 for malformed IDs and 404 for absent records', async () => {
  assert.equal((await fetch(`${baseUrl}/births/not-a-uuid`)).status, 400);
  const response = await fetch(`${baseUrl}/births/${id}`);
  assert.equal(response.status, 404);
});
