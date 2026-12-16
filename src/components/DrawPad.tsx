import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";

const W = 360;
const H = 540;
const SWATCHES = [
  "#1e1a18",
  "#f4efe6",
  "#8a1c1c",
  "#d9822b",
  "#e8c547",
  "#3f7d3a",
  "#2f5f9f",
  "#6a3f8a",
  "#d9a47c",
  "#7a4e2a",
  "#9aa0a8",
];

export interface DrawPadHandle {
  /** Dibujo recortado a lo pintado (PNG con fondo transparente), o null si está vacío. */
  snapshot: () => HTMLCanvasElement | null;
  clear: () => void;
}

/** Lienzo para dibujar la mini. El borde de abajo es donde apoya en la base. */
const DrawPad = forwardRef<
  DrawPadHandle,
  { initial?: string; onChange: () => void }
>(function DrawPad({ initial, onChange }, ref) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const undo = useRef<ImageData[]>([]);
  const last = useRef<[number, number] | null>(null);
  const [tool, setTool] = useState<"pincel" | "goma">("pincel");
  const [color, setColor] = useState("#1e1a18");
  const [size, setSize] = useState(8);
  const [steps, setSteps] = useState(0);

  const ctx = () =>
    canvas.current!.getContext("2d", { willReadFrequently: true })!;

  useEffect(() => {
    if (!initial) return;
    const img = new Image();
    img.onload = () => {
      // Se encaja abajo y centrado, como queda sobre la base
      const k = Math.min(W / img.width, H / img.height);
      const w = img.width * k,
        h = img.height * k;
      ctx().drawImage(img, (W - w) / 2, H - h, w, h);
    };
    img.src = initial;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const remember = () => {
    undo.current.push(ctx().getImageData(0, 0, W, H));
    if (undo.current.length > 25) undo.current.shift();
    setSteps(undo.current.length);
  };
  const clear = () => {
    remember();
    ctx().clearRect(0, 0, W, H);
    onChange();
  };

  useImperativeHandle(ref, () => ({
    clear: () => ctx().clearRect(0, 0, W, H),
    snapshot: () => {
      const { data } = ctx().getImageData(0, 0, W, H);
      let x0 = W,
        y0 = H,
        x1 = -1,
        y1 = -1;
      for (let y = 0; y < H; y++)
        for (let x = 0; x < W; x++)
          if (data[(y * W + x) * 4 + 3] > 20) {
            if (x < x0) x0 = x;
            if (x > x1) x1 = x;
            if (y < y0) y0 = y;
            if (y > y1) y1 = y;
          }
      if (x1 < 0) return null;
      const out = document.createElement("canvas");
      out.width = x1 - x0 + 3;
      out.height = y1 - y0 + 3;
      out
        .getContext("2d")!
        .drawImage(
          canvas.current!,
          x0 - 1,
          y0 - 1,
          out.width,
          out.height,
          0,
          0,
          out.width,
          out.height,
        );
      return out;
    },
  }));

  const at = (e: React.PointerEvent<HTMLCanvasElement>): [number, number] => {
    const r = e.currentTarget.getBoundingClientRect();
    return [
      ((e.clientX - r.left) / r.width) * W,
      ((e.clientY - r.top) / r.height) * H,
    ];
  };
  const stroke = (from: [number, number], to: [number, number]) => {
    const g = ctx();
    g.globalCompositeOperation =
      tool === "goma" ? "destination-out" : "source-over";
    g.strokeStyle = color;
    g.fillStyle = color;
    g.lineWidth = size;
    g.lineCap = g.lineJoin = "round";
    g.beginPath();
    g.moveTo(...from);
    g.lineTo(...to);
    g.stroke();
  };

  const upload = (f?: File) => {
    if (!f) return;
    const img = new Image();
    img.onload = () => {
      remember();
      const k = Math.min(W / img.width, H / img.height);
      const w = img.width * k,
        h = img.height * k;
      const g = ctx();
      g.globalCompositeOperation = "source-over";
      g.drawImage(img, (W - w) / 2, H - h, w, h);
      URL.revokeObjectURL(img.src);
      onChange();
    };
    img.src = URL.createObjectURL(f);
  };

  return (
    <div className="draw-pad">
      <div className="draw-tools">
        <div className="look-seg" role="group" aria-label="Herramienta">
          <button
            type="button"
            className={tool === "pincel" ? "on" : ""}
            onClick={() => setTool("pincel")}
          >
            Pincel
          </button>
          <button
            type="button"
            className={tool === "goma" ? "on" : ""}
            onClick={() => setTool("goma")}
          >
            Goma
          </button>
        </div>
        <label className="draw-size">
          Grosor
          <input
            type="range"
            min={2}
            max={48}
            value={size}
            onChange={(e) => setSize(Number(e.target.value))}
          />
        </label>
        <input
          type="color"
          value={color}
          onChange={(e) => {
            setColor(e.target.value);
            setTool("pincel");
          }}
          aria-label="Color"
        />
        <div className="draw-swatches">
          {SWATCHES.map((s) => (
            <button
              type="button"
              key={s}
              style={{ background: s }}
              className={s === color && tool === "pincel" ? "on" : ""}
              aria-label={`Color ${s}`}
              onClick={() => {
                setColor(s);
                setTool("pincel");
              }}
            />
          ))}
        </div>
      </div>
      <div className="draw-canvas">
        <canvas
          ref={canvas}
          width={W}
          height={H}
          aria-label="Lienzo de la mini"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            remember();
            const p = at(e);
            last.current = p;
            stroke(p, [p[0] + 0.01, p[1]]);
          }}
          onPointerMove={(e) => {
            if (!last.current) return;
            const p = at(e);
            stroke(last.current, p);
            last.current = p;
          }}
          onPointerUp={() => {
            if (!last.current) return;
            last.current = null;
            onChange();
          }}
          onPointerCancel={() => (last.current = null)}
        />
        <span className="draw-floor">Base</span>
      </div>
      <div className="row gap wrap">
        <button
          type="button"
          className="btn small"
          disabled={!steps}
          onClick={() => {
            const prev = undo.current.pop();
            setSteps(undo.current.length);
            if (prev) {
              ctx().putImageData(prev, 0, 0);
              onChange();
            }
          }}
        >
          Deshacer
        </button>
        <button type="button" className="btn small" onClick={clear}>
          Borrar todo
        </button>
        <label className="btn small">
          Subir imagen
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            hidden
            onChange={(e) => {
              upload(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </label>
      </div>
      <p className="muted small">
        Lo que dibujes queda de pie sobre la base y siempre mira a la cámara. Lo
        transparente no se ve.
      </p>
    </div>
  );
});

export default DrawPad;
