import React from 'react';

// Unicode subscript and superscript maps
const superscriptMap = {
  '0':'⁰','1':'¹','2':'²','3':'³','4':'⁴','5':'⁵','6':'⁶','7':'⁷','8':'⁸','9':'⁹',
  '+':'⁺','-':'⁻','=':'⁼','(':'⁽',')':'⁾',
  'a':'ᵃ','b':'ᵇ','c':'ᶜ','d':'ᵈ','e':'ᵉ','f':'ᶠ','g':'ᵍ','h':'ʰ','i':'ⁱ','j':'ʲ','k':'ᵏ','l':'ˡ','m':'ᵐ','n':'ⁿ','o':'ᵒ','p':'ᵖ','r':'ʳ','s':'ˢ','t':'ᵗ','u':'ᵘ','v':'ᵛ','w':'ʷ','x':'ˣ','y':'ʸ','z':'ᶻ',
  'A':'ᴬ','B':'ᴮ','D':'ᴰ','E':'ᴱ','G':'ᴳ','H':'ᴴ','I':'ᴵ','J':'ᴶ','K':'ᴷ','L':'ᴸ','M':'ᴹ','N':'ᴺ','O':'ᴼ','P':'ᴾ','R':'ᴿ','T':'ᵀ','U':'ᵁ','V':'ⱽ','W':'ᵂ'
};

const subscriptMap = {
  '0':'₀','1':'₁','2':'₂','3':'₃','4':'₄','5':'₅','6':'₆','7':'₇','8':'₈','9':'₉',
  '+':'₊','-':'₋','=':'₌','(':'₍',')':'₎',
  'a':'ₐ','e':'ₑ','h':'ₕ','i':'ᵢ','j':'ⱼ','k':'ₖ','l':'ₗ','m':'ₘ','n':'ₙ','o':'ₒ','p':'ₚ','r':'ᵣ','s':'ₛ','t':'ₜ','u':'ᵤ','v':'ᵥ','x':'ₓ',
  'A':'ₐ','E':'ₑ','H':'ₕ','I':'ᵢ','J':'ⱼ','K':'ₖ','L':'ₗ','M':'ₘ','N':'ₙ','O':'ₒ','P':'ₚ','R':'ᵣ','S':'ₛ','T':'ₜ','U':'ᵤ','V':'ᵥ','X':'ₓ'
};

function toSuperscript(str) {
  const allMapped = str.split('').every(c => superscriptMap[c] !== undefined);
  if (allMapped) {
    return str.split('').map(c => superscriptMap[c]).join('');
  }
  return '^' + str;
}

function toSubscript(str) {
  const allMapped = str.split('').every(c => subscriptMap[c] !== undefined);
  if (allMapped) {
    return str.split('').map(c => subscriptMap[c]).join('');
  }
  return '_' + str;
}

