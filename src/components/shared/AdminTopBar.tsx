import { useState, useEffect } from "react";
import { Bell } from "lucide-react";
import { AdminView, menuItems } from "./AdminSidebar";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import userService, { AccessLog } from "@/services/userService";

interface AdminTopBarProps {
  activeView: AdminView;
  displayName?: string;
  onLogout?: () => Promise<void>;
  onSendMessage?: () => void;
  onOpenSettings?: () => void;
  onOpenAudit?: () => void;
  userRole?: string;
}

export function AdminTopBar({
  activeView,
  onOpenAudit,
}: AdminTopBarProps) {
  const currentMenuItem =
    menuItems.find((m) => m.id === activeView) ||
    menuItems.flatMap((m) => m.dropdownItems || []).find((sub) => sub.id === activeView);
  const Icon = currentMenuItem?.icon;

  const [now, setNow] = useState(() => new Date());
  const [recentEvents, setRecentEvents] = useState<AccessLog[]>([]);

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const loadRecentEvents = async () => {
    try {
      const res = await userService.getAccessLogs({ limit: 4 });
      setRecentEvents(res.data || []);
    } catch {
      // Silencioso
    }
  };

  useEffect(() => {
    loadRecentEvents();
  }, [activeView]);

  const formattedDate = now
    .toLocaleDateString("pt-PT", {
      weekday: "long",
      day: "2-digit",
      month: "short",
      year: "numeric",
    })
    .toUpperCase();

  const formattedTime = now.toLocaleTimeString("pt-PT", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });

  return (
    <header className="bg-white border-b border-slate-200 sticky top-0 z-40">
      <div className="px-6 py-2.5 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          {Icon && (
            <div className="h-10 w-10 bg-gradient-to-br from-[#004B87] to-[#02569B] rounded-xl flex items-center justify-center shadow-sm shrink-0">
              <Icon className="h-5 w-5 text-[#FFC24D]" />
            </div>
          )}

          <div className="min-w-0">
            <h2 className="text-base font-bold text-[#004B87] truncate">
              {currentMenuItem?.label || "Dashboard"}
            </h2>
            <p className="text-xs text-slate-500 truncate">
              Bright Minds Business School · Gestão Académica & Administrativa
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {/* Live Date & Time */}
          <div className="hidden md:flex flex-col items-end pr-3 border-r border-slate-200">
            <span className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase whitespace-nowrap">
              {formattedDate}
            </span>
            <span className="text-xs font-mono font-bold text-slate-700 tabular-nums">
              {formattedTime}
            </span>
          </div>

          {/* Audit / Recent Events Dropdown */}
          <DropdownMenu onOpenChange={(open) => open && loadRecentEvents()}>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="relative h-9 w-9 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-600 hover:text-[#004B87] flex items-center justify-center transition-colors"
                title="Eventos recentes de auditoria"
              >
                <Bell className="h-4 w-4" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-80">
              <DropdownMenuLabel className="flex items-center justify-between py-2">
                <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Eventos Recentes (Demo)
                </span>
                {onOpenAudit && (
                  <button
                    type="button"
                    onClick={onOpenAudit}
                    className="text-xs font-semibold text-[#004B87] hover:underline"
                  >
                    Ver todos
                  </button>
                )}
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              {recentEvents.length === 0 ? (
                <div className="py-4 px-3 text-center text-xs text-slate-500">
                  Sem eventos registados recentemente.
                </div>
              ) : (
                recentEvents.map((ev) => (
                  <DropdownMenuItem
                    key={ev.id}
                    onSelect={() => onOpenAudit && onOpenAudit()}
                    className="flex flex-col items-start gap-0.5 py-2 cursor-pointer"
                  >
                    <div className="flex items-center justify-between w-full text-xs">
                      <span className="font-semibold text-slate-800 truncate">
                        {ev.user_name || "Sistema"}
                      </span>
                      <span
                        className={`text-[10px] font-medium ${
                          ev.status === "success" ? "text-emerald-700" : "text-red-600"
                        }`}
                      >
                        {ev.status === "success" ? "OK" : "Falha"}
                      </span>
                    </div>
                    <span className="text-[11px] text-slate-500 truncate w-full">
                      {ev.details || ev.action}
                    </span>
                  </DropdownMenuItem>
                ))
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </header>
  );
}
export default AdminTopBar;