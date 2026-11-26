import React, { useState } from 'react';
import { Check, Copy } from 'lucide-react';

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

function renderInline(text: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const tokenRegex = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong key={keyIdx++} className="font-semibold text-slate-100">
          {token.slice(2, -2)}
        </strong>,
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={keyIdx++}
          className="px-1.5 py-0.5 rounded bg-slate-900/90 border border-cyan-500/20 font-mono-tabular text-[0.85em] text-cyan-300"
        >
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith('[')) {
      const linkMatch = token.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      if (linkMatch && isSafeHref(linkMatch[2])) {
        nodes.push(
          <a
            key={keyIdx++}
            href={linkMatch[2]}
            target="_blank"
            rel="noopener noreferrer"
            className="text-cyan-400 underline decoration-cyan-500/40 hover:text-cyan-300"
          >
            {linkMatch[1]}
          </a>,
        );
      } else {
        nodes.push(token);
      }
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
      // ignore
    }
  };

  return (
    <div className="my-2.5 rounded-xl overflow-hidden border border-cyan-500/20 bg-[#040712]">
      <div className="flex items-center justify-between px-3 py-1.5 bg-slate-900/80 border-b border-slate-800/80 text-xs text-slate-400">
        <span className="font-mono-tabular">{language || 'code'}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 text-xs text-slate-300 hover:text-cyan-300 transition-colors cursor-pointer"
          aria-label="Copy code block"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      <pre className="p-3 overflow-x-auto text-xs leading-relaxed font-mono-tabular text-cyan-100">
        <code>{code}</code>
      </pre>
    </div>
  );
};

export const MarkdownRenderer: React.FC<MarkdownRendererProps> = ({ content }) => {
  const blocks: React.ReactNode[] = [];
  const fenceRegex = /```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let blockKey = 0;

  const renderTextSegment = (segment: string) => {
    const lines = segment.split('\n');
    let listBuffer: string[] = [];

    const flushList = () => {
      if (listBuffer.length === 0) return;
      blocks.push(
        <ul key={blockKey++} className="my-2 space-y-1.5 pl-4 list-disc marker:text-cyan-400/80">
          {listBuffer.map((item, i) => (
            <li key={i} className="text-sm leading-relaxed text-slate-200">
              {renderInline(item)}
            </li>
          ))}
        </ul>,
      );
      listBuffer = [];
    };

    for (const rawLine of lines) {
      const line = rawLine.trimEnd();
      const trimmed = line.trim();

      if (!trimmed) {
        flushList();
        continue;
      }

      if (/^[-*•]\s+/.test(trimmed)) {
        listBuffer.push(trimmed.replace(/^[-*•]\s+/, ''));
        continue;
      }

      if (/^\d+\.\s+/.test(trimmed)) {
        listBuffer.push(trimmed.replace(/^\d+\.\s+/, ''));
        continue;
      }

      flushList();

      if (trimmed.startsWith('### ')) {
        blocks.push(
          <h4 key={blockKey++} className="mt-3 mb-1 text-sm font-semibold text-cyan-200">
            {renderInline(trimmed.slice(4))}
          </h4>,
        );
      } else if (trimmed.startsWith('## ')) {
        blocks.push(
          <h3 key={blockKey++} className="mt-3 mb-1 text-base font-semibold text-slate-100">
            {renderInline(trimmed.slice(3))}
          </h3>,
        );
      } else if (trimmed.startsWith('# ')) {
        blocks.push(
          <h2 key={blockKey++} className="mt-3 mb-1.5 text-lg font-semibold text-white">
            {renderInline(trimmed.slice(2))}
          </h2>,
        );
      } else {
        blocks.push(
          <p key={blockKey++} className="my-1.5 text-sm leading-relaxed text-slate-200">
            {renderInline(trimmed)}
          </p>,
        );
      }
    }
    flushList();
  };

  while ((match = fenceRegex.exec(content)) !== null) {
    if (match.index > lastIndex) {
      renderTextSegment(content.slice(lastIndex, match.index));
    }
    blocks.push(<CodeBlock key={blockKey++} language={match[1]} code={match[2].replace(/\n$/, '')} />);
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < content.length) {
    renderTextSegment(content.slice(lastIndex));
  }

  return <div className="space-y-0.5 break-words">{blocks}</div>;
};
