import { getIdentity, type PersonIdentity } from "../cursor/identity";

/** The HeelHitch owner. Only this signed-in person can open the orders view. */
export const OWNER_EMAIL = "kodylyons90@yahoo.com";

export async function ownerIdentity(request: Request): Promise<PersonIdentity | null> {
  const identity = await getIdentity(request);
  if (!identity.verified || identity.kind !== "person") return null;
  const published = (process.env.CURSOR_APP_ID?.trim() ?? "") !== "";
  if (!published && identity.simulated) return identity;
  if (!identity.emailVerified) return null;
  if (identity.email.trim().toLowerCase() !== OWNER_EMAIL) return null;
  return identity;
}
