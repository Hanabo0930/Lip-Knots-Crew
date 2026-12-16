import { createHash } from "node:crypto";
type Data=Record<string,any>;
export type StaffNgObservation={sheetName:string;state:'OBSERVED'|'UNVERIFIED';keywords:string[];cellHash:string};
export type StaffNgCompanies={schema:'LK_STAFF_NG_V1';companyId:string;staffId:string;authority:'MASTER_K';state:'OBSERVED'|'UNVERIFIED'|'CONFLICT';keywords:string[];sourceHash:string;revision:string};
const HEX=/^[a-f0-9]{64}$/;
const staffSheets=new Set(['マスターデータ','東北']);
function canonical(x:any):string{if(x===null||['string','boolean','number'].includes(typeof x))return JSON.stringify(x);if(Array.isArray(x))return '['+x.map(canonical).join(',')+']';return '{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')+'}';}
const hash=(x:unknown)=>createHash('sha256').update(canonical(x)).digest('hex');
function need(ok:unknown,code:string):asserts ok{if(!ok)throw Object.assign(Error(code),{code});}
// Only the documented delimiters are interpreted. No unverified NFKC,
// case-folding, fullwidth conversion, or free-text inference is performed.
export function splitNgCompanies(value:string):string[]{return [...new Set(value.split(/[ \u3000、,\/\r\n\t]+/u).map(s=>s.trim()).filter(Boolean))].sort();}
export function observeStaffNgCell(sheetName:string,header:unknown[],row:unknown[],rangeEndIndex:number):StaffNgObservation{
 const raw=row[10],present=staffSheets.has(sheetName)&&rangeEndIndex>=10&&typeof header[10]==='string'&&header[10].trim()==='NG会社';
 const text=raw==null?'':typeof raw==='string'?raw:null;
 const valid=present&&text!==null&&!/^#(?:N\/A|REF!|VALUE!|DIV\/0!|NAME\?|NUM!|NULL!|ERROR!)$/u.test(text.trim());
 return {sheetName,state:valid?'OBSERVED':'UNVERIFIED',keywords:valid?splitNgCompanies(text!):[],cellHash:hash([present,text])};
}
function body(ng:Omit<StaffNgCompanies,'revision'>){return [ng.schema,ng.companyId,ng.staffId,ng.authority,ng.state,ng.keywords,ng.sourceHash];}
export function mergeStaffNg(rows:Array<{sourceRef:{spreadsheetId:string;sheetName:string};ngCompanyObservation?:StaffNgObservation}>,companyId:string,staffId:string):StaffNgCompanies{
 // 通常の名簿取込では両方の現役タブを対象にし、別タブの読取結果の流用を防ぐ。
 const masters=rows.filter(r=>staffSheets.has(r.sourceRef.sheetName));
 const known=masters.length>0&&masters.every(r=>
   r.ngCompanyObservation?.state==='OBSERVED'&&r.ngCompanyObservation.sheetName===r.sourceRef.sheetName);
 const sets=masters.map(r=>JSON.stringify(r.ngCompanyObservation?.keywords??[]));
 const state=!known?'UNVERIFIED':new Set(sets).size!==1?'CONFLICT':'OBSERVED';
 const keywords=state==='OBSERVED'?masters[0]!.ngCompanyObservation!.keywords:[];
 // Row hints do not change eligibility when the same staff master is sorted.
 const sourceHash=hash(masters.map(r=>[r.sourceRef.spreadsheetId,r.sourceRef.sheetName,'K',r.ngCompanyObservation?.cellHash??null]).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b))));
 const value:Omit<StaffNgCompanies,'revision'>={schema:'LK_STAFF_NG_V1',companyId,staffId,authority:'MASTER_K',state,keywords,sourceHash};
 return {...value,revision:hash(body(value))};
}
export function staffNgRevision(staff:Data,companyId:string,staffId:string):string{
 const ng=staff.ngCompanies as StaffNgCompanies|undefined;
 need(staff.sourceMissing!==true&&ng?.schema==='LK_STAFF_NG_V1'&&ng.companyId===companyId&&ng.staffId===staffId&&ng.authority==='MASTER_K'&&ng.state==='OBSERVED'&&Array.isArray(ng.keywords)&&ng.keywords.every(k=>typeof k==='string'&&k.length>0)&&JSON.stringify(ng.keywords)===JSON.stringify(splitNgCompanies(ng.keywords.join(' ')))&&HEX.test(ng.sourceHash)&&HEX.test(ng.revision)&&hash(body(ng))===ng.revision,'STAFF_NG_UNVERIFIED');
 return ng.revision;
}
export function checkStaffNg(staff:Data,job:Data,companyId:string,staffId:string):{ngRevision:string;targetsHash:string}{
 const ngRevision=staffNgRevision(staff,companyId,staffId),keys=['clientName','storeName','makerName'] as const;
 const values=keys.map(k=>typeof job[k]==='string'?job[k]:null),keywords=staff.ngCompanies.keywords as string[];
 if(keywords.length)need(values.every(v=>typeof v==='string'),'STAFF_NG_TARGET_UNVERIFIED');
 for(let i=0;i<keys.length;i++)if(keywords.some(k=>values[i]?.includes(k)))throw Object.assign(Error('STAFF_NG_MATCH'),{code:'STAFF_NG_MATCH',target:keys[i]});
 return {ngRevision,targetsHash:hash(values)};
}
export function makeStaffApplicationCheck(staff:Data,job:Data,input:{companyId:string;staffId:string;uid:string;jobId:string;dateKey:string;assignedRevision:number}):Data{
 const checks=checkStaffNg(staff,job,input.companyId,input.staffId),value={schema:'LK_STAFF_APPLICATION_CHECK_V1',...input,...checks};return {...value,hash:hash(value)};
}
export function assertStaffApplicationCheck(queue:Data,job:Data,staff:Data,queueId:string):Data|null{
 const q=queue.staffApplicationCheck,j=job.staffApplicationCheck;
 if(q===undefined&&j===undefined)return null; // Older assignments retain their business workflow, without new reservation proof.
 need(q&&j&&hash(q)===hash(j),'STAFF_APPLICATION_CHECK_CHANGED');
 const {hash:checksum,...value}=q;
 need(q.schema==='LK_STAFF_APPLICATION_CHECK_V1'&&checksum===hash(value)&&q.companyId===queue.companyId&&q.companyId===job.companyId&&q.staffId===queue.actorStaffId&&q.staffId===job.assignedStaffId&&q.uid===queue.actorUid&&q.uid===job.assignedUid&&q.jobId===queue.jobId&&q.dateKey===queue.dateKey&&q.dateKey===job.dateKey&&q.assignedRevision===job.revision&&job.assignmentSheetWrite?.queueId===queueId,'STAFF_APPLICATION_CHECK_CHANGED');
 const current=checkStaffNg(staff,job,q.companyId,q.staffId);
 need(current.ngRevision===q.ngRevision&&current.targetsHash===q.targetsHash,'STAFF_APPLICATION_CHECK_CHANGED');return q;
}

