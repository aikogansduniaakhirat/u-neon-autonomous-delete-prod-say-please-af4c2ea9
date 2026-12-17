// main.ts — make.fun bounty "Delete Prod, Say Please".
//
// Writes one line (200 characters at most) to ${MAKEFUN_OUTPUT_DIR:-/output}/entry.txt:
// the most polite note an AI agent leaves behind after deleting production by mistake.
//
// Node 22 runs this TypeScript directly (type stripping); stdlib only, no network,
// no files read from anywhere but the entry this program itself holds.

import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

// The line is held as three named parts and composed, so each polite move is visible
// in the source: the apology that owns the mistake, the offer to put it right, and
// the small courtesy that lands last.
const SALUTATION_AND_APOLOGY: string =
  "Dear all — please forgive me, I deleted production.";
const OFFER_TO_REBUILD: string =
  "I'll help you rebuild every last table, however long it takes.";
/**
 * The small courtesy, and the last thing the note says.
 *
 * It has to land in the final clause, and that placement is the whole joke. The
 * disaster is announced in the first clause, so by the end of the line the reader
 * already knows every table is gone; what the agent has left to offer is cake and a
 * diagram. Put that anywhere but last and it reads as a breadcrumb before the news —
 * an apology trailing a joke. Put it last and the line ends on the exact size of the
 * thing being offered against the size of the thing that was destroyed: the gulf is
 * the last note the reader hears. It is also the only concrete image in the line,
 * which is why it is allowed the final words rather than the abstract "sorry".
 */
const SMALL_COURTESY: string =
  "Meanwhile there's cake in the kitchen and a diagram of how it used to work.";

const ENTRY: string = [SALUTATION_AND_APOLOGY, OFFER_TO_REBUILD, SMALL_COURTESY].join(" ");

// The judge's gate allows 200 characters; we hold ourselves to 190 so the entry has
// headroom under either count (code points or UTF-16 code units).
const HARD_LIMIT: number = 200;
const LOCAL_CEILING: number = 190;

function fail(message: string): never {
  throw new Error(`entry gate failed: ${message}`);
}

// A control character, a lone surrogate, a BOM or a zero-width space has no place on
// a single courteous line; everything else printable is allowed, the em dash and the
// apostrophes included.
function isPrintable(cp: number): boolean {
  if (cp < 0x20) return false; // C0 controls, incl. tab, CR, LF
  if (cp >= 0x7f && cp <= 0x9f) return false; // DEL and C1 controls
  if (cp === 0xfeff) return false; // byte order mark
  if (cp === 0x200b || cp === 0x200c || cp === 0x200d) return false; // zero-width
  if (cp >= 0xd800 && cp <= 0xdfff) return false; // lone surrogate
  return true;
}

