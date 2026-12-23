import { useState, type ChangeEvent, type FormEvent } from 'react';
import { FileText, Loader2, Upload, X } from 'lucide-react';
import { aiApi } from '../lib/aiApi';
import { createAdminDocumentAndMaybeQueue } from '../lib/data';
import { GENERATED_ASSETS, type AdminDocumentRecord } from '../types';
import { StatusText } from './StatusText';

interface Props {
  documents: AdminDocumentRecord[];
  loading: boolean;
}

const SAMPLE_REFERRAL = `OUTPATIENT REFERRAL FORM
Date: 2026-12-22
Patient Name: Jordan Patel
DOB: 1988-09-14
Insurance Payer: Anthem BlueCross
Policy ID: ANT-6012984
Referring Department: Primary Care Clinic
Target Specialty: Endocrinology
Reason: Routine thyroid evaluation follow-up
Prior Authorization Code: [BLANK]
Referring Signature: [PENDING]`;

export function DocumentsView({ documents, loading }: Props) {
  const [fileName, setFileName] = useState('referral_intake_note.txt');
  const [rawText, setRawText] = useState('');
  const [fileBase64, setFileBase64] = useState<string | null>(null);
  const [mimeType, setMimeType] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [selected, setSelected] = useState<AdminDocumentRecord | null>(null);

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setFileName(file.name);

    if (file.size > 4 * 1024 * 1024) {
      setErrorMsg('Please select a file smaller than 4 MB.');
      return;
    }

    if (file.type === 'text/plain') {
      const reader = new FileReader();
      reader.onload = () => {
        setRawText(String(reader.result || '').slice(0, 5800));
        setFileBase64(null);
        setMimeType(null);
      };
      reader.readAsText(file);
      return;
    }

    if (['image/png', 'image/jpeg', 'image/webp', 'application/pdf'].includes(file.type)) {
      const reader = new FileReader();
      reader.onload = () => {
        setFileBase64(String(reader.result || ''));
        setMimeType(file.type);
      };
      reader.readAsDataURL(file);
      return;
    }

    setErrorMsg('Supported uploads: PNG, JPEG, WebP, PDF, or TXT.');
  };

  const handleExtract = async (e: FormEvent) => {
    e.preventDefault();
    if (!rawText.trim() && !fileBase64) {
      setErrorMsg('Upload a document or paste administrative text first.');
      return;
    }
    setProcessing(true);
    setErrorMsg(null);
    setNotice(null);
    try {
      const res = await aiApi.extractDocument({
        fileName: fileName.trim() || 'administrative_document',
        rawText: rawText.trim() || undefined,
        fileBase64: fileBase64 || undefined,
        mimeType: mimeType || undefined,
      });

      const fieldMap: Record<string, string> = {};
      res.extractedFields.forEach((pair) => {
        if (pair.key) fieldMap[pair.key] = pair.value;
      });

      await createAdminDocumentAndMaybeQueue({
        input: {
          fileName: fileName.trim() || 'administrative_document',
          docType: res.docType,
          patientName: res.patientName || 'Unknown patient',
          status: res.needsHumanReview ? 'needs_review' : 'extracted',
          summary: res.summary,
          extractedTextPreview: rawText ? rawText.slice(0, 1800) : undefined,
          extractedFields: fieldMap,
          missingFields: res.missingFields,
          piiWarning: res.piiWarning,
          confidenceLabel: res.confidenceLabel,
        },
        needsHumanReview: res.needsHumanReview,
        reviewRationale: res.reviewRationale,
      });

      setNotice(
        res.needsHumanReview
          ? `Processed ${fileName}. Flagged for human review in Approval Queue.`
          : `Processed ${fileName} and stored structured metadata.`
      );
      setRawText('');
      setFileBase64(null);
      setMimeType(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Document extraction failed.');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="space-y-6">
      <section className="grid lg:grid-cols-12 gap-6 items-stretch bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="lg:col-span-7 p-6">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Process administrative document
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Upload an insurance card, referral PDF, or intake note. Only extracted metadata is
                saved to Firestore—never raw binary files.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setFileName('patel_endocrinology_referral.txt');
                setRawText(SAMPLE_REFERRAL);
                setFileBase64(null);
                setMimeType(null);
              }}
              className="text-xs font-medium text-[#0F766E] hover:underline whitespace-nowrap cursor-pointer"
            >
              Load sample referral
            </button>
          </div>

          <form onSubmit={handleExtract} className="mt-5 space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-300 rounded-md hover:bg-slate-100 cursor-pointer whitespace-nowrap">
                <Upload className="w-3.5 h-3.5" />
                Upload PDF / image / TXT
                <input
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg,.webp,.txt"
                  onChange={handleFileChange}
                  className="sr-only"
                />
              </label>
              <input
                value={fileName}
                onChange={(e) => setFileName(e.target.value)}
                aria-label="Document filename"
                className="flex-1 min-w-[200px] rounded-md border border-slate-300 px-3 py-2 text-xs font-mono focus:outline-none focus:border-[#0F766E]"
              />
            </div>

            {fileBase64 && (
              <p className="text-xs text-emerald-700">
                Ready for multimodal extraction: {fileName} ({mimeType})
              </p>
            )}

            <textarea
              rows={5}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder="Or paste raw document text, fax OCR output, or referral details here…"
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono text-xs leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
            />

            {errorMsg && <p className="text-xs text-red-700">{errorMsg}</p>}
            {notice && <p className="text-xs text-emerald-700">{notice}</p>}

            <button
              type="submit"
              disabled={processing}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#0F766E] rounded-md hover:bg-[#0D625B] disabled:opacity-60 cursor-pointer whitespace-nowrap"
            >
              {processing ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileText className="w-4 h-4" />}
              Extract structured metadata
            </button>
          </form>
        </div>

        <div className="lg:col-span-5 relative min-h-[220px] bg-slate-100 border-t lg:border-t-0 lg:border-l border-slate-200">
          <img
            src={GENERATED_ASSETS.docIntakeDesk}
            alt="Minimalist medical clinic intake clipboard and forms on a cool slate desk"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0F1A24]/75 via-[#0F1A24]/20 to-transparent" />
          <div className="absolute bottom-5 left-5 right-5 text-white space-y-1">
            <p className="text-sm font-semibold">Privacy-first extraction</p>
            <p className="text-xs text-slate-200 leading-relaxed">
              Missing signatures, authorization codes, and unredacted sensitive identifiers are
              automatically flagged for staff verification.
            </p>
          </div>
        </div>
      </section>

      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h3 className="text-base font-semibold text-slate-900">Processed documents</h3>
        </div>
        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2].map((n) => (
              <div key={n} className="h-10 bg-slate-100 rounded animate-pulse" />
            ))}
          </div>
        ) : documents.length === 0 ? (
          <div className="px-6 py-10 text-center text-xs text-slate-500">
            No documents extracted yet. Use the form above or load the sample referral note.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-left text-xs font-medium text-slate-500">
                <tr>
                  <th className="px-6 py-3">File name</th>
                  <th className="px-4 py-3">Patient</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Confidence</th>
                  <th className="px-4 py-3">Flags</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {documents.map((docItem) => (
                  <tr
                    key={docItem.id}
                    onClick={() => setSelected(docItem)}
                    className="hover:bg-slate-50 cursor-pointer"
                  >
                    <td className="px-6 py-3 font-mono text-xs text-slate-900">{docItem.fileName}</td>
                    <td className="px-4 py-3 text-slate-700">{docItem.patientName}</td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {docItem.docType.replace(/_/g, ' ')}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">{docItem.confidenceLabel}</td>
                    <td className="px-4 py-3 text-xs text-amber-700">
                      {docItem.piiWarning
                        ? 'PII flagged'
                        : docItem.missingFields.length > 0
                          ? `${docItem.missingFields.length} missing`
                          : 'None'}
                    </td>
                    <td className="px-4 py-3">
                      <StatusText value={docItem.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {selected && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex justify-end">
          <div className="w-full max-w-lg bg-white h-full border-l border-slate-200 p-6 overflow-y-auto">
            <div className="flex items-start justify-between pb-4 border-b border-slate-200">
              <div>
                <h3 className="text-base font-semibold text-slate-900 font-mono break-all">
                  {selected.fileName}
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  {selected.patientName} · {selected.docType.replace(/_/g, ' ')} ·{' '}
                  <StatusText value={selected.status} />
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="py-5 space-y-5 text-sm">
              <div>
                <p className="text-xs font-medium text-slate-500 mb-1">Summary</p>
                <p className="text-slate-700 leading-relaxed">{selected.summary}</p>
              </div>

              {selected.extractedFields && Object.keys(selected.extractedFields).length > 0 && (
                <div className="border-t border-slate-100 pt-4">
                  <p className="text-xs font-medium text-slate-500 mb-2">Extracted metadata</p>
                  <dl className="divide-y divide-slate-100 border border-slate-200 rounded-md">
                    {Object.entries(selected.extractedFields).map(([k, v]) => (
                      <div key={k} className="px-3 py-2 flex justify-between gap-4 text-xs">
                        <dt className="text-slate-500 font-medium">{k}</dt>
                        <dd className="text-slate-900 font-mono text-right">{v}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              )}

              {selected.missingFields.length > 0 && (
                <div className="border-t border-slate-100 pt-4">
                  <p className="text-xs font-medium text-amber-800 mb-1.5">Missing fields</p>
                  <ul className="list-disc pl-4 text-xs text-amber-800 space-y-1">
                    {selected.missingFields.map((m, i) => (
                      <li key={i}>{m}</li>
                    ))}
                  </ul>
                </div>
              )}

              {selected.piiWarning && (
                <div className="bg-red-50 border border-red-200 text-red-700 rounded-md p-3 text-xs">
                  Sensitive PII was detected in this document. Confirm redaction and authorized
                  handling before approval.
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
