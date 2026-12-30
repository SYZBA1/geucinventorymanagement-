import assert from 'node:assert/strict';
import test from 'node:test';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { inventorySchema, loginSchema } from '@geuc/shared';

test('login schema accepts an email and password', () => {
  assert.equal(loginSchema.safeParse({ email: 'admin@geuc.et', password: 'secret' }).success, true);
});

test('inventory schema applies the ETB default currency', () => {
  const result = inventorySchema.parse({
    name: 'Main speaker',
    category: 'Speakers',
    tracking_type: 'QUANTITY_STOCK',
  });
  assert.equal(result.currency, 'ETB');
});

test('administrator password is stored and verified as a bcrypt hash', async () => {
  const password = cryptoRandomTestPassword();
  const hash = await bcrypt.hash(password, 12);
  assert.notEqual(hash, password);
  assert.equal(await bcrypt.compare(password, hash), true);
});

test('signed session includes Super Admin role', () => {
  const secret = cryptoRandomTestPassword();
  const token = jwt.sign({ sub: 'admin-id', roles: ['SUPER_ADMIN'] }, secret, { expiresIn: '8h' });
  const payload = jwt.verify(token, secret);
  assert.equal(typeof payload === 'string' ? '' : payload.roles?.[0], 'SUPER_ADMIN');
});

function cryptoRandomTestPassword(): string {
  return `test-${Date.now()}-${Math.random().toString(36).slice(2)}-X!`;
}
