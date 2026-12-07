import "reflect-metadata";
import { strict as assert } from "assert";
import Redis from "ioredis";
import { SlotLockService } from "../src/redis/slot-lock.service";

async function main() {
  const originalRedisUrl = process.env.REDIS_URL;
  const servicesToDestroy: SlotLockService[] = [];

  const originals = {
    connect: Redis.prototype.connect,
    set: Redis.prototype.set,
    del: Redis.prototype.del,
    exists: Redis.prototype.exists,
    disconnect: Redis.prototype.disconnect,
  };

  try {
    process.env.REDIS_URL = "redis://fixture:6379";

    let redisKeyValue: string | null = null;
    let redisTtl = 0;
    (Redis.prototype as any).connect = async function () { return this; };
    (Redis.prototype as any).set = async function (key: string, value: string, mode: string, ttl: number, nx: string) {
      assert.equal(value, "LOCKED");
      assert.equal(mode, "EX");
      assert.equal(nx, "NX");
      if (redisKeyValue !== null) return null;
      redisKeyValue = key;
      redisTtl = ttl;
      return "OK";
    };
    (Redis.prototype as any).del = async function (key: string) {
      if (redisKeyValue !== key) return 0;
      redisKeyValue = null;
      redisTtl = 0;
      return 1;
    };
    (Redis.prototype as any).exists = async function (key: string) {
      return redisKeyValue === key ? 1 : 0;
    };
    (Redis.prototype as any).disconnect = function () { return undefined; };

    const redisService = new SlotLockService();
    servicesToDestroy.push(redisService);
    await redisService.onModuleInit();

    assert.equal(redisService.getLockKey("p1", "2030-01-01", "10:00"), "lock:slot:p1:2030-01-01:10:00");
    const acquired = await redisService.acquireSlotLock("p1", "2030-01-01", "10:00", 300);
    assert.equal(acquired.success, true);
    assert.equal(redisTtl, 300);
    assert.equal(await redisService.isSlotLocked("p1", "2030-01-01", "10:00"), true);

    const conflict = await redisService.acquireSlotLock("p1", "2030-01-01", "10:00", 300);
    assert.equal(conflict.success, false);
    assert.equal(await redisService.releaseSlotLock(acquired.lockKey), true);
    assert.equal(await redisService.isSlotLocked("p1", "2030-01-01", "10:00"), false);

    redisService.onModuleDestroy();

    // Memory fallback: Redis connection failure.
    (Redis.prototype as any).connect = async function () { throw new Error("Redis unavailable"); };
    const memoryService = new SlotLockService();
    servicesToDestroy.push(memoryService);
    await memoryService.onModuleInit();

    const first = await memoryService.acquireSlotLock("p2", "2030-02-01", "11:00", 60);
    assert.equal(first.success, true);
    assert.equal(await memoryService.isSlotLocked("p2", "2030-02-01", "11:00"), true);

    const second = await memoryService.acquireSlotLock("p2", "2030-02-01", "11:00", 60);
    assert.equal(second.success, false);

    assert.equal(await memoryService.releaseSlotLock(first.lockKey), true);
    assert.equal(await memoryService.isSlotLocked("p2", "2030-02-01", "11:00"), false);

    // TTL expiration and stale lock replacement.
    const realDateNow = Date.now;
    let now = 100000;
    Date.now = () => now;
    try {
      const ttlLock = await memoryService.acquireSlotLock("p3", "2030-03-01", "12:00", 10);
      assert.equal(ttlLock.success, true);
      assert.equal(await memoryService.isSlotLocked("p3", "2030-03-01", "12:00"), true);
      now += 10001;
      assert.equal(await memoryService.isSlotLocked("p3", "2030-03-01", "12:00"), false);
      const replacement = await memoryService.acquireSlotLock("p3", "2030-03-01", "12:00", 10);
      assert.equal(replacement.success, true);
    } finally {
      Date.now = realDateNow;
    }

    // Switching the service state back to Redis uses Redis NX, then switching it
    // back to memory makes the new key use the memory map.
    (memoryService as any).redisClient = {
      set: async (key: string, value: string, mode: string, ttl: number, nx: string) =>
        key === "lock:slot:p5:2030-05-01:15:00" && value === "LOCKED" ? "OK" : null,
      del: async () => 1,
      exists: async () => 1,
    };
    (memoryService as any).isRedisConnected = true;
    const switchedToRedis = await memoryService.acquireSlotLock("p5", "2030-05-01", "15:00", 30);
    assert.equal(switchedToRedis.success, true);
    (memoryService as any).isRedisConnected = false;
    (memoryService as any).redisClient = null;
    const switchedToMemory = await memoryService.acquireSlotLock("p6", "2030-05-01", "16:00", 30);
    assert.equal(switchedToMemory.success, true);
    const switchedToMemoryConflict = await memoryService.acquireSlotLock("p6", "2030-05-01", "16:00", 30);
    assert.equal(switchedToMemoryConflict.success, false);

    // Switching to Redis-backed behavior after a failed Redis operation: stale service state
    // is not automatically reset and Redis operations fail, so memory fallback remains the tested path.
    (Redis.prototype as any).connect = async function () { return this; };
    (Redis.prototype as any).set = async function () { throw new Error("Redis write failure"); };
    (Redis.prototype as any).del = async function () { throw new Error("Redis release failure"); };
    const fallbackService = new SlotLockService();
    servicesToDestroy.push(fallbackService);
    await fallbackService.onModuleInit();
    const fallbackLock = await fallbackService.acquireSlotLock("p4", "2030-04-01", "14:00", 30);
    assert.equal(fallbackLock.success, true);
    const fallbackConflict = await fallbackService.acquireSlotLock("p4", "2030-04-01", "14:00", 30);
    assert.equal(fallbackConflict.success, false);
    assert.equal(await fallbackService.releaseSlotLock(fallbackLock.lockKey), true);
    assert.equal(await fallbackService.isSlotLocked("p4", "2030-04-01", "14:00"), false);

    memoryService.onModuleDestroy();
    fallbackService.onModuleDestroy();

    console.log(
      "PASS: Redis lock/key/TTL/conflict/release, memory fallback, Redis failure fallback, and stale-memory lock replacement."
    );
  } finally {
    for (const service of servicesToDestroy) {
      service.onModuleDestroy();
    }
    (Redis.prototype as any).connect = originals.connect;
    (Redis.prototype as any).set = originals.set;
    (Redis.prototype as any).del = originals.del;
    (Redis.prototype as any).exists = originals.exists;
    (Redis.prototype as any).disconnect = originals.disconnect;
    if (originalRedisUrl === undefined) delete process.env.REDIS_URL;
    else process.env.REDIS_URL = originalRedisUrl;
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
