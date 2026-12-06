// backend/controllers/assistantController.js
// Live Ask GovServe Student Assistant grounded in real PostgreSQL student records
// with optional Gemini API enhancement when GEMINI_API_KEY is configured.

const { pool } = require('../config/db');
const documentModel = require('../models/documentModel');
const scholarshipModel = require('../models/scholarshipModel');

const CORE_REQUIREMENTS = [
  {
    key: 'id',
    label: 'QCitizen / Valid School ID',
    match: /(qcitizen|school\s*id|valid\s*id|government\s*id|student\s*id)/i,
  },
  {
    key: 'cor',
    label: 'Certificate of Registration (COR)',
    match: /(cor|registration|enrollment|enrolled)/i,
  },
  {
    key: 'grades',
    label: 'Certificate of Grades / Form 138',
    match: /(grade|cog|form\s*138|transcript|report\s*card|gwa)/i,
  },
  {
    key: 'residency',
    label: 'Barangay Certificate of Residency',
    match: /(barangay|residency|indigency|residence)/i,
  },
];

function formatPeso(val) {
  const num = Number(val);
  if (!Number.isFinite(num) || num <= 0) return null;
  return `₱${num.toLocaleString('en-PH')}`;
}

function resolveStageSummary(app) {
  if (!app) return null;
  const st = String(app.status || '').toLowerCase();
  const prog = Number(app.progress || 0);
  if (st.includes('paid') || st.includes('disburs')) {
    return { stage: 6, label: 'Grant Disbursed', next: 'Keep your GWA and COR ready for next-term renewal.' };
  }
  if (st.includes('approv') || prog >= 80) {
    return { stage: 5, label: 'Final Approval', next: 'Watch Notifications & Announcements for City Treasury payout release.' };
  }
  if (st.includes('exam') || st.includes('interview') || st.includes('evaluat') || prog >= 60) {
    return { stage: 4, label: 'Exam & Evaluation', next: 'Wait for QCYDO board evaluation & final approval notice.' };
  }
  if (st.includes('school') || st.includes('endors') || prog >= 45) {
    return { stage: 3, label: 'School Endorsement', next: 'Your partner school registrar is validating your enrollment & GWA.' };
  }
  if (st.includes('review') || st.includes('screen') || st.includes('verify') || prog >= 25) {
    return { stage: 2, label: 'Document Screening', next: 'QCYDO evaluators are checking your uploaded vault requirements.' };
  }
  if (st.includes('reject') || st.includes('revise') || st.includes('return')) {
    return { stage: 2, label: 'Needs Revision', next: app.remarks || 'Check your Document Vault and resubmit the requested requirement.' };
  }
  return { stage: 1, label: 'Application Submitted', next: 'Make sure all 4 core requirements are uploaded in your Document Vault.' };
}

async function loadStudentLiveContext(userId) {
  const [userRes, regRes, appsRes, docsRes, scholRes, annRes, notifRes] = await Promise.allSettled([
    pool.query(
      `SELECT id, name, email, student_id, department, major, gpa, barangay, district, status, mpin_enabled
       FROM users WHERE id = $1 LIMIT 1`,
      [userId]
    ),
    pool.query(
      `SELECT * FROM student_registry WHERE user_id = $1 ORDER BY id DESC LIMIT 1`,
      [userId]
    ),
    pool.query(
      `SELECT id, application_code, type, program_name, status, progress, amount, remarks, submission_date
       FROM applications WHERE user_id = $1 ORDER BY id DESC LIMIT 5`,
      [userId]
    ),
    documentModel.findByUserSummary(userId),
    scholarshipModel.findAll({}),
    pool.query(
      `SELECT title, message, priority, created_at FROM announcements WHERE status = 'active' ORDER BY id DESC LIMIT 3`
    ),
    pool.query(
      `SELECT title, message, is_read, created_at FROM notifications WHERE user_id = $1 ORDER BY id DESC LIMIT 5`,
      [userId]
    ),
  ]);

  const user = userRes.status === 'fulfilled' ? userRes.value.rows[0] || null : null;
  const registry = regRes.status === 'fulfilled' ? regRes.value.rows[0] || null : null;
  const applications = appsRes.status === 'fulfilled' ? appsRes.value.rows || [] : [];
  const documents = docsRes.status === 'fulfilled' && Array.isArray(docsRes.value) ? docsRes.value : [];
  const scholarships = scholRes.status === 'fulfilled' && Array.isArray(scholRes.value) ? scholRes.value : [];
  const announcements = annRes.status === 'fulfilled' ? annRes.value.rows || [] : [];
  const notifications = notifRes.status === 'fulfilled' ? notifRes.value.rows || [] : [];

  const activeDocs = documents.filter((d) => String(d.status || '').toLowerCase() !== 'rejected');
  const rejectedDocs = documents.filter((d) => String(d.status || '').toLowerCase() === 'rejected');
  const verifiedDocs = documents.filter((d) => String(d.status || '').toLowerCase() === 'verified');
  const missingRequirements = CORE_REQUIREMENTS.filter(
    (reqItem) =>
      !activeDocs.some((doc) => reqItem.match.test(`${doc.name || ''} ${doc.category || ''}`))
  ).map((r) => r.label);

  const openScholarships = scholarships.filter(
    (s) => !/closed/i.test(String(s.status || ''))
  );
  const unreadNotifs = notifications.filter((n) => !n.is_read);
  const latestApp = applications[0] || null;
  const stageInfo = resolveStageSummary(latestApp);

  return {
    user,
    registry,
    applications,
    latestApp,
    stageInfo,
    documents,
    activeDocs,
    verifiedDocs,
    rejectedDocs,
    missingRequirements,
    scholarships,
    openScholarships,
    announcements,
    notifications,
    unreadNotifs,
  };
}

