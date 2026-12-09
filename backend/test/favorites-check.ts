import "reflect-metadata";
import { strict as assert } from "assert";
import { ForbiddenException, NotFoundException } from "@nestjs/common";
import { FavoritesService } from "../src/favorites/favorites.service";

const providerCard = { id: "provider-user", fullName: "Provider One" };
let providerProfileId = "provider-profile";
let customerProfileId = "customer-profile";
let favoriteRows: { provider: { userId: string } }[] = [];
let upsertCount = 0;
let deleteCount = 0;

const prisma: any = {
  customerProfile: {
    findUnique: async () => customerProfileId ? { id: customerProfileId } : null,
  },
  providerProfile: {
    findUnique: async () => providerProfileId ? { id: providerProfileId } : null,
  },
  favoriteProvider: {
    findMany: async () => favoriteRows,
    upsert: async () => {
      upsertCount += 1;
    },
    deleteMany: async () => {
      deleteCount += 1;
      return { count: 1 };
    },
  },
};

async function main() {
  const service = new FavoritesService(prisma, {
    findOne: async (userId: string) => ({ ...providerCard, id: userId }),
  } as any);

  assert.deepEqual(await service.add("customer-user", "CUSTOMER", "provider-user"), providerCard);
  assert.equal(upsertCount, 1);
  assert.deepEqual(
    await service.add("customer-user", "CUSTOMER", "provider-user"),
    providerCard
  );
  assert.equal(upsertCount, 2, "repeat saves use idempotent upsert");

  favoriteRows = [{ provider: { userId: "provider-user" } }];
  assert.deepEqual(await service.findAll("customer-user", "CUSTOMER"), [providerCard]);

  assert.deepEqual(await service.remove("customer-user", "CUSTOMER", "provider-user"), {
    removed: true,
  });
  assert.equal(deleteCount, 1);

  await assert.rejects(
    () => service.findAll("provider-user", "PROVIDER"),
    (error: unknown) => error instanceof ForbiddenException
  );

  customerProfileId = "";
  await assert.rejects(
    () => service.findAll("missing-customer", "CUSTOMER"),
    (error: unknown) => error instanceof NotFoundException
  );

  customerProfileId = "customer-profile";
  providerProfileId = "";
  await assert.rejects(
    () => service.add("customer-user", "CUSTOMER", "missing-provider"),
    (error: unknown) => error instanceof NotFoundException
  );

  console.log("PASS: customer-only favorites, idempotent saves, provider cards, removal, and missing-profile handling.");
}

void main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