// Clean LaTeX / math tokens inside $...$ or $$...$$
export function cleanMathLaTeX(text) {
  if (!text) return '';

  return text
    // Replace \text{...}
    .replace(/\\text\{([^}]+)\}/g, '$1')
    // Greek uppercase
    .replace(/\\Omega/g, 'Ω')
    .replace(/\\Delta/g, 'Δ')
    .replace(/\\Gamma/g, 'Γ')
    .replace(/\\Sigma/g, 'Σ')
    .replace(/\\Phi/g, 'Φ')
    .replace(/\\Psi/g, 'Ψ')
    .replace(/\\Theta/g, 'Θ')
    .replace(/\\Lambda/g, 'Λ')
    // Greek lowercase
    .replace(/\\omega/g, 'ω')
    .replace(/\\delta/g, 'δ')
    .replace(/\\pi/g, 'π')
    .replace(/\\theta/g, 'θ')
    .replace(/\\alpha/g, 'α')
    .replace(/\\beta/g, 'β')
    .replace(/\\gamma/g, 'γ')
    .replace(/\\lambda/g, 'λ')
    .replace(/\\mu/g, 'μ')
    .replace(/\\sigma/g, 'σ')
    .replace(/\\phi/g, 'φ')
    .replace(/\\psi/g, 'ψ')
    .replace(/\\tau/g, 'τ')
    .replace(/\\eta/g, 'η')
    .replace(/\\rho/g, 'ρ')
    .replace(/\\epsilon/g, 'ε')
    // Operations & Logic/Sets
    .replace(/\\le|\\leq/g, '≤')
    .replace(/\\ge|\\geq/g, '≥')
    .replace(/\\neq/g, '≠')
    .replace(/\\times/g, ' × ')
    .replace(/\\cdot/g, ' · ')
    .replace(/\\approx/g, ' ≈ ')
    .replace(/\\in/g, ' ∈ ')
    .replace(/\\infty/g, ' ∞ ')
    .replace(/\\pm/g, ' ± ')
    .replace(/\\div/g, ' ÷ ')
    .replace(/\\oplus/g, ' ⊕ ')
    .replace(/\\otimes/g, ' ⊗ ')
    .replace(/\\odot/g, ' ⊙ ')
    .replace(/\\cap/g, ' ∩ ')
    .replace(/\\cup/g, ' ∪ ')
    .replace(/\\subset/g, ' ⊂ ')
    .replace(/\\subseteq/g, ' ⊆ ')
    .replace(/\\supset/g, ' ⊃ ')
    .replace(/\\supseteq/g, ' ⊇ ')
    .replace(/\\land|\\wedge/g, ' ∧ ')
    .replace(/\\lor|\\vee/g, ' ∨ ')
    .replace(/\\neg|\\lnot/g, ' ¬ ')
    .replace(/\\implies/g, ' ⇒ ')
    .replace(/\\iff/g, ' ⇔ ')
    .replace(/\\&/g, '&')
    // Fractions \frac{A}{B}
    .replace(/\\frac\{([^}]+)\}\{([^}]+)\}/g, '($1)/($2)')
    // Square roots
    .replace(/\\sqrt\{([^}]+)\}/g, '√($1)')
    .replace(/\\sqrt(\w)/g, '√$1')
    // Superscripts & Subscripts
    .replace(/\^\{?([0-9a-zA-Z+-]+)\}?/g, (_, exp) => toSuperscript(exp))
    .replace(/\_\{?([0-9a-zA-Z+-]+)\}?/g, (_, sub) => toSubscript(sub));
}

// Clean loose symbols in plain text
function formatLooseSymbols(text) {
  if (!text) return '';
  return text
    .replace(/\\le|\\leq/g, '≤')
    .replace(/\\ge|\\geq/g, '≥')
    .replace(/\\neq/g, '≠')
    .replace(/\\times/g, '×')
    .replace(/\\cdot/g, '·')
    .replace(/\\approx/g, '≈')
    .replace(/\\in/g, '∈')
    .replace(/\\infty/g, '∞')
    .replace(/\\pm/g, '±')
    .replace(/\\Omega/g, 'Ω')
    .replace(/\\mu/g, 'μ')
    .replace(/\\pi/g, 'π')
    .replace(/\\text\{([^}]+)\}/g, '$1')
    .replace(/\\oplus/g, ' ⊕ ')
    .replace(/\\&/g, '&');
}

