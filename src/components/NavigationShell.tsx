import React from 'react';
import {
  Archive,
  BarChart3,
  Home,
  LogOut,
  Plus,
  PlusCircle,
  User as UserIcon,
} from 'lucide-react';
import { AppTab, UserProfile } from '../types';

interface NavigationShellProps {
  currentUser: UserProfile;
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  onOpenComposer: () => void;
  onLogout: () => Promise<void>;
  children: React.ReactNode;
}

const NAV_ITEMS: {
  id: AppTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'inicio', label: 'Início', icon: Home },
  { id: 'publicar', label: 'Publicar', icon: PlusCircle },
  { id: 'memorias', label: 'Memórias', icon: Archive },
  { id: 'estatisticas', label: 'Estatísticas', icon: BarChart3 },
  { id: 'perfil', label: 'Perfil', icon: UserIcon },
];

export const NavigationShell: React.FC<NavigationShellProps> = ({
  currentUser,
  activeTab,
  onSelectTab,
  onOpenComposer,
  onLogout,
  children,
}) => {
  const firstName = currentUser.fullName.split(' ')[0];
  const initials = currentUser.role === 'oficio' ? 'OF' : 'AB';

  const handleNavClick = (tab: AppTab) => {
    if (tab === 'publicar') {
      onOpenComposer();
    } else {
      onSelectTab(tab);
    }
  };

  return (
    <div className="min-h-screen bg-[#FDFBFA] text-[#23151B] flex flex-col md:flex-row">
      {/* Desktop Left Sidebar Navigation */}
      <aside className="hidden md:flex md:flex-col md:w-64 md:fixed md:inset-y-0 md:left-0 bg-[#FAF6F5] border-r border-[#EFE4E7] p-6 justify-between z-30">
        <div className="space-y-8">
          <div className="space-y-1">
            <h1 className="font-editorial text-2xl font-semibold text-[#6B1D36] tracking-tight whitespace-nowrap">
              VAMOS AMOR! ❤️
            </h1>
            <p className="text-xs text-[#6E565F]">Ofício &amp; Alice</p>
          </div>

          <button
            type="button"
            onClick={onOpenComposer}
            className="w-full min-h-[46px] px-4 py-3 rounded-xl bg-[#6B1D36] hover:bg-[#531428] text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span className="whitespace-nowrap">Guardar uma memória</span>
          </button>

          <nav className="space-y-1" aria-label="Navegação principal">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavClick(item.id)}
                  className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-xl text-sm font-medium flex items-center gap-3 transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-white text-[#6B1D36] border border-[#EFE4E7]'
                      : 'text-[#6E565F] hover:text-[#23151B] hover:bg-white/70'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="whitespace-nowrap">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="pt-6 border-t border-[#EFE4E7] space-y-3">
          <button
            type="button"
            onClick={() => onSelectTab('perfil')}
            className="w-full flex items-center gap-3 text-left p-2 rounded-xl hover:bg-white transition-colors cursor-pointer"
          >
            {currentUser.photoURL ? (
              <img
                src={currentUser.photoURL}
                alt={currentUser.fullName}
                referrerPolicy="no-referrer"
                className="w-9 h-9 rounded-full object-cover border border-[#E6D5B8] shrink-0"
              />
            ) : (
              <div className="w-9 h-9 rounded-full bg-[#FAF1F3] border border-[#E6D5B8] flex items-center justify-center text-xs font-semibold text-[#6B1D36] shrink-0">
                {initials}
              </div>
            )}
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#23151B] truncate">
                {firstName}
              </p>
              <p className="text-[11px] text-[#6E565F] truncate">Conta privada</p>
            </div>
          </button>

          <button
            type="button"
            onClick={onLogout}
            className="w-full min-h-[40px] px-3 py-2 rounded-xl text-xs font-medium text-[#6E565F] hover:text-[#6B1D36] hover:bg-white inline-flex items-center gap-2 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Terminar sessão</span>
          </button>
        </div>
      </aside>

      {/* Mobile Compact Top Header (52px) */}
      <header className="md:hidden sticky top-0 z-30 h-[52px] bg-[#FDFBFA]/95 backdrop-blur-md border-b border-[#EFE4E7] px-4 flex items-center justify-between">
        <span className="font-editorial text-xl font-semibold text-[#6B1D36] whitespace-nowrap">
          VAMOS AMOR! ❤️
        </span>

        <button
          type="button"
          onClick={() => onSelectTab('perfil')}
          aria-label="Abrir perfil"
          className="min-h-[44px] min-w-[44px] flex items-center justify-end cursor-pointer"
        >
          {currentUser.photoURL ? (
            <img
              src={currentUser.photoURL}
              alt={currentUser.fullName}
              referrerPolicy="no-referrer"
              className="w-8 h-8 rounded-full object-cover border border-[#E6D5B8]"
            />
          ) : (
            <div className="w-8 h-8 rounded-full bg-[#FAF1F3] border border-[#E6D5B8] flex items-center justify-center text-xs font-semibold text-[#6B1D36]">
              {initials}
            </div>
          )}
        </button>
      </header>

      {/* Main Content Container */}
      <main className="flex-1 md:pl-64 pb-24 md:pb-12">
        <div className="max-w-4xl mx-auto px-4 sm:px-8 py-6 sm:py-10">
          {children}
        </div>
      </main>

      {/* Mobile Fixed Bottom Navigation Bar (5 Tabs, <= 64px) */}
      <nav
        aria-label="Navegação inferior"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#EFE4E7] pb-safe"
      >
        <div className="grid grid-cols-5 h-16 items-center">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            const isPublish = item.id === 'publicar';
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                  isPublish
                    ? 'text-[#6B1D36]'
                    : isActive
                    ? 'text-[#6B1D36]'
                    : 'text-[#6E565F]'
                }`}
              >
                <Icon
                  className={`w-5 h-5 ${
                    isActive || isPublish ? 'stroke-[2.2]' : 'stroke-[1.75]'
                  }`}
                />
                <span className="text-[10px] font-medium whitespace-nowrap">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
