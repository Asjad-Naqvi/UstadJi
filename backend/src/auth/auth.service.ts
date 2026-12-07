import {
  Injectable,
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

      const token = this.generateToken(user.id, user.email, user.role);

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

    const token = this.generateToken(user.id, user.email, user.role);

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
      dto.address !== undefined || dto.sector !== undefined || dto.city !== undefined;
    if (hasCustomerFields && !user.customerProfile) {
      throw new BadRequestException("Customer address fields are only available for customer accounts.");
    }

    const userData: { fullName?: string; phone?: string } = {};
    if (dto.fullName !== undefined) userData.fullName = dto.fullName.trim();
    if (dto.phone !== undefined) userData.phone = normalizePakistanPhone(dto.phone);

    const profileData: { address?: string | null; sector?: string; city?: string } = {};
    if (dto.address !== undefined) {
      profileData.address = typeof dto.address === "string" ? dto.address.trim() || null : null;
    }
    if (dto.sector !== undefined) profileData.sector = dto.sector.trim();
    if (dto.city !== undefined) profileData.city = dto.city.trim();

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

  async resetPassword(dto: ResetPasswordDto) {
    const email = dto.email.trim().toLowerCase();
    const phone = normalizePakistanPhone(dto.phone);
    const user = await this.prisma.user.findUnique({ where: { email } });

    if (!user || !user.phone || normalizePakistanPhone(user.phone) !== phone) {
      throw new NotFoundException("No account matches the provided email and phone number.");
    }
    if (DEMO_ACCOUNT_EMAILS.has(email)) {
      throw new BadRequestException("Password reset is disabled for demo accounts.");
    }

    const password = await bcrypt.hash(dto.newPassword, 10);
    await this.prisma.user.update({
      where: { id: user.id },
      data: { password },
    });

    return { message: "Password reset successfully. Please sign in with your new password." };
  }

  private generateToken(userId: string, email: string, role: string) {
    return this.jwtService.sign({
      sub: userId,
      email,
      role,
    });
  }

  private sanitizeUser(user: any) {
    const { password, ...safeUser } = user;
    return safeUser;
  }
}
