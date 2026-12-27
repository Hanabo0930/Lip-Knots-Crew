export type SubmissionAttempt = { clientRequestId: string; storageKey: string; contentHashes: string[]; expectedRevision?: number; expectedDateKey?: string };
const validDate = (value: unknown): value is string => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
const failure = () => new Error("提出の再試行記録を保存できません。端末の保存設定を確認してください。選択ファイルは保持しています。");
async function digest(value: BufferSource): Promise<string> {
  return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", value)), byte => byte.toString(16).padStart(2, "0")).join("");
}
export const photoReceiptHistoryError = () => new Error("元の写真受付を照合できません。選択した写真は保持しています。送信せず提出履歴を確認してください。");
const validRequestId = (value: unknown): value is string => typeof value === "string" &&
  /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(value);

// 別タブから同じ依頼へ同時に写真を送らない。照合から送信・下書きの整理まで保持する。
export async function withPhotoUploadLock<T>(draftKey: string, submit: () => Promise<T>): Promise<T> {
  if (!draftKey || !navigator.locks || !crypto.subtle) throw photoReceiptHistoryError();
  const key = "lkc.photoUpload:" + await digest(new TextEncoder().encode(draftKey));
  return navigator.locks.request(key, { mode: "exclusive", ifAvailable: true }, lock => {
    if (!lock) throw new Error("別の画面でこの写真を送っています。選択した写真は残っています。提出履歴を確認してください。");
    return submit();
  });
}

async function hashSubmissionFiles(files: File[], isCurrent: () => boolean): Promise<string[]> {
  if (!files.length || files.length > 20 || !crypto.subtle) throw failure();
  const contentHashes: string[] = [];
  for (const file of files) {
    if (!isCurrent()) throw new Error("ログイン状態が変わったため送信を中止しました。");
    if (file.size <= 0 || file.size > 50 * 1024 * 1024) throw failure();
    // 50MBを20個まとめてメモリへ展開しない。
    contentHashes.push(await digest(await file.arrayBuffer()));
  }
  return contentHashes;
}

type PhotoReceiptLookup = { state: "new" } | { state: "resume"; submissionId: string; order: number[]; clientRequestId?: string };

function readPhotoReceiptLookup(value: unknown, count: number): PhotoReceiptLookup {
  const receipt = value as PhotoReceiptLookup | null;
  if (receipt?.state === "new") {
    if (Array.isArray(receipt) || !Object.hasOwn(receipt, "state") || Object.keys(receipt).length !== 1) {
      throw photoReceiptHistoryError();
    }
    return { state: "new" };
  }
  if (receipt?.state !== "resume" || typeof receipt.submissionId !== "string" || !/^submission_[a-f0-9]{64}$/.test(receipt.submissionId) ||
      (receipt.clientRequestId !== undefined && !validRequestId(receipt.clientRequestId)) ||
      !Array.isArray(receipt.order) || receipt.order.length !== count ||
      new Set(receipt.order).size !== count || Array.from(receipt.order).some(index => !Number.isInteger(index) || index < 0 || index >= count)) {
    throw photoReceiptHistoryError();
  }
  return receipt;
}

export async function preparePhotoUpload(
  draftKey: string, selected: File[], contentType: (file: File) => string, isCurrent: () => boolean,
  revision: number, dateKey: string, context: Pick<SubmissionUploadRequest, "jobId" | "type" | "purpose" | "resubmissionRequestId">,
  owner: { companyId: string; staffId: string; uid: string | undefined },
  lookup: (input: unknown) => Promise<unknown>,
) {
  let hashes: string[];
  let receipt: PhotoReceiptLookup;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    hashes = await hashSubmissionFiles(selected, isCurrent);
    if (!isCurrent()) return null;
    const files = selected.map((file, index) => ({
      originalName: file.name, contentType: contentType(file), size: file.size, contentSha256: hashes[index],
    }));
    const deadline = new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => reject(photoReceiptHistoryError()), 15_000);
    });
    const reply = await Promise.race([lookup({ ...context, expectedRevision: revision, expectedDateKey: dateKey, files }), deadline]);
    receipt = readPhotoReceiptLookup(reply, selected.length);
    if (receipt.state === "resume" && receipt.clientRequestId) {
      const {companyId, staffId, uid} = owner;
      if (!companyId || !staffId || !uid || receipt.submissionId !==
          "submission_" + await digest(new TextEncoder().encode(JSON.stringify([companyId, staffId, uid, receipt.clientRequestId])))) {
        throw photoReceiptHistoryError();
      }
    }
  } catch {
    throw photoReceiptHistoryError();
  } finally {
    clearTimeout(timer);
  }
  if (!isCurrent()) return null;
  const order = receipt.state === "resume" ? receipt.order : selected.map((_file, index) => index);
  const uploadFiles = order.map(index => selected[index]);
  const attempt = await prepareSubmissionAttempt(draftKey, uploadFiles, uploadFiles.map(contentType), isCurrent, revision, dateKey, {
    receipt, contentHashes: order.map(index => hashes[index]),
  });
  return { attempt, uploadFiles, resumeId: receipt.state === "resume" ? receipt.submissionId : undefined };
}