// Inline Markdown Parser
export function renderInlineText(text) {
  if (!text) return null;

  // regex to match: inline math $...$, code `...`, bold **...** or __...__, italic *...* or _..._
  const regex = /(`[^`]+`|\*\*[^*]+\*\*|__[^*]+__|\*[^*]+\*|_[^_]+_|\$[^$]+\$)/g;
  const parts = text.split(regex);

  return parts.map((part, index) => {
    if (!part) return null;

    // Inline math $...$
    if (part.startsWith('$') && part.endsWith('$')) {
      const mathContent = part.slice(1, -1);
      return (
        <span 
          key={index} 
          style={{ 
            fontFamily: '"Times New Roman", Times, serif', 
            fontStyle: 'italic',
            fontWeight: '600',
            color: '#fff',
            letterSpacing: '0.02em',
            padding: '0 0.1rem'
          }}
        >
          {cleanMathLaTeX(mathContent)}
        </span>
      );
    }

    // Inline code `...`
    if (part.startsWith('`') && part.endsWith('`')) {
      const codeContent = part.slice(1, -1);
      return (
        <code
          key={index}
          style={{
            background: 'rgba(255, 255, 255, 0.08)',
            color: '#38bdf8',
            padding: '0.15rem 0.4rem',
            borderRadius: '5px',
            fontSize: '0.88em',
            fontFamily: 'var(--font-mono)',
            border: '1px solid rgba(255, 255, 255, 0.1)',
            margin: '0 2px'
          }}
        >
          {codeContent}
        </code>
      );
    }

    // Bold **...** or __...__
    if ((part.startsWith('**') && part.endsWith('**')) || (part.startsWith('__') && part.endsWith('__'))) {
      const boldContent = part.slice(2, -2);
      return (
        <strong key={index} style={{ color: '#fff', fontWeight: 700 }}>
          {renderInlineText(boldContent)}
        </strong>
      );
    }

    // Italic *...* or _..._
    if ((part.startsWith('*') && part.endsWith('*')) || (part.startsWith('_') && part.endsWith('_'))) {
      const italicContent = part.slice(1, -1);
      return (
        <em key={index} style={{ fontStyle: 'italic', color: 'var(--text-main)' }}>
          {renderInlineText(italicContent)}
        </em>
      );
    }

    // Plain text
    return <span key={index}>{formatLooseSymbols(part)}</span>;
  });
}

export default function FormattedResponse({ text, className = '' }) {
  if (!text) return null;

  // Clean carriage returns
  const normalizedText = text.replace(/\r\n/g, '\n');
  const lines = normalizedText.split('\n');

  const elements = [];
  let inCodeBlock = false;
  let codeBlockBuffer = [];
  let codeBlockLang = '';
  
  let inMathBlock = false;
  let mathBlockBuffer = [];

  let listBuffer = [];
  let listType = null; // 'bullet' | 'ordered'

  const flushList = () => {
    if (listBuffer.length === 0) return;
    const items = listBuffer.map((item, idx) => (
      <li key={idx} style={{ marginBottom: '0.4rem', lineHeight: '1.6' }}>
        {renderInlineText(item)}
      </li>
    ));
    
    const ListTag = listType === 'ordered' ? 'ol' : 'ul';
    elements.push(
      <ListTag 
        key={`list-${elements.length}`} 
        style={{ 
          paddingLeft: '1.5rem', 
          marginBottom: '1rem', 
          listStyleType: listType === 'ordered' ? 'decimal' : 'disc',
          color: 'var(--text-main)'
        }}
      >
        {items}
      </ListTag>
    );
    listBuffer = [];
    listType = null;
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // Inside a multi-line code block
    if (inCodeBlock) {
      if (line.trim().startsWith('```')) {
        inCodeBlock = false;
        elements.push(
          <div
            key={`code-${i}`}
            style={{
              background: '#070a13',
              border: '1px solid var(--border-color)',
              borderRadius: '8px',
              padding: '1rem',
              margin: '0.85rem 0',
              overflowX: 'auto'
            }}
          >
            {codeBlockLang && (
              <div style={{ fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: '0.5rem', borderBottom: '1px solid rgba(255,255,255,0.05)', paddingBottom: '0.25rem', fontFamily: 'var(--font-mono)' }}>
                {codeBlockLang}
              </div>
            )}
            <pre
              style={{
                margin: 0,
                color: '#38bdf8',
                fontFamily: 'var(--font-mono)',
                fontSize: '0.88rem',
                lineHeight: '1.5',
                whiteSpace: 'pre'
              }}
            >
              {codeBlockBuffer.join('\n')}
            </pre>
          </div>
        );
        codeBlockBuffer = [];
        codeBlockLang = '';
      } else {
        codeBlockBuffer.push(line);
      }
      continue;
    }

    // Inside a multi-line display math block
    if (inMathBlock) {
      if (line.trim().endsWith('$$')) {
        inMathBlock = false;
        const lineContent = line.trim();
        const content = (mathBlockBuffer.join('\n') + '\n' + lineContent.slice(0, lineContent.endsWith('$$') ? -2 : lineContent.length)).trim();
        elements.push(
          <div
            key={`math-${i}`}
            style={{
              display: 'flex',
              justifyContent: 'center',
              alignItems: 'center',
              padding: '0.85rem 1.2rem',
              margin: '1rem 0',
              background: 'rgba(255, 255, 255, 0.02)',
              border: '1px solid rgba(255, 255, 255, 0.05)',
              borderRadius: '8px',
              fontFamily: '"Times New Roman", Times, serif',
              fontStyle: 'italic',
              fontSize: '1.15rem',
              color: '#fff',
              letterSpacing: '0.04em',
              textAlign: 'center',
              overflowX: 'auto'
            }}
          >
            {cleanMathLaTeX(content)}
          </div>
        );
        mathBlockBuffer = [];
      } else {
        mathBlockBuffer.push(line);
      }
      continue;
    }

    const trimmed = line.trim();

    // Horizontal Rule
    if (trimmed === '---' || trimmed === '***' || trimmed === '___') {
      flushList();
      elements.push(<hr key={`hr-${i}`} style={{ border: 'none', borderTop: '1px solid var(--border-color)', margin: '1.5rem 0' }} />);
      continue;
    }

    // Code block start
    if (trimmed.startsWith('```')) {
      flushList();
      inCodeBlock = true;
      codeBlockLang = trimmed.slice(3).trim();
      continue;
    }

    // Math block start
    if (trimmed.startsWith('$$')) {
      flushList();
      if (trimmed.endsWith('$$') && trimmed.length > 2) {
        // Single line math block
        const content = trimmed.slice(2, -2);
        elements.push(
          <div
            key={`math-single-${i}`}
            style={{
              display: 'flex',
              justifyContent: 'center',
              alignItems: 'center',
              padding: '0.85rem 1.2rem',
              margin: '1rem 0',
              background: 'rgba(255, 255, 255, 0.02)',
              border: '1px solid rgba(255, 255, 255, 0.05)',
              borderRadius: '8px',
              fontFamily: '"Times New Roman", Times, serif',
              fontStyle: 'italic',
              fontSize: '1.15rem',
              color: '#fff',
              letterSpacing: '0.04em',
              textAlign: 'center',
              overflowX: 'auto'
            }}
          >
            {cleanMathLaTeX(content)}
          </div>
        );
      } else {
        inMathBlock = true;
      }
      continue;
    }

    // Headings
    if (trimmed.startsWith('#')) {
      flushList();
      const match = trimmed.match(/^(#{1,6})\s+(.*)$/);
      if (match) {
        const level = match[1].length;
        const headingText = match[2];
        const Tag = `h${Math.min(level + 1, 6)}`;
        
        // Font sizing according to level
        let style = { marginTop: '1.25rem', marginBottom: '0.6rem', color: '#fff', fontWeight: 600 };
        if (level === 1) style.fontSize = '1.4rem';
        else if (level === 2) style.fontSize = '1.25rem';
        else if (level === 3) style.fontSize = '1.12rem';
        else style.fontSize = '1rem';

        elements.push(
          <Tag key={`h-${i}`} style={style}>
            {renderInlineText(headingText)}
          </Tag>
        );
        continue;
      }
    }

    // Check list item matches
    const bulletMatch = line.match(/^(\s*)[*+-]\s+(.*)$/);
    const orderedMatch = line.match(/^(\s*)\d+\.\s+(.*)$/);

    if (bulletMatch) {
      if (listType && listType !== 'bullet') {
        flushList();
      }
      listType = 'bullet';
      listBuffer.push(bulletMatch[2]);
      continue;
    }

    if (orderedMatch) {
      if (listType && listType !== 'ordered') {
        flushList();
      }
      listType = 'ordered';
      listBuffer.push(orderedMatch[2]);
      continue;
    }

    // Blank lines
    if (trimmed === '') {
      flushList();
      elements.push(<div key={`empty-${i}`} style={{ height: '0.5rem' }} />);
      continue;
    }

    // Plain Paragraph
    flushList();
    elements.push(
      <p
        key={`p-${i}`}
        style={{
          fontSize: '0.94rem',
          lineHeight: '1.6',
          color: 'var(--text-main)',
          margin: '0.5rem 0',
          wordBreak: 'break-word'
        }}
      >
        {renderInlineText(line)}
      </p>
    );
  }

  // Flush any final list
  flushList();

  return (
    <div className={`formatted-response ${className}`} style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
      {elements}
    </div>
  );
}
