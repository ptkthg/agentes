#!/usr/bin/env node
import { readFile } from 'node:fs/promises';
import { createInterface } from 'node:readline';
import { serve,request } from './core.mjs';
import {discoverLocal} from './discovery.mjs';
import {crossReview,negotiate} from './workflow.mjs';
import {GitWorkspace} from './git.mjs';
const [command='help',file='config.json',...args]=process.argv.slice(2);
if(command==='help') { console.log('intermesh serve|discover|send|get|mcp config.json [peer adapter prompt | peer taskId]');process.exit(0); }
const config=JSON.parse(await readFile(file,'utf8'));
const peer=name=>{const p=config.peers?.[name];if(!p)throw Error('Peer not authorized');return p;};
async function invoke(name,a={}) {
  if(name==='discover_local')return discoverLocal(config);
  if(name==='negotiate')return negotiate(config,a);
  if(name==='cross_review')return crossReview(config,a);
  if(name==='message')return request(peer(a.gateway),'/messages/send',{peer:a.peer,context:a.context,text:a.text});
  if(name==='memory')return request(peer(a.peer),'/memory',a);
  if(name==='git'){
    if(!config.git)throw Error('Git not configured');const workspace=new GitWorkspace(config.git);
    if(a.operation==='create')return workspace.create(a.id);
    if(a.operation==='status')return workspace.status(a.id);
    if(a.operation==='diff')return workspace.diff(a.id);
    if(a.operation==='commit')return workspace.commit(a.id,a.message,a.files);
    if(a.operation==='merge')return workspace.merge(a.id,a.ref);
    throw Error('Unknown Git operation');
  }
  if(name==='workflow'){
    const target=peer(a.peer);
    if(a.operation==='create')return request(target,'/workflows',{id:a.id,goal:a.goal,maxCorrections:a.maxCorrections});
    if(a.operation==='status')return request(target,`/workflows?id=${encodeURIComponent(a.id)}`);
    if(a.operation==='record')return request(target,'/workflows/record',{id:a.id,stage:a.stage,evidence:a.evidence});
    throw Error('Unknown workflow operation');
  }
  if(name==='discover')return Object.fromEntries(await Promise.all(Object.entries(config.peers??{}).map(async([name,p])=>{try{return [name,await request(p,'/.well-known/agent-card.json')];}catch(e){return [name,{error:e.message}];}})));
  if(name==='delegate')return request(peer(a.peer),'/tasks',{adapter:a.adapter,prompt:a.prompt,key:a.key,context:a.context});
  if(name==='task')return request(peer(a.peer),`/tasks/${encodeURIComponent(a.id)}`);
  throw Error('Unknown tool');
}
if(command==='serve') {
  const service=await serve(config);console.error(`Intermesh listening on ${service.server.address().port}`);
  for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>service.close().then(()=>process.exit(0)));
} else if(command==='mcp') {
  const definitions=[
    ...['discover_local','negotiate','cross_review','message','memory','git','workflow'].map(name=>({name,description:({discover_local:'Identify installed CLI candidates and configured adapters without enabling or authenticating them.',negotiate:'Assign explicit tasks [{prompt,capability}] to authorized capable peers; optional context.',cross_review:'Review diff independently with reviewers [{peer,adapter}]; optional context.',message:'Queue message to remote peer: peer is local gateway; destination is configured at that gateway. Use CLI HTTP for separate destination.',memory:'Write shared memory on peer using context,key,value,version (0 to create).',git:'Scoped Git operations create,status,diff,commit,merge with id; commit requires message and files, merge requires ref.',workflow:'Durable workflow state machine on peer: operation create {id,goal}, record {id,stage,evidence}, status {id}. Evidence for plan/implement/review/correct requires {artifact,taskId}; validate requires structured JSON verdict {verdict,reasons,evidence}.'})[name],inputSchema:{type:'object',properties:{},additionalProperties:true}})),
    {name:'discover',description:'Discover available agents on authorized peers. Use before delegating natural-language development requests.',inputSchema:{type:'object',properties:{},additionalProperties:false}},
    {name:'delegate',description:'Delegate a natural-language task to a discovered peer and adapter. Returns persistent task ID; poll with task. Share only explicitly scoped context.',inputSchema:{type:'object',properties:{peer:{type:'string'},adapter:{type:'string'},prompt:{type:'string'},context:{type:'string'},key:{type:'string'}},required:['peer','adapter','prompt'],additionalProperties:false}},
    {name:'task',description:'Recover or poll a persistent task and its result.',inputSchema:{type:'object',properties:{peer:{type:'string'},id:{type:'string'}},required:['peer','id'],additionalProperties:false}}
  ];
  let initialized=false;
  for await(const line of createInterface({input:process.stdin,crlfDelay:Infinity})) {
    let message;
    try {
      if(line.length>65536)throw Error('Message too large');
      message=JSON.parse(line);if(message.id===undefined)continue;
      let result;
      if(message.method==='initialize'){initialized=true;result={protocolVersion:'2025-06-18',capabilities:{tools:{}},serverInfo:{name:'intermesh',version:'0.1.0'}};}
      else if(message.method==='ping')result={};
      else if(!initialized)throw Error('Initialize first');
      else if(message.method==='tools/list')result={tools:definitions};
      else if(message.method==='tools/call') {
        try{result={content:[{type:'text',text:JSON.stringify(await invoke(message.params.name,message.params.arguments))}]};}
        catch(e){result={isError:true,content:[{type:'text',text:e.message}]};}
      }else throw Error('Unsupported method');
      console.log(JSON.stringify({jsonrpc:'2.0',id:message.id,result}));
    }catch(e){console.log(JSON.stringify({jsonrpc:'2.0',id:message?.id??null,error:{code:-32600,message:e.message}}));}
  }
}else if(command==='discover')console.log(JSON.stringify(await invoke('discover'),null,2));
else if(command==='call')console.log(JSON.stringify(await invoke(args[0],JSON.parse(args.slice(1).join(' ')||'{}')),null,2));
else if(command==='doctor')console.log(JSON.stringify(await discoverLocal(config),null,2));
else if(command==='send')console.log(JSON.stringify(await invoke('delegate',{peer:args[0],adapter:args[1],prompt:args.slice(2).join(' ')})));
else if(command==='get')console.log(JSON.stringify(await invoke('task',{peer:args[0],id:args[1]})));
else throw Error('Unknown command');
