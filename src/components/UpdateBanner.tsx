import { useEffect, useState } from "react";

/**
 * Registers the service worker (public/sw.js, which keeps the app working
 * offline) and shows a banner when a new version of the app is installed and
 * waiting. The new version starts only when the learner taps "Update", never by
 * itself in the middle of a session; "Later" leaves it for the next launch.
 */
const UpdateBanner = () => {
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const sw = navigator.serviceWorker;

    if (process.env.NODE_ENV !== "production") {
      // A worker left from a production build on this origin would serve its
      // cached files instead of the dev server's.
      sw.getRegistrations().then((registrations) => registrations.forEach((r) => r.unregister()));
      return;
    }

    // A new worker that has installed while an older one controls the page is an
    // update. With no controller it is the first install, which needs no banner.
    const track = (worker: ServiceWorker | null) => {
      if (!worker) return;
      const check = () => {
        if (worker.state === "installed" && sw.controller) setWaiting(worker);
      };
      check();
      worker.addEventListener("statechange", check);
    };

    let registration: ServiceWorkerRegistration | undefined;
    sw.register("/sw.js", { updateViaCache: "none" })
      .then((r) => {
        registration = r;
        track(r.waiting);
        r.addEventListener("updatefound", () => track(r.installing));
      })
      .catch((error) => console.warn("Offline mode is off: service worker not registered", error));

    // An installed app can stay open for days: look for a new version each time
    // it comes back to the screen.
    const onVisible = () => {
      if (document.visibilityState === "visible") registration?.update().catch(() => {});
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, []);

  const update = () => {
    if (!waiting) return;
    // Another tab may have started the new version already.
    if (waiting.state !== "installed") return window.location.reload();
    navigator.serviceWorker.addEventListener("controllerchange", () => window.location.reload(), { once: true });
    waiting.postMessage({ type: "SKIP_WAITING" });
  };

  if (!waiting || dismissed) return null;

  return (
    <div role="status" className="mx-auto w-full max-w-2xl px-4 pt-4">
      <div className="flex items-center gap-3 rounded-xl bg-sapphire-50 px-4 py-2 text-sm text-sapphire-900 ring-1 ring-sapphire-200 dark:bg-sapphire-950 dark:text-sapphire-100 dark:ring-sapphire-800">
        <span className="flex-1">A new version of Treng is ready.</span>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          className="rounded-full px-2 py-1 font-medium text-sapphire-700 hover:text-sapphire-900 dark:text-sapphire-300 dark:hover:text-white"
        >
          Later
        </button>
        <button
          type="button"
          onClick={update}
          className="rounded-full bg-sapphire-600 px-3 py-1 font-semibold text-white hover:bg-sapphire-700"
        >
          Update
        </button>
      </div>
    </div>
  );
};

export default UpdateBanner;
