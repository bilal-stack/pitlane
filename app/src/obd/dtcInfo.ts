// Plain-language descriptions for common generic (SAE J2012) codes. Manufacturer codes
// (P1xxx, P3xxx, U1xxx...) mean different things per make, so they get a range description.

export type Severity = 'low' | 'moderate' | 'serious';

export interface DtcInfo {
  code: string;
  title: string;
  severity: Severity;
  advice?: string;
  causes?: string[];
}

type Entry = [string, Severity, string[]?];

const DB: Record<string, Entry> = {
  P0010: ['Camshaft position actuator circuit (bank 1)', 'moderate', ['Faulty VVT solenoid', 'Wiring or connector fault', 'Low or dirty engine oil']],
  P0011: ['Camshaft timing over-advanced (bank 1)', 'moderate', ['Low or wrong engine oil', 'Faulty VVT solenoid', 'Timing chain stretched']],
  P0016: ['Crankshaft and camshaft position do not agree (bank 1)', 'serious', ['Timing chain or belt stretched or jumped', 'Faulty cam or crank sensor', 'VVT problem']],
  P0087: ['Fuel rail pressure too low', 'serious', ['Clogged fuel filter', 'Weak fuel pump', 'Faulty pressure regulator or sensor']],
  P0101: ['Mass air flow sensor range/performance', 'moderate', ['Dirty MAF sensor', 'Air leak after the MAF', 'Clogged air filter']],
  P0102: ['Mass air flow sensor circuit low', 'moderate', ['Unplugged or damaged MAF connector', 'Faulty MAF sensor']],
  P0106: ['Manifold pressure sensor range/performance', 'moderate', ['Vacuum leak', 'Faulty MAP sensor or hose']],
  P0113: ['Intake air temperature sensor circuit high', 'low', ['Unplugged IAT sensor', 'Wiring open circuit']],
  P0117: ['Coolant temperature sensor circuit low', 'moderate', ['Faulty sensor', 'Shorted wiring']],
  P0118: ['Coolant temperature sensor circuit high', 'moderate', ['Unplugged or faulty sensor', 'Open wiring']],
  P0121: ['Throttle position sensor range/performance', 'serious', ['Faulty throttle body or sensor', 'Wiring fault']],
  P0128: ['Coolant stays below thermostat temperature', 'low', ['Thermostat stuck open', 'Faulty coolant temperature sensor']],
  P0130: ['O2 sensor circuit (bank 1, sensor 1)', 'moderate', ['Faulty oxygen sensor', 'Wiring fault', 'Exhaust leak']],
  P0133: ['O2 sensor slow response (bank 1, sensor 1)', 'moderate', ['Aged oxygen sensor', 'Exhaust leak']],
  P0135: ['O2 sensor heater circuit (bank 1, sensor 1)', 'low', ['Failed sensor heater', 'Blown fuse', 'Wiring fault']],
  P0141: ['O2 sensor heater circuit (bank 1, sensor 2)', 'low', ['Failed sensor heater', 'Wiring fault']],
  P0171: ['System too lean (bank 1)', 'moderate', ['Vacuum or intake air leak', 'Dirty or faulty MAF sensor', 'Weak fuel pump or clogged filter', 'Leaking or clogged injectors']],
  P0172: ['System too rich (bank 1)', 'moderate', ['Leaking injector', 'Faulty MAF or O2 sensor', 'High fuel pressure']],
  P0174: ['System too lean (bank 2)', 'moderate', ['Vacuum leak', 'Dirty MAF sensor', 'Low fuel pressure']],
  P0175: ['System too rich (bank 2)', 'moderate', ['Leaking injector', 'Faulty MAF or O2 sensor']],
  P0234: ['Turbo overboost', 'serious', ['Wastegate stuck closed', 'Faulty boost control solenoid']],
  P0299: ['Turbo underboost', 'moderate', ['Boost leak', 'Wastegate stuck open', 'Worn turbocharger']],
  P0300: ['Random or multiple misfire detected', 'serious', ['Worn spark plugs', 'Faulty ignition coil', 'Vacuum leak', 'Low fuel pressure']],
  P0301: ['Cylinder 1 misfire', 'serious', ['Spark plug', 'Ignition coil', 'Injector', 'Low compression']],
  P0302: ['Cylinder 2 misfire', 'serious', ['Spark plug', 'Ignition coil', 'Injector', 'Low compression']],
  P0303: ['Cylinder 3 misfire', 'serious', ['Spark plug', 'Ignition coil', 'Injector', 'Low compression']],
  P0304: ['Cylinder 4 misfire', 'serious', ['Spark plug', 'Ignition coil', 'Injector', 'Low compression']],
  P0305: ['Cylinder 5 misfire', 'serious', ['Spark plug', 'Ignition coil', 'Injector', 'Low compression']],
  P0306: ['Cylinder 6 misfire', 'serious', ['Spark plug', 'Ignition coil', 'Injector', 'Low compression']],
  P0325: ['Knock sensor circuit (bank 1)', 'moderate', ['Faulty knock sensor', 'Wiring fault']],
  P0335: ['Crankshaft position sensor circuit', 'serious', ['Faulty crank sensor', 'Wiring fault', 'Damaged reluctor ring']],
  P0340: ['Camshaft position sensor circuit', 'serious', ['Faulty cam sensor', 'Wiring fault']],
  P0351: ['Ignition coil A circuit', 'serious', ['Faulty ignition coil', 'Wiring fault']],
  P0401: ['EGR flow insufficient', 'moderate', ['Clogged EGR valve or passages', 'Faulty EGR valve']],
  P0402: ['EGR flow excessive', 'moderate', ['EGR valve stuck open']],
  P0420: ['Catalyst efficiency below threshold (bank 1)', 'moderate', ['Worn catalytic converter', 'Faulty rear O2 sensor', 'Exhaust leak', 'Misfires damaging the catalyst']],
  P0430: ['Catalyst efficiency below threshold (bank 2)', 'moderate', ['Worn catalytic converter', 'Faulty rear O2 sensor', 'Exhaust leak']],
  P0440: ['Evaporative emission system malfunction', 'low', ['Loose or faulty fuel cap', 'Leaking EVAP hose', 'Faulty purge valve']],
  P0442: ['EVAP system small leak', 'low', ['Loose fuel cap', 'Cracked EVAP hose', 'Leaking purge or vent valve']],
  P0455: ['EVAP system large leak', 'low', ['Missing or loose fuel cap', 'Disconnected EVAP hose']],
  P0456: ['EVAP system very small leak', 'low', ['Fuel cap seal', 'Small hose crack']],
  P0496: ['EVAP flow during non-purge', 'low', ['Purge valve stuck open']],
  P0500: ['Vehicle speed sensor', 'moderate', ['Faulty speed sensor', 'Wiring fault']],
  P0505: ['Idle air control system', 'moderate', ['Dirty throttle body', 'Faulty idle control valve', 'Vacuum leak']],
  P0506: ['Idle speed lower than expected', 'low', ['Dirty throttle body', 'Vacuum leak']],
  P0507: ['Idle speed higher than expected', 'low', ['Vacuum leak', 'Dirty throttle body']],
  P0562: ['System voltage low', 'moderate', ['Weak battery', 'Failing alternator', 'Poor ground']],
  P0563: ['System voltage high', 'moderate', ['Faulty voltage regulator or alternator']],
  P0571: ['Brake switch circuit', 'low', ['Faulty brake light switch']],
  P0600: ['Serial communication link', 'serious', ['Engine computer communication fault']],
  P0700: ['Transmission control system malfunction', 'serious', ['A fault is stored in the gearbox computer — read it with a full scan']],
  P0705: ['Transmission range sensor circuit', 'moderate', ['Faulty range sensor', 'Wiring fault']],
  P0715: ['Transmission input speed sensor', 'serious', ['Faulty speed sensor', 'Wiring fault']],
  P0730: ['Incorrect gear ratio', 'serious', ['Low transmission fluid', 'Internal gearbox wear']],
  P0741: ['Torque converter clutch stuck off', 'moderate', ['Low fluid', 'Faulty TCC solenoid']],
  P2002: ['Diesel particulate filter efficiency below threshold', 'moderate', ['Damaged DPF', 'Faulty pressure sensor']],
  P2096: ['Post-catalyst fuel trim too lean (bank 1)', 'moderate', ['Exhaust leak', 'Faulty rear O2 sensor']],
  P2097: ['Post-catalyst fuel trim too rich (bank 1)', 'moderate', ['Faulty O2 sensor', 'Worn catalyst']],
  P2187: ['System too lean at idle (bank 1)', 'moderate', ['Vacuum leak', 'PCV valve or hose leak']],
  P242F: ['Diesel particulate filter restriction — ash full', 'serious', ['DPF needs service or replacement']],
  P2463: ['Diesel particulate filter soot accumulation', 'serious', ['Many short trips', 'Failed regeneration']],
  U0001: ['High speed CAN bus fault', 'serious', ['Wiring fault on the CAN bus', 'A module pulling the bus down']],
  U0100: ['Lost communication with engine computer', 'serious', ['Wiring or power fault to the ECM', 'Failed ECM']],
  U0101: ['Lost communication with gearbox computer', 'serious', ['Wiring or power fault to the TCM']],
  U0121: ['Lost communication with ABS module', 'moderate', ['Wiring or power fault to the ABS module']],
  U0140: ['Lost communication with body control module', 'moderate', ['Wiring or power fault to the BCM']],
};

