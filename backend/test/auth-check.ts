import "reflect-metadata";
import { strict as assert } from "assert";
import { randomUUID } from "crypto";
import { Module, Global, ValidationPipe } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { JwtService } from "@nestjs/jwt";
import { hashSync, compareSync } from "bcryptjs";
import { validate } from "class-validator";
import { Prisma } from "@prisma/client";
import { AuthModule } from "../src/auth/auth.module";
import { AuthService } from "../src/auth/auth.service";
import { JwtStrategy } from "../src/auth/jwt.strategy";
import { JwtAuthGuard } from "../src/auth/jwt-auth.guard";
import { SignUpDto, LoginDto } from "../src/auth/dto/auth.dto";
import { jwtSecret } from "../src/auth/jwt-secret";
import { PrismaService } from "../src/prisma/prisma.service";

const originalJwtSecret = process.env.JWT_SECRET;
process.env.JWT_SECRET = randomUUID();

async function main() {
  try {
    const password = "fixture-password";
  const hashedPassword = hashSync(password, 4);
  let nextUserId = 1;
  const users: any[] = [];

  const prismaMock: any = {
    user: {
      findFirst: async ({ where }: any) => {
        const email = where?.OR?.[0]?.email;
        const phone = where?.OR?.[1]?.phone;
        return users.find((user) => user.email === email || (phone && user.phone === phone)) ?? null;
      },
      findUnique: async ({ where }: any) => {
        if (where.id) return users.find((user) => user.id === where.id) ?? null;
        return users.find((user) => user.email === where.email) ?? null;
      },
      create: async ({ data }: any) => {
        const user: any = {
          id: `fixture-user-${nextUserId++}`,
          email: data.email,
          phone: data.phone,
          password: data.password,
          fullName: data.fullName,
          role: data.role,
          customerProfile: data.customerProfile?.create
            ? { id: "customer-profile", sector: data.customerProfile.create.sector, city: data.customerProfile.create.city, address: data.customerProfile.create.address }
            : null,
          providerProfile: data.providerProfile?.create
            ? {
                id: "provider-profile",
                trade: data.providerProfile.create.trade,
                hourlyRate: data.providerProfile.create.hourlyRate,
                experienceYears: data.providerProfile.create.experienceYears,
                sectorsCovered: data.providerProfile.create.sectorsCovered,
                bookingPreference: data.providerProfile.create.bookingPreference,
                workingHours: data.providerProfile.create.workingHours.create,
              }
            : null,
        };
        users.push(user);
        return user;
      },
    },
  };

  const jwtService = new JwtService({ secret: process.env.JWT_SECRET, signOptions: { expiresIn: "7d" } });
  const auth = new AuthService(prismaMock as PrismaService, jwtService);

  const customerSignup = await auth.signup({
    email: "  Fixture.Customer@Example.COM  ",
    phone: " 03001234567 ",
    password,
    fullName: "Fixture Customer",
    role: "CUSTOMER",
    sector: " F-7/2 ",
    city: " Islamabad ",
    address: " Fixture Address ",
  } as SignUpDto);

  assert.equal(customerSignup.user.email, "fixture.customer@example.com");
  assert.equal(customerSignup.user.phone, "03001234567");
  assert.equal("password" in customerSignup.user, false);
  assert.ok(customerSignup.accessToken);
  assert.equal(customerSignup.user.customerProfile.sector, "F-7/2");
  assert.equal(customerSignup.user.customerProfile.city, "Islamabad");
  assert.equal(customerSignup.user.customerProfile.address, "Fixture Address");

  const providerSignup = await auth.signup({
    email: "fixture.provider@example.com",
    phone: "03007654321",
    password,
    fullName: "Fixture Provider",
    role: "PROVIDER",
    trade: " Master Plumber ",
    hourlyRate: 900,
    experienceYears: 7,
    sectorsCovered: "F-7,F-8",
    bookingPreference: "AUTO_CONFIRM",
  } as SignUpDto);

  assert.equal(providerSignup.user.providerProfile.trade, "Master Plumber");
  assert.equal(providerSignup.user.providerProfile.hourlyRate, 900);
  assert.equal(providerSignup.user.providerProfile.experienceYears, 7);
  assert.equal(providerSignup.user.providerProfile.sectorsCovered, "F-7,F-8");
  assert.equal(providerSignup.user.providerProfile.bookingPreference, "AUTO_CONFIRM");
  assert.equal(providerSignup.user.providerProfile.workingHours.length, 6);

  const login = await auth.login({
    email: "fixture.customer@example.com",
    password,
  } as LoginDto);
  assert.equal(login.message, "Logged in successfully");
  assert.ok(login.accessToken);
  assert.equal("password" in login.user, false);
  assert.equal(compareSync(password, users[0].password), true);
  assert.equal(compareSync("wrong-password", users[0].password), false);

  await assert.rejects(
    () => auth.login({ email: "fixture.customer@example.com", password: "wrong-password" } as LoginDto),
    /Invalid email or password/
  );
  await assert.rejects(
    () => auth.login({ email: "unknown@example.com", password } as LoginDto),
    /Invalid email or password/
  );

  // login() passes the supplied email directly to Prisma; it does not lowercase or trim.
  await assert.rejects(
    () => auth.login({ email: "  Fixture.Customer@Example.COM  ", password } as LoginDto),
    /Invalid email or password/
  );

  await assert.rejects(
    () =>
      auth.signup({
        email: "fixture.customer@example.com",
        phone: "03009999999",
        password,
        fullName: "Duplicate Customer",
        role: "CUSTOMER",
      } as SignUpDto),
    /already exists/
  );
  await assert.rejects(
    () =>
      auth.signup({
        email: "another@example.com",
        phone: "03001234567",
        password,
        fullName: "Duplicate Phone",
        role: "CUSTOMER",
      } as SignUpDto),
    /already exists/
  );

  const racePrisma = {
    user: {
      findFirst: async () => null,
      create: async () => {
        throw new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
          code: "P2002",
          clientVersion: "6",
          meta: { target: ["email", "phone"] },
        });
      },
    },
  };
  await assert.rejects(
    () =>
      new AuthService(racePrisma as unknown as PrismaService, jwtService).signup({
        email: "race@example.com",
        phone: "03008888888",
        password,
        fullName: "Race Customer",
        role: "CUSTOMER",
      } as SignUpDto),
    /email, phone|email or phone/
  );

  await assert.rejects(
    () =>
      auth.signup({
        email: "admin@example.com",
        phone: "03005555555",
        password,
        fullName: "Admin User",
        role: "ADMIN",
      } as any),
    /Public signup supports customer and provider accounts only/
  );

  const customer = users.find((user) => user.email === "fixture.customer@example.com");
  const me = await auth.getMe(customer.id);
  assert.equal(me.email, customer.email);
  assert.equal("password" in me, false);
  await assert.rejects(() => auth.getMe("deleted-or-unknown"), /User not found/);

  const payload = jwtService.verify(login.accessToken);
  assert.equal(payload.sub, customer.id);
  assert.equal(payload.email, customer.email);
  assert.equal(payload.role, customer.role);

  const strategy = new JwtStrategy(prismaMock as PrismaService);
  const validatedUser = await strategy.validate({ sub: customer.id, email: customer.email, role: customer.role });
  assert.equal("password" in validatedUser, false);
  await assert.rejects(
    () => strategy.validate({ sub: "deleted-or-unknown", email: "deleted@example.com", role: "CUSTOMER" }),
    /Unauthorized/
  );

  const validCustomerDto = Object.assign(new SignUpDto(), {
    email: "valid@example.com",
    phone: "03001234567",
    password: "123456",
    fullName: "Valid User",
    role: "CUSTOMER",
  });
  assert.deepEqual(await validate(validCustomerDto), []);

  const invalidCustomerDto = Object.assign(new SignUpDto(), {
    email: "not-an-email",
    phone: "123",
    password: "123",
    fullName: "1",
  });
  const invalidCustomerErrors = await validate(invalidCustomerDto);
  assert.ok(invalidCustomerErrors.length >= 4);

  const validProviderDto = Object.assign(new SignUpDto(), {
    email: "provider@example.com",
    phone: "+923001234567",
    password: "123456",
    fullName: "Provider User",
    role: "PROVIDER",
    trade: "Plumber",
    hourlyRate: 800,
    experienceYears: 3,
    sectorsCovered: "F-7",
  });
  assert.deepEqual(await validate(validProviderDto), []);

  const incompleteProviderDto = Object.assign(new SignUpDto(), {
    email: "provider2@example.com",
    phone: "03001234567",
    password: "123456",
    fullName: "Provider Two",
    role: "PROVIDER",
  });
  assert.ok((await validate(incompleteProviderDto)).length >= 3);

  const loginDto = Object.assign(new LoginDto(), {
    email: "login@example.com",
    password: "123456",
  });
  assert.deepEqual(await validate(loginDto), []);
  assert.equal(jwtSecret(), process.env.JWT_SECRET);
  assert.equal(new JwtAuthGuard() instanceof JwtAuthGuard, true);

  @Global()
  @Module({
    providers: [{ provide: PrismaService, useValue: prismaMock }],
    exports: [PrismaService],
  })
  class AuthFixturePrisma {}

  @Module({ imports: [AuthFixturePrisma, AuthModule] })
  class AuthFixture {}

  const app = await NestFactory.create(AuthFixture, { logger: false });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  await app.listen(0, "127.0.0.1");
  const base = await app.getUrl();

  try {
    const guarded = await fetch(`${base}/auth/me`);
    assert.equal(guarded.status, 401);

    const dtoLogin = await fetch(`${base}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "fixture.customer@example.com", password }),
    });
    assert.equal(dtoLogin.status, 201);

    const meResponse = await fetch(`${base}/auth/me`, {
      headers: { Authorization: `Bearer ${(await dtoLogin.json() as any).accessToken}` },
    });
    assert.equal(meResponse.status, 200);
    assert.equal("password" in (await meResponse.json()), false);

    const badSignup = await fetch(`${base}/auth/signup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "bad", phone: "123", password: "1", fullName: "1", role: "ADMIN" }),
    });
    assert.equal(badSignup.status, 400);

    const validSignup = {
      email: "missing-field@example.com",
      phone: "03005551234",
      password: "valid-password",
      fullName: "Missing Field",
      role: "CUSTOMER",
    };
    const missingRequiredFieldRequests: Array<[string, Record<string, string>]> = [
      ["email", {
        phone: validSignup.phone,
        password: validSignup.password,
        fullName: validSignup.fullName,
        role: validSignup.role,
      }],
      ["phone", {
        email: validSignup.email,
        password: validSignup.password,
        fullName: validSignup.fullName,
        role: validSignup.role,
      }],
      ["password", {
        email: validSignup.email,
        phone: validSignup.phone,
        fullName: validSignup.fullName,
        role: validSignup.role,
      }],
      ["full name", {
        email: validSignup.email,
        phone: validSignup.phone,
        password: validSignup.password,
        role: validSignup.role,
      }],
    ];

    for (const [missingField, body] of missingRequiredFieldRequests) {
      const response = await fetch(`${base}/auth/signup`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      assert.equal(response.status, 400, `Signup should reject a missing ${missingField}`);
    }
  } finally {
    await app.close();
  }

    console.log(
      "PASS: signup/login, normalization, duplicate checks, bcrypt, profiles, getMe, JWT strategy, DTO validation and guard behavior."
    );
  } finally {
    if (originalJwtSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = originalJwtSecret;
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
