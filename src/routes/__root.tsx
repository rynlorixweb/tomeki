import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { LibraryProvider } from '@/components/library-provider';
import { AppShell } from '@/components/app-shell';
import { Toaster } from '@/components/ui/sonner';
import { themeScript } from '@/lib/theme';
import { registerServiceWorker } from '@/lib/pwa';
import { installAndroidNavigation, isAndroidApp, minimizeAndroidApp } from '@/lib/android';

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  useEffect(()=>{
    const check=()=>{if(document.visibilityState==="visible")void import("@/lib/releases/client").then(m=>m.refreshReleases()).catch(()=>{});};
    check();const interval=setInterval(check,30*60_000);
    window.addEventListener("online",check);document.addEventListener("visibilitychange",check);
    return ()=>{clearInterval(interval);window.removeEventListener("online",check);document.removeEventListener("visibilitychange",check);};
  },[]);
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    // Each content route, / included, must still set its own head(). Never add og:image or
    // twitter:image here: every page without its own would inherit the root's preview image.
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content" },
      { name: "theme-color", content: "#080e18" },
      { name: "mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-title", content: "Tomeki" },
      { name: "apple-mobile-web-app-status-bar-style", content: "black-translucent" },
      { title: "Tomeki" },
      { name: "description", content: "Your private, local-first manga library." },
      { property: "og:title", content: "Tomeki" },
      { property: "og:description", content: "Your private, local-first manga library." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    scripts: [{ children: themeScript }],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "icon", type: "image/png", href: "/favicon.png" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
      { rel: "manifest", href: "/manifest.webmanifest" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const router = useRouter();
  useEffect(()=>{
    const check=()=>{if(document.visibilityState==="visible")void import("@/lib/releases/client").then(m=>m.refreshReleases()).catch(()=>{});};
    check();const interval=setInterval(check,30*60_000);
    window.addEventListener("online",check);document.addEventListener("visibilitychange",check);
    return ()=>{clearInterval(interval);window.removeEventListener("online",check);document.removeEventListener("visibilitychange",check);};
  },[]);
  useEffect(() => {
    if (!isAndroidApp()) {
      registerServiceWorker();
      return;
    }
    return installAndroidNavigation(() => {
      if (router.history.canGoBack()) router.history.back();
      else if (router.state.location.pathname !== "/") void router.navigate({ to: "/", replace: true });
      else minimizeAndroidApp();
    }, id=>void router.navigate({to:"/title/$id",params:{id}}));
  }, [router]);
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const root = document.documentElement;
    function update() {
      if (!viewport || viewport.scale > 1.05) return;
      root.style.setProperty("--visible-height", `${viewport.height}px`);
      root.style.setProperty("--visible-top", `${viewport.offsetTop}px`);
      root.toggleAttribute("data-keyboard-overlay", root.clientHeight - viewport.height > 120);
    }
    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);
    update();
    return () => {
      viewport.removeEventListener("resize", update);
      viewport.removeEventListener("scroll", update);
    };
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
      <LibraryProvider><AppShell><Outlet /></AppShell><Toaster /></LibraryProvider>
    </QueryClientProvider>
  );
}
