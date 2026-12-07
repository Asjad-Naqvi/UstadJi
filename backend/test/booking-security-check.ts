import 'reflect-metadata';
import { strict as assert } from 'assert';
import { randomUUID } from 'crypto';
import { Module, Global, NotFoundException, ValidationPipe } from '@nestjs/common';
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
const actors:Record<string,any>={c:{id:'c',role:'CUSTOMER'},p:{id:'p',role:'PROVIDER'},a:{id:'a',role:'ADMIN'},c2:{id:'c2',role:'CUSTOMER'},p2:{id:'p2',role:'PROVIDER'}};
const password=hashSync('fixture-password',4);
for(const actor of Object.values(actors)){actor.email=actor.id+'@example.test';actor.password=password;}
const records=[{id:'b1',customerId:'c',providerId:'p',status:'SCHEDULED'},{id:'b2',customerId:'c2',providerId:'p2',status:'SCHEDULED'}];
const writes:any[]=[];
const bookings={
  findOne:async(id:string)=>{const b=records.find(b=>b.id===id);if(!b)throw new NotFoundException();return b;},
  findAll:async(c?:string,p?:string,status?:string)=>records.filter(b=>(!c||c===b.customerId)&&(!p||p===b.providerId)&&(!status||status===b.status)),
  getAvailableSlots:async()=>[{startTime:'10:00',endTime:'11:00',isAvailable:false,isLocked:false,reason:'Existing booking BK-PRIVATE'}],
  createBooking:async(dto:any)=>{writes.push({action:'create',...dto});return dto;},
  acceptBooking:async(id:string,providerId:string)=>{writes.push({action:'accept',id,providerId});return {id};},
  rejectBooking:async(id:string,providerId:string,reason?:string)=>{writes.push({action:'reject',id,providerId,reason});return {id};},
  rescheduleBooking:async(id:string,dto:any)=>{writes.push({action:'reschedule',id,...dto});return dto;},
  updateStatus:async(id:string,dto:any)=>{writes.push({action:'status',id,...dto});return dto;},
};
let signups=0;
@Global()
@Module({providers:[{provide:PrismaService,useValue:{user:{
  findUnique:async({where}:any)=>where.id?actors[where.id]:Object.values(actors).find(a=>a.email===where.email),
  findFirst:async()=>null,
  create:async({data}:any)=>{signups++;return {id:'fixture-signup',...data};},
}}}],exports:[PrismaService]})class FixturePrisma {}
@Module({imports:[FixturePrisma,AuthModule],controllers:[BookingsController,ProvidersController],providers:[
  {provide:BookingsService,useValue:bookings},
  {provide:ProvidersService,useValue:{updatePreferences:async(id:string,body:any)=>{writes.push({action:'preferences',id});return body;}}},
]})class SecurityFixture {}

