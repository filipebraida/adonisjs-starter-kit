import type { Preview } from "@storybook/react-vite";
import { http, HttpResponse } from "msw";
import { mswLoader } from "msw-storybook-addon/csf3";
import { TuyauProvider } from "@adonisjs/inertia/react";
import { router } from "@inertiajs/react";
import { ModalStackProvider } from "adonis-inertia-modal/react";
import { toast } from "adonis-inertia-notifications/react";
import i18next from "i18next";
import ICU from "i18next-icu";
import { I18nextProvider, initReactI18next } from "react-i18next";

import { TooltipProvider } from "@workspace/ui/components/tooltip";

import "adonis-inertia-modal/styles.css";
import "./preview.css";

import { client } from "@web/app/core/ui/app/client";
import { buildResources } from "@web/app/core/ui/app/i18n";
import {
  NotificationsRoot,
  drawLucideIcons,
  startNotifications,
  translateNotifications,
} from "@web/app/core/ui/app/notifications";
import { Toaster } from "@web/app/core/ui/components/toaster";

// Every locale up front: a story switches language from the toolbar without a fetch.
const resources = buildResources(
  import.meta.glob<Record<string, unknown>>(
    "../../web/app/*/resources/lang/*/*.json",
    {
      import: "default",
      eager: true,
    },
  ),
);
// The app's createI18n finds its locales with a glob rooted at the web's Vite
// root, which is empty from here: the instance is built with the same options.
const i18n = i18next.createInstance().use(ICU).use(initReactI18next);
void i18n.init({
  resources,
  lng: "en",
  fallbackLng: "en",
  supportedLngs: Object.keys(resources),
  interpolation: { escapeValue: false },
  load: "currentOnly",
  returnNull: false,
  returnEmptyString: false,
  react: { useSuspense: false },
});

// A link to a screen no story answers (Roles from the Users story) gets the
// Storybook server's 404, which Inertia would show in an error modal: the
// board says the screen is not on it instead.
// Inertia writes each page's URL (/help/account/profile) into the address
// bar, here the story's iframe: any reload of the iframe (a refresh, a hot
// update) would then ask the Storybook server for a page it does not have.
// The iframe keeps the story's address; Inertia keeps its page in the state.
let storyHref = window.location.href;
const keepStoryHref = () => {
  const story = new URL(storyHref);
  // The notifications list writes its tab into the query of the address it
  // is on, here the story's own: that address reloads fine, so it stays.
  if (window.location.pathname === story.pathname) return;
  // A page's tab (`?filter=unread`) is read from the address: it is carried over.
  const here = new URL(window.location.href);
  for (const key of ["filter", "tab", "category"]) {
    const value = here.searchParams.get(key);
    if (value === null) story.searchParams.delete(key);
    else story.searchParams.set(key, value);
  }
  if (window.location.href !== story.href) {
    window.history.replaceState(window.history.state, "", story);
  }
};
router.on("navigate", keepStoryHref);
// A story hands the router its page with a client visit (src/inertia_page.tsx).
router.on("clientVisit", keepStoryHref);

// The iframe's <base target="_parent"> sends any link click Inertia does not
// take over to the Storybook window itself, which has no such page: a link
// to the app that is still unhandled once the click has bubbled is visited
// through Inertia, so it ends in the notice below.
window.addEventListener("click", (event) => {
  if (event.defaultPrevented || event.button !== 0) return;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const link = (event.target as Element | null)?.closest?.("a[href]");
  if (!(link instanceof HTMLAnchorElement)) return;
  if (link.origin !== window.location.origin || link.target === "_blank")
    return;
  // An anchor on the page itself (#section): that target would leave the story too.
  // This stands in for the browser, which scrolls to the section and focuses it when
  // it can take the focus, once the page has answered the click.
  if (link.getAttribute("href")!.startsWith("#")) {
    event.preventDefault();
    const section = document.getElementById(link.hash.slice(1));
    queueMicrotask(() => {
      section?.scrollIntoView();
      section?.focus({ preventScroll: true });
    });
    return;
  }
  event.preventDefault();
  router.visit(link.pathname + link.search + link.hash);
});

// The bell and the toasts read the app's notifications client, started as
// the app starts it. Each story gets a fresh one (see beforeEach), the way a
// page load does: no list or toast carries over from the previous story.
let notifications = startNotifications();
// The app's texts and icons, as app.tsx sets them.
translateNotifications(i18n);
drawLucideIcons();

router.on("httpException", (event) => {
  if (event.detail.response.status !== 404) return;
  event.preventDefault();
  toast.default("Not on the board", {
    description: "No story answers this screen yet.",
  });
});

const preview: Preview = {
  globalTypes: {
    theme: {
      description: "Theme",
      toolbar: {
        title: "Theme",
        icon: "mirror",
        items: ["light", "dark"],
        dynamicTitle: true,
      },
    },
    locale: {
      description: "Language",
      toolbar: {
        title: "Language",
        icon: "globe",
        items: ["en", "pt"],
        dynamicTitle: true,
      },
    },
  },
  initialGlobals: { theme: "light", locale: "en" },
  loaders: [mswLoader()],
  // The bell listens for new notifications over SSE: the board has no server
  // to push them, so the stream ends at once instead of retrying.
  beforeEach({ msw }) {
    msw.use(
      http.get("/__transmit/*", () => new HttpResponse(null, { status: 204 })),
    );
    notifications.destroy();
    notifications = startNotifications();
    // A tab the previous story's list wrote into the address is not this story's.
    const address = new URL(window.location.href);
    for (const key of ["filter", "tab", "category"]) {
      address.searchParams.delete(key);
    }
    window.history.replaceState(window.history.state, "", address);
  },
  decorators: [
    (Story, context) => {
      document.documentElement.classList.toggle(
        "dark",
        context.globals.theme === "dark",
      );
      // The story's own address, before its page mounts (see the navigate listener).
      if (window.location.pathname.endsWith("iframe.html"))
        storyHref = window.location.href;
      // The fake help server answers in this language (src/help_server.ts).
      document.documentElement.lang = context.globals.locale;
      if (i18n.language !== context.globals.locale)
        void i18n.changeLanguage(context.globals.locale);
      return (
        <I18nextProvider i18n={i18n}>
          <TooltipProvider>
            <TuyauProvider client={client}>
              <ModalStackProvider>
                {/* The app's texts for the bell, the list and the toasts, as
                    app.tsx gives them; a story has no first page to render from. */}
                <NotificationsRoot page={null}>
                  <div className="min-h-svh bg-background text-foreground">
                    <Story />
                  </div>
                  <Toaster />
                </NotificationsRoot>
              </ModalStackProvider>
            </TuyauProvider>
          </TooltipProvider>
        </I18nextProvider>
      );
    },
  ],
  parameters: {
    // The board reads top-down: the rules, the pieces, then the screens.
    options: {
      storySort: {
        order: [
          "Foundations",
          "Forms",
          ["Rules"],
          "Content",
          "Screens",
          "Journeys",
        ],
      },
    },
    layout: "fullscreen",
    // The tests fail on what WCAG 2.2 A and AA ask for; the board's panel also
    // shows axe's best practices, which fail nothing.
    a11y:
      import.meta.env.MODE === "test"
        ? {
            test: "error",
            options: {
              runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"],
            },
          }
        : { test: "todo" },
    controls: { expanded: true },
  },
};

export default preview;
