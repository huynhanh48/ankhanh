process.env.NODE_ENV = "test";
process.env.DATABASE_URL ??= "postgresql://test:test@localhost:5432/test?schema=public";
process.env.JWT_ACCESS_SECRET ??= "a-very-long-test-access-secret-at-least-32-characters";
process.env.JWT_REFRESH_SECRET ??= "a-very-long-test-refresh-secret-at-least-32-characters";
process.env.PUBLIC_TRACKING_BASE_URL ??= "http://localhost:5173/track";