function buildStarterSuggestions(ctx, currentRoute = '/home') {
  const list = [];
  const route = String(currentRoute || '/home').toLowerCase();

  // Route-contextual top suggestion so opening Ask GovServe from a screen feels directly helpful
  if (route.startsWith('/vault')) {
    if (ctx.rejectedDocs.length > 0) list.push('Why was my document rejected?');
    list.push('What documents am I missing?');
    list.push('How do I scan and upload a clear PDF?');
  } else if (route.startsWith('/applications') || route.startsWith('/tracker')) {
    list.push('What is my application status?');
    list.push('When is my grant payout or renewal?');
  } else if (route.startsWith('/opportunities')) {
    list.push('What scholarships can I apply for?');
    list.push('What documents am I missing?');
  } else if (route.startsWith('/scholar-id')) {
    list.push('How do I download my Scholar ID QR?');
    list.push('Is my Scholar ID verified?');
  } else if (route.startsWith('/renewal')) {
    list.push('What do I need for scholarship renewal?');
    list.push('What documents am I missing?');
  } else if (route.startsWith('/notifications') || route.startsWith('/announcements')) {
    list.push('Do I have any urgent updates or deadlines?');
    list.push('What is my application status?');
  }

  if (ctx.rejectedDocs.length > 0 && !list.includes('Why was my document rejected?')) {
    list.push('Why was my document rejected?');
  }
  if (ctx.latestApp && !list.includes('What is my application status?')) {
    list.push('What is my application status?');
  } else if (!ctx.latestApp && !list.includes('What scholarships can I apply for?')) {
    list.push('What scholarships can I apply for?');
  }
  if (ctx.missingRequirements.length > 0 && !list.includes('What documents am I missing?')) {
    list.push('What documents am I missing?');
  }
  if (!list.includes('How do I download my Scholar ID QR?')) {
    list.push('How do I download my Scholar ID QR?');
  }
  if (!list.includes('When is my grant payout or renewal?')) {
    list.push('When is my grant payout or renewal?');
  }
  return list.slice(0, 4);
}

