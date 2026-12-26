export interface BooleanAST {
  type: 'VAR' | 'CONST' | 'NOT' | 'AND' | 'OR' | 'XOR' | 'XNOR' | 'NAND' | 'NOR';
  name?: string;
  value?: boolean;
  left?: BooleanAST;
  right?: BooleanAST;
  child?: BooleanAST;
}

export interface TruthTableRow {
  inputs: Record<string, 0 | 1>;
  output: 0 | 1;
  index: number;
}

export interface BooleanAnalysisResult {
  valid: boolean;
  error?: string;
  variables: string[];
  rows: TruthTableRow[];
  minterms: number[];
  maxterms: number[];
  canonicalSOP: string;
  canonicalPOS: string;
  simplifiedSOP: string;
  ast?: BooleanAST;
}

interface Token {
  type:
    | 'VAR'
    | 'CONST'
    | 'LPAREN'
    | 'RPAREN'
    | 'NOT_PREFIX'
    | 'NOT_POSTFIX'
    | 'AND'
    | 'OR'
    | 'XOR'
    | 'XNOR'
    | 'NAND'
    | 'NOR';
  value: string;
  pos: number;
}

export function tokenizeBoolean(expr: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  const s = expr.trim();

  while (i < s.length) {
    const ch = s[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (ch === '(') {
      tokens.push({ type: 'LPAREN', value: '(', pos: i });
      i++;
      continue;
    }
    if (ch === ')') {
      tokens.push({ type: 'RPAREN', value: ')', pos: i });
      i++;
      continue;
    }
    if (ch === "'" || ch === '̄') {
      tokens.push({ type: 'NOT_POSTFIX', value: "'", pos: i });
      i++;
      continue;
    }
    if (ch === '!' || ch === '~' || ch === '¬') {
      tokens.push({ type: 'NOT_PREFIX', value: ch, pos: i });
      i++;
      continue;
    }
    if (ch === '*' || ch === '&' || ch === '·' || ch === '.') {
      tokens.push({ type: 'AND', value: ch, pos: i });
      i++;
      continue;
    }
    if (ch === '+' || ch === '|') {
      tokens.push({ type: 'OR', value: ch, pos: i });
      i++;
      continue;
    }
    if (ch === '^' || ch === '⊕') {
      tokens.push({ type: 'XOR', value: ch, pos: i });
      i++;
      continue;
    }
    if (ch === '0' || ch === '1') {
      tokens.push({ type: 'CONST', value: ch, pos: i });
      i++;
      continue;
    }
    if (/[A-Za-z]/.test(ch)) {
      let word = '';
      const start = i;
      while (i < s.length && /[A-Za-z0-9_]/.test(s[i])) {
        word += s[i];
        i++;
      }
      const upper = word.toUpperCase();
      if (upper === 'AND') tokens.push({ type: 'AND', value: word, pos: start });
      else if (upper === 'OR') tokens.push({ type: 'OR', value: word, pos: start });
      else if (upper === 'NOT') tokens.push({ type: 'NOT_PREFIX', value: word, pos: start });
      else if (upper === 'XOR') tokens.push({ type: 'XOR', value: word, pos: start });
      else if (upper === 'XNOR') tokens.push({ type: 'XNOR', value: word, pos: start });
      else if (upper === 'NAND') tokens.push({ type: 'NAND', value: word, pos: start });
      else if (upper === 'NOR') tokens.push({ type: 'NOR', value: word, pos: start });
      else if (word.length > 1 && /^[A-Za-z]+$/.test(word)) {
        // Support implicit multiplication like AB or ABC
        for (let k = 0; k < word.length; k++) {
          if (k > 0) tokens.push({ type: 'AND', value: '*', pos: start + k });
          tokens.push({ type: 'VAR', value: word[k].toUpperCase(), pos: start + k });
        }
      } else {
        tokens.push({ type: 'VAR', value: word.toUpperCase(), pos: start });
      }
      continue;
    }
    throw new Error(`Unexpected symbol "${ch}" at position ${i + 1}`);
  }

  // Insert implicit AND where needed (e.g. A(B+C), (A)(B), A'B, )B)
  const expanded: Token[] = [];
  for (let k = 0; k < tokens.length; k++) {
    const curr = tokens[k];
    expanded.push(curr);
    if (k + 1 < tokens.length) {
      const next = tokens[k + 1];
      const currEndsOperand =
        curr.type === 'VAR' ||
        curr.type === 'CONST' ||
        curr.type === 'RPAREN' ||
        curr.type === 'NOT_POSTFIX';
      const nextStartsOperand =
        next.type === 'VAR' ||
        next.type === 'CONST' ||
        next.type === 'LPAREN' ||
        next.type === 'NOT_PREFIX';
      if (currEndsOperand && nextStartsOperand) {
        expanded.push({ type: 'AND', value: '·', pos: curr.pos });
      }
    }
  }
  return expanded;
}

class Parser {
  private tokens: Token[];
  private idx = 0;

  constructor(tokens: Token[]) {
    this.tokens = tokens;
  }

  private peek(): Token | undefined {
    return this.tokens[this.idx];
  }

  private consume(): Token {
    return this.tokens[this.idx++];
  }

  parse(): BooleanAST {
    if (this.tokens.length === 0) {
      throw new Error('Expression is empty');
    }
    const node = this.parseOr();
    if (this.idx < this.tokens.length) {
      const tok = this.peek()!;
      throw new Error(`Unexpected token "${tok.value}" at position ${tok.pos + 1}`);
    }
    return node;
  }

  // Lowest precedence: OR, NOR
  private parseOr(): BooleanAST {
    let left = this.parseXor();
    while (this.peek()?.type === 'OR' || this.peek()?.type === 'NOR') {
      const op = this.consume();
      const right = this.parseXor();
      left = { type: op.type === 'OR' ? 'OR' : 'NOR', left, right };
    }
    return left;
  }

  // Medium precedence: XOR, XNOR
  private parseXor(): BooleanAST {
    let left = this.parseAnd();
    while (this.peek()?.type === 'XOR' || this.peek()?.type === 'XNOR') {
      const op = this.consume();
      const right = this.parseAnd();
      left = { type: op.type === 'XOR' ? 'XOR' : 'XNOR', left, right };
    }
    return left;
  }

  // Higher precedence: AND, NAND
  private parseAnd(): BooleanAST {
    let left = this.parseUnary();
    while (this.peek()?.type === 'AND' || this.peek()?.type === 'NAND') {
      const op = this.consume();
      const right = this.parseUnary();
      left = { type: op.type === 'AND' ? 'AND' : 'NAND', left, right };
    }
    return left;
  }

  // Prefix NOT
  private parseUnary(): BooleanAST {
    if (this.peek()?.type === 'NOT_PREFIX') {
      this.consume();
      const child = this.parseUnary();
      return { type: 'NOT', child };
    }
    return this.parsePostfix();
  }

  // Postfix '
  private parsePostfix(): BooleanAST {
    let node = this.parsePrimary();
    while (this.peek()?.type === 'NOT_POSTFIX') {
      this.consume();
      node = { type: 'NOT', child: node };
    }
    return node;
  }

  private parsePrimary(): BooleanAST {
    const tok = this.peek();
    if (!tok) {
      throw new Error('Unexpected end of expression');
    }
    if (tok.type === 'VAR') {
      this.consume();
      return { type: 'VAR', name: tok.value };
    }
    if (tok.type === 'CONST') {
      this.consume();
      return { type: 'CONST', value: tok.value === '1' };
    }
    if (tok.type === 'LPAREN') {
      this.consume();
      const inner = this.parseOr();
      if (this.peek()?.type !== 'RPAREN') {
        throw new Error('Missing closing parenthesis ")"');
      }
      this.consume();
      return inner;
    }
    throw new Error(`Expected variable or "(" near "${tok.value}"`);
  }
}

export function extractVariables(ast: BooleanAST): string[] {
  const vars = new Set<string>();
  const walk = (n: BooleanAST) => {
    if (n.type === 'VAR' && n.name) vars.add(n.name);
    if (n.child) walk(n.child);
    if (n.left) walk(n.left);
    if (n.right) walk(n.right);
  };
  walk(ast);
  return Array.from(vars).sort();
}

export function evaluateAST(ast: BooleanAST, env: Record<string, 0 | 1>): 0 | 1 {
  switch (ast.type) {
    case 'VAR':
      return env[ast.name!] ?? 0;
    case 'CONST':
      return ast.value ? 1 : 0;
    case 'NOT':
      return evaluateAST(ast.child!, env) === 1 ? 0 : 1;
    case 'AND':
      return evaluateAST(ast.left!, env) & evaluateAST(ast.right!, env) ? 1 : 0;
    case 'OR':
      return evaluateAST(ast.left!, env) | evaluateAST(ast.right!, env) ? 1 : 0;
    case 'XOR':
      return evaluateAST(ast.left!, env) ^ evaluateAST(ast.right!, env) ? 1 : 0;
    case 'XNOR':
      return evaluateAST(ast.left!, env) === evaluateAST(ast.right!, env) ? 1 : 0;
    case 'NAND':
      return (evaluateAST(ast.left!, env) & evaluateAST(ast.right!, env)) === 1 ? 0 : 1;
    case 'NOR':
      return (evaluateAST(ast.left!, env) | evaluateAST(ast.right!, env)) === 1 ? 0 : 1;
  }
}

/**
 * Exact Quine-McCluskey minimizer for up to 5 variables
 */
export function simplifyMinterms(
  minterms: number[],
  vars: string[],
  dontCares: number[] = []
): string {
  const n = vars.length;
  if (n === 0) return minterms.includes(0) ? '1' : '0';
  const total = 1 << n;
  if (minterms.length === 0) return '0';
  if (minterms.length + dontCares.length === total && minterms.length > 0) {
    // Check if all non-dontCares cover everything (if minterms == total)
    if (minterms.length === total) return '1';
  }

  interface Implicant {
    bits: string; // e.g. '10-1'
    covered: Set<number>;
    used: boolean;
  }

  const allTerms = Array.from(new Set([...minterms, ...dontCares])).sort((a, b) => a - b);
  let groups: Map<number, Implicant[]> = new Map();

  for (const m of allTerms) {
    const bin = m.toString(2).padStart(n, '0');
    const ones = bin.split('').filter((c) => c === '1').length;
    if (!groups.has(ones)) groups.set(ones, []);
    groups.get(ones)!.push({ bits: bin, covered: new Set([m]), used: false });
  }

  const primeImplicants: Implicant[] = [];

  while (groups.size > 0) {
    const nextGroups: Map<number, Implicant[]> = new Map();
    const seenBits = new Set<string>();
    const keys = Array.from(groups.keys()).sort((a, b) => a - b);

    for (let idx = 0; idx < keys.length - 1; idx++) {
      const k1 = keys[idx];
      const k2 = keys[idx + 1];
      if (k2 !== k1 + 1) continue;
      const g1 = groups.get(k1)!;
      const g2 = groups.get(k2)!;

      for (const a of g1) {
        for (const b of g2) {
          let diff = 0;
          let diffPos = -1;
          for (let p = 0; p < n; p++) {
            if (a.bits[p] !== b.bits[p]) {
              diff++;
              diffPos = p;
              if (diff > 1) break;
            }
          }
          if (diff === 1) {
            a.used = true;
            b.used = true;
            const mergedBits =
              a.bits.slice(0, diffPos) + '-' + a.bits.slice(diffPos + 1);
            if (!seenBits.has(mergedBits)) {
              seenBits.add(mergedBits);
              const ones = mergedBits.split('').filter((c) => c === '1').length;
              if (!nextGroups.has(ones)) nextGroups.set(ones, []);
              nextGroups.get(ones)!.push({
                bits: mergedBits,
                covered: new Set([...a.covered, ...b.covered]),
                used: false,
              });
            }
          }
        }
      }
    }

    for (const list of groups.values()) {
      for (const imp of list) {
        if (!imp.used) {
          primeImplicants.push(imp);
        }
      }
    }
    groups = nextGroups;
  }

  // Deduplicate prime implicants
  const uniquePI: Implicant[] = [];
  const piSet = new Set<string>();
  for (const pi of primeImplicants) {
    if (!piSet.has(pi.bits)) {
      piSet.add(pi.bits);
      uniquePI.push(pi);
    }
  }

  // Filter to only cover required minterms
  const remaining = new Set(minterms);
  const selected: Implicant[] = [];

  // Essential prime implicants
  for (const m of minterms) {
    const covering = uniquePI.filter((pi) => pi.covered.has(m));
    if (covering.length === 1) {
      const ess = covering[0];
      if (!selected.includes(ess)) {
        selected.push(ess);
        for (const c of ess.covered) remaining.delete(c);
      }
    }
  }

  // Greedy cover for remaining minterms (prefers fewer literals)
  while (remaining.size > 0) {
    let best: Implicant | null = null;
    let bestScore = -1;
    for (const pi of uniquePI) {
      if (selected.includes(pi)) continue;
      let count = 0;
      for (const m of remaining) {
        if (pi.covered.has(m)) count++;
      }
      if (count === 0) continue;
      const dashes = pi.bits.split('').filter((c) => c === '-').length;
      const score = count * 100 + dashes;
      if (score > bestScore) {
        bestScore = score;
        best = pi;
      }
    }
    if (!best) break;
    selected.push(best);
    for (const c of best.covered) remaining.delete(c);
  }

  if (selected.length === 0) return '0';
  if (selected.some((pi) => pi.bits === '-'.repeat(n))) return '1';

  const sep = vars.some((v) => v.length > 1) ? ' · ' : '';

  return selected
    .map((pi) => {
      const term = pi.bits
        .split('')
        .map((b, idx) => {
          if (b === '-') return '';
          return b === '1' ? vars[idx] : `${vars[idx]}'`;
        })
        .filter(Boolean)
        .join(sep);
      return term || '1';
    })
    .join(' + ');
}

export function analyzeBooleanExpression(
  expr: string,
  forcedVars?: string[]
): BooleanAnalysisResult {
  try {
    const tokens = tokenizeBoolean(expr);
    const ast = new Parser(tokens).parse();
    const extracted = extractVariables(ast);
    const variables = forcedVars && forcedVars.length > 0 ? forcedVars : extracted;

    if (variables.length === 0) {
      const val = evaluateAST(ast, {});
      return {
        valid: true,
        variables: [],
        rows: [{ inputs: {}, output: val, index: 0 }],
        minterms: val === 1 ? [0] : [],
        maxterms: val === 0 ? [0] : [],
        canonicalSOP: val === 1 ? '1' : '0',
        canonicalPOS: val === 1 ? '1' : '0',
        simplifiedSOP: val === 1 ? '1' : '0',
        ast,
      };
    }

    if (variables.length > 5) {
      return {
        valid: false,
        error: 'Maximum of 5 input variables supported for truth table generation.',
        variables,
        rows: [],
        minterms: [],
        maxterms: [],
        canonicalSOP: '',
        canonicalPOS: '',
        simplifiedSOP: '',
      };
    }

    // Validate that all extracted vars exist in variables
    for (const v of extracted) {
      if (!variables.includes(v)) {
        return {
          valid: false,
          error: `Variable "${v}" is outside the selected variable set (${variables.join(', ')}).`,
          variables,
          rows: [],
          minterms: [],
          maxterms: [],
          canonicalSOP: '',
          canonicalPOS: '',
          simplifiedSOP: '',
        };
      }
    }

    const rowCount = 1 << variables.length;
    const rows: TruthTableRow[] = [];
    const minterms: number[] = [];
    const maxterms: number[] = [];

    for (let i = 0; i < rowCount; i++) {
      const inputs: Record<string, 0 | 1> = {};
      for (let bit = 0; bit < variables.length; bit++) {
        const shift = variables.length - 1 - bit;
        inputs[variables[bit]] = ((i >> shift) & 1) as 0 | 1;
      }
      const output = evaluateAST(ast, inputs);
      rows.push({ inputs, output, index: i });
      if (output === 1) minterms.push(i);
      else maxterms.push(i);
    }

    const canonicalSep = variables.some((v) => v.length > 1) ? ' · ' : '';
    const canonicalSOP =
      minterms.length === 0
        ? '0'
        : minterms
            .map((m) =>
              variables
                .map((v, idx) => {
                  const val = (m >> (variables.length - 1 - idx)) & 1;
                  return val === 1 ? v : `${v}'`;
                })
                .join(canonicalSep)
            )
            .join(' + ');

    const canonicalPOS =
      maxterms.length === 0
        ? '1'
        : maxterms
            .map((m) => {
              const inner = variables
                .map((v, idx) => {
                  const val = (m >> (variables.length - 1 - idx)) & 1;
                  return val === 0 ? v : `${v}'`;
                })
                .join(' + ');
              return `(${inner})`;
            })
            .join(' · ');

    const simplifiedSOP = simplifyMinterms(minterms, variables);

    return {
      valid: true,
      variables,
      rows,
      minterms,
      maxterms,
      canonicalSOP,
      canonicalPOS,
      simplifiedSOP,
      ast,
    };
  } catch (err) {
    return {
      valid: false,
      error: err instanceof Error ? err.message : 'Invalid Boolean expression',
      variables: forcedVars ?? [],
      rows: [],
      minterms: [],
      maxterms: [],
      canonicalSOP: '',
      canonicalPOS: '',
      simplifiedSOP: '',
    };
  }
}
