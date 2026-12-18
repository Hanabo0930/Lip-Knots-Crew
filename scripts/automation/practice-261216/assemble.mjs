// 初回ログインのみ。新しい一時ディレクトリ内だけで既存の検査を専用環境に固定する。
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {existsSync,lstatSync,readFileSync,realpathSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';

const root=resolve('isolated');
assert.equal(realpathSync(root),root);
assert(!existsSync(resolve(root,'.git')));
const pins={
  "functions/src/index.ts": "7ded1da575a9f41036c43c6c7e9977e6ca58bab19f24441abb268d40f584477d",
  "scripts/automation/practice-261216/settings.mjs": "1ac40acfa62aea4bde70a1cd987bd18c0576ba2f23e6a4dac1eea6959f81576e",
  "scripts/automation/practice-261216/verify.mjs": "d869819c391b4ac1b5bc11a85f6e2ead992647412d0b4875aa702b07fc49119f",
  "config/automation/staging-safety.json": "2c0df11004567943c0e9f47c6e9f4cb3e31b0a2a4b96c9655beaa68084d4aab1",
  "scripts/automation/validate-staging-scope.mjs": "8f7b5ca795ae10a52179ee2372af174dc63ede4f9f97ac3dbe042f6621142be1",
  "scripts/automation/deploy-staging-functions.sh": "1119d18e206ac234dbd49817940e23e6d88ca7bcfdf2c4ec0dc47d2ac694fa88",
  "scripts/automation/run-staging-firebase-deploy.cjs": "3a1e568fefd278760ae65ab62f98b998bbf53f63a766c18df5ed1138890d6ed3",
  "functions/src/auth.ts": "f3fd3c714cde833a8bc042074bdb1ae70516c465fbac5a5d04883132aab85e89"
};
const sources=new Map();
for(const [relative,hash] of Object.entries(pins)){
  const file=resolve(root,relative);
  assert.equal(realpathSync(file),file);
  const stat=lstatSync(file);
  assert(stat.isFile()&&stat.nlink===1);
  const body=readFileSync(file,'utf8');
  assert.equal(createHash('sha256').update(body).digest('hex'),hash,relative);
  sources.set(relative,body);
}
// 全処理の設定を読み込む前に、初回専用コピーの入口をログイン1件に限定する。
const verifyFile='scripts/automation/practice-261216/verify.mjs';
const settingsFile='scripts/automation/practice-261216/settings.mjs';
const indexFile='functions/src/index.ts';
const loginEntry=[
  'import { setGlobalOptions } from "firebase-functions/v2";',
  '',
  'setGlobalOptions({ region: "asia-northeast1", maxInstances: 20 });',
  '',
  'export { bootstrapSession } from "./auth";',
  ''
].join('\n');
assert(sources.get(indexFile).startsWith(loginEntry));
// 固定した認証コードの既定の管理者だけを引き継ぐ。入力や別の環境の値は受け付けない。
const admin=sources.get('functions/src/auth.ts').match(/^const adminEmails = defineString\("ADMIN_EMAILS", \{ default: "([a-z0-9._+-]+@[a-z0-9.-]+)" \}\);$/m)?.[1];
assert(admin);
const verify=sources.get(verifyFile).replace("'DEFAULT_COMPANY_ID='",JSON.stringify('ADMIN_EMAILS='+admin)+",'DEFAULT_COMPANY_ID='");
const settings=sources.get(settingsFile).replace('DEFAULT_COMPANY_ID:project','ADMIN_EMAILS:'+JSON.stringify(admin)+',DEFAULT_COMPANY_ID:project');
assert(verify!==sources.get(verifyFile) && settings!==sources.get(settingsFile));
const previous='lip-knots-crew-staging';
const project='lip-knots-crew-practice-261216';
const configFile='config/automation/staging-safety.json';
const config=JSON.parse(sources.get(configFile));
assert.equal(config.projectId,previous);
assert.equal(config.repository,'Hanabo0930/Lip-Knots-Crew');
assert.equal(config.organizationId,'140605582413');
assert.equal(config.region,'asia-northeast1');
assert(config.allowedFunctions.includes('bootstrapSession'));
config.projectId=project;
config.allowedFunctions=['bootstrapSession'];
config.allowedSourceRefs=['main'];
config.confirmations={functionsDeploy:'DEPLOY_CREW_PRACTICE_261216'};
const guardFile='scripts/automation/validate-staging-scope.mjs';
const start='export function validatePlan(plan) {';
const guard=sources.get(guardFile).replace(start,start+`
  if(plan.mode!=="functions-deploy" || plan.sourceRef!=="main" ||
     plan.project!=="lip-knots-crew-practice-261216" || plan.projectNumber!=="2970298734" ||
     plan.region!=="asia-northeast1" || plan.functions!=="bootstrapSession" ||
     plan.confirmation!=="DEPLOY_CREW_PRACTICE_261216")throw Error("PRACTICE_REJECTED");`);
const runnerFile='scripts/automation/run-staging-firebase-deploy.cjs';
const runner=sources.get(runnerFile).replaceAll(previous,project)
  .replace('mode: "functions-deploy", project:', 'mode: "functions-deploy", projectNumber: process.env.LKC_PROJECT_NUMBER, project:')
  .replace('  assertNotificationDeliveryPaused(plan, source);',
    '  const {checkDirectory}=await import(pathToFileURL(path.join(__dirname,"practice-261216/settings.mjs")).href);\n  checkDirectory(source);\n  assertNotificationDeliveryPaused(plan, source);');
const shellFile='scripts/automation/deploy-staging-functions.sh';
// サービス作成後、今回の練習用ログイン1件への期限付き許可を待つ。付与や再試行は行わない。
function checkLoginGrant(readPolicy, now, pause) {
  const project = 'lip-knots-crew-practice-261216';
  const member = 'serviceAccount:crew-practice-deploy@' + project + '.iam.gserviceaccount.com';
  const role = 'projects/' + project + '/roles/crewPracticeLoginEntry';
  const end = now() + 240000;
  for (let i = 0; i < 16 && now() < end; i++) {
    const policy = readPolicy();
    if (!policy || typeof policy !== 'object' || Array.isArray(policy)) throw Error('INVALID_POLICY');
    const rows = policy.bindings ?? [];
    if (!Array.isArray(rows) || rows.some(b => !Array.isArray(b.members) ||
        b.members.some(v => v === 'allUsers' || v === 'allAuthenticatedUsers'))) throw Error('UNSAFE_POLICY');
    const grants = rows.filter(b => b.role === role || b.members.includes(member));
    if (grants.length) {
      const b = grants[0];
      const match = /^request\.time < timestamp\('([0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z)'\)$/.exec(b.condition?.expression ?? '');
      const remaining = match ? Date.parse(match[1]) - now() : NaN;
      if (grants.length !== 1 || b.role !== role || b.members.length !== 1 || b.members[0] !== member ||
          b.condition?.title !== 'crew-practice-entry-once' || !(remaining > 60000 && remaining <= 3600000))
        throw Error('GRANT_NOT_SCOPED');
      if (now() >= end) break;
      return;
    }
    pause(Math.max(0, Math.min(15000, end - now())));
  }
  throw Error('GRANT_WAIT_TIMEOUT');
}
const gate = `    [[ "$service_name" == bootstrapsession && "$lkc_project" == lip-knots-crew-practice-261216 && "$lkc_region" == asia-northeast1 ]] || exit 1
    node --input-type=commonjs <<'CREW_LOGIN_GATE'
const {execFileSync}=require('node:child_process');
const waitForGrant = ${checkLoginGrant.toString()};
try {
  waitForGrant(() => JSON.parse(execFileSync('gcloud',[
    'run','services','get-iam-policy','bootstrapsession','--project','lip-knots-crew-practice-261216',
    '--region','asia-northeast1','--format=json','--quiet'
  ],{encoding:'utf8',timeout:10000,stdio:['ignore','pipe','pipe']})),
  Date.now, ms => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,ms));
} catch {
  console.error('PRACTICE_LOGIN_PERMISSION_NOT_VERIFIED');
  process.exit(1);
}
CREW_LOGIN_GATE
`;
const marker = '    gcloud run services update "$service_name"';
assert.equal(sources.get(shellFile).split(marker).length, 2);

const shell=sources.get(shellFile).replace(marker, () => gate + marker).replace(':-'+previous,':?').replace(':-asia-northeast1',':?').replace(':-main',':?')
  .replace('--project "$lkc_project"','--project "$lkc_project" --project-number "$LKC_PROJECT_NUMBER"');
assert(guard.includes('PRACTICE_REJECTED')&&runner.includes('checkDirectory(source);')&&runner.includes('projectNumber: process.env.LKC_PROJECT_NUMBER'));
assert(!runner.includes(previous)&&!shell.includes(previous)&&shell.includes('--project-number'));
for(const [file,text] of [[indexFile,loginEntry],[verifyFile,verify],[settingsFile,settings],[configFile,JSON.stringify(config,null,2)+'\n'],[guardFile,guard],[runnerFile,runner],[shellFile,shell]]){
  writeFileSync(resolve(root,file),text);
}
