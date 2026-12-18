import assert from 'node:assert/strict';
import {checkRequest,checkIdentity,initialSettings} from './verify.mjs';
import {checkSettings} from './settings.mjs';
const workflow='.github/workflows/practice-261216-deploy.yml';
const project='lip-knots-crew-practice-261216',number='2970298734';
const repository='Hanabo0930/Lip-Knots-Crew';
const env={LKC_REGION:'asia-northeast1',LKC_SOURCE_REF:'main',LKC_FUNCTIONS:'bootstrapSession',LKC_OPERATION:'deploy',GITHUB_REF:'refs/heads/main',GITHUB_REPOSITORY:repository,GITHUB_EVENT_NAME:'workflow_dispatch',
 GITHUB_WORKFLOW_REF:repository+'/'+workflow+'@refs/heads/main',GITHUB_SHA:'1'.repeat(40),REVIEWED_SHA:'1'.repeat(40),
 LKC_PROJECT_ID:project,LKC_PROJECT_NUMBER:number,LKC_CONFIRMATION:'DEPLOY_CREW_PRACTICE_261216',LKC_PRACTICE_DEPLOY_ENABLED:'true',
 PROVIDER:'projects/'+number+'/locations/global/workloadIdentityPools/crew-practice-261216/providers/github-crew',
 DEPLOY_IDENTITY:'crew-practice-deploy'+'@'+project+'.iam.gserviceaccount.com'};
assert.deepEqual(checkRequest(env).functions,['bootstrapSession']);
let denied=0;
for(const key of Object.keys(env)){
 for(const bad of ['unrelated',undefined]){assert.throws(()=>checkRequest({...env,[key]:bad}));denied++}
}
const gcp={name:'projects/'+number,projectId:project,parent:'organizations/140605582413',state:'ACTIVE'};
const fb={projectNumber:number,name:'projects/'+project,projectId:project,state:'ACTIVE'};
checkIdentity(gcp,fb);
for(const key in gcp){assert.throws(()=>checkIdentity({...gcp,[key]:'other'},fb));denied++}
for(const key in fb){assert.throws(()=>checkIdentity(gcp,{...fb,[key]:'other'}));denied++}
const text=initialSettings();
for(const key of ['LKC_SHEET_WRITE_MODE','LKC_SUBMISSION_TRANSFER_MODE','LKC_NOTIFICATION_DELIVERY_MODE']){
 assert.throws(()=>checkSettings(text.replace(key+'=paused',key+'=active')));denied++;
}
for(const bad of [{LKC_PROJECT_ID:'lip-knots-crew-staging'},{LKC_PROJECT_NUMBER:'740154137290'},{LKC_FUNCTIONS:'bootstrapSession,applyToJob'},{LKC_FUNCTIONS:'confirmJobApplicant'},{LKC_PRACTICE_DEPLOY_ENABLED:'false'},{GITHUB_EVENT_NAME:'push'}]){
 assert.throws(()=>checkRequest({...env,...bad}));denied++;
}
console.log(JSON.stringify({scope:'local-only',loginOnly:true,denied,guard:'pass',liveDeploy:false}));