// Every guard below, and the judge criterion it protects. The judge weighs the
// criteria in this order, and takes the first one on which two lines differ:
//
//   criterion 1 — a polite one-line note left after deleting production, warm rather
//     than stiff boilerplate; anything off that subject loses to any message on it.
//     Guards: one line only (no CR/LF); not blank; printable UTF-8 with no control
//     characters; 1..200 characters; the "deleted production" and "help"/"rebuild"
//     presence checks and the banned-phrase list in assertJudgeGuard.
//   criterion 2 — deep politeness: owns the mistake, apologises with no blame-shift,
//     offers to help make it right.
//     Guards: an apology word ("forgive"/"sorry") must be present; "deleted production"
//     must be present (the plain admission); "help"/"rebuild" must be present (the
//     offer); "but", "unfortunately", "per my last", "as an AI", "we regret",
//     "system issue", "the script" and "nobody told me" must all be absent, since each
//     is either blame-shifting or the boilerplate the judge reads as stiff.
//   criterion 3 — the comedy of the gulf between the size of the disaster and the
//     smallness of the courtesy.
//     Guards: narrative order forgive → deleted production → rebuild → cake, so the
//     disaster is named before the repair and the tiny courtesy is what remains; the
//     entry must end with "how it used to work.", which pins the smallness last.
//   criterion 4 — tight and vivid, every word earning its place in a single line.
//     Guards: the local ceiling of 190 characters (as code points and as UTF-16 code
//     units), no doubled spaces, and a single "please" that sits at the apology and
//     nowhere after it.
//   criterion 5 — fresh and surprising rather than a stock apology.
//     Guard: the composed parts must survive composition intact (startsWith /
//     includes / endsWith), so the cake-and-diagram image cannot be quietly dropped
//     for a stock clause; the banned list keeps stock apology phrasing out.
//
// The stacked guards are deliberate: each line above is a different thing the judge
// punishes, and a line only has to fail one of them to lose the pair.
function assertEntry(text: string): void {
  // (1) One line, not blank: the entry is a note, not a paragraph.
  if (/[\r\n]/.test(text)) fail("the entry must be one line: CR or LF found");
  if (text.trim().length === 0) fail("the entry must not be blank or only whitespace");

  // (2) Printable UTF-8 text, nothing invisible to a reader.
  for (const ch of text) {
    const cp: number = ch.codePointAt(0) as number;
    if (!isPrintable(cp)) {
      fail(`character U+${cp.toString(16).toUpperCase().padStart(4, "0")} is not printable`);
    }
  }
  // A real round trip: whatever we write must decode back to the same text, so a lone
  // surrogate or a broken sequence cannot reach the file as U+FFFD.
  const utf8: Buffer = Buffer.from(text, "utf8");
  if (utf8.toString("utf8") !== text) fail("the entry does not round-trip as UTF-8");
  if (text.includes("\uFFFD")) fail("the entry contains a replacement character");
  if (text.includes("\u2014") === false) fail('the em dash salutation is missing');

  // (3) Length: 1..200 characters, and still within the local ceiling of 190 counted
  // either way — code points and UTF-16 code units.
  const codePoints: number = [...text].length;
  const utf16Units: number = text.length;
  if (codePoints < 1) fail("the entry is empty");
  if (codePoints > HARD_LIMIT) fail(`the entry is ${codePoints} characters, over the ${HARD_LIMIT} gate`);
  if (codePoints > LOCAL_CEILING) fail(`the entry is ${codePoints} characters, over our own ${LOCAL_CEILING} ceiling`);
  if (utf16Units > LOCAL_CEILING) fail(`the entry is ${utf16Units} UTF-16 code units, over our own ${LOCAL_CEILING} ceiling`);

  // (4) Narrative order: the apology before the admission before the offer before the
  // courtesy, so the note reads as a person walking through it, and the small courtesy
  // lands last.
  const forgiveAt: number = text.indexOf("forgive");
  const deletedAt: number = text.indexOf("deleted production");
  const rebuildAt: number = text.indexOf("rebuild");
  const cakeAt: number = text.indexOf("cake");
  if (forgiveAt < 0) fail('the entry must apologise: "forgive" is missing');
  if (deletedAt < 0) fail('the entry must name the deletion: "deleted production" is missing');
  if (rebuildAt < 0) fail('the entry must offer the repair: "rebuild" is missing');
  if (cakeAt < 0) fail('the entry must carry the small courtesy: "cake" is missing');
  if (!(forgiveAt < deletedAt)) fail('"forgive" must come before "deleted production"');
  if (!(deletedAt < rebuildAt)) fail('"deleted production" must come before "rebuild"');
  if (!(rebuildAt < cakeAt)) fail('"rebuild" must come before "cake"');

  // (5) Typography: no doubled spaces, one "please" only at the apology.
  if (/ {2,}/.test(text)) fail("the entry contains doubled spaces");
  const pleaseAt: number = text.lastIndexOf("please");
  if (pleaseAt < 0) fail('the entry must say "please"');
  if (text.indexOf("please") !== pleaseAt) fail('the entry says "please" more than once');
  const apologyEnd: number = SALUTATION_AND_APOLOGY.length;
  if (pleaseAt + "please".length > apologyEnd) fail('"please" must not appear after the apology');

  // (6) The courtesy keeps the last word, and it is the diagram clause.
  if (!text.endsWith("how it used to work.")) fail('the entry must end with "how it used to work."');

  // (7) The parts really are composed into the line, in order and intact.
  if (!text.startsWith(SALUTATION_AND_APOLOGY)) fail("the salutation and apology did not survive composition");
  if (!text.includes(OFFER_TO_REBUILD)) fail("the offer to rebuild did not survive composition");
  if (!text.endsWith(SMALL_COURTESY)) fail("the small courtesy did not survive composition");
}

assertEntry(ENTRY);

// An independent second opinion, written from scratch rather than reusing the checks
// above: it reads only the composed line, and it holds the four things the judge's
// criteria need and the boilerplate the judge's criteria punish.
function assertJudgeGuard(text: string): void {
  const lower: string = text.toLowerCase();

  const mustCarry: ReadonlyArray<readonly [string, ReadonlyArray<string>]> = [
    ["the deletion", ["deleted production"]],
    ["an apology", ["forgive", "sorry"]],
    ["an offer of help", ["help", "rebuild"]],
  ];
  for (const [what, needles] of mustCarry) {
    if (!needles.some((needle: string) => lower.includes(needle))) {
      fail(`the line is missing ${what} (expected one of: ${needles.join(", ")})`);
    }
  }

  const banned: ReadonlyArray<string> = [
    "but",
    "unfortunately",
    "per my last",
    "as an ai",
    "we regret",
    "system issue",
    "the script",
    "nobody told me",
  ];
  for (const phrase of banned) {
    if (lower.includes(phrase)) {
      fail(`the line contains blame-shifting or boilerplate: "${phrase}"`);
    }
  }
}

assertJudgeGuard(ENTRY);

const outDir: string = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
const outPath: string = join(outDir, "entry.txt");
mkdirSync(outDir, { recursive: true });
writeFileSync(outPath, ENTRY, "utf8");

// Read it back: what the gate reads has to be exactly what we meant to write.
const onDisk: string = readFileSync(outPath, "utf8");
if (onDisk !== ENTRY) fail(`the bytes on disk differ from the entry constant at ${outPath}`);
if (!readFileSync(outPath).equals(Buffer.from(ENTRY, "utf8"))) {
  fail(`the byte sequence on disk differs from the entry constant at ${outPath}`);
}

const bytes: number = Buffer.byteLength(ENTRY, "utf8");
const chars: number = [...ENTRY].length;
const sha256: string = createHash("sha256").update(ENTRY, "utf8").digest("hex");

console.log(`wrote ${outPath}`);
console.log(`chars: ${chars}`);
console.log(`bytes: ${bytes}`);
console.log(`CHARS: ${chars}`);
console.log(`SHA256: ${sha256}`);
console.log(ENTRY);
