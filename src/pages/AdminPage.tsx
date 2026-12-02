import { useState, useEffect, useRef, Suspense } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ArrowLeft, LayoutDashboard, ShoppingCart, Image, Users, BarChart3, Lock, Building2, Package, LogOut, Search, Sparkles, Handshake, Wand2, Store, Images, MessageSquare, MessageCircle, Newspaper, Inbox, PhoneCall, FlaskConical, Wallet, Bot, Printer } from "lucide-react";
import { lazyWithRetry } from "@/lib/lazyWithRetry";
// Each admin tab is large (full-page CRUD UIs with their own forms,
// tables, and supabase fetchers). Lazy-load them so visiting /admin
// only ships the active tab's bundle — switching tabs fetches the
// rest on demand. The Dashboard is also lazy: even though it's the
// default tab, the chunking lets later tabs avoid landing in the
// same bundle.
const AdminDashboard = lazyWithRetry(() => import("@/components/admin/AdminDashboard"));
const AdminOrders = lazyWithRetry(() => import("@/components/admin/AdminOrders"));
const AdminDesigns = lazyWithRetry(() => import("@/components/admin/AdminDesigns"));
const AdminGenerations = lazyWithRetry(() => import("@/components/admin/AdminGenerations"));
const AdminUsers = lazyWithRetry(() => import("@/components/admin/AdminUsers"));
const AdminAnalytics = lazyWithRetry(() => import("@/components/admin/AdminAnalytics"));
const AdminCorporate = lazyWithRetry(() => import("@/components/admin/AdminCorporate"));
const AdminCatalog = lazyWithRetry(() => import("@/components/admin/AdminCatalog"));
const AdminSEO = lazyWithRetry(() => import("@/components/admin/AdminSEO"));
const AdminPartners = lazyWithRetry(() => import("@/components/admin/AdminPartners"));
const AdminShowroom = lazyWithRetry(() => import("@/components/admin/AdminShowroom"));
const AdminPortfolio = lazyWithRetry(() => import("@/components/admin/AdminPortfolio"));
const AdminBlog = lazyWithRetry(() => import("@/components/admin/AdminBlog"));
const AdminFeedback = lazyWithRetry(() => import("@/components/admin/AdminFeedback"));
const AdminChatHistory = lazyWithRetry(() => import("@/components/admin/AdminChatHistory"));
const AdminSocialInbox = lazyWithRetry(() => import("@/components/admin/AdminSocialInbox"));
const AdminBotSketches = lazyWithRetry(() => import("@/components/admin/AdminBotSketches"));
const AdminCallbacks = lazyWithRetry(() => import("@/components/admin/AdminCallbacks"));
const AiAgent = lazyWithRetry(() => import("@/components/admin/AiAgent"));
const AdminModelLab = lazyWithRetry(() => import("@/components/admin/AdminModelLab"));
const AdminSpend = lazyWithRetry(() => import("@/components/admin/AdminSpend"));
const AdminDtf = lazyWithRetry(() => import("@/components/admin/AdminDtf"));
import { useAuth } from "@/hooks/useAuth";
import { useAdminCheck } from "@/hooks/useAdminCheck";
import { useAdminTabBadges, type BadgeTabId } from "@/hooks/useAdminTabBadges";
import { supabase } from "@/integrations/supabase/client";
import SeoHead from "@/components/SeoHead";

type Tab = "dashboard" | "orders" | "designs" | "generations" | "users" | "analytics" | "corporate" | "catalog" | "seo" | "ai-agent" | "partners" | "showroom" | "portfolio" | "blog" | "feedback" | "chat-history" | "social-inbox" | "callbacks" | "model-lab" | "spend" | "bot-sketches" | "dtf";
type Mode = "login" | "signup" | "forgot";

// Cost control — flip to true to re-enable the AI Trend Agent tab. The tab
// button is filtered out of TABS while false, but the lazy import, the Tab
// union member, the readTabFromUrl entry and the render line all stay live,
// so ?tab=ai-agent still opens it (deliberate escape hatch) and the component
// keeps compiling.
const AI_AGENT_ENABLED = false;

