export type InviteDetails = {
  display_name: string | null;
  avatar_url: string | null;
  relation: "self" | "friends" | "none";
  /** Only sent to the inviter and their friends. */
  inviter_id: string | null;
};

/** Tokens are 32 hex characters; anything else can skip the database. */
export function isInviteToken(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{32}$/.test(value);
}

export function invitePath(token: string): string {
  return `/invite/${token}`;
}
