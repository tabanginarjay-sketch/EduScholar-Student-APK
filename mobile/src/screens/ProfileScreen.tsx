import React, { useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Camera,
  Save,
  Settings,
  IdCard,
  MessageSquare,
  ChevronRight,
  CheckCircle2,
  User as UserIcon,
  MapPin,
  GraduationCap,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../context/AuthContext';
import { getInitials } from '../utils/sixStage';
import {
  SubScreenHeader,
  MobileCard,
  MobileButton,
  StatusPill,
} from '../components/MobilePrimitives';

export const ProfileScreen: React.FC = () => {
  const navigate = useNavigate();
  const { user, saveProfile } = useAuth();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [department, setDepartment] = useState(user?.department || '');
  const [major, setMajor] = useState(user?.major || '');
  const [address, setAddress] = useState(user?.address || '');
  const [barangay, setBarangay] = useState(user?.barangay || '');
  const [district, setDistrict] = useState(user?.district || '');
  const [saving, setSaving] = useState(false);

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      toast.error('Please pick a photo smaller than 2 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = String(reader.result || '');
      if (dataUrl) {
        await saveProfile({ avatar: dataUrl });
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error('Full name cannot be empty.');
      return;
    }
    setSaving(true);
    try {
      await saveProfile({
        name: name.trim(),
        phone: phone.trim(),
        department: department.trim(),
        major: major.trim(),
        address: address.trim(),
        barangay: barangay.trim(),
        district: district.trim(),
        city: 'Quezon City',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col flex-1">
      <SubScreenHeader
        title="Student Profile"
        subtitle={user?.email}
        onBack={() => navigate(-1)}
        rightSlot={
          <button
            type="button"
            aria-label="Open Settings"
            onClick={() => navigate('/settings')}
            className="h-10 w-10 rounded-xl inline-flex items-center justify-center text-foreground active:bg-slate-100 dark:active:bg-slate-800 cursor-pointer"
          >
            <Settings className="h-5 w-5" />
          </button>
        }
      />

      <div className="px-4 py-4 space-y-4">
        {/* Identity Hero Card */}
        <MobileCard className="p-4 flex items-center gap-4">
          <div className="relative shrink-0">
            <div className="h-18 w-18 rounded-2xl bg-navy text-white font-heading font-extrabold text-xl flex items-center justify-center overflow-hidden border-2 border-primary/30">
              {user?.avatar ? (
                <img src={user.avatar} alt={user.name} className="h-full w-full object-cover" />
              ) : (
                getInitials(user?.name)
              )}
            </div>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              aria-label="Upload profile photo"
              className="absolute -bottom-1.5 -right-1.5 h-8 w-8 rounded-full bg-primary text-white shadow-md flex items-center justify-center cursor-pointer active:scale-95"
            >
              <Camera className="h-4 w-4" />
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handlePhotoChange}
            />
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
          </div>
        </MobileCard>

        {/* Academic Summary Strip */}
        <div className="grid grid-cols-2 gap-2.5">
          <MobileCard className="p-3.5">
            <p className="text-[10px] font-bold uppercase text-muted">Recorded GWA</p>
            <p className="font-heading font-extrabold text-lg text-foreground mt-0.5">
              {user?.gpa != null ? Number(user.gpa).toFixed(2) : '—'}
            </p>
          </MobileCard>
          <MobileCard className="p-3.5">
            <p className="text-[10px] font-bold uppercase text-muted">Account Status</p>
            <div className="flex items-center gap-1.5 mt-1">
              <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
              <span className="text-xs font-bold text-foreground truncate">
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
              <h3 className="font-heading font-bold text-sm text-foreground">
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
            <div className="flex items-center gap-2 text-primary">
              <GraduationCap className="h-4 w-4" />
              <h3 className="font-heading font-bold text-sm text-foreground">
                School &amp; Course Details
              </h3>
            </div>

            <div>
              <label className="text-xs font-bold text-muted block mb-1">
                School / Department
              </label>
              <input
                type="text"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                placeholder="e.g., Quezon City University"
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-background border border-border text-sm text-foreground focus:outline-none focus:border-primary"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-muted block mb-1">Course / Major</label>
              <input
                type="text"
                value={major}
                onChange={(e) => setMajor(e.target.value)}
                placeholder="e.g., BS Information Technology"
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-background border border-border text-sm text-foreground focus:outline-none focus:border-primary"
              />
            </div>
          </MobileCard>

          <MobileCard className="p-4 space-y-3.5">
            <div className="flex items-center gap-2 text-primary">
              <MapPin className="h-4 w-4" />
              <h3 className="font-heading font-bold text-sm text-foreground">
                Quezon City Residency
              </h3>
            </div>

            <div>
              <label className="text-xs font-bold text-muted block mb-1">Street Address</label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="House No., Street, Subdivision"
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-background border border-border text-sm text-foreground focus:outline-none focus:border-primary"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="text-xs font-bold text-muted block mb-1">Barangay</label>
                <input
                  type="text"
                  value={barangay}
                  onChange={(e) => setBarangay(e.target.value)}
                  placeholder="e.g., Commonwealth"
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-background border border-border text-sm text-foreground focus:outline-none focus:border-primary"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-muted block mb-1">District</label>
                <select
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-background border border-border text-xs font-medium text-foreground focus:outline-none focus:border-primary"
                >
                  <option value="">Select District</option>
                  <option value="District 1">District 1</option>
                  <option value="District 2">District 2</option>
                  <option value="District 3">District 3</option>
                  <option value="District 4">District 4</option>
                  <option value="District 5">District 5</option>
                  <option value="District 6">District 6</option>
                </select>
              </div>
            </div>
          </MobileCard>

          <MobileButton type="submit" size="lg" className="w-full" loading={saving}>
            <Save className="h-4 w-4" /> Save Profile Changes
          </MobileButton>
        </form>

        {/* Quick Shortcuts */}
        <MobileCard className="divide-y divide-border/70 overflow-hidden">
          {[
            {
              label: 'Digital Scholar ID & QR Pass',
              icon: IdCard,
              to: '/scholar-id',
            },
            {
              label: 'Messages & Support Desk',
              icon: MessageSquare,
              to: '/messages',
            },
            {
              label: 'App Settings & Server Connection',
              icon: Settings,
              to: '/settings',
            },
          ].map((row) => {
            const Icon = row.icon;
            return (
              <button
                key={row.to}
                type="button"
                onClick={() => navigate(row.to)}
                className="w-full px-4 py-3.5 flex items-center justify-between gap-3 active:bg-slate-100 dark:active:bg-slate-800/60 cursor-pointer"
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
    </div>
  );
};
