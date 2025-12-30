import React, { useState, useEffect } from 'react';
import { track } from '../../lib/analytics';

interface InAppSurveyProps {
  /** Unique ID for the survey */
  surveyId: string;
  /** Title of the survey */
  title?: string;
  /** Question to ask */
  question: string;
  /** Survey type */
  type: 'nps' | 'rating' | 'yesno' | 'feedback';
  /** Minimum sessions/days before showing (default: 3) */
  minDaysActive?: number;
  /** Maximum times to show survey (default: 1) */
  maxDisplays?: number;
  /** Callback when survey is completed */
  onComplete?: (response: SurveyResponse) => void;
  /** Callback when survey is dismissed */
  onDismiss?: () => void;
  /** Position on screen */
  position?: 'bottom-right' | 'bottom-left' | 'center';
}

interface SurveyResponse {
  surveyId: string;
  response: number | string | boolean;
  feedback?: string;
  timestamp: string;
}

const STORAGE_PREFIX = 'benchbot.survey';

/**
 * In-App Survey Component
 * Per spec: Trigger surveys based on user engagement
 */
export const InAppSurvey = ({
  surveyId,
  title = 'Quick feedback',
  question,
  type = 'nps',
  minDaysActive = 3,
  maxDisplays = 1,
  onComplete,
  onDismiss,
  position = 'bottom-right',
}: InAppSurveyProps) => {
  const [isVisible, setIsVisible] = useState(false);
  const [selectedRating, setSelectedRating] = useState<number | null>(null);
  const [selectedOption, setSelectedOption] = useState<boolean | null>(null);
  const [feedbackText, setFeedbackText] = useState('');
  const [showThankYou, setShowThankYou] = useState(false);

  useEffect(() => {
    // Check if we should show the survey
    const shouldShow = checkSurveyEligibility(surveyId, minDaysActive, maxDisplays);
    if (shouldShow) {
      // Delay showing to avoid interrupting initial page load
      const timer = setTimeout(() => {
        setIsVisible(true);
        recordSurveyDisplay(surveyId);
        track("survey_displayed", { surveyId, type });
      }, 5000); // 5 second delay

      return () => clearTimeout(timer);
    }
    return undefined;
  }, [surveyId, minDaysActive, maxDisplays, type]);

  const handleDismiss = () => {
    setIsVisible(false);
    track("survey_dismissed", { surveyId });
    onDismiss?.();
  };

  const handleSubmit = () => {
    const response: SurveyResponse = {
      surveyId,
      response: type === 'yesno' ? (selectedOption ?? false) : (selectedRating ?? 0),
      feedback: feedbackText || undefined,
      timestamp: new Date().toISOString(),
    };

    // Mark as completed
    markSurveyCompleted(surveyId);

    // Track completion
    track("survey_completed", {
      surveyId,
      type,
      rating: response.response,
      hasFeedback: Boolean(feedbackText),
    });

    // Show thank you message
    setShowThankYou(true);
    setTimeout(() => {
      setIsVisible(false);
      onComplete?.(response);
    }, 2000);
  };

  if (!isVisible) return null;

  const positionClasses = {
    'bottom-right': 'fixed bottom-4 right-4',
    'bottom-left': 'fixed bottom-4 left-4',
    'center': 'fixed inset-0 flex items-center justify-center bg-black/50',
  };

  return (
    <div className={`${positionClasses[position]} z-50`}>
      <div className="bg-white rounded-lg shadow-xl border border-gray-200 p-5 w-full max-w-sm">
        {showThankYou ? (
          <div className="text-center py-4">
            <div className="text-3xl mb-2">🙏</div>
            <h3 className="text-lg font-semibold text-gray-900">Thank you!</h3>
            <p className="text-sm text-gray-600 mt-1">Your feedback helps us improve.</p>
          </div>
        ) : (
          <>
            <div className="flex items-start justify-between mb-4">
              <div>
                <h3 className="text-sm font-semibold text-gray-900">{title}</h3>
                <p className="text-sm text-gray-600 mt-1">{question}</p>
              </div>
              <button
                onClick={handleDismiss}
                className="text-gray-400 hover:text-gray-600 text-lg leading-none"
                aria-label="Dismiss survey"
              >
                &times;
              </button>
            </div>

            {/* NPS Scale (0-10) */}
            {type === 'nps' && (
              <div className="mb-4">
                <div className="flex justify-between gap-1">
                  {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((rating) => (
                    <button
                      key={rating}
                      onClick={() => setSelectedRating(rating)}
                      className={`
                        w-8 h-8 rounded text-sm font-medium transition-colors
                        ${selectedRating === rating
                          ? 'bg-blue-600 text-white'
                          : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                        }
                      `}
                    >
                      {rating}
                    </button>
                  ))}
                </div>
                <div className="flex justify-between mt-1 text-xs text-gray-500">
                  <span>Not likely</span>
                  <span>Very likely</span>
                </div>
              </div>
            )}

            {/* 5-Star Rating */}
            {type === 'rating' && (
              <div className="mb-4">
                <div className="flex justify-center gap-2">
                  {[1, 2, 3, 4, 5].map((rating) => (
                    <button
                      key={rating}
                      onClick={() => setSelectedRating(rating)}
                      className={`text-2xl transition-colors ${
                        selectedRating && rating <= selectedRating
                          ? 'text-yellow-400'
                          : 'text-gray-300 hover:text-yellow-300'
                      }`}
                    >
                      ★
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Yes/No */}
            {type === 'yesno' && (
              <div className="mb-4 flex gap-3 justify-center">
                <button
                  onClick={() => setSelectedOption(true)}
                  className={`
                    px-6 py-2 rounded-lg font-medium transition-colors
                    ${selectedOption === true
                      ? 'bg-green-600 text-white'
                      : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                    }
                  `}
                >
                  Yes
                </button>
                <button
                  onClick={() => setSelectedOption(false)}
                  className={`
                    px-6 py-2 rounded-lg font-medium transition-colors
                    ${selectedOption === false
                      ? 'bg-red-600 text-white'
                      : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                    }
                  `}
                >
                  No
                </button>
              </div>
            )}

            {/* Feedback text area */}
            {type === 'feedback' && (
              <div className="mb-4">
                <textarea
                  value={feedbackText}
                  onChange={(e) => setFeedbackText(e.target.value)}
                  placeholder="Tell us what you think..."
                  className="w-full p-3 border border-gray-200 rounded-lg text-sm resize-none focus:outline-none focus:ring-2 focus:ring-blue-500"
                  rows={3}
                />
              </div>
            )}

            {/* Optional feedback for rating types */}
            {(type === 'nps' || type === 'rating') && selectedRating !== null && (
              <div className="mb-4">
                <textarea
                  value={feedbackText}
                  onChange={(e) => setFeedbackText(e.target.value)}
                  placeholder="Any additional feedback? (optional)"
                  className="w-full p-3 border border-gray-200 rounded-lg text-sm resize-none focus:outline-none focus:ring-2 focus:ring-blue-500"
                  rows={2}
                />
              </div>
            )}

            {/* Submit button */}
            <button
              onClick={handleSubmit}
              disabled={
                (type === 'nps' && selectedRating === null) ||
                (type === 'rating' && selectedRating === null) ||
                (type === 'yesno' && selectedOption === null) ||
                (type === 'feedback' && !feedbackText.trim())
              }
              className="w-full py-2 px-4 bg-blue-600 text-white font-medium rounded-lg hover:bg-blue-700 disabled:bg-gray-300 disabled:cursor-not-allowed transition-colors"
            >
              Submit
            </button>
          </>
        )}
      </div>
    </div>
  );
};

/**
 * Check if a survey should be shown based on eligibility criteria
 */
function checkSurveyEligibility(
  surveyId: string,
  minDaysActive: number,
  maxDisplays: number
): boolean {
  if (typeof window === 'undefined') return false;

  const storageKey = `${STORAGE_PREFIX}.${surveyId}`;

  try {
    // Check if already completed
    const completed = localStorage.getItem(`${storageKey}.completed`);
    if (completed) return false;

    // Check display count
    const displayCount = parseInt(localStorage.getItem(`${storageKey}.displays`) || '0', 10);
    if (displayCount >= maxDisplays) return false;

    // Check first visit date
    const firstVisitKey = `${STORAGE_PREFIX}.firstVisit`;
    let firstVisit = localStorage.getItem(firstVisitKey);
    if (!firstVisit) {
      firstVisit = new Date().toISOString();
      localStorage.setItem(firstVisitKey, firstVisit);
    }

    // Calculate days since first visit
    const daysSinceFirstVisit = Math.floor(
      (Date.now() - new Date(firstVisit).getTime()) / (1000 * 60 * 60 * 24)
    );

    return daysSinceFirstVisit >= minDaysActive;
  } catch {
    return false;
  }
}

/**
 * Record that the survey was displayed
 */
function recordSurveyDisplay(surveyId: string): void {
  if (typeof window === 'undefined') return;

  try {
    const storageKey = `${STORAGE_PREFIX}.${surveyId}.displays`;
    const currentCount = parseInt(localStorage.getItem(storageKey) || '0', 10);
    localStorage.setItem(storageKey, String(currentCount + 1));
  } catch {
    // Ignore storage errors
  }
}

/**
 * Mark a survey as completed
 */
function markSurveyCompleted(surveyId: string): void {
  if (typeof window === 'undefined') return;

  try {
    const storageKey = `${STORAGE_PREFIX}.${surveyId}.completed`;
    localStorage.setItem(storageKey, new Date().toISOString());
  } catch {
    // Ignore storage errors
  }
}

export default InAppSurvey;
