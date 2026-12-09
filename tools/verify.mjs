import {dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {existsSync,mkdirSync,writeFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {runBounded} from './run-bounded.mjs';
const [nodeMajor,nodeMinor]=process.versions.node.split('.').map(Number);if(!((nodeMajor===24&&nodeMinor>=15)||nodeMajor>=26))throw new Error('Verification requires Node 24.15+ or Node 26+, matching frontend engines.');
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const dotnet=process.env.DOTNET_EXE??(process.platform==='win32'&&existsSync('C:/Program Files/dotnet/dotnet.exe')?'C:/Program Files/dotnet/dotnet.exe':'dotnet');
const env={...process.env,DOTNET_EXE:dotnet,PATH:dirname(process.execPath)+(process.platform==='win32'?';':':')+process.env.PATH};
const frontend=resolve(root,'src/frontend');const cli=resolve(frontend,'node_modules/@angular/cli/bin/ng.js');const playwright=resolve(frontend,'node_modules/@playwright/test/cli.js');
const firebase=resolve(root,'tools/auth-emulator/node_modules/firebase-tools/lib/bin/firebase.js');
const steps=[
 ['tooling',[ '--test','tools/tests/run-bounded.test.mjs','tools/tests/publish-evidence.test.mjs'],root],
 ['typecheck',[resolve(frontend,'node_modules/@angular/compiler-cli/bundles/src/bin/ngc.js'),'-p','tsconfig.app.json','--noEmit'],frontend],
 ['build',[cli,'build'],frontend],
 ['backend',[firebase,'emulators:exec','--only','auth,firestore','--project','demo-f1game','--config',resolve(root,process.env.F1_BACKEND_EMULATOR_CONFIG??'tools/auth-emulator/firebase.recovery.json'),'--non-interactive',`"${process.execPath}" tools/run-backend-tests.mjs`],root],
 ['development',[playwright,'test','--config','playwright.development.config.ts'],frontend],
 ['development-delay',[playwright,'test','--config','playwright.development-delay.config.ts'],frontend],
 ['development-guidance',[playwright,'test','--config','playwright.development-guidance.config.ts'],frontend],
 ['packages',[playwright,'test','--config','playwright.packages.config.ts'],frontend],
 ['packages-rich',[playwright,'test','--config','playwright.packages-rich.config.ts'],frontend],
 ['packages-rush',[playwright,'test','--config','playwright.packages-rush.config.ts'],frontend],
 ['content',[playwright,'test','--config','playwright.content.config.ts'],frontend],
 ['cards',[playwright,'test','--config','playwright.cards.config.ts'],frontend],
 ['gallery',[playwright,'test'],frontend],
 ['browser',[playwright,'test','--config','playwright.browser.config.ts'],frontend],
 ['boundary',[playwright,'test','--config','playwright.boundary.config.ts'],frontend],
 ['player-home-resume',[playwright,'test','--config','playwright.player-home-resume.config.ts'],frontend],
 ['shared',[playwright,'test','--config','playwright.shared.config.ts'],frontend],
 ['pit-wall',[playwright,'test','--config','playwright.pit-wall.config.ts'],frontend],
 ['assistance',[playwright,'test','--config','playwright.assistance.config.ts'],frontend],
 ['control',[playwright,'test','--config','playwright.control.config.ts'],frontend],
 ['deadlines',[playwright,'test','--config','playwright.deadlines.config.ts'],frontend],
 ['hosted',[playwright,'test','--config','playwright.hosted.config.ts'],frontend]
];
const selected=process.argv.slice(2);if(selected.some(name=>!steps.some(([id])=>id===name)))throw new Error('Unknown verification step. Choose '+steps.map(s=>s[0]).join(', '));
const out=resolve(root,'.tools/reports/verification');mkdirSync(out,{recursive:true});const runId=new Date().toISOString().replace(/[:.]/g,'-')+'-'+randomUUID();const runDir=resolve(out,'runs',runId);mkdirSync(runDir,{recursive:true});const manifest={runId,revision:spawnSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8',timeout:5000}).stdout?.trim(),startedAt:new Date().toISOString(),node:process.version,steps:[]};
const finish=()=>{manifest.finishedAt=new Date().toISOString();const json=JSON.stringify(manifest,null,2);writeFileSync(resolve(runDir,'result.json'),json,{flag:'wx'});writeFileSync(resolve(out,'result.json'),json);console.log('Verification record: '+resolve(runDir,'result.json'));};
for(const [name,args,cwd]of steps){if(selected.length&&!selected.includes(name))continue;console.log(`\nVerification: ${name}`);const result=await runBounded(process.execPath,args,{cwd,env,timeoutMs:900000,report:resolve(runDir,name+'-command.json')});manifest.steps.push({name,...result});const json=JSON.stringify(manifest,null,2);writeFileSync(resolve(runDir,'progress.json'),json);writeFileSync(resolve(out,'result.json'),json);writeFileSync(resolve(out,name+'-command.json'),JSON.stringify(result,null,2));if(result.exitCode!==0){finish();process.exit(result.exitCode);}}
finish();
