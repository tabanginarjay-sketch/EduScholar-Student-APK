/**
 * Official Quezon City Schools & 142-Barangay Residency Directory
 * Strictly scoped to Quezon City (6 Congressional Districts, 142 Official Barangays,
 * QCYDO Accredited Partner Schools, QC State/LGU Universities, Private HEIs,
 * DepEd QC Public Senior High Schools, and QC TVET Centers).
 */

export type QcSchoolCategory =
  | 'LGU / State'
  | 'Private HEI'
  | 'Public SHS'
  | 'TVET / Partner';

export interface QcSchoolOption {
  name: string;
  shortName: string;
  category: QcSchoolCategory;
  district: string;
  barangay: string;
  accredited?: boolean;
  aliases?: string[];
}

export interface QcDistrictGroup {
  district: 'District 1' | 'District 2' | 'District 3' | 'District 4' | 'District 5' | 'District 6';
  label: string;
  defaultZip: string;
  barangays: string[];
}

export const QC_SCHOOL_CATEGORIES: Array<'All' | QcSchoolCategory> = [
  'All',
  'LGU / State',
  'Private HEI',
  'Public SHS',
  'TVET / Partner',
];

export const QC_SCHOOLS: QcSchoolOption[] = [
  // ── LGU & State Universities / National Science Schools in Quezon City ──
  {
    name: 'Quezon City University (QCU) — San Bartolome Main Campus',
    shortName: 'QCU Main',
    category: 'LGU / State',
    district: 'District 5',
    barangay: 'San Bartolome',
    accredited: true,
    aliases: ['Quezon City University', 'Quezon City University (QCU)', 'QCU', 'QCPU', 'San Bartolome'],
  },
  {
    name: 'Quezon City University (QCU) — Batasan Campus',
    shortName: 'QCU Batasan',
    category: 'LGU / State',
    district: 'District 2',
    barangay: 'Batasan Hills',
    accredited: true,
    aliases: ['QCU Batasan', 'Batasan QCU'],
  },
  {
    name: 'Quezon City University (QCU) — San Francisco Campus',
    shortName: 'QCU San Francisco',
    category: 'LGU / State',
    district: 'District 1',
    barangay: 'Santo Cristo',
    accredited: true,
    aliases: ['QCU San Francisco', 'QCU Frisco', 'QCU SF'],
  },
  {
    name: 'University of the Philippines Diliman (UP Diliman)',
    shortName: 'UP Diliman',
    category: 'LGU / State',
    district: 'District 4',
    barangay: 'U.P. Campus',
    accredited: true,
    aliases: ['UP', 'UPD', 'University of the Philippines', 'Diliman'],
  },
  {
    name: 'Polytechnic University of the Philippines — Quezon City (PUP QC)',
    shortName: 'PUP QC',
    category: 'LGU / State',
    district: 'District 2',
    barangay: 'Commonwealth',
    accredited: true,
    aliases: ['PUP', 'PUP Quezon City', 'PUP Commonwealth'],
  },
  {
    name: 'Philippine Science High School — Main Campus (PSHS-MC)',
    shortName: 'PSHS Main',
    category: 'LGU / State',
    district: 'District 1',
    barangay: 'Bagong Pag-asa',
    accredited: true,
    aliases: ['Pisay', 'PSHS', 'Philippine Science High School'],
  },

  // ── Private Universities & Colleges in Quezon City ──
  {
    name: 'Bestlink College of the Philippines (BCP)',
    shortName: 'BCP',
    category: 'Private HEI',
    district: 'District 5',
    barangay: 'Kaligayahan',
    accredited: true,
    aliases: ['Bestlink', 'BCP Novaliches', 'BCP Millionaires Village', 'BCP Main'],
  },
  {
    name: 'Ateneo de Manila University (ADMU)',
    shortName: 'ADMU',
    category: 'Private HEI',
    district: 'District 3',
    barangay: 'Loyola Heights',
    accredited: true,
    aliases: ['Ateneo', 'ADMU', 'Katipunan'],
  },
  {
    name: 'Miriam College (MC)',
    shortName: 'Miriam College',
    category: 'Private HEI',
    district: 'District 3',
    barangay: 'Loyola Heights',
    accredited: true,
    aliases: ['MC', 'Miriam', 'Maryknoll'],
  },
  {
    name: 'New Era University (NEU)',
    shortName: 'NEU',
    category: 'Private HEI',
    district: 'District 6',
    barangay: 'New Era',
    accredited: true,
    aliases: ['New Era', 'NEU Central'],
  },
  {
    name: 'Far Eastern University — Diliman (FEU Diliman)',
    shortName: 'FEU Diliman',
    category: 'Private HEI',
    district: 'District 2',
    barangay: 'Holy Spirit',
    aliases: ['FEU', 'FERN', 'FEU-FERN'],
  },
  {
    name: 'FEU — Dr. Nicanor Reyes Medical Foundation (FEU-NRMF)',
    shortName: 'FEU-NRMF',
    category: 'Private HEI',
    district: 'District 5',
    barangay: 'Fairview',
    aliases: ['FEU NRMF', 'NRMF', 'Regalado'],
  },
  {
    name: 'Technological Institute of the Philippines — Quezon City (TIP-QC)',
    shortName: 'TIP QC',
    category: 'Private HEI',
    district: 'District 3',
    barangay: 'Duyan-duyan',
    accredited: true,
    aliases: ['TIP', 'TIP Cubao', 'TIP Aurora'],
  },
  {
    name: 'Trinity University of Asia (TUA)',
    shortName: 'TUA',
    category: 'Private HEI',
    district: 'District 4',
    barangay: 'Damayang Lagi',
    aliases: ['Trinity', 'TUA QC', 'E. Rodriguez'],
  },
  {
    name: 'Our Lady of Fatima University — Quezon City (OLFU-QC)',
    shortName: 'OLFU QC',
    category: 'Private HEI',
    district: 'District 5',
    barangay: 'Greater Lagro',
    aliases: ['OLFU', 'Fatima', 'Fatima Lagro', 'Fatima Fairview'],
  },
  {
    name: 'National University — Fairview (NU Fairview)',
    shortName: 'NU Fairview',
    category: 'Private HEI',
    district: 'District 5',
    barangay: 'Greater Lagro',
    aliases: ['NU', 'SM Fairview NU'],
  },
  {
    name: 'University of the East Ramon Magsaysay Memorial Medical Center (UERMMMCI)',
    shortName: 'UERM',
    category: 'Private HEI',
    district: 'District 4',
    barangay: 'Doña Imelda',
    aliases: ['UERM', 'UE Medical'],
  },
  {
    name: 'St. Paul University Quezon City (SPUQC)',
    shortName: 'SPUQC',
    category: 'Private HEI',
    district: 'District 4',
    barangay: 'Mariana',
    aliases: ['St. Paul', 'Saint Paul QC'],
  },
  {
    name: "St. Joseph's College of Quezon City (SJCQC)",
    shortName: 'SJCQC',
    category: 'Private HEI',
    district: 'District 4',
    barangay: 'Kalusugan',
    aliases: ['St. Joseph', 'Saint Joseph QC'],
  },
  {
    name: "St. Luke's Medical Center College of Medicine (SLMCCM)",
    shortName: 'SLMCCM',
    category: 'Private HEI',
    district: 'District 4',
    barangay: 'Kalusugan',
    aliases: ['St. Lukes', 'Saint Lukes'],
  },
  {
    name: 'Philippine School of Business Administration — Quezon City (PSBA-QC)',
    shortName: 'PSBA QC',
    category: 'Private HEI',
    district: 'District 3',
    barangay: 'Loyola Heights',
    aliases: ['PSBA', 'PSBA Aurora'],
  },
  {
    name: 'National College of Business and Arts — Cubao (NCBA Cubao)',
    shortName: 'NCBA Cubao',
    category: 'Private HEI',
    district: 'District 3',
    barangay: 'Socorro',
    aliases: ['NCBA', 'NCBA Aurora'],
  },
  {
    name: 'National College of Business and Arts — Fairview (NCBA Fairview)',
    shortName: 'NCBA Fairview',
    category: 'Private HEI',
    district: 'District 5',
    barangay: 'Fairview',
    aliases: ['NCBA Regalado'],
  },
  {
    name: 'World Citi Colleges — Quezon City (WCC-QC)',
    shortName: 'WCC QC',
    category: 'Private HEI',
    district: 'District 3',
    barangay: 'Quirino 2-A',
    aliases: ['WCC', 'World Citi', 'Anonas'],
  },
  {
    name: 'Central Colleges of the Philippines (CCP)',
    shortName: 'CCP',
    category: 'Private HEI',
    district: 'District 4',
    barangay: 'Doña Imelda',
    aliases: ['CCP Aurora'],
  },
  {
    name: 'AMA Computer University — Main Campus (Project 8, QC)',
    shortName: 'AMA Main QC',
    category: 'Private HEI',
    district: 'District 1',
    barangay: 'Bahay Toro',
    aliases: ['AMA', 'AMACU', 'AMA Project 8'],
  },
  {
    name: 'AMA Computer College — Fairview',
    shortName: 'AMA Fairview',
    category: 'Private HEI',
    district: 'District 5',
    barangay: 'Fairview',
    aliases: ['AMACC Fairview'],
  },
  {
    name: 'STI College — Cubao',
    shortName: 'STI Cubao',
    category: 'Private HEI',
    district: 'District 3',
    barangay: 'Socorro',
    aliases: ['STI'],
  },
  {
    name: 'STI College — Fairview',
    shortName: 'STI Fairview',
    category: 'Private HEI',
    district: 'District 5',
    barangay: 'Fairview',
    aliases: ['STI Regalado'],
  },
  {
    name: 'STI College — Muñoz-EDSA',
    shortName: 'STI Muñoz',
    category: 'Private HEI',
    district: 'District 1',
    barangay: 'Veterans Village',
    aliases: ['STI Munoz', 'STI North EDSA'],
  },
  {
    name: 'STI College — Novaliches',
    shortName: 'STI Novaliches',
    category: 'Private HEI',
    district: 'District 5',
    barangay: 'Novaliches Proper',
    aliases: ['STI Nova'],
  },
  {
    name: 'UST Angelicum College',
    shortName: 'UST Angelicum',
    category: 'Private HEI',
    district: 'District 1',
    barangay: 'Santo Domingo (Matalahib)',
    aliases: ['Angelicum', 'Angelicum College'],
  },
  {
    name: 'Siena College of Quezon City',
    shortName: 'Siena QC',
    category: 'Private HEI',
    district: 'District 1',
    barangay: 'Siena',
    aliases: ['Siena', 'Del Monte'],
  },
  {
    name: 'CIIT College of Arts and Technology',
    shortName: 'CIIT QC',
    category: 'Private HEI',
    district: 'District 4',
    barangay: 'Sacred Heart',
    aliases: ['CIIT', 'Kamuning'],
  },
  {
    name: 'Diliman College',
    shortName: 'Diliman College',
    category: 'Private HEI',
    district: 'District 2',
    barangay: 'Commonwealth',
    aliases: ['Diliman Preparatory'],
  },
  {
    name: 'Dr. Carlos S. Lanting College (DCLC)',
    shortName: 'Lanting College',
    category: 'Private HEI',
    district: 'District 6',
    barangay: 'Talipapa',
    aliases: ['DCLC', 'Lanting', 'Tandang Sora'],
  },
  {
    name: 'Metro Manila College (MMC)',
    shortName: 'MMC',
    category: 'Private HEI',
    district: 'District 5',
    barangay: 'Kaligayahan',
    aliases: ['MMC Novaliches', 'Jordan Plains'],
  },
  {
    name: 'Our Lady of Lourdes Technological College (OLLTC)',
    shortName: 'OLLTC',
    category: 'Private HEI',
    district: 'District 5',
    barangay: 'Novaliches Proper',
    aliases: ['OLLTC Nova'],
  },
  {
    name: "St. Mary's College of Quezon City (SMCQC)",
    shortName: 'SMCQC',
    category: 'Private HEI',
    district: 'District 4',
    barangay: 'South Triangle',
    aliases: ['St. Marys', 'Mother Ignacia'],
  },
  {
    name: 'St. Bernadette of Lourdes College (SBLC)',
    shortName: 'SBLC',
    category: 'Private HEI',
    district: 'District 5',
    barangay: 'Fairview',
    aliases: ['St. Bernadette'],
  },
  {
    name: 'Philippine Women’s University — CDCEC Quezon City',
    shortName: 'PWU QC',
    category: 'Private HEI',
    district: 'District 1',
    barangay: 'Phil-Am',
    aliases: ['PWU', 'PWU EDSA'],
  },
  {
    name: 'Republican College',
    shortName: 'Republican College',
    category: 'Private HEI',
    district: 'District 3',
    barangay: 'Socorro',
    aliases: ['Murphy'],
  },
  {
    name: 'Asian College — Quezon City',
    shortName: 'Asian College QC',
    category: 'Private HEI',
    district: 'District 3',
    barangay: 'Socorro',
    aliases: ['ACT Cubao'],
  },
  {
    name: 'Gardner College — Diliman',
    shortName: 'Gardner Diliman',
    category: 'Private HEI',
    district: 'District 1',
    barangay: 'Vasra',
    aliases: ['Gardner', 'North Ave'],
  },
  {
    name: 'Informatics College — Eastwood / Northgate',
    shortName: 'Informatics QC',
    category: 'Private HEI',
    district: 'District 3',
    barangay: 'Bagumbayan',
    aliases: ['Informatics'],
  },
  {
    name: 'Access Computer College — Cubao / Fairview / Lagro',
    shortName: 'Access QC',
    category: 'Private HEI',
    district: 'District 5',
    barangay: 'Greater Lagro',
    aliases: ['Access Cubao', 'Access Fairview', 'Access Lagro'],
  },
  {
    name: 'ABE International Business College — Cubao',
    shortName: 'ABE Cubao',
    category: 'Private HEI',
    district: 'District 3',
    barangay: 'Socorro',
    aliases: ['ABE'],
  },
  {
    name: 'Systems Plus Computer College — Cubao (SPCC)',
    shortName: 'SPCC Cubao',
    category: 'Private HEI',
    district: 'District 3',
    barangay: 'Socorro',
    aliases: ['SPCC'],
  },
  {
    name: 'Claret School of Quezon City',
    shortName: 'Claret QC',
    category: 'Private HEI',
    district: 'District 4',
    barangay: 'U.P. Village',
    aliases: ['Claret'],
  },
  {
    name: 'Lourdes School of Quezon City (LSQC)',
    shortName: 'LSQC',
    category: 'Private HEI',
    district: 'District 1',
    barangay: 'Santa Teresita',
    aliases: ['Lourdes QC'],
  },
  {
    name: 'Grace Christian College (GCC)',
    shortName: 'GCC',
    category: 'Private HEI',
    district: 'District 1',
    barangay: 'Santo Domingo (Matalahib)',
    aliases: ['Grace Christian'],
  },
  {
    name: 'School of Saint Anthony (SSA) — Lagro',
    shortName: 'SSA Lagro',
    category: 'Private HEI',
    district: 'District 5',
    barangay: 'Greater Lagro',
    aliases: ['SSA', 'Saint Anthony'],
  },
  {
    name: 'Immaculate Conception Cathedral School (ICCS)',
    shortName: 'ICCS',
    category: 'Private HEI',
    district: 'District 4',
    barangay: 'Immaculate Concepcion',
    aliases: ['ICCS Cubao'],
  },
  {
    name: 'Holy Spirit School of Quezon City',
    shortName: 'HSS QC',
    category: 'Private HEI',
    district: 'District 3',
    barangay: 'Socorro',
    aliases: ['Holy Spirit School'],
  },
  {
    name: 'Sacred Heart Academy of Novaliches (SHAN)',
    shortName: 'SHAN',
    category: 'Private HEI',
    district: 'District 5',
    barangay: 'Novaliches Proper',
    aliases: ['Sacred Heart Novaliches'],
  },
  {
    name: 'Datamex College of Saint Adeline — Fairview / Novaliches',
    shortName: 'Datamex QC',
    category: 'Private HEI',
    district: 'District 5',
    barangay: 'Fairview',
    aliases: ['Datamex'],
  },
  {
    name: 'Electron College of Technical Education — Novaliches / Muñoz',
    shortName: 'Electron QC',
    category: 'Private HEI',
    district: 'District 5',
    barangay: 'Novaliches Proper',
    aliases: ['Electron'],
  },

  // ── DepEd Quezon City Public Science & Senior High Schools ──
  {
    name: 'Quezon City Science High School (QCSHS)',
    shortName: 'QCSHS (Quesci)',
    category: 'Public SHS',
    district: 'District 1',
    barangay: 'Santo Cristo',
    accredited: true,
    aliases: ['Quesci', 'QC Sci High', 'Bago Bantay'],
  },
  {
    name: 'Quezon City High School (QCHS)',
    shortName: 'QCHS',
    category: 'Public SHS',
    district: 'District 4',
    barangay: 'Kamuning',
    aliases: ['QC High'],
  },
  {
    name: 'Ramon Magsaysay (Cubao) High School',
    shortName: 'RMCHS',
    category: 'Public SHS',
    district: 'District 4',
    barangay: 'Pinagkaisahan',
    aliases: ['RMCHS', 'Magsaysay Cubao'],
  },
  {
    name: 'Commonwealth High School',
    shortName: 'Commonwealth HS',
    category: 'Public SHS',
    district: 'District 2',
    barangay: 'Commonwealth',
    aliases: ['CHS'],
  },
  {
    name: 'Batasan Hills National High School',
    shortName: 'Batasan Hills NHS',
    category: 'Public SHS',
    district: 'District 2',
    barangay: 'Batasan Hills',
    aliases: ['BHNHS'],
  },
  {
    name: 'Novaliches High School',
    shortName: 'Novaliches HS',
    category: 'Public SHS',
    district: 'District 5',
    barangay: 'Novaliches Proper',
    aliases: ['NHS', 'Nova High'],
  },
  {
    name: 'Lagro High School',
    shortName: 'Lagro HS',
    category: 'Public SHS',
    district: 'District 5',
    barangay: 'Greater Lagro',
    aliases: ['LHS'],
  },
  {
    name: 'San Francisco High School (SFHS)',
    shortName: 'SFHS',
    category: 'Public SHS',
    district: 'District 1',
    barangay: 'Santo Cristo',
    aliases: ['Frisco High', 'Bago Bantay'],
  },
  {
    name: 'Judge Feliciano Belmonte Sr. High School',
    shortName: 'JFBSHS',
    category: 'Public SHS',
    district: 'District 2',
    barangay: 'Holy Spirit',
    aliases: ['Belmonte HS'],
  },
  {
    name: 'Justice Cecilia Muñoz Palma High School',
    shortName: 'JCMPHS',
    category: 'Public SHS',
    district: 'District 2',
    barangay: 'Payatas',
    aliases: ['Payatas HS', 'Palma HS'],
  },
  {
    name: 'Bagong Silangan High School',
    shortName: 'Bagong Silangan HS',
    category: 'Public SHS',
    district: 'District 2',
    barangay: 'Bagong Silangan',
    aliases: ['BSHS'],
  },
  {
    name: 'Camp Gen. Emilio Aguinaldo High School',
    shortName: 'Camp Aguinaldo HS',
    category: 'Public SHS',
    district: 'District 3',
    barangay: 'Camp Aguinaldo',
    aliases: ['CGEAHS'],
  },
  {
    name: 'Don Alejandro Roces Sr. Science-Technology High School',
    shortName: 'Roces Sci-Tech HS',
    category: 'Public SHS',
    district: 'District 4',
    barangay: 'Obrero',
    aliases: ['DARSSTHS', 'Roces HS'],
  },
  {
    name: 'Flora A. Ylagan High School',
    shortName: 'Flora Ylagan HS',
    category: 'Public SHS',
    district: 'District 4',
    barangay: 'Pinyahan',
    aliases: ['FAYHS'],
  },
  {
    name: 'Carlos L. Albert High School',
    shortName: 'Carlos Albert HS',
    category: 'Public SHS',
    district: 'District 4',
    barangay: 'Santol',
    aliases: ['CLAHS'],
  },
  {
    name: 'Manuel A. Roxas High School',
    shortName: 'Roxas HS',
    category: 'Public SHS',
    district: 'District 4',
    barangay: 'Roxas',
    aliases: ['MARHS'],
  },
  {
    name: 'Krus na Ligas High School',
    shortName: 'Krus na Ligas HS',
    category: 'Public SHS',
    district: 'District 4',
    barangay: 'Krus na Ligas',
    aliases: ['KNLHS'],
  },
  {
    name: 'Ernesto Rondon High School',
    shortName: 'Ernesto Rondon HS',
    category: 'Public SHS',
    district: 'District 1',
    barangay: 'Project 6',
    aliases: ['ERHS'],
  },
  {
    name: 'Sergio Osmeña Sr. High School',
    shortName: 'Osmeña HS',
    category: 'Public SHS',
    district: 'District 1',
    barangay: 'Masambong',
    aliases: ['SOSHS'],
  },
  {
    name: 'E. Rodriguez Jr. High School',
    shortName: 'E. Rodriguez HS',
    category: 'Public SHS',
    district: 'District 1',
    barangay: 'N.S. Amoranto (Gintong Silahis)',
    aliases: ['ERJHS'],
  },
  {
    name: 'Juan Sumulong High School',
    shortName: 'Sumulong HS',
    category: 'Public SHS',
    district: 'District 3',
    barangay: 'Socorro',
    aliases: ['JSHS'],
  },
  {
    name: 'Quirino High School',
    shortName: 'Quirino HS',
    category: 'Public SHS',
    district: 'District 3',
    barangay: 'Duyan-duyan',
    aliases: ['QHS', 'Project 3'],
  },
  {
    name: 'Carlos P. Garcia High School',
    shortName: 'CPG HS',
    category: 'Public SHS',
    district: 'District 3',
    barangay: 'E. Rodriguez',
    aliases: ['CPGHS'],
  },
  {
    name: 'Ponciano Bernardo High School',
    shortName: 'Ponciano Bernardo HS',
    category: 'Public SHS',
    district: 'District 4',
    barangay: 'Kaunlaran',
    aliases: ['PBHS'],
  },
  {
    name: 'North Fairview High School',
    shortName: 'North Fairview HS',
    category: 'Public SHS',
    district: 'District 5',
    barangay: 'North Fairview',
    aliases: ['NFHS'],
  },
  {
    name: 'San Bartolome High School',
    shortName: 'San Bartolome HS',
    category: 'Public SHS',
    district: 'District 5',
    barangay: 'San Bartolome',
    aliases: ['SBHS'],
  },
  {
    name: 'Sta. Lucia High School',
    shortName: 'Sta. Lucia HS',
    category: 'Public SHS',
    district: 'District 5',
    barangay: 'Sta. Lucia',
    aliases: ['SLHS', 'Santa Lucia HS'],
  },
  {
    name: 'Doña Rosario High School',
    shortName: 'Doña Rosario HS',
    category: 'Public SHS',
    district: 'District 5',
    barangay: 'Novaliches Proper',
    aliases: ['DRHS'],
  },
  {
    name: 'Maligaya High School',
    shortName: 'Maligaya HS',
    category: 'Public SHS',
    district: 'District 5',
    barangay: 'Pasong Putik Proper',
    aliases: ['MHS'],
  },
  {
    name: 'New Era High School',
    shortName: 'New Era HS',
    category: 'Public SHS',
    district: 'District 6',
    barangay: 'New Era',
    aliases: ['NEHS'],
  },
  {
    name: 'Tandang Sora National High School',
    shortName: 'Tandang Sora NHS',
    category: 'Public SHS',
    district: 'District 6',
    barangay: 'Tandang Sora',
    aliases: ['TSNHS'],
  },
  {
    name: 'Sauyo High School',
    shortName: 'Sauyo HS',
    category: 'Public SHS',
    district: 'District 6',
    barangay: 'Sauyo',
    aliases: ['SHS Sauyo'],
  },
  {
    name: 'Culiat High School',
    shortName: 'Culiat HS',
    category: 'Public SHS',
    district: 'District 6',
    barangay: 'Culiat',
    aliases: ['CHS Culiat'],
  },
  {
    name: 'Ismael Mathay Sr. High School',
    shortName: 'Ismael Mathay HS',
    category: 'Public SHS',
    district: 'District 6',
    barangay: 'Sangandaan',
    aliases: ['IMSHS'],
  },

  // ── TVET & QCYDO Accredited Partner Institutions ──
  {
    name: 'TESDA — Quezon City District Training & Assessment Center',
    shortName: 'TESDA QC',
    category: 'TVET / Partner',
    district: 'District 2',
    barangay: 'Batasan Hills',
    accredited: true,
    aliases: ['TESDA', 'TESDA Quezon City'],
  },
  {
    name: 'Quezon City Skills and Livelihood Foundation (QCSLF)',
    shortName: 'QCSLF',
    category: 'TVET / Partner',
    district: 'District 4',
    barangay: 'Central',
    accredited: true,
    aliases: ['QC Skills', 'City Hall Livelihood'],
  },
  {
    name: 'ACLC College — Cubao / Commonwealth / North EDSA',
    shortName: 'ACLC QC',
    category: 'TVET / Partner',
    district: 'District 3',
    barangay: 'Socorro',
    aliases: ['ACLC'],
  },
  {
    name: 'Samson College of Science and Technology',
    shortName: 'Samson QC',
    category: 'TVET / Partner',
    district: 'District 3',
    barangay: 'Socorro',
    aliases: ['Samson'],
  },
  {
    name: 'Interface Computer College — Cubao',
    shortName: 'Interface QC',
    category: 'TVET / Partner',
    district: 'District 3',
    barangay: 'Socorro',
    aliases: ['Interface'],
  },
  {
    name: 'St. Claire College of Caloocan (QCYDO Accredited Partner)',
    shortName: 'St. Claire (Partner)',
    category: 'TVET / Partner',
    district: 'District 5',
    barangay: 'Novaliches Proper',
    accredited: true,
    aliases: ['St. Claire College of Caloocan', 'St. Claire', 'Saint Claire'],
  },
];

