import { useState } from "react";
import { ProductPhoto } from "@/components/ProductPhoto";
import { inquirySchema, leadRows, mexicoPhone, type Inquiry } from "@/lib/demo-leads";
import type { Change, Piece, Shop } from "@/lib/demo";
import { reportZone } from "@/lib/report-day";

const date = new Intl.DateTimeFormat("es-MX", {
  timeZone: reportZone, dateStyle: "medium", timeStyle: "short",
});
const blank: Inquiry = { phone: "", name: "", owner: "Mostrador", next: "" };

export function Interested({ shop, busy, commit, sell }: {
  shop: Shop;
  busy: boolean;
  commit: (change: Change) => Promise<boolean>;
  sell: (piece: Piece, id: string, name: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState<Inquiry>();
  const [code, setCode] = useState("");
  const [problem, setProblem] = useState("");
  const available = shop.pieces.filter(p => !p.sale && !p.held);
  const rows = leadRows(shop);
  const count = shop.customers?.length ?? 0;
  const term = query.trim().toLowerCase();
  const matches = rows.filter(({ customer, piece, latest, state }) =>
    [customer.name, piece.name, piece.code, latest.owner, state].some(s => s.toLowerCase().includes(term)) ||
    customer.phone.includes(term.replace(/[ ().-]/g, "") || "—"));
  function start(input: Inquiry, pieceCode: string) {
    setProblem("");
    setDraft(input);
    setCode(pieceCode);
    window.scrollTo(0, 0);
  }
  if (draft) return (
    <form className="panel stack demo-inquiry" autoComplete="off" onSubmit={async e => {
      e.preventDefault();
      const piece = available.find(p => p.code === code);
      if (!piece) return setProblem("Elige una pieza disponible.");
      if (!inquirySchema.safeParse(draft).success)
        return setProblem("Usa un teléfono mexicano de 10 dígitos y completa todos los campos.");
      setProblem("");
      if (await commit({ type: "inquiry", piece, input: draft })) {
        setQuery("");
        setDraft(undefined);
      }
    }}>
      <h2>Registrar consulta</h2>
      <p className="muted">Usa datos ficticios. Se guardan en este navegador hasta reiniciar la demo.</p>
      <fieldset className="stack" disabled={busy}>
        <label className="field">Pieza
          <select required value={code} onChange={e => setCode(e.target.value)}>
            <option value="">Elige una pieza</option>
            {available.map(p => <option key={p.code} value={p.code}>{p.code} · {p.name}</option>)}
          </select>
        </label>
        <label className="field">Teléfono de México
          <input required type="tel" maxLength={30} placeholder="10 dígitos o +52" value={draft.phone}
            onChange={e => {
              const phone = e.target.value;
              const found = shop.customers?.find(c => c.phone === mexicoPhone(phone));
              setDraft({ ...draft, phone, name: found?.name ?? draft.name });
            }} />
        </label>
        <label className="field">Nombre
          <input required minLength={2} maxLength={60} value={draft.name}
            onChange={e => setDraft({ ...draft, name: e.target.value })} />
        </label>
        <label className="field">Responsable
          <input required maxLength={60} value={draft.owner}
            onChange={e => setDraft({ ...draft, owner: e.target.value })} />
        </label>
        <label className="field">Próxima acción
          <input required minLength={2} maxLength={160} placeholder="Ej. Confirmar medidas mañana" value={draft.next}
            onChange={e => setDraft({ ...draft, next: e.target.value })} />
        </label>
        {problem && <p role="alert">{problem}</p>}
        <button className="button">{busy ? "Guardando…" : "Guardar consulta"}</button>
        <button type="button" className="link-button" onClick={() => setDraft(undefined)}>Cancelar</button>
      </fieldset>
    </form>
  );
  return (
    <>
      <div className="spread">
        <strong>{count} {count === 1 ? "cliente" : "clientes"} · {rows.length} {rows.length === 1 ? "oportunidad" : "oportunidades"}</strong>
        {available.length > 0 && <button className="button" onClick={() => start(blank, "")}>Nueva consulta</button>}
      </div>
      {!available.length && <p>Agrega una pieza disponible para registrar consultas.</p>}
      {rows.length ? <label className="field">Buscar interesados
        <input type="search" placeholder="Nombre, teléfono, pieza o estado" value={query}
          onChange={e => setQuery(e.target.value)} />
      </label> : <p className="panel">Aquí verás quién preguntó por cada pieza y qué sigue. Prueba con un nombre y un teléfono ficticios.</p>}
      {!!rows.length && !matches.length && <p>Sin coincidencias.</p>}
      {!!matches.length && <section className="demo-list">
        {matches.map(({ customer, opportunity, piece, latest, state }) => (
          <article className="stack" key={opportunity.id}>
            <div className="demo-item">
              <ProductPhoto src={piece.photo} name={piece.name} />
              <div>
                <span className={"badge" + (piece.sale ? " sold" : piece.held ? " held" : "")}>{state}</span>
                <h3>{customer.name}</h3>
                <small>{piece.code} · {piece.name}</small>
              </div>
            </div>
            <small>{latest.owner} · {date.format(latest.at)}</small>
            {state === "Pendiente" && <p>{latest.next}</p>}
            <details className="sale-receipts">
              <summary>Contacto e historial ({opportunity.contacts.length})</summary>
              <strong>{customer.phone}</strong>
              {opportunity.contacts.map((contact, i) => <p key={i}>
                {date.format(contact.at)} · {contact.owner} · {contact.next}
              </p>)}
            </details>
            {state === "Pendiente" && <div className="choices">
              <button className="button secondary" onClick={() => start({
                name: customer.name, phone: customer.phone, owner: latest.owner, next: "",
              }, piece.code)}>Seguimiento</button>
              <button className="button" onClick={() => sell(piece, opportunity.id, customer.name)}>Vender</button>
            </div>}
          </article>
        ))}
      </section>}
    </>
  );
}
