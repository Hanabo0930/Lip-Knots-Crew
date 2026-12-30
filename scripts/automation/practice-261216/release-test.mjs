// 架空の応答のみ。Google、GitHub、名簿、シフトへの通信なし。
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createGroup,gate} from './release.mjs';
import fs from 'node:fs';
const {groups,project:p,number,region}=JSON.parse(fs.readFileSync(new URL('./practice-batch.json',import.meta.url),'utf8'));
const repo='Hanabo0930/Lip-Knots-Crew',sha='a'.repeat(40);
const parent='projects/'+p+'/locations/'+region,base=parent+'/functions/';
const bucket='gcf-v2-uploads-'+number+'-'+region+'.cloudfunctions.appspot.com';
const t=10000000;
const manager='operator@example.invalid';
const existing=[{name:base+'bootstrapSession',state:'ACTIVE',serviceConfig:{revision:'bootstrapsession-00002-hef',
  environmentVariables:{ADMIN_EMAILS:manager,DEFAULT_COMPANY_ID:p,EXPECTED_FIREBASE_PROJECT_ID:p,APP_ENVIRONMENT:'staging'}}}];
const expectedRecipients=['syncShiftSheetsReadOnly','updateJobPublication','listJobApplications','confirmJobApplicant','processSafeSheetWrite'];
let scopeRejections=0;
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
 const source={sha:'c'.repeat(40),tree:{sha:'e'.repeat(40)},parents:[{sha:'1a863997cdb8a9f924a4f2d3fb31499387433e2f'}]};
 const commit={sha,parents:[{sha:'1a863997cdb8a9f924a4f2d3fb31499387433e2f'},{sha:source.sha}],tree:source.tree};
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
 const setup={project:p,number,release:sha,workflow:e.GITHUB_RUN_ID,owner:'fictional-operator',
   email:'operator@example.invalid',journal:'crewPracticePrivate/example',configHash:'1'.repeat(64),rosterHash:'2'.repeat(64)};
 function firstInput(data){
   const text=JSON.stringify(data);
   e.FIRST_IMPORT_INPUT=text;
   firstRelease.receipt.firstSetupHash=createHash('sha256').update(text).digest('hex');
 }
 if(n===1){
   const nowhere={proof:()=>firstRelease,time:()=>t,api:async()=>{throw Error('UNEXPECTED_EXTERNAL_LOOKUP')}};
   const blocked=async()=>{await assert.rejects(createGroup(e,nowhere,Buffer.from('test')),x=>x.code==='ERR_ASSERTION')};
   await blocked();
   for(const delta of [{project:'other'},{number:'0'},{release:'c'.repeat(40)},{workflow:'100'},
      {owner:''},{owner:['other']},{email:'a@example.invalid,b@example.invalid'},{journal:'staffProfiles/user'},
      {journal:'crewPracticePrivate/../other'},{configHash:'bad'},{rosterHash:setup.configHash},{unexpected:'1'}]){
     firstInput({...setup,...delta});await blocked();
   }
   firstInput(setup);
   firstRelease.receipt.firstSetupHash='0'.repeat(64);await blocked();
   firstInput(setup);
 }else{
   e.FIRST_IMPORT_INPUT=JSON.stringify(setup);
   await assert.rejects(createGroup(e,{proof:()=>firstRelease,time:()=>t},Buffer.from('test')),x=>x.code==='ERR_ASSERTION');
   delete e.FIRST_IMPORT_INPUT;
 }
 const planned=groups[n-1];
 async function simulate(fault){
   const writes=[],done=[],rows=structuredClone(existing);
   if(fault==='exists')rows.push({name:base+planned[0]});
   const root=rows[0].serviceConfig.environmentVariables;
   if(fault==='operator')root.ADMIN_EMAILS='different@example.invalid';
   if(fault==='multiple')root.ADMIN_EMAILS+=',other@example.invalid';
   if(fault==='company')root.DEFAULT_COMPANY_ID='another';
   if(fault==='foreignOffice')rows.find(f=>f.name===base+'syncStaffDirectoryReadOnly')
      .serviceConfig.environmentVariables.EXECUTIVE_APPROVER_EMAILS='different@example.invalid';
   if(fault==='previous')rows.find(f=>f.name===base+'syncShiftSheetsReadOnly')
      .serviceConfig.environmentVariables.EXECUTIVE_APPROVER_EMAILS='different@example.invalid';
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
         const env=body.serviceConfig.environmentVariables;
         const keys=['LKC_GAS_SYNC_OWNER_UID','EXECUTIVE_APPROVER_EMAILS','LKC_NG_JOURNAL_DOCUMENT',
           'LKC_PRACTICE_RELEASE','LKC_PRACTICE_RUN_ID','LKC_PRACTICE_FIRST_IMPORT'];
         if(name==='syncStaffDirectoryReadOnly'){
           assert.equal(n,1);
           assert.equal(env.LKC_GAS_SYNC_OWNER_UID,setup.owner);
           assert.equal(env.EXECUTIVE_APPROVER_EMAILS,setup.email);
           assert.equal(env.LKC_NG_JOURNAL_DOCUMENT,setup.journal);
           assert.equal(env.LKC_PRACTICE_RELEASE,sha);
           assert.equal(env.LKC_PRACTICE_RUN_ID,e.GITHUB_RUN_ID);
           assert.deepEqual(JSON.parse(env.LKC_PRACTICE_FIRST_IMPORT),{
             action:name,project:p,number,company:p,owner:setup.owner,count:5,runId:'practice-first-five-v1',
             journalHash:createHash('sha256').update(JSON.stringify(setup.journal)).digest('hex'),
             rosterHash:setup.rosterHash,configHash:setup.configHash,release:sha,workflow:e.GITHUB_RUN_ID,
             approvedAt:t,expiresAt:proof.reviewEnd+55*60000});
         }else if(expectedRecipients.includes(name)){
           assert.equal(env.EXECUTIVE_APPROVER_EMAILS,manager);
           assert(keys.every(k=>k==='EXECUTIVE_APPROVER_EMAILS'||!Object.hasOwn(env,k)));
         }else assert(keys.every(k=>!Object.hasOwn(env,k)));
         writes.push(name);
         if(fault==='lost')throw Error('UNKNOWN');
         op={name:parent+'/operations/test'};
         rows.push({...body,state:fault==='state'?'FAILED':'ACTIVE'});
         return op;
       }
       if(route===op.name)return {...op,done:true,error:fault==='failed'?{}:null,response:rows.at(-1)};
       assert.equal(route,rows.at(-1).name);
       done.push(route);
       const viewed=structuredClone(rows.at(-1));
       if(fault==='leak')viewed.serviceConfig.environmentVariables.LKC_GAS_SYNC_OWNER_UID='bad';
       if(fault==='changed'&&viewed.name===base+'syncStaffDirectoryReadOnly')
         viewed.serviceConfig.environmentVariables.LKC_PRACTICE_FIRST_IMPORT='{}';
       const viewedName=viewed.name.slice(base.length);
       const varMap=viewed.serviceConfig.environmentVariables;
       if(fault==='unexpected'&&!expectedRecipients.includes(viewedName)&&viewedName!=='syncStaffDirectoryReadOnly')
         varMap.EXECUTIVE_APPROVER_EMAILS=manager;
       if(fault==='recipient'&&expectedRecipients.includes(viewedName))delete varMap.EXECUTIVE_APPROVER_EMAILS;
       if(fault==='extra'&&expectedRecipients.includes(viewedName))varMap.LKC_GAS_SYNC_OWNER_UID='bad';
       return viewed;
     }};
   if(fault){
     await assert.rejects(createGroup(e,io,Buffer.from('test')));
     const upfront=['operator','multiple','company','foreignOffice','previous'].includes(fault);
     let count=fault==='changed'?2:['lost','failed','state','leak'].includes(fault)?1:0;
     if(fault==='unexpected')count=planned.findIndex(f=>!expectedRecipients.includes(f)&&f!=='syncStaffDirectoryReadOnly')+1;
     if(['recipient','extra'].includes(fault))count=planned.findIndex(f=>expectedRecipients.includes(f))+1;
     assert.equal(writes.length,count);
     assert.equal(uploads,upfront||['foreign','exists'].includes(fault)?0:1);
     if(upfront||['unexpected','recipient','extra'].includes(fault))scopeRejections++;
   }else{
     await createGroup(e,io,Buffer.from('test'));
     assert.deepEqual(writes,planned);
     assert.deepEqual(done,planned.map(x=>base+x));
     existing.push(...rows.slice(existing.length));
   }
 }
 for(const f of ['exists','foreign','expired','lost','failed','state'])await simulate(f);
 await simulate('leak');
 if(n===1)await simulate('changed');
 for(const f of ['operator','multiple','company','unexpected'])await simulate(f);
 if(n!==1)for(const f of ['foreignOffice','previous'])await simulate(f);
 if(n!==3)for(const f of ['recipient','extra'])await simulate(f);
 await simulate();
}
assert.equal(new Set(existing.map(x=>x.name)).size,24);
assert.equal(scopeRejections,20);
assert.deepEqual(existing.slice(1).filter(f=>Object.hasOwn(f.serviceConfig.environmentVariables,'EXECUTIVE_APPROVER_EMAILS'))
  .map(f=>f.name.slice(base.length)),['syncStaffDirectoryReadOnly',...expectedRecipients]);
console.log('PRACTICE_EXECUTIVE_SCOPE_OK rejected=20 restricted=6 other=17');
console.log('PRACTICE_SIMULATION_OK groups=3 functions=23 revision_checks=15 first_setup_rejections=20');