// All 142 Official Quezon City Barangays across Districts 1–6
export const QC_DISTRICTS_CATALOG: QcDistrictGroup[] = [
  {
    district: 'District 1',
    label: 'District 1 · 37 Barangays',
    defaultZip: '1105',
    barangays: [
      'Alicia',
      'Bagong Pag-asa',
      'Bahay Toro',
      'Balingasa',
      'Bungad',
      'Damar',
      'Damayan',
      'Del Monte',
      'Katipunan',
      'Lourdes',
      'Maharlika',
      'Manresa',
      'Mariblo',
      'Masambong',
      'N.S. Amoranto (Gintong Silahis)',
      'Nayong Kanluran',
      'Paang Bundok',
      'Pag-ibig sa Nayon',
      'Paltok',
      'Paraiso',
      'Phil-Am',
      'Project 6',
      'Ramon Magsaysay',
      'Saint Peter',
      'Salvacion',
      'San Antonio',
      'San Isidro Labrador',
      'San Jose',
      'Santa Cruz',
      'Santa Teresita',
      'Santo Cristo',
      'Santo Domingo (Matalahib)',
      'Siena',
      'Talayan',
      'Vasra',
      'Veterans Village',
      'West Triangle',
    ],
  },
  {
    district: 'District 2',
    label: 'District 2 · 5 Barangays',
    defaultZip: '1121',
    barangays: [
      'Bagong Silangan',
      'Batasan Hills',
      'Commonwealth',
      'Holy Spirit',
      'Payatas',
    ],
  },
  {
    district: 'District 3',
    label: 'District 3 · 37 Barangays',
    defaultZip: '1109',
    barangays: [
      'Amihan',
      'Bagumbayan',
      'Bagumbuhay',
      'Bayanihan',
      'Blue Ridge A',
      'Blue Ridge B',
      'Camp Aguinaldo',
      'Claro',
      'Dioquino Zobel',
      'Duyan-duyan',
      'E. Rodriguez',
      'East Kamias',
      'Escopa I',
      'Escopa II',
      'Escopa III',
      'Escopa IV',
      'Libis',
      'Loyola Heights',
      'Mangga',
      'Marilag',
      'Masagana',
      'Matandang Balara',
      'Milagrosa',
      'Pansol',
      'Quirino 2-A',
      'Quirino 2-B',
      'Quirino 2-C',
      'Quirino 3-A',
      'Saint Ignatius',
      'San Roque',
      'Silangan',
      'Socorro',
      'Tagumpay',
      'Ugong Norte',
      'Villa Maria Clara',
      'West Kamias',
      'White Plains',
    ],
  },
  {
    district: 'District 4',
    label: 'District 4 · 38 Barangays',
    defaultZip: '1101',
    barangays: [
      'Bagong Lipunan ng Crame',
      'Botocan',
      'Central',
      'Damayang Lagi',
      'Don Manuel',
      'Doña Aurora',
      'Doña Imelda',
      'Doña Josefa',
      'Horseshoe',
      'Immaculate Concepcion',
      'Kalusugan',
      'Kamuning',
      'Kaunlaran',
      'Kristong Hari',
      'Krus na Ligas',
      'Laging Handa',
      'Malaya',
      'Mariana',
      'Obrero',
      'Old Capitol Site',
      'Paligsahan',
      'Pinagkaisahan',
      'Pinyahan',
      'Roxas',
      'Sacred Heart',
      'San Isidro Galas',
      'San Martin de Porres',
      'San Vicente',
      'Santol',
      'Santo Niño',
      'Sikatuna Village',
      'South Triangle',
      'Tatalon',
      'Teachers Village East',
      'Teachers Village West',
      'U.P. Campus',
      'U.P. Village',
      'Valencia',
    ],
  },
  {
    district: 'District 5',
    label: 'District 5 · 14 Barangays',
    defaultZip: '1118',
    barangays: [
      'Bagbag',
      'Capri',
      'Fairview',
      'Greater Lagro',
      'Gulod',
      'Kaligayahan',
      'Nagkaisang Nayon',
      'North Fairview',
      'Novaliches Proper',
      'Pasong Putik Proper',
      'San Agustin',
      'San Bartolome',
      'Sta. Lucia',
      'Sta. Monica',
    ],
  },
  {
    district: 'District 6',
    label: 'District 6 · 11 Barangays',
    defaultZip: '1116',
    barangays: [
      'Apolonio Samson',
      'Baesa',
      'Balong Bato',
      'Culiat',
      'New Era',
      'Pasong Tamo',
      'Sangandaan',
      'Sauyo',
      'Talipapa',
      'Tandang Sora',
      'Unang Sigaw',
    ],
  },
];

