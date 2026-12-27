// 承認済みの新練習に限り、未作成の処理を1組ずつ作成する。
// 権限操作、公開設定、外部連絡、更新、削除、結果不明時の再送は行わない。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {targets} from './batch-check.mjs';
import {inspect} from './package-group.mjs';
import {checkSettings} from './settings.mjs';

const project='lip-knots-crew-practice-261216', number='2970298734', region='asia-northeast1';
const parent='projects/'+project+'/locations/'+region;
const account=number+'-compute@developer.gserviceaccount.com';
const bucket=project+'.firebasestorage.app';
const uploadBucket='gcf-v2-uploads-'+number+'-'+region+'.cloudfunctions.appspot.com';
const base=parent+'/functions/';
const meta=JSON.parse(fs.readFileSync(new URL('./practice-batch.json',import.meta.url),'utf8'));
const minute=60000;
const positive=v=>Number.isSafeInteger(v)&&v>0;
const now=()=>Date.now();

export function gate(e,proof,t){
  const {g}=targets(e);
  const {run,approval,reviewEnd,head,ci,receipt:r}=proof;
  assert.equal(e.GITHUB_ACTIONS,'true');
  assert(positive(run.id)&&String(run.id)===e.GITHUB_RUN_ID&&run.run_attempt===1);
  assert(run.status==='in_progress'&&run.workflow_id===458647138&&run.event==='workflow_dispatch');
  assert(run.repository.full_name===e.GITHUB_REPOSITORY&&run.head_branch==='main');
  assert(run.head_sha===e.GITHUB_SHA&&head===run.head_sha);
  assert(ci.workflow_id===313686659&&ci.head_sha===head&&ci.event==='push'&&ci.conclusion==='success'&&ci.head_branch==='main');
  assert(approval.length===1&&approval[0].state==='approved'&&approval[0].user.login==='Hanabo0930');
  const envs=approval[0].environments;
  assert(envs.length===1&&envs[0].id===30980224001&&envs[0].name==='lkc-practice-261216');
  assert(r.id===run.id&&r.sha===head&&r.order===g&&r.project===project&&r.number===number);
  assert.deepEqual(r.completed,meta.groups.slice(0,g-1).map((_,i)=>i+1));
  assert.deepEqual(r.practiceOnly,{staff:true,read:true,write:true,folder:true});
  assert(r.exclusive===true&&r.prerequisitesChecked===true);
  // #11の次の初回3組だけ。別の版、再試行、別の処理には持ち越さない。
  const initial=r.initialRelease===true;
  if(initial){
    assert(run.run_number===11+g&&proof.commit.sha===head);
    // 確認済みの修正版に手順の変更を1回だけ重ね、正式版への取り込みで内容が変わらないことを確認。
    const source=proof.source;
    assert(proof.commit.parents.length===2&&proof.commit.parents[0].sha==='0aa3e24f421eb0893793eadf39b76b448e2545f6');
    assert(/^[a-f0-9]{40}$/.test(r.sourceHead)&&r.sourceHead===proof.commit.parents[1].sha&&source.sha===r.sourceHead);
    assert(source.parents.length===1&&source.parents[0].sha==='aa9ea235ecfa4881ca30b6b60639057db09cf86d');
    assert(/^[a-f0-9]{40}$/.test(r.sourceTree)&&proof.commit.tree.sha===r.sourceTree&&source.tree.sha===r.sourceTree);
    assert(r.cumulativeFromSetup===true&&r.fullBuildPrice===true);
    assert(r.microJPY.freeSeconds===0);
    // 使用済み分と、今回を含む残り全組・通し確認・復旧までを合算する。
    const remaining=meta.groups.slice(g-1).flat().length;
    assert(r.microJPY.buildSeconds>=remaining*60);
    assert(r.microJPY.perMinute>=1188000);
    const completed=meta.groups.slice(0,g-1).flat().length;
    assert(r.microJPY.spent>=completed*r.microJPY.perMinute);
    assert(r.microJPY.unreported>=2992000&&r.microJPY.recovery>=5500000&&r.microJPY.remaining>=8648000);
  }else{
    assert(r.sharedUsageChecked===true);
  }
  // 期限は承認待ちの最終観測から。承認取得や起動の遅れで延長しない。
  assert(positive(reviewEnd)&&positive(r.pendingAt)&&positive(r.costAt)&&positive(t));
  assert(reviewEnd<=r.pendingAt&&r.pendingAt<=r.costAt&&r.costAt<=t);
  assert(positive(r.expires)&&r.expires<=r.pendingAt+55*minute&&r.expires>=t+5*minute);
  assert(reviewEnd+55*minute>=t+5*minute);
  const c=r.microJPY;
  assert(Number.isSafeInteger(c.spent)&&c.spent>=0);
  assert([c.unreported,c.recovery,c.remaining,c.perMinute,c.buildSeconds].every(positive));
  assert(Number.isSafeInteger(c.freeSeconds)&&c.freeSeconds>=0);
  const paid=Math.ceil(Math.max(0,c.buildSeconds-c.freeSeconds)/60);
  const total=c.spent+c.unreported+c.recovery+c.remaining+paid*c.perMinute;
  assert(Number.isSafeInteger(total)&&total<=(initial?50000000:30000000));
  if(g===1)assert(positive(r.mailVersion));
  return {g,deadline:Math.min(r.expires,reviewEnd+55*minute),mailVersion:r.mailVersion};
}

