import React from 'react';

export type MathNode =
  | { type: 'text'; value: string }
  | { type: 'symbol'; value: string }
  | { type: 'frac'; num: MathNode[]; den: MathNode[] }
  | { type: 'sqrt'; index?: MathNode[]; body: MathNode[] }
  | { type: 'script'; base: MathNode; sup?: MathNode[]; sub?: MathNode[] }
  | { type: 'group'; children: MathNode[] }
  | { type: 'func'; name: string };

const SYMBOL_MAP: Record<string, string> = {
  alpha: 'α',
  beta: 'β',
  gamma: 'γ',
  delta: 'δ',
  Delta: 'Δ',
  epsilon: 'ε',
  varepsilon: 'ε',
  zeta: 'ζ',
  eta: 'η',
  theta: 'θ',
  Theta: 'Θ',
  iota: 'ι',
  kappa: 'κ',
  lambda: 'λ',
  Lambda: 'Λ',
  mu: 'μ',
  nu: 'ν',
  xi: 'ξ',
  pi: 'π',
  Pi: 'Π',
  rho: 'ρ',
  sigma: 'σ',
  Sigma: 'Σ',
  tau: 'τ',
  phi: 'φ',
  varphi: 'φ',
  Phi: 'Φ',
  chi: 'χ',
  psi: 'ψ',
  omega: 'ω',
  Omega: 'Ω',
  pm: '±',
  mp: '∓',
  times: '×',
  div: '÷',
  cdot: '·',
  ast: '∗',
  circ: '∘',
  deg: '°',
  le: '≤',
  leq: '≤',
  ge: '≥',
  geq: '≥',
  neq: '≠',
  ne: '≠',
  approx: '≈',
  equiv: '≡',
  propto: '∝',
  sim: '∼',
  infty: '∞',
  sum: '∑',
  prod: '∏',
  int: '∫',
  partial: '∂',
  nabla: '∇',
  therefore: '∴',
  because: '∵',
  forall: '∀',
  exists: '∃',
  in: '∈',
  notin: '∉',
  subset: '⊂',
  subseteq: '⊆',
  cup: '∪',
  cap: '∩',
  rightarrow: '→',
  to: '→',
  leftarrow: '←',
  Rightarrow: '⇒',
  implies: '⇒',
  Leftarrow: '⇐',
  leftrightarrow: '↔',
  Leftrightarrow: '⇔',
  iff: '⇔',
  angle: '∠',
  triangle: '△',
  perp: '⊥',
  parallel: '∥',
  dots: '…',
  ldots: '…',
  cdots: '⋯',
  quad: '  ',
  qquad: '    ',
};

const MATH_FUNCS = new Set([
  'sin',
  'cos',
  'tan',
  'cot',
  'sec',
  'csc',
  'arcsin',
  'arccos',
  'arctan',
  'log',
  'ln',
  'exp',
  'lim',
  'max',
  'min',
  'det',
  'gcd',
  'lcm',
]);

class LatexParser {
  private input: string;
  private pos = 0;

  constructor(input: string) {
    this.input = input.trim();
  }

  private peek(): string {
    return this.input[this.pos] || '';
  }

  private eof(): boolean {
    return this.pos >= this.input.length;
  }

  private skipSpaces(): void {
    while (!this.eof() && /\s/.test(this.peek())) {
      this.pos++;
    }
  }

  parseSequence(stopChar?: string): MathNode[] {
    const nodes: MathNode[] = [];
    let guard = 0;
    while (!this.eof() && guard < 2000) {
      guard++;
      const ch = this.peek();
      if (stopChar && ch === stopChar) {
        this.pos++;
        break;
      }
      if (/\s/.test(ch)) {
        this.pos++;
        if (nodes.length > 0 && nodes[nodes.length - 1].type !== 'text') {
          nodes.push({ type: 'text', value: ' ' });
        }
        continue;
      }
      const atom = this.parseAtom();
      if (!atom) continue;

      let sup: MathNode[] | undefined;
      let sub: MathNode[] | undefined;
      this.skipSpaces();
      while (!this.eof() && (this.peek() === '^' || this.peek() === '_')) {
        const scriptOp = this.input[this.pos++];
        this.skipSpaces();
        const arg = this.parseArg();
        if (scriptOp === '^') sup = arg;
        else sub = arg;
        this.skipSpaces();
      }

      if (sup || sub) {
        nodes.push({ type: 'script', base: atom, sup, sub });
      } else {
        nodes.push(atom);
      }
    }
    return nodes;
  }

