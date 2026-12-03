import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  Bell,
  CalendarPlus,
  Columns3,
  Contact,
  FolderKanban,
  LayoutDashboard,
  ListTodo,
  MoreHorizontal,
  Plus,
  StickyNote,
  UserPlus,
  Wallet,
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
  const { isAdmin, isContador, isFinance, hasCommercial } = AuthRoute.useRouteContext();
  const { setOpenMobile } = useSidebar();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const navigate = useNavigate();
  const [novoOpen, setNovoOpen] = useState(false);

  // Ao trocar de tela, fecha o menu lateral do celular (antes ele ficava aberto por cima).
  useEffect(() => setOpenMobile(false), [pathname, setOpenMobile]);

  // Mesma barra do protótipo: o que cada cargo mais usa fica a um toque.
  const inicio = { label: "Início", to: "/dashboard", icon: LayoutDashboard };
  const clientes = { label: "Clientes", to: "/clientes", icon: Contact };
  const financeiro = { label: "Financeiro", to: "/faturamento", icon: Wallet };
  const leads = { label: "Leads", to: "/leads", icon: Columns3 };
  const projetos = { label: "Projetos", to: "/projetos", icon: FolderKanban };
  const pendencias = { label: "Pendências", to: "/pendencias", icon: Bell };
  const tabs = isAdmin
    ? [inicio, clientes, financeiro]
    : isContador
      ? [inicio, financeiro, clientes]
      : hasCommercial
        ? [inicio, leads, clientes]
        : [inicio, projetos, pendencias];

  const acoes = [
    (isAdmin || hasCommercial) && {
      label: "Cliente",
      hint: "Cadastrar um cliente novo",
      icon: Contact,
      go: () => navigate({ to: "/clientes", search: { novo: 1 } as never }),
    },
    isFinance && {
      label: "Recebimento ou mensalidade",
      hint: "Registrar no faturamento",
      icon: Wallet,
      go: () => navigate({ to: "/faturamento" }),
    },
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
      "flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-1 py-2 text-[11px] font-bold",
      active ? "text-primary" : "text-muted-foreground",
    );

  return (
    <>
      <nav
        aria-label="Navegação principal"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-sidebar-border bg-[#0a0f1c] pb-[env(safe-area-inset-bottom)] md:hidden [@media(pointer:fine)]:hidden"
      >
        <div className="mx-auto flex max-w-md items-stretch">
          {tabs.slice(0, 2).map((t) => (
            <Link key={t.to} to={t.to as never} className={tabClass(isActive(t.to))}>
              <t.icon className="size-6" />
              <span className="truncate">{t.label}</span>
            </Link>
          ))}
          <button
            type="button"
            onClick={() => setNovoOpen(true)}
            className="flex flex-1 items-center justify-center"
            aria-label="Anotar algo novo"
          >
            <span className="grid size-14 place-items-center rounded-full bg-[#1670e0] text-white shadow-[0_6px_16px_rgba(22,112,224,0.35)]">
              <Plus className="size-7" />
            </span>
          </button>
          {tabs.slice(2).map((t) => (
            <Link key={t.to} to={t.to as never} className={tabClass(isActive(t.to))}>
              <t.icon className="size-6" />
              <span className="truncate">{t.label}</span>
            </Link>
          ))}
          <Link to="/mais" className={tabClass(isActive("/mais"))}>
            <MoreHorizontal className="size-6" />
            <span>Mais</span>
          </Link>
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
