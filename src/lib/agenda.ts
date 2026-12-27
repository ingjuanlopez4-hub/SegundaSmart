// Sin dependencias de servidor: la lista de clientes agrupa en el navegador.
type Scheduled = { followUp: { dueOn: string } | null };

/** Último contacto con la persona. Vincular apartados o ventas no es un contacto. */
export function lastContact(row: { createdAt: Date; events: { status: string; createdAt: Date }[] }) {
  return row.events.find(event => event.status !== "Apartado vinculado" && event.status !== "Ganada")?.createdAt ?? row.createdAt;
}

/** Agrupa pendientes ya elegibles. Las fechas AAAA-MM-DD se comparan como texto. */
export function groupAgenda<T extends Scheduled>(rows: T[], today: string) {
  const dated = rows.filter(row => row.followUp)
    .sort((a, b) => a.followUp!.dueOn.localeCompare(b.followUp!.dueOn));
  return [
    { title: "Vencidos", rows: dated.filter(row => row.followUp!.dueOn < today) },
    { title: "Hoy", rows: dated.filter(row => row.followUp!.dueOn === today) },
    { title: "Próximos", rows: dated.filter(row => row.followUp!.dueOn > today) },
    { title: "Sin fecha", rows: rows.filter(row => !row.followUp) },
  ].filter(group => group.rows.length > 0);
}
