import {
  Injectable,
  UnauthorizedException,
  ConflictException,
  NotFoundException,
  ForbiddenException,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { Prisma } from "@prisma/client";
import * as bcrypt from "bcryptjs";
import { PrismaService } from "../prisma/prisma.service";
import { SignUpDto, LoginDto } from "./dto/auth.dto";

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService
  ) {}

  async signup(dto: SignUpDto) {
<<<<<<< HEAD
    if(dto.role&&!['CUSTOMER','PROVIDER'].includes(dto.role))throw new ForbiddenException('Public signup supports customer and provider accounts only.');
=======
    const normalizedEmail = dto.email.trim().toLowerCase();
    const normalizedPhone = dto.phone?.trim();

>>>>>>> ayesha/workspace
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
