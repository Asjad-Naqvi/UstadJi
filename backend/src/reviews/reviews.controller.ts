import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Param,
  Post,
  Query,
  Request,
  UseGuards,
} from "@nestjs/common";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { CreateReviewDto } from "./dto/create-review.dto";
import { ReviewsService } from "./reviews.service";

type AuthenticatedUser = { id: string; role: string };

@Controller()
export class ReviewsController {
  constructor(private readonly reviewsService: ReviewsService) {}

  @Post("reviews")
  @UseGuards(JwtAuthGuard)
  async create(@Request() req: { user: AuthenticatedUser }, @Body() dto: CreateReviewDto) {
    if (req.user.role !== "CUSTOMER" && req.user.role !== "PROVIDER") {
      throw new ForbiddenException("Only customers and providers can submit reviews");
    }
    return this.reviewsService.create(req.user, dto);
  }

  @Get("providers/:providerId/reviews")
  async getProviderReviews(
    @Param("providerId") providerId: string,
    @Query("limit") limit?: string,
    @Query("cursor") cursor?: string
  ) {
    return this.reviewsService.findProviderReviews(providerId, limit, cursor);
  }

  @Get("customers/:customerId/reviews")
  async getCustomerReviews(
    @Param("customerId") customerId: string,
    @Query("limit") limit?: string,
    @Query("cursor") cursor?: string
  ) {
    return this.reviewsService.findCustomerReviews(customerId, limit, cursor);
  }
}
