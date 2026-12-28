import { askUrl, profileFields, type Profile } from "@/lib/business-profile";

/** Contacto y datos que la tienda decidió publicar. Sin datos no se muestra nada. */
export function StoreInfo({ profile, piece }: { profile: Profile | null; piece?: Parameters<typeof askUrl>[1] }) {
  if (!profile) return null;
  const facts = profileFields.filter(([name]) => profile[name]);
  return <>
    {profile.whatsapp && <a className="button" href={askUrl(profile.whatsapp, piece)} target="_blank" rel="noreferrer">
      {piece ? "Preguntar por WhatsApp" : "Escribir a la tienda"}</a>}
    {facts.length > 0 && <dl className="store-info">{facts.map(([name, label]) => <div key={name}><dt>{label}</dt><dd>{profile[name]}</dd></div>)}</dl>}
  </>;
}