export async function prepareSubmissionAttempt(
  draftKey: string, files: File[], contentTypes: string[], isCurrent: () => boolean = () => true, expectedRevision?: number, expectedDateKey?: string,
  photo?: { contentHashes: string[]; receipt: PhotoReceiptLookup },
): Promise<SubmissionAttempt> {
  if (!draftKey || !files.length || files.length > 20 || contentTypes.length !== files.length || !navigator.locks) throw failure();
  if (expectedRevision !== undefined && (!Number.isSafeInteger(expectedRevision) || expectedRevision < 0)) throw failure();
  if (expectedDateKey !== undefined && !validDate(expectedDateKey)) throw failure();
  const contentHashes = photo?.contentHashes ?? await hashSubmissionFiles(files, isCurrent);
  const descriptors = files.map((file, index) => [file.name, file.size, contentTypes[index], contentHashes[index]]);
  const fingerprint = await digest(new TextEncoder().encode(JSON.stringify([draftKey, descriptors])));
  const prior = photo?.receipt.state === "resume" ? photo.receipt : undefined;
  const scoped = photo && (!prior || prior.clientRequestId !== undefined);
  const photoSetFingerprint = scoped && await digest(new TextEncoder().encode(
    JSON.stringify([draftKey, descriptors.map(item => JSON.stringify(item)).sort()])));
  const storageKey = scoped
    ? "lkc.photoSubmissionAttempt.v1:" + await digest(new TextEncoder().encode(draftKey))
    : "lkc.submissionAttempt.v1:" + fingerprint;
  return navigator.locks.request(storageKey, { mode: "exclusive" }, () => {
    if (!isCurrent()) throw new Error("ログイン状態が変わったため送信を中止しました。");
    try {
      const existing = localStorage.getItem(storageKey);
      if (existing === null && prior && !prior.clientRequestId) throw photoReceiptHistoryError();
      const value = existing === null ? { version: 1, clientRequestId: prior?.clientRequestId ?? crypto.randomUUID(),
        ...(scoped ? { photoFingerprint: fingerprint, photoSetFingerprint } : {}),
        ...(expectedRevision !== undefined ? { expectedRevision } : {}), ...(expectedDateKey !== undefined ? { expectedDateKey } : {}) } : JSON.parse(existing);
      if (value?.version !== 1 || !validRequestId(value.clientRequestId)) throw failure();
      if (scoped && (value.photoFingerprint !== fingerprint || (prior && value.clientRequestId !== prior.clientRequestId))) {
        // 2端末で初回受付が競合したときだけ、照合済みの元番号・元順に仮記録を合わせる。
        if (!prior?.clientRequestId || value.clientRequestId === prior.clientRequestId ||
            value.photoSetFingerprint !== photoSetFingerprint || value.expectedRevision !== expectedRevision ||
            value.expectedDateKey !== expectedDateKey || !/^[a-f0-9]{64}$/.test(value.photoFingerprint)) throw photoReceiptHistoryError();
        value.clientRequestId = prior.clientRequestId;
        value.photoFingerprint = fingerprint;
      }
      if (value.expectedRevision !== undefined && (!Number.isSafeInteger(value.expectedRevision) || value.expectedRevision < 0)) throw failure();
      if (value.expectedDateKey !== undefined && !validDate(value.expectedDateKey)) throw failure();
      const encoded = JSON.stringify(value);
      localStorage.setItem(storageKey, encoded);
      if (localStorage.getItem(storageKey) !== encoded) throw failure();
      return { clientRequestId: value.clientRequestId, storageKey, contentHashes, ...(value.expectedRevision !== undefined ? { expectedRevision: value.expectedRevision } : {}),
        ...(value.expectedDateKey !== undefined ? { expectedDateKey: value.expectedDateKey } : {}) };
    } catch { throw photo ? photoReceiptHistoryError() : failure(); }
  });
}
// True means this exact receipt is confirmed absent; a newer valid receipt is preserved.
export async function clearSubmissionAttempt(attempt: SubmissionAttempt, isCurrent: () => boolean = () => true): Promise<boolean> {
  try {
    return await navigator.locks.request(attempt.storageKey, { mode: "exclusive" }, () => {
      if (!isCurrent()) return false;
      const raw = localStorage.getItem(attempt.storageKey);
      if (raw === null) return true;
      const saved = JSON.parse(raw);
      if (saved?.version !== 1 || typeof saved.clientRequestId !== "string" ||
        !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(saved.clientRequestId) ||
        (saved.expectedRevision !== undefined && (!Number.isSafeInteger(saved.expectedRevision) || saved.expectedRevision < 0)) ||
        (saved.expectedDateKey !== undefined && !validDate(saved.expectedDateKey))) return false;
      if (saved.clientRequestId !== attempt.clientRequestId) return true;
      if (saved.expectedRevision !== attempt.expectedRevision || saved.expectedDateKey !== attempt.expectedDateKey) return false;
      localStorage.removeItem(attempt.storageKey);
      return localStorage.getItem(attempt.storageKey) === null;
    });
  } catch { return false; }
}