// Helpful local neighborhood search tags so searching "Cubao", "Bago Bantay", "Diliman", etc. finds the right QC barangay
export const QC_BARANGAY_NEIGHBORHOOD_HINTS: Record<string, string[]> = {
  'Alicia': ['Bago Bantay'],
  'Ramon Magsaysay': ['Bago Bantay'],
  'Santo Cristo': ['Bago Bantay', 'SM North', 'Sto. Cristo'],
  'Bagong Pag-asa': ['SM North', 'Trinoma', 'North EDSA'],
  'Bahay Toro': ['Project 8', 'Congressional', 'Shorthorn'],
  'Veterans Village': ['Project 7', 'Muñoz', 'Munoz'],
  'Bungad': ['Project 7', 'Frisco'],
  'Del Monte': ['Frisco', 'SFDM'],
  'Paltok': ['Frisco', 'SFDM'],
  'San Antonio': ['Frisco', 'SFDM'],
  'Paang Bundok': ['La Loma'],
  'Salvacion': ['La Loma'],
  'San Isidro Labrador': ['La Loma'],
  'Santo Domingo (Matalahib)': ['Sto. Domingo', 'Quezon Ave'],
  'Socorro': ['Cubao', 'Araneta City'],
  'San Roque': ['Cubao', 'Murphy'],
  'Immaculate Concepcion': ['Cubao'],
  'E. Rodriguez': ['Cubao'],
  'Bagumbayan': ['Eastwood', 'Libis'],
  'Loyola Heights': ['Katipunan', 'Ateneo', 'Miriam'],
  'U.P. Campus': ['UP Diliman', 'Diliman'],
  'U.P. Village': ['Diliman', 'Maginhawa'],
  'Teachers Village East': ['Diliman', 'Maginhawa', "Teacher's Village East"],
  'Teachers Village West': ['Diliman', 'Maginhawa', "Teacher's Village West"],
  'Central': ['City Hall', 'QC Hall', 'Diliman'],
  'Pinyahan': ['East Ave', 'Diliman'],
  'South Triangle': ['Timog', 'Tomas Morato', 'ABS-CBN', 'GMA'],
  'Laging Handa': ['Timog', 'Tomas Morato'],
  'Sacred Heart': ['Kamuning', 'Tomas Morato'],
  'Greater Lagro': ['Lagro', 'SM Fairview', 'Novaliches'],
  'Novaliches Proper': ['Nova Bayan', 'Novaliches'],
  'Kaligayahan': ['Zabarte', 'Novaliches'],
  'San Bartolome': ['QCU', 'Novaliches'],
  'Sta. Lucia': ['Santa Lucia', 'Novaliches'],
  'Sta. Monica': ['Santa Monica', 'Novaliches'],
  'Balong Bato': ['Balon Bato', 'Balintawak'],
  'Apolonio Samson': ['Balintawak', 'Kaingin'],
  'Unang Sigaw': ['Balintawak'],
  'Batasan Hills': ['Sandiganbayan', 'Batasang Pambansa'],
};

