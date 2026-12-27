import {getAdminFirestore} from "./firestore-client";
import { collection, doc, getDoc, getDocs, limit, onSnapshot, orderBy, query, startAfter, type Firestore, type QueryDocumentSnapshot } from "firebase/firestore";
import { where } from "firebase/firestore";
export const ADMIN_DIRECTORY_PAGE_SIZE=100;
export async function readAdminJobPage(database:Firestore,companyId:string,anchorId:string,cursor:QueryDocumentSnapshot|null){
  if(!companyId||(!cursor&&!anchorId))throw new Error("一覧を再読込してから追加取得してください。");
  const anchor=cursor??await getDoc(doc(database,"jobs",anchorId));
  if(!anchor.exists()||anchor.data().companyId!==companyId)throw new Error("一覧の続き位置を確認できません。一覧を再読込してください。");
  const snapshot=await getDocs(query(collection(database,"jobs"),where("companyId","==",companyId),orderBy("workDate","asc"),startAfter(anchor),limit(ADMIN_DIRECTORY_PAGE_SIZE+1)));
  if(snapshot.docs.some(item=>item.data().companyId!==companyId))throw new Error("所属を確認できない案件があるため取得を中止しました。");
  const page=snapshot.docs.slice(0,ADMIN_DIRECTORY_PAGE_SIZE);
  const jobs=page.map(directoryJob);
  return {jobs,cursor:page.at(-1)??cursor,hasMore:snapshot.docs.length>ADMIN_DIRECTORY_PAGE_SIZE};
}

export function readCurrentAdminJobPage(companyId:string,anchorId:string,cursor:QueryDocumentSnapshot|null){
  return readAdminJobPage(getAdminFirestore(),companyId,anchorId,cursor);
}

function directoryJob(item:QueryDocumentSnapshot){
    const raw=item.data();
    const serialized=Object.fromEntries(Object.entries(raw).map(([key,value])=>[key,value&&typeof value.toDate==="function"?value.toDate().toISOString():value]));
    const workDate=raw.workDate&&typeof raw.workDate.toDate==="function"?raw.workDate.toDate().toLocaleDateString("ja-JP",{month:"numeric",day:"numeric",weekday:"short"}):typeof raw.workDate==="string"?raw.workDate:String(raw.dateKey??"");
    return {...serialized,id:item.id,workDate};
  }

// 同じ会社の一覧だけを監視し、ページの境界が変わったときだけ後続を取り直す。
export function watchDirectory(companyId:string, show:(jobs:ReturnType<typeof directoryJob>[])=>void, failed:()=>void, pending?:()=>void){
  const db=getAdminFirestore();
  const pages:{rows:ReturnType<typeof directoryJob>[];key:string;ready:boolean;stop:()=>void}[]=[];
  let closed=false;
  function stopFrom(start:number){for(const page of pages.splice(start))page.stop();}
  function stop(){closed=true;stopFrom(0);}
  function fail(){if(!closed){stop();failed();}}
  function listen(after?:QueryDocumentSnapshot){
    const index=pages.length;
    const page:typeof pages[number]={rows:[],key:"",ready:false,stop:()=>{}};
    pages.push(page);
    const q=query(collection(db,"jobs"),where("companyId","==",companyId),orderBy("workDate","asc"),
      ...(after?[startAfter(after)]:[]),limit(201));
    page.stop=onSnapshot(q,{includeMetadataChanges:true},snapshot=>{
      if(closed||pages[index]!==page)return;
      if(snapshot.metadata.fromCache||snapshot.metadata.hasPendingWrites){
        page.ready=false;
        pending?.();
        return;
      }
      try{
        if(snapshot.docs.some(doc=>doc.data().companyId!==companyId))return fail();
        const rows=snapshot.docs.slice(0,200);
        page.rows=rows.map(directoryJob);
        page.ready=true;
        const end=snapshot.size>200?rows.at(-1):undefined;
        const key=end?JSON.stringify([end.id,end.get("workDate")]):"last";
        if(page.key!==key){
          stopFrom(index+1);
          page.key=key;
          if(end)listen(end);
        }
        if(pages.at(-1)?.key!=="last"||pages.some(p=>!p.ready)){pending?.();return;}
        const all=pages.flatMap(p=>p.rows);
        if(new Set(all.map(job=>job.id)).size===all.length)show(all);
        else fail();
      }catch{fail();}
    },()=>{if(pages[index]===page)fail();});
  }
  listen();
  return stop;
}
