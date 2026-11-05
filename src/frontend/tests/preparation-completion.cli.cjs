const {readFileSync}=require('node:fs');
const {resolve}=require('node:path');
const {runInNewContext}=require('node:vm');
const assert=require('node:assert/strict');
const ts=require('typescript');
const signal=value=>Object.assign(()=>value,{set:next=>value=next});
const source=readFileSync(resolve(__dirname,'../src/app/preparation/preparation-page.ts'),'utf8');
const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,experimentalDecorators:true}}).outputText;
async function check({cached=null,campaign='campaign-1',fail=false,operation='confirm',expected}){
 const exports={};let destination=null,confirmed=false;
 runInNewContext(compiled,{exports,require:()=>({Component:()=>type=>type,signal}),location:{assign:path=>destination=path},crypto:{randomUUID:()=> 'command-1'}});
 const page=Object.create(exports.PreparationPage.prototype);
 Object.assign(page,{campaignId:cached,id:'weekend-1',device:'device-1',generation:0,shared:false,openTeam:'',
  team:signal({teamId:'team-1',revision:1,assignmentRevision:1,lifecycle:operation==='confirm'?'provisional':'final-ready'}),
  pendingFinal:signal(null),pendingPackage:signal(null),pending:signal(null),pendingPractice:signal(null),busy:signal(false),error:signal(''),status:signal(''),dirty:()=>false,
  clear(){this.generation++;},accept(){},
  async request(path,input){if(path.endsWith('deviceId=device-1')&&input){if(fail)throw new Error('Save failed');confirmed=true;return {};}
   if(path==='/api/lobbies/weekend-1')return {campaignId:campaign};return {};}
 });
 await page.finalise(operation);
 assert.equal(destination,expected);if(destination)assert.ok(confirmed,'Must save before navigating');
}
(async()=>{
 await check({expected:'/campaigns/campaign-1'});
 await check({cached:'cached-1',expected:'/campaigns/cached-1'});
 await check({campaign:null,expected:null});
 await check({fail:true,expected:null});
 await check({operation:'reopen',expected:null});
 console.log('Passed: missing cache, cached campaign, standalone, failed save, reopen');
})().catch(error=>{console.error(error);process.exitCode=1;});
