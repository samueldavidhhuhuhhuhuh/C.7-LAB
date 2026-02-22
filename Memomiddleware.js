class CacheNode {
  constructor(cacheKey, cachedResponseData, expirationTimestamp) {
    this.cacheKey = cacheKey;
    this.cachedResponseData = cachedResponseData;
    this.expirationTimestamp = expirationTimestamp;
    this.lessRecentlyUsedNode = null;
    this.moreRecentlyUsedNode = null;
  }
}

class LRUCache {
  constructor({ maximumEntries = 100, timeToLiveMs = 60000 } = {}) {
    this.maximumEntries = maximumEntries;
    this.timeToLiveMs = timeToLiveMs;
    this.totalCachedEntries = 0;
    this.entryMapByKey = {};
    this.mostRecentlyUsedSentinel = new CacheNode(null, null, null);
    this.leastRecentlyUsedSentinel = new CacheNode(null, null, null);
    this.mostRecentlyUsedSentinel.moreRecentlyUsedNode = this.leastRecentlyUsedSentinel;
    this.leastRecentlyUsedSentinel.lessRecentlyUsedNode = this.mostRecentlyUsedSentinel;
  }

  _insertAsMostRecentlyUsed(targetNode) {
    targetNode.lessRecentlyUsedNode = this.mostRecentlyUsedSentinel;
    targetNode.moreRecentlyUsedNode = this.mostRecentlyUsedSentinel.moreRecentlyUsedNode;
    this.mostRecentlyUsedSentinel.moreRecentlyUsedNode.lessRecentlyUsedNode = targetNode;
    this.mostRecentlyUsedSentinel.moreRecentlyUsedNode = targetNode;
  }

  _detachNodeFromList(targetNode) {
    targetNode.lessRecentlyUsedNode.moreRecentlyUsedNode = targetNode.moreRecentlyUsedNode;
    targetNode.moreRecentlyUsedNode.lessRecentlyUsedNode = targetNode.lessRecentlyUsedNode;
  }

  _promoteToMostRecentlyUsed(targetNode) {
    this._detachNodeFromList(targetNode);
    this._insertAsMostRecentlyUsed(targetNode);
  }

  _evictLeastRecentlyUsedEntry() {
    const leastRecentlyUsedNode = this.leastRecentlyUsedSentinel.lessRecentlyUsedNode;
    if (leastRecentlyUsedNode === this.mostRecentlyUsedSentinel) return;
    this._detachNodeFromList(leastRecentlyUsedNode);
    delete this.entryMapByKey[leastRecentlyUsedNode.cacheKey];
    this.totalCachedEntries -= 1;
  }

  get(cacheKey) {
    const existingNode = this.entryMapByKey[cacheKey];
    if (!existingNode) return null;

    const currentTimestamp = Date.now();

    if (currentTimestamp > existingNode.expirationTimestamp) {
      this._detachNodeFromList(existingNode);
      delete this.entryMapByKey[cacheKey];
      this.totalCachedEntries -= 1;
      return null;
    }

    existingNode.expirationTimestamp = currentTimestamp + this.timeToLiveMs;
    this._promoteToMostRecentlyUsed(existingNode);

    return existingNode.cachedResponseData;
  }

  set(cacheKey, responseDataToCache) {
    const newExpirationTimestamp = Date.now() + this.timeToLiveMs;

    if (this.entryMapByKey[cacheKey]) {
      const existingNode = this.entryMapByKey[cacheKey];
      existingNode.cachedResponseData = responseDataToCache;
      existingNode.expirationTimestamp = newExpirationTimestamp;
      this._promoteToMostRecentlyUsed(existingNode);
      return;
    }

    if (this.totalCachedEntries >= this.maximumEntries) {
      this._evictLeastRecentlyUsedEntry();
    }

    const newCacheNode = new CacheNode(cacheKey, responseDataToCache, newExpirationTimestamp);
    this.entryMapByKey[cacheKey] = newCacheNode;
    this._insertAsMostRecentlyUsed(newCacheNode);
    this.totalCachedEntries += 1;
  }

  purgeExpiredEntries() {
    const currentTimestamp = Date.now();

    const expiredCacheKeys = Object.keys(this.entryMapByKey).filter(
      (cacheKey) => currentTimestamp > this.entryMapByKey[cacheKey].expirationTimestamp
    );

    expiredCacheKeys.forEach((expiredKey) => {
      this._detachNodeFromList(this.entryMapByKey[expiredKey]);
      delete this.entryMapByKey[expiredKey];
      this.totalCachedEntries -= 1;
    });

    return expiredCacheKeys.length;
  }

