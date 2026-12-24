import { deleteStoredItem, insertStoredItem, readStoredItem } from "@/lib/mongo";

interface Avatar {
  id: string;
  /** A small base64 JPEG data URL; the browser shrinks the photo before upload. */
  data: string;
}

// Photos live in their own collection so the (hot) registrations and auctions documents stay small.
export async function saveAvatar(id: string, data: string): Promise<void> {
  await deleteStoredItem("avatars", "avatars.json", id);
  await insertStoredItem<Avatar>("avatars", "avatars.json", { id, data });
}

export async function getAvatar(id: string): Promise<Buffer | null> {
  const item = await readStoredItem<Avatar>("avatars", "avatars.json", id);
  const match = item?.data.match(/^data:image\/jpeg;base64,(.+)$/);
  return match ? Buffer.from(match[1], "base64") : null;
}
