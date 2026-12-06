import {mkdir,writeFile,readFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {serve,request} from '../core.mjs';
const root=resolve('intermesh/poc'),run=join(root,'runs',new Date().toISOString().replace(/[:.]/g,'-')),repo=join(run,'repo'),logs=join(run,'logs');
await mkdir(repo,{recursive:true});await mkdir(logs);console.log('RUN '+run);
const git=(...args)=>execFileSync('git',args,{cwd:repo,encoding:'utf8'}).trim();
git('init','-b','main');git('config','user.name','InterMesh PoC');git('config','user.email','poc@example.invalid');
const spec='Implement export function shipping(totalCents): integer cents shipping. Valid input: nonnegative safe integer; otherwise throw TypeError. Shipping is 0 when totalCents >= 10000, otherwise 500. Pure ES module shipping.mjs, no dependencies, side effects, imports, network or tools. Respond with requested artifact only.';
await writeFile(join(repo,'SPEC.md'),spec);git('add','SPEC.md');git('commit','-m','test: isolated shipping specification');
const commands={
 claude:{command:'C:/Users/ptkam/.local/bin/claude.exe',args:['-p','--output-format','json','--tools','','--strict-mcp-config','--setting-sources','user']},
 codex:{command:'C:/Users/ptkam/AppData/Local/Programs/OpenAI/Codex/bin/codex.exe',args:['exec','--sandbox','read-only','--ignore-user-config','--json','-']},
 qwen:{command:process.execPath,args:[join(root,'tools/node_modules/@qwen-code/qwen-code/cli-entry.js'),'--safe-mode','--approval-mode','plan','--output-format','json','--max-tool-calls','0','--max-wall-time','180s','-p','Respond to the task supplied on stdin. Do not use tools.']}
};
// Default rate limit (120 req/60s) is too low for a 500ms-polling orchestrator: stage tails and the
// next stage's submits share the same fixed window and intermittently exhaust it (observed as 429 at
// 05-validate). The PoC peer raises the limit via the documented config knob; core defaults unchanged.
process.env.POC_TOKEN=randomUUID()+randomUUID();let service;const context=randomUUID(),steps=[];let peer;
const start=async()=>{service=await serve({name:'poc',port:0,database:join(run,'mesh.db'),tokenEnv:'POC_TOKEN',rateLimit:{requests:5000,windowMs:60000},adapters:Object.fromEntries(Object.entries(commands).map(([provider,c])=>[provider,{kind:'module',path:join(root,'provider.mjs'),options:{...c,provider,cwd:repo,logs}}]))});peer={url:`http://127.0.0.1:${service.server.address().port}`,tokenEnv:'POC_TOKEN'};};
const extract=(provider,raw)=>{
 if(provider==='codex'){const events=raw.trim().split('\n').map(l=>{try{return JSON.parse(l);}catch{return {};}});const messages=events.filter(e=>e.type==='item.completed'&&e.item?.type==='agent_message');if(!messages.length)throw Error('No Codex agent_message');return messages.at(-1).item.text;}
 const data=JSON.parse(raw);if(data.is_error)throw Error(`${provider} reported provider error`);if(typeof data.result==='string')return data.result;if(typeof data.response==='string')return data.response;
 if(Array.isArray(data)){const result=data.findLast(e=>e.type==='result');if(result?.is_error)throw Error('Qwen provider error');if(typeof result?.result==='string')return result.result;}
 throw Error(`Unrecognized ${provider} real output; inspect logs`);
};
// One automatic retry per stage on provider/extract failure (fresh dedup key, disclosed in steps).
// Provider CLIs are nondeterministic: e.g. qwen once tripped its own zero-tool budget (exit 55)
// after complying in prior cycles. Retry is harness policy, not human intervention.
async function call(provider,stage,instruction,prepend=''){
 for(let attempt=1;;attempt++){
  try{return await callOnce(provider,attempt===1?stage:stage+'.retry'+attempt,instruction,prepend);}
  catch(error){if(attempt>=2)throw error;console.log('STAGE '+stage+' attempt '+attempt+' failed ('+String(error.message).split('\n')[0]+'); automatic retry');}
 }
}
async function callOnce(provider,stage,instruction,prepend){
 const memory=await request(peer,`/memory?context=${context}&key=history`);
 const prompt=`${prepend}${spec}\nShared InterMesh context (retrieved from SQLite):\n${memory?.value??'new session'}\nStage ${stage}: ${instruction}`;
 const task=await request(peer,'/tasks',{adapter:provider,prompt,context,key:context+':'+stage});console.log('START '+provider+' '+stage+' '+task.id);
 let done;while(true){done=await request(peer,'/tasks/'+task.id);if(['completed','failed','interrupted'].includes(done.state))break;await new Promise(r=>setTimeout(r,500));}
 steps.push({provider,stage,id:task.id,state:done.state});if(done.state!=='completed')throw Error(done.result);
 const answer=extract(provider,done.result);await writeFile(join(run,stage+'.txt'),answer);
 await request(peer,'/memory',{context,key:'history',version:memory?.version??0,value:((memory?.value??'')+'\n'+stage+': '+answer).slice(-26000)});
 console.log('DONE '+stage);return answer;
}
const codeFrom=text=>text.replace(/^```(?:javascript|js)?\s*\n/,'').replace(/\n```\s*$/,'').trim();
function tests(){try{return {exit:0,output:execFileSync(process.execPath,['--test','shipping.test.mjs'],{cwd:repo,encoding:'utf8',timeout:15000})};}catch(e){return {exit:e.status,output:String(e.stdout)+String(e.stderr)};}}
try{
 await start();
 await call('claude','01-plan','Plan implementation and boundary tests concisely. Do not implement.');
 const implementation=codeFrom(await call('codex','02-implement','Return ONLY complete shipping.mjs source, no markdown or commentary. Implement the plan.'));
 if(!implementation.includes('export')||implementation.includes('import ')||implementation.length>6000)throw Error('Generated artifact rejected');
 await writeFile(join(repo,'shipping.mjs'),implementation);git('add','shipping.mjs');git('commit','-m','feat: Codex generated shipping implementation');
 await writeFile(join(repo,'shipping.test.mjs'),`import {test} from 'node:test';import assert from 'node:assert/strict';import {shipping} from './shipping.mjs';test('boundary',()=>{assert.equal(shipping(9999),500);assert.equal(shipping(10000),0);assert.equal(shipping(10001),0)});test('invalid',()=>{for(const v of [-1,0.1,NaN,Infinity,'10000',Number.MAX_SAFE_INTEGER+1])assert.throws(()=>shipping(v),TypeError)});`);
 const before=tests();await writeFile(join(run,'baseline-tests.json'),JSON.stringify(before));if(before.exit!==0)throw Error('Codex baseline tests failed before controlled defect');
 const defect=implementation.replace(/>=\s*10000/g,'> 10000');if(defect===implementation)throw Error('Controlled mutation pattern missing; refusing alternative manual edit');
 await writeFile(join(repo,'shipping.mjs'),defect);git('add','.');git('commit','-m','test: inject controlled threshold mutation');
 const failed=tests();await writeFile(join(run,'mutant-tests.json'),JSON.stringify(failed));if(failed.exit===0)throw Error('Controlled defect not detected by deterministic tests');
 await service.close();await start();console.log('RESTART recovered shared context');
 const review=await call('qwen','03-review',`Independently review the implementation against SPEC. Identify concrete bugs with inputs and expected/actual results. You have NOT been told whether a defect exists. Source:\n${defect}`);
 if(!review.includes('10000')&&!review.includes('10,000'))throw Error('Review does not evidence threshold defect');
 const fixed=codeFrom(await call('codex','04-fix',`Correct according to independent review. Return ONLY complete shipping.mjs source, no markdown. Current source:\n${defect}`));
 if(!fixed.includes('export')||fixed.includes('import ')||fixed.length>6000)throw Error('Fixed artifact rejected');
 await writeFile(join(repo,'shipping.mjs'),fixed);const final=tests();await writeFile(join(run,'final-tests.json'),JSON.stringify(final));if(final.exit!==0)throw Error('Corrected tests fail');git('add','shipping.mjs');git('commit','-m','fix: Codex addresses independent Qwen review');
 // Strict verdict gate: the generic spec header ("Implement ... Respond with requested artifact
 // only") plus code-heavy stage history biased validators into re-emitting code instead of a
 // verdict, even when the stage instruction forbade it. The override is therefore PREPENDED before
 // the spec, and a non-compliant answer triggers an automated retry under a fresh stage key
 // (harness logic; no human intervention). A FAIL verdict or 3 compliant-less attempts block the run.
 const validatorHeader='You are the final VALIDATOR in an automated pipeline. OVERRIDE for this stage: never write, rewrite, repeat or return any code. Your only artifact is a verdict. First line MUST be exactly "VERDICT: PASS" or "VERDICT: FAIL". Then concise reasons. Any other output format invalidates the cycle.\n\n';
 let verdict=null;
 for(let attempt=1;attempt<=3&&!verdict;attempt++){
  const stageName=attempt===1?'05-validate':'05-validate.retry'+attempt;
  const verdictText=await call('claude',stageName,`Validate delivery against original plan, independent review and final code/test evidence. First line exactly "VERDICT: PASS" or "VERDICT: FAIL", then reasons. Code:\n${fixed}\nTests:\n${final.output}`,validatorHeader);
  const match=verdictText.match(/VERDICT:\s*(PASS|FAIL)/);
  if(!match){console.log('VALIDATE attempt '+attempt+' produced no strict verdict; retrying');continue;}
  if(match[1]!=='PASS')throw Error('Validation verdict: FAIL');
  verdict=match[0];
 }
 if(!verdict)throw Error('Validation never stated a strict verdict after 3 attempts');
 await writeFile(join(run,'result.json'),JSON.stringify({status:'cycle-executed-validated',validation:verdict,context,steps,commits:git('log','--format=%H %s'),metrics:await request(peer,'/metrics')},null,2));
}catch(e){console.error('BLOCKED '+e.message);await writeFile(join(run,'result.json'),JSON.stringify({status:'blocked',error:e.message,context,steps,commits:git('log','--format=%H %s')},null,2));process.exitCode=1;}
finally{if(service)await service.close();console.log('EVIDENCE '+run);}
