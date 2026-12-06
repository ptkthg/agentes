import {readdir,readFile,writeFile} from 'node:fs/promises';import {resolve,join} from 'node:path';import {DatabaseSync} from 'node:sqlite';import {createHash} from 'node:crypto';
const run=resolve(process.argv[2]),result=JSON.parse(await readFile(join(run,'result.json'),'utf8')),calls=[];
for(const step of result.steps){const prefix=join(run,'logs',step.id),meta=JSON.parse(await readFile(prefix+'.meta.json','utf8')),raw=await readFile(prefix+'.stdout.txt','utf8');let models=[],usage={},session;
 if(step.provider==='codex'){
  const events=raw.trim().split('\n').map(JSON.parse);session=events.find(e=>e.type==='thread.started')?.thread_id;usage=events.find(e=>e.type==='turn.completed')?.usage;
  const folder='C:/Users/ptkam/.codex/sessions/2026/12/06';const match=(await readdir(folder)).find(f=>f.includes(session));
  if(match){for(const line of (await readFile(join(folder,match),'utf8')).trim().split('\n')){const e=JSON.parse(line);if(e.type==='turn_context'&&e.payload?.model)models.push(e.payload.model);}await writeFile(prefix+'.model-evidence.json',JSON.stringify({session,models:[...new Set(models)],source:match,evidence:'turn_context.model'},null,2));}
 }else{const data=JSON.parse(raw),last=Array.isArray(data)?data.findLast(x=>x.type==='result'):data;session=last.session_id;usage=last.usage;models=Object.keys(last.modelUsage??last.stats?.models??{});}
 calls.push({...meta,stage:step.stage,models:[...new Set(models)],session,usage,wallMs:Date.parse(meta.ended)-Date.parse(meta.started),stdoutSha256:createHash('sha256').update(raw).digest('hex')});
}
const db=new DatabaseSync(join(run,'mesh.db'),{readOnly:true});await writeFile(join(run,'events.json'),JSON.stringify(db.prepare('SELECT * FROM events ORDER BY id').all(),null,2));await writeFile(join(run,'shared-memory.json'),JSON.stringify(db.prepare('SELECT * FROM memory').all(),null,2));db.close();
await writeFile(join(run,'metrics.json'),JSON.stringify({calls: calls.length,totalCliWallMs:calls.reduce((n,c)=>n+c.wallMs,0),callsDetail:calls},null,2));
console.log(JSON.stringify(calls.map(c=>({stage:c.stage,models:c.models,wallMs:c.wallMs,usage:c.usage})),null,2));