type SubmissionUploadRequest = {
  clientRequestId: string;
  jobId: string;
  type: string;
  purpose: string;
  resubmissionRequestId?: string;
  expectedDateKey: string;
  expectedRevision: number;
  receiptOnly: boolean;
  resumeId?: string;
};

type SubmissionUploadReceipt = {
  submissionId: string;
  clientRequestId: string;
  acceptedContext?: { jobId: string; dateKey: string; revision: number };
  files: { fileId: string; storagePath: string; uploadRequired: boolean }[];
};

export function isConfirmedSubmissionRejection(error: unknown, request: SubmissionUploadRequest): boolean {
  const details = (error as {details?: Record<string, unknown>})?.details;
  return !request.receiptOnly && details?.reason === "submission_context_changed" && details.accepted === false &&
    details.clientRequestId === request.clientRequestId && details.jobId === request.jobId &&
    details.type === request.type && details.purpose === request.purpose &&
    details.resubmissionRequestId === (request.resubmissionRequestId ?? null) &&
    details.expectedDateKey === request.expectedDateKey && details.expectedRevision === request.expectedRevision;
}

function invalidUploadTarget() {
  return new Error("送信先を正しく準備できませんでした。選択ファイルは保持しています。");
}

export async function readSubmissionUploadReceipt(
  value: unknown, request: SubmissionUploadRequest, matchesDisplayed: boolean, fileCount: number,
  scope: { companyId: string; staffId: string; uid: string | undefined },
): Promise<SubmissionUploadReceipt> {
  const receipt = value as SubmissionUploadReceipt | null;
  const accepted = receipt?.acceptedContext;
  if (!matchesDisplayed || accepted?.jobId !== request.jobId || accepted.dateKey !== request.expectedDateKey ||
      accepted.revision !== request.expectedRevision) {
    throw new Error("表示中の案件・勤務日・版と提出先を照合できません。ファイルは保持しています。再送せず提出履歴を確認してください。");
  }
  const {companyId, staffId, uid} = scope;
  if (!companyId || !staffId || !uid || !receipt || receipt.clientRequestId !== request.clientRequestId ||
      !Array.isArray(receipt.files) || receipt.files.length !== fileCount) throw invalidUploadTarget();
  const encoder = new TextEncoder();
  // Match the stable IDs generated by createUploadSession, including file order.
  const submissionId = "submission_" + await digest(encoder.encode(JSON.stringify([companyId, staffId, uid, request.clientRequestId])));
  if (request.resumeId && (receipt.submissionId !== request.resumeId || submissionId !== request.resumeId)) throw photoReceiptHistoryError();
  if (receipt.submissionId !== submissionId) throw invalidUploadTarget();
  for (const [index, target] of receipt.files.entries()) {
    const fileId = "file_" + (await digest(encoder.encode(submissionId + "|" + index))).slice(0, 32);
    if (!target || typeof target.uploadRequired !== "boolean" || target.fileId !== fileId ||
        typeof target.storagePath !== "string") throw invalidUploadTarget();
    const [area, company, owner, submission, file, name, ...extra] = target.storagePath.split("/");
    if (area !== "staging" || company !== companyId || owner !== uid || submission !== submissionId ||
        file !== fileId || !name || name === "." || name === ".." || extra.length) throw invalidUploadTarget();
  }
  return receipt;
}

export function interruptedUploadStatuses(current: Record<string, string>): Record<string, string> {
  return Object.fromEntries(Object.entries(current).map(([key, status]) => [key,
    status === "送信済み" ? status : status === "送信待ち" ? "未送信" : "送信未完了",
  ]));
}

export function interruptedUploadError(): Error {
  return new Error("送信を完了できませんでした。選択ファイルは保持しています。同じ選択ファイルで再度送信すると、受付済みのファイルを確認し、未送信分から続けます。「提出情報を再読み込み」でも履歴を確認できます。");
}
