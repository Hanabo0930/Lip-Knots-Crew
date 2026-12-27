import {userMessage} from "../../user-message";
import { isRecruitmentMailEntry } from "./recruitment-mail-entry";
import {ownerNameUpEntry} from "./owner-nameup-channel";
import {readyManualSourceTransferIssue,validManualSourceTransferConfirmation,type ManualSourceTransferConfirmation} from "./manual-source-transfer";
import {ownerPublicationGeneration,ownerPublicationPending,ownerPublicationRegion,ownerPublicationResultMessage,ownerPublicationRevokeMessage,ownerPublicationReview,ownerPublicationSourceMode,ownerPublicationStatus,type OwnerPublicationWrite} from "./owner-source-publication";
import {currentStaffPerformanceYearRange,validStaffPerformanceRange} from "./staff-performance-range";
import AdminAtmosphere, { LiquidOrb } from "./AdminAtmosphere";
import AdminNavigation, { Icon, adminWorkspaces, workspaceViews, viewKey, type AdminWorkspace } from "./AdminNavigation";
import { parseShiftImportPreview, previewSheetNames, type ShiftImportPreview } from "./shift-import-preview";
import { submitNativeCreation } from "./native-creation-client";
import { expenseReadinessMessage } from "./expense-readiness";
import { parseExpenseOperation } from "./AdminExpenseOperation";
import type { SheetWriteIssue } from "./AdminSheetIssuePanel";
import { Component, lazy, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  onIdTokenChanged,
  signInWithPopup,
  signOut,
  User,
} from "firebase/auth";
import { httpsCallable } from "firebase/functions";
import { auth, firebaseApp, firebaseConfigured, functions } from "./firebase";
import { expectedFirebaseProjectId } from "./firebase-config";
import type { ProductionEvidenceView } from "./ProductionAcceptanceRollbackConsole";

import { isCancelledJob, reportCompletionLabel, jobReadinessLabel, buildStaffSearchIndex, filterStaffSearchIndex, buildJobSearchIndex, filterJobSearchIndex, jobListPage, type JobListFilter } from "./job-search";

import type { QueryDocumentSnapshot } from "firebase/firestore";

type AuthRunGuard = () => boolean;

type AdminDirectoryPayload = {
  jobs?: Job[];
  staff?: StaffProfile[];
};

function canApplyAuthResult(guard?:AuthRunGuard):boolean {
  return guard?.() ?? true;
}

const loadDemoPreview=()=>import("./demo-preview");
const WeeklyCollection=lazy(()=>import("./WeeklyCollection").then(module=>({default:module.WeeklyCollection})));
const AdminShiftImportPreview=lazy(()=>import("./AdminShiftImportPreview"));
const AdminJobNotification=lazy(()=>import("./AdminJobNotification"));
const AdminJobPagingControls=lazy(()=>import("./AdminJobPagingControls"));
const AdminJobSearchControls=lazy(()=>import("./AdminJobSearchControls"));
const AdminSubmissionTimeline=lazy(()=>import("./AdminSubmissionTimeline"));
const ProductionAcceptanceRollbackConsole = lazy(() => import("./ProductionAcceptanceRollbackConsole"));
const StoreLocationFields = lazy(() => import("./StoreLocationFields"));
const AdminSheetIssuePanel=lazy(()=>import("./AdminSheetIssuePanel"));
const AdminStaffPerformancePanel=lazy(()=>import("./AdminStaffPerformancePanel"));
const AdminStaffToolbar=lazy(()=>import("./AdminStaffToolbar"));
const AdminStaffTable=lazy(()=>import("./AdminStaffTable"));
import type { StaffDeviceAuthPlan } from "./AdminStaffDevicePanel";
const AdminStaffDevicePanel=lazy(()=>import("./AdminStaffDevicePanel"));
const AdminComparisonPanel=lazy(()=>import("./AdminComparisonPanel"));
const AdminExpensePanel = lazy(() => import("./AdminExpensePanel"));
const JobSafeEditPanel = lazy(() => import("./JobSafeEditPanel"));
const NativeCreationRecovery = lazy(() => import("./NativeCreationRecovery"));
const CaseMailIntakeEntry = lazy(() => import("./CaseMailIntakeEntry"));
const OwnerNameUpReview = lazy(() => import("./OwnerNameUpReview"));
const CaseListImportPanel = lazy(() => import("./CaseListImportPanel"));
const RecruitmentDraftPanel = lazy(() => import("./RecruitmentDraftPanel"));

export type Job = {
  id: string;
  workDate: string;
  dateKey?: string;
  clientName: string;
  storeName: string;
  storeAddress?: string;
  storeNearestStation?: string;
  locationRevision?: number;
  makerName: string;
  menuName?: string;
  menuConditions?: string[];
  mailIntake?: { receiptId: string; candidateId: string; sourceKey: string };
  caseListSource?: { sourceRevision: string };
  caseListPublicationWrite?: OwnerPublicationWrite;
  sourceReady?: boolean;
  caseListManualPending?: unknown;
  assignmentSheetWrite?: { pending?: boolean };
  cancellationSheetWrite?: { sourceAckPending?: boolean };
  region?: string;
  mailIntakeReviewRequired?: boolean;
  mailTargetHold?: unknown;
  entryTime?: string;
  workTime?: string;
  basePay?: number | null;
  groupId?: string;
  slotNumber?: number;
  slotCount?: number;
  publishable?: boolean;
  recruitmentStopped?: boolean;
  scheduledPublishAt?: unknown;
  revision?: number;
  pendingSourceWrite?: boolean;
  adminEditSheetWrite?: { pending?: boolean };
  appOverride?: { active?: boolean };
  clientChargeInputs?: Record<string,number|null>;
  staffPaymentInputs?: Record<string,number|null>;
  assignedStaffName?: string;
  assignedStaffId?: string;
  status: string;
  preContact?: unknown;
  netPrint?: { items?: Array<{ id:string; number:string; printed?:boolean }> };
  applicationAdminConfirmed?: boolean;
  applicationUnconfirmed?: boolean;
  sourceMissing?: boolean;
  assignmentUnresolved?: boolean;
  expenses?: {
    transportation?: number | null;
    purchase8?: number | null;
    purchase10?: number | null;
    netPrintCost?: number | null;
    postageCost?: number | null;
  };
  financials?: {
    clientChargeTotal?: number | null;
    clientChargeAdditionsTotal?: number | null;
    staffPaymentTotal?: number | null;
    subcontractorTotal?: number | null;
  };
  subcontractorName?: string;
  cancellationReason?: string;
  cancellationReasonCategory?: string;
  cancellationFinancialTreatment?: string;
  cancelled?: boolean;
  preContactLate?: boolean;
  submissionStatus?: {
    report?: { latestCompletedAt?:{toMillis():number}; completed?:boolean; lateFirstSubmission?: boolean; deadlineReviewRequired?: boolean };
    salesFloor?: { completed?:boolean; clientSubmitted?:boolean; lipKnotsSubmitted?:boolean; lateFirstSubmission?: boolean };
  };
  sheetRef?: { spreadsheetId?:string; sheetId?:number; currentRow?:number; sheetName?:string };
};


function mailSubmissionHeld(job: Job | undefined): boolean {
  return job?.mailIntakeReviewRequired === true || Boolean(job?.mailIntake &&
    (job.pendingSourceWrite === true || job.adminEditSheetWrite?.pending === true || job.applicationUnconfirmed === true || job.assignmentUnresolved === true || job.sourceMissing === true));
}

export type StaffProfile = {
  id: string;
  displayName: string;
  emails?: string[];
  nearestStation?: string;
  homePrefecture?: string;
  areaLabels?: string[];
  rank?: string;
  active?: boolean;
  lastLoginAt?: unknown;
  emailConflicts?: string[];
  authUids?: string[];
};


type InviteCandidate = {
  staffId: string;
  displayName: string;
  emails: string[];
  areaLabels: string[];
  upcomingJobs: number;
};

type ResubmissionRequest = {
  id:string; jobId:string; staffId:string; type:"report"|"sales_floor";
  reasons:string[]; note?:string; status:string; submittedAt?:string;
};

export type SubmissionFile = {
  id:string; submissionId:string; originalName:string; driveName:string; contentType:string;
  sequence:number|null; purpose:string; status:string; previewUrl:string|null; completedAt:string|null; replacesFileId:string|null;
};
export type SubmissionGroup = { id:string; purpose:string; status:string; createdAt:string|null; completedAt:string|null; files:SubmissionFile[] };
export type ResubmissionComparison = {
  request:{id:string;jobId:string;type:"report"|"sales_floor";scope?:"file"|"submission";reasons:string[];note:string;status:string};
  source:SubmissionFile|null; replacements:SubmissionFile[];
};




type ExpenseValues = {
  transportation:string;
  purchase8:string;
  purchase10:string;
  netPrintCost:string;
  postageCost:string;
};

const blankExpense: ExpenseValues = {
  transportation:"",
  purchase8:"",
  purchase10:"",
  netPrintCost:"",
  postageCost:"",
};

type NamedCount = { name:string; count:number };
export type DashboardData = {
  month:string;
  counts:{
    totalRequests:number; effectiveJobs:number; implemented:number; scheduled:number;
    cancelled:number; open:number; assigned:number; stopped:number; draft:number;
    executionRate:number|null; cancellationRate:number|null;
  };
  finance:{
    bookedInvoice:number; bookedPayment:number; bookedGrossProfit:number;
    bookedGrossMargin:number|null; implementedInvoice:number;
    implementedPayment:number; implementedGrossProfit:number;
  };
  cancellationReasons:NamedCount[];
  cancellationTreatments:NamedCount[];
  clients:Array<NamedCount & {invoice:number;payment:number;grossProfit:number;cancelled:number}>;
};

export type StaffPerformanceData = {
  profile:{id:string;displayName:string;rank:string;areaLabels:string[];nearestStation:string};
  performance:{from?:string;through?:string;
    requestHistory?:{basis:"caseId+staffId";complete:boolean;totalRequests:number|null;knownUniqueRequests:number;duplicateRows:number;issues:string[]};
    totals:{assignedJobs:number;implementedJobs:number;scheduledJobs:number;cancelledJobs:number;preContactLate:number;reportLate:number;salesFloorLate:number;invoice:number;payment:number;grossProfit:number};
    clients:NamedCount[]; makers:NamedCount[]; menus:NamedCount[]; stores:NamedCount[]; months:NamedCount[];
    recentJobs:Array<{id:string;dateKey:string;clientName:string;storeName:string;makerName:string;menuName:string;cancelled:boolean}>;
  };
};




type SetupWizardResult = {
  inspectionId:string;
  expiresAt:string;
  shiftSpreadsheet:{
    id:string;
    title:string;
    sampleSheet:string;
    monthTabs:string[];
    header:{
      headerRow:number;
      score:number;
      columns:Record<string,string>;
      missingRequired:string[];
    };
    formulaColumns:string[];
    validationColumns:string[];
  };
  staffSpreadsheet:{
    id:string;
    title:string;
    sampleSheet:string;
    header:{
      headerRow:number;
      score:number;
      columns:Record<string,string>;
      missingRequired:string[];
    };
    activeSheetsFound:string[];
    excludedSheetsFound:string[];
  };
  warnings:string[];
  draft:Record<string,unknown>;
};

type MonthSheetPreview = {
  ready:boolean;
  errors:string[];
  warnings:string[];
  plan:{
    targetMonth:string;
    sourceMonth:string;
    sourceSheetId:number;
    inputColumns:string[];
    formulaColumns:string[];
    clearRanges:string[];
  };
  activation:{
    mappingEnabled:boolean;
    monthCreationEnabled:boolean;
    verifiedCopy:boolean;
  };
};

type MonthHistoryRun = {
  id:string;
  status?:string;
  sourceMonth?:string;
  targetMonth?:string;
  errorMessage?:string;
  startedAt?:string;
};



type LocalGasFile = {
  filename:string;
  source:string;
  size:number;
};

type GasSecretFinding = {
  id:string;
  filename:string;
  line:number;
  risk:"critical"|"high"|"medium";
  category:string;
  label:string;
  evidenceMasked:string;
  recommendation:string;
};

type GasAuditFindingView = {
  id:string;
  filename?:string;
  line:number;
  risk:string;
  category:string;
  title:string;
  evidence:string;
  recommendation:string;
  affectedColumns?:string[];
};

type GasAuditView = {
  gasAuditId:string;
  report:{
    grade:string;
    score:number;
    blockers:number;
    summary:Record<string,number>;
    findings:GasAuditFindingView[];
  };
};

type PilotCheck = {
  key:string;
  label:string;
  ok:boolean;
};

type PilotReadiness = {
  ready:boolean;
  checks:PilotCheck[];
  blockedCount:number;
  deadLetterCount:number;
  recentQueues:Array<{
    id:string;
    status?:string;
    sheetName?:string;
    startRow?:number;
    endRow?:number;
    errorMessage?:string;
  }>;
};

type PilotRolloutStatus = {
  rolloutId:string;
  releaseId:string;
  status:"preparing"|"active"|"blocked"|"stopped"|"review_required"|
    "expansion_review_pending"|"expansion_blocked"|"expansion_approved"|"expansion_rejected";
  participantCount:number;
  startedAt:string|null;
  endsAt:string|null;
  lastHealth:null|{
    action:"continue"|"watch"|"pause";
    observedAt:string|null;
    alerts:Array<{key:string;label:string;value:number;threshold:number;severity:string}>;
  };
};

type PilotExpansionCheck = {
  key:string;
  label:string;
  passed:boolean;
  blocking:boolean;
  actual:string|number|boolean;
  required:string;
};

type PilotExpansionAutomated = {
  pilotCompleted:boolean;
  participantCount:number;
  durationDays:number;
  inviteFailures:number;
  healthRunCount:number;
  expectedHealthRuns:number;
  monitoringCoveragePct:number;
  monitorFailureCount:number;
  criticalAlertCount:number;
  watchAlertCount:number;
  lastHealthAction:"continue"|"watch"|"pause"|"missing";
};

type PilotOutcomeValues = {
  totalCases:string;
  completedCases:string;
  moneyDiffYen:string;
  doubleBookings:string;
  mailTargetDiff:string;
  pdfDiff:string;
  manualQueue:string;
  supportCases:string;
  evidenceRefs:string;
  notes:string;
};

type PilotExpansionData = {
  rollout:null|{rolloutId:string;releaseId:string;status:string;participantCount:number;startedAt:string|null;endsAt:string|null};
  automated:PilotExpansionAutomated|null;
  review:null|{
    status:string;
    submittedAt:string|null;
    approvedAt:string|null;
    rejectedAt:string|null;
    decisionNote:string;
    fingerprint:string;
    currentAdminCanApprove:boolean;
    outcome:null|Record<string,unknown>;
    automated:PilotExpansionAutomated|null;
    gate:null|{
      eligible:boolean;
      completionRatePct:number;
      checks:PilotExpansionCheck[];
      blockers:PilotExpansionCheck[];
      warnings:PilotExpansionCheck[];
      fingerprint:string;
    };
  };
};

type StagedRolloutData = {
  stagedRolloutId:string;
  pilotRolloutId:string;
  releaseId:string;
  status:"ready"|"wave_preparing"|"observing"|"paused"|"stopped"|"completed";
  targetCount:number;
  wavePlan:Array<{waveNumber:number;startOffset:number;size:number;cumulativeCount:number}>;
  currentWave:number;
  deliveredCount:number;
  observationHours:number;
  requiredContinueRuns:number;
  consecutiveContinueRuns:number;
  criticalAlertCount:number;
  monitorFailureCount:number;
  inviteFailureCount:number;
  currentWaveStartedAt:string|null;
  lastHealth:null|{
    action:"continue"|"watch"|"pause"|"missing";
    observedAt:string|null;
    alerts:Array<{key:string;label:string;value:number;threshold:number;severity:string}>;
  };
  gate:{
    allowed:boolean;
    nextWave:null|{waveNumber:number;startOffset:number;size:number;cumulativeCount:number};
    checks:Array<{key:string;label:string;passed:boolean;actual:string|number|boolean;required:string}>;
    blockers:Array<{key:string;label:string;passed:boolean;actual:string|number|boolean;required:string}>;
    fingerprint:string;
  };
};

type ProductionManualChecks = {
  backupVerified:boolean;
  restoreTestPassed:boolean;
  gasHighCriticalZero:boolean;
  stagingSmokeGo:boolean;
  legalApproved:boolean;
  productionSecretsConfigured:boolean;
  cloudMonitoringReady:boolean;
  domainTlsReady:boolean;
  migrationPlanReady:boolean;
  rollbackPlanReady:boolean;
};

type ProductionControlData = {
  environment:string;
  rehearsalCertified:boolean;
  rehearsalFingerprint:string;
  stagedRollout:null|{
    stagedRolloutId:string;
    releaseId:string;
    status:string;
    targetCount:number;
    currentWave:number;
    deliveredCount:number;
    criticalAlertCount:number;
    monitorFailureCount:number;
    inviteFailureCount:number;
    lastHealthAction:string;
    completedAt:string|null;
  };
  review:null|{
    status:string;
    manual:ProductionManualChecks|null;
    evidenceRefs:string[];
    note:string;
    decisionNote:string;
    fingerprint:string;
    submittedAt:string|null;
    executiveApprovedAt:string|null;
    executiveRejectedAt:string|null;
    enabledAt:string|null;
    currentAdminCanExecutiveApprove:boolean;
    currentAdminCanEnable:boolean;
    gate:null|{
      eligible:boolean;
      checks:Array<{key:string;label:string;passed:boolean;actual:string|number|boolean;required:string}>;
      blockers:Array<{key:string;label:string;passed:boolean;actual:string|number|boolean;required:string}>;
      fingerprint:string;
    };
  };
  importedApproval:null|{
    approvalPackageId:string;
    status:string;
    releaseId:string;
    stagedRolloutId:string;
    sourceProjectId:string;
    targetProjectId:string;
    keyId:string;
    releaseFingerprint:string;
    rehearsalFingerprint:string;
    executiveApprovedEmail:string;
    issuedAt:string|null;
    expiresAt:string|null;
    importedAt:string|null;
    usedAt:string|null;
    currentAdminCanEnable:boolean;
  };
  control:{
    productionEnabled:boolean;
    emergencyLock:boolean;
    generation:number;
    activeStagedRolloutId:string;
    activeApprovalPackageId:string;
    pendingApprovalPackageId:string;
    emergencyReason:string;
    enabledAt:string|null;
    lockedAt:string|null;
  };
};

type ProductionRehearsalMetrics = {
  freezeConfirmed:boolean;firestoreExportComplete:boolean;storageManifestComplete:boolean;authExportComplete:boolean;
  sourceDocumentCount:number;sourceStorageObjectCount:number;sourceAuthUserCount:number;sourceSnapshotSha256:string;
  restoreComplete:boolean;restoredDocumentCount:number;restoredStorageObjectCount:number;restoredAuthUserCount:number;restoredSnapshotSha256:string;
  securityRulesDeployed:boolean;indexesReady:boolean;sampleMismatchCount:number;permissionProbeFailures:number;smokeFailures:number;
  migrationDryRunComplete:boolean;plannedMigrationCount:number;dryRunAppliedCount:number;migrationDiffCount:number;
  rollbackComplete:boolean;rollbackRtoMinutes:number;rollbackDataLossMinutes:number;postRollbackSmokeFailures:number;evidenceRefs:string[];
};

type ProductionRehearsalData = {
  rehearsalId:string;stagedRolloutId:string;releaseId:string;status:string;
  plan:null|{releaseId:string;sourceProjectId:string;restoreProjectId:string;backupBucket:string;maxRtoMinutes:number;maxRpoMinutes:number};
  planFingerprint:string;metrics:ProductionRehearsalMetrics|null;
  gate:null|{eligible:boolean;checks:Array<{key:string;label:string;passed:boolean;actual:string|number|boolean;required:string}>;blockers:Array<{key:string;label:string;passed:boolean;actual:string|number|boolean;required:string}>;fingerprint:string};
  createdAt:string|null;completedAt:string|null;abortedAt:string|null;abortedReason:string;
};

type ProductionCutoverReadiness = {
  signedApprovalReady:boolean;changeFreezeConfirmed:boolean;backupReferenceReady:boolean;rollbackOwnerAssigned:boolean;
  monitoringDashboardsReady:boolean;incidentChannelReady:boolean;supportRosterReady:boolean;smokePlanReady:boolean;migrationOwnerAssigned:boolean;
};
type ProductionCutoverObservation = {
  observedAtMs:number;authenticationAttempts:number;authenticationFailures:number;callableRequests:number;callableFailures:number;p95LatencyMs:number;
  sheetWriteFailures:number;notificationFailures:number;queueBacklog:number;smokeFailures:number;dataMismatchCount:number;criticalIncidentCount:number;monitoringProbeFailures:number;evidenceRefs:string[];
};
type ProductionCutoverGate = {
  action:"go"|"watch"|"pause"|"rollback_required"|"complete";phase:string;elapsedMinutes:number;
  checks:Array<{key:string;label:string;severity:string;passed:boolean;actual:string|number|boolean;required:string}>;
  blockers:Array<{key:string;label:string}>;rollbackBlockers:Array<{key:string;label:string}>;warnings:Array<{key:string;label:string}>;fingerprint:string;
};
type ProductionCutoverData = {
  runId:string;releaseId:string;approvalPackageId:string;status:string;windowStart:string;
  readiness:ProductionCutoverReadiness;readinessEvidenceRefs:string[];
  timeline:Array<{key:string;offsetMinutes:number;label:string;objective:string}>;
  lastObservation:ProductionCutoverObservation|null;consecutiveHealthyObservations:number;gate:ProductionCutoverGate|null;
  createdAt:string|null;completedAt:string|null;cancelledAt:string|null;rollbackStartedAt:string|null;rollbackReason:string;
};

type ProductionSloPolicy = {
  availabilityTargetPercent:number;authSuccessTargetPercent:number;callableSuccessTargetPercent:number;sheetWriteSuccessTargetPercent:number;notificationSuccessTargetPercent:number;
  p95LatencyTargetMs:number;queueOldestTargetMinutes:number;observationStaleWarnMinutes:number;observationStaleCriticalMinutes:number;requiredHealthyRunsForRecovery:number;
};
type ProductionSloEvaluation = {
  health:"healthy"|"at_risk"|"incident";severity:"SEV1"|"SEV2"|"SEV3"|null;incidentRequired:boolean;incidentKind:string|null;
  signals:Array<{key:string;label:string;passed:boolean;severity:string|null;actual:number|string;required:string}>;
  failedSignals:Array<{key:string;label:string;severity:string|null}>;
  windowResults:Array<{windowMinutes:number;totalRequests:number;failedRequests:number;availabilityPercent:number;burnRate:number}>;
  errorBudgetConsumedPercent:number;errorBudgetRemainingPercent:number;observationAgeMinutes:number|null;fingerprint:string;alertFingerprint:string;
};
type ProductionIncident = {
  incidentId:string;incidentNumber:string;releaseId:string;status:string;currentSeverity:string;highestSeverity:string;incidentKind:string;title:string;ownerName:string;
  failedSignalKeys:string[];recoveryHealthyRuns:number;updateCount:number;openedAt:string|null;acknowledgedAt:string|null;resolvedAt:string|null;rootCause:string;resolutionSummary:string;preventionAction:string;
};
type ProductionSloDashboard = {
  policy:ProductionSloPolicy;snapshot:null|{releaseId:string;policy:ProductionSloPolicy;evaluation:ProductionSloEvaluation|null;lastObservedAt:string|null;updatedAt:string|null};
  openIncident:ProductionIncident|null;recentIncidents:ProductionIncident[];
};
type ProductionSloObservationInput = {
  authenticationAttempts:number;authenticationFailures:number;callableRequests:number;callableFailures:number;sheetWriteAttempts:number;sheetWriteFailures:number;
  notificationAttempts:number;notificationFailures:number;p95LatencyMs:number;queueOldestAgeMinutes:number;dataMismatchCount:number;criticalOutageCount:number;monitoringProbeFailures:number;evidenceRefs:string[];
};
type ProductionTelemetryMetricKey = Exclude<keyof ProductionSloObservationInput,"evidenceRefs">;
type ProductionTelemetryStatus = {
  configured:boolean;enabled:boolean;projectId:string;metrics:Record<ProductionTelemetryMetricKey,string>;fingerprint:string;status:string;
  verifiedAt:string|null;lastCollectedAt:string|null;lastAttemptAt:string|null;lastWindowEnd:string|null;lastObservationId:string;lastRunId:string;lastError:string;
  exporterStatus:string;lastExportedAt:string|null;lastExportWindowEnd:string|null;lastExportRunId:string;lastExportError:string;
};
type ProductionDeploymentReadiness = {
  ready:boolean;
  checks:Array<{key:string;label:string;passed:boolean;actual:string|number|boolean;required:string}>;
  blockers:Array<{key:string;label:string;passed:boolean;actual:string|number|boolean;required:string}>;
  fingerprint:string;exportAgeMinutes:number|null;collectAgeMinutes:number|null;
  environment:string;runtimeProjectId:string;expectedProjectId:string;releaseApprovalPackageId:string;
};

type CutoverReadinessInput = Omit<ProductionCutoverReadiness,"signedApprovalReady">;
type CutoverObservationInput = Omit<ProductionCutoverObservation,"observedAtMs">;

const blankProductionManual:ProductionManualChecks = {
  backupVerified:false,
  restoreTestPassed:false,
  gasHighCriticalZero:false,
  stagingSmokeGo:false,
  legalApproved:false,
  productionSecretsConfigured:false,
  cloudMonitoringReady:false,
  domainTlsReady:false,
  migrationPlanReady:false,
  rollbackPlanReady:false,
};

const productionManualLabels:Array<[keyof ProductionManualChecks,string]> = [
  ["backupVerified","本番前バックアップ"],
  ["restoreTestPassed","復元演習"],
  ["gasHighCriticalZero","GAS高・重大リスク0件"],
  ["stagingSmokeGo","stagingスモークGO"],
  ["legalApproved","法務・社内規程確認"],
  ["productionSecretsConfigured","本番Secret設定"],
  ["cloudMonitoringReady","本番監視・通知"],
  ["domainTlsReady","独自ドメイン・TLS"],
  ["migrationPlanReady","移行計画"],
  ["rollbackPlanReady","切戻し計画"],
];
const rehearsalBackedManualKeys=new Set<keyof ProductionManualChecks>(["backupVerified","restoreTestPassed","migrationPlanReady","rollbackPlanReady"]);

const blankRehearsalMetrics:ProductionRehearsalMetrics={
  freezeConfirmed:false,firestoreExportComplete:false,storageManifestComplete:false,authExportComplete:false,
  sourceDocumentCount:0,sourceStorageObjectCount:0,sourceAuthUserCount:0,sourceSnapshotSha256:"",
  restoreComplete:false,restoredDocumentCount:0,restoredStorageObjectCount:0,restoredAuthUserCount:0,restoredSnapshotSha256:"",
  securityRulesDeployed:false,indexesReady:false,sampleMismatchCount:0,permissionProbeFailures:0,smokeFailures:0,
  migrationDryRunComplete:false,plannedMigrationCount:0,dryRunAppliedCount:0,migrationDiffCount:0,
  rollbackComplete:false,rollbackRtoMinutes:60,rollbackDataLossMinutes:0,postRollbackSmokeFailures:0,
  evidenceRefs:["freeze","firestore-export","storage-manifest","auth-export","restore-validation","migration-dry-run","rollback-drill"],
};

const blankCutoverReadiness:CutoverReadinessInput={changeFreezeConfirmed:false,backupReferenceReady:false,rollbackOwnerAssigned:false,monitoringDashboardsReady:false,incidentChannelReady:false,supportRosterReady:false,smokePlanReady:false,migrationOwnerAssigned:false};
const cutoverReadinessLabels:Array<[keyof CutoverReadinessInput,string]>=[
  ["changeFreezeConfirmed","変更凍結"],["backupReferenceReady","バックアップ参照"],["rollbackOwnerAssigned","切戻し責任者"],["monitoringDashboardsReady","監視ダッシュボード"],
  ["incidentChannelReady","障害連絡チャネル"],["supportRosterReady","当日サポート体制"],["smokePlanReady","本番smoke手順"],["migrationOwnerAssigned","移行責任者"],
];
const blankCutoverObservation:CutoverObservationInput={authenticationAttempts:0,authenticationFailures:0,callableRequests:0,callableFailures:0,p95LatencyMs:0,sheetWriteFailures:0,notificationFailures:0,queueBacklog:0,smokeFailures:0,dataMismatchCount:0,criticalIncidentCount:0,monitoringProbeFailures:0,evidenceRefs:["cloud-monitoring","production-smoke"]};
const defaultSloPolicy:ProductionSloPolicy={availabilityTargetPercent:99.9,authSuccessTargetPercent:99.5,callableSuccessTargetPercent:99.5,sheetWriteSuccessTargetPercent:99,notificationSuccessTargetPercent:98,p95LatencyTargetMs:2000,queueOldestTargetMinutes:15,observationStaleWarnMinutes:15,observationStaleCriticalMinutes:30,requiredHealthyRunsForRecovery:3};
const blankSloObservation:ProductionSloObservationInput={authenticationAttempts:1000,authenticationFailures:0,callableRequests:2000,callableFailures:0,sheetWriteAttempts:500,sheetWriteFailures:0,notificationAttempts:500,notificationFailures:0,p95LatencyMs:800,queueOldestAgeMinutes:2,dataMismatchCount:0,criticalOutageCount:0,monitoringProbeFailures:0,evidenceRefs:["cloud-monitoring/slo","operations/hourly-rollup"]};
const sloPolicyFields:Array<[keyof ProductionSloPolicy,string,number]>=[["availabilityTargetPercent","可用性 %",0.1],["authSuccessTargetPercent","認証成功 %",0.1],["callableSuccessTargetPercent","Functions成功 %",0.1],["sheetWriteSuccessTargetPercent","スプシ成功 %",0.1],["notificationSuccessTargetPercent","通知成功 %",0.1],["p95LatencyTargetMs","p95目標 ms",100],["queueOldestTargetMinutes","queue目標 分",1],["observationStaleWarnMinutes","監視断警告 分",1],["observationStaleCriticalMinutes","監視断重大 分",1],["requiredHealthyRunsForRecovery","復旧連続回数",1]];
const sloObservationFields:Array<[Exclude<keyof ProductionSloObservationInput,"evidenceRefs">,string]>=[["authenticationAttempts","認証試行"],["authenticationFailures","認証失敗"],["callableRequests","Functions要求"],["callableFailures","Functions失敗"],["sheetWriteAttempts","スプシ試行"],["sheetWriteFailures","スプシ失敗"],["notificationAttempts","通知試行"],["notificationFailures","通知失敗"],["p95LatencyMs","p95 ms"],["queueOldestAgeMinutes","最古queue 分"],["dataMismatchCount","データ差異"],["criticalOutageCount","重大停止"],["monitoringProbeFailures","監視probe失敗"]];
const defaultTelemetryMetrics:Record<ProductionTelemetryMetricKey,string>={authenticationAttempts:"custom.googleapis.com/lip_knots/authentication_attempts",authenticationFailures:"custom.googleapis.com/lip_knots/authentication_failures",callableRequests:"custom.googleapis.com/lip_knots/callable_requests",callableFailures:"custom.googleapis.com/lip_knots/callable_failures",sheetWriteAttempts:"custom.googleapis.com/lip_knots/sheet_write_attempts",sheetWriteFailures:"custom.googleapis.com/lip_knots/sheet_write_failures",notificationAttempts:"custom.googleapis.com/lip_knots/notification_attempts",notificationFailures:"custom.googleapis.com/lip_knots/notification_failures",p95LatencyMs:"custom.googleapis.com/lip_knots/p95_latency_ms",queueOldestAgeMinutes:"custom.googleapis.com/lip_knots/queue_oldest_age_minutes",dataMismatchCount:"custom.googleapis.com/lip_knots/data_mismatch_count",criticalOutageCount:"custom.googleapis.com/lip_knots/critical_outage_count",monitoringProbeFailures:"custom.googleapis.com/lip_knots/monitoring_probe_failures"};

const demoProductionControl:ProductionControlData={environment:"production",rehearsalCertified:true,rehearsalFingerprint:"48d1c7a25d933b9f69ee7d1b27b104b7812a5c64fdb9fd3668d9b0ed436e71fa",stagedRollout:{stagedRolloutId:"demo-rollout-v56",releaseId:"v5.6.0",status:"completed",targetCount:42,currentWave:3,deliveredCount:42,criticalAlertCount:0,monitorFailureCount:0,inviteFailureCount:0,lastHealthAction:"completed",completedAt:"2026-07-13T09:00:00.000Z"},review:{status:"enabled",manual:{...blankProductionManual,backupVerified:true,restoreTestPassed:true,gasHighCriticalZero:true,stagingSmokeGo:true,legalApproved:true,productionSecretsConfigured:true,cloudMonitoringReady:true,domainTlsReady:true,migrationPlanReady:true,rollbackPlanReady:true},evidenceRefs:["backup","restore","audit","smoke","monitoring"],note:"v5.6 production release",decisionNote:"全条件を確認し承認",fingerprint:"80ad39a263ba3ad393ea96f8817714aa9d71d84f74da8fdb78d6dbfc968b7850",submittedAt:"2026-07-13T07:00:00.000Z",executiveApprovedAt:"2026-07-13T07:30:00.000Z",executiveRejectedAt:null,enabledAt:"2026-07-13T09:00:00.000Z",currentAdminCanExecutiveApprove:false,currentAdminCanEnable:false,gate:{eligible:true,checks:[{key:"staged_rollout",label:"段階配布42名完了",passed:true,actual:42,required:"30〜50名"},{key:"rehearsal",label:"復元・切戻し演習",passed:true,actual:true,required:"合格"},{key:"monitoring",label:"Cloud Monitoring",passed:true,actual:true,required:"接続済み"}],blockers:[],fingerprint:"925fce7e608cb0e4d860ce998cd12c13f571de050869dbf07239d5df4e44ba53"}},importedApproval:{approvalPackageId:"demo-approval-v56",status:"used",releaseId:"v5.6.0",stagedRolloutId:"demo-rollout-v56",sourceProjectId:"lip-knots-staging",targetProjectId:"lip-knots-production",keyId:"production-signing-v1",releaseFingerprint:"f043c45a0382c3d3c669b53ac41e2fe0da0f6d62b928b31b036cb2171ef88a2b",rehearsalFingerprint:"48d1c7a25d933b9f69ee7d1b27b104b7812a5c64fdb9fd3668d9b0ed436e71fa",executiveApprovedEmail:"executive@example.jp",issuedAt:"2026-07-13T08:20:00.000Z",expiresAt:"2026-07-13T09:20:00.000Z",importedAt:"2026-07-13T08:30:00.000Z",usedAt:"2026-07-13T09:00:00.000Z",currentAdminCanEnable:false},control:{productionEnabled:true,emergencyLock:false,generation:42,activeStagedRolloutId:"demo-rollout-v56",activeApprovalPackageId:"demo-approval-v56",pendingApprovalPackageId:"",emergencyReason:"",enabledAt:"2026-07-13T09:00:00.000Z",lockedAt:null}};
const demoProductionCutover:ProductionCutoverData={runId:"demo-cutover-v56",releaseId:"v5.6.0",approvalPackageId:"demo-approval-v56",status:"monitoring",windowStart:"2026-07-13T09:00:00.000Z",readiness:{signedApprovalReady:true,changeFreezeConfirmed:true,backupReferenceReady:true,rollbackOwnerAssigned:true,monitoringDashboardsReady:true,incidentChannelReady:true,supportRosterReady:true,smokePlanReady:true,migrationOwnerAssigned:true},readinessEvidenceRefs:["evidence/change-freeze.md","evidence/rollback-owner.md","evidence/monitoring-dashboard.url"],timeline:[{key:"t-60",offsetMinutes:-60,label:"T−60",objective:"変更凍結・backup確認"},{key:"t-15",offsetMinutes:-15,label:"T−15",objective:"GO判断"},{key:"t0",offsetMinutes:0,label:"T±0",objective:"本番有効化"},{key:"t+15",offsetMinutes:15,label:"T＋15",objective:"初期smoke"},{key:"t+60",offsetMinutes:60,label:"T＋60",objective:"業務導線確認"},{key:"t+240",offsetMinutes:240,label:"T＋4h",objective:"中間SLO確認"},{key:"t+1440",offsetMinutes:1440,label:"T＋24h",objective:"切替完了固定"}],lastObservation:{observedAtMs:Date.parse("2026-07-14T09:00:00.000Z"),authenticationAttempts:2380,authenticationFailures:1,callableRequests:6240,callableFailures:2,p95LatencyMs:842,sheetWriteFailures:0,notificationFailures:0,queueBacklog:1,smokeFailures:0,dataMismatchCount:0,criticalIncidentCount:0,monitoringProbeFailures:0,evidenceRefs:["cloud-monitoring://demo","production-smoke://demo"]},consecutiveHealthyObservations:12,gate:{action:"go",phase:"T+24h-monitoring",elapsedMinutes:1380,checks:[{key:"auth",label:"認証成功率",severity:"rollback",passed:true,actual:"99.96%",required:"99.5%以上"},{key:"functions",label:"Functions成功率",severity:"rollback",passed:true,actual:"99.97%",required:"99.5%以上"},{key:"latency",label:"p95レイテンシ",severity:"pause",passed:true,actual:842,required:"2000ms以下"},{key:"data",label:"データ差異",severity:"rollback",passed:true,actual:0,required:"0件"}],blockers:[],rollbackBlockers:[],warnings:[],fingerprint:"6d606d8ebaa7c1a41683b1d486be87075b946511a5d560671ea24c75ea1e86df"},createdAt:"2026-07-13T08:00:00.000Z",completedAt:null,cancelledAt:null,rollbackStartedAt:null,rollbackReason:""};
const demoProductionSlo:ProductionSloDashboard={policy:defaultSloPolicy,snapshot:{releaseId:"v5.6.0",policy:defaultSloPolicy,lastObservedAt:"2026-07-14T09:00:00.000Z",updatedAt:"2026-07-14T09:00:04.000Z",evaluation:{health:"healthy",severity:null,incidentRequired:false,incidentKind:null,signals:[{key:"auth_success",label:"認証成功率",passed:true,severity:null,actual:99.96,required:"99.5%以上"},{key:"callable_success",label:"Functions成功率",passed:true,severity:null,actual:99.97,required:"99.5%以上"},{key:"sheet_success",label:"スプシ書込成功率",passed:true,severity:null,actual:100,required:"99%以上"},{key:"notification_success",label:"通知成功率",passed:true,severity:null,actual:100,required:"98%以上"},{key:"latency",label:"p95レイテンシ",passed:true,severity:null,actual:842,required:"2000ms以下"},{key:"queue",label:"queue最古滞留",passed:true,severity:null,actual:1,required:"15分以下"},{key:"integrity",label:"データ整合性",passed:true,severity:null,actual:0,required:"0件"},{key:"monitoring",label:"監視probe",passed:true,severity:null,actual:0,required:"0件"}],failedSignals:[],windowResults:[{windowMinutes:60,totalRequests:8620,failedRequests:3,availabilityPercent:99.965,burnRate:.35},{windowMinutes:360,totalRequests:48740,failedRequests:12,availabilityPercent:99.975,burnRate:.25},{windowMinutes:1440,totalRequests:181230,failedRequests:48,availabilityPercent:99.974,burnRate:.26},{windowMinutes:43200,totalRequests:4268140,failedRequests:1218,availabilityPercent:99.971,burnRate:.29}],errorBudgetConsumedPercent:28.5,errorBudgetRemainingPercent:71.5,observationAgeMinutes:4,fingerprint:"e915c30d67904fdb5e0f2c6222dc8ba4f70deeb2280a89ef5fa940d23dd3361b",alertFingerprint:"healthy"}},openIncident:null,recentIncidents:[{incidentId:"demo-inc-0711",incidentNumber:"INC-20260711-A38F21",releaseId:"v5.6.0",status:"resolved",currentSeverity:"SEV3",highestSeverity:"SEV3",incidentKind:"latency",title:"p95レイテンシ一時上昇",ownerName:"運用担当",failedSignalKeys:["latency"],recoveryHealthyRuns:3,updateCount:4,openedAt:"2026-07-11T03:20:00.000Z",acknowledgedAt:"2026-07-11T03:24:00.000Z",resolvedAt:"2026-07-11T03:48:00.000Z",rootCause:"外部API応答の一時遅延",resolutionSummary:"再試行制御で正常化を確認",preventionAction:"外部APIの遅延アラートを追加"}]};
const demoTelemetryStatus:ProductionTelemetryStatus={configured:true,enabled:true,projectId:"lip-knots-production",metrics:defaultTelemetryMetrics,fingerprint:"d4f0f2e4aa8078ad97b5734e635914d14189cdb8247e341a187ad632fd74b36c",status:"collecting",verifiedAt:"2026-07-13T08:42:00.000Z",lastCollectedAt:"2026-07-14T09:00:04.000Z",lastAttemptAt:"2026-07-14T09:00:00.000Z",lastWindowEnd:"2026-07-14T09:00:00.000Z",lastObservationId:"demo-observation-v46",lastRunId:"demo-ingest-v46",lastError:"",exporterStatus:"publishing",lastExportedAt:"2026-07-14T09:01:02.000Z",lastExportWindowEnd:"2026-07-14T09:00:00.000Z",lastExportRunId:"demo-export-v46",lastExportError:""};
const demoDeploymentReadiness:ProductionDeploymentReadiness={ready:true,checks:[
  ["environment","production環境","production","production"],["project","実行Project固定","lip-knots-production / lip-knots-production","一致"],["production_enabled","署名承認Release有効",true,"有効・承認IDあり"],["emergency_lock","全体停止なし",false,"false"],["telemetry_config","監視設定",true,"保存済み・ON"],["metric_count","Metric 13指標",13,"13"],["tenant_isolation","企業ラベル分離",true,"company_id必須"],["telemetry_verified","接続テスト",true,"合格"],["exporter","実測生成","publishing","publishing"],["export_fresh","生成鮮度",1,"10分以内"],["collector","SLO取込","collecting","collecting"],["collect_fresh","取込鮮度",4,"10分以内"],
].map(([key,label,actual,required])=>({key:String(key),label:String(label),passed:true,actual:actual as string|number|boolean,required:String(required)})),blockers:[],fingerprint:"9a9a9075e22f4816bc46434e3d8b62a4f658be126bcbce915cf038bcfbed70d1",exportAgeMinutes:1,collectAgeMinutes:4,environment:"production",runtimeProjectId:"lip-knots-production",expectedProjectId:"lip-knots-production",releaseApprovalPackageId:"demo-approval-v56"};

const blankPilotOutcome:PilotOutcomeValues = {
  totalCases:"20",
  completedCases:"20",
  moneyDiffYen:"0",
  doubleBookings:"0",
  mailTargetDiff:"0",
  pdfDiff:"0",
  manualQueue:"0",
  supportCases:"0",
  evidenceRefs:"evidence/pilot-result.csv\nevidence/monitoring.json",
  notes:"",
};

type RowCreationPreview = {
  ready:boolean;
  errors:string[];
  warnings:string[];
  sheetName:string;
  templateRow:number;
  insertBeforeRow:number;
  insertedRows:number[];
  formulaColumns:string[];
  requiredValidationColumns:string[];
};

const demoPilotReadiness:PilotReadiness = {
  ready:false,
  checks:[
    {key:"shift_read",label:"シフト表の読取同期",ok:true},
    {key:"staff_read",label:"スタッフ名簿の読取同期",ok:true},
    {key:"safe_mapping",label:"安全書込マッピング",ok:true},
    {key:"row_creation",label:"新規行追加",ok:false},
    {key:"case_id",label:"案件ID列",ok:true},
    {key:"feature_flag",label:"管理画面の案件追加",ok:false},
    {key:"blocked_queue",label:"停止中の行追加キューなし",ok:true},
  ],
  blockedCount:0,
  deadLetterCount:0,
  recentQueues:[],
};

type JobForm = {
  workDate:string; clientName:string; storeName:string; makerName:string;
  storeAddress:string; storeNearestStation:string;
  menuName:string; entryTime:string; workTime:string; subcontractorName:string;
  slots:string; basePay:string; publicationMode:"draft"|"immediate"|"scheduled";
  publishAt:string;
};

type JobEditForm = {
  clientName:string; storeName:string; makerName:string; menuName:string;
  storeAddress:string; storeNearestStation:string;
  entryTime:string; workTime:string; subcontractorName:string;
  assignedStaffId:string;
  invoiceBase:string; invoiceBusinessAllowance:string; invoiceRemoteAllowance:string;
  invoiceUrgentAllowance:string; invoiceOutsideAllowance:string; invoiceBusyAllowance:string;
  invoiceMedicalCheck:string; invoiceOther:string;
  staffBasePay:string; staffBusinessAllowance:string; staffRemoteAllowance:string;
  staffUrgentAllowance:string; staffOutsideAllowance:string; staffBusyAllowance:string;
  staffMedicalCheck:string; staffOther:string;
};

const blankJobForm:JobForm = {
  workDate:new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Tokyo",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date()), clientName:"", storeName:"", makerName:"",
  storeAddress:"", storeNearestStation:"",
  menuName:"", entryTime:"9:45", workTime:"10:00～18:00", subcontractorName:"",
  slots:"1", basePay:"10000", publicationMode:"draft", publishAt:"",
};

const blankJobEdit:JobEditForm = {
  clientName:"",storeName:"",makerName:"",menuName:"",entryTime:"",workTime:"",
  storeAddress:"",storeNearestStation:"",
  subcontractorName:"",assignedStaffId:"",
  invoiceBase:"",invoiceBusinessAllowance:"",invoiceRemoteAllowance:"",
  invoiceUrgentAllowance:"",invoiceOutsideAllowance:"",invoiceBusyAllowance:"",
  invoiceMedicalCheck:"",invoiceOther:"",
  staffBasePay:"",staffBusinessAllowance:"",staffRemoteAllowance:"",
  staffUrgentAllowance:"",staffOutsideAllowance:"",staffBusyAllowance:"",
  staffMedicalCheck:"",staffOther:"",
};

const invoiceLabels:Array<[keyof JobEditForm,string]> = [
  ["invoiceBase","請求 基本単価"],["invoiceBusinessAllowance","請求 業務手当"],
  ["invoiceRemoteAllowance","請求 遠方手当"],["invoiceUrgentAllowance","請求 緊急手当"],
  ["invoiceOutsideAllowance","請求 店外手当"],["invoiceBusyAllowance","請求 繁忙手当"],
  ["invoiceMedicalCheck","請求 検査手当"],["invoiceOther","請求 その他"],
];
const staffPayLabels:Array<[keyof JobEditForm,string]> = [
  ["staffBasePay","支払 基本給"],["staffBusinessAllowance","支払 業務手当"],
  ["staffRemoteAllowance","支払 遠方手当"],["staffUrgentAllowance","支払 緊急手当"],
  ["staffOutsideAllowance","支払 店外手当"],["staffBusyAllowance","支払 繁忙手当"],
  ["staffMedicalCheck","支払 検査手当"],["staffOther","支払 その他"],
];


function currentTokyoMonth():string{
  return new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Tokyo",year:"numeric",month:"2-digit"}).format(new Date()).slice(0,7);
}
function yen(value:number):string{return `${Math.round(value).toLocaleString("ja-JP")}円`;}
function percent(value:number|null):string{return value===null?"－":`${(value*100).toFixed(1)}%`;}
function currentPushPermission():NotificationPermission|"unsupported"{
  return typeof Notification==="undefined"?"unsupported":Notification.permission;
}

type IdleCapableWindow = Window & {
  requestIdleCallback?: (callback:()=>void,options?:{timeout:number})=>number;
  cancelIdleCallback?: (handle:number)=>void;
};

function scheduleWhenIdle(task:()=>void):()=>void{
  const idleWindow=window as IdleCapableWindow;
  if(idleWindow.requestIdleCallback){
    const handle=idleWindow.requestIdleCallback(task,{timeout:1500});
    return()=>idleWindow.cancelIdleCallback?.(handle);
  }
  const handle=window.setTimeout(task,250);
  return()=>window.clearTimeout(handle);
}

type StaffDevice = {
  id: string;
  label?: string;
  platform?: string;
  active?: boolean;
  lastSeenAt?: string;
};

const demoStaff: StaffProfile[] = [
  { id:"s1", displayName:"Aさん", emails:["a@example.com","a.sub@example.com"], nearestStation:"津田沼駅", homePrefecture:"千葉県", areaLabels:["首都圏・北関東"], rank:"A", active:true },
  { id:"s2", displayName:"Bさん", emails:["b@example.com"], nearestStation:"船橋駅", homePrefecture:"千葉県", areaLabels:["首都圏・北関東"], rank:"S", active:true },
  { id:"s3", displayName:"Cさん", emails:["c@example.com"], nearestStation:"仙台駅", homePrefecture:"宮城県", areaLabels:["東北"], rank:"A", active:true },
];

const demoJobs: Job[] = [
  { id:"1", workDate:"2026-07-15", clientName:"〇〇デモ", storeName:"イオン津田沼", storeAddress:"千葉県習志野市津田沼1丁目23-1", storeNearestStation:"新津田沼駅", makerName:"〇〇食品", menuName:"試食販売", entryTime:"9:45", workTime:"10:00～18:00", basePay:10000, revision:0, assignedStaffName:"Aさん", assignedStaffId:"s1", status:"assigned", financials:{clientChargeTotal:15000,clientChargeAdditionsTotal:1200,staffPaymentTotal:10000,subcontractorTotal:0} },
  { id:"2", workDate:"2026-07-15", clientName:"〇〇デモ", storeName:"イオン船橋", storeAddress:"千葉県船橋市山手1丁目1-8", storeNearestStation:"新船橋駅", makerName:"〇〇乳業", menuName:"ヨーグルト試食", entryTime:"9:45", workTime:"10:00～18:00", basePay:10500, revision:0, assignedStaffName:"Bさん", assignedStaffId:"s2", status:"assigned", preContact:{}, submissionStatus:{report:{completed:true}}, financials:{clientChargeTotal:15000,clientChargeAdditionsTotal:800,staffPaymentTotal:10500,subcontractorTotal:0} },
  { id:"3", workDate:"2026-07-12", clientName:"△△企画", storeName:"ベイシア成田", makerName:"△△菓子", menuName:"菓子試食", entryTime:"10:45", workTime:"11:00～19:00", basePay:11000, revision:0, assignedStaffName:"Cさん", assignedStaffId:"s3", status:"assigned", financials:{clientChargeTotal:16000,clientChargeAdditionsTotal:1500,staffPaymentTotal:11000,subcontractorTotal:0}, preContactLate:true, submissionStatus:{report:{lateFirstSubmission:true}} },
  { id:"4", workDate:"2026-07-08", clientName:"〇〇デモ", storeName:"イオン幕張", makerName:"〇〇食品", assignedStaffName:"Aさん", assignedStaffId:"s1", status:"cancelled", cancelled:true, cancellationReason:"メーカー都合", cancellationReasonCategory:"maker", cancellationFinancialTreatment:"invoice_only", financials:{clientChargeTotal:15000,clientChargeAdditionsTotal:0,staffPaymentTotal:10000,subcontractorTotal:0} },
 ];

class PanelBoundary extends Component<{children:ReactNode},{failed:boolean}> {
  state={failed:false};
  static getDerivedStateFromError(){return {failed:true};}
  render(){return this.state.failed?<p role="alert">この部分を表示できませんでした。他の画面へは移動できます。必要な入力内容を控えてから、ページを再読み込みしてください。</p>:this.props.children;}
}
function WorkspacePanel({group,view,activeView,visitedViews,active,visited,ready,children}:{group:AdminWorkspace;view:string;activeView:string;visitedViews:string[];active:AdminWorkspace;visited:AdminWorkspace[];ready:boolean;children:ReactNode}) {
  // 初回表示までマウントせず、切替後は入力内容と選択状態を保持する。
  if(!visited.includes(group)||!visitedViews.includes(viewKey(group,view))||!ready)return null;
  return <div className="workspace-panel" data-view={viewKey(group,view)} hidden={active!==group||activeView!==view}><PanelBoundary>{children}</PanelBoundary></div>;
}

const operationsReadLabels = ["導入チェック", "試用状況", "試用結果の確認", "段階配布", "復旧リハーサル", "公開切替", "運用監視", "監視接続", "公開準備", "公開の確認記録"];
function operationsReadIndexes(view: string): number[] {
  switch (view) {
    case "readiness": return [0];
    case "invites": return [1, 2, 3];
    case "release": return [4, 5, 6, 7, 8, 9];
    default: return [];
  }
}
function adminLoginErrorMessage(error: unknown): string {
  const code = typeof error === "object" && error !== null && "code" in error && typeof error.code === "string" ? error.code : "";
  switch (code) {
    case "auth/popup-blocked": return "ログイン画面を開けませんでした。ブラウザーでポップアップを許可して、もう一度お試しください。";
    case "auth/popup-closed-by-user": return "Googleのログイン画面が閉じられました。もう一度ログインしてください。";
    case "auth/unauthorized-domain": return "この画面のアドレスではGoogleログインを利用できません。通常の管理画面からログインしてください。";
    case "auth/network-request-failed": return "Googleに接続できませんでした。通信状態を確認して、もう一度お試しください。";
    default: return "Googleログインを完了できませんでした。時間を置いて、もう一度お試しください。";
  }
}

export default function App() {
  const [identity,setIdentity]=useState<{user:User|null;generation:number}|null>(()=>auth?null:{user:null,generation:0});
  const [rejectedIdentity,setRejectedIdentity]=useState<User|null>(null);
  const observedIdentityRef=useRef<User|null|undefined>(undefined);
  useEffect(()=>{
    const activeAuth=auth;
    if(!activeAuth)return;
    return onAuthStateChanged(activeAuth,current=>{
      if(observedIdentityRef.current!==current){observedIdentityRef.current=current;setRejectedIdentity(null);}
      setIdentity(previous=>previous?.user===current?previous:{user:current,generation:(previous?.generation??0)+1});
    });
  },[]);
  if(!identity)return <main className="login"><section><img src="/logo.png" alt="Lip Knots" /><h1>管理画面</h1><p className="login-check" role="status">ログインを確認中です</p><p className="login-guide">そのままお待ちください。</p></section></main>;
  if(identity.user&&rejectedIdentity===identity.user)return <main className="login"><section><img src="/logo.png" alt="Lip Knots" /><h1>管理画面</h1><p role="alert">管理者の権限を確認できませんでした。ログアウトして、管理用のアカウントを選び直してください。</p><button onClick={()=>auth&&signOut(auth)}>ログアウト</button></section></main>;
  return <AdminSession key={identity.generation} sessionUser={identity.user} onAuthorizationRejected={()=>setRejectedIdentity(identity.user)}/>;
}

function AdminSession({sessionUser,onAuthorizationRejected}:{sessionUser:User|null;onAuthorizationRejected:()=>void}) {
  const [user, setUser] = useState<User | null>(null);
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginMessage, setLoginMessage] = useState("");
  const loginAttemptRef = useRef<object | null>(null);
  useEffect(() => () => { loginAttemptRef.current = null; }, []);
  const [motionPaused,setMotionPaused]=useState(()=>{try{return localStorage.getItem("lkc.admin.motionPaused")==="true";}catch{return false;}});
  function toggleMotion(){setMotionPaused(current=>{const next=!current;try{localStorage.setItem("lkc.admin.motionPaused",String(next));}catch{/* 設定を保存できなくても画面内の切替は利用できる。 */}return next;});}
  const [workspace,setWorkspace]=useState<AdminWorkspace>("overview");
  const [visitedWorkspaces,setVisitedWorkspaces]=useState<AdminWorkspace[]>(["overview"]);
  const [adminSessionReady,setAdminSessionReady]=useState(!firebaseConfigured);
  const [adminAuthorized,setAdminAuthorized]=useState(!firebaseConfigured);
  const [adminShellRetained,setAdminShellRetained]=useState(!firebaseConfigured);
  const [adminAuthorizationRaw,setAdminAuthorizationMessage]=useState("");
  const adminAuthorizationMessage=adminAuthorizationRaw?userMessage(adminAuthorizationRaw,"管理者としてログインできません。アカウントを確認してください。"):"";
  const [adminTokenChecking,setAdminTokenChecking]=useState(false);
  const [adminTokenRevision,setAdminTokenRevision]=useState(0);
  const adminAuthEpochRef=useRef(0);
  const adminAuthorizationReadyRef=useRef(!firebaseConfigured);
  const retryAdminTokenRef=useRef<(()=>void)|null>(null);
  const [recruitmentMailEntry]=useState(()=>isRecruitmentMailEntry(window.location.href));
  const [workspaceView,setWorkspaceView]=useState("home");
  const [operationsLoad,setOperationsLoad]=useState<{view:string;state:"idle"|"loading"|"ready"|"error"}>({view:"",state:"idle"});
  const [operationsRetry,setOperationsRetry]=useState(0);
  const operationsReadsRef=useRef({retry:0,completed:new Set<number>(),failed:new Set<number>()});
  const operationsRequested=workspace==="operations";
  function operationsPanelReady(view:string){return !firebaseConfigured||operationsReadIndexes(view).every(index=>operationsReadsRef.current.completed.has(index));}
  const operationsFailedIndexes=operationsReadIndexes(workspaceView).filter(index=>operationsReadsRef.current.failed.has(index));
  const operationsLoadState=operationsLoad.view===workspaceView?operationsLoad.state:operationsPanelReady(workspaceView)?operationsFailedIndexes.length?"error":"ready":"idle";
  function setOperationsLoadState(state:"idle"|"loading"|"ready"|"error"){setOperationsLoad({view:workspaceView,state});}
  const [visitedViews,setVisitedViews]=useState<string[]>(["overview:home"]);
  function openWorkspace(next:AdminWorkspace,view=workspaceViews[next][0].id){
    if(!workspaceViews[next].some(item=>item.id===view))return;
    // 応募後に初めて開く場合も、ログイン時点の一覧のままにしない。
    if(next==="overview"&&view==="issues"&&firebaseConfigured&&user&&auth?.currentUser===user&&
       adminAuthorized&&adminSessionReady&&adminAuthorizationReadyRef.current&&!adminTokenChecking&&
       !issuesBusy&&!operationLocksRef.current.size&&!sheetIssues.some(item=>item.operation==="case_list.manual")){
      void loadSheetIssues();
    }
    setWorkspaceView(view);
    setVisitedViews(current=>current.includes(viewKey(next,view))?current:[...current,viewKey(next,view)]);
    setVisitedWorkspaces(current=>current.includes(next)?current:[...current,next]);
    setWorkspace(next);
  }
  useEffect(()=>{
    if(adminSessionReady&&recruitmentMailEntry)openWorkspace("jobs","list");
  },[adminSessionReady,recruitmentMailEntry]);
  useEffect(()=>{
    const frame=requestAnimationFrame(()=>{
      if(document.activeElement?.closest(".workspace-panel:not([hidden])"))return;
      document.getElementById("workspace-heading")?.focus({preventScroll:true});
      window.scrollTo({top:0,behavior:"instant"});
    });
    return()=>cancelAnimationFrame(frame);
  },[workspace,workspaceView]);
  const [jobs, setJobs] = useState<Job[]>(firebaseConfigured ? [] : demoJobs);
  const [message, setMessage] = useState("");
  const [queryText, setQueryText] = useState("");
  const [jobListFilter,setJobListFilter]=useState<JobListFilter>("all");
  const [jobPage,setJobPage]=useState(0);
  const [hasMoreJobs,setHasMoreJobs]=useState(false);
  const [jobDirectoryBusy,setJobDirectoryBusy]=useState(false);
  const [jobDirectoryMessage,setJobDirectoryMessage]=useState("");
  const jobCursorRef=useRef<QueryDocumentSnapshot|null>(null);
  const jobAnchorRef=useRef("");
  const jobDirectoryVersionRef=useRef(0);
  const jobDirectoryPendingRef=useRef(false);
  function resetJobPaging(incoming:Job[]){
    jobDirectoryVersionRef.current++;
    jobDirectoryPendingRef.current=false;
    jobCursorRef.current=null;
    jobAnchorRef.current=incoming.at(-1)?.id??"";
    setHasMoreJobs(incoming.length>=100);
    setJobDirectoryBusy(false);
    setJobDirectoryMessage("");
    setJobPage(0);
  }
  const [syncBusy, setSyncBusy] = useState(false);
  const [syncSummary, setSyncSummary] = useState<string>("未実行");
  const [shiftPreviewMonth,setShiftPreviewMonth]=useState("");
  const [shiftPreview,setShiftPreview]=useState<ShiftImportPreview|null>(null);
  useEffect(()=>{
    if(!shiftPreview)return;
    const frame=requestAnimationFrame(()=>{
      const panel=document.getElementById("shift-import");
      panel?.focus({preventScroll:true});
      panel?.scrollIntoView({block:"start"});
    });
    return()=>cancelAnimationFrame(frame);
  },[shiftPreview]);
  const shiftPreviewVersionRef=useRef(0);
  const [staff, setStaff] = useState<StaffProfile[]>(
    firebaseConfigured ? [] : demoStaff
  );
  const [hasMoreStaff,setHasMoreStaff]=useState(false);
  const staffCursorRef=useRef<QueryDocumentSnapshot|null>(null);
  const staffAnchorRef=useRef("");
  function resetStaffPaging(incoming:StaffProfile[]){
    staffCursorRef.current=null;
    staffAnchorRef.current=incoming.at(-1)?.id??"";
    setHasMoreStaff(incoming.length>=500);
  }
  const [staffQuery, setStaffQuery] = useState("");
  const [staffDirectoryMessage,setStaffDirectoryMessage]=useState("");
  const [staffSyncBusy, setStaffSyncBusy] = useState(false);
  const [staffSyncSummary, setStaffSyncSummary] = useState("未実行");
  const [inviteCandidates, setInviteCandidates] = useState<InviteCandidate[]>([]);
  const [selectedInviteIds, setSelectedInviteIds] = useState<string[]>([]);
  const [inviteSubject, setInviteSubject] = useState("Lip Knots Crew ご利用のご案内");
  const [inviteIntro, setInviteIntro] = useState("今後のシフト確認や事前連絡、報告書提出に使用します。");
  const [inviteBusy, setInviteBusy] = useState(false);
  const [pilotReleaseId, setPilotReleaseId] = useState("v5.6.0-pilot");
  const [pilotDurationDays, setPilotDurationDays] = useState("7");
  const [pilotRolloutStatus, setPilotRolloutStatus] = useState<PilotRolloutStatus|null>(null);
  const [pilotExpansion, setPilotExpansion] = useState<PilotExpansionData|null>(null);
  const [pilotOutcome, setPilotOutcome] = useState<PilotOutcomeValues>(blankPilotOutcome);
  const [pilotDecisionNote, setPilotDecisionNote] = useState("");
  const [pilotExpansionBusy, setPilotExpansionBusy] = useState(false);
  const [stagedRollout, setStagedRollout] = useState<StagedRolloutData|null>(null);
  const [stagedObservationHours, setStagedObservationHours] = useState("24");
  const [stagedContinueRuns, setStagedContinueRuns] = useState("12");
  const [stagedRolloutBusy, setStagedRolloutBusy] = useState(false);
  const [productionControl, setProductionControl] = useState<ProductionControlData|null>(firebaseConfigured?null:demoProductionControl);
  const [productionManual, setProductionManual] = useState<ProductionManualChecks>(blankProductionManual);
  const [productionEvidence, setProductionEvidence] = useState("evidence/backup.json\nevidence/restore-test.json\nevidence/gas-audit.json\nevidence/staging-smoke.json\nevidence/rollback-plan.md");
  const [productionNote, setProductionNote] = useState("");
  const [productionDecisionNote, setProductionDecisionNote] = useState("");
  const [approvalPackageText, setApprovalPackageText] = useState("");
  const [approvalPackageExpiresAt, setApprovalPackageExpiresAt] = useState("");
  const [productionKillReason, setProductionKillReason] = useState("");
  const [productionBusy, setProductionBusy] = useState(false);
  const [productionRehearsal, setProductionRehearsal] = useState<ProductionRehearsalData|null>(null);
  const [rehearsalRestoreProject, setRehearsalRestoreProject] = useState("lkc-restore-drill");
  const [rehearsalBackupBucket, setRehearsalBackupBucket] = useState("gs://lkc-production-rehearsal");
  const [rehearsalMetrics, setRehearsalMetrics] = useState<ProductionRehearsalMetrics>(blankRehearsalMetrics);
  const [rehearsalBusy, setRehearsalBusy] = useState(false);
  const [productionCutover, setProductionCutover] = useState<ProductionCutoverData|null>(firebaseConfigured?null:demoProductionCutover);
  const [cutoverReleaseId, setCutoverReleaseId] = useState("v5.6.0");
  const [cutoverWindowStart, setCutoverWindowStart] = useState(()=>new Date(Date.now()+60*60_000).toISOString().slice(0,16));
  const [cutoverReadiness, setCutoverReadiness] = useState<CutoverReadinessInput>(blankCutoverReadiness);
  const [cutoverReadinessEvidence, setCutoverReadinessEvidence] = useState("evidence/change-freeze.md\nevidence/rollback-owner.md\nevidence/monitoring-dashboard.url");
  const [cutoverObservation, setCutoverObservation] = useState<CutoverObservationInput>(blankCutoverObservation);
  const [cutoverBusy, setCutoverBusy] = useState(false);
  const [productionSlo, setProductionSlo] = useState<ProductionSloDashboard|null>(firebaseConfigured?null:demoProductionSlo);
  const [sloPolicy, setSloPolicy] = useState<ProductionSloPolicy>(defaultSloPolicy);
  const [sloObservation, setSloObservation] = useState<ProductionSloObservationInput>(blankSloObservation);
  const [sloBusy, setSloBusy] = useState(false);
  const [telemetryStatus, setTelemetryStatus] = useState<ProductionTelemetryStatus|null>(firebaseConfigured?null:demoTelemetryStatus);
  const [telemetryProjectId, setTelemetryProjectId] = useState(firebaseConfigured?"":"lip-knots-production");
  const [telemetryEnabled, setTelemetryEnabled] = useState(!firebaseConfigured);
  const [telemetryMetrics, setTelemetryMetrics] = useState<Record<ProductionTelemetryMetricKey,string>>(defaultTelemetryMetrics);
  const [telemetryBusy, setTelemetryBusy] = useState(false);
  const [deploymentReadiness, setDeploymentReadiness] = useState<ProductionDeploymentReadiness|null>(firebaseConfigured?null:demoDeploymentReadiness);
  const [deploymentReadinessBusy, setDeploymentReadinessBusy] = useState(false);
  const [productionEvidenceStatus, setProductionEvidenceStatus] = useState<ProductionEvidenceView>({configured:!firebaseConfigured,environment:"production",releaseId:"v5.6.0",evidence:null});
  const [productionEvidenceBusy, setProductionEvidenceBusy] = useState(false);
  const [incidentOwner, setIncidentOwner] = useState("");
  const [incidentNote, setIncidentNote] = useState("");
  const [incidentRootCause, setIncidentRootCause] = useState("");
  const [incidentResolution, setIncidentResolution] = useState("");
  const [incidentPrevention, setIncidentPrevention] = useState("");
  const [incidentEvidence, setIncidentEvidence] = useState("evidence/incident-timeline.md\nevidence/recovery-verification.json");
  const [deviceStaffName, setDeviceStaffName] = useState("");
  const [staffDevices, setStaffDevices] = useState<StaffDevice[]>([]);
  const staffDeviceVersionRef=useRef(0);
  const staffDeviceProfileRef=useRef<StaffProfile|null>(null);
  const [staffDeviceAuthPlan,setStaffDeviceAuthPlan]=useState<StaffDeviceAuthPlan|null>(null);
  const [staffDeviceAuthMessage,setStaffDeviceAuthMessage]=useState("");
  const [staffDeviceStatus,setStaffDeviceStatus]=useState<"idle"|"loading"|"ready"|"error">("idle");
  const [pushEnabled, setPushEnabled] = useState(false);
  const pushActionVersionRef=useRef(0);
  const [selectedAdminJobId, setSelectedAdminJobId] = useState(
    firebaseConfigured ? "" : demoJobs[0]?.id ?? ""
  );
  // 初回の自動選択にも対応。保存値と、本人が入力した変更だけを分けて持つ。
  const [printDraft,setPrintDraft]=useState<{user:User|null;jobId:string;original:string;values:string[]}|null>(null);
  const printJob=jobs.find(job=>job.id===selectedAdminJobId);
  const printItems=printJob?.netPrint===undefined?[]:printJob.netPrint?.items;
  const printKnown=!!printJob&&Array.isArray(printItems)&&printItems.length<=3&&
    printItems.every(item=>typeof item?.number==="string");
  const savedPrint=[0,1,2].map(index=>printKnown?printItems?.[index]?.number??"":"");
  const savedPrintKey=JSON.stringify(savedPrint);
  const draft=printDraft?.user===user&&printDraft.jobId===selectedAdminJobId?printDraft:null;
  const printInputValues=draft?.values??savedPrint;
  const printChanged=!!draft&&JSON.stringify(printInputValues)!==savedPrintKey;
  const printConflict=printChanged&&draft.original!==savedPrintKey;
  const netPrintNumbers=printKnown&&printChanged&&!printConflict?printInputValues:null;
  useEffect(()=>{
    if(printKnown&&draft&&!printChanged)setPrintDraft(null);
  },[draft,printKnown,printChanged]);
  const [resubmitType, setResubmitType] = useState<"report" | "sales_floor">("report");
  const [resubmitReasons, setResubmitReasons] = useState<string[]>(["手ブレで文字が読めません"]);
  const [resubmitNote, setResubmitNote] = useState("");
  const [resubmissions, setResubmissions] = useState<ResubmissionRequest[]>([]);
  const [submissionTimeline, setSubmissionTimeline] = useState<SubmissionGroup[]>([]);
  const [selectedSourceFile, setSelectedSourceFile] = useState<SubmissionFile | null>(null);
  const [comparison, setComparison] = useState<ResubmissionComparison | null>(null);
  const comparisonVersionRef=useRef(0),comparisonRequestRef=useRef<string|null>(null);
  const [timelineBusy, setTimelineBusy] = useState(false);
  const resubmissionPendingRef=useRef(false),resubmissionNeedsReviewRef=useRef(false);
  const [checkRequestList,setResubmissionNeedsReview]=useState(false);
  const resubmissionNeedsReview=checkRequestList||!!selectedSourceFile&&!submissionTimeline.some(group=>
    group.id===selectedSourceFile.submissionId&&group.files.some(file=>file.id===selectedSourceFile.id&&
      file.submissionId===selectedSourceFile.submissionId&&file.status==="completed"));
  const [resubmissionBusy,setResubmissionBusy]=useState(false);
  const reviewPanelRef=useRef<HTMLElement|null>(null);
  const [reviewFocusRequest,setReviewFocusRequest]=useState(0);
  useEffect(()=>{
    if(!reviewFocusRequest||workspace!=="submissions"||workspaceView!=="review")return;
    reviewPanelRef.current?.focus({preventScroll:true});
    reviewPanelRef.current?.scrollIntoView({block:"start"});
  },[reviewFocusRequest,workspace,workspaceView]);
  const [timelineStatus,setTimelineStatus]=useState<"idle"|"loading"|"ready"|"error">("idle");
  const [timelineLoadedKey,setTimelineLoadedKey]=useState("");
  const timelineKey=JSON.stringify([user?.uid??"",selectedAdminJobId,resubmitType]);
  const timelineKeyRef=useRef(timelineKey);
  timelineKeyRef.current=timelineKey;
  const timelineVersionRef=useRef(0);
  const timelinePendingRef=useRef<string|null>(null);
  const timelineReadDeferredRef=useRef(false);
  const timelineReady=timelineStatus==="ready"&&timelineLoadedKey===timelineKey;
  const [sheetIssues, setSheetIssues] = useState<SheetWriteIssue[]>([]);
  const [manualIssuesNextCursor,setManualIssuesNextCursor]=useState<string|null>(null);
  const [issuesBusy, setIssuesBusy] = useState(false);
  const issuesVersionRef=useRef(0),operationEpochRef=useRef(0),resubmissionListVersionRef=useRef(0);
  const operationLocksRef=useRef(new Map<string,symbol>());
  const [operationKeys,setOperationKeys]=useState<string[]>([]);
  const pushBusy=operationKeys.includes("push");
  const [expenseFocusRequest,setExpenseFocusRequest]=useState(0);
  const [expenseJobId, setExpenseJobId] = useState(firebaseConfigured ? "" : demoJobs[0]?.id ?? "");
  const [expenseValues, setExpenseValues] = useState<ExpenseValues>(blankExpense);
  const [expenseNote, setExpenseNote] = useState("");
  const [expenseStatus, setExpenseStatus] = useState("未読込");
  const [expenseBusy, setExpenseBusy] = useState(false);
  const [expenseReady, setExpenseReady] = useState(false);
  const expenseVersionRef = useRef(0);
  const expenseReadyRef = useRef<{jobId:string;user:unknown;reviewVersion?:string;snapshot?:string;blocked?:boolean;holdReason?:string;completionHoldReason?:string}|null>(null);
  const expenseLoadRef = useRef<number|null>(null);
  const expenseWriteRef = useRef<symbol|null>(null);
  const expenseJobHoldReason=expenseReadinessMessage(jobs.find(job=>job.id===expenseJobId));
  useEffect(()=>{
    const ready=expenseReadyRef.current;
    if(!expenseJobHoldReason||!ready||ready.jobId!==expenseJobId||ready.blocked)return;
    ready.blocked=true;ready.holdReason=expenseJobHoldReason;setExpenseReady(false);
  },[expenseJobHoldReason,expenseJobId,expenseReady]);
  const [dashboardMonth, setDashboardMonth] = useState(firebaseConfigured?currentTokyoMonth():"2026-07");
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [dashboardBusy, setDashboardBusy] = useState(false);
  const [dashboardError,setDashboardError]=useState("");
  const dashboardVersionRef=useRef(0),dashboardMonthRef=useRef(dashboardMonth);dashboardMonthRef.current=dashboardMonth;
  useEffect(()=>{if(!firebaseConfigured)void loadDashboard();},[jobs,dashboardMonth]);
  const [cancellationJobId, setCancellationJobId] = useState(demoJobs.find((job)=>!isCancelledJob(job))?.id ?? "");
  const [cancellationReasonCategory, setCancellationReasonCategory] = useState("maker");
  const [cancellationTreatment, setCancellationTreatment] = useState("invoice_and_pay");
  const [cancellationNote, setCancellationNote] = useState("");
  const [performance, setPerformance] = useState<StaffPerformanceData | null>(null);
  const [performanceBusy, setPerformanceBusy] = useState(false);
  const performanceVersionRef=useRef(0);

const [jobForm, setJobForm] = useState<JobForm>(blankJobForm);
const [jobCreateBusy, setJobCreateBusy] = useState(false);
const adminJobActionRef=useRef<object|null>(null);
const [jobEditId, setJobEditId] = useState(demoJobs[0]?.id ?? "");
const [jobEdit, setJobEdit] = useState<JobEditForm>(blankJobEdit);
const [jobEditRevision, setJobEditRevision] = useState(0);
const [jobEditLocationRevision, setJobEditLocationRevision] = useState<number | null>(null);
const [jobEditBusy, setJobEditBusy] = useState(false);
const jobEditContextRef=useRef(0);
  const jobEditBaselineRef=useRef<JobEditForm>(blankJobEdit);
  const expenseDirty=Boolean(expenseReadyRef.current?.snapshot&&expenseReadyRef.current.user===(auth?.currentUser??null)&&expenseReadyRef.current.snapshot!==JSON.stringify([expenseValues,expenseNote]));
  const jobEditDirty=Object.keys(jobEdit).some(key=>jobEdit[key as keyof JobEditForm]!==jobEditBaselineRef.current[key as keyof JobEditForm]);
  useEffect(()=>{
    if(!jobEditDirty&&!expenseDirty)return;
    const preventUnsavedExit=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue="";};
    window.addEventListener("beforeunload",preventUnsavedExit);
    return ()=>window.removeEventListener("beforeunload",preventUnsavedExit);
  },[jobEditDirty,expenseDirty]);

const [exportFrom, setExportFrom] = useState(()=>currentTokyoMonth()+"-01");
const [exportThrough, setExportThrough] = useState(()=>{const [year,month]=currentTokyoMonth().split("-").map(Number);return currentTokyoMonth()+"-"+new Date(Date.UTC(year,month,0)).getUTCDate();});
const [exportGroupBy, setExportGroupBy] = useState<"client"|"maker">("client");
const [exportName, setExportName] = useState("");
const [exportIncludeCancelled, setExportIncludeCancelled] = useState(false);
const [exportBusy, setExportBusy] = useState(false);
const exportRunRef=useRef<object|null>(null);

const [pilotReadiness, setPilotReadiness] = useState<PilotReadiness>(
  firebaseConfigured ? { ...demoPilotReadiness, checks:[] } : demoPilotReadiness
);
const [pilotPreview, setPilotPreview] = useState<RowCreationPreview | null>(null);
const [pilotBusy, setPilotBusy] = useState(false);

const [gasFiles, setGasFiles] = useState<LocalGasFile[]>([]);
const [gasSecretFindings, setGasSecretFindings] = useState<GasSecretFinding[]>([]);
const [gasAuditView, setGasAuditView] = useState<GasAuditView | null>(null);
const [gasAuditBusy, setGasAuditBusy] = useState(false);
const [gasRiskFilter, setGasRiskFilter] = useState("all");


const [setupShiftSpreadsheet, setSetupShiftSpreadsheet] = useState("");
const [setupStaffSpreadsheet, setSetupStaffSpreadsheet] = useState("");
const [setupShiftSampleSheet, setSetupShiftSampleSheet] = useState("");
const [setupActiveSheets, setSetupActiveSheets] = useState("マスタ,東北");
const [setupExcludedSheets, setSetupExcludedSheets] = useState("抹消");
const [setupWizardResult, setSetupWizardResult] = useState<SetupWizardResult | null>(null);
const [setupBusy, setSetupBusy] = useState(false);
const [monthTarget, setMonthTarget] = useState("2026.8");
const [monthSource, setMonthSource] = useState("");
const [monthPreview, setMonthPreview] = useState<MonthSheetPreview | null>(null);
const [monthHistory, setMonthHistory] = useState<MonthHistoryRun[]>([]);
const [monthBusy, setMonthBusy] = useState(false);




  useEffect(() => {
    const activeAuth=auth;
    if (!activeAuth) return;
    let cancelled=false;
    let authRun=0;
    let activeUid:string|null=null;
    let observedAuthUser:User|null=null;
    let cancelDeferredLoads:(()=>void)|null=null;
    let authorizedIdentity:{user:User;companyId:string}|null=null;
    let tokenCheckRun=0;
    let tokenCheckPending=false;
    let tokenChecking=false;
    let authorizationRejected=false;
    let resumeAdminReads:(()=>void)|null=null;
    const rejectAuthorization=()=>{
      authorizationRejected=true;
      authorizedIdentity=null;
      resumeAdminReads=null;retryAdminTokenRef.current=null;
      adminAuthorizationReadyRef.current=false;
      tokenCheckRun++;tokenCheckPending=false;tokenChecking=false;
      adminAuthEpochRef.current++;
      cancelDeferredLoads?.();cancelDeferredLoads=null;
      setAdminTokenChecking(false);setAdminAuthorized(false);setAdminShellRetained(false);setAdminSessionReady(false);
      setAdminAuthorizationMessage("管理者の権限を確認できませんでした。ログアウトして、管理用のアカウントを選び直してください。");
      onAuthorizationRejected();
    };
    const checkCurrentToken=(current:User)=>{
      const identity=authorizedIdentity;
      if(!identity||activeAuth.currentUser!==current||authorizationRejected)return;
      if(identity.user!==current){rejectAuthorization();return;}
      tokenCheckPending=true;
      if(tokenChecking)return;
      tokenChecking=true;
      const checkRun=++tokenCheckRun;
      adminAuthEpochRef.current++;
      adminAuthorizationReadyRef.current=false;
      setAdminTokenRevision(value=>value+1);
      setAdminTokenChecking(true);setAdminAuthorized(false);setAdminAuthorizationMessage("");
      const isCurrentCheck=()=>!cancelled&&checkRun===tokenCheckRun&&authorizedIdentity===identity&&activeAuth.currentUser===current;
      void (async()=>{
        try{
          for(let attempt=0;attempt<4;attempt++){
            tokenCheckPending=false;
            const token=await current.getIdTokenResult(false);
            if(!isCurrentCheck())return;
            if(token.claims.role!=="admin"||token.claims.companyId!==identity.companyId){rejectAuthorization();return;}
            if(!tokenCheckPending){
              tokenChecking=false;adminAuthorizationReadyRef.current=true;
              setAdminTokenChecking(false);setAdminAuthorized(true);setAdminShellRetained(true);setAdminAuthorizationMessage("");
              resumeAdminReads?.();return;
            }
          }
          throw new Error("管理者の権限を確認できませんでした。ログアウトして、管理用のアカウントを選び直してください。");
        }catch{
          if(!isCurrentCheck())return;
          tokenChecking=false;adminAuthorizationReadyRef.current=false;
          setAdminTokenChecking(false);setAdminAuthorized(false);
          setAdminAuthorizationMessage("管理者の権限を確認できませんでした。入力内容は残っています。");
        }
      })();
    };
    const unsubscribe=onAuthStateChanged(activeAuth, (current) => {
      if(authorizationRejected)return;
      if(current!==sessionUser){rejectAuthorization();return;}
      const currentRun=++authRun;
      tokenCheckRun++;authorizedIdentity=null;tokenCheckPending=false;tokenChecking=false;authorizationRejected=false;
      resumeAdminReads=null;retryAdminTokenRef.current=null;adminAuthorizationReadyRef.current=false;
      setAdminShellRetained(false);
      setAdminTokenChecking(false);
      adminAuthEpochRef.current++;setAdminAuthorizationMessage("");
      shiftPreviewVersionRef.current++;setShiftPreview(null);setSyncBusy(false);setSyncSummary("未実行");
      resubmissionNeedsReviewRef.current=false;setResubmissionNeedsReview(false);
      closeComparison();expenseVersionRef.current++;
      setStaffDirectoryMessage("");resetStaffPerformance();resetStaffDevices();resubmissionListVersionRef.current++;issuesVersionRef.current++;operationEpochRef.current++;operationLocksRef.current.clear();setOperationKeys([]);setIssuesBusy(false);setManualIssuesNextCursor(null);dashboardVersionRef.current++;setDashboardBusy(false);setDashboardError("");
      expenseReadyRef.current=null;expenseLoadRef.current=null;expenseWriteRef.current=null;
      setExpenseJobId("");setExpenseReady(false);setExpenseBusy(false);setExpenseValues(blankExpense);setExpenseNote("");setExpenseStatus("未読込");
      exportRunRef.current=null;setExportBusy(false);
      adminJobActionRef.current=null;
      setJobCreateBusy(false);setJobEditBusy(false);
      jobEditContextRef.current++;jobEditBaselineRef.current=blankJobEdit;
      setJobEditId("");setJobEditRevision(0);setJobEditLocationRevision(null);setJobEdit(blankJobEdit);
      setAdminSessionReady(false);
      setAdminAuthorized(false);
      const nextUid=current?.uid??null;
      observedAuthUser=current;
      const isCurrentRun=()=>(
        !cancelled && !authorizationRejected &&
        currentRun===authRun &&
        activeAuth.currentUser===current
      );
      if(activeUid!==nextUid){
        activeUid=nextUid;
        setWorkspace("overview");
        setWorkspaceView("home");
        setVisitedWorkspaces(["overview"]);
        setVisitedViews(["overview:home"]);
        setOperationsLoadState("idle");
        setMonthHistory([]);
        setPilotReadiness(firebaseConfigured ? { ...demoPilotReadiness, checks:[] } : demoPilotReadiness);
        setPilotBusy(false);
        setPilotRolloutStatus(null);
        setPilotExpansion(null);
        setStagedRollout(null);
        setProductionRehearsal(null);
        setRehearsalMetrics(blankRehearsalMetrics);
        setProductionCutover(firebaseConfigured?null:demoProductionCutover);
        setCutoverReadiness(blankCutoverReadiness);
        setCutoverReadinessEvidence("evidence/change-freeze.md\nevidence/rollback-owner.md\nevidence/monitoring-dashboard.url");
        setCutoverObservation(blankCutoverObservation);
        setProductionSlo(firebaseConfigured?null:demoProductionSlo);
        setSloPolicy(defaultSloPolicy);
        setIncidentOwner("");
        setTelemetryStatus(firebaseConfigured?null:demoTelemetryStatus);
        setTelemetryProjectId(firebaseConfigured?"":"lip-knots-production");
        setTelemetryEnabled(!firebaseConfigured);
        setTelemetryMetrics(defaultTelemetryMetrics);
        setDeploymentReadinessBusy(false);
        setDeploymentReadiness(firebaseConfigured?null:demoDeploymentReadiness);
        setProductionEvidenceBusy(false);
        setProductionEvidenceStatus({configured:!firebaseConfigured,environment:"production",releaseId:"v5.6.0",evidence:null});
        setProductionControl(null);
        resetJobPaging([]);
        setJobs([]);
        resetStaffPaging([]);setStaff([]);
        setSheetIssues([]);
        setResubmissions([]);
        setDashboard(null);
        setSelectedAdminJobId("");
        setPushEnabled(false);
        setMessage("");
      }
      setUser(current);
      cancelDeferredLoads?.();
      cancelDeferredLoads=null;
      if (!current || !functions) {
        setPushEnabled(false);
        return;
      }
      const activeFunctions=functions;
      void (async()=>{
        try{
          const bootstrap=httpsCallable(activeFunctions,"bootstrapSession");
          const bootstrapResponse=await bootstrap();
          const bootstrapData=bootstrapResponse.data as AdminDirectoryPayload & {
            role?:unknown;
            companyId?:unknown;
            refreshToken?:boolean;
          };
          if(!isCurrentRun())return;
          if(bootstrapData?.role!=="admin"||typeof bootstrapData.companyId!=="string"||!bootstrapData.companyId.trim())throw new Error("管理者アカウントでログインしてください。");
          const token=await current.getIdTokenResult(true);
          if(!isCurrentRun())return;
          if(token.claims.role!=="admin"||token.claims.companyId!==bootstrapData.companyId)throw new Error("管理者の権限を確認できませんでした。ログアウトして、管理用のアカウントを選び直してください。");
          authorizedIdentity={user:current,companyId:bootstrapData.companyId};
          let primaryStarted=false;
          let primaryFinished=false;
          let deferredActive=false;
          let pushReadPending=true,controlReadPending=true;
          const canRead=()=>isCurrentRun()&&adminAuthorizationReadyRef.current;
          const scheduleRemainingReads=()=>{
            if(!primaryFinished||deferredActive||!canRead()||!pushReadPending&&!controlReadPending)return;
            deferredActive=true;
            cancelDeferredLoads=scheduleWhenIdle(()=>{
              if(!canRead()){deferredActive=false;return;}
              const reads:Promise<unknown>[]=[];
              if(pushReadPending){
                const pushVersion=pushActionVersionRef.current;
                reads.push(import("./push").then(({loadServerPushStatus})=>{
                  if(!canRead())return;
                  pushReadPending=false;
                  return loadServerPushStatus(activeFunctions).then(enabled=>{if(canRead()&&pushVersion===pushActionVersionRef.current)setPushEnabled(enabled);else if(isCurrentRun()&&!canRead())pushReadPending=true;});
                }).catch(error=>{pushReadPending=isCurrentRun()&&!canRead();if(isCurrentRun()&&canRead())setMessage(error instanceof Error?error.message:String(error));}));
              }
              if(controlReadPending){controlReadPending=false;reads.push(loadProductionControlStatus(canRead).then(()=>{if(isCurrentRun()&&!canRead())controlReadPending=true;}).catch(error=>{controlReadPending=isCurrentRun()&&!canRead();if(isCurrentRun()&&canRead())setMessage(error instanceof Error?error.message:String(error));}));}
              void Promise.allSettled(reads).then(()=>{deferredActive=false;scheduleRemainingReads();});
            });
          };
          const initializeAdmin=async()=>{
          if(Array.isArray(bootstrapData.jobs)){
            if(!canApplyAuthResult(isCurrentRun))return;
            resetJobPaging(bootstrapData.jobs);
            setJobs(bootstrapData.jobs);
            setSelectedAdminJobId((current)=>current||bootstrapData.jobs![0]?.id||"");
          }
          if(Array.isArray(bootstrapData.staff)){
            if(!canApplyAuthResult(isCurrentRun))return;
            resetStaffPaging(bootstrapData.staff);setStaff(bootstrapData.staff);
          }
          const primaryResults=await Promise.allSettled([
            loadSheetIssues(isCurrentRun),
            loadDashboard(dashboardMonthRef.current,isCurrentRun),
            loadResubmissions(isCurrentRun),
          ]);
          if(!isCurrentRun())return;
          const primaryFailure=primaryResults.find((result)=>result.status==="rejected");
          if(primaryFailure?.status==="rejected"){
            setMessage(primaryFailure.reason instanceof Error?primaryFailure.reason.message:String(primaryFailure.reason));
          }
          primaryFinished=true;
          setAdminSessionReady(true);
          scheduleRemainingReads();
          };
          resumeAdminReads=()=>{
            if(!canRead())return;
            if(primaryStarted){scheduleRemainingReads();return;}
            primaryStarted=true;
            void initializeAdmin().catch(error=>{if(isCurrentRun())setMessage(error instanceof Error?error.message:String(error));});
          };
          retryAdminTokenRef.current=()=>checkCurrentToken(current);
          checkCurrentToken(current);
        }catch(error){
          if(isCurrentRun()){
            const description=error instanceof Error?error.message:String(error);
            setAdminAuthorizationMessage(description);setMessage(description);
          }
        }
      })();
    });
    const unsubscribeToken=onIdTokenChanged(activeAuth,current=>{
      if(!current||activeAuth.currentUser!==current)return;
      if(observedAuthUser&&activeUid===current.uid&&observedAuthUser!==current){rejectAuthorization();return;}
      checkCurrentToken(current);
    });
    return()=>{
      cancelled=true;
      authRun+=1;
      tokenCheckRun+=1;
      adminAuthEpochRef.current++;operationEpochRef.current++;
      retryAdminTokenRef.current=null;adminAuthorizationReadyRef.current=false;
      cancelDeferredLoads?.();
      unsubscribeToken();
      unsubscribe();
    };
  }, []);


  // 運用情報は画面を開いたときだけ取得し、認証が変わった応答を破棄する。
  useEffect(()=>{
    if(!operationsRequested||!adminSessionReady||!adminAuthorized||!adminAuthorizationReadyRef.current)return;
    if(!firebaseConfigured){setOperationsLoadState("ready");return;}
    if(!user||!functions||auth?.currentUser!==user)return;
    let cancelled=false;
    const currentUser=user;
    const isCurrentRun=()=>!cancelled&&auth?.currentUser===currentUser;
    const readState=operationsReadsRef.current;
    const retryFailed=readState.retry!==operationsRetry;
    readState.retry=operationsRetry;
    const required=operationsReadIndexes(workspaceView);
    const reads=[
      ()=>loadPilotReadiness(isCurrentRun),
      ()=>loadPilotRolloutStatus(isCurrentRun),
      ()=>loadPilotExpansionReview(undefined,isCurrentRun),
      ()=>loadStagedRolloutStatus(undefined,isCurrentRun),
      ()=>loadProductionRehearsalStatus(undefined,isCurrentRun),
      ()=>loadProductionCutoverStatus(undefined,isCurrentRun),
      ()=>loadProductionSloDashboard(isCurrentRun),
      ()=>loadProductionTelemetryStatus(isCurrentRun),
      ()=>loadProductionDeploymentReadiness(isCurrentRun),
      ()=>loadProductionReleaseEvidenceStatus(true,isCurrentRun),
      ()=>loadMonthHistory(isCurrentRun),
    ].map((read,index)=>({read,index})).filter(({index})=>required.includes(index)&&(!readState.completed.has(index)||retryFailed&&readState.failed.has(index)));
    if(!reads.length){setOperationsLoadState(required.some(index=>readState.failed.has(index))?"error":"ready");return;}
    setOperationsLoadState("loading");
    void Promise.allSettled(reads.map(async({read,index})=>{
      try{await read();if(isCurrentRun()){readState.completed.add(index);readState.failed.delete(index);}}
      catch(error){if(isCurrentRun()){readState.completed.add(index);readState.failed.add(index);}throw error;}
    })).then(()=>{
      if(!isCurrentRun())return;
      setOperationsLoadState(required.some(index=>readState.failed.has(index))?"error":"ready");
    });
    return()=>{cancelled=true;};
  },[user,adminSessionReady,adminAuthorized,operationsRequested,operationsRetry,workspaceView]);

  // 提出履歴は案件・種類・認証ごとに応答を分離する。
  useEffect(() => {
    setSubmissionTimeline([]);
    setSelectedSourceFile(null);
    setTimelineStatus("idle");
    setTimelineBusy(false);
    timelineReadDeferredRef.current=Boolean(selectedAdminJobId&&firebaseConfigured&&user&&!adminAuthorizationReadyRef.current);
    if (selectedAdminJobId&&(!firebaseConfigured||user&&adminAuthorizationReadyRef.current))void loadSubmissionTimeline();
    return()=>{timelineVersionRef.current++;timelinePendingRef.current=null;};
  }, [user, selectedAdminJobId, resubmitType]);

  useEffect(()=>{
    if(!adminAuthorized||!adminAuthorizationReadyRef.current||!timelineReadDeferredRef.current||!selectedAdminJobId||auth?.currentUser!==user)return;
    timelineReadDeferredRef.current=false;
    void loadSubmissionTimeline();
  },[adminAuthorized,user,selectedAdminJobId,resubmitType]);

  useEffect(() => {
    const activeAuth=auth;
    if (!user || !adminAuthorized || adminTokenChecking || !activeAuth) return;
    let unsubscribe: (() => void) | null = null;
    let cancelled = false;
    const epoch=adminAuthEpochRef.current;
    const isCurrent=()=>!cancelled && activeAuth.currentUser===user && adminAuthEpochRef.current===epoch;
    void import("./push")
      .then(({ listenForForegroundPush }) => isCurrent() ? listenForForegroundPush((payload) => {
        if(!isCurrent())return;
        const title = payload.data?.title ?? "Lip Knots Crew";
        const body = payload.data?.body ?? "新しい管理通知があります。";
        setMessage(`${title}：${body}`);
      }) : null)
      .then((value) => {
        if (!isCurrent()) value?.();
        else unsubscribe = value;
      });
    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, [user,adminAuthorized,adminTokenChecking,adminTokenRevision]);



async function inspectSetup() {
  if (!setupShiftSpreadsheet.trim()) {
    setMessage("シフト表のURLまたはIDを入力してください。");
    return;
  }
  setSetupBusy(true);
  try {
    if (!firebaseConfigured) {
      const demo:SetupWizardResult = {
        inspectionId:"demo-inspection",
        expiresAt:new Date(Date.now()+86400000).toISOString(),
        shiftSpreadsheet:{
          id:"demo-shift",
          title:"Lip Knots シフト表",
          sampleSheet:setupShiftSampleSheet || "2026.7",
          monthTabs:["2026.5","2026.6","2026.7"],
          header:{
            headerRow:1,
            score:20,
            columns:{workDate:"A",staffName:"B",temperature:"G",arrivalTime:"H",clientName:"J",storeName:"K",makerName:"L",menuName:"M",entryTime:"N",workTime:"O",subcontractorName:"P",caseId:"ZZ"},
            missingRequired:[],
          },
          formulaColumns:["AA","AJ","AR","BB"],
          validationColumns:["B"],
        },
        staffSpreadsheet:{
          id:"demo-staff",
          title:"Lip Knots スタッフ管理",
          sampleSheet:"マスタ",
          header:{
            headerRow:1,
            score:10,
            columns:{displayName:"B",homePrefecture:"G",nearestStation:"P",birthDate:"Q",email:"S",phone:"T"},
            missingRequired:[],
          },
          activeSheetsFound:["マスタ","東北"],
          excludedSheetsFound:["抹消"],
        },
        warnings:["すべてOFFの設定下書きとして生成します。"],
        draft:{safety:{allEnabled:false},shiftImportConfig:{enabled:false},staffImportConfig:{enabled:false},shiftMapping:{enabled:false,rowCreation:{enabled:false},monthCreation:{enabled:false}},companyFeatureSettings:{adminJobCreationSourceReady:false,monthSheetCreationReady:false}},
      };
      setSetupWizardResult(demo);
      setMonthSource("2026.7");
      setMessage("デモ：スプレッドシート構成を検査しました。");
      return;
    }
    if (!functions) return;
    const callable = httpsCallable(functions, "inspectSetupWizard");
    const response = await callable({
      shiftSpreadsheet:setupShiftSpreadsheet.trim(),
      staffSpreadsheet:setupStaffSpreadsheet.trim() || undefined,
      shiftSampleSheet:setupShiftSampleSheet.trim() || undefined,
      staffActiveSheets:setupActiveSheets.split(",").map((value)=>value.trim()).filter(Boolean),
      staffExcludedSheets:setupExcludedSheets.split(",").map((value)=>value.trim()).filter(Boolean),
      preferredIdColumn:"ZZ",
    });
    const result = response.data as SetupWizardResult;
    setSetupWizardResult(result);
    setMonthSource(result.shiftSpreadsheet.monthTabs.at(-1) ?? "");
    setMessage(
      result.warnings.length
        ? `検査完了。${result.warnings.length}件の確認事項があります。`
        : "検査完了。設定下書きを確認してください。"
    );
  } catch(error) {
    setSetupWizardResult(null);
    setMessage(error instanceof Error?error.message:String(error));
  } finally {
    setSetupBusy(false);
  }
}

async function saveSetupDraft() {
  if (!setupWizardResult) return;
  setSetupBusy(true);
  try {
    if (!firebaseConfigured) {
      setMessage("デモ：すべてOFFの設定下書きを保存しました。");
      return;
    }
    if (!functions) return;
    const callable = httpsCallable(functions, "saveSetupWizardDraft");
    await callable({inspectionId:setupWizardResult.inspectionId});
    setMessage("すべてOFFの設定下書きを保存しました。");
  } catch(error) {
    setMessage(error instanceof Error?error.message:String(error));
  } finally {
    setSetupBusy(false);
  }
}

function downloadSetupDraft() {
  if (!setupWizardResult) return;
  const content=JSON.stringify(setupWizardResult.draft,null,2);
  const blob=new Blob([content],{type:"application/json;charset=utf-8"});
  const url=URL.createObjectURL(blob);
  const anchor=document.createElement("a");
  anchor.href=url;
  anchor.download="Lip_Knots_Crew_導入設定_OFF.json";
  anchor.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
  setMessage("設定下書きJSONを出力しました。");
}

async function previewMonthCreation() {
  setMonthBusy(true);
  try {
    if (!firebaseConfigured) {
      setMonthPreview({
        ready:true,
        errors:[],
        warnings:["安全書込・新月作成・会社設定は現在OFFです。"],
        plan:{
          targetMonth:monthTarget,
          sourceMonth:monthSource || "2026.7",
          sourceSheetId:7,
          inputColumns:["A","B","G","H","J","K","L","M","N","O","P","S","T","U","V","W","X","Y","Z","AB","AC","AD","AE","AF","AG","AH","AI","ZZ"],
          formulaColumns:["AA","AJ","AR","BB"],
          clearRanges:[`'${monthTarget}'!A2:B10000`,`'${monthTarget}'!G2:H10000`,`'${monthTarget}'!J2:P10000`],
        },
        activation:{mappingEnabled:false,monthCreationEnabled:false,verifiedCopy:false},
      });
      setMessage("デモ：新月タブの作成計画を確認しました。元スプシは変更していません。");
      return;
    }
    if (!functions) return;
    const callable = httpsCallable(functions, "previewMonthSheetCreation");
    const response = await callable({
      targetMonth:monthTarget,
      sourceMonth:monthSource || undefined,
    });
    const preview=response.data as MonthSheetPreview;
    setMonthPreview(preview);
    setMessage(preview.ready?"新月タブの事前検査に合格しました。":"新月タブの事前検査で要確認があります。");
  } catch(error) {
    setMonthPreview(null);
    setMessage(error instanceof Error?error.message:String(error));
  } finally {
    setMonthBusy(false);
  }
}

async function createMonthSheet() {
  if (!monthPreview?.ready) {
    setMessage("先に事前検査を行ってください。");
    return;
  }
  if (!window.confirm(
    `${monthPreview.plan.sourceMonth}を複製し、${monthPreview.plan.targetMonth}を作成します。検証コピーであることを確認しましたか？`
  )) return;
  setMonthBusy(true);
  try {
    if (!firebaseConfigured) {
      setMonthHistory((current)=>[{
        id:`demo-${Date.now()}`,
        status:"completed",
        sourceMonth:monthPreview.plan.sourceMonth,
        targetMonth:monthPreview.plan.targetMonth,
        startedAt:new Date().toISOString(),
      },...current]);
      setMessage("デモ：新月タブを作成し、数式・保護範囲を検算しました。");
      return;
    }
    if (!functions) return;
    const callable = httpsCallable(functions, "createMonthSheetSafe");
    const response = await callable({
      targetMonth:monthTarget,
      sourceMonth:monthSource || undefined,
      confirmation:"検証コピーで作成",
    });
    const data=response.data as {targetMonth?:string};
    setMessage(`${data.targetMonth ?? monthTarget}タブを安全に作成しました。`);
    await Promise.all([loadMonthHistory(),loadPilotReadiness()]);
  } catch(error) {
    setMessage(error instanceof Error?error.message:String(error));
  } finally {
    setMonthBusy(false);
  }
}

async function loadMonthHistory(guard?:AuthRunGuard) {
  if (!firebaseConfigured) return;
  if (!functions) return;
  try {
    const callable=httpsCallable(functions,"getMonthCreationHistory");
    const response=await callable({});
    if(!canApplyAuthResult(guard))return;
    setMonthHistory((response.data as {runs?:MonthHistoryRun[]}).runs ?? []);
  } catch(error) {if(guard)throw error;
    if(canApplyAuthResult(guard))setMessage(error instanceof Error?error.message:String(error));
  }
}



async function readGasFiles(fileList:FileList|null) {
  if (!fileList) return;
  const accepted:Array<LocalGasFile> = [];
  const rejected:string[] = [];
  for (const file of Array.from(fileList)) {
    const extension=file.name.split(".").pop()?.toLowerCase() ?? "";
    if (!["gs","js","html","json","txt"].includes(extension)) {
      rejected.push(file.name);
      continue;
    }
    if (file.size>2_000_000) {
      rejected.push(`${file.name}（2MB超）`);
      continue;
    }
    accepted.push({
      filename:file.name,
      source:await file.text(),
      size:file.size,
    });
  }
  setGasFiles(accepted);
  setGasSecretFindings([]);
  setGasAuditView(null);
  setMessage(
    rejected.length
      ? `${accepted.length}件を取込、${rejected.length}件を除外しました。`
      : `${accepted.length}件のGAS関連ファイルを読み込みました。`
  );
}

async function scanGasSecrets() {
  if (!gasFiles.length) {
    setMessage("先にGASファイルを選択してください。");
    return;
  }
  setGasAuditBusy(true);
  try {
    if (!firebaseConfigured) {
      const findings:GasSecretFinding[] = gasFiles.flatMap((file)=>
        file.source.includes("AIza")
          ? [{
              id:`${file.filename}:1:api_key`,
              filename:file.filename,line:1,risk:"high",
              category:"api_key",label:"APIキーらしき値があります",
              evidenceMasked:"AIza…890",
              recommendation:"値を伏せてください。",
            }]
          : []
      );
      setGasSecretFindings(findings);
      setMessage(
        findings.length
          ? `秘密情報らしき値を${findings.length}件検出しました。`
          : "送信前の秘密情報検査に合格しました。"
      );
      return;
    }
    if (!functions) return;
    const callable=httpsCallable(functions,"scanGasUploadSafety");
    const response=await callable({files:gasFiles.map(({filename,source})=>({filename,source}))});
    const data=response.data as {safeToUpload:boolean;findings:GasSecretFinding[]};
    setGasSecretFindings(data.findings);
    setMessage(
      data.safeToUpload
        ? "送信前の秘密情報検査に合格しました。"
        : `秘密情報らしき値を${data.findings.length}件検出しました。`
    );
  } catch(error) {
    setMessage(error instanceof Error?error.message:String(error));
  } finally {
    setGasAuditBusy(false);
  }
}

async function runUploadedGasAudit() {
  if (!gasFiles.length) {
    setMessage("先にGASファイルを選択してください。");
    return;
  }
  if (gasSecretFindings.some((finding)=>["critical","high"].includes(finding.risk))) {
    setMessage("重大または高リスクの秘密情報を削除してから監査してください。");
    return;
  }
  setGasAuditBusy(true);
  try {
    if (!firebaseConfigured) {
      const findings:GasAuditFindingView[] = gasFiles.flatMap((file,index)=>
        file.source.includes("getRange(")
          ? [{
              id:`${file.filename}:${index}:numeric`,
              filename:file.filename,line:1,risk:"high",
              category:"numeric_column",
              title:"固定列番号があります",
              evidence:"getRange(2, 19)",
              recommendation:"列マッピングへ変更してください。",
              affectedColumns:["S"],
            }]
          : []
      );
      setGasAuditView({
        gasAuditId:"demo-audit",
        report:{
          grade:findings.length?"C":"A",
          score:findings.length?68:100,
          blockers:findings.length,
          summary:{critical:0,high:findings.length,medium:0,low:0},
          findings,
        },
      });
      setMessage("デモ：GAS監査が完了しました。");
      return;
    }
    if (!functions) return;
    const callable=httpsCallable(functions,"runGasAudit");
    const response=await callable({files:gasFiles.map(({filename,source})=>({filename,source}))});
    setGasAuditView(response.data as GasAuditView);
    setMessage("GAS監査が完了しました。");
  } catch(error) {
    setMessage(error instanceof Error?error.message:String(error));
  } finally {
    setGasAuditBusy(false);
  }
}

async function exportGasMarkdown() {
  if (!gasAuditView) return;
  try {
    if (!firebaseConfigured) {
      const content=`# GAS監査レポート\n\n評価: ${gasAuditView.report.grade}\n`;
      downloadTextFile("GAS監査_デモ.md",content,"text/markdown;charset=utf-8");
      return;
    }
    if (!functions) return;
    const callable=httpsCallable(functions,"exportGasAuditMarkdown");
    const response=await callable({gasAuditId:gasAuditView.gasAuditId});
    const data=response.data as {filename:string;markdown:string};
    downloadTextFile(data.filename,data.markdown,"text/markdown;charset=utf-8");
  } catch(error) {
    setMessage(error instanceof Error?error.message:String(error));
  }
}

function downloadTextFile(filename:string,content:string,type:string) {
  const blob=new Blob([content],{type});
  const url=URL.createObjectURL(blob);
  const anchor=document.createElement("a");
  anchor.href=url;anchor.download=filename;anchor.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}


async function loadPilotReadiness(guard?:AuthRunGuard) {
  if (!firebaseConfigured) {
    setPilotReadiness(demoPilotReadiness);
    setMessage("デモ：本番導入の安全チェックを更新しました。");
    return;
  }
  if (!functions) return;
  if(!guard)setPilotBusy(true);
  try {
    const callable = httpsCallable(functions, "getPilotReadiness");
    const response = await callable({});
    if(!canApplyAuthResult(guard))return;
    setPilotReadiness(response.data as PilotReadiness);
  } catch (error) {if(guard)throw error;
    if(canApplyAuthResult(guard))setMessage(error instanceof Error?error.message:String(error));
  } finally {
    if(!guard)setPilotBusy(false);
  }
}

async function previewRowCreation() {
  const rows = Math.max(1, Math.min(20, Number(jobForm.slots) || 1));
  if (!firebaseConfigured) {
    setPilotPreview({
      ready:true,
      errors:[],
      warnings:["安全書込と新規行追加は現在OFFです。検証コピーでのみ有効化してください。"],
      sheetName:jobForm.workDate.slice(0,4)+"."+Number(jobForm.workDate.slice(5,7)),
      templateRow:486,
      insertBeforeRow:487,
      insertedRows:Array.from({length:rows},(_,index)=>487+index),
      formulaColumns:["AA","AJ","AR","BB"],
      requiredValidationColumns:[],
    });
    setMessage("デモ：行追加の事前検査に合格しました。元スプシは変更していません。");
    return;
  }
  if (!functions) return;
  setPilotBusy(true);
  try {
    const callable = httpsCallable(functions, "previewSheetRowCreation");
    const response = await callable({
      dateKey:jobForm.workDate,
      rows,
    });
    const preview = response.data as RowCreationPreview;
    setPilotPreview(preview);
    setMessage(
      preview.ready
        ? "行追加の事前検査に合格しました。スプシは変更していません。"
        : `事前検査で${preview.errors.length}件の要確認があります。`
    );
  } catch (error) {
    setPilotPreview(null);
    setMessage(error instanceof Error?error.message:String(error));
  } finally {
    setPilotBusy(false);
  }
}


  async function runPushAction(action:"enable"|"disable"|"test"){
    const current=auth?.currentUser,epoch=operationEpochRef.current,authorizationEpoch=adminAuthEpochRef.current;
    if(operationLocksRef.current.has("push")||firebaseConfigured&&(!functions||!current||current!==user||!adminSessionReady||!adminAuthorizationReadyRef.current))return;
    const token=Symbol(),isSameAccount=()=>auth?.currentUser===current&&operationEpochRef.current===epoch;
    const isCurrent=()=>isSameAccount()&&(!firebaseConfigured||adminAuthorizationReadyRef.current&&adminAuthEpochRef.current===authorizationEpoch);
    const progress={started:false,completed:false};
    let keepLock=false;
    const recordCompleted=()=>{
      if(action!=="test")setPushEnabled(action==="enable");
      setMessage(action==="test"?"管理者通知テストの受付を確認しました。端末で受信状況を確認してください。":"通知設定の変更完了を確認しました。");
    };
    const recordUncertain=()=>{
      keepLock=true;
      setMessage("通知操作の結果を確認できません。重複を避けるため、このログイン中の再操作を停止しました。");
    };
    operationLocksRef.current.set("push",token);setOperationKeys([...operationLocksRef.current.keys()]);pushActionVersionRef.current++;
    try{
      if(!functions){if(action!=="test")setPushEnabled(action==="enable");setMessage(action==="test"?"デモ：管理者通知テストを送信しました。":action==="enable"?"デモ：管理者通知を有効にしました。":"デモ：管理者通知を無効にしました。");return;}
      const push=await import("./push");if(!isCurrent())return;
      const result=action==="enable"?await push.enablePushNotifications(functions,current?.uid??"",isCurrent,progress):action==="disable"?await push.disablePushNotifications(functions,isCurrent,progress):await push.requestTestPush(functions,isCurrent,progress);
      if(!isSameAccount())return;
      if(!isCurrent()){if(progress.completed)recordCompleted();else if(progress.started)recordUncertain();return;}
      if(result){setPushEnabled(result.enabled);setMessage(result.message);}else recordCompleted();
    }catch(error){
      if(!isSameAccount())return;
      if(progress.started&&!progress.completed){
        recordUncertain();
      }else if(progress.completed){
        recordCompleted();
      }else if(isCurrent())setMessage(error instanceof Error?error.message:String(error));
    }
    finally{if(!keepLock&&operationLocksRef.current.get("push")===token){operationLocksRef.current.delete("push");setOperationKeys([...operationLocksRef.current.keys()]);}}
  }
  async function enablePush(){await runPushAction("enable");}
  async function disablePush(){await runPushAction("disable");}
  async function testPush(){await runPushAction("test");}
  async function login() {
    if (!auth || loginAttemptRef.current) return;
    const activeAuth=auth, startingUser=activeAuth.currentUser;
    const attempt={};
    loginAttemptRef.current=attempt;
    const isCurrent=()=>loginAttemptRef.current===attempt&&auth===activeAuth&&activeAuth.currentUser===startingUser;
    setLoginMessage("");
    setLoginBusy(true);
    try {
      await signInWithPopup(activeAuth, new GoogleAuthProvider());
    } catch(error) {
      if(isCurrent())setLoginMessage(adminLoginErrorMessage(error));
    } finally {
      if(loginAttemptRef.current===attempt){
        const current=isCurrent();
        loginAttemptRef.current=null;
        if(current)setLoginBusy(false);
      }
    }
  }

  async function loadAdminDirectory(guard?:AuthRunGuard,includeJobs=true) {
    if (!functions||!auth?.currentUser) return;
    const activeUser=auth.currentUser;
    const version=++jobDirectoryVersionRef.current;
    const isCurrent=()=>auth?.currentUser===activeUser&&jobDirectoryVersionRef.current===version&&canApplyAuthResult(guard);
    jobDirectoryPendingRef.current=true;setJobDirectoryBusy(true);
    try{
      const callable = httpsCallable(functions, "bootstrapSession");
      const response = await callable({ refreshDirectory: true });
      if(!isCurrent())return;
      const data = response.data as AdminDirectoryPayload;
      if(!Array.isArray(data?.staff)||includeJobs&&!Array.isArray(data?.jobs))throw Error("一覧の応答を確認できません。");
      if (includeJobs && Array.isArray(data.jobs) && canApplyAuthResult(guard)) {
        resetJobPaging(data.jobs);
        setJobs(data.jobs);
        setSelectedAdminJobId((current) => current || data.jobs![0]?.id || "");
      }
      if (Array.isArray(data.staff) && canApplyAuthResult(guard)){resetStaffPaging(data.staff);setStaff(data.staff);}
    }finally{
      if(isCurrent()){jobDirectoryPendingRef.current=false;setJobDirectoryBusy(false);}
    }
  }

  async function loadMoreAdminJobs(){
    if(!firebaseApp||!auth?.currentUser||!adminSessionReady||!hasMoreJobs||jobDirectoryPendingRef.current)return;
    const activeUser=auth.currentUser;
    const version=jobDirectoryVersionRef.current;
    const isCurrent=()=>auth?.currentUser===activeUser&&jobDirectoryVersionRef.current===version;
    jobDirectoryPendingRef.current=true;setJobDirectoryBusy(true);setJobDirectoryMessage("");
    try{
      const token=await activeUser.getIdTokenResult();
      if(!isCurrent())return;
      const companyId=typeof token.claims.companyId==="string"?token.claims.companyId:"";
      if(token.claims.role!=="admin"||!companyId)throw new Error("管理者の所属を確認できません。ログインし直してください。");
      const {readCurrentAdminJobPage}=await import("./job-directory-page");
      if(!isCurrent())return;
      const page=await readCurrentAdminJobPage(companyId,jobAnchorRef.current,jobCursorRef.current);
      if(!isCurrent())return;
      setJobs(current=>{
        const merged=new Map(current.map(job=>[job.id,job]));
        for(const job of page.jobs)merged.set(job.id,job as Job);
        return [...merged.values()];
      });
      jobCursorRef.current=page.cursor;
      setHasMoreJobs(page.hasMore);
      setJobDirectoryMessage(`${page.jobs.length}件を追加取得しました。現在の検索条件で表示しています。`);
    }catch(error){if(isCurrent())setJobDirectoryMessage(error instanceof Error?error.message:"追加取得できませんでした。再試行してください。");}
    finally{if(isCurrent()){jobDirectoryPendingRef.current=false;setJobDirectoryBusy(false);}}
  }

  async function loadMoreAdminStaff(){
    if(!firebaseApp||!auth?.currentUser||!adminSessionReady||!hasMoreStaff||jobDirectoryPendingRef.current)return;
    const activeUser=auth.currentUser;
    const version=jobDirectoryVersionRef.current;
    const isCurrent=()=>auth?.currentUser===activeUser&&jobDirectoryVersionRef.current===version;
    jobDirectoryPendingRef.current=true;setJobDirectoryBusy(true);setStaffDirectoryMessage("");
    try{
      const token=await activeUser.getIdTokenResult();
      if(!isCurrent())return;
      const companyId=typeof token.claims.companyId==="string"?token.claims.companyId:"";
      if(token.claims.role!=="admin"||!companyId)throw new Error("管理者の所属を確認できません。ログインし直してください。");
      const {readCurrentAdminStaffPage}=await import("./staff-directory-page");
      if(!isCurrent())return;
      const page=await readCurrentAdminStaffPage(companyId,staffAnchorRef.current,staffCursorRef.current);
      if(!isCurrent())return;
      setStaff(current=>{
        const merged=new Map(current.map(job=>[job.id,job]));
        for(const job of page.staff)merged.set(job.id,job as StaffProfile);
        return [...merged.values()];
      });
      staffCursorRef.current=page.cursor;
      setHasMoreStaff(page.hasMore);
      setStaffDirectoryMessage(`${page.staff.length}名を追加取得しました。現在の検索条件で表示しています。`);
    }catch(error){if(isCurrent())setStaffDirectoryMessage(error instanceof Error?error.message:"追加取得できませんでした。再試行してください。");}
    finally{if(isCurrent()){jobDirectoryPendingRef.current=false;setJobDirectoryBusy(false);}}
  }

  async function refreshAdminJobs(){
    if(jobDirectoryPendingRef.current)return;
    const activeUser=auth?.currentUser;
    const request=loadAdminDirectory();
    const version=jobDirectoryVersionRef.current;
    try{await request;}catch{if(auth?.currentUser===activeUser&&version===jobDirectoryVersionRef.current)setJobDirectoryMessage("一覧を再読込できませんでした。現在の一覧を保持しています。");}
  }
  async function refreshAdminStaff(){
    if(jobDirectoryPendingRef.current||!firebaseConfigured||!adminSessionReady)return;
    const user=auth?.currentUser;if(!user||!functions)return;
    setStaffDirectoryMessage("");
    const request=loadAdminDirectory(undefined,false),version=jobDirectoryVersionRef.current;
    const isCurrent=()=>auth?.currentUser===user&&version===jobDirectoryVersionRef.current;
    try{await request;if(isCurrent())setStaffDirectoryMessage("名簿を再読込しました。");}
    catch{if(isCurrent())setStaffDirectoryMessage("名簿を再読込できませんでした。現在の一覧を保持しています。");}
  }
  async function loadJobs(guard?:AuthRunGuard) {
    if (!firebaseConfigured || !functions) return;
    await loadAdminDirectory(guard);
  }

  async function loadStaff(guard?:AuthRunGuard) {
    if (!firebaseConfigured || !functions) return;
    await loadAdminDirectory(guard);
  }


  async function loadInviteCandidates() {
    if (!firebaseConfigured) {
      const demo = demoStaff.slice(0, 3).map((profile, index) => ({
        staffId: profile.id,
        displayName: profile.displayName,
        emails: profile.emails ?? [],
        areaLabels: profile.areaLabels ?? [],
        upcomingJobs: index + 1,
      }));
      setInviteCandidates(demo);
      setSelectedInviteIds(demo.map((item) => item.staffId));
      setMessage("今後30日以内にシフトがある未ログイン者を抽出しました。");
      return;
    }
    if (!functions) return;
    setInviteBusy(true);
    try {
      const callable = httpsCallable(functions, "getLoginInviteCandidates");
      const response = await callable({ days: 30 });
      const candidates = (response.data as { candidates?: InviteCandidate[] }).candidates ?? [];
      setInviteCandidates(candidates);
      setSelectedInviteIds(candidates.map((item) => item.staffId));
      setMessage(`${candidates.length}名を案内対象として抽出しました。`);
    } catch (error) {
      setMessage(error instanceof Error?error.message:String(error));
    } finally {
      setInviteBusy(false);
    }
  }

  async function sendInvites() {
    if (!selectedInviteIds.length) {
      setMessage("送信対象を選択してください。");
      return;
    }
    if (!window.confirm(`${selectedInviteIds.length}名へ案内メールを送りますか？`)) return;
    if (!firebaseConfigured) {
      setMessage(`デモ：${selectedInviteIds.length}名へ案内メールを送信しました。`);
      return;
    }
    if (!functions) return;
    setInviteBusy(true);
    try {
      const callable = httpsCallable(functions, "sendLoginInvites");
      const response = await callable({
        staffIds: selectedInviteIds,
        subject: inviteSubject,
        introText: inviteIntro,
      });
      const data = response.data as { successStaff?: number; failedStaff?: number };
      setMessage(
        `案内メール送信：成功${data.successStaff ?? 0}名 / 失敗${data.failedStaff ?? 0}名`
      );
    } catch (error) {
      setMessage(error instanceof Error?error.message:String(error));
    } finally {
      setInviteBusy(false);
    }
  }

  function toggleInvite(staffId: string) {
    setSelectedInviteIds((current) =>
      current.includes(staffId)
        ? current.filter((id) => id !== staffId)
        : [...current, staffId]
    );
  }

  async function loadPilotRolloutStatus(guard?:AuthRunGuard) {
    if (!firebaseConfigured) return;
    if (!functions) return;
    try {
      const callable = httpsCallable(functions, "getPilotRolloutStatus");
      const response = await callable({});
      if(!canApplyAuthResult(guard))return;
      setPilotRolloutStatus((response.data as { rollout?:PilotRolloutStatus|null }).rollout ?? null);
    } catch (error) {if(guard)throw error;
      if(canApplyAuthResult(guard))setMessage(error instanceof Error?error.message:String(error));
    }
  }

  async function loadPilotExpansionReview(rolloutId?:string,guard?:AuthRunGuard) {
    if (!firebaseConfigured || !functions) return;
    try {
      const callable = httpsCallable(functions, "getPilotExpansionReview");
      const response = await callable(rolloutId ? {rolloutId} : {});
      if(!canApplyAuthResult(guard))return;
      setPilotExpansion(response.data as PilotExpansionData);
    } catch (error) {if(guard)throw error;
      if(canApplyAuthResult(guard))setMessage(error instanceof Error?error.message:String(error));
    }
  }

  async function loadStagedRolloutStatus(stagedRolloutId?:string,guard?:AuthRunGuard) {
    if (!firebaseConfigured || !functions) return;
    try {
      const callable = httpsCallable(functions, "getStagedRolloutStatus");
      const response = await callable(stagedRolloutId ? {stagedRolloutId} : {});
      if(!canApplyAuthResult(guard))return;
      setStagedRollout((response.data as {rollout?:StagedRolloutData|null}).rollout ?? null);
    } catch (error) {if(guard)throw error;
      if(canApplyAuthResult(guard))setMessage(error instanceof Error?error.message:String(error));
    }
  }

  async function loadProductionControlStatus(guard?:AuthRunGuard) {
    if (!firebaseConfigured || !functions) return;
    try {
      const callable = httpsCallable(functions, "getProductionControlStatus");
      const response = await callable({});
      const data = response.data as ProductionControlData;
      if(!canApplyAuthResult(guard))return;
      setProductionControl(data);
      if (data.rehearsalCertified) setProductionManual((current)=>({...current,backupVerified:true,restoreTestPassed:true,migrationPlanReady:true,rollbackPlanReady:true}));
      if (data.review?.manual) setProductionManual(data.review.manual);
      if (data.review?.evidenceRefs?.length) setProductionEvidence(data.review.evidenceRefs.join("\n"));
    } catch (error) {
      if(canApplyAuthResult(guard))setMessage(error instanceof Error?error.message:String(error));
    }
  }

  async function loadProductionRehearsalStatus(rehearsalId?:string,guard?:AuthRunGuard) {
    if (!firebaseConfigured || !functions) return;
    try {
      const callable=httpsCallable(functions,"getProductionRehearsalStatus");
      const response=await callable(rehearsalId?{rehearsalId}:{});
      const rehearsal=(response.data as {rehearsal?:ProductionRehearsalData|null}).rehearsal??null;
      if(!canApplyAuthResult(guard))return;
      setProductionRehearsal(rehearsal);
      if(rehearsal?.metrics)setRehearsalMetrics(rehearsal.metrics);
    }catch(error){if(guard)throw error;if(canApplyAuthResult(guard))setMessage(error instanceof Error?error.message:String(error));}
  }

  async function loadProductionCutoverStatus(runId?:string,guard?:AuthRunGuard) {
    if(!firebaseConfigured||!functions)return;
    try{
      const callable=httpsCallable(functions,"getProductionCutoverStatus");
      const response=await callable(runId?{runId}:{});const cutover=(response.data as {cutover?:ProductionCutoverData|null}).cutover??null;if(!canApplyAuthResult(guard))return;setProductionCutover(cutover);
      if(cutover){const{signedApprovalReady:_,...manual}=cutover.readiness;setCutoverReadiness(manual);if(cutover.readinessEvidenceRefs.length)setCutoverReadinessEvidence(cutover.readinessEvidenceRefs.join("\n"));if(cutover.lastObservation){const{observedAtMs:__,...observation}=cutover.lastObservation;setCutoverObservation(observation);}}
    }catch(error){if(guard)throw error;if(canApplyAuthResult(guard))setMessage(error instanceof Error?error.message:String(error));}
  }

  async function createCutover() {
    if(!cutoverReleaseId.trim()||!cutoverWindowStart){setMessage("Release IDと切替予定時刻を入力してください。");return;}
    const parsed=new Date(cutoverWindowStart);if(Number.isNaN(parsed.getTime())){setMessage("切替予定時刻が不正です。");return;}
    if(!window.confirm("T−60からT＋24時間の本番切替指揮盤を開始しますか？"))return;setCutoverBusy(true);
    try{if(!functions)return;const callable=httpsCallable(functions,"createProductionCutover");const response=await callable({releaseId:cutoverReleaseId.trim(),windowStartIso:parsed.toISOString()});const runId=(response.data as {runId?:string}).runId;await loadProductionCutoverStatus(runId);setMessage("本番切替当日指揮盤を開始しました。T−60準備を固定してください。");}catch(error){setMessage(error instanceof Error?error.message:String(error));}finally{setCutoverBusy(false);}
  }

  async function saveCutoverReadiness() {
    if(!productionCutover)return;const evidenceRefs=cutoverReadinessEvidence.split(/[\n,]/u).map(value=>value.trim()).filter(Boolean);if(evidenceRefs.length<3){setMessage("当日準備証跡を3件以上入力してください。");return;}setCutoverBusy(true);
    try{if(!functions)return;const callable=httpsCallable(functions,"saveProductionCutoverReadiness");await callable({runId:productionCutover.runId,...cutoverReadiness,evidenceRefs});await loadProductionCutoverStatus(productionCutover.runId);setMessage("T−60/T−15準備を再判定しました。");}catch(error){setMessage(error instanceof Error?error.message:String(error));}finally{setCutoverBusy(false);}
  }

  async function recordCutoverObservation() {
    if(!productionCutover)return;const evidenceRefs=cutoverObservation.evidenceRefs.map(value=>value.trim()).filter(Boolean);if(evidenceRefs.length<2){setMessage("観測証跡を2件以上入力してください。");return;}setCutoverBusy(true);
    try{if(!functions)return;const callable=httpsCallable(functions,"recordProductionCutoverObservation");await callable({runId:productionCutover.runId,observedAtIso:new Date().toISOString(),...cutoverObservation,evidenceRefs});await loadProductionCutoverStatus(productionCutover.runId);setMessage("本番観測値を記録し、切戻し判定を更新しました。");}catch(error){setMessage(error instanceof Error?error.message:String(error));}finally{setCutoverBusy(false);}
  }

  async function startCutoverRollback() {
    if(!productionCutover||productionCutover.gate?.action!=="rollback_required")return;const reason=window.prompt("切戻し理由を10文字以上で入力してください。");if(!reason||reason.trim().length<10)return;if(!window.confirm("本番処理を全体停止し、切戻しを開始しますか？ アプリから解除できません。"))return;const typed=window.prompt("最終確認として ROLLBACK と入力してください。");if(typed!=="ROLLBACK")return;setCutoverBusy(true);
    try{if(!functions)return;const callable=httpsCallable(functions,"activateProductionCutoverRollback");await callable({runId:productionCutover.runId,reason:reason.trim(),confirmation:"LOCK_AND_START_ROLLBACK"});await Promise.all([loadProductionCutoverStatus(productionCutover.runId),loadProductionControlStatus()]);setMessage("全体停止ロックを作動し、本番切戻しを開始しました。");}catch(error){setMessage(error instanceof Error?error.message:String(error));}finally{setCutoverBusy(false);}
  }

  async function completeCutover() {
    if(!productionCutover||productionCutover.gate?.action!=="complete")return;if(!window.confirm("T＋24時間と連続正常runを固定し、本番切替を完了しますか？"))return;setCutoverBusy(true);
    try{if(!functions)return;const callable=httpsCallable(functions,"completeProductionCutover");await callable({runId:productionCutover.runId});await loadProductionCutoverStatus(productionCutover.runId);setMessage("本番切替を完了固定しました。");}catch(error){setMessage(error instanceof Error?error.message:String(error));}finally{setCutoverBusy(false);}
  }

  async function cancelCutover() {
    if(!productionCutover)return;const reason=window.prompt("中止理由を10文字以上で入力してください。");if(!reason||reason.trim().length<10)return;if(!window.confirm("本番有効化前の指揮盤を中止しますか？"))return;setCutoverBusy(true);
    try{if(!functions)return;const callable=httpsCallable(functions,"cancelProductionCutover");await callable({runId:productionCutover.runId,reason:reason.trim()});await loadProductionCutoverStatus(productionCutover.runId);setMessage("本番切替指揮盤を中止しました。");}catch(error){setMessage(error instanceof Error?error.message:String(error));}finally{setCutoverBusy(false);}
  }

  async function loadProductionSloDashboard(guard?:AuthRunGuard) {
    if(!firebaseConfigured||!functions)return;
    try{const callable=httpsCallable(functions,"getProductionSloDashboard");const response=await callable({});const data=response.data as ProductionSloDashboard;if(!canApplyAuthResult(guard))return;setProductionSlo(data);if(data.policy)setSloPolicy(data.policy);if(data.openIncident?.ownerName)setIncidentOwner(data.openIncident.ownerName);}catch(error){if(guard)throw error;if(canApplyAuthResult(guard))setMessage(error instanceof Error?error.message:String(error));}
  }

  async function loadProductionTelemetryStatus(guard?:AuthRunGuard) {
    if(!firebaseConfigured||!functions)return;
    try{const callable=httpsCallable(functions,"getProductionTelemetryStatus");const response=await callable({});const data=response.data as ProductionTelemetryStatus;if(!canApplyAuthResult(guard))return;setTelemetryStatus(data);setTelemetryProjectId(data.projectId);setTelemetryEnabled(data.enabled);setTelemetryMetrics(data.metrics);}catch(error){if(guard)throw error;if(canApplyAuthResult(guard))setMessage(error instanceof Error?error.message:String(error));}
  }

  async function loadProductionDeploymentReadiness(guard?:AuthRunGuard) {
    if(!firebaseConfigured||!functions)return;if(!guard)setDeploymentReadinessBusy(true);
    try{const callable=httpsCallable(functions,"getProductionDeploymentReadiness");const response=await callable({});if(!canApplyAuthResult(guard))return;setDeploymentReadiness(response.data as ProductionDeploymentReadiness);}catch(error){if(guard)throw error;if(canApplyAuthResult(guard))setMessage(error instanceof Error?error.message:String(error));}finally{if(!guard)setDeploymentReadinessBusy(false);}
  }

  async function loadProductionReleaseEvidenceStatus(silent=false,guard?:AuthRunGuard) {
    if(!firebaseConfigured||!functions)return;if(!silent)setProductionEvidenceBusy(true);
    try{const callable=httpsCallable(functions,"getProductionReleaseEvidenceStatus");const response=await callable({});if(!canApplyAuthResult(guard))return;setProductionEvidenceStatus(response.data as ProductionEvidenceView);}catch(error){if(guard)throw error;if(!silent&&canApplyAuthResult(guard))setMessage(error instanceof Error?error.message:String(error));}finally{if(!silent&&!guard)setProductionEvidenceBusy(false);}
  }

  async function importProductionEvidencePackage(file:File) {
    if(file.size>900_000){setMessage("証跡JSONは900KB以下にしてください。");return;}
    setProductionEvidenceBusy(true);
    try{
      const syncPackage=JSON.parse(await file.text()) as unknown;
      if(!firebaseConfigured||!functions){setProductionEvidenceStatus({configured:true,environment:"production",releaseId:"v5.6.0",evidence:null});setMessage("デモ：証跡JSONを検証し、ライブ指揮盤へ同期しました。外部保存は行っていません。");return;}
      const callable=httpsCallable(functions,"importProductionReleaseEvidence");const response=await callable({syncPackage});const data=response.data as {duplicate:boolean;evidence:NonNullable<ProductionEvidenceView["evidence"]>};
      setProductionEvidenceStatus({configured:true,environment:"production",releaseId:"v5.6.0",evidence:data.evidence});setMessage(data.duplicate?"同一証跡を確認しました。保存済みライブ状態を表示しています。":"本番証跡を再検証し、ライブ指揮盤へ同期しました。");
    }catch(error){setMessage(error instanceof SyntaxError?"証跡JSONの形式が不正です。":error instanceof Error?error.message:String(error));}finally{setProductionEvidenceBusy(false);}
  }

  function downloadProductionSetupTemplate() {
    const projectId=deploymentReadiness?.expectedProjectId||telemetryStatus?.projectId||"YOUR_PRODUCTION_PROJECT";
    const placeholderProject=projectId==="lip-knots-production"?projectId:"YOUR_PRODUCTION_PROJECT";
    const content={version:1,firebase:{developmentProjectId:"YOUR_DEV_PROJECT",stagingProjectId:"YOUR_STAGING_PROJECT",productionProjectId:placeholderProject,productionStaffHostingSite:`${placeholderProject}-staff`,productionAdminHostingSite:`${placeholderProject}-admin`,webApiKey:"YOUR_PRODUCTION_WEB_API_KEY",authDomain:`${placeholderProject}.firebaseapp.com`,storageBucket:`${placeholderProject}.firebasestorage.app`,messagingSenderId:"YOUR_PRODUCTION_MESSAGING_SENDER_ID",staffAppId:"YOUR_PRODUCTION_STAFF_APP_ID",adminAppId:"YOUR_PRODUCTION_ADMIN_APP_ID",vapidKey:"YOUR_PRODUCTION_PUBLIC_VAPID_KEY",functionsRegion:"asia-northeast1"},application:{staffAppUrl:`https://${placeholderProject}-staff.web.app`,adminAppUrl:`https://${placeholderProject}-admin.web.app`,spreadsheetId:"YOUR_VERIFIED_PRODUCTION_SPREADSHEET_ID",backupBucket:"YOUR_PRODUCTION_BACKUP_BUCKET",defaultCompanyId:"lipknots-production",adminEmails:["info@lipknots.com"],executiveApproverEmails:["info@lipknots.com"],mailFrom:"info@lipknots.com",approvalPackageKeyId:"production-signing-v1"},telemetry:{projectId:placeholderProject,metricPrefix:"custom.googleapis.com/lip_knots",tenantLabel:"company_id"}};
    downloadTextFile("production-setup.json",`${JSON.stringify(content,null,2)}\n`,"application/json;charset=utf-8");setMessage("本番セットアップJSONを出力しました。サンプル値を実値へ変更してください。");
  }

  async function copyProductionSetupCommand() {
    try{await navigator.clipboard.writeText("npm run setup:production");setMessage("本番セットアップコマンドをコピーしました。");}catch{setMessage("コマンド: npm run setup:production");}
  }

  function downloadProductionDeployApprovalTemplate() {
    const approvedAt=new Date();const expiresAt=new Date(approvedAt.getTime()+30*60_000);const projectId=deploymentReadiness?.expectedProjectId||telemetryStatus?.projectId||"YOUR_PRODUCTION_PROJECT";
    const content={schemaVersion:1,releaseId:"v5.6.0",projectId,planFingerprint:"PLAN_FINGERPRINT_FROM_PREVIEW",deployScope:["firestore","storage","functions","hosting:staff","hosting:admin"],approvedByEmail:"APPROVER_EMAIL",changeTicketId:"CHANGE-TICKET-ID",approvedAt:approvedAt.toISOString(),expiresAt:expiresAt.toISOString(),previousSourceCheckpointId:"PREVIOUS-SOURCE-CHECKPOINT-ID",hostingRollbackSource:"PREVIOUS_HOSTING_VERSION_OR_CHANNEL",acknowledgements:{backupVerified:false,previousSourceCheckpointVerified:false,rulesRollbackLimitationAccepted:false,emergencyLockOwnerAssigned:false,hostingRollbackOwnerAssigned:false}};
    downloadTextFile("production-deploy-approval.json",`${JSON.stringify(content,null,2)}\n`,"application/json;charset=utf-8");setMessage("承認テンプレートを出力しました。実指紋はprepareコマンドで自動固定してください。");
  }

  async function copyProductionDeployCommands() {
    const command="npm run deploy:production:prepare\nnpm run deploy:production:validate\nnpm run deploy:production -- --confirm <64文字PLAN_FINGERPRINT>";
    try{await navigator.clipboard.writeText(command);setMessage("承認付き本番デプロイ手順をコピーしました。");}catch{setMessage("本番デプロイ手順は同梱ドキュメントを確認してください。");}
  }

  function downloadProductionRollbackRequestTemplate() {
    const content={schemaVersion:1,knownGoodReleaseId:"v5.1.0",bundleRelativePath:"rollback-sources/v5.1.0",hostingStaffSource:"STAFF_SITE@PREVIOUS_VERSION_ID",hostingAdminSource:"ADMIN_SITE@PREVIOUS_VERSION_ID"};
    downloadTextFile("production-rollback-request.json",`${JSON.stringify(content,null,2)}\n`,"application/json;charset=utf-8");setMessage("rollback requestを出力しました。既知正常bundleとHosting復旧元を実値へ変更してください。");
  }

  async function copyProductionAcceptanceRollbackCommands() {
    const command="npm run acceptance:production\n# 失敗時だけ\nnpm run rollback:bundle:preview -- --source <KNOWN_GOOD_SOURCE> --release v5.1.0 --project <PROJECT_ID>\nnpm run rollback:production:prepare\nnpm run rollback:production:validate\nnpm run rollback:production -- --confirm <ROLLBACK_FINGERPRINT> --typed ROLLBACK_PRODUCTION\n# rollback成功後、5分間隔で3回\nnpm run acceptance:production:recovery\n# 証跡同期JSONを生成し、管理画面から同期\nnpm run evidence:production";
    try{await navigator.clipboard.writeText(command);setMessage("本番受入・rollback・証跡同期コマンドをコピーしました。");}catch{setMessage("本番受入・rollback・証跡同期手順は同梱ドキュメントを確認してください。");}
  }

  async function saveTelemetryConfig() {
    if(!firebaseConfigured){setMessage("デモ：Cloud Monitoring 13指標は接続済みです。外部通信は行いません。");return;}
    if(!telemetryProjectId.trim()){setMessage("Cloud Monitoring Project IDを入力してください。");return;}setTelemetryBusy(true);
    try{if(!functions)return;const callable=httpsCallable(functions,"saveProductionTelemetryConfig");const response=await callable({projectId:telemetryProjectId.trim(),enabled:telemetryEnabled,metrics:telemetryMetrics});setTelemetryStatus(response.data as ProductionTelemetryStatus);setMessage("Cloud Monitoring設定を保存しました。接続テストを実行してください。");}catch(error){setMessage(error instanceof Error?error.message:String(error));}finally{setTelemetryBusy(false);}
  }

  async function probeTelemetry() {
    if(!firebaseConfigured){setMessage("デモ：13指標すべての接続テストに合格しています。");return;}setTelemetryBusy(true);
    try{if(!functions)return;const callable=httpsCallable(functions,"probeProductionTelemetry");const response=await callable({});const data=response.data as {status:ProductionTelemetryStatus};setTelemetryStatus(data.status);setMessage("Cloud Monitoring 13指標の接続テストに合格しました。");}catch(error){setMessage(error instanceof Error?error.message:String(error));}finally{setTelemetryBusy(false);}
  }

  async function publishTelemetryMetricsNow() {
    if(!firebaseConfigured){setMessage("デモ：認証・Functions・スプシ・通知・queueから13指標を生成し、企業ラベル付きで送信しました。");return;}setTelemetryBusy(true);
    try{if(!functions)return;const callable=httpsCallable(functions,"publishProductionMetricsNow");await callable({});await Promise.all([loadProductionTelemetryStatus(),loadProductionDeploymentReadiness()]);setMessage("直近5分の実測から13指標を生成し、Cloud Monitoringへ送信しました。");}catch(error){setMessage(error instanceof Error?error.message:String(error));}finally{setTelemetryBusy(false);}
  }

  async function collectTelemetryNow() {
    if(!firebaseConfigured){setMessage("デモ：直近5分の監視値を取込済みです。");return;}setTelemetryBusy(true);
    try{if(!functions)return;const callable=httpsCallable(functions,"collectProductionTelemetryNow");await callable({});await Promise.all([loadProductionTelemetryStatus(),loadProductionSloDashboard(),loadProductionDeploymentReadiness()]);setMessage("直近5分のCloud Monitoring値をSLOへ自動取込しました。");}catch(error){setMessage(error instanceof Error?error.message:String(error));}finally{setTelemetryBusy(false);}
  }

  async function saveSloPolicy() {
    if(productionSlo?.openIncident){setMessage("進行中インシデントを解決してからSLO基準を変更してください。");return;}if(!window.confirm("本番SLO基準を更新しますか？"))return;setSloBusy(true);
    try{if(!functions)return;const callable=httpsCallable(functions,"saveProductionSloPolicy");await callable(sloPolicy);await loadProductionSloDashboard();setMessage("本番SLO基準を更新しました。");}catch(error){setMessage(error instanceof Error?error.message:String(error));}finally{setSloBusy(false);}
  }

  async function recordSloObservation() {
    const evidenceRefs=sloObservation.evidenceRefs.map(value=>value.trim()).filter(Boolean);if(evidenceRefs.length<2){setMessage("SLO観測証跡を2件以上入力してください。");return;}setSloBusy(true);
    try{if(!functions)return;const callable=httpsCallable(functions,"recordProductionSloObservation");await callable({observedAtIso:new Date().toISOString(),...sloObservation,evidenceRefs});await loadProductionSloDashboard();setMessage("SLO観測を集計し、インシデント判定を更新しました。");}catch(error){setMessage(error instanceof Error?error.message:String(error));}finally{setSloBusy(false);}
  }

  async function acknowledgeIncident() {
    const incident=productionSlo?.openIncident;if(!incident)return;if(incidentOwner.trim().length<2||incidentNote.trim().length<10){setMessage("担当者名と10文字以上の初動メモを入力してください。");return;}setSloBusy(true);
    try{if(!functions)return;const callable=httpsCallable(functions,"acknowledgeProductionIncident");await callable({incidentId:incident.incidentId,ownerName:incidentOwner.trim(),note:incidentNote.trim()});await loadProductionSloDashboard();setMessage("インシデント担当と初動対応を固定しました。");}catch(error){setMessage(error instanceof Error?error.message:String(error));}finally{setSloBusy(false);}
  }

  async function resolveIncident() {
    const incident=productionSlo?.openIncident;if(!incident)return;const evidenceRefs=incidentEvidence.split(/[\n,]/u).map(value=>value.trim()).filter(Boolean);if(incidentRootCause.trim().length<20||incidentResolution.trim().length<20||incidentPrevention.trim().length<20||evidenceRefs.length<2){setMessage("原因・復旧・再発防止を各20文字以上、証跡を2件以上入力してください。");return;}if(!window.confirm("インシデントを解決固定しますか？"))return;setSloBusy(true);
    try{if(!functions)return;const callable=httpsCallable(functions,"resolveProductionIncident");await callable({incidentId:incident.incidentId,rootCause:incidentRootCause.trim(),resolutionSummary:incidentResolution.trim(),preventionAction:incidentPrevention.trim(),evidenceRefs});await loadProductionSloDashboard();setMessage("原因・復旧・再発防止・証跡を固定し、インシデントを解決しました。");setIncidentRootCause("");setIncidentResolution("");setIncidentPrevention("");}catch(error){setMessage(error instanceof Error?error.message:String(error));}finally{setSloBusy(false);}
  }

  async function createRehearsal() {
    const stagedRolloutId=productionControl?.stagedRollout?.stagedRolloutId??stagedRollout?.stagedRolloutId;
    if(!stagedRolloutId||!expectedFirebaseProjectId||!rehearsalRestoreProject.trim()||!rehearsalBackupBucket.trim()){setMessage("staging Project ID・復元先・バックアップbucketを確認してください。");return;}
    if(!window.confirm("隔離環境で本番移行リハーサルと復元演習を開始しますか？"))return;
    setRehearsalBusy(true);
    try{if(!functions)return;const callable=httpsCallable(functions,"createProductionRehearsal");const response=await callable({stagedRolloutId,sourceProjectId:expectedFirebaseProjectId,restoreProjectId:rehearsalRestoreProject.trim(),backupBucket:rehearsalBackupBucket.trim(),maxRtoMinutes:60,maxRpoMinutes:5});const id=(response.data as {rehearsalId?:string}).rehearsalId;await loadProductionRehearsalStatus(id);setMessage("本番移行リハーサルを開始しました。7工程の証跡を入力してください。");}catch(error){setMessage(error instanceof Error?error.message:String(error));}finally{setRehearsalBusy(false);}
  }

  async function saveRehearsalMetrics() {
    if(!productionRehearsal)return;setRehearsalBusy(true);
    try{if(!functions)return;const callable=httpsCallable(functions,"saveProductionRehearsalMetrics");await callable({rehearsalId:productionRehearsal.rehearsalId,...rehearsalMetrics,evidenceRefs:rehearsalMetrics.evidenceRefs.map(value=>value.trim()).filter(Boolean)});await loadProductionRehearsalStatus(productionRehearsal.rehearsalId);setMessage("復元・移行・切戻しの検算結果を保存しました。");}catch(error){setMessage(error instanceof Error?error.message:String(error));}finally{setRehearsalBusy(false);}
  }

  async function completeRehearsal() {
    if(!productionRehearsal?.gate?.eligible)return;if(!window.confirm("全検算合格の証跡を固定し、本番公開ゲートへ連携しますか？"))return;setRehearsalBusy(true);
    try{if(!functions)return;const callable=httpsCallable(functions,"completeProductionRehearsal");await callable({rehearsalId:productionRehearsal.rehearsalId});await Promise.all([loadProductionRehearsalStatus(productionRehearsal.rehearsalId),loadProductionControlStatus()]);setMessage("復元演習証跡を固定し、本番公開ゲートへ自動連携しました。");}catch(error){setMessage(error instanceof Error?error.message:String(error));}finally{setRehearsalBusy(false);}
  }

  async function abortRehearsal() {
    if(!productionRehearsal)return;const reason=window.prompt("中止理由を10文字以上で入力してください。");if(!reason||reason.trim().length<10)return;if(!window.confirm("リハーサルを中止しますか？ 証跡は残ります。"))return;setRehearsalBusy(true);
    try{if(!functions)return;const callable=httpsCallable(functions,"abortProductionRehearsal");await callable({rehearsalId:productionRehearsal.rehearsalId,reason:reason.trim()});await loadProductionRehearsalStatus(productionRehearsal.rehearsalId);setMessage("リハーサルを中止し、証跡を保存しました。");}catch(error){setMessage(error instanceof Error?error.message:String(error));}finally{setRehearsalBusy(false);}
  }

  async function submitProductionReview() {
    const rolloutId = productionControl?.stagedRollout?.stagedRolloutId ?? stagedRollout?.stagedRolloutId;
    if (!rolloutId) return;
    const evidenceRefs = productionEvidence.split(/[\n,]/u).map((value)=>value.trim()).filter(Boolean);
    if (evidenceRefs.length < 5) {
      setMessage("本番公開証跡を5件以上入力してください。");
      return;
    }
    if (!window.confirm("公開条件を確定し、社長承認へ回しますか？ まだ本番は有効になりません。")) return;
    setProductionBusy(true);
    try {
      if (!firebaseConfigured) {
        setMessage("デモ：本番公開審査を社長承認待ちにしました。");
        return;
      }
      if (!functions) return;
      const callable = httpsCallable(functions, "submitProductionReleaseReview");
      await callable({stagedRolloutId:rolloutId,manual:productionManual,evidenceRefs,note:productionNote.trim()});
      await loadProductionControlStatus();
      setMessage("本番公開審査を提出しました。社長承認待ちです。");
    } catch (error) {
      setMessage(error instanceof Error?error.message:String(error));
    } finally {
      setProductionBusy(false);
    }
  }

  async function decideProductionReview(decision:"approve"|"reject") {
    const rolloutId=productionControl?.stagedRollout?.stagedRolloutId;
    if (!rolloutId || !productionDecisionNote.trim()) {
      setMessage("承認・否認理由を入力してください。");
      return;
    }
    const label=decision==="approve"?"承認":"否認";
    if (!window.confirm(`社長承認として${label}しますか？`)) return;
    setProductionBusy(true);
    try {
      if (!functions) return;
      const callable=httpsCallable(functions,"decideProductionReleaseExecutive");
      await callable({stagedRolloutId:rolloutId,decision,note:productionDecisionNote.trim()});
      await loadProductionControlStatus();
      setMessage(`本番公開審査を${label}しました。`);
    } catch(error) {
      setMessage(error instanceof Error?error.message:String(error));
    } finally {
      setProductionBusy(false);
    }
  }

  async function exportApprovalPackage() {
    const rolloutId=productionControl?.stagedRollout?.stagedRolloutId;
    if(!rolloutId)return;
    if(!window.confirm("社長承認済みの内容をproduction向けに30分限定で署名しますか？"))return;
    setProductionBusy(true);
    try{
      if(!functions)return;
      const callable=httpsCallable(functions,"exportProductionApprovalPackage");
      const response=await callable({stagedRolloutId:rolloutId});
      const data=response.data as {packageText:string;expiresAt:string};
      setApprovalPackageText(data.packageText);
      setApprovalPackageExpiresAt(data.expiresAt);
      try{await navigator.clipboard.writeText(data.packageText);}catch{/* 画面から手動コピー可能 */}
      setMessage("production向け署名パッケージを発行し、コピーしました。30分以内に受理してください。");
    }catch(error){setMessage(error instanceof Error?error.message:String(error));}finally{setProductionBusy(false);}
  }

  async function copyApprovalPackage() {
    if(!approvalPackageText)return;
    try{await navigator.clipboard.writeText(approvalPackageText);setMessage("署名パッケージをコピーしました。");}
    catch{setMessage("自動コピーできませんでした。テキスト欄からコピーしてください。");}
  }

  async function importApprovalPackage() {
    if(approvalPackageText.trim().length<100){setMessage("stagingで発行した署名パッケージJSONを貼り付けてください。");return;}
    if(!window.confirm("署名・Project・企業・公開ゲート・30分期限を検証して受理しますか？"))return;
    setProductionBusy(true);
    try{
      if(!functions)return;
      const callable=httpsCallable(functions,"importProductionApprovalPackage");
      const response=await callable({packageText:approvalPackageText.trim()});
      const releaseId=(response.data as {releaseId?:string}).releaseId;if(releaseId&&!productionCutover)setCutoverReleaseId(releaseId);
      await loadProductionControlStatus();
      setMessage("署名付き承認パッケージを受理しました。別管理者が期限内に最終実行してください。");
    }catch(error){setMessage(error instanceof Error?error.message:String(error));}finally{setProductionBusy(false);}
  }

  async function enableProduction() {
    const approvalPackageId=productionControl?.importedApproval?.approvalPackageId;
    if (!approvalPackageId) return;
    if (!window.confirm("署名・社長承認済みの本番公開を有効化しますか？")) return;
    if (!window.confirm("最終確認：production環境の業務処理を開始します。実行しますか？")) return;
    setProductionBusy(true);
    try {
      if (!functions) return;
      const callable=httpsCallable(functions,"enableProductionRelease");
      await callable({approvalPackageId,confirmation:"ENABLE_PRODUCTION"});
      await Promise.all([loadProductionControlStatus(),loadProductionCutoverStatus(),loadProductionSloDashboard()]);
      setMessage("本番公開を有効化しました。");
    } catch(error) {
      setMessage(error instanceof Error?error.message:String(error));
    } finally {
      setProductionBusy(false);
    }
  }

  async function activateKillSwitch() {
    if (productionKillReason.trim().length < 10) {
      setMessage("全体停止理由を10文字以上で入力してください。");
      return;
    }
    if (!window.confirm("全体停止スイッチを作動させますか？ すべての本番処理を停止します。")) return;
    const typed=window.prompt("解除不能を確認するため LOCK と入力してください。");
    if (typed!=="LOCK") return;
    setProductionBusy(true);
    try {
      if (!functions) return;
      const callable=httpsCallable(functions,"activateGlobalKillSwitch");
      await callable({reason:productionKillReason.trim(),confirmation:"LOCK_PRODUCTION_IRREVERSIBLY"});
      await Promise.all([loadProductionControlStatus(),loadProductionCutoverStatus(),loadProductionSloDashboard()]);
      setMessage("全体停止スイッチを作動しました。アプリから解除できません。");
    } catch(error) {
      setMessage(error instanceof Error?error.message:String(error));
    } finally {
      setProductionBusy(false);
    }
  }

  async function startSelectedPilot() {
    if (selectedInviteIds.length < 3 || selectedInviteIds.length > 5) {
      setMessage("パイロット参加者は3〜5名を選択してください。");
      return;
    }
    if (!pilotReleaseId.trim()) {
      setMessage("Go判定済みcheckpointのRelease IDを入力してください。");
      return;
    }
    if (!window.confirm(`${selectedInviteIds.length}名へ配布し、5分間隔の監視を開始しますか？`)) return;
    setInviteBusy(true);
    try {
      if (!firebaseConfigured) {
        const now = new Date();
        setPilotRolloutStatus({
          rolloutId:"demo-pilot",
          releaseId:pilotReleaseId.trim(),
          status:"active",
          participantCount:selectedInviteIds.length,
          startedAt:now.toISOString(),
          endsAt:new Date(now.getTime()+Number(pilotDurationDays)*86400000).toISOString(),
          lastHealth:{action:"continue",observedAt:now.toISOString(),alerts:[]},
        });
        setMessage(`デモ：${selectedInviteIds.length}名へ配布し、自動監視を開始しました。`);
        return;
      }
      if (!functions) return;
      const callable = httpsCallable(functions, "startPilotRollout");
      const response = await callable({
        staffIds:selectedInviteIds,
        releaseId:pilotReleaseId.trim(),
        durationDays:Math.max(1,Math.min(14,Number(pilotDurationDays)||7)),
        subject:inviteSubject,
        introText:inviteIntro,
        alertCooldownMinutes:30,
      });
      const result = response.data as {status?:string;successStaff?:number;failedStaff?:number};
      setMessage(
        result.status === "active"
          ? `パイロット開始：${result.successStaff ?? 0}名へ配布し、自動監視を開始しました。`
          : `パイロット停止：配布失敗${result.failedStaff ?? 0}名を確認してください。`
      );
      await loadPilotRolloutStatus();
      await loadPilotExpansionReview();
    } catch (error) {
      setMessage(error instanceof Error?error.message:String(error));
    } finally {
      setInviteBusy(false);
    }
  }

  async function stopActivePilot() {
    if (!pilotRolloutStatus || pilotRolloutStatus.status !== "active") return;
    if (!window.confirm("進行中のパイロットを停止しますか？")) return;
    setInviteBusy(true);
    try {
      if (!firebaseConfigured) {
        setPilotRolloutStatus({...pilotRolloutStatus,status:"stopped"});
        setMessage("デモ：パイロットを停止しました。");
        return;
      }
      if (!functions) return;
      const callable = httpsCallable(functions, "stopPilotRollout");
      await callable({reason:"管理者による手動停止"});
      await loadPilotRolloutStatus();
      await loadPilotExpansionReview();
      setMessage("パイロットを停止しました。");
    } catch (error) {
      setMessage(error instanceof Error?error.message:String(error));
    } finally {
      setInviteBusy(false);
    }
  }

  function updatePilotOutcome(key:keyof PilotOutcomeValues,value:string) {
    setPilotOutcome((current)=>({...current,[key]:value}));
  }

  async function submitPilotOutcome() {
    if (!pilotRolloutStatus) return;
    const evidenceRefs = pilotOutcome.evidenceRefs.split(/[\n,]+/u).map((value)=>value.trim()).filter(Boolean);
    if (!evidenceRefs.length) {
      setMessage("証拠参照を1件以上入力してください。");
      return;
    }
    if (!window.confirm("結果を確定し、30〜50名移行ゲートを判定しますか？")) return;
    const numberValue = (key:keyof PilotOutcomeValues) => Math.max(0, Math.trunc(Number(pilotOutcome[key]) || 0));
    const payload = {
      rolloutId:pilotRolloutStatus.rolloutId,
      totalCases:numberValue("totalCases"),
      completedCases:numberValue("completedCases"),
      moneyDiffYen:numberValue("moneyDiffYen"),
      doubleBookings:numberValue("doubleBookings"),
      mailTargetDiff:numberValue("mailTargetDiff"),
      pdfDiff:numberValue("pdfDiff"),
      manualQueue:numberValue("manualQueue"),
      supportCases:numberValue("supportCases"),
      evidenceRefs,
      notes:pilotOutcome.notes,
    };
    setPilotExpansionBusy(true);
    try {
      if (!firebaseConfigured) {
        const checks:PilotExpansionCheck[] = [
          {key:"pilot_completed",label:"3〜5名パイロット完了",passed:true,blocking:true,actual:true,required:"完了済み"},
          {key:"monitor_coverage",label:"5分監視coverage",passed:true,blocking:true,actual:96.2,required:"90%以上"},
          {key:"case_volume",label:"検証案件数",passed:payload.totalCases>=10,blocking:true,actual:payload.totalCases,required:"10件以上"},
          {key:"money_diff",label:"請求・給与差額",passed:payload.moneyDiffYen===0,blocking:true,actual:payload.moneyDiffYen,required:"0円"},
        ];
        const eligible = checks.every((item)=>!item.blocking||item.passed);
        const automated:PilotExpansionAutomated = {pilotCompleted:true,participantCount:5,durationDays:7,inviteFailures:0,healthRunCount:1940,expectedHealthRuns:2017,monitoringCoveragePct:96.2,monitorFailureCount:0,criticalAlertCount:0,watchAlertCount:0,lastHealthAction:"continue"};
        setPilotRolloutStatus({...pilotRolloutStatus,status:eligible?"expansion_review_pending":"expansion_blocked"});
        setPilotExpansion({
          rollout:{...pilotRolloutStatus,status:eligible?"expansion_review_pending":"expansion_blocked"},
          automated,
          review:{status:eligible?"pending_approval":"blocked",submittedAt:new Date().toISOString(),approvedAt:null,rejectedAt:null,decisionNote:"",fingerprint:"demo",currentAdminCanApprove:true,outcome:payload,automated,gate:{eligible,completionRatePct:payload.totalCases?Math.round(payload.completedCases/payload.totalCases*10000)/100:0,checks,blockers:checks.filter((item)=>item.blocking&&!item.passed),warnings:[],fingerprint:"demo"}},
        });
        setMessage(eligible?"デモ：別管理者の承認待ちです。":"デモ：未達項目があるため移行を停止しました。");
        return;
      }
      if (!functions) return;
      const callable = httpsCallable(functions, "submitPilotOutcome");
      const response = await callable(payload);
      const result = response.data as {reviewStatus?:string};
      await Promise.all([loadPilotRolloutStatus(),loadPilotExpansionReview(pilotRolloutStatus.rolloutId)]);
      setMessage(result.reviewStatus==="pending_approval"?"結果を保存しました。別の管理者による承認待ちです。":"未達項目があるため移行を停止しました。");
    } catch (error) {
      setMessage(error instanceof Error?error.message:String(error));
    } finally {
      setPilotExpansionBusy(false);
    }
  }

  async function decidePilotExpansion(decision:"approve"|"reject") {
    if (!pilotRolloutStatus || !pilotDecisionNote.trim()) {
      setMessage("承認・否認理由を入力してください。");
      return;
    }
    const label = decision==="approve"?"承認":"否認";
    if (!window.confirm(`30〜50名移行ゲートを${label}しますか？ 配布はまだ実行されません。`)) return;
    setPilotExpansionBusy(true);
    try {
      if (!firebaseConfigured) {
        const status = decision==="approve"?"expansion_approved":"expansion_rejected";
        setPilotRolloutStatus({...pilotRolloutStatus,status});
        setPilotExpansion((current)=>current?{...current,review:current.review?{...current.review,status:decision==="approve"?"approved":"rejected",decisionNote:pilotDecisionNote}:null}:current);
        setMessage(`デモ：移行ゲートを${label}しました。`);
        return;
      }
      if (!functions) return;
      const callable = httpsCallable(functions, "decidePilotExpansion");
      await callable({rolloutId:pilotRolloutStatus.rolloutId,decision,note:pilotDecisionNote.trim()});
      await Promise.all([loadPilotRolloutStatus(),loadPilotExpansionReview(pilotRolloutStatus.rolloutId)]);
      setMessage(`移行ゲートを${label}しました。配布はまだ実行されていません。`);
    } catch (error) {
      setMessage(error instanceof Error?error.message:String(error));
    } finally {
      setPilotExpansionBusy(false);
    }
  }

  async function createSelectedStagedRollout() {
    if (!pilotRolloutStatus || pilotRolloutStatus.status !== "expansion_approved") return;
    if (selectedInviteIds.length < 30 || selectedInviteIds.length > 50) {
      setMessage("30〜50名段階配布の参加者を30〜50名選択してください。");
      return;
    }
    const observationHours = Math.max(12,Math.min(72,Math.trunc(Number(stagedObservationHours)||24)));
    const requiredContinueRuns = Math.max(6,Math.min(36,Math.trunc(Number(stagedContinueRuns)||12)));
    if (!window.confirm(`${selectedInviteIds.length}名を3waveへ固定しますか？ まだ配布は始まりません。`)) return;
    setStagedRolloutBusy(true);
    try {
      if (!firebaseConfigured) {
        const remaining=selectedInviteIds.length-10;
        const second=Math.floor(remaining/2);
        const sizes=[10,second,remaining-second];
        let cumulative=0;
        const wavePlan=sizes.map((size,index)=>{const startOffset=cumulative;cumulative+=size;return{waveNumber:index+1,startOffset,size,cumulativeCount:cumulative};});
        setStagedRollout({
          stagedRolloutId:"demo-staged",pilotRolloutId:pilotRolloutStatus.rolloutId,releaseId:pilotRolloutStatus.releaseId,status:"ready",targetCount:selectedInviteIds.length,wavePlan,currentWave:0,deliveredCount:0,observationHours,requiredContinueRuns,consecutiveContinueRuns:0,criticalAlertCount:0,monitorFailureCount:0,inviteFailureCount:0,currentWaveStartedAt:null,lastHealth:null,
          gate:{allowed:true,nextWave:wavePlan[0]??null,checks:[{key:"approval",label:"30〜50名移行承認",passed:true,actual:true,required:"有効な二者承認"}],blockers:[],fingerprint:"demo"},
        });
        setMessage("デモ：3waveの段階配布を準備しました。初回waveはまだ未配布です。");
        return;
      }
      if (!functions) return;
      const callable=httpsCallable(functions,"createStagedRollout");
      const response=await callable({pilotRolloutId:pilotRolloutStatus.rolloutId,staffIds:selectedInviteIds,subject:inviteSubject,introText:inviteIntro,observationHours,requiredContinueRuns});
      const result=response.data as {stagedRolloutId?:string};
      await loadStagedRolloutStatus(result.stagedRolloutId);
      setMessage("30〜50名を3waveへ固定しました。初回waveは手動開始です。");
    } catch (error) {
      setMessage(error instanceof Error?error.message:String(error));
    } finally {
      setStagedRolloutBusy(false);
    }
  }

  async function releaseNextStagedWave() {
    if (!stagedRollout?.gate.allowed || !stagedRollout.gate.nextWave) return;
    const wave=stagedRollout.gate.nextWave;
    if (!window.confirm(`wave ${wave.waveNumber}として${wave.size}名へ配布しますか？ 配布後は${stagedRollout.observationHours}時間監視します。`)) return;
    setStagedRolloutBusy(true);
    try {
      if (!firebaseConfigured) {
        setStagedRollout({...stagedRollout,status:"observing",currentWave:wave.waveNumber,deliveredCount:wave.cumulativeCount,currentWaveStartedAt:new Date().toISOString(),consecutiveContinueRuns:0,lastHealth:{action:"continue",observedAt:new Date().toISOString(),alerts:[]},gate:{...stagedRollout.gate,allowed:false,nextWave:stagedRollout.wavePlan[wave.waveNumber]??null,blockers:[{key:"status",label:"段階配布状態",passed:false,actual:"observing",required:"READY"}]}});
        setMessage(`デモ：wave ${wave.waveNumber}を${wave.size}名へ配布し、自動監視を開始しました。`);
        return;
      }
      if (!functions) return;
      const callable=httpsCallable(functions,"releaseNextStagedWave");
      const response=await callable({stagedRolloutId:stagedRollout.stagedRolloutId});
      const result=response.data as {status?:string;waveNumber?:number;successStaff?:number;failedStaff?:number};
      await loadStagedRolloutStatus(stagedRollout.stagedRolloutId);
      setMessage(result.status==="observing"?`wave ${result.waveNumber}：${result.successStaff??0}名へ配布し監視開始。`:`wave停止：失敗${result.failedStaff??0}名。自動再開しません。`);
    } catch (error) {
      setMessage(error instanceof Error?error.message:String(error));
      await loadStagedRolloutStatus(stagedRollout.stagedRolloutId);
    } finally {
      setStagedRolloutBusy(false);
    }
  }

  async function stopCurrentStagedRollout() {
    if (!stagedRollout || ["stopped","completed"].includes(stagedRollout.status)) return;
    if (!window.confirm("30〜50名段階配布を即時停止しますか？ 自動再開はできません。")) return;
    setStagedRolloutBusy(true);
    try {
      if (!firebaseConfigured) {
        setStagedRollout({...stagedRollout,status:"stopped",gate:{...stagedRollout.gate,allowed:false,blockers:[{key:"status",label:"段階配布状態",passed:false,actual:"stopped",required:"READY"}]}});
        setMessage("デモ：段階配布を停止しました。自動再開しません。");
        return;
      }
      if (!functions) return;
      const callable=httpsCallable(functions,"stopStagedRollout");
      await callable({stagedRolloutId:stagedRollout.stagedRolloutId,reason:"管理者による手動停止"});
      await loadStagedRolloutStatus(stagedRollout.stagedRolloutId);
      setMessage("30〜50名段階配布を停止しました。自動再開しません。");
    } catch (error) {
      setMessage(error instanceof Error?error.message:String(error));
    } finally {
      setStagedRolloutBusy(false);
    }
  }

  async function openStaffDevices(profile: StaffProfile,propagateError=false) {
    if(firebaseConfigured&&(!functions||!auth?.currentUser||!adminSessionReady))return;
    const version=++staffDeviceVersionRef.current,user=auth?.currentUser;
    const isCurrent=()=>version===staffDeviceVersionRef.current&&auth?.currentUser===user;
    openWorkspace("staff","devices");
    staffDeviceProfileRef.current=profile;setDeviceStaffName(profile.displayName);setStaffDevices([]);setStaffDeviceStatus("loading");setStaffDeviceAuthPlan(null);setStaffDeviceAuthMessage("");
    try{
      const devices=!firebaseConfigured?[{id:"demo1",label:"iPhone",platform:"iOS",active:true},{id:"demo2",label:"自宅PC",platform:"Windows",active:true}]:((await httpsCallable(functions!,"getStaffDevices")({staffId:profile.id})).data as {devices?:StaffDevice[]}|null)?.devices;
      if(!isCurrent())return;
      if(!Array.isArray(devices))throw new Error("端末一覧の応答を確認できません。");
      setStaffDevices(devices);setStaffDeviceStatus("ready");
    }catch(error){if(isCurrent()){setStaffDeviceStatus("error");if(propagateError)throw error;}}
  }
  function closeStaffDevices(){openWorkspace("staff");resetStaffDevices();}
  function resetStaffDevices(){staffDeviceVersionRef.current++;staffDeviceProfileRef.current=null;setDeviceStaffName("");setStaffDevices([]);setStaffDeviceStatus("idle");setStaffDeviceAuthPlan(null);setStaffDeviceAuthMessage("");}
  function reloadStaffDevices(){if(staffDeviceProfileRef.current)void openStaffDevices(staffDeviceProfileRef.current);}

  async function reviewStaffDeviceAuthentication(enable = false) {
    const profile = staffDeviceProfileRef.current, user = auth?.currentUser;
    if (!firebaseConfigured || !functions || !user || !adminSessionReady || !profile || staffDeviceStatus !== "ready") return;
    const key = "device-auth:" + profile.id, version = staffDeviceVersionRef.current;
    if (operationLocksRef.current.has(key) || operationLocksRef.current.has("devices:" + profile.id)) return;
    const approved = staffDeviceAuthPlan?.status === "eligible" ? staffDeviceAuthPlan : null;
    if (enable) {
      if (!approved || approved.staffId !== profile.id) return;
      if (!window.confirm(profile.displayName + "さん（" + profile.id + "・" + approved.email +
        "）の端末別認証を有効にしますか？既存端末では、新しい確認コードでのログインが必要です。")) return;
    }

    const token = Symbol(key);
    const isCurrent = () => staffDeviceVersionRef.current === version && auth?.currentUser === user;
    operationLocksRef.current.set(key, token);
    setOperationKeys([...operationLocksRef.current.keys()]);
    setStaffDeviceAuthMessage("");
    try {
      const call = httpsCallable(functions, "adminStaffDeviceAuthentication");
      if (enable && approved) {
        setStaffDeviceAuthPlan(null);
        try {
          await call({ action: "enable", staffId: profile.id, operationId: approved.operationId });
        } catch {
          // 結果が不明な時も、書込みを繰り返さずに状態を読み戻す。
        }
        if (!isCurrent()) return;
      }
      const result = (await call({ action: "preview", staffId: profile.id })).data as StaffDeviceAuthPlan | null;
      if (!isCurrent()) return;
      if (result?.staffId !== profile.id || !["eligible", "enabled", "ineligible"].includes(result.status) ||
          (result.status === "eligible" && (typeof result.email !== "string" ||
            !/^[a-f0-9]{64}$/.test(result.operationId) || !["first_login", "existing_login"].includes(result.mode)))) {
        throw new Error("切替結果を確認できません。");
      }
      if (enable && (result.status !== "enabled" || result.operationId !== approved?.operationId)) {
        setStaffDeviceAuthMessage("この操作で切り替わったことを確認できませんでした。現在の状態を確認してください。");
      }
      setStaffDeviceAuthPlan(result);
    } catch {
      if (isCurrent()) {
        setStaffDeviceAuthPlan(null);
        setStaffDeviceAuthMessage("端末別認証の状態を確認できません。再確認してください。");
      }
    } finally {
      if (operationLocksRef.current.get(key) === token) {
        operationLocksRef.current.delete(key);
        if (auth?.currentUser === user) setOperationKeys([...operationLocksRef.current.keys()]);
      }
    }
  }

  async function revokeStaffDevices(profile: StaffProfile) {
    const key="devices:"+profile.id;
    if(operationLocksRef.current.has(key)||operationLocksRef.current.has("device-auth:"+profile.id)||firebaseConfigured&&(!functions||!auth?.currentUser||!adminSessionReady))return;
    if(!window.confirm(`${profile.displayName}さんの全端末をログアウトしますか？`))return;
    await runAdminOperation(key,"adminRevokeStaffDevices",{staffId:profile.id,allDevices:true},profile.displayName+"さんの全端末をログアウトしました。","devices");
  }

  async function previewStaffSync() {
    if (!firebaseConfigured) {
      setStaffSyncSummary("デモ：マスタ＋東北 / 298名 / 複数メール12名");
      setMessage("スタッフ名簿のプレビューが完了しました。抹消タブは参照していません。");
      return;
    }
    if (!functions) return;
    setStaffSyncBusy(true);
    try {
      const callable = httpsCallable(functions, "previewStaffImport");
      const response = await callable({});
      const data = response.data as {
        warnings?: string[];
        totals?: {
          profiles?: number;
          multipleEmailProfiles?: number;
          profilesWithoutEmail?: number;
          emailConflicts?: number;
        };
      };
      const warnings = data.warnings ?? [];
      setStaffSyncSummary(
        `${data.totals?.profiles ?? 0}名 / 複数メール${data.totals?.multipleEmailProfiles ?? 0}名 / メールなし${data.totals?.profilesWithoutEmail ?? 0}名`
        + (warnings.length ? ` / 要確認${warnings.length}件` : "")
      );
      setMessage(warnings.length
        ? "スタッフ名簿の読取結果に確認が必要です。 " + warnings.join(" / ")
        : "名簿を読み込みました。アプリへの反映はまだです。");
    } catch (error) {
      setMessage(error instanceof Error?error.message:String(error));
    } finally {
      setStaffSyncBusy(false);
    }
  }

  async function runStaffSync() {
    if (!window.confirm("「マスタ」と「東北」の内容をアプリに反映します。同じ氏名のメールアドレスはひとり分にまとめます。続けますか？")) return;
    if (!firebaseConfigured) {
      setStaffSyncSummary("デモ同期完了：298名");
      setMessage("デモ：スタッフ名簿を同期しました。");
      return;
    }
    if (!functions) return;
    setStaffSyncBusy(true);
    try {
      const callable = httpsCallable(functions, "syncStaffDirectoryReadOnly");
      const response = await callable({});
      const data = response.data as {
        totals?: {
          profiles?: number;
          emailIndexesWritten?: number;
          sessionsRevoked?: number;
        };
      };
      setStaffSyncSummary(
        `${data.totals?.profiles ?? 0}名 / ログイン用メール${data.totals?.emailIndexesWritten ?? 0}件`
      );
      setMessage("名簿をアプリに反映しました。");
      await loadStaff();
    } catch (error) {
      setMessage(error instanceof Error?error.message:String(error));
    } finally {
      setStaffSyncBusy(false);
    }
  }

  async function previewSheetSync() {
    if(syncBusy)return;
    const version=++shiftPreviewVersionRef.current;
    const activeUser=auth?.currentUser;
    const current=()=>version===shiftPreviewVersionRef.current&&(!firebaseConfigured||auth?.currentUser===activeUser);
    setShiftPreview(null);setSyncSummary("読取中…");
    setSyncBusy(true);
    try {
      const sheetNames=previewSheetNames(shiftPreviewMonth);
      if(firebaseConfigured&&(!functions||!activeUser))throw new Error("管理者でログインしてから読み取ってください。");
      const response=firebaseConfigured
        ? await httpsCallable(functions!,"previewShiftImport")({...(sheetNames?{sheetNames}:{}),includePreviewRows:true})
        : {data:{totals:{sheets:1,jobs:1,unresolvedStaff:0},warnings:[],samples:[{caseId:"demo-preview",sheetName:sheetNames?.[0]??"サンプル月",row:2,workDate:"サンプル日",storeName:"サンプル店舗",assignedStaffName:"",status:"open"}]}};
      const preview=parseShiftImportPreview(response.data);
      if(!current())return;
      setShiftPreview(preview);
      openWorkspace("jobs","import");
      setSyncSummary(`${firebaseConfigured?"":"デモ："}${preview.totalSheets}タブ / ${preview.totalJobs}案件`);
      setMessage(firebaseConfigured?"原本の読取結果を下に表示しました。アプリへの取込はまだ行っていません。":"デモの一覧表示です。実際のシフト表は読み取っていません。");
    } catch(error) {
      if(!current())return;
      setSyncSummary("読取に失敗しました");
      setMessage(error instanceof Error?error.message:String(error));
    } finally {
      if(current())setSyncBusy(false);
    }
  }

  async function runSheetSync() {
    if(syncBusy)return;
    let sheetNames:string[]|undefined;
    try{sheetNames=previewSheetNames(shiftPreviewMonth);}catch(error){setMessage(error instanceof Error?error.message:String(error));return;}
    if (!window.confirm(`${shiftPreviewMonth?shiftPreviewMonth+"の月別タブ":"設定範囲の月別タブ"}を、元スプシは変更せずアプリへ取り込みます。実行しますか？`)) return;
    if (!firebaseConfigured) {
      setSyncSummary("デモ同期完了");
      setMessage("デモ：実際の原本・アプリデータは変更していません。");
      return;
    }
    if (!functions||!auth?.currentUser) return;
    const activeUser=auth.currentUser,version=++shiftPreviewVersionRef.current;
    const current=()=>version===shiftPreviewVersionRef.current&&auth?.currentUser===activeUser;
    setSyncBusy(true);
    try {
      const callable = httpsCallable(functions, "syncShiftSheetsReadOnly");
      const response = await callable({...(sheetNames?{sheetNames}:{})});
      if(!current())return;
      const data = response.data as {
        totals?: { sheets?: number; jobs?: number; unresolvedStaff?: number; writes?: number };
      };
      setSyncSummary(
        `${data.totals?.sheets ?? 0}タブ / ${data.totals?.jobs ?? 0}案件 / ${data.totals?.writes ?? 0}件を反映`
      );
      setMessage("アプリへの取込が完了しました。元スプシは変更していません。");
      setShiftPreview(null);
      await loadJobs(current);
    } catch (error) {
      if(current())setMessage(error instanceof Error?error.message:String(error));
    } finally {
      if(current())setSyncBusy(false);
    }
  }


  function selectAdminJob(jobId: string) {
    if(resubmissionPendingRef.current)return false;
    if(jobId===selectedAdminJobId)return true;
    if(jobId!==selectedAdminJobId){
      const edited=resubmitNote.trim()||resubmitReasons.length!==1||resubmitReasons[0]!=="手ブレで文字が読めません"||printChanged;
      if(edited&&!window.confirm("入力中の再提出理由・補足・資料番号を破棄して案件を切り替えますか？"))return false;
      setResubmitNote("");setResubmitReasons(["手ブレで文字が読めません"]);
    }
    setSelectedAdminJobId(jobId);
    setPrintDraft(null);
    setSelectedSourceFile(null);
    closeComparison();
    return true;
  }

  function changeReviewType(type:"report"|"sales_floor"){
    if(resubmissionPendingRef.current)return false;
    if(type===resubmitType)return true;
    const edited=resubmitNote.trim()||resubmitReasons.length!==1||resubmitReasons[0]!=="手ブレで文字が読めません";
    if(edited&&!window.confirm("入力中の再提出理由・補足を破棄して提出種類を切り替えますか？"))return false;
    setResubmitType(type);setResubmitNote("");setResubmitReasons(["手ブレで文字が読めません"]);setSelectedSourceFile(null);closeComparison();
    return true;
  }

  function openReportReview(job:Job,type:"report"|"sales_floor"="report"){
    if(job.id===selectedAdminJobId){if(!changeReviewType(type))return;}
    else{if(!selectAdminJob(job.id))return;setResubmitType(type);}
    setReviewSearch("");
    openWorkspace("submissions");
    setReviewFocusRequest(value=>value+1);
  }
  function openWeeklyReview(job:Job,type:"report"|"sales_floor"){
    const same=job.id===selectedAdminJobId&&type===resubmitType;
    if(same&&(resubmissionPendingRef.current||timelinePendingRef.current))return;
    openReportReview(job,type);
    if(same){closeComparison();void loadSubmissionTimeline(undefined,selectedSourceFile);}
  }
  async function saveNetPrint() {
    if(!selectedAdminJobId||!netPrintNumbers)return;
    await runAdminOperation("netprint:"+selectedAdminJobId,"updateNetPrintNumbers",{jobId:selectedAdminJobId,numbers:[...netPrintNumbers],...(jobs.find(job=>job.id===selectedAdminJobId)?.mailIntake?{expectedRevision:jobs.find(job=>job.id===selectedAdminJobId)?.revision}:{})},"ネットプリントを保存しました。","netprint");
  }

  async function loadSubmissionTimeline(previewFile?:{submissionId:string;fileId:string},retained?:SubmissionFile|null) {
    if (!selectedAdminJobId||(firebaseConfigured&&(!user||!functions||auth?.currentUser!==user||!adminAuthorizationReadyRef.current)))return;
    const key=timelineKey;
    if(timelinePendingRef.current===key)return;
    const version=++timelineVersionRef.current;
    const activeUser=auth?.currentUser;
    const isCurrent=()=>timelineVersionRef.current===version&&timelineKeyRef.current===key&&(!firebaseConfigured||auth?.currentUser===activeUser);
    timelinePendingRef.current=key;
    if(!previewFile){
      setSubmissionTimeline([]);
      // 同じ案件・種類を読み直すときだけ、選択した再提出対象を保つ。
      if(!retained)setSelectedSourceFile(null);
      setTimelineStatus("loading");
    }
    setTimelineBusy(true);
    try {
      if (!firebaseConfigured) {
        const {demoPreview}=await loadDemoPreview();
        if(!isCurrent())return;
        const source: SubmissionFile = { id:"demo_source", submissionId:"demo_submission", originalName:"report.jpg", driveName:"7.12 ベイシア成田 Aさん (1).jpg", contentType:"image/jpeg", sequence:1, purpose:"initial", status:"completed", previewUrl:demoPreview("元画像（手ブレ）","#f6dce6"), completedAt:new Date().toISOString(), replacesFileId:null };
        setSubmissionTimeline([{ id:"demo_submission", purpose:"initial", status:"completed", createdAt:new Date().toISOString(), completedAt:new Date().toISOString(), files:[source] }]);
        setTimelineLoadedKey(key);setTimelineStatus("ready");
        return;
      }
      if (!functions) return;
      const callable = httpsCallable(functions, "getSubmissionTimeline");
      const response = await callable({ jobId:selectedAdminJobId, type:resubmitType, ...(previewFile ? {previewFile} : {}) });
      if(!isCurrent())return;
      const {mergeSubmissionTimeline}=await import("./submission-timeline");
      if(!isCurrent())return;
      const groups=mergeSubmissionTimeline(response.data,submissionTimeline,previewFile);
      setTimelineLoadedKey(key);setTimelineStatus("ready");
      setSubmissionTimeline(groups);
    } catch (error) {
      if(!isCurrent())return;
      if(previewFile){
        if(retained?.submissionId===previewFile.submissionId&&retained.id===previewFile.fileId)setTimelineStatus("error");
        throw error;
      }
      setTimelineStatus("error");
    } finally {
      if(isCurrent()){setTimelineBusy(false);timelinePendingRef.current=null;}
    }
  }

  async function openComparison(requestId: string) {
    closeComparison();
    const version=comparisonVersionRef.current,user=auth?.currentUser,epoch=operationEpochRef.current;
    comparisonRequestRef.current=requestId;
    const isCurrent=()=>comparisonVersionRef.current===version&&auth?.currentUser===user&&operationEpochRef.current===epoch;
    try {
    if (!firebaseConfigured) {
      const {demoPreview}=await loadDemoPreview();
      if(!isCurrent())return;
      setComparison({ request:{id:requestId,jobId:selectedAdminJobId,type:resubmitType,reasons:["手ブレで文字が読めません"],note:"",status:"submitted"}, source:selectedSourceFile ?? submissionTimeline[0]?.files[0] ?? null, replacements:[{ id:"demo_new", submissionId:"demo_new_submission", originalName:"new.jpg", driveName:"7.12 ベイシア成田 Aさん (2).jpg", contentType:"image/jpeg", sequence:2, purpose:"replacement", status:"completed", previewUrl:demoPreview("再送画像（鮮明）","#e8f5ee"), completedAt:new Date().toISOString(), replacesFileId:"demo_source" }] });
      return;
    }
    if (!functions||!user) return;
      const response=await httpsCallable(functions,"getResubmissionComparison")({requestId});
      if(!isCurrent())return;
      const data=response.data as ResubmissionComparison;
      if(data?.request?.id!==requestId||!Array.isArray(data.request.reasons)||!Array.isArray(data.replacements))throw new Error("比較対象が一致しません。");
      setComparison(data);
    }catch{if(isCurrent())setMessage("比較画像を取得できませんでした。再度開いてください。");}
  }

  function closeComparison(){comparisonVersionRef.current++;comparisonRequestRef.current=null;setComparison(null);}

  function toggleReason(reason: string) {
    setResubmitReasons((current) => current.includes(reason)
      ? current.filter((value) => value !== reason)
      : [...current, reason]);
  }

  async function createResubmission() {
    if(resubmissionNeedsReviewRef.current){setMessage("依頼一覧を再読込して結果を確認してください。");return;}
    if(resubmissionPendingRef.current)return;
    if(mailSubmissionHeld(jobs.find(job=>job.id===selectedAdminJobId))){setMessage("受信内容・勤務条件を確認中です。確認後に再提出を依頼してください。");return;}
    if(!timelineReady||timelinePendingRef.current){setMessage("提出履歴を確認してから依頼してください。");return;}
    if(!selectedAdminJobId||!resubmitReasons.length){setMessage("再提出理由を1つ以上選んでください。");return;}
    if(selectedSourceFile&&!submissionTimeline.some(group=>group.files.some(file=>file.id===selectedSourceFile.id&&file.submissionId===selectedSourceFile.submissionId&&file.status==="completed"))){setMessage("処理完了した画像を選び直してください。");return;}
    if(firebaseConfigured&&(!functions||!auth?.currentUser))return;
    const activeUser=auth?.currentUser,key=timelineKey;
    const isCurrent=()=>timelineKeyRef.current===key&&(!firebaseConfigured||auth?.currentUser===activeUser);
    resubmissionPendingRef.current=true;setResubmissionBusy(true);
    let accepted=false;
    try{
      if(!firebaseConfigured){
        setResubmissions(current=>[{id:crypto.randomUUID(),jobId:selectedAdminJobId,staffId:"s1",type:resubmitType,reasons:resubmitReasons,note:resubmitNote,status:"open",sourceSubmissionId:selectedSourceFile?.submissionId,sourceFileId:selectedSourceFile?.id},...current]);
        setMessage("デモ：再提出依頼を送りました。");return;
      }
      await httpsCallable(functions!,"createResubmissionRequest")({jobId:selectedAdminJobId,...(jobs.find(job=>job.id===selectedAdminJobId)?.mailIntake?{expectedRevision:jobs.find(job=>job.id===selectedAdminJobId)?.revision}:{}),type:resubmitType,reasons:resubmitReasons,note:resubmitNote,...(selectedSourceFile?{sourceSubmissionId:selectedSourceFile.submissionId,sourceFileId:selectedSourceFile.id}:{})});
      accepted=true;
      if(!isCurrent())return;
      setMessage("再提出依頼を送りました。");
      await loadResubmissions(isCurrent);
    }catch{
      if(isCurrent()){resubmissionNeedsReviewRef.current=true;setResubmissionNeedsReview(true);}
      if(isCurrent())setMessage(accepted?"依頼は受付済みですが一覧を更新できませんでした。再送せず依頼一覧を再読込してください。":"依頼の結果を確認できませんでした。再送する前に依頼一覧を再読込して確認してください。");
    }finally{resubmissionPendingRef.current=false;setResubmissionBusy(false);}
  }
  async function refreshResubmissionList(){
    if(resubmissionPendingRef.current)return;
    const activeUser=auth?.currentUser;
    const isCurrent=()=>auth?.currentUser===activeUser;
    try{if(await loadResubmissions(isCurrent)&&isCurrent()){resubmissionNeedsReviewRef.current=false;setResubmissionNeedsReview(false);}}catch{if(isCurrent())setMessage("依頼一覧を取得できませんでした。もう一度お試しください。");}
  }

  async function loadResubmissions(guard?:AuthRunGuard) {
    if(!firebaseConfigured||!functions||!auth?.currentUser||!canApplyAuthResult(guard))return;
    const user=auth.currentUser,version=++resubmissionListVersionRef.current;
    const isCurrent=()=>auth?.currentUser===user&&version===resubmissionListVersionRef.current&&canApplyAuthResult(guard);
    try {
      const response=await httpsCallable(functions,"getAdminResubmissionRequests")({});
      if(!isCurrent())return;
      const requests=(response.data as {requests?:ResubmissionRequest[]}).requests;
      if(!Array.isArray(requests))throw new Error("依頼一覧を取得できませんでした。");
      setResubmissions(requests);return true;
    }catch(error){if(isCurrent())throw error;}
  }

  async function completeResubmission(requestId:string) {
    await runAdminOperation("resubmission:"+requestId,"completeResubmissionRequest",{requestId},"再提出の確認を完了しました。","resubmission");
  }

  async function loadSheetIssues(guard?:AuthRunGuard, propagateError=false, manualCursor?:string) {
    const version=++issuesVersionRef.current,user=auth?.currentUser;
    const isCurrent=()=>version===issuesVersionRef.current&&auth?.currentUser===user&&canApplyAuthResult(guard);
    if (!firebaseConfigured) {
      const {getDemoSheetIssues}=await import("./AdminSheetIssuePanel");
      if(isCurrent()){setSheetIssues(getDemoSheetIssues());setManualIssuesNextCursor(null);}
      return;
    }
    if (!functions) return;
    if(!guard)setIssuesBusy(true);
    try {
      const callable = httpsCallable(functions, "getSheetWriteIssues");
      const response = await callable({ limit:100,...(manualCursor?{manualCursor}:{}) });
      if(!isCurrent())return;
      const result=response.data as {issues?:SheetWriteIssue[];manualNextCursor?:string|null};
      if(!Array.isArray(result.issues)||result.manualNextCursor!=null&&(!/^[A-Za-z0-9_-]{1,200}$/.test(result.manualNextCursor)||result.manualNextCursor===manualCursor))throw Error("手入力案件の続きの位置を確認できません。再読込してください。");
      setSheetIssues(current=>manualCursor?[...new Map([...current,...result.issues!].map(issue=>[issue.operation+":"+issue.id,issue])).values()]:result.issues!);
      setManualIssuesNextCursor(result.manualNextCursor??null);
    } catch (error) {
      if(!isCurrent())return;
      if(propagateError)throw error;
      setMessage(error instanceof Error?error.message:String(error));
    } finally {
      if(isCurrent())setIssuesBusy(false);
    }
  }

  async function retrySheetIssue(issue:SheetWriteIssue) {
    if (issue.operation==="case_list.manual"||issue.operation==="case_list.assign"||!issue.canRetry||issue.writeVerificationRequired) {setMessage("原本と依頼の確認が必要です。再試行できません。");return;}
    await runSheetIssueAction(issue,"retrySheetWriteIssue","管理画面から手動再試行");
  }

  async function acknowledgeSheetIssue(issue:SheetWriteIssue) {
    if(issue.operation==="case_list.manual"){setMessage("手入力案件は条件と日給を確認し、ネームアップ後に個別に選択してください。");return;}
    if(issue.operation==="case_list.assign"&&(issue.canReconcile===false||issue.errorType==="external_transfer_selection_required"||issue.errorType==="external_transfer_selected"&&issue.canReconcile!==true)){setMessage("保護受付または照合の準備が完了していません。同じ依頼番号のまま保留しています。");return;}
    if(issue.operation==="case_list.assign"||issue.sourceCancellation===true&&issue.canReconcile===true) {
      await runAdminOperation("issue:"+issue.id,"acknowledgeSheetWriteIssue",{queueId:issue.id,action:"reconcile-case-list"},data=>{
        const status=(data as {status?:string})?.status;
        if(status==="EXTERNAL_READBACK_VERIFIED")return "同じ案件IDでネームアップと月別反映の保存結果を照合しました。";
        if(status==="EXTERNAL_ALREADY_ACCEPTED")return "同じ依頼の照合済み受付記録を確認しました。今回、原本の再読取は行っていません。";
        if(status==="SOURCE_CANCELLATION_READBACK_VERIFIED")return "案件リストの氏名消去と取消状態を照合し、取消の反映を確認しました。募集は停止したままです。";
        if(status==="MONTHLY_READBACK_VERIFIED"||status==="NO_OP_ALREADY_ACCEPTED")return "保存済みの原本を照合し、応募の反映を確認しました。";
        if(status==="OWNER_RESUME_REQUIRED")return "案件リストの担当者反映まで確認できました。月別への保存は未完了のため保留しています。";
        if(status==="OWNER_TRANSFER_SELECTION_REQUIRED")return "ネームアップ後の移行選択待ちです。担当名だけでシフト表には移行しません。";
        return "保存結果を確定できませんでした。現在のデータを保持して保留しています。";
      },false);
      return;
    }
    if(issue.sourceCancellation===true){setMessage("取消の反映は確認メモで完了にできません。依頼の状態を確認してください。");return;}
    const note=window.prompt("確認メモ", "");
    if(note!==null)await runSheetIssueAction(issue,"acknowledgeSheetWriteIssue",note);
  }

  async function runSheetIssueAction(issue:SheetWriteIssue,action:string,note:string) {
    await runAdminOperation("issue:"+issue.id,action,{queueId:issue.id,note},action==="retrySheetWriteIssue"?"再試行を受け付けました。":"確認メモを記録しました。",false);
  }

  async function selectMonthlyTransfer(issue:SheetWriteIssue,manualConfirmation?:ManualSourceTransferConfirmation) {
    if(issue.operation==="case_list.manual"){
      if(!readyManualSourceTransferIssue(issue)||!validManualSourceTransferConfirmation(manualConfirmation)){setMessage("手入力案件の条件・日給・担当者を確認してください。照合できるまで保留します。");return;}
      const label=issue.job?[issue.job.workDate,issue.job.clientName,issue.job.storeName,issue.job.assignedStaffName].filter(Boolean).join(" "):"案件 "+issue.jobId;
      if(!window.confirm(label+"\n日給 "+manualConfirmation.payOffer.dailyWageJPY+"円・交通費／通信費全額支給\n\nクライアントへのネームアップは済みましたか？\n表示したこの1件を移行対象に選択して、シフト表への移行を指示します。"))return;
      await runAdminOperation("issue:"+issue.id,"acknowledgeSheetWriteIssue",{action:"select-case-list-manual-monthly",jobId:issue.jobId,observationHash:issue.manualObservationHash,expectedJobRevision:issue.manualExpectedJobRevision,expectedSourceRevision:issue.manualExpectedSourceRevision,clientNameUpConfirmed:true,manualConfirmation},"選択した手入力案件の移行指示を受け付けました。月別への転記・照合が終わるまで確認待ちです。",false);
      return;
    }
    if(!issue.manualTransferPending||!issue.canSelectMonthlyTransfer||!/^([a-f0-9]{64})$/.test(issue.manualTransferReviewKey??""))return;
    const label=issue.job?[issue.job.workDate,issue.job.clientName,issue.job.storeName,issue.job.assignedStaffName].filter(Boolean).join(" "):"案件 "+issue.jobId;
    if(!window.confirm(label+"\n\nクライアントへのネームアップは済みましたか？\n表示したこの1件を移行対象に選択して、シフト表への移行を指示します。"))return;
    await runAdminOperation("issue:"+issue.id,"acknowledgeSheetWriteIssue",{queueId:issue.id,action:"select-case-list-monthly",reviewKey:issue.manualTransferReviewKey,clientNameUpConfirmed:true},"選択した案件の移行指示を受け付けました。完了は案件一覧の反映状態で確認してください。",false);
  }

  async function confirmJobApplication(job:Job) {
    if(job.applicationAdminConfirmed||job.status!=="assigned"||job.cancelled||job.sourceMissing||job.assignmentUnresolved||job.mailIntakeReviewRequired||(Boolean(job.mailIntake)&&job.pendingSourceWrite)||!job.assignedStaffId)return;
    await runAdminOperation("job:"+job.id,"confirmApplication",{jobId:job.id,expectedRevision:job.revision??0},"管理者確認済みです。原本照合は状態欄に表示します。",true);
  }

  async function runAdminOperation(key:string,action:string,payload:Record<string,unknown>,success:string|((data:unknown)=>string),application:boolean|"resubmission"|"netprint"|"cancellation"|"devices") {
    const user=auth?.currentUser,epoch=operationEpochRef.current;
    if(operationLocksRef.current.has(key)||firebaseConfigured&&(!functions||!user||!adminSessionReady))return;
    const token=Symbol(key),isCurrent=()=>auth?.currentUser===user&&operationEpochRef.current===epoch;
    operationLocksRef.current.set(key,token);setOperationKeys([...operationLocksRef.current.keys()]);
    let accepted=false;
    try {
      const response=firebaseConfigured?await httpsCallable(functions!,action)(payload):null;
      if(!isCurrent())return;
      if(!firebaseConfigured&&!application){
        const {applyDemoSheetIssue}=await import("./AdminSheetIssuePanel");
        if(!isCurrent())return;setSheetIssues(applyDemoSheetIssue(action,payload));
      }
      accepted=true;setMessage((firebaseConfigured?"":"デモ：")+(typeof success==="function"?success(response?.data):success)+(application==="netprint"&&firebaseConfigured?`変更${(response?.data as {changedCount?:number})?.changedCount??0}件`:""));
      if(application==="resubmission"){
        if(comparisonRequestRef.current===payload.requestId){comparisonVersionRef.current++;comparisonRequestRef.current=null;}
        setComparison(current=>current?.request.id===payload.requestId?null:current);
        if(firebaseConfigured)await loadResubmissions(isCurrent);
        else setResubmissions(current=>current.map(item=>item.id===payload.requestId?{...item,status:"completed"}:item));
      }
      else if(application==="devices"){
        const profile=staffDeviceProfileRef.current;
        if(profile&&profile.id===payload.staffId){if(firebaseConfigured)await openStaffDevices(profile,true);else setStaffDevices(current=>current.map(device=>({...device,active:false})));}
      }
      else if(firebaseConfigured&&application==="cancellation")await Promise.all([loadJobs(isCurrent),loadDashboard(undefined,isCurrent,true)]);
      else if(firebaseConfigured&&["reconcile-case-list","select-case-list-monthly","select-case-list-manual-monthly"].includes(String(payload.action)))await Promise.all([loadJobs(isCurrent),loadSheetIssues(isCurrent,true)]);
      else if(firebaseConfigured){if(application)await loadJobs(isCurrent);else await loadSheetIssues(isCurrent,true);}
      else if(application==="netprint")setJobs(current=>current.map(job=>job.id===payload.jobId?{...job,netPrint:{items:(payload.numbers as string[]).filter(Boolean).map((number,index)=>({id:`demo_np_${index}`,number,printed:false}))}}:job));
      else if(application)setJobs(current=>current.map(job=>job.id===payload.jobId?{...job,applicationAdminConfirmed:true}:job));
    } catch(error) {
      if(isCurrent())setMessage(accepted?"受付済みです。一覧を再読込してください。":(error instanceof Error?error.message:String(error))+" 再読込して状態を確認してください。");
    } finally {
      if(operationLocksRef.current.get(key)===token){operationLocksRef.current.delete(key);if(isCurrent())setOperationKeys([...operationLocksRef.current.keys()]);}
    }
  }

  async function loadExpenseReview(jobId:string,focusPanel=false) {
    const previous=expenseReadyRef.current;
    if(previous?.snapshot&&previous.user===(auth?.currentUser??null)&&previous.snapshot!==JSON.stringify([expenseValues,expenseNote])&&!window.confirm("未保存の経費入力があります。破棄して読み込みますか？"))return;
    openWorkspace("submissions","expenses");
    if(focusPanel)setExpenseFocusRequest(value=>value+1);
    const version=++expenseVersionRef.current;
    const user=auth?.currentUser??null;
    const isCurrent=()=>expenseVersionRef.current===version&&(auth?.currentUser??null)===user;
    expenseReadyRef.current=null;expenseLoadRef.current=null;
    setExpenseReady(false);setExpenseValues(blankExpense);setExpenseNote("");setExpenseStatus("未読込");
    setExpenseJobId(jobId);
    if (!jobId) {setExpenseBusy(expenseWriteRef.current!==null);return;}
    if (firebaseConfigured&&(!functions||!user||!adminSessionReady)) {setExpenseBusy(expenseWriteRef.current!==null);return;}
    setMessage("");
    expenseLoadRef.current=version;setExpenseBusy(true);setExpenseStatus("読込中");
    try {
      let values:Record<string,unknown>={};let note="";let status="デモ読込済み";let reviewVersion:string|undefined;let holdReason:string|undefined;let completionHoldReason:string|undefined;
      if (!firebaseConfigured) {
        const job=jobs.find(item=>item.id===jobId);
        if (!job) throw new Error("案件が見つかりません。");
        values=job.expenses??{};
      } else {
        const response=await httpsCallable(functions!,"getExpenseReview")({jobId});
        if (!isCurrent()) return;
        const data=response.data as {job?:{id?:string;receivedMail?:boolean};writeBlockedReason?:string|null;draftAllowedWhileHeld?:boolean;reviewVersion?:string;currentValues?:Record<string,number|null>;draft?:{values?:Record<string,number|null>;note?:string;status?:string}|null};
        if (data.job?.id!==jobId) throw new Error("経費の読込対象が一致しません。再読込してください。");
        if(data.reviewVersion!==undefined&&(typeof data.reviewVersion!=="string"||!/^[a-f0-9]{64}$/.test(data.reviewVersion)))throw new Error("経費確認の版を取得できません。再読込してください。");
        if(data.draft!=null&&(typeof data.draft!=="object"||Array.isArray(data.draft)))throw new Error("経費の下書き形式が不正です。再読込してください。");
        if(data.writeBlockedReason!=null&&(typeof data.writeBlockedReason!=="string"||!data.writeBlockedReason.trim()))throw new Error("経費の確認待ち状態を取得できません。再読込してください。");
        if(data.job?.receivedMail===true&&!data.reviewVersion)throw new Error("受信案件の経費確認版を取得できません。再読込してください。");
        holdReason=data.writeBlockedReason??undefined;
        reviewVersion=data.reviewVersion;
        if(data.draftAllowedWhileHeld===true&&holdReason&&reviewVersion){
          completionHoldReason=holdReason;
          holdReason=undefined;
        }
        values=data.draft?.values??data.currentValues??{};note=data.draft?.note??"";status=data.draft?.status??"未処理";
      }
      if (!isCurrent()) return;
      if(typeof note!=="string"||typeof status!=="string"||typeof values!=="object"||values===null||Array.isArray(values)||Object.keys(blankExpense).some(key=>values[key]!=null&&(typeof values[key]!=="number"||!Number.isFinite(values[key]))))throw new Error("経費の読込内容が不正です。再読込してください。");
      const nextValues={transportation:String(values.transportation??""),purchase8:String(values.purchase8??""),purchase10:String(values.purchase10??""),netPrintCost:String(values.netPrintCost??""),postageCost:String(values.postageCost??"")};
      setExpenseValues(nextValues);
      setExpenseNote(note);setExpenseStatus(status);
      expenseReadyRef.current={jobId,user,reviewVersion,snapshot:JSON.stringify([nextValues,note]),completionHoldReason,...(holdReason?{blocked:true,holdReason}:{})};setExpenseReady(!holdReason);
    } catch(error) {
      if(isCurrent()){setExpenseStatus("読込できませんでした");setMessage(error instanceof Error?error.message:String(error));}
    } finally {
      if(expenseLoadRef.current===version){expenseLoadRef.current=null;setExpenseBusy(expenseWriteRef.current!==null);}
    }
  }

  async function lookupExpenseOperation(jobId:string,operationId?:string) {
    const user=auth?.currentUser;
    const epoch=adminAuthEpochRef.current;
    if (!functions||!user||!adminSessionReady||!adminAuthorizationReadyRef.current||jobId!==expenseJobId)
      throw new Error("管理者のログインを確認してください。");
    const response=await httpsCallable(functions,"getExpenseReview")({
      jobId,mode:"confirmation-status",...(operationId?{operationId}:{}),
    });
    if (auth?.currentUser!==user||adminAuthEpochRef.current!==epoch||!adminAuthorizationReadyRef.current)
      throw new Error("ログイン状態が変わりました。");
    return parseExpenseOperation(response.data,jobId,operationId);
  }

  async function saveExpenseDraft() { await runExpenseWrite(false); }
  async function completeExpense() { await runExpenseWrite(true); }

  async function runExpenseWrite(complete:boolean) {
    const user=auth?.currentUser??null;
    if(!expenseJobId||expenseReadyRef.current?.blocked||(complete&&expenseReadyRef.current?.completionHoldReason)||expenseWriteRef.current!==null||expenseLoadRef.current!==null||
      expenseReadyRef.current?.jobId!==expenseJobId||expenseReadyRef.current.user!==user||
      (firebaseConfigured&&(!functions||!user||!adminSessionReady)))return;
    const holdReason=expenseReadinessMessage(jobs.find(job=>job.id===expenseJobId));
    if(holdReason){if(expenseReadyRef.current){expenseReadyRef.current.blocked=true;expenseReadyRef.current.holdReason=holdReason;}setExpenseReady(false);setMessage(holdReason);return;}
    if(complete&&!window.confirm("スプシの現在値と一致する場合だけ、経費を書込キューへ送ります。続けますか？"))return;
    const version=expenseVersionRef.current,token=Symbol("expense-write");
    const isCurrent=()=>version===expenseVersionRef.current&&(auth?.currentUser??null)===user;
    const reviewVersion=expenseReadyRef.current.reviewVersion;
    const payload={...(reviewVersion?{expectedVersion:reviewVersion}:{}),jobId:expenseJobId,values:{...expenseValues},note:expenseNote,...(complete?{confirmExistingValues:false}:{})};
    expenseWriteRef.current=token;setExpenseBusy(true);
    try {
      if(firebaseConfigured)await httpsCallable(functions!,complete?"completeExpenseReview":"saveExpenseReviewDraft")(payload);
      if(!isCurrent())return;
      if(expenseReadyRef.current)expenseReadyRef.current.snapshot=JSON.stringify([payload.values,payload.note]);
      setExpenseStatus(complete?"書込待ち":"一時保存");
      setMessage((firebaseConfigured?"":"デモ：")+(complete?"経費を書込キューへ送りました。":"経費を一時保存しました。"));
      if(!complete&&reviewVersion){expenseReadyRef.current=null;setExpenseReady(false);setMessage("経費を一時保存しました。続けて編集する場合は再読込してください。");}
      if(complete){
        expenseReadyRef.current=null;setExpenseReady(false);
        if(firebaseConfigured){try{await loadSheetIssues(isCurrent,true);}catch{if(isCurrent())setMessage("経費は受付済みです。書込状況の更新に失敗しました。再送せず、再読込して確認してください。");}}
      }
    } catch(error) {
      if(isCurrent()){
        if(expenseReadyRef.current)expenseReadyRef.current.blocked=true;setExpenseReady(false);setExpenseStatus("結果を再確認してください");
        setMessage("経費操作の結果を確認できません。再送する前に再読込して確認してください。 "+(error instanceof Error?error.message:String(error)));
      }
    } finally {
      if(expenseWriteRef.current===token){expenseWriteRef.current=null;setExpenseBusy(expenseLoadRef.current!==null);}
    }
  }

  async function openJobSheet(job:Job) {
    if (!firebaseConfigured) {
      setMessage(`デモ：${job.storeName}のスプシ該当行を開きます。`);
      return;
    }
    if (!functions) return;
    try {
      const response=await httpsCallable(functions,"getJobSheetLink")({jobId:job.id});
      const url=String((response.data as {url?:string}).url ?? "");
      if (url) window.open(url,"_blank","noopener,noreferrer");
    } catch(error) {
      setMessage(error instanceof Error?error.message:String(error));
    }
  }

  async function loadDashboard(month = dashboardMonthRef.current,guard?:AuthRunGuard,propagateError=false) {
    if(!canApplyAuthResult(guard)||month!==dashboardMonthRef.current||(firebaseConfigured&&(!functions||!auth?.currentUser)))return;
    const version=++dashboardVersionRef.current,user=auth?.currentUser,epoch=operationEpochRef.current;
    const isCurrent=()=>version===dashboardVersionRef.current&&month===dashboardMonthRef.current&&auth?.currentUser===user&&epoch===operationEpochRef.current&&canApplyAuthResult(guard);
    setDashboard(null);setDashboardBusy(true);setDashboardError("");
    try {
      const {readDashboard}=await import("./dashboard-data");
      if(!isCurrent())return;
      const result=await readDashboard(month,()=>httpsCallable(functions!,"getOperationsDashboard")({month}),firebaseConfigured?undefined:jobs);
      if(isCurrent())setDashboard(result);
    } catch (error) {
      if(!isCurrent())return;
      setDashboardError(error instanceof Error?error.message:String(error));
      if(propagateError)throw error;
    } finally {
      if(isCurrent())setDashboardBusy(false);
    }
  }

  function prepareCancellation(job: Job) {
    openWorkspace("jobs","cancel");
    setCancellationJobId(job.id);
    setCancellationReasonCategory(job.cancellationReasonCategory || "maker");
    setCancellationTreatment(job.cancellationFinancialTreatment || "invoice_and_pay");
    setCancellationNote("");
    document.getElementById("cancellation-management")?.scrollIntoView({ behavior:"smooth", block:"center" });
  }

  function cancellationLocked(){return operationLocksRef.current.has("cancellation")||firebaseConfigured&&(!functions||!auth?.currentUser||!adminSessionReady);}

  async function submitCancellation() {
    if (!cancellationJobId||cancellationLocked()) return;
    const job = jobs.find((item) => item.id === cancellationJobId);
    if (!job) return;
    if (!window.confirm(`${job.workDate} ${job.storeName} ${job.assignedStaffName||"担当未設定"}をキャンセルとして記録しますか？`)) return;
    if (!firebaseConfigured) {
      setJobs((current) => current.map((item) => item.id === cancellationJobId ? {
        ...item,
        status:"cancelled",
        cancelled:true,
        cancellationReasonCategory,
        cancellationFinancialTreatment:cancellationTreatment,
        cancellationReason:cancellationNote || cancellationReasonCategory,
      } : item));
      setMessage("デモ：キャンセルを記録しました。");

      return;
    }
    await runAdminOperation("cancellation","adminSetJobCancellation",{jobId:cancellationJobId,...(job.mailIntake||job.caseListSource?{expectedRevision:job.revision}:{}),reasonCategory:cancellationReasonCategory,reasonNote:cancellationNote,financialTreatment:cancellationTreatment},"キャンセルを記録しました。募集・事前連絡・提出タスクを停止します。","cancellation");
  }

  async function restoreCancellation(job: Job) {
    if(cancellationLocked())return;
    if (!window.confirm(`${job.workDate} ${job.storeName}のキャンセルを解除しますか？`)) return;
    const note = window.prompt("復帰メモ（任意）", "");
    if(note===null)return;
    if (!firebaseConfigured) {
      setJobs((current) => current.map((item) => item.id === job.id ? {
        ...item,
        status:item.assignedStaffId ? "assigned" : "open",
        cancelled:false,
        cancellationReason:undefined,
        cancellationReasonCategory:undefined,
        cancellationFinancialTreatment:undefined,
      } : item));
      setMessage("デモ：キャンセルを解除しました。");
      return;
    }
    await runAdminOperation("cancellation","adminRestoreCancelledJob",{jobId:job.id,note,...(job.mailIntake?{expectedRevision:job.revision}:{})},"キャンセルを解除しました。","cancellation");
  }

  async function loadStaffPerformance(profile: StaffProfile,range=currentStaffPerformanceYearRange()) {
    if(!validStaffPerformanceRange(range)){setMessage("集計期間の開始日・終了日を確認してください。");return;}
    if(firebaseConfigured&&(!functions||!auth?.currentUser||!adminSessionReady))return;
    openWorkspace("staff","performance");
    const version=++performanceVersionRef.current,user=auth?.currentUser;
    const isCurrent=()=>version===performanceVersionRef.current&&auth?.currentUser===user;
    setPerformance(null);
    if (!firebaseConfigured) {
      setPerformanceBusy(true);
      try {
        const {buildStaffPerformance}=await import("../../../functions/src/analytics-core");
        if(!isCurrent())return;
        setPerformance({profile:{id:profile.id,displayName:profile.displayName,rank:profile.rank||"A",areaLabels:profile.areaLabels||[],nearestStation:profile.nearestStation||""},performance:buildStaffPerformance(demoJobs,profile.id,range.from,range.through,"2026-07-13")});
      }catch(error){if(isCurrent())setMessage(error instanceof Error?error.message:String(error));}
      finally{if(isCurrent())setPerformanceBusy(false);}
      return;
    }
    if (!functions) return;
    setPerformanceBusy(true);
    try {
      const callable = httpsCallable(functions, "getStaffPerformance");
      const response = await callable({
        staffId:profile.id,
        ...range,
      });
      if(!isCurrent())return;
      const data=response.data as StaffPerformanceData;
      if(data?.profile?.id!==profile.id||!Array.isArray(data.profile.areaLabels)||!data.performance?.totals||![data.performance.clients,data.performance.makers,data.performance.stores,data.performance.recentJobs].every(Array.isArray))throw Error("実績の応答を確認できません。もう一度実績を開いてください。");
      if(data.performance.from!==range.from||data.performance.through!==range.through)throw Error("実績の集計期間を確認できません。期間を確認し、もう一度実績を開いてください。");
      setPerformance(data);
    } catch (error) {
      if(isCurrent())setMessage(error instanceof Error?error.message:String(error));
    } finally {
      if(isCurrent())setPerformanceBusy(false);
    }
  }


  function closeStaffPerformance(){openWorkspace("staff");resetStaffPerformance();}
  function resetStaffPerformance(){performanceVersionRef.current++;setPerformance(null);setPerformanceBusy(false);}

function updateJobForm<K extends keyof JobForm>(key:K,value:JobForm[K]) {
  setJobForm((current)=>({...current,[key]:value}));
}

async function runAdminJobAction(action:(isCurrent:()=>boolean)=>Promise<void>) {
  if(adminJobActionRef.current || (firebaseConfigured&&!auth?.currentUser))return;
  const token={};
  const activeUser=auth?.currentUser;
  adminJobActionRef.current=token;
  const isCurrent=()=>adminJobActionRef.current===token&&auth?.currentUser===activeUser;
  try { await action(isCurrent); }
  finally { if(adminJobActionRef.current===token)adminJobActionRef.current=null; }
}
function createJobGroup(){return runAdminJobAction(isCurrent=>createJobGroupAction(isCurrent));}
function duplicateJob(job:Job){return runAdminJobAction(isCurrent=>duplicateJobAction(job,isCurrent));}
function changePublication(job:Job,action:"publish"|"stop"|"draft"|"schedule"){return runAdminJobAction(isCurrent=>changePublicationAction(job,action,isCurrent));}
function saveJobEdit(){return runAdminJobAction(isCurrent=>saveJobEditAction(isCurrent));}

async function refreshJobsAfterAction(resultMessage:string,isCurrent:()=>boolean) {
  if(!isCurrent())return;
  setMessage(resultMessage);
  try {
    await loadJobs(isCurrent);
  } catch {
    if(isCurrent())setMessage(`${resultMessage} 一覧の更新だけができませんでした。同じ操作を繰り返さず「一覧を再読込」で表示を更新してください。`);
  }
}

function parsePublicationDateInput(raw:string):string|null {
  const value=raw.trim(),match=/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(value);
  if(!match)return null;
  const date=new Date(value),parts=match.slice(1).map(part=>Number(part??0));
  if(!Number.isFinite(date.getTime())||date.getFullYear()!==parts[0]||date.getMonth()+1!==parts[1]||date.getDate()!==parts[2]||date.getHours()!==parts[3]||date.getMinutes()!==parts[4]||date.getSeconds()!==parts[5])return null;
  return date.toISOString();
}

function nativeJobInputError(workDate:string,slots:number):string|null {
  const match=/^(\d{4})-(\d{2})-(\d{2})$/.exec(workDate);
  if(!match)return "実施日を正しい日付（YYYY-MM-DD）で入力してください。";
  const year=Number(match[1]),month=Number(match[2]),day=Number(match[3]);
  const leap=year%4===0&&(year%100!==0||year%400===0);
  const lastDay=[31,leap?29:28,31,30,31,30,31,31,30,31,30,31][month-1]??0;
  if(year<1||month<1||month>12||day<1||day>lastDay)return "実施日を正しい日付（YYYY-MM-DD）で入力してください。";
  if(!Number.isInteger(slots)||slots<1||slots>20)return "募集人数は1～20名の整数で入力してください。";
  return null;
}

async function createJobGroupAction(isCurrent:()=>boolean) {
  const workDate=jobForm.workDate.normalize("NFKC").trim(),slots=Number(jobForm.slots);
  const inputError=nativeJobInputError(workDate,slots);
  if(inputError){setMessage(inputError);return;}
  const publishAt=jobForm.publicationMode==="scheduled"?parsePublicationDateInput(jobForm.publishAt):null;
  if(jobForm.publicationMode==="scheduled"&&!publishAt){setMessage("公開日時を正しい日付と時刻（YYYY-MM-DDTHH:mm）で入力してください。");return;}
  if (!window.confirm(`${jobForm.slots}名分の案件を下書き作成しますか？`)) return;
  setJobCreateBusy(true);
  try {
    if (!firebaseConfigured) {
      const groupId=`demo_group_${Date.now()}`;
      const created=Array.from({length:slots},(_,index)=>({
        id:`demo_new_${Date.now()}_${index}`,workDate,
        clientName:jobForm.clientName,storeName:jobForm.storeName,makerName:jobForm.makerName,
        storeAddress:jobForm.storeAddress,storeNearestStation:jobForm.storeNearestStation,
        menuName:jobForm.menuName,entryTime:jobForm.entryTime,workTime:jobForm.workTime,
        subcontractorName:jobForm.subcontractorName,basePay:Number(jobForm.basePay)||null,
        groupId,slotNumber:index+1,slotCount:slots,
        status:jobForm.publicationMode==="draft"?"draft":"open",
        publishable:jobForm.publicationMode!=="draft",recruitmentStopped:jobForm.publicationMode==="draft",
        revision:0,
      } as Job));
      setJobs((current)=>[...created,...current]);
      setMessage(`デモ：${created.length}名分を作成しました。`);
      return;
    }
    if (!functions) return;
    const response=await submitNativeCreation({kind:"create",input:{
      ...jobForm,
      workDate,slots,
      basePay:jobForm.basePay===""?null:Number(jobForm.basePay),
      publishAt,
    }},isCurrent);
    if(!response||!isCurrent())return;
    if(response.nativeCreationReceipt.status==="cancelled"){setMessage("未完了の作成依頼は取り消されています。");return;}
    const data=response as {jobIds?:string[];warning?:string|null};
    const resultMessage=data.warning || `${data.jobIds?.length ?? 0}名分の案件を作成しました。`;
    setJobForm((current)=>({...blankJobForm,workDate:current.workDate}));
    await refreshJobsAfterAction(resultMessage,isCurrent);
  } catch(error) {
    if(isCurrent())setMessage(error instanceof Error?error.message:String(error));
  } finally {
    if(isCurrent())setJobCreateBusy(false);
  }
}

async function duplicateJobAction(job:Job,isCurrent:()=>boolean) {
  const enteredDate=window.prompt("複製後の実施日",job.workDate);
  if(enteredDate===null)return;
  const date=(enteredDate || job.workDate).normalize("NFKC").trim();
  const enteredSlots=window.prompt("募集人数","1");
  if(enteredSlots===null)return;
  const slots=Number(enteredSlots || "1");
  const inputError=nativeJobInputError(date,slots);
  if(inputError){setMessage(inputError);return;}
  if (!firebaseConfigured) {
    const copies=Array.from({length:Math.max(1,Math.min(20,slots))},(_,index)=>({
      ...job,id:`demo_copy_${Date.now()}_${index}`,workDate:date,dateKey:date,
      assignedStaffId:undefined,assignedStaffName:undefined,status:"draft",
      publishable:false,recruitmentStopped:true,revision:0,
    }));
    setJobs((current)=>[...copies,...current]);
    setMessage(`デモ：${copies.length}件を下書き複製しました。`);
    return;
  }
  if (!functions) return;
  try {
    const response=await submitNativeCreation({kind:"duplicate",input:{
      sourceJobId:job.id,workDate:date,slots,publicationMode:"draft",publishAt:null,
    }},isCurrent);
    if(!response||!isCurrent())return;
    if(response.nativeCreationReceipt.status==="cancelled"){setMessage("未完了の複製依頼は取り消されています。");return;}
    await refreshJobsAfterAction(`${response.jobIds?.length ?? 0}件を複製しました。`,isCurrent);
  } catch(error) {
    if(isCurrent())setMessage(error instanceof Error?error.message:String(error));
  }
}

async function changePublicationAction(job:Job,action:"publish"|"stop"|"draft"|"schedule",isCurrent:()=>boolean) {
  const confirmedRevision=job.revision;
  const confirmedSourceRevision=job.caseListSource?.sourceRevision;
  if(action==="stop"&&job.caseListPublicationWrite&&ownerPublicationPending(job)){
    if(!functions||!firebaseConfigured){setMessage("デモでは原本反映依頼を取り下げません。");return;}
    let generation:ReturnType<typeof ownerPublicationGeneration>;
    try{generation=ownerPublicationGeneration(job);}
    catch(error){if(isCurrent())await refreshJobsAfterAction(error instanceof Error?error.message:String(error),isCurrent);return;}
    if(!window.confirm("この案件の原本反映依頼を取り下げます。\n\n原本の反映が始まっていない場合だけ依頼を停止します。すでに始まっている場合は保留し、原本を自動で元へ戻す処理は行いません。案件は非公開のまま、取消済みなら取消を維持します。\n\n取り下げますか？"))return;
    if(!isCurrent())return;
    try{
      const response=await httpsCallable(functions,"updateJobPublication")({jobIds:[job.id],action:"stop",expectedRevisions:generation.expectedRevisions,sourceTransition:{phase:"revoke",expectedIntentHash:generation.expectedIntentHash}});
      if(!isCurrent())return;
      await refreshJobsAfterAction(ownerPublicationRevokeMessage(response.data),isCurrent);
    }catch{if(isCurrent())await refreshJobsAfterAction("原本反映依頼の取り下げ結果を確認できません。案件一覧を更新して、依頼の状態を確認してください。",isCurrent);}
    return;
  }
  if(action==="publish"&&(job.caseListSource||job.caseListPublicationWrite)&&(isCancelledJob(job)||job.status==="assigned"||job.assignedStaffId||job.assignedStaffName)){
    setMessage("取消済み・手配済みの案件は募集開始できません。対象案件を確認してください。");return;
  }
  if(action==="publish"&&job.caseListPublicationWrite&&ownerPublicationPending(job)){
    if(!functions||!firebaseConfigured){setMessage("デモでは原本の公開結果を確認しません。");return;}
    let generation:ReturnType<typeof ownerPublicationGeneration>;
    try{generation=ownerPublicationGeneration(job);}
    catch(error){if(isCurrent())await refreshJobsAfterAction(error instanceof Error?error.message:String(error),isCurrent);return;}
    try{
      const response=await httpsCallable(functions,"updateJobPublication")({jobIds:[job.id],action:"publish",expectedRevisions:generation.expectedRevisions,sourceTransition:{phase:"reconcile",expectedIntentHash:generation.expectedIntentHash}});
      if(!isCurrent())return;
      const result=ownerPublicationResultMessage(response.data,job.id);
      await refreshJobsAfterAction(result.message,isCurrent);
    }catch(error){if(isCurrent())await refreshJobsAfterAction(error instanceof Error?error.message:String(error),isCurrent);}
    return;
  }
  if(job.caseListSource&&action==="publish"&&(job.caseListManualPending||job.sourceMissing===true||job.assignmentUnresolved===true||job.applicationUnconfirmed===true||job.pendingSourceWrite===true||job.assignmentSheetWrite?.pending===true||job.cancellationSheetWrite?.sourceAckPending===true||job.adminEditSheetWrite?.pending===true)){
    setMessage("担当・取消・原本の照合が確認待ちです。募集開始を保留しました。");return;
  }
  let caseListConfirmation: { expectedSourceRevision: string; confirmedRegion: string; confirmedFields: { arrival: true; execution: true; headcount: true; dateMode: true; payOffer: true; vacancy: true }; payOffer: { dailyWageJPY: number; travelExpenses: "全額支給"; communicationExpenses: "全額支給" }; sourceReview?: { headcountPerSlot: 1; reviewedIssues: string[]; resolutionNote: string } } | undefined;
  let caseListSourceTransition: {caseId:string}|undefined;
  let sourcePublicationRequested=false;
  if(job.caseListSource && action==="publish") {
    if(!Number.isSafeInteger(confirmedRevision)||typeof confirmedSourceRevision!=="string"||!/^[a-f0-9]{64}$/.test(confirmedSourceRevision)){setMessage("案件リストを取り込み直してください。");return;}
    if(!functions)return;
    type SourceReviewRow = { jobId: string; caseId?: string; sourceRevision: string; sourceState?: string; workDate?: string; storeName?: string; makerName?: string; menuName?: string; entryTime?: string; workTime?: string; region?: string; ownerReviewRequired?: boolean; reviewIssues?: string[] };
    let currentSource: SourceReviewRow | undefined;
    try {
      const response=await httpsCallable(functions,"previewShiftImport")({source:"case-list"});
      if(!isCurrent())return;
      const result=response.data as {rows?:SourceReviewRow[]};
      currentSource=result.rows?.find(row=>row.jobId===job.id);
      if(!currentSource||currentSource.sourceRevision!==confirmedSourceRevision)throw new Error("案件リストが更新されています。下書きを取り込み直してください。");
    } catch(error) { if(isCurrent())setMessage(error instanceof Error?error.message:"案件リストを確認できません。");return; }
    let sourceMode:"source-transition"|"existing-publication";
    try{sourceMode=ownerPublicationSourceMode(currentSource);}
    catch(error){setMessage(error instanceof Error?error.message:String(error));return;}
    if(sourceMode==="source-transition"&&[currentSource.workDate,currentSource.entryTime,currentSource.workTime].some(value=>typeof value!=="string"||!value.trim())){setMessage("実施日・入店時間・勤務時間の確認が必要です。対象案件の原本を確認してください。");return;}
    const wage=window.prompt("この案件の公開日給（円）を確認して入力してください。交通費・通信費は全額支給です。",typeof job.basePay==="number"&&job.basePay>0?String(job.basePay):"");
    if(wage===null||!isCurrent())return;
    if(!/^\d+$/.test(wage)||!Number.isSafeInteger(Number(wage))||Number(wage)<1||Number(wage)>1000000){setMessage("公開日給を正しい金額で入力してください。");return;}
    const sourceRegion=currentSource.region;
    const enteredRegion=window.prompt(sourceMode==="source-transition"?"この案件の募集地域を入力してください。原本の地域は空欄です。入力した地域を、この1件に設定する変更予定を確認します。":"募集する地域を確認して入力してください。案件リストの地域（BE列）："+sourceRegion,sourceMode==="source-transition"?"":sourceRegion);
    if(enteredRegion===null||!isCurrent())return;
    let confirmedRegion:string;
    try{confirmedRegion=ownerPublicationRegion(enteredRegion);}
    catch(error){setMessage(error instanceof Error?error.message:String(error));return;}
    if(sourceMode==="existing-publication"&&confirmedRegion!==sourceRegion){setMessage("募集地域が案件リストと一致しません。対象案件の地域を確認してください。");return;}
    const issues=currentSource.reviewIssues??[];
    let sourceReview: {headcountPerSlot:1;reviewedIssues:string[];resolutionNote:string}|undefined;
    if(sourceMode==="source-transition"||currentSource.ownerReviewRequired||issues.length){
      const note=window.prompt("原本の確認事項：\n"+(issues.length?issues.join("\n"):"人数・募集条件の確認")+"\n\n1名枠として確認した根拠・解消内容を入力してください。確認の記録はこの案件に保存されます。","");
      if(note===null||!isCurrent())return;
      if(note.trim().length<3||note.length>2000){setMessage("確認の根拠・解消内容を3〜2000文字で入力してください。");return;}
      sourceReview={headcountPerSlot:1,reviewedIssues:issues,resolutionNote:note.trim()};
    }
    const details=[["実施日",currentSource.workDate],["地域",confirmedRegion],["店舗",currentSource.storeName],["メーカー",currentSource.makerName],["内容",currentSource.menuName],["入店",currentSource.entryTime],["勤務時間",currentSource.workTime]].map(([label,value])=>label+"："+(value||"未確認")).join("\n");
    if(!window.confirm(details+`\n日給：${Number(wage).toLocaleString()}円＋交通費・通信費全額支給\n\n未手配の単日1名枠で、入店・勤務時間・人数・日程・給与条件を確認しました。`+(sourceMode==="source-transition"?"\n続けて、この1件の原本変更予定を確認します。原本への反映・照合が終わるまで募集は開始しません。":"\nこの内容で募集します。既存シフト・実績台帳との照合が未完了なら開始できません。")))return;
    if(!isCurrent())return;
    caseListConfirmation={expectedSourceRevision:confirmedSourceRevision,confirmedRegion,confirmedFields:{arrival:true,execution:true,headcount:true,dateMode:true,payOffer:true,vacancy:true},payOffer:{dailyWageJPY:Number(wage),travelExpenses:"全額支給",communicationExpenses:"全額支給"},...(sourceReview?{sourceReview}:{})};
    if(sourceMode==="source-transition"){
      if(typeof currentSource.caseId!=="string"||!/^LKCASE_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(currentSource.caseId)){setMessage("対象案件の固定IDを確認できません。原本の変更依頼は停止しました。");return;}
      caseListSourceTransition={caseId:currentSource.caseId};
    }
  }
  if(job.mailIntake&&action==="publish"){
    if(!Number.isSafeInteger(confirmedRevision)||Number(confirmedRevision)<0){setMessage("案件の確認版がありません。一覧を読み直してください。");return;}
    if(job.mailIntakeReviewRequired){setMessage("受信内容が変更されています。変更・取消の確認を完了してから募集してください。");return;}
    const details=[["実施日",job.workDate],["クライアント",job.clientName],["店舗",job.storeName],["メーカー",job.makerName],
      ["メニュー",job.menuName],["条件",(job.menuConditions??[]).join(" / ")],["入店",job.entryTime],["実施時間",job.workTime]]
      .map(([label,value])=>label+"："+(value||"未記載")).join("\n");
    if(!window.confirm(details+"\n\nこの内容で1名を募集します。直近のシフト取込・受信記録との照合が未完了の場合は開始できません。"))return;
    if(!isCurrent())return;
  }
  let publishAt:string|null=null;
  if(action==="schedule") {
    const entered=window.prompt("公開日時（この端末の時刻、例 2026-10-01T09:00）","");
    if(!entered)return;
    publishAt=parsePublicationDateInput(entered);
    if(!publishAt){setMessage("公開日時を正しい日付と時刻（YYYY-MM-DDTHH:mm）で入力してください。");return;}
  }
  if(caseListSourceTransition&&!firebaseConfigured){setMessage("デモでは原本の公開変更を依頼しません。");return;}
  if (!firebaseConfigured) {
    setJobs((current)=>current.map((item)=>item.id===job.id?{
      ...item,
      status:action==="publish"?"open":action==="schedule"?"scheduled":action==="draft"?"draft":item.assignedStaffId?"assigned":"stopped",
      publishable:action==="publish",
      recruitmentStopped:action!=="publish",
    }:item));
    setMessage(`デモ：公開状態を変更しました。`);
    return;
  }
  if(!functions)return;
  try {
    const payload={
      jobIds:[job.id],action,publishAt,
      ...(Number.isSafeInteger(confirmedRevision)?{expectedRevisions:{[job.id]:confirmedRevision}}:{}),
      ...(caseListConfirmation?{expectedSourceRevisions:{[job.id]:caseListConfirmation.expectedSourceRevision},caseListConfirmations:{[job.id]:caseListConfirmation}}:{}),
    };
    if(caseListSourceTransition&&caseListConfirmation){
      const preview=await httpsCallable(functions,"updateJobPublication")({...payload,sourceTransition:{phase:"preview"}});
      if(!isCurrent())return;
      const review=ownerPublicationReview(preview.data,{jobId:job.id,caseId:caseListSourceTransition.caseId,region:caseListConfirmation.confirmedRegion});
      if(!window.confirm(`この1件だけ原本を変更する依頼です。\n\n状態（BD列）：${review.sourceStateBefore} → ${review.sourceStateAfter}\n地域（BE列）：空欄 → ${review.regionAfter}\n\n氏名・取消・金額・数式・メモはこの公開依頼では変更しません。原本への反映と読戻し照合が終わるまで、募集開始・募集文への掲載は確認待ちです。\n\nこの変更を依頼しますか？`))return;
      if(!isCurrent())return;
      sourcePublicationRequested=true;
      const response=await httpsCallable(functions,"updateJobPublication")({...payload,sourceTransition:{phase:"request",reviewPlanHash:review.reviewPlanHash,requestKey:review.reviewPlanHash}});
      if(!isCurrent())return;
      const result=ownerPublicationResultMessage(response.data,job.id);
      await refreshJobsAfterAction(result.message,isCurrent);
      return;
    }
    const response=await httpsCallable(functions,"updateJobPublication")(payload);
    if(!isCurrent())return;
    const data=response.data as {updated?:string[];blocked?:string[]};
    await refreshJobsAfterAction(data.blocked?.length?"募集を開始できません。受信記録と原本照合を確認し、一覧を読み直してください。":"公開状態を変更しました。",isCurrent);
  } catch(error) {
    if(isCurrent()){
      if(sourcePublicationRequested)await refreshJobsAfterAction("原本の公開依頼の受付結果を確認できません。募集開始済みとは扱わず、案件一覧で原本の公開結果を確認してください。",isCurrent);
      else setMessage(error instanceof Error?error.message:String(error));
    }
  }
}

function loadJobEdit(job:Job) {
  if(Object.keys(jobEdit).some(key=>jobEdit[key as keyof JobEditForm]!==jobEditBaselineRef.current[key as keyof JobEditForm])&&!window.confirm("未保存の案件編集を破棄して案件を切り替えますか？"))return false;
  openWorkspace("jobs","edit");
  jobEditContextRef.current++;
  setMessage("");
  setJobEditId(job.id);
  setJobEditRevision(job.revision ?? 0);
  setJobEditLocationRevision(job.caseListSource ? job.locationRevision ?? 0 : null);
  const nextEdit:JobEditForm={
    ...blankJobEdit,
    clientName:job.clientName||"",storeName:job.storeName||"",makerName:job.makerName||"",
    storeAddress:job.storeAddress||"",storeNearestStation:job.storeNearestStation||"",
    menuName:job.menuName||"",entryTime:job.entryTime||"",workTime:job.workTime||"",
    subcontractorName:job.subcontractorName||"",assignedStaffId:job.assignedStaffId||"",
    ...Object.fromEntries(Object.entries(job.clientChargeInputs||{}).map(([key,value])=>[key,String(value??"")])),
    ...Object.fromEntries(Object.entries(job.staffPaymentInputs||{}).map(([key,value])=>[key,String(value??"")])),
  };
  jobEditBaselineRef.current=nextEdit;setJobEdit(nextEdit);
  setTimeout(()=>document.getElementById("job-safe-edit")?.scrollIntoView({behavior:"smooth",block:"center"}),50);
  return true;
}

function updateJobEdit<K extends keyof JobEditForm>(key:K,value:JobEditForm[K]) {
  setJobEdit((current)=>({...current,[key]:value}));
}

function jobEditMoney(labels:Array<[keyof JobEditForm,string]>,values:JobEditForm,baseline?:JobEditForm):Record<string,number|null> {
  const parse=(raw:string,label:string)=>{
    if(!raw.trim())return null;
    const value=Number(raw.normalize("NFKC").replace(/[￥¥円,\s　]/g,"").replace(/[▲△]/g,"-"));
    if(!Number.isFinite(value)||value < -1_000_000||value > 10_000_000)throw new Error(label+"は-1,000,000～10,000,000の金額で入力してください。");
    return value;
  };
  return Object.fromEntries(labels.flatMap(([key,label])=>{
    const value=parse(values[key],label);
    if(baseline?.[key]!==undefined)try{if(value===parse(baseline[key],label))return [];}catch{}
    return [[key,value]];
  }));
}
function changedJobEditFields(values:JobEditForm,baseline:JobEditForm) {
  const fields:Record<string,unknown>={};
  const textKeys=["clientName","storeName","storeAddress","storeNearestStation","makerName","menuName","entryTime","workTime","subcontractorName"] as const;
  const normalizeText=(value?:string)=>(value??"").normalize("NFKC").trim();
  for(const key of textKeys) {
    if(values[key]===undefined)continue;
    const value=normalizeText(values[key]);
    if(baseline[key]===undefined||value!==normalizeText(baseline[key]))fields[key]=value;
  }
  if((values.assignedStaffId||null)!==(baseline.assignedStaffId||null))fields.assignedStaffId=values.assignedStaffId||null;
  const clientChargeInputs=jobEditMoney(invoiceLabels,values,baseline);
  const staffPaymentInputs=jobEditMoney(staffPayLabels,values,baseline);
  if(Object.keys(clientChargeInputs).length)fields.clientChargeInputs=clientChargeInputs;
  if(Object.keys(staffPaymentInputs).length)fields.staffPaymentInputs=staffPaymentInputs;
  return fields;
}
async function saveJobEditAction(isCurrent:()=>boolean) {
  if(!jobEditId)return;
  const editContext=jobEditContextRef.current;
  const isCurrentEdit=()=>isCurrent()&&jobEditContextRef.current===editContext;
  try {
    const fields=changedJobEditFields(jobEdit,jobEditBaselineRef.current);
    if(!Object.keys(fields).length) {
      jobEditBaselineRef.current=jobEdit;
      setJobEdit(current=>({...current}));
      setMessage("変更はありません。");
      return;
    }
    if(jobEditLocationRevision!==null&&Object.keys(fields).some(key=>key!=="storeAddress"&&key!=="storeNearestStation")) {
      setMessage("案件リスト連携では住所と最寄駅だけを編集できます。担当・勤務条件・金額は現在の値を保持しています。");
      return;
    }
    if(!window.confirm("変更を保存しますか？"))return;
    setJobEditBusy(true);
    if(!firebaseConfigured) {
      setJobs((current)=>current.map((job)=>job.id===jobEditId?{
        ...job,...fields,
        ...(Object.hasOwn(fields,"assignedStaffId")?{
          assignedStaffId:jobEdit.assignedStaffId||undefined,
          assignedStaffName:staff.find((profile)=>profile.id===jobEdit.assignedStaffId)?.displayName,
        }:{}),
        ...(fields.clientChargeInputs?{clientChargeInputs:{...job.clientChargeInputs,...fields.clientChargeInputs as Record<string,number|null>}}:{}),
        ...(fields.staffPaymentInputs?{staffPaymentInputs:{...job.staffPaymentInputs,...fields.staffPaymentInputs as Record<string,number|null>}}:{}),
        ...(jobEditLocationRevision===null ? { revision:(job.revision??0)+1 } : { locationRevision:jobEditLocationRevision+1 }),
      }:job));
      jobEditBaselineRef.current=jobEdit;
      if(jobEditLocationRevision===null)setJobEditRevision(value=>value+1);
      else setJobEditLocationRevision(jobEditLocationRevision+1);
      setMessage("デモ：入力項目を保存しました。");
      return;
    }
    if(!functions)return;
    if(jobEditLocationRevision!==null){
      const {data}=await httpsCallable(functions,"adminEditCaseListLocation")({
        jobId:jobEditId,revision:jobEditRevision,locationRevision:jobEditLocationRevision,fields,
      });
      if(!isCurrentEdit())return;
      const saved=data as {revision?:number;locationRevision?:number}|null;
      if(saved?.revision!==jobEditRevision||saved.locationRevision!==jobEditLocationRevision+1){
        throw new Error("住所・最寄駅の保存結果を確認できません。案件を再読込してください。");
      }
      jobEditBaselineRef.current=jobEdit;
      setJobEditLocationRevision(saved.locationRevision);
      await refreshJobsAfterAction("住所・最寄駅を保存しました。",isCurrentEdit);
      return;
    }
    const response=await httpsCallable(functions,"adminEditJobInputs")({
      jobId:jobEditId,revision:jobEditRevision,
      fields,
    });
    if(!isCurrentEdit())return;
    const data=response.data as {revision?:number;sheetWriteQueued?:boolean;pendingSourceWrite?:boolean};
    jobEditBaselineRef.current=jobEdit;
    setJobEditRevision(data.revision ?? jobEditRevision+1);
    await refreshJobsAfterAction(data.sheetWriteQueued?"スプシ書込キューへ送りました。":data.pendingSourceWrite?"アプリへ保存しました。スプシ書込は安全確認待ちです。":"保存しました。",isCurrentEdit);
  } catch(error) {
    if(isCurrentEdit())setMessage(error instanceof Error?error.message:String(error));
  } finally {
    if(isCurrent())setJobEditBusy(false);
  }
}

async function exportJobs() {
  if(exportRunRef.current)return;
  const exportUser=auth?.currentUser;
  if(firebaseConfigured&&(!exportUser||!functions))return;
  if(!exportFrom||!exportThrough||exportThrough<exportFrom){setMessage("開始日と終了日を入力し、終了日は開始日以降にしてください。");return;}
  const run={};exportRunRef.current=run;
  const isCurrent=()=>exportRunRef.current===run&&(!firebaseConfigured||auth?.currentUser===exportUser);
  setExportBusy(true);
  try {
    if(!firebaseConfigured) {
      const {buildDemoJobExport}=await import("./demo-job-export");
      if(!isCurrent())return;
      const result=buildDemoJobExport(jobs,{from:exportFrom,through:exportThrough,groupBy:exportGroupBy,name:exportName,includeCancelled:exportIncludeCancelled});
      downloadCsv(result.filename,result.csv);
      setMessage(`デモ：${result.rows}件のCSVを出力しました。`);
      return;
    }
    if(!functions)return;
    const response=await httpsCallable(functions,"generateJobExport")({
      from:exportFrom,through:exportThrough,groupBy:exportGroupBy,
      name:exportName||undefined,includeCancelled:exportIncludeCancelled,
    });
    if(!isCurrent())return;
    const data=response.data as {filename:string;csv:string;rows:number};
    downloadCsv(data.filename,data.csv);
    setMessage(`${data.rows}件の資料を出力しました。`);
  } catch(error) {
    if(isCurrent())setMessage(error instanceof Error?error.message:String(error));
  } finally {
    if(exportRunRef.current===run){exportRunRef.current=null;setExportBusy(false);}
  }
}

function downloadCsv(filename:string,content:string) {
  const blob=new Blob([content],{type:"text/csv;charset=utf-8"});
  const url=URL.createObjectURL(blob);
  const anchor=document.createElement("a");
  anchor.href=url;anchor.download=filename;anchor.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}


  const [reviewSearch,setReviewSearch]=useState("");
  const [directoryState,setDirectoryState]=useState<"loading"|"ready"|"error">("loading");
  const [directoryRetry,setDirectoryRetry]=useState(0);
  const directoryVisible=workspace==="submissions"||(workspace==="jobs"&&workspaceView==="list");
  useEffect(()=>{setReviewSearch("");},[user]);
  useEffect(()=>{
    if(!firebaseConfigured||!user||!adminSessionReady||!adminAuthorized||adminTokenChecking||!directoryVisible||jobDirectoryBusy)return;
    const version=jobDirectoryVersionRef.current;
    let cancelled=false,stop:(()=>void)|undefined;
    const current=()=>!cancelled&&auth?.currentUser===user&&adminAuthorizationReadyRef.current&&version===jobDirectoryVersionRef.current;
    const failed=()=>{if(current())setDirectoryState("error");};
    setDirectoryState("loading");
    void (async()=>{
      const token=await user.getIdTokenResult();
      if(!current())return;
      const companyId=token.claims.companyId;
      if(token.claims.role!=="admin"||typeof companyId!=="string"||!companyId)return failed();
      const {watchDirectory}=await import("./job-directory-page");
      if(!current())return;
      stop=watchDirectory(companyId,rows=>{
        if(!current()||jobDirectoryPendingRef.current)return;
        setJobs(rows as Job[]);
        setHasMoreJobs(false);
        setJobDirectoryMessage("");
        setDirectoryState("ready");
      },failed,()=>{if(current())setDirectoryState("loading");});
    })().catch(failed);
    return ()=>{cancelled=true;stop?.();};
  },[user,adminSessionReady,adminAuthorized,adminTokenChecking,adminTokenRevision,directoryVisible,jobDirectoryBusy,directoryRetry]);
  const directoryIncomplete=firebaseConfigured&&(directoryState!=="ready"||jobDirectoryBusy||hasMoreJobs);
  const directoryNotice=directoryIncomplete&&(
    <div className="directory-notice" role="status">{directoryState==="error"
      ? <>案件の自動更新が止まりました。一覧にない案件や変更があるかもしれません。<button type="button" onClick={()=>setDirectoryRetry(n=>n+1)}>もう一度読み込む</button></>
      : "案件を読み込んでいます。すべて表示されるまでお待ちください。"}</div>);
  const jobSearchIndex=useMemo(()=>buildJobSearchIndex(jobs),[jobs]);
  const reviewMatches=useMemo(()=>{
    const words=reviewSearch.normalize("NFKC").toLocaleLowerCase("ja-JP").trim().split(/\s+/u);
    return jobSearchIndex.filter(({text})=>words.every(word=>text.includes(word))).map(({job})=>job);
  },[jobSearchIndex,reviewSearch]);
  const visibleReviewJob=reviewMatches.find(job=>job.id===selectedAdminJobId);
  const filtered=useMemo(()=>filterJobSearchIndex(jobSearchIndex,queryText,jobListFilter),[jobSearchIndex,queryText,jobListFilter]);
  const jobPageView=jobListPage(filtered,jobPage);
  const staffSearchIndex=useMemo(()=>buildStaffSearchIndex(staff),[staff]);
  const filteredStaff=useMemo(()=>filterStaffSearchIndex(staffSearchIndex,staffQuery),[staffSearchIndex,staffQuery]);

  const cancellationBusy=operationKeys.includes("cancellation");
  const netPrintBusy=operationKeys.includes("netprint:"+selectedAdminJobId);
  // 再提出一覧は選択中の案件に限らないため、依頼ごとの勤務先を表示する。
  const requestJobs=useMemo(()=>new Map(jobs.map(job=>[job.id,[job.workDate,job.storeName].join("　")])),[jobs]);
  if (firebaseConfigured && (!user || !adminAuthorized&&!adminShellRetained)) {
    return (
      <main className="login">
        <section>
          <img src="/logo.png" alt="Lip Knots" />
          <h1>管理画面</h1>
          {user ? <>
            {adminAuthorizationMessage?<p role="alert">{adminAuthorizationMessage}</p>:<><p className="login-check" role="status">ログインを確認中です</p><p className="login-guide">そのままお待ちください。</p></>}
            {!!adminAuthorizationMessage&&retryAdminTokenRef.current&&<button onClick={()=>retryAdminTokenRef.current?.()}>もう一度確認する</button>}
            <button className={!adminAuthorizationMessage||retryAdminTokenRef.current?"login-exit":undefined} onClick={() => auth && signOut(auth)}>ログアウト</button>
          </> : <>
            <p>管理用のGoogleアカウントでログインしてください。</p>
            {loginMessage&&<p role="alert">{loginMessage}</p>}
            <button onClick={login} disabled={loginBusy}>{loginBusy?"ログイン中…":"Googleでログイン"}</button>
          </>}
        </section>
      </main>
    );
  }

  if (ownerNameUpEntry(window.location.href)) return adminAuthorized&&user?<Suspense fallback={<p>正式確認を準備中です…</p>}><OwnerNameUpReview key={user.uid} uid={user.uid}/></Suspense>:<p>管理者の本人確認が必要です。</p>;
  const unresolved = filterJobSearchIndex(jobSearchIndex,"","precontact").length;
  const monthly = dashboard;
  const pendingResubmissions=resubmissions.filter((request)=>!["completed","closed","resolved"].includes(request.status)).length;
  const actionableSheetIssues=sheetIssues.filter((issue)=>!["completed","resolved"].includes(issue.status)).length;
  const cancellationTarget = jobs.find((job) => job.id === cancellationJobId) ?? null;
  const productionBlocked = Boolean(
    productionControl?.control.emergencyLock ||
    (productionControl?.environment === "production" && !productionControl.control.productionEnabled)
  );

  return (<>
    {!adminAuthorized && <main className="login"><section><img src="/logo.png" alt="Lip Knots" /><h1>管理画面</h1>{adminAuthorizationMessage?<p role="alert">{adminAuthorizationMessage}</p>:<><p className="login-check" role="status">ログインを確認中です</p><p className="login-guide">そのままお待ちください。</p></>}{!adminTokenChecking&&retryAdminTokenRef.current&&<button onClick={()=>retryAdminTokenRef.current?.()}>もう一度確認する</button>}<button className={!adminAuthorizationMessage||retryAdminTokenRef.current?"login-exit":undefined} onClick={()=>auth&&signOut(auth)}>ログアウト</button></section></main>}
    <main data-motion={motionPaused?"paused":"active"} className={`shell admin-shell ${productionBlocked ? "production-blocked" : ""}`} style={!adminAuthorized?{display:"none"}:undefined} aria-hidden={!adminAuthorized||undefined}>
      <AdminAtmosphere/>
      <header>
        <img src="/logo.png" alt="Lip Knots" />
        <div><strong>Lip Knots Crew 管理画面</strong><small>{user?.email ?? "デモ管理者"}</small></div>
        <button className="ghost motion-toggle" onClick={toggleMotion} aria-pressed={motionPaused} aria-label={motionPaused?"背景の動きを再開":"背景の動きを止める"}><span aria-hidden="true">{motionPaused?"▷":"Ⅱ"}</span><span>{motionPaused?"背景を動かす":"背景を止める"}</span></button>
        {user && (
          <div className="header-actions">
            <button className="ghost" onClick={enablePush} disabled={pushBusy || pushEnabled}>{pushEnabled?"通知を受信中":pushBusy?"設定中…":"通知を受け取る"}</button>
            <button className="ghost" onClick={() => auth && signOut(auth)}>ログアウト</button>
          </div>
        )}
      </header>
      <AdminNavigation workspace={workspace} view={workspaceView} onSelect={openWorkspace}/>
      <div className="workspace-content">
      {!firebaseConfigured&&<div className="demo-mode-banner" data-version="LIVE DEMO v5.6"><strong>練習用の見本</strong><span>ここでの操作は送信されません。</span></div>}
      {message && <div className="message" role="status">{userMessage(message)}{shiftPreview&&(workspace!=="jobs"||workspaceView!=="import")&&<button className="ghost" onClick={()=>{openWorkspace("jobs","import");requestAnimationFrame(()=>{const panel=document.getElementById("shift-import");panel?.focus({preventScroll:true});panel?.scrollIntoView({block:"start"});});}}>シフト表の読み取り結果を見る</button>}</div>}
      {productionBlocked && (
        <div className={`production-stop-banner ${productionControl?.control.emergencyLock ? "locked" : "waiting"}`}>
          <strong>{productionControl?.control.emergencyLock ? "全体停止ロック作動中" : "本番公開ロック中"}</strong>
          <span>{productionControl?.control.emergencyLock ? "アプリから解除できません。復旧リリースが必要です。" : "社長承認と別管理者による有効化が完了するまで業務処理は停止します。"}</span>
        </div>
      )}
      <div className="workspace-heading" data-workspace={workspace} data-section={workspaceView}>
        <div><div className="workspace-breadcrumb">管理画面 <span>/</span> {adminWorkspaces.find(item=>item.id===workspace)?.label}</div>
        <h1 id="workspace-heading" tabIndex={-1}>{workspace==="submissions"&&workspaceView==="review"?"提出物の確認":workspaceViews[workspace].find(item=>item.id===workspaceView)?.label}</h1>
        <p className="workspace-description">{workspaceViews[workspace].find(item=>item.id===workspaceView)?.description}</p></div>
        {workspace==="jobs"&&workspaceView==="list"&&<button className="ghost" onClick={()=>openWorkspace("jobs","import")}>シフト表を確認する <span aria-hidden="true">→</span></button>}
        {workspace==="staff"&&workspaceView==="directory"&&<button type="button" onClick={()=>openWorkspace("operations","staff-sync")}>名簿を取り込む <span aria-hidden="true">→</span></button>}
        {workspace==="submissions"&&workspaceView==="review"&&<button type="button" className="ghost" onClick={()=>openWorkspace("submissions","weekly")}>週ごとの回収 <span aria-hidden="true">→</span></button>}
        <LiquidOrb/>
      </div>
      {workspace==="operations"&&firebaseConfigured&&operationsReadIndexes(workspaceView).length>0&&operationsLoadState!=="ready"&&<section className="panel" role="status">
        {operationsLoadState==="error"?<><p>この画面の情報を一部読み込めませんでした。未取得の項目：{operationsFailedIndexes.map(index=>operationsReadLabels[index]).join("、")}。取得できた情報だけ表示しています。</p><button onClick={()=>setOperationsRetry(value=>value+1)}>読み込めなかった情報を再読込</button></>:<p>この画面の情報を読み込んでいます…</p>}
      </section>}
      <WorkspacePanel view="import" activeView={workspaceView} visitedViews={visitedViews} group="jobs" active={workspace} visited={visitedWorkspaces} ready={true}><section className="panel sync-panel" id="shift-import" tabIndex={-1} aria-label="原本の確認と取込">
        <div className="sync-head">
          <div>
            <h2>シフト表の確認</h2>
            <p>応募者の名前がシフト表に入ったことを確認してから取り込んでください。元のシフト表は変更されません。</p>
          </div>
          <strong>{syncSummary}</strong>
        </div>
        <label>取り込む月（空欄なら設定済みの期間）<input type="month" value={shiftPreviewMonth} disabled={syncBusy} onChange={event=>{setShiftPreviewMonth(event.target.value);setShiftPreview(null);setSyncSummary("未実行");}}/></label>
        <div className="sync-actions">
          <button className="ghost" onClick={previewSheetSync} disabled={syncBusy}>
            {syncBusy ? "処理中…" : "取り込む前に内容を見る"}
          </button>
          <button onClick={runSheetSync} disabled={syncBusy}>
            アプリに取り込む
          </button>
        </div>
        {shiftPreview&&<Suspense fallback={<p role="status">読取結果を表示中…</p>}><AdminShiftImportPreview preview={shiftPreview} demo={!firebaseConfigured}/></Suspense>}
        <Suspense fallback={<p role="status">案件リストの連携を表示中…</p>}><CaseListImportPanel functions={functions} demo={!firebaseConfigured} onRefresh={isCurrent=>refreshJobsAfterAction("案件リストを取り込みました。",isCurrent)}/></Suspense>
      </section></WorkspacePanel>
<WorkspacePanel view="home" activeView={workspaceView} visitedViews={visitedViews} group="overview" active={workspace} visited={visitedWorkspaces} ready={true}>
        <div className="crew-desk">
          <nav className="daily-paths" aria-label="よく使う作業">
            <button type="button" onClick={()=>{setQueryText("");setJobListFilter("all");setJobPage(0);openWorkspace("jobs","list")}}><Icon name="calendar"/><span>シフト管理</span><strong>案件と担当を見る</strong><small>日付・店舗・スタッフ名で検索</small></button>
            <button type="button" onClick={()=>openWorkspace("overview","issues")}><Icon name="staff"/><span>応募のあと</span><strong>名前と案内文を確認</strong><small>取引先への連絡後にシフトへ反映</small></button>
            <button type="button" onClick={()=>openWorkspace("submissions","weekly")}><Icon name="submissions"/><span>提出物の回収</span><strong>報告書と売場写真を見る</strong><small>未提出の人を週ごとに確認</small></button>
          </nav>
          <div className="desk-columns">
            <section className="desk-card">
              <h2>確認が必要なこと</h2>
              <p role="status">{jobDirectoryBusy?"案件を読み込んでいます…":hasMoreJobs?"件数は読み込んだ分です。続きは案件一覧をご覧ください。":"項目を押して内容を確認できます。"}</p>
              <button type="button" onClick={()=>{setQueryText("");setJobListFilter("precontact");setJobPage(0);openWorkspace("jobs","list")}}>
                <span>事前連絡の確認待ち</span><strong>{jobDirectoryBusy?"確認中":unresolved+"件"}</strong></button>
              <button type="button" onClick={()=>openWorkspace("submissions","review")}>
                <span>再提出の対応状況</span><strong>{pendingResubmissions>0?pendingResubmissions+"件":"一覧へ"}</strong></button>
              <button type="button" onClick={()=>openWorkspace("overview","issues")}>
                <span>シフト表への反映を確認</span><strong>{issuesBusy?"確認中":actionableSheetIssues>0?actionableSheetIssues+"件":"一覧へ"}</strong></button>
            </section>
            <section className="desk-card desk-tools">
              <h2>よく使う操作</h2>
              <button type="button" onClick={()=>openWorkspace("jobs","import")}><Icon name="calendar"/>シフト表から取り込む</button>
              <button type="button" onClick={()=>openWorkspace("jobs","create")}><Icon name="jobs"/>案件を追加する</button>
              <button type="button" onClick={()=>openWorkspace("submissions","review")}><Icon name="submissions"/>提出物を確認・再提出を依頼</button>
              <button type="button" onClick={()=>openWorkspace("staff","directory")}><Icon name="staff"/>スタッフを探す</button>
            </section>
          </div>
          <details className="desk-card desk-month">
            <summary>{dashboardMonth.replace("-","年")}月の金額を見る（概算）</summary>
            <div>{([["請求予定",dashboard?.finance.bookedInvoice],["支払予定",dashboard?.finance.bookedPayment],["粗利予定",dashboard?.finance.bookedGrossProfit]] as const).map(([label,amount])=>
              <p key={label}>{label} <strong>{dashboardBusy?"集計中…":amount==null?"集計待ち":yen(amount)}</strong></p>)}</div>
            <button type="button" onClick={()=>openWorkspace("overview","analytics")}>月を選んで詳しく見る</button>
          </details>
        </div></WorkspacePanel>
      <WorkspacePanel view="release" activeView={workspaceView} visitedViews={visitedViews} group="operations" active={workspace} visited={visitedWorkspaces} ready={operationsPanelReady("release")}><section className="panel production-control-panel">
        <div className="production-control-head">
          <div>
            <h2>本番公開承認・全体停止</h2>
            <p>30〜50名完了証跡→社長承認→staging署名→production受理→別管理者実行。自動公開しません。</p>
          </div>
          <span className={`production-state ${productionControl?.control.emergencyLock?"locked":productionControl?.control.productionEnabled?"enabled":productionControl?.importedApproval?.status??productionControl?.review?.status??"waiting"}`}>
            {productionControl?.control.emergencyLock?"EMERGENCY LOCK":productionControl?.control.productionEnabled?"PRODUCTION ON":productionControl?.importedApproval?.status??productionControl?.review?.status??"未審査"}
          </span>
        </div>
        {productionControl?.stagedRollout ? (
          <div className="production-rollout-summary">
            <span><strong>{productionControl.stagedRollout.deliveredCount}/{productionControl.stagedRollout.targetCount}名</strong>段階配布</span>
            <span><strong>wave {productionControl.stagedRollout.currentWave}/3</strong>完了</span>
            <span><strong>{productionControl.stagedRollout.criticalAlertCount}</strong>重大アラート</span>
            <span><strong>{productionControl.stagedRollout.monitorFailureCount}</strong>監視失敗</span>
            <span><strong>{productionControl.stagedRollout.inviteFailureCount}</strong>招待失敗</span>
          </div>
        ) : <p className="production-waiting">{productionControl?.environment==="production"?(productionControl.control.productionEnabled?"本番公開中です。当日指揮盤でT＋24時間まで監視してください。":"stagingで発行した署名付き承認パッケージを受理してください。") : "30〜50名の全3waveと最終観察が完了すると、公開審査を開始できます。"}</p>}
        {productionControl?.stagedRollout && (
          <div className="rehearsal-panel">
            <div className="rehearsal-head">
              <div><strong>本番移行リハーサル＋復元演習</strong><small>バックアップ→隔離復元→件数・SHA検算→移行dry-run→切戻しを7工程で固定します。</small></div>
              <span className={`rehearsal-status ${productionControl.rehearsalCertified?"completed":productionRehearsal?.status??"unstarted"}`}>{productionControl.rehearsalCertified?"CERTIFIED":productionRehearsal?.status??"未開始"}</span>
            </div>
            {(!productionRehearsal||["aborted"].includes(productionRehearsal.status))&&!productionControl.rehearsalCertified&&(
              <div className="rehearsal-create">
                <label>元staging Project<input value={expectedFirebaseProjectId} disabled /></label>
                <label>隔離復元先Project<input value={rehearsalRestoreProject} onChange={(event)=>setRehearsalRestoreProject(event.target.value)} /></label>
                <label>演習backup bucket<input value={rehearsalBackupBucket} onChange={(event)=>setRehearsalBackupBucket(event.target.value)} /></label>
                <button onClick={createRehearsal} disabled={rehearsalBusy||!expectedFirebaseProjectId}>7工程を開始</button>
              </div>
            )}
            {productionRehearsal&&!productionControl.rehearsalCertified&&!["aborted","completed"].includes(productionRehearsal.status)&&(
              <>
                <div className="rehearsal-checks">
                  {([
                    ["freezeConfirmed","変更凍結"],["firestoreExportComplete","Firestore export"],["storageManifestComplete","Storage manifest"],["authExportComplete","Auth export"],
                    ["restoreComplete","隔離復元"],["securityRulesDeployed","Rules復元"],["indexesReady","Indexes READY"],["migrationDryRunComplete","移行dry-run"],["rollbackComplete","切戻し完了"],
                  ] as Array<[keyof ProductionRehearsalMetrics,string]>).map(([key,label])=><label className={rehearsalMetrics[key]?"checked":""} key={key}><input type="checkbox" checked={Boolean(rehearsalMetrics[key])} onChange={(event)=>setRehearsalMetrics(current=>({...current,[key]:event.target.checked}))}/><span>{label}</span></label>)}
                </div>
                <div className="rehearsal-number-grid">
                  {([
                    ["sourceDocumentCount","元Firestore件数"],["restoredDocumentCount","復元Firestore件数"],["sourceStorageObjectCount","元Storage件数"],["restoredStorageObjectCount","復元Storage件数"],
                    ["sourceAuthUserCount","元Auth人数"],["restoredAuthUserCount","復元Auth人数"],["sampleMismatchCount","標本差異"],["permissionProbeFailures","権限失敗"],["smokeFailures","復元smoke失敗"],
                    ["plannedMigrationCount","移行予定件数"],["dryRunAppliedCount","dry-run件数"],["migrationDiffCount","移行差異"],["rollbackRtoMinutes","RTO分"],["rollbackDataLossMinutes","RPO分"],["postRollbackSmokeFailures","切戻しsmoke失敗"],
                  ] as Array<[keyof ProductionRehearsalMetrics,string]>).map(([key,label])=><label key={key}>{label}<input type="number" min="0" value={Number(rehearsalMetrics[key])} onChange={(event)=>setRehearsalMetrics(current=>({...current,[key]:Math.max(0,Number(event.target.value)||0)}))}/></label>)}
                </div>
                <div className="rehearsal-hashes">
                  <label>元snapshot SHA-256<input value={rehearsalMetrics.sourceSnapshotSha256} onChange={(event)=>setRehearsalMetrics(current=>({...current,sourceSnapshotSha256:event.target.value.trim().toLowerCase()}))}/></label>
                  <label>復元snapshot SHA-256<input value={rehearsalMetrics.restoredSnapshotSha256} onChange={(event)=>setRehearsalMetrics(current=>({...current,restoredSnapshotSha256:event.target.value.trim().toLowerCase()}))}/></label>
                </div>
                <label className="production-evidence">演習証跡（7件以上・改行区切り）<textarea value={rehearsalMetrics.evidenceRefs.join("\n")} onChange={(event)=>setRehearsalMetrics(current=>({...current,evidenceRefs:event.target.value.split("\n")}))}/></label>
                {productionRehearsal.gate&&<div className="production-gate-checks">{productionRehearsal.gate.checks.map(check=><span className={check.passed?"passed":"blocked"} key={check.key}>{check.passed?"✓":"!"} {check.label}</span>)}</div>}
                <div className="rehearsal-actions"><button onClick={saveRehearsalMetrics} disabled={rehearsalBusy}>検算・保存</button><button onClick={completeRehearsal} disabled={rehearsalBusy||!productionRehearsal.gate?.eligible}>合格証跡を固定</button><button className="danger" onClick={abortRehearsal} disabled={rehearsalBusy}>中止</button></div>
              </>
            )}
            {productionControl.rehearsalCertified&&<p className="rehearsal-certified">復元演習合格証跡を公開ゲートへ連携済み。SHA-256：{productionControl.rehearsalFingerprint.slice(0,16)}…</p>}
          </div>
        )}
        {productionControl?.stagedRollout && (!productionControl.review || ["blocked","rejected"].includes(productionControl.review.status)) && !productionControl.control.emergencyLock && (
          <>
            <div className="production-check-grid">
              {productionManualLabels.map(([key,label])=><label key={key} className={productionManual[key]?"checked":""}>
                <input type="checkbox" checked={productionManual[key]} disabled={rehearsalBackedManualKeys.has(key)} onChange={(event)=>setProductionManual((current)=>({...current,[key]:event.target.checked}))} />
                <span>{label}{rehearsalBackedManualKeys.has(key)?"（演習自動連携）":""}</span>
              </label>)}
            </div>
            <label className="production-evidence">証跡参照（5件以上・改行区切り）<textarea value={productionEvidence} onChange={(event)=>setProductionEvidence(event.target.value)} /></label>
            <label className="production-evidence">提出メモ<textarea value={productionNote} onChange={(event)=>setProductionNote(event.target.value)} /></label>
            <button onClick={submitProductionReview} disabled={productionBusy}>公開条件を確定・社長承認へ</button>
          </>
        )}
        {productionControl?.review?.gate && (
          <div className="production-gate-checks">
            {productionControl.review.gate.checks.map((check)=><span className={check.passed?"passed":"blocked"} key={check.key}>{check.passed?"✓":"!"} {check.label}</span>)}
          </div>
        )}
        {productionControl?.review?.status === "pending_executive" && (
          <div className="production-decision">
            <label>社長承認・否認理由<textarea value={productionDecisionNote} onChange={(event)=>setProductionDecisionNote(event.target.value)} /></label>
            <button onClick={()=>decideProductionReview("approve")} disabled={productionBusy||!productionControl.review?.currentAdminCanExecutiveApprove}>社長承認</button>
            <button className="danger" onClick={()=>decideProductionReview("reject")} disabled={productionBusy||!productionControl.review?.currentAdminCanExecutiveApprove}>否認</button>
            {!productionControl.review.currentAdminCanExecutiveApprove && <small>指定承認アカウントかつ提出者とは別の管理者でログインしてください。</small>}
          </div>
        )}
        {productionControl?.environment === "staging" && productionControl.review?.status === "approved_pending_enable" && (
          <div className="approval-package-box signed">
            <div><strong>社長承認済み</strong><small>Ed25519署名・対象production固定・30分限定の承認パッケージを発行します。</small></div>
            <button onClick={exportApprovalPackage} disabled={productionBusy}>署名パッケージを発行</button>
          </div>
        )}
        {productionControl?.environment === "staging" && approvalPackageText && (
          <div className="approval-package-transfer">
            <div><strong>productionへ渡す署名JSON</strong><small>期限：{approvalPackageExpiresAt||"30分"}</small></div>
            <textarea value={approvalPackageText} readOnly spellCheck={false} />
            <button className="ghost" onClick={copyApprovalPackage}>もう一度コピー</button>
          </div>
        )}
        {productionControl?.environment === "production" && !productionControl.control.productionEnabled && (!productionControl.importedApproval||productionControl.importedApproval.status==="expired") && !productionControl.control.emergencyLock && (
          <div className="approval-package-transfer import">
            <div><strong>署名付き承認パッケージを受理</strong><small>署名・発行鍵・Project・企業・公開判定・期限をサーバーで再検証します。</small></div>
            <textarea value={approvalPackageText} onChange={(event)=>setApprovalPackageText(event.target.value)} placeholder="stagingで発行した署名JSONを貼り付け" spellCheck={false} />
            <button onClick={importApprovalPackage} disabled={productionBusy||approvalPackageText.trim().length<100}>検証して受理</button>
          </div>
        )}
        {productionControl?.environment === "production" && productionControl.importedApproval && productionControl.importedApproval.status!=="expired" && (
          <div className="approval-package-box accepted">
            <div>
              <strong>署名検証済み：{productionControl.importedApproval.releaseId}</strong>
              <small>{productionControl.importedApproval.sourceProjectId} → {productionControl.importedApproval.targetProjectId} / 期限 {productionControl.importedApproval.expiresAt??"不明"}</small>
              <small>公開SHA-256：{productionControl.importedApproval.releaseFingerprint.slice(0,16)}…</small>
            </div>
            {productionControl.importedApproval.status === "ready_to_enable" && <button onClick={enableProduction} disabled={productionBusy||!productionControl.importedApproval.currentAdminCanEnable||productionCutover?.status!=="ready"}>本番公開を有効化</button>}
            {productionControl.importedApproval.status === "ready_to_enable"&&!productionControl.importedApproval.currentAdminCanEnable&&<small className="approval-warning">社長承認者とは別の管理者でログインしてください。</small>}
            {productionControl.importedApproval.status === "ready_to_enable"&&productionCutover?.status!=="ready"&&<small className="approval-warning">同じReleaseの当日指揮盤を準備GOにし、T±5分で実行してください。</small>}
          </div>
        )}
        {productionControl?.environment === "production" && (
          <div className="cutover-panel">
            <div className="cutover-head">
              <div><strong>本番切替当日指揮盤</strong><small>T−60からT＋24時間を7地点で管理し、5分間隔で切戻し要否を再判定します。</small></div>
              <span className={`cutover-action ${productionCutover?.gate?.action??"unstarted"}`}>{productionCutover?.gate?.action?.toUpperCase()??"未開始"}</span>
            </div>
            {(!productionCutover||["completed","cancelled","rollback_started"].includes(productionCutover.status))&&!productionControl.control.emergencyLock&&(
              <div className="cutover-create">
                <label>Release ID<input value={cutoverReleaseId} onChange={(event)=>setCutoverReleaseId(event.target.value)} /></label>
                <label>切替予定<input type="datetime-local" value={cutoverWindowStart} onChange={(event)=>setCutoverWindowStart(event.target.value)} /></label>
                <button onClick={createCutover} disabled={cutoverBusy}>指揮盤を開始</button>
              </div>
            )}
            {productionCutover&&!["completed","cancelled","rollback_started"].includes(productionCutover.status)&&(
              <>
                <div className="cutover-meta"><span><strong>{productionCutover.releaseId}</strong>Release</span><span><strong>{productionCutover.gate?.phase??"preflight"}</strong>phase</span><span><strong>{productionCutover.gate?.elapsedMinutes??0}分</strong>T±経過</span><span><strong>{productionCutover.consecutiveHealthyObservations}/12</strong>連続正常</span></div>
                <div className="cutover-timeline">{productionCutover.timeline.map(point=><div className={(productionCutover.gate?.elapsedMinutes??-999)>=point.offsetMinutes?"done":""} key={point.key}><strong>{point.label}</strong><span>{point.objective}</span></div>)}</div>
                <div className="cutover-readiness">
                  <label className={productionCutover.readiness.signedApprovalReady?"checked auto":"auto"}><input type="checkbox" checked={productionCutover.readiness.signedApprovalReady} disabled/><span>署名付き本番承認（自動）</span></label>
                  {cutoverReadinessLabels.map(([key,label])=><label className={cutoverReadiness[key]?"checked":""} key={key}><input type="checkbox" checked={cutoverReadiness[key]} onChange={(event)=>setCutoverReadiness(current=>({...current,[key]:event.target.checked}))}/><span>{label}</span></label>)}
                </div>
                <label className="production-evidence">当日準備証跡（3件以上）<textarea value={cutoverReadinessEvidence} onChange={(event)=>setCutoverReadinessEvidence(event.target.value)} /></label>
                <button onClick={saveCutoverReadiness} disabled={cutoverBusy}>T−60/T−15準備を再判定</button>
                {productionControl.control.productionEnabled&&(
                  <div className="cutover-observation">
                    <div className="cutover-number-grid">
                      {([
                        ["authenticationAttempts","認証試行"],["authenticationFailures","認証失敗"],["callableRequests","Functions要求"],["callableFailures","Functions失敗"],
                        ["p95LatencyMs","p95 ms"],["sheetWriteFailures","スプシ失敗"],["notificationFailures","通知失敗"],["queueBacklog","queue滞留"],
                        ["smokeFailures","smoke失敗"],["dataMismatchCount","データ差異"],["criticalIncidentCount","重大障害"],["monitoringProbeFailures","監視probe失敗"],
                      ] as Array<[Exclude<keyof CutoverObservationInput,"evidenceRefs">,string]>).map(([key,label])=><label key={key}>{label}<input type="number" min="0" value={cutoverObservation[key]} onChange={(event)=>setCutoverObservation(current=>({...current,[key]:Math.max(0,Number(event.target.value)||0)}))}/></label>)}
                    </div>
                    <label className="production-evidence">観測証跡（2件以上）<textarea value={cutoverObservation.evidenceRefs.join("\n")} onChange={(event)=>setCutoverObservation(current=>({...current,evidenceRefs:event.target.value.split("\n")}))}/></label>
                    <button onClick={recordCutoverObservation} disabled={cutoverBusy}>観測記録・自動判定</button>
                  </div>
                )}
                {productionCutover.gate&&<div className="cutover-gate-checks">{productionCutover.gate.checks.map(check=><span className={check.passed?"passed":check.severity==="rollback"?"rollback":"blocked"} key={check.key}>{check.passed?"✓":check.severity==="rollback"?"↩":"!"} {check.label}</span>)}</div>}
                <div className="cutover-actions">
                  {productionCutover.gate?.action==="rollback_required"&&<button className="danger" onClick={startCutoverRollback} disabled={cutoverBusy}>全体停止・切戻し開始</button>}
                  {productionCutover.gate?.action==="complete"&&<button onClick={completeCutover} disabled={cutoverBusy}>T＋24h完了を固定</button>}
                  {!productionControl.control.productionEnabled&&<button className="ghost" onClick={cancelCutover} disabled={cutoverBusy}>有効化前に中止</button>}
                  <button className="ghost" onClick={()=>loadProductionCutoverStatus(productionCutover.runId)} disabled={cutoverBusy}>指揮盤を再読込</button>
                </div>
              </>
            )}
            {productionCutover&&["completed","cancelled","rollback_started"].includes(productionCutover.status)&&<p className={`cutover-final ${productionCutover.status}`}>{productionCutover.status==="completed"?"本番切替完了を固定済み":productionCutover.status==="rollback_started"?"全体停止ロック作動・切戻し進行中":"本番有効化前に中止済み"}</p>}
          </div>
        )}
        {productionControl?.environment === "production" && (
          <Suspense fallback={<div className="acceptance-rollback-console">本番リリース指揮盤を読込中…</div>}><ProductionAcceptanceRollbackConsole onDownloadSetup={downloadProductionSetupTemplate} onCopySetup={copyProductionSetupCommand} onReloadReadiness={loadProductionDeploymentReadiness} readinessBusy={deploymentReadinessBusy} onDownloadDeployApproval={downloadProductionDeployApprovalTemplate} onCopyDeployCommands={copyProductionDeployCommands} onDownloadRequest={downloadProductionRollbackRequestTemplate} onCopyCommands={copyProductionAcceptanceRollbackCommands} evidenceStatus={productionEvidenceStatus} evidenceBusy={productionEvidenceBusy} live={firebaseConfigured} onImportEvidence={importProductionEvidencePackage} onRefreshEvidence={loadProductionReleaseEvidenceStatus} firebaseFunctions={functions} onEvidenceStatusChange={setProductionEvidenceStatus} onEvidenceBusyChange={setProductionEvidenceBusy} onMessage={setMessage}/></Suspense>
        )}
        {productionControl?.environment === "production" && (
          <div className="slo-panel">
            <div className="slo-head">
              <div><strong>本番SLO・自動インシデント管理</strong><small>30日エラーバジェットと1h・6h・24hバーンレートを5分間隔で再判定します。</small></div>
              <span className={`slo-health ${productionSlo?.snapshot?.evaluation?.health??"unobserved"}`}>{productionSlo?.snapshot?.evaluation?.severity??productionSlo?.snapshot?.evaluation?.health?.toUpperCase()??"未観測"}</span>
            </div>
            <div className="telemetry-panel">
              <div className="telemetry-head"><div><strong>Cloud Monitoring 実測生成・自動取込</strong><small>認証・Functions・スプシ・通知・queueから13指標を生成し、SLO・エラーバジェット・インシデントへ直結します。</small></div><span className={`telemetry-state ${telemetryStatus?.lastExportError||telemetryStatus?.lastError?"collection_error":telemetryStatus?.exporterStatus==="publishing"&&telemetryStatus?.status==="collecting"?"collecting":telemetryStatus?.status??"unconfigured"}`}>{telemetryStatus?.exporterStatus==="publishing"&&telemetryStatus?.status==="collecting"?"GENERATE → SLO":telemetryStatus?.lastExportError||telemetryStatus?.lastError?"ERROR":telemetryStatus?.status==="verified"?"VERIFIED":"未設定"}</span></div>
              <div className="telemetry-summary"><span><strong>{telemetryStatus?.projectId||"—"}</strong>Project</span><span><strong>{telemetryStatus?.enabled?"ON":"OFF"}</strong>自動生成</span><span><strong>{telemetryStatus?.lastExportedAt?new Date(telemetryStatus.lastExportedAt).toLocaleString("ja-JP"):"—"}</strong>最終生成</span><span><strong>{telemetryStatus?.lastCollectedAt?new Date(telemetryStatus.lastCollectedAt).toLocaleString("ja-JP"):"—"}</strong>最終取込</span><span><strong>{telemetryStatus?.lastObservationId?"13/13":"0/13"}</strong>企業分離指標</span></div>
              {(telemetryStatus?.lastExportError||telemetryStatus?.lastError)&&<p className="telemetry-error">{userMessage(telemetryStatus.lastExportError||telemetryStatus.lastError,"集計結果を更新できませんでした。")}</p>}
              <details className="telemetry-config">
                <summary>監視接続設定</summary>
                <div className="telemetry-project"><label>Cloud Project ID<input value={telemetryProjectId} disabled={!firebaseConfigured||telemetryBusy} onChange={event=>setTelemetryProjectId(event.target.value)}/></label><label className="telemetry-toggle"><input type="checkbox" checked={telemetryEnabled} disabled={!firebaseConfigured||telemetryBusy} onChange={event=>setTelemetryEnabled(event.target.checked)}/><span>5分ごとの自動取込</span></label></div>
                <div className="telemetry-metrics">{sloObservationFields.map(([key,label])=><label key={key}>{label}<input value={telemetryMetrics[key]} disabled={!firebaseConfigured||telemetryBusy} onChange={event=>setTelemetryMetrics(current=>({...current,[key]:event.target.value}))}/></label>)}</div>
                <div className="telemetry-actions"><button className="ghost" onClick={saveTelemetryConfig} disabled={telemetryBusy}>設定を保存</button><button onClick={publishTelemetryMetricsNow} disabled={telemetryBusy||!telemetryStatus?.enabled}>実測から13指標を生成</button><button className="ghost" onClick={probeTelemetry} disabled={telemetryBusy||!telemetryStatus?.configured}>企業分離を接続テスト</button><button className="ghost" onClick={collectTelemetryNow} disabled={telemetryBusy||!telemetryStatus?.enabled}>SLOへ今すぐ取込</button></div>
                {!firebaseConfigured&&<small className="demo-safe-note">デモ表示のため入力はロックされています。実環境ではProject IDとMetric typeを保存して接続テストします。</small>}
              </details>
            </div>
            {productionSlo?.snapshot?.evaluation&&(
              <>
                <div className="slo-summary">
                  <span><strong>{productionSlo.snapshot.evaluation.windowResults.find(item=>item.windowMinutes===43200)?.availabilityPercent??100}%</strong>30日可用性</span>
                  <span><strong>{productionSlo.snapshot.evaluation.errorBudgetRemainingPercent}%</strong>残エラーバジェット</span>
                  <span><strong>{productionSlo.snapshot.evaluation.observationAgeMinutes??"—"}分</strong>最終観測経過</span>
                  <span><strong>{productionSlo.snapshot.releaseId||"—"}</strong>監視Release</span>
                </div>
                <div className="slo-windows">
                  {productionSlo.snapshot.evaluation.windowResults.map(windowResult=><article key={windowResult.windowMinutes}><strong>{windowResult.windowMinutes===60?"1h":windowResult.windowMinutes===360?"6h":windowResult.windowMinutes===1440?"24h":"30d"}</strong><span>可用性 {windowResult.availabilityPercent}%</span><span>Burn ×{windowResult.burnRate}</span><small>{windowResult.failedRequests}/{windowResult.totalRequests} failure</small></article>)}
                </div>
                <div className="slo-signals">{productionSlo.snapshot.evaluation.signals.map(signal=><span className={signal.passed?"passed":`failed ${signal.severity?.toLowerCase()??""}`} key={signal.key}>{signal.passed?"✓":"!"} {signal.label}</span>)}</div>
              </>
            )}
            <details className="slo-policy" open={!productionSlo?.snapshot}>
              <summary>SLO基準</summary>
              <div className="slo-policy-grid">{sloPolicyFields.map(([key,label,step])=><label key={key}>{label}<input type="number" step={step} min="0" value={sloPolicy[key]} disabled={sloBusy||Boolean(productionSlo?.openIncident)} onChange={(event)=>setSloPolicy(current=>({...current,[key]:Number(event.target.value)||0}))}/></label>)}</div>
              <button className="ghost" onClick={saveSloPolicy} disabled={sloBusy||Boolean(productionSlo?.openIncident)}>SLO基準を保存</button>
              {productionSlo?.openIncident&&<small className="slo-policy-lock">インシデント中は基準変更を禁止しています。</small>}
            </details>
            {productionControl.control.activeApprovalPackageId&&(
              <div className="slo-observation">
                <strong>本番観測を集計</strong>
                <div className="slo-number-grid">{sloObservationFields.map(([key,label])=><label key={key}>{label}<input type="number" min="0" value={sloObservation[key]} onChange={(event)=>setSloObservation(current=>({...current,[key]:Math.max(0,Number(event.target.value)||0)}))}/></label>)}</div>
                <label className="production-evidence">観測証跡（2件以上）<textarea value={sloObservation.evidenceRefs.join("\n")} onChange={(event)=>setSloObservation(current=>({...current,evidenceRefs:event.target.value.split("\n")}))}/></label>
                <button onClick={recordSloObservation} disabled={sloBusy}>観測・SLO・インシデントを自動判定</button>
              </div>
            )}
            {productionSlo?.openIncident&&(
              <div className={`incident-box ${productionSlo.openIncident.currentSeverity.toLowerCase()}`}>
                <div className="incident-title"><div><strong>{productionSlo.openIncident.incidentNumber} / {productionSlo.openIncident.currentSeverity}</strong><span>{productionSlo.openIncident.title}</span></div><span>{productionSlo.openIncident.status}</span></div>
                <div className="incident-metrics"><span>最高 {productionSlo.openIncident.highestSeverity}</span><span>更新 {productionSlo.openIncident.updateCount}回</span><span>正常 {productionSlo.openIncident.recoveryHealthyRuns}/{sloPolicy.requiredHealthyRunsForRecovery}</span><span>担当 {productionSlo.openIncident.ownerName||"未割当"}</span></div>
                {!productionSlo.openIncident.acknowledgedAt&&<div className="incident-ack"><input value={incidentOwner} onChange={(event)=>setIncidentOwner(event.target.value)} placeholder="担当者名"/><textarea value={incidentNote} onChange={(event)=>setIncidentNote(event.target.value)} placeholder="初動メモ（10文字以上）"/><button onClick={acknowledgeIncident} disabled={sloBusy}>担当・初動を固定</button></div>}
                {productionSlo.openIncident.status==="recovery_pending"&&<div className="incident-resolution"><label>原因<textarea value={incidentRootCause} onChange={(event)=>setIncidentRootCause(event.target.value)} placeholder="20文字以上"/></label><label>復旧内容<textarea value={incidentResolution} onChange={(event)=>setIncidentResolution(event.target.value)} placeholder="20文字以上"/></label><label>再発防止<textarea value={incidentPrevention} onChange={(event)=>setIncidentPrevention(event.target.value)} placeholder="20文字以上"/></label><label>解決証跡（2件以上）<textarea value={incidentEvidence} onChange={(event)=>setIncidentEvidence(event.target.value)}/></label><button onClick={resolveIncident} disabled={sloBusy}>インシデント解決を固定</button></div>}
              </div>
            )}
            {!!productionSlo?.recentIncidents.length&&<div className="incident-history"><strong>直近インシデント</strong>{productionSlo.recentIncidents.slice(0,5).map(incident=><span key={incident.incidentId}><b>{incident.incidentNumber}</b>{incident.highestSeverity} / {incident.status}</span>)}</div>}
            <div className="slo-actions"><button className="ghost" onClick={()=>loadProductionSloDashboard()} disabled={sloBusy}>SLOを再読込</button><small>SEV1・SEV2は夜間も即時Push、正常3回で復旧確認へ移行</small></div>
          </div>
        )}
        {productionControl?.environment === "production" && deploymentReadiness&&(
          <div className={`deployment-readiness-panel ${deploymentReadiness.ready?"ready":"blocked"}`}>
            <div className="deployment-readiness-head">
              <div><strong>本番運用・デプロイ自動診断</strong><small>実行環境、承認Release、13指標、企業分離、生成・取込鮮度を一括検査します。</small></div>
              <span>{deploymentReadiness.ready?"15/15 READY":`${deploymentReadiness.blockers.length} BLOCKED`}</span>
            </div>
            <div className="deployment-readiness-summary"><span><strong>{deploymentReadiness.environment}</strong>環境</span><span><strong>{deploymentReadiness.runtimeProjectId||"—"}</strong>実行Project</span><span><strong>{deploymentReadiness.exportAgeMinutes??"—"}分</strong>指標生成経過</span><span><strong>{deploymentReadiness.collectAgeMinutes??"—"}分</strong>SLO取込経過</span><span><strong>{deploymentReadiness.releaseApprovalPackageId||"—"}</strong>承認Package</span></div>
            <div className="deployment-readiness-checks">{deploymentReadiness.checks.map(check=><span className={check.passed?"passed":"failed"} key={check.key}>{check.passed?"✓":"!"} {check.label}<small>{String(check.actual)} / {check.required}</small></span>)}</div>
            <div className="deployment-readiness-actions"><button className="ghost" onClick={()=>loadProductionDeploymentReadiness()} disabled={deploymentReadinessBusy}>{deploymentReadinessBusy?"診断中…":"12項目を再診断"}</button><small>fingerprint {deploymentReadiness.fingerprint.slice(0,12)}</small></div>
          </div>
        )}
        <div className="kill-switch-box">
          <div><strong>全体停止スイッチ</strong><small>本番処理・通知・スプシ書込・招待を停止。作動後はアプリから解除できません。</small></div>
          <textarea value={productionKillReason} onChange={(event)=>setProductionKillReason(event.target.value)} placeholder="停止理由（10文字以上）" disabled={productionControl?.control.emergencyLock} />
          <button className="danger kill-switch" onClick={activateKillSwitch} disabled={productionBusy||productionControl?.control.emergencyLock}>全体停止を作動</button>
        </div>
        <div className="production-actions"><button className="ghost" onClick={()=>loadProductionControlStatus()} disabled={productionBusy}>状態を再読込</button><small>環境：{productionControl?.environment??"demo"} / generation {productionControl?.control.generation??0}</small></div>
      </section></WorkspacePanel>
      <WorkspacePanel view="notifications" activeView={workspaceView} visitedViews={visitedViews} group="operations" active={workspace} visited={visitedWorkspaces} ready={operationsPanelReady("notifications")}><section className="panel push-panel">
        <div className="sync-head">
          <div>
            <h2>管理者プッシュ通知</h2>
            <p>応募、遅延、未提出、再提出、送信エラーをこの端末で受け取ります。</p>
          </div>
          <span className={pushEnabled ? "push-status enabled" : "push-status"}>
            {pushEnabled ? "通知ON" : currentPushPermission() === "denied" ? "端末で拒否中" : "通知OFF"}
          </span>
        </div>
        <div className="sync-actions">
          {!pushEnabled ? (
            <button onClick={enablePush} disabled={pushBusy}>通知を有効にする</button>
          ) : (
            <>
              <button className="ghost" onClick={testPush} disabled={pushBusy}>通知テスト</button>
              <button className="ghost" onClick={disablePush} disabled={pushBusy}>この端末の通知をOFF</button>
            </>
          )}
        </div>
      </section></WorkspacePanel>

<WorkspacePanel view="readiness" activeView={workspaceView} visitedViews={visitedViews} group="operations" active={workspace} visited={visitedWorkspaces} ready={operationsPanelReady("readiness")}><section className="panel pilot-panel">
  <div className="sync-head">
    <div>
      <h2>本番導入チェック</h2>
      <p>設定を一気にONにせず、読取・案件ID・数式・入力規則・行追加を順番に確認します。</p>
    </div>
    <span className={pilotReadiness.ready ? "pilot-status ready" : "pilot-status"}>
      {pilotReadiness.ready ? "導入可能" : "検証中"}
    </span>
  </div>
  <div className="pilot-progress">
    <div style={{width:`${pilotReadiness.checks.length ? Math.round(pilotReadiness.checks.filter((check)=>check.ok).length / pilotReadiness.checks.length * 100) : 0}%`}} />
  </div>
  <div className="pilot-checks">
    {pilotReadiness.checks.map((check)=>(
      <article key={check.key} className={check.ok ? "pilot-ok" : "pilot-wait"}>
        <span>{check.ok ? "✓" : "…"}</span>
        <strong>{check.label}</strong>
      </article>
    ))}
    {!pilotReadiness.checks.length && <div className="empty-inline">チェック状態を読み込んでください。</div>}
  </div>
  <div className="pilot-actions">
    <label>検査する月
      <input type="date" value={jobForm.workDate} onChange={(event)=>updateJobForm("workDate",event.target.value)} />
    </label>
    <label>追加予定行
      <input type="number" min="1" max="20" value={jobForm.slots} onChange={(event)=>updateJobForm("slots",event.target.value)} />
    </label>
    <button className="ghost" onClick={()=>loadPilotReadiness()} disabled={pilotBusy}>
      状態を更新
    </button>
    <button onClick={previewRowCreation} disabled={pilotBusy}>
      {pilotBusy ? "検査中…" : "行追加を事前検査"}
    </button>
  </div>
  {pilotPreview && (
    <div className={pilotPreview.ready ? "pilot-preview passed" : "pilot-preview failed"}>
      <strong>{pilotPreview.ready ? "事前検査 合格" : "事前検査 要確認"}</strong>
      <div>
        {pilotPreview.sheetName}タブ / 雛形行 {pilotPreview.templateRow} /
        追加予定 {pilotPreview.insertedRows[0]}～{pilotPreview.insertedRows[pilotPreview.insertedRows.length-1]}行
      </div>
      {!!pilotPreview.formulaColumns.length && <small>数式検査：{pilotPreview.formulaColumns.join("・")}</small>}
      {pilotPreview.errors.map((error)=><p key={error} className="pilot-error">{error}</p>)}
      {pilotPreview.warnings.map((warning)=><p key={warning} className="pilot-warning">{warning}</p>)}
    </div>
  )}
  {(pilotReadiness.blockedCount>0 || pilotReadiness.deadLetterCount>0) && (
    <div className="locked-note">
      停止中 {pilotReadiness.blockedCount}件 / 手動確認 {pilotReadiness.deadLetterCount}件。
      本番ONの前にすべて解消してください。
    </div>
  )}
</section></WorkspacePanel>

      {window.location.pathname.startsWith("/admin/jobs/")&&<PanelBoundary><Suspense fallback={null}><AdminJobNotification ready={adminSessionReady} active={workspace==="overview"} user={user} jobs={jobs} onOpen={job=>{if(!loadJobEdit(job))return false;setJobs(current=>[job,...current.filter(item=>item.id!==job.id)]);setQueryText("");setJobListFilter("all");setJobPage(0);openWorkspace("jobs","edit");}}/></Suspense></PanelBoundary>}
      <WorkspacePanel view="analytics" activeView={workspaceView} visitedViews={visitedViews} group="overview" active={workspace} visited={visitedWorkspaces} ready={true}><section className="panel analytics-panel">
        <div className="section-heading">
          <div>
            <h2>経営ダッシュボード</h2>
            <p>総依頼・実施・予定・キャンセルと、シフト表の請求・支払から概算粗利を集計します。</p>
          </div>
          <div className="month-controls">
            <input type="month" aria-label="集計する年月" value={dashboardMonth} onChange={(event)=>{dashboardVersionRef.current++;dashboardMonthRef.current=event.target.value;setDashboardMonth(event.target.value);setDashboard(null);setDashboardBusy(false);setDashboardError("");}} />
            <button className="ghost" onClick={()=>loadDashboard(dashboardMonth)} disabled={dashboardBusy}>{dashboardBusy?"集計中…":"再集計"}</button>
          </div>
        </div>
        {dashboardError&&<p role="alert">{userMessage(dashboardError,"集計を表示できません。時間をおいて再度お試しください。")}</p>}
        {monthly?<><p className="analytics-note">集計対象：{monthly.month}</p><div className="analytics-counts">
          <article><small>総案件</small><strong>{monthly.counts.totalRequests}件</strong></article>
          <article><small>実施</small><strong>{monthly.counts.implemented}件</strong></article>
          <article><small>今後予定</small><strong>{monthly.counts.scheduled}件</strong></article>
          <article><small>キャンセル</small><strong>{monthly.counts.cancelled}件</strong></article>
          <article><small>実施率</small><strong>{percent(monthly.counts.executionRate)}</strong></article>
        </div>
        <div className="finance-cards">
          <article><small>請求概算</small><strong>{yen(monthly.finance.bookedInvoice)}</strong></article>
          <article><small>支払概算</small><strong>{yen(monthly.finance.bookedPayment)}</strong></article>
          <article><small>粗利概算</small><strong>{yen(monthly.finance.bookedGrossProfit)}</strong></article>
          <article><small>粗利率</small><strong>{percent(monthly.finance.bookedGrossMargin)}</strong></article>
        </div>
        <div className="analytics-split">
          <div>
            <h3>キャンセル理由</h3>
            <div className="rank-list">
              {monthly.cancellationReasons.map((item)=><div key={item.name}><span>{item.name}</span><strong>{item.count}件</strong></div>)}
              {!monthly.cancellationReasons.length && <div className="empty-inline">キャンセルはありません。</div>}
            </div>
          </div>
          <div>
            <h3>クライアント別</h3>
            <div className="mini-table-wrap">
              <table><thead><tr><th>クライアント</th><th>件数</th><th>請求</th><th>粗利</th><th>取消</th></tr></thead>
              <tbody>{monthly.clients.slice(0,8).map((item)=><tr key={item.name}><td>{item.name}</td><td>{item.count}</td><td>{yen(item.invoice)}</td><td>{yen(item.grossProfit)}</td><td>{item.cancelled}</td></tr>)}</tbody></table>
            </div>
          </div>
        </div>
        </>:<p role="status">{dashboardBusy?"選択した月を集計しています…":"この月は未集計です。年月を選択して「再集計」を押してください。"}</p>}
        <p className="analytics-note">概算です。S～Z合計、AK～AN、AW～AYを請求側、ARまたはBBを支払側として集計し、税・源泉等は含みません。</p>
      </section></WorkspacePanel>

      <WorkspacePanel view="home" activeView={workspaceView} visitedViews={visitedViews} group="overview" active={workspace} visited={visitedWorkspaces} ready={true}><details className="desk-card desk-month desk-figures"><summary>案件数・スタッフ数などを見る</summary><section className="kpis">
        <article><small>読込済みの案件</small><strong>{jobs.length}件</strong></article>
        <article><small>事前連絡 未確認</small><strong>{unresolved}件</strong></article>
        <article><small>{dashboardMonth}売上（概算）</small><strong>{monthly?yen(monthly.finance.bookedInvoice):"集計待ち"}</strong></article>
        <article><small>粗利率（概算）</small><strong>{monthly?percent(monthly.finance.bookedGrossMargin):"集計待ち"}</strong></article>
        <article><small>現役スタッフ</small><strong>{staff.filter((profile) => profile.active !== false).length}名</strong></article>
        <article><small>シフト表への反映の記録</small><strong>{sheetIssues.length}件</strong></article>
      </section></details></WorkspacePanel>

      <WorkspacePanel view="issues" activeView={workspaceView} visitedViews={visitedViews} group="overview" active={workspace} visited={visitedWorkspaces} ready={true}><Suspense fallback={<p role="status">書込エラーを読込中…</p>}><AdminSheetIssuePanel sheetIssues={sheetIssues} issuesBusy={issuesBusy} operationKeys={operationKeys} loadSheetIssues={loadSheetIssues} manualNextCursor={manualIssuesNextCursor} loadMoreManualIssues={()=>loadSheetIssues(undefined,false,manualIssuesNextCursor??undefined)} retrySheetIssue={retrySheetIssue} acknowledgeSheetIssue={acknowledgeSheetIssue} selectMonthlyTransfer={selectMonthlyTransfer}/></Suspense></WorkspacePanel>



      <WorkspacePanel view="staff-sync" activeView={workspaceView} visitedViews={visitedViews} group="operations" active={workspace} visited={visitedWorkspaces} ready={operationsPanelReady("staff-sync")}><section className="panel sync-panel">
        <div className="sync-head">
          <div>
            <h2>名簿の内容を確認</h2>
            <p>「マスタ」と「東北」を読み込み、同じ氏名のメールアドレスをひとり分にまとめます。「抹消」は読み込みません。</p>
          </div>
          <strong>{staffSyncSummary}</strong>
        </div>
        <div className="sync-actions">
          <button className="ghost" onClick={previewStaffSync} disabled={staffSyncBusy}>
            {staffSyncBusy ? "処理中…" : "取り込む前に内容を見る"}
          </button>
          <button onClick={runStaffSync} disabled={staffSyncBusy}>
            名簿をアプリに反映する
          </button>
        </div>
      </section></WorkspacePanel>


<WorkspacePanel view="receive" activeView={workspaceView} visitedViews={visitedViews} group="jobs" active={workspace} visited={visitedWorkspaces} ready={true}><Suspense fallback={<p>受信候補を準備中…</p>}><CaseMailIntakeEntry onCreated={()=>void refreshAdminJobs()} onReviewJob={(id,action)=>{const job=jobs.find(item=>item.id===id);if(!job){setMessage("案件一覧を更新して対象案件を確認してください。");return;}if(action==="edit")loadJobEdit(job);else {openWorkspace("jobs");prepareCancellation(job);}}}/></Suspense></WorkspacePanel>

<WorkspacePanel view="create" activeView={workspaceView} visitedViews={visitedViews} group="jobs" active={workspace} visited={visitedWorkspaces} ready={true}><Suspense fallback={null}><NativeCreationRecovery/></Suspense><section className="panel job-create-panel">
  <div className="section-heading">
    <div>
      <h2>案件を追加</h2>
      <p>募集人数分の案件を作成します。シフト表に行を追加できない設定のときは、下書きに保存します。</p>
    </div>
    <strong>{jobForm.slots}名分</strong>
  </div>
  <div className="job-form-grid">
    <label>実施日<input type="date" value={jobForm.workDate} onChange={(e)=>updateJobForm("workDate",e.target.value)} /></label>
    <label>クライアント<input value={jobForm.clientName} onChange={(e)=>updateJobForm("clientName",e.target.value)} /></label>
    <label>店舗<input value={jobForm.storeName} onChange={(e)=>updateJobForm("storeName",e.target.value)} /></label>
    <Suspense fallback={null}><StoreLocationFields
      address={jobForm.storeAddress}
      nearestStation={jobForm.storeNearestStation}
      onAddressChange={(value)=>updateJobForm("storeAddress",value)}
      onNearestStationChange={(value)=>updateJobForm("storeNearestStation",value)}
    /></Suspense>
    <label>メーカー<input value={jobForm.makerName} onChange={(e)=>updateJobForm("makerName",e.target.value)} /></label>
    <label>メニュー<input value={jobForm.menuName} onChange={(e)=>updateJobForm("menuName",e.target.value)} /></label>
    <label>入店時間<input value={jobForm.entryTime} onChange={(e)=>updateJobForm("entryTime",e.target.value)} /></label>
    <label>実施時間<input value={jobForm.workTime} onChange={(e)=>updateJobForm("workTime",e.target.value)} /></label>
    <label>外注名<input value={jobForm.subcontractorName} onChange={(e)=>updateJobForm("subcontractorName",e.target.value)} /></label>
    <label>募集人数<input type="number" min="1" max="20" value={jobForm.slots} onChange={(e)=>updateJobForm("slots",e.target.value)} /></label>
    <label>基本単価<input inputMode="numeric" value={jobForm.basePay} onChange={(e)=>updateJobForm("basePay",e.target.value)} /></label>
    <label>公開方法<select value={jobForm.publicationMode} onChange={(e)=>updateJobForm("publicationMode",e.target.value as JobForm["publicationMode"])}><option value="draft">下書き</option><option value="immediate">すぐ募集</option><option value="scheduled">公開予約</option></select></label>
    {jobForm.publicationMode==="scheduled" && <label>公開日時<input type="datetime-local" value={jobForm.publishAt} onChange={(e)=>updateJobForm("publishAt",e.target.value)} /></label>}
  </div>
  <div className="locked-note">📍 住所と最寄駅はアプリで管理し、スタッフ画面の地図・公共交通経路に自動反映します。
  </div>
  <div className="sync-actions"><button onClick={createJobGroup} disabled={jobCreateBusy}>{jobCreateBusy?"作成中…":"案件を作成"}</button></div>
</section></WorkspacePanel>

<WorkspacePanel view="export" activeView={workspaceView} visitedViews={visitedViews} group="jobs" active={workspace} visited={visitedWorkspaces} ready={true}><section className="panel export-panel">
  <div className="section-heading">
    <div><h2>メーカー・クライアント別資料</h2><p>期間と対象を選び、案件・請求・支払・粗利のCSVを出力します。案件リスト連携の請求・支払が未確認の場合は出力を保留します。</p></div>
  </div>
  <div className="export-controls">
    <label>開始<input type="date" value={exportFrom} onChange={(e)=>setExportFrom(e.target.value)} /></label>
    <label>終了<input type="date" value={exportThrough} onChange={(e)=>setExportThrough(e.target.value)} /></label>
    <label>分類<select value={exportGroupBy} onChange={(e)=>setExportGroupBy(e.target.value as "client"|"maker")}><option value="client">クライアント</option><option value="maker">メーカー</option></select></label>
    <label>対象名<input value={exportName} onChange={(e)=>setExportName(e.target.value)} placeholder="空欄なら全件" /></label>
    <label className="check-line"><input type="checkbox" checked={exportIncludeCancelled} onChange={(e)=>setExportIncludeCancelled(e.target.checked)} />キャンセルを含む</label>
    <button onClick={exportJobs} disabled={exportBusy}>{exportBusy?"作成中…":"CSVを出力"}</button>
  </div>
</section></WorkspacePanel>

      <WorkspacePanel view="list" activeView={workspaceView} visitedViews={visitedViews} group="jobs" active={workspace} visited={visitedWorkspaces} ready={true}><section className="panel job-directory">
        <h2 className="directory-title">案件一覧</h2>{directoryNotice}
        <Suspense fallback={<p role="status">募集文の作成を準備中…</p>}><RecruitmentDraftPanel jobs={jobs.filter(job=>!ownerPublicationPending(job))} functions={functions} demo={!firebaseConfigured} entryOpen={recruitmentMailEntry}/></Suspense>
        <Suspense fallback={<p>検索を準備中…</p>}><AdminJobSearchControls incomplete={directoryIncomplete} queryText={queryText} jobListFilter={jobListFilter} total={jobs.length} count={filtered.length} page={jobPageView.page} onQuery={value=>{setQueryText(value);setJobPage(0);}} onFilter={value=>{setJobListFilter(value);setJobPage(0);}} onClear={()=>{setQueryText("");setJobListFilter("all");setJobPage(0);}}/></Suspense>
        <div className="table-wrap">
          <table className="job-directory-table" aria-label="案件の検索結果">
            <thead><tr><th>日付</th><th>スタッフ</th><th>店舗・メーカー</th><th>状態</th><th>報告書</th><th>募集</th><th>操作</th></tr></thead>
            <tbody>
              {jobPageView.rows.map((job) => (
                <tr key={job.id} className={isCancelledJob(job) ? "cancelled" : ""}>
                  <td data-column="勤務日">{job.workDate}</td>
                  <td data-column="担当">{job.assignedStaffName || "担当未定"}</td>
                  <td><strong className="job-store-name">{job.storeName}</strong><small className="job-maker-name">{job.makerName}</small></td>
                  <td data-column="状況">{isCancelledJob(job)?jobReadinessLabel(job):ownerPublicationStatus(job)||jobReadinessLabel(job)}</td>
                  <td data-column="報告書"><span className="report-state" data-complete={job.submissionStatus?.report?.completed===true&&job.submissionStatus?.report?.deadlineReviewRequired!==true&&!isCancelledJob(job)&&job.status==="assigned"}>{reportCompletionLabel(job)}</span></td>
                  <td data-column="募集">{!isCancelledJob(job)&&ownerPublicationPending(job) ? <span className="mini-tag muted-tag">原本の公開確認待ち</span> : job.status==="assigned" ? <span className="mini-tag muted-tag">応募受付終了</span> : job.publishable&&job.status==="open"&&!job.cancelled ? <span className="mini-tag">募集中</span> : <span className="mini-tag muted-tag">非公開</span>}</td>
                  <td><div className="job-row-actions">
                    <button className="ghost compact" onClick={()=>loadJobEdit(job)}>編集</button>
                    <button className="ghost compact" disabled={resubmissionBusy} onClick={()=>openReportReview(job)}>報告書を確認</button>
                    <details className="job-more-actions"><summary>その他の操作</summary><div>
                    <button className="ghost compact" onClick={()=>duplicateJob(job)}>複製</button>
                    {ownerPublicationPending(job) && <button className="ghost compact" onClick={()=>changePublication(job,"stop")}>原本反映依頼を取り下げ</button>}
                    {!isCancelledJob(job) && !job.assignedStaffId && (
                      ownerPublicationPending(job)
                        ? <button className="ghost compact" onClick={()=>changePublication(job,"publish")}>原本の公開結果を確認</button>
                        : job.publishable
                        ? <><button className="ghost compact" onClick={()=>changePublication(job,"stop")}>募集停止</button>{job.caseListSource && <button className="ghost compact" onClick={()=>changePublication(job,"publish")}>募集条件を再確認</button>}</>
                        : <button className="ghost compact" onClick={()=>changePublication(job,"publish")}>{job.mailIntake?"募集内容を確認":"募集開始"}</button>
                    )}
                    {job.status==="assigned" && !job.applicationAdminConfirmed && <button className="ghost compact" disabled={operationKeys.includes("job:"+job.id)||job.cancelled||job.sourceMissing||job.assignmentUnresolved||job.mailIntakeReviewRequired||(Boolean(job.mailIntake)&&job.pendingSourceWrite)||!job.assignedStaffId} onClick={()=>confirmJobApplication(job)}>応募確認</button>}
                    {job.applicationAdminConfirmed && !job.cancelled && job.status==="assigned" && <span className="mini-tag">管理者確認済み</span>}
                    <button className="ghost compact" onClick={()=>loadExpenseReview(job.id,true)}>経費</button>
                    <button className="ghost compact" onClick={()=>openJobSheet(job)}>シフト表を開く</button>
                    {isCancelledJob(job) ? (
                      <button className="ghost compact" onClick={() => restoreCancellation(job)} disabled={cancellationBusy}>復帰</button>
                    ) : (
                      <button className="danger compact" onClick={() => prepareCancellation(job)}>取消</button>
                    )}
                    </div></details>
                  </div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Suspense fallback={null}><AdminJobPagingControls hasMoreJobs={hasMoreJobs} jobDirectoryBusy={jobDirectoryBusy} firebaseConfigured={firebaseConfigured} total={jobs.length} jobDirectoryMessage={jobDirectoryMessage?userMessage(jobDirectoryMessage,"続きを読み込めませんでした。もう一度お試しください。"):""} page={jobPageView.page} pageCount={jobPageView.pageCount} onMore={()=>void loadMoreAdminJobs()} onRefresh={()=>void refreshAdminJobs()} onPage={page=>{setJobPage(page);document.getElementById("job-search-results")?.focus();}}/></Suspense>
      </section></WorkspacePanel>


<WorkspacePanel view="edit" activeView={workspaceView} visitedViews={visitedViews} group="jobs" active={workspace} visited={visitedWorkspaces} ready={true}><Suspense fallback={null}><JobSafeEditPanel
  jobs={jobs}
  staff={staff}
  jobEditId={jobEditId}
  revision={jobEditRevision}
  values={jobEdit}
  busy={jobEditBusy}
  dirty={jobEditDirty}
  invoiceLabels={invoiceLabels}
  staffPayLabels={staffPayLabels}
  onSelectJob={(jobId)=>{const job=jobs.find((item)=>item.id===jobId);if(job)loadJobEdit(job);}}
  onUpdate={(key,value)=>updateJobEdit(key as keyof JobEditForm,value)}
  onSave={saveJobEdit}
/></Suspense></WorkspacePanel>

      <WorkspacePanel view="cancel" activeView={workspaceView} visitedViews={visitedViews} group="jobs" active={workspace} visited={visitedWorkspaces} ready={true}><section className="panel cancellation-panel" id="cancellation-management">
        <div className="section-heading">
          <div>
            <h2>案件キャンセル管理</h2>
            <p>行を削除せず、理由・請求・スタッフ支払の扱いを残します。解除時は同日重複を再確認します。</p>
          </div>
          <span className="mini-tag">キャンセル {jobs.filter(isCancelledJob).length}件</span>
        </div>
        <div className="cancellation-grid">
          <label>対象案件
            <select value={cancellationJobId} onChange={(event)=>setCancellationJobId(event.target.value)}>
              {jobs.filter((job)=>!isCancelledJob(job)).map((job)=><option value={job.id} key={job.id}>{job.workDate} {job.storeName} {job.assignedStaffName ?? "募集中"}</option>)}
            </select>
          </label>
          <label>キャンセル理由
            <select value={cancellationReasonCategory} onChange={(event)=>setCancellationReasonCategory(event.target.value)}>
              <option value="maker">メーカー都合</option>
              <option value="client">クライアント都合</option>
              <option value="already_staffed">他社で手配済み</option>
              <option value="store">店舗都合</option>
              <option value="weather">天候・災害</option>
              <option value="other">その他</option>
            </select>
          </label>
          <label>金銭処理
            <select value={cancellationTreatment} onChange={(event)=>setCancellationTreatment(event.target.value)}>
              <option value="invoice_and_pay">請求あり・支払あり</option>
              <option value="invoice_only">請求あり・支払なし</option>
              <option value="pay_only">請求なし・支払あり</option>
              <option value="neither">請求なし・支払なし</option>
            </select>
          </label>
          <label className="cancellation-note">補足
            <textarea value={cancellationNote} onChange={(event)=>setCancellationNote(event.target.value)} placeholder="必要な場合だけ入力" />
          </label>
        </div>
        {cancellationTarget && <div className="cancellation-preview"><strong>{cancellationTarget.workDate} {cancellationTarget.storeName}</strong><span>{cancellationTarget.assignedStaffName ?? "未手配"}</span></div>}
        <div className="sync-actions">
          <button className="danger" onClick={submitCancellation} disabled={cancellationBusy || !cancellationJobId}>キャンセルとして記録</button>
        </div>
        {!!jobs.filter(isCancelledJob).length && (
          <div className="cancelled-list">
            {jobs.filter(isCancelledJob).map((job)=><article key={job.id}>
              <div><strong>{job.workDate} {job.storeName}</strong><small>{job.cancellationReason || "キャンセル"} / {job.assignedStaffName || "未手配"}</small></div>
              <button className="ghost compact" onClick={()=>restoreCancellation(job)} disabled={cancellationBusy}>キャンセル解除</button>
            </article>)}
          </div>
        )}
      </section></WorkspacePanel>

      <WorkspacePanel view="expenses" activeView={workspaceView} visitedViews={visitedViews} group="submissions" active={workspace} visited={visitedWorkspaces} ready={true}><Suspense fallback={<p role="status">経費画面を読み込んでいます…</p>}><AdminExpensePanel openReport={id=>{const job=jobs.find(job=>job.id===id);if(job)openReportReview(job);}} focusRequest={expenseFocusRequest} active={workspace==="submissions"&&workspaceView==="expenses"} jobs={jobs} expenseJobId={expenseJobId} expenseValues={expenseValues} expenseNote={expenseNote} expenseStatus={expenseStatus} expenseBusy={expenseBusy} expenseReady={expenseReady} expenseHoldReason={expenseReadyRef.current?.holdReason} expenseCompletionHoldReason={expenseReadyRef.current?.completionHoldReason} loadExpenseReview={loadExpenseReview} lookupExpenseOperation={firebaseConfigured&&adminSessionReady&&adminAuthorized?lookupExpenseOperation:undefined} saveExpenseDraft={saveExpenseDraft} completeExpense={completeExpense} setExpenseValues={setExpenseValues} setExpenseNote={setExpenseNote} openSheet={()=>{const job=jobs.find(item=>item.id===expenseJobId);if(job)void openJobSheet(job);}}/></Suspense></WorkspacePanel>

      <WorkspacePanel view="weekly" activeView={workspaceView} visitedViews={visitedViews} group="submissions" active={workspace} visited={visitedWorkspaces} ready={true}>
        {directoryNotice}
        <Suspense fallback={<p role="status">週ごとの提出状況を読み込んでいます…</p>}><WeeklyCollection key={user?.uid} jobs={jobs} ready={!firebaseConfigured||directoryState==="ready"} busy={resubmissionBusy||netPrintBusy||timelineBusy} open={openWeeklyReview}/></Suspense>
      </WorkspacePanel>
      <WorkspacePanel view="review" activeView={workspaceView} visitedViews={visitedViews} group="submissions" active={workspace} visited={visitedWorkspaces} ready={true}><section className="panel" ref={reviewPanelRef} tabIndex={-1} aria-labelledby="submission-materials-heading">
        <div className="section-heading">
          <div>
            <h2 id="submission-materials-heading">提出先の案件</h2>
            <p>案件を選んだら、下の「報告書」か「売場写真」を押してください。</p>
          </div>
          <div className="review-picker">
            {directoryNotice}
            <label>日付・店舗・スタッフ名で探す
              <input type="search" value={reviewSearch} onChange={event=>setReviewSearch(event.target.value)} placeholder="例　12/15 花野" />
            </label>
            <label>確認する案件{directoryIncomplete?null:<>（{reviewMatches.length}件）</>}
              <select aria-label="資料・再提出の対象案件" disabled={resubmissionBusy||netPrintBusy} value={selectedAdminJobId} onChange={event=>{if(selectAdminJob(event.target.value))setReviewSearch("");}}>
                {!selectedAdminJobId&&<option value="" disabled>案件を選んでください</option>}
                {selectedAdminJobId&&!reviewMatches.some(job=>job.id===selectedAdminJobId)&&<option value={selectedAdminJobId} disabled>{directoryIncomplete?"すべての案件を確認できていません":"選択中の案件は検索結果にありません"}</option>}
                {reviewMatches.map(job=><option key={job.id} value={job.id}>{job.workDate}　{job.storeName}　{job.assignedStaffName||"担当未定"}　{job.makerName}</option>)}
              </select>
            </label>
            {visibleReviewJob&&<div className="review-current" role="status"><strong>選択中</strong>　{visibleReviewJob.workDate}　{visibleReviewJob.storeName}　{visibleReviewJob.assignedStaffName||"担当未定"}　{visibleReviewJob.makerName}</div>}
            {reviewSearch&&<button type="button" className="ghost" onClick={()=>setReviewSearch("")}>絞り込みを解除</button>}
            {reviewSearch&&(!directoryIncomplete||reviewMatches.length>0)&&<p role="status">{reviewMatches.length?"案件を選ぶと、下の履歴が切り替わります。":"該当する案件がありません。名前や日付を短くしてみてください。"}</p>}
          </div>
        </div>
        {selectedAdminJobId&&reviewMatches.some(job=>job.id===selectedAdminJobId)?<>
        <details className="print-settings"><summary>ネットプリント番号の確認・変更</summary>
          {!printKnown&&<p className="directory-notice" role="alert">保存済みの番号を確認できません。案件一覧を更新してください。</p>}
          {printKnown&&directoryIncomplete&&printChanged&&<p className="directory-notice" role="status">最新の番号を確認できるまで、入力した番号は保存できません。</p>}
          {printKnown&&!directoryIncomplete&&printConflict&&<div className="directory-notice" role="alert">保存済みの番号が変わりました。最新の番号を確認してください。{" "}
            <button type="button" className="ghost" onClick={()=>setPrintDraft(null)}>入力を破棄して最新の番号を表示</button></div>}
        <div className="netprint-inputs">
          {printInputValues.map((value,index)=>(
            <input key={index} value={value} disabled={netPrintBusy||!printKnown||printConflict}
              aria-label={"ネットプリント番号"+(index+1)} placeholder={"番号"+(index+1)}
              onChange={event=>setPrintDraft({user,jobId:selectedAdminJobId,original:savedPrintKey,
                values:printInputValues.map((item,i)=>i===index?event.target.value:item)})} />
          ))}
          <button onClick={directoryIncomplete?undefined:saveNetPrint} disabled={directoryIncomplete||netPrintBusy||!netPrintNumbers} aria-busy={netPrintBusy}>{netPrintBusy?"保存中…":"番号を保存してスタッフに知らせる"}</button>
        </div>
        </details>
        <div className="review-switch" role="group" aria-label="確認する提出物">
          <button type="button" className="ghost" aria-pressed={resubmitType==="report"} disabled={resubmissionBusy||netPrintBusy} onClick={()=>changeReviewType("report")}>報告書</button>
          <button type="button" className="ghost" aria-pressed={resubmitType==="sales_floor"} disabled={resubmissionBusy||netPrintBusy} onClick={()=>changeReviewType("sales_floor")}>売場写真</button>
        </div>
        <h3>{resubmitType==="report"?"報告書":"売場写真"}の提出履歴</h3>
        <p>撮り直しをお願いするときは、対象のファイルを選びます。</p>
        <Suspense fallback={<p role="status">提出履歴の表示を準備中…</p>}><AdminSubmissionTimeline resubmitType={resubmitType} timelineReady={timelineReady} timelineBusy={timelineBusy} timelineStatus={timelineStatus} submissionTimeline={submissionTimeline} selectedSourceFile={selectedSourceFile} resubmissionBusy={resubmissionBusy} setSelectedSourceFile={setSelectedSourceFile} loadSubmissionTimeline={preview=>loadSubmissionTimeline(preview,selectedSourceFile)}/></Suspense>
        <h3 className="request-heading">再提出をお願いする理由</h3>
        <div className="resubmit-options">

          {["手ブレで文字が読めません","画像が暗い・反射しています","一部が切れています","レシート全体が写っていません","金額・日付が確認できません","その他"].map((reason) => (
            <label className="reason-check" key={reason}><input type="checkbox" disabled={resubmissionBusy} checked={resubmitReasons.includes(reason)} onChange={() => toggleReason(reason)} />{reason}</label>
          ))}
        </div>
        <textarea aria-label="再提出についての補足" disabled={resubmissionBusy} value={resubmitNote} onChange={(event) => setResubmitNote(event.target.value)} placeholder="必要なら補足を入力" />
        {mailSubmissionHeld(jobs.find(job=>job.id===selectedAdminJobId))&&<p role="status">受信内容・勤務条件を確認中です。提出履歴は確認できますが、再提出依頼・確認完了は保留します。</p>}
        <button onClick={createResubmission} disabled={!timelineReady||timelineBusy||resubmissionBusy||resubmissionNeedsReview||mailSubmissionHeld(jobs.find(job=>job.id===selectedAdminJobId))}>{resubmissionBusy?"依頼中…":selectedSourceFile ? "この画像の再送を依頼する" : "案件全体へ再提出を依頼する"}</button>
        <div className="request-heading"><h3>再提出の依頼一覧</h3><button className="ghost" disabled={resubmissionBusy} onClick={()=>void refreshResubmissionList()}>一覧を更新</button></div>
        <p>ほかの案件の依頼も表示されます。勤務日と店舗をご確認ください。</p>
        <div className="resubmit-list">
          {resubmissions.map((item) => (
            <div className="resubmit-row" key={item.id}>
              <div>
                <strong>{item.type === "report" ? "報告書" : "売場写真"}</strong>
                <span className="request-place">{requestJobs.get(item.jobId)||"案件を確認できません"}</span>
                <small>{item.reasons.join(" / ")} {item.note ?? ""}</small></div>
              <span>{item.status === "open" ? "対応待ち" : item.status === "submitted" ? "確認待ち" : "完了"}</span>
              <div className="row-actions">
                {item.status === "submitted" && <button className="ghost compact" onClick={() => openComparison(item.id)}>差し替え前と後を見る</button>}
                {item.status === "submitted" && <button className="ghost compact" disabled={operationKeys.includes("resubmission:"+item.id)||mailSubmissionHeld(jobs.find(job=>job.id===item.jobId))} onClick={() => completeResubmission(item.id)}>確認完了</button>}
              </div>
            </div>
          ))}
        </div>
        {comparison && (
          <Suspense fallback={<p role="status">比較画面を読込中…</p>}><AdminComparisonPanel comparison={comparison} closeComparison={closeComparison}/></Suspense>
        )}
        </>:reviewMatches.length>0?<p role="status">上の一覧から確認する案件を選んでください。</p>:null}
      </section></WorkspacePanel>

      <WorkspacePanel view="invites" activeView={workspaceView} visitedViews={visitedViews} group="operations" active={workspace} visited={visitedWorkspaces} ready={operationsPanelReady("invites")}><section className="panel">
        <div className="sync-head">
          <div>
            <h2>未ログイン者への案内</h2>
            <p>今後30日以内にシフトがあり、まだ一度もログインしていない人だけを抽出します。</p>
          </div>
          <strong>{inviteCandidates.length}名 / 選択{selectedInviteIds.length}名</strong>
        </div>
        <div className="invite-form">
          <label>件名<input value={inviteSubject} onChange={(event) => setInviteSubject(event.target.value)} /></label>
          <label>追記<textarea value={inviteIntro} onChange={(event) => setInviteIntro(event.target.value)} /></label>
        </div>
        <div className="sync-actions">
          <button className="ghost" onClick={loadInviteCandidates} disabled={inviteBusy}>
            対象者を抽出
          </button>
          <button onClick={sendInvites} disabled={inviteBusy || selectedInviteIds.length === 0}>
            選択した人へ送信
          </button>
        </div>
        <div className="pilot-launch-box">
          <div>
            <strong>3〜5名パイロット配布＋自動監視</strong>
            <small>開始前に安全ゲートを再検査し、配布後は10項目を5分間隔で監視します。</small>
          </div>
          <label>Release ID
            <input value={pilotReleaseId} onChange={(event)=>setPilotReleaseId(event.target.value)} />
          </label>
          <label>期間（日）
            <input type="number" min="1" max="14" value={pilotDurationDays} onChange={(event)=>setPilotDurationDays(event.target.value)} />
          </label>
          <button
            onClick={startSelectedPilot}
            disabled={inviteBusy || selectedInviteIds.length < 3 || selectedInviteIds.length > 5 || pilotRolloutStatus?.status === "active"}
          >
            パイロット開始
          </button>
          {pilotRolloutStatus?.status === "active" && (
            <button className="danger" onClick={stopActivePilot} disabled={inviteBusy}>停止</button>
          )}
        </div>
        {pilotRolloutStatus && (
          <div className={`pilot-live-status ${pilotRolloutStatus.lastHealth?.action ?? pilotRolloutStatus.status}`}>
            <strong>
              {pilotRolloutStatus.status === "active"
                ? `監視 ${String(pilotRolloutStatus.lastHealth?.action ?? "waiting").toUpperCase()}`
                : `パイロット ${pilotRolloutStatus.status}`}
            </strong>
            <span>{pilotRolloutStatus.participantCount}名 / {pilotRolloutStatus.releaseId}</span>
            {!!pilotRolloutStatus.lastHealth?.alerts.length && (
              <small>{pilotRolloutStatus.lastHealth.alerts.map((alert)=>`${alert.label} ${alert.value}件`).join(" / ")}</small>
            )}
          </div>
        )}
        {pilotRolloutStatus && ["review_required","expansion_review_pending","expansion_blocked","expansion_rejected","expansion_approved"].includes(pilotRolloutStatus.status) && (
          <div className="pilot-expansion-panel">
            <div className="pilot-expansion-head">
              <div>
                <strong>30〜50名 移行承認ゲート</strong>
                <small>監視証跡を自動集計。提出者とは別の管理者だけが承認できます。</small>
              </div>
              <span className={`expansion-badge ${pilotExpansion?.review?.status ?? "unsubmitted"}`}>
                {pilotExpansion?.review?.status ?? "結果未提出"}
              </span>
            </div>
            {pilotExpansion?.automated && (
              <div className="pilot-expansion-metrics">
                <span><strong>{pilotExpansion.automated.participantCount}名</strong>参加者</span>
                <span><strong>{pilotExpansion.automated.durationDays}日</strong>実施</span>
                <span><strong>{pilotExpansion.automated.monitoringCoveragePct}%</strong>監視coverage</span>
                <span><strong>{pilotExpansion.automated.criticalAlertCount}件</strong>PAUSE</span>
                <span><strong>{pilotExpansion.automated.monitorFailureCount}件</strong>監視失敗</span>
              </div>
            )}
            {(!pilotExpansion?.review || ["blocked","rejected"].includes(pilotExpansion.review.status)) && (
              <>
                <div className="pilot-outcome-grid">
                  <label>検証案件数<input type="number" min="0" value={pilotOutcome.totalCases} onChange={(event)=>updatePilotOutcome("totalCases",event.target.value)} /></label>
                  <label>完了件数<input type="number" min="0" value={pilotOutcome.completedCases} onChange={(event)=>updatePilotOutcome("completedCases",event.target.value)} /></label>
                  <label>請求・給与差額（円）<input type="number" min="0" value={pilotOutcome.moneyDiffYen} onChange={(event)=>updatePilotOutcome("moneyDiffYen",event.target.value)} /></label>
                  <label>ダブルブッキング<input type="number" min="0" value={pilotOutcome.doubleBookings} onChange={(event)=>updatePilotOutcome("doubleBookings",event.target.value)} /></label>
                  <label>メール対象差異<input type="number" min="0" value={pilotOutcome.mailTargetDiff} onChange={(event)=>updatePilotOutcome("mailTargetDiff",event.target.value)} /></label>
                  <label>PDF差異<input type="number" min="0" value={pilotOutcome.pdfDiff} onChange={(event)=>updatePilotOutcome("pdfDiff",event.target.value)} /></label>
                  <label>手動確認キュー<input type="number" min="0" value={pilotOutcome.manualQueue} onChange={(event)=>updatePilotOutcome("manualQueue",event.target.value)} /></label>
                  <label>サポート問合せ<input type="number" min="0" value={pilotOutcome.supportCases} onChange={(event)=>updatePilotOutcome("supportCases",event.target.value)} /></label>
                  <label className="wide">証拠参照（改行またはカンマ区切り）<textarea value={pilotOutcome.evidenceRefs} onChange={(event)=>updatePilotOutcome("evidenceRefs",event.target.value)} /></label>
                  <label className="wide">備考<textarea value={pilotOutcome.notes} onChange={(event)=>updatePilotOutcome("notes",event.target.value)} /></label>
                </div>
                <button onClick={submitPilotOutcome} disabled={pilotExpansionBusy}>結果を確定して判定</button>
              </>
            )}
            {pilotExpansion?.review?.gate && (
              <div className="expansion-checks">
                {pilotExpansion.review.gate.checks.map((check)=>(
                  <span className={check.passed?"passed":check.blocking?"blocked":"warning"} key={check.key}>
                    {check.passed?"✓":"!"} {check.label}：{String(check.actual)} / {check.required}
                  </span>
                ))}
              </div>
            )}
            {pilotExpansion?.review?.status === "pending_approval" && (
              <div className="expansion-decision">
                <label>承認・否認理由<textarea value={pilotDecisionNote} onChange={(event)=>setPilotDecisionNote(event.target.value)} placeholder="確認内容と判断理由" /></label>
                <button onClick={()=>decidePilotExpansion("approve")} disabled={pilotExpansionBusy || !pilotExpansion.review?.currentAdminCanApprove}>別管理者として承認</button>
                <button className="danger" onClick={()=>decidePilotExpansion("reject")} disabled={pilotExpansionBusy || !pilotExpansion.review?.currentAdminCanApprove}>否認</button>
                {!pilotExpansion.review.currentAdminCanApprove && <small>結果を提出した管理者本人は承認できません。別の管理者でログインしてください。</small>}
              </div>
            )}
            {pilotExpansion?.review?.status === "approved" && <p className="expansion-approved">承認証跡を保存済み。30〜50名への配布はまだ実行されていません。</p>}
          </div>
        )}
        {(pilotRolloutStatus?.status === "expansion_approved" || stagedRollout) && (
          <div className="staged-rollout-panel">
            <div className="pilot-expansion-head">
              <div>
                <strong>30〜50名 3wave段階配布</strong>
                <small>各wave後に5分監視。観察時間と連続CONTINUEを満たすまで次waveはロックされます。</small>
              </div>
              <span className={`staged-badge ${stagedRollout?.status ?? "unprepared"}`}>{stagedRollout?.status ?? "未準備"}</span>
            </div>
            {!stagedRollout && (
              <div className="staged-prepare">
                <span>候補リストの選択：<strong>{selectedInviteIds.length}名</strong>（30〜50名）</span>
                <label>wave観察時間<input type="number" min="12" max="72" value={stagedObservationHours} onChange={(event)=>setStagedObservationHours(event.target.value)} /></label>
                <label>連続CONTINUE回数<input type="number" min="6" max="36" value={stagedContinueRuns} onChange={(event)=>setStagedContinueRuns(event.target.value)} /></label>
                <button onClick={createSelectedStagedRollout} disabled={stagedRolloutBusy||selectedInviteIds.length<30||selectedInviteIds.length>50}>3waveへ固定</button>
              </div>
            )}
            {stagedRollout && (
              <>
                <div className="staged-summary">
                  <span><strong>{stagedRollout.deliveredCount}/{stagedRollout.targetCount}名</strong>配布済み</span>
                  <span><strong>wave {stagedRollout.currentWave}/3</strong>進行</span>
                  <span><strong>{stagedRollout.consecutiveContinueRuns}/{stagedRollout.requiredContinueRuns}</strong>連続CONTINUE</span>
                  <span><strong>{stagedRollout.criticalAlertCount}</strong>PAUSE</span>
                  <span><strong>{stagedRollout.inviteFailureCount}</strong>招待失敗</span>
                </div>
                <div className="staged-waves">
                  {stagedRollout.wavePlan.map((wave)=><article className={wave.waveNumber<stagedRollout.currentWave?"done":wave.waveNumber===stagedRollout.currentWave?stagedRollout.status:"locked"} key={wave.waveNumber}>
                    <strong>wave {wave.waveNumber}</strong><span>{wave.size}名</span><small>累計{wave.cumulativeCount}名</small>
                  </article>)}
                </div>
                {stagedRollout.status === "observing" && <p className="staged-observing">監視中：{stagedRollout.observationHours}時間＋連続{stagedRollout.requiredContinueRuns}回CONTINUE後に自動でREADYになります。</p>}
                {stagedRollout.status === "paused" && <p className="staged-paused">PAUSE：安全のため次waveを永久ロックしました。確認後に停止してください。</p>}
                {stagedRollout.status === "completed" && <p className="expansion-approved">全3waveと最終観察が完了しました。</p>}
                {!!stagedRollout.gate.blockers.length && stagedRollout.status !== "completed" && <div className="staged-blockers">{stagedRollout.gate.blockers.map((item)=><span key={item.key}>{item.label}：{String(item.actual)} / {item.required}</span>)}</div>}
                <div className="staged-actions">
                  {stagedRollout.status === "ready" && stagedRollout.gate.nextWave && <button onClick={releaseNextStagedWave} disabled={stagedRolloutBusy||!stagedRollout.gate.allowed}>wave {stagedRollout.gate.nextWave.waveNumber}を{stagedRollout.gate.nextWave.size}名へ配布</button>}
                  {!["stopped","completed"].includes(stagedRollout.status) && <button className="danger" onClick={stopCurrentStagedRollout} disabled={stagedRolloutBusy}>即時停止</button>}
                  <button className="ghost" onClick={()=>loadStagedRolloutStatus(stagedRollout.stagedRolloutId)} disabled={stagedRolloutBusy}>再読込</button>
                </div>
              </>
            )}
          </div>
        )}
        {!!inviteCandidates.length && (
          <div className="candidate-list">
            {inviteCandidates.map((candidate) => (
              <label className="candidate-row" key={candidate.staffId}>
                <input
                  type="checkbox"
                  checked={selectedInviteIds.includes(candidate.staffId)}
                  onChange={() => toggleInvite(candidate.staffId)}
                />
                <span>
                  <strong>{candidate.displayName}</strong>
                  <small>{candidate.emails.length}アドレス / 今後のシフト{candidate.upcomingJobs}件</small>
                </span>
              </label>
            ))}
          </div>
        )}
      </section></WorkspacePanel>

      <WorkspacePanel view="directory" activeView={workspaceView} visitedViews={visitedViews} group="staff" active={workspace} visited={visitedWorkspaces} ready={true}><section className="panel">
        <Suspense fallback={null}><AdminStaffToolbar hasMore={hasMoreStaff} onMore={loadMoreAdminStaff} query={staffQuery} onQuery={setStaffQuery} total={filteredStaff.length} busy={jobDirectoryBusy} configured={firebaseConfigured} message={staffDirectoryMessage?userMessage(staffDirectoryMessage,"スタッフの続きを読み込めませんでした。もう一度お試しください。"):""} onReload={refreshAdminStaff} onSearch={()=>setMessage(`${filteredStaff.length}名見つかりました。`)}/></Suspense>
        <Suspense fallback={<p role="status">スタッフ一覧を準備中…</p>}><AdminStaffTable query={staffQuery} profiles={filteredStaff} performanceBusy={performanceBusy} operationKeys={operationKeys} onPerformance={loadStaffPerformance} onDevices={openStaffDevices} onRevoke={revokeStaffDevices}/></Suspense>
      </section></WorkspacePanel>


      <WorkspacePanel view="performance" activeView={workspaceView} visitedViews={visitedViews} group="staff" active={workspace} visited={visitedWorkspaces} ready={true}>{!performance&&<section className="panel empty-workspace"><h2>{performanceBusy?"稼働実績を読み込んでいます…":"スタッフを選んでください"}</h2><p>スタッフ一覧の「実績」から対象者を選ぶと、ここに表示します。</p><button onClick={()=>openWorkspace("staff")}>スタッフ一覧へ</button></section>}{performance && (
        <Suspense fallback={<p role="status">稼働実績を準備中…</p>}><AdminStaffPerformancePanel performance={performance} busy={performanceBusy} onRangeChange={range=>{const profile=staff.find(item=>item.id===performance?.profile.id);if(!profile){setMessage("スタッフ一覧を更新してから、もう一度実績を開いてください。");return;}void loadStaffPerformance(profile,range);}} onClose={closeStaffPerformance}/></Suspense>
      )}</WorkspacePanel>

      <WorkspacePanel view="devices" activeView={workspaceView} visitedViews={visitedViews} group="staff" active={workspace} visited={visitedWorkspaces} ready={true}>{!deviceStaffName&&<section className="panel empty-workspace"><h2>スタッフを選んでください</h2><p>スタッフ一覧から端末を確認する対象者を選びます。</p><button onClick={()=>openWorkspace("staff")}>スタッフ一覧へ</button></section>}{!!deviceStaffName && <Suspense fallback={<p role="status">端末画面を準備中…</p>}><AdminStaffDevicePanel name={deviceStaffName} devices={staffDevices} status={staffDeviceStatus} authentication={staffDeviceAuthPlan} authenticationMessage={staffDeviceAuthMessage} authenticationBusy={operationKeys.includes("device-auth:"+(staffDeviceProfileRef.current?.id??""))} onReviewAuthentication={firebaseConfigured?reviewStaffDeviceAuthentication:undefined} onClose={closeStaffDevices} onReload={reloadStaffDevices}/></Suspense>}</WorkspacePanel>


      </div>
    </main>
    </>
  );
}
