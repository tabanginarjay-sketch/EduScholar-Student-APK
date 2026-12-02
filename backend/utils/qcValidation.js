// backend/utils/qcValidation.js
// Official Quezon City 142-Barangay Residency & QC Schools Validator

const QC_DISTRICTS_CATALOG = [
  {
    district: 'District 1',
    zipCode: '1105',
    barangays: [
      'Alicia', 'Bagong Pag-asa', 'Bahay Toro', 'Balingasa', 'Bungad', 'Damar', 'Damayan',
      'Del Monte', 'Katipunan', 'Lourdes', 'Maharlika', 'Manresa', 'Mariblo', 'Masambong',
      'N.S. Amoranto (Gintong Silahis)', 'Nayong Kanluran', 'Paang Bundok', 'Pag-ibig sa Nayon',
      'Paltok', 'Paraiso', 'Phil-Am', 'Project 6', 'Ramon Magsaysay', 'Saint Peter', 'Salvacion',
      'San Antonio', 'San Isidro Labrador', 'San Jose', 'Santa Cruz', 'Santa Teresita',
      'Santo Cristo', 'Santo Domingo (Matalahib)', 'Siena', 'Talayan', 'Vasra',
      'Veterans Village', 'West Triangle',
    ],
  },
  {
    district: 'District 2',
    zipCode: '1121',
    barangays: ['Bagong Silangan', 'Batasan Hills', 'Commonwealth', 'Holy Spirit', 'Payatas'],
  },
  {
    district: 'District 3',
    zipCode: '1109',
    barangays: [
      'Amihan', 'Bagumbayan', 'Bagumbuhay', 'Bayanihan', 'Blue Ridge A', 'Blue Ridge B',
      'Camp Aguinaldo', 'Claro', 'Dioquino Zobel', 'Duyan-duyan', 'E. Rodriguez', 'East Kamias',
      'Escopa I', 'Escopa II', 'Escopa III', 'Escopa IV', 'Libis', 'Loyola Heights', 'Mangga',
      'Marilag', 'Masagana', 'Matandang Balara', 'Milagrosa', 'Pansol', 'Quirino 2-A',
      'Quirino 2-B', 'Quirino 2-C', 'Quirino 3-A', 'Saint Ignatius', 'San Roque', 'Silangan',
      'Socorro', 'Tagumpay', 'Ugong Norte', 'Villa Maria Clara', 'West Kamias', 'White Plains',
    ],
  },
  {
    district: 'District 4',
    zipCode: '1101',
    barangays: [
      'Bagong Lipunan ng Crame', 'Botocan', 'Central', 'Damayang Lagi', 'Don Manuel',
      'Doña Aurora', 'Doña Imelda', 'Doña Josefa', 'Horseshoe', 'Immaculate Concepcion',
      'Kalusugan', 'Kamuning', 'Kaunlaran', 'Kristong Hari', 'Krus na Ligas', 'Laging Handa',
      'Malaya', 'Mariana', 'Obrero', 'Old Capitol Site', 'Paligsahan', 'Pinagkaisahan',
      'Pinyahan', 'Roxas', 'Sacred Heart', 'San Isidro Galas', 'San Martin de Porres',
      'San Vicente', 'Santol', 'Santo Niño', 'Sikatuna Village', 'South Triangle', 'Tatalon',
      'Teachers Village East', 'Teachers Village West', 'U.P. Campus', 'U.P. Village', 'Valencia',
    ],
  },
  {
    district: 'District 5',
    zipCode: '1118',
    barangays: [
      'Bagbag', 'Capri', 'Fairview', 'Greater Lagro', 'Gulod', 'Kaligayahan', 'Nagkaisang Nayon',
      'North Fairview', 'Novaliches Proper', 'Pasong Putik Proper', 'San Agustin',
      'San Bartolome', 'Sta. Lucia', 'Sta. Monica',
    ],
  },
  {
    district: 'District 6',
    zipCode: '1116',
    barangays: [
      'Apolonio Samson', 'Baesa', 'Balong Bato', 'Culiat', 'New Era', 'Pasong Tamo',
      'Sangandaan', 'Sauyo', 'Talipapa', 'Tandang Sora', 'Unang Sigaw',
    ],
  },
];

