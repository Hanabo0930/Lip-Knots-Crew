import {validatePlan} from '../validate-staging-scope.mjs';
import {checkSettings,checkDirectory} from './settings.mjs';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import fs from 'node:fs';
import path from 'node:path';

const project='lip-knots-crew-practice-261216', number='2970298734';
const service='crew-practice-deploy'+'@'+project+'.iam.gserviceaccount.com';
const repository='Hanabo0930/Lip-Knots-Crew';
const provider='projects/'+number+'/locations/global/workloadIdentityPools/crew-practice-261216/providers/github-crew';
const expected={
  GITHUB_REPOSITORY:repository,GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'workflow_dispatch',
  GITHUB_WORKFLOW_REF:repository+'/.github/workflows/practice-261216-deploy.yml@refs/heads/main',
  LKC_PROJECT_ID:project,LKC_PROJECT_NUMBER:number,LKC_REGION:'asia-northeast1',
  LKC_SOURCE_REF:'main',LKC_FUNCTIONS:'bootstrapSession',LKC_OPERATION:'deploy',
  LKC_CONFIRMATION:'DEPLOY_CREW_PRACTICE_261216',LKC_PRACTICE_DEPLOY_ENABLED:'true',
  DEPLOY_IDENTITY:service,PROVIDER:provider
};

export function checkRequest(env){
  for(const [key,value] of Object.entries(expected)){
    if(env[key]!==value)throw Error('PRACTICE_REJECTED_'+key);
  }
  if(!/^[a-f0-9]{40}$/.test(env.GITHUB_SHA)||env.REVIEWED_SHA!==env.GITHUB_SHA)throw Error('UNREVIEWED_SOURCE');
  return validatePlan({mode:'functions-deploy',project:env.LKC_PROJECT_ID,projectNumber:env.LKC_PROJECT_NUMBER,
    region:env.LKC_REGION,sourceRef:env.LKC_SOURCE_REF,functions:env.LKC_FUNCTIONS,confirmation:env.LKC_CONFIRMATION});
}
export function checkIdentity(gcp,fb){
  if(gcp?.name!=='projects/'+number||gcp.projectId!==project||gcp.parent!=='organizations/140605582413'||
    gcp.state!=='ACTIVE'||fb?.name!=='projects/'+project||fb.projectId!==project||
    fb.projectNumber!==number||fb.state!=='ACTIVE')throw Error('PRACTICE_IDENTITY_MISMATCH');
}
export function initialSettings(){
  const text=['APP_ENVIRONMENT=staging','EXPECTED_FIREBASE_PROJECT_ID='+project,
    'DEFAULT_COMPANY_ID='+project,'STAFF_APP_URL=https://'+project+'.web.app',
    'ADMIN_APP_URL=https://lkc-practice-admin-261216.web.app','LKC_NOTIFICATION_DELIVERY_MODE=paused',
    'LKC_SHEET_WRITE_MODE=paused','LKC_SUBMISSION_TRANSFER_MODE=paused',''].join('\n');
  checkSettings(text);
  return text;
}
async function main(){
  const env=process.env;
  checkRequest(env);
  if(execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim()!==env.GITHUB_SHA)throw Error('CHECKOUT_CHANGED');
  if(process.argv[2]==='check')return;
  if(!['prepare','verify'].includes(process.argv[2]))throw Error('PHASE_REJECTED');
  const auth=execFileSync('gcloud',['auth','list','--filter=status:ACTIVE','--format=value(account)'],{encoding:'utf8'}).trim();
  if(auth!==service)throw Error('UNEXPECTED_ACCOUNT');
  const token=execFileSync('gcloud',['auth','print-access-token','--quiet'],{encoding:'utf8'}).trim();
  const read=async url=>{
    const r=await fetch(url,{headers:{Authorization:'Bearer '+token},redirect:'error',signal:AbortSignal.timeout(15000)});
    if(!r.ok)throw Error('IDENTITY_CHECK_FAILED_'+r.status);
    return r.json();
  };
  checkIdentity(await read('https://cloudresourcemanager.googleapis.com/v3/projects/'+project),
    await read('https://firebase.googleapis.com/v1beta1/projects/'+project));
  const endpoint='https://cloudfunctions.googleapis.com/v2/projects/'+project+'/locations/asia-northeast1/functions';
  if(process.argv[2]==='verify'){
    const fn=await read(endpoint+'/bootstrapSession?fields=name,state,environment');
    if(fn.name!=='projects/'+project+'/locations/asia-northeast1/functions/bootstrapSession'||fn.state!=='ACTIVE'||fn.environment!=='GEN_2')throw Error('NOT_VERIFIED');
    return;
  }
  const existing=await read(endpoint+'?pageSize=1&fields=functions(name),nextPageToken,unreachable');
  if(existing.functions?.length||existing.nextPageToken||existing.unreachable?.length)throw Error('FIRST_INSTALL_ONLY');
  const folder=path.resolve('functions');
  if(fs.realpathSync(folder)!==folder||fs.readdirSync(folder).some(n=>/^\.env(?:\.|$)/i.test(n)&&!n.endsWith('.example')))throw Error('UNEXPECTED_ENV');
  fs.writeFileSync(path.join(folder,'.env.'+project),initialSettings(),{flag:'wx',mode:0o600});
  checkDirectory(process.cwd());
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)await main();
