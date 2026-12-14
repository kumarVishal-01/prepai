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
export function formatLooseSymbols(text) {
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
    .replace(/\\&/g, '&')
    // Subscripts & Superscripts in loose text (e.g. nums_i, 10^5) with boundary checking
    .replace(/([0-9a-zA-Z])\^\{([^}]+)\}/g, (match, base, exp) => `${base}${toSuperscript(exp)}`)
    .replace(/([0-9a-zA-Z])\^([0-9a-zA-Z+-])\b/g, (match, base, exp) => {
      const mapped = superscriptMap[exp];
      return mapped ? `${base}${mapped}` : `${base}^${exp}`;
    })
    .replace(/([a-zA-Z])\_\{([^}]+)\}/g, (match, base, sub) => `${base}${toSubscript(sub)}`)
    .replace(/([a-zA-Z])\_([0-9a-zA-Z])\b/g, (match, base, sub) => {
      const mapped = subscriptMap[sub];
      return mapped ? `${base}${mapped}` : `${base}_${sub}`;
    });
}

// Keep backward compatibility if other components import this
export function formatMathAndSymbols(text) {
  return formatLooseSymbols(text);
}

// Inline Markdown & LaTeX Parser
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
            fontFamily: 'Consolas, Monaco, "Andale Mono", "Ubuntu Mono", monospace',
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

/**
 * Main LeetCode / Codeforces Problem Statement Viewer Component
 */