const QC_OFFICIAL_SCHOOL_NAMES = [
  'Quezon City University (QCU) — San Bartolome Main Campus',
  'Quezon City University (QCU)',
  'Quezon City University',
  'Quezon City University (QCU) — Batasan Campus',
  'Quezon City University (QCU) — San Francisco Campus',
  'University of the Philippines Diliman (UP Diliman)',
  'Polytechnic University of the Philippines — Quezon City (PUP QC)',
  'Philippine Science High School — Main Campus (PSHS-MC)',
  'Bestlink College of the Philippines (BCP)',
  'Ateneo de Manila University (ADMU)',
  'Miriam College (MC)',
  'New Era University (NEU)',
  'Far Eastern University — Diliman (FEU Diliman)',
  'FEU — Dr. Nicanor Reyes Medical Foundation (FEU-NRMF)',
  'Technological Institute of the Philippines — Quezon City (TIP-QC)',
  'Trinity University of Asia (TUA)',
  'Our Lady of Fatima University — Quezon City (OLFU-QC)',
  'National University — Fairview (NU Fairview)',
  'University of the East Ramon Magsaysay Memorial Medical Center (UERMMMCI)',
  'St. Paul University Quezon City (SPUQC)',
  "St. Joseph's College of Quezon City (SJCQC)",
  "St. Luke's Medical Center College of Medicine (SLMCCM)",
  'Philippine School of Business Administration — Quezon City (PSBA-QC)',
  'National College of Business and Arts — Cubao (NCBA Cubao)',
  'National College of Business and Arts — Fairview (NCBA Fairview)',
  'World Citi Colleges — Quezon City (WCC-QC)',
  'Central Colleges of the Philippines (CCP)',
  'AMA Computer University — Main Campus (Project 8, QC)',
  'AMA Computer College — Fairview',
  'STI College — Cubao',
  'STI College — Fairview',
  'STI College — Muñoz-EDSA',
  'STI College — Novaliches',
  'UST Angelicum College',
  'Siena College of Quezon City',
  'CIIT College of Arts and Technology',
  'Diliman College',
  'Dr. Carlos S. Lanting College (DCLC)',
  'Metro Manila College (MMC)',
  'Our Lady of Lourdes Technological College (OLLTC)',
  "St. Mary's College of Quezon City (SMCQC)",
  'St. Bernadette of Lourdes College (SBLC)',
  'Philippine Women’s University — CDCEC Quezon City',
  'Republican College',
  'Asian College — Quezon City',
  'Gardner College — Diliman',
  'Informatics College — Eastwood / Northgate',
  'Access Computer College — Cubao / Fairview / Lagro',
  'ABE International Business College — Cubao',
  'Systems Plus Computer College — Cubao (SPCC)',
  'Claret School of Quezon City',
  'Lourdes School of Quezon City (LSQC)',
  'Grace Christian College (GCC)',
  'School of Saint Anthony (SSA) — Lagro',
  'Immaculate Conception Cathedral School (ICCS)',
  'Holy Spirit School of Quezon City',
  'Sacred Heart Academy of Novaliches (SHAN)',
  'Datamex College of Saint Adeline — Fairview / Novaliches',
  'Electron College of Technical Education — Novaliches / Muñoz',
  'Quezon City Science High School (QCSHS)',
  'Quezon City High School (QCHS)',
  'Ramon Magsaysay (Cubao) High School',
  'Commonwealth High School',
  'Batasan Hills National High School',
  'Novaliches High School',
  'Lagro High School',
  'San Francisco High School (SFHS)',
  'Judge Feliciano Belmonte Sr. High School',
  'Justice Cecilia Muñoz Palma High School',
  'Bagong Silangan High School',
  'Camp Gen. Emilio Aguinaldo High School',
  'Don Alejandro Roces Sr. Science-Technology High School',
  'Flora A. Ylagan High School',
  'Carlos L. Albert High School',
  'Manuel A. Roxas High School',
  'Krus na Ligas High School',
  'Ernesto Rondon High School',
  'Sergio Osmeña Sr. High School',
  'E. Rodriguez Jr. High School',
  'Juan Sumulong High School',
  'Quirino High School',
  'Carlos P. Garcia High School',
  'Ponciano Bernardo High School',
  'North Fairview High School',
  'San Bartolome High School',
  'Sta. Lucia High School',
  'Doña Rosario High School',
  'Maligaya High School',
  'New Era High School',
  'Tandang Sora National High School',
  'Sauyo High School',
  'Culiat High School',
  'Ismael Mathay Sr. High School',
  'TESDA — Quezon City District Training & Assessment Center',
  'Quezon City Skills and Livelihood Foundation (QCSLF)',
  'ACLC College — Cubao / Commonwealth / North EDSA',
  'Samson College of Science and Technology',
  'Interface Computer College — Cubao',
  'St. Claire College of Caloocan (QCYDO Accredited Partner)',
  'St. Claire College of Caloocan',
];

