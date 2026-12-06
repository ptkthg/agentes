import {request} from './core.mjs';
const [url,path,body]=process.argv.slice(2);
const peer={url,tokenEnv:'INTERMESH_P2P',tls:{caFile:'ca-cert.pem',certFile:'peer-cert.pem',keyFile:'peer-key.pem'}};
console.log(JSON.stringify(await request(peer,path,body?JSON.parse(body):undefined)));
