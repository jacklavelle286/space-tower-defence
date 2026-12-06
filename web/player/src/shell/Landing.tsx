import { COPY } from "../copy/en-GB";
import { useOnline } from "./useOnline";
import { assetUrl } from "@scd/shared/assets";
import { Spinner } from "@scd/shared/spinner";
import { useState } from "react";

/** P1 Landing (D4): logo, one line, two big buttons and the grown-up note. Both buttons go to managed login. */
export function Landing({
  onSignIn,
  failed = false,
  practice = false,
}: {
  onSignIn: (mode: "sign-in" | "sign-up") => void;
  failed?: boolean;
  practice?: boolean;
}) {
  const online = useOnline();
  // The button pressed, until the page leaves for the sign-in page (it may wait for a save to finish first).
  const [going, setGoing] = useState<"sign-in" | "sign-up" | null>(null);
  const go = (mode: "sign-in" | "sign-up") => {
    setGoing(mode);
    onSignIn(mode);
  };
  return (
    <main className="screen landing">
      <div className="landing-card">
        <img className="landing-logo" src={assetUrl("/assets/ui/logo-on-dark.svg")} alt="" width={160} height={160} />
        <h1 className="landing-title">{COPY.title}</h1>
        <p className="landing-tagline">{COPY.landing.tagline}</p>
        {failed ? (
          <p className="notice" role="alert">
            {COPY.callback.failed}
          </p>
        ) : null}
        <div className="landing-buttons">
          <button type="button" className="btn btn-big btn-go" disabled={!online || going !== null} onClick={() => go("sign-up")}>
            {going === "sign-up" && <Spinner gap />}
            {COPY.landing.imNew}
          </button>
          <button type="button" className="btn btn-big" disabled={!online || going !== null} onClick={() => go("sign-in")}>
            {going === "sign-in" && <Spinner gap />}
            {COPY.landing.signIn}
          </button>
        </div>
        {online ? null : <p className="reason">{COPY.offline}</p>}
        <p className="landing-grown-up">{COPY.landing.grownUp}</p>
        {practice ? (
          <a className="dev-link" href="/play/local">
            {COPY.home.practice}
          </a>
        ) : null}
      </div>
    </main>
  );
}
