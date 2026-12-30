/** What the server answered to a request that failed; nothing when it never answered. */
export const errorAnswer = <Body = { code?: string }>(error: unknown) =>
  (error as { response?: { status?: number; data?: Partial<Body> } } | null)?.response;