  private parseArg(): MathNode[] {
    this.skipSpaces();
    if (this.eof()) return [];
    if (this.peek() === '{') {
      this.pos++;
      return this.parseSequence('}');
    }
    const atom = this.parseAtom();
    return atom ? [atom] : [];
  }

  private parseBracketArg(): MathNode[] | undefined {
    this.skipSpaces();
    if (this.peek() !== '[') return undefined;
    this.pos++;
    return this.parseSequence(']');
  }

  private parseAtom(): MathNode | null {
    if (this.eof()) return null;
    const ch = this.peek();

    if (ch === '{') {
      this.pos++;
      return { type: 'group', children: this.parseSequence('}') };
    }

    if (ch === '\\') {
      return this.parseCommand();
    }

    if (ch === '-' || ch === '+' || ch === '=' || ch === '<' || ch === '>') {
      this.pos++;
      const sym = ch === '-' ? '−' : ch;
      return { type: 'symbol', value: ` ${sym} ` };
    }

    // Consume contiguous alphanumeric/punctuation token (stops before ^ _ \ { } [ ] operators)
    const start = this.pos;
    if (/[0-9]/.test(ch)) {
      while (!this.eof() && /[0-9.]/.test(this.peek())) this.pos++;
      return { type: 'text', value: this.input.slice(start, this.pos) };
    }

    this.pos++;
    return { type: 'text', value: ch };
  }

  private parseCommand(): MathNode | null {
    this.pos++; // skip '\'
    if (this.eof()) return { type: 'text', value: '\\' };

    const next = this.peek();
    if (!/[a-zA-Z]/.test(next)) {
      this.pos++;
      if (next === ',' || next === ';' || next === ' ') return { type: 'text', value: ' ' };
      if (next === '!') return null;
      return { type: 'text', value: next };
    }

    const start = this.pos;
    while (!this.eof() && /[a-zA-Z]/.test(this.peek())) {
      this.pos++;
    }
    const cmd = this.input.slice(start, this.pos);

    if (cmd === 'frac' || cmd === 'dfrac' || cmd === 'tfrac') {
      const num = this.parseArg();
      const den = this.parseArg();
      return { type: 'frac', num, den };
    }

    if (cmd === 'sqrt') {
      const index = this.parseBracketArg();
      const body = this.parseArg();
      return { type: 'sqrt', index, body };
    }

    if (cmd === 'text' || cmd === 'mathrm' || cmd === 'mathbf' || cmd === 'operatorname') {
      this.skipSpaces();
      if (this.peek() === '{') {
        this.pos++;
        const startText = this.pos;
        let depth = 1;
        while (!this.eof() && depth > 0) {
          if (this.peek() === '{') depth++;
          else if (this.peek() === '}') depth--;
          if (depth > 0) this.pos++;
        }
        const textVal = this.input.slice(startText, this.pos);
        if (this.peek() === '}') this.pos++;
        return { type: 'text', value: textVal };
      }
      return { type: 'text', value: '' };
    }

    if (cmd === 'left' || cmd === 'right') {
      this.skipSpaces();
      if (!this.eof()) {
        const delim = this.input[this.pos++];
        if (delim === '.') return null;
        if (delim === '\\') {
          const dStart = this.pos;
          while (!this.eof() && /[a-zA-Z]/.test(this.peek())) this.pos++;
          const dCmd = this.input.slice(dStart, this.pos);
          if (dCmd === 'lbrace') return { type: 'symbol', value: '{' };
          if (dCmd === 'rbrace') return { type: 'symbol', value: '}' };
          return { type: 'symbol', value: SYMBOL_MAP[dCmd] || dCmd };
        }
        return { type: 'symbol', value: delim };
      }
      return null;
    }

    if (MATH_FUNCS.has(cmd)) {
      return { type: 'func', name: cmd };
    }

    if (SYMBOL_MAP[cmd]) {
      const mapped = SYMBOL_MAP[cmd];
      const spacedOps = new Set(['±', '∓', '×', '÷', '·', '≤', '≥', '≠', '≈', '≡', '→', '⇒', '⇔', '∈']);
      return { type: 'symbol', value: spacedOps.has(mapped) ? ` ${mapped} ` : mapped };
    }

    return { type: 'text', value: cmd };
  }
}