// In TAB_ROWS order: row 1, then row 2.
const ALL_TABS: { id: Tab; label: string; icon: typeof LayoutDashboard }[] = [
  { id: "dashboard", label: "დეშბორდი", icon: LayoutDashboard },
  { id: "orders", label: "შეკვეთები", icon: ShoppingCart },
  { id: "dtf", label: "DTF ბეჭდვა", icon: Printer },
  { id: "callbacks", label: "დარეკვის მოთხოვნები", icon: PhoneCall },
  { id: "social-inbox", label: "შეტყობინებები", icon: Inbox },
  { id: "bot-sketches", label: "ბოტის ესკიზები", icon: Bot },
  { id: "corporate", label: "კორპორატიული", icon: Building2 },
  { id: "users", label: "მომხმარებლები", icon: Users },
  { id: "designs", label: "დიზაინები", icon: Image },
  { id: "catalog", label: "📦 კატალოგი", icon: Package },
  { id: "chat-history", label: "ჩატის ისტორია", icon: MessageCircle },
  { id: "feedback", label: "შენიშვნები", icon: MessageSquare },
  { id: "generations", label: "გენერაციები", icon: Wand2 },
  { id: "model-lab", label: "AI მოდელების ტესტი", icon: FlaskConical },
  { id: "portfolio", label: "პორტფოლიო", icon: Images },
  { id: "showroom", label: "შოურუმი", icon: Store },
  { id: "blog", label: "ბლოგი", icon: Newspaper },
  { id: "partners", label: "პარტნიორები", icon: Handshake },
  { id: "seo", label: "SEO", icon: Search },
  { id: "ai-agent", label: "AI აგენტი", icon: Sparkles },
  { id: "analytics", label: "ანალიტიკა", icon: BarChart3 },
  { id: "spend", label: "ხარჯები", icon: Wallet },
];

const TABS = ALL_TABS.filter((t) => t.id !== "ai-agent" || AI_AGENT_ENABLED);

// The tab bar: two rows that wrap on narrow screens (no horizontal scroll).
// Row 1 is daily work and holds every badge tab (BADGE_TABS below); row 2 is
// content / other. Every ALL_TABS id appears in exactly one row —
// src/test/adminTabRows.test.ts checks both rules. A row entry missing from
// TABS (ai-agent while disabled) is simply not rendered.
const TAB_ROWS: Tab[][] = [
  ["dashboard", "orders", "dtf", "callbacks", "social-inbox", "bot-sketches", "corporate", "users", "designs", "catalog"],
  ["chat-history", "feedback", "generations", "model-lab", "portfolio", "showroom", "blog", "partners", "seo", "ai-agent", "analytics", "spend"],
];

function readTabFromUrl(): Tab {
  const params = new URLSearchParams(window.location.search);
  const v = params.get("tab");
  if (v === "orders" || v === "designs" || v === "generations" || v === "users" || v === "analytics" || v === "corporate" || v === "catalog" || v === "seo" || v === "ai-agent" || v === "partners" || v === "showroom" || v === "portfolio" || v === "blog" || v === "feedback" || v === "chat-history" || v === "social-inbox" || v === "callbacks" || v === "model-lab" || v === "spend" || v === "bot-sketches" || v === "dtf") return v;
  return "dashboard";
}

function writeTabToUrl(tab: Tab) {
  const params = new URLSearchParams(window.location.search);
  if (tab === "dashboard") {
    params.delete("tab");
    params.delete("subtab");
  } else {
    params.set("tab", tab);
    if (tab !== "catalog") params.delete("subtab");
  }
  const qs = params.toString();
  const next = `${window.location.pathname}${qs ? "?" + qs : ""}`;
  window.history.replaceState(null, "", next);
}

