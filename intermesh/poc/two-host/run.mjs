// Two-OS P2P evidence run: Windows peer <-> Kali/WSL2 peer over real mTLS.
// Honest scope: two OS instances (separate kernels/network stacks) on ONE physical machine.
// This is NOT the two-physical-machines release gate; it is the best evidence available locally.
import {execFileSync,spawn} from 'node:child_process';
import {mkdtempSync,readdirSync,readFileSync,writeFileSync} from 'node:fs';
import {tmpdir,hostname} from 'node:os';
import {join,resolve} from 'node:path';
import {randomBytes} from 'node:crypto';
import {serve,request} from '../../core.mjs';

const mesh=resolve('intermesh'),here=resolve('intermesh/poc/two-host');
const openssl='C:/Program Files/Git/usr/bin/openssl.exe';
// Kali WSL has no persistent init for sshd here and its sshd degrades under session churn, so the
// distro is restarted fresh at harness start, then kept alive by a sleeper for the run. Mid-run ssh
// retries only re-start the service (a full restart would kill the reverse tunnel).
const ensureKali=()=>{execFileSync('wsl',['-d','kali-linux','-u','root','-e','sh','-c','service ssh start 2>/dev/null; sleep 1; echo up'],{encoding:'utf8',timeout:120000});};
try{execFileSync('wsl',['-t','kali-linux'],{encoding:'utf8',timeout:60000});}catch{}
ensureKali();
const keepAlive=spawn('wsl',['-d','kali-linux','-e','sleep','1800'],{detached:true,stdio:'ignore',windowsHide:true});keepAlive.unref();
const ssh=cmd=>{for(let n=0;;n++){try{return execFileSync('ssh',['-o','ConnectTimeout=10','-o','ServerAliveInterval=5','-o','ServerAliveCountMax=3','kali',cmd],{encoding:'utf8',timeout:90000});}catch(error){if(n>=2)throw error;console.log('SSH RETRY '+(n+1)+': '+error.message.split('\n')[0]);ensureKali();}}};
const work=mkdtempSync(join(tmpdir(),'p2p-'));
const results={};
const record=async(name,fn)=>{try{results[name]={ok:true,value:await fn()};console.log('PASS '+name);}catch(error){results[name]={ok:false,error:String(error.message||error).split(token).join('<redacted-ephemeral-test-token>')};console.log('FAIL '+name+': '+results[name].error.split('\n')[0]);}};

// 1. topology
const kaliIp=ssh('hostname -I').trim().split(/\s+/)[0];
const winIp=ssh("ip route show default | awk '{print $3}'").trim();
const kaliEnv={hostname:ssh('hostname').trim(),node:ssh('node --version').trim(),uname:ssh('uname -sr').trim(),ip:kaliIp};
console.log('KALI',JSON.stringify(kaliEnv),'WIN_IP',winIp);
if(!/^\d+\.\d+\.\d+\.\d+$/.test(kaliIp)||!/^\d+\.\d+\.\d+\.\d+$/.test(winIp))throw Error('Could not resolve peer IPs');

// 2. CA + shared peer certificate valid for both IPs
execFileSync(openssl,['req','-x509','-newkey','rsa:2048','-nodes','-keyout','ca-key.pem','-out','ca-cert.pem','-days','1','-subj','/CN=InterMesh P2P Test CA'],{cwd:work,stdio:'ignore'});
writeFileSync(join(work,'san.cnf'),`subjectAltName=IP:${kaliIp},IP:${winIp},IP:127.0.0.1,DNS:localhost\n`);
execFileSync(openssl,['req','-newkey','rsa:2048','-nodes','-keyout','peer-key.pem','-out','peer.csr','-subj','/CN=intermesh-peer'],{cwd:work,stdio:'ignore'});
execFileSync(openssl,['x509','-req','-in','peer.csr','-CA','ca-cert.pem','-CAkey','ca-key.pem','-CAcreateserial','-out','peer-cert.pem','-days','1','-extfile','san.cnf'],{cwd:work,stdio:'ignore'});
console.log('CERTS OK');
const tlsFiles={caFile:'ca-cert.pem',certFile:'peer-cert.pem',keyFile:'peer-key.pem'};
const tlsBuffers={ca:readFileSync(join(work,'ca-cert.pem')),cert:readFileSync(join(work,'peer-cert.pem')),key:readFileSync(join(work,'peer-key.pem'))};
const token=randomBytes(32).toString('hex');

