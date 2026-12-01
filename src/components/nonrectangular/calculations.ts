export type SubareaShape = "Retangular" | "Trapezoidal";
export type Orientation = "nivel" | "aclive" | "declive";
export type SubareaId = "AB" | "BC" | "CD" | "DE";

export interface SubareaInput {
  shape: SubareaShape;
  length: string;
  lateralLength: string;
  sectionLength: string;
  diameter: string;
}

export interface NonRectangularInputs {
  subareaCount: string;
  tertiaryLength: string;
  lateralSpacing: string;
  emitterSpacing: string;
  emitterFlow: string;
  emittersPerPlant: string;
  temperature: string;
  tertiaryMaterial: string;
  tertiaryRoughness: string;
  nominalPressure: string;
  maxLateralLength: string;
  firstEmitterDistance: string;
  lateralDiameter: string;
  lateralRoughness: string;
  connection: string;
  tertiaryOrientation: Orientation;
  tertiarySlope: string;
  lateralOrientation: Orientation;
  lateralSlope: string;
  subareas: SubareaInput[];
}

export interface SubareaResult {
  id: SubareaId;
  shape: SubareaShape;
  firstLateralFlow: number;
  lastLateralFlow: number | null;
  averageLateralFlow: number;
  lateralCount: number;
  subareaFlow: number;
  inletFlow: number;
  shapeFactor: number | null;
  headLoss: number;
}

export interface NonRectangularResults {
  subareas: SubareaResult[];
  totalInletFlow: number;
  tertiaryHeadLoss: number;
  lateralHeadLoss: number;
  lateralVelocity: number;
  tertiaryInletPressure: number;
  lateralInletPressure: number;
  tertiaryPressureCoefficient: number;
  lateralFlow: number;
  viscosity: number;
  density: number;
}

interface FluidProps {
  u: number;
  uc: number;
  density: number;
}

interface FlowComputation {
  firstLateralFlow: number;
  lastLateralFlow: number | null;
  averageLateralFlow: number;
  lateralCount: number;
  subareaFlow: number;
  shapeFactor: number | null;
}

const IDS: SubareaId[] = ["AB", "BC", "CD", "DE"];

/** Reproduz o Format() do VBA antes da etapa seguinte. */
const round = (value: number, decimals: number): number => {
  if (!Number.isFinite(value)) throw new Error("Verifique se os dados estão corretos.");
  return Number(value.toFixed(decimals));
};

const toNumber = (value: string, label: string): number => {
  const parsed = Number(value.replace(",", "."));
  if (value.trim() === "" || !Number.isFinite(parsed)) {
    throw new Error(`Preencha o campo ${label}.`);
  }
  return parsed;
};

const requirePositive = (value: number, label: string): number => {
  if (value <= 0) throw new Error(`${label} deve ser maior que zero.`);
  return value;
};

function colebrook(roughness: number, diameter: number, reynolds: number): number {
  let oldf = 1;
  let deltaf = 1;
  let iterations = 0;
  while (Math.abs(deltaf / oldf) >= 0.001 && iterations < 200) {
    const newf = 1 / (-2 * Math.log(roughness / (3.7 * diameter) + 2.51 / (reynolds * Math.sqrt(oldf))) * 0.434294482) ** 2;
    deltaf = newf - oldf;
    oldf = newf;
    iterations += 1;
  }
  return oldf;
}

function fluidProperties(temperature: number): FluidProps {
  const kelvin = temperature + 273.16;
  const logU = -11.73 + 1828 / kelvin + 0.01966 * kelvin - 0.00001466 * kelvin ** 2;
  const u = round(10 ** logU / 100, 5);
  const correction = ((temperature - 3.983035) ** 2) * (temperature + 301.797) /
    (522528.9 * (temperature + 69.34881));
  return { u, uc: u * 1000, density: round(1000 * (1 - correction), 2) };
}

function flowExponent(reynolds: number, hydraulicRoughness: number): number {
  if (reynolds > 4000 && hydraulicRoughness >= 448) return 2;
  return 1.75;
}

