import React, { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { MathRenderer } from './MathRenderer';

interface MarkdownRendererProps {
  content: string;
}

function isSafeHref(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' || parsed.protocol === 'mailto:';
  } catch {
    return false;
  }
}

function isSafeImageSrc(url: string): boolean {
  if (url.startsWith('data:image/')) return true;
  if (url.startsWith('/assets/')) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function renderInline(text: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  // Order matters: images, links, inline code, inline LaTeX \(...\) and $...$, bold, italic, strikethrough
  const tokenRegex =
    /(!\[[^\]]*\]\([^)]+\)|\[[^\]]+\]\([^)]+\)|`[^`]+`|\\\([\s\S]+?\\\)|\$(?!\$)([^$\n]+?)\$|\*\*[^*]+\*\*|~~[^~]+~~|\*[^*\n]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];

    if (token.startsWith('![')) {
      const imgMatch = token.match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
      if (imgMatch && isSafeImageSrc(imgMatch[2])) {
        nodes.push(
          <img
            key={keyIdx++}
            src={imgMatch[2]}
            alt={imgMatch[1] || 'Attachment'}
            className="my-2 max-h-64 rounded-xl border border-slate-700/60 object-contain"
            loading="lazy"
          />,
        );
      } else {
        nodes.push(token);
      }
    } else if (token.startsWith('[')) {
      const linkMatch = token.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      if (linkMatch && isSafeHref(linkMatch[2])) {
        nodes.push(
          <a
            key={keyIdx++}
            href={linkMatch[2]}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[#20C8F5] underline decoration-[#20C8F5]/40 hover:text-cyan-300"
          >
            {linkMatch[1]}
          </a>,
        );
      } else {
        nodes.push(token);
      }
    } else if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={keyIdx++}
          className="px-1.5 py-0.5 rounded-md bg-[#091525] border border-[#20C8F5]/20 font-mono-tabular text-[13px] text-[#20C8F5]"
        >
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith('\\(') && token.endsWith('\\)')) {
      nodes.push(<MathRenderer key={keyIdx++} latex={token.slice(2, -2)} />);
    } else if (token.startsWith('$') && token.endsWith('$')) {
      nodes.push(<MathRenderer key={keyIdx++} latex={token.slice(1, -1)} />);
    } else if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong key={keyIdx++} className="font-semibold text-[#F3F7FC]">
          {renderInline(token.slice(2, -2))}
        </strong>,
      );
    } else if (token.startsWith('~~') && token.endsWith('~~')) {
      nodes.push(
        <del key={keyIdx++} className="text-[#91A3B8] line-through">
          {token.slice(2, -2)}
        </del>,
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(
        <em key={keyIdx++} className="italic text-[#F3F7FC]/95">
          {token.slice(1, -1)}
        </em>,
      );
    } else {
      nodes.push(token);
    }

    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes;
}

const CodeBlock: React.FC<{ language: string; code: string }> = ({ language, code }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard denial
    }
  };

  return (
    <div className="my-3 rounded-2xl overflow-hidden border border-[#20C8F5]/20 bg-[#060E1A]">
      <div className="flex items-center justify-between px-3.5 py-2 bg-[#0D1B2D] border-b border-slate-800/80 text-xs text-[#91A3B8]">
        <span className="font-mono-tabular uppercase tracking-wide text-[11px]">{language || 'code'}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg text-xs text-[#F3F7FC]/85 hover:text-[#20C8F5] hover:bg-slate-800/70 transition-colors cursor-pointer"
          aria-label="Copy code block"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      <pre className="p-3.5 overflow-x-auto text-[13px] leading-relaxed font-mono-tabular text-cyan-100">
        <code>{code}</code>
      </pre>
    </div>
  );
};

function parseTableRow(line: string): string[] {
  const cleaned = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return cleaned.split('|').map((cell) => cell.trim());
}

function isTableSeparator(line: string): boolean {
  const trimmed = line.trim();
  return /^\|?(\s*:?-{2,}:?\s*\|)+\s*:?-{2,}:?\s*\|?$/.test(trimmed);
}

export const MarkdownRenderer: React.FC<MarkdownRendererProps> = ({ content }) => {
  const blocks: React.ReactNode[] = [];
  // Match fenced code blocks and display math blocks ($$...$$ or \[...\])
  const blockRegex = /```([a-zA-Z0-9_+-]*)\n([\s\S]*?)```|\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let blockKey = 0;

  const renderTextSegment = (segment: string) => {
    const lines = segment.split('\n');
    let i = 0;

    while (i < lines.length) {
      const trimmed = lines[i].trim();

      if (!trimmed) {
        i++;
        continue;
      }

      // Horizontal rule
      if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
        blocks.push(<hr key={blockKey++} className="my-3 border-slate-800/80" />);
        i++;
        continue;
      }

      // Markdown table
      if (trimmed.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
        const headers = parseTableRow(trimmed);
        i += 2;
        const rows: string[][] = [];
        while (i < lines.length && lines[i].trim().includes('|') && lines[i].trim() !== '') {
          rows.push(parseTableRow(lines[i]));
          i++;
        }
        blocks.push(
          <div
            key={blockKey++}
            className="my-3 overflow-x-auto rounded-xl border border-slate-700/60 bg-[#091525]"
          >
            <table className="w-full text-left border-collapse text-[13px]">
              <thead>
                <tr className="bg-[#12243A] border-b border-slate-700/70">
                  {headers.map((head, hIdx) => (
                    <th key={hIdx} className="px-3 py-2 font-semibold text-[#F3F7FC] whitespace-nowrap">
                      {renderInline(head)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row, rIdx) => (
                  <tr key={rIdx} className="border-b border-slate-800/70 last:border-b-0">
                    {headers.map((_, cIdx) => (
                      <td key={cIdx} className="px-3 py-2 text-[#F3F7FC]/90 align-top">
                        {renderInline(row[cIdx] || '')}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>,
        );
        continue;
      }

      // Blockquote
      if (trimmed.startsWith('> ')) {
        const quoteLines: string[] = [];
        while (i < lines.length && lines[i].trim().startsWith('> ')) {
          quoteLines.push(lines[i].trim().slice(2));
          i++;
        }
        blocks.push(
          <blockquote
            key={blockKey++}
            className="my-2.5 pl-3.5 py-1.5 border-l-2 border-[#20C8F5]/70 bg-[#091525]/70 rounded-r-xl text-[14px] leading-relaxed text-[#91A3B8] space-y-1"
          >
            {quoteLines.map((ql, qIdx) => (
              <p key={qIdx}>{renderInline(ql)}</p>
            ))}
          </blockquote>,
        );
        continue;
      }

      // Unordered list
      if (/^[-*•]\s+/.test(trimmed)) {
        const items: string[] = [];
        while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
          items.push(lines[i].trim().replace(/^[-*•]\s+/, ''));
          i++;
        }
        blocks.push(
          <ul key={blockKey++} className="my-2 space-y-1.5 pl-5 list-disc marker:text-[#20C8F5]/80">
            {items.map((item, idx) => (
              <li key={idx} className="text-[15px] leading-[1.6] text-[#F3F7FC]">
                {renderInline(item)}
              </li>
            ))}
          </ul>,
        );
        continue;
      }

      // Ordered list
      if (/^\d+\.\s+/.test(trimmed)) {
        const items: string[] = [];
        while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
          items.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
          i++;
        }
        blocks.push(
          <ol key={blockKey++} className="my-2 space-y-1.5 pl-5 list-decimal marker:text-[#20C8F5]/80">
            {items.map((item, idx) => (
              <li key={idx} className="text-[15px] leading-[1.6] text-[#F3F7FC]">
                {renderInline(item)}
              </li>
            ))}
          </ol>,
        );
        continue;
      }

      // Headings
      if (trimmed.startsWith('### ')) {
        blocks.push(
          <h4 key={blockKey++} className="mt-3.5 mb-1 text-[18px] leading-snug font-semibold text-cyan-200">
            {renderInline(trimmed.slice(4))}
          </h4>,
        );
        i++;
        continue;
      }
      if (trimmed.startsWith('## ')) {
        blocks.push(
          <h3 key={blockKey++} className="mt-4 mb-1.5 text-[21px] leading-snug font-semibold text-[#F3F7FC]">
            {renderInline(trimmed.slice(3))}
          </h3>,
        );
        i++;
        continue;
      }
      if (trimmed.startsWith('# ')) {
        blocks.push(
          <h2 key={blockKey++} className="mt-4 mb-2 text-[26px] leading-tight font-bold text-white">
            {renderInline(trimmed.slice(2))}
          </h2>,
        );
        i++;
        continue;
      }

      // Regular paragraph
      blocks.push(
        <p key={blockKey++} className="my-1.5 text-[15px] leading-[1.6] text-[#F3F7FC]">
          {renderInline(trimmed)}
        </p>,
      );
      i++;
    }
  };

  while ((match = blockRegex.exec(content)) !== null) {
    if (match.index > lastIndex) {
      renderTextSegment(content.slice(lastIndex, match.index));
    }
    if (match[2] !== undefined) {
      blocks.push(<CodeBlock key={blockKey++} language={match[1] || ''} code={match[2].replace(/\n$/, '')} />);
    } else if (match[3] !== undefined) {
      blocks.push(<MathRenderer key={blockKey++} latex={match[3].trim()} display />);
    } else if (match[4] !== undefined) {
      blocks.push(<MathRenderer key={blockKey++} latex={match[4].trim()} display />);
    }
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < content.length) {
    renderTextSegment(content.slice(lastIndex));
  }

  return <div className="space-y-0.5 break-words">{blocks}</div>;
};
