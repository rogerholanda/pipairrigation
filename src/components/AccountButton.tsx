import { Link } from "react-router-dom";
import { LogIn, LogOut, UserRound } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";

export default function AccountButton() {
  const { user, loading } = useAuth();
  if (!user) return <Button asChild variant="outline" size="sm" disabled={loading}><Link to="/entrar"><LogIn /><span className="hidden sm:inline">Entrar</span></Link></Button>;
  return <DropdownMenu><DropdownMenuTrigger asChild><Button variant="outline" size="icon" aria-label="Minha conta"><UserRound /></Button></DropdownMenuTrigger>
    <DropdownMenuContent align="end" className="max-w-[85vw]">
      <p className="px-2 py-2 text-sm break-all text-muted-foreground">{user.email}</p>
      <DropdownMenuItem asChild><Link to="/perfil"><UserRound className="mr-2 h-4 w-4" />Meu perfil</Link></DropdownMenuItem>
      <DropdownMenuItem onSelect={() => { void supabase.auth.signOut().then(({ error }) => { if (error) toast.error("Não foi possível sair. Tente novamente."); }); }}><LogOut className="mr-2 h-4 w-4" />Sair</DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>;
}