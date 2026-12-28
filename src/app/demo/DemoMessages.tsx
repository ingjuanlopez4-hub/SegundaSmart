import Image from "next/image";
import { useState } from "react";
import { fits, initialChat, photoKeys, questions, quota, replyText, samples, suggestReply, usedBytes, type Chat, type ChatChange } from "@/lib/demo-chat";

type Props = { pieces: Parameters<typeof suggestReply>[1]; chat?: Chat; busy: boolean; commit: (change: ChatChange) => Promise<boolean> };

export function DemoMessages({ pieces, chat = initialChat(), busy, commit }: Props) {
  const [draft, setDraft] = useState("");
  const [failed, setFailed] = useState<string[]>([]);
  const [question, setQuestion] = useState(questions[0]);
  const [notices, setNotices] = useState<string[] | null>(null);
  const used = usedBytes(chat);
  const limit = quota(chat);
  const full = photoKeys.some(key => !chat.photos.includes(key) && !fits(chat, key));

  return <section className="stack demo-chat" aria-label="Conversación con Luz">
    <div className="spread">
      <h2>Luz</h2>
      <span className="badge">WhatsApp simulado</span>
    </div>
    <p className="muted">Prueba con fotos de ejemplo. Las respuestas se guardan solo en este navegador.</p>
    <div className="panel stack">
      <div className="spread"><strong>Espacio para fotos</strong>
        <span>{Math.ceil(used / 1024)} de {limit / 1024} KiB</span></div>
      <progress aria-label="Espacio de prueba usado" value={used} max={limit} />
      {full && <>
        <p role="status">No hay espacio para la otra foto. El mensaje se conserva.</p>
        <button className="button secondary" disabled={busy} onClick={() => commit({ type: "message", action: "expand" })}>
          Ampliar cuota de prueba
        </button>
      </>}
    </div>
    <ol aria-label="Historial de mensajes">
      {photoKeys.map(key => <li key={key}>
        <p>{samples[key].caption}</p>
        {chat.photos.includes(key) ? failed.includes(key) ?
          <button className="link-button" onClick={() => setFailed(failed.filter(item => item !== key))}>Volver a cargar imagen</button>
          : <a href={`/demo/${key}.webp`} target="_blank" rel="noopener noreferrer">
            <Image unoptimized src={`/demo/${key}.webp`} alt={samples[key].name} width={200} height={200}
              onError={() => setFailed(prev => [...prev, key])} />
          </a>
          : fits(chat, key) ?
            <button className="button secondary" disabled={busy} onClick={() => commit({ type: "message", action: "recover", photo: key })}>
              Reintentar foto
            </button> : <small>Foto pendiente por falta de espacio.</small>}
      </li>)}
      <li>¿Puedo pasar hoy por las dos?</li>
      {chat.replies.map((reply, index) => <li className="demo-reply" key={index}>
        <small>Tu respuesta · Simulada</small><p>{reply}</p>
      </li>)}
    </ol>
    <div className="panel stack">
      <label className="field">Luz pregunta
        <select value={question} onChange={e => { setQuestion(e.target.value); setNotices(null); }}>
          {questions.map(text => <option key={text}>{text}</option>)}
        </select>
      </label>
      <button type="button" className="button secondary" disabled={busy} onClick={() => {
        if (draft.trim() && !window.confirm("¿Reemplazar lo que escribiste?")) return;
        const reply = suggestReply(question, pieces);
        setDraft(reply.body);
        setNotices(reply.notices);
      }}>Sugerir respuesta</button>
      <div role="status">{notices && <p>Revisa la sugerencia antes de enviarla. {notices.join(" ")}</p>}</div>
      <small className="muted">Usa el precio y la disponibilidad de tus piezas de prueba. Vende o aparta una y vuelve a pedirla.</small>
    </div>
    <form className="stack" onSubmit={async event => {
      event.preventDefault();
      if (await commit({ type: "message", action: "reply", body: draft })) {
        setDraft("");
        setNotices(null);
      }
    }}>
      <label className="field">Tu respuesta
        <textarea required disabled={busy} maxLength={4000} rows={2} value={draft} onChange={e => setDraft(e.target.value)} />
      </label>
      <button className="button" disabled={busy || !replyText.safeParse(draft).success}>Simular respuesta</button>
    </form>
    <button className="link-button" disabled={busy} onClick={async () => {
      if (window.confirm("¿Restaurar solo esta conversación de ejemplo?") && await commit({ type: "message", action: "restart" })) {
        setFailed([]);
        setDraft("");
        setNotices(null);
        window.scrollTo(0, 0);
      }
    }}>Reiniciar conversación</button>
  </section>;
}
