import test from 'node:test';
import assert from 'node:assert/strict';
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
