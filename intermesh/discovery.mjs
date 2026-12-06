import {access} from 'node:fs/promises';
import {delimiter,join,isAbsolute} from 'node:path';
export async function executable(command){
 if(typeof command!=='string')return null;
 const extensions=process.platform==='win32'?['','.exe','.cmd','.bat']:[''];
 for(const dir of isAbsolute(command)?['']:(process.env.PATH??'').split(delimiter))for(const ext of extensions){const path=dir?join(dir,command+ext):command+ext;try{await access(path);return path;}catch{}}
 return null;
}
export async function discoverLocal(config){
 const candidates=await Promise.all(['claude','codex','qwen','gemini','kimi','cursor','ollama'].map(async name=>({name,path:await executable(name),enabled:false,authentication:'not-probed'})));
 const configured=await Promise.all(Object.entries(config.adapters??{}).map(async([name,a])=>({name,kind:a.kind,enabled:true,available:a.kind==='cli'?Boolean(await executable(a.command)):a.kind==='module'?Boolean(await executable(a.path)):null,capabilities:a.capabilities??['text'],authentication:'not-probed'})));
 return {candidates,configured};
}
