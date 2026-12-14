import React, { useEffect, useState } from 'react';
import { Award, CheckCircle2, AlertTriangle, ArrowRight, MessageSquare, TrendingUp, HelpCircle, ChevronDown, ChevronUp, Code } from 'lucide-react';
import confetti from 'canvas-confetti';
import FormattedQuestion from './FormattedQuestion';
import FormattedResponse from './FormattedResponse';

function CircularProgress({ percent, size = 120, strokeWidth = 10, color = 'var(--primary)' }) {
  const radius = (size - strokeWidth) / 2;
  const circumference = radius * 2 * Math.PI;
  const strokeDashoffset = circumference - (percent / 100) * circumference;
  
  return (
    <div className="progress-ring-container" style={{ width: size, height: size }}>
      <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
        <circle
          stroke="rgba(255, 255, 255, 0.04)"
          fill="transparent"
          strokeWidth={strokeWidth}
          r={radius}
          cx={size / 2}
          cy={size / 2}
        />
        <circle
          stroke={color}
          fill="transparent"
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          strokeLinecap="round"
          r={radius}
          cx={size / 2}
          cy={size / 2}
          style={{ transition: 'stroke-dashoffset 1s cubic-bezier(0.4, 0, 0.2, 1)' }}
        />
      </svg>
      <div className="progress-ring-text" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
        <span style={{ fontSize: '1.4rem', fontWeight: 800 }}>{Math.round(percent)}</span>
        <span style={{ fontSize: '0.65rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 600 }}>Score</span>
      </div>
    </div>
  );
}

function QuestionFeedbackItem({ item, idx, totalItems, session }) {
  const [showTranscript, setShowTranscript] = useState(false);

  const mainQuestionIndices = [];
  if (session && session.questionTypes) {
    session.questionTypes.forEach((type, i) => {
      if (type === 'main') {
        mainQuestionIndices.push(i);
      }
    });
  } else if (session && session.questions) {
    session.questions.forEach((_, i) => mainQuestionIndices.push(i));
  }

  const mainQuestionIndexInSession = mainQuestionIndices[idx];
  const groupSolutions = [];
  if (mainQuestionIndexInSession !== undefined && session && session.solutions) {
    if (session.solutions[mainQuestionIndexInSession]) {
      groupSolutions.push({
        questionText: session.questions[mainQuestionIndexInSession],
        type: 'main',
        ...session.solutions[mainQuestionIndexInSession]
      });
    }
    const nextMainIndex = mainQuestionIndices[idx + 1] !== undefined ? mainQuestionIndices[idx + 1] : session.questions.length;
    for (let k = mainQuestionIndexInSession + 1; k < nextMainIndex; k++) {
      if (session.solutions[k]) {
        groupSolutions.push({
          questionText: session.questions[k],
          type: 'follow_up',
          ...session.solutions[k]
        });
      }
    }
  }

  const hasCode = groupSolutions.some(sol => sol.code) || item.answer;
  const toggleLabel = showTranscript
    ? `Hide Transcript ${hasCode ? '& Code' : ''}`
    : `View Transcript ${hasCode ? '& Code' : ''}`;

  return (
    <div style={{ 
      borderBottom: idx < totalItems - 1 ? '1px solid var(--border-color)' : 'none', 
      paddingBottom: '1.5rem',
      marginBottom: idx < totalItems - 1 ? '1.5rem' : '0'
    }}>
      
      {/* Question header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '1rem', marginBottom: '1rem' }}>
        <h4 style={{ fontSize: '1rem', fontWeight: 600, display: 'flex', gap: '0.5rem', flex: 1, margin: 0 }}>
          <span style={{ color: 'var(--primary)', flexShrink: 0 }}>Q{item.questionNumber || idx + 1}.</span>
          <div style={{ flex: 1 }}>
            <FormattedQuestion 
              questionText={item.question} 
              excludeConstraintsAndExamples={true} 
            />
          </div>
        </h4>
        {item.isGood ? (
          <span className="badge badge-success" style={{ flexShrink: 0 }}>Approved</span>
        ) : (
          <span className="badge badge-danger" style={{ flexShrink: 0 }}>Needs Review</span>
        )}
      </div>

      {/* Feedback text (AI Analysis & Suggested Actions) - Always Visible */}
      <div style={{ 
        display: 'grid', 
        gridTemplateColumns: '1fr 1fr', 
        gap: '1.5rem', 
        fontSize: '0.85rem',
        background: 'rgba(255, 255, 255, 0.02)',
        border: '1px solid rgba(255, 255, 255, 0.05)',
        borderRadius: '8px',
        padding: '1.25rem',
        marginBottom: '1rem'
      }}>
        <div>
          <span style={{ color: 'var(--secondary)', fontWeight: 600, display: 'block', marginBottom: '0.4rem', fontSize: '0.75rem', letterSpacing: '0.05em' }}>AI ANALYSIS:</span>
          <FormattedResponse text={item.feedback} />
        </div>
        <div>
          <span style={{ color: 'var(--accent)', fontWeight: 600, display: 'block', marginBottom: '0.4rem', fontSize: '0.75rem', letterSpacing: '0.05em' }}>SUGGESTED ACTIONS:</span>
          <FormattedResponse text={item.suggestions} />
        </div>
      </div>

      {/* Toggle Button */}
      <div style={{ display: 'flex', justifyContent: 'flex-start' }}>
        <button
          onClick={() => setShowTranscript(!showTranscript)}
          className="btn btn-secondary"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            fontSize: '0.8rem',
            padding: '0.5rem 1rem',
            borderRadius: '6px',
            cursor: 'pointer',
            background: showTranscript ? 'rgba(99, 102, 241, 0.15)' : 'rgba(255, 255, 255, 0.05)',
            border: showTranscript ? '1px solid rgba(99, 102, 241, 0.3)' : '1px solid rgba(255, 255, 255, 0.1)',
            color: showTranscript ? 'var(--primary)' : 'var(--text-main)',
            transition: 'all 0.2s ease',
          }}
        >
          <Code size={14} />
          <span style={{ fontWeight: 600 }}>{toggleLabel}</span>
          {showTranscript ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        </button>
      </div>

      {/* Collapsible Transcript & Solution details */}
      {showTranscript && (
        <div style={{ 
          marginTop: '1.25rem',
          animation: 'fadeIn 0.3s ease-out'
        }}>
          {groupSolutions.length === 0 ? (
            /* Fallback legacy rendering if no structured solutions are stored */
            <div style={{ background: 'rgba(0,0,0,0.15)', borderRadius: '8px', padding: '0.75rem 1rem', fontSize: '0.88rem', border: '1px solid rgba(255,255,255,0.02)' }}>
              <span style={{ color: 'var(--text-muted)', fontWeight: 600, display: 'block', marginBottom: '0.25rem', fontSize: '0.75rem' }}>
                YOUR RECORDED ANSWER TRANSCRIPT:
              </span>
              <p style={{ fontStyle: item.answer ? 'normal' : 'italic', color: item.answer ? 'var(--text-main)' : 'var(--text-muted)', margin: 0 }}>
                {item.answer || '[No voice transcript captured]'}
              </p>
            </div>
          ) : (
            /* Beautiful structured rendering of all solutions in this group */
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {groupSolutions.map((sol, sIdx) => (
                <div key={sIdx} style={{ background: 'rgba(255,255,255,0.01)', border: '1px solid rgba(255,255,255,0.03)', borderRadius: '8px', padding: '1rem' }}>
                  {sol.type === 'follow_up' && (
                    <div style={{ marginBottom: '0.75rem', borderBottom: '1px dashed rgba(255,255,255,0.05)', paddingBottom: '0.5rem' }}>
                      <span style={{ color: 'var(--secondary)', fontWeight: 600, fontSize: '0.75rem', textTransform: 'uppercase', display: 'block', marginBottom: '0.25rem' }}>
                        Follow-Up Question:
                      </span>
                      <div style={{ fontSize: '0.9rem', color: '#e2e8f0' }}>
                        <FormattedQuestion 
                          questionText={sol.questionText} 
                          excludeConstraintsAndExamples={true} 
                        />
                      </div>
                    </div>
                  )}
                  
                  {/* Transcript */}
                  <div style={{ marginBottom: sol.code || sol.scratchpad ? '0.75rem' : 0 }}>
                    <span style={{ color: 'var(--text-muted)', fontWeight: 600, display: 'block', marginBottom: '0.25rem', fontSize: '0.72rem' }}>
                      TRANSCRIPT / EXPLANATION:
                    </span>
                    <p style={{ fontStyle: sol.transcript ? 'normal' : 'italic', color: sol.transcript ? 'var(--text-main)' : 'var(--text-muted)', fontSize: '0.88rem', margin: 0 }}>
                      {sol.transcript || '[No voice explanation captured]'}
                    </p>
                  </div>

                  {/* Code Solution */}
                  {sol.code && (
                    <div style={{ marginTop: '0.75rem' }}>
                      <span style={{ color: '#38bdf8', fontWeight: 600, display: 'block', marginBottom: '0.4rem', fontSize: '0.72rem' }}>
                        SUBMITTED CODE ({sol.language.toUpperCase()}):
                      </span>
                      <FormattedResponse text={"```" + sol.language + "\n" + sol.code + "\n```"} />
                    </div>
                  )}

                  {/* Scratchpad Notes */}
                  {sol.scratchpad && (
                    <div style={{ marginTop: '0.75rem' }}>
                      <span style={{ color: 'var(--accent)', fontWeight: 600, display: 'block', marginBottom: '0.4rem', fontSize: '0.72rem' }}>
                        SCRATCHPAD NOTES:
                      </span>
                      <div style={{
                        background: 'rgba(0,0,0,0.2)',
                        border: '1px solid rgba(255,255,255,0.05)',
                        borderRadius: '6px',
                        padding: '0.75rem',
                        fontSize: '0.85rem',
                        fontFamily: 'var(--font-mono)',
                        color: '#e2e8f0',
                        whiteSpace: 'pre-wrap',
                        wordBreak: 'break-all'
                      }}>
                        {sol.scratchpad}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function EvaluationReport({ report, session, setActiveTab, onRestart }) {
  // Trigger success confetti on mounting the final evaluation report!
  useEffect(() => {
    confetti({
      particleCount: 80,
      spread: 70,
      origin: { y: 0.6 },
      colors: ['#6366f1', '#0ea5e9', '#10b981', '#a78bfa']
    });
  }, []);

  if (!report) {
    return (
      <div className="glass-card" style={{ padding: '3rem', textAlign: 'center' }}>
        <AlertTriangle size={36} color="var(--warning)" style={{ marginBottom: '1rem' }} />
        <h3>No report details found</h3>
        <p style={{ color: 'var(--text-muted)', marginTop: '0.5rem' }}>Failed to retrieve the interview assessment report.</p>
        <button onClick={onRestart} className="btn btn-primary" style={{ marginTop: '1.5rem' }}>
          Back to Lobby
        </button>
      </div>
    );
  }

  const {
    overallScore = 0,
    technicalScore = 0,
    communicationScore = 0,
    confidenceScore = 0,
    stats = {},
    technicalEvaluation = {},
    communicationEvaluation = {},
    strengths = [],
    weaknesses = [],
    questionsFeedback = []
  } = report;

  return (
    <div className="slide-up" style={{ display: 'flex', flexDirection: 'column', gap: '2rem', paddingBottom: '3rem' }}>
      
      {/* Header Banner */}
      <div style={{ display: 'flex', justifyBetween: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 style={{ fontSize: '2.4rem', marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <Award size={32} color="var(--primary)" />
            <span>Interview Report Card</span>
          </h1>
          <p style={{ color: 'var(--text-muted)' }}>Detailed scorecard evaluating technical knowledge, speech delivery, and roadmap recommendations.</p>
        </div>
        <div style={{ display: 'flex', gap: '0.75rem' }}>
          <button onClick={onRestart} className="btn btn-secondary">
            Restart Interview
          </button>
          <button onClick={() => setActiveTab('roadmap')} className="btn btn-primary" style={{ gap: '0.4rem' }}>
            <span>View Study Roadmap</span>
            <ArrowRight size={16} />
          </button>
        </div>
      </div>

      {/* Progress gauges */}
      <div className="glass-card" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '1.5rem', textAlign: 'center' }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.75rem' }}>
          <CircularProgress percent={overallScore} color="var(--primary)" />
          <div>
            <h3 style={{ fontSize: '1rem', fontWeight: 600 }}>Overall Performance</h3>
            <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Weighted score</p>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.75rem' }}>
          <CircularProgress percent={technicalScore} color="var(--secondary)" />
          <div>
            <h3 style={{ fontSize: '1rem', fontWeight: 600 }}>Technical Accuracy</h3>
            <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Depth & conceptual truth</p>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.75rem' }}>
          <CircularProgress percent={communicationScore} color="var(--accent)" />
          <div>
            <h3 style={{ fontSize: '1rem', fontWeight: 600 }}>Communication</h3>
            <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Fluency, pace & pauses</p>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.75rem' }}>
          <CircularProgress percent={confidenceScore} color="var(--success)" />
          <div>
            <h3 style={{ fontSize: '1rem', fontWeight: 600 }}>Confidence Index</h3>
            <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Delivery & assertion</p>
          </div>
        </div>
      </div>

      {/* Speech telemetry stats card */}
      <div className="glass-card" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '2rem', padding: '1.25rem' }}>
        <div style={{ borderRight: '1px solid var(--border-color)', paddingRight: '1rem' }}>
          <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase', marginBottom: '0.25rem' }}>
            Average Pace
          </div>
          <div style={{ fontSize: '1.8rem', fontWeight: 800, color: '#fff' }}>
            {stats.averageSpeakingPaceWPM || 135} <span style={{ fontSize: '0.9rem', fontWeight: 500, color: 'var(--text-muted)' }}>WPM</span>
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
            Normal conversational speech is typically 120-150 WPM.
          </div>
        </div>

        <div style={{ borderRight: '1px solid var(--border-color)', paddingRight: '1rem' }}>
          <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase', marginBottom: '0.25rem' }}>
            Filler Words Detected
          </div>
          <div style={{ fontSize: '1.8rem', fontWeight: 800, color: (stats.fillerWordsCount || 0) > 8 ? 'var(--warning)' : '#fff' }}>
            {stats.fillerWordsCount || 0} <span style={{ fontSize: '0.9rem', fontWeight: 500, color: 'var(--text-muted)' }}>occurrences</span>
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.25rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            List: {stats.fillerWordsList && stats.fillerWordsList.length > 0 ? stats.fillerWordsList.join(', ') : 'None detected!'}
          </div>
        </div>

        <div>
          <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase', marginBottom: '0.25rem' }}>
            Hesitant Pauses
          </div>
          <div style={{ fontSize: '1.8rem', fontWeight: 800, color: (stats.longPausesDetectedCount || 0) > 3 ? 'var(--warning)' : '#fff' }}>
            {stats.longPausesDetectedCount || 0} <span style={{ fontSize: '0.9rem', fontWeight: 500, color: 'var(--text-muted)' }}>long gaps</span>
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
            Pauses greater than 2.5 seconds during response streaming.
          </div>
        </div>
      </div>

      {/* Double column detailed scores and strengths */}
      <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: '2rem' }}>
        
        {/* Dimensions details */}
        <div className="glass-card" style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          <h2 style={{ fontSize: '1.25rem', borderBottom: '1px solid var(--border-color)', paddingBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <TrendingUp size={20} color="var(--primary)" />
            <span>Scorecard Breakdown</span>
          </h2>
          
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            <div>
              <h3 style={{ fontSize: '0.95rem', fontWeight: 600, color: 'var(--secondary)', marginBottom: '0.25rem' }}>Technical Accuracy</h3>
              <p style={{ fontSize: '0.9rem', lineHeight: '1.5', color: 'var(--text-main)' }}>{technicalEvaluation.accuracy || 'Adequate response accuracy.'}</p>
            </div>
            <div>
              <h3 style={{ fontSize: '0.95rem', fontWeight: 600, color: 'var(--secondary)', marginBottom: '0.25rem' }}>Conceptual Understanding</h3>
              <p style={{ fontSize: '0.9rem', lineHeight: '1.5', color: 'var(--text-main)' }}>{technicalEvaluation.conceptualUnderstanding || 'Demonstrated grasp of basic parameters.'}</p>
            </div>
            <div>
              <h3 style={{ fontSize: '0.95rem', fontWeight: 600, color: 'var(--secondary)', marginBottom: '0.25rem' }}>Depth of Knowledge</h3>
              <p style={{ fontSize: '0.9rem', lineHeight: '1.5', color: 'var(--text-main)' }}>{technicalEvaluation.depthOfKnowledge || 'Technical definitions details coverage.'}</p>
            </div>
            <div>
              <h3 style={{ fontSize: '0.95rem', fontWeight: 600, color: 'var(--accent)', marginBottom: '0.25rem' }}>Fluency & Coherence</h3>
              <p style={{ fontSize: '0.9rem', lineHeight: '1.5', color: 'var(--text-main)' }}>{communicationEvaluation.fluency || 'Clear pronunciation and speech stream.'}</p>
            </div>
            <div>
              <h3 style={{ fontSize: '0.95rem', fontWeight: 600, color: 'var(--accent)', marginBottom: '0.25rem' }}>Grammar & Vocabulary</h3>
              <p style={{ fontSize: '0.9rem', lineHeight: '1.5', color: 'var(--text-main)' }}>{communicationEvaluation.grammar || 'Correct syntax and proper technical vocab.'}</p>
            </div>
          </div>
        </div>

        {/* Strengths and weaknesses lists */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          
          {/* Strengths */}
          <div className="glass-card" style={{ flex: 1 }}>
            <h2 style={{ fontSize: '1.2rem', color: 'var(--success)', marginBottom: '1rem', borderBottom: '1px solid var(--border-color)', paddingBottom: '0.5rem' }}>
              Key Strengths
            </h2>
            <ul style={{ paddingLeft: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
              {strengths.map((str, idx) => (
                <li key={idx} style={{ fontSize: '0.9rem', lineHeight: '1.5', color: 'var(--text-main)' }}>{str}</li>
              ))}
              {strengths.length === 0 && <li style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>No strengths noted.</li>}
            </ul>
          </div>

          {/* Weaknesses */}
          <div className="glass-card" style={{ flex: 1 }}>
            <h2 style={{ fontSize: '1.2rem', color: 'var(--error)', marginBottom: '1rem', borderBottom: '1px solid var(--border-color)', paddingBottom: '0.5rem' }}>
              Development Areas
            </h2>
            <ul style={{ paddingLeft: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
              {weaknesses.map((weak, idx) => (
                <li key={idx} style={{ fontSize: '0.9rem', lineHeight: '1.5', color: 'var(--text-main)' }}>{weak}</li>
              ))}
              {weaknesses.length === 0 && <li style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>No development areas noted.</li>}
            </ul>
          </div>
        </div>
      </div>

      {/* Question by question feedback breakdown */}
      <div className="glass-card">
        <h2 style={{ fontSize: '1.25rem', borderBottom: '1px solid var(--border-color)', paddingBottom: '0.75rem', marginBottom: '1.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <MessageSquare size={20} color="var(--primary)" />
          <span>Question-by-Question Response Review</span>
        </h2>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          {questionsFeedback.map((item, idx) => (
            <QuestionFeedbackItem
              key={idx}
              item={item}
              idx={idx}
              totalItems={questionsFeedback.length}
              session={session}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
