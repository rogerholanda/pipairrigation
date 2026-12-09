import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";

export default function Profile() {
  const { user, loading } = useAuth();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(true);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    if (!user) { setBusy(false); return; }
    let active = true;
    setBusy(true);
    void supabase.from("profiles").select("display_name").eq("id", user.id).maybeSingle().then(({ data, error }) => {
      if (!active) return;
      if (error) setError("Não foi possível carregar seu perfil. Tente novamente.");
      else setName(data?.display_name ?? "");
      setBusy(false);
    });
    return () => { active = false; };
  }, [user]);
  async function save(event: FormEvent) {
    event.preventDefault(); if (!user) return;
    setBusy(true); setMessage(""); setError("");
    const { error } = await supabase.from("profiles").upsert({ id: user.id, display_name: name.trim() });
    if (error) setError("Não foi possível salvar. Tente novamente.");
    else setMessage("Perfil atualizado.");
    setBusy(false);
  }
  return <main className="min-h-screen bg-background px-5 py-10 font-body"><div className="max-w-md mx-auto">
    <Button asChild variant="ghost" className="mb-8"><Link to="/">Voltar</Link></Button>
    <h1 className="text-3xl font-display mb-6">Meu perfil</h1>
    {loading ? <p>Carregando…</p> : !user ? <Button asChild><Link to="/entrar">Entrar para ver meu perfil</Link></Button> : <>
      <p className="text-muted-foreground mb-6 break-all">{user.email}</p>
      {error && <p role="alert" className="text-destructive mb-4">{error}</p>}
      {message && <p role="status" className="text-primary mb-4">{message}</p>}
      <form className="space-y-4" onSubmit={save}><Label htmlFor="display-name">Nome</Label><Input id="display-name" autoComplete="name" maxLength={120} value={name} onChange={e => setName(e.target.value)} disabled={busy} /><Button className="w-full" disabled={busy}>Salvar perfil</Button></form>
    </>}
  </div></main>;
}