function computeSubareaFlow(
  id: SubareaId,
  area: SubareaInput,
  emitterSpacing: number,
  emitterFlow: number,
  emittersPerPlant: number,
  lateralSpacing: number,
): FlowComputation {
  const length = requirePositive(toNumber(area.length, `comprimento do trecho ${id}`), `Comprimento do trecho ${id}`);
  const lateralLength = requirePositive(toNumber(area.lateralLength, `comprimento da lateral ${id}`), `Comprimento da lateral ${id}`);

  if (area.shape === "Retangular") {
    const averageLateralFlow = round(lateralLength * emittersPerPlant * emitterFlow / emitterSpacing, 2);
    const lateralCount = round(length / lateralSpacing, 2);
    return {
      firstLateralFlow: averageLateralFlow,
      lastLateralFlow: null,
      averageLateralFlow,
      lateralCount,
      subareaFlow: round(lateralCount * averageLateralFlow, 2),
      shapeFactor: null,
    };
  }

  const sectionLength = requirePositive(
    toNumber(area.sectionLength, `comprimento do trecho ${id}`),
    `Comprimento do trecho ${id}`,
  );
  const firstLateralFlow = round(length / emitterSpacing * emitterFlow * emittersPerPlant, 1);
  const lastLateralFlow = round(lateralLength / emitterSpacing * emitterFlow * emittersPerPlant, 1);
  const averageLateralFlow = round((firstLateralFlow + lastLateralFlow) / 2, 2);
  const lateralCount = sectionLength / lateralSpacing;
  const unroundedAverage = (firstLateralFlow + lastLateralFlow) / 2;
  const subareaFlow = round((id === "AB" ? averageLateralFlow : unroundedAverage) * lateralCount, 2);
  const shapeRatio = round(2 * lastLateralFlow / (firstLateralFlow + lastLateralFlow), 2);
  const shapeFactor = round(0.38 * shapeRatio ** 1.25 + 0.62, 3);

  return {
    firstLateralFlow,
    lastLateralFlow,
    averageLateralFlow,
    lateralCount,
    subareaFlow,
    shapeFactor,
  };
}

interface HydraulicLossInput {
  flow: number;
  diameter: number;
  roughness: number;
  spacing: number;
  fluid: FluidProps;
  lateralCount: number;
  correctedLateralCount: number;
  length: number;
  shapeFactor?: number;
}

function hydraulicLoss({
  flow,
  diameter,
  roughness,
  spacing: _spacing,
  fluid,
  lateralCount: _lateralCount,
  correctedLateralCount,
  length,
  shapeFactor = 1,
}: HydraulicLossInput): number {
  requirePositive(flow, "A vazão");
  requirePositive(length, "O comprimento");
  requirePositive(correctedLateralCount, "O número de laterais");

  const velocity = round(flow / (2.8274 * diameter ** 2), 2);
  const reynolds = round(fluid.density * velocity * diameter / fluid.uc, 0);
  requirePositive(reynolds, "O número de Reynolds");
  const hydraulicRoughness = round(reynolds ** 0.9 * roughness / diameter, 6);
  const m = flowExponent(reynolds, hydraulicRoughness);
  const christiansen = round(
    1 / (m + 1) + 1 / (2 * correctedLateralCount) +
      Math.sqrt(m - 1) / (6 * correctedLateralCount ** 2),
    3,
  );
  const frictionFactor = reynolds < 2000
    ? 64 / reynolds
    : colebrook(roughness, diameter, reynolds);

  return 6.376 * frictionFactor * flow ** 2 * length * christiansen * shapeFactor / diameter ** 5;
}

function lossFromFlow(
  flow: number,
  averageLateralFlow: number,
  diameter: number,
  roughness: number,
  spacing: number,
  fluid: FluidProps,
  countDecimals: 1 | 2 = 2,
  integerLength = false,
): number {
  const lateralCount = round(flow / averageLateralFlow, countDecimals);
  const correctedLateralCount = round(flow / averageLateralFlow, 0);
  const length = integerLength
    ? Math.trunc(lateralCount * spacing)
    : round(lateralCount * spacing, 2);
  return hydraulicLoss({
    flow,
    diameter,
    roughness,
    spacing,
    fluid,
    lateralCount,
    correctedLateralCount,
    length,
  });
}

function tertiaryCoefficient(diameters: number[]): number {
  const [dAB, dBC, dCD, dDE] = diameters;
  const count = diameters.length;

  if (count === 2) return dAB === dBC ? 0.75 : 0.6;
  if (count === 3 && dAB > dBC && dBC > dCD) return 0.5;
  if (count === 4 && dAB > dBC && dBC > dCD && dCD > dDE) return 0.5;
  if (count === 4 && dAB > dBC && dBC === dCD && dCD > dDE) return 0.5;
  if (count === 4 && dAB === dBC && dBC === dCD && dDE < dAB) return 0.6;
  if (count === 4 && dAB === dBC && dCD === dDE && dAB > dCD) return 0.6;
  if (count === 4 && dAB > dBC && dBC === dCD && dCD === dDE) return 0.6;
  if (diameters.every(d => d === dAB)) return 0.75;
  return 0.6;
}

