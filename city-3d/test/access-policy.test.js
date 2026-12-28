import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { canManageAccounts, canManageAiGovernance } from '../src/access-policy.js';

test('anonymous and missing identities receive no administrative access', () => {
  assert.equal(canManageAccounts(null), false);
  assert.equal(canManageAccounts(undefined), false);
  assert.equal(canManageAiGovernance(null), false);
});

test('only active admin and president identities can manage accounts', () => {
  assert.equal(canManageAccounts({ status: 'active', role: 'admin' }), true);
  assert.equal(canManageAccounts({ status: 'active', role: 'president' }), true);
  assert.equal(canManageAccounts({ status: 'active', role: 'agent' }), false);
  assert.equal(canManageAccounts({ status: 'pending', role: 'admin' }), false);
});

test('AI governance remains reserved to an active president', () => {
  assert.equal(canManageAiGovernance({ status: 'active', role: 'president' }), true);
  assert.equal(canManageAiGovernance({ status: 'active', role: 'admin' }), false);
  assert.equal(canManageAiGovernance({ status: 'pending', role: 'president' }), false);
});

test('the authentication overlay is hidden in the initial HTML before JavaScript loads', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const gate = html.match(/<section id="auth-gate"[^>]*>/)?.[0];
  assert.ok(gate, 'auth gate markup exists');
  assert.match(gate, /\\bhidden\\b/, 'auth gate starts hidden');
});