export interface QcBarangayEntry {
  barangay: string;
  district: QcDistrictGroup['district'];
  zipCode: string;
  hints: string[];
}

export const ALL_QC_BARANGAYS: QcBarangayEntry[] = QC_DISTRICTS_CATALOG.flatMap((group) =>
  group.barangays.map((barangay) => ({
    barangay,
    district: group.district,
    zipCode: group.defaultZip,
    hints: QC_BARANGAY_NEIGHBORHOOD_HINTS[barangay] || [],
  }))
);

function normalizeKey(value: string): string {
  return value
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

export function findOfficialQcBarangay(input?: string | null): QcBarangayEntry | null {
  if (!input || !input.trim()) return null;
  const cleaned = normalizeKey(input);
  if (!cleaned || /^\d+$/.test(cleaned)) return null;

  // Exact match on official name
  const exact = ALL_QC_BARANGAYS.find((entry) => normalizeKey(entry.barangay) === cleaned);
  if (exact) return exact;

  // Handle legacy parenthesis or variant spellings (e.g. "Santo Cristo (Sto. Cristo)", "Balon Bato", "Krus na Ligtas")
  if (cleaned === 'balon bato') {
    return ALL_QC_BARANGAYS.find((e) => e.barangay === 'Balong Bato') || null;
  }
  if (cleaned === 'krus na ligtas') {
    return ALL_QC_BARANGAYS.find((e) => e.barangay === 'Krus na Ligas') || null;
  }
  if (cleaned === 'don manuel don miguel') {
    return ALL_QC_BARANGAYS.find((e) => e.barangay === 'Don Manuel') || null;
  }
  if (cleaned === 'claro quirino 2 b') {
    return ALL_QC_BARANGAYS.find((e) => e.barangay === 'Claro') || null;
  }

  // Exact match on official base name before parentheses (e.g. "Santo Domingo" -> "Santo Domingo (Matalahib)")
  const baseMatch = ALL_QC_BARANGAYS.find((entry) => {
    const base = normalizeKey(entry.barangay.replace(/\([^)]*\)/g, ''));
    return base === cleaned;
  });
  return baseMatch || null;
}

