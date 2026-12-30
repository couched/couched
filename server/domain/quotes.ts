/** Models sometimes write line breaks and other markup into speech. */
const plain = (line: string) =>
  line
    .replace(/\s*(?:<br\s*\/?>\s*)+/gi, " ")
    .replace(/<\/?[a-z][^<>]{0,40}>/gi, "")
    .trim();

/** A line without markup, or the quotation marks a model sometimes puts round it. */
export const unquoted = (line: string) => plain(line).replace(/^["“](.*)["”]$/s, "$1");

/** Only what is said aloud: no quotation marks, and no stage directions in brackets. */
export const saidAloud = (line: string) =>
  unquoted(
    unquoted(line)
      .replace(/\s*[([*](?=[a-z])[^)\]*]{1,60}[)\]*]\s*/gi, " ")
      .trim(),
  ) || line;

/** Every line ends with a full stop or something like it. Without one it looks cut off by a fault. */
export const closed = (line: string): string =>
  /[\p{L}\p{N}]$/u.test(line.trim()) ? `${line.trim()}.` : line.trim();
