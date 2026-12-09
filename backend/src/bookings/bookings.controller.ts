import { Controller, Get, Post, Patch, Body, Param, Query, UseGuards, Request, ForbiddenException } from '@nestjs/common';
import { BookingsService } from './bookings.service';
import { CreateBookingDto, CreateBookingMessageDto, RescheduleBookingDto, UpdateBookingStatusDto } from './dto/booking.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';

type Actor = {id:string;role:string};
@Controller('bookings')
@UseGuards(JwtAuthGuard)
export class BookingsController {
  constructor(private readonly bookingsService: BookingsService) {}

  private role(actor:Actor, allowed:string[]) {
    if(!allowed.includes(actor.role))throw new ForbiddenException('Your role cannot perform this booking action.');
  }
  private async owned(actor:Actor, id:string) {
    this.role(actor,['CUSTOMER','PROVIDER','ADMIN']);
    const booking=await this.bookingsService.findOne(id);
    if(actor.role!=='ADMIN'&&!(actor.role==='CUSTOMER'&&booking.customerId===actor.id)&&!(actor.role==='PROVIDER'&&booking.providerId===actor.id)) {
      throw new ForbiddenException('This booking does not belong to your account.');
    }
    return booking;
  }

  @Get('availability/:providerId')
  async getAvailability(
    @Request() req:any,
    @Param('providerId') providerId:string,
    @Query('date') date?:string,
    @Query('excludeBookingId') excludeBookingId?:string
  ) {
    this.role(req.user,['CUSTOMER','PROVIDER','ADMIN']);
    if (excludeBookingId) {
      const booking = await this.owned(req.user, excludeBookingId);
      if (booking.providerId !== providerId) {
        throw new ForbiddenException('The excluded booking does not belong to this provider.');
      }
    }
    const slots=await this.bookingsService.getAvailableSlots(
      providerId,
      date||new Date().toISOString().split('T')[0],
      excludeBookingId
    );
    // Availability must not reveal another customer's booking code in its reason.
    return slots.map(slot=>({...slot,reason:slot.isAvailable?undefined:'Slot unavailable'}));
  }

  @Post()
  async createBooking(@Request() req:any,@Body() dto:CreateBookingDto) {
    this.role(req.user,['CUSTOMER']);
    if(dto.customerId&&dto.customerId!==req.user.id)throw new ForbiddenException('Cannot create a booking for another customer.');
    return this.bookingsService.createBooking({...dto,customerId:req.user.id,estimatedPrice:undefined});
  }

  @Get()
  async getBookings(@Request() req:any,@Query('customerId') customerId?:string,@Query('providerId') providerId?:string,@Query('status') status?:string) {
    const actor:Actor=req.user;this.role(actor,['CUSTOMER','PROVIDER','ADMIN']);
    if(actor.role==='CUSTOMER') {
      if(customerId&&customerId!==actor.id)throw new ForbiddenException('Cannot list another customer\'s bookings.');
      customerId=actor.id;
    } else if(actor.role==='PROVIDER') {
      if(providerId&&providerId!==actor.id)throw new ForbiddenException('Cannot list another provider\'s bookings.');
      providerId=actor.id;
    }
    return this.bookingsService.findAll(customerId,providerId,status);
  }

  @Get(':id/alternatives')
  async getAlternativeProviders(@Request() req:any,@Param('id') id:string) {
    this.role(req.user,['CUSTOMER']);
    return this.bookingsService.getAlternativeProviders(id,req.user.id);
  }

  @Get(':id/messages')
  async getBookingMessages(@Request() req:any,@Param('id') id:string) {
    this.role(req.user,['CUSTOMER','PROVIDER']);
    await this.owned(req.user,id);
    return this.bookingsService.getBookingMessages(id,req.user.id);
  }

  @Post(':id/messages')
  async createBookingMessage(@Request() req:any,@Param('id') id:string,@Body() dto:CreateBookingMessageDto) {
    this.role(req.user,['CUSTOMER','PROVIDER']);
    await this.owned(req.user,id);
    return this.bookingsService.createBookingMessage(id,req.user.id,dto);
  }

  @Get(':id')
  async getBooking(@Request() req:any,@Param('id') id:string) { return this.owned(req.user,id); }

  @Patch(':id/accept')
  async acceptBooking(@Request() req:any,@Param('id') id:string,@Body('providerId') providerId?:string) {
    this.role(req.user,['PROVIDER']);await this.owned(req.user,id);
    if(providerId&&providerId!==req.user.id)throw new ForbiddenException('Provider identity does not match your account.');
    return this.bookingsService.acceptBooking(id,req.user.id);
  }

  @Patch(':id/reject')
  async rejectBooking(@Request() req:any,@Param('id') id:string,@Body() body:{providerId?:string;reason?:string}) {
    this.role(req.user,['PROVIDER']);await this.owned(req.user,id);
    if(body.providerId&&body.providerId!==req.user.id)throw new ForbiddenException('Provider identity does not match your account.');
    return this.bookingsService.rejectBooking(id,req.user.id,body.reason);
  }

  @Post(':id/reschedule')
  async rescheduleBooking(@Request() req:any,@Param('id') id:string,@Body() dto:RescheduleBookingDto) {
    this.role(req.user,['CUSTOMER','PROVIDER']);
    await this.owned(req.user,id);
    return this.bookingsService.proposeReschedule(id,req.user.id,req.user.role,dto);
  }

  @Post(':id/reschedule/counter')
  async counterReschedule(@Request() req:any,@Param('id') id:string,@Body() dto:RescheduleBookingDto) {
    this.role(req.user,['CUSTOMER','PROVIDER']);
    await this.owned(req.user,id);
    return this.bookingsService.counterRescheduleProposal(id,req.user.id,req.user.role,dto);
  }

  @Post(':id/reschedule/accept')
  async acceptReschedule(@Request() req:any,@Param('id') id:string) {
    this.role(req.user,['CUSTOMER','PROVIDER']);
    await this.owned(req.user,id);
    return this.bookingsService.acceptRescheduleProposal(id,req.user.id,req.user.role);
  }

  @Post(':id/reschedule/decline')
  async declineReschedule(@Request() req:any,@Param('id') id:string) {
    this.role(req.user,['CUSTOMER','PROVIDER']);
    await this.owned(req.user,id);
    return this.bookingsService.declineRescheduleProposal(id,req.user.id,req.user.role);
  }

  @Patch(':id/status')
  async updateStatus(@Request() req:any,@Param('id') id:string,@Body() dto:UpdateBookingStatusDto) {
    await this.owned(req.user,id);
    const allowed:Record<string,string[]>={CUSTOMER:['CANCELLED','DISPUTED'],PROVIDER:['IN_PROGRESS','COMPLETED','CANCELLED','DISPUTED'],ADMIN:['IN_PROGRESS','COMPLETED','CANCELLED','DISPUTED']};
    if(!allowed[req.user.role]?.includes(dto.status))throw new ForbiddenException('Your role cannot set this booking status.');
    return this.bookingsService.updateStatus(id,{...dto,changedBy:req.user.role});
  }
}
