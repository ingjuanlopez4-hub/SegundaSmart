export function mexicoPhone(value: string) {
  const digits = value.trim().replace(/[ ().-]/g, "");
  const match = /^(?:\+?52)?([2-9]\d{9})$/.exec(digits);
  return match ? "+52" + match[1] : "";
}
