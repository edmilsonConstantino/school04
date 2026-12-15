import { useState } from "react";
import { MessageCircle, X } from "lucide-react";
import { ChatIA } from "@/components/ChatIA";
import { useAuthStore } from "@/store/authStore";

/**
 * Botão flutuante "Assistente IA".
 * Pill escuro (azul da logo) + círculo amarelo (#FDA803) + texto branco,
 * como na referência visual. Abre o chat num painel flutuante.
 */
export function AssistantIA() {
  const [open, setOpen] = useState(false);
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);

  if (!isAuthenticated) return null;

  return (
    <>
      {open && (
        <section
          role="dialog"
          aria-label="Assistente IA"
          className="fixed z-[70] right-3 left-3 sm:left-auto sm:right-6 bottom-[8.5rem] sm:bottom-[5.5rem] flex h-[min(540px,calc(100dvh-10rem))] sm:h-[min(540px,calc(100dvh-7rem))] flex-col overflow-hidden rounded-2xl bg-white shadow-[0_25px_60px_-15px_rgba(0,31,94,0.45)] ring-1 ring-[#023F96]/15 sm:w-[390px]"
        >
          <header className="flex items-center gap-3 bg-gradient-to-r from-[#001F5E] to-[#023F96] px-4 py-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#FDA803] text-[#001F5E]">
              <MessageCircle className="h-5 w-5" strokeWidth={2.5} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold leading-none text-white">Assistente IA</p>
              <p className="mt-1 text-[11px] leading-none text-[#FFC24D]">Prática de inglês</p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Fechar chat"
              className="grid h-8 w-8 place-items-center rounded-full text-white/70 transition-colors hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </header>

          <div className="min-h-0 flex-1">
            <ChatIA />
          </div>
        </section>
      )}

      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-label="Abrir chat do Assistente IA"
        title="Assistente IA"
        className="group fixed z-[65] bottom-20 right-4 sm:bottom-6 sm:right-6 flex h-12 w-12 sm:h-auto sm:w-auto items-center justify-center sm:gap-2.5 rounded-full bg-gradient-to-r from-[#001F5E] to-[#023F96] p-0 sm:py-1.5 sm:pl-1.5 sm:pr-5 text-white shadow-[0_12px_30px_-10px_rgba(0,31,94,0.75)] ring-1 ring-[#FDA803]/40 transition-transform duration-200 hover:scale-[1.03] active:scale-95"
      >
        <span className="grid h-9 w-9 place-items-center rounded-full bg-[#FDA803] text-[#001F5E] transition-transform duration-200 group-hover:scale-105">
          <MessageCircle className="h-[18px] w-[18px]" strokeWidth={2.5} />
        </span>
        <span className="hidden sm:inline text-sm font-bold tracking-wide whitespace-nowrap">
          Assistente IA
        </span>
      </button>
    </>
  );
}
