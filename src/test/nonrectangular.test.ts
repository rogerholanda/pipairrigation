import { describe, expect, it } from "vitest";
import {
  calculateNonRectangular,
  NonRectangularInputs,
  SubareaInput,
} from "@/components/nonrectangular/calculations";

const area = (overrides: Partial<SubareaInput> = {}): SubareaInput => ({
  shape: "Retangular",
  length: "20",
  lateralLength: "20",
  sectionLength: "",
  diameter: "48.1",
  ...overrides,
});

const baseInputs = (): NonRectangularInputs => ({
  subareaCount: "2",
  tertiaryLength: "100",
  lateralSpacing: "5",
  emitterSpacing: "1",
  emitterFlow: "10",
  emittersPerPlant: "1",
  temperature: "20",
  tertiaryMaterial: "PVC",
  tertiaryRoughness: "0.003334",
  nominalPressure: "10",
  maxLateralLength: "20",
  firstEmitterDistance: "0",
  lateralDiameter: "20",
  lateralRoughness: "0.008116",
  connection: "5.0",
  tertiaryOrientation: "nivel",
  tertiarySlope: "",
  lateralOrientation: "nivel",
  lateralSlope: "",
  subareas: [area(), area(), area(), area()],
});

describe("Subunidade de Irrigação não retangular", () => {
  it("calcula as vazões retangulares com CL × Ngot × qgot / egot e aplica 0,75 para diâmetros iguais", () => {
    const result = calculateNonRectangular(baseInputs());

    expect(result.subareas).toHaveLength(2);
    expect(result.subareas[0].averageLateralFlow).toBe(200);
    expect(result.subareas[0].subareaFlow).toBe(800);
    expect(result.subareas[1].subareaFlow).toBe(800);
    expect(result.totalInletFlow).toBe(1600);
    expect(result.tertiaryPressureCoefficient).toBe(0.75);
    expect(result.tertiaryInletPressure).toBeCloseTo(
      result.lateralInletPressure + 0.75 * result.tertiaryHeadLoss,
      10,
    );
  });

  it("usa as vazões da primeira e da última lateral e o fator de forma trapezoidal", () => {
    const inputs = baseInputs();
    inputs.subareas[0] = area({
      shape: "Trapezoidal",
      length: "10",
      lateralLength: "20",
      sectionLength: "30",
    });

    const result = calculateNonRectangular(inputs);
    const ab = result.subareas[0];

    expect(ab.firstLateralFlow).toBe(100);
    expect(ab.lastLateralFlow).toBe(200);
    expect(ab.averageLateralFlow).toBe(150);
    expect(ab.subareaFlow).toBe(900);
    expect(ab.shapeFactor).toBe(1.163);
    expect(result.totalInletFlow).toBe(1700);
  });

  it("inclui as quatro subáreas retangulares na vazão total", () => {
    const inputs = baseInputs();
    inputs.subareaCount = "4";

    const result = calculateNonRectangular(inputs);

    expect(result.subareas.map(item => item.subareaFlow)).toEqual([800, 800, 800, 800]);
    expect(result.totalInletFlow).toBe(3200);
    expect(result.subareas[3].inletFlow).toBe(800);
    expect(Number.isFinite(result.tertiaryHeadLoss)).toBe(true);
  });

  it("usa o comprimento próprio do trecho DE (CTDE), e não o resto do comprimento da terciária", () => {
    const inputs = baseInputs();
    inputs.subareaCount = "4";
    inputs.subareas = [
      area({ shape: "Trapezoidal", length: "10", lateralLength: "20", sectionLength: "30" }),
      area({ shape: "Trapezoidal", length: "10", lateralLength: "20", sectionLength: "30" }),
      area({ shape: "Trapezoidal", length: "10", lateralLength: "20", sectionLength: "30" }),
      area({ shape: "Trapezoidal", length: "10", lateralLength: "20", sectionLength: "25" }),
    ];

    const longTertiary = calculateNonRectangular({ ...inputs, tertiaryLength: "500" });
    const shortTertiary = calculateNonRectangular({ ...inputs, tertiaryLength: "60" });

    expect(longTertiary.subareas[3].headLoss).toBe(shortTertiary.subareas[3].headLoss);
    expect(longTertiary.tertiaryHeadLoss).toBe(shortTertiary.tertiaryHeadLoss);
  });

  it("usa coeficiente 0,5 com três diâmetros estritamente decrescentes", () => {
    const inputs = baseInputs();
    inputs.subareaCount = "3";
    inputs.subareas[0].diameter = "97.6";
    inputs.subareas[1].diameter = "72.5";
    inputs.subareas[2].diameter = "48.1";

    const result = calculateNonRectangular(inputs);

    expect(result.tertiaryPressureCoefficient).toBe(0.5);
    expect(result.tertiaryInletPressure).toBeCloseTo(
      result.lateralInletPressure + 0.5 * result.tertiaryHeadLoss,
      10,
    );
  });
});