function github(e){
  const api=p=>JSON.parse(execFileSync('gh',['api','repos/'+e.GITHUB_REPOSITORY+'/'+p],
    {encoding:'utf8',timeout:15000,stdio:'pipe'}));
  assert(/^[1-9]\d+$/.test(e.GITHUB_RUN_ID));
  const route='actions/runs/'+e.GITHUB_RUN_ID;
  const jobs=api(route+'/jobs').jobs;
  const reviewed=jobs.filter(j=>j.name==='review'&&j.conclusion==='success');
  assert(reviewed.length===1&&jobs.some(j=>j.name==='practice-release'&&j.status==='in_progress'));
  const ci=api('actions/workflows/release-candidate.yml/runs?head_sha='+e.GITHUB_SHA+'&event=push').workflow_runs;
  const receipt=JSON.parse(e.RECEIPT);
  assert(receipt.initialRelease===true&&/^[a-f0-9]{40}$/.test(receipt.sourceHead));
  const commit=api('git/commits/'+e.GITHUB_SHA);
  assert(commit.parents.length===2&&commit.parents[1].sha===receipt.sourceHead);
  const source=api('git/commits/'+receipt.sourceHead);
  return {commit,source,run:api(route),approval:api(route+'/approvals'),reviewEnd:Date.parse(reviewed[0].completed_at),
    head:api('git/ref/heads/main').object.sha,ci:ci.sort((a,b)=>b.id-a.id)[0],receipt};
}

