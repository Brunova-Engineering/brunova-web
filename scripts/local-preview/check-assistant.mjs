import {writeFileSync} from 'node:fs';
const base=process.env.PRESENCE_PREVIEW_URL||'http://localhost:3000';
const payload={section:'Rumbo',channel:'Instagram',context:{},messages:[{role:'user',content:'Prueba de validación'}]};
const cases=[
 {name:'Configuration returns readiness without credentials',method:'GET',expected:200},
 {name:'Cross-origin requests are rejected before OpenAI',method:'POST',origin:'https://example.invalid',body:payload,expected:403},
 {name:'Missing origin is rejected before OpenAI',method:'POST',body:payload,expected:403},
 {name:'Invalid role is rejected before OpenAI',method:'POST',origin:base,body:{...payload,messages:[{role:'system',content:'invalid'}]},expected:400},
 {name:'Oversized input is rejected before OpenAI',method:'POST',origin:base,body:{...payload,context:{text:'x'.repeat(61000)}},expected:413},
];
const results=[];
for(const test of cases){
 const r=await fetch(base+'/api/local-assistant',{method:test.method,headers:{'content-type':'application/json',...(test.origin?{origin:test.origin}:{})},...(test.body?{body:JSON.stringify(test.body)}:{})});
 const text=await r.text();const noSecret=!text.includes('sk-')&&!text.includes('Bearer ');
 results.push({name:test.name,status:r.status,expected:test.expected,passed:r.status===test.expected&&noSecret});
}
const report={checkedAt:new Date().toISOString(),target:base,results};
writeFileSync('docs/qa/local-assistant-checks.json',JSON.stringify(report,null,2));
console.log(JSON.stringify(report,null,2));
if(results.some(result=>!result.passed))process.exit(1);
