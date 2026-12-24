const R = 8.314462618;
const F = 96485.33212;
const G = 9.81;

function number(value, name, min, max) {
  const n = Number(value);
  if (!Number.isFinite(n) || n < min || n > max) throw new Error(`${name} must be between ${min} and ${max}.`);
  return n;
}

function calculate(type, raw) {
  if (type === "hydro") {
    const flowLps = number(raw.flowLps, "Flow rate (L/s)", 0.01, 1000);
    const headM = number(raw.headM, "Effective head (m)", 0.1, 500);
    const efficiencyPct = number(raw.efficiencyPct, "Efficiency (%)", 1, 100);
    const q = flowLps / 1000;
    const hydraulicW = 1000 * G * q * headM;
    const electricalW = hydraulicW * efficiencyPct / 100;
    return {
      title: "Micro-hydro",
      inputs: { flowLps, headM, efficiencyPct },
      output: Number(electricalW.toFixed(4)), unit: "W",
      details: [
        { label: "Water flow", value: `${flowLps} L/s` },
        { label: "Effective head", value: `${headM} m` },
        { label: "Hydraulic input", value: `${hydraulicW.toFixed(3)} W` },
        { label: "Estimated daily energy", value: `${(electricalW * 24 / 1000).toFixed(4)} kWh/day`, note: "Assumes steady flow for 24 hours." }
      ],
      assumptions: ["Water density is assumed to be 1,000 kg/m³.", "Gravity is 9.81 m/s².", "Flow and head are steady; efficiency is an entered overall estimate.", "This is a theoretical estimate, not a site measurement."]
    };
  }
  if (type === "piezo") {
    const forceN = number(raw.forceN, "Applied force (N)", 0.1, 100);
    const frequencyHz = number(raw.frequencyHz, "Vibration frequency (Hz)", 0.1, 100);
    const discs = number(raw.discs, "Number of elements", 1, 50);
    const estimatedV = 0.12 * forceN * Math.sqrt(discs);
    return {
      title: "Piezoelectric harvesting",
      inputs: { forceN, frequencyHz, discs },
      output: Number(estimatedV.toFixed(4)), unit: "V (illustrative peak)",
      details: [
        { label: "Applied force", value: `${forceN} N` },
        { label: "Vibration frequency", value: `${frequencyHz} Hz` },
        { label: "Elements", value: `${discs}` },
        { label: "Response index", value: `${(forceN * frequencyHz * discs).toFixed(2)} N·Hz·elements` }
      ],
      assumptions: ["Voltage uses an illustrative sensitivity coefficient of 0.12 V/N per square-root element scaling.", "The coefficient is not calibrated to a particular piezoelectric device.", "Frequency changes the activity context but is not used to predict voltage.", "Real output depends on material, geometry, load, rectification and mechanical coupling."]
    };
  }
  if (type === "blue") {
    const high = number(raw.highGpl, "Concentrated solution (g/L)", 1, 300);
    const low = number(raw.lowGpl, "Dilute solution (g/L)", 0.1, 100);
    const tempC = number(raw.tempC, "Temperature (°C)", 0, 80);
    if (high <= low) throw new Error("Concentrated solution must be stronger than dilute solution.");
    const volts = (R * (tempC + 273.15) / F) * Math.log(high / low);
    return {
      title: "Blue energy (salinity gradient)",
      inputs: { highGpl: high, lowGpl: low, tempC },
      output: Number((volts * 1000).toFixed(4)), unit: "mV (ideal membrane potential)",
      details: [
        { label: "Concentrated solution", value: `${high} g/L` },
        { label: "Dilute solution", value: `${low} g/L` },
        { label: "Concentration ratio", value: `${(high / low).toFixed(2)} : 1` },
        { label: "Temperature", value: `${tempC} °C` }
      ],
      assumptions: ["Uses a simplified Nernst-style ideal membrane potential.", "Concentrations are used as an approximation for ion activities.", "This is not the total voltage or power of a complete reverse-electrodialysis stack.", "Real performance depends on membrane selectivity, resistance, flow and concentration polarization."]
    };
  }
  throw new Error("Choose a supported simulation module.");
}

module.exports = { calculate };
