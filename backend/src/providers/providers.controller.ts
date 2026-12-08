import { Controller, Get, Patch, Param, Body, Query, UseGuards, Request, ForbiddenException } from "@nestjs/common";
import { ProvidersService } from "./providers.service";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import {
  GetProvidersQueryDto,
  UpdateProviderPreferencesDto,
  UpdateProviderProfileDto,
} from "./dto/get-providers.dto";

@Controller("providers")
export class ProvidersController {
  constructor(private readonly providersService: ProvidersService) {}

  @Get()
  async getProviders(@Query() query: GetProvidersQueryDto) {
    return this.providersService.findAll(query);
  }

  @Get("summary")
  async getProviderSummary() {
    return this.providersService.getSummary();
  }

  @Get(":id")
  async getProvider(@Param("id") id: string) {
    return this.providersService.findOne(id);
  }

  @UseGuards(JwtAuthGuard)
  @Patch(":id/preferences")
  async updatePreferences(
    @Request() req: any,
    @Param("id") id: string,
    @Body()
    body: UpdateProviderPreferencesDto
  ) {
    if(req.user.role!=='ADMIN'&&!(req.user.role==='PROVIDER'&&req.user.id===id))throw new ForbiddenException('Cannot change another provider\'s preferences.');
    return this.providersService.updatePreferences(id, body);
  }

  @UseGuards(JwtAuthGuard)
  @Patch(":id/profile")
  async updateProfile(
    @Request() req: any,
    @Param("id") id: string,
    @Body() body: UpdateProviderProfileDto
  ) {
    if (req.user.role !== "PROVIDER") {
      throw new ForbiddenException("Only provider accounts can update provider profiles.");
    }
    return this.providersService.updateProfile(id, req.user.id, body);
  }
}