  getActiveCacheKeys() {
    const currentTimestamp = Date.now();
    return Object.keys(this.entryMapByKey).filter(
      (cacheKey) => currentTimestamp <= this.entryMapByKey[cacheKey].expirationTimestamp
    );
  }

  clearAllEntries() {
    this.entryMapByKey = {};
    this.mostRecentlyUsedSentinel.moreRecentlyUsedNode = this.leastRecentlyUsedSentinel;
    this.leastRecentlyUsedSentinel.lessRecentlyUsedNode = this.mostRecentlyUsedSentinel;
    this.totalCachedEntries = 0;
  }
}

function buildCacheKey(incomingRequest) {
  const httpMethod = incomingRequest.method.toUpperCase();
  const requestPath = incomingRequest.path;

  const alphabeticallySortedQueryParams = Object.keys(incomingRequest.query)
    .sort()
    .reduce((sortedParamsAccumulator, paramName) => {
      sortedParamsAccumulator[paramName] = incomingRequest.query[paramName];
      return sortedParamsAccumulator;
    }, {});

  const serializedQueryString = Object.keys(alphabeticallySortedQueryParams).length
    ? `?${new URLSearchParams(alphabeticallySortedQueryParams).toString()}`
    : '';

  return `${httpMethod}:${requestPath}${serializedQueryString}`;
}

function memoMiddleware(userConfiguration = {}) {
  const { max: maximumCacheEntries = 50, maxAge: timeToLiveMs = 30000 } = userConfiguration;

  if (typeof maximumCacheEntries !== 'number' || maximumCacheEntries < 1)
    throw new Error('[memoMiddleware] config.max must be a positive integer');
  if (typeof timeToLiveMs !== 'number' || timeToLiveMs < 1)
    throw new Error('[memoMiddleware] config.maxAge must be a positive number (ms)');

  const responseCache = new LRUCache({ maximumEntries: maximumCacheEntries, timeToLiveMs });

  const backgroundSweepIntervalMs = Math.max(5000, Math.floor(timeToLiveMs / 2));
  const backgroundSweepTimer = setInterval(() => {
    const numberOfPurgedEntries = responseCache.purgeExpiredEntries();
    if (numberOfPurgedEntries > 0) {
      console.log(
        `[memoMiddleware] Purged ${numberOfPurgedEntries} expired entries. ` +
        `Cache size: ${responseCache.totalCachedEntries}/${maximumCacheEntries}`
      );
    }
  }, backgroundSweepIntervalMs);

  if (backgroundSweepTimer.unref) backgroundSweepTimer.unref();

  return function memoizationMiddleware(req, res, next) {
    const isCacheableHttpMethod = req.method === 'GET' || req.method === 'HEAD';
    if (!isCacheableHttpMethod) return next();

    const requestCacheKey = buildCacheKey(req);
    const cachedResponse = responseCache.get(requestCacheKey);

    if (cachedResponse !== null) {
      res.setHeader('X-Cache', 'HIT');
      res.setHeader('Content-Type', cachedResponse.contentType || 'application/json');
      return res.status(cachedResponse.httpStatusCode).send(cachedResponse.responseBody);
    }

    res.setHeader('X-Cache', 'MISS');

    const originalJsonMethod = res.json.bind(res);
    const originalSendMethod = res.send.bind(res);

    res.json = function (responseBodyObject) {
      const isSuccessfulResponse = res.statusCode >= 200 && res.statusCode < 300;
      if (isSuccessfulResponse) {
        responseCache.set(requestCacheKey, {
          httpStatusCode: res.statusCode,
          contentType: 'application/json',
          responseBody: JSON.stringify(responseBodyObject),
        });
      }
      return originalJsonMethod(responseBodyObject);
    };

    res.send = function (responseBodyRaw) {
      const isSuccessfulResponse = res.statusCode >= 200 && res.statusCode < 300;
      const isNotAlreadyCached = !responseCache.get(requestCacheKey);
      if (isNotAlreadyCached && isSuccessfulResponse) {
        responseCache.set(requestCacheKey, {
          httpStatusCode: res.statusCode,
          contentType: res.getHeader('Content-Type') || 'text/plain',
          responseBody: responseBodyRaw,
        });
      }
      return originalSendMethod(responseBodyRaw);
    };

    next();
  };
}

module.exports = memoMiddleware;
module.exports.LRUCache = LRUCache;
module.exports.buildCacheKey = buildCacheKey;