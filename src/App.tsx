import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import { HelmetProvider } from "react-helmet-async";
import { Suspense } from "react";
import { AuthProvider, useAuth } from "@/hooks/useAuth";
import { useAutoLogout } from "@/hooks/useAutoLogout";
import { AppStateProvider, useAppState } from "@/hooks/useAppState";
import { CartProvider } from "@/hooks/useCart";
import { RouteChangeTracker } from "@/components/RouteChangeTracker";
import { AttributionTracker } from "@/components/AttributionTracker";
import { LANDING_PRODUCT_SLUGS } from "@/lib/productRouteSlugs";
import { SERVICE_PAGE_SLUGS } from "@/lib/serviceRouteSlugs";
import { EN_ROUTE_PATHS } from "@/lib/enRoutePaths";
import { ChunkErrorBoundary, lazyWithRetry } from "@/lib/lazyWithRetry";
import ReviewRedirectPage from "./pages/ReviewRedirectPage";
import UnsubscribePage from "./pages/UnsubscribePage";

// Each route component is a separate JS chunk after Vite build. Customers
// visiting the landing page no longer download the admin / catalog /
// simple-mode code unless they navigate there. Suspense renders a small
// spinner while the next chunk loads (typically < 200 ms on a warm
// cache, ~1 s cold over 4G).
const CartPage = lazyWithRetry(() => import("./pages/CartPage"));
const LoginPage = lazyWithRetry(() => import("./pages/LoginPage"));
const MyDesignsPage = lazyWithRetry(() => import("./pages/MyDesignsPage"));
const CatalogPage = lazyWithRetry(() => import("./pages/CatalogPage"));
const DesignDetailPage = lazyWithRetry(() => import("./pages/DesignDetailPage"));
const AdminPage = lazyWithRetry(() => import("./pages/AdminPage"));
const LandingPage = lazyWithRetry(() => import("./pages/LandingPage"));
const SimplePage = lazyWithRetry(() => import("./pages/SimplePage"));
const OrderConfirmationPage = lazyWithRetry(() => import("./pages/OrderConfirmationPage"));
const TermsPage = lazyWithRetry(() => import("./pages/TermsPage"));
const PrivacyPage = lazyWithRetry(() => import("./pages/PrivacyPage"));
const CorporatePage = lazyWithRetry(() => import("./pages/CorporatePage"));
const SportPage = lazyWithRetry(() => import("./pages/SportPage"));
const AboutPage = lazyWithRetry(() => import("./pages/AboutPage"));
const FaqPage = lazyWithRetry(() => import("./pages/FaqPage"));
const ContactPage = lazyWithRetry(() => import("./pages/ContactPage"));
const PortfolioPage = lazyWithRetry(() => import("./pages/PortfolioPage"));
const BlogPage = lazyWithRetry(() => import("./pages/BlogPage"));
const BlogPostPage = lazyWithRetry(() => import("./pages/BlogPostPage"));
const ChatPage = lazyWithRetry(() => import("./pages/ChatPage"));
const ProductLandingPage = lazyWithRetry(() => import("./pages/ProductLandingPage"));
const ShowroomLabPage = lazyWithRetry(() => import("./pages/ShowroomLabPage"));
const ShowroomPage = lazyWithRetry(() => import("./pages/ShowroomPage"));
const ServicePage = lazyWithRetry(() => import("./pages/ServicePage"));
const EnPage = lazyWithRetry(() => import("./pages/EnPage"));
const NotFound = lazyWithRetry(() => import("./pages/NotFound"));
// Sitewide FAQ chat bubble — lazy so it never lands in the initial bundle.
// Mounted once below (inside BrowserRouter) so it shows on every route; the
// component itself hides on /admin.
const ChatWidget = lazyWithRetry(() => import("./components/ChatWidget"));

// LoginPage is currently unused at the routing layer (no <LoginPage />
// renders in this file) but kept as a lazy import so its bundle stays
// separate if a future route references it.
void LoginPage;

const queryClient = new QueryClient();

// Shared fallback for chunk-load suspensions. Mirrors the spinner used by
// AppRoutes' auth-loading state so the visual is consistent.
function RouteLoadingFallback() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
    </div>
  );
}

