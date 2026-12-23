import { useEffect, useState } from 'react';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import {
  CalendarClock,
  CheckSquare,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  ReceiptText,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from './lib/firebase';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FirebaseProvider, useAuth } from './components/FirebaseProvider';
import { SignInGate } from './components/SignInGate';
import { OverviewView } from './components/OverviewView';
import { PatientsView } from './components/PatientsView';
import { AppointmentsView } from './components/AppointmentsView';
import { BillingView } from './components/BillingView';
import { DocumentsView } from './components/DocumentsView';
import { ApprovalsView } from './components/ApprovalsView';
import { GovernanceView } from './components/GovernanceView';
import type {
  AdminDocumentRecord,
  AiEvalRecord,
  AppointmentRecord,
  ApprovalRecord,
  AuditLogRecord,
  BillingInquiryRecord,
  NavSection,
  PatientRecord,
  StaffProfile,
} from './types';

const NAV_ITEMS: Array<{ id: NavSection; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'patients', label: 'Patients', icon: Users },
  { id: 'appointments', label: 'Appointments', icon: CalendarClock },
  { id: 'billing', label: 'Billing', icon: ReceiptText },
  { id: 'documents', label: 'Documents', icon: FileText },
  { id: 'approvals', label: 'Approvals', icon: CheckSquare },
  { id: 'governance', label: 'Governance', icon: ShieldCheck },
];

const SECTION_TITLES: Record<NavSection, { title: string; subtitle: string }> = {
  overview: {
    title: 'Overview',
    subtitle: 'Operational workload, pending human sign-offs, and workflow triage',
  },
  patients: {
    title: 'Patients & Intake',
    subtitle: 'Patient registration, insurance details, and AI-assisted intake parsing',
  },
  appointments: {
    title: 'Appointments & Reminders',
    subtitle: 'Provider scheduling, rescheduling, and privacy-checked reminder drafts',
  },
  billing: {
    title: 'Billing & Insurance',
    subtitle: 'Claim inquiries, verification queues, and policy-gated AI replies',
  },
  documents: {
    title: 'Document Processing',
    subtitle: 'Multimodal extraction for referrals, insurance cards, and intake forms',
  },
  approvals: {
    title: 'Approval Queue',
    subtitle: 'Human supervision before outreach, billing replies, or exception resolution',
  },
  governance: {
    title: 'Governance & Architecture',
    subtitle: 'AI evaluations, immutable audit logs, layer map, and role permissions',
  },
};