export function calculateNonRectangular(inputs: NonRectangularInputs): NonRectangularResults {
  const count = Number(inputs.subareaCount);
  if (![2, 3, 4].includes(count)) throw new Error("Selecione de 2 a 4 subáreas.");
  if (inputs.subareas.length < count) throw new Error("Preencha os dados das subáreas.");

  const tertiaryLength = requirePositive(toNumber(inputs.tertiaryLength, "Comprimento da Terciária"), "Comprimento da Terciária");
  const lateralSpacing = requirePositive(toNumber(inputs.lateralSpacing, "Espaçamento entre laterais"), "Espaçamento entre laterais");
  const emitterSpacing = requirePositive(toNumber(inputs.emitterSpacing, "Espaçamento entre emissores"), "Espaçamento entre emissores");
  const emitterFlow = requirePositive(toNumber(inputs.emitterFlow, "Vazão do emissor"), "Vazão do emissor");
  const emittersPerPlant = requirePositive(toNumber(inputs.emittersPerPlant, "Nº de emissores/planta"), "Nº de emissores/planta");
  const temperature = toNumber(inputs.temperature, "Temperatura da água");
  const tertiaryRoughness = requirePositive(toNumber(inputs.tertiaryRoughness, "Rugosidade absoluta da terciária"), "Rugosidade absoluta da terciária");
  const nominalPressure = requirePositive(toNumber(inputs.nominalPressure, "Pressão nominal"), "Pressão nominal");
  const maxLateralLength = requirePositive(toNumber(inputs.maxLateralLength, "Comprimento da maior lateral"), "Comprimento da maior lateral");
  const firstEmitterDistance = toNumber(inputs.firstEmitterDistance, "Distância do 1º emissor à terciária");
  if (firstEmitterDistance < 0) throw new Error("A distância do primeiro emissor não pode ser negativa.");
  const lateralDiameter = requirePositive(toNumber(inputs.lateralDiameter, "Diâmetro interno das laterais"), "Diâmetro interno das laterais");
  const lateralRoughness = requirePositive(toNumber(inputs.lateralRoughness, "Rugosidade absoluta da lateral"), "Rugosidade absoluta da lateral");
  const connection = requirePositive(toNumber(inputs.connection, "Tipo de conexão"), "Tipo de conexão");
  const tertiarySlope = inputs.tertiaryOrientation === "nivel" ? 0 : toNumber(inputs.tertiarySlope, "Desnível da terciária");
  const lateralSlope = inputs.lateralOrientation === "nivel" ? 0 : toNumber(inputs.lateralSlope, "Desnível da lateral");

  const activeInputs = inputs.subareas.slice(0, count);
  const diameters = activeInputs.map((area, index) =>
    requirePositive(toNumber(area.diameter, `Diâmetro do tubo ${IDS[index]}`), `Diâmetro do tubo ${IDS[index]}`),
  );
  for (let i = 1; i < diameters.length; i += 1) {
    if (diameters[i] > diameters[i - 1]) {
      throw new Error("Os diâmetros dos trechos devem ser iguais ou decrescentes no sentido do escoamento.");
    }
  }

  const fluid = fluidProperties(temperature);
  const flows = activeInputs.map((area, index) =>
    computeSubareaFlow(IDS[index], area, emitterSpacing, emitterFlow, emittersPerPlant, lateralSpacing),
  );
  const totalInletFlow = round(flows.reduce((sum, area) => sum + area.subareaFlow, 0), 2);
  const inletFlows = [
    totalInletFlow,
    totalInletFlow - flows[0].subareaFlow,
    totalInletFlow - flows[0].subareaFlow - flows[1].subareaFlow,
    flows[3]?.subareaFlow ?? 0,
  ];

  // AB: diferença entre as perdas de A e de B até o final, ambas com o diâmetro dAB.
  const hfAC = lossFromFlow(inletFlows[0], flows[0].averageLateralFlow, diameters[0], tertiaryRoughness, lateralSpacing, fluid);
  const hfBEndAB = lossFromFlow(inletFlows[1], flows[0].averageLateralFlow, diameters[0], tertiaryRoughness, lateralSpacing, fluid);
  const hfAB = (hfAC - hfBEndAB) * (flows[0].shapeFactor ?? 1);

  // BC: no VBA, o fator de forma participa das duas etapas quando há 3 ou 4 subáreas.
  const hfBCumulative = lossFromFlow(inletFlows[1], flows[1].averageLateralFlow, diameters[1], tertiaryRoughness, lateralSpacing, fluid) * (flows[1].shapeFactor ?? 1);
  let hfBC = hfBCumulative;
  let hfCD = 0;
  let hfDE = 0;

  if (count >= 3) {
    const hfCDUsingBC = lossFromFlow(inletFlows[2], flows[2].averageLateralFlow, diameters[1], tertiaryRoughness, lateralSpacing, fluid);
    hfBC = (hfBCumulative - hfCDUsingBC) * (flows[1].shapeFactor ?? 1);
    const hfCDUsingCD = lossFromFlow(inletFlows[2], flows[2].averageLateralFlow, diameters[2], tertiaryRoughness, lateralSpacing, fluid);

    if (count === 3) {
      hfCD = hfCDUsingCD * (flows[2].shapeFactor ?? 1);
    } else {
      const hfCDRounded = round(hfCDUsingCD * (flows[2].shapeFactor ?? 1), 2);
      const hfDEUsingCD = lossFromFlow(
        inletFlows[3],
        flows[2].averageLateralFlow,
        diameters[2],
        tertiaryRoughness,
        lateralSpacing,
        fluid,
        1,
        true,
      );
      hfCD = hfCDRounded - hfDEUsingCD;

      const deInput = activeInputs[3];
      const deLength = deInput.shape === "Trapezoidal"
        ? tertiaryLength - activeInputs.slice(0, 3).reduce((sum, area) => sum + toNumber(area.length, "Comprimento da 1ª lateral"), 0)
        : toNumber(deInput.length, "Comprimento do trecho DE");
      requirePositive(deLength, "Comprimento do trecho DE");
      const deLateralCount = round(deLength / lateralSpacing, 2);
      const deCorrectedCount = round(deLength / lateralSpacing, 0);
      hfDE = hydraulicLoss({
        flow: inletFlows[3],
        diameter: diameters[3],
        roughness: tertiaryRoughness,
        spacing: lateralSpacing,
        fluid,
        lateralCount: deLateralCount,
        correctedLateralCount: deCorrectedCount,
        length: deLength,
        shapeFactor: flows[3].shapeFactor ?? 1,
      });
    }
  }

  const tertiaryHeadLoss = hfAB + hfBC + hfCD + hfDE;

  // Lateral média/crítica, incluindo o comprimento equivalente das conexões.
  const emitterCount = round((maxLateralLength - firstEmitterDistance) / emitterSpacing, 0);
  requirePositive(emitterCount, "Número de emissores na lateral");
  const lateralFlow = round(emitterCount * emitterFlow * emittersPerPlant, 2);
  const lateralVelocity = round(lateralFlow / (2.8274 * lateralDiameter ** 2), 2);
  const lateralReynolds = round(fluid.density * lateralVelocity * lateralDiameter / fluid.uc, 0);
  requirePositive(lateralReynolds, "Número de Reynolds na lateral");
  const lateralHydraulicRoughness = round(lateralReynolds ** 0.9 * lateralRoughness / lateralDiameter, 6);
  const equivalentFitting = 0.25 * connection * 19 * lateralDiameter ** -1.9;
  const equivalentLength = maxLateralLength * ((emitterSpacing + equivalentFitting) / emitterSpacing);
  const lateralFrictionFactor = lateralReynolds < 2000
    ? 64 / lateralReynolds
    : colebrook(lateralRoughness, lateralDiameter, lateralReynolds);
  const lateralM = flowExponent(lateralReynolds, lateralHydraulicRoughness);
  const lateralChristiansen = round(
    1 / (lateralM + 1) + 1 / (2 * emitterCount) +
      Math.sqrt(lateralM - 1) / (6 * emitterCount ** 2),
    3,
  );
  const lateralHeadLoss = lateralReynolds < 2000
    ? round(11.536e5 * fluid.u / fluid.density * lateralFlow * equivalentLength / lateralDiameter ** 4, 3)
    : 6.376 * lateralFrictionFactor * lateralFlow ** 2 * equivalentLength * lateralChristiansen / lateralDiameter ** 5;

  const lateralSlopeSign = inputs.lateralOrientation === "aclive" ? 1 : inputs.lateralOrientation === "declive" ? -1 : 0;
  const tertiarySlopeSign = inputs.tertiaryOrientation === "aclive" ? 1 : inputs.tertiaryOrientation === "declive" ? -1 : 0;
  const lateralInletPressure = nominalPressure + 0.75 * lateralHeadLoss + lateralSlopeSign * 0.5 * lateralSlope;
  const coefficient = tertiaryCoefficient(diameters);
  const tertiaryInletPressure = lateralInletPressure + coefficient * tertiaryHeadLoss + tertiarySlopeSign * 0.5 * tertiarySlope;

  const headLosses = [hfAB, hfBC, hfCD, hfDE];
  const subareas = flows.map((flow, index) => ({
    id: IDS[index],
    shape: activeInputs[index].shape,
    ...flow,
    inletFlow: inletFlows[index],
    headLoss: headLosses[index],
  }));

  return {
    subareas,
    totalInletFlow,
    tertiaryHeadLoss,
    lateralHeadLoss,
    lateralVelocity,
    tertiaryInletPressure,
    lateralInletPressure,
    tertiaryPressureCoefficient: coefficient,
    lateralFlow,
    viscosity: fluid.uc,
    density: fluid.density,
  };
}
