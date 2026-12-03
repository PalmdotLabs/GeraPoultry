export function flockBatchCodeFromUuid(uuid: string): string {
  return `FLK-${uuid.replaceAll('-', '').slice(0, 16).toUpperCase()}`;
}
