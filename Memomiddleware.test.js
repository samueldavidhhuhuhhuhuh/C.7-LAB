const { LRUCache, buildCacheKey } = require('./Memomiddleware');

let totalPassedAssertions = 0;
let totalFailedAssertions = 0;

function assert(conditionResult, assertionDescription) {
  if (conditionResult) {
    console.log(`    ${assertionDescription}`);
    totalPassedAssertions++;
  } else {
    console.error(`    ${assertionDescription}`);
    totalFailedAssertions++;
  }
}

console.log('\n── 1. Basic get / set ──');

const basicCache = new LRUCache({ maximumEntries: 3, timeToLiveMs: 5000 });
basicCache.set('a', 1);
basicCache.set('b', 2);
basicCache.set('c', 3);

assert(basicCache.get('a') === 1,    'get existing key "a" returns 1');
assert(basicCache.get('b') === 2,    'get existing key "b" returns 2');
assert(basicCache.get('z') === null, 'get missing key returns null');
assert(basicCache.totalCachedEntries === 3, 'totalCachedEntries is 3 after 3 inserts');

console.log('\n── 2. LRU Eviction ──');

basicCache.get('a');
basicCache.get('b');
basicCache.set('d', 4);

assert(basicCache.get('c') === null, 'LRU entry "c" was evicted when maximumEntries (3) was exceeded');
assert(basicCache.get('d') === 4,    '"d" is accessible after insertion');
assert(basicCache.totalCachedEntries === 3, 'totalCachedEntries remains 3 after eviction');

console.log('\n── 3. Expiration ──');

const shortLivedCache = new LRUCache({ maximumEntries: 10, timeToLiveMs: 100 });
shortLivedCache.set('x', 'value-x');

assert(shortLivedCache.get('x') === 'value-x', 'entry "x" is accessible before expiry');

setTimeout(() => {
  assert(shortLivedCache.get('x') === null, 'entry "x" returns null after 110 ms (expired)');

  console.log('\n── 4. Expiration reset on access ──');

  const expirationResetCache = new LRUCache({ maximumEntries: 10, timeToLiveMs: 200 });
  expirationResetCache.set('y', 'value-y');

  setTimeout(() => {
    const valueAfterFirstAccess = expirationResetCache.get('y');
    assert(valueAfterFirstAccess === 'value-y', 'entry "y" is still valid at 100 ms');

    setTimeout(() => {
      assert(expirationResetCache.get('y') === 'value-y', 'entry "y" still valid at 250 ms because TTL was reset on access');

      setTimeout(() => {
        assert(expirationResetCache.get('y') === null, 'entry "y" is expired 450 ms after last access');

        console.log('\n── 5. purgeExpiredEntries filter pipeline ──');

        const purgeTestCache = new LRUCache({ maximumEntries: 10, timeToLiveMs: 50 });
        purgeTestCache.set('p1', 'alpha');
        purgeTestCache.set('p2', 'beta');
        purgeTestCache.set('p3', 'gamma');
        assert(purgeTestCache.totalCachedEntries === 3, 'totalCachedEntries is 3 before purge');

        setTimeout(() => {
          const numberOfRemovedEntries = purgeTestCache.purgeExpiredEntries();
          assert(numberOfRemovedEntries === 3,              'purgeExpiredEntries removed 3 entries');
          assert(purgeTestCache.totalCachedEntries === 0,   'totalCachedEntries is 0 after purge');
          assert(purgeTestCache.get('p1') === null,         'p1 is no longer accessible after purge');

          console.log('\n── 6. buildCacheKey ──');

          const buildFakeRequest = (httpMethod, urlPath, queryParams) => ({
            method: httpMethod,
            path: urlPath,
            query: queryParams,
          });

          const keyWithParamsOrderAB = buildCacheKey(buildFakeRequest('GET', '/api/users', { page: '2', limit: '10' }));
          const keyWithParamsOrderBA = buildCacheKey(buildFakeRequest('GET', '/api/users', { limit: '10', page: '2' }));
          assert(keyWithParamsOrderAB === keyWithParamsOrderBA, 'query params in different order produce the same cache key');

          const keyWithoutQueryParams = buildCacheKey(buildFakeRequest('GET', '/api/users', {}));
          assert(keyWithoutQueryParams === 'GET:/api/users', 'key without query params is "METHOD:PATH"');

          const postRequestKey = buildCacheKey(buildFakeRequest('POST', '/api/users', {}));
          assert(postRequestKey !== keyWithoutQueryParams, 'POST and GET produce different cache keys for the same path');

          console.log(`\n══ Results: ${totalPassedAssertions} passed, ${totalFailedAssertions} failed ══\n`);
        }, 60);
      }, 450);
    }, 150);
  }, 100);
}, 110);

console.log(`
`);