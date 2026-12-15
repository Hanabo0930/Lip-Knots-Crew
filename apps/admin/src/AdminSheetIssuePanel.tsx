import ManualSourceTransferReview from "./ManualSourceTransferReview";
import ManualNameUpEntry from "./ManualNameUpEntry";
import type {ManualNameUpPorts} from "./manual-nameup";
import type {ManualSourceTransferConfirmation} from "./manual-source-transfer";
import SheetWriteReviewEntry from "./SheetWriteReviewEntry";
export type SheetWriteIssue = {
 id:string;jobId:string;operation:string;status:string;errorType:string;errorMessage:string;attempts:number;canRetry:boolean;
 sourceCancellation?:boolean;canReconcile?:boolean;writeVerificationRequired?:boolean;sourceWriteVerified?:false;acknowledgedAt?:string|null;acknowledgedNote?:string;
 manualSourceStaffName?:string;manualCanonicalStaffName?:string;
 manualSourcePending?:boolean;manualObservationHash?:string|null;manualExpectedJobRevision?:number|null;manualExpectedSourceRevision?:string|null;
 suggestedPayOffer?:{dailyWageJPY:number;travelExpenses:"全額支給";communicationExpenses:"全額支給"}|null;
 manualTransferPending?:boolean;canSelectMonthlyTransfer?:boolean;manualTransferReviewKey?:string|null;
 desiredUpdates:Record<string,unknown>;beforeValues:Record<string,unknown>;
 job:null|{workDate:string;storeName:string;assignedStaffName:string;clientName:string;makerName?:string;menuName?:string;entryTime?:string;workTime?:string};
};
type Props={sheetIssues:SheetWriteIssue[];issuesBusy:boolean;operationKeys:string[];loadSheetIssues:()=>Promise<void>;retrySheetIssue:(issue:SheetWriteIssue)=>Promise<void>;acknowledgeSheetIssue:(issue:SheetWriteIssue)=>Promise<void>;selectMonthlyTransfer:(issue:SheetWriteIssue,manualConfirmation?:ManualSourceTransferConfirmation)=>Promise<void>;manualNextCursor?:string|null;loadMoreManualIssues?:()=>Promise<void>;manualNameUp?:ManualNameUpPorts};
// 応募から月別転記の選択待ちに進んだ案件だけ、取引先への案内文を表示する。
export function nameUpDraft(issue:SheetWriteIssue){
 const job=issue.job;
 if(!job||issue.operation!=="case_list.assign"||issue.status!=="blocked"||
    issue.errorType!=="owner_transfer_required"||!issue.manualTransferPending||!issue.canSelectMonthlyTransfer||
    issue.sourceCancellation||issue.writeVerificationRequired||!/^([a-f0-9]{64})$/.test(issue.manualTransferReviewKey??""))return null;
 const fields=[job.clientName,job.workDate,job.storeName,job.assignedStaffName];
 if(!fields.every(x=>typeof x==="string"&&x.trim()&&x.length<=120&&!/[\r\n\t<>]/.test(x)))return null;
 const [client,date,store,staff]=fields.map(x=>x.trim());
 if(issue.desiredUpdates?.staffName!==staff||/^(?:未定|未手配|確認中|募集中|担当未定|未確定)$/.test(staff))return null;
 return {
   client,
   subject:date+" "+store+" ご担当スタッフのご案内",
   body:["ご担当者様","","いつもお世話になっております。","下記の勤務を担当するスタッフをご案内いたします。","",
     "勤務日　"+date,"店舗　"+store,"担当者　"+staff,"","どうぞよろしくお願いいたします。"].join("\n"),
 };
}
function recordedTime(value?:string|null){
 const date=value?new Date(value):null;
 return date&&Number.isFinite(date.valueOf())?date.toLocaleString("ja-JP",{timeZone:"Asia/Tokyo",hour12:false})+"（日本時間）":"日時の記録なし";
}
export default function AdminSheetIssuePanel({sheetIssues,issuesBusy,operationKeys,loadSheetIssues,retrySheetIssue,acknowledgeSheetIssue,selectMonthlyTransfer,manualNextCursor,loadMoreManualIssues,manualNameUp}:Props){return <section className="panel issue-panel" aria-label="シフト表の反映確認">
 <div className="sync-head"><div><h2>シフト表の反映確認</h2><p>確認メモを残しても、反映結果は未確認のままです。一時エラーだけ再試行できます。</p></div><strong>{sheetIssues.length}件を表示</strong></div>
 <div className="sync-actions"><button className="ghost" onClick={()=>void loadSheetIssues()} disabled={issuesBusy}>{issuesBusy?"読込中…":"再読込"}</button></div>
 <div className="issue-list">{sheetIssues.map(issue=>{
  const reviewed=issue.status==="acknowledged",busy=issuesBusy||operationKeys.includes("issue:"+issue.id);
  const manualSource=issue.operation==="case_list.manual",caseList=issue.operation==="case_list.assign"||manualSource;
  const draft=busy?null:nameUpDraft(issue);
  const sourceCancellation=issue.sourceCancellation===true;
  const externalSelectionRequired=caseList&&issue.errorType==="external_transfer_selection_required";
  const externalSelected=caseList&&issue.errorType==="external_transfer_selected";
  const reconciliationHeld=caseList&&!issue.manualTransferPending&&(issue.canReconcile===false||externalSelected&&issue.canReconcile!==true);
  const retry=!caseList&&issue.canRetry&&!issue.writeVerificationRequired&&!reviewed&&["blocked","dead_letter","retry_wait"].includes(issue.status);
  return <article key={issue.id} className={"sheet-review-card "+(issue.errorType==="conflict"?"conflict-issue":"")+(manualSource?" manual-source-transfer-card":"")}>
   <div className="sheet-review-summary">
    <strong>{issue.job?issue.job.workDate+" "+issue.job.storeName+" "+issue.job.assignedStaffName:"案件 "+issue.jobId}</strong>
    <p className="sheet-review-state">{externalSelectionRequired?"保護受付の確認待ち":reconciliationHeld?(externalSelected?"外部反映の照合は保留中":"保存結果の照合は保留中"):externalSelected?"ネームアップ・月別反映の確認待ち":issue.manualTransferPending?"取引先への連絡後に、月別転記を選んでください":reviewed?"確認メモあり・反映未確認":"反映結果の確認が必要"}</p>
    <p>{issue.errorMessage&&/[ぁ-んァ-ヶ一-龯]/.test(issue.errorMessage)&&!/(?:INTERNAL|Error|https?:|firebase|transportation|token)/i.test(issue.errorMessage)?issue.errorMessage:"依頼の状態とシフト表を確認してください。"}</p>
    {draft&&<section className="name-up-draft" aria-label="ネームアップの下書き">
      <h3>取引先へのご案内（下書き）</h3>
      <p>送信先の候補　{draft.client}</p>
      <p>件名　{draft.subject}</p>
      <pre>{draft.body}</pre>
      <p>ここでは送信も転記も行いません。シフト表と照らし合わせ、宛先・担当者名・送信履歴をご確認ください。取引先に連絡した後に月別シフト表への転記を選びます。</p>
    </section>}
    {!busy&&!draft&&!manualSource&&issue.manualTransferPending&&issue.canSelectMonthlyTransfer&&<p>担当者名や案件の情報を照合できないため、下書きを表示していません。案件リストを確認してください。</p>}
    {externalSelectionRequired&&<p className="sheet-review-help">担当・日程の受付は保存されていますが、転記前の照合は未完了です。同じ依頼番号のまま保留しています。保存結果の再照合だけで確定には進みません。</p>}
    {!externalSelectionRequired&&reconciliationHeld&&<p className="sheet-review-help">現在は照合を開始できない状態です。元の依頼と証拠を保持して保留しています。</p>}
    {!reconciliationHeld&&externalSelected&&<p className="sheet-review-help">同じ案件IDでネームアップと月別反映の保存結果を確認します。再送・再転記は行いません。</p>}
    {caseList&&!issue.manualTransferPending&&!externalSelectionRequired&&!externalSelected&&!reconciliationHeld&&<p className="sheet-review-help">原本を読み取って保存結果を照合します。再書込は行いません。月別への保存が未完了の場合は保留を続けます。</p>}
    {sourceCancellation&&issue.canReconcile&&<p className="sheet-review-help">案件リストの取消結果を読み取り、氏名消去と取消状態を照合します。再書込は行いません。</p>}
    {issue.manualTransferPending&&!(manualSource&&manualNameUp)&&<p className="sheet-review-help">担当名の入力だけではシフト表へ移行しません。クライアントへのネームアップ後、日付・店舗・担当者を確認し、移行する案件だけ個別に選択してください。</p>}
    {issue.writeVerificationRequired&&!caseList&&<p className="sheet-review-help">手動での再試行はできません。原本と依頼の照合が必要です。</p>}
    {issue.status==="paused_global"&&<p className="sheet-review-help">運用設定によって処理が停止されています。</p>}
    {issue.status==="error"&&<p className="sheet-review-help">旧形式のエラー記録です。反映結果を推測して再試行しません。</p>}
    <details><summary>依頼の状態と確認メモ</summary><dl><dt>依頼番号</dt><dd>{issue.id}</dd><dt>処理</dt><dd>{issue.operation||"記録なし"}</dd><dt>保存された状態</dt><dd>{issue.status}</dd>
     {reviewed&&<><dt>メモの記録日時</dt><dd>{recordedTime(issue.acknowledgedAt)}</dd><dt>確認メモ</dt><dd className="sheet-review-note">{issue.acknowledgedNote||"メモの記録なし"}</dd></>}
    </dl></details>
   </div>
   <div className="row-actions">{retry&&<button className="ghost compact" disabled={busy} onClick={()=>void retrySheetIssue(issue)}>再試行</button>}
    {!manualSource&&issue.manualTransferPending&&issue.canSelectMonthlyTransfer&&<button className="compact" disabled={busy} onClick={()=>void selectMonthlyTransfer(issue)}>この案件を選択してシフト表へ移行</button>}
    {!manualSource&&!issue.manualTransferPending&&!externalSelectionRequired&&(!caseList||issue.canReconcile!==false)&&(!externalSelected||issue.canReconcile===true)&&(!sourceCancellation||issue.canReconcile)&&<button className="ghost compact" disabled={busy||reviewed&&!caseList&&!sourceCancellation} onClick={()=>void acknowledgeSheetIssue(issue)}>{caseList||sourceCancellation?"保存結果を再照合":reviewed?"メモ記録済み":"確認メモを記録"}</button>}
   </div>
   {manualSource&&(manualNameUp?<ManualNameUpEntry key={[issue.id,issue.manualObservationHash,issue.manualExpectedJobRevision,issue.manualExpectedSourceRevision].join(":")} issue={issue} busy={busy} ports={manualNameUp}/>:<ManualSourceTransferReview key={[issue.id,issue.manualObservationHash,issue.manualExpectedJobRevision,issue.manualExpectedSourceRevision].join(":")} issue={issue} busy={busy} onSelect={confirmation=>void selectMonthlyTransfer(issue,confirmation)}/>)}
  </article>;
 })}{!issuesBusy&&!sheetIssues.length&&<div className="empty-inline">表示できる確認対象はありません。</div>}</div>
 {manualNextCursor&&loadMoreManualIssues&&<button className="ghost" disabled={issuesBusy} onClick={()=>void loadMoreManualIssues()}>シート手入力の確認対象を続きを読み込む</button>}
 <p className="sheet-review-help">取得した範囲の確認対象です。記録がない旧依頼を含め、原本との全件照合が済んだことを示す一覧ではありません。</p>
 <SheetWriteReviewEntry/>
 </section>;
}

