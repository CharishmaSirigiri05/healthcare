import { ArrowRight, ShieldCheck, Lock, FileCheck2 } from 'lucide-react';
import { useState } from 'react';
import { GENERATED_ASSETS } from '../types';
import { useAuth } from './FirebaseProvider';

export function SignInGate() {
  const { signIn, authError } = useAuth();
  const [signingIn, setSigningIn] = useState(false);

  const handleSignIn = async () => {
    setSigningIn(true);
    try {
      await signIn();
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F8FA] text-[#0F172A] flex flex-col">
      <header className="flex items-center justify-between gap-8 px-6 md:px-10 py-4 bg-white border-b border-slate-200">
        <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
          MediAdmin AI
        </span>
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
          <a href="#workflows" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
            Workflows
          </a>
          <a href="#governance" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
            Governance
          </a>
          <a href="#architecture" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
            Architecture
          </a>
        </nav>
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={handleSignIn}
            disabled={signingIn}
            className="px-4 py-2 text-sm font-medium text-white bg-[#0F766E] rounded-md hover:bg-[#0D625B] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {signingIn ? 'Opening sign-in…' : 'Staff Sign In'}
          </button>
        </div>
      </header>

      <main className="flex-1 flex flex-col">
        <section className="grid lg:grid-cols-12 items-stretch border-b border-slate-200 bg-white">
          <div className="lg:col-span-6 px-6 md:px-12 lg:px-16 py-14 lg:py-20 flex flex-col justify-center">
            <p className="text-sm font-medium text-[#0F766E] mb-4">
              Healthcare Administrative Automation
            </p>
            <h1 className="font-display text-[clamp(2rem,3.6vw,3.1rem)] font-semibold tracking-tight text-slate-900 leading-[1.12] [text-wrap:balance] max-w-xl">
              Coordinate patient intake, scheduling, billing, and document review with human oversight.
            </h1>
            <p className="mt-5 text-base text-slate-600 leading-relaxed max-w-lg">
              MediAdmin AI automates repetitive hospital and clinic office workflows while keeping
              verified staff in control of sensitive approvals, insurance flags, and privacy-scoped
              records.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={handleSignIn}
                disabled={signingIn}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#0F766E] rounded-md hover:bg-[#0D625B] disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer"
              >
                {signingIn ? 'Signing in…' : 'Sign in with Google'}
                <ArrowRight className="w-4 h-4" />
              </button>
              <span className="text-xs text-slate-500">
                Verified staff email required · Role-based access
              </span>
            </div>

            {authError && (
              <p className="mt-4 text-sm text-red-700 max-w-md">{authError}</p>
            )}
          </div>

          <div className="lg:col-span-6 relative min-h-[300px] lg:min-h-[500px] bg-slate-200 overflow-hidden">
            <img
              src={GENERATED_ASSETS.heroClinic}
              alt="Modern outpatient clinic administrative coordination suite in soft daylight"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0F1A24]/75 via-[#0F1A24]/15 to-transparent" />
            <div className="absolute bottom-6 left-6 right-6 text-white">
              <p className="text-sm font-medium leading-snug max-w-md">
                Structured intake parsing, multimodal referral extraction, and policy-gated billing
                responses routed through an auditable approval queue.
              </p>
            </div>
          </div>
        </section>

        <section
          id="workflows"
          className="max-w-[1280px] w-full mx-auto px-6 md:px-10 py-14 grid md:grid-cols-3 gap-10"
        >
          <div id="governance" className="border-t border-slate-300 pt-5">
            <div className="flex items-center gap-2 text-slate-900 font-medium mb-2">
              <ShieldCheck className="w-4 h-4 text-[#0F766E]" />
              <h2 className="text-base font-semibold">Human-in-the-Loop Controls</h2>
            </div>
            <p className="text-sm text-slate-600 leading-relaxed">
              Outbound appointment reminders, claim denial responses, and flagged documents pause
              in an approval queue with editable drafts and reviewer notes.
            </p>
          </div>
          <div className="border-t border-slate-300 pt-5">
            <div className="flex items-center gap-2 text-slate-900 font-medium mb-2">
              <Lock className="w-4 h-4 text-[#0F766E]" />
              <h2 className="text-base font-semibold">Scoped Data Privacy</h2>
            </div>
            <p className="text-sm text-slate-600 leading-relaxed">
              AI requests run with zero server-side retention while Firestore rules isolate clinic
              records by verified staff ownership and administrator role checks.
            </p>
          </div>
          <div id="architecture" className="border-t border-slate-300 pt-5">
            <div className="flex items-center gap-2 text-slate-900 font-medium mb-2">
              <FileCheck2 className="w-4 h-4 text-[#0F766E]" />
              <h2 className="text-base font-semibold">Layered System Design</h2>
            </div>
            <p className="text-sm text-slate-600 leading-relaxed">
              Clear separation across React workspace, Express AI gateway, multimodal document
              processing, Firestore persistence, and immutable audit logging.
            </p>
          </div>
        </section>
      </main>

      <footer className="px-6 md:px-10 py-5 border-t border-slate-200 bg-white flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
        <span>MediAdmin AI</span>
        <span>Administrative automation workspace for clinics and outpatient teams</span>
      </footer>
    </div>
  );
}
