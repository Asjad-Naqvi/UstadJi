import {
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Request,
  UseGuards,
} from "@nestjs/common";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { FavoritesService } from "./favorites.service";

@UseGuards(JwtAuthGuard)
@Controller("favorites")
export class FavoritesController {
  constructor(private readonly favoritesService: FavoritesService) {}

  @Get()
  findAll(@Request() req: any) {
    return this.favoritesService.findAll(req.user.id, req.user.role);
  }

  @Post(":providerId")
  add(@Request() req: any, @Param("providerId") providerId: string) {
    return this.favoritesService.add(req.user.id, req.user.role, providerId);
  }

  @Delete(":providerId")
  remove(@Request() req: any, @Param("providerId") providerId: string) {
    return this.favoritesService.remove(req.user.id, req.user.role, providerId);
  }
}