// 3. ship sources to an ephemeral Kali directory (single scp; WSL sshd flakes on rapid consecutive connections)
const retry=async(label,fn,tries=3)=>{let last;for(let n=0;n<tries;n++){try{return await fn();}catch(error){last=error;console.log('RETRY '+label+' ('+(n+1)+'): '+String(error.message||error).split('\n')[0]);await new Promise(r=>setTimeout(r,2000));}}throw last;};
await retry('cleanup',async()=>ssh("pkill -f 'peer[.]mjs' 2>/dev/null; rm -rf /tmp/intermesh-p2p-* 2>/dev/null; echo CLEAN"));
const remote=(await retry('mktemp',async()=>ssh('mktemp -d /tmp/intermesh-p2p-XXXXXX'))).trim();
console.log('REMOTE '+remote);
const PORT_K=7444,PORT_W=7443,TUNNEL_PORT=17000+Math.floor(Math.random()*3000);
// Windows Firewall blocks direct inbound from the WSL NAT subnet and machine/global config must not
// change here, so the Kali->Windows leg rides an ephemeral `ssh -R` reverse tunnel (outbound-only,
// loopback-bound on Kali, fresh remote port per run to avoid stale binds from killed runs).
// Windows->Kali is direct mTLS over the WSL network. Labeled in evidence.
writeFileSync(join(work,'server.json'),JSON.stringify({name:'kali',host:'0.0.0.0',port:PORT_K,database:remote+'/kali.db',tokenEnv:'INTERMESH_P2P',tls:tlsFiles,peers:{windows:{url:`https://127.0.0.1:${TUNNEL_PORT}`,tokenEnv:'INTERMESH_P2P',tls:tlsFiles}}},null,1));
const sources=[...readdirSync(mesh).filter(f=>f.endsWith('.mjs')||f==='package.json').map(f=>join(mesh,f)),join(here,'peer.mjs'),join(here,'client.mjs'),join(work,'ca-cert.pem'),join(work,'peer-cert.pem'),join(work,'peer-key.pem'),join(work,'server.json')];
await retry('scp',async()=>execFileSync('scp',['-q','-o','ConnectTimeout=10','-o','ServerAliveInterval=5','-o','ServerAliveCountMax=3',...sources,'kali:'+remote],{timeout:120000}));
console.log('SCP OK');

// Peer start is detached (subshell + redirects) so ssh returns immediately; liveness is then
// confirmed from peer.log/pgrep, guaranteeing a single peer and a real pid (a timed-out ssh start
// once double-started the peer and poisoned the partition check).
const startKali=async()=>{
  // pkill must run in its own ssh session: combined with the spawn command, the pattern
  // 'peer.mjs' appears literally in the remote shell's cmdline and pkill would kill itself.
  // The kill is a crash simulation: the owner lock survives by design (conservative recovery),
  // so the documented manual recovery step (verify old process is stopped, remove stale lock)
  // is applied here before restart.
  ssh(`pkill -f 'peer[.]mjs' 2>/dev/null; echo PKILL_DONE`);
  ssh(`cd ${remote} && rm -f peer.log kali.db.owner && (INTERMESH_P2P=${token} nohup node peer.mjs server.json >peer.log 2>&1 </dev/null &); echo SPAWNED`);
  for(let n=0;n<40;n++){
    await new Promise(r=>setTimeout(r,500));
    const st=ssh(`cd ${remote} && head -3 peer.log 2>/dev/null; pgrep -f 'peer[.]mjs' 2>/dev/null | head -1`);
    const pid=(st.trim().match(/(\d+)$/)||[])[1];
    if(st.includes('READY')&&pid)return pid;
    if(/Error|EADDRINUSE/i.test(st))throw Error('kali peer failed: '+st.split('\n').slice(0,2).join(' | '));
  }
  throw Error('kali peer not READY within 20s');
};
const waitReady=async(url,tries=60)=>{for(let n=0;n<tries;n++){try{return await request({url,tokenEnv:'INTERMESH_P2P',tls:tlsBuffers},'/health');}catch{await new Promise(r=>setTimeout(r,500));}}throw Error('peer not ready: '+url);};