export function parseLatexNodes(latex: string): MathNode[] {
  try {
    const parser = new LatexParser(latex);
    return parser.parseSequence();
  } catch {
    return [{ type: 'text', value: latex }];
  }
}

function renderNodes(nodes: MathNode[], keyPrefix: string): React.ReactNode {
  return nodes.map((node, idx) => {
    const key = `${keyPrefix}-${idx}`;
    switch (node.type) {
      case 'text':
        return <span key={key}>{node.value}</span>;
      case 'symbol':
        return (
          <span key={key} className="text-cyan-200/95">
            {node.value}
          </span>
        );
      case 'func':
        return (
          <span key={key} className="not-italic font-medium text-cyan-100 mr-0.5">
            {node.name}
          </span>
        );
      case 'group':
        return <span key={key}>{renderNodes(node.children, key)}</span>;
      case 'frac':
        return (
          <span
            key={key}
            className="inline-flex flex-col items-center align-middle mx-1 leading-tight text-[0.9em]"
          >
            <span className="px-1 pb-0.5 border-b border-cyan-300/60 text-center">
              {renderNodes(node.num, `${key}-n`)}
            </span>
            <span className="px-1 pt-0.5 text-center">{renderNodes(node.den, `${key}-d`)}</span>
          </span>
        );
      case 'sqrt':
        return (
          <span key={key} className="inline-flex items-baseline mx-0.5">
            {node.index && node.index.length > 0 && (
              <sup className="text-[0.65em] mr-0.5 text-cyan-200">{renderNodes(node.index, `${key}-i`)}</sup>
            )}
            <span className="text-cyan-300 select-none">√</span>
            <span className="border-t border-cyan-300/70 px-1 pt-0.5 leading-snug">
              {renderNodes(node.body, `${key}-b`)}
            </span>
          </span>
        );
      case 'script':
        return (
          <span key={key} className="inline-flex items-baseline">
            <span>{renderNodes([node.base], `${key}-base`)}</span>
            {node.sub && (
              <sub className="text-[0.72em] leading-none text-slate-200 ml-[1px]">
                {renderNodes(node.sub, `${key}-sub`)}
              </sub>
            )}
            {node.sup && (
              <sup className="text-[0.72em] leading-none text-cyan-200 ml-[1px]">
                {renderNodes(node.sup, `${key}-sup`)}
              </sup>
            )}
          </span>
        );
      default:
        return null;
    }
  });
}

interface MathRendererProps {
  latex: string;
  display?: boolean;
}

export const MathRenderer: React.FC<MathRendererProps> = ({ latex, display = false }) => {
  const nodes = parseLatexNodes(latex);

  if (display) {
    return (
      <div
        data-testid="math-block"
        className="my-2.5 px-3.5 py-2.5 rounded-xl bg-[#091525] border border-[#20C8F5]/20 overflow-x-auto text-center"
      >
        <span className="inline-block font-serif text-[16px] tracking-wide text-[#F3F7FC] whitespace-nowrap">
          {renderNodes(nodes, 'blk')}
        </span>
      </div>
    );
  }

  return (
    <span
      data-testid="math-inline"
      className="inline-flex items-baseline font-serif text-[15px] text-[#F3F7FC] px-0.5"
    >
      {renderNodes(nodes, 'inl')}
    </span>
  );
};
