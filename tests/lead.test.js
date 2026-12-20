import test from 'node:test';
import assert from 'node:assert/strict';
import {createHandler, normalize} from '../lib/lead.js';

const env = {TELEGRAM_BOT_TOKEN:'fixture', TELEGRAM_CHAT_ID:'-123'};
const lead = {name:' Олена ', telegram:'https://t.me/olena_example', niche:'Освіта', intent:'consult'};
const request = (data=lead, headers={}) => new Request('https://leet.example/api/lead', {
  method:'POST',headers:{'content-type':'application/json',origin:'https://leet.example',...headers},
  body:typeof data === 'string' ? data : JSON.stringify(data)
});
const delivered = (id=-123) => Response.json({ok:true,result:{message_id:1,chat:{id}}});

test('Reject malformed requests and cross-site submissions before contacting Telegram',async()=>{
  let calls=0;
  const handle=createHandler(env,async()=>{calls++;return delivered()});
  assert.equal((await handle(new Request('https://leet.example/api/lead',{method:'PUT'}))).status,405);
  assert.equal((await handle(request(lead,{origin:'https://other.example'}))).status,403);
  assert.equal((await handle(request(lead,{'content-type':'text/plain'}))).status,415);
  assert.equal((await handle(request('{'))).status,400);
  assert.equal((await handle(request('a'.repeat(4097)))).status,413);
  for (const patch of [{website:'spam'},{intent:'spam'},{name:'   '},{niche:'a\nb'},{telegram:'bad handle'}]) {
    assert.equal((await handle(request({...lead,...patch}))).status,422);
  }
  assert.equal(calls,0);
});

test('The server chooses the recipient and only acknowledges confirmed delivery',async()=>{
  assert.equal(normalize(lead).telegram,'@olena_example');
  assert.deepEqual(normalize({...lead,link:'t.me/old_channel'}),normalize(lead));
  for(const intent of ['consult','audit']) {
    let calls=0;
    const handle=createHandler(env,async (url,options)=>{
      calls++;
      assert.equal(url,'https://api.telegram.org/botfixture/sendMessage');
      const body=JSON.parse(options.body);
      assert.equal(body.chat_id,'-123');
      assert.match(body.text,intent==='audit'?/Запит на аудит/:/Заявка на консультацію/);
      assert.match(body.text,/@olena_example/);
      assert.doesNotMatch(body.text,/Канал:|old_channel/);
      return delivered();
    });
    for(let i=0;i<2;i++){
      const response=await handle(request({...lead,intent,link:'t.me/old_channel',chat_id:'-456'}));
      assert.equal(response.status,200);
      assert.deepEqual(await response.json(),{ok:true});
    }
    assert.equal(calls,1);
  }
});

test('A missing setting, wrong channel or outage never produces a false success',async()=>{
  assert.equal((await createHandler({})(request())).status,503);
  for (const failure of [()=>delivered(-999),()=>Response.json({ok:false}),()=>{throw Error('secret')}]) {
    let attempts=0;
    const handle=createHandler(env,async()=>++attempts===1?failure():delivered());
    const response=await handle(request());
    assert.equal(response.status,502);
    assert.deepEqual(await response.json(),{ok:false});
    assert.equal((await handle(request())).status,200);
  }
});

test('Bound repeated attempts on each running instance',async()=>{
  const handle=createHandler(env,async()=>delivered());
  for(let i=0;i<=5;i++){
    assert.equal((await handle(request({...lead,name:'Name '+i}))).status,i===5?429:200);
  }
});

test('Preflight verifies the channel and publish permission without submitting a lead',async()=>{
  for(const [expected, chat, permission] of [['ready',true,true],['permissions',true,false],['channel',false,false]]){
    const calls=[];
    const handler=createHandler(env,async(url,opts)=>{
      const method=url.split('/').pop();
      calls.push(method);
      const data=JSON.parse(opts.body);
      if(method==='getMe')return Response.json({ok:true,result:{id:321}});
      assert.equal(String(data.chat_id),env.TELEGRAM_CHAT_ID);
      if(method==='getChat'){
        if(!chat)return Response.json({ok:false,error_code:400,description:'Bad Request: chat not found'},{status:400});
        return Response.json({ok:true,result:{id:-123,type:'channel'}});
      }
      assert.equal(data.user_id,321);
      return Response.json({ok:true,result:{can_post_messages:permission}});
    });
    const check=()=>handler(new Request('https://leet.example/api/lead'));
    const results=await Promise.all([check(),check()]);
    for(const response of results)assert.deepEqual(await response.json(),{delivery:expected});
    assert.deepEqual(calls,chat?['getMe','getChat','getChatMember']:['getMe','getChat']);
  }
});

test('Configuration errors and upstream outages are distinct and do not expose secrets',async()=>{
  const query=new Request('https://leet.example/api/lead');
  assert.deepEqual(await (await createHandler({})(query)).json(),{delivery:'settings'});
  const outage=createHandler(env,async()=>{throw Error('do not expose')});
  assert.deepEqual(await (await outage(query)).json(),{delivery:'temporary'});
  const denied=createHandler(env,async()=>Response.json({ok:false,error_code:403,description:'Forbidden'},{status:403}));
  assert.equal((await denied(request())).status,503);
  assert.deepEqual(await (await denied(request())).json(),{ok:false});
});

test('Quoted values and a public channel username are supported, but the recipient must match',async()=>{
  const quoted={TELEGRAM_BOT_TOKEN:'"bot123:fixture"',TELEGRAM_CHAT_ID:"'@Example_channel'"};
  for(const username of ['example_channel','other']){
    const handler=createHandler(quoted,async(url,opts)=>{
      assert.equal(url,'https://api.telegram.org/bot123:fixture/sendMessage');
      assert.equal(JSON.parse(opts.body).chat_id,'@Example_channel');
      return Response.json({ok:true,result:{message_id:7,chat:{id:-123,username}}});
    });
    assert.equal((await handler(request())).status,username==='other'?502:200);
  }
});
