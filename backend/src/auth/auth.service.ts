import { createHmac, randomInt } from "node:crypto";
import { jwtSecret } from "./jwt-secret";
import {
  Injectable,
  ServiceUnavailableException,
  Logger,
  UnauthorizedException,
  ConflictException,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { Prisma } from "@prisma/client";
import * as bcrypt from "bcryptjs";
import { PrismaService } from "../prisma/prisma.service";
import {
  LoginDto,
  normalizePakistanPhone,
  ResetPasswordDto,
  SignUpDto,
  UpdateProfileDto,
} from "./dto/auth.dto";

const DEMO_ACCOUNT_EMAILS = new Set([
  "admin@ustadji.pk",
  "zain@ustadji.pk",
  "ayesha@ustadji.pk",
  "hamza@ustadji.pk",
  "fatima@ustadji.pk",
  "tariq@ustadji.pk",
  "rashid@ustadji.pk",
  "bilal@ustadji.pk",
  "aslam@ustadji.pk",
  "noman@ustadji.pk",
]);

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService
  ) {}

  async signup(dto: SignUpDto) {
    if (dto.role && !["CUSTOMER", "PROVIDER"].includes(dto.role)) {
      throw new ForbiddenException("Public signup supports customer and provider accounts only.");
    }

    const normalizedEmail = dto.email.trim().toLowerCase();
    const normalizedPhone = dto.phone?.trim();
    const existing = await this.prisma.user.findFirst({
      where: {
        OR: [
          { email: normalizedEmail },
          ...(normalizedPhone ? [{ phone: normalizedPhone }] : []),
        ],
      },
    });

    if (existing) {
      throw new ConflictException("User with this email or phone already exists");
    }

    const hashedPassword = await bcrypt.hash(dto.password, 10);
    const role = dto.role || "CUSTOMER";

    const rawSectors = dto.sectorsCovered ?? dto.sector;
    const sectorsCovered = Array.isArray(rawSectors)
      ? rawSectors.join(",")
      : typeof rawSectors === "string" && rawSectors.trim().length > 0
      ? rawSectors.trim()
      : "F-7,F-8,Islamabad";

    const hourlyRate = Number(dto.hourlyRate ?? 800.0);
    const experienceYears = Number(dto.experienceYears ?? 0);

    try {
      const user = await this.prisma.user.create({
        data: {
          email: normalizedEmail,
          phone: normalizedPhone,
          password: hashedPassword,
          fullName: dto.fullName.trim(),
          role,
          ...(role === "CUSTOMER"
            ? {
                customerProfile: {
                  create: {
                    sector: dto.sector?.trim() || "F-7/2",
                    city: dto.city?.trim() || "Islamabad",
                    address: dto.address?.trim() || null,
                  },
                },
              }
            : role === "PROVIDER"
            ? {
                providerProfile: {
                  create: {
                    trade: dto.trade?.trim() || "General Handyman",
                    hourlyRate: Number.isFinite(hourlyRate) ? hourlyRate : 800.0,
                    experienceYears: Number.isFinite(experienceYears) ? experienceYears : 0,
                    sectorsCovered,
                    bookingPreference: dto.bookingPreference || "MANUAL_APPROVAL",
                    workingHours: {
                      create: [1, 2, 3, 4, 5, 6].map((day) => ({
                        dayOfWeek: day,
                        startTime: "09:00",
                        endTime: "18:00",
                        isWorkingDay: true,
                      })),
                    },
                  },
                },
              }
            : {}),
        },
        include: {
          customerProfile: true,
          providerProfile: {
            include: { workingHours: true },
          },
        },
      });

      const token = this.generateToken(user.id, user.email, user.role, user.sessionVersion);

      return {
        message: "Account created successfully",
        accessToken: token,
        user: this.sanitizeUser(user),
      };
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        const target = (error.meta?.target as string[])?.join(", ") || "email or phone";
        throw new ConflictException(`An account with this ${target} already exists`);
      }
      throw error;
    }
  }

  async login(dto: LoginDto) {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email },
      include: {
        customerProfile: true,
        providerProfile: {
          include: { workingHours: true },
        },
      },
    });

    if (!user) {
      throw new UnauthorizedException("Invalid email or password");
    }

    const isMatch = await bcrypt.compare(dto.password, user.password);
    if (!isMatch) {
      throw new UnauthorizedException("Invalid email or password");
    }

    const token = this.generateToken(user.id, user.email, user.role, user.sessionVersion);

    return {
      message: "Logged in successfully",
      accessToken: token,
      user: this.sanitizeUser(user),
    };
  }

  async getMe(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        customerProfile: true,
        providerProfile: {
          include: { workingHours: true },
        },
      },
    });

    if (!user) {
      throw new NotFoundException("User not found");
    }

    return this.sanitizeUser(user);
  }

  async updateProfile(userId: string, dto: UpdateProfileDto) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { customerProfile: true },
    });

    if (!user) {
      throw new NotFoundException("User not found");
    }

    const hasCustomerFields =
      dto.address !== undefined ||
      dto.sector !== undefined ||
      dto.city !== undefined ||
      dto.preferredTime !== undefined ||
      dto.matchingPreferences !== undefined;
    if (hasCustomerFields && !user.customerProfile) {
      throw new BadRequestException("Customer profile fields are only available for customer accounts.");
    }

    const userData: { fullName?: string; phone?: string } = {};
    if (dto.fullName !== undefined) userData.fullName = dto.fullName.trim();
    if (dto.phone !== undefined) userData.phone = normalizePakistanPhone(dto.phone);

    const profileData: {
      address?: string | null;
      sector?: string;
      city?: string;
      preferredTime?: string | null;
      matchingPreferences?: string[];
    } = {};
    if (dto.address !== undefined) {
      profileData.address = typeof dto.address === "string" ? dto.address.trim() || null : null;
    }
    if (dto.sector !== undefined) profileData.sector = dto.sector.trim();
    if (dto.city !== undefined) profileData.city = dto.city.trim();
    if (dto.preferredTime !== undefined) profileData.preferredTime = dto.preferredTime;
    if (dto.matchingPreferences !== undefined) {
      profileData.matchingPreferences = dto.matchingPreferences;
    }

    if (Object.keys(userData).length === 0 && Object.keys(profileData).length === 0) {
      throw new BadRequestException("Provide at least one profile field to update.");
    }

    try {
      return await this.prisma.$transaction(async (transaction) => {
        if (Object.keys(userData).length > 0) {
          await transaction.user.update({ where: { id: userId }, data: userData });
        }
        if (Object.keys(profileData).length > 0) {
          await transaction.customerProfile.update({
            where: { userId },
            data: profileData,
          });
        }

        const updatedUser = await transaction.user.findUnique({
          where: { id: userId },
          include: {
            customerProfile: true,
            providerProfile: { include: { workingHours: true } },
          },
        });
        if (!updatedUser) throw new NotFoundException("User not found");
        return this.sanitizeUser(updatedUser);
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new ConflictException("An account with this phone number already exists.");
      }
      throw error;
    }
  }

  private resetDigest(userId: string, code: string) {
    return createHmac("sha256", jwtSecret()).update(`reset:${userId}:${code}`).digest("hex");
  }

  async requestPasswordReset(email: string) {
    const key = process.env.BREVO_API_KEY?.trim();
    const sender = process.env.PASSWORD_RESET_FROM?.trim();
    if (!key || !sender) {
      throw new ServiceUnavailableException("Email recovery is temporarily unavailable.");
    }
    const response = { message: "If eligible, your account will receive a code valid for 10 minutes." };
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user || DEMO_ACCOUNT_EMAILS.has(email)) return response;

    const code = randomInt(100000, 1000000).toString();
    const sentAt = new Date();
    const expiresAt = new Date(sentAt.getTime() + 600000);
    const digest = this.resetDigest(user.id, code);
    // Claim the send window atomically, including across Railway replicas.
    const claimed = await this.prisma.$executeRaw`
      INSERT INTO "PasswordReset" ("userId", "digest", "sentAt", "expiresAt")
      VALUES (${user.id}, ${digest}, ${sentAt}, ${expiresAt})
      ON CONFLICT ("userId") DO UPDATE SET
        "digest" = EXCLUDED."digest", "sentAt" = EXCLUDED."sentAt",
        "expiresAt" = EXCLUDED."expiresAt", "attempts" = 0
      WHERE "PasswordReset"."sentAt" <= EXCLUDED."sentAt" - INTERVAL '60 seconds'`;
    if (claimed) {
      // Keep delivery latency and mail provider errors out of the public response.
      void this.sendResetCode(email, code, key, sender).catch(() => {
        Logger.error("Password recovery delivery failed. Check Brevo sender and API key.", "Auth");
      });
    }
    return response;
  }

  private async sendResetCode(email: string, code: string, key: string, sender: string) {
    const result = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "api-key": key, "Content-Type": "application/json" },
      signal: AbortSignal.timeout(10000),
      body: JSON.stringify({
        sender: { name: "Ustaad G", email: sender },
        to: [{ email }],
        subject: "Your Ustaad G password reset code",
        textContent: `Your Ustaad G code is ${code}. It expires in 10 minutes. Never share it. If you did not request this, ignore this email.`,
      }),
    });
    if (!result.ok) throw new Error("Email delivery failed");
  }

  async resetPassword(dto: ResetPasswordDto) {
    const invalid = new BadRequestException("Invalid or expired reset code.");
    const user = await this.prisma.user.findUnique({ where: { email: dto.email } });
    if (!user || DEMO_ACCOUNT_EMAILS.has(dto.email)) throw invalid;
    const digest = this.resetDigest(user.id, dto.code);
    const active = { userId: user.id, expiresAt: { gt: new Date() }, attempts: { lt: 5 } };
    const failed = await this.prisma.passwordReset.updateMany({
      where: { ...active, digest: { not: digest } },
      data: { attempts: { increment: 1 } },
    });
    if (failed.count) throw invalid;
    await this.prisma.$transaction(async (tx) => {
      const used = await tx.passwordReset.deleteMany({
        where: { ...active, digest, expiresAt: { gt: new Date() } },
      });
      if (!used.count) throw invalid;
      const password = await bcrypt.hash(dto.newPassword, 10);
      await tx.user.update({
        where: { id: user.id },
        data: { password, sessionVersion: { increment: 1 } },
      });
    });
    return { message: "Password reset successfully. Please sign in with your new password." };
  }

  private generateToken(userId: string, email: string, role: string, sessionVersion: number) {
    return this.jwtService.sign({ sub: userId, email, role, sessionVersion });
  }

  private sanitizeUser(user: any) {
    const { password, ...safeUser } = user;
    return safeUser;
  }
}
