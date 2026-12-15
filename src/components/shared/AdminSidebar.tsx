import { useState, useRef, useEffect, useCallback } from "react";
import {
  Users,
  BookOpen,
  DollarSign,
  Settings,
  GraduationCap,
  Shield,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Home,
  FileText,
  LucideIcon,
  ClipboardList,
  ChevronDown,
  PenLine,
  UserCircle2,
  ArrowRightCircle,
  LogOut,
  CalendarDays,
} from "lucide-react";

export type AdminView =
  | "dashboard"
  | "students"
  | "teachers"
  | "classes"
  | "courses"
  | "calendar"
  | "payments"
  | "registrations"
  | "inscriptions"
  | "users"
  | "grades"
  | "transitions"
  | "settings";

export interface MenuItem {
  id: AdminView;
  label: string;
  icon: LucideIcon;
  badge?: number;
  hasDropdown?: boolean;
  dropdownItems?: { id: AdminView; label: string; icon: LucideIcon }[];
}

interface AdminSidebarProps {
  activeView: AdminView;
  setActiveView: (view: AdminView) => void;
  isSidebarOpen: boolean;
  setIsSidebarOpen: (open: boolean) => void;
  onOpenSettings: () => void;
  userName?: string;
  userEmail?: string;
  userRole?: string;
  onLogout?: () => void | Promise<void>;
}

const sidebarRoleLabelMap: Record<string, string> = {
  admin: "Admin",
  super_admin: "Super Admin",
  academic_admin: "Academic Admin",
  teacher: "Docente",
  docente: "Docente",
  student: "Estudante",
  aluno: "Estudante",
};

export const menuItems: MenuItem[] = [
  { id: "dashboard", label: "Dashboard", icon: Home },
  { id: "students", label: "Estudantes", icon: GraduationCap },
  {
    id: "registrations",
    label: "Matrículas",
    icon: ClipboardList,
    hasDropdown: true,
    dropdownItems: [
      { id: "inscriptions", label: "Inscrição", icon: PenLine },
      { id: "registrations", label: "Matrícula", icon: FileText },
    ],
  },
  { id: "teachers", label: "Docentes", icon: Users },
  { id: "classes", label: "Turmas", icon: BookOpen },
  { id: "courses", label: "Cursos", icon: BookOpen },
  { id: "calendar", label: "Calendário Académico", icon: CalendarDays },
  { id: "payments", label: "Pagamentos", icon: DollarSign },
  { id: "grades", label: "Notas", icon: BarChart3 },
  { id: "transitions", label: "Transições", icon: ArrowRightCircle },
  { id: "users", label: "Administração", icon: Shield },
  { id: "settings", label: "Definições", icon: Settings },
];

