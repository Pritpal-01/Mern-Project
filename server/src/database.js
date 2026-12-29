import mongoose from "mongoose";

const cache = globalThis.__morrowMongoConnection || { promise: null };
globalThis.__morrowMongoConnection = cache;

export async function connectToDatabase() {
  if (mongoose.connection.readyState === 1) return mongoose;
  if (mongoose.connection.readyState === 0 && cache.promise) cache.promise = null;
  if (!cache.promise) {
    cache.promise = mongoose.connect(process.env.MONGODB_URI)
      .catch((error) => {
        cache.promise = null;
        throw error;
      });
  }
  return cache.promise;
}
