"use client";
import { reportZone } from "@/lib/report-day";
import { ProductShare } from "@/components/ProductShare";
import { ThemeToggle } from "@/components/ThemeToggle";
import { listingText } from "@/lib/product-share";
import { ReservationPanel } from "@/components/ReservationPanel";
import Link from "next/link";
import { useState, useRef, useEffect } from "react";
import { Brand } from "@/components/Brand";
import { ProductPhoto } from "@/components/ProductPhoto";
import { FirstPiece } from "@/components/FirstPiece";
import { ProductSearch } from "@/components/ProductSearch";
import {
  catalog,
  demoBalance,
  dailyReceipts,
  status,
  totals,
  type Piece,
  type Shop,
  type Change,
} from "@/lib/demo";
import { Sale, Intake, mx, DemoCost, DemoReceipts } from "./forms";
import { transact } from "./store";
import { DemoMessages } from "./DemoMessages";
import { DemoTour } from "./DemoTour";
import { Interested } from "./Interested";
import { leadRows } from "@/lib/demo-leads";
import "./demo.css";

const tabs = ["Inicio", "Inventario", "Ventas", "Catálogo"] as const;
type View =
  | (typeof tabs)[number]
  | "Mensajes"
  | "Recorrido"
  | "Interesados"
  | "Agregar pieza"
  | "Editar pieza"
  | "Vender"
  | "Registrar venta";
