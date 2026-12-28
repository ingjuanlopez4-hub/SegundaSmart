import { parsePhoneNumberFromString } from "libphonenumber-js/min";
import { mexicoPhone } from "./phone";

/** Solo México admite captura local. Para los demás países exigimos el prefijo explícito. */
export function customerPhone(value: string) {
  const compact = value.trim().replace(/[ ().-]/g, "");
  if (!compact.startsWith("+") || compact.startsWith("+52")) return mexicoPhone(value);
  if (!/^\+[1-9]\d{1,14}$/.test(compact)) return "";
  const phone = parsePhoneNumberFromString(compact, { extract: false });
  return phone?.number === compact && phone.isValid() ? phone.number : "";
}
