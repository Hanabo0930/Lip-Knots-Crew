// 新練習で組立済みのログイン第2版だけを照合し、設定を完了する。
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
  need(['before','done'].includes(phase),'BAD_PHASE');
  const done=phase==='done', before=phase==='before';
  checkRequest(env);
  const rev=fn.serviceConfig.revision;
  need(env.GITHUB_RUN_ATTEMPT==='1' && env.GITHUB_ACTIONS==='true' &&
    env.FINISH_REVISION==='bootstrapsession-00002-hef' && account===deployer,'WRONG_WINDOW');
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
  // 同じタグが再利用されるため、版・組立番号・反映元の組合せを固定する。
  need(rev===env.FINISH_REVISION && generation===(done?3:2) &&
    digest([build,image,rev].join('\n'))==='a4ec12f717cdf7a4164a1fee3993f8d2f345bbf6edbf252c4d2867324da025e6','SOURCE_CHANGED');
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
    row.condition?.description==='verified:2e8ffeb37feb3dfbbc4e8a416754bd9fe2ae4364e198fb12232bde161c4c9b8b' &&
    row.condition?.title==='crew-practice-entry-once-'+env.GITHUB_RUN_ID,'UNSAFE_GRANT');
  const stamp=/^request\.time < timestamp\('(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z)'\)$/.exec(row.condition.expression);
  const left=stamp?Date.parse(stamp[1])-now:NaN;
  need(left>(before?900000:0) && left<=55*60000,'WINDOW_CLOSED');
  return {rev,build,image,generation,expiry:stamp[1]};
}
export async function finish(env,account,read,apply){
  const previous=guard(env,account,await read(),'before',Date.now());
  console.log('PRACTICE_PINNED_LOGIN_CHECKED');
  await apply(['run','services','update',name,'--no-invoker-iam-check',...flags]);
  console.log('PRACTICE_ENTRY_UPDATE_RETURNED');
  const final=guard(env,account,await read(),'done',Date.now());
  need(['rev','build','image','expiry'].every(k=>final[k]===previous[k]) &&
    final.generation===previous.generation+1,'UNEXPECTED_POST_UPDATE');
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
  await finish(process.env,account,read,args=>call(args,180000));
}
if(process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url){
  try {await main(); console.log('PRACTICE_LOGIN_ENTRY_VERIFIED');}
  catch {console.error('PRACTICE_LOGIN_STOP_CHECK_STATE_BEFORE_RETRY');process.exitCode=1;}
}
