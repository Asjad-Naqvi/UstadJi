import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { ProvidersService } from "../providers/providers.service";

@Injectable()
export class FavoritesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly providersService: ProvidersService
  ) {}

  private async getCustomerProfileId(userId: string, role: string): Promise<string> {
    if (role !== "CUSTOMER") {
      throw new ForbiddenException("Only customer accounts can manage favorites.");
    }

    const profile = await this.prisma.customerProfile.findUnique({
      where: { userId },
      select: { id: true },
    });
    if (!profile) {
      throw new NotFoundException("Customer profile not found.");
    }
    return profile.id;
  }

  private async getProviderProfileId(providerUserId: string): Promise<string> {
    const profile = await this.prisma.providerProfile.findUnique({
      where: { userId: providerUserId },
      select: { id: true },
    });
    if (!profile) {
      throw new NotFoundException("Provider not found.");
    }
    return profile.id;
  }

  async findAll(userId: string, role: string) {
    const customerId = await this.getCustomerProfileId(userId, role);
    const favorites = await this.prisma.favoriteProvider.findMany({
      where: { customerId },
      orderBy: { createdAt: "desc" },
      select: { provider: { select: { userId: true } } },
    });

    return Promise.all(
      favorites.map(({ provider }) => this.providersService.findOne(provider.userId))
    );
  }

  async add(userId: string, role: string, providerUserId: string) {
    const customerId = await this.getCustomerProfileId(userId, role);
    const providerId = await this.getProviderProfileId(providerUserId);

    await this.prisma.favoriteProvider.upsert({
      where: { customerId_providerId: { customerId, providerId } },
      create: { customerId, providerId },
      update: {},
    });

    return this.providersService.findOne(providerUserId);
  }

  async remove(userId: string, role: string, providerUserId: string) {
    const customerId = await this.getCustomerProfileId(userId, role);
    const providerId = await this.getProviderProfileId(providerUserId);

    await this.prisma.favoriteProvider.deleteMany({
      where: { customerId, providerId },
    });

    return { removed: true };
  }
}
