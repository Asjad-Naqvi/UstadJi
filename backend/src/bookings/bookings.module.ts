import { Module } from "@nestjs/common";
import { BookingsService } from "./bookings.service";
import { BookingsController } from "./bookings.controller";
import { BookingMatchingService } from "./booking-matching.service";
import { ProvidersModule } from "../providers/providers.module";

@Module({
  imports: [ProvidersModule],
  providers: [BookingsService, BookingMatchingService],
  controllers: [BookingsController],
  exports: [BookingsService],
})
export class BookingsModule {}
