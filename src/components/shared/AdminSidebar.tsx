import { useState } from "react";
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
} from "lucide-react";

export type AdminView =
  | "dashboard"
  | "students"
  | "teachers"
  | "classes"
  | "courses"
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
}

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
}: AdminSidebarProps) {
  const [openDropdown, setOpenDropdown] = useState<AdminView | null>(null);

  const isDropdownActive = (item: MenuItem) =>
    item.dropdownItems?.some((sub) => sub.id === activeView);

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

      <aside
        className={`${
          isSidebarOpen ? "w-64" : "w-20"
        } sidebar-bg h-screen transition-all duration-300 flex flex-col relative shadow-2xl overflow-hidden shrink-0`}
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
              Olá,{" "}
              {(() => {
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
              })()}
              !
            </p>
            <p className="text-xs text-blue-200/80 font-light truncate">{userEmail || ""}</p>
          </div>
        ) : (
          <div className="flex justify-center p-4 mb-2">
            <UserCircle2 size={32} className="text-[#FDA803]" />
          </div>
        )}

        <nav className="flex-1 overflow-y-auto custom-scrollbar px-3 space-y-1">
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
                      setOpenDropdown(isThisOpen ? null : item.id);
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

        <div className="p-4 border-t border-white/10">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={onOpenSettings}
              className={`p-2.5 rounded-lg transition-all ${
                activeView === "settings"
                  ? "bg-white/20 text-[#FFC24D]"
                  : "text-white/70 hover:bg-white/10 hover:text-white"
              }`}
              title="Definições do Sistema"
            >
              <Settings size={19} />
            </button>

            <button
              type="button"
              onClick={() => setIsSidebarOpen(!isSidebarOpen)}
              className="flex items-center gap-2 px-3 py-2 rounded-lg bg-[#FDA803] text-[#0B2B60] hover:bg-[#FFC24D] transition-all text-xs font-bold shadow-sm whitespace-nowrap"
              title={isSidebarOpen ? "Recolher Menu" : "Expandir Menu"}
            >
              {isSidebarOpen ? (
                <>
                  <span>Recolher</span>
                  <ChevronLeft size={15} />
                </>
              ) : (
                <ChevronRight size={15} />
              )}
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}

export default AdminSidebar;
