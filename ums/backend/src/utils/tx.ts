import mongoose from "mongoose";
// Runs fn inside a transaction when the deployment supports it (replica set / Atlas).
// On standalone servers (no transactions) it falls back to running without a session
// and relies on atomic single-document operations and unique indexes for consistency.
let supported: boolean | null = null;
export async function withTx<T>(
  fn: (session?: mongoose.ClientSession) => Promise<T>,
): Promise<T> {
  if (supported === false) return fn(undefined);
  let session: mongoose.ClientSession | undefined;
  try {
    session = await mongoose.startSession();
  } catch {
    supported = false;
    return fn(undefined);
  }
  try {
    let out: T;
    await session.withTransaction(async () => {
      out = await fn(session);
    });
    supported = true;
    return out!;
  } catch (e: any) {
    if (
      /Transaction numbers are only allowed|replica set|not supported|does not support|IllegalOperation/i.test(
        String(e?.message),
      )
    ) {
      supported = false;
      return fn(undefined);
    }
    throw e;
  } finally {
    await session.endSession();
  }
}
