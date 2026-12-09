import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, Droplets, Loader2 } from "lucide-react";
import { LovableMark } from "@lovable.dev/cloud-auth-js/react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable";
import { useAuth } from "@/hooks/use-auth";

export default function Auth({ recovery = false }: { recovery?: boolean }) {
  const [mode, setMode] = useState<"signin" | "signup" | "forgot">("signin");
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [recoveryReady, setRecoveryReady] = useState(false);
  const { user } = useAuth();
  const navigate = useNavigate();
  useEffect(() => {
    if (!recovery) return;
    const hash = new URLSearchParams(window.location.hash.slice(1));
    if (hash.get("type") === "recovery") {
      void supabase.auth.getUser().then(({ data }) => setRecoveryReady(Boolean(data.user)));
    }
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") setRecoveryReady(true);
    });
    return () => subscription.unsubscribe();
  }, [recovery]);
  useEffect(() => { if (user && !recovery) navigate("/", { replace: true }); }, [user, recovery, navigate]);

  async function submit(event: FormEvent) {
    event.preventDefault(); setError(""); setMessage("");
    if (recovery && password !== confirm) { setError("As senhas não coincidem."); return; }
    setBusy(true);
    try {
      if (recovery) {
        if (!recoveryReady) throw new Error("Solicite um novo link para redefinir a senha.");
        const { error } = await supabase.auth.updateUser({ password });
        if (error) throw error;
        setMessage("Senha atualizada com sucesso."); setPassword(""); setConfirm("");
      } else if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({ email: email.trim(), password, options: { emailRedirectTo: window.location.origin, data: { display_name: name.trim() } } });
        if (error) throw error;
        if (data.session) navigate("/");
        else { setMessage("Confira seu e-mail para confirmar o cadastro antes de entrar."); setPassword(""); }
      } else if (mode === "forgot") {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/reset-password` });
        if (error) throw error;
        setMessage("Se houver uma conta com este e-mail, você receberá um link para redefinir a senha.");
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
        navigate("/");
      }
    } catch (err) {
      const text = err instanceof Error ? err.message : "";
      setError(text.includes("Invalid login") ? "E-mail ou senha incorretos." : text.includes("Email not confirmed") ? "Confirme seu e-mail antes de entrar." : text.includes("rate limit") ? "Muitas tentativas. Aguarde alguns minutos." : "Não foi possível concluir. Verifique os dados ou solicite um novo link e tente novamente.");
    } finally { setBusy(false); }
  }
  async function social(provider: "google" | "lovable") {
    setBusy(true); setError("");
    try {
      const result = await lovable.auth.signInWithOAuth(provider, { redirect_uri: window.location.origin });
      if (result.error) setError("Não foi possível entrar. Tente novamente.");
    } catch { setError("Não foi possível conectar. Tente novamente."); }
    finally { setBusy(false); }
  }
  const title = recovery ? "Redefinir senha" : mode === "signup" ? "Criar conta" : mode === "forgot" ? "Recuperar senha" : "Entrar";
  return <main className="min-h-screen bg-background font-body px-5 py-8">
    <div className="mx-auto max-w-md">
      <Button asChild variant="ghost" className="mb-10"><Link to="/"><ArrowLeft />Voltar</Link></Button>
      <div className="flex items-center gap-3 text-primary mb-8"><Droplets className="h-8 w-8" /><span className="font-display text-xl">Computação para Irrigação</span></div>
      <h1 className="font-display text-3xl mb-6">{title}</h1>
      {error && <p role="alert" className="mb-4 text-sm text-destructive">{error}</p>}
      {message && <p role="status" className="mb-4 text-sm text-primary">{message}</p>}
      {recovery && !recoveryReady && <p className="mb-4 text-sm text-muted-foreground">Abra o link recebido por e-mail para definir uma nova senha.</p>}
      <form onSubmit={submit} className="space-y-5">
        {!recovery && mode === "signup" && <div className="space-y-2"><Label htmlFor="name">Nome</Label><Input id="name" autoComplete="name" maxLength={120} required value={name} onChange={e => setName(e.target.value)} disabled={busy} /></div>}
        {!recovery && <div className="space-y-2"><Label htmlFor="email">E-mail</Label><Input id="email" type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} disabled={busy} /></div>}
        {(recovery || mode !== "forgot") && <div className="space-y-2"><Label htmlFor="password">{recovery ? "Nova senha" : "Senha"}</Label><Input id="password" type="password" autoComplete={mode === "signup" || recovery ? "new-password" : "current-password"} minLength={mode === "signup" || recovery ? 6 : undefined} required value={password} onChange={e => setPassword(e.target.value)} disabled={busy} /></div>}
        {recovery && <div className="space-y-2"><Label htmlFor="confirm">Confirmar nova senha</Label><Input id="confirm" type="password" autoComplete="new-password" required value={confirm} onChange={e => setConfirm(e.target.value)} disabled={busy} /></div>}
        <Button className="w-full" disabled={busy || (recovery && !recoveryReady)}>{busy && <Loader2 className="animate-spin" />}{recovery ? "Salvar senha" : mode === "forgot" ? "Enviar link" : title}</Button>
      </form>
      {!recovery && <>
        {mode === "signin" && <Button variant="link" className="px-0 mt-2" onClick={() => { setMode("forgot"); setMessage(""); setError(""); }} disabled={busy}>Esqueci minha senha</Button>}
        {mode !== "forgot" && <div className="mt-6 space-y-3">
          <Button variant="outline" className="w-full" disabled={busy} onClick={() => social("google")}>
            <svg aria-hidden="true" viewBox="0 0 24 24" className="h-[18px] w-[18px]"><path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"/><path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"/><path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"/><path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"/></svg>Continuar com Google
          </Button>
          <Button variant="outline" className="w-full" disabled={busy} onClick={() => social("lovable")}><LovableMark />Continuar com Lovable</Button>
        </div>}
        <Button variant="link" className="w-full mt-5" disabled={busy} onClick={() => { setMode(mode === "signin" ? "signup" : "signin"); setError(""); setMessage(""); setPassword(""); }}>{mode === "signin" ? "Ainda não tenho conta" : "Já tenho conta — entrar"}</Button>
      </>}
      {recovery && message && <Button asChild className="mt-5 w-full"><Link to="/">Voltar ao aplicativo</Link></Button>}
    </div>
  </main>;
}