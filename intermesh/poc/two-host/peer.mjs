import {readFileSync} from 'node:fs';
import {serve} from './core.mjs';
const config=JSON.parse(readFileSync(process.argv[2],'utf8'));
const service=await serve(config);
console.log('READY '+service.server.address().port);
