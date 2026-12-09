// The page the address names, followed through Back, Forward and links (`hashchange`). An older or loose address
// (`#aliens`, `#new-activity`, an empty hash) opens its page and the bar is rewritten to the page's own address
// without a new history entry (UX2, routes.ts canonicalHash), so Back still goes where it went before.
import { useEffect, useState } from "react";
import { canonicalHash, parseRoute, type Route } from "./routes";

function tidyAddress(): void {
  const own = canonicalHash(window.location.hash);
  if (own !== null) window.history.replaceState(window.history.state, "", own);
}

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parseRoute(window.location.hash));
  useEffect(() => {
    tidyAddress();
    const follow = () => {
      setRoute(parseRoute(window.location.hash));
      tidyAddress();
    };
    window.addEventListener("hashchange", follow);
    return () => window.removeEventListener("hashchange", follow);
  }, []);
  return route;
}
