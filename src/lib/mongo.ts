import { promises as fs } from "node:fs";
import path from "node:path";
import { MongoClient, type Collection, type Document } from "mongodb";

const mongoUri = process.env.MONGODB_URI;
const databaseName = process.env.MONGODB_DB ?? "cricarena";

declare global {
  var __cricarenaMongoClient: MongoClient | undefined;
  var __cricarenaMongoConnect: Promise<MongoClient> | undefined;
}

// Indexes that keep the hot lookups (by id, by mobile, by tournament) fast.
// `id` is unique, but only for documents that actually have a string `id`, so
// collections that hold id-less documents are not affected.
const ID_INDEX = {
  key: { id: 1 } as const,
  options: { unique: true, partialFilterExpression: { id: { $type: "string" } } },
};
const EXTRA_INDEXES: Record<string, Array<{ key: Record<string, 1> }>> = {
  registrations: [{ key: { mobile: 1 } }],
  liveMatches: [{ key: { tournamentId: 1 } }],
};
const indexedCollections = new Set<string>();

function ensureIndexes(collection: Collection<Document>, name: string): void {
  if (indexedCollections.has(name)) return;
  indexedCollections.add(name);
  // Fire and forget: a failure (e.g. legacy duplicate ids) must never break a
  // request, it only means lookups on that collection stay un-indexed.
  void (async () => {
    try {
      await collection.createIndex(ID_INDEX.key, ID_INDEX.options);
    } catch (error) {
      console.warn(`[mongo] could not create unique id index on ${name}:`, (error as Error).message);
    }
    for (const extra of EXTRA_INDEXES[name] ?? []) {
      try {
        await collection.createIndex(extra.key);
      } catch (error) {
        console.warn(`[mongo] could not create index on ${name}:`, (error as Error).message);
      }
    }
  })();
}

async function getCollection(name: string): Promise<Collection<Document>> {
  if (!mongoUri) throw new Error("MONGODB_URI is not configured");
  const client = globalThis.__cricarenaMongoClient ?? new MongoClient(mongoUri, { ignoreUndefined: true });
  globalThis.__cricarenaMongoClient = client;
  globalThis.__cricarenaMongoConnect ??= client.connect().catch((error) => {
    globalThis.__cricarenaMongoConnect = undefined;
    throw error;
  });
  await globalThis.__cricarenaMongoConnect;
  const collection = client.db(databaseName).collection(name);
  ensureIndexes(collection, name);
  return collection;
}

