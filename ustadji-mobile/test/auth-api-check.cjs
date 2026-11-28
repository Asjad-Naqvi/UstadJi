// Exercise the actual client module with RN platform and HTTP boundaries stubbed.
// No Expo runtime, database, model, or network requests are involved.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

async function main() {
  const calls = [];
  const exports = {};
  const source = fs.readFileSync(require.resolve('../src/services/api.ts'), 'utf8');
  const compiled = ts.transpileModule(source, {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2021}}).outputText;
  const sandbox = {
    exports, module:{exports}, URLSearchParams,
    process:{env:{EXPO_PUBLIC_API_BASE_URL:'http://fixture.test'}}, console:{log(){}},
    require(name) {
      assert.equal(name, 'react-native');
      return {Platform:{OS:'web'},NativeModules:{}};
    },
    fetch:async (url, init={}) => {
      calls.push({url,init});
      if(url.endsWith('/auth/signup'))return {ok:true,json:async()=>({accessToken:'fixture-signup-token',user:{id:'fixture-new-customer',role:'CUSTOMER'}})};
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
  const checks = [
    ()=>api.getBookings(), ()=>api.getBooking('fixture-booking'),
    ()=>api.getAvailability('fixture-provider','2030-01-01'),
    ()=>api.createBooking({customerId:'fixture-customer',providerId:'fixture-provider',serviceCategory:'Plumbing',issueDescription:'Fixture',appointmentDate:'2030-01-01',startTime:'10:00',endTime:'11:00'}),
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
  clearAgentAuth();
  await assert.rejects(()=>api.getBooking('fixture-booking'),/log in/);
  await assert.rejects(()=>agentChat({message:'Fixture'}),/login/);
  await api.login('fixture@example.test','fixture-password');
  await assert.rejects(()=>api.login('fixture@example.test','wrong'),/Invalid credentials/);
  await assert.rejects(()=>api.getBookings(),/log in/);
  await api.signup({fullName:'Fixture',email:'new@example.test',password:'fixture-password'});
  await api.getBookings();assert.equal(calls[calls.length-1].init.headers.Authorization,'Bearer fixture-signup-token');
  console.log('PASS: booking and agent requests carry login JWT; sign-out and failed login clear access. No network requests.');
}
main().catch(error=>{console.error(error);process.exitCode=1;});