const ALL_BARANGAYS = QC_DISTRICTS_CATALOG.flatMap((g) =>
  g.barangays.map((b) => ({ barangay: b, district: g.district, zipCode: g.zipCode }))
);

function normalizeKey(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/^brgy\.?\s+|^barangay\s+/i, '')
    .replace(/[’'`]/g, '')
    .replace(/\bsto\.?\b/g, 'santo')
    .replace(/\bsta\.?\b/g, 'santa')
    .replace(/\bst\.?\b/g, 'saint')
    .replace(/\bu\.p\.?\b/g, 'up')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const NORMALIZED_SCHOOL_MAP = new Map(
  QC_OFFICIAL_SCHOOL_NAMES.map((name) => [normalizeKey(name), name])
);

function resolveOfficialQcBarangay(input) {
  if (!input || !String(input).trim()) return null;
  const cleaned = normalizeKey(input);
  if (!cleaned || /^\d+$/.test(cleaned)) return null;

  const exact = ALL_BARANGAYS.find((e) => normalizeKey(e.barangay) === cleaned);
  if (exact) return exact;

  if (cleaned === 'balon bato') return ALL_BARANGAYS.find((e) => e.barangay === 'Balong Bato') || null;
  if (cleaned === 'krus na ligtas') return ALL_BARANGAYS.find((e) => e.barangay === 'Krus na Ligas') || null;
  if (cleaned === 'don manuel don miguel') return ALL_BARANGAYS.find((e) => e.barangay === 'Don Manuel') || null;

  const baseMatch = ALL_BARANGAYS.find((e) => {
    const base = normalizeKey(e.barangay.replace(/\([^)]*\)/g, ''));
    return base === cleaned;
  });
  return baseMatch || null;
}

function resolveOfficialQcSchool(input) {
  if (!input || !String(input).trim()) return null;
  const cleaned = normalizeKey(input);
  return NORMALIZED_SCHOOL_MAP.get(cleaned) || null;
}

const NON_QC_LOCATIONS_REGEX =
  /\b(makati|taguig|bgc|bonifacio global city|pasig|caloocan|marikina|mandaluyong|pasay|paranaque|parañaque|las\s*pinas|las\s*piñas|muntinlupa|valenzuela|malabon|navotas|pateros|san\s*juan\s*city|city\s*of\s*manila|manila\s*city|tondo|ermita|malate|sampaloc|binondo|intramuros|cavite|laguna|bulacan|rizal|antipolo|cainta|taytay|san\s*mateo|montalban|rodriguez\s*rizal|cebu|davao|iloilo|baguio|pampanga|batangas|tarlac|pangasinan|bicol|cagayan|zamboanga|bacolod)\b/i;

const PLACEHOLDER_ADDRESS_REGEX =
  /^(diyan|dito|jan|dyan|sa\s*gilid|gigilid|sa\s*tabi|tabi|secret|wala|none|n\/a|na|null|test|asdf|qwer|xxx|\.+|-+|\?+)$|\b(diyan\s+lang|dito\s+lang|sa\s+gigilid|sa\s+gilid\s+lang|ewan|basta|kahit\s+saan|secret\s+lang)\b/i;

function validateQcStreetAddress(streetAddress) {
  const trimmed = String(streetAddress || '').trim();
  if (!trimmed) {
    return { valid: false, message: 'Please enter your Quezon City street address.' };
  }
  if (trimmed.length < 6 || !/[a-zA-Z]{2,}/.test(trimmed)) {
    return {
      valid: false,
      message: 'Please enter a complete Quezon City street address (e.g., Blk 4 Lot 12, Commonwealth Ave.).',
    };
  }
  if (PLACEHOLDER_ADDRESS_REGEX.test(trimmed)) {
    return {
      valid: false,
      message: 'Please enter your actual Quezon City house/unit number and street name.',
    };
  }
  const nonQcMatch = trimmed.match(NON_QC_LOCATIONS_REGEX);
  if (nonQcMatch) {
    return {
      valid: false,
      message: `Residency is restricted to Quezon City only ("${nonQcMatch[0]}" is outside Quezon City).`,
    };
  }
  return { valid: true };
}

module.exports = {
  QC_DISTRICTS_CATALOG,
  QC_OFFICIAL_SCHOOL_NAMES,
  resolveOfficialQcBarangay,
  resolveOfficialQcSchool,
  validateQcStreetAddress,
};
