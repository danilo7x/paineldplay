import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  CalendarClock,
  CalendarPlus,
  Columns3,
  FolderKanban,
  LayoutDashboard,
  ListTodo,
  Menu,
  Plus,
  StickyNote,
  UserPlus,
} from "lucide-react";

import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { useSidebar } from "@/components/ui/sidebar";
import { Route as AuthRoute } from "@/routes/_authenticated";
import { cn } from "@/lib/utils";

/**
 * Barra fixa embaixo, só no celular (web app do iPhone): os atalhos do dia a dia
 * e um + para anotar na hora. Tudo leva para as telas que já existem; o menu
 * completo continua no botão "Menu".
 */
export function MobileNav() {
  const { isAdmin, hasCommercial } = AuthRoute.useRouteContext();
  const { setOpenMobile } = useSidebar();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const navigate = useNavigate();
  const [novoOpen, setNovoOpen] = useState(false);

  // Ao trocar de tela, fecha o menu lateral do celular (antes ele ficava aberto por cima).
  useEffect(() => setOpenMobile(false), [pathname, setOpenMobile]);

  const tabs = [
    { label: "Início", to: "/dashboard", icon: LayoutDashboard },
    hasCommercial
      ? { label: "Agenda", to: "/leads/agenda", icon: CalendarClock }
      : isAdmin
        ? { label: "Agenda", to: "/socios", icon: CalendarClock }
        : null,
    hasCommercial
      ? { label: "Leads", to: "/leads", icon: Columns3 }
      : { label: "Projetos", to: "/projetos", icon: FolderKanban },
  ].filter((t) => t !== null);

  const acoes = [
    hasCommercial && {
      label: "Nova prospecção",
      hint: "Cadastrar um lead no Kanban",
      icon: UserPlus,
      go: () => navigate({ to: "/leads", search: { novo: 1 } as never }),
    },
    isAdmin && {
      label: "Compromisso ou reunião",
      hint: "Agenda da Central dos Sócios",
      icon: CalendarPlus,
      go: () => navigate({ to: "/socios", search: { aba: "agenda", novo: 1 } as never }),
    },
    isAdmin && {
      label: "Lembrete ou tarefa",
      hint: "Ex.: mandar mensagem para um cliente",
      icon: ListTodo,
      go: () => navigate({ to: "/socios", search: { aba: "tarefas", novo: 1 } as never }),
    },
    {
      label: "Nota rápida",
      hint: "Só você vê",
      icon: StickyNote,
      go: () => navigate({ to: "/notas", search: { novo: 1 } as never }),
    },
  ].filter((a) => !!a);

  const isActive = (to: string) =>
    to === "/leads"
      ? pathname === "/leads" || pathname === "/leads/"
      : pathname === to || pathname.startsWith(to + "/");

  const tabClass = (active: boolean) =>
    cn(
      "flex min-w-0 flex-1 flex-col items-center gap-0.5 py-2 text-[11px] font-medium",
      active ? "text-primary" : "text-muted-foreground",
    );

  return (
    <>
      <nav
        aria-label="Navegação principal"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-background/95 pb-[env(safe-area-inset-bottom)] md:hidden [@media(pointer:fine)]:hidden"
      >
        <div className="mx-auto flex max-w-md items-stretch">
          {tabs.slice(0, 2).map((t) => (
            <Link key={t.to} to={t.to as never} className={tabClass(isActive(t.to))}>
              <t.icon className="size-5" />
              <span className="truncate">{t.label}</span>
            </Link>
          ))}
          <button
            type="button"
            onClick={() => setNovoOpen(true)}
            className="flex flex-1 items-center justify-center"
            aria-label="Anotar algo novo"
          >
            <span className="grid size-11 place-items-center rounded-full bg-primary text-primary-foreground shadow-md">
              <Plus className="size-6" />
            </span>
          </button>
          {tabs.slice(2).map((t) => (
            <Link key={t.to} to={t.to as never} className={tabClass(isActive(t.to))}>
              <t.icon className="size-5" />
              <span className="truncate">{t.label}</span>
            </Link>
          ))}
          <button type="button" onClick={() => setOpenMobile(true)} className={tabClass(false)}>
            <Menu className="size-5" />
            <span>Menu</span>
          </button>
        </div>
      </nav>

      <Drawer open={novoOpen} onOpenChange={setNovoOpen}>
        <DrawerContent className="pb-[env(safe-area-inset-bottom)]">
          <DrawerHeader className="text-left">
            <DrawerTitle>Anotar agora</DrawerTitle>
            <DrawerDescription>Escolha o que você quer registrar.</DrawerDescription>
          </DrawerHeader>
          <ul className="grid gap-2 px-4 pb-6">
            {acoes.map((a) => (
              <li key={a.label}>
                <button
                  type="button"
                  onClick={() => {
                    setNovoOpen(false);
                    a.go();
                  }}
                  className="flex w-full items-center gap-3 rounded-xl border border-border bg-card px-4 py-3 text-left active:bg-accent"
                >
                  <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary/15 text-primary">
                    <a.icon className="size-5" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-medium">{a.label}</span>
                    <span className="block truncate text-xs text-muted-foreground">{a.hint}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </DrawerContent>
      </Drawer>
    </>
  );
}
