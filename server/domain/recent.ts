/** The latest of a conversation, whole messages only: as many as fit in this many characters, and never more than so many. */
export function recent<T extends { text: string }>(
  messages: readonly T[],
  most: { messages: number; characters: number },
): T[] {
  const kept: T[] = [];
  let left = most.characters;
  for (const message of messages.slice(-most.messages).reverse()) {
    left -= message.text.length;
    if (left < 0) break;
    kept.unshift(message);
  }
  return kept;
}