function definition(name,version,storageSource,sha){
  const vars={APP_ENVIRONMENT:'staging',EXPECTED_FIREBASE_PROJECT_ID:project,DEFAULT_COMPANY_ID:project,
    LKC_NOTIFICATION_DELIVERY_MODE:'paused',LKC_SHEET_WRITE_MODE:'paused',LKC_SUBMISSION_TRANSFER_MODE:'paused',
    STAFF_APP_URL:'https://'+project+'.web.app',ADMIN_APP_URL:'https://lkc-practice-admin-261216.web.app',
    PUBLIC_LOGIN_GATEWAY_URL:'https://'+region+'-'+project+'.cloudfunctions.net/loginGateway'};
  checkSettings(Object.entries(vars).map(x=>x.join('=')).join('\n'));
  vars.FIREBASE_CONFIG=JSON.stringify({projectId:project,storageBucket:bucket});
  const memory={previewStaffImport:1024,previewShiftImport:1024,syncStaffDirectoryReadOnly:2048,
    syncShiftSheetsReadOnly:2048,requestStaffLoginLink:512,finalizeStagedUpload:512}[name]??256;
  const svc={availableMemory:memory+'Mi',timeoutSeconds:memory>=1024?540:60,
    minInstanceCount:0,maxInstanceCount:1,serviceAccountEmail:account,environmentVariables:vars};
  if(name==='requestStaffLoginLink'){
    assert(positive(version));
    const key='GMAIL_SERVICE_ACCOUNT_JSON';
    svc.secretEnvironmentVariables=[{key,secret:key,version:String(version),projectId:number}];
  }
  const body={name:base+name,environment:'GEN_2',labels:{'practice-sha':sha},serviceConfig:svc,
    buildConfig:{runtime:'nodejs22',entryPoint:name,source:{storageSource},
      serviceAccount:'projects/'+project+'/serviceAccounts/'+account,dockerRepository:parent+'/repositories/gcf-artifacts'}};
  const event={triggerRegion:region,serviceAccountEmail:account,retryPolicy:'RETRY_POLICY_DO_NOT_RETRY'};
  if(name==='processSafeSheetWrite')body.eventTrigger={...event,eventType:'google.cloud.firestore.document.v1.written',
    eventFilters:[{attribute:'database',value:'(default)'},{attribute:'document',value:'sheetSyncQueue/{queueId}',operator:'match-path-pattern'}]};
  if(name==='finalizeStagedUpload')body.eventTrigger={...event,eventType:'google.cloud.storage.object.v1.finalized',
    eventFilters:[{attribute:'bucket',value:bucket}]};
  return body;
}

function active(actual,name,sha){
  assert(actual.name===base+name&&actual.state==='ACTIVE'&&actual.environment==='GEN_2');
  assert(actual.labels?.['practice-sha']===sha);
  const expected=definition(name,1,{},sha);
  assert(actual.buildConfig.runtime==='nodejs22'&&actual.buildConfig.entryPoint===name);
  const svc=actual.serviceConfig;
  assert(svc.serviceAccountEmail===account&&svc.maxInstanceCount===1&&!svc.minInstanceCount);
  for(const [k,v] of Object.entries(expected.serviceConfig.environmentVariables))assert(svc.environmentVariables[k]===v);
  assert(svc.timeoutSeconds===expected.serviceConfig.timeoutSeconds);
  assert.equal(actual.eventTrigger?.eventType,expected.eventTrigger?.eventType);
  if(expected.eventTrigger){
    const tr=actual.eventTrigger;
    assert(tr.triggerRegion===region&&tr.serviceAccountEmail===account);
    assert.equal(tr.retryPolicy,expected.eventTrigger.retryPolicy);
    const filters=t=>t.eventFilters.map(x=>[x.attribute,x.value,x.operator||'']).sort();
    assert.deepEqual(filters(tr),filters(expected.eventTrigger));
  }
}

