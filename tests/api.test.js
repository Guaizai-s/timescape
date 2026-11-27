import test from 'node:test';
import assert from 'node:assert/strict';
import { GET } from '../api/health.js';

test('健康接口如实报告浏览器持久化状态', async () => {
  const response = GET();
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal((await response.json()).persistence, 'browser-local');
});
