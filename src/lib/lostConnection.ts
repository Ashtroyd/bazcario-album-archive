import { unstable_rethrow } from "next/navigation";

/**
 * For `.catch()` on a server action. An action that never reached the server throws, which
 * would replace the whole page with the error screen and lose what was typed. This gives the
 * same answer as an action that says no. Redirects are thrown too, so those carry on.
 *
 *   const result = await deleteList(id).catch(lostConnection("The list wasn’t deleted."));
 */
export const lostConnection = (what: string) => (reason: unknown) => {
  unstable_rethrow(reason);
  return { ok: false as const, error: `${what} Check your connection and try again.` };
};
