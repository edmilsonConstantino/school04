// src/components/shared/ProfileModalBase.tsx - COMPONENTE BASE REUTILIZÁVEL
// Usado por todos os modais de perfil: Teacher, Student, Course, etc.

import React, { ReactNode } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Edit, Save, X, LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { GradientButton } from "@/components/ui/gradient-button";

// ============================================================
// TIPOS
// ============================================================

export interface ProfileTab {
  id: string;
  label: string;
  icon: LucideIcon;
  color: string; // Ex: "#004B87", "#FDA803", "purple-500"
  content: ReactNode;
}

export interface ProfileModalBaseProps {
  // Controle do modal
  isOpen: boolean;
  onClose: () => void;

  // Header
  title: string;
  headerIcon: LucideIcon;
  status?: 'active' | 'inactive' | 'suspended';
  customBadge?: ReactNode; // Indicador customizado opcional

  // Edição
  isEditing: boolean;
  onEdit: () => void;
  onSave: () => void;
  onCancel: () => void;

  // Tabs
  tabs: ProfileTab[];
  activeTab: string;
  onTabChange: (tabId: string) => void;

  // Customização (opcional)
  showEditButton?: boolean; // Default: true
  headerSubtitle?: string;
  maxWidth?: string; // Default: "3xl"
  // Coluna lateral de resumo do perfil (ativa o layout em duas colunas)
  sidebar?: ReactNode;
}

// ============================================================
// COMPONENTE BASE
// ============================================================

