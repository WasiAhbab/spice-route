// A retry can finish after a new party sits down. Keep the receipt tied to
// the visit on the submitted ticket, even when the live menu has advanced.
function receiptKey(table: string, visit: string) {
  return `spice:check:${table}:${visit}`;
}

export function saveGuestReceipt(table: string, receipt: string, visit?: string) {
  try {
    sessionStorage.setItem(`spice:order-menu:${receipt}`, table);
    if (!visit) return;
    const key = receiptKey(table, visit);
    const previous = sessionStorage.getItem(key);
    if (previous && previous !== receipt) sessionStorage.setItem(key + ":previous", previous);
    sessionStorage.setItem(key, receipt);
  } catch {
    // A storage restriction must not prevent opening the order slip.
  }
}

export function guestReceipts(table: string, visit: string) {
  try {
    const key = receiptKey(table, visit);
    return [sessionStorage.getItem(key), sessionStorage.getItem(key + ":previous")].filter(
      (receipt): receipt is string => !!receipt,
    );
  } catch {
    return [];
  }
}
