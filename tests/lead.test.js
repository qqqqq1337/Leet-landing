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
  assert.equal((await handle(new Request('https://leet.example/api/lead'))).status,405);
  assert.equal((await handle(request(lead,{origin:'https://other.example'}))).status,403);
  assert.equal((await handle(request(lead,{'content-type':'text/plain'}))).status,415);
  assert.equal((await handle(request('{'))).status,400);
  assert.equal((await handle(request('a'.repeat(4097)))).status,413);
  for (const patch of [{website:'spam'},{intent:'spam'},{name:'   '},{niche:'a\nb'},{telegram:'bad handle'},{link:'https://example.org/'}]) {
    assert.equal((await handle(request({...lead,...patch}))).status,422);
  }
  assert.equal(calls,0);
});

test('The server chooses the recipient and only acknowledges confirmed delivery',async()=>{
  assert.equal(normalize(lead).telegram,'@olena_example');
  for(const intent of ['consult','audit']) {
    let calls=0;
    const handle=createHandler(env,async (url,options)=>{
      calls++;
      assert.equal(url,'https://api.telegram.org/botfixture/sendMessage');
      const body=JSON.parse(options.body);
      assert.equal(body.chat_id,'-123');
      assert.match(body.text,intent==='audit'?/Запит на аудит/:/Заявка на консультацію/);
      assert.match(body.text,/@olena_example/);
      return delivered();
    });
    for(let i=0;i<2;i++){
      const response=await handle(request({...lead,intent,chat_id:'-456'}));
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