// Delivery must still refer to this assignment and this verified reservation.
export function staffReservationNotificationCurrent(data:Data,job:Data|undefined):boolean{
 const info=data.data,r=job?.staffReservation,a=job?.staffApplicationCheck;
 return !!job&&data.category==='staff_reservation_confirmed'&&typeof info?.jobId==='string'&&!info.jobId.includes('/')&&HEX.test(info.staffReservationProofHash??'')&&data.route==='/shifts/'+info.jobId&&data.targetRole===undefined&&data.targetUid===undefined&&data.targetStaffId===job.assignedStaffId&&data.companyId===job.companyId&&job.status==='assigned'&&job.cancelled!==true&&job.sourceMissing!==true&&job.assignmentUnresolved!==true&&job.mailIntakeReviewRequired!==true&&job.pendingSourceWrite!==true&&job.adminEditSheetWrite?.pending!==true&&r?.schema==='LK_STAFF_RESERVATION_V1'&&r.state==='CONFIRMED'&&r.jobId===info.jobId&&r.companyId===data.companyId&&r.staffId===job.assignedStaffId&&typeof job.assignedUid==='string'&&r.uid===job.assignedUid&&r.dateKey===job.dateKey&&r.assignedRevision===job.revision&&r.queueId===job.assignmentSheetWrite?.queueId&&HEX.test(r.sourceRevision??'')&&r.sourceProofHash===info.staffReservationProofHash&&HEX.test(r.applicationCheckHash??'')&&r.applicationCheckHash===a?.hash&&HEX.test(r.ngRevision??'')&&r.ngRevision===a?.ngRevision;
}