const startTunnel=()=>{const t=spawn('ssh',['-N','-o','ExitOnForwardFailure=yes','-o','ServerAliveInterval=5','-o','ServerAliveCountMax=3','-R',`${TUNNEL_PORT}:127.0.0.1:${PORT_W}`,'kali'],{stdio:'ignore',windowsHide:true});t.on('error',error=>console.log('TUNNEL ERROR '+error.message));t.on('exit',code=>console.log('TUNNEL EXIT '+code));return t;};
let tunnel=startTunnel();
const tunnelBound=async()=>{for(let n=0;n<20;n++){try{const out=ssh(`ss -tln 2>/dev/null | grep ${TUNNEL_PORT} || true`);if(out.includes(String(TUNNEL_PORT)))return true;}catch{}await new Promise(r=>setTimeout(r,500));}return false;};

process.env.INTERMESH_P2P=token;
const win=await serve({name:'windows',host:'127.0.0.1',port:PORT_W,database:':memory:',tokenEnv:'INTERMESH_P2P',tls:tlsBuffers,peers:{kali:{url:`https://${kaliIp}:${PORT_K}`,tokenEnv:'INTERMESH_P2P',tls:tlsBuffers}}});
await new Promise(r=>setTimeout(r,2500));
if(!await tunnelBound()){console.log('TUNNEL not bound, respawning once');try{tunnel.kill();}catch{}await new Promise(r=>setTimeout(r,1000));tunnel=startTunnel();await new Promise(r=>setTimeout(r,3000));console.log('TUNNEL bound after respawn: '+await tunnelBound());}
let kaliPid=await retry('startKali',startKali);
console.log('KALI PID',kaliPid,'TUNNEL PORT',TUNNEL_PORT);
const winLocalUrl=`https://127.0.0.1:${PORT_W}`,winTunnelUrl=`https://127.0.0.1:${TUNNEL_PORT}`,kaliUrl=`https://${kaliIp}:${PORT_K}`;
const kaliPeer={url:kaliUrl,tokenEnv:'INTERMESH_P2P',tls:tlsBuffers};
const winPeer={url:winLocalUrl,tokenEnv:'INTERMESH_P2P',tls:tlsBuffers};
const kaliClient=(path,body)=>retry('kaliClient '+path,async()=>ssh(`cd ${remote} && INTERMESH_P2P=${token} node client.mjs '${winTunnelUrl}' '${path}' ${body?`'${body.replace(/'/g,"'\\''")}'`:''}`),1);
let tunnelOk=false;
const needsTunnel=async name=>{if(tunnelOk)return true;results[name]={ok:false,error:'skipped: Kali->Windows tunnel not established'};console.log('SKIP '+name);return false;};