export async function readStoredArray<T>(
  collectionName: string,
  fileName: string,
): Promise<T[]> {
  if (mongoUri) {
    const collection = await getCollection(collectionName);
    return (await collection.find({}, { projection: { _id: 0 } }).toArray()) as T[];
  }

  try {
    return JSON.parse(await fs.readFile(path.join(process.cwd(), "data", fileName), "utf8")) as T[];
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
}

export async function readStoredItem<T>(
  collectionName: string,
  fileName: string,
  id: string,
): Promise<T | undefined> {
  if (mongoUri) {
    const collection = await getCollection(collectionName);
    const item = await collection.findOne({ id }, { projection: { _id: 0 } });
    return (item ?? undefined) as T | undefined;
  }

  const items = await readStoredArray<T & { id?: string }>(collectionName, fileName);
  return items.find((item) => item.id === id);
}

/** Fetches a single record by an equality match on one field (indexed in Mongo
 * for `id` and `mobile`) instead of loading the whole collection. */
export async function readStoredItemByField<T>(
  collectionName: string,
  fileName: string,
  field: string,
  value: string,
): Promise<T | undefined> {
  if (mongoUri) {
    const collection = await getCollection(collectionName);
    const item = await collection.findOne({ [field]: value }, { projection: { _id: 0 } });
    return (item ?? undefined) as T | undefined;
  }

  const items = await readStoredArray<T & Record<string, unknown>>(collectionName, fileName);
  return items.find((item) => item[field] === value);
}

/** Fetches every record whose `field` equals `value`. */
export async function readStoredItemsByField<T>(
  collectionName: string,
  fileName: string,
  field: string,
  value: string,
): Promise<T[]> {
  if (mongoUri) {
    const collection = await getCollection(collectionName);
    return (await collection.find({ [field]: value }, { projection: { _id: 0 } }).toArray()) as T[];
  }

  const items = await readStoredArray<T & Record<string, unknown>>(collectionName, fileName);
  return items.filter((item) => item[field] === value);
}

/** Inserts one record without touching any other record. Returns false when a
 * record with the same `id` already exists (the caller can pick a new id). */
export async function insertStoredItem<T extends { id: string }>(
  collectionName: string,
  fileName: string,
  item: T,
): Promise<boolean> {
  if (mongoUri) {
    const collection = await getCollection(collectionName);
    try {
      // insertOne adds `_id` to the object it is given, so hand it a copy.
      await collection.insertOne({ ...item } as unknown as Document);
      return true;
    } catch (error) {
      if ((error as { code?: number }).code === 11000) return false;
      throw error;
    }
  }

  const items = await readStoredArray<T>(collectionName, fileName);
  if (items.some((stored) => stored.id === item.id)) return false;
  items.push(item);
  await writeStoredArray(collectionName, fileName, items);
  return true;
}

/** Removes one record by id. Returns false when it did not exist. */
export async function deleteStoredItem(
  collectionName: string,
  fileName: string,
  id: string,
): Promise<boolean> {
  if (mongoUri) {
    const collection = await getCollection(collectionName);
    const result = await collection.deleteOne({ id });
    return result.deletedCount === 1;
  }

  const items = await readStoredArray<{ id?: string }>(collectionName, fileName);
  const remaining = items.filter((item) => item.id !== id);
  if (remaining.length === items.length) return false;
  await writeStoredArray(collectionName, fileName, remaining);
  return true;
}

export async function replaceStoredItemAtRevision<T extends { id: string; revision?: number }>(
  collectionName: string,
  fileName: string,
  item: T,
  expectedRevision: number,
): Promise<boolean> {
  if (mongoUri) {
    const collection = await getCollection(collectionName);
    const revisionFilter = expectedRevision === 0
      ? { $or: [{ revision: 0 }, { revision: { $exists: false } }] }
      : { revision: expectedRevision };
    const result = await collection.replaceOne(
      { id: item.id, ...revisionFilter },
      item as unknown as Document,
    );
    return result.matchedCount === 1;
  }

  const items = await readStoredArray<T & { id?: string }>(collectionName, fileName);
  const index = items.findIndex((stored) => stored.id === item.id);
  if (index === -1 || (items[index].revision ?? 0) !== expectedRevision) return false;
  items[index] = item;
  await writeStoredArray(collectionName, fileName, items);
  return true;
}

export async function writeStoredArray<T>(
  collectionName: string,
  fileName: string,
  items: T[],
): Promise<void> {
  if (mongoUri) {
    const collection = await getCollection(collectionName);
    const recordsWithIds = items.filter(
      (item): item is T & Document & { id: string } =>
        typeof item === "object" && item !== null && "id" in item && typeof item.id === "string",
    );
    if (recordsWithIds.length === items.length) {
      const ids = recordsWithIds.map((item) => item.id);
      await collection.deleteMany({ id: { $nin: ids } });
      for (const item of recordsWithIds) {
        try {
          await collection.replaceOne({ id: item.id }, item, { upsert: true });
        } catch (error) {
          if ((error as { code?: number }).code !== 11000) throw error;
          await collection.replaceOne({ id: item.id }, item);
        }
      }
    } else {
      await collection.deleteMany({});
      if (items.length > 0) await collection.insertMany(items as Document[]);
    }
    return;
  }

  const file = path.join(process.cwd(), "data", fileName);
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, `${JSON.stringify(items, null, 2)}\n`, "utf8");
}