export function ProfileModalBase({
  isOpen,
  onClose,
  title,
  headerIcon: HeaderIcon,
  status,
  customBadge,
  isEditing,
  onEdit,
  onSave,
  onCancel,
  tabs,
  activeTab,
  onTabChange,
  showEditButton = true,
  headerSubtitle,
  maxWidth = "3xl",
  sidebar
}: ProfileModalBaseProps) {

  const getStatusText = (s?: string) => {
    switch (s) {
      case 'active': return 'Activo';
      case 'inactive': return 'Inactivo';
      case 'suspended': return 'Suspenso';
      default: return null;
    }
  };

  const getStatusTextColor = (s?: string) => {
    switch (s) {
      case 'active': return 'text-emerald-300';
      case 'suspended': return 'text-[#FFD166]';
      default: return 'text-slate-300';
    }
  };

  // Largura ampla e responsiva no desktop para acomodar layout em 2 colunas sem apertar campos
  const WIDTH_CLASSES: Record<string, string> = {
    "3xl": "w-[95vw] sm:max-w-[95vw] lg:max-w-4xl",
    "4xl": "w-[95vw] sm:max-w-[95vw] lg:max-w-5xl",
    "5xl": "w-[95vw] sm:max-w-[95vw] lg:max-w-6xl",
    "6xl": "w-[95vw] sm:max-w-[95vw] xl:max-w-[1180px]",
  };

  const statusLabel = getStatusText(status);

  const tabList = (
    <TabsList className="w-auto h-auto bg-transparent p-0 gap-1 justify-start flex-nowrap">
      {tabs.map((tab) => {
        const TabIcon = tab.icon;
        const isActive = activeTab === tab.id;

        const activeStyle = tab.color === '#FDA803'
          ? { backgroundColor: '#FDA803', color: '#0B2B60' }
          : { backgroundColor: '#004B87', color: '#ffffff' };

        return (
          <TabsTrigger
            key={tab.id}
            value={tab.id}
            style={isActive ? activeStyle : undefined}
            className={cn(
              "flex items-center gap-2 whitespace-nowrap shrink-0 rounded-lg px-4 py-2 text-xs sm:text-sm font-semibold transition-all duration-150",
              isActive
                ? "shadow-sm"
                : "text-slate-600 hover:bg-white hover:text-[#004B87]"
            )}
          >
            <TabIcon className="h-3.5 w-3.5 shrink-0" />
            <span>{tab.label}</span>
          </TabsTrigger>
        );
      })}
    </TabsList>
  );

  const tabPanels = tabs.map((tab) => (
    <TabsContent key={tab.id} value={tab.id} className="mt-0 focus-visible:outline-none">
      {tab.content}
    </TabsContent>
  ));

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent
        hideCloseButton
        className={cn(
          "bg-white overflow-hidden rounded-2xl border border-slate-200/80 shadow-2xl p-0 gap-0 max-h-[90vh] flex flex-col",
          WIDTH_CLASSES[maxWidth] ?? WIDTH_CLASSES["3xl"]
        )}
      >
        {/* ============================================================ */}
        {/* HEADER INSTITUCIONAL                                          */}
        {/* ============================================================ */}
        <div className="relative overflow-hidden bg-gradient-to-r from-[#003F73] via-[#004B87] to-[#005BA3] px-6 py-4 border-b-2 border-[#FDA803] flex-shrink-0">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full bg-white/[0.06] blur-2xl"
          />
          <DialogHeader>
            <DialogTitle className="flex items-center justify-between gap-4 text-white">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="h-11 w-11 shrink-0 rounded-xl bg-white/12 border border-white/20 flex items-center justify-center">
                  <HeaderIcon className="h-5 w-5 text-white" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <span className="text-lg font-bold tracking-tight text-white truncate">
                      {title}
                    </span>
                    {isEditing && (
                      <span className="text-[11px] font-semibold text-[#FFD166] flex items-center gap-1 whitespace-nowrap">
                        <span aria-hidden="true" className="text-white/40">·</span>
                        <Edit className="h-3 w-3" />
                        Modo de edição
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 mt-0.5 text-xs text-white/80 font-normal flex-wrap">
                    {headerSubtitle && <span className="truncate">{headerSubtitle}</span>}
                    {statusLabel && !customBadge && (
                      <>
                        {headerSubtitle && <span aria-hidden="true" className="text-white/40">·</span>}
                        <span className={cn("font-semibold whitespace-nowrap", getStatusTextColor(status))}>
                          {statusLabel}
                        </span>
                      </>
                    )}
                    {customBadge && (
                      <>
                        {headerSubtitle && <span aria-hidden="true" className="text-white/40">·</span>}
                        {customBadge}
                      </>
                    )}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Fechar perfil"
                className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white/10 text-white/80 transition-colors hover:bg-white/20 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
              >
                <X className="h-4 w-4" />
              </button>
            </DialogTitle>
          </DialogHeader>
        </div>

        {/* ============================================================ */}
        {/* CORPO EM DUAS COLUNAS OU ABA ÚNICA                            */}
        {/* ============================================================ */}
        {sidebar ? (
          <Tabs value={activeTab} onValueChange={onTabChange} className="flex-1 min-h-0 flex flex-col bg-white">
            <div className="flex flex-col md:flex-row flex-1 min-h-0 overflow-hidden">
              {/* Coluna lateral de identidade e resumo */}
              <aside className="w-full md:w-72 flex-shrink-0 overflow-y-auto border-b md:border-b-0 md:border-r border-slate-200 bg-slate-50/70 p-5">
                {sidebar}
              </aside>

              {/* Área principal de navegação + conteúdo */}
              <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-white">
                <div className="flex items-center justify-between gap-4 flex-shrink-0 border-b border-slate-200 bg-white px-6 py-3">
                  <div className="inline-flex items-center rounded-xl border border-slate-200/90 bg-slate-100/80 p-1 overflow-x-auto">
                    {tabList}
                  </div>
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto bg-white px-6 py-5">
                  {tabPanels}
                </div>
              </div>
            </div>
          </Tabs>
        ) : (
          <Tabs value={activeTab} onValueChange={onTabChange} className="flex-1 min-h-0 flex flex-col bg-white">
            <div className="flex-shrink-0 border-b border-slate-200 bg-white px-6 py-3">
              <div className="inline-flex items-center rounded-xl border border-slate-200/90 bg-slate-100/80 p-1 flex-wrap">
                {tabList}
              </div>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto bg-white px-6 py-5">
              {tabPanels}
            </div>
          </Tabs>
        )}

        {/* ============================================================ */}
        {/* FOOTER                                                        */}
        {/* ============================================================ */}
        <div className="flex items-center justify-between gap-3 px-6 py-3.5 border-t border-slate-200 bg-slate-50/60 flex-shrink-0">
          <div className="text-xs text-slate-500 hidden sm:block">
            {isEditing
              ? "Edite os campos desejados e clique em Guardar para confirmar."
              : "Visualize os dados completos ou clique em Editar para atualizar."}
          </div>
          <div className="flex items-center gap-2.5 ml-auto">
            {isEditing ? (
              <>
                <Button
                  variant="outline"
                  onClick={onCancel}
                  className="h-9 px-4 text-sm border border-slate-300 text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                >
                  <X className="h-3.5 w-3.5 mr-1.5" /> Cancelar
                </Button>
                <GradientButton onClick={onSave} size="sm" className="whitespace-nowrap">
                  <Save className="h-3.5 w-3.5 mr-1.5" /> Guardar
                </GradientButton>
              </>
            ) : (
              <>
                <Button
                  variant="outline"
                  onClick={onClose}
                  className="h-9 px-4 text-sm border border-slate-300 text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                >
                  Fechar
                </Button>
                {showEditButton && (
                  <GradientButton onClick={onEdit} variant="navy" size="sm" className="whitespace-nowrap">
                    <Edit className="h-3.5 w-3.5 mr-1.5" /> Editar
                  </GradientButton>
                )}
              </>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ============================================================
// ESTILOS COMPARTILHADOS (constantes para reutilização)
// ============================================================

export const PROFILE_MODAL_STYLES = {
  // Cores das tabs
  tabs: {
    blue: '#004B87',
    orange: '#FDA803',
    purple: 'purple-500',
    green: 'green-500',
    red: 'red-500',
  },

  // Classes de cards (superfície plana branca + borda fina única)
  card: {
    blue: 'bg-white border border-slate-200 rounded-xl shadow-none',
    orange: 'bg-white border border-slate-200 rounded-xl shadow-none',
    purple: 'bg-white border border-slate-200 rounded-xl shadow-none',
    green: 'bg-white border border-emerald-200 rounded-xl shadow-none',
    red: 'bg-white border border-red-200 rounded-xl shadow-none',
    neutral: 'bg-white border border-slate-200 rounded-xl shadow-none',
  },

  // Classes de título de card
  cardTitle: {
    blue: 'text-[#004B87] text-sm font-bold',
    orange: 'text-[#8A5E00] text-sm font-bold',
    purple: 'text-purple-700 text-sm font-bold',
    green: 'text-emerald-700 text-sm font-bold',
    red: 'text-red-700 text-sm font-bold',
  },

  // Classes de input quando está editando
  input: {
    blue: 'bg-white border-[#004B87] focus:border-[#004B87]',
    orange: 'bg-white border-[#FDA803] focus:border-[#FDA803]',
  },
};
