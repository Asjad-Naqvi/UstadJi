// Exercise the actual client module with RN platform and HTTP boundaries stubbed.
// No Expo runtime, database, model, or network requests are involved.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

async function main() {
  const calls = [];
  const exports = {};
  const session = { token: null };
  let invalidRestore = false;
  const source = fs.readFileSync(require.resolve('../src/services/api.ts'), 'utf8');
  const compiled = ts.transpileModule(source, {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2021}}).outputText;
  const sandbox = {
    exports, module:{exports}, URLSearchParams,
    process:{env:{EXPO_PUBLIC_API_BASE_URL:'http://fixture.test'}}, console:{log(){}},
    require(name) {
      if(name==='react-native')return {Platform:{OS:'web'},NativeModules:{}};
      if(name==='./session-storage')return {
        readStoredAccessToken:async()=>session.token,
        storeAccessToken:async(token)=>{session.token=token;},
        removeStoredAccessToken:async()=>{session.token=null;},
      };
      throw new Error(`Unexpected module: ${name}`);
    },
    fetch:async (url, init={}) => {
      calls.push({url,init});
      if(url.endsWith('/auth/signup'))return {ok:true,json:async()=>({accessToken:'fixture-signup-token',user:{id:'fixture-new-customer',role:'CUSTOMER'}})};
      if(url.endsWith('/auth/me'))return invalidRestore
        ? {ok:false,status:401,json:async()=>({message:'Unauthorized'})}
        : {ok:true,status:200,json:async()=>({id:'fixture-restored-user',role:'CUSTOMER'})};
      if(url.endsWith('/bookings/fixture-booking/alternatives'))return {
        ok:true,
        json:async()=>({bookingId:'fixture-booking',providers:[]}),
      };
      if(url.endsWith('/auth/login')) {
        const body = JSON.parse(init.body);
        return body.password==='wrong'
          ? {ok:false,json:async()=>({message:'Invalid credentials'})}
          : {ok:true,json:async()=>({accessToken:'fixture-token',user:{id:'fixture-customer',role:'CUSTOMER'}})};
      }
      return {ok:true,json:async()=>({ok:true})};
    },
  };
  vm.runInNewContext(compiled, sandbox, {filename:'api.ts'});
  const {api,agentChat,clearAgentAuth} = exports;
  await assert.rejects(()=>api.getBookings(),/log in/);
  assert.equal(calls.length,0);
  await api.login('fixture@example.test','fixture-password');
  assert.equal(session.token,'fixture-token');
  const checks = [
    ()=>api.getBookings(), ()=>api.getBooking('fixture-booking'),
    ()=>api.getBookingAlternatives('fixture-booking'),
    ()=>api.updateProfile({
      fullName:'Fixture Customer',phone:'+923001234567',address:'Fixture address',sector:'F-7',city:'Islamabad',
      preferredTime:'evening',matchingPreferences:['PRICE','RATING'],
    }),
    ()=>api.getFavorites(), ()=>api.addFavorite('fixture-provider'), ()=>api.removeFavorite('fixture-provider'),
    ()=>api.getAvailability('fixture-provider','2030-01-01'),
    ()=>api.updateProviderPreferences('fixture-provider',{isAvailable:false}),
    ()=>api.updateProviderProfile('fixture-provider',{fullName:'Updated Provider',phone:'+923001234567',trade:'Plumber',experienceYears:5,hourlyRate:1000,sectorsCovered:'F-7'}),
    ()=>api.createBooking({customerId:'fixture-customer',providerId:'fixture-provider',originalBookingId:'original-booking',diagnosisInspection:true,serviceCategory:'Plumbing',issueDescription:'Fixture',appointmentDate:'2030-01-01',startTime:'10:00',endTime:'11:00'}),
    ()=>api.acceptBooking('fixture-booking','fixture-provider'),
    ()=>api.rejectBooking('fixture-booking','fixture-provider'),
    ()=>api.rescheduleBooking('fixture-booking',{newDate:'2030-01-02',newStartTime:'10:00',newEndTime:'11:00'}),
    ()=>api.updateBookingStatus('fixture-booking','CANCELLED'),
    ()=>agentChat({message:'Fixture issue'}),
  ];
  for(const call of checks) {
    await call();
    assert.equal(calls[calls.length-1].init.headers.Authorization,'Bearer fixture-token');
  }
  const alternativesCall=calls.find(call=>call.url==='http://fixture.test/bookings/fixture-booking/alternatives');
  assert.ok(alternativesCall);
  assert.equal(alternativesCall.init.headers.Authorization,'Bearer fixture-token');
  const createBookingCall=calls.find(call=>call.url==='http://fixture.test/bookings'&&call.init.method==='POST');
  assert.equal(JSON.parse(createBookingCall.init.body).originalBookingId,'original-booking');
  assert.equal(JSON.parse(createBookingCall.init.body).diagnosisInspection,true);
  const profileCall=calls.find(call=>call.url==='http://fixture.test/auth/profile');
  assert.equal(profileCall.init.method,'PATCH');
  assert.equal(profileCall.init.headers.Authorization,'Bearer fixture-token');
  assert.deepEqual(JSON.parse(profileCall.init.body),{
    fullName:'Fixture Customer',phone:'+923001234567',address:'Fixture address',sector:'F-7',city:'Islamabad',
    preferredTime:'evening',matchingPreferences:['PRICE','RATING'],
  });
  const favoriteCalls=calls.filter(call=>call.url.includes('/favorites'));
  assert.deepEqual(favoriteCalls.map(call=>[call.url,call.init.method]),[
    ['http://fixture.test/favorites',undefined],
    ['http://fixture.test/favorites/fixture-provider','POST'],
    ['http://fixture.test/favorites/fixture-provider','DELETE'],
  ]);
  favoriteCalls.forEach(call=>assert.equal(call.init.headers.Authorization,'Bearer fixture-token'));
  const providerProfileCall=calls.find(call=>call.url==='http://fixture.test/providers/fixture-provider/profile');
  assert.equal(providerProfileCall.init.method,'PATCH');
  assert.equal(providerProfileCall.init.headers.Authorization,'Bearer fixture-token');
  assert.deepEqual(JSON.parse(providerProfileCall.init.body),{
    fullName:'Updated Provider',phone:'+923001234567',trade:'Plumber',experienceYears:5,hourlyRate:1000,sectorsCovered:'F-7',
  });
  await api.getProvider('fixture-provider');
  assert.equal(calls[calls.length-1].url,'http://fixture.test/providers/fixture-provider');
  assert.equal(calls[calls.length-1].init.headers,undefined);
  await api.getProviders({search:'F-10',trade:'Plumber',sector:'F-7/2'});
  const providerSearchCall=calls[calls.length-1];
  assert.equal(providerSearchCall.url,'http://fixture.test/providers?search=F-10&trade=Plumber&sector=F-7%2F2');
  await api.getProviderSummary();
  assert.equal(calls[calls.length-1].url,'http://fixture.test/providers/summary');
  await api.resetPassword({email:'fixture@example.test',phone:'+923001234567',newPassword:'fixture-new-password'});
  assert.equal(calls[calls.length-1].url,'http://fixture.test/auth/reset-password');
  assert.equal(calls[calls.length-1].init.method,'POST');
  assert.equal(calls[calls.length-1].init.headers.Authorization,undefined);
  assert.deepEqual(JSON.parse(calls[calls.length-1].init.body),{
    email:'fixture@example.test',phone:'+923001234567',newPassword:'fixture-new-password',
  });
  await clearAgentAuth();
  assert.equal(session.token,null);
  await assert.rejects(()=>api.getBooking('fixture-booking'),/log in/);
  await assert.rejects(()=>agentChat({message:'Fixture'}),/login/);
  await api.login('fixture@example.test','fixture-password');
  await assert.rejects(()=>api.login('fixture@example.test','wrong'),/Invalid credentials/);
  await assert.rejects(()=>api.getBookings(),/log in/);
  await api.signup({fullName:'Fixture',email:'new@example.test',password:'fixture-password'});
  assert.equal(session.token,'fixture-signup-token');
  await api.getBookings();assert.equal(calls[calls.length-1].init.headers.Authorization,'Bearer fixture-signup-token');
  session.token='fixture-restored-token';
  const restoredUser=await api.restoreAuthSession();
  assert.equal(restoredUser.id,'fixture-restored-user');
  assert.equal(calls[calls.length-1].url,'http://fixture.test/auth/me');
  assert.equal(calls[calls.length-1].init.headers.Authorization,'Bearer fixture-restored-token');
  invalidRestore=true;
  session.token='expired-fixture-token';
  assert.equal(await api.restoreAuthSession(),null);
  assert.equal(session.token,null);
  console.log('PASS: auth sessions persist and restore; booking, alternatives, and agent requests carry login JWT; sign-out and failed login clear access. No network requests.');
}
main().catch(error=>{console.error(error);process.exitCode=1;});