export async function createGroup(e,io,zip){
  const check=()=>gate(e,io.proof(),io.time());
  const {g,deadline,mailVersion}=check();
  const names=meta.groups[g-1];
  const previous=meta.groups.slice(0,g-1).flat();
  const current=await io.api(parent+'/functions?pageSize=100');
  assert(!current.nextPageToken&&!current.unreachable?.length);
  const list=current.functions;
  const boot=list.find(f=>f.name===base+'bootstrapSession');
  assert(boot?.state==='ACTIVE'&&boot.serviceConfig.revision===e.FINISH_REVISION);
  assert.deepEqual(list.map(f=>f.name).sort(),[boot.name,...previous.map(n=>base+n)].sort());
  for(const n of previous)active(list.find(f=>f.name===base+n),n,e.GITHUB_SHA);
  const room=()=>assert(io.time()+5*minute<=deadline,'WINDOW');
  room();
  const {storageSource:s,uploadUrl}=await io.api(parent+'/functions:generateUploadUrl',{environment:'GEN_2'});
  assert(s.bucket===uploadBucket&&/^[a-zA-Z0-9_-]+\.zip$/.test(s.object));
  const url=new URL(uploadUrl);
  assert(url.origin==='https://storage.googleapis.com'&&!url.username&&!url.password);
  assert(url.pathname==='/'+uploadBucket+'/'+s.object&&url.search.length>1);
  room();
  await io.put(url,zip);
  for(const name of names){
    assert.deepEqual(check(),{g,deadline,mailVersion});
    room();
    io.note('START',name);
    const body=definition(name,mailVersion,{bucket:s.bucket,object:s.object},e.GITHUB_SHA);
    if(name==='requestStaffLoginLink')body.serviceConfig.environmentVariables.LKC_LOGIN_UNTIL=String(deadline);
    let op=await io.api(parent+'/functions?functionId='+name,body);
    const prefix=parent+'/operations/';
    assert(op.name.startsWith(prefix)&&/^[\w.-]+$/.test(op.name.slice(prefix.length))&&!op.name.includes('..'));
    const operation=op.name;
    while(!op.done){
      assert(!op.error&&io.time()+30000<deadline);
      await io.wait();
      op=await io.api(operation);
      assert.equal(op.name,operation);
    }
    assert(!op.error&&op.response?.name===body.name);
    const result=await io.api(body.name);
    active(result,name,e.GITHUB_SHA);
    if(name==='requestStaffLoginLink'){
      assert.equal(result.serviceConfig.environmentVariables.LKC_LOGIN_UNTIL,String(deadline));
      assert.deepEqual(result.serviceConfig.secretEnvironmentVariables,body.serviceConfig.secretEnvironmentVariables);
    }
    io.note('VERIFIED',name);
  }
}

async function run(e,mode){
  targets(e);
  assert(['check','create'].includes(mode)&&e.GITHUB_WORKSPACE===process.cwd());
  assert.equal(execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),e.GITHUB_SHA);
  const proof=()=>github(e);
  const {g}=gate(e,proof(),now());
  const temp=fs.realpathSync(e.RUNNER_TEMP);
  const data=JSON.parse(fs.readFileSync(path.join(temp,'crew-material.json'),'utf8'));
  const dir=data.directory;
  assert(path.dirname(path.dirname(dir))===temp&&path.basename(dir)==='material');
  assert(data.order===g&&data.pack.pin===inspect(g,dir));
  assert.deepEqual(data.names,meta.groups[g-1]);
  if(mode==='check')return;
  const archive=path.join(temp,'crew-functions.zip');
  assert(!fs.existsSync(archive));
  execFileSync('zip',['-q','-X','-r',archive,'.'],{cwd:dir,stdio:'pipe',timeout:20000,env:{PATH:e.PATH}});
  const {GoogleAuth}=await import('google-auth-library');
  const auth=new GoogleAuth({scopes:['https://www.googleapis.com/auth/cloud-platform']});
  const io={
    proof,time:now,wait:()=>new Promise(resolve=>setTimeout(resolve,12000)),
    note:(state,name)=>console.log(new Date().toISOString(),state,name),
    async api(route,body){
      assert(route.startsWith(parent+'/')&&!route.includes('..'));
      const token=await auth.getAccessToken();
      assert(token);
      const response=await fetch('https://cloudfunctions.googleapis.com/v2/'+route,{
        method:body?'POST':'GET',redirect:'error',signal:AbortSignal.timeout(30000),
        headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body)});
      if(!response.ok){console.error('FUNCTIONS_HTTP',response.status);throw Error()}
      return response.json();
    },
    async put(url,body){
      const r=await fetch(url,{method:'PUT',body,headers:{'Content-Type':'application/zip'},
        redirect:'error',signal:AbortSignal.timeout(30000)});
      assert(r.ok);
    }
  };
  await createGroup(e,io,fs.readFileSync(archive));
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try{await run(process.env,process.argv[2]);console.log('PRACTICE_STEP_OK')}
  catch{console.error('PRACTICE_STOP_CHECK_STATE_BEFORE_RETRY');process.exitCode=1}
}
