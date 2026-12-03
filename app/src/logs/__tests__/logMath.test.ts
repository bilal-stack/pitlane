import { defaultLogSensors, headerFor, logFileName, logToCsv, roundFor, stampedName, type SensorLog, MAX_SENSORS } from '../logMath';

const cols = [
  { pid: 0x0c, short: 'RPM', unit: 'rpm', decimals: 0 },
  { pid: 0x05, short: 'Coolant', unit: '°C', decimals: 0 },
  { pid: 0x06, short: 'STFT B1', unit: '%', decimals: 1 },
  { pid: 0x10, short: 'MAF', unit: 'g/s', decimals: 2 },
];

describe('sensor log', () => {
  it('makes spreadsheet-safe headers', () => {
    expect(cols.map(headerFor)).toEqual(['rpm_rpm', 'coolant_c', 'stft_b1_pct', 'maf_gs']);
  });

  it('writes one row per cycle with elapsed time, leaving missing values empty', () => {
    const log: SensorLog = {
      id: '1', startedAt: Date.UTC(2026, 11, 3, 10, 0, 0), endedAt: 0, columns: cols.slice(0, 2),
      rows: [
        { t: Date.UTC(2026, 11, 3, 10, 0, 0), v: [812, 88] },
        { t: Date.UTC(2026, 11, 3, 10, 0, 1, 500), v: [null, 89] },
      ],
    };
    expect(logToCsv(log).split('\n')).toEqual([
      'time,elapsed_s,rpm_rpm,coolant_c',
      '2026-12-03T10:00:00.000Z,0.0,812,88',
      '2026-12-03T10:00:01.500Z,1.5,,89',
    ]);
  });

  it('keeps one decimal more than the screen shows, and drops non-numbers', () => {
    expect(roundFor(cols[2], 3.14159)).toBe(3.14);
    expect(roundFor(cols[0], 812.37)).toBe(812.4);
    expect(roundFor(cols[0], NaN)).toBeNull();
    expect(roundFor(cols[0], null)).toBeNull();
  });

  it('names the file after its local start time, as the phone shows it', () => {
    expect(logFileName(new Date(2026, 11, 3, 20, 5).getTime())).toBe('log-2026-12-03-20-05.csv');
    expect(stampedName('trip', new Date(2026, 0, 9, 7, 4).getTime())).toBe('trip-2026-01-09-07-04.csv');
  });
});

describe('default log sensors', () => {
  it('starts with revs and speed, then the dashboard, without repeats or unsupported ones', () => {
    expect(defaultLogSensors([0x0c, 0x0d, 0x05, 0x42], [0x05, 0x0c, 0x2f, 0x42])).toEqual([0x0c, 0x0d, 0x05, 0x42]);
  });

  it('stops at the most a log can hold, and is empty before the car is known', () => {
    const all = Array.from({ length: 20 }, (_, i) => i + 1);
    expect(defaultLogSensors(all, all)).toHaveLength(MAX_SENSORS);
    expect(defaultLogSensors([], [0x05])).toEqual([]);
  });
});
