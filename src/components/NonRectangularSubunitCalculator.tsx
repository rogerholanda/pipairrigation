import { useEffect, useState } from "react";
import { AlertTriangle, Droplets, Printer } from "lucide-react";
import { br, printReport } from "@/lib/printReport";
import {
  calculateNonRectangular,
  NonRectangularInputs,
  NonRectangularResults,
  Orientation,
  SubareaInput,
} from "./nonrectangular/calculations";

const TERTIARY_DIAMETERS = ["26.9", "35.7", "48.1", "72.5", "97.6"];
const LATERAL_DIAMETERS = ["13", "13.6", "16", "20"];
const CONNECTIONS = ["3.8", "5.0", "7.6"];
const CONNECTION_CAPTION: Record<string, string> = { "3.8": "Pequena", "5.0": "Padrão", "7.6": "Grande" };
const ROUGHNESS_OPTIONS = ["0.008116", "0.003334"];
const ROUGHNESS_MATERIAL: Record<string, string> = { "0.008116": "PEBD", "0.003334": "PVC" };
const IDS = ["AB", "BC", "CD", "DE"] as const;
const STORAGE_KEY = "subunidade-nao-retangular-inputs-v1";

const emptySubarea = (): SubareaInput => ({
  shape: "Retangular",
  length: "",
  lateralLength: "",
  sectionLength: "",
  diameter: "48.1",
});

const defaultInputs = (): NonRectangularInputs => ({
  subareaCount: "2",
  tertiaryLength: "",
  lateralSpacing: "",
  emitterSpacing: "",
  emitterFlow: "",
  emittersPerPlant: "",
  temperature: "20",
  tertiaryMaterial: "PEBD",
  tertiaryRoughness: "0.008116",
  nominalPressure: "",
  maxLateralLength: "",
  firstEmitterDistance: "",
  lateralDiameter: "20",
  lateralRoughness: "0.008116",
  connection: "5.0",
  tertiaryOrientation: "nivel",
  tertiarySlope: "",
  lateralOrientation: "nivel",
  lateralSlope: "",
  subareas: [emptySubarea(), emptySubarea(), emptySubarea(), emptySubarea()],
});

function loadInputs(): NonRectangularInputs {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return defaultInputs();
    const parsed = JSON.parse(saved) as Partial<NonRectangularInputs>;
    const defaults = defaultInputs();
    return {
      ...defaults,
      ...parsed,
      subareas: defaults.subareas.map((area, index) => ({ ...area, ...parsed.subareas?.[index] })),
    };
  } catch {
    return defaultInputs();
  }
}

const fmt = (value: number, decimals = 2) => value.toLocaleString("pt-BR", {
  minimumFractionDigits: decimals,
  maximumFractionDigits: decimals,
});

const orientationLabel = (orientation: Orientation) => ({
  nivel: "Em nível",
  aclive: "Aclive",
  declive: "Declive",
}[orientation]);