export default function FormattedQuestion({ questionText, className = '', excludeConstraintsAndExamples = false }) {
  if (!questionText) return null;

  // Clean raw escape chars
  let rawText = questionText.replace(/\\n/g, '\n').trim();

  if (excludeConstraintsAndExamples) {
    const lines = rawText.split('\n');
    const resultLines = [];
    let inSkippedSection = false;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const trimmed = line.trim();

      // Check if this line is a header we want to skip or keep
      let isHeader = false;
      let headerType = null; // 'skip', 'keep'

      if (/^\#\#\#?\s*/.test(trimmed) || /^\*\*(Example \d+|Constraints|Follow-up|Problem Statement)\:\*\*/i.test(trimmed) || /^(Example \d+|Constraints|Follow-up)\:/i.test(trimmed)) {
        isHeader = true;
        const cleanHeader = trimmed.replace(/^[#\*\s]+|[:\*#\s]+$/g, '').trim();
        if (/^(Example \d+|Constraints)/i.test(cleanHeader)) {
          headerType = 'skip';
        } else {
          headerType = 'keep';
        }
      }

      if (isHeader) {
        if (headerType === 'skip') {
          inSkippedSection = true;
        } else {
          inSkippedSection = false;
        }
      }

      if (!inSkippedSection) {
        resultLines.push(line);
      }
    }
    rawText = resultLines.join('\n').trim();
  }

  // Split text into paragraphs/sections
  const lines = rawText.split('\n');

  const elements = [];
  let inCodeBlock = false;
  let codeBlockBuffer = [];
  let currentSection = null; // 'example', 'constraints', 'general'
  let exampleBuffer = [];

  const flushExampleBuffer = (keyIndex) => {
    if (exampleBuffer.length === 0) return;
    const exampleText = exampleBuffer.join('\n');
    exampleBuffer = [];

    // Parse Input, Output, Explanation from example text
    const inputMatch = exampleText.match(/Input:\s*([^\n]+)/i);
    const outputMatch = exampleText.match(/Output:\s*([^\n]+)/i);
    const explanationMatch = exampleText.match(/Explanation:\s*([\s\S]+)/i);

    elements.push(
      <div
        key={`example-${keyIndex}`}
        style={{
          background: 'rgba(15, 23, 42, 0.6)',
          borderLeft: '3px solid var(--primary)',
          border: '1px solid rgba(255, 255, 255, 0.08)',
          borderRadius: '8px',
          padding: '0.85rem 1.1rem',
          margin: '0.85rem 0',
          fontFamily: 'Consolas, Monaco, monospace',
          fontSize: '0.9rem',
          lineHeight: '1.6'
        }}
      >
        {inputMatch && (
          <div style={{ marginBottom: '0.35rem' }}>
            <span style={{ color: '#94a3b8', fontWeight: 600 }}>Input: </span>
            <span style={{ color: '#f8fafc' }}>{formatMathAndSymbols(inputMatch[1].trim())}</span>
          </div>
        )}

        {outputMatch && (
          <div style={{ marginBottom: '0.35rem' }}>
            <span style={{ color: '#94a3b8', fontWeight: 600 }}>Output: </span>
            <span style={{ color: '#38bdf8', fontWeight: 600 }}>{formatMathAndSymbols(outputMatch[1].trim())}</span>
          </div>
        )}

        {explanationMatch && (
          <div style={{ marginTop: '0.4rem', color: '#cbd5e1', fontSize: '0.88rem', fontFamily: 'var(--font-sans)' }}>
            <span style={{ color: '#94a3b8', fontWeight: 600 }}>Explanation: </span>
            {renderInlineText(explanationMatch[1].trim())}
          </div>
        )}

        {!inputMatch && !outputMatch && (
          <pre style={{ margin: 0, whiteSpace: 'pre-wrap', color: '#e2e8f0', fontSize: '0.88rem' }}>
            {formatMathAndSymbols(exampleText)}
          </pre>
        )}
      </div>
    );
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // Toggle Code Block
    if (line.trim().startsWith('```')) {
      if (inCodeBlock) {
        inCodeBlock = false;
        elements.push(
          <div
            key={`code-${i}`}
            style={{
              background: '#0d1117',
              border: '1px solid var(--border-color)',
              borderRadius: '8px',
              padding: '1rem',
              margin: '0.85rem 0',
              overflowX: 'auto'
            }}
          >
            <pre
              style={{
                margin: 0,
                color: '#38bdf8',
                fontFamily: 'Consolas, Monaco, monospace',
                fontSize: '0.88rem',
                lineHeight: '1.5'
              }}
            >
              {codeBlockBuffer.join('\n')}
            </pre>
          </div>
        );
        codeBlockBuffer = [];
      } else {
        inCodeBlock = true;
      }
      continue;
    }

    if (inCodeBlock) {
      codeBlockBuffer.push(line);
      continue;
    }

    const trimmed = line.trim();

    // Check Headers & Sections
    if (/^\#\#\#?\s*/.test(trimmed) || /^\*\*(Example \d+|Constraints|Follow-up|Problem Statement)\:\*\*/i.test(trimmed) || /^(Example \d+|Constraints|Follow-up)\:/i.test(trimmed)) {
      if (currentSection === 'example') {
        flushExampleBuffer(i);
      }

      if (/Example \d+/i.test(trimmed)) {
        currentSection = 'example';
        elements.push(
          <div key={`ex-header-${i}`} style={{ fontSize: '0.95rem', fontWeight: 700, color: '#f3f4f6', marginTop: '1rem', marginBottom: '0.35rem' }}>
            {formatMathAndSymbols(trimmed.replace(/^\#\#\#?\s*/, ''))}
          </div>
        );
        continue;
      } else if (/Constraints/i.test(trimmed)) {
        currentSection = 'constraints';
        elements.push(
          <div key={`cons-header-${i}`} style={{ fontSize: '0.95rem', fontWeight: 700, color: '#f3f4f6', marginTop: '1.2rem', marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <span>Constraints:</span>
          </div>
        );
        continue;
      } else {
        currentSection = 'general';
        elements.push(
          <div key={`header-${i}`} style={{ fontSize: '1.05rem', fontWeight: 700, color: '#6366f1', marginTop: '1rem', marginBottom: '0.5rem' }}>
            {renderInlineText(trimmed.replace(/^\#\#\#?\s*/, ''))}
          </div>
        );
        continue;
      }
    }

    // Process section lines
    if (currentSection === 'example') {
      if (trimmed === '') {
        flushExampleBuffer(i);
        currentSection = 'general';
      } else {
        exampleBuffer.push(line);
      }
      continue;
    }

    if (currentSection === 'constraints' && (trimmed.startsWith('-') || trimmed.startsWith('*') || /^\d+\./.test(trimmed))) {
      const constraintText = trimmed.replace(/^[-*\d\.]+\s*/, '');
      elements.push(
        <div key={`constraint-item-${i}`} style={{ marginBottom: '0.4rem', paddingLeft: '0.5rem' }}>
          <span
            style={{
              background: 'rgba(99, 102, 241, 0.08)',
              color: '#a5b4fc',
              border: '1px solid rgba(99, 102, 241, 0.2)',
              borderRadius: '6px',
              padding: '0.25rem 0.6rem',
              fontSize: '0.85rem',
              fontFamily: 'Consolas, Monaco, monospace',
              display: 'inline-block'
            }}
          >
            {formatMathAndSymbols(constraintText)}
          </span>
        </div>
      );
      continue;
    }

    // Empty lines
    if (trimmed === '') {
      elements.push(<div key={`empty-${i}`} style={{ height: '0.5rem' }} />);
      continue;
    }

    // Standard paragraph line
    elements.push(
      <p
        key={`line-${i}`}
        style={{
          fontSize: '1rem',
          lineHeight: '1.7',
          color: '#e2e8f0',
          margin: '0.4rem 0',
          fontWeight: 400
        }}
      >
        {renderInlineText(line)}
      </p>
    );
  }

  // Flush remaining example buffer if any
  if (currentSection === 'example') {
    flushExampleBuffer(lines.length);
  }

  return (
    <div
      className={`formatted-problem-view ${className}`}
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '0.2rem',
        wordBreak: 'break-word',
        fontFamily: 'var(--font-sans)'
      }}
    >
      {elements}
    </div>
  );
}
