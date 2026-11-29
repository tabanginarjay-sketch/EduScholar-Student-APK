import { ShieldCheck, FileCheck2, IdCard, CheckCircle2 } from 'lucide-react';

export function AuthBrandPanel() {
  return (
    <div className="relative hidden md:flex md:w-1/2 lg:w-[46%] overflow-hidden bg-gradient-to-br from-[#0D1F3F] via-[#132C59] to-[#1D4ED8] p-10 lg:p-12 text-white flex-col justify-between border-r border-slate-800/40">
      {/* Subtle decorative glow */}
      <div className="absolute -left-24 -top-24 h-72 w-72 rounded-full bg-blue-400/15 blur-3xl pointer-events-none" />
      <div className="absolute -right-24 -bottom-24 h-72 w-72 rounded-full bg-amber-400/10 blur-3xl pointer-events-none" />

      {/* Top Official Seals */}
      <div className="relative z-10 flex items-center gap-3">
        <div className="flex items-center gap-2 bg-white/10 border border-white/20 rounded-2xl px-3 py-2 backdrop-blur-sm">
          <img
            src="/logo-system.webp"
            alt="EduScholar Logo"
            className="h-8 w-8 object-contain"
          />
          <img
            src="/lgu_qc_seal.webp"
            alt="Quezon City Seal"
            className="h-8 w-8 object-contain"
          />
        </div>
        <div>
          <p className="font-heading font-extrabold text-base leading-none">EduScholar</p>
          <p className="text-[11px] text-blue-200/85 font-medium mt-0.5">
            Quezon City GovServe Portal
          </p>
        </div>
      </div>

      {/* Main Message & Student Highlights */}
      <div className="relative z-10 my-auto py-8 space-y-6 max-w-md">
        <div className="inline-flex items-center gap-2 rounded-full bg-white/10 border border-white/15 px-3 py-1 text-[11px] font-semibold text-blue-100">
          <ShieldCheck className="h-3.5 w-3.5 text-amber-300" />
          <span>Official QCYDO Student Service</span>
        </div>

        <div className="space-y-2.5">
          <h2 className="font-heading text-3xl lg:text-4xl font-extrabold tracking-tight text-white leading-[1.15]">
            Education &amp; Scholarship Management
          </h2>
          <p className="text-sm text-blue-100/85 leading-relaxed">
            A clear, transparent portal for Quezon City scholars to apply, upload documents, track reviews, and verify official scholarship credentials.
          </p>
        </div>

        <div className="space-y-3 pt-2">
          {[
            {
              icon: <CheckCircle2 className="h-4 w-4 text-emerald-300 shrink-0" />,
              text: 'Real-time 6-stage scholarship verification tracker',
            },
            {
              icon: <FileCheck2 className="h-4 w-4 text-blue-200 shrink-0" />,
              text: 'Document Vault with requirement checklist & previews',
            },
            {
              icon: <IdCard className="h-4 w-4 text-amber-300 shrink-0" />,
              text: 'Official scannable Digital Scholar ID & QR pass',
            },
          ].map((item) => (
            <div
              key={item.text}
              className="flex items-center gap-3 rounded-2xl bg-white/8 border border-white/10 px-4 py-3 text-xs font-medium text-blue-50"
            >
              {item.icon}
              <span>{item.text}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Footer Institutional Attribution */}
      <div className="relative z-10 pt-4 border-t border-white/10 flex items-center justify-between text-[11px] text-blue-200/75">
        <span>Republic of the Philippines • LGU Quezon City</span>
        <span>RA 10173 Protected</span>
      </div>
    </div>
  );
}