async function main(){
  const app=await NestFactory.create(SecurityFixture,{logger:false});app.useGlobalPipes(new ValidationPipe({whitelist:true,transform:true}));
  await app.listen(0,'127.0.0.1');const base=await app.getUrl();
  async function request(method:string,path:string,actor?:string,body?:any,token?:string){
    const response=await fetch(base+path,{method,headers:{'Content-Type':'application/json',...(actor||token?{Authorization:'Bearer '+(token||jwt.sign({sub:actor,role:'ADMIN'}))}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});
    return {status:response.status,data:await response.json() as any};
  }
  const create={providerId:'p',serviceCategory:'Plumbing',issueDescription:'Fixture leak',appointmentDate:'2030-01-01',startTime:'10:00',endTime:'11:00'};
  const reschedule={newDate:'2030-01-02',newStartTime:'10:00',newEndTime:'11:00',requestedBy:'ADMIN'};
  try{
    for(const [method,path] of [['GET','/bookings'],['GET','/bookings/b1'],['GET','/bookings/availability/p'],['POST','/bookings'],['PATCH','/bookings/b1/accept'],['PATCH','/bookings/b1/reject'],['POST','/bookings/b1/reschedule'],['PATCH','/bookings/b1/status']])assert.equal((await request(method,path)).status,401);
    assert.equal(writes.length,0);
    const login=await request('POST','/auth/login',undefined,{email:actors.c.email,password:'fixture-password'});
    assert.equal(login.status,201);assert.ok(login.data.accessToken);
    assert.equal((await request('GET','/bookings',undefined,undefined,login.data.accessToken)).status,200);
    assert.equal((await request('POST','/auth/login',undefined,{email:actors.c.email,password:'wrong-password'})).status,401);
    const expired=jwt.sign({sub:'c'},{expiresIn:-1});assert.equal((await request('GET','/bookings',undefined,undefined,expired)).status,401);
    const invalid=new JwtService({secret:randomUUID()}).sign({sub:'a'});assert.equal((await request('GET','/bookings',undefined,undefined,invalid)).status,401);
    const customer=await request('GET','/bookings','c');assert.deepEqual(customer.data.map((b:any)=>b.id),['b1']);
    assert.deepEqual((await request('GET','/bookings','p')).data.map((b:any)=>b.id),['b1']);
    assert.equal((await request('GET','/bookings','a')).data.length,2);
    assert.equal((await request('GET','/bookings?customerId=c2','c')).status,403);
    assert.equal((await request('GET','/bookings?providerId=p2','p')).status,403);
    for(const actor of ['c2','p2'])assert.equal((await request('GET','/bookings/b1',actor)).status,403);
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
      ['POST','/bookings/b1/reschedule','c2',reschedule],['PATCH','/bookings/b1/status','c2',{status:'CANCELLED'}],
      ['PATCH','/bookings/b1/status','c',{status:'COMPLETED',changedBy:'ADMIN'}],['PATCH','/bookings/b1/status','p2',{status:'IN_PROGRESS'}],
    ] as const)assert.equal((await request(method,path,actor,body)).status,403);
    assert.equal(writes.length,count);
    assert.equal((await request('PATCH','/bookings/b1/status','c',{status:'SCHEDULED'})).status,400);
    assert.equal((await request('PATCH','/bookings/b1/accept','p',{})).status,200);assert.equal(writes.at(-1).providerId,'p');
    assert.equal((await request('PATCH','/bookings/b1/reject','p',{reason:'fixture'})).status,200);
    assert.equal((await request('POST','/bookings/b1/reschedule','c',reschedule)).status,201);assert.equal(writes.at(-1).requestedBy,'CUSTOMER');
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
    // Validate the real reschedule service rejects a forged slot end before locking/writing.
    let acquired=0;
    const scheduler=new BookingsService({booking:{findUnique:async()=>records[0]}} as any,{acquireSlotLock:async()=>{acquired++;}} as any,{} as any,{} as any,{} as any);
    scheduler.getAvailableSlots=async()=>[{startTime:'10:00',endTime:'11:00',isAvailable:true,isLocked:false}];
    await assert.rejects(()=>scheduler.rescheduleBooking('b1',{newDate:'2030-01-02',newStartTime:'10:00',newEndTime:'23:00'}),/not available/);assert.equal(acquired,0);
    const configured=process.env.JWT_SECRET;delete process.env.JWT_SECRET;assert.throws(jwtSecret,/private JWT_SECRET/);process.env.JWT_SECRET='ustadji-super-secret-jwt-key-2026';assert.throws(jwtSecret,/private JWT_SECRET/);process.env.JWT_SECRET=configured;
    let connections=0;
    const mockLogger={log:()=>{},warn:()=>{},error:()=>{}};
    await PrismaService.prototype.onModuleInit.call({logger:mockLogger,$connect:async()=>{if(++connections===1)throw new Error('Fixture cold connection');}});
    assert.equal(connections,2);
    connections=0;
    await assert.rejects(()=>PrismaService.prototype.onModuleInit.call({logger:mockLogger,$connect:async()=>{connections++;throw new Error('Fixture persistent failure');}}),/persistent failure/);
    assert.equal(connections,3);
    console.log('PASS: JWT authentication, expired/invalid tokens, owner-scoped lists/details, spoofed identities, role-limited mutations, server audit identities, provider preferences, signup privilege escalation and private signing configuration. No real database writes.');
  }finally{await app.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
