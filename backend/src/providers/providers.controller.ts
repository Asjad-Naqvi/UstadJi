import { Controller, Get, Patch, Param, Body, Query, UseGuards, Request, ForbiddenException } from "@nestjs/common";
import { ProvidersService } from "./providers.service";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { GetProvidersQueryDto } from "./dto/get-providers.dto";

@Controller("providers")
export class ProvidersController {
  constructor(private readonly providersService: ProvidersService) {}

  @Get()
  async getProviders(@Query() query: GetProvidersQueryDto) {
    return this.providersService.findAll(query);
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
    body: {
      bookingPreference?: "AUTO_CONFIRM" | "MANUAL_APPROVAL";
      bufferMinutes?: number;
      workingHours?: {
        dayOfWeek: number;
        startTime: string;
        endTime: string;
        isWorkingDay: boolean;
      }[];
    }
  ) {
    if(req.user.role!=='ADMIN'&&!(req.user.role==='PROVIDER'&&req.user.id===id))throw new ForbiddenException('Cannot change another provider\'s preferences.');
    return this.providersService.updatePreferences(id, body);
  }
}