export default function NonRectangularSubunitCalculator() {
  const [activeTab, setActiveTab] = useState<"gerais" | "subareas" | "calculos">("gerais");
  const [inputs, setInputs] = useState<NonRectangularInputs>(loadInputs);
  const [results, setResults] = useState<NonRectangularResults | null>(null);
  const [error, setError] = useState("");
  const [customRoughness, setCustomRoughness] = useState(false);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(inputs));
  }, [inputs]);

  function update<K extends keyof NonRectangularInputs>(key: K, value: NonRectangularInputs[K]) {
    setInputs(prev => ({ ...prev, [key]: value }));
  }

  const updateSubarea = (index: number, key: keyof SubareaInput, value: string) => {
    setInputs(prev => ({
      ...prev,
      subareas: prev.subareas.map((area, i) => i === index ? { ...area, [key]: value } : area),
    }));
  };

  const calculate = () => {
    setError("");
    try {
      const calculated = calculateNonRectangular(inputs);
      setResults(calculated);
      setActiveTab("calculos");
    } catch (caught) {
      setResults(null);
      setError(caught instanceof Error ? caught.message : "Verifique se os dados estão corretos.");
    }
  };

  const handlePrint = () => {
    if (!results) {
      alert("Calcule primeiro para gerar o relatório.");
      return;
    }
    const count = Number(inputs.subareaCount);
    printReport({
      calculator: "Subunidade de Irrigação Não Retangular",
      subtitle: "Dimensionamento de subunidade com subáreas retangulares e/ou trapezoidais",
      sections: [
        {
          title: "1. Dados Gerais do Projeto",
          rows: [
            { label: "Quantidade de subáreas", value: inputs.subareaCount },
            { label: "Comprimento da terciária", value: br(inputs.tertiaryLength, "m") },
            { label: "Espaçamento entre laterais", value: br(inputs.lateralSpacing, "m") },
            { label: "Material da tubulação", value: inputs.tertiaryMaterial },
            { label: "Rugosidade absoluta da terciária", value: br(inputs.tertiaryRoughness, "mm") },
            { label: "Orientação da terciária", value: orientationLabel(inputs.tertiaryOrientation) },
            { label: "Desnível da terciária", value: br(inputs.tertiaryOrientation === "nivel" ? "0" : inputs.tertiarySlope, "m") },
            { label: "Espaçamento entre emissores", value: br(inputs.emitterSpacing, "m") },
            { label: "Nº de emissores por planta", value: br(inputs.emittersPerPlant) },
            { label: "Comprimento da maior lateral", value: br(inputs.maxLateralLength, "m") },
            { label: "Diâmetro interno das laterais", value: br(inputs.lateralDiameter, "mm") },
            { label: "Rugosidade absoluta da lateral", value: br(inputs.lateralRoughness, "mm") },
            { label: "Orientação das laterais", value: orientationLabel(inputs.lateralOrientation) },
            { label: "Desnível das laterais", value: br(inputs.lateralOrientation === "nivel" ? "0" : inputs.lateralSlope, "m") },
            { label: "Vazão do emissor", value: br(inputs.emitterFlow, "L/h") },
            { label: "Distância do 1º emissor à terciária", value: br(inputs.firstEmitterDistance, "m") },
            { label: "Pressão nominal", value: br(inputs.nominalPressure, "m.c.a.") },
            { label: "Tipo de conexão emissor/lateral", value: br(inputs.connection, "mm") },
            { label: "Temperatura da água", value: br(inputs.temperature, "°C") },
          ],
        },
        ...inputs.subareas.slice(0, count).map((area, index) => ({
          title: `${index + 2}. Dados do Trecho ${IDS[index]}`,
          rows: [
            { label: "Formato da subárea", value: area.shape },
            { label: "Diâmetro do tubo", value: br(area.diameter, "mm") },
            {
              label: area.shape === "Retangular" ? "Comprimento do trecho" : "Comprimento da 1ª lateral",
              value: br(area.length, "m"),
            },
            {
              label: area.shape === "Retangular" ? "Comprimento da lateral" : "Comprimento da última lateral",
              value: br(area.lateralLength, "m"),
            },
            ...(area.shape === "Trapezoidal"
              ? [{ label: `Comprimento do trecho ${IDS[index]}`, value: br(area.sectionLength, "m") }]
              : []),
          ],
        })),
        ...results.subareas.map((area, index) => ({
          title: `${count + 2 + index}. Resultados do Trecho ${area.id}`,
          rows: [
            ...(area.shape === "Trapezoidal"
              ? [
                  { label: "Vazão na 1ª lateral", value: `${fmt(area.firstLateralFlow, 1)} L/h` },
                  { label: "Vazão na última lateral", value: `${fmt(area.lastLateralFlow ?? 0, 1)} L/h` },
                ]
              : []),
            { label: "Vazão média por lateral", value: `${fmt(area.averageLateralFlow)} L/h` },
            { label: "Vazão da subárea", value: `${fmt(area.subareaFlow)} L/h` },
            { label: "Vazão no início do trecho", value: `${fmt(area.inletFlow)} L/h` },
            { label: "Decréscimo da carga de pressão", value: `${fmt(area.headLoss, 3)} m` },
          ],
        })),
        {
          title: "Resultados Gerais",
          highlightLast: true,
          rows: [
            { label: "Vazão total no início da terciária", value: `${fmt(results.totalInletFlow)} L/h` },
            { label: "Decréscimo da carga de pressão na terciária", value: `${fmt(results.tertiaryHeadLoss)} m` },
            { label: "Hf na lateral", value: `${fmt(results.lateralHeadLoss)} m` },
            { label: "Velocidade da água na lateral", value: `${fmt(results.lateralVelocity)} m/s` },
            { label: "Carga de pressão no início da lateral crítica", value: `${fmt(results.lateralInletPressure)} m` },
            { label: "Carga de pressão no início da terciária", value: `${fmt(results.tertiaryInletPressure)} m` },
          ],
        },
      ],
    });
  };

  const calculationButtons = (
    <div className="flex gap-2 max-w-md mx-auto">
      <button
        onClick={calculate}
        className="flex-1 gradient-primary text-primary-foreground font-semibold py-3 rounded-xl font-body flex items-center justify-center gap-2 shadow-md hover:opacity-90 transition-opacity uppercase tracking-wider text-sm"
      >
        <Droplets size={18} /> Calcular
      </button>
      <button
        onClick={handlePrint}
        className="px-4 py-3 rounded-xl border border-border bg-muted text-foreground font-semibold font-body flex items-center justify-center hover:border-primary hover:text-primary transition-colors"
        title="Imprimir / Salvar PDF"
      >
        <Printer size={16} />
      </button>
    </div>
  );

  const errorMessage = error && (
    <div className="bg-destructive/10 text-destructive text-sm px-4 py-2 rounded-lg font-body flex items-center gap-2">
      <AlertTriangle size={16} /> {error}
    </div>
  );

  return (
    <div>
      <div className="flex border-b border-border">
        {[
          { key: "gerais" as const, label: "Dados Gerais do Projeto" },
          { key: "subareas" as const, label: "Dados das Subáreas" },
          { key: "calculos" as const, label: "Cálculos" },
        ].map(tab => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={`flex-1 px-1 py-2.5 text-[10px] sm:text-xs font-semibold font-body transition-colors border-b-2 ${
              activeTab === tab.key
                ? "border-primary text-primary"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === "gerais" && (
        <div className="p-5 space-y-5">
          <Section title="Configuração da Subunidade">
            <div className="max-w-xs">
              <SelectInput
                label="Quantidade de Subáreas"
                value={inputs.subareaCount}
                onChange={value => update("subareaCount", value)}
                options={["2", "3", "4"].map(value => ({ value, label: value }))}
              />
            </div>
          </Section>

          <Section title="Dados da Terciária">
            <div className="grid grid-cols-2 gap-4">
              <NumInput label="Comprimento da Terciária (m)" value={inputs.tertiaryLength} onChange={value => update("tertiaryLength", value)} />
              <NumInput label="Espaçamento entre laterais (m)" value={inputs.lateralSpacing} onChange={value => update("lateralSpacing", value)} />
              <SelectInput
                label="Material da Tubulação"
                value={inputs.tertiaryMaterial}
                onChange={value => setInputs(prev => ({
                  ...prev,
                  tertiaryMaterial: value,
                  tertiaryRoughness: customRoughness ? prev.tertiaryRoughness : value === "PEBD" ? "0.008116" : "0.003334",
                }))}
                options={[{ value: "PEBD", label: "PEBD" }, { value: "PVC", label: "PVC" }]}
              />
              <RugInput
                value={inputs.tertiaryRoughness}
                custom={customRoughness}
                onChange={value => update("tertiaryRoughness", value)}
                onToggle={() => {
                  setCustomRoughness(prev => !prev);
                  if (customRoughness) update("tertiaryRoughness", inputs.tertiaryMaterial === "PEBD" ? "0.008116" : "0.003334");
                }}
              />
            </div>
            <OrientationRow value={inputs.tertiaryOrientation} onChange={value => update("tertiaryOrientation", value)} />
            <div className="mt-4 max-w-[calc(50%-0.5rem)]">
              <NumInput label="Desnível da Terciária (m)" value={inputs.tertiaryOrientation === "nivel" ? "" : inputs.tertiarySlope} onChange={value => update("tertiarySlope", value)} disabled={inputs.tertiaryOrientation === "nivel"} />
            </div>
          </Section>

          <Section title="Dados da Lateral">
            <div className="grid grid-cols-2 gap-4">
              <NumInput label="Espaçamento entre emissores (m)" value={inputs.emitterSpacing} onChange={value => update("emitterSpacing", value)} />
              <NumInput label="Nº de emissores/planta" value={inputs.emittersPerPlant} onChange={value => update("emittersPerPlant", value)} />
              <NumInput label="Comp. da maior lateral na subunidade (m)" value={inputs.maxLateralLength} onChange={value => update("maxLateralLength", value)} />
              <SelectInput label="Diâmetro interno das laterais (mm)" value={inputs.lateralDiameter} onChange={value => update("lateralDiameter", value)} editable options={LATERAL_DIAMETERS.map(value => ({ value, label: `${value} mm` }))} />
              <SelectInput className="col-span-2 sm:col-span-1" label="Rugosidade absoluta (mm)" value={inputs.lateralRoughness} onChange={value => update("lateralRoughness", value)} editable options={ROUGHNESS_OPTIONS.map(value => ({ value, label: value }))} tag={ROUGHNESS_MATERIAL[inputs.lateralRoughness] ?? ""} />
            </div>
            <OrientationRow value={inputs.lateralOrientation} onChange={value => update("lateralOrientation", value)} />
            <div className="mt-4 max-w-[calc(50%-0.5rem)]">
              <NumInput label="Desnível da Lateral (m)" value={inputs.lateralOrientation === "nivel" ? "" : inputs.lateralSlope} onChange={value => update("lateralSlope", value)} disabled={inputs.lateralOrientation === "nivel"} />
            </div>
          </Section>

          <Section title="Dados do Emissor">
            <div className="grid grid-cols-2 gap-4">
              <NumInput label="Vazão do emissor (L/h)" value={inputs.emitterFlow} onChange={value => update("emitterFlow", value)} />
              <NumInput label="Distância do 1º emissor à terciária (m)" value={inputs.firstEmitterDistance} onChange={value => update("firstEmitterDistance", value)} />
              <NumInput label="Pressão nominal (m.c.a.)" value={inputs.nominalPressure} onChange={value => update("nominalPressure", value)} />
              <SelectInput label="Tipo de conexão emissor/lateral" value={inputs.connection} onChange={value => update("connection", value)} editable options={CONNECTIONS.map(value => ({ value, label: `${value} mm` }))} caption={CONNECTION_CAPTION[inputs.connection] ?? ""} />
              <NumInput label="Temperatura da água (°C)" value={inputs.temperature} onChange={value => update("temperature", value)} />
            </div>
          </Section>
        </div>
      )}

      {activeTab === "subareas" && (
        <div className="p-5 space-y-5">
          {inputs.subareas.slice(0, Number(inputs.subareaCount)).map((area, index) => {
            const id = IDS[index];
            const ordinal = ["primeiro", "segundo", "terceiro", "quarto"][index];
            return (
              <Section key={id} title={`Dados do ${ordinal} trecho da terciária (${id})`}>
                <div className="grid grid-cols-2 gap-4">
                  <SelectInput
                    label="Formato da subárea"
                    value={area.shape}
                    onChange={value => updateSubarea(index, "shape", value)}
                    options={[{ value: "Retangular", label: "Retangular" }, { value: "Trapezoidal", label: "Trapezoidal" }]}
                  />
                  <SelectInput
                    label="Diâmetro do Tubo (mm)"
                    value={area.diameter}
                    onChange={value => updateSubarea(index, "diameter", value)}
                    editable
                    options={TERTIARY_DIAMETERS.map(value => ({ value, label: `${value} mm` }))}
                  />
                  <NumInput
                    label={area.shape === "Retangular" ? `Comprimento do Trecho ${id} (m)` : "Comprimento da 1ª lateral (m)"}
                    value={area.length}
                    onChange={value => updateSubarea(index, "length", value)}
                  />
                  <NumInput
                    label={area.shape === "Retangular" ? "Comprimento da lateral (m)" : "Comprimento da última lateral (m)"}
                    value={area.lateralLength}
                    onChange={value => updateSubarea(index, "lateralLength", value)}
                  />
                  {area.shape === "Trapezoidal" && (
                    <NumInput label={`Comprimento do Trecho ${id} (m)`} value={area.sectionLength} onChange={value => updateSubarea(index, "sectionLength", value)} />
                  )}
                </div>
              </Section>
            );
          })}
          {errorMessage}
          {calculationButtons}
        </div>
      )}

      {activeTab === "calculos" && (
        <div className="p-5 space-y-5">
          {calculationButtons}
          {errorMessage}
          {!results ? (
            <p className="text-sm text-muted-foreground font-body text-center py-8">
              Preencha os dados do projeto e das subáreas e clique em Calcular.
            </p>
          ) : (
            <>
              {results.subareas.map((area, index) => (
                <Section key={area.id} title={`Para o ${["primeiro", "segundo", "terceiro", "quarto"][index]} trecho da Terciária (${area.id})`}>
                  <div className="grid grid-cols-2 gap-3">
                    {area.shape === "Trapezoidal" && (
                      <>
                        <ResCard label="Vazão na 1ª lateral (L/h)" value={fmt(area.firstLateralFlow, 1)} />
                        <ResCard label="Vazão na última lateral (L/h)" value={fmt(area.lastLateralFlow ?? 0, 1)} />
                      </>
                    )}
                    <ResCard label={`Vazão${area.shape === "Trapezoidal" ? " média" : ""}/Lateral do trecho ${area.id} (L/h)`} value={fmt(area.averageLateralFlow)} />
                    <ResCard label="Vazão da subárea (L/h)" value={fmt(area.subareaFlow)} />
                    <ResCard label="Vazão no início (L/h)" value={fmt(area.inletFlow)} />
                    <ResCard label="Decréscimo da carga de pressão (m)" value={fmt(area.headLoss, 3)} highlight />
                  </div>
                </Section>
              ))}

              <Section title="Resultados Gerais">
                <div className="grid grid-cols-2 gap-3">
                  <ResCard label="Decréscimo da Carga de Pressão na Terciária (m)" value={fmt(results.tertiaryHeadLoss)} highlight />
                  <ResCard label="Hf na Lateral (m)" value={fmt(results.lateralHeadLoss)} highlight />
                  <ResCard label="Carga de Pressão no início da Terciária (m)" value={fmt(results.tertiaryInletPressure)} />
                  <ResCard label="Vel. da água na Lateral (m/s)" value={fmt(results.lateralVelocity)} />
                  <ResCard label="Carga de Pressão no início da lateral crítica (m)" value={fmt(results.lateralInletPressure)} />
                </div>
              </Section>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="rounded-xl border border-border p-4 pt-3">
      <legend className="text-xs font-semibold uppercase tracking-wider text-muted-foreground font-body px-2">{title}</legend>
      {children}
    </fieldset>
  );
}

function NumInput({ label, value, onChange, disabled }: { label: string; value: string; onChange: (value: string) => void; disabled?: boolean }) {
  return (
    <div>
      <label className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1.5 font-body">{label}</label>
      <input
        type="number"
        value={value}
        onChange={event => onChange(event.target.value)}
        disabled={disabled}
        className={`w-full px-3 py-2 rounded-lg border text-sm font-body bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 no-spinner ${disabled ? "opacity-50 cursor-not-allowed" : ""}`}
        style={{ borderColor: "hsl(var(--border))" }}
      />
    </div>
  );
}

function SelectInput({ label, value, onChange, options, editable = false, caption = "", tag = "", className = "" }: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  editable?: boolean;
  caption?: string;
  tag?: string;
  className?: string;
}) {
  const [editing, setEditing] = useState(false);
  return (
    <div className={className}>
      <label className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1.5 font-body">{label}</label>
      <div className="flex gap-2">
        {editable && editing ? (
          <input
            type="text"
            value={value}
            onChange={event => onChange(event.target.value)}
            autoFocus
            className="flex-1 min-w-0 px-3 py-2 rounded-lg border text-sm font-body bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 no-spinner"
            style={{ borderColor: "hsl(var(--border))" }}
          />
        ) : (
          <select
            value={options.some(option => option.value === value) ? value : ""}
            onChange={event => onChange(event.target.value)}
            className="flex-1 min-w-0 px-3 py-2 rounded-lg border text-sm font-body bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
            style={{ borderColor: "hsl(var(--border))" }}
          >
            {!options.some(option => option.value === value) && <option value="" disabled>{value || "Selecione..."}</option>}
            {options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        )}
        {editable && (
          <button
            type="button"
            onClick={() => setEditing(prev => !prev)}
            className={`px-3 py-2 rounded-lg border text-xs font-semibold font-body transition-all ${editing ? "gradient-primary text-primary-foreground border-transparent" : "bg-muted text-muted-foreground border-border hover:border-primary"}`}
            title={editing ? "Usar valores predefinidos" : "Digitar valor personalizado"}
          >
            {editing ? "Lista" : "✏️"}
          </button>
        )}
        {tag && <span className="self-center shrink-0 text-xs font-semibold text-primary font-body">{tag}</span>}
      </div>
      {caption && <p className="mt-1 text-xs font-medium text-muted-foreground font-body">{caption}</p>}
    </div>
  );
}

function RugInput({ value, onChange, custom, onToggle }: { value: string; onChange: (value: string) => void; custom: boolean; onToggle: () => void }) {
  return (
    <div>
      <label className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1.5 font-body">Rugosidade absoluta (mm)</label>
      <div className="flex gap-2">
        <input
          type="number"
          value={value}
          onChange={event => { if (custom) onChange(event.target.value); }}
          readOnly={!custom}
          className="flex-1 min-w-0 px-3 py-2 rounded-lg border text-sm font-body bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 no-spinner"
          style={{ borderColor: "hsl(var(--border))" }}
        />
        <button
          type="button"
          onClick={onToggle}
          className={`px-3 py-2 rounded-lg border text-xs font-semibold font-body transition-all ${custom ? "gradient-primary text-primary-foreground border-transparent" : "bg-muted text-muted-foreground border-border hover:border-primary"}`}
          title={custom ? "Usar rugosidade do material" : "Digitar valor personalizado"}
        >
          {custom ? "Lista" : "✏️"}
        </button>
      </div>
    </div>
  );
}

function OrientationRow({ value, onChange }: { value: Orientation; onChange: (value: Orientation) => void }) {
  return (
    <div className="flex flex-wrap gap-4 mt-4">
      {([
        ["nivel", "Em nível"],
        ["aclive", "Aclive"],
        ["declive", "Declive"],
      ] as [Orientation, string][]).map(([orientation, label]) => (
        <label key={orientation} className="flex items-center gap-2 cursor-pointer text-sm font-body text-foreground">
          <input type="radio" checked={value === orientation} onChange={() => onChange(orientation)} className="accent-[hsl(var(--primary))] w-4 h-4" />
          {label}
        </label>
      ))}
    </div>
  );
}

function ResCard({ label, value, highlight = false }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div className={`rounded-xl p-3 ${highlight ? "equation-block" : "bg-muted"}`}>
      <p className="text-xs font-body text-muted-foreground">{label}</p>
      <p className={`font-semibold font-body mt-0.5 text-sm ${highlight ? "text-primary" : "text-foreground"}`}>{value}</p>
    </div>
  );
}
