/**
 * What kind of adapter is this? Most "ELM327" dongles are copies of the original chip from
 * Elm Electronics, and many say whatever version number sells. This check sends a few
 * read-only commands and judges the adapter by what it actually answers, not by its label.
 *
 * Every command here only reads or describes something; none changes the adapter's settings,
 * so the check is safe to run in the middle of a session.
 */

export interface Probe { cmd: string; title: string }

export const PROBES: Probe[] = [
  { cmd: 'AT@1', title: 'Device description' },
  { cmd: 'ATDP', title: 'Protocol name' },
  { cmd: 'ATRV', title: 'Battery voltage' },
  // OBDLink and other adapters built on STN chips answer this; ELM327s and their copies do not.
  { cmd: 'STI', title: 'STN chip' },
  // Not a real command. A genuine chip answers "?"; a copy that answers anything is faking it.
  { cmd: 'AT@9', title: 'A command that does not exist' },
];

export type Tone = 'ok' | 'warn' | 'bad';
export interface Finding { title: string; detail: string; tone: Tone }
export interface AdapterReport {
  chip: 'stn' | 'elm' | 'copy';
  claimed: string | null;
  verdict: Finding;
  findings: Finding[];
  /** What each probe answered, cleaned up; null when it did not answer at all. */
  answers: Record<string, string | null>;
}

/** The text of a reply without the prompt, echoes or blank lines. */
export function cleanReply(raw: string | null): string | null {
  if (raw == null) return null;
  const t = raw.replace(/>/g, '').split(/[\r\n]+/).map((l) => l.trim()).filter(Boolean).join(' ');
  return t;
}

/** True when the adapter recognised the command ("?" is the ELM327's "unknown command"). */
export function recognised(reply: string | null): boolean {
  return reply != null && reply !== '' && reply !== '?';
}

/** The version number in an ATI answer: "ELM327 v1.5" -> "1.5", "ELM327 v2.1a" -> "2.1a". */
export function claimedVersion(ati: string | null): string | null {
  const m = ati?.match(/v\s?(\d+\.\d+[a-z]?)/i);
  return m ? m[1].toLowerCase() : null;
}

export function checkAdapter(ati: string | null, raw: Record<string, string | null>): AdapterReport {
  const answers: Record<string, string | null> = {};
  for (const p of PROBES) answers[p.cmd] = cleanReply(raw[p.cmd] ?? null);
  const claimed = claimedVersion(ati);
  const findings: Finding[] = [];

  const fakes = recognised(answers['AT@9']);
  // A copy that says OK to everything also "answers" STI, so that alone proves nothing.
  const stn = recognised(answers.STI) && !fakes;
  // Elm Electronics went from v1.4b straight to v2.0: there has never been a genuine v1.5.
  const fakeVersion = claimed === '1.5';

  if (stn) findings.push({ tone: 'ok', title: 'STN chip', detail: `Answers as ${answers.STI}. These are the chips in OBDLink and similar adapters: faster and more complete than an ELM327.` });
  if (fakes) findings.push({ tone: 'bad', title: 'Answers commands that do not exist', detail: 'It answered a made-up command instead of saying it does not know it. Copies like this sometimes give wrong readings too.' });
  if (fakeVersion) findings.push({ tone: 'warn', title: 'Says it is v1.5', detail: 'Elm Electronics never made a v1.5, so this is a copy of the chip. Most copies read codes and live data fine; some miss commands.' });
  if (!recognised(answers.ATRV)) findings.push({ tone: 'warn', title: 'No battery voltage', detail: 'It does not report the voltage at the plug, so the health report checks the battery without it.' });
  if (!recognised(answers.ATDP)) findings.push({ tone: 'warn', title: 'Does not name the protocol', detail: 'Connecting still works; the protocol shown comes from its number instead.' });

  const chip: AdapterReport['chip'] = stn ? 'stn' : fakes || fakeVersion ? 'copy' : 'elm';
  const verdict: Finding = stn
    ? { tone: 'ok', title: 'Good adapter', detail: 'An STN-based adapter. Everything in the app should work.' }
    : fakes
      ? { tone: 'bad', title: 'Unreliable copy', detail: 'If readings look wrong or the connection keeps dropping, the adapter is the likely cause.' }
      : fakeVersion
        ? { tone: 'warn', title: 'A copy of the ELM327', detail: 'Usually fine for fault codes and live data.' }
        : { tone: 'ok', title: 'Answers like a genuine ELM327', detail: 'It recognised the real commands and refused the made-up one.' };

  return { chip, claimed, verdict, findings, answers };
}
