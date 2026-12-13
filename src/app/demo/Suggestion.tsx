import { useEffect, useState } from "react";
import { z } from "zod";

type LocalModel = {
  availability: (options: object) => Promise<string>;
  create: (
    options: object,
  ) => Promise<{
    prompt: (messages: object[], options: object) => Promise<string>;
    destroy: () => void;
  }>;
};
const suggestion = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().min(1).max(1200),
});

// Solo modelos ya disponibles en el dispositivo. La foto nunca sale de la demo.
export function Suggestion({
  photo,
  apply,
}: {
  photo: string;
  apply: (name: string, description: string) => void;
}) {
  const [message, setMessage] = useState(
    "Buscando sugerencias locales… Puedes escribir mientras tanto.",
  );
  const [result, setResult] = useState<z.infer<typeof suggestion>>();
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const timer = setTimeout(() => {
      controller.abort();
      setMessage("La sugerencia tardó demasiado. Continúa manualmente.");
    }, 8000);
    async function suggest() {
      const model = (window as Window & { LanguageModel?: LocalModel })
        .LanguageModel;
      const options = {
        expectedInputs: [
          { type: "text", languages: ["es"] },
          { type: "image" },
        ],
        expectedOutputs: [{ type: "text", languages: ["es"] }],
      };
      if (
        !model ||
        (await model.availability(options)) !== "available" ||
        signal.aborted
      )
        throw new Error();
      const session = await model.create({ ...options, signal });
      try {
        const image = new Image();
        image.src = photo;
        await image.decode();
        const text = await session.prompt(
          [
            {
              role: "user",
              content: [
                {
                  type: "text",
                  value:
                    "Describe la prenda visible sin inventar talla, marca ni estado. Devuelve solo JSON con campos name y description en español.",
                },
                { type: "image", value: image },
              ],
            },
          ],
          { signal },
        );
        const data = suggestion.parse(JSON.parse(text));
        if (!signal.aborted) {
          setResult(data);
          setMessage("Revisa la sugerencia de IA antes de usarla.");
        }
      } finally {
        session.destroy();
      }
    }
    suggest()
      .catch(() => {
        if (!signal.aborted)
          setMessage("IA local no disponible. Escribe los datos manualmente.");
      })
      .finally(() => clearTimeout(timer));
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [photo]);
  return (
    <div role="status">
      <small>{message}</small>
      {result && (
        <>
          <h3>{result.name}</h3>
          <p>{result.description}</p>
          <button
            type="button"
            className="link-button"
            onClick={() => apply(result.name, result.description)}
          >
            Usar sugerencia y editar
          </button>
        </>
      )}
    </div>
  );
}
