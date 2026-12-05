export type FormatMarkerType = 'bold' | 'italic' | 'underline';

export interface TextSelectionWrapResult {
  nextText: string;
  selectionStart: number;
  selectionEnd: number;
}

const TAG_MAP: Record<FormatMarkerType, { open: string; close: string }> = {
  bold: { open: '<b>', close: '</b>' },
  italic: { open: '<i>', close: '</i>' },
  underline: { open: '<u>', close: '</u>' }
};

/**
 * Strips safe inline formatting tags (<b>, <i>, <u>) and inline image tokens ([GAMBAR:...])
 * for plain-text search, Excel summaries, and Kisi-Kisi snippets.
 */
export function stripQuestionFormatting(text: string): string {
  if (!text) return '';
  return text
    .replace(/\[GAMBAR:[^\]|]+(?:\|([^\]]*))?\]/g, (_, caption) =>
      caption && String(caption).trim() ? `[${String(caption).trim()}]` : ''
    )
    .replace(/<\/?(b|i|u)>/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Checks whether the given question text contains any inline formatting tags.
 */
export function hasInlineTextFormatting(text: string): boolean {
  return /<(b|i|u)>[\s\S]*?<\/\1>/i.test(text || '');
}

/**
 * Wraps or toggles <b>, <i>, or <u> around the selected text range in a textarea.
 */
export function toggleInlineFormatOnText(
  text: string,
  selStart: number,
  selEnd: number,
  format: FormatMarkerType
): TextSelectionWrapResult {
  const { open, close } = TAG_MAP[format];
  const openLen = open.length;
  const closeLen = close.length;
  const safeStart = Math.max(0, Math.min(selStart, text.length));
  const safeEnd = Math.max(safeStart, Math.min(selEnd, text.length));

  const selected = text.slice(safeStart, safeEnd);

  // Case 1: The selection itself starts with open and ends with close -> unwrap
  if (
    selected.length >= openLen + closeLen &&
    selected.toLowerCase().startsWith(open) &&
    selected.toLowerCase().endsWith(close)
  ) {
    const inner = selected.slice(openLen, selected.length - closeLen);
    const nextText = text.slice(0, safeStart) + inner + text.slice(safeEnd);
    return {
      nextText,
      selectionStart: safeStart,
      selectionEnd: safeStart + inner.length
    };
  }

  // Case 2: Text immediately outside the selection is wrapped with open ... close -> unwrap
  const before = text.slice(0, safeStart);
  const after = text.slice(safeEnd);
  if (before.toLowerCase().endsWith(open) && after.toLowerCase().startsWith(close)) {
    const nextText =
      before.slice(0, before.length - openLen) +
      selected +
      after.slice(closeLen);
    const nextStart = safeStart - openLen;
    return {
      nextText,
      selectionStart: nextStart,
      selectionEnd: nextStart + selected.length
    };
  }

  // Case 3: Wrap selection (or insert empty tag pair at cursor if no selection)
  const wrapped = `${open}${selected}${close}`;
  const nextText = before + wrapped + after;
  if (safeStart === safeEnd) {
    const cursorInside = safeStart + openLen;
    return {
      nextText,
      selectionStart: cursorInside,
      selectionEnd: cursorInside
    };
  }

  return {
    nextText,
    selectionStart: safeStart + openLen,
    selectionEnd: safeStart + openLen + selected.length
  };
}

export type InlineFormatNode =
  | { type: 'text'; text: string }
  | { type: 'bold' | 'italic' | 'underline'; children: InlineFormatNode[] };

const OPEN_TAG_REGEX = /<(b|i|u)>/i;

/**
 * Safely parses <b>, <i>, and <u> inline tags (including nested tags) into an AST
 * without ever executing raw HTML. Unclosed tags or math symbols like `x < 5` remain plain text.
 */
export function parseFormattedInlineNodes(input: string, depth = 0): InlineFormatNode[] {
  if (!input) return [];
  if (depth > 8) return [{ type: 'text', text: input }];

  const nodes: InlineFormatNode[] = [];
  let cursor = 0;

  while (cursor < input.length) {
    const rest = input.slice(cursor);
    const match = OPEN_TAG_REGEX.exec(rest);
    if (!match) {
      if (rest) nodes.push({ type: 'text', text: rest });
      break;
    }

    const openIndex = cursor + match.index;
    const tagLetter = match[1].toLowerCase() as 'b' | 'i' | 'u';
    const openEnd = openIndex + 3;

    // Find matching closing tag accounting for nesting of the same tag
    let searchPos = openEnd;
    let nesting = 1;
    let closeStart = -1;
    const openToken = `<${tagLetter}>`;
    const closeToken = `</${tagLetter}>`;
    const lowerInput = input.toLowerCase();

    while (searchPos < input.length) {
      const nextOpen = lowerInput.indexOf(openToken, searchPos);
      const nextClose = lowerInput.indexOf(closeToken, searchPos);
      if (nextClose === -1) break;
      if (nextOpen !== -1 && nextOpen < nextClose) {
        nesting += 1;
        searchPos = nextOpen + openToken.length;
      } else {
        nesting -= 1;
        if (nesting === 0) {
          closeStart = nextClose;
          break;
        }
        searchPos = nextClose + closeToken.length;
      }
    }

    if (closeStart === -1) {
      // Unclosed tag: emit up through openEnd as plain text and continue
      nodes.push({ type: 'text', text: input.slice(cursor, openEnd) });
      cursor = openEnd;
      continue;
    }

    if (openIndex > cursor) {
      nodes.push({ type: 'text', text: input.slice(cursor, openIndex) });
    }

    const innerContent = input.slice(openEnd, closeStart);
    const nodeType: 'bold' | 'italic' | 'underline' =
      tagLetter === 'b' ? 'bold' : tagLetter === 'i' ? 'italic' : 'underline';

    nodes.push({
      type: nodeType,
      children: parseFormattedInlineNodes(innerContent, depth + 1)
    });

    cursor = closeStart + closeToken.length;
  }

  return nodes;
}
