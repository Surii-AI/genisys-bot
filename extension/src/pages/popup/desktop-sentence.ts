/** Why Connect with OpenBot Desktop did not connect this browser, one plain sentence per code: OpenBot Desktop's own
 * error codes, and the Recorder's (no answer, the policy, an address it cannot use, OpenBot not taking Desktop's code,
 * OpenBot serving only newer Recorders, for a security problem or not). */
const SENTENCES: Record<string, string> = {
  "origin-not-allowed":
    "FIN Bot Desktop does not recognise this copy of the Recorder. Connect from FIN Bot in your browser instead.",
  "not-installed":
    "FIN Bot Desktop has not set up FIN Bot on this computer yet. Finish setting it up in FIN Bot Desktop, then try again.",
  "not-running":
    "FIN Bot is not running in FIN Bot Desktop. Open FIN Bot Desktop, then try again.",
  "not-signed-in":
    "FIN Bot Desktop is not signed in to your organization. Sign in again in FIN Bot Desktop, then try again.",
  "organization-unavailable":
    "FIN Bot Desktop cannot hand over your organization sign-in right now. Try again later.",
  "handoff-failed":
    "FIN Bot did not give FIN Bot Desktop a code to connect with. Try again.",
  "timed-out": "FIN Bot Desktop did not answer in time. Try again.",
  "no-answer": "FIN Bot Desktop did not answer. Open it, then try again.",
  "host-failed":
    "FIN Bot Desktop ran into a problem while answering. Try again, or connect from FIN Bot in your browser.",
  "unknown-message":
    "This version of FIN Bot Desktop does not understand the Recorder. Update FIN Bot Desktop, then try again.",
  "policy-invalid":
    "Your organization's Recorder policy names a FIN Bot address the Recorder cannot use. Ask your IT team.",
  "pinned-elsewhere":
    "Your organization connects the Recorder to a different FIN Bot. Connect from that FIN Bot instead.",
  "invalid-address":
    "FIN Bot Desktop answered with an address the Recorder cannot use. Connect from FIN Bot in your browser instead.",
  "exchange-refused":
    "FIN Bot did not accept the code FIN Bot Desktop gave the Recorder. Try again.",
  "client-update-required":
    "This FIN Bot needs a newer FIN Bot Recorder. Update FIN Bot, then try again.",
  "client-security-update-required":
    "This version of FIN Bot has a security problem. Update to keep using it.",
  "openbot-unreachable":
    "FIN Bot did not answer. Make sure FIN Bot is running in FIN Bot Desktop, then try again.",
};

const UNKNOWN =
  "FIN Bot Desktop could not connect this browser. Try again, or connect from FIN Bot in your browser.";

export function desktopSentence(code: string): string {
  return Object.hasOwn(SENTENCES, code) ? (SENTENCES[code] as string) : UNKNOWN;
}
