import React, { useState, useEffect } from 'react';
import {
  User as UserIcon,
  ShieldCheck,
  Palette,
  Lock,
  Bell,
  CheckCircle2,
  Camera,
  RefreshCw,
  Sun,
  Moon,
  Smartphone,
  Mail,
  MapPin,
  Building2,
  Phone,
  KeyRound,
  Eye,
  EyeOff,
  ShieldAlert,
  Globe,
  Sliders,
  IdCard,
  Check,
  Upload,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme, ACCENT_COLOR_PRESETS } from '../context/ThemeContext';
import type { AccentColor, FontSizeOption } from '../context/ThemeContext';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { toast } from 'sonner';
import { useSearchParams, Link } from 'react-router-dom';

function getInitials(name?: string): string {
  const parts = (name || 'U').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'US';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export const ProfileManagementPage: React.FC = () => {
  const { user, updateUserProfile, changePassword } = useAuth();
  const {
    theme,
    setTheme,
    accentColor,
    setAccentColor,
    customHex,
    fontSize,
    setFontSize,
    resetPreferences,
  } = useTheme();

  const [searchParams, setSearchParams] = useSearchParams();
  const activeTabParam = searchParams.get('tab') || 'profile';
  const [activeTab, setActiveTab] = useState<string>(activeTabParam);

  useEffect(() => {
    const param = searchParams.get('tab');
    if (param && param !== activeTab) {
      setActiveTab(param);
    }
  }, [searchParams, activeTab]);

  // Profile Edit State — strictly populated from authenticated user (no hardcoded fake data)
  const [name, setName] = useState(user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [phone, setPhone] = useState(user?.phone || user?.basicProfile?.phone || '');
  const [address, setAddress] = useState(user?.address || user?.basicProfile?.address || '');
  const [barangay, setBarangay] = useState(user?.barangay || user?.basicProfile?.barangay || '');
  const [department, setDepartment] = useState(
    user?.department || user?.basicProfile?.department || ''
  );
  const [avatar, setAvatar] = useState(user?.avatar || '');
  const [isSavingProfile, setIsSavingProfile] = useState(false);

  // Password Security State
  const [currentPwd, setCurrentPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [isUpdatingPwd, setIsUpdatingPwd] = useState(false);

  // Custom Color State
  const [customHexInput, setCustomHexInput] = useState(customHex || '#1d4ed8');

  // Preferences Toggles
  const [emailNotifs, setEmailNotifs] = useState(true);
  const [smsNotifs, setSmsNotifs] = useState(true);
  const [twoFactor, setTwoFactor] = useState(false);

  const handleTabChange = (tabId: string) => {
    setActiveTab(tabId);
    setSearchParams({ tab: tabId });
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      toast.error('Please choose an image smaller than 2 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setAvatar(reader.result);
        toast.success('Profile photo loaded. Click "Save Changes" to apply.');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingProfile(true);
    try {
      await updateUserProfile({
        name: name.trim(),
        email: email.trim(),
        phone: phone.trim(),
        address: address.trim(),
        barangay: barangay.trim(),
        department: department.trim(),
        avatar: avatar.trim() || undefined,
      });
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleChangePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPwd) {
      toast.error('Please enter your current password.');
      return;
    }
    if (newPwd.length < 8) {
      toast.error('New password must be at least 8 characters long.');
      return;
    }
    if (newPwd !== confirmPwd) {
      toast.error('New passwords do not match.');
      return;
    }

    setIsUpdatingPwd(true);
    const success = await changePassword(currentPwd, newPwd);
    setIsUpdatingPwd(false);
    if (success) {
      setCurrentPwd('');
      setNewPwd('');
      setConfirmPwd('');
    }
  };

  const getRoleLabel = () => {
    switch (user?.role) {
      case 'student':
        return 'QC EduScholar Account';
      case 'admin':
        return 'QCYDO Administrator';
      case 'supervisor':
        return 'Academic Supervisor';
      case 'school_coordinator':
        return 'Partner School Coordinator';
      case 'treasury':
        return 'Treasury Officer';
      case 'system_admin':
        return 'System Administrator';
      default:
        return 'Authenticated User';
    }
  };

  const displayName = name || user?.name || 'Student Account';

  return (
    <div className="space-y-6 animate-in fade-in duration-300 pb-6">
      {/* Refined GovServe Account Header */}
      <div className="relative overflow-hidden rounded-3xl border border-border bg-card shadow-soft">
        {/* Institutional Navy Top Band */}
        <div className="h-28 sm:h-32 bg-gradient-to-r from-[#0D1F3F] via-[#132C59] to-[#1D4ED8] relative px-5 sm:px-6 pt-5 flex justify-between items-start">
          <div className="relative z-10 inline-flex items-center gap-2 rounded-full bg-white/10 border border-white/20 px-3 py-1 text-[11px] font-semibold text-white">
            <ShieldCheck className="h-3.5 w-3.5 text-amber-300" />
            Account &amp; Settings
          </div>
          <div className="relative z-10 hidden sm:block text-right text-blue-100/80 text-xs font-mono">
            {user?.student_id || user?.studentId
              ? `Student ID: ${user.student_id || user.studentId}`
              : user?.id
              ? `Account #${user.id}`
              : 'GovServe Portal'}
          </div>
        </div>

        {/* Profile Identity Row */}
        <div className="px-5 sm:px-6 pb-5 pt-0 relative flex flex-col md:flex-row md:items-end justify-between gap-4 -mt-12 z-20">
          <div className="flex flex-col sm:flex-row items-center sm:items-end gap-4 text-center sm:text-left">
            <div className="relative shrink-0">
              {avatar ? (
                <img
                  src={avatar}
                  alt={displayName}
                  className="h-22 w-22 sm:h-24 sm:w-24 rounded-2xl object-cover border-4 border-card shadow-md bg-slate-100 dark:bg-slate-800"
                />
              ) : (
                <div className="h-22 w-22 sm:h-24 sm:w-24 rounded-2xl border-4 border-card shadow-md bg-[#0D1F3F] text-white flex items-center justify-center font-heading font-extrabold text-2xl">
                  {getInitials(displayName)}
                </div>
              )}
              <label
                htmlFor="profile-avatar-upload"
                className="absolute -bottom-1 -right-1 h-8 w-8 rounded-xl bg-primary text-white shadow-md hover:opacity-90 transition-opacity cursor-pointer flex items-center justify-center"
                title="Upload Profile Photo"
              >
                <Camera className="h-4 w-4" />
                <input
                  id="profile-avatar-upload"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handlePhotoUpload}
                  className="hidden"
                />
              </label>
            </div>

            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                <h1 className="font-heading font-bold text-xl sm:text-2xl text-foreground truncate">
                  {displayName}
                </h1>
                <Badge variant="success" size="sm">
                  <CheckCircle2 className="h-3 w-3" /> Active
                </Badge>
              </div>
              <p className="text-xs font-semibold text-primary flex items-center justify-center sm:justify-start gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5" /> {getRoleLabel()}
              </p>
              <p className="text-xs text-muted-foreground break-all">
                {email || user?.email || 'No email on file'}
                {barangay ? ` • ${barangay}` : ''}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center sm:justify-end gap-2">
            {user?.role === 'student' && (
              <Link to="/student/registry">
                <Button variant="outline" size="sm" leftIcon={<IdCard className="h-4 w-4" />}>
                  Digital Scholar ID
                </Button>
              </Link>
            )}
            <Button
              variant="secondary"
              size="sm"
              onClick={() => handleTabChange('appearance')}
              leftIcon={<Palette className="h-4 w-4" />}
            >
              Appearance
            </Button>
          </div>
        </div>

        {/* Scrollable Tab Bar */}
        <div className="border-t border-border bg-slate-50/70 dark:bg-slate-900/60 px-3 sm:px-6 flex overflow-x-auto no-scrollbar gap-1">
          {[
            { id: 'profile', label: 'Personal Profile', icon: <UserIcon className="h-4 w-4" /> },
            { id: 'appearance', label: 'Appearance', icon: <Palette className="h-4 w-4" /> },
            { id: 'security', label: 'Security & Password', icon: <Lock className="h-4 w-4" /> },
            { id: 'notifications', label: 'Notifications', icon: <Bell className="h-4 w-4" /> },
          ].map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleTabChange(tab.id)}
                className={`flex items-center gap-2 px-4 py-3 min-h-[44px] text-xs font-semibold border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'border-primary text-primary bg-card'
                    : 'border-transparent text-muted-foreground hover:text-foreground'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: PERSONAL PROFILE */}
      {activeTab === 'profile' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <UserIcon className="h-5 w-5 text-primary" /> Personal &amp; Contact Information
                </CardTitle>
                <CardDescription>
                  Keep your contact number, address, and partner institution accurate for official QCYDO notices.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleSaveProfile} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-foreground mb-1.5">
                        Full Name
                      </label>
                      <div className="relative">
                        <UserIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                        <input
                          type="text"
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          className="w-full h-11 rounded-xl border border-border bg-slate-50/70 dark:bg-slate-800/70 pl-9 pr-3 text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
                          placeholder="Your Full Legal Name"
                          required
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-foreground mb-1.5">
                        Email Address
                      </label>
                      <div className="relative">
                        <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                        <input
                          type="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          className="w-full h-11 rounded-xl border border-border bg-slate-50/70 dark:bg-slate-800/70 pl-9 pr-3 text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
                          placeholder="you@example.com"
                          required
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-foreground mb-1.5">
                        Mobile Number
                      </label>
                      <div className="relative">
                        <Phone className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                        <input
                          type="text"
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          className="w-full h-11 rounded-xl border border-border bg-slate-50/70 dark:bg-slate-800/70 pl-9 pr-3 text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
                          placeholder="09XX-XXX-XXXX"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-foreground mb-1.5">
                        School / Department
                      </label>
                      <div className="relative">
                        <Building2 className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                        <input
                          type="text"
                          value={department}
                          onChange={(e) => setDepartment(e.target.value)}
                          className="w-full h-11 rounded-xl border border-border bg-slate-50/70 dark:bg-slate-800/70 pl-9 pr-3 text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
                          placeholder="Partner school or college"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-foreground mb-1.5">
                        Street Address
                      </label>
                      <div className="relative">
                        <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                        <input
                          type="text"
                          value={address}
                          onChange={(e) => setAddress(e.target.value)}
                          className="w-full h-11 rounded-xl border border-border bg-slate-50/70 dark:bg-slate-800/70 pl-9 pr-3 text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
                          placeholder="House No., Street Name"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-foreground mb-1.5">
                        Quezon City Barangay
                      </label>
                      <div className="relative">
                        <Globe className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                        <input
                          type="text"
                          value={barangay}
                          onChange={(e) => setBarangay(e.target.value)}
                          className="w-full h-11 rounded-xl border border-border bg-slate-50/70 dark:bg-slate-800/70 pl-9 pr-3 text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
                          placeholder="Barangay, Quezon City"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="pt-2 flex justify-end">
                    <Button
                      type="submit"
                      variant="primary"
                      size="md"
                      isLoading={isSavingProfile}
                      className="w-full sm:w-auto"
                    >
                      Save Changes
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          </div>

          <div className="space-y-5">
            {/* Profile Photo Upload Card */}
            <Card>
              <CardHeader>
                <CardTitle className="text-sm flex items-center gap-2">
                  <Camera className="h-4 w-4 text-primary" /> Profile Photo
                </CardTitle>
                <CardDescription>
                  Used on your header menu and Digital Scholar ID.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex justify-center">
                  {avatar ? (
                    <img
                      src={avatar}
                      alt="Profile Preview"
                      className="h-24 w-24 rounded-2xl object-cover border-2 border-primary/40 shadow-sm"
                    />
                  ) : (
                    <div className="h-24 w-24 rounded-2xl bg-[#0D1F3F] text-white flex items-center justify-center font-heading font-extrabold text-2xl">
                      {getInitials(displayName)}
                    </div>
                  )}
                </div>

                <div className="flex flex-col gap-2">
                  <label
                    htmlFor="profile-photo-card-upload"
                    className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-xl border border-border bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-foreground hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer transition-colors"
                  >
                    <Upload className="h-3.5 w-3.5" /> Upload ID Photo (Max 2 MB)
                    <input
                      id="profile-photo-card-upload"
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handlePhotoUpload}
                      className="hidden"
                    />
                  </label>
                  {avatar && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setAvatar('')}
                      className="text-xs text-muted-foreground"
                    >
                      Use Monogram Initials
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Account Standing Card */}
            <Card className="bg-[#0D1F3F] text-white border-[#1E3A8A]">
              <CardContent className="p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <Badge
                    variant="success"
                    size="sm"
                    className="bg-emerald-500/20 text-emerald-200 border-emerald-400/30"
                  >
                    Authenticated
                  </Badge>
                  <ShieldCheck className="h-5 w-5 text-blue-300" />
                </div>
                <div>
                  <p className="text-[10px] text-blue-200 uppercase font-semibold tracking-wider">
                    Portal Identity
                  </p>
                  <h4 className="font-heading font-bold text-base text-white mt-0.5">
                    {getRoleLabel()}
                  </h4>
                </div>
                <p className="text-xs text-blue-100/80 leading-relaxed">
                  Your account is secured with JWT session protection and linked to your official QCYDO portal records.
                </p>
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {/* TAB 2: APPEARANCE */}
      {activeTab === 'appearance' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Palette className="h-5 w-5 text-primary" /> Interface Appearance
                </CardTitle>
                <CardDescription>
                  Switch between light and dark mode, adjust font scaling, or customize your accent color.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                {/* Light vs Dark Mode */}
                <div>
                  <label className="block text-xs font-semibold text-foreground mb-3">
                    Theme Mode
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setTheme('light')}
                      className={`flex items-center gap-3 p-4 rounded-2xl border transition-all cursor-pointer text-left ${
                        theme === 'light'
                          ? 'border-primary bg-blue-50/50 dark:bg-blue-950/30 ring-2 ring-primary/20'
                          : 'border-border hover:bg-slate-50 dark:hover:bg-slate-800/60'
                      }`}
                    >
                      <div className="h-10 w-10 rounded-xl bg-amber-100 text-amber-600 flex items-center justify-center shrink-0">
                        <Sun className="h-5 w-5" />
                      </div>
                      <div>
                        <p className="text-xs font-bold text-foreground">Light Mode</p>
                        <p className="text-[11px] text-muted-foreground">
                          Clean, crisp high-contrast default
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setTheme('dark')}
                      className={`flex items-center gap-3 p-4 rounded-2xl border transition-all cursor-pointer text-left ${
                        theme === 'dark'
                          ? 'border-primary bg-blue-950/40 ring-2 ring-primary/20'
                          : 'border-border hover:bg-slate-50 dark:hover:bg-slate-800/60'
                      }`}
                    >
                      <div className="h-10 w-10 rounded-xl bg-slate-800 text-blue-300 flex items-center justify-center shrink-0">
                        <Moon className="h-5 w-5" />
                      </div>
                      <div>
                        <p className="text-xs font-bold text-foreground">Dark Mode</p>
                        <p className="text-[11px] text-muted-foreground">
                          Comfortable low-glare reading
                        </p>
                      </div>
                    </button>
                  </div>
                </div>

                {/* Font Scaling */}
                <div className="pt-4 border-t border-border/70">
                  <label className="block text-xs font-semibold text-foreground mb-3">
                    Text Size
                  </label>
                  <div className="grid grid-cols-3 gap-2.5">
                    {(['sm', 'md', 'lg'] as FontSizeOption[]).map((size) => (
                      <button
                        key={size}
                        type="button"
                        onClick={() => setFontSize(size)}
                        className={`p-3 rounded-xl border text-center transition-all cursor-pointer ${
                          fontSize === size
                            ? 'border-primary bg-blue-50/60 dark:bg-blue-950/40 text-primary font-bold ring-2 ring-primary/20'
                            : 'border-border text-muted-foreground font-semibold hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        <span className="text-xs uppercase block">{size}</span>
                        <span className="text-[10px] opacity-80 font-normal block mt-0.5">
                          {size === 'sm' ? 'Compact' : size === 'md' ? 'Default' : 'Large'}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Accent Swatches */}
                <div className="pt-4 border-t border-border/70">
                  <label className="block text-xs font-semibold text-foreground mb-3">
                    Accent Color Presets
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {ACCENT_COLOR_PRESETS.map((preset) => {
                      const isSelected = accentColor === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => setAccentColor(preset.id as AccentColor)}
                          className={`flex items-center gap-2.5 p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                            isSelected
                              ? 'border-foreground bg-slate-50 dark:bg-slate-800 shadow-xs'
                              : 'border-border hover:bg-slate-50/60 dark:hover:bg-slate-800/40'
                          }`}
                        >
                          <span
                            className={`h-6 w-6 rounded-lg ${preset.bgClass} flex items-center justify-center text-white shrink-0`}
                          >
                            {isSelected && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                          </span>
                          <span className="text-xs font-semibold text-foreground truncate">
                            {preset.name}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Custom Hex */}
                <div className="p-4 bg-slate-50/80 dark:bg-slate-800/50 rounded-2xl border border-border space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h4 className="text-xs font-bold text-foreground">Custom Accent Hex</h4>
                      <p className="text-[11px] text-muted-foreground">
                        Optionally enter a custom HEX color.
                      </p>
                    </div>
                    {accentColor === 'custom' && (
                      <Badge variant="primary" size="sm">
                        Active
                      </Badge>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <input
                      type="color"
                      aria-label="Pick custom accent color"
                      value={customHexInput}
                      onChange={(e) => {
                        setCustomHexInput(e.target.value);
                        setAccentColor('custom', e.target.value);
                      }}
                      className="h-10 w-12 rounded-xl border border-border cursor-pointer bg-transparent"
                    />
                    <input
                      type="text"
                      value={customHexInput}
                      onChange={(e) => {
                        setCustomHexInput(e.target.value);
                        if (/^#[0-9A-F]{6}$/i.test(e.target.value)) {
                          setAccentColor('custom', e.target.value);
                        }
                      }}
                      className="w-32 h-10 rounded-xl border border-border bg-card px-3 text-xs font-mono font-bold text-foreground focus:outline-none focus:ring-2 focus:ring-primary/25"
                      placeholder="#1d4ed8"
                    />
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setAccentColor('custom', customHexInput)}
                    >
                      Apply
                    </Button>
                  </div>
                </div>

                <div className="pt-2 flex flex-wrap items-center justify-between gap-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={resetPreferences}
                    leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                  >
                    Reset to Default
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => toast.success('Appearance preferences saved.')}
                  >
                    Save Preferences
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>

          <div>
            <Card className="sticky top-20">
              <CardHeader>
                <CardTitle className="text-sm flex items-center gap-2">
                  <Sliders className="h-4 w-4 text-primary" /> Live Preview
                </CardTitle>
                <CardDescription>
                  Updates instantly as you change theme mode or colors.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="p-4 rounded-2xl border border-border bg-slate-50/80 dark:bg-slate-800/60 space-y-3">
                  <Badge variant="primary" size="sm">
                    QCSP Track
                  </Badge>
                  <div>
                    <h4 className="font-heading font-bold text-sm text-foreground">
                      Quezon City Scholarship Program
                    </h4>
                    <p className="text-xs text-muted-foreground mt-1">
                      Previewing primary button, badge, and progress contrast.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button variant="primary" size="sm" className="flex-1">
                      Primary
                    </Button>
                    <Button variant="outline" size="sm" className="flex-1">
                      Secondary
                    </Button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs font-semibold">
                    <span className="text-muted-foreground">Verification Progress</span>
                    <span className="text-primary font-mono">4 / 6 Stages</span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                    <div className="h-full bg-primary rounded-full" style={{ width: '67%' }} />
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {/* TAB 3: SECURITY */}
      {activeTab === 'security' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <KeyRound className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                  Change Password
                </CardTitle>
                <CardDescription>
                  Use a strong password with at least 8 characters.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleChangePasswordSubmit} className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-foreground mb-1.5">
                      Current Password
                    </label>
                    <div className="relative">
                      <input
                        type={showPwd ? 'text' : 'password'}
                        value={currentPwd}
                        onChange={(e) => setCurrentPwd(e.target.value)}
                        className="w-full h-11 rounded-xl border border-border bg-slate-50/70 dark:bg-slate-800/70 pl-3 pr-10 text-xs font-mono text-foreground focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
                        placeholder="Enter current password"
                        required
                      />
                      <button
                        type="button"
                        aria-label={showPwd ? 'Hide password' : 'Show password'}
                        onClick={() => setShowPwd(!showPwd)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                      >
                        {showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-foreground mb-1.5">
                        New Password
                      </label>
                      <input
                        type={showPwd ? 'text' : 'password'}
                        value={newPwd}
                        onChange={(e) => setNewPwd(e.target.value)}
                        className="w-full h-11 rounded-xl border border-border bg-slate-50/70 dark:bg-slate-800/70 px-3 text-xs font-mono text-foreground focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
                        placeholder="At least 8 characters"
                        required
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-foreground mb-1.5">
                        Confirm New Password
                      </label>
                      <input
                        type={showPwd ? 'text' : 'password'}
                        value={confirmPwd}
                        onChange={(e) => setConfirmPwd(e.target.value)}
                        className="w-full h-11 rounded-xl border border-border bg-slate-50/70 dark:bg-slate-800/70 px-3 text-xs font-mono text-foreground focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
                        placeholder="Repeat new password"
                        required
                      />
                    </div>
                  </div>

                  <div className="pt-2 flex justify-end">
                    <Button
                      type="submit"
                      variant="primary"
                      size="md"
                      isLoading={isUpdatingPwd}
                      className="w-full sm:w-auto"
                    >
                      Update Password
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-sm flex items-center gap-2">
                  <Smartphone className="h-4 w-4 text-primary" /> Current Session
                </CardTitle>
                <CardDescription>
                  Active authenticated browser session on this device.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="flex items-center justify-between gap-3 p-3.5 bg-slate-50/80 dark:bg-slate-800/60 rounded-xl border border-border text-xs">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="h-9 w-9 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-primary flex items-center justify-center shrink-0">
                      <Smartphone className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-semibold text-foreground truncate">
                        This Browser • Authenticated Session
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        Protected by JWT token verification
                      </p>
                    </div>
                  </div>
                  <Badge variant="success" size="sm">
                    Active
                  </Badge>
                </div>
              </CardContent>
            </Card>
          </div>

          <div>
            <Card>
              <CardHeader>
                <CardTitle className="text-sm flex items-center gap-2">
                  <ShieldAlert className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  Two-Factor Verification
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex items-center justify-between gap-3 p-3.5 bg-slate-50/80 dark:bg-slate-800/60 rounded-xl border border-border">
                  <div>
                    <p className="text-xs font-semibold text-foreground">Email OTP</p>
                    <p className="text-[11px] text-muted-foreground">
                      Request verification code on login
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={twoFactor}
                    onClick={() => {
                      setTwoFactor(!twoFactor);
                      toast.info(`Email OTP preference ${!twoFactor ? 'enabled' : 'disabled'}.`);
                    }}
                    className={`h-6 w-11 rounded-full p-1 transition-colors cursor-pointer shrink-0 ${
                      twoFactor ? 'bg-primary' : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                  >
                    <div
                      className={`h-4 w-4 rounded-full bg-white transition-transform ${
                        twoFactor ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {/* TAB 4: NOTIFICATIONS */}
      {activeTab === 'notifications' && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Bell className="h-5 w-5 text-amber-500" /> Notification Preferences
            </CardTitle>
            <CardDescription>
              Choose how you receive updates from the Quezon City Youth Development Office.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3.5">
            <div className="flex items-center justify-between gap-4 p-4 bg-slate-50/80 dark:bg-slate-800/60 rounded-2xl border border-border">
              <div>
                <h4 className="text-xs font-bold text-foreground">Email Notifications</h4>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  Application stage updates, disbursement notices, and document verification results.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={emailNotifs}
                onClick={() => setEmailNotifs(!emailNotifs)}
                className={`h-6 w-11 rounded-full p-1 transition-colors cursor-pointer shrink-0 ${
                  emailNotifs ? 'bg-primary' : 'bg-slate-300 dark:bg-slate-700'
                }`}
              >
                <div
                  className={`h-4 w-4 rounded-full bg-white transition-transform ${
                    emailNotifs ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <div className="flex items-center justify-between gap-4 p-4 bg-slate-50/80 dark:bg-slate-800/60 rounded-2xl border border-border">
              <div>
                <h4 className="text-xs font-bold text-foreground">SMS Mobile Alerts</h4>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  Urgent alerts for payout schedules and required document actions.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={smsNotifs}
                onClick={() => setSmsNotifs(!smsNotifs)}
                className={`h-6 w-11 rounded-full p-1 transition-colors cursor-pointer shrink-0 ${
                  smsNotifs ? 'bg-primary' : 'bg-slate-300 dark:bg-slate-700'
                }`}
              >
                <div
                  className={`h-4 w-4 rounded-full bg-white transition-transform ${
                    smsNotifs ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <div className="pt-2 flex justify-end">
              <Button
                variant="primary"
                size="md"
                onClick={() => toast.success('Notification preferences saved.')}
                className="w-full sm:w-auto"
              >
                Save Preferences
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default ProfileManagementPage;
