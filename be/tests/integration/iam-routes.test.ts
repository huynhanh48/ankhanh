import { beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';

let app: Express;

beforeAll(async () => {
  process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test?schema=public';
  process.env.JWT_ACCESS_SECRET = 'a-very-long-test-access-secret-at-least-32-characters';
  process.env.JWT_REFRESH_SECRET = 'a-very-long-test-refresh-secret-at-least-32-characters';
  const module = await import('../../src/app.js');
  app = module.createApp();
});

describe('Phase 1 IAM routes', () => {
  it('exposes the canonical unauthenticated login route', async () => {
    const response = await request(app).post('/api/v1/auth/login').send({});
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  it.each(['/api/v1/me', '/api/v1/me/permissions', '/api/v1/users', '/api/v1/audit'])('requires a bearer token for %s', async (path) => {
    const response = await request(app).get(path);
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHORIZED');
  });
});