export default function AdminPage() {
  const navigate = useNavigate();
  const { user, loading: authLoading, signInWithEmail, signUpWithEmail, signOut, error: authError } = useAuth();
  const { isAdmin, loading: adminLoading } = useAdminCheck();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [mode, setMode] = useState<Mode>("login");
  const [resetSent, setResetSent] = useState(false);
  const [recoveryMode, setRecoveryMode] = useState(false);
  const [recoveryError, setRecoveryError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<Tab>(() => readTabFromUrl());
  const { counts: badgeCounts, markSeen: markTabSeen } = useAdminTabBadges();

  // The tabs with badges. Other tabs (dashboard, analytics) are
  // aggregate views with no "new items" semantic and stay unchanged.
  const BADGE_TABS = new Set<Tab>(["orders", "users", "designs", "catalog", "corporate", "callbacks", "bot-sketches"]);
  const isBadgeTab = (t: Tab): t is BadgeTabId => BADGE_TABS.has(t);

  const handleTabClick = (tab: Tab) => {
    setActiveTab(tab);
    if (isBadgeTab(tab)) markTabSeen(tab);
  };

  // Detect Supabase password recovery flow: when the admin clicks the reset
  // link in their email, Supabase fires PASSWORD_RECOVERY and sets a session.
  // We override the normal "logged-in → dashboard" flow to force a new
  // password before letting them in.
  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") setRecoveryMode(true);
    });
    return () => subscription.unsubscribe();
  }, []);

  const tabRef = useRef(activeTab);
  tabRef.current = activeTab;

  const authenticated = !!user && isAdmin;
  const checking = authLoading || (!!user && adminLoading);

  // Keep ?tab=... in sync with state so admins can deep-link / share URLs.
  useEffect(() => {
    if (authenticated) writeTabToUrl(activeTab);
  }, [authenticated, activeTab]);

  useEffect(() => {
    if (!authenticated) return;
    window.history.pushState(null, "", window.location.href);
    const onPop = () => {
      window.history.pushState(null, "", window.location.href);
      if (tabRef.current !== "dashboard") {
        setActiveTab("dashboard");
      }
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [authenticated]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (mode === "signup") await signUpWithEmail(email, password);
      else if (mode === "login") await signInWithEmail(email, password);
      else if (mode === "forgot") {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/admin`,
        });
        if (!error) setResetSent(true);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSetNewPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setRecoveryError(null);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) {
        setRecoveryError(error.message);
      } else {
        setRecoveryMode(false);
        setPassword("");
        // Clean the recovery hash from URL so a refresh doesn't re-enter recovery.
        window.history.replaceState(null, "", window.location.pathname);
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (checking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <SeoHead title="Admin | Maika.ge" noindex />
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  // Recovery mode supersedes everything: even if Supabase already established a
  // session via the reset link, we require the admin to set a new password
  // before reaching the dashboard.
  if (recoveryMode) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-4">
        <SeoHead title="Admin | Maika.ge" noindex />
        <form onSubmit={handleSetNewPassword} className="w-full max-w-sm space-y-4">
          <div className="text-center space-y-2">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-amber-500 text-black text-xl font-black">
              M
            </div>
            <h1 className="text-xl font-bold text-foreground">ახალი password</h1>
            <p className="text-sm text-muted-foreground">შეიყვანეთ ახალი password ადმინ ანგარიშისთვის</p>
          </div>
          <div className="relative">
            <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              type="password"
              placeholder="ახალი password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={6}
              autoFocus
              className="pl-10"
            />
          </div>
          {recoveryError && <p className="text-xs text-destructive">{recoveryError}</p>}
          <Button type="submit" className="w-full" disabled={submitting}>
            {submitting ? "..." : "შეცვლა"}
          </Button>
        </form>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-4">
        <SeoHead title="Admin | Maika.ge" noindex />
        <form onSubmit={handleSubmit} className="w-full max-w-sm space-y-4">
          <div className="text-center space-y-2">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-amber-500 text-black text-xl font-black">
              M
            </div>
            <h1 className="text-xl font-bold text-foreground">ადმინ პანელი</h1>
            <p className="text-sm text-muted-foreground">
              {mode === "signup" && "ადმინის რეგისტრაცია"}
              {mode === "login" && "გაიარეთ ავტორიზაცია"}
              {mode === "forgot" && "Password-ის აღდგენა"}
            </p>
          </div>

          {mode === "forgot" && resetSent ? (
            <div className="rounded-lg border border-green-500/30 bg-green-500/10 p-4 text-sm text-foreground space-y-2">
              <p>📧 Reset link გავიგზავნე <strong>{email}</strong>-ზე.</p>
              <p className="text-muted-foreground text-xs">შეამოწმე inbox (და spam folder). ბმულზე დაჭერით დაუბრუნდები აქ ახალი password-ის დასაყენებლად.</p>
            </div>
          ) : (
            <>
              <div className="space-y-2">
                <Input
                  type="email"
                  placeholder="ელფოსტა"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  autoFocus
                />
                {mode !== "forgot" && (
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      type="password"
                      placeholder="პაროლი"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                      minLength={6}
                      className="pl-10"
                    />
                  </div>
                )}
                {authError && <p className="text-xs text-destructive">{authError}</p>}
              </div>
              <Button type="submit" className="w-full" disabled={submitting}>
                {submitting ? "..." : mode === "signup" ? "რეგისტრაცია" : mode === "forgot" ? "Reset link გაგზავნა" : "შესვლა"}
              </Button>
            </>
          )}

          <div className="flex flex-col gap-1.5 text-center text-sm">
            {mode === "login" && (
              <>
                <button
                  type="button"
                  onClick={() => { setMode("forgot"); setResetSent(false); }}
                  className="text-muted-foreground hover:text-foreground transition-colors"
                >
                  ვერ გახსოვს password?
                </button>
                <button
                  type="button"
                  onClick={() => setMode("signup")}
                  className="text-muted-foreground hover:text-foreground transition-colors"
                >
                  არ გაქვთ ანგარიში? რეგისტრაცია
                </button>
              </>
            )}
            {mode === "signup" && (
              <button
                type="button"
                onClick={() => setMode("login")}
                className="text-muted-foreground hover:text-foreground transition-colors"
              >
                უკვე გაქვთ ანგარიში? შესვლა
              </button>
            )}
            {mode === "forgot" && (
              <button
                type="button"
                onClick={() => { setMode("login"); setResetSent(false); }}
                className="text-muted-foreground hover:text-foreground transition-colors"
              >
                ← უკან, შესვლაზე
              </button>
            )}
          </div>

          <Button variant="ghost" type="button" className="w-full text-muted-foreground" onClick={() => navigate("/")}>
            <ArrowLeft className="mr-2 h-4 w-4" /> მთავარ გვერდზე
          </Button>
        </form>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-4">
        <SeoHead title="Admin | Maika.ge" noindex />
        <div className="w-full max-w-sm space-y-4 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-destructive/20 text-destructive">
            <Lock className="h-5 w-5" />
          </div>
          <h1 className="text-xl font-bold text-foreground">წვდომა აკრძალულია</h1>
          <p className="text-sm text-muted-foreground">
            ეს ანგარიში ({user.email}) არ არის ადმინი.
          </p>
          <div className="flex flex-col gap-2">
            <Button variant="outline" onClick={() => signOut()}>
              <LogOut className="mr-2 h-4 w-4" /> გასვლა
            </Button>
            <Button variant="ghost" onClick={() => navigate("/")}>
              <ArrowLeft className="mr-2 h-4 w-4" /> მთავარ გვერდზე
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SeoHead title="Admin | Maika.ge" noindex />
      {/* Sticky from sm up only: on a phone the two wrapped tab rows are tall
          enough that a pinned header would cover much of the screen. */}
      <header className="border-b border-border sm:sticky sm:top-0 bg-background/95 backdrop-blur z-10">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="flex items-center gap-4 h-14">
            {activeTab !== "dashboard" && (
              <Button variant="ghost" size="icon" onClick={() => setActiveTab("dashboard")}>
                <ArrowLeft className="h-5 w-5" />
              </Button>
            )}
            <div className="flex items-center gap-2">
              <div className="h-8 w-8 rounded-lg bg-amber-500 flex items-center justify-center text-black text-sm font-black">
                M
              </div>
              <div>
                <h1 className="text-sm font-bold leading-tight">ადმინ პანელი</h1>
                <p className="text-xs text-muted-foreground">{user.email}</p>
              </div>
            </div>
            <Button variant="ghost" size="sm" className="ml-auto gap-1" onClick={() => signOut()}>
              <LogOut className="h-4 w-4" /> გასვლა
            </Button>
          </div>

          <nav className="-mb-px">
            {TAB_ROWS.map((row, rowIndex) => {
              const secondary = rowIndex > 0;
              return (
                <div
                  key={rowIndex}
                  className={`flex flex-wrap gap-x-1 ${secondary ? "border-t border-border" : "pt-1"}`}
                >
                  {row.flatMap((id) => TABS.filter((t) => t.id === id)).map(tab => {
                    const active = activeTab === tab.id;
                    const badgeCount = isBadgeTab(tab.id) ? badgeCounts[tab.id] : 0;
                    return (
                      <button
                        key={tab.id}
                        onClick={() => handleTabClick(tab.id)}
                        className={`relative flex items-center font-medium border-b-2 transition-colors whitespace-nowrap ${
                          secondary ? "gap-1.5 px-2 py-1.5 sm:px-3 sm:py-2 text-xs" : "gap-1.5 px-2.5 py-2 sm:gap-2 sm:px-3 sm:py-2.5 text-sm"
                        } ${
                          active
                            ? "border-amber-500 text-foreground"
                            : `border-transparent hover:text-foreground hover:border-border ${secondary ? "text-muted-foreground/80" : "text-muted-foreground"}`
                        }`}
                      >
                        <tab.icon className={secondary ? "h-3.5 w-3.5" : "h-4 w-4"} />
                        {tab.label}
                        {badgeCount > 0 && (
                          <span
                            aria-label={`${badgeCount} new`}
                            className="absolute -top-1 -right-1 h-4 min-w-4 px-1 rounded-full bg-destructive text-destructive-foreground text-[9px] font-bold flex items-center justify-center"
                          >
                            {badgeCount > 99 ? "99+" : badgeCount}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </nav>
        </div>
      </header>

      <div className="mx-auto max-w-7xl p-4 sm:p-6">
        <Suspense
          fallback={
            <div className="flex justify-center py-20">
              <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
            </div>
          }
        >
          {activeTab === "dashboard" && <AdminDashboard />}
          {activeTab === "orders" && <AdminOrders />}
          {activeTab === "designs" && <AdminDesigns />}
          {activeTab === "generations" && <AdminGenerations />}
          {activeTab === "model-lab" && <AdminModelLab />}
          {activeTab === "users" && <AdminUsers />}
          {activeTab === "catalog" && <AdminCatalog />}
          {activeTab === "seo" && <AdminSEO />}
          {activeTab === "ai-agent" && <AiAgent />}
          {activeTab === "analytics" && <AdminAnalytics />}
          {activeTab === "corporate" && <AdminCorporate />}
          {activeTab === "partners" && <AdminPartners />}
          {activeTab === "showroom" && <AdminShowroom />}
          {activeTab === "portfolio" && <AdminPortfolio />}
          {activeTab === "blog" && <AdminBlog />}
          {activeTab === "feedback" && <AdminFeedback />}
          {activeTab === "chat-history" && <AdminChatHistory />}
          {activeTab === "social-inbox" && <AdminSocialInbox />}
          {activeTab === "bot-sketches" && <AdminBotSketches />}
          {activeTab === "callbacks" && <AdminCallbacks />}
          {activeTab === "spend" && <AdminSpend />}
          {activeTab === "dtf" && <AdminDtf />}
        </Suspense>
      </div>
    </div>
  );
}
