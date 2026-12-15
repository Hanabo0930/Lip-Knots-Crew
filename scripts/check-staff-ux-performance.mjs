import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import ts from "typescript";

const app = readFileSync("apps/staff/src/App.tsx", "utf8");
const attemptStore = readFileSync("apps/staff/src/submission-attempt-store.ts", "utf8");
const diagnostics = readFileSync("apps/staff/src/diagnostics.ts", "utf8");
const auth = readFileSync("functions/src/auth.ts", "utf8");
const push = readFileSync("apps/staff/src/push.ts", "utf8");
const asyncAction = readFileSync("apps/staff/src/useAsyncAction.ts", "utf8");
const businessCache = readFileSync("apps/staff/src/business-cache.ts", "utf8");
const concurrency = readFileSync("apps/staff/src/concurrency.ts", "utf8");
const draftStore = readFileSync("apps/staff/src/draft-store.ts", "utf8");
const updatePrompt = readFileSync("apps/staff/src/pwa-update-prompt.ts", "utf8");
const jobList = readFileSync("apps/staff/src/job-list.ts", "utf8");
const styles = readFileSync("apps/staff/src/styles.css", "utf8");

const storedBusinessCache = new Map();
const businessCacheModule = { exports: {} };
runInNewContext(
  ts.transpileModule(businessCache, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText,
  {
    exports: businessCacheModule.exports,
    module: businessCacheModule,
    localStorage: {
      getItem: (key) => storedBusinessCache.get(key) ?? null,
      removeItem: (key) => storedBusinessCache.delete(key),
      setItem: (key, value) => storedBusinessCache.set(key, String(value)),
    },
  },
);
const businessCacheApi = businessCacheModule.exports;
businessCacheApi.saveBusinessSnapshot("uid-a", "company-a", "staff-a", [{ id: "job-a", dateKey:"2026-09-10",status:"assigned",menuName:"demo" }], [{ id: "task-a",jobId:"job-a",kind:"report",title:"Report",body:"",priority:"normal" }]);
assert.deepEqual(
  { ...businessCacheApi.loadLastBusinessScope("uid-a") },
  { companyId: "company-a", staffId: "staff-a" },
);
const cachedSnapshot = businessCacheApi.loadBusinessSnapshot("uid-a", "company-a", "staff-a");
assert.equal(JSON.stringify(cachedSnapshot.jobs), JSON.stringify([{ id: "job-a", dateKey:"2026-09-10",status:"assigned",menuName:"demo" }]));
assert.equal(JSON.stringify(cachedSnapshot.tasks), JSON.stringify([{ id: "task-a",jobId:"job-a",kind:"report",title:"Report",body:"",priority:"normal" }]));
assert.equal(businessCacheApi.loadLastBusinessScope("uid-b"), null);
businessCacheApi.clearBusinessSnapshot("uid-a", "company-a", "staff-a");
assert.equal(businessCacheApi.loadBusinessSnapshot("uid-a", "company-a", "staff-a"), null);
assert.equal(businessCacheApi.loadLastBusinessScope("uid-a"), null);

const jobListModule = { exports: {} };
runInNewContext(
  ts.transpileModule(jobList, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText,
  { exports: jobListModule.exports, module: jobListModule },
);
const jobListApi = jobListModule.exports;
const mixedAssignedJobs = [
  { id: "past-old", dateKey: "2026-08-01", status: "assigned" },
  { id: "future-later", dateKey: "2026-08-28", status: "assigned" },
  { id: "cancelled", dateKey: "2026-08-25", status: "assigned", cancelled: true },
  { id: "past-recent", dateKey: "2026-08-23", status: "assigned" },
  { id: "future-next", dateKey: "2026-08-24", status: "assigned" },
  { id: "unassigned", dateKey: "2026-08-26", status: "open" },
];
assert.deepEqual(
  Array.from(jobListApi.orderAssignedJobs(mixedAssignedJobs, "2026-08-24"), (job) => job.id),
  ["future-next", "future-later", "past-recent", "past-old"],
);
assert.equal(jobListApi.nextShiftJob(mixedAssignedJobs, "2026-08-24").id, "future-next");
const splitAssignedJobs = jobListApi.splitAssignedJobs(mixedAssignedJobs, "2026-08-24");
assert.deepEqual(
  Array.from(splitAssignedJobs.upcoming, (job) => job.id),
  ["future-next", "future-later"],
);
assert.deepEqual(
  Array.from(splitAssignedJobs.past, (job) => job.id),
  ["past-recent", "past-old"],
);
assert.deepEqual(
  Array.from(jobListApi.availableOpenJobs([
    { id: "past", dateKey: "2026-08-23", status: "open" },
    { id: "future-later", dateKey: "2026-08-28", status: "open" },
    { id: "future-next", dateKey: "2026-08-24", status: "open" },
    { id: "cancelled", dateKey: "2026-08-25", status: "open", cancelled: true },
    { id: "assigned", dateKey: "2026-08-26", status: "assigned" },
  ], "2026-08-24"), (job) => job.id),
  ["future-next", "future-later"],
);

assert.match(
  app,
  /setCompanyId\(cid\); setStaffId\(sid\);[\s\S]*await loadPrimaryBusinessData\(sid,cid,current\.uid\);[\s\S]*setBusinessDataStatus\("ready"\)/u,
  "Device registration must not delay the startup business read or display.",
);
assert.match(
  app,
  /if\(!user\|\|!companyId\|\|!staffId\|\|!functions\|\|!db\|\|!auth\|\|sessionRevoked\)return;[\s\S]*await registerCurrentDevice\(authVersion\)[\s\S]*if\(await heartbeat\(\)&&isCurrent\(\)\)/u,
  "Start device checking at verified scope and recheck it before refreshing foreground data.",
);
assert.match(
  app,
  /async function registerCurrentDevice\(authLoadVersion=authLoadVersionRef\.current\)[\s\S]*if\(authLoadVersion!==authLoadVersionRef\.current\)return"";[\s\S]*const id=\(r\.data as \{sessionId\?:unknown\}\|null\)\?\.sessionId;[\s\S]*if\(typeof id!=="string"[\s\S]*setDeviceSessionId\(id\)/u,
  "A delayed device registration must not attach an older account session to the current Staff screen.",
);
assert.match(
  app,
  /const authLoadVersionRef=useRef\(0\);[\s\S]*const authLoadVersion=\+\+authLoadVersionRef\.current;[\s\S]*const isCurrentAuthLoad=\(\)=>authLoadVersion===authLoadVersionRef\.current;[\s\S]*const initialToken=await getIdTokenResult\(current\)\.catch\(\(\)=>null\);[\s\S]*if\(!isCurrentAuthLoad\(\)\)return;[\s\S]*const result=await bootstrapPromise;[\s\S]*if\(!isCurrentAuthLoad\(\)\)return;[\s\S]*const loaded=await loadPrimaryBusinessData\(sid,cid,current\.uid\);[\s\S]*if\(!isCurrentAuthLoad\(\)\|\|!loaded\)return;[\s\S]*catch(?:\([^)]*\))?\{[\s\S]*if\(!isCurrentAuthLoad\(\)\)return;[\s\S]*finally\{[\s\S]*if\(isCurrentAuthLoad\(\)\)setBusinessRefreshing\(false\)[\s\S]*async function loadPrimaryBusinessData[\s\S]*const authLoadVersion=authLoadVersionRef\.current;[\s\S]*Promise\.all\(\[pendingJobs,pendingTasks\]\)[\s\S]*if\(authLoadVersion!==authLoadVersionRef\.current\)return false;[\s\S]*setMyJobs\(jobs\);[\s\S]*setTasks\(nextTasks\);[\s\S]*saveBusinessSnapshot/u,
  "Only the latest authentication callback may update business data or loading state.",
);
assert.match(
  app,
  /async function refreshBusinessData\(showFailure:boolean\)[\s\S]*const authLoadVersion=authLoadVersionRef\.current;[\s\S]*const refreshed=await loadPrimaryBusinessData[\s\S]*if\(!refreshed\|\|authLoadVersion!==authLoadVersionRef\.current\)return;[\s\S]*catch(?:\([^)]*\))?\{[\s\S]*if\(authLoadVersion!==authLoadVersionRef\.current\)return;[\s\S]*finally\{[\s\S]*if\(authLoadVersion===authLoadVersionRef\.current\)\{businessRefreshInFlightRef\.current=false;setBusinessRefreshing\(false\);\}[\s\S]*async function refreshPushStatus\(showFailure:boolean\)[\s\S]*const authLoadVersion=authLoadVersionRef\.current;[\s\S]*const enabled=await loadServerPushStatusWithRetry\(functions\);[\s\S]*if\(authLoadVersion!==authLoadVersionRef\.current\)return;[\s\S]*setPushEnabled\(enabled\);[\s\S]*setPushStatusUncertain\(true\)/u,
  "Background business and push refreshes must not update a newer Staff session.",
);
assert.match(
  app,
  /void refreshOpenJobs\(false,cid\)/u,
  "Open jobs must load through the shared background refresh lock after priority home data.",
);
assert.match(
  app,
  /openQuickDiagnostics/u,
  "Staff must provide one-tap diagnostics.",
);
assert.match(
  diagnostics,
  /formatDiagnosticReport/u,
  "Diagnostics must expose a copyable text report.",
);
assert.match(
  push,
  /loadServerPushStatusWithRetry/u,
  "Transient push status failures must retry automatically.",
);
assert.match(
  app,
  /if\(!user\|\|!companyId\|\|!staffId\|\|sessionRevoked\)return;[\s\S]*const isCurrent=\(\)=>active&&authVersion===authLoadVersionRef\.current;[\s\S]*listenForForegroundPush\(payload=>\{[\s\S]*staffForegroundNotice\(payload\.data,scope\)[\s\S]*if\(notice===null\)return false;[\s\S]*\},isCurrent\)\.then\(value=>\{[\s\S]*if\(!isCurrent\(\)\)\{value\?\.\(\);return;\}[\s\S]*unsub=value;[\s\S]*catch\(\(\)=>undefined\);[\s\S]*return\(\)=>\{active=false;unsub\?\.\(\);\};/u,
  "A foreground push listener that finishes after logout must unsubscribe immediately without leaking an unhandled rejection.",
);
assert.match(
  app,
  /const handleRevoked=async\(\)=>\{[\s\S]*if\(isCurrent\(\)\)await logoutRevokedSession\(authVersion,user\.uid,companyId,staffId\);[\s\S]*watchDeviceSession\(deviceSessionId,handleRevoked\)/u,
  "The watched device must use the account-bound revocation path.",
);
assert.match(
  asyncAction,
  /pendingRef\.current = started/u,
  "Async actions must synchronously block duplicate taps.",
);
assert.match(
  asyncAction,
  /const isPending = useCallback\(\(key: string\) => pendingRef\.current\.has\(key\), \[\]\)/u,
  "Cross-action guards must read the synchronous pending ref instead of waiting for a React render.",
);
assert.match(
  app,
  /スタッフとして登録済みのメール[\s\S]*管理者アカウントには確認コードは届きません[\s\S]*adminLoginUrl&&<>[\s\S]*href=\{adminLoginUrl\}[\s\S]*管理者はAdmin画面からGoogleでログイン[\s\S]*placeholder="スタッフのメールアドレス"/u,
  "The Staff login screen must distinguish staff email codes from the staging Admin Google login route.",
);
assert.match(
  app,
  /function isLoginActionPending\(\)\{[\s\S]*isPending\("login"\)\|\|isPending\("login-code"\)[\s\S]*async function requestLogin\(\)\{[\s\S]*email\.trim\(\)\.toLowerCase\(\)[\s\S]*isLoginActionPending\(\)[\s\S]*async function verifyLoginCode\(\)\{[\s\S]*email\.trim\(\)\.toLowerCase\(\)[\s\S]*isLoginActionPending\(\)[\s\S]*<form onSubmit=\{e=>\{e\.preventDefault\(\);void requestLogin\(\);\}\} aria-busy=\{loginActionPending\}>[\s\S]*required disabled=\{loginActionPending\}[\s\S]*<form onSubmit=\{e=>\{e\.preventDefault\(\);void verifyLoginCode\(\);\}\} aria-busy=\{loginActionPending\}>[\s\S]*disabled=\{loginCode\.length!==6\|\|loginActionPending\}/u,
  "Staff email sending and code verification must normalize the address, support keyboard submission, and share one synchronous visible lock.",
);
assert.match(
  app,
  /const hydratedDraftKeyRef=useRef\(""\);[\s\S]*const draftHydratingRef=useRef\(false\);[\s\S]*const skipNextDraftSaveRef=useRef\(false\);[\s\S]*hydratedDraftKeyRef\.current="";[\s\S]*draftHydratingRef\.current=Boolean\(draftKey\);[\s\S]*let active=true;[\s\S]*loadDraftState\(draftKey\)\.then\(\(\{files:draftFiles,legacySubmitted\}\)=>\{[\s\S]*if\(!active\)return;[\s\S]*setFiles\(draftFiles\);[\s\S]*hydratedDraftKeyRef\.current=draftKey;[\s\S]*draftHydratingRef\.current=false;[\s\S]*catch\(\(\)=>\{[\s\S]*if\(!active\)return;[\s\S]*setFiles\(\[\]\);[\s\S]*draftHydratingRef\.current=false;[\s\S]*return\(\)=>\{active=false;\};[\s\S]*if\(!draftKey\|\|draftHydrating\|\|hydratedDraftKeyRef\.current!==draftKey\|\|draftSavePaused\)return;[\s\S]*if\(skipNextDraftSaveRef\.current\)\{skipNextDraftSaveRef\.current=false;return;\}/u,
  "Submission drafts must ignore stale loads, clear stale files on failure, and never save before hydration.",
);
assert.match(
  app,
  /saveDraft\(draftKey,files\)\.catch\(\(\)=>\{\s*if\(active&&hydratedDraftKeyRef\.current===draftKey\)showSubmissionMessage\("下書きを保存できませんでした/u,
  "Draft persistence failures must be handled without an unhandled rejection or a silent data-loss state.",
);
assert.match(
  draftStore,
  /const draftMutations = new Map<string, Promise<void>>\(\);[\s\S]*function enqueueDraftMutation[\s\S]*previous\.catch\(\(\) => undefined\)\.then\(mutation\)[\s\S]*function waitForDraftMutation[\s\S]*await draftMutations\.get\(key\)[\s\S]*export function saveDraft[\s\S]*return enqueueDraftMutation\(key[\s\S]*export async function loadDraftState[\s\S]*await waitForDraftMutation\(key\)[\s\S]*export function clearDraft[\s\S]*return enqueueDraftMutation\(key/u,
  "Draft saves, reads, and clears for one submission must remain ordered so a stale save cannot restore cleared files.",
);
assert.match(
  styles,
  /touch-action:\s*manipulation/u,
  "Touch controls must avoid delayed tap handling.",
);
assert.match(
  styles,
  /\.message\.error/u,
  "Errors must be visually distinct from success messages.",
);
assert.match(
  app,
  /const bootstrapPromise=bootstrap\(\);[\s\S]*const initialToken=await getIdTokenResult\(current\)[\s\S]*const result=await bootstrapPromise;[\s\S]*sessionVerified=true;[\s\S]*restoreCachedBusinessData\(cid,sid\)/u,
  "Startup runs the token lookup alongside server revalidation, and can show cached shifts only after scope verification.",
);
assert.match(
  app,
  /setDeviceSessionId\(""\);\s*setSessionRevoked\(false\);\s*setUser\(current\)/u,
  "Changing the current user must drop the previous device session before revalidation.",
);
assert.match(
  businessCache,
  /saveLastBusinessScope\(uid, companyId, staffId\)[\s\S]*export function clearBusinessSnapshot/u,
  "A verified live snapshot must persist a per-user scope hint for revocation cleanup.",
);
assert.match(
  app,
  /navigator\.share\(\{title:"Lip Knots Crew かんたん診断",text\}\)[\s\S]*await copyDiagnosticText\(text,isCurrent\)/u,
  "Diagnostics must support the iPhone share sheet with copy fallback.",
);
assert.match(
  app,
  /visibilityState==="visible"[\s\S]*refreshBusinessData\(false\)/u,
  "Returning to the app must refresh business data automatically.",
);
assert.match(
  app,
  /navigate\("submit"\);[\s\S]*await Promise\.all/u,
  "Submission navigation must become visible before history requests finish.",
);
assert.match(
  app,
  /const parallel=uploads\.some\(\(\{target,file\}\)=>target\.uploadRequired&&file\.size>=10\*1024\*1024\)\?1:UPLOAD_CONCURRENCY;\s*await runWithConcurrency\(uploads,parallel/u,
  "Multiple submission files must upload with bounded concurrency.",
);
const uploadStart = app.indexOf("  async function uploadSubmission(){");
const uploadEnd = app.indexOf("  async function retryDraftCleanup(){", uploadStart);
assert.ok(uploadStart >= 0 && uploadEnd > uploadStart, "The upload handler must remain inspectable.");
const uploadHandler = app.slice(uploadStart, uploadEnd);
const receiptBeforeTransfer = /^\s*const data=await readSubmissionUploadReceipt\(r\.data,request,matchesDisplayed,files\.length,\{companyId,staffId,uid:user\?\.uid\}\);\s*if\(!isCurrentUpload\(\)\)return;\s*const uploads=data\.files\.flatMap\([^\n]*\);[\s\S]*await runWithConcurrency\(uploads,parallel,/mu;
assert.match(uploadHandler, receiptBeforeTransfer, "Await the staff-scoped receipt and recheck the active session before constructing upload targets.");
const receiptBoundaryMutants = [
  ["const data=await readSubmissionUploadReceipt", "const data=readSubmissionUploadReceipt"],
  [",uid:user?.uid", ""],
  ["if(!isCurrentUpload())return;\n        const uploads=data.files", "const uploads=data.files"],
  ["const uploads=data.files.flatMap", "const uploads=other.files.flatMap"],
];
for (const [trusted, weakened] of receiptBoundaryMutants) {
  assert.ok(uploadHandler.includes(trusted), trusted);
  assert.doesNotMatch(uploadHandler.replace(trusted, weakened), receiptBeforeTransfer, weakened);
}
console.log("Upload receipt guard: awaiting, identity binding, session recheck and verified targets.");
assert.match(
  attemptStore,
  /receipt\.files\.length\s*!==\s*fileCount/u,
  "Uploads must stop if the server does not return one destination per selected file.",
);
assert.doesNotMatch(
  app,
  /window\.confirm\(`\$\{typeLabel\}/u,
  "The explicit submission checkbox must not be followed by a duplicate confirmation dialog.",
);
assert.match(
  businessCache,
  /BUSINESS_CACHE_MAX_AGE_MS = 12 \* 60 \* 60 \* 1000/u,
  "Cached business data must expire within a bounded period.",
);
assert.match(
  businessCache,
  /clearBusinessSnapshot/u,
  "Business cache must support removal during logout.",
);
assert.match(
  app,
  /setHomeDisplayMs\(Math\.round\(performance\.now\(\)-loadStarted\)\)[\s\S]*setHomeLoadedFromCache\(true\)/u,
  "Cached home content must record its actual visible-ready time.",
);
assert.match(
  app,
  /rememberedScope&&\(rememberedScope\.companyId!==cid\|\|rememberedScope\.staffId!==sid\)[\s\S]*clearBusinessSnapshot\(current\.uid,rememberedScope\.companyId,rememberedScope\.staffId\)/u,
  "A changed authoritative staff scope must remove and hide the stale cached scope.",
);
assert.match(
  app,
  /if\(restoredCachedData&&sessionVerified\)[\s\S]*if\(restoredScope\)clearBusinessSnapshot/u,
  "Unverified cached data must be cleared when session revalidation fails.",
);
assert.match(
  app,
  /if\(!restoredCachedData\)setHomeDisplayMs\(refreshedInMs\);[\s\S]*setBusinessRefreshMs\(refreshedInMs\)/u,
  "Background refresh timing must not overwrite cached home display timing.",
);
assert.match(
  diagnostics,
  /label: "最新情報の更新"[\s\S]*ホーム表示を止めずに更新/u,
  "Diagnostics must distinguish visible home speed from background freshness.",
);
assert.match(
  auth,
  /const refreshToken = !customClaimsMatch\(user\.customClaims, claims\)/u,
  "Returning staff sessions must skip an unnecessary ID-token refresh when claims are unchanged.",
);
assert.match(
  auth,
  /const claims = await db\.runTransaction\(async \(tx\) => \{[\s\S]*await tx\.get\(db\.collection\("emailIndex"\)\.doc\(normalizedEmailHash\)\)[\s\S]*Promise\.all\(\[tx\.get\(profileRef\), tx\.get\(identityRef\)\]\)[\s\S]*tx\.set\(profileRef,[\s\S]*tx\.set\(identityRef,[\s\S]*\}\);\s*const refreshToken/u,
  "Staff login profile and identity writes must be committed together after the live checks.",
);
assert.match(
  concurrency,
  /Promise\.allSettled\(workers\)/u,
  "Upload actions must stay pending until every active worker has settled.",
);
assert.match(
  styles,
  /\.history-loading/u,
  "Submission history must expose a non-blocking loading state.",
);
assert.match(
  app,
  /account-menu-toggle[\s\S]*aria-controls="account-menu"/u,
  "Mobile account actions must collapse behind one clear menu control.",
);
assert.match(
  app,
  /if\(!message\|\|messageTone\(message\)!=="success"\)return;[\s\S]*setTimeout[\s\S]*6000/u,
  "Successful notices must clear automatically without hiding errors or working states.",
);
assert.match(
  app,
  /confirm\("この端末からログアウトしますか？"\)/u,
  "The compact account menu must protect against accidental logout.",
);
assert.match(
  app,
  /async function requestLogout\(\)\{[\s\S]*isPending\("logout"\)[\s\S]*setMessage\("ログアウト処理中です…"\);[\s\S]*await run\("logout",logoutCurrentUser,\{setMessage:\(\)=>\{if\(authVersion===authLoadVersionRef\.current\)setMessage\("ログアウトできませんでした。もう一度「ログアウト」を押してください。"\);\}\}\)[\s\S]*logout-button[\s\S]*aria-disabled=\{isPending\("logout"\)\|\|deviceActionPending\}[\s\S]*aria-busy=\{isPending\("logout"\)\}[\s\S]*ログアウト中…/u,
  "Confirmed Staff logout must show progress, block repeat actions, and keep retry context on failure.",
);
assert.match(
  app,
  /showDevices&&<section className="panel device-panel" aria-busy=\{deviceActionPending\}>[\s\S]*showDiagnostics&&/u,
  "Device management must render near the top instead of below the active screen.",
);
assert.match(
  styles,
  /\.account-menu-actions \{ display:grid;/u,
  "The compact account menu must have explicit mobile-friendly styling.",
);
assert.match(
  styles,
  /\.message-dismiss \{ min-height:34px;/u,
  "Dismissible notices must keep a touch-friendly close control.",
);
assert.match(
  app,
  /自動で再確認\|前回の業務データ\|一時的に混み合/u,
  "Recoverable stale-data and retry notices must use a warning tone instead of false success.",
);
assert.match(
  styles,
  /\.message\.warning/u,
  "Recoverable warnings must be visually distinct from success and failure.",
);
assert.match(
  app,
  /submission-destination[\s\S]*value=\{selectedAssignedJob\.id\}[\s\S]*changeSubmissionJob/u,
  "Submission must keep the selected shift visible and changeable in place.",
);
assert.match(
  app,
  /submission-type-picker[\s\S]*aria-label="提出種類"[\s\S]*aria-pressed=\{submissionType==="sales_floor"\}/u,
  "Submission type must be switchable without returning to the shift screen.",
);
assert.match(
  app,
  /discardFilesBeforeContextChange\("選択中のファイルを外して提出先を変更しますか？"\)/u,
  "Changing the destination must protect selected files from accidental loss.",
);
assert.match(
  app,
  /function removeSubmissionFile[\s\S]*filter\(file=>fileStateKey\(file\)!==targetKey\)/u,
  "A mistaken file must be removable without reopening the picker.",
);
assert.match(
  app,
  /e\.currentTarget\.value=""/u,
  "The file picker must allow the same file to be selected again after removal.",
);
assert.match(
  styles,
  /\.file-remove \{ flex:0 0 auto;/u,
  "File removal must expose a dedicated touch-friendly control.",
);
assert.match(
  app,
  /function SelectedSubmissionFile[\s\S]*URL\.createObjectURL\([\s\S]*?\)[\s\S]*URL\.revokeObjectURL\(url\)/u,
  "Selected image previews must release temporary browser URLs after use.",
);
assert.match(
  app,
  /alt=\{`\$\{file\.name\}の送信前確認`\}/u,
  "Selected image previews must identify the file for assistive technology.",
);
assert.match(
  app,
  /isPdf\?"PDF":"FILE"/u,
  "Non-image selections must show a clear PDF or file marker.",
);
assert.match(
  app,
  /formatFileSize\(file\.size\)/u,
  "Selected files must show their size before upload.",
);
assert.match(
  styles,
  /\.selected-file-preview \{ width:72px; height:72px;/u,
  "Selected file previews must have a stable touch-screen layout.",
);
assert.match(
  app,
  /title="今後の確定シフトはありません"[\s\S]*action="募集中の案件を見る"[\s\S]*navigate\("jobs"\)/u,
  "A user without an upcoming confirmed shift must have a direct path to open jobs.",
);
assert.match(
  app,
  /title="提出できる確定シフトはありません"[\s\S]*action="募集中の案件を見る"/u,
  "Submission must not send a user without shifts into an empty shift screen.",
);
assert.match(
  app,
  /aria-expanded=\{expanded\}[\s\S]*詳細を閉じる[\s\S]*詳細を見る/u,
  "Open-job details must stay visible in the card until the user closes them.",
);
assert.doesNotMatch(
  app,
  /setMessage\(`\$\{job\.storeName\} \/ \$\{job\.makerName\} \/ \$\{job\.workTime\}`\)/u,
  "Job details must not be shown only in a temporary global notice.",
);
assert.match(
  styles,
  /\.empty-action \{ display:grid;[\s\S]*\.empty-action button \{ width:100%;/u,
  "Empty-state actions must remain prominent and touch friendly on mobile.",
);
assert.match(
  app,
  /async function refreshOpenJobs\(showConfirmation=true,cid=companyId\)[\s\S]*(?:await loadOpenJobs\(cid\)|const pending=loadOpenJobs\(cid\);[\s\S]*?await pending)[\s\S]*募集中の案件を最新情報に更新しました/u,
  "Open jobs must support a one-tap refresh without reloading the whole app.",
);
assert.match(
  app,
  /title="現在募集中の案件はありません"[\s\S]*action="最新情報を確認"[\s\S]*secondaryAction="ホームへ戻る"/u,
  "An empty open-jobs screen must offer both refresh and a safe route home.",
);
assert.match(
  styles,
  /\.empty-action-actions \{ display:grid; width:100%; gap:8px; \}/u,
  "Multiple empty-state actions must keep a stable full-width mobile layout.",
);
assert.match(
  app,
  /capture="environment"[\s\S]*addSubmissionFiles/u,
  "Mobile staff must be able to open the rear camera directly.",
);
assert.match(
  app,
  /file-picker-button library[\s\S]*multiple=\{!singleFileResubmission\}[\s\S]*accept="image\/\*,\.pdf"/u,
  "Photo-library and PDF selection must stay separate from direct camera capture.",
);
assert.match(
  app,
  /const single=Boolean\(requestId&&resubmissionDetail\?\.request\.scope!=="submission"\);[\s\S]*const base=single\?\[\]:files;[\s\S]*const next=\[\.\.\.base,\.\.\.additions\]/u,
  "Normal submission picks must append without discarding files already selected.",
);
assert.match(
  app,
  /const seen=new Set\(base\.map\(fileStateKey\)\)[\s\S]*seen\.has\(key\)/u,
  "Repeated camera or library picks must not duplicate the same file.",
);
assert.match(
  app,
  /MAX_SUBMISSION_FILE_SIZE=50\*1024\*1024[\s\S]*file\.size<=MAX_SUBMISSION_FILE_SIZE/u,
  "Oversized files must be rejected before any upload session is created.",
);
assert.match(
  styles,
  /\.file-picker-button \{ min-height:54px;[\s\S]*touch-action:manipulation/u,
  "Camera and library controls must remain large and responsive on touch screens.",
);
assert.match(
  app,
  /className=\{`panel push-panel \$\{pushEnabled&&!pushStatusUncertain&&currentPushPermission\(\)==="granted"\?"enabled":""\}`\}/u,
  "An enabled push panel must switch to the compact daily-use layout.",
);
assert.match(
  styles,
  /\.push-summary-actions \{ display:flex; align-items:center; gap:8px; \}[\s\S]*\.push-settings-toggle \{ min-height:38px;[\s\S]*\.push-panel\.enabled \{ padding:12px 16px; \}/u,
  "Enabled push status and its settings control must fit in one compact row.",
);
assert.match(
  app,
  /pushEnabled&&<button className="ghost push-settings-toggle" aria-expanded=\{showPushActions\} aria-controls="push-enabled-actions"[\s\S]*showPushActions&&<div id="push-enabled-actions" className="push-actions">/u,
  "Daily notification controls must stay collapsed until the user opens settings.",
);
assert.match(
  app,
  /id="push-enabled-actions"[\s\S]*通知テスト[\s\S]*通知OFF/u,
  "Collapsed notification settings must preserve both test and disable actions.",
);
assert.match(
  app,
  /useEffect\(\(\)=>\{ if\(!pushEnabled\)setShowPushActions\(false\); \},\[pushEnabled\]\)/u,
  "Notification settings must close when notifications become disabled.",
);
assert.match(
  app,
  /async function runPushAction\(action:PushAction,task:\(isCurrent:\(\)=>boolean\)=>Promise<void>\)\{[\s\S]*run\("push-action:"\+version[\s\S]*setPendingPushAction\(action\)[\s\S]*aria-busy=\{pushActionPending\}[\s\S]*push-settings-toggle[\s\S]*disabled=\{pushActionPending\}[\s\S]*通知テスト[\s\S]*disabled=\{pushActionPending\}[\s\S]*通知OFF/u,
  "Notification enable, test, disable, and settings controls must share one exclusive pending action.",
);
assert.match(
  app,
  /tasks\.length\?<>[\s\S]*?<p>\{taskSummary\}<\/p>[\s\S]*className="task-clear" role="status"[\s\S]*新しい対応が届くと、ここに表示されます/u,
  "A completed day must use one compact, non-duplicated status instead of two empty messages.",
);
assert.match(
  styles,
  /\.task-clear \{ display:flex;[\s\S]*\.compact-heading \{ flex-direction:row; justify-content:space-between; align-items:center; \}/u,
  "Home status and freshness must remain compact and scannable on mobile.",
);
assert.match(
  app,
  /nextShift\?<article[\s\S]*className="home-shift-empty"[\s\S]*確定シフトはありません[\s\S]*募集案件を見る/u,
  "A home screen without an assigned shift must keep one direct route to open jobs.",
);
assert.doesNotMatch(
  app,
  /body="募集中の案件があれば、このまま確認して応募できます。"/u,
  "The home screen must not reserve a full explanatory card when no shift is assigned.",
);
assert.match(
  styles,
  /\.home-shift-empty \{ display:grid; grid-template-columns:minmax\(0,1fr\) auto; align-items:center;[\s\S]*\.home-shift-empty button \{ min-width:132px; \}/u,
  "The empty next-shift state must remain compact while preserving a clear touch target.",
);
assert.match(
  jobList,
  /function nextShiftJob[\s\S]*orderAssignedJobs\(jobs, today\)[\s\S]*isUpcomingJob\(job, today\)/u,
  "The home screen must choose the earliest assigned shift from today onward.",
);
assert.match(
  app,
  /const nextShift=nextShiftJob\(myJobs,businessDate\);[\s\S]*<h2>次回シフト<\/h2>[\s\S]*nextShift\?<article[\s\S]*openShiftJob\(nextShift(?:\)|,)/u,
  "The next-shift card must not follow an older shift selected elsewhere in the app.",
);
assert.match(
  jobList,
  /job\.status === "assigned" && job\.cancelled !== true/u,
  "Cancelled or unassigned jobs must not appear as confirmed staff shifts.",
);
assert.match(
  app,
  /const jobs=orderAssignedJobs\(snapshot\.jobs\);[\s\S]*setMyJobs\(jobs\)[\s\S]*return orderAssignedJobs\(\[\.\.\.upcoming\.docs\.slice\(0,300\),\.\.\.history\.docs\.slice\(0,50\)\]\.map/u,
  "Both cached and live staff shift lists must apply the same daily-use ordering and assignment filter.",
);

assert.match(
  app,
  /where\("status","==","open"\),where\("dateKey",">=",today\),orderBy\("dateKey","asc"\)/u,
  "Open jobs must exclude dates before today at the database query boundary.",
);

assert.match(
  app,
  /const rows=snap\.docs\.slice\(0,100\);[\s\S]*const values=availableOpenJobs\(rows\.map/u,
  "Open jobs must remove cancelled or stale records before rendering.",
);

assert.match(
  app,
  /useMemo\(\(\)=>splitAssignedJobs\(myJobs,businessDate\),\[myJobs,businessDate\]\)/u,
  "The shift screen must derive upcoming and past lists from the same ordered assigned-job source.",
);

assert.match(
  app,
  /これからのシフト[\s\S]*ShiftJobCards jobs=\{upcomingShifts\}[\s\S]*className="secondary past-shifts-toggle" aria-expanded=\{showPastShifts\} aria-controls="past-shifts-list"[\s\S]*過去のシフトを見る/u,
  "Upcoming shifts must stay first while past shifts remain behind one accessible toggle.",
);

assert.match(
  app,
  /\(showPastShifts\|\|!upcomingShifts\.length\)&&<div id="past-shifts-list"/u,
  "Past shifts must remain directly visible when no upcoming shift exists.",
);

assert.match(
  app,
  /function togglePastShifts\(\)\{[\s\S]*if\(showPastShifts&&selectedJob&&upcomingShifts\.length&&pastShifts\.some[\s\S]*setSelectedJob\(upcomingShifts\[0\]\)/u,
  "Closing past shifts must return hidden selection to the nearest upcoming shift.",
);

assert.match(
  styles,
  /\.shift-list-heading \{ display:flex;[\s\S]*\.past-shifts-toggle \{ width:100%; \}[\s\S]*\.past-shift-grid \{ margin-top:12px; \}/u,
  "Shift grouping and history controls must keep a full-width touch-friendly mobile layout.",
);

assert.match(
  app,
  /function navigate\(next:View\)\{[\s\S]*setView\(next\);[\s\S]*window\.scrollTo\(\{top:0,left:0,behavior:"auto"\}\)/u,
  "Every Staff screen change must return the mobile viewport to the new screen heading.",
);

assert.match(
  app,
  /function navigate\(next:View\)\{[\s\S]*setShowAccountMenu\(false\);[\s\S]*setShowDevices\(false\);[\s\S]*closeDiagnostics\(\);[\s\S]*setView\(next\)/u,
  "Staff navigation must dismiss global utility panels before showing the selected screen.",
);

assert.match(
  app,
  /async function openQuickDiagnostics\(\)\{[\s\S]*setShowAccountMenu\(false\);[\s\S]*setShowDevices\(false\);[\s\S]*setShowDiagnostics\(true\);[\s\S]*function toggleAccountMenu\(\)\{[\s\S]*setShowAccountMenu\(opening\);[\s\S]*if\(opening\)\{[\s\S]*setShowDevices\(false\);[\s\S]*closeDiagnostics\(\);[\s\S]*async function loadDevices\(\)\{[\s\S]*setShowAccountMenu\(false\);[\s\S]*closeDiagnostics\(\);[\s\S]*onClick=\{toggleAccountMenu\}/u,
  "Staff utility switches must keep the account menu, device manager, and diagnostics mutually exclusive.",
);

assert.match(
  app,
  /async function loadDevices\(\)\{[\s\S]*setShowDevices\(true\);[\s\S]*await run\("device-action"[\s\S]*aria-busy=\{deviceActionPending\}[\s\S]*role="status">端末情報を読み込んでいます…[\s\S]*title="端末情報がありません"[\s\S]*onAction=\{\(\)=>void loadDevices\(\)\}/u,
  "Staff device management must open immediately and keep loading and retry feedback inside the panel.",
);

assert.match(
  app,
  /async function revokeDevice\(id:string\)\{[\s\S]*await run\("device-action"[\s\S]*confirm\(confirmation\)[\s\S]*setPendingDeviceId\(id\)[\s\S]*await fetchDevices\(authLoadVersion\)[\s\S]*finally\{if\(isCurrentAction\(\)\)setPendingDeviceId\(""\);\}[\s\S]*deviceActionPending&&!pendingDeviceId[\s\S]*disabled=\{device\.active===false\|\|deviceActionPending\}[\s\S]*pendingDeviceId===device\.id\?"ログアウト中…"/u,
  "Device loading and logout must share one exclusive action while preserving per-device progress.",
);

assert.match(
  app,
  /async function apply\(job:Job\)\{[\s\S]*await run\("apply-action"[\s\S]*setPendingApplicationJobId\(job\.id\)[\s\S]*finally\{if\(isCurrentAction\(\)\)setPendingApplicationJobId\(""\);\}[\s\S]*aria-busy=\{applicationPending\|\|openJobsRefreshing\|\|openJobsStatus==="loading"\}[\s\S]*disabled=\{applicationPending\|\|openJobsRefreshing\}[\s\S]*pendingApplicationJobId===job\.id\?"応募中…"/u,
  "Staff job applications must share one exclusive action while keeping the selected job visibly in progress.",
);

assert.match(
  app,
  /async function refreshOpenJobs\(showConfirmation=true,cid=companyId\)\{[\s\S]*if\(isPending\("open-jobs-refresh"\)\)return;[\s\S]*await run\("open-jobs-refresh"[\s\S]*(?:await loadOpenJobs\(cid\)|const pending=loadOpenJobs\(cid\);[\s\S]*?await pending)[\s\S]*const openJobsRefreshing=isPending\("open-jobs-refresh"\);[\s\S]*view==="jobs"&&<section className="crew-vacancies" aria-busy=\{applicationPending\|\|openJobsRefreshing\|\|openJobsStatus==="loading"\}/u,
  "Open-job refreshes must synchronously reject duplicate taps and expose their loading state to the jobs screen.",
);

assert.match(
  app,
  /const openJobsLoadVersionRef=useRef\(0\);[\s\S]*openJobsLoadVersionRef\.current\+=1;[\s\S]*async function loadOpenJobs\(cid=companyId\):Promise<boolean>\{[\s\S]*const loadVersion=\+\+openJobsLoadVersionRef\.current;[\s\S]*const isLatestLoad=\(\)=>loadVersion===openJobsLoadVersionRef\.current;[\s\S]*if\(!isLatestLoad\(\)\)return false;[\s\S]*if\(openJobsStatus!=="idle"\)void refreshOpenJobs\(false,companyId\);[\s\S]*async function apply\(job:Job\)[\s\S]*await loadOpenJobs\(\)/u,
  "Only the latest open-job request may update the screen, while account changes invalidate stale loads and application refreshes supersede them.",
);

assert.match(
  app,
  /async function submitPreContact\(\)\{[\s\S]*run\("shift-action"[\s\S]*setPendingShiftAction\("preContact"\)[\s\S]*async function markPrinted\(item:NetPrintItem\)\{[\s\S]*run\("shift-action"[\s\S]*setPendingShiftAction\(`print-\$\{item\.id\}`\)[\s\S]*async function setClientSubmitted\(value:boolean\)\{[\s\S]*run\("shift-action"[\s\S]*setPendingShiftAction\("clientSubmitted"\)[\s\S]*const shiftActionPending=isPending\("shift-action"\)[\s\S]*aria-busy=\{shiftActionPending\|\|submissionContextPending\|\|draftHydrating\}[\s\S]*pendingShiftAction==="preContact"\?"送信中…"[\s\S]*pendingShiftAction===`print-\$\{item\.id\}`\?"反映中…"[\s\S]*pendingShiftAction==="clientSubmitted"\?"更新中…"/u,
  "Staff shift mutations must share one exclusive action while preserving target-specific progress.",
);

assert.match(
  app,
  /function isSubmissionActionPending\(\)\{[\s\S]*draftHydratingRef\.current\|\|isPending\("submission-refresh"\)\|\|isPending\("shift-action"\)\|\|isPending\("submission-context"\)\|\|isPending\("submission-files"\)\|\|isPending\("task-job"\)\|\|isPending\("uploadSubmission"\)\|\|isPending\("draft-cleanup"\)\|\|processingSubmission[\s\S]*function removeSubmissionFile\(target:File\)\{[\s\S]*if\(isSubmissionActionPending\(\)\)return;[\s\S]*function addSubmissionFiles\(selected:File\[\]\)\{[\s\S]*if\(isSubmissionActionPending\(\)\|\|resubmissionSendBlocked\)return;[\s\S]*async function clearSubmissionFiles\(\)\{[\s\S]*if\(isSubmissionActionPending\(\)\)return;/u,
  "Submission file mutations must synchronously stop while draft hydration or another submission action is active.",
);

assert.match(
  app,
  /const submissionEditPending=isSubmissionActionPending\(\);[\s\S]*submission-panel \$\{submissionType\}`\} aria-busy=\{submissionEditPending\}[\s\S]*setClientSubmitted[\s\S]*aria-disabled=\{submissionEditPending\|\|Boolean\(submissionReadiness\)\}[\s\S]*type="file"[\s\S]*disabled=\{submissionEditPending\|\|resubmissionSendBlocked\}[\s\S]*すべて解除[\s\S]*disabled=\{submissionEditPending\}[\s\S]*type="checkbox" checked=\{submissionConfirmed\} disabled=\{submissionEditPending\|\|resubmissionSendBlocked\}/u,
  "Client-submission updates, context, file pickers, removal, confirmation, and send controls must share one visible edit lock.",
);

assert.match(
  app,
  /async function setClientSubmitted\(value:boolean\)\{[\s\S]*isSubmissionActionPending\(\)[\s\S]*async function uploadSubmission\(\)\{[\s\S]*isSubmissionActionPending\(\)[\s\S]*async function prepareSubmission[\s\S]*hydratedDraftKeyRef\.current!==nextDraftKey[\s\S]*draftHydratingRef\.current=true[\s\S]*async function startSubmission[\s\S]*isSubmissionActionPending\(\)[\s\S]*run\("submission-context"[\s\S]*discardFilesBeforeContextChange[\s\S]*prepareSubmission\(type,job,req\)[\s\S]*async function chooseSubmission[\s\S]*startSubmission\(type,assignedJob,req\)/u,
  "Shift updates, routing, draft hydration, and submission work must share one synchronous cross-action guard.",
);

assert.match(
  app,
  /shift-detail[\s\S]*aria-busy=\{shiftActionPending\|\|submissionContextPending\|\|draftHydrating\}[\s\S]*className="submission-actions"[\s\S]*disabled=\{submissionEditPending\}[\s\S]*disabled=\{submissionEditPending\}/u,
  "Shift submission entry points must visibly lock while the selected draft is still hydrating.",
);

assert.match(
  app,
  /async function clearSubmissionFiles\(\)\{[\s\S]*await run\("submission-files"[\s\S]*await clearDraft\(draftKey\)[\s\S]*aria-busy=\{isPending\("submission-files"\)\}[\s\S]*isPending\("submission-files"\)\?"解除中…":"すべて解除"/u,
  "Clearing all submission files must block duplicate taps and keep visible progress until the saved draft is removed.",
);

assert.match(
  app,
  /const submissionProcessingVersionRef=useRef\(0\);[\s\S]*submissionProcessingVersionRef\.current\+=1;[\s\S]*setProcessingSubmission\(false\);[\s\S]*async function pollSubmissionProcessing[\s\S]*const processingVersion=\+\+submissionProcessingVersionRef\.current;[\s\S]*const contextVersion=submissionContextVersionRef\.current;[\s\S]*const ownsProcessing=\(\)=>authLoadVersion===authLoadVersionRef\.current&&processingVersion===submissionProcessingVersionRef\.current;[\s\S]*const isCurrentProcessing=\(\)=>ownsProcessing\(\)&&contextVersion===submissionContextVersionRef\.current;[\s\S]*if\(!isCurrentProcessing\(\)\)return;[\s\S]*loadSubmissionHistory\(jobId,type,authLoadVersion\)[\s\S]*refreshSelectedJob\(jobId,authLoadVersion\)[\s\S]*catch\{[\s\S]*if\(isCurrentProcessing\(\)\)showSubmissionMessage\("提出状況を確認できませんでした。[\s\S]*finally\{[\s\S]*if\(ownsProcessing\(\)\)setProcessingSubmission\(false\)/u,
  "Submission completion polling must stop at an account or context change, suppress stale failures, and release only its own session lock.",
);

assert.match(
  app,
  /async function uploadSubmission\(\)[\s\S]*const authLoadVersion=authLoadVersionRef\.current;[\s\S]*const isCurrentUpload=\(\)=>authLoadVersion===authLoadVersionRef\.current&&\s*submissionConfirmationContextRef\.current===submissionConfirmationContext;[\s\S]*createUploadSession[\s\S]*if\(!isCurrentUpload\(\)\)return;[\s\S]*state_changed[\s\S]*if\(isCurrentUpload\(\)\)setUploadState[\s\S]*if\(!isCurrentUpload\(\)\)return;[\s\S]*await finishSubmittedDraft\([^\n]+?,isCurrentUpload,clearSubmissionAttempt\);[\s\S]*if\(!isCurrentUpload\(\)\)return;[\s\S]*setMessage:value=>\{if\(isCurrentUpload\(\)\)showSubmissionMessage\(value\);\}[\s\S]*catch\{return;\}/u,
  "Submission preparation, progress, completion, and errors must remain pinned to the account that started the upload.",
);

assert.match(
  app,
  /submissionProcessingVersionRef\.current\+=1;[\s\S]*setProcessingSubmission\(false\);[\s\S]*setPendingApplicationJobId\(""\);[\s\S]*setPendingShiftAction\(""\);/u,
  "Every account change must immediately clear visible application, shift, and submission progress from the previous session.",
);

assert.match(
  app,
  /async function apply\(job:Job\)\{[\s\S]*const isCurrentAction=\(\)=>authLoadVersion===authLoadVersionRef\.current;[\s\S]*applyToJob[\s\S]*if\(!isCurrentAction\(\)\)return;[\s\S]*async function submitPreContact\(\)[\s\S]*const isCurrentAction=\(\)=>authLoadVersion===authLoadVersionRef\.current;[\s\S]*submitPreContact[\s\S]*if\(!isCurrentAction\(\)\)return;[\s\S]*refreshSelectedJob\(jobId,authLoadVersion\)[\s\S]*async function markPrinted[\s\S]*const isCurrentAction=\(\)=>authLoadVersion===authLoadVersionRef\.current;[\s\S]*markNetPrintPrinted[\s\S]*if\(!isCurrentAction\(\)\)return;[\s\S]*async function setClientSubmitted[\s\S]*const isCurrentAction=\(\)=>authLoadVersion===authLoadVersionRef\.current;[\s\S]*setSalesFloorClientSubmitted[\s\S]*if\(!isCurrentAction\(\)\)return;[\s\S]*catch\{[\s\S]*if\(!isCurrentAction\(\)\)return;[\s\S]*setSelectedJob\(current=>current===optimistic\?previous:current\)/u,
  "Job applications and all shift mutations must suppress stale success, refresh, failure, and optimistic rollback after an account change.",
);

assert.match(
  app,
  /async function refreshSelectedJob\(jobId:string,authLoadVersion=authLoadVersionRef\.current\):Promise<boolean>[\s\S]*authLoadVersion!==authLoadVersionRef\.current[\s\S]*async function loadSubmissionHistory\(jobId:string,type:SubmissionType,authLoadVersion=authLoadVersionRef\.current\):Promise<boolean>[\s\S]*authLoadVersion!==authLoadVersionRef\.current[\s\S]*async function loadResubmissionDetail\(id:string,authLoadVersion=authLoadVersionRef\.current,expectedJobId=selectedJob\?\.id,expectedType:SubmissionType=submissionType\):Promise<boolean>[\s\S]*authLoadVersion!==authLoadVersionRef\.current/u,
  "Submission completion refreshes must not write an older account's job, history, or resubmission detail into a newer session.",
);

assert.equal(
  app.match(/setView\(/gu)?.length,
  2,
  "Only the account reset and normal navigation may change Staff views.",
);
assert.match(app, /onAuthStateChanged\(auth,async current=>\{[\s\S]*if\(firebaseConfigured\)\{\s*setView\("home"\);\s*window\.scrollTo\(\{top:0,left:0,behavior:"auto"\}\);/u,
  "Account reset must go back to the top of Home while preserving the incoming notification route for the newly verified account.");

assert.match(
  app,
  /className=\{view===id\?"active":""\} aria-current=\{view===id\?"page":undefined\} onClick=\{\(\)=>navigate\(id\)\}/u,
  "The bottom navigation must identify the current page and keep re-tap scroll-to-top behavior.",
);

// Execute the real handlers with delayed responses and an account switch.
const deviceHandlers=app.slice(app.indexOf("  async function fetchDevices("),app.indexOf("  async function runPushAction("));
for(const switchAt of ["none","list","revoke","refresh","failure"]){
  const version={current:1};
  const events=[];
  const scope={
    authLoadVersionRef:version,firebaseConfigured:true,functions:{},
    devices:[{id:"current"}],deviceSessionId:"current",isCurrentDevice:()=>switchAt!=="refresh",
    confirm:()=>true,setDevices:()=>events.push("devices"),setDeviceListUncertain:()=>{},
    setPendingDeviceId:value=>events.push(`pending:${value}`),
    setMessage:()=>events.push("message"),setShowAccountMenu:()=>{},
    setShowDiagnostics:()=>{},closeDiagnostics:()=>{},setShowDevices:()=>{},
    user:{uid:"synthetic"},companyId:"company",staffId:"staff",logoutRevokedSession:async()=>events.push("logout"),
    run:async(_key,action,options)=>{try{await action();}catch(error){options.setMessage(error.message);throw error;}},
    httpsCallable:(_functions,name)=>async()=>{
      if((name==="listMyDevices"&&(switchAt==="list"||switchAt==="refresh"))||
         (name==="revokeMyDevice"&&(switchAt==="revoke"||switchAt==="failure")))version.current++;
      if(switchAt==="failure")throw new Error("Delayed failure from old account");
      return name==="revokeMyDevice"?{data:{revoked:true}}:{data:{devices:[]}};
    },
  };
  runInNewContext(ts.transpileModule(deviceHandlers,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText,scope);
  if(switchAt==="list"){
    await scope.loadDevices();
    assert.deepEqual(events,[],"A stale device list must not update the new account.");
  }else{
    await scope.revokeDevice("current");
    assert.deepEqual(events,switchAt==="none"?["pending:current","logout","message","pending:"]:["pending:current"],
      `Device revocation must isolate the originating session (${switchAt}).`);
  }
}
assert.match(app, /isSubmissionActionPending\(\)\|\|draftReloadBlocked\(draftKey,submissionFilesRef\.current\)[\s\S]*addEventListener\("lkc-pwa-reload",preventUnsafeReload\)/u,
  "App updates must protect the current draft context and in-progress submission.");
assert.match(draftStore, /await tx\(db, "readwrite", store => store\.put\(records, storageKey\)\);\s*bindDraftSelection\(files, key, storageKey, records\);/u,
  "Only a committed draft write can make a changed selection reloadable.");
assert.match(updatePrompt, /if\(updateBlocked\(\)\)return;[\s\S]*postMessage\(\{type:"SKIP_WAITING"\}\)[\s\S]*if\(updateBlocked\(\)\)return;[\s\S]*window\.location\.reload\(\)/u,
  "The update prompt must check work before activation and once more immediately before reload.");
console.log("Staff UX, performance and update-protection checks passed.");