export function findOfficialQcSchool(input?: string | null): QcSchoolOption | null {
  if (!input || !input.trim()) return null;
  const cleaned = normalizeKey(input);
  if (!cleaned) return null;

  return (
    QC_SCHOOLS.find((s) => {
      if (normalizeKey(s.name) === cleaned || normalizeKey(s.shortName) === cleaned) return true;
      return (s.aliases || []).some((alias) => normalizeKey(alias) === cleaned);
    }) || null
  );
}

const NON_QC_LOCATIONS_REGEX =
  /\b(makati|taguig|bgc|bonifacio global city|pasig|caloocan|marikina|mandaluyong|pasay|paranaque|parañaque|las\s*pinas|las\s*piñas|muntinlupa|valenzuela|malabon|navotas|pateros|san\s*juan\s*city|city\s*of\s*manila|manila\s*city|tondo|ermita|malate|sampaloc|binondo|intramuros|cavite|laguna|bulacan|rizal|antipolo|cainta|taytay|san\s*mateo|montalban|rodriguez\s*rizal|cebu|davao|iloilo|baguio|pampanga|batangas|tarlac|pangasinan|bicol|cagayan|zamboanga|bacolod)\b/i;

const PLACEHOLDER_ADDRESS_REGEX =
  /^(diyan|dito|jan|dyan|sa\s*gilid|gigilid|sa\s*tabi|tabi|secret|wala|none|n\/a|na|null|test|asdf|qwer|xxx|\.+|-+|\?+)$|\b(diyan\s+lang|dito\s+lang|sa\s+gigilid|sa\s+gilid\s+lang|ewan|basta|kahit\s+saan|secret\s+lang)\b/i;