const SYSTEM: Record<string, string> = { P: 'Powertrain', C: 'Chassis', B: 'Body', U: 'Network' };

function rangeTitle(code: string): string {
  const sys = SYSTEM[code[0]] ?? 'Unknown';
  const manufacturer = code[0] === 'P' ? code[1] === '1' || code[1] === '3' : code[1] === '1' || code[1] === '2';
  if (manufacturer) return `${sys} code specific to the manufacturer`;
  if (code[0] === 'P') {
    const area: Record<string, string> = {
      '0': 'Fuel and air metering', '1': 'Fuel and air metering', '2': 'Fuel and air metering (injectors)',
      '3': 'Ignition system or misfire', '4': 'Emission controls', '5': 'Speed and idle control',
      '6': 'Computer or output circuits', '7': 'Transmission', '8': 'Transmission', '9': 'Transmission',
      A: 'Hybrid system', B: 'Hybrid system', C: 'Hybrid system',
    };
    return `${area[code[2]] ?? 'Powertrain'} fault`;
  }
  return `${sys} fault`;
}

export function dtcInfo(code: string): DtcInfo {
  const e = DB[code];
  if (e) return { code, title: e[0], severity: e[1], causes: e[2] };
  return { code, title: rangeTitle(code), severity: 'moderate' };
}

export const SEVERITY_ADVICE: Record<Severity, string> = {
  low: 'Low · safe to drive, fix when convenient',
  moderate: 'Moderate · drive gently, fix soon',
  serious: 'Serious · avoid long drives until checked',
};