export default function Demo() {
  const [shop, setShop] = useState<Shop>();
  const [view, setView] = useState<View>("Inicio");
  const [lead, setLead] = useState<{ id: string; name: string; from: "Interesados" | "Recorrido" }>();
  const [selected, setSelected] = useState<Piece>();
  const [hidden, setHidden] = useState(false);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("Todas");
  const [pendingCost, setPendingCost] = useState(false);
  const [pendingPayment, setPendingPayment] = useState(false);
  const [historyPage, setHistoryPage] = useState(1);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [batch, setBatch] = useState("Paca 1");
  const [capture, setCapture] = useState(0);
  const lock = useRef(false);
  const channel = useRef<BroadcastChannel | null>(null);
  const session = useRef("");
  function go(next: View, piece?: Piece) {
    const url = new URL(window.location.href);
    if (next === "Mensajes" || next === "Recorrido") url.searchParams.set("vista", next.toLowerCase());
    else url.searchParams.delete("vista");
    window.history.replaceState(null, "", url);
    setView(next);
    setLead(undefined);
    setSelected(piece);
    setNotice("");
    setError("");
    setQuery("");
    setFilter("Todas");
    setPendingCost(false);
    setPendingPayment(false);
    setHistoryPage(1);
    window.scrollTo(0, 0);
  }
  useEffect(() => {
    const linked = new URLSearchParams(window.location.search).get("vista");
    if (linked === "mensajes") setView("Mensajes");
    if (linked === "recorrido") setView("Recorrido");
    let alive = true;
    function refresh() {
      transact()
        .then((data) => {
          if (!alive || lock.current) return;
          if (session.current && session.current !== data.session) go("Inicio");
          session.current = data.session;
          setShop(data);
        })
        .catch(() =>
          setError(
            "Activa el almacenamiento del navegador y vuelve a intentar.",
          ),
        );
    }
    refresh();
    if (typeof BroadcastChannel !== "undefined") {
      channel.current = new BroadcastChannel("segunda-smart-demo");
      channel.current.onmessage = refresh;
    }
    window.addEventListener("focus", refresh);
    return () => {
      alive = false;
      channel.current?.close();
      window.removeEventListener("focus", refresh);
    };
  }, []);
  async function commit(change: Change | "reset" | "empty", again = false) {
    if (!shop || lock.current) return false;
    lock.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const data = await transact(
        typeof change === "string"
          ? { reset: change === "empty" }
          : { session: shop.session, change },
      );
      session.current = data.session;
      setShop(data);
      channel.current?.postMessage("refresh");
      if (typeof change === "string") {
        go("Inicio");
        setBatch("Paca 1");
        setHidden(false);
        return true;
      }
      if (change.type === "message" || change.type === "tour") return true;
      if (change.type === "inquiry") {
        setNotice("Consulta guardada. Seguimiento actualizado.");
        window.scrollTo(0, 0);
      } else if (change.type === "cost" || change.type === "movement") {
        setNotice(change.type === "cost" ? "Costo registrado. Ganancia actualizada." : "Movimiento de prueba registrado. Saldo actualizado.");
        window.scrollTo(0, 0);
      } else if (change.type === "sell") {
        go("Ventas");
        setNotice("Venta registrada. La pieza ya salió del catálogo.");
      } else if (change.type === "save") {
        setBatch(change.draft.batch);
        setCapture((n) => n + 1);
        go(again ? "Agregar pieza" : "Inventario");
        setNotice("Pieza guardada.");
      } else if (data.pieces.find((p) => p.code === change.piece.code)?.sale) {
        go("Ventas");
        setNotice("Apartado liquidado. Venta registrada.");
      } else
        setNotice(
          change.operation.action === "open"
            ? "Pieza apartada."
            : change.operation.action === "cancel"
              ? "Apartado cancelado."
              : "Abono registrado.",
        );
      return true;
    } catch (cause) {
      setError(
        cause instanceof Error && !(cause instanceof DOMException)
          ? cause.message
          : "No pudimos guardar. Revisa el espacio disponible y vuelve a intentar.",
      );
      window.scrollTo(0, 0);
      const latest = await transact().catch(() => null);
      if (latest) {
        setShop(latest);
        session.current = latest.session;
        if (latest.session !== shop.session) setView("Inicio");
      }
      return false;
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  if (!shop)
    return (
      <main id="contenido" className="narrow page stack">
        {error ? (
          <>
            <p role="alert">{error}</p>
            <button className="button" onClick={() => location.reload()}>
              Reintentar
            </button>
            <Link href="/login">Salir</Link>
          </>
        ) : (
          <p role="status">Preparando tienda de ejemplo…</p>
        )}
      </main>
    );
  const available = catalog(shop);
  const now = new Date();
  const daily = totals(shop.pieces, now);
  const receipts = dailyReceipts(shop.pieces, now);
  const search = query.trim().toLowerCase();
  const inventory = view === "Inventario";
  const selling = view === "Vender";
  const home = view === "Inicio";
  const emptyShop = shop.pieces.length === 0;
  const pendingLeads = home ? leadRows(shop).filter(row => row.state === "Pendiente").length : 0;
  const rows = shop.pieces.filter(
    (p) =>
      (inventory
        ? (!pendingCost || p.cost === null) && (filter === "Todas" || status(p) === filter)
        : status(p) === "Disponible") &&
      (p.name.toLowerCase().includes(search) ||
        p.code.includes(search) ||
        search === `demo:${p.code}`),
  );
  const history = shop.pieces
    .filter((p) => p.sale)
    .sort((a, b) => b.sale!.date - a.sale!.date);
  const outstanding = history.filter(p => demoBalance(p).due > 0);
  const due = outstanding.reduce((sum, p) => sum + demoBalance(p).due, 0);
  const sales = pendingPayment ? outstanding : history;
  const pages = Math.max(1, Math.ceil(sales.length / 20));
  const page = Math.min(historyPage, pages);
  const costs = shop.pieces.filter(p => p.cost === null);
  const soldCosts = costs.filter(p => p.sale);
  const forms = { busy, commit, cancel: () => go("Inventario") };
  return (
    <div className="demo">
      <header>
        <div className="demo-bar">
          <strong>Demo · Sin cobros reales ni publicaciones</strong>
          <button
            className="link-button"
            disabled={busy}
            onClick={() => {
              if (
                confirm("¿Borrar tus cambios y restaurar la tienda de ejemplo?")
              )
                void commit("reset");
            }}
          >
            Reiniciar
          </button>
          <ThemeToggle />
          <Link href="/login" prefetch={false}>
            Salir
          </Link>
        </div>
      </header>
      <main id="contenido" className="stack">
        <div className="spread">
          <Brand href="/demo" />
          {view !== "Catálogo" && view !== "Mensajes" && (
            <button className="link-button" onClick={() => setHidden(!hidden)}>
              {hidden ? "Ver importes" : "Ocultar importes"}
            </button>
          )}
        </div>
        <div>
          {!home && <p className="kicker">Otra Vuelta</p>}
          <h1>{home ? "Otra Vuelta" : view}</h1>
        </div>
        {notice && (
          <div role="status" className="alert success">
            {notice}
          </div>
        )}
        {error && (
          <div role="alert" className="alert">
            {error}
          </div>
        )}
        {home && !emptyShop && (
          <button className="demo-messages-link" onClick={() => go("Recorrido")}>
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <path d="M4 12h14M13 6l6 6-6 6" />
            </svg>
            <span><strong>Recorrido de una venta</strong>
              <small>{shop.tour ? "Continuar con Eva" : "De la pregunta al resultado en 5 pasos"}</small>
            </span>
            <span aria-hidden="true">→</span>
          </button>
        )}
        {home && (
          <button className="demo-messages-link" onClick={() => go("Mensajes")}>
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <path d="M5 17H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-9l-6 4zM6 8h12M6 12h8" />
            </svg>
            <span><strong>Mensajes · WhatsApp simulado</strong>
              <small>{shop.chat?.photos.length === 2 ? "Ver conversación con Luz" :
                shop.chat?.photos.length ? "1 foto pendiente · Revisar espacio" : "2 fotos pendientes · Probar recuperación"}</small>
            </span>
            <span aria-hidden="true">→</span>
          </button>
        )}
        {view === "Recorrido" && <DemoTour shop={shop} busy={busy} hidden={hidden} commit={commit} add={() => go("Agregar pieza")}
          sell={(piece, id, name) => {
            go("Registrar venta", piece);
            setLead({ id, name, from: "Recorrido" });
          }} />}
        {view === "Mensajes" && <DemoMessages chat={shop.chat} busy={busy} commit={commit} />}
        {home && emptyShop && (
          <FirstPiece
            action={
              <button className="button intake-button" onClick={() => go("Agregar pieza")}>
                Tomar foto de mi primera pieza
              </button>
            }
          />
        )}
        {home && (
          <section className="today-summary" aria-labelledby="hoy">
            <div className="today-heading">
              <h2 id="hoy">Hoy</h2>
              <span className="muted">{daily.label}</span>
            </div>
            {daily.count ? (
              <dl>
                <div>
                  <dt>Ventas</dt>
                  <dd>{daily.count}</dd>
                </div>
                <div>
                  <dt>Importe</dt>
                  <dd>{hidden ? "••••" : mx(daily.revenue)}</dd>
                </div>
                <div>
                  <dt>Ganancia</dt>
                  <dd>{hidden ? "••••" : mx(daily.profit)}</dd>
                  {daily.pending > 0 && (
                    <small className="cost-pending">
                      Incompleta · {daily.pending}{" "}
                      {daily.pending === 1 ? "venta" : "ventas"} sin costo
                    </small>
                  )}
                </div>
              </dl>
            ) : (
              <p className="muted">
                Aún no hay ventas hoy.{" "}
                <button className="link-button" onClick={() => go("Vender")}>
                  Registrar una venta
                </button>
              </p>
            )}
            <details className="demo-cash">
              <summary>Cobrado neto · {hidden ? "••••" : mx(receipts.net)}</summary>
              {hidden ? (
                <p>Activa «Ver importes» para consultar los movimientos.</p>
              ) : receipts.rows.length === 0 ? (
                <p>Aún no hay movimientos hoy. Registrar una venta no confirma el cobro.</p>
              ) : (
                <>
                  <div className="spread"><span>Entradas</span><strong>{mx(receipts.received)}</strong></div>
                  <div className="spread"><span>Devoluciones y reembolsos</span><strong>{mx(receipts.returned)}</strong></div>
                  <ul aria-label="Movimientos de hoy">
                    {receipts.rows.map((row, i) => (
                      <li key={i}>
                        <div className="spread">
                          <span>{row.label} · {row.code}</span>
                          <strong>{mx(row.amountCents)}</strong>
                        </div>
                        <small>{row.name} · {new Date(row.time).toLocaleTimeString("es-MX", {
                          timeZone: reportZone, hour: "2-digit", minute: "2-digit",
                        })}{row.method && " · " + row.method}</small>
                      </li>
                    ))}
                  </ul>
                </>
              )}
              {!hidden && outstanding.length > 0 && (
                <button className="link-button" onClick={() => {
                  go("Ventas");
                  setPendingPayment(true);
                }}>Revisar cobros pendientes</button>
              )}
            </details>
            <small className="muted">Ventas y movimientos de hoy, hora de Hermosillo.</small>
          </section>
        )}
        {(inventory || (home && !emptyShop)) && (
          <div className="choices">
            <button
              className="button secondary"
              onClick={() => go("Agregar pieza")}
            >
              ＋ Agregar pieza
            </button>
            <button className="button" onClick={() => go("Vender")}>
              Vender
            </button>
          </div>
        )}
        {(home || view === "Ventas") && !emptyShop && (
          <section className="panel stack" aria-label="Pendientes de la tienda">
            <div className="spread">
              <button className="link-button" onClick={() => {
                go("Inventario");
                setPendingCost(true);
                if (!home) setFilter("Vendida");
              }}>{home ? "Costos pendientes" : "Ventas sin costo"} · {home ? costs.length : soldCosts.length}</button>
              <button className="link-button" onClick={() => {
                go("Ventas");
                setPendingPayment(!pendingPayment);
              }}>{pendingPayment ? "Ver todo el historial" : `Cobros pendientes · ${outstanding.length}`}</button>
            </div>
            {home && <button className="button secondary" onClick={() => go("Interesados")}>
              Interesados · {pendingLeads} {pendingLeads === 1 ? "pendiente" : "pendientes"}
            </button>}
            <strong>Saldo por confirmar · {hidden ? "••••" : mx(due)}</strong>
            {pendingPayment && <small>El medio de pago no confirma el cobro. Los reembolsos se contabilizan aparte.</small>}
            {hidden && <small>Activa «Ver importes» para completar costos y registrar movimientos.</small>}
          </section>
        )}
        {home && !emptyShop && (
          <div className="spread">
            <h2>Disponibles</h2>
            <button className="link-button" onClick={() => go("Inventario")}>
              Ver todas →
            </button>
          </div>
        )}
        {(inventory || selling) && (
          <ProductSearch key={view} onSearch={setQuery} />
        )}
        {inventory && (
          <label className="field">
            Disponibilidad
            <select value={filter} onChange={(e) => setFilter(e.target.value)}>
              {["Todas", "Disponible", "Apartada", "Vendida"].map((label) => (
                <option key={label}>{label}</option>
              ))}
            </select>
          </label>
        )}
        {inventory && (
          <button className="button secondary" aria-pressed={pendingCost} onClick={() => setPendingCost(!pendingCost)}>
            {pendingCost ? "Quitar filtro de costo pendiente" : "Solo con costo pendiente"}
          </button>
        )}
        {inventory && pendingCost && hidden && <small>Activa «Ver importes» para completar costos.</small>}
        {(home || inventory || selling) && (
          <>
            {emptyShop ? (
              home ? null : selling ? (
                <section className="panel stack">
                  <h2>Aún no tienes piezas para vender</h2>
                  <p className="muted">Registra tu primera pieza con foto y precio. Después podrás venderla aquí.</p>
                  <button className="button intake-button" onClick={() => go("Agregar pieza")}>
                    Tomar foto de mi primera pieza
                  </button>
                </section>
              ) : (
                <button className="button" onClick={() => go("Agregar pieza")}>
                  Agrega tu primera pieza
                </button>
              )
            ) : !rows.length && !search && !inventory ? (
              <section className="panel stack">
                <h2>No hay piezas disponibles</h2>
                <p className="muted">Tus piezas están vendidas o apartadas. Agrega una nueva para seguir vendiendo y llenar tu catálogo.</p>
                <div className="choices">
                  <button className="button" onClick={() => go("Agregar pieza")}>Agregar pieza</button>
                  <button className="button secondary" onClick={() => go("Inventario")}>Ver inventario</button>
                </div>
              </section>
            ) : !rows.length ? (
              <p>{pendingCost ? "Sin costos pendientes para estos filtros." : "No hay piezas que coincidan."}</p>
            ) : (
              <section className="demo-list">
                {rows.map((p) => (
                  <article key={p.code}>
                    <div className="demo-item">
                      <ProductPhoto src={p.photo} name={p.name} />
                      <div>
                        <span
                          className={
                            "badge " + (p.sale ? "sold" : p.held ? "held" : "")
                          }
                        >
                          {status(p)}
                        </span>
                        <h3>{p.name}</h3>
                        <small>
                          {p.code} · Talla {p.size || "sin indicar"}
                        </small>
                        {p.cost === null && (
                          <small>Costo pendiente · Ganancia incompleta</small>
                        )}
                      </div>
                      <div>
                        <strong>{mx(p.price)}</strong>
                        {status(p) === "Disponible" && (
                          <button
                            className="link-button"
                            aria-label={"Vender " + p.name}
                            onClick={() => go("Registrar venta", p)}
                          >
                            Vender
                          </button>
                        )}
                      </div>
                    </div>
                    {inventory && <DemoCost piece={p} hidden={hidden} {...forms} />}
                    {inventory && !p.sale && !p.held && (
                      <div className="choices">
                        <button
                          type="button"
                          className="link-button"
                          onClick={async () => {
                            try {
                              const qr = await import("qrcode");
                              const link = document.createElement("a");
                              link.href = await qr.toDataURL("demo:" + p.code, {
                                width: 320,
                              });
                              link.download =
                                "demo-" + p.code.slice(1) + ".png";
                              link.click();
                            } catch {
                              setError(
                                "No pudimos generar el QR. Busca por código.",
                              );
                            }
                          }}
                        >
                          Descargar QR
                        </button>
                        <button
                          className="link-button"
                          onClick={() => go("Editar pieza", p)}
                        >
                          Editar
                        </button>
                      </div>
                    )}
                    {inventory && (
                      <ReservationPanel
                        key={p.revision}
                        price={p.price}
                        reservation={p.reservation}
                        entries={p.entries}
                        sold={!!p.sale}
                        hidden={hidden}
                        busy={busy}
                        onOperation={(operation) =>
                          commit({ type: "reserve", piece: p, operation })
                        }
                      />
                    )}
                  </article>
                ))}
              </section>
            )}
            {inventory && (
              <button
                className="link-button"
                onClick={() => {
                  if (
                    confirm(
                      "¿Borrar las piezas y ventas de prueba para empezar sin inventario?",
                    )
                  )
                    void commit("empty");
                }}
              >
                Probar con tienda vacía
              </button>
            )}
          </>
        )}
        {view === "Interesados" && (
          <Interested shop={shop} busy={busy} commit={commit}
            sell={(piece, id, name) => {
              go("Registrar venta", piece);
              setLead({ id, name, from: "Interesados" });
            }} />
        )}
        {view === "Registrar venta" && selected && (
          <>
            {lead && <p className="panel">Venta para <strong>{lead.name}</strong></p>}
            <Sale piece={selected} hidden={hidden} busy={busy}
              cancel={() => go(lead ? lead.from : "Inventario")}
              commit={async change => {
                const saved = await commit(change.type === "sell" && lead ? { ...change, opportunityId: lead.id } : change);
                if (saved && lead?.from === "Recorrido") go("Recorrido");
                return saved;
              }} />
          </>
        )}
        {(view === "Agregar pieza" || view === "Editar pieza") && (
          <Intake key={capture} piece={selected} batch={batch} {...forms} />
        )}
        {view === "Ventas" && (
          <>
            <button className="button" onClick={() => go("Vender")}>
              Vender
            </button>
            <h2>{pendingPayment ? "Cobros pendientes" : "Historial"}</h2>
            {!sales.length && <p>{pendingPayment ? "No hay cobros pendientes." : "Aún no hay ventas."}</p>}
            <section className="demo-list">
              {sales.slice((page - 1) * 20, page * 20).map((p) => (
                <article key={p.code}>
                  <div className="spread">
                    <h3>
                      {p.name} · {p.code}
                    </h3>
                    <strong>{hidden ? "••••" : mx(p.sale!.amount)}</strong>
                  </div>
                  <small>
                    {new Date(p.sale!.date).toLocaleDateString("es-MX", { timeZone: reportZone })} ·{" "}
                    {p.entries?.[0]?.action === "pay"
                      ? "Apartado · Último abono en "
                      : ""}
                    {p.sale!.method}
                  </small>
                  {!hidden && (
                    <p>
                      Ganancia bruta ·{" "}
                      {p.cost === null
                        ? "Incompleta · Costo pendiente"
                        : mx(p.sale!.amount - p.cost)}
                    </p>
                  )}
                  <DemoCost piece={p} hidden={hidden} {...forms} />
                  {demoBalance(p).due > 0 && <strong>Por confirmar · {hidden ? "••••" : mx(demoBalance(p).due)}</strong>}
                  <DemoReceipts key={p.revision} piece={p} hidden={hidden} {...forms} />
                </article>
              ))}
            </section>
            {pages > 1 && <div className="pagination">
              <button className="button secondary" disabled={page === 1} onClick={() => { setHistoryPage(page - 1); window.scrollTo(0, 0); }}>Anterior</button>
              <span>{page} de {pages}</span>
              <button className="button secondary" disabled={page === pages} onClick={() => { setHistoryPage(page + 1); window.scrollTo(0, 0); }}>Siguiente</button>
            </div>}
          </>
        )}
        {view === "Catálogo" && (
          <>
            <p>Vista del cliente · Solo visible en esta prueba</p>
            {!available.length && <p>No hay piezas disponibles.</p>}
            <section className="showcase">
              {available.map((p) => (
                <article key={p.code}>
                  <ProductPhoto src={p.photo} name={p.name} />
                  <h3>{p.name}</h3>
                  <small>
                    {p.code} · Talla {p.size || "sin indicar"}
                  </small>
                  <p>{p.description}</p>
                  <strong>{mx(p.price)}</strong>
                  <ProductShare
                    demoPhoto={p.photo}
                    listing={listingText({
                      name: p.name,
                      description: p.description,
                      condition: p.size ? "Talla " + p.size : "",
                      reference: p.code,
                      priceCents: p.price,
                    })}
                  />
                </article>
              ))}
            </section>
          </>
        )}
      </main>
      <nav aria-label="Tienda de prueba">
        {tabs.map((t) => (
          <button
            key={t}
            disabled={busy}
            aria-current={view === t ? "page" : undefined}
            onClick={() => {
              if (view !== t) go(t);
            }}
          >
            {t}
          </button>
        ))}
      </nav>
    </div>
  );
}
