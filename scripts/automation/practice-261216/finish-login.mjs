// 作成済みの練習用ログイン1件を正式版から再構築し、同じ承認の中で入口を設定する。
import {readFileSync,writeFileSync,realpathSync,readdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {checkDirectory} from './settings.mjs';
import {checkRequest, initialSettings} from './verify.mjs';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';

const project='lip-knots-crew-practice-261216', region='asia-northeast1';
const location='projects/'+project+'/locations/'+region;
const name='bootstrapsession', service=location+'/services/'+name;
const runtime='2970298734-compute@developer.gserviceaccount.com';
const deployer='crew-practice-deploy@'+project+'.iam.gserviceaccount.com';
const flags=['--project',project,'--region',region,'--quiet'];
const digest=raw=>createHash('sha256').update(raw).digest('hex');
function need(condition,why){ if(!condition) throw Error(why); }
export function guard(env,account,{fn,svc,policy,list},phase,now){
  need(['before','rebuilt','done'].includes(phase),'BAD_PHASE');
  const done=phase==='done', before=phase==='before';
  checkRequest(env);
  const rev=fn.serviceConfig.revision;
  need(env.GITHUB_RUN_ATTEMPT==='1' && env.GITHUB_ACTIONS==='true' &&
    env.FINISH_REVISION==='bootstrapsession-00001-juj' && account===deployer,'WRONG_WINDOW');
  const f=location+'/functions/bootstrapSession';
  need(list.functions?.length===1 && list.functions[0].name===f &&
    !list.nextPageToken && !list.unreachable?.length,'NOT_SOLE_FUNCTION');
  need(fn.name===f && fn.environment==='GEN_2' && fn.state==='ACTIVE' &&
    fn.buildConfig.entryPoint==='bootstrapSession' && fn.serviceConfig.service===service &&
    fn.serviceConfig.serviceAccountEmail===runtime && fn.buildConfig.runtime==='nodejs22' &&
    [project,'2970298734'].some(id=>fn.buildConfig.serviceAccount==='projects/'+id+'/serviceAccounts/'+runtime) &&
    fn.serviceConfig.availableMemory==='256Mi' && !fn.eventTrigger && !fn.serviceConfig.secretEnvironmentVariables?.length && !fn.serviceConfig.secretVolumes?.length,'FUNCTION_CHANGED');
  const containers=svc.template.containers;
  need(svc.name===service && svc.template.serviceAccount===runtime &&
    svc.ingress==='INGRESS_TRAFFIC_ALL' && containers.length===1 &&
    !svc.template.volumes?.length,'SERVICE_CHANGED');
  const build=fn.buildConfig.build, image=containers[0].image;
  const generation=Number(svc.generation);
  if(before){
    need(rev===env.FINISH_REVISION && generation===1 && digest([build,image].join('\n'))==='8ba1e8fc2bc887090a5d407648c575df7c70ee8f4ed9501734f565b141adf15d','SOURCE_CHANGED');
  }else{
    const prefix=region+'-docker.pkg.dev/'+project+'/gcf-artifacts/lip--knots--crew--practice--261216__asia--northeast1__bootstrap_session';
    const parts=build.split('/');
    need(parts.slice(0,-1).join('/')==='projects/2970298734/locations/'+region+'/builds' &&
      /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(parts.at(-1)) && /^bootstrapsession-00002-[a-z0-9]+$/.test(rev) &&
      image.startsWith(prefix) && /^(?::version_[1-9][0-9]*|@sha256:[a-f0-9]{64})$/.test(image.slice(prefix.length)) &&
      Number.isSafeInteger(generation) && generation>1,'REBUILD_NOT_VERIFIED');
  }
  need(!svc.reconciling && !svc.deleteTime &&
    String(svc.generation)===String(svc.observedGeneration) &&
    svc.latestReadyRevision===service+'/revisions/'+rev &&
    svc.latestCreatedRevision===svc.latestReadyRevision &&
    svc.trafficStatuses?.length===1 && svc.trafficStatuses[0].revision===rev &&
    svc.trafficStatuses[0].type==='TRAFFIC_TARGET_ALLOCATION_TYPE_LATEST' &&
    !svc.trafficStatuses[0].tag && svc.trafficStatuses[0].percent===100 &&
    (svc.invokerIamDisabled??false)===done,'NOT_STABLE');
  const expected=initialSettings().trim().split('\n');
  need(expected.some(x=>x.startsWith('ADMIN_EMAILS=')),'NOT_ASSEMBLED');
  for(const item of expected){
    const split=item.indexOf('='), key=item.slice(0,split), value=item.slice(split+1);
    const rows=containers[0].env.filter(x=>x.name===key);
    need(rows.length===1 && rows[0].value===value &&
      fn.serviceConfig.environmentVariables[key]===value,'SETTING_CHANGED');
  }
  const row=policy.bindings?.[0];
  need(policy.bindings?.length===1 && row.role==='projects/'+project+'/roles/crewPracticeLoginEntry' &&
    row.members?.length===1 && row.members[0]==='serviceAccount:'+deployer &&
    /^[1-9][0-9]{0,18}$/.test(env.GITHUB_RUN_ID) &&
    row.condition?.title==='crew-practice-entry-once-'+env.GITHUB_RUN_ID,'UNSAFE_GRANT');
  const stamp=/^request\.time < timestamp\('(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z)'\)$/.exec(row.condition.expression);
  const left=stamp?Date.parse(stamp[1])-now:NaN;
  need(left>(before?900000:done?0:240000) && left<=55*60000,'WINDOW_CLOSED');
  return {rev,build,image,generation,expiry:stamp[1]};
}
export async function finish(env,account,read,apply,rebuild){
  const previous=guard(env,account,await read(),'before',Date.now());
  await rebuild();
  const current=guard(env,account,await read(),'rebuilt',Date.now());
  need(current.build!==previous.build && current.image!==previous.image && current.expiry===previous.expiry,'STALE_BUILD_OR_GRANT');
  await apply(['run','services','update',name,'--no-invoker-iam-check',...flags]);
  const final=guard(env,account,await read(),'done',Date.now());
  need(['rev','build','image','expiry'].every(k=>final[k]===current[k]) &&
    final.generation===current.generation+1,'UNEXPECTED_POST_UPDATE');
}

// 組立済みの隔離コピーに限定。CLIから一般公開の権限は追加しない。
export function prepareLogin(){
  const dir=resolve('functions');
  need(realpathSync(dir)===dir && !readdirSync(dir).some(n=>/^\.env(?:\.|$)/i.test(n)),'UNEXPECTED_ENV');
  need(digest(readFileSync('functions/src/index.ts'))==='5973a6c915231c92d8d62c8d29f902e1eac2464ae04c833760da073fe927b751','ENTRY_CHANGED');
  const tool='scripts/automation/run-staging-firebase-deploy.cjs';
  const src=readFileSync(tool,'utf8');
  need(digest(src)==='194d880b96c951d84a375173b9f9bf61376570abdb949af854997c70b378d4c2','RUNNER_CHANGED');
  const marker='  installInvokerAdapter(run, plan);';
  need(src.split(marker).length===2,'ADAPTER_CHANGED');
  const runner='scripts/automation/practice-login-only.cjs';
  writeFileSync(runner,src.replace(marker,marker+`
  if(plan.functions.length!==1 || plan.functions[0]!=='bootstrapSession' ||
     typeof run.setInvokerUpdate!=='function')throw Error('LOGIN_ONLY');
  run.setInvokerUpdate=run.setInvokerCreate;`),{flag:'wx',mode:0o600});
  writeFileSync(resolve(dir,'.env.'+project),initialSettings(),{flag:'wx',mode:0o600});
  checkDirectory(process.cwd());
  return runner;
}
function rebuildLogin(){
  const runner=prepareLogin();
  console.log('PRACTICE_REBUILD_LOGIN_ONLY');
  execFileSync('npx',['--yes','--package=firebase-tools@15.24.0','--','node',runner],{
    env:{...process.env,LKC_SOURCE_DIRECTORY:process.cwd()},timeout:540000,stdio:['ignore','ignore','ignore']});
  console.log('PRACTICE_REBUILD_RETURNED');
}

// 本人承認の後、専用の許可が反映されるまでだけ待つ。内容と期限は直後の guard で再取得して照合する。
export async function waitForEntry(readPolicy,pause=ms=>new Promise(resolve=>setTimeout(resolve,ms)),now=Date.now){
  const deadline=now()+120000;
  for(let i=0;i<16 && now()<deadline;i++){
    const policy=readPolicy();
    need(policy && typeof policy==='object' && !Array.isArray(policy) &&
      (policy.bindings===undefined || Array.isArray(policy.bindings)),'INVALID_POLICY');
    if(policy.bindings?.length && now()<deadline) return;
    if(i<15 && now()<deadline) await pause(Math.min(8000,deadline-now()));
  }
  throw Error('ENTRY_TIMEOUT');
}

async function main(){
  checkRequest(process.env);
  const call=(args,timeout=15000)=>execFileSync('gcloud',args,{
    encoding:'utf8',stdio:['ignore','pipe','pipe'],timeout}).trim();
  const account=call(['auth','list','--filter=status:ACTIVE','--format=value(account)']);
  need(account===deployer,'WRONG_ACCOUNT');
  const readPolicy=()=>JSON.parse(call(['run','services','get-iam-policy',name,...flags,'--format=json']));
  const read=async()=>{
    const token=call(['auth','print-access-token','--quiet']);
    const get=async url=>{
      const result=await fetch('https://'+url,{headers:{Authorization:'Bearer '+token},
        redirect:'error',signal:AbortSignal.timeout(12000)});
      need(result.ok,'READ_FAILED');
      return result.json();
    };
    const root='cloudfunctions.googleapis.com/v2/'+location+'/functions';
    const list=await get(root+'?pageSize=2&fields=functions(name),nextPageToken,unreachable');
    const fn=await get(root+'/bootstrapSession?fields=name,state,environment,eventTrigger,buildConfig(entryPoint,build,runtime,serviceAccount),serviceConfig(service,serviceAccountEmail,revision,environmentVariables,availableMemory,secretEnvironmentVariables,secretVolumes)');
    const policy=readPolicy();
    const svc=await get('run.googleapis.com/v2/'+service);
    return {list,fn,svc,policy};
  };
  await waitForEntry(readPolicy);
  await finish(process.env,account,read,args=>call(args,180000),rebuildLogin);
}
if(process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url){
  try {await main(); console.log('PRACTICE_LOGIN_ENTRY_VERIFIED');}
  catch {console.error('PRACTICE_LOGIN_STOP_CHECK_STATE_BEFORE_RETRY');process.exitCode=1;}
}