export interface QcStreetAddressCheck {
  valid: boolean;
  reason?: string;
}

export function validateQcStreetAddress(streetAddress: string): QcStreetAddressCheck {
  const trimmed = streetAddress.trim();
  if (!trimmed) {
    return { valid: false, reason: 'Please enter your House/Unit No. & Street inside Quezon City.' };
  }
  if (trimmed.length < 6) {
    return {
      valid: false,
      reason: 'Please enter a complete QC street address (e.g., Blk 4 Lot 12, Commonwealth Ave.).',
    };
  }
  if (!/[a-zA-Z]{2,}/.test(trimmed)) {
    return {
      valid: false,
      reason: 'Street address must include a valid Quezon City street or subdivision name.',
    };
  }
  if (PLACEHOLDER_ADDRESS_REGEX.test(trimmed)) {
    return {
      valid: false,
      reason: 'Please enter your actual Quezon City house/unit number and street name.',
    };
  }
  const nonQcMatch = trimmed.match(NON_QC_LOCATIONS_REGEX);
  if (nonQcMatch) {
    return {
      valid: false,
      reason: `Address appears to be outside Quezon City ("${nonQcMatch[0]}"). EduScholar QCYDO residency is restricted to Quezon City only.`,
    };
  }
  return { valid: true };
}

export function formatOfficialQcAddress(
  streetAddress: string,
  barangay?: string | null,
  district?: string | null
): string {
  const bgyEntry = findOfficialQcBarangay(barangay);
  const parts: string[] = [];
  if (streetAddress.trim()) parts.push(streetAddress.trim());
  if (bgyEntry) {
    parts.push(`Brgy. ${bgyEntry.barangay}`);
    parts.push(bgyEntry.district);
    parts.push(`Quezon City ${bgyEntry.zipCode}, Metro Manila`);
  } else {
    if (barangay?.trim()) parts.push(`Brgy. ${barangay.trim()}`);
    if (district?.trim()) parts.push(district.trim());
    parts.push('Quezon City, Metro Manila');
  }
  return parts.join(', ');
}