export function AdminSidebar({
  activeView,
  setActiveView,
  isSidebarOpen,
  setIsSidebarOpen,
  onOpenSettings,
  userName,
  userEmail,
  userRole,
  onLogout,
}: AdminSidebarProps) {
  const [openDropdown, setOpenDropdown] = useState<AdminView | null>(null);
  const navRef = useRef<HTMLElement>(null);
  const [canScrollDown, setCanScrollDown] = useState(false);

  const updateScrollState = useCallback(() => {
    const el = navRef.current;
    if (!el) return;
    const canDown = el.scrollHeight - el.scrollTop - el.clientHeight > 6;
    setCanScrollDown((prev) => (prev === canDown ? prev : canDown));
  }, []);

  useEffect(() => {
    updateScrollState();
    const el = navRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => updateScrollState());
    observer.observe(el);
    window.addEventListener("resize", updateScrollState);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", updateScrollState);
    };
  }, [updateScrollState, isSidebarOpen, openDropdown]);

  const handleNavScrollDown = () => {
    const el = navRef.current;
    if (!el || !canScrollDown) return;
    el.scrollBy({ top: 180, behavior: "smooth" });
  };

  const isDropdownActive = (item: MenuItem) =>
    item.dropdownItems?.some((sub) => sub.id === activeView);

  const resolvedUserName = (() => {
    const raw = (userName || "").trim();
    const genericTitles = new Set([
      "administrador geral",
      "administrador",
      "super admin",
      "academic admin",
      "coordenação académica",
      "coordenacao academica",
      "admin",
    ]);
    if (raw && !genericTitles.has(raw.toLowerCase())) return raw;
    const emailLocal = (userEmail || "").split("@")[0]?.trim();
    return emailLocal || "Utilizador";
  })();

  const resolvedRoleLabel = sidebarRoleLabelMap[userRole || "admin"] || "Admin";

  return (
    <>
      <style>{`
        .sidebar-bg { 
          background-color: #002648; 
          background-image: linear-gradient(180deg, #004B87 0%, #002648 100%); 
          -webkit-font-smoothing: antialiased;
          -moz-osx-font-smoothing: grayscale;
        }
        .menu-item { transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1); color: rgba(255, 255, 255, 0.78); }
        .menu-item:hover { background: rgba(255, 255, 255, 0.1); color: #fff; }
        .menu-item.active { background: #FDA803; color: #0B2B60; font-weight: 700; }
        .sub-item { transition: all 0.2s ease; color: rgba(255, 255, 255, 0.65); }
        .sub-item:hover { color: #FDA803; background: rgba(253, 168, 3, 0.08); }
        .sub-item.active { color: #FDA803; font-weight: 700; }
        .custom-scrollbar::-webkit-scrollbar { width: 4px; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.12); border-radius: 10px; }
      `}</style>

      <div className="relative h-screen shrink-0 z-[45]">
        <aside
          className={`${
            isSidebarOpen ? "w-64" : "w-20"
          } sidebar-bg h-screen transition-all duration-300 flex flex-col relative shadow-2xl overflow-hidden`}
        >
          <div className="p-6">
            <div className={`flex items-center ${!isSidebarOpen ? "justify-center" : "gap-3.5"}`}>
              <div
                className={`h-11 w-11 bg-white rounded-xl flex items-center justify-center overflow-hidden shadow-inner shrink-0 transition-transform duration-300 ${
                  !isSidebarOpen ? "scale-90" : ""
                }`}
              >
                <img src="/logo-mark.png" alt="Bright Minds" className="h-full w-full object-contain" />
              </div>
              {isSidebarOpen && (
                <div className="flex flex-col min-w-0">
                  <h1 className="text-base font-extrabold text-white tracking-wider uppercase truncate">
                    Bright Minds
                  </h1>
                  <p className="text-[11px] text-[#FFC24D] mt-0.5 font-medium truncate">
                    Gestão Académica
                  </p>
                </div>
              )}
            </div>
          </div>

          {isSidebarOpen ? (
            <div className="p-3.5 mx-4 mb-4 bg-[#003d72] rounded-xl border border-white/10">
              <p className="text-sm font-bold text-white tracking-wide truncate">
                Olá, {resolvedUserName}!
              </p>
              <p className="text-xs text-blue-200/80 font-light truncate">{userEmail || ""}</p>
            </div>
          ) : (
            <div className="flex justify-center p-4 mb-2">
              <UserCircle2 size={32} className="text-[#FDA803]" />
            </div>
          )}

          <div className="relative flex-1 min-h-0 flex flex-col z-10">
            <nav
              ref={navRef}
              onScroll={updateScrollState}
              className="flex-1 overflow-y-auto custom-scrollbar px-3 pb-3 space-y-1"
            >
              {menuItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeView === item.id || isDropdownActive(item);
                const isThisOpen = openDropdown === item.id;
                return (
                  <div key={item.id}>
                    <button
                      type="button"
                      onClick={() => {
                        if (item.hasDropdown) {
                          if (!isSidebarOpen) {
                            setIsSidebarOpen(true);
                            setOpenDropdown(item.id);
                          } else {
                            setOpenDropdown(isThisOpen ? null : item.id);
                          }
                        } else {
                          setActiveView(item.id);
                        }
                      }}
                      title={!isSidebarOpen ? item.label : undefined}
                      className={`menu-item w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium ${
                        isActive ? "active" : ""
                      } ${!isSidebarOpen ? "justify-center" : ""}`}
                    >
                      <Icon size={19} className="shrink-0" />
                      {isSidebarOpen && (
                        <>
                          <span className="flex-1 text-left tracking-wide truncate">{item.label}</span>
                          {item.hasDropdown && (
                            <ChevronDown
                              size={14}
                              className={`transition-transform duration-200 ${
                                isThisOpen ? "rotate-180" : ""
                              }`}
                            />
                          )}
                        </>
                      )}
                    </button>

                    {isSidebarOpen && item.hasDropdown && isThisOpen && (
                      <div className="mt-1 ml-4 pl-3 border-l border-white/15 space-y-0.5">
                        {item.dropdownItems!.map((sub) => (
                          <button
                            key={sub.id}
                            type="button"
                            onClick={() => setActiveView(sub.id)}
                            className={`sub-item w-full flex items-center gap-2.5 px-3 py-2 text-xs rounded ${
                              activeView === sub.id ? "active" : ""
                            }`}
                          >
                            <sub.icon size={14} />
                            <span>{sub.label}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </nav>

            {canScrollDown && (
              <button
                type="button"
                onClick={handleNavScrollDown}
                aria-label="Descer menu lateral"
                title="Ir para baixo"
                className="absolute left-1/2 bottom-2 -translate-x-1/2 z-20 h-8 w-8 rounded-full bg-transparent hover:bg-white/10 border border-white/25 hover:border-white/45 text-white/80 hover:text-white backdrop-blur-[2px] transition-all duration-150 flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
              >
                <ChevronDown className="h-4 w-4 stroke-[2.25]" />
              </button>
            )}
          </div>

          {/* Rodapé com perfil resumido e botão Sair */}
          <div className="px-4 py-3.5 border-t border-white/10 space-y-3">
            {isSidebarOpen ? (
              <div className="flex items-center gap-3 px-1">
                <div className="h-9 w-9 rounded-full bg-gradient-to-br from-[#991B1B] to-[#7F1D1D] ring-2 ring-white/15 flex items-center justify-center shrink-0 shadow-sm">
                  <Shield className="h-4 w-4 text-white" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-white leading-tight truncate">
                    {resolvedUserName}
                  </p>
                  <p className="text-xs text-blue-200/75 leading-tight mt-0.5 truncate">
                    {resolvedRoleLabel}
                  </p>
                </div>
              </div>
            ) : (
              <div className="flex justify-center" title={`${resolvedUserName} (${resolvedRoleLabel})`}>
                <div className="h-9 w-9 rounded-full bg-gradient-to-br from-[#991B1B] to-[#7F1D1D] ring-2 ring-white/15 flex items-center justify-center shadow-sm">
                  <Shield className="h-4 w-4 text-white" />
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                if (onLogout) {
                  void onLogout();
                } else {
                  onOpenSettings();
                }
              }}
              title="Sair"
              className={`h-10 rounded-full border border-white/20 bg-white/[0.06] hover:bg-red-500/20 hover:border-red-300/40 text-white/90 hover:text-white transition-all duration-150 flex items-center justify-center gap-2 text-sm font-medium ${
                isSidebarOpen ? "w-full px-4" : "w-10 mx-auto"
              }`}
            >
              <LogOut className="h-4 w-4 shrink-0" />
              {isSidebarOpen && <span>Sair</span>}
            </button>
          </div>
        </aside>

        {/* Botão circular flutuante na borda do menu */}
        <button
          type="button"
          onClick={() => setIsSidebarOpen(!isSidebarOpen)}
          aria-label={isSidebarOpen ? "Recolher menu lateral" : "Expandir menu lateral"}
          title={isSidebarOpen ? "Recolher menu" : "Expandir menu"}
          className="absolute right-0 top-[61px] translate-x-1/2 -translate-y-1/2 h-8 w-8 rounded-full bg-white border border-slate-200 shadow-md text-slate-600 hover:text-[#004B87] hover:border-slate-300 hover:shadow-lg transition-all duration-150 flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004B87]/40"
        >
          {isSidebarOpen ? (
            <ChevronLeft className="h-4 w-4 stroke-[2.25]" />
          ) : (
            <ChevronRight className="h-4 w-4 stroke-[2.25]" />
          )}
        </button>
      </div>
    </>
  );
}

export default AdminSidebar;
