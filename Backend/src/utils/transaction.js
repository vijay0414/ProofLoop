import mongoose from 'mongoose';

/**
 * Executes a callback inside a MongoDB ACID transaction when connected to a
 * replica set / MongoDB Atlas cluster.
 * On standalone localhost MongoDB instances (which do not support multi-document
 * transactions), executes the callback directly with session = null so local
 * development works seamlessly without code changes.
 */
export async function withTransaction(workFn) {
  const topologyType = mongoose.connection?.client?.topology?.description?.type;
  const supportsTransactions =
    topologyType === 'ReplicaSetWithPrimary' || topologyType === 'Sharded';

  if (!supportsTransactions) {
    return workFn(null);
  }

  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await workFn(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}
