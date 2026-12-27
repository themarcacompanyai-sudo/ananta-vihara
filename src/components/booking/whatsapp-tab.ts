/**
 * Opens WhatsApp once the server has saved a request. Call it straight from the click: browsers
 * block a tab that is opened later. A computer gets a new tab; a phone switches to the app from this
 * page, so no empty tab is left behind.
 */
export function prepareWhatsApp(waiting: string): { open: (url: string, returnTo?: string) => boolean; cancel: () => void } {
  if (window.matchMedia("(pointer: coarse)").matches) {
    return {
      open: (url, returnTo) => {
        // Coming back from WhatsApp then lands on the booking, not on a page that has forgotten it.
        // The browser's own function: Next.js would start loading the booking page behind WhatsApp.
        if (returnTo) {
          History.prototype.replaceState.call(window.history, {}, "", returnTo);
          // The browser remembers this position for the way back.
          window.scrollTo({ top: 0, behavior: "instant" });
        }
        window.location.assign(url);
        return true;
      },
      cancel: () => undefined,
    };
  }
  const tab = window.open("", "_blank");
  if (tab) {
    tab.opener = null;
    tab.document.title = "WhatsApp";
    tab.document.body.textContent = waiting;
  }
  return {
    // false: the browser blocked the tab, so the page shows its own WhatsApp button.
    open: (url) => {
      if (!tab || tab.closed) return false;
      tab.location.replace(url);
      return true;
    },
    cancel: () => tab?.close(),
  };
}
