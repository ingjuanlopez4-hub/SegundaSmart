/**
 * Importe privado: se oculta cuando el dispositivo activa «Ocultar importes».
 * El ocultamiento es por CSS (atributo data-importes en <html>), así que sirve
 * en componentes de servidor y de cliente sin parpadeo al cargar.
 */
export function PrivateAmount({ children }: { children: React.ReactNode }) {
  return <span className="private-amount">
    <span className="amount-value">{children}</span>
    <span className="amount-mask"><span aria-hidden="true">••••</span><span className="sr-only">Importe oculto</span></span>
  </span>;
}
