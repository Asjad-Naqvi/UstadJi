import 'reflect-metadata';
import { strict as assert } from 'assert';
import { randomUUID } from 'crypto';
import { Module, Global, BadRequestException, ForbiddenException, NotFoundException, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { hashSync } from 'bcryptjs';
import { JwtService } from '@nestjs/jwt';
import { BookingsController } from '../src/bookings/bookings.controller';
import { BookingsService } from '../src/bookings/bookings.service';
import { ProvidersController } from '../src/providers/providers.controller';
import { ProvidersService } from '../src/providers/providers.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { AuthModule } from '../src/auth/auth.module';
import { AuthService } from '../src/auth/auth.service';
import { jwtSecret } from '../src/auth/jwt-secret';

process.env.JWT_SECRET=randomUUID();
const jwt=new JwtService({secret:process.env.JWT_SECRET});
const actors:Record<string,any>={c:{id:'c',role:'CUSTOMER'},p:{id:'p',role:'PROVIDER'},a:{id:'a',role:'ADMIN'},c2:{id:'c2',role:'CUSTOMER'},p2:{id:'p2',role:'PROVIDER'},test:{id:'test',role:'CUSTOMER',fullName:'Test Customer'}};
const password=hashSync('fixture-password',4);
for(const actor of Object.values(actors)){actor.email=actor.id+'@example.invalid';actor.password=password;}
actors.c.phone='+923001234567';
actors.c.customerProfile={userId:'c',address:'Old Street',sector:'F-7',city:'Islamabad'};
actors.c2.phone='+923001234568';
actors.c2.customerProfile={userId:'c2',address:null,sector:'G-11',city:'Islamabad'};
actors.p.providerProfile={userId:'p'};
actors.demo={id:'demo',role:'CUSTOMER',fullName:'Zain Khan',email:'zain@example.com',phone:'+923005551234',password,customerProfile:{userId:'demo',address:null,sector:'F-7/2',city:'Islamabad'}};
const records=[{id:'b1',customerId:'c',providerId:'p',status:'SCHEDULED',matchingState:'ACTIVE'},{id:'b2',customerId:'c2',providerId:'p2',status:'SCHEDULED',matchingState:'ACTIVE'}];
const writes:any[]=[];
const bookings={
  findOne:async(id:string)=>{const b=records.find(b=>b.id===id);if(!b)throw new NotFoundException();return b;},
  getAlternativeProviders:async(id:string,customerId:string)=>{
    const booking=records.find(b=>b.id===id);
    if(!booking)throw new NotFoundException();
    if(booking.customerId!==customerId)throw new ForbiddenException();
    if(!['REJECTED','EXPIRED'].includes(booking.status)||booking.matchingState!=='CUSTOMER_ACTION_REQUIRED')throw new BadRequestException();
    return {bookingId:id,providers:[]};
  },
  findAll:async(c?:string,p?:string,status?:string)=>records.filter(b=>(!c||c===b.customerId)&&(!p||p===b.providerId)&&(!status||status===b.status)),
  getAvailableSlots:async()=>[{startTime:'10:00',endTime:'11:00',isAvailable:false,isLocked:false,reason:'Existing booking BK-PRIVATE'}],
  createBooking:async(dto:any)=>{writes.push({action:'create',...dto});return dto;},
  acceptBooking:async(id:string,providerId:string)=>{writes.push({action:'accept',id,providerId});return {id};},
  rejectBooking:async(id:string,providerId:string,reason?:string)=>{writes.push({action:'reject',id,providerId,reason});return {id};},
  proposeReschedule:async(id:string,actorId:string,actorRole:string,dto:any)=>{writes.push({action:'proposal',id,actorId,actorRole,...dto});return {id,...dto};},
  counterRescheduleProposal:async(id:string,actorId:string,actorRole:string,dto:any)=>{writes.push({action:'counter',id,actorId,actorRole,...dto});return {id,...dto};},
  acceptRescheduleProposal:async(id:string,actorId:string,actorRole:string)=>{writes.push({action:'proposal-accept',id,actorId,actorRole});return {id};},
  declineRescheduleProposal:async(id:string,actorId:string,actorRole:string)=>{writes.push({action:'proposal-decline',id,actorId,actorRole});return {id};},
  getBookingMessages:async(id:string,actorId:string)=>{writes.push({action:'messages',id,actorId});return [];},
  createBookingMessage:async(id:string,actorId:string,dto:any)=>{writes.push({action:'message',id,actorId,...dto});return {id:'message-1',bookingId:id,senderId:actorId,body:dto.body};},
  updateStatus:async(id:string,dto:any)=>{writes.push({action:'status',id,...dto});return dto;},
};
let signups=0;
const fixturePrisma:any={};
const findActor=(where:any)=>where.id
  ? actors[Object.keys(actors).find((key)=>actors[key].id===where.id) ?? '']
  : Object.values(actors).find((actor)=>actor.email===where.email);
fixturePrisma.user={
  findUnique:async({where,include}:any)=>{
    const actor=findActor(where);
    if(!actor)return null;
    return {
      ...actor,
      ...(include?.customerProfile?{customerProfile:actor.customerProfile??null}:{}),
      ...(include?.providerProfile?{providerProfile:actor.providerProfile??null}:{}),
    };
  },
  findFirst:async()=>null,
  create:async({data}:any)=>{signups++;return {id:'fixture-signup',...data};},
  update:async({where,data}:any)=>{
    const actor=findActor(where);
    if(!actor)throw new Error('Fixture user not found');
    if(data.sessionVersion?.increment) data.sessionVersion=(actor.sessionVersion ?? 0)+1;
    Object.assign(actor,data);
    return actor;
  },
};
fixturePrisma.customerProfile={
  update:async({where,data}:any)=>{
    const actor=Object.values(actors).find((candidate:any)=>candidate.id===where.userId) as any;
    if(!actor?.customerProfile)throw new Error('Fixture customer profile not found');
    Object.assign(actor.customerProfile,data);
    return actor.customerProfile;
  },
};
fixturePrisma.$transaction=async(callback:any)=>callback(fixturePrisma);
@Global()
@Module({providers:[{provide:PrismaService,useValue:fixturePrisma}],exports:[PrismaService]})class FixturePrismaModule {}
@Module({imports:[FixturePrismaModule,AuthModule],controllers:[BookingsController,ProvidersController],providers:[
  {provide:BookingsService,useValue:bookings},
  {provide:ProvidersService,useValue:{updatePreferences:async(id:string,body:any)=>{writes.push({action:'preferences',id});return body;}}},
]})class SecurityFixture {}

async function main(){
  const app=await NestFactory.create(SecurityFixture,{logger:false});app.useGlobalPipes(new ValidationPipe({whitelist:true,transform:true}));
  await app.listen(0,'127.0.0.1');const base=await app.getUrl();
  async function request(method:string,path:string,actor?:string,body?:any,token?:string){
    const response=await fetch(base+path,{method,headers:{'Content-Type':'application/json',...(actor||token?{Authorization:'Bearer '+(token||jwt.sign({sub:actor,role:'ADMIN',sessionVersion:actors[actor]?.sessionVersion}))}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});
    return {status:response.status,data:await response.json() as any};
  }
  const create={providerId:'p',serviceCategory:'Plumbing',issueDescription:'Fixture leak',appointmentDate:'2030-01-01',startTime:'10:00',endTime:'11:00'};
  const reschedule={newDate:'2030-01-02',newStartTime:'10:00',newEndTime:'11:00'};
  try{
    for(const [method,path] of [['GET','/bookings'],['GET','/bookings/b1'],['GET','/bookings/b1/alternatives'],['GET','/bookings/b1/messages'],['POST','/bookings/b1/messages'],['GET','/bookings/availability/p'],['POST','/bookings'],['PATCH','/bookings/b1/accept'],['PATCH','/bookings/b1/reject'],['POST','/bookings/b1/reschedule'],['POST','/bookings/b1/reschedule/counter'],['POST','/bookings/b1/reschedule/accept'],['POST','/bookings/b1/reschedule/decline'],['PATCH','/bookings/b1/status'],['PATCH','/auth/profile']])assert.equal((await request(method,path)).status,401);
    assert.equal(writes.length,0);
    const login=await request('POST','/auth/login',undefined,{email:actors.c.email,password:'fixture-password'});
    assert.equal(login.status,201);assert.ok(login.data.accessToken);
    assert.equal((await request('POST','/auth/login',undefined,{email:actors.demo.email,password:'fixture-password'})).status,201);
    assert.equal((await request('POST','/auth/login',undefined,{email:actors.test.email,password:'fixture-password'})).status,401);
    assert.equal((await request('GET','/bookings',undefined,undefined,login.data.accessToken)).status,200);
    assert.equal((await request('POST','/auth/login',undefined,{email:actors.c.email,password:'wrong-password'})).status,401);
    const email=actors.c.email;
    const newPassword='new-password-123';
    const reset=(code:string)=>request('POST','/auth/reset-password',undefined,{email,code,newPassword});
    const issue=(address=email)=>request('POST','/auth/request-password-reset',undefined,{email:address});
    assert.equal((await request('POST','/auth/reset-password',undefined,{email,phone:'03001234567',newPassword})).status,400);
    delete process.env.BREVO_API_KEY;
    assert.equal((await issue()).status,503);
    process.env.BREVO_API_KEY='fixture-only';
    process.env.PASSWORD_RESET_FROM='fixture@example.test';
    let challenge:any;
    const messages:string[]=[];
    const service=app.get(AuthService);
    (service as any).sendResetCode=async (_email:string,code:string)=>{messages.push(code);};
    fixturePrisma.$executeRaw=async (_sql:any,userId:string,digest:string,sentAt:Date,expiresAt:Date)=>{
      if(challenge && sentAt.getTime()-challenge.sentAt.getTime()<60000)return 0;
      challenge={userId,digest,sentAt,expiresAt,attempts:0};
      return 1;
    };
    function active(where:any) {
      return challenge && challenge.userId===where.userId && challenge.expiresAt>where.expiresAt.gt && challenge.attempts<where.attempts.lt;
    }
    fixturePrisma.passwordReset={
      updateMany:async({where}:any)=>{
        if(!active(where)||challenge.digest===where.digest.not)return {count:0};
        challenge.attempts++;
        return {count:1};
      },
      deleteMany:async({where}:any)=>{
        if(!active(where)||challenge.digest!==where.digest)return {count:0};
        challenge=null;
        return {count:1};
      },
    };
    const unknown=await issue('unknown@example.invalid');
    assert.deepEqual((await issue(actors.test.email)).data,unknown.data);
    assert.equal(messages.length,0);
    assert.deepEqual((await issue()).data,unknown.data);
    await issue();
    assert.equal(messages.length,1);
    assert.notEqual(challenge.digest,messages[0]);
    for(let i=0;i<5;i++)assert.equal((await reset('000000')).status,400);
    assert.equal((await reset(messages[0])).status,400);
    challenge.sentAt=new Date(0);
    await issue();
    challenge.expiresAt=new Date(0);
    assert.equal((await reset(messages[1])).status,400);
    challenge.sentAt=new Date(0);
    await issue();
    assert.equal((await reset(messages[2])).status,201);
    assert.equal((await reset(messages[2])).status,400);
    assert.equal((await request('GET','/auth/me',undefined,undefined,login.data.accessToken)).status,401);
    const profileLogin=await request('POST','/auth/login',undefined,{email,password:newPassword});
    assert.equal(profileLogin.status,201);
    const profile=await request('PATCH','/auth/profile','c',{
      fullName:'Updated Fixture',
      phone:'00923009998877',
      address:'House 12, New Street',
      sector:'G-10/2',
      city:'Islamabad',
      preferredTime:'evening',
      matchingPreferences:['best-rated', 'closest'],
    });
    assert.equal(profile.status,200);
    assert.equal(profile.data.phone,'+923009998877');
    assert.equal(profile.data.customerProfile.address,'House 12, New Street');
    assert.equal(profile.data.customerProfile.sector,'G-10/2');
    assert.equal(profile.data.customerProfile.city,'Islamabad');
    assert.equal(profile.data.customerProfile.preferredTime,'evening');
    assert.deepEqual(profile.data.customerProfile.matchingPreferences,['best-rated', 'closest']);
    const hydratedProfile=await request('GET','/auth/me',undefined,undefined,profileLogin.data.accessToken);
    assert.equal(hydratedProfile.data.customerProfile.preferredTime,'evening');
    assert.deepEqual(hydratedProfile.data.customerProfile.matchingPreferences,['best-rated', 'closest']);
    assert.ok(Object.prototype.hasOwnProperty.call(profile.data,'providerProfile'));
    assert.equal(profile.data.password,undefined);
    assert.equal((await request('PATCH','/auth/profile','p',{address:'Provider address'})).status,400);
    assert.equal((await request('PATCH','/auth/profile','c',{phone:'not-a-phone'})).status,400);
    assert.equal((await request('PATCH','/auth/profile','c',{})).status,400);
    const expired=jwt.sign({sub:'c'},{expiresIn:-1});assert.equal((await request('GET','/bookings',undefined,undefined,expired)).status,401);
    const invalid=new JwtService({secret:randomUUID()}).sign({sub:'a'});assert.equal((await request('GET','/bookings',undefined,undefined,invalid)).status,401);
    const customer=await request('GET','/bookings','c');assert.deepEqual(customer.data.map((b:any)=>b.id),['b1']);
    assert.deepEqual((await request('GET','/bookings','p')).data.map((b:any)=>b.id),['b1']);
    assert.equal((await request('GET','/bookings','a')).data.length,2);
    assert.equal((await request('GET','/bookings?customerId=c2','c')).status,403);
    assert.equal((await request('GET','/bookings?providerId=p2','p')).status,403);
    for(const actor of ['c2','p2'])assert.equal((await request('GET','/bookings/b1',actor)).status,403);
    records[0].status='REJECTED';records[0].matchingState='CUSTOMER_ACTION_REQUIRED';
    assert.equal((await request('GET','/bookings/b1/alternatives','c')).status,200);
    assert.equal((await request('GET','/bookings/b1/alternatives','c2')).status,403);
    assert.equal((await request('GET','/bookings/b1/alternatives','p')).status,403);
    records[0].status='SCHEDULED';records[0].matchingState='ACTIVE';
    assert.equal((await request('GET','/bookings/b2/alternatives','c2')).status,400);
    for(const actor of ['c','p','a'])assert.equal((await request('GET','/bookings/b1',actor)).status,200);
    assert.equal((await request('GET','/bookings/missing','c')).status,404);
    const availability=await request('GET','/bookings/availability/p','c');assert.equal(availability.status,200);assert.ok(!JSON.stringify(availability.data).includes('BK-PRIVATE'));
    assert.equal((await request('POST','/bookings','c',{...create,customerId:'c2'})).status,403);
    assert.equal((await request('POST','/bookings','p',create)).status,403);
    const created=await request('POST','/bookings','c',{...create,estimatedPrice:0.01});assert.equal(created.status,201);assert.equal(created.data.customerId,'c');assert.equal(created.data.estimatedPrice,undefined);
    assert.equal((await request('POST','/bookings','c',{...create,startTime:'99:99'})).status,400);
    let count=writes.length;
    for(const [method,path,actor,body] of [
      ['PATCH','/bookings/b1/accept','c',{providerId:'p'}],['PATCH','/bookings/b1/accept','p2',{providerId:'p'}],
      ['PATCH','/bookings/b1/reject','p2',{providerId:'p'}],['PATCH','/bookings/b1/accept','p',{providerId:'p2'}],
      ['POST','/bookings/b1/messages','c2',{body:'hi'}],['GET','/bookings/b1/messages','p2'],
      ['POST','/bookings/b1/reschedule','c2',reschedule],['POST','/bookings/b1/reschedule','a',reschedule],
      ['POST','/bookings/b1/reschedule/counter','p2',reschedule],['PATCH','/bookings/b1/status','c2',{status:'CANCELLED'}],
      ['PATCH','/bookings/b1/status','c',{status:'COMPLETED',changedBy:'ADMIN'}],['PATCH','/bookings/b1/status','p2',{status:'IN_PROGRESS'}],
    ] as const)assert.equal((await request(method,path,actor,body)).status,403);
    assert.equal(writes.length,count);
    assert.equal((await request('PATCH','/bookings/b1/status','c',{status:'SCHEDULED'})).status,400);
    assert.equal((await request('PATCH','/bookings/b1/accept','p',{})).status,200);assert.equal(writes.at(-1).providerId,'p');
    assert.equal((await request('PATCH','/bookings/b1/reject','p',{reason:'fixture'})).status,200);
    assert.equal((await request('POST','/bookings/b1/reschedule','c',reschedule)).status,201);assert.equal(writes.at(-1).actorRole,'CUSTOMER');
    assert.equal((await request('POST','/bookings/b1/reschedule/counter','p',reschedule)).status,201);
    assert.equal(writes.at(-1).actorRole,'PROVIDER');
    assert.equal((await request('POST','/bookings/b1/reschedule/accept','c')).status,201);
    assert.equal((await request('POST','/bookings/b1/reschedule/decline','p')).status,201);
    assert.equal((await request('GET','/bookings/b1/messages','c')).status,200);
    assert.equal((await request('POST','/bookings/b1/messages','p',{body:'  Hello  '})).status,201);
    assert.equal(writes.at(-1).body,'  Hello  ');
    assert.equal((await request('POST','/bookings/b1/messages','p',{body:'  '})).status,400);
    assert.equal((await request('PATCH','/bookings/b1/status','c',{status:'CANCELLED',changedBy:'ADMIN'})).status,200);assert.equal(writes.at(-1).changedBy,'CUSTOMER');
    assert.equal((await request('PATCH','/bookings/b1/status','p',{status:'IN_PROGRESS',changedBy:'CUSTOMER'})).status,200);assert.equal(writes.at(-1).changedBy,'PROVIDER');
    assert.equal((await request('PATCH','/bookings/b2/status','a',{status:'COMPLETED'})).status,200);assert.equal(writes.at(-1).changedBy,'ADMIN');
    assert.equal((await request('PATCH','/providers/p/preferences','c',{})).status,403);
    assert.equal((await request('PATCH','/providers/p2/preferences','p',{})).status,403);
    assert.equal((await request('PATCH','/providers/p/preferences','p',{})).status,200);
    assert.equal((await request('PATCH','/providers/p/preferences','a',{})).status,200);
    const signup={email:'fixture@example.test',phone:'03001234567',password:'fixture-only-password',fullName:'Fixture User'};
    assert.equal((await request('POST','/auth/signup',undefined,{...signup,role:'ADMIN'})).status,400);assert.equal(signups,0);
    assert.equal((await request('POST','/auth/signup',undefined,{...signup,role:'CUSTOMER'})).status,201);
    const auth=new AuthService({} as any,{} as any);await assert.rejects(()=>auth.signup({...signup,role:'ADMIN'} as any),/Public signup/);
    // Validate the reschedule proposal service rejects a forged slot end before writing.
    let acquired=0;
    const scheduler=new BookingsService({booking:{findUnique:async()=>({
      id:'b1',customerId:'c',providerId:'p',status:'SCHEDULED',
      appointmentDate:new Date('2030-01-01T00:00:00.000Z'),startTime:'10:00',
      rescheduleStatus:null,rescheduleProposedBy:null,
    })}} as any,{acquireSlotLock:async()=>{acquired++;}} as any,{} as any,{} as any,{} as any);
    scheduler.getAvailableSlots=async()=>[{startTime:'10:00',endTime:'11:00',isAvailable:true,isLocked:false}];
    await assert.rejects(()=>scheduler.proposeReschedule('b1','c','CUSTOMER',{newDate:'2030-01-02',newStartTime:'10:00',newEndTime:'23:00'}),/not available/);assert.equal(acquired,0);
    let repairQueries=0;
    let bookingReads=0;
    const repairService=new BookingsService({
      $executeRaw:async(strings:TemplateStringsArray)=>{repairQueries++;assert.match(strings.join(''),/UPDATE "Booking"/);return 0;},
      booking:{findMany:async()=>{if(++bookingReads===1)throw new Error('Value null found in non-nullable field issueDescription');return [{reviews:[]}];}},
    } as any,{} as any,{} as any,{} as any,{} as any);
    await repairService.onModuleInit();
    assert.equal((await repairService.findAll()).length,1);
    assert.equal(repairQueries,2);
    assert.equal(bookingReads,2);
    const createService=new BookingsService({} as any,{} as any,{} as any,{} as any,{
      createBooking:async(dto:any)=>dto,
    } as any);
    assert.equal((await createService.createBooking({issueDescription:'   '} as any)).issueDescription,'Scheduled home service request');
    let lifecycleRow:any={id:'repair-booking',bookingCode:'BK-REPAIR',customerId:'c',providerId:'p',status:'SCHEDULED',appointmentDate:new Date('2030-01-02T00:00:00.000Z'),issueDescription:null,lockKey:null};
    let lifecycleWrite:any;
    const lifecycleService=new BookingsService({
      booking:{
        findUnique:async()=>({...lifecycleRow}),
        update:async({data}:any)=>{lifecycleWrite=data;lifecycleRow={...lifecycleRow,...data};return {...lifecycleRow,statusHistory:[]};},
      },
    } as any,{
      acquireSlotLock:async()=>({success:true,lockKey:'replacement-lock'}),
      releaseSlotLock:async()=>true,
    } as any,{sendNotification:async()=>undefined} as any,{
      scheduleAppointmentReminder:()=>undefined,
      cancelAppointmentReminder:()=>undefined,
    } as any,{} as any);
    await lifecycleService.updateStatus('repair-booking',{status:'IN_PROGRESS',changedBy:'PROVIDER'} as any);
    assert.equal(lifecycleWrite.issueDescription,'Scheduled home service request');
    const configured=process.env.JWT_SECRET;delete process.env.JWT_SECRET;assert.throws(jwtSecret,/private JWT_SECRET/);process.env.JWT_SECRET='ustadji-super-secret-jwt-key-2026';assert.throws(jwtSecret,/private JWT_SECRET/);process.env.JWT_SECRET=configured;
    let connections=0;
    const mockLogger={log:()=>{},warn:()=>{},error:()=>{}};
    await PrismaService.prototype.onModuleInit.call({logger:mockLogger,$connect:async()=>{if(++connections===1)throw new Error('Fixture cold connection');}});
    assert.equal(connections,2);
    connections=0;
    await assert.rejects(()=>PrismaService.prototype.onModuleInit.call({logger:mockLogger,$connect:async()=>{connections++;throw new Error('Fixture persistent failure');}}),/persistent failure/);
    assert.equal(connections,3);
    console.log('PASS: auth/session security, profile updates, phone normalization, password-reset validation, booking authorization, provider preferences, signup privilege escalation and private signing configuration. No real database writes.');
  }finally{await app.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
