/**
 * @jest-environment jsdom
 */
import React from "react";
import {
  render,
  screen,
  fireEvent,
  waitFor,
  act,
} from "@testing-library/react";
import { InAppSurvey } from "../../../../components/simplified/InAppSurvey";
import { track } from "../../../../lib/analytics";

// Mock analytics
jest.mock("../../../../lib/analytics", () => ({
  track: jest.fn(),
}));

// Mock localStorage
const localStorageMock = (() => {
  let store: Record<string, string> = {};
  return {
    getItem: jest.fn((key: string) => store[key] || null),
    setItem: jest.fn((key: string, value: string) => {
      store[key] = value;
    }),
    removeItem: jest.fn((key: string) => {
      delete store[key];
    }),
    clear: jest.fn(() => {
      store = {};
    }),
  };
})();

Object.defineProperty(window, "localStorage", { value: localStorageMock });

describe("InAppSurvey", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    localStorageMock.clear();
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("does not render immediately (delayed display)", () => {
    // Set first visit to 10 days ago to pass eligibility
    const tenDaysAgo = new Date(
      Date.now() - 10 * 24 * 60 * 60 * 1000
    ).toISOString();
    localStorageMock.getItem.mockImplementation((key: string) => {
      if (key === "benchbot.survey.firstVisit") return tenDaysAgo;
      return null;
    });

    render(
      <InAppSurvey
        surveyId="test-survey"
        question="How likely are you to recommend us?"
        type="nps"
        minDaysActive={3}
      />
    );

    // Should not be visible immediately
    expect(
      screen.queryByText("How likely are you to recommend us?")
    ).not.toBeInTheDocument();
  });

  it("displays after delay when eligible", async () => {
    const tenDaysAgo = new Date(
      Date.now() - 10 * 24 * 60 * 60 * 1000
    ).toISOString();
    localStorageMock.getItem.mockImplementation((key: string) => {
      if (key === "benchbot.survey.firstVisit") return tenDaysAgo;
      return null;
    });

    render(
      <InAppSurvey
        surveyId="test-survey"
        question="How likely are you to recommend us?"
        type="nps"
        minDaysActive={3}
      />
    );

    // Fast-forward 5 seconds
    act(() => {
      jest.advanceTimersByTime(5000);
    });

    await waitFor(() => {
      expect(
        screen.getByText("How likely are you to recommend us?")
      ).toBeInTheDocument();
    });
  });

  it("does not display if already completed", () => {
    const tenDaysAgo = new Date(
      Date.now() - 10 * 24 * 60 * 60 * 1000
    ).toISOString();
    localStorageMock.getItem.mockImplementation((key: string) => {
      if (key === "benchbot.survey.firstVisit") return tenDaysAgo;
      if (key === "benchbot.survey.test-survey.completed")
        return new Date().toISOString();
      return null;
    });

    render(
      <InAppSurvey
        surveyId="test-survey"
        question="How likely are you to recommend us?"
        type="nps"
        minDaysActive={3}
      />
    );

    act(() => {
      jest.advanceTimersByTime(5000);
    });

    expect(
      screen.queryByText("How likely are you to recommend us?")
    ).not.toBeInTheDocument();
  });

  it("does not display if not enough days active", () => {
    // First visit is today
    const today = new Date().toISOString();
    localStorageMock.getItem.mockImplementation((key: string) => {
      if (key === "benchbot.survey.firstVisit") return today;
      return null;
    });

    render(
      <InAppSurvey
        surveyId="test-survey"
        question="How likely are you to recommend us?"
        type="nps"
        minDaysActive={3}
      />
    );

    act(() => {
      jest.advanceTimersByTime(5000);
    });

    expect(
      screen.queryByText("How likely are you to recommend us?")
    ).not.toBeInTheDocument();
  });

  it("tracks survey display", async () => {
    const tenDaysAgo = new Date(
      Date.now() - 10 * 24 * 60 * 60 * 1000
    ).toISOString();
    localStorageMock.getItem.mockImplementation((key: string) => {
      if (key === "benchbot.survey.firstVisit") return tenDaysAgo;
      return null;
    });

    render(
      <InAppSurvey
        surveyId="test-survey"
        question="Test question"
        type="nps"
        minDaysActive={3}
      />
    );

    act(() => {
      jest.advanceTimersByTime(5000);
    });

    await waitFor(() => {
      expect(track).toHaveBeenCalledWith("survey_displayed", {
        surveyId: "test-survey",
        type: "nps",
      });
    });
  });

  it("tracks survey dismissal", async () => {
    const tenDaysAgo = new Date(
      Date.now() - 10 * 24 * 60 * 60 * 1000
    ).toISOString();
    localStorageMock.getItem.mockImplementation((key: string) => {
      if (key === "benchbot.survey.firstVisit") return tenDaysAgo;
      return null;
    });

    const onDismiss = jest.fn();

    render(
      <InAppSurvey
        surveyId="test-survey"
        question="Test question"
        type="nps"
        minDaysActive={3}
        onDismiss={onDismiss}
      />
    );

    act(() => {
      jest.advanceTimersByTime(5000);
    });

    await waitFor(() => {
      expect(screen.getByText("Test question")).toBeInTheDocument();
    });

    const dismissButton = screen.getByLabelText("Dismiss survey");
    fireEvent.click(dismissButton);

    expect(track).toHaveBeenCalledWith("survey_dismissed", {
      surveyId: "test-survey",
    });
    expect(onDismiss).toHaveBeenCalled();
  });

  it("renders NPS scale (0-10)", async () => {
    const tenDaysAgo = new Date(
      Date.now() - 10 * 24 * 60 * 60 * 1000
    ).toISOString();
    localStorageMock.getItem.mockImplementation((key: string) => {
      if (key === "benchbot.survey.firstVisit") return tenDaysAgo;
      return null;
    });

    render(
      <InAppSurvey
        surveyId="test-survey"
        question="Test question"
        type="nps"
        minDaysActive={3}
      />
    );

    act(() => {
      jest.advanceTimersByTime(5000);
    });

    await waitFor(() => {
      // Check NPS scale buttons exist
      for (let i = 0; i <= 10; i++) {
        expect(
          screen.getByRole("button", { name: String(i) })
        ).toBeInTheDocument();
      }
    });
  });

  it("renders 5-star rating", async () => {
    const tenDaysAgo = new Date(
      Date.now() - 10 * 24 * 60 * 60 * 1000
    ).toISOString();
    localStorageMock.getItem.mockImplementation((key: string) => {
      if (key === "benchbot.survey.firstVisit") return tenDaysAgo;
      return null;
    });

    render(
      <InAppSurvey
        surveyId="test-survey"
        question="Rate your experience"
        type="rating"
        minDaysActive={3}
      />
    );

    act(() => {
      jest.advanceTimersByTime(5000);
    });

    await waitFor(() => {
      // Check 5 star buttons exist
      const stars = screen.getAllByText("★");
      expect(stars).toHaveLength(5);
    });
  });

  it("renders yes/no buttons", async () => {
    const tenDaysAgo = new Date(
      Date.now() - 10 * 24 * 60 * 60 * 1000
    ).toISOString();
    localStorageMock.getItem.mockImplementation((key: string) => {
      if (key === "benchbot.survey.firstVisit") return tenDaysAgo;
      return null;
    });

    render(
      <InAppSurvey
        surveyId="test-survey"
        question="Did this help?"
        type="yesno"
        minDaysActive={3}
      />
    );

    act(() => {
      jest.advanceTimersByTime(5000);
    });

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Yes" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "No" })).toBeInTheDocument();
    });
  });

  it("tracks survey completion", async () => {
    const tenDaysAgo = new Date(
      Date.now() - 10 * 24 * 60 * 60 * 1000
    ).toISOString();
    localStorageMock.getItem.mockImplementation((key: string) => {
      if (key === "benchbot.survey.firstVisit") return tenDaysAgo;
      return null;
    });

    const onComplete = jest.fn();

    render(
      <InAppSurvey
        surveyId="test-survey"
        question="Rate us"
        type="nps"
        minDaysActive={3}
        onComplete={onComplete}
      />
    );

    act(() => {
      jest.advanceTimersByTime(5000);
    });

    await waitFor(() => {
      expect(screen.getByText("Rate us")).toBeInTheDocument();
    });

    // Select rating 9
    fireEvent.click(screen.getByRole("button", { name: "9" }));

    // Submit
    fireEvent.click(screen.getByRole("button", { name: "Submit" }));

    expect(track).toHaveBeenCalledWith(
      "survey_completed",
      expect.objectContaining({
        surveyId: "test-survey",
        type: "nps",
        rating: 9,
      })
    );
  });

  it("shows thank you message after submission", async () => {
    const tenDaysAgo = new Date(
      Date.now() - 10 * 24 * 60 * 60 * 1000
    ).toISOString();
    localStorageMock.getItem.mockImplementation((key: string) => {
      if (key === "benchbot.survey.firstVisit") return tenDaysAgo;
      return null;
    });

    render(
      <InAppSurvey
        surveyId="test-survey"
        question="Rate us"
        type="nps"
        minDaysActive={3}
      />
    );

    act(() => {
      jest.advanceTimersByTime(5000);
    });

    await waitFor(() => {
      expect(screen.getByText("Rate us")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: "9" }));
    fireEvent.click(screen.getByRole("button", { name: "Submit" }));

    await waitFor(() => {
      expect(screen.getByText("Thank you!")).toBeInTheDocument();
    });
  });

  it("disables submit button until selection is made", async () => {
    const tenDaysAgo = new Date(
      Date.now() - 10 * 24 * 60 * 60 * 1000
    ).toISOString();
    localStorageMock.getItem.mockImplementation((key: string) => {
      if (key === "benchbot.survey.firstVisit") return tenDaysAgo;
      return null;
    });

    render(
      <InAppSurvey
        surveyId="test-survey"
        question="Rate us"
        type="nps"
        minDaysActive={3}
      />
    );

    act(() => {
      jest.advanceTimersByTime(5000);
    });

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Submit" })).toBeDisabled();
    });

    fireEvent.click(screen.getByRole("button", { name: "5" }));

    expect(screen.getByRole("button", { name: "Submit" })).not.toBeDisabled();
  });
});