function generateDeterministicReply(rawMessage, ctx, currentRoute = '/home') {
  const msg = String(rawMessage || '').trim();
  const q = msg.toLowerCase();
  const firstName = (ctx.user?.name || ctx.registry?.full_name || 'Scholar').split(' ')[0];
  const isTagalog =
    /\b(kamusta|kumusta|ano|paano|saan|kailan|kelan|kulang|pwede|ba|ko|po|naman|yung|ang|mga|mag|sa|wala|may|na|paki|tulungan|tulong|salamat)\b/i.test(
      q
    );

  // 1. Greeting / Identity
  if (/^(hi|hello|hey|yo|good\s*(morning|afternoon|evening)|kamusta|kumusta|magandang)/i.test(q) && q.length < 36) {
    const statusSnippet = ctx.latestApp && ctx.stageInfo
      ? `Your **${ctx.latestApp.program_name}** (${ctx.latestApp.application_code || 'Active'}) is at **Stage ${ctx.stageInfo.stage} of 6 — ${ctx.stageInfo.label}**.`
      : `You haven't submitted a scholarship application yet — I can help you pick a matching QCSP track!`;
    const docSnippet =
      ctx.missingRequirements.length > 0
        ? ` You currently have **${ctx.missingRequirements.length} missing core document(s)** in your Vault.`
        : ` All 4 core documents are in your Document Vault.`;
    return {
      reply: isTagalog
        ? `Kumusta, ${firstName}! Ako ang iyong EduScholar GovServe Assistant. ${statusSnippet}${docSnippet} Ano ang gusto mong i-check ngayon?`
        : `Hi ${firstName}! I'm your EduScholar GovServe Assistant. ${statusSnippet}${docSnippet} How can I help you today?`,
      actions: [
        ctx.latestApp
          ? { label: 'Open 6-Stage Tracker', route: '/tracker' }
          : { label: 'Explore Scholarships', route: '/opportunities' },
        { label: 'Check Document Vault', route: '/vault' },
      ],
      suggestions: buildStarterSuggestions(ctx),
    };
  }

  // 2. Application Status / 6-Stage Tracker
  if (/(status|stage|track|tracker|progress|application|apply|approved|pending|asaan|nasaan)/i.test(q) && !/(renew|renewal)/i.test(q) && !/(program|scholarships?\s+can\s+i|open\s+scholar|list|browse)/i.test(q)) {
    if (!ctx.latestApp) {
      return {
        reply: isTagalog
          ? `Wala ka pang active scholarship application ngayon, ${firstName}. May **${ctx.openScholarships.length || ctx.scholarships.length} QCSP programs** sa Programs & Aid — pwede ka mag-apply gamit ang Smart Match para makita kung saan pasok ang GWA mo!`
          : `You don't have an active scholarship application on file yet, ${firstName}. There are **${ctx.openScholarships.length || ctx.scholarships.length} QCSP programs** available in Programs & Aid where you can check Smart Match eligibility and apply directly.`,
        actions: [
          { label: 'Browse Programs & Aid', route: '/opportunities' },
          { label: 'Prepare Document Vault', route: '/vault' },
        ],
        suggestions: ['What scholarships can I apply for?', 'What documents am I missing?', 'How to apply?'],
      };
    }

    const app = ctx.latestApp;
    const st = ctx.stageInfo;
    const grantStr = formatPeso(app.amount || ctx.registry?.grant_amount);
    const remarksLine = app.remarks ? `\n\n**Evaluator Note:** ${app.remarks}` : '';
    return {
      reply: isTagalog
        ? `Heto ang live status ng application mo, ${firstName}:\n• **Program:** ${app.program_name} (${app.application_code || `APP-${app.id}`})\n• **Status:** ${app.status} — **Stage ${st.stage} of 6 (${st.label})**\n${grantStr ? `• **Grant Allocation:** ${grantStr}\n` : ''}• **Next Step:** ${st.next}${remarksLine}`
        : `Here is your live application status, ${firstName}:\n• **Program:** ${app.program_name} (${app.application_code || `APP-${app.id}`})\n• **Status:** ${app.status} — **Stage ${st.stage} of 6 (${st.label})**\n${grantStr ? `• **Grant Allocation:** ${grantStr}\n` : ''}• **Next Step:** ${st.next}${remarksLine}`,
      actions: [
        { label: 'Open 6-Stage Tracker', route: '/tracker' },
        { label: 'View My Applications', route: '/applications' },
      ],
      suggestions: ['What documents am I missing?', 'When is my grant payout?', 'Open my Digital Scholar ID'],
    };
  }

  // 3. Documents / Vault / Missing / Rejected / Upload
  if (/(doc|document|vault|kulang|missing|upload|scan|reject|cor|grades?|cog|residency|qcitizen|requirement)/i.test(q)) {
    const parts = [];
    if (ctx.rejectedDocs.length > 0) {
      const r0 = ctx.rejectedDocs[0];
      parts.push(
        `⚠️ **${ctx.rejectedDocs.length} document(s) need correction:** ${r0.name} — _${r0.reviewer_feedback || 'Please upload a clearer scan with all corners visible.'}_`
      );
    }
    if (ctx.missingRequirements.length > 0) {
      parts.push(
        isTagalog
          ? `May **${ctx.missingRequirements.length} kulang na core requirement(s)** sa Document Vault mo:\n• ${ctx.missingRequirements.join('\n• ')}`
          : `You are missing **${ctx.missingRequirements.length} core requirement(s)** in your Document Vault:\n• ${ctx.missingRequirements.join('\n• ')}`
      );
    } else {
      parts.push(
        isTagalog
          ? `Kumpleto na ang 4 core requirements mo sa Document Vault (${ctx.verifiedDocs.length} verified, ${ctx.activeDocs.length} total active files)!`
          : `All 4 core requirements are uploaded in your Document Vault (${ctx.verifiedDocs.length} verified, ${ctx.activeDocs.length} active files total)!`
      );
    }
    parts.push(
      isTagalog
        ? 'Pwede kang mag-direct camera scan o mag-upload ng PDF/photo sa Document Vault.'
        : 'You can capture clear scans with your phone camera or upload PDF/JPG files directly inside the Document Vault.'
    );
    return {
      reply: parts.join('\n\n'),
      actions: [
        { label: 'Open Document Vault', route: '/vault' },
        { label: 'Check Application Tracker', route: '/tracker' },
      ],
      suggestions: ['What is my application status?', 'How to renew my scholarship?', 'Talk to QCYDO Help Desk'],
    };
  }

  // 4. Scholar ID / QR Code / Download QR / QR Login
  if (/(qr|scholar\s*id|digital\s*id|download|card|flip|verify|pass)/i.test(q)) {
    const sid = ctx.registry?.student_id || ctx.user?.student_id || `QC-${ctx.user?.id || 'PENDING'}`;
    return {
      reply: isTagalog
        ? `Ang official Scholar ID mo ay **${sid}**.\n\nPara makakuha ng malinaw na QR para sa **QR Login** o verification:\n1. Buksan ang **Scholar ID** tab.\n2. I-tap ang card para i-flip sa likod at pindutin ang **Click here · Save QR** (o **Download QR**).\n3. Ma-save ito bilang crisp PNG file na instant nade-detect kahit sa QR Login upload!`
        : `Your official Scholar ID number is **${sid}**.\n\nTo save a crisp scannable QR for **QR Login** or Registrar/Treasury verification:\n1. Open the **Scholar ID** tab.\n2. Tap the card to flip to the back and tap **Click here · Save QR** (or tap **Download QR**).\n3. It saves a high-contrast official QR Pass PNG that scans reliably on the first try!`,
      actions: [
        { label: 'Open Digital Scholar ID', route: '/scholar-id' },
        { label: 'Update ID Profile Photo', route: '/profile' },
      ],
      suggestions: ['What is my application status?', 'How to enable MPIN or Biometrics?', 'Check my grant payout'],
    };
  }

  // 5. Stipend / Payout / Disbursement / Grant Amount / Treasury
  if (/(payout|stipend|disburs|grant|pera|allowance|treasury|bayad|amount|magkano|kailan.*release)/i.test(q)) {
    const grantStr = formatPeso(ctx.registry?.grant_amount || ctx.latestApp?.amount);
    const disbStatus = ctx.registry?.disbursement_status || (ctx.stageInfo?.stage === 6 ? 'Disbursed' : 'Pending Treasury Schedule');
    return {
      reply: isTagalog
        ? `Heto ang live grant details mo, ${firstName}:\n• **Grant Allocation:** ${grantStr || 'Base sa approved QCSP track'}\n• **Disbursement Status:** ${disbStatus}\n• **Current Term:** ${ctx.registry?.current_term || 'AY 2026-2027'}\n\nI-check ang **Announcements** at **Notifications** para sa exact Quezon City Treasury payout release schedule at dalhin ang iyong Digital Scholar ID QR.`
        : `Here are your current grant & payout details, ${firstName}:\n• **Grant Allocation:** ${grantStr || 'Per approved QCSP track'}\n• **Disbursement Status:** ${disbStatus}\n• **Academic Term:** ${ctx.registry?.current_term || 'AY 2026-2027'}\n\nWatch **Notifications** and **Announcements** for the official City Treasury payout schedule, and present your Digital Scholar ID QR during release.`,
      actions: [
        { label: 'Check Notifications', route: '/notifications' },
        { label: 'View Schedule & Deadlines', route: '/schedule' },
        { label: 'Open Scholar ID', route: '/scholar-id' },
      ],
      suggestions: ['How to renew my scholarship?', 'Show latest announcements', 'What is my application status?'],
    };
  }

  // 6. Renewal / GWA / Retention
  if (/(renew|renewal|retain|retention|gwa|gpa|units|continuing|next\s*sem)/i.test(q)) {
    const gwaVal = ctx.registry?.gwa ?? ctx.user?.gpa;
    const gwaLine = gwaVal != null ? `Your recorded GWA is **${Number(gwaVal).toFixed(2)}**.` : `No GWA is recorded on your profile yet.`;
    return {
      reply: isTagalog
        ? `Para sa **Scholarship Renewal**, ${gwaLine}\n\nAng kailangan mo lang i-prepare ay:\n1. Updated **Certificate of Registration (COR)** para sa bagong semester\n2. Certified **Certificate of Grades (COG)** mula sa nakaraang term\n3. I-submit nang direkta sa **Scholarship Renewal** screen — pwede ka mag-scan gamit ang camera!`
        : `For **Semestral Scholarship Renewal**, ${gwaLine}\n\nPrepare these 2 documents:\n1. Updated **Certificate of Registration (COR)** for the new term\n2. Certified **Certificate of Grades (COG)** from your previous semester\n3. Submit directly inside the **Scholarship Renewal** screen using camera scan or upload.`,
      actions: [
        { label: 'Open Scholarship Renewal', route: '/renewal' },
        { label: 'Check Deadline Calendar', route: '/schedule' },
      ],
      suggestions: ['What documents am I missing?', 'Check my grant payout', 'Open my Profile'],
    };
  }

  // 7. Programs / Scholarships / Bursaries / Work-Study / Eligible
  if (/(program|scholarship|bursar|work.?study|aid|eligib|match|apply|open|available|pwede.*apply)/i.test(q)) {
    const topTracks = (ctx.openScholarships.length > 0 ? ctx.openScholarships : ctx.scholarships)
      .slice(0, 3)
      .map((s) => `• **${s.title}**${formatPeso(s.amount) ? ` (${formatPeso(s.amount)})` : ''}`)
      .join('\n');
    const gwaNote =
      ctx.registry?.gwa != null || ctx.user?.gpa != null
        ? `With your **${Number(ctx.registry?.gwa ?? ctx.user?.gpa).toFixed(2)} GWA**, you can toggle **Filter Matches** in Programs & Aid to see your best-fit tracks instantly.`
        : `Add your GWA in **Profile** so Smart Match can automatically highlight scholarships you qualify for.`;
    return {
      reply: isTagalog
        ? `May **${ctx.scholarships.length} QCYDO scholarship tracks** plus External Grants, Bursaries, at Work-Study jobs sa Programs & Aid!\n\nMga popular na programa:\n${topTracks || '• QC Tertiary & SHS Academic Scholarships'}\n\n${gwaNote}`
        : `There are **${ctx.scholarships.length} QCYDO scholarship tracks** plus External Opportunities, Bursaries, and Work-Study jobs available!\n\nFeatured programs:\n${topTracks || '• QC Tertiary & SHS Academic Scholarships'}\n\n${gwaNote}`,
      actions: [
        { label: 'Explore Programs & Aid', route: '/opportunities' },
        { label: 'Update GWA in Profile', route: '/profile' },
      ],
      suggestions: ['What documents am I missing?', 'What is my application status?', 'Check deadlines'],
    };
  }

  // 8. Security / MPIN / Biometrics / Passkey / Dark Mode / Settings
  if (/(mpin|pin|biometric|fingerprint|face\s*id|passkey|dark\s*mode|light\s*mode|theme|setting|security|timeout|lock)/i.test(q)) {
    const mpinState = ctx.user?.mpin_enabled ? 'already **enabled**' : 'currently **not set up yet**';
    return {
      reply: isTagalog
        ? `Sa **Settings** mo pwedeng i-configure lahat ng security at appearance options:\n• **4-Digit MPIN:** ${mpinState} (para sa mabilis na GCash-style unlock kapag nag-idle lock)\n• **Biometrics / Passkey:** I-enroll ang fingerprint o Face ID ng device mo\n• **Appearance:** Pumili ng System Default, Light Mode, o Dark Mode`
        : `You can manage all security and appearance controls inside **Settings**:\n• **4-Digit MPIN:** ${mpinState} (for fast PIN unlock without full logout)\n• **Biometrics / Passkey:** Enroll your device's Fingerprint or Face Unlock\n• **Appearance:** Switch anytime between System Default, Light Mode, and Dark Mode`,
      actions: [
        { label: 'Open Settings', route: '/settings' },
        { label: 'Accessibility Options', route: '/accessibility' },
      ],
      suggestions: ['How do I download my Scholar ID QR?', 'What is my application status?', 'Talk to Help Desk'],
    };
  }

  // 9. Announcements / Deadlines / Schedule / Notifications
  if (/(announce|news|update|deadline|calendar|schedule|event|notif|notification)/i.test(q)) {
    const latestAnn = ctx.announcements[0];
    const annText = latestAnn
      ? `\n\n📢 **Latest Advisory:** ${latestAnn.title} — ${latestAnn.message}`
      : '';
    return {
      reply: isTagalog
        ? `May **${ctx.unreadNotifs.length} unread notification(s)** ka ngayon.${annText}`
        : `You currently have **${ctx.unreadNotifs.length} unread notification(s)**.${annText}`,
      actions: [
        { label: 'View Announcements', route: '/announcements' },
        { label: 'Open Deadline Calendar', route: '/schedule' },
        { label: 'Open Notifications', route: '/notifications' },
      ],
      suggestions: ['What is my application status?', 'When is my grant payout?', 'What documents am I missing?'],
    };
  }

  // 10. Help Desk / Staff / Support / Ticket / Human
  if (/(help\s*desk|staff|human|agent|ticket|support|contact|concern|problem|issue|report|tao|kausap)/i.test(q)) {
    return {
      reply: isTagalog
        ? `Kung kailangan mo ng direct QCYDO evaluator o live staff assistance, buksan lang ang **Messages & Support** para makipag-chat sa QCYDO Help Desk o mag-file ng official support ticket.`
        : `If you need direct assistance from a QCYDO evaluator or scholarship coordinator, open **Messages & Support** to chat with the live QCYDO Help Desk or submit an official support ticket.`,
      actions: [
        { label: 'Open QCYDO Help Desk', route: '/messages' },
        { label: 'Check Application Tracker', route: '/tracker' },
      ],
      suggestions: ['What is my application status?', 'What documents am I missing?', 'How do I download my Scholar ID QR?'],
    };
  }

  // Default helpful grounded response
  const routeHint =
    currentRoute === '/vault'
      ? 'You are currently in your Document Vault.'
      : currentRoute === '/scholar-id'
      ? 'You are currently viewing your Digital Scholar ID.'
      : currentRoute === '/opportunities'
      ? 'You are currently browsing Programs & Aid.'
      : '';

  return {
    reply: isTagalog
      ? `Nandito ako para tumulong, ${firstName}! ${routeHint ? `${routeHint} ` : ''}Pwede mo akong tanungin tungkol sa:\n• Live **application status & 6-stage tracker** mo\n• Mga **kulang na documents** sa Vault mo\n• **Digital Scholar ID QR** download at QR Login\n• **Grant payout**, **renewal**, at **open scholarships**`
      : `I'm here to help, ${firstName}! ${routeHint ? `${routeHint} ` : ''}You can ask me about:\n• Your live **application status & 6-stage progress**\n• **Missing or rejected documents** in your Vault\n• **Digital Scholar ID QR** download & QR Login\n• **Grant payouts**, **renewal**, **open scholarships**, or **MPIN/Biometrics**`,
    actions: [
      { label: 'Application Tracker', route: '/tracker' },
      { label: 'Document Vault', route: '/vault' },
      { label: 'QCYDO Help Desk', route: '/messages' },
    ],
    suggestions: buildStarterSuggestions(ctx),
  };
}