function Workspace() {
  const { user, authReady, isAdmin, signOutUser } = useAuth();
  const [section, setSection] = useState<NavSection>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [patients, setPatients] = useState<PatientRecord[]>([]);
  const [appointments, setAppointments] = useState<AppointmentRecord[]>([]);
  const [billing, setBilling] = useState<BillingInquiryRecord[]>([]);
  const [documents, setDocuments] = useState<AdminDocumentRecord[]>([]);
  const [approvals, setApprovals] = useState<ApprovalRecord[]>([]);
  const [evals, setEvals] = useState<AiEvalRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);
  const [staffProfiles, setStaffProfiles] = useState<StaffProfile[]>([]);
  const [loading, setLoading] = useState(true);

  const uid = user?.uid;
  const emailVerified = Boolean(user?.emailVerified);

  useEffect(() => {
    if (!authReady || !uid || !emailVerified) {
      setPatients([]);
      setAppointments([]);
      setBilling([]);
      setDocuments([]);
      setApprovals([]);
      setEvals([]);
      setAuditLogs([]);
      setStaffProfiles([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const unsubs: Array<() => void> = [];

    const makeQuery = (colName: string, cap = 50) =>
      isAdmin
        ? query(collection(db, colName), limit(cap))
        : query(collection(db, colName), where('createdBy', '==', uid), limit(cap));

    const bind = <T extends { id: string }>(
      colName: string,
      setter: (rows: T[]) => void,
      cap = 50
    ) => {
      unsubs.push(
        onSnapshot(
          makeQuery(colName, cap),
          (snap) => {
            const rows = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<T, 'id'>) })) as T[];
            setter(rows);
            setLoading(false);
          },
          (err) => {
            handleFirestoreError(err, OperationType.LIST, colName);
          }
        )
      );
    };

    bind<PatientRecord>('patients', setPatients, 60);
    bind<AppointmentRecord>('appointments', setAppointments, 60);
    bind<BillingInquiryRecord>('billing_inquiries', setBilling, 60);
    bind<AdminDocumentRecord>('documents', setDocuments, 50);
    bind<ApprovalRecord>('approvals', setApprovals, 60);
    bind<AiEvalRecord>('ai_evals', setEvals, 40);
    bind<AuditLogRecord>('audit_logs', (rows) => {
      const sorted = [...rows].sort((a, b) => {
        const ta = a.createdAt?.toMillis?.() ?? 0;
        const tb = b.createdAt?.toMillis?.() ?? 0;
        return tb - ta;
      });
      setAuditLogs(sorted);
    }, 60);

    if (isAdmin) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'staff_profiles'), limit(40)),
          (snap) => {
            setStaffProfiles(
              snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StaffProfile, 'id'>) }))
            );
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'staff_profiles')
        )
      );
    } else {
      unsubs.push(
        onSnapshot(
          doc(db, 'staff_profiles', uid),
          (snap) => {
            if (snap.exists()) {
              setStaffProfiles([
                { id: snap.id, ...(snap.data() as Omit<StaffProfile, 'id'>) },
              ]);
            }
          },
          (err) => handleFirestoreError(err, OperationType.GET, `staff_profiles/${uid}`)
        )
      );
    }

    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [authReady, uid, emailVerified, isAdmin]);

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F6F8FA] text-sm text-slate-500">
        Loading workspace…
      </div>
    );
  }

  if (!user) {
    return <SignInGate />;
  }

  const pendingCount = approvals.filter((a) => a.status === 'pending').length;
  const headerInfo = SECTION_TITLES[section];

  const renderSidebar = () => (
    <div className="flex flex-col h-full bg-[#0F1A24] text-slate-100">
      <div className="px-6 py-5 border-b border-slate-800 flex items-center justify-between">
        <span className="font-display text-base font-bold tracking-tight text-white whitespace-nowrap">
          MediAdmin AI
        </span>
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          className="lg:hidden p-1 text-slate-400 hover:text-white cursor-pointer"
          aria-label="Close navigation"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setSection(item.id);
                setMobileNavOpen(false);
              }}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-md text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-[#0F766E] text-white'
                  : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-3">
                <Icon className="w-4 h-4 shrink-0" />
                {item.label}
              </span>
              {item.id === 'approvals' && pendingCount > 0 && (
                <span className="font-mono text-xs tabular-nums text-slate-100/90">
                  {pendingCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-slate-800 space-y-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-white truncate">
            {user.displayName || user.email?.split('@')[0]}
          </p>
          <p className="text-xs text-slate-400 truncate">
            {isAdmin ? 'Administrator' : 'Coordinator'} · {user.email}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void signOutUser()}
          className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-200 border border-slate-700 rounded-md hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
        >
          <LogOut className="w-3.5 h-3.5" />
          Sign out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F6F8FA] text-[#0F172A]">
      {/* Desktop sidebar */}
      <aside className="hidden lg:block w-[248px] shrink-0 sticky top-0 h-screen">
        {renderSidebar()}
      </aside>

      {/* Mobile drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-[248px] h-full">{renderSidebar()}</div>
          <div
            className="flex-1 bg-slate-900/50"
            onClick={() => setMobileNavOpen(false)}
          />
        </div>
      )}

      {/* Main viewport */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 bg-white border-b border-slate-200 px-6 md:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-1.5 text-slate-600 hover:text-slate-900 cursor-pointer"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0 flex items-center gap-2 text-sm">
              <span className="text-slate-400 hidden sm:inline whitespace-nowrap">MediAdmin AI</span>
              <span className="text-slate-300 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <h1 className="font-display font-semibold text-slate-900 truncate whitespace-nowrap">
                {headerInfo.title}
              </h1>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setSection('approvals')}
            className="px-3.5 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Approvals ({pendingCount})
          </button>
        </header>

        <main className="flex-1 max-w-[1320px] w-full mx-auto px-6 md:px-8 py-7">
          <p className="text-sm text-slate-500 mb-6">{headerInfo.subtitle}</p>

          {section === 'overview' && (
            <OverviewView
              patients={patients}
              appointments={appointments}
              billing={billing}
              documents={documents}
              approvals={approvals}
              onNavigate={setSection}
              loading={loading}
            />
          )}
          {section === 'patients' && <PatientsView patients={patients} loading={loading} />}
          {section === 'appointments' && (
            <AppointmentsView appointments={appointments} patients={patients} loading={loading} />
          )}
          {section === 'billing' && (
            <BillingView inquiries={billing} patients={patients} loading={loading} />
          )}
          {section === 'documents' && <DocumentsView documents={documents} loading={loading} />}
          {section === 'approvals' && <ApprovalsView approvals={approvals} loading={loading} />}
          {section === 'governance' && (
            <GovernanceView
              evals={evals}
              auditLogs={auditLogs}
              staffProfiles={staffProfiles}
              loading={loading}
            />
          )}
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <FirebaseProvider>
        <Workspace />
      </FirebaseProvider>
    </ErrorBoundary>
  );
}
