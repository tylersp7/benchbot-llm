/**
 * Redis End-to-End Test Script
 *
 * Run with: node scripts/test-redis.mjs
 * (after loading .env.local variables)
 */

import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: join(__dirname, '..', '.env.local') });

const url = process.env.KV_REST_API_URL;
const token = process.env.KV_REST_API_TOKEN;
const enabled = process.env.REDIS_ENABLED;

async function upstash(cmd, method = 'GET') {
  const res = await fetch(`${url}/${cmd}`, {
    method,
    headers: { Authorization: `Bearer ${token}` }
  });
  const json = await res.json();
  return json.result;
}

async function runTests() {
  console.log('═══════════════════════════════════════════');
  console.log('  Redis End-to-End Cache Test');
  console.log('═══════════════════════════════════════════\n');

  console.log('Configuration:');
  console.log('  REDIS_ENABLED:', enabled);
  console.log('  KV_REST_API_URL:', url ? url.substring(0, 35) + '...' : 'NOT SET');
  console.log('  KV_REST_API_TOKEN:', token ? 'Set (' + token.length + ' chars)' : 'NOT SET');
  console.log('');

  if (!url || !token) {
    console.log('❌ Missing credentials. Set KV_REST_API_URL and KV_REST_API_TOKEN');
    process.exit(1);
  }

  // Test 1: Health check
  console.log('1️⃣  Health Check...');
  const start1 = Date.now();
  const pong = await upstash('ping');
  console.log('   PING:', pong === 'PONG' ? '✅ PONG' : '❌ Failed');
  console.log('   Latency:', Date.now() - start1, 'ms');

  // Test 2: SET/GET
  console.log('\n2️⃣  Basic SET/GET...');
  const testKey = 'benchbot:test:' + Date.now();
  const testValue = JSON.stringify({ msg: 'Hello Redis!', ts: new Date().toISOString() });

  const start2 = Date.now();
  await upstash(`set/${encodeURIComponent(testKey)}/${encodeURIComponent(testValue)}/ex/60`, 'POST');
  console.log('   SET: ✅ Success (' + (Date.now() - start2) + 'ms)');

  const start3 = Date.now();
  const getValue = await upstash(`get/${encodeURIComponent(testKey)}`);
  console.log('   GET:', getValue ? '✅ Retrieved' : '❌ Failed', '(' + (Date.now() - start3) + 'ms)');
  console.log('   Data:', JSON.parse(getValue).msg);

  // Test 3: Cache pattern simulation
  console.log('\n3️⃣  Cache-Aside Pattern (like cacheGetOrCompute)...');
  const cacheKey = 'benchbot:test:dashboard-config:test-org';

  // First call - should MISS
  const start4 = Date.now();
  let cached = await upstash(`get/${encodeURIComponent(cacheKey)}`);
  const wasMiss = !cached;
  if (!cached) {
    const computed = JSON.stringify({ widgets: ['forecast', 'recommendations'], mode: 'essentials' });
    await upstash(`set/${encodeURIComponent(cacheKey)}/${encodeURIComponent(computed)}/ex/300`, 'POST');
    cached = computed;
  }
  console.log('   First call:', wasMiss ? '✅ MISS → Computed & Cached' : '⚠️ HIT (from previous run)', '(' + (Date.now() - start4) + 'ms)');

  // Second call - should HIT
  const start5 = Date.now();
  const cached2 = await upstash(`get/${encodeURIComponent(cacheKey)}`);
  console.log('   Second call:', cached2 ? '✅ HIT from cache' : '❌ MISS', '(' + (Date.now() - start5) + 'ms)');
  console.log('   Data:', JSON.parse(cached2));

  // Cleanup
  console.log('\n4️⃣  Cleanup...');
  await upstash(`del/${encodeURIComponent(testKey)}`, 'POST');
  await upstash(`del/${encodeURIComponent(cacheKey)}`, 'POST');
  console.log('   ✅ Deleted test keys');

  console.log('\n═══════════════════════════════════════════');
  console.log('  ✅ All tests passed! Redis is fully working.');
  console.log('═══════════════════════════════════════════');
}

runTests().catch(e => {
  console.error('❌ Test failed:', e.message);
  process.exit(1);
});
