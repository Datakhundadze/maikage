import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import SeoHead from "@/components/SeoHead";

// EMAIL UNSUBSCRIBE (owner GO 2026-11-30): linked from the footer of maika.ge
// marketing emails. ?e=<address> pre-fills the field. The address goes only to
// public.unsubscribe_email (security definer, insert-only); before every send
// batch the list is checked and these addresses are skipped.
export default function UnsubscribePage() {
  const [email, setEmail] = useState(() => new URLSearchParams(window.location.search).get("e") ?? "");
  const [state, setState] = useState<"idle" | "busy" | "done" | "bad" | "error">("idle");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setState("busy");
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data, error } = await (supabase as any).rpc("unsubscribe_email", { p_email: email });
    if (error) setState("error");
    else setState(data === true ? "done" : "bad");
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <SeoHead title="გამოწერის გაუქმება | maika.ge" noindex />
      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 text-center shadow-sm">
        <p className="text-lg font-bold">maika.ge</p>
        {state === "done" ? (
          <>
            <h1 className="mt-4 text-xl font-semibold">გამოწერა გაუქმებულია</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              {email.trim()} ჩვენგან სარეკლამო წერილებს აღარ მიიღებს.
            </p>
            <a href="/" className="mt-6 inline-block text-sm text-primary underline">maika.ge-ზე დაბრუნება</a>
          </>
        ) : (
          <form onSubmit={submit}>
            <h1 className="mt-4 text-xl font-semibold">აღარ გსურთ ჩვენი წერილები?</h1>
            <p className="mt-2 text-sm text-muted-foreground">შეიყვანეთ ელფოსტა და სარეკლამო წერილებს აღარ გამოგიგზავნით.</p>
            <input
              type="email"
              required
              value={email}
              onChange={(ev) => { setEmail(ev.target.value); if (state !== "busy") setState("idle"); }}
              placeholder="you@example.com"
              className="mt-5 w-full rounded-lg border border-input bg-background px-3 py-2.5 text-sm"
            />
            {state === "bad" && <p className="mt-2 text-sm text-destructive">ელფოსტა არასწორია.</p>}
            {state === "error" && <p className="mt-2 text-sm text-destructive">ვერ მოხერხდა, სცადეთ თავიდან.</p>}
            <button
              type="submit"
              disabled={state === "busy"}
              className="mt-4 w-full rounded-lg bg-foreground py-2.5 text-sm font-semibold text-background disabled:opacity-60"
            >
              {state === "busy" ? "…" : "გამოწერის გაუქმება"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
