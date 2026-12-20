// #5 で作成済みのログイン処理に限る。アプリ本体の作成・再配備はしない。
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
export function guard(env,account,{fn,svc,policy,list},done,now){
  checkRequest(env);
  const rev=env.FINISH_REVISION;
  need(env.GITHUB_RUN_ATTEMPT==='1' && env.GITHUB_ACTIONS==='true' &&
    rev==='bootstrapsession-00001-juj' && account===deployer,'WRONG_WINDOW');
  const f=location+'/functions/bootstrapSession';
  need(list.functions?.length===1 && list.functions[0].name===f &&
    !list.nextPageToken && !list.unreachable?.length,'NOT_SOLE_FUNCTION');
  need(fn.name===f && fn.environment==='GEN_2' && fn.state==='ACTIVE' &&
    fn.buildConfig.entryPoint==='bootstrapSession' && fn.serviceConfig.service===service &&
    fn.serviceConfig.serviceAccountEmail===runtime && fn.serviceConfig.revision===rev,'FUNCTION_CHANGED');
  const containers=svc.template.containers;
  need(svc.name===service && svc.template.serviceAccount===runtime &&
    svc.ingress==='INGRESS_TRAFFIC_ALL' && containers.length===1 &&
    digest([fn.buildConfig.build,containers[0].image].join('\n'))==='8ba1e8fc2bc887090a5d407648c575df7c70ee8f4ed9501734f565b141adf15d','SOURCE_CHANGED');
  need(!svc.reconciling && !svc.deleteTime && String(svc.generation)===String(done?2:1) &&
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
    row.condition?.title==='crew-practice-entry-once','UNSAFE_GRANT');
  const stamp=/^request\.time < timestamp\('(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z)'\)$/.exec(row.condition.expression);
  const left=stamp?Date.parse(stamp[1])-now:NaN;
  need(left>(done?0:240000) && left<=55*60000,'WINDOW_CLOSED');
}
export async function finish(env,account,read,apply){
  guard(env,account,await read(),false,Date.now());
  await apply(['run','services','update',name,'--no-invoker-iam-check',...flags]);
  guard(env,account,await read(),true,Date.now());
}

async function main(){
  checkRequest(process.env);
  const call=(args,timeout=15000)=>execFileSync('gcloud',args,{
    encoding:'utf8',stdio:['ignore','pipe','pipe'],timeout}).trim();
  const account=call(['auth','list','--filter=status:ACTIVE','--format=value(account)']);
  need(account===deployer,'WRONG_ACCOUNT');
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
    const fn=await get(root+'/bootstrapSession?fields=name,state,environment,buildConfig(entryPoint,build),serviceConfig(service,serviceAccountEmail,revision,environmentVariables)');
    const policy=JSON.parse(call(['run','services','get-iam-policy',name,...flags,'--format=json']));
    const svc=await get('run.googleapis.com/v2/'+service);
    return {list,fn,svc,policy};
  };
  await finish(process.env,account,read,args=>call(args,180000));
}
if(process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url){
  try {await main(); console.log('PRACTICE_LOGIN_ENTRY_VERIFIED');}
  catch {console.error('PRACTICE_LOGIN_STOP_CHECK_STATE_BEFORE_RETRY');process.exitCode=1;}
}
