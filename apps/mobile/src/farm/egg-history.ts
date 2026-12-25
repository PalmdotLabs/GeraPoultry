import { eggsPerTray } from '@poultry/validation';

// A display equivalent of the recorded quantity. The original packing is unknown.
export function trayEquivalent(count: number) {
  const trays = Math.floor(count / eggsPerTray);
  const loose = count % eggsPerTray;
  return [
    trays
      ? `${trays.toLocaleString('en-IN')} ${trays === 1 ? 'tray' : 'trays'}`
      : '',
    loose || !trays ? `${loose} loose` : '',
  ]
    .filter(Boolean)
    .join(' + ');
}