try{
  await record('kali peer ready over mTLS',async()=>{const health=await waitReady(kaliUrl);if(health.status!=='ok')throw Error('unhealthy');return health;});
  await record('windows peer ready over mTLS (probed from Kali via ssh -R tunnel)',async()=>{const out=await kaliClient('/health');const health=JSON.parse(out);if(health.status!=='ok')throw Error('unhealthy');tunnelOk=true;return health;});
  await record('agent card advertises real https transport on Kali',async()=>{const card=await request(kaliPeer,'/.well-known/agent-card.json');if(!card.url.startsWith(`https://${kaliIp}:${PORT_K}/`))throw Error('bad url '+card.url);return card.url;});
  await record('task executes on Kali (echo adapter, submitted from Windows)',async()=>{
    const task=await request(kaliPeer,'/tasks',{context:'p2p',prompt:'execute-on-kali'});
    for(let n=0;n<120;n++){const done=await request(kaliPeer,'/tasks/'+task.id);if(done.state==='completed')return done.result;if(done.state==='failed'||done.state==='interrupted')throw Error(done.state+': '+done.result);await new Promise(r=>setTimeout(r,250));}
    throw Error('timeout');});
  if(await needsTunnel('task executes on Windows (submitted from Kali over mTLS)'))await record('task executes on Windows (submitted from Kali over mTLS)',async()=>{
    const created=JSON.parse(await kaliClient('/tasks',JSON.stringify({context:'p2p',prompt:'execute-on-windows'})));
    for(let n=0;n<120;n++){const done=await request(winPeer,'/tasks/'+created.id);if(done.state==='completed')return done.result;if(done.state==='failed'||done.state==='interrupted')throw Error(done.state+': '+done.result);await new Promise(r=>setTimeout(r,250));}
    throw Error('timeout');});
  await record('outbox delivers message Windows->Kali exactly once',async()=>{
    const context='p2p-msg';
    await request(winPeer,'/messages/send',{peer:'kali',context,text:'hello-from-windows'});
    for(let n=0;n<60;n++){const box=win.store.db.prepare("SELECT state FROM outbox WHERE peer='kali' ORDER BY rowid DESC LIMIT 1").get();if(box?.state==='delivered')break;await new Promise(r=>setTimeout(r,250));}
    const messages=await request(kaliPeer,'/messages?context='+context);
    const matches=messages.filter(m=>m.text==='hello-from-windows');
    if(matches.length!==1)throw Error('expected exactly 1, got '+matches.length);
    return {outbox:'delivered',delivered:1};});
  if(await needsTunnel('outbox delivers message Kali->Windows exactly once'))await record('outbox delivers message Kali->Windows exactly once',async()=>{
    const context='p2p-msg';
    await kaliClient('/messages/send',JSON.stringify({peer:'windows',context,text:'hello-from-kali'}));
    for(let n=0;n<60;n++){const messages=win.store.messages(context);if(messages.some(m=>m.text==='hello-from-kali'))break;await new Promise(r=>setTimeout(r,250));}
    const matches=win.store.messages(context).filter(m=>m.text==='hello-from-kali');
    if(matches.length!==1)throw Error('expected exactly 1, got '+matches.length);
    return {delivered:1};});
  await record('partition: queued message survives Kali downtime and delivers exactly once after reconnect',async()=>{
    const context='p2p-partition';
    ssh(`pkill -f 'peer[.]mjs' 2>/dev/null; echo KILL_SENT`);
    for(let n=0;n<20;n++){await new Promise(r=>setTimeout(r,300));const st=ssh(`pgrep -f 'peer[.]mjs' 2>/dev/null | head -1 || true`);if(!st.trim())break;if(n===19)throw Error('kali peer refused to die');}
    await request(winPeer,'/messages/send',{peer:'kali',context,text:'queued-during-partition'});
    await new Promise(r=>setTimeout(r,4000)); // deliver retries fail and back off; outbox row stays pending
    const during=win.store.db.prepare("SELECT state,attempts FROM outbox WHERE payload LIKE '%queued-during-partition%'").get();
    if(during?.state==='delivered')throw Error('message delivered while peer was down');
    kaliPid=await startKali();await waitReady(kaliUrl);
    for(let n=0;n<80;n++){const row=win.store.db.prepare("SELECT state FROM outbox WHERE payload LIKE '%queued-during-partition%'").get();if(row?.state==='delivered')break;await new Promise(r=>setTimeout(r,500));}
    const messages=await request(kaliPeer,'/messages?context='+context);
    const matches=messages.filter(m=>m.text==='queued-during-partition');
    if(matches.length!==1)throw Error(`expected exactly 1 after reconnect, got ${matches.length} (state during partition: ${JSON.stringify(during)})`);
    return {stateDuringPartition:during,deliveredAfterReconnect:1};});
}finally{
  try{ssh(`pkill -f 'peer[.]mjs' 2>/dev/null; rm -rf ${remote}; echo CLEANED`);}catch{}
  try{tunnel.kill();}catch{}
  try{keepAlive.kill();execFileSync('wsl',['-d','kali-linux','-e','pkill','-f','sleep 1800'],{encoding:'utf8'});}catch{}
  await win.close();
}

const evidence={
  at:new Date().toISOString(),
  scope:'two OS instances (Windows + Kali WSL2) on one physical machine; NOT two physical machines',
  windows:{hostname:hostname(),node:process.version,ip:winIp,port:PORT_W},
  kali:kaliEnv,
  transport:'mTLS (RSA 2048, ephemeral CA, mutual client certs, TLSv1.2+); Windows->Kali direct over WSL NAT network; Kali->Windows via ephemeral ssh -R reverse tunnel because Windows Firewall blocks direct inbound from the WSL subnet and machine/global config must not change; direct Windows inbound remains UNPROVEN',
  commands:{ssh:'ssh kali ...','kali peer':'INTERMESH_P2P=<redacted> node peer.mjs server.json',orchestrator:'node intermesh/poc/two-host/run.mjs'},
  results,
};
const passed=Object.values(results).every(r=>r.ok);
const file=join(here,`evidence-${new Date().toISOString().replace(/[:.]/g,'-')}.json`);
writeFileSync(file,JSON.stringify(evidence,null,2));
console.log((passed?'ALL PASS ':'PARTIAL ')+Object.entries(results).map(([k,v])=>k+'='+(v.ok?'ok':'FAIL')).join(', '));
console.log('EVIDENCE '+file);
if(!passed)process.exitCode=1;
