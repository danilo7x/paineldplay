import { useEffect, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { formatDistanceToNow } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  Activity,
  AlertTriangle,
  Bell,
  CheckCheck,
  FolderLock,
  LogIn,
  LogOut,
  Megaphone,
  ShoppingCart,
  StickyNote,
  UserPlus,
  UserRound,
} from "lucide-react";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { Route as AuthRoute } from "@/routes/_authenticated";
import { useProfile } from "@/lib/profile-context";
import { usePendencias } from "./usePendencias";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

type NotificationItem = {
  id: string;
  tipo: string;
  titulo: string;
  link: string | null;
  lida_em: string | null;
  created_at: string;
};

function iconFor(tipo: string) {
  switch (tipo) {
    case "aviso_critico":
      return <AlertTriangle className="size-3.5 text-rose-300" />;
    case "aviso":
      return <Megaphone className="size-3.5 text-sky-300" />;
    case "novo_login":
      return <LogIn className="size-3.5 text-amber-300" />;
    case "projeto_membro":
      return <UserPlus className="size-3.5 text-emerald-300" />;
    case "venda":
      return <ShoppingCart className="size-3.5 text-primary" />;
    default:
      return <Bell className="size-3.5 text-muted-foreground" />;
  }
}

export function HeaderActions() {
  const { user, isAdmin, isContador } = AuthRoute.useRouteContext();
  const { items: pendencias } = usePendencias(user.id, { isAdmin, isContador });
  const { profile, firstName, initials } = useProfile();
  const navigate = useNavigate();
  const [items, setItems] = useState<NotificationItem[]>([]);

  useEffect(() => {
    let alive = true;
    async function load() {
      const { data } = await supabase
        .from("notifications")
        .select("id, tipo, titulo, link, lida_em, created_at")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(20);
      if (!alive) return;
      setItems((data ?? []) as NotificationItem[]);
    }
    void load();
    const t = setInterval(load, 60_000);
    const onFocus = () => void load();
    window.addEventListener("focus", onFocus);
    return () => {
      alive = false;
      clearInterval(t);
      window.removeEventListener("focus", onFocus);
    };
  }, [user.id]);

  const naoLidas = items.filter((i) => !i.lida_em).length;
  const unread = naoLidas + pendencias.length;

  async function markAllRead() {
    const ids = items.filter((i) => !i.lida_em).map((i) => i.id);
    if (ids.length === 0) return;
    const now = new Date().toISOString();
    setItems((prev) => prev.map((i) => (ids.includes(i.id) ? { ...i, lida_em: now } : i)));
    await supabase.from("notifications").update({ lida_em: now }).in("id", ids);
  }

  async function handleClick(n: NotificationItem) {
    if (!n.lida_em) {
      const now = new Date().toISOString();
      setItems((prev) => prev.map((i) => (i.id === n.id ? { ...i, lida_em: now } : i)));
      await supabase.from("notifications").update({ lida_em: now }).eq("id", n.id);
    }
    if (n.link) navigate({ to: n.link });
  }

  async function handleSignOut() {
    await supabase.auth.signOut();
    toast.success("Sessão encerrada");
    navigate({ to: "/", replace: true });
  }

  return (
    <div className="ml-auto flex shrink-0 items-center gap-0.5 sm:gap-1">
      {/* Botão de busca (mobile) */}
      <button
        type="button"
        onClick={() => window.dispatchEvent(new Event("dplay:open-search"))}
        className="grid size-8 place-items-center rounded-full text-muted-foreground transition hover:bg-accent hover:text-foreground md:hidden"
        aria-label="Buscar"
      >
        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
      </button>
      {/* Sino de notificações */}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            className="relative grid size-10 place-items-center rounded-full text-muted-foreground transition hover:bg-accent hover:text-foreground md:size-8"
            aria-label={`Notificações e pendências: ${unread}`}
          >
            <Bell className="size-4" />
            {unread > 0 && (
              <span className="absolute -right-0.5 -top-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[9px] font-semibold text-primary-foreground ring-2 ring-background">
                {unread > 9 ? "9+" : unread}
              </span>
            )}
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          sideOffset={8}
          collisionPadding={12}
          className="w-[min(20rem,calc(100vw-1.5rem))]"
        >
          <DropdownMenuLabel className="flex items-center justify-between">
            <span>Notificações</span>
            {naoLidas > 0 ? (
              <button
                type="button"
                onClick={markAllRead}
                className="inline-flex items-center gap-1 rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-medium text-primary transition hover:bg-primary/25"
              >
                <CheckCheck className="size-3" /> Marcar todas
              </button>
            ) : (
              <span className="text-[10px] text-muted-foreground">Tudo em dia</span>
            )}
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          {pendencias.length > 0 && (
            <>
              <div className="flex items-center justify-between px-3 pt-2">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Pendências
                </p>
                <button
                  type="button"
                  onClick={() => navigate({ to: "/pendencias" })}
                  className="rounded-full bg-primary/15 px-2.5 py-1 text-[11px] font-semibold text-primary hover:bg-primary/25"
                >
                  Resolver
                </button>
              </div>
              <div className="max-h-72 overflow-y-auto">
                {pendencias.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => navigate({ href: p.link })}
                    className="flex min-h-12 w-full items-start gap-2 px-3 py-2 text-left text-sm transition hover:bg-accent/60"
                  >
                    <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-card/60 text-[9px] font-bold text-primary">
                      {p.tipo === "mensalidade" ? "R$" : p.tipo === "dominio" ? "WWW" : "ET"}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-1 font-medium">{p.titulo}</span>
                      <span className={`block text-[11px] ${p.atrasada ? "text-rose-300" : p.dias <= 1 ? "text-amber-300" : "text-muted-foreground"}`}>
                        {p.sub}
                      </span>
                    </span>
                  </button>
                ))}
              </div>
              <DropdownMenuSeparator />
            </>
          )}
          {items.length === 0 && pendencias.length > 0 ? null : items.length === 0 ? (
            <div className="px-3 py-8 text-center text-xs text-muted-foreground">
              <Bell className="mx-auto mb-2 size-5 opacity-40" />
              Nada por aqui ainda.
            </div>
          ) : (
            <div className="max-h-80 overflow-y-auto">
              {items.slice(0, 10).map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => handleClick(n)}
                  className={`flex w-full items-start gap-2 px-3 py-2 text-left text-sm transition hover:bg-accent/60 ${
                    n.lida_em ? "opacity-70" : "bg-primary/5"
                  }`}
                >
                  <span className="mt-0.5 grid size-6 place-items-center rounded-full bg-card/60">
                    {iconFor(n.tipo)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      {!n.lida_em && (
                        <span className="size-1.5 rounded-full bg-primary" aria-hidden />
                      )}
                      <span className="line-clamp-2 font-medium">{n.titulo}</span>
                    </span>
                    <span className="mt-0.5 block text-[11px] text-muted-foreground">
                      {formatDistanceToNow(new Date(n.created_at), {
                        addSuffix: true,
                        locale: ptBR,
                      })}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild>
            <Link to="/avisos" className="cursor-pointer text-xs">
              Ver todos os avisos
            </Link>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      {/* Avatar + menu do usuário */}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            className="ml-1 rounded-full outline-none ring-offset-background transition focus-visible:ring-2 focus-visible:ring-primary/40"
            aria-label="Menu do usuário"
          >
            <Avatar className="size-8 border border-border">
              <AvatarImage src={profile?.avatar_url ?? undefined} alt="" />
              <AvatarFallback className="bg-primary/20 text-[11px] font-semibold text-primary">
                {initials}
              </AvatarFallback>
            </Avatar>
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuLabel>
            <p className="truncate text-sm font-medium">{profile?.nome || firstName}</p>
            <p className="truncate text-[11px] font-normal text-muted-foreground">
              {profile?.email ?? user.email}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {isAdmin ? "Administrador" : "Colaborador"}
            </p>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild>
            <Link to="/perfil" className="cursor-pointer">
              <UserRound className="mr-2 size-4" /> Meu perfil
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link to="/arquivos" className="cursor-pointer">
              <FolderLock className="mr-2 size-4" /> Meus arquivos
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link to="/notas" className="cursor-pointer">
              <StickyNote className="mr-2 size-4" /> Notas
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link to="/atividade" className="cursor-pointer">
              <Activity className="mr-2 size-4" /> Atividade
            </Link>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onSelect={handleSignOut}
            className="cursor-pointer text-destructive focus:text-destructive"
          >
            <LogOut className="mr-2 size-4" /> Sair
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}