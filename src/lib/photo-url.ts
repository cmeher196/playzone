/** The picture to show for a registered player: the registration photo if there is one, else the first profile photo. */
export function playerPhotoUrl(player: { id: string; photoVersion?: number; photos?: string[] }): string | undefined {
  if (player.photoVersion) return `/api/avatar/${player.id}?v=${player.photoVersion}`;
  return player.photos?.[0];
}
