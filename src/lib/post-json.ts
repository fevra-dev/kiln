const NO_PROPER_ANSWER = "Kiln's server did not answer properly. Try again.";

/** Throws an Error whose message can be shown to the user as it is. */
export async function postJson<T>(path: string, body: unknown, signal?: AbortSignal): Promise<T> {
  let ok = false;
  let answer: unknown;
  try {
    const response = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal,
    });
    ok = response.ok;
    answer = await response.json();
  } catch {
    throw new Error(NO_PROPER_ANSWER);
  }

  if (typeof answer !== 'object' || answer === null) throw new Error(NO_PROPER_ANSWER);
  if (ok) return answer as T;
  const reason = 'error' in answer ? answer.error : null;
  throw new Error(typeof reason === 'string' && reason ? reason : NO_PROPER_ANSWER);
}