function AppRoutes() {
  const { user, loading } = useAuth();
  const { mode } = useAppState();
  useAutoLogout();
  const { pathname, search } = useLocation();

  // Post-payment redirect: the bank returns the user to /?payment=success&orderId=…
  // (or payment=fail). Mode is persisted in sessionStorage, so after a Simple/
  // Cart checkout the root would otherwise render that mode's page and miss the
  // result. Catch it here — independent of mode — and route to the persistent
  // confirmation view, preserving the query string.
  if (pathname === "/" && new URLSearchParams(search).has("payment")) {
    return <Navigate to={`/order-confirmation${search}`} replace />;
  }

  // Admin route is standalone — bypass mode checks
  if (pathname === "/admin") return <Routes><Route path="/admin" element={<AdminPage />} /></Routes>;

  // Mode views (landing, simple, cart, terms, …) are URL-less surfaces that
  // only ever live at the root — setMode never changes the URL, and every
  // entry point into them happens at "/". Gating them on the root path means
  // every non-root URL goes through <Routes>: known paths match their
  // <Route>, unknown paths fall through to "*" → NotFound (previously an
  // unknown path in landing mode soft-404'd to the landing page).
  if (pathname === "/") {
    if (mode === "landing") return <LandingPage />;
    if (mode === "simple") return <SimplePage />;
    if (mode === "terms") return <TermsPage />;
    // /privacy is a real route now (Meta needs a direct URL) and nothing sets
    // this mode any more; the guard only keeps a stray setMode("privacy") from
    // rendering the policy at "/" without its URL.
    if (mode === "privacy") return <Navigate to="/privacy" replace />;
    if (mode === "corporate") return <CorporatePage />;
    if (mode === "sport") return <SportPage />;
    if (mode === "about") return <AboutPage />;
    if (mode === "cart") return <CartPage />;
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  return (
    <Routes>
      <Route path="/" element={<SimplePage />} />
      <Route path="/designs" element={<CatalogPage />} />
      <Route path="/design/:slug" element={<DesignDetailPage />} />
      <Route path="/my-designs" element={<MyDesignsPage />} />
      <Route path="/order-confirmation" element={<OrderConfirmationPage />} />
      {/* Direct URL for the Meta App dashboard (Privacy Policy URL and Data
          deletion instructions URL → /privacy#data-deletion). Indexable. */}
      <Route path="/privacy" element={<PrivacyPage />} />
      {/* /community gallery retired — redirect old URL to the catalog so it
          doesn't dead-end (client-side; Lovable has no server redirects). */}
      <Route path="/community" element={<Navigate to="/designs" replace />} />
      <Route path="/corporate" element={<CorporatePage />} />
      <Route path="/faq" element={<FaqPage />} />
      <Route path="/contact" element={<ContactPage />} />
      <Route path="/portfolio" element={<PortfolioPage />} />
      <Route path="/blog" element={<BlogPage />} />
      <Route path="/blog/:slug" element={<BlogPostPage />} />
      {/* Standalone full-page FAQ chat, linked from the social auto-responders
          after hours. noindex + deliberately absent from the sitemap. */}
      <Route path="/chat" element={<ChatPage />} />
      {/* Product landing routes for ad clicks (/hoodie, /hoodie/premium-washed):
          the constructor with that product/brand preselected. Only known,
          visible product slugs are registered, so any other path still
          reaches NotFound below. Entry points only — nothing links here
          from inside the constructor. */}
      {LANDING_PRODUCT_SLUGS.map((slug) => (
        <Route key={slug} path={`/${slug}`} element={<ProductLandingPage productSlug={slug} />} />
      ))}
      {LANDING_PRODUCT_SLUGS.map((slug) => (
        <Route key={`${slug}/:brandSlug`} path={`/${slug}/:brandSlug`} element={<ProductLandingPage productSlug={slug} />} />
      ))}
      <Route path="/showroom" element={<ShowroomPage />} />
      {/* look prototype of designing on a rack photo — noindex, linked from nowhere */}
      <Route path="/showroom/lab" element={<ShowroomLabPage />} />
      <Route path="/review" element={<ReviewRedirectPage />} />
      <Route path="/unsubscribe" element={<UnsubscribePage />} />
      {/* Service landing pages (/maisurebze-bechdva, /sportuli-formebi) —
          text pages for search; copy in lib/serviceCopy.ts, prerendered. */}
      {SERVICE_PAGE_SLUGS.map((slug) => (
        <Route key={slug} path={`/${slug}`} element={<ServicePage slug={slug} />} />
      ))}
      {/* English pages (/en, /en/dtf-printing, …) — copy in lib/enPages.ts, prerendered. */}
      {EN_ROUTE_PATHS.map((path) => (
        <Route key={path} path={path} element={<EnPage path={path} />} />
      ))}
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}

// Mount gate for the sitewide chat bubble. /chat IS a full-page chat, so the
// floating launcher there is redundant and overlaps the page's send button on
// mobile. Gating the MOUNT keeps ChatWidget itself untouched — it still owns
// its own /admin self-hide. Needs to be a component so useLocation() runs
// inside BrowserRouter.
function ChatWidgetMount() {
  const { pathname } = useLocation();
  if (pathname === "/chat" || pathname.startsWith("/chat/")) return null;
  return (
    <Suspense fallback={null}>
      <ChatWidget />
    </Suspense>
  );
}

const App = () => (
  <HelmetProvider>
    <QueryClientProvider client={queryClient}>
      <AppStateProvider>
        <AuthProvider>
          <CartProvider>
            <TooltipProvider>
              <Toaster />
              <Sonner />
              <ChunkErrorBoundary>
                <BrowserRouter>
                  <RouteChangeTracker />
                  <AttributionTracker />
                  <Suspense fallback={<RouteLoadingFallback />}>
                    <AppRoutes />
                  </Suspense>
                  <ChatWidgetMount />
                </BrowserRouter>
              </ChunkErrorBoundary>
            </TooltipProvider>
          </CartProvider>
        </AuthProvider>
      </AppStateProvider>
    </QueryClientProvider>
  </HelmetProvider>
);

export default App;
