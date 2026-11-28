// When the device has no internet, calling a server action fails in the
// browser itself. This wrapper turns that failure into a friendly message
// instead of a crash screen. Next.js redirects are passed through untouched.
type State = { error: string | null };

export function withOfflineFallback(
  action: (prev: State, formData: FormData) => Promise<State>,
  offlineMessage: string,
) {
  return async (prev: State, formData: FormData): Promise<State> => {
    try {
      return await action(prev, formData);
    } catch (error) {
      if (isNextRedirect(error)) throw error;
      return { error: offlineMessage };
    }
  };
}

function isNextRedirect(error: unknown): boolean {
  const digest = (error as { digest?: unknown } | null)?.digest;
  return typeof digest === "string" && digest.startsWith("NEXT_REDIRECT");
}
