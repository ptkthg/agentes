import {spawn} from 'node:child_process';
import {writeFile} from 'node:fs/promises';
import {join} from 'node:path';
export async function execute(task,options,control){
 const started=new Date().toISOString(),prefix=join(options.logs,task.id);
 await writeFile(prefix+'.prompt.txt',task.prompt);
 return new Promise((resolve,reject)=>{
  const env={...process.env};delete env.CLAUDECODE;
  const child=spawn(options.command,options.args,{cwd:options.cwd,env,windowsHide:true,shell:false,stdio:['pipe','pipe','pipe']});
  control?.track?.(child);
  let stdout='',stderr='',finished=false;
  const timer=setTimeout(()=>{child.kill();finish(null,'timeout');},options.timeoutMs??240000);
  const finish=async(code,error)=>{if(finished)return;finished=true;clearTimeout(timer);
   await writeFile(prefix+'.stdout.txt',stdout);await writeFile(prefix+'.stderr.txt',stderr);
   await writeFile(prefix+'.meta.json',JSON.stringify({provider:options.provider,command:options.command,args:options.args,started,ended:new Date().toISOString(),exitCode:code,error,taskId:task.id,context:task.context},null,2));
   if(error||code!==0)return reject(Error(`${options.provider}: ${error??'exit '+code}; inspect ${prefix}`));
   resolve(stdout);
  };
  child.stdout.on('data',b=>stdout+=b);child.stderr.on('data',b=>stderr+=b);
  child.on('error',e=>finish(null,e.message));child.on('close',code=>finish(code));child.stdin.on('error',()=>{});child.stdin.end(task.prompt);
 });
}
