// 架空の応答のみ。Google、GitHub、名簿、シフトへの通信なし。
import assert from 'node:assert/strict';
import {createGroup,gate} from './release.mjs';
import fs from 'node:fs';
const {groups,project:p,number,region}=JSON.parse(fs.readFileSync(new URL('./practice-batch.json',import.meta.url),'utf8'));
const repo='Hanabo0930/Lip-Knots-Crew',sha='a'.repeat(40);
const parent='projects/'+p+'/locations/'+region,base=parent+'/functions/';
const bucket='gcf-v2-uploads-'+number+'-'+region+'.cloudfunctions.appspot.com';
const t=10000000;
const existing=[{name:base+'bootstrapSession',state:'ACTIVE',serviceConfig:{revision:'bootstrapsession-00002-hef'}}];
const approved={state:'approved',user:{login:'Hanabo0930'},environments:[{id:30980224001,name:'lkc-practice-261216'}]};
for(const n of [1,2,3]){
 const e={GITHUB_RUN_ID:'101',GITHUB_ACTIONS:'true',GITHUB_REPOSITORY:repo,GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'workflow_dispatch',
   GITHUB_WORKFLOW_REF:repo+'/.github/workflows/practice-261216-deploy.yml@refs/heads/main',GITHUB_RUN_ATTEMPT:'1',
   LKC_PROJECT_ID:p,LKC_PROJECT_NUMBER:'2970298734',LKC_REGION:'asia-northeast1',LKC_SOURCE_REF:'main',
   LKC_CONFIRMATION:'CREW_PRACTICE_261216_BATCH_'+n,LKC_PRACTICE_DEPLOY_ENABLED:'true',
   DEPLOY_IDENTITY:'crew-practice-deploy@'+p+'.iam.gserviceaccount.com',
   PROVIDER:'projects/2970298734/locations/global/workloadIdentityPools/crew-practice-261216/providers/github-crew',
   LKC_BATCH:String(n),LKC_OPERATION:'batch-'+n,GITHUB_SHA:sha,REVIEWED_SHA:sha,
   FINISH_REVISION:'bootstrapsession-00002-hef'};
 const receipt={id:101,sha,order:n,project:p,number,completed:groups.slice(0,n-1).map((_,i)=>i+1),
   practiceOnly:{staff:true,read:true,write:true,folder:true},exclusive:true,prerequisitesChecked:true,sharedUsageChecked:true,
   pendingAt:t-1000,costAt:t-500,expires:t-1000+55*60000,mailVersion:1,
   microJPY:{spent:0,unreported:1000000,remaining:27000000,recovery:1000000,perMinute:1000000,buildSeconds:120,freeSeconds:60}};
 const proof={approval:[approved],receipt,reviewEnd:t-2000,head:sha,
   run:{id:101,workflow_id:458647138,run_attempt:1,status:'in_progress',event:'workflow_dispatch',repository:{full_name:repo},head_branch:'main',head_sha:sha},
   ci:{workflow_id:313686659,head_sha:sha,head_branch:'main',conclusion:'success',event:'push'}};
 const check=(patch={},over={})=>gate(e,{...proof,receipt:{...receipt,...patch},...over},t);
 check();
 for(const change of [{id:102},{sha:'b'.repeat(40)},{number:'0'},{order:0},{completed:[9]},
    {pendingAt:t+1},{expires:receipt.expires+1},{expires:t},{practiceOnly:{staff:true}},
    {sharedUsageChecked:false},{microJPY:{...receipt.microJPY,spent:1}}])assert.throws(()=>check(change));
 for(const change of [{approval:[]},{approval:[{...approved,state:'rejected'}]},{head:'b'.repeat(40)},
     {run:{...proof.run,run_attempt:2}},{ci:{...proof.ci,conclusion:'failure'}}])assert.throws(()=>check({},change));
 // 先に処理した組の見込み額を繰り越し、合計の境界と許可の再利用を検査。
 const source={sha:'c'.repeat(40),tree:{sha:'e'.repeat(40)},parents:[{sha:'aa9ea235ecfa4881ca30b6b60639057db09cf86d'}]};
 const commit={sha,parents:[{sha:'0aa3e24f421eb0893793eadf39b76b448e2545f6'},{sha:source.sha}],tree:source.tree};
 const run={...proof.run,run_number:11+n};
 const remaining=groups.slice(n-1).flat().length;
 const costs={spent:(23-remaining)*1188000,unreported:2992000,recovery:5500000,
   remaining:8648000,perMinute:1188000,buildSeconds:60*remaining,freeSeconds:0};
 const initial={initialRelease:true,cumulativeFromSetup:true,fullBuildPrice:true,sharedUsageChecked:false,sourceHead:source.sha,sourceTree:source.tree.sha};
 const once=(fields={},extra={},context={})=>check({...initial,microJPY:{...costs,...fields},...extra},{commit,source,run,...context});
 for(const delta of [{sourceHead:null},{sourceTree:'f'.repeat(40)}])assert.throws(()=>once({},delta));
 for(const delta of [{source:{...source,parents:[{sha}]}},{source:{...source,tree:{sha}}},{commit:{...commit,tree:{sha}}}])
   assert.throws(()=>once({},{},delta));
 once();
 once({remaining:14184000});
 for(const delta of [{remaining:14184001},{freeSeconds:1},{buildSeconds:60*remaining-1},
    {perMinute:1187999},{spent:null}])assert.throws(()=>once(delta));
 for(const delta of [{cumulativeFromSetup:false},{fullBuildPrice:false},{expires:receipt.expires+1},
    {initialRelease:false,sharedUsageChecked:true}])assert.throws(()=>once({},delta));
 for(const context of [{run:{...run,run_number:15}},{run:{...run,run_attempt:2}},
    {commit:{...commit,parents:[{sha},{sha}]}},{commit:{...commit,sha:'d'.repeat(40)}}])
    assert.throws(()=>once({},{},context));
 if(n>1)assert.throws(()=>once({spent:costs.spent-1}));
 for(const field of ['unreported','recovery','remaining'])assert.throws(()=>once({[field]:costs[field]-1}));
 const firstRelease={...proof,commit,source,run,receipt:{...receipt,...initial,microJPY:costs}};
 const planned=groups[n-1];
 async function simulate(fault){
   const writes=[],done=[],rows=structuredClone(existing);
   if(fault==='exists')rows.push({name:base+planned[0]});
   let clock=t,op,uploads=0;
   const io={time:()=>clock,proof:()=>firstRelease,note:()=>{},wait:async()=>{},
     async put(){uploads++;if(fault==='expired')clock=receipt.expires},
     async api(route,body){
       if(route===parent+'/functions?pageSize=100')return {functions:rows};
       if(route===parent+'/functions:generateUploadUrl')return {
         uploadUrl:'https://storage.googleapis.com/'+bucket+'/fake.zip?example=1',
         storageSource:{bucket:fault==='foreign'?'another':bucket,object:'fake.zip'}};
       if(body){
         const name=planned[writes.length];
         assert.equal(route,parent+'/functions?functionId='+name);
         assert.equal(body.name,base+name);
         assert.equal(body.buildConfig.entryPoint,name);
         assert.equal(body.serviceConfig.environmentVariables.LKC_LOGIN_UNTIL,name==='requestStaffLoginLink'?String(Math.min(receipt.expires,proof.reviewEnd+55*60000)):undefined);
         assert.equal(body.serviceConfig.minInstanceCount,0);
         for(const k of ['NOTIFICATION_DELIVERY','SHEET_WRITE','SUBMISSION_TRANSFER'])
           assert.equal(body.serviceConfig.environmentVariables['LKC_'+k+'_MODE'],'paused');
         assert.equal(Boolean(body.eventTrigger),['processSafeSheetWrite','finalizeStagedUpload'].includes(name));
         writes.push(name);
         if(fault==='lost')throw Error('UNKNOWN');
         op={name:parent+'/operations/test'};
         rows.push({...body,state:fault==='state'?'FAILED':'ACTIVE'});
         return op;
       }
       if(route===op.name)return {...op,done:true,error:fault==='failed'?{}:null,response:rows.at(-1)};
       assert.equal(route,rows.at(-1).name);
       done.push(route);
       return rows.at(-1);
     }};
   if(fault){
     await assert.rejects(createGroup(e,io,Buffer.from('test')));
     assert.equal(writes.length,['lost','failed','state'].includes(fault)?1:0);
     assert.equal(uploads,['foreign','exists'].includes(fault)?0:1);
   }else{
     await createGroup(e,io,Buffer.from('test'));
     assert.deepEqual(writes,planned);
     assert.deepEqual(done,planned.map(x=>base+x));
     existing.push(...rows.slice(existing.length));
   }
 }
 for(const f of ['exists','foreign','expired','lost','failed','state'])await simulate(f);
 await simulate();
}
assert.equal(new Set(existing.map(x=>x.name)).size,24);
console.log('PRACTICE_SIMULATION_OK groups=3 functions=23 revision_checks=15');
