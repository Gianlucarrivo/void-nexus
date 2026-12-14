import { build } from 'esbuild';
import { mkdir, readdir } from 'node:fs/promises';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
await mkdir('.test-build',{recursive:true});
const tests=(await readdir('tests')).filter(p=>p.endsWith('.test.ts'));
for(const name of tests)await build({entryPoints:[`tests/${name}`],outfile:`.test-build/${name.replace(/\.ts$/,'.mjs')}`,bundle:true,platform:'node',format:'esm',target:'node22',alias:{obsidian:path.resolve('tests/obsidian-mock.ts')},logLevel:'warning'});
const result=spawnSync(process.execPath,['--test',...tests.map(name=>`.test-build/${name.replace(/\.ts$/,'.mjs')}`)],{stdio:'inherit'});
process.exit(result.status??1);
