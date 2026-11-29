import { useState, useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { AppSidebar } from './AppSidebar';
import { AppHeader } from './AppHeader';
import { AIChatWidget } from './AIChatWidget';
import { StudentBottomNav } from './StudentBottomNav';
import { useAuth } from '../../context/AuthContext';
import { cn } from '../../utils/cn';

export function AppLayout() {
  const { user } = useAuth();
  const isStudent = !user?.role || user.role === 'student';
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();

  const handleToggleSidebar = () => {
    if (window.innerWidth >= 1024) {
      setCollapsed((prev) => !prev);
    } else {
      setMobileOpen((prev) => !prev);
    }
  };

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && mobileOpen) {
        setMobileOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileOpen]);

  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth >= 1024 && mobileOpen) {
        setMobileOpen(false);
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [mobileOpen]);

  useEffect(() => {
    if (mobileOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [mobileOpen]);

  return (
    <div className="flex h-[100dvh] w-full overflow-hidden bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors duration-200">
      {/* Mobile Drawer Backdrop */}
      {mobileOpen && (
        <button
          type="button"
          aria-label="Close navigation sidebar"
          onClick={() => setMobileOpen(false)}
          className="fixed inset-0 z-40 bg-slate-950/55 lg:hidden backdrop-blur-xs cursor-pointer animate-fade-in-backdrop"
        />
      )}

      {/* Navigation Sidebar */}
      <AppSidebar
        collapsed={collapsed}
        onToggle={() => setCollapsed(!collapsed)}
        mobileOpen={mobileOpen}
        onClose={() => setMobileOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col h-[100dvh] overflow-hidden">
        <AppHeader onMenu={handleToggleSidebar} />
        <main
          className={cn(
            'min-w-0 flex-1 overflow-y-auto px-3.5 py-4 sm:px-6 sm:py-6 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors duration-200',
            isStudent && 'pb-24 lg:pb-8'
          )}
        >
          <div key={location.pathname} className="animate-fade-in-up max-w-6xl mx-auto">
            <Outlet />
          </div>
        </main>
      </div>

      {/* Mobile Bottom Navigation (Student Role Only) */}
      {isStudent && <StudentBottomNav />}

      <AIChatWidget />
    </div>
  );
}
