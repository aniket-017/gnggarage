import { sql } from 'drizzle-orm';
import { eq } from 'drizzle-orm';
import { db, pool, schema as s } from '../src/db/index.js';

try {
  const version = await db.execute<{ version: string }>(sql`SELECT version() AS version`);
  console.log('Postgres version:', version.rows[0]?.version);

  const [user] = await db.select().from(s.users).where(eq(s.users.phone, '9876543210')).limit(1);
  console.log('Seeded user:', user ? `${user.name} (${user.phone})` : 'missing');
} finally {
  await pool.end();
}