let demoSheetIssues:SheetWriteIssue[]=[
        {id:"issue_demo_manual_transfer",jobId:"demo-case-list",operation:"case_list.assign",status:"blocked",errorType:"owner_transfer_required",errorMessage:"担当名を案件リストへ反映しました。ネームアップ後、対象を選択して移行してください。",attempts:0,canRetry:false,manualTransferPending:true,canSelectMonthlyTransfer:true,manualTransferReviewKey:"a".repeat(64),desiredUpdates:{},beforeValues:{},job:{workDate:"2026/11/10",storeName:"サンプル店舗",assignedStaffName:"合成スタッフ",clientName:"デモクライアント"}},
        {
          id:"issue_demo_conflict",
          jobId:"1",
          operation:"expense.review",
          status:"blocked",
          errorType:"conflict",
          errorMessage:"transportationはスプシ側で変更されています。現在値: 1,240",
          attempts:1,
          canRetry:false,
          desiredUpdates:{transportation:1500},
          beforeValues:{transportation:1240},
          job:{workDate:"7/15",storeName:"イオン津田沼",assignedStaffName:"Aさん",clientName:"〇〇デモ"},
        },
        {
          id:"issue_demo_system",
          jobId:"2",
          operation:"submission.report",
          status:"retry_wait",
          errorType:"system",
          errorMessage:"一時的なGoogle APIエラー",
          attempts:2,
          canRetry:true,
          desiredUpdates:{reportSubmitted:"提出済"},
          beforeValues:{reportSubmitted:""},
          job:{workDate:"7/15",storeName:"イオン船橋",assignedStaffName:"Bさん",clientName:"〇〇デモ"},
        },
      ];
export function getDemoSheetIssues(){return demoSheetIssues.filter(row=>row.status!=="pending").map(row=>({...row}));}
export function applyDemoSheetIssue(action:string,payload:Record<string,unknown>){
 if(action==="acknowledgeSheetWriteIssue"&&payload.action==="select-case-list-monthly")demoSheetIssues=demoSheetIssues.map(row=>row.id===payload.queueId&&row.manualTransferPending&&payload.clientNameUpConfirmed===true?{...row,status:"pending",manualTransferPending:false,canSelectMonthlyTransfer:false}:row);
 else if(action==="acknowledgeSheetWriteIssue")demoSheetIssues=demoSheetIssues.map(row=>row.id===payload.queueId&&!row.manualTransferPending?{...row,status:"acknowledged",canRetry:false,sourceWriteVerified:false,acknowledgedAt:new Date().toISOString(),acknowledgedNote:String(payload.note??"")}:row);
 if(action==="retrySheetWriteIssue")demoSheetIssues=demoSheetIssues.map(row=>row.id===payload.queueId&&row.canRetry?{...row,status:"pending",canRetry:false}:row);
 return getDemoSheetIssues();
}
