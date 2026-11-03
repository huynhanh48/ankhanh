export const normalizeMoneyAmount = (value: string): string | undefined => {
  const amount = value.trim().replace(/\s/g, '');
  if (/^\d+(?:\.\d{1,2})?$/.test(amount)) return amount;
  if (/^\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?$/.test(amount)) {
    return amount.replace(/,/g, '');
  }
  if (/^\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?$/.test(amount)) {
    return amount.replace(/\./g, '').replace(',', '.');
  }
  if (/^\d+,\d{1,2}$/.test(amount)) return amount.replace(',', '.');
  return undefined;
};
