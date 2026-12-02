import { describe, it, expect } from 'vitest';
import {
  ALL_QC_BARANGAYS,
  QC_DISTRICTS_CATALOG,
  QC_SCHOOLS,
  findOfficialQcBarangay,
  findOfficialQcSchool,
  validateQcStreetAddress,
  formatOfficialQcAddress,
} from '../../src/data/qcDirectory';

describe('Mobile Unit: Official Quezon City Schools & 142-Barangay Residency Directory', () => {
  it('contains all 6 Quezon City districts and all 142 official barangays', () => {
    expect(QC_DISTRICTS_CATALOG).toHaveLength(6);
    expect(ALL_QC_BARANGAYS).toHaveLength(142);
    expect(QC_SCHOOLS.length).toBeGreaterThanOrEqual(80);
  });

  it('resolves official QC schools and rejects typos like "Quezon City Universitt"', () => {
    const qcu = findOfficialQcSchool('Quezon City University (QCU)');
    expect(qcu?.district).toBe('District 5');
    expect(qcu?.accredited).toBe(true);

    const up = findOfficialQcSchool('UP Diliman');
    expect(up?.name).toContain('University of the Philippines Diliman');

    const quesci = findOfficialQcSchool('Quesci');
    expect(quesci?.category).toBe('Public SHS');

    expect(findOfficialQcSchool('Quezon City Universitt')).toBeNull();
    expect(findOfficialQcSchool('Random School in Cebu')).toBeNull();
  });

  it('resolves official QC barangays to their exact district & ZIP and rejects invalid numbers like "122"', () => {
    const commonwealth = findOfficialQcBarangay('Commonwealth');
    expect(commonwealth?.district).toBe('District 2');
    expect(commonwealth?.zipCode).toBe('1121');

    const stoCristo = findOfficialQcBarangay('Brgy. Sto. Cristo');
    expect(stoCristo?.barangay).toBe('Santo Cristo');
    expect(stoCristo?.district).toBe('District 1');

    const bgyNumber = findOfficialQcBarangay('122');
    expect(bgyNumber).toBeNull();
    expect(findOfficialQcBarangay('Tondo')).toBeNull();
  });

  it('enforces Quezon City street address restrictions and rejects non-QC cities or joke placeholders', () => {
    expect(validateQcStreetAddress('Blk 4 Lot 12, Commonwealth Ave.').valid).toBe(true);
    expect(validateQcStreetAddress('245 Katipunan Ave., Loyola Heights').valid).toBe(true);
    expect(validateQcStreetAddress('18 Visayas Ave., Brgy. Vasra').valid).toBe(true);

    // Rejects joke placeholders
    expect(validateQcStreetAddress('Diyan lang sa gigilid').valid).toBe(false);
    expect(validateQcStreetAddress('secret').valid).toBe(false);
    expect(validateQcStreetAddress('123').valid).toBe(false);

    // Rejects non-QC cities/provinces
    expect(validateQcStreetAddress('123 Ayala Ave., Makati').valid).toBe(false);
    expect(validateQcStreetAddress('45 Rizal Ave., Caloocan').valid).toBe(false);
    expect(validateQcStreetAddress('Blk 2 Lot 5, Antipolo, Rizal').valid).toBe(false);
  });

  it('formats a complete verified Quezon City address with auto-resolved district and ZIP', () => {
    const formatted = formatOfficialQcAddress('673 Quirino Hwy', 'San Bartolome', 'District 5');
    expect(formatted).toBe('673 Quirino Hwy, Brgy. San Bartolome, District 5, Quezon City 1118, Metro Manila');
  });
});
