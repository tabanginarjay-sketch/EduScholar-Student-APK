import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Camera,
  Image as ImageIcon,
  Trash2,
  Loader2,
  Save,
  Settings,
  IdCard,
  MessageSquare,
  Calendar,
  ChevronRight,
  CheckCircle2,
  User as UserIcon,
  MapPin,
  GraduationCap,
  ShieldCheck,
  AlertCircle,
  Lock,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../context/AuthContext';
import { getInitials } from '../utils/sixStage';
import { compressProfilePhoto } from '../utils/imageCompress';
import { tapHaptic } from '../utils/serverConfig';
import {
  QC_DISTRICTS_CATALOG,
  findOfficialQcBarangay,
  findOfficialQcSchool,
  validateQcStreetAddress,
  formatOfficialQcAddress,
} from '../data/qcDirectory';
import {
  QcSchoolPickerField,
  QcBarangayPickerField,
} from '../components/QcLocationPickers';
import {
  SubScreenHeader,
  MobileCard,
  MobileButton,
  StatusPill,
  BottomSheet,
} from '../components/MobilePrimitives';

const MAX_RAW_PHOTO_BYTES = 25 * 1024 * 1024; // 25 MB raw phone photo -> compressed on-device to <90 KB

export const ProfileScreen: React.FC = () => {
  const navigate = useNavigate();
  const { user, saveProfile } = useAuth();

  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [department, setDepartment] = useState(user?.department || '');
  const [major, setMajor] = useState(user?.major || '');
  const [address, setAddress] = useState(user?.address || '');
  const [barangay, setBarangay] = useState(user?.barangay || '');
  const [district, setDistrict] = useState(user?.district || '');
  const [saving, setSaving] = useState(false);

  const [photoSheetOpen, setPhotoSheetOpen] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [previewAvatar, setPreviewAvatar] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    setName(user.name || '');
    setPhone(user.phone || '');
    setDepartment(user.department || '');
    setMajor(user.major || '');
    setAddress(user.address || '');
    setBarangay(user.barangay || '');
    setDistrict(user.district || '');
  }, [user]);

  const activeAvatar = previewAvatar ?? user?.avatar ?? null;

  const matchedSchool = useMemo(() => findOfficialQcSchool(department), [department]);
  const matchedBarangay = useMemo(() => findOfficialQcBarangay(barangay), [barangay]);
  const streetCheck = useMemo(() => validateQcStreetAddress(address), [address]);
  const isResidencyVerified = Boolean(matchedBarangay && streetCheck.valid);

  const completeness = useMemo(() => {
    const checks = [
      Boolean(name.trim()),
      Boolean(phone.trim()),
      Boolean(matchedSchool),
      Boolean(major.trim()),
      Boolean(streetCheck.valid),
      Boolean(matchedBarangay),
      Boolean(activeAvatar),
    ];
    return Math.round((checks.filter(Boolean).length / checks.length) * 100);
  }, [name, phone, matchedSchool, major, streetCheck.valid, matchedBarangay, activeAvatar]);

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;

    setPhotoSheetOpen(false);

    if (file.size > MAX_RAW_PHOTO_BYTES) {
      toast.error('Photo is larger than 25 MB. Please choose a smaller image.');
      input.value = '';
      return;
    }

    setUploadingPhoto(true);
    try {
      const { dataUrl } = await compressProfilePhoto(file);
      if (!dataUrl || !dataUrl.startsWith('data:image/')) {
        toast.error('Please pick a valid JPG, PNG, or WebP photo.');
        return;
      }
      setPreviewAvatar(dataUrl);
      const ok = await saveProfile({ avatar: dataUrl });
      if (!ok) {
        setPreviewAvatar(null);
      } else {
        setPreviewAvatar(null);
      }
    } catch {
      setPreviewAvatar(null);
      toast.error('Could not read that photo. Please try a JPG or PNG image from your gallery.');
    } finally {
      setUploadingPhoto(false);
      // Always clear input value so retrying or picking the same image triggers onChange again
      input.value = '';
    }
  };

  const handleRemovePhoto = async () => {
    setPhotoSheetOpen(false);
    setUploadingPhoto(true);
    try {
      setPreviewAvatar('');
      const ok = await saveProfile({ avatar: '' });
      if (!ok) setPreviewAvatar(null);
      else setPreviewAvatar(null);
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error('Full name cannot be empty.');
      return;
    }

    const officialSchool = findOfficialQcSchool(department);
    if (!officialSchool) {
      toast.error('Please select your school from the official Quezon City schools list.');
      return;
    }

    const officialBgy = findOfficialQcBarangay(barangay);
    if (!officialBgy) {
      toast.error('Please select an official Quezon City barangay (Districts 1–6).');
      return;
    }

    const addrValidation = validateQcStreetAddress(address);
    if (!addrValidation.valid) {
      toast.error(addrValidation.reason || 'Please enter a valid Quezon City street address.');
      return;
    }

    setSaving(true);
    try {
      await saveProfile({
        name: name.trim(),
        phone: phone.trim(),
        department: officialSchool.name,
        major: major.trim(),
        address: address.trim(),
        barangay: officialBgy.barangay,
        district: officialBgy.district,
        city: 'Quezon City',
        province: 'Metro Manila',
        zipCode: officialBgy.zipCode,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col flex-1">
      {/* Hidden-visually (sr-only, NOT display:none) inputs for reliable Android WebView & iOS pickers */}
      <input
        id="profile-gallery-input"
        type="file"
        accept="image/*"
        className="sr-only"
        onChange={handlePhotoChange}
      />
      <input
        id="profile-camera-input"
        type="file"
        accept="image/*"
        capture="user"
        className="sr-only"
        onChange={handlePhotoChange}
      />

      <SubScreenHeader
        title="Student Profile"
        subtitle={user?.email}
        variant="navy"
        onBack={() => navigate(-1)}
        rightSlot={
          <button
            type="button"
            aria-label="Open Settings"
            data-compact-touch="true"
            onClick={() => navigate('/settings')}
            className="h-10 w-10 rounded-xl bg-white/10 text-white inline-flex items-center justify-center active:bg-white/20 cursor-pointer"
          >
            <Settings className="h-5 w-5" />
          </button>
        }
      />

      <div className="px-4 py-4 space-y-4">
        {/* Identity Hero Card + Completeness Meter */}
        <MobileCard className="p-4 space-y-3.5">
          <div className="flex items-center gap-4">
            <div className="relative shrink-0">
              <button
                type="button"
                disabled={uploadingPhoto}
                onClick={() => {
                  tapHaptic();
                  setPhotoSheetOpen(true);
                }}
                aria-label="Change profile photo"
                data-compact-touch="true"
                className="relative h-18 w-18 rounded-2xl hero-navy-mesh text-white font-heading font-extrabold text-xl flex items-center justify-center overflow-hidden ring-2 ring-primary/30 shadow-sm cursor-pointer active:scale-95 transition-transform disabled:opacity-75"
              >
                {activeAvatar ? (
                  <img
                    src={activeAvatar}
                    alt={user?.name || 'Profile'}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  getInitials(user?.name)
                )}
                {uploadingPhoto && (
                  <span className="absolute inset-0 bg-slate-950/60 flex items-center justify-center">
                    <Loader2 className="h-5 w-5 text-white animate-spin" />
                  </span>
                )}
              </button>

              <button
                type="button"
                disabled={uploadingPhoto}
                onClick={() => {
                  tapHaptic();
                  setPhotoSheetOpen(true);
                }}
                aria-label="Upload profile photo"
                data-compact-touch="true"
                className="absolute -bottom-1.5 -right-1.5 h-8 w-8 rounded-full bg-primary text-white shadow-md flex items-center justify-center cursor-pointer active:scale-95 ring-2 ring-surface disabled:opacity-60"
              >
                {uploadingPhoto ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Camera className="h-4 w-4" />
                )}
              </button>
            </div>

            <div className="min-w-0 flex-1 space-y-1">
              <h2 className="font-heading font-extrabold text-base text-foreground truncate">
                {user?.name || 'Student Account'}
              </h2>
              <p className="text-xs text-muted truncate">{user?.email}</p>
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                <StatusPill label="Student" tone="info" />
                {user?.student_id || user?.studentId ? (
                  <StatusPill
                    label={String(user.student_id || user.studentId)}
                    tone="neutral"
                  />
                ) : null}
              </div>
              <div className="pt-1">
                <button
                  type="button"
                  disabled={uploadingPhoto}
                  data-compact-touch="true"
                  onClick={() => {
                    tapHaptic();
                    setPhotoSheetOpen(true);
                  }}
                  className="text-[11.5px] font-bold text-primary inline-flex items-center gap-1 cursor-pointer active:opacity-70 disabled:opacity-50"
                >
                  <Camera className="h-3.5 w-3.5" />
                  {uploadingPhoto ? 'Uploading photo...' : 'Change Profile Photo'}
                </button>
              </div>
            </div>
          </div>

          <div className="pt-2 border-t border-border/70 space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-bold text-foreground">Profile Completeness</span>
              <span className="font-extrabold text-primary tabular-nums">{completeness}%</span>
            </div>
            <div className="h-2 w-full rounded-full bg-surface-2 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  completeness >= 85 ? 'bg-emerald-500' : 'bg-primary'
                }`}
                style={{ width: `${Math.max(10, completeness)}%` }}
              />
            </div>
          </div>
        </MobileCard>

        {/* Academic Summary Strip */}
        <div className="grid grid-cols-2 gap-2.5">
          <MobileCard className="p-3.5">
            <p className="text-[10px] font-bold uppercase text-muted">Recorded GWA</p>
            <p className="font-heading font-extrabold text-lg text-foreground mt-0.5 tabular-nums">
              {user?.gpa != null ? Number(user.gpa).toFixed(2) : '—'}
            </p>
          </MobileCard>
          <MobileCard className="p-3.5">
            <p className="text-[10px] font-bold uppercase text-muted">Account Status</p>
            <div className="flex items-center gap-1.5 mt-1">
              <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
              <span className="text-xs font-extrabold text-foreground truncate">
                {user?.status || 'Verified'}
              </span>
            </div>
          </MobileCard>
        </div>

        {/* Editable Profile Form */}
        <form onSubmit={handleSave} className="space-y-4">
          <MobileCard className="p-4 space-y-3.5">
            <div className="flex items-center gap-2 text-primary">
              <UserIcon className="h-4 w-4" />
              <h3 className="font-heading font-extrabold text-sm text-foreground">
                Personal &amp; Contact Information
              </h3>
            </div>

            <div>
              <label className="text-xs font-bold text-muted block mb-1">Full Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-background border border-border text-sm text-foreground focus:outline-none focus:border-primary"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-muted block mb-1">Mobile Number</label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+63 9XX XXX XXXX"
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-background border border-border text-sm text-foreground focus:outline-none focus:border-primary"
              />
            </div>
          </MobileCard>

          <MobileCard className="p-4 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-primary">
                <GraduationCap className="h-4 w-4" />
                <h3 className="font-heading font-extrabold text-sm text-foreground">
                  School &amp; Course Details
                </h3>
              </div>
              <span className="px-2 py-0.5 rounded-full bg-blue-500/10 text-[10px] font-extrabold text-primary">
                QC Schools Only
              </span>
            </div>

            <QcSchoolPickerField
              value={department}
              onChange={(schoolName) => setDepartment(schoolName)}
              label="School / University (Quezon City)"
              required
              testId="profile-qc-school-picker"
            />

            <div>
              <label className="text-xs font-bold text-muted block mb-1">Course / Strand</label>
              <input
                type="text"
                value={major}
                onChange={(e) => setMajor(e.target.value)}
                placeholder="e.g., BS Information Technology / STEM"
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-background border border-border text-sm text-foreground focus:outline-none focus:border-primary"
              />
            </div>
          </MobileCard>

          <MobileCard className="p-4 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-primary">
                <MapPin className="h-4 w-4" />
                <h3 className="font-heading font-extrabold text-sm text-foreground">
                  Quezon City Residency
                </h3>
              </div>
              {isResidencyVerified ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/12 border border-emerald-500/30 text-[10px] font-extrabold text-emerald-700 dark:text-emerald-300">
                  <ShieldCheck className="h-3 w-3" /> QC Verified
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/12 border border-amber-500/30 text-[10px] font-extrabold text-amber-700 dark:text-amber-300">
                  QC Only
                </span>
              )}
            </div>

            {/* Locked Municipality Indicator */}
            <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-blue-500/8 dark:bg-blue-500/12 border border-blue-300/40 dark:border-blue-400/20">
              <div className="flex items-center gap-2 min-w-0">
                <Lock className="h-3.5 w-3.5 text-primary shrink-0" />
                <span className="text-[11px] font-bold text-foreground truncate">
                  Quezon City, Metro Manila
                </span>
              </div>
              <span className="text-[10px] font-extrabold text-primary shrink-0">
                ZIP {matchedBarangay?.zipCode || '1100–1128'}
              </span>
            </div>

            <div>
              <label className="text-xs font-bold text-muted block mb-1">
                House / Unit No. &amp; Street (Inside QC) *
              </label>
              <input
                type="text"
                data-testid="profile-qc-street-input"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="e.g., Blk 4 Lot 12, Commonwealth Ave."
                className={`w-full min-h-[44px] px-3.5 rounded-xl bg-background border text-sm text-foreground focus:outline-none ${
                  address.trim() && !streetCheck.valid
                    ? 'border-amber-400/90 focus:border-amber-500'
                    : 'border-border focus:border-primary'
                }`}
              />
              {address.trim() && !streetCheck.valid && (
                <p className="mt-1.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300 flex items-start gap-1.5 leading-snug">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                  <span>{streetCheck.reason}</span>
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <QcBarangayPickerField
                value={barangay}
                districtFilter={district}
                onSelect={(entry) => {
                  setBarangay(entry.barangay);
                  setDistrict(entry.district);
                }}
                label="QC Barangay"
                required
                testId="profile-qc-barangay-picker"
              />
              <div>
                <label className="text-xs font-bold text-muted block mb-1">QC District *</label>
                <select
                  data-testid="profile-qc-district-select"
                  value={district}
                  onChange={(e) => {
                    const nextDist = e.target.value;
                    setDistrict(nextDist);
                    const currentBgy = findOfficialQcBarangay(barangay);
                    if (currentBgy && nextDist && currentBgy.district !== nextDist) {
                      setBarangay('');
                    }
                  }}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-background border border-border text-xs font-semibold text-foreground focus:outline-none focus:border-primary"
                >
                  <option value="">Select District</option>
                  {QC_DISTRICTS_CATALOG.map((d) => (
                    <option key={d.district} value={d.district}>
                      {d.district}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Live Official QC Residency Address Preview */}
            {isResidencyVerified && (
              <div className="px-3 py-2.5 rounded-xl bg-emerald-500/8 dark:bg-emerald-500/12 border border-emerald-500/25 flex items-start gap-2">
                <MapPin className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                    Verified Quezon City Address
                  </p>
                  <p className="text-[11.5px] font-semibold text-foreground leading-snug mt-0.5">
                    {formatOfficialQcAddress(address, barangay, district)}
                  </p>
                </div>
              </div>
            )}
          </MobileCard>

          <MobileButton type="submit" size="lg" className="w-full" loading={saving}>
            <Save className="h-4 w-4" /> Save Profile Changes
          </MobileButton>
        </form>

        {/* Quick Shortcuts */}
        <MobileCard className="divide-y divide-border/70 overflow-hidden">
          {[
            { label: 'Digital Scholar ID & QR Pass', icon: IdCard, to: '/scholar-id' },
            { label: 'QCYDO Schedule & Notices', icon: Calendar, to: '/schedule' },
            { label: 'Messages & Support Desk', icon: MessageSquare, to: '/messages' },
            { label: 'App Settings & Security', icon: Settings, to: '/settings' },
          ].map((row) => {
            const Icon = row.icon;
            return (
              <button
                key={row.to}
                type="button"
                onClick={() => navigate(row.to)}
                className="w-full px-4 py-3.5 flex items-center justify-between gap-3 active:bg-surface-2 cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <Icon className="h-4.5 w-4.5 text-primary" />
                  <span className="text-xs font-bold text-foreground">{row.label}</span>
                </div>
                <ChevronRight className="h-4 w-4 text-muted" />
              </button>
            );
          })}
        </MobileCard>
      </div>

      {/* Native-Friendly Profile Photo Picker Bottom Sheet */}
      <BottomSheet
        open={photoSheetOpen}
        onClose={() => setPhotoSheetOpen(false)}
        title="Update Profile Photo"
        subtitle="Photos are automatically cropped and optimized for your Scholar ID"
      >
        <div className="space-y-2.5">
          <label
            htmlFor="profile-gallery-input"
            onClick={() => tapHaptic()}
            className="w-full min-h-[52px] px-4 rounded-2xl bg-gradient-to-r from-[#1D4ED8] to-[#2563EB] text-white font-bold text-sm shadow-sm flex items-center justify-center gap-2.5 cursor-pointer active:scale-[0.98] transition-transform"
          >
            <ImageIcon className="h-4.5 w-4.5" />
            <span>Choose Photo from Gallery</span>
          </label>

          <label
            htmlFor="profile-camera-input"
            onClick={() => tapHaptic()}
            className="w-full min-h-[50px] px-4 rounded-2xl bg-surface border border-border text-foreground font-bold text-sm flex items-center justify-center gap-2.5 cursor-pointer active:bg-surface-2 active:scale-[0.98] transition-all"
          >
            <Camera className="h-4.5 w-4.5 text-primary" />
            <span>Take a Selfie with Camera</span>
          </label>

          {activeAvatar && (
            <button
              type="button"
              onClick={() => void handleRemovePhoto()}
              className="w-full min-h-[46px] px-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200/80 dark:border-rose-900/60 text-rose-700 dark:text-rose-300 font-bold text-xs flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98] transition-transform"
            >
              <Trash2 className="h-4 w-4" />
              <span>Remove Current Photo</span>
            </button>
          )}
        </div>
      </BottomSheet>
    </div>
  );
};