async function tryGeminiGroundedReply(message, history, ctx, currentRoute) {
  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '';
  if (!apiKey) return null;

  const compactContext = {
    studentName: ctx.user?.name || ctx.registry?.full_name || 'Student',
    studentId: ctx.registry?.student_id || ctx.user?.student_id || null,
    school: ctx.registry?.school || ctx.user?.department || null,
    gwa: ctx.registry?.gwa ?? ctx.user?.gpa ?? null,
    currentRoute,
    latestApplication: ctx.latestApp
      ? {
          code: ctx.latestApp.application_code,
          program: ctx.latestApp.program_name,
          status: ctx.latestApp.status,
          stage: ctx.stageInfo?.stage,
          stageLabel: ctx.stageInfo?.label,
          amount: ctx.latestApp.amount,
          remarks: ctx.latestApp.remarks || null,
        }
      : null,
    grantAmount: ctx.registry?.grant_amount || ctx.latestApp?.amount || null,
    disbursementStatus: ctx.registry?.disbursement_status || null,
    missingCoreDocuments: ctx.missingRequirements,
    rejectedDocuments: ctx.rejectedDocs.map((d) => ({
      name: d.name,
      feedback: d.reviewer_feedback || null,
    })),
    openScholarshipCount: ctx.openScholarships.length,
    unreadNotifications: ctx.unreadNotifs.length,
    latestAnnouncement: ctx.announcements[0]?.title || null,
  };

  const systemText = [
    'You are Ask GovServe, the official EduScholar Quezon City (QCYDO) student mobile assistant.',
    'Reply concisely (2-5 short sentences or crisp bullets), warmly, and accurately in the same language the student uses (English, Tagalog, or Taglish).',
    'Ground EVERY factual claim strictly in the live student context JSON below. Never invent dates, amounts, or statuses not present in the context.',
    `Live student context: ${JSON.stringify(compactContext)}`,
  ].join('\n');

  const turns = Array.isArray(history)
    ? history.slice(-6).map((h) => ({
        role: h.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: String(h.content || '').slice(0, 600) }],
      }))
    : [];
  turns.push({ role: 'user', parts: [{ text: String(message).slice(0, 800) }] });

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 7500);
  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`;
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        system_instruction: { parts: [{ text: systemText }] },
        contents: turns,
        generationConfig: {
          temperature: 0.4,
          maxOutputTokens: 320,
        },
      }),
    });
    if (!response.ok) return null;
    const data = await response.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    return text || null;
  } catch {
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
}

// @desc   Get live welcome summary & personalized quick prompts
// @route  GET /api/assistant/welcome
const getWelcome = async (req, res) => {
  try {
    const currentRoute = String(req.query?.route || '/home');
    const ctx = await loadStudentLiveContext(req.user.id);
    const firstName = (ctx.user?.name || ctx.registry?.full_name || 'Scholar').split(' ')[0];
    const hasApp = Boolean(ctx.latestApp && ctx.stageInfo);
    const summaryLine = hasApp
      ? `Your **${ctx.latestApp.program_name}** is currently at **Stage ${ctx.stageInfo.stage}/6 (${ctx.stageInfo.label})**.`
      : `Ready to help you explore Quezon City scholarships, documents, and your Digital Scholar ID!`;

    res.json({
      greeting: `Hi ${firstName}! ${summaryLine} Ask me anything in English or Taglish.`,
      suggestions: buildStarterSuggestions(ctx, currentRoute),
      hasLiveAi: Boolean(process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY),
      unreadCount: ctx.unreadNotifs.length,
      missingDocsCount: ctx.missingRequirements.length,
    });
  } catch (error) {
    console.error('[assistantController] getWelcome error:', error);
    res.json({
      greeting: 'Hi Scholar! Ask me anything about your QC scholarship status, requirements, Scholar ID QR, or renewal.',
      suggestions: [
        'What is my application status?',
        'What documents am I missing?',
        'How do I download my Scholar ID QR?',
        'What scholarships can I apply for?',
      ],
      hasLiveAi: false,
    });
  }
};

// @desc   Ask GovServe live student assistant a question
// @route  POST /api/assistant/ask
const askAssistant = async (req, res) => {
  try {
    const message = String(req.body?.message || '').trim();
    const history = Array.isArray(req.body?.history) ? req.body.history : [];
    const currentRoute = String(req.body?.currentRoute || '/home');

    if (!message) {
      return res.status(400).json({ message: 'Please enter a question for Ask GovServe.' });
    }

    const ctx = await loadStudentLiveContext(req.user.id);
    const deterministic = generateDeterministicReply(message, ctx, currentRoute);
    const geminiText = await tryGeminiGroundedReply(message, history, ctx, currentRoute);

    return res.json({
      reply: geminiText || deterministic.reply,
      actions: deterministic.actions,
      suggestions: deterministic.suggestions,
      mode: geminiText ? 'gemini-live' : 'live-govserve',
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('[assistantController] askAssistant error:', error);
    return res.status(500).json({
      message: 'Ask GovServe is temporarily busy. Please try again in a moment.',
    });
  }
};

module.exports = {
  getWelcome,
  askAssistant,
};
