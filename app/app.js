'use strict';

const http = require('node:http');
const { randomUUID } = require('node:crypto');

const MAX_BODY_BYTES = 16 * 1024;
const BIRTH_COLUMNS = 'id, given_name, family_name, date_of_birth, place_of_birth, created_at';
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function sendJson(res, status, body, headers = {}) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', ...headers });
  res.end(JSON.stringify(body));
}

async function readJsonBody(req) {
  const chunks = [];
  let size = 0;

  for await (const chunk of req) {
    size += chunk.length;
    if (size <= MAX_BODY_BYTES) {
      chunks.push(chunk);
    }
  }

  if (size > MAX_BODY_BYTES) {
    const error = new Error('Request body is too large');
    error.status = 413;
    throw error;
  }

  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    const error = new Error('Request body must be valid JSON');
    error.status = 400;
    throw error;
  }
}

function validateBirth(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return null;
  }

  const { given_name, family_name, date_of_birth, place_of_birth } = body;
  const nameFields = [given_name, family_name, place_of_birth];
  if (nameFields.some((value) => typeof value !== 'string' || value.trim().length === 0 || value.trim().length > 200)) {
    return null;
  }

  if (
    typeof date_of_birth !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}$/.test(date_of_birth) ||
    Number.isNaN(Date.parse(`${date_of_birth}T00:00:00.000Z`)) ||
    new Date(`${date_of_birth}T00:00:00.000Z`).toISOString().slice(0, 10) !== date_of_birth
  ) {
    return null;
  }

  return {
    given_name: given_name.trim(),
    family_name: family_name.trim(),
    date_of_birth,
    place_of_birth: place_of_birth.trim()
  };
}

function createApp({ db, logger = console }) {
  return http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');

    if (req.method === 'GET' && url.pathname === '/health') {
      sendJson(res, 200, { status: 'ok' });
      return;
    }

    if (req.method === 'POST' && url.pathname === '/births') {
      try {
        const birth = validateBirth(await readJsonBody(req));
        if (!birth) {
          sendJson(res, 400, { error: 'Invalid birth record' });
          return;
        }

        const id = randomUUID();
        const result = await db.query(
          `INSERT INTO births (id, given_name, family_name, date_of_birth, place_of_birth)
           VALUES ($1, $2, $3, $4, $5)
           RETURNING ${BIRTH_COLUMNS}`,
          [id, birth.given_name, birth.family_name, birth.date_of_birth, birth.place_of_birth]
        );
        sendJson(res, 201, result.rows[0], { location: `/births/${id}` });
      } catch (error) {
        if (error.status) {
          sendJson(res, error.status, { error: error.message });
          return;
        }
        logger.error('Failed to register birth', error);
        sendJson(res, 500, { error: 'Internal server error' });
      }
      return;
    }

    const birthMatch = req.method === 'GET' && url.pathname.match(/^\/births\/([^/]+)$/);
    if (birthMatch) {
      const [, id] = birthMatch;
      if (!UUID_PATTERN.test(id)) {
        sendJson(res, 400, { error: 'Invalid birth ID' });
        return;
      }

      try {
        const result = await db.query(
          `SELECT ${BIRTH_COLUMNS} FROM births WHERE id = $1`,
          [id]
        );
        if (result.rows.length === 0) {
          sendJson(res, 404, { error: 'Birth record not found' });
          return;
        }
        sendJson(res, 200, result.rows[0]);
      } catch (error) {
        logger.error('Failed to retrieve birth', error);
        sendJson(res, 500, { error: 'Internal server error' });
      }
      return;
    }

    sendJson(res, 404, { error: 'Not found' });
  });
}

module.exports = { createApp };
