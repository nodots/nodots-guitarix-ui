/**
 * Splits a byte stream of concatenated JSON objects into parsed values.
 *
 * The engine writes one JSON object per message, usually followed by "\n", but
 * websockify forwards whatever each TCP read returned, so a WebSocket frame can
 * hold part of an object or several. Whitespace between objects is skipped.
 */
export class JsonStream {
  private buf = "";
  private depth = 0;
  private inString = false;
  private escaped = false;
  private scanned = 0;

  push(chunk: string): unknown[] {
    this.buf += chunk;
    const out: unknown[] = [];
    let start = 0;
    for (let i = this.scanned; i < this.buf.length; i++) {
      const ch = this.buf[i];
      if (this.depth === 0) {
        if (ch === " " || ch === "\n" || ch === "\r" || ch === "\t") {
          start = i + 1;
          continue;
        }
        if (ch !== "{") {
          throw new Error(`JsonStream: unexpected ${JSON.stringify(ch)} at offset ${i} in ${JSON.stringify(this.buf.slice(i, i + 40))}`);
        }
        start = i;
      }
      if (this.inString) {
        if (this.escaped) this.escaped = false;
        else if (ch === "\\") this.escaped = true;
        else if (ch === '"') this.inString = false;
        continue;
      }
      if (ch === '"') this.inString = true;
      else if (ch === "{" || ch === "[") this.depth++;
      else if (ch === "}" || ch === "]") {
        this.depth--;
        if (this.depth === 0) {
          out.push(JSON.parse(this.buf.slice(start, i + 1)));
          start = i + 1;
        }
      }
    }
    this.buf = this.buf.slice(start);
    this.scanned = this.buf.length;
    return out;
  }
}
