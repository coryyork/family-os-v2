const { randomBytes, scrypt } = require('crypto');
const { promisify } = require('util');
const scryptAsync = promisify(scrypt);

async function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  const buf = await scryptAsync(password, salt, 64);
  return `${buf.toString("hex")}.${salt}`;
}

async function main() {
  const hashedPassword = await hashPassword('testpass123');
  console.log('Hashed password for "testpass123":', hashedPassword);
  console.log('\nSQL to create test user:');
  console.log(`
INSERT INTO users (id, username, password, name, role, company_id)
VALUES (
  gen_random_uuid(),
  'test@dayzero.team',
  '${hashedPassword}',
  'Test User',
  'company_admin',
  (SELECT id FROM companies LIMIT 1)
) ON CONFLICT (username) DO UPDATE
SET password = EXCLUDED.password,
    name = EXCLUDED.name,
    role = EXCLUDED.role
RETURNING id, username, name, role;
`);
}

main().catch(console.error);
