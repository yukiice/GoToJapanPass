import { Fragment } from 'react';

interface HighlightTextProps {
  text: string;
  query: string;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** 高亮搜索命中的关键词片段 */
export function HighlightText({ text, query }: HighlightTextProps) {
  const rawTerms = query
    .trim()
    .split(/[\s|]+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 1);

  if (rawTerms.length === 0) return <>{text}</>;

  // Deduplicate & sort longest first to avoid partial overlapping highlights
  const terms = Array.from(new Set(rawTerms)).sort((a, b) => b.length - a.length);
  const pattern = new RegExp(`(${terms.map(escapeRegExp).join('|')})`, 'gi');
  const parts = text.split(pattern);

  return (
    <>
      {parts.map((part, idx) => {
        const isMatch = terms.some(
          (term) => term.toLowerCase() === part.toLowerCase()
        );
        return isMatch ? (
          <mark
            key={idx}
            className="rounded-xs bg-amber-200/75 px-0.5 font-semibold text-[#1C1917]"
          >
            {part}
          </mark>
        ) : (
          <Fragment key={idx}>{part}</Fragment>
        );
      })}
    </>
  );
